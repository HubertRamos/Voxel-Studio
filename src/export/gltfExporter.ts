import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type {
  EntityComponent,
  GltfExportOptions,
  MfsAnchorPoint,
  MfsGroup,
  MfsMaterial,
  MfsTransform,
  Vector3Tuple,
  VoxelBlock,
} from '../types/voxel';
import {
  cloneBlockMap,
  mergeBlocks,
  type BlockMap,
} from '../voxel/voxelStore';
import {
  buildChunkGeometryBuffers,
  groupBlocksByChunk,
  SpatialOccupancyIndex,
} from '../voxel/voxelMesher';
import {
  BLOCK_EULER_ORDER,
  buildTransformedBlockGeometry,
  getBlockScaleVector,
  getBlockTransformOrIdentity,
  getBlockWorldCenter,
  hasBlockTransform,
} from '../voxel/blockTransform';
import {
  encodeBatchKey,
  getBlockFaceMaterialSlotKeys,
} from '../voxel/facePaint';
import {
  createFaceCellMaterialBundle,
  decodeCellTextureMapId,
  type FaceCellGpuMaterialBundle,
} from '../voxel/faceCellPaint';
import { createProceduralTexture } from '../materials/textures';
import {
  getGroupsBoundToComponent,
  orderComponentsTopologically,
  partitionBlocksByGroup,
  partitionBlocksByJointComponent,
} from '../entity/componentSystem';
import {
  computeHierarchyWorldTransforms,
  type PoseMap,
} from '../entity/kinematics';

export interface ExportSceneInput {
  projectName: string;
  blocks: BlockMap;
  materials: MfsMaterial[];
  groups: MfsGroup[];
  components: EntityComponent[];
  anchors: MfsAnchorPoint[];
  transform: MfsTransform;
  hiddenLayers?: Set<string>;
  poseRotations?: PoseMap;
}

export interface BuiltExportStats {
  nodeCount: number;
  meshCount: number;
  jointCount: number;
  triangleCount: number;
  anchorCount: number;
  optimizedBlocksBefore: number;
  optimizedBlocksAfter: number;
}

export interface BuiltExportScene {
  root: THREE.Group;
  stats: BuiltExportStats;
  dispose: () => void;
}

/**
 * Losslessly merges compatible adjacent blocks on a TEMPORARY copy of the BlockMap.
 * Never mutates the original editor blocks.
 */
export function optimizeBlockMapLossless(source: BlockMap): BlockMap {
  if (source.size < 2) return cloneBlockMap(source);
  const working = cloneBlockMap(source);
  const buckets = new Map<string, string[]>();

  for (const blk of working.values()) {
    if (hasBlockTransform(blk)) continue;
    const jKey =
      blk.jointComponentId === undefined
        ? 'i'
        : blk.jointComponentId === null
          ? 'n'
          : blk.jointComponentId;
    const sjKey =
      blk.secondaryJointComponentId === undefined
        ? 'i'
        : blk.secondaryJointComponentId === null
          ? 'n'
          : blk.secondaryJointComponentId;
    const key = `${blk.color}|${blk.materialId}|${blk.groupId ?? ''}|${blk.layerId ?? ''}|${jKey}|${sjKey}|${blk.secondaryWeight ?? 0}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(blk.id);
  }

  let current = working;
  for (const ids of buckets.values()) {
    if (ids.length < 2) continue;
    const merged = mergeBlocks(current, ids);
    if (merged.changed) {
      current = merged.nextMap;
    }
  }
  return current;
}

interface ExportMaterialRegistry {
  getOrCreate: (materialId: string, textureMapId?: string | null) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createExportThreeMaterials(
  materials: MfsMaterial[],
  blocks: BlockMap,
): ExportMaterialRegistry {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const cellBundleCache = new Map<string, FaceCellGpuMaterialBundle>();
  const texCache = new Map<string, THREE.Texture>();

  const getTex = (textureMapId?: string | null): THREE.Texture | null => {
    if (!textureMapId || textureMapId === 'voxel_grid' || textureMapId === 'none') {
      return null;
    }
    if (texCache.has(textureMapId)) {
      return texCache.get(textureMapId)!;
    }
    const tex = createProceduralTexture(textureMapId, null);
    if (tex) {
      texCache.set(textureMapId, tex);
    }
    return tex;
  };

  const getOrCreate = (
    materialId: string,
    textureMapId?: string | null,
  ): THREE.MeshStandardMaterial => {
    const m = byId.get(materialId) ?? materials[0];
    const resolvedTexId = textureMapId !== undefined ? textureMapId : m?.textureMapId ?? null;

    const cellTarget = decodeCellTextureMapId(resolvedTexId);
    if (cellTarget && resolvedTexId) {
      const existingBundle = cellBundleCache.get(resolvedTexId);
      if (existingBundle) return existingBundle.material;
      const blk = blocks.get(cellTarget.blockId);
      if (blk) {
        const grid = blk.faces?.[cellTarget.face]?.cellGrid;
        const maxDim = Math.max(1, grid?.cols ?? 1, grid?.rows ?? 1);
        const pixelScale = Math.max(1, Math.min(16, Math.floor(128 / maxDim)));
        const bundle = createFaceCellMaterialBundle(blk, cellTarget.face, materials, {
          pixelScale,
          preferCanvas: typeof document !== 'undefined',
          name: `CellPaint_${blk.id}_${cellTarget.face}`,
        });
        cellBundleCache.set(resolvedTexId, bundle);
        return bundle.material;
      }
    }

    const key = encodeBatchKey(m?.id ?? materialId, resolvedTexId);
    const existing = matCache.get(key);
    if (existing) return existing;

    const isTransparent = (m?.opacity ?? 1) < 0.999;
    const mapTex = getTex(resolvedTexId);
    const mat = new THREE.MeshStandardMaterial({
      name: resolvedTexId ? `${m?.name ?? materialId}_${resolvedTexId}` : (m?.name ?? materialId),
      color: 0xffffff,
      vertexColors: true,
      roughness: m?.roughness ?? 0.7,
      metalness: m?.metalness ?? 0.05,
      opacity: m?.opacity ?? 1,
      transparent: isTransparent,
      depthWrite: !isTransparent,
      emissive: new THREE.Color(m?.emissive || '#000000'),
      emissiveIntensity: m?.emissiveIntensity ?? 0,
      ...(mapTex ? { map: mapTex } : {}),
    });
    matCache.set(key, mat);
    return mat;
  };

  // Pre-seed base materials so fallback works cleanly
  for (const m of materials) {
    getOrCreate(m.id, m.textureMapId ?? null);
  }

  return {
    getOrCreate,
    dispose: () => {
      for (const b of cellBundleCache.values()) b.dispose();
      for (const m of matCache.values()) m.dispose();
      for (const t of texCache.values()) t.dispose();
      cellBundleCache.clear();
      matCache.clear();
      texCache.clear();
    },
  };
}

function buildMeshesForBlockSet(
  blocks: BlockMap,
  materials: MfsMaterial[],
  matRegistry: ExportMaterialRegistry,
  pivotOffset: Vector3Tuple,
  hiddenLayers?: Set<string>,
  meshNamePrefix = 'VoxelMesh',
): { meshes: THREE.Mesh[]; triangles: number; geometries: THREE.BufferGeometry[] } {
  const meshes: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  let triangles = 0;

  if (blocks.size === 0) {
    return { meshes, triangles, geometries };
  }

  const occupancy = new SpatialOccupancyIndex(blocks, materials, undefined, hiddenLayers);
  const chunks = groupBlocksByChunk(blocks, undefined, hiddenLayers);

  // Merge batches across chunks by (materialId, textureMapId) batchKey
  const mergedByBatch = new Map<
    string,
    {
      materialId: string;
      textureMapId: string | null;
      pos: number[];
      norm: number[];
      uv: number[];
      col: number[];
      idx: number[];
      vOffset: number;
    }
  >();

  for (const [ck, chunkBlocks] of chunks.entries()) {
    const built = buildChunkGeometryBuffers(ck, chunkBlocks, occupancy, materials);
    for (const batch of built.batches) {
      const batchKey = encodeBatchKey(batch.materialId, batch.textureMapId);
      let acc = mergedByBatch.get(batchKey);
      if (!acc) {
        acc = {
          materialId: batch.materialId,
          textureMapId: batch.textureMapId,
          pos: [],
          norm: [],
          uv: [],
          col: [],
          idx: [],
          vOffset: 0,
        };
        mergedByBatch.set(batchKey, acc);
      }

      const vCount = batch.positions.length / 3;
      for (let i = 0; i < batch.positions.length; i += 3) {
        acc.pos.push(
          batch.positions[i] - pivotOffset.x,
          batch.positions[i + 1] - pivotOffset.y,
          batch.positions[i + 2] - pivotOffset.z,
        );
        acc.norm.push(batch.normals[i], batch.normals[i + 1], batch.normals[i + 2]);
        acc.col.push(batch.colors[i], batch.colors[i + 1], batch.colors[i + 2]);
      }
      for (let i = 0; i < batch.uvs.length; i++) {
        acc.uv.push(batch.uvs[i]);
      }
      for (let i = 0; i < batch.indices.length; i++) {
        acc.idx.push(batch.indices[i] + acc.vOffset);
      }
      acc.vOffset += vCount;
    }
  }

  for (const acc of mergedByBatch.values()) {
    if (acc.idx.length === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3));
    geo.setIndex(acc.idx);
    geo.computeBoundingSphere();

    const mat = matRegistry.getOrCreate(acc.materialId, acc.textureMapId);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = acc.textureMapId
      ? `${meshNamePrefix}_${acc.materialId}_${acc.textureMapId}`
      : `${meshNamePrefix}_${acc.materialId}`;
    meshes.push(mesh);
    geometries.push(geo);
    triangles += acc.idx.length / 3;
  }

  for (const blk of blocks.values()) {
    if (!hasBlockTransform(blk)) continue;
    if (blk.layerId && hiddenLayers?.has(blk.layerId)) continue;

    const geo = buildTransformedBlockGeometry(blk, materials);
    const { slots } = getBlockFaceMaterialSlotKeys(blk, materials);
    const meshMat =
      slots.length <= 1
        ? matRegistry.getOrCreate(
            slots[0]?.materialId ?? blk.materialId,
            slots[0]?.textureMapId ?? null,
          )
        : slots.map((s) => matRegistry.getOrCreate(s.materialId, s.textureMapId));
    const mesh = new THREE.Mesh(geo, meshMat);
    mesh.name = `${meshNamePrefix}_Free_${blk.id}`;

    const center = getBlockWorldCenter(blk);
    const t = getBlockTransformOrIdentity(blk);
    const scl = getBlockScaleVector(blk);
    mesh.position.set(
      center.x - pivotOffset.x,
      center.y - pivotOffset.y,
      center.z - pivotOffset.z,
    );
    mesh.rotation.order = BLOCK_EULER_ORDER;
    mesh.rotation.set(
      THREE.MathUtils.degToRad(t.rotation.x),
      THREE.MathUtils.degToRad(t.rotation.y),
      THREE.MathUtils.degToRad(t.rotation.z),
    );
    mesh.scale.set(scl.x, scl.y, scl.z);

    meshes.push(mesh);
    geometries.push(geo);
    triangles += 12;
  }

  return { meshes, triangles, geometries };
}

function sanitizeNodeName(name: string): string {
  return name.trim().replace(/\s+/g, '_') || 'Node';
}

export function buildExportSceneGraph(
  input: ExportSceneInput,
  options: GltfExportOptions,
): BuiltExportScene {
  const optimizedBlocksBefore = input.blocks.size;
  const workingBlocks = options.optimizeGeometry
    ? optimizeBlockMapLossless(input.blocks)
    : cloneBlockMap(input.blocks);
  const optimizedBlocksAfter = workingBlocks.size;

  const matRegistry = createExportThreeMaterials(input.materials, workingBlocks);
  const createdGeometries: THREE.BufferGeometry[] = [];

  const root = new THREE.Group();
  root.name = sanitizeNodeName(input.projectName || 'MythforgeAsset');
  const exportScale = Number.isFinite(options.scale) && options.scale > 0 ? options.scale : 1;
  root.scale.set(exportScale, exportScale, exportScale);

  let meshCount = 0;
  let jointCount = 0;
  let triangleCount = 0;
  let anchorCount = 0;

  if (options.embedExtensions) {
    root.userData.mythforge = {
      exporter: 'MYTHFORGE VOXEL STUDIO',
      profile: options.profile,
      projectName: input.projectName,
      pivot: input.transform.pivot,
    };
  }

  const componentNodeMap = new Map<string, THREE.Group>();
  const componentById = new Map(input.components.map((c) => [c.id, c]));

  if (input.components.length > 0 && options.includeJoints) {
    const { byComponentId, unassigned } = partitionBlocksByJointComponent(
      workingBlocks,
      input.components,
      input.groups,
    );
    const hiddenGroupIds = new Set(
      input.groups.filter((g) => !g.visible).map((g) => g.id),
    );
    const ordered = orderComponentsTopologically(input.components);
    const transforms = computeHierarchyWorldTransforms(
      ordered,
      options.includePose ? input.poseRotations : {},
    );

    for (const comp of ordered) {
      const node = new THREE.Group();
      node.name = comp.name;
      jointCount++;

      const parentComp = comp.parentId ? componentById.get(comp.parentId) ?? null : null;
      const t = transforms.get(comp.id);
      if (t) {
        node.position.set(t.localPosition.x, t.localPosition.y, t.localPosition.z);
        node.rotation.order = 'YXZ';
        node.rotation.set(
          THREE.MathUtils.degToRad(t.localRotationDeg.x),
          THREE.MathUtils.degToRad(t.localRotationDeg.y),
          THREE.MathUtils.degToRad(t.localRotationDeg.z),
        );
      } else {
        const parentPivot = parentComp ? parentComp.pivot : { x: 0, y: 0, z: 0 };
        node.position.set(
          comp.pivot.x - parentPivot.x + comp.localOffset.x,
          comp.pivot.y - parentPivot.y + comp.localOffset.y,
          comp.pivot.z - parentPivot.z + comp.localOffset.z,
        );
      }
      node.scale.set(comp.localScale.x, comp.localScale.y, comp.localScale.z);

      const boundSubGroups = getGroupsBoundToComponent(
        input.groups,
        input.components,
        comp.id,
      );

      if (options.embedExtensions) {
        node.userData.mythforgeJoint = {
          componentId: comp.id,
          groupId: comp.groupId,
          boundGroupIds: boundSubGroups.map((g) => g.id),
          kind: comp.kind,
          side: comp.side ?? 'center',
          pivot: comp.pivot,
          enabledAxes: comp.enabledAxes,
          rotationLimits: comp.rotationLimits,
        };
      }

      const rawCompBlocks = byComponentId.get(comp.id);
      if (rawCompBlocks && rawCompBlocks.size > 0 && comp.visible) {
        const visibleCompBlocks = new Map<string, VoxelBlock>();
        for (const [bid, blk] of rawCompBlocks.entries()) {
          if (blk.groupId && hiddenGroupIds.has(blk.groupId)) continue;
          visibleCompBlocks.set(bid, blk);
        }
        if (visibleCompBlocks.size > 0) {
          const built = buildMeshesForBlockSet(
            visibleCompBlocks,
            input.materials,
            matRegistry,
            comp.pivot,
            input.hiddenLayers,
            `${sanitizeNodeName(comp.name)}_Mesh`,
          );
          for (const m of built.meshes) {
            node.add(m);
            meshCount++;
          }
          triangleCount += built.triangles;
          createdGeometries.push(...built.geometries);
        }
      }

      const parentNode =
        comp.parentId && componentNodeMap.has(comp.parentId)
          ? componentNodeMap.get(comp.parentId)!
          : root;
      parentNode.add(node);
      componentNodeMap.set(comp.id, node);
    }

    const visibleUnassigned = new Map<string, VoxelBlock>();
    for (const [bid, blk] of unassigned.entries()) {
      if (blk.groupId && hiddenGroupIds.has(blk.groupId)) continue;
      visibleUnassigned.set(bid, blk);
    }

    if (visibleUnassigned.size > 0) {
      const built = buildMeshesForBlockSet(
        visibleUnassigned,
        input.materials,
        matRegistry,
        input.transform.pivot,
        input.hiddenLayers,
        'Unassigned_Mesh',
      );
      for (const m of built.meshes) {
        root.add(m);
        meshCount++;
      }
      triangleCount += built.triangles;
      createdGeometries.push(...built.geometries);
    }
  } else {
    // Standard Asset Studio export (respecting groups if present or merged)
    const { byGroup, unassigned } = partitionBlocksByGroup(workingBlocks);
    if (input.groups.length > 0 && options.includeJoints) {
      for (const grp of input.groups) {
        if (!grp.visible) continue;
        const gBlocks = byGroup.get(grp.id);
        if (!gBlocks || gBlocks.size === 0) continue;
        const grpNode = new THREE.Group();
        grpNode.name = sanitizeNodeName(grp.name);
        const built = buildMeshesForBlockSet(
          gBlocks,
          input.materials,
          matRegistry,
          input.transform.pivot,
          input.hiddenLayers,
          sanitizeNodeName(grp.name),
        );
        for (const m of built.meshes) {
          grpNode.add(m);
          meshCount++;
        }
        triangleCount += built.triangles;
        createdGeometries.push(...built.geometries);
        root.add(grpNode);
      }
      if (unassigned.size > 0) {
        const built = buildMeshesForBlockSet(
          unassigned,
          input.materials,
          matRegistry,
          input.transform.pivot,
          input.hiddenLayers,
          'Base',
        );
        for (const m of built.meshes) {
          root.add(m);
          meshCount++;
        }
        triangleCount += built.triangles;
        createdGeometries.push(...built.geometries);
      }
    } else {
      const visibleBlocks = new Map<string, VoxelBlock>();
      const hiddenGrpIds = new Set(input.groups.filter((g) => !g.visible).map((g) => g.id));
      for (const [id, b] of workingBlocks.entries()) {
        if (b.groupId && hiddenGrpIds.has(b.groupId)) continue;
        visibleBlocks.set(id, b);
      }
      const built = buildMeshesForBlockSet(
        visibleBlocks,
        input.materials,
        matRegistry,
        input.transform.pivot,
        input.hiddenLayers,
        sanitizeNodeName(input.projectName || 'Model'),
      );
      for (const m of built.meshes) {
        root.add(m);
        meshCount++;
      }
      triangleCount += built.triangles;
      createdGeometries.push(...built.geometries);
    }
  }

  // Connection points / sockets
  if (options.includeConnectionPoints && input.anchors.length > 0) {
    for (const anchor of input.anchors) {
      const socket = new THREE.Object3D();
      socket.name = `Socket_${sanitizeNodeName(anchor.label)}`;
      const parentComp =
        anchor.parentComponentId && componentNodeMap.has(anchor.parentComponentId)
          ? componentById.get(anchor.parentComponentId) ?? null
          : null;
      const parentNode =
        anchor.parentComponentId && componentNodeMap.has(anchor.parentComponentId)
          ? componentNodeMap.get(anchor.parentComponentId)!
          : root;

      const refOrigin = parentComp ? parentComp.pivot : input.transform.pivot;
      socket.position.set(
        anchor.position.x - refOrigin.x,
        anchor.position.y - refOrigin.y,
        anchor.position.z - refOrigin.z,
      );
      if (anchor.rotation) {
        socket.rotation.set(
          THREE.MathUtils.degToRad(anchor.rotation.x),
          THREE.MathUtils.degToRad(anchor.rotation.y),
          THREE.MathUtils.degToRad(anchor.rotation.z),
        );
      }
      if (options.embedExtensions) {
        socket.userData.mythforgeAnchor = {
          id: anchor.id,
          kind: anchor.kind,
          label: anchor.label,
          direction: anchor.direction ?? null,
        };
      }
      parentNode.add(socket);
      anchorCount++;
    }
  }

  let nodeCount = 0;
  root.traverse(() => {
    nodeCount++;
  });

  return {
    root,
    stats: {
      nodeCount,
      meshCount,
      jointCount,
      triangleCount,
      anchorCount,
      optimizedBlocksBefore,
      optimizedBlocksAfter,
    },
    dispose: () => {
      for (const g of createdGeometries) g.dispose();
      matRegistry.dispose();
    },
  };
}

function ensureFileReaderPolyfill(): void {
  if (typeof globalThis.FileReader !== 'undefined') return;
  class NodeFileReader {
    public result: ArrayBuffer | string | null = null;
    public onloadend: (() => void) | null = null;
    readAsArrayBuffer(blob: Blob): void {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.();
      });
    }
    readAsDataURL(blob: Blob): void {
      blob.arrayBuffer().then((buf) => {
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const b64 =
          typeof btoa === 'function'
            ? btoa(binary)
            : Buffer.from(buf).toString('base64');
        const mime = blob.type || 'application/octet-stream';
        this.result = `data:${mime};base64,${b64}`;
        this.onloadend?.();
      });
    }
  }
  (globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReader;
}

let _crcTable: Uint32Array | null = null;
function getCrcTable(): Uint32Array {
  if (_crcTable) return _crcTable;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  _crcTable = table;
  return table;
}

function crc32Bytes(buf: Uint8Array): number {
  const table = getCrcTable();
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32Bytes(buf: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(data, 8);
  const crc = crc32Bytes(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

/**
 * Pure TypeScript uncompressed PNG encoder (RFC 2083 / RFC 1950 store blocks)
 * used solely as a headless Node.js fallback for GLTFExporter texture embedding.
 */
function encodeRgbaToPngBytes(
  rgbaTopDown: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const rowBytes = width * 4;
  const raw = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const dstOff = y * (rowBytes + 1);
    raw[dstOff] = 0; // filter type 0 (None)
    const srcOff = y * rowBytes;
    raw.set(rgbaTopDown.subarray(srcOff, srcOff + rowBytes), dstOff + 1);
  }

  // Wrap raw scanlines in valid zlib stream using uncompressed DEFLATE blocks (max 65535 bytes each)
  const MAX_BLOCK = 65535;
  const numBlocks = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const zlibOut = new Uint8Array(2 + raw.length + numBlocks * 5 + 4);
  zlibOut[0] = 0x78; // CMF
  zlibOut[1] = 0x01; // FLG (no dict, fastest)
  let pos = 2;
  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const len = Math.min(MAX_BLOCK, raw.length - offset);
    const isFinal = b === numBlocks - 1 ? 1 : 0;
    zlibOut[pos++] = isFinal;
    zlibOut[pos++] = len & 0xff;
    zlibOut[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    zlibOut[pos++] = nlen & 0xff;
    zlibOut[pos++] = (nlen >>> 8) & 0xff;
    zlibOut.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }
  const adler = adler32Bytes(raw);
  const zView = new DataView(zlibOut.buffer);
  zView.setUint32(pos, adler, false);

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const cIhdr = makePngChunk('IHDR', ihdr);
  const cIdat = makePngChunk('IDAT', zlibOut);
  const cIend = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.length + cIhdr.length + cIdat.length + cIend.length);
  let p = 0;
  png.set(sig, p);
  p += sig.length;
  png.set(cIhdr, p);
  p += cIhdr.length;
  png.set(cIdat, p);
  p += cIdat.length;
  png.set(cIend, p);
  return png;
}

function ensureNodeCanvasPolyfill(): void {
  if (typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined') return;
  if (typeof globalThis.ImageData === 'undefined') {
    class NodeImageData {
      public data: Uint8ClampedArray;
      public width: number;
      public height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    }
    (globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
  }

  class NodeOffscreenCanvas {
    public width: number;
    public height: number;
    private pixels: Uint8ClampedArray;
    private flipVertical = false;

    constructor(width: number, height: number) {
      this.width = Math.max(1, Math.round(width));
      this.height = Math.max(1, Math.round(height));
      this.pixels = new Uint8ClampedArray(this.width * this.height * 4);
    }

    private ensureBuffer() {
      const expected = Math.max(1, this.width) * Math.max(1, this.height) * 4;
      if (this.pixels.length !== expected) {
        this.pixels = new Uint8ClampedArray(expected);
      }
    }

    getContext(_type: string) {
      const self = this;
      const ctx = {
        fillStyle: '#000000',
        translate: () => {},
        scale: (_sx: number, sy: number) => {
          if (sy < 0) self.flipVertical = !self.flipVertical;
        },
        fillRect: (_x: number, _y: number, _w: number, _h: number) => {
          self.ensureBuffer();
          const hex = ctx.fillStyle.replace('#', '');
          const r = hex.length === 6 ? parseInt(hex.slice(0, 2), 16) : 0;
          const g = hex.length === 6 ? parseInt(hex.slice(2, 4), 16) : 0;
          const b = hex.length === 6 ? parseInt(hex.slice(4, 6), 16) : 0;
          for (let i = 0; i < self.pixels.length; i += 4) {
            self.pixels[i] = r;
            self.pixels[i + 1] = g;
            self.pixels[i + 2] = b;
            self.pixels[i + 3] = 255;
          }
        },
        getImageData: (_x: number, _y: number, w: number, h: number) => {
          self.ensureBuffer();
          return {
            data: new Uint8ClampedArray(self.pixels),
            width: w || self.width,
            height: h || self.height,
          };
        },
        putImageData: (imgData: { data: Uint8ClampedArray; width: number; height: number }) => {
          self.ensureBuffer();
          const w = self.width;
          const h = self.height;
          const copyW = Math.min(w, imgData.width);
          const copyH = Math.min(h, imgData.height);
          for (let y = 0; y < copyH; y++) {
            const dstY = self.flipVertical ? h - 1 - y : y;
            const srcOff = y * imgData.width * 4;
            const dstOff = dstY * w * 4;
            self.pixels.set(imgData.data.subarray(srcOff, srcOff + copyW * 4), dstOff);
          }
        },
        drawImage: (
          source: NodeOffscreenCanvas | { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number },
        ) => {
          self.ensureBuffer();
          const srcData =
            source && 'pixels' in source
              ? source.pixels
              : source && 'data' in source && source.data
                ? source.data
                : null;
          if (srcData) {
            const copyLen = Math.min(self.pixels.length, srcData.length);
            self.pixels.set(srcData.subarray(0, copyLen), 0);
          }
        },
      };
      return ctx;
    }

    async convertToBlob(opts?: { type?: string }): Promise<Blob> {
      this.ensureBuffer();
      const pngBytes = encodeRgbaToPngBytes(this.pixels, this.width, this.height);
      const bufferCopy = pngBytes.buffer.slice(
        pngBytes.byteOffset,
        pngBytes.byteOffset + pngBytes.byteLength,
      ) as ArrayBuffer;
      return new Blob([bufferCopy], { type: opts?.type || 'image/png' });
    }
  }

  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas =
    NodeOffscreenCanvas;
}

export async function exportSceneToGltfOrGlb(
  input: ExportSceneInput,
  options: GltfExportOptions,
): Promise<{ data: ArrayBuffer | Record<string, unknown>; stats: BuiltExportStats }> {
  ensureFileReaderPolyfill();
  ensureNodeCanvasPolyfill();
  const built = buildExportSceneGraph(input, options);
  try {
    const exporter = new GLTFExporter();
    const data = await exporter.parseAsync(built.root, {
      binary: options.format === 'glb',
      trs: true,
      onlyVisible: false,
      includeCustomExtensions: options.embedExtensions,
    });
    return {
      data: data as ArrayBuffer | Record<string, unknown>,
      stats: built.stats,
    };
  } finally {
    built.dispose();
  }
}

export function createDefaultGltfOptions(profile: 'game' | 'web'): GltfExportOptions {
  if (profile === 'web') {
    return {
      profile: 'web',
      format: 'glb',
      includeJoints: true,
      includeConnectionPoints: true,
      includePose: false,
      scale: 1,
      optimizeGeometry: true,
      embedExtensions: true,
    };
  }
  return {
    profile: 'game',
    format: 'glb',
    includeJoints: true,
    includeConnectionPoints: true,
    includePose: false,
    scale: 1,
    optimizeGeometry: true,
    embedExtensions: true,
  };
}
