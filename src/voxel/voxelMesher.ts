import * as THREE from 'three';
import type {
  BlockFaceId,
  FaceUvConfig,
  MfsMaterial,
  VoxelBlock,
} from '../types/voxel';
import { getMaterialById } from '../materials/materials';
import { applyUvTransform } from '../materials/textures';
import type { BlockMap } from './voxelStore';
import { blockTransformsMatch, hasBlockTransform } from './blockTransform';
import {
  BLOCK_FACE_IDS,
  blockFacesMatch,
  decodeBatchKey,
  encodeBatchKey,
  faceAppearanceEquals,
  resolveFaceAppearance,
} from './facePaint';
import {
  computeCanonicalFaceUvFromLocalPoint,
  encodeCellTextureMapId,
  hasPaintedCellsOnFace,
} from './faceCellPaint';

export const CHUNK_SIZE = 16;

export interface CellOccupant {
  blockId: string;
  opaque: boolean;
  faceOpaque?: Record<BlockFaceId, boolean>;
  materialId: string;
  color: string;
}

export interface MaterialBatchBuffers {
  materialId: string;
  textureMapId: string | null;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  quadCount: number;
}

export interface ChunkBuildResult {
  chunkKey: string;
  batches: MaterialBatchBuffers[];
}

export function packCellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function chunkCoord(v: number): number {
  return Math.floor(v / CHUNK_SIZE);
}

export function makeChunkKey(cx: number, cy: number, cz: number): string {
  return `${cx},${cy},${cz}`;
}

export function blockOriginChunkKey(b: Pick<VoxelBlock, 'x' | 'y' | 'z'>): string {
  return makeChunkKey(chunkCoord(b.x), chunkCoord(b.y), chunkCoord(b.z));
}

export function collectTouchedChunkKeys(
  b: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>,
  out: Set<string>,
): void {
  const minCx = chunkCoord(b.x - 1);
  const maxCx = chunkCoord(b.x + b.w);
  const minCy = chunkCoord(b.y - 1);
  const maxCy = chunkCoord(b.y + b.h);
  const minCz = chunkCoord(b.z - 1);
  const maxCz = chunkCoord(b.z + b.d);

  for (let cy = minCy; cy <= maxCy; cy++) {
    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        out.add(makeChunkKey(cx, cy, cz));
      }
    }
  }
}

export class SpatialOccupancyIndex {
  private cells = new Map<string, CellOccupant>();

  constructor(
    blocks: BlockMap,
    materials: MfsMaterial[],
    hiddenGroups?: Set<string>,
    hiddenLayers?: Set<string>,
  ) {
    for (const block of blocks.values()) {
      if (hasBlockTransform(block)) continue;
      if (block.groupId && hiddenGroups?.has(block.groupId)) continue;
      if (block.layerId && hiddenLayers?.has(block.layerId)) continue;

      const mat = getMaterialById(materials, block.materialId);
      const baseOpaque = mat.opacity >= 0.999;

      let faceOpaque: Record<BlockFaceId, boolean> | undefined;
      if (block.faces) {
        let allEqual = true;
        const map: Record<BlockFaceId, boolean> = {
          px: baseOpaque,
          nx: baseOpaque,
          py: baseOpaque,
          ny: baseOpaque,
          pz: baseOpaque,
          nz: baseOpaque,
        };
        for (const f of BLOCK_FACE_IDS) {
          const resolved = resolveFaceAppearance(block, f, materials);
          map[f] = resolved.opacity >= 0.999;
          if (map[f] !== baseOpaque) {
            allEqual = false;
          }
        }
        if (!allEqual) {
          faceOpaque = map;
        }
      }

      const occupant: CellOccupant = {
        blockId: block.id,
        opaque: faceOpaque ? false : baseOpaque,
        ...(faceOpaque ? { faceOpaque } : {}),
        materialId: mat.id,
        color: block.color,
      };

      for (let iy = block.y; iy < block.y + block.h; iy++) {
        for (let iz = block.z; iz < block.z + block.d; iz++) {
          for (let ix = block.x; ix < block.x + block.w; ix++) {
            this.cells.set(packCellKey(ix, iy, iz), occupant);
          }
        }
      }
    }
  }

  public get(x: number, y: number, z: number): CellOccupant | undefined {
    return this.cells.get(packCellKey(x, y, z));
  }
}

interface FaceDef {
  faceId: BlockFaceId;
  oppositeFaceId: BlockFaceId;
  axis: 'x' | 'y' | 'z';
  dir: 1 | -1;
  nx: number;
  ny: number;
  nz: number;
}

const FACES: FaceDef[] = [
  { faceId: 'px', oppositeFaceId: 'nx', axis: 'x', dir: 1, nx: 1, ny: 0, nz: 0 },
  { faceId: 'nx', oppositeFaceId: 'px', axis: 'x', dir: -1, nx: -1, ny: 0, nz: 0 },
  { faceId: 'py', oppositeFaceId: 'ny', axis: 'y', dir: 1, nx: 0, ny: 1, nz: 0 },
  { faceId: 'ny', oppositeFaceId: 'py', axis: 'y', dir: -1, nx: 0, ny: -1, nz: 0 },
  { faceId: 'pz', oppositeFaceId: 'nz', axis: 'z', dir: 1, nx: 0, ny: 0, nz: 1 },
  { faceId: 'nz', oppositeFaceId: 'pz', axis: 'z', dir: -1, nx: 0, ny: 0, nz: -1 },
];

interface MutableBatch {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
  vertexCount: number;
}

const _tempColor = new THREE.Color();

function shouldCullFaceUnit(
  self: VoxelBlock,
  selfOpaque: boolean,
  selfMaterialId: string,
  selfColor: string,
  oppositeFaceId: BlockFaceId,
  neighbor: CellOccupant | undefined,
): boolean {
  if (!neighbor) return false;
  if (neighbor.blockId === self.id) return true;
  const neighborFaceOpaque = neighbor.faceOpaque
    ? neighbor.faceOpaque[oppositeFaceId]
    : neighbor.opaque;
  if (neighborFaceOpaque) return true;
  if (
    !selfOpaque &&
    neighbor.materialId === selfMaterialId &&
    neighbor.color === selfColor
  ) {
    return true;
  }
  return false;
}

function appendFaceQuads(
  batch: MutableBatch,
  block: VoxelBlock,
  selfOpaque: boolean,
  selfMaterialId: string,
  selfColor: string,
  occupancy: SpatialOccupancyIndex,
  face: FaceDef,
  r: number,
  g: number,
  b: number,
  uvConfig?: FaceUvConfig,
  useCanonicalCellUv = false,
): void {
  let uLen = 1;
  let vLen = 1;
  if (face.axis === 'x') {
    uLen = block.d;
    vLen = block.h;
  } else if (face.axis === 'y') {
    uLen = block.w;
    vLen = block.d;
  } else {
    uLen = block.w;
    vLen = block.h;
  }

  const mask = new Uint8Array(uLen * vLen);
  let visibleCount = 0;

  for (let v = 0; v < vLen; v++) {
    for (let u = 0; u < uLen; u++) {
      let qx = block.x;
      let qy = block.y;
      let qz = block.z;

      if (face.axis === 'x') {
        qx = face.dir > 0 ? block.x + block.w : block.x - 1;
        qy = block.y + v;
        qz = block.z + u;
      } else if (face.axis === 'y') {
        qx = block.x + u;
        qy = face.dir > 0 ? block.y + block.h : block.y - 1;
        qz = block.z + v;
      } else {
        qx = block.x + u;
        qy = block.y + v;
        qz = face.dir > 0 ? block.z + block.d : block.z - 1;
      }

      const neighbor = occupancy.get(qx, qy, qz);
      if (
        !shouldCullFaceUnit(
          block,
          selfOpaque,
          selfMaterialId,
          selfColor,
          face.oppositeFaceId,
          neighbor,
        )
      ) {
        mask[v * uLen + u] = 1;
        visibleCount++;
      }
    }
  }

  if (visibleCount === 0) return;

  const emitRect = (u0: number, v0: number, w: number, h: number) => {
    const baseVertex = batch.vertexCount;
    const u1 = u0 + w;
    const v1 = v0 + h;

    let p0: [number, number, number];
    let p1: [number, number, number];
    let p2: [number, number, number];
    let p3: [number, number, number];

    if (face.axis === 'x') {
      const px = face.dir > 0 ? block.x + block.w : block.x;
      const y0 = block.y + v0;
      const y1 = block.y + v1;
      const z0 = block.z + u0;
      const z1 = block.z + u1;
      if (face.dir > 0) {
        p0 = [px, y0, z1];
        p1 = [px, y0, z0];
        p2 = [px, y1, z0];
        p3 = [px, y1, z1];
      } else {
        p0 = [px, y0, z0];
        p1 = [px, y0, z1];
        p2 = [px, y1, z1];
        p3 = [px, y1, z0];
      }
    } else if (face.axis === 'y') {
      const py = face.dir > 0 ? block.y + block.h : block.y;
      const x0 = block.x + u0;
      const x1 = block.x + u1;
      const z0 = block.z + v0;
      const z1 = block.z + v1;
      if (face.dir > 0) {
        p0 = [x0, py, z1];
        p1 = [x1, py, z1];
        p2 = [x1, py, z0];
        p3 = [x0, py, z0];
      } else {
        p0 = [x0, py, z0];
        p1 = [x1, py, z0];
        p2 = [x1, py, z1];
        p3 = [x0, py, z1];
      }
    } else {
      const pz = face.dir > 0 ? block.z + block.d : block.z;
      const x0 = block.x + u0;
      const x1 = block.x + u1;
      const y0 = block.y + v0;
      const y1 = block.y + v1;
      if (face.dir > 0) {
        p0 = [x0, y0, pz];
        p1 = [x1, y0, pz];
        p2 = [x1, y1, pz];
        p3 = [x0, y1, pz];
      } else {
        p0 = [x1, y0, pz];
        p1 = [x0, y0, pz];
        p2 = [x0, y1, pz];
        p3 = [x1, y1, pz];
      }
    }

    batch.positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2],
    );

    for (let i = 0; i < 4; i++) {
      batch.normals.push(face.nx, face.ny, face.nz);
      batch.colors.push(r, g, b);
    }

    if (useCanonicalCellUv) {
      const cx = block.x + block.w / 2;
      const cy = block.y + block.h / 2;
      const cz = block.z + block.d / 2;
      const uv0 = computeCanonicalFaceUvFromLocalPoint(block, face.faceId, {
        x: p0[0] - cx,
        y: p0[1] - cy,
        z: p0[2] - cz,
      });
      const uv1 = computeCanonicalFaceUvFromLocalPoint(block, face.faceId, {
        x: p1[0] - cx,
        y: p1[1] - cy,
        z: p1[2] - cz,
      });
      const uv2 = computeCanonicalFaceUvFromLocalPoint(block, face.faceId, {
        x: p2[0] - cx,
        y: p2[1] - cy,
        z: p2[2] - cz,
      });
      const uv3 = computeCanonicalFaceUvFromLocalPoint(block, face.faceId, {
        x: p3[0] - cx,
        y: p3[1] - cy,
        z: p3[2] - cz,
      });
      batch.uvs.push(
        uv0.u, uv0.v,
        uv1.u, uv1.v,
        uv2.u, uv2.v,
        uv3.u, uv3.v,
      );
    } else if (uvConfig) {
      const nu0 = u0 / uLen;
      const nu1 = u1 / uLen;
      const nv0 = v0 / vLen;
      const nv1 = v1 / vLen;
      const [t0u, t0v] = applyUvTransform(nu0, nv0, uvConfig);
      const [t1u, t1v] = applyUvTransform(nu1, nv0, uvConfig);
      const [t2u, t2v] = applyUvTransform(nu1, nv1, uvConfig);
      const [t3u, t3v] = applyUvTransform(nu0, nv1, uvConfig);
      batch.uvs.push(
        t0u * uLen, t0v * vLen,
        t1u * uLen, t1v * vLen,
        t2u * uLen, t2v * vLen,
        t3u * uLen, t3v * vLen,
      );
    } else {
      // World-space aligned unit UVs so subdivision/merging preserves identical visuals
      const uvU0 = (face.axis === 'x' ? block.z : block.x) + u0;
      const uvU1 = uvU0 + w;
      const uvV0 = (face.axis === 'y' ? block.z : block.y) + v0;
      const uvV1 = uvV0 + h;
      batch.uvs.push(uvU0, uvV0, uvU1, uvV0, uvU1, uvV1, uvU0, uvV1);
    }

    batch.indices.push(
      baseVertex,
      baseVertex + 1,
      baseVertex + 2,
      baseVertex,
      baseVertex + 2,
      baseVertex + 3,
    );
    batch.vertexCount += 4;
  };

  if (visibleCount === uLen * vLen) {
    emitRect(0, 0, uLen, vLen);
    return;
  }

  for (let v = 0; v < vLen; v++) {
    for (let u = 0; u < uLen; u++) {
      if (mask[v * uLen + u] === 0) continue;

      let rw = 1;
      while (u + rw < uLen && mask[v * uLen + u + rw] === 1) {
        rw++;
      }

      let rh = 1;
      outer: while (v + rh < vLen) {
        for (let k = 0; k < rw; k++) {
          if (mask[(v + rh) * uLen + u + k] === 0) {
            break outer;
          }
        }
        rh++;
      }

      for (let dv = 0; dv < rh; dv++) {
        for (let du = 0; du < rw; du++) {
          mask[(v + dv) * uLen + u + du] = 0;
        }
      }

      emitRect(u, v, rw, rh);
    }
  }
}

export function groupBlocksByChunk(
  blocks: BlockMap,
  hiddenGroups?: Set<string>,
  hiddenLayers?: Set<string>,
): Map<string, VoxelBlock[]> {
  const chunks = new Map<string, VoxelBlock[]>();
  for (const block of blocks.values()) {
    if (hasBlockTransform(block)) continue;
    if (block.groupId && hiddenGroups?.has(block.groupId)) continue;
    if (block.layerId && hiddenLayers?.has(block.layerId)) continue;
    const cKey = blockOriginChunkKey(block);
    let list = chunks.get(cKey);
    if (!list) {
      list = [];
      chunks.set(cKey, list);
    }
    list.push(block);
  }
  return chunks;
}

export function buildChunkGeometryBuffers(
  chunkKey: string,
  chunkBlocks: VoxelBlock[],
  occupancy: SpatialOccupancyIndex,
  materials: MfsMaterial[],
): ChunkBuildResult {
  const batchMap = new Map<string, MutableBatch>();

  for (const block of chunkBlocks) {
    for (const face of FACES) {
      const resolved = resolveFaceAppearance(block, face.faceId, materials);
      const useCellTexture = resolved.hasPaintedCells;
      const effectiveTexId = useCellTexture
        ? encodeCellTextureMapId(block.id, face.faceId)
        : resolved.textureMapId;
      const batchKey = encodeBatchKey(resolved.materialId, effectiveTexId);

      let batch = batchMap.get(batchKey);
      if (!batch) {
        batch = {
          positions: [],
          normals: [],
          uvs: [],
          colors: [],
          indices: [],
          vertexCount: 0,
        };
        batchMap.set(batchKey, batch);
      }

      let cr = 1;
      let cg = 1;
      let cb = 1;
      if (!useCellTexture) {
        _tempColor.set(resolved.color);
        cr = _tempColor.r;
        cg = _tempColor.g;
        cb = _tempColor.b;
      }
      const selfOpaque = resolved.opacity >= 0.999;

      appendFaceQuads(
        batch,
        block,
        selfOpaque,
        resolved.materialId,
        resolved.color,
        occupancy,
        face,
        cr,
        cg,
        cb,
        resolved.uv,
        useCellTexture,
      );
    }
  }

  const batches: MaterialBatchBuffers[] = [];
  for (const [batchKey, b] of batchMap.entries()) {
    if (b.indices.length === 0) continue;
    const { materialId, textureMapId } = decodeBatchKey(batchKey);
    batches.push({
      materialId,
      textureMapId,
      positions: new Float32Array(b.positions),
      normals: new Float32Array(b.normals),
      uvs: new Float32Array(b.uvs),
      colors: new Float32Array(b.colors),
      indices: new Uint32Array(b.indices),
      quadCount: b.vertexCount / 4,
    });
  }

  return { chunkKey, batches };
}

function blocksMatch(a: VoxelBlock, b: VoxelBlock): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.z === b.z &&
    a.w === b.w &&
    a.h === b.h &&
    a.d === b.d &&
    a.color === b.color &&
    a.materialId === b.materialId &&
    a.groupId === b.groupId &&
    a.layerId === b.layerId &&
    (a.baseBodyId ?? null) === (b.baseBodyId ?? null) &&
    blockTransformsMatch(a.transform, b.transform) &&
    blockFacesMatch(a.faces, b.faces)
  );
}

export interface CellTextureDirtyFace {
  blockId: string;
  face: BlockFaceId;
}

/**
 * Checks whether the difference between prevBlk and nextBlk is STRICTLY inside already-cell-textured
 * faces (meaning we can update those faces' GPU textures in-place with ZERO geometry rebuild).
 */
export function getCellTextureOnlyDiffFaces(
  prevBlk: VoxelBlock,
  nextBlk: VoxelBlock,
): BlockFaceId[] | null {
  if (
    prevBlk.x !== nextBlk.x ||
    prevBlk.y !== nextBlk.y ||
    prevBlk.z !== nextBlk.z ||
    prevBlk.w !== nextBlk.w ||
    prevBlk.h !== nextBlk.h ||
    prevBlk.d !== nextBlk.d ||
    prevBlk.color !== nextBlk.color ||
    prevBlk.materialId !== nextBlk.materialId ||
    prevBlk.groupId !== nextBlk.groupId ||
    prevBlk.layerId !== nextBlk.layerId ||
    (prevBlk.baseBodyId ?? null) !== (nextBlk.baseBodyId ?? null) ||
    !blockTransformsMatch(prevBlk.transform, nextBlk.transform)
  ) {
    return null;
  }

  const changedCellFaces: BlockFaceId[] = [];
  for (const face of BLOCK_FACE_IDS) {
    const pf = prevBlk.faces?.[face];
    const nf = nextBlk.faces?.[face];
    if (faceAppearanceEquals(pf, nf)) continue;

    // Both before and after MUST already be cell-textured with the same base materialId
    // so the existing mesh batch/material slot stays identical and only texture pixels update.
    if (!hasPaintedCellsOnFace(pf) || !hasPaintedCellsOnFace(nf)) {
      return null;
    }
    if ((pf?.materialId ?? prevBlk.materialId) !== (nf?.materialId ?? nextBlk.materialId)) {
      return null;
    }
    changedCellFaces.push(face);
  }
  return changedCellFaces;
}

export function computeDirtyChunks(
  prevBlocks: BlockMap,
  nextBlocks: BlockMap,
  prevHiddenKey: string,
  nextHiddenKey: string,
  materialsChanged: boolean,
): {
  fullRebuild: boolean;
  dirtyChunkKeys: Set<string>;
  cellTextureOnlyFaces: CellTextureDirtyFace[];
} {
  if (materialsChanged || prevHiddenKey !== nextHiddenKey) {
    const allChunks = new Set<string>();
    for (const b of prevBlocks.values()) allChunks.add(blockOriginChunkKey(b));
    for (const b of nextBlocks.values()) allChunks.add(blockOriginChunkKey(b));
    return { fullRebuild: true, dirtyChunkKeys: allChunks, cellTextureOnlyFaces: [] };
  }

  const dirty = new Set<string>();
  const cellTextureOnlyFaces: CellTextureDirtyFace[] = [];

  for (const [id, prevBlk] of prevBlocks.entries()) {
    const nextBlk = nextBlocks.get(id);
    if (!nextBlk) {
      collectTouchedChunkKeys(prevBlk, dirty);
    } else if (!blocksMatch(prevBlk, nextBlk)) {
      const cellOnly = getCellTextureOnlyDiffFaces(prevBlk, nextBlk);
      if (cellOnly && cellOnly.length > 0) {
        for (const face of cellOnly) {
          cellTextureOnlyFaces.push({ blockId: id, face });
        }
      } else {
        collectTouchedChunkKeys(prevBlk, dirty);
        collectTouchedChunkKeys(nextBlk, dirty);
      }
    }
  }

  for (const [id, nextBlk] of nextBlocks.entries()) {
    if (!prevBlocks.has(id)) {
      collectTouchedChunkKeys(nextBlk, dirty);
    }
  }

  return { fullRebuild: false, dirtyChunkKeys: dirty, cellTextureOnlyFaces };
}
