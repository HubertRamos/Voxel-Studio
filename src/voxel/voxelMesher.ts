import * as THREE from 'three';
import type { MfsMaterial, VoxelBlock } from '../types/voxel';
import { getMaterialById } from '../materials/materials';
import type { BlockMap } from './voxelStore';
import { blockTransformsMatch, hasBlockTransform } from './blockTransform';

export const CHUNK_SIZE = 16;

export interface CellOccupant {
  blockId: string;
  opaque: boolean;
  materialId: string;
  color: string;
}

export interface MaterialBatchBuffers {
  materialId: string;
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
      const occupant: CellOccupant = {
        blockId: block.id,
        opaque: mat.opacity >= 0.999,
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
  axis: 'x' | 'y' | 'z';
  dir: 1 | -1;
  nx: number;
  ny: number;
  nz: number;
}

const FACES: FaceDef[] = [
  { axis: 'x', dir: 1, nx: 1, ny: 0, nz: 0 },
  { axis: 'x', dir: -1, nx: -1, ny: 0, nz: 0 },
  { axis: 'y', dir: 1, nx: 0, ny: 1, nz: 0 },
  { axis: 'y', dir: -1, nx: 0, ny: -1, nz: 0 },
  { axis: 'z', dir: 1, nx: 0, ny: 0, nz: 1 },
  { axis: 'z', dir: -1, nx: 0, ny: 0, nz: -1 },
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
  neighbor: CellOccupant | undefined,
): boolean {
  if (!neighbor) return false;
  if (neighbor.blockId === self.id) return true;
  if (neighbor.opaque) return true;
  if (!selfOpaque && neighbor.materialId === self.materialId && neighbor.color === self.color) {
    return true;
  }
  return false;
}

function appendFaceQuads(
  batch: MutableBatch,
  block: VoxelBlock,
  selfOpaque: boolean,
  occupancy: SpatialOccupancyIndex,
  face: FaceDef,
  r: number,
  g: number,
  b: number,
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
      if (!shouldCullFaceUnit(block, selfOpaque, neighbor)) {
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

    // 4 vertices in counter-clockwise winding order looking against normal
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
        // +X normal: look from +X -> Z goes left, Y goes up
        p0 = [px, y0, z1];
        p1 = [px, y0, z0];
        p2 = [px, y1, z0];
        p3 = [px, y1, z1];
      } else {
        // -X normal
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
        // +Y normal
        p0 = [x0, py, z1];
        p1 = [x1, py, z1];
        p2 = [x1, py, z0];
        p3 = [x0, py, z0];
      } else {
        // -Y normal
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
        // +Z normal
        p0 = [x0, y0, pz];
        p1 = [x1, y0, pz];
        p2 = [x1, y1, pz];
        p3 = [x0, y1, pz];
      } else {
        // -Z normal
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

    // World-space aligned unit UVs so subdivision/merging preserves identical visuals
    const uvU0 = (face.axis === 'x' ? block.z : block.x) + u0;
    const uvU1 = uvU0 + w;
    const uvV0 = (face.axis === 'y' ? block.z : block.y) + v0;
    const uvV1 = uvV0 + h;
    batch.uvs.push(uvU0, uvV0, uvU1, uvV0, uvU1, uvV1, uvU0, uvV1);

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

  // 2D greedy rectangle merge across exposed face mask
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
    const mat = getMaterialById(materials, block.materialId);
    const selfOpaque = mat.opacity >= 0.999;

    let batch = batchMap.get(mat.id);
    if (!batch) {
      batch = {
        positions: [],
        normals: [],
        uvs: [],
        colors: [],
        indices: [],
        vertexCount: 0,
      };
      batchMap.set(mat.id, batch);
    }

    _tempColor.set(block.color);
    const cr = _tempColor.r;
    const cg = _tempColor.g;
    const cb = _tempColor.b;

    for (const face of FACES) {
      appendFaceQuads(batch, block, selfOpaque, occupancy, face, cr, cg, cb);
    }
  }

  const batches: MaterialBatchBuffers[] = [];
  for (const [materialId, b] of batchMap.entries()) {
    if (b.indices.length === 0) continue;
    batches.push({
      materialId,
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
    blockTransformsMatch(a.transform, b.transform)
  );
}

export function computeDirtyChunks(
  prevBlocks: BlockMap,
  nextBlocks: BlockMap,
  prevHiddenKey: string,
  nextHiddenKey: string,
  materialsChanged: boolean,
): { fullRebuild: boolean; dirtyChunkKeys: Set<string> } {
  if (materialsChanged || prevHiddenKey !== nextHiddenKey) {
    const allChunks = new Set<string>();
    for (const b of prevBlocks.values()) allChunks.add(blockOriginChunkKey(b));
    for (const b of nextBlocks.values()) allChunks.add(blockOriginChunkKey(b));
    return { fullRebuild: true, dirtyChunkKeys: allChunks };
  }

  const dirty = new Set<string>();

  for (const [id, prevBlk] of prevBlocks.entries()) {
    const nextBlk = nextBlocks.get(id);
    if (!nextBlk) {
      collectTouchedChunkKeys(prevBlk, dirty);
    } else if (!blocksMatch(prevBlk, nextBlk)) {
      collectTouchedChunkKeys(prevBlk, dirty);
      collectTouchedChunkKeys(nextBlk, dirty);
    }
  }

  for (const [id, nextBlk] of nextBlocks.entries()) {
    if (!prevBlocks.has(id)) {
      collectTouchedChunkKeys(nextBlk, dirty);
    }
  }

  return { fullRebuild: false, dirtyChunkKeys: dirty };
}
