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
): ExportMaterialRegistry {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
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
      for (const m of matCache.values()) m.dispose();
      for (const t of texCache.values()) t.dispose();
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

  const matRegistry = createExportThreeMaterials(input.materials);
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

export async function exportSceneToGltfOrGlb(
  input: ExportSceneInput,
  options: GltfExportOptions,
): Promise<{ data: ArrayBuffer | Record<string, unknown>; stats: BuiltExportStats }> {
  ensureFileReaderPolyfill();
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
