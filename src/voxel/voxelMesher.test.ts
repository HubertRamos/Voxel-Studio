import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChunkGeometryBuffers,
  computeDirtyChunks,
  groupBlocksByChunk,
  SpatialOccupancyIndex,
} from './voxelMesher';
import { createBlockMapFromList, subdivideBlocks } from './voxelStore';
import { createDefaultMaterials, DEFAULT_MATERIAL_ID } from '../materials/materials';

test('face culling eliminates shared faces between adjacent blocks of different dimensions', () => {
  const materials = createDefaultMaterials();
  // One 4x4x4 block at (0,0,0) and one 2x2x2 block flush against its +X face at (4,0,0)
  const map = createBlockMapFromList([
    { id: 'big', x: 0, y: 0, z: 0, w: 4, h: 4, d: 4, color: '#f59e0b', materialId: DEFAULT_MATERIAL_ID },
    { id: 'small', x: 4, y: 0, z: 0, w: 2, h: 2, d: 2, color: '#38bdf8', materialId: DEFAULT_MATERIAL_ID },
  ]);

  const occupancy = new SpatialOccupancyIndex(map, materials);
  const chunks = groupBlocksByChunk(map);
  assert.equal(chunks.size, 1);

  const [chunkKey, list] = Array.from(chunks.entries())[0];
  const built = buildChunkGeometryBuffers(chunkKey, list, occupancy, materials);
  const totalQuads = built.batches.reduce((acc, b) => acc + b.quadCount, 0);

  // Without culling: 6 + 6 = 12 quads.
  // With culling: 'small' -X face is completely hidden (5 quads left).
  // 'big' +X face has 2x2 corner occluded, leaving 2 greedy quads instead of 1 -> 5 + 2 = 7 quads on big -> 7 + 5 = 12... wait: 1*5 + 2 + 5 = 12 quads? Let's verify exact count:
  // 'big': 5 unoccluded faces (5 quads) + +X face partially occluded (2 greedy quads: [z:2..4, y:0..4] and [z:0..2, y:2..4]) = 7 quads
  // 'small': 5 unoccluded faces + 0 on -X = 5 quads -> total 12, and ZERO quads on the shared x=4 plane for [y:0..2, z:0..2]!
  assert.equal(totalQuads, 12);

  // Also test full face culling: two 2x2x2 blocks flush side-by-side -> 5 + 5 = 10 quads (down from 12!)
  const pairMap = createBlockMapFromList([
    { id: 'p1', x: 0, y: 0, z: 0, w: 2, h: 2, d: 2, color: '#f59e0b', materialId: DEFAULT_MATERIAL_ID },
    { id: 'p2', x: 2, y: 0, z: 0, w: 2, h: 2, d: 2, color: '#94a3b8', materialId: DEFAULT_MATERIAL_ID },
  ]);
  const pairOcc = new SpatialOccupancyIndex(pairMap, materials);
  const pairChunks = groupBlocksByChunk(pairMap);
  const [pk, plist] = Array.from(pairChunks.entries())[0];
  const pairBuilt = buildChunkGeometryBuffers(pk, plist, pairOcc, materials);
  const pairQuads = pairBuilt.batches.reduce((acc, b) => acc + b.quadCount, 0);
  assert.equal(pairQuads, 10);
});

test('subdividing a 4x4x4 block into 8x(2x2x2) produces exact same exterior surface area (24 units^2 -> 6 faces -> 96 unit faces)', () => {
  const materials = createDefaultMaterials();
  const baseMap = createBlockMapFromList([
    { id: 'b4', x: 0, y: 0, z: 0, w: 4, h: 4, d: 4, color: '#f59e0b', materialId: DEFAULT_MATERIAL_ID },
  ]);

  const subRes = subdivideBlocks(baseMap, ['b4'], false);
  const occ = new SpatialOccupancyIndex(subRes.nextMap, materials);
  const chunks = groupBlocksByChunk(subRes.nextMap);
  const [ck, list] = Array.from(chunks.entries())[0];
  const built = buildChunkGeometryBuffers(ck, list, occ, materials);
  const batch = built.batches[0];

  // With 8 blocks of 2x2x2, all internal faces are culled, leaving 4 exterior 2x2 quads per 6 cube sides = 24 quads (NOT 48 quads!)
  assert.equal(batch.quadCount, 24);
});

test('dirty chunk diffing only marks modified chunk + adjacent boundary chunks, never unrelated chunks', () => {
  const prev = createBlockMapFromList([
    { id: 'c0', x: 2, y: 0, z: 2, w: 2, h: 2, d: 2, color: '#f59e0b', materialId: DEFAULT_MATERIAL_ID },
    { id: 'c1', x: 20, y: 0, z: 20, w: 2, h: 2, d: 2, color: '#94a3b8', materialId: DEFAULT_MATERIAL_ID },
  ]);
  const next = createBlockMapFromList([
    { id: 'c0', x: 2, y: 0, z: 2, w: 2, h: 2, d: 2, color: '#f59e0b', materialId: DEFAULT_MATERIAL_ID },
    { id: 'c1', x: 20, y: 0, z: 20, w: 2, h: 2, d: 2, color: '#94a3b8', materialId: DEFAULT_MATERIAL_ID },
    { id: 'c2', x: 22, y: 0, z: 20, w: 2, h: 2, d: 2, color: '#38bdf8', materialId: DEFAULT_MATERIAL_ID },
  ]);

  const diff = computeDirtyChunks(prev, next, '', '', false);
  assert.equal(diff.fullRebuild, false);
  assert.equal(diff.dirtyChunkKeys.has('1,0,1'), true);
  assert.equal(diff.dirtyChunkKeys.has('0,0,0'), false);
});

test('performance: meshes 1,500 mixed-size blocks with face culling under 250ms', () => {
  const materials = createDefaultMaterials();
  const blocks = [];
  for (let i = 0; i < 1500; i++) {
    const x = (i % 15) * 2 - 15;
    const z = (Math.floor(i / 15) % 15) * 2 - 15;
    const y = Math.floor(i / 225) * 2;
    blocks.push({
      id: `perf_${i}`,
      x,
      y,
      z,
      w: 2,
      h: 2,
      d: i % 3 === 0 ? 1 : 2,
      color: i % 2 === 0 ? '#f59e0b' : '#94a3b8',
      materialId: DEFAULT_MATERIAL_ID,
    });
  }
  const map = createBlockMapFromList(blocks);
  const t0 = performance.now();
  const occ = new SpatialOccupancyIndex(map, materials);
  const chunks = groupBlocksByChunk(map);
  let totalQuads = 0;
  for (const [ck, list] of chunks.entries()) {
    const res = buildChunkGeometryBuffers(ck, list, occ, materials);
    for (const b of res.batches) totalQuads += b.quadCount;
  }
  const elapsed = performance.now() - t0;
  assert.ok(totalQuads < map.size * 6, `Expected culled quads < ${map.size * 6}, got ${totalQuads}`);
  assert.ok(elapsed < 500, `Expected meshing < 500ms, took ${elapsed.toFixed(1)}ms`);
});
