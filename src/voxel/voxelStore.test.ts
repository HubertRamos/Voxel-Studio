import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBuildBlock,
  applyEraseBlocks,
  applyMoveBlocks,
  applyPaintBlocks,
  applyResizeBlock,
  BASE_UNIT_CM,
  computeFacePlacement,
  computeModelBounds,
  computeTotalUnitVolume,
  createBlockMapFromList,
  duplicateBlocks,
  mergeBlocks,
  mirrorSelectionAcrossX,
  subdivideBlocks,
  unitsToCm,
} from './voxelStore';
import { DEFAULT_MATERIAL_ID } from '../materials/materials';

test('spatial unit converts 1 unit = 0.8 cm accurately', () => {
  assert.equal(BASE_UNIT_CM, 0.8);
  assert.equal(unitsToCm(1), 0.8);
  assert.equal(unitsToCm(2), 1.6);
  assert.equal(unitsToCm(4), 3.2);
  assert.equal(unitsToCm(8), 6.4);
  assert.equal(unitsToCm(16), 12.8);
});

test('variable-dimension blocks combine without gaps and reject overlaps', () => {
  let map = createBlockMapFromList([]);

  // Place a 2x4x8 block at (0, 0, 0)
  const r1 = applyBuildBlock(
    map,
    { x: 0, y: 0, z: 0 },
    { w: 2, h: 4, d: 8 },
    '#f59e0b',
    DEFAULT_MATERIAL_ID,
    false,
  );
  assert.equal(r1.changed, true);
  map = r1.nextMap;
  const b1 = map.get(r1.affectedIds[0])!;

  // Snap a 1x1x1 cube flush on +X face of b1
  const placePos = computeFacePlacement({
    isGround: false,
    hitCell: { x: 1, y: 2, z: 3 },
    faceNormal: { x: 1, y: 0, z: 0 },
    anchorBlock: b1,
    buildSize: { w: 1, h: 1, d: 1 },
  });
  assert.deepEqual(placePos, { x: 2, y: 2, z: 3 });

  const r2 = applyBuildBlock(
    map,
    placePos,
    { w: 1, h: 1, d: 1 },
    '#38bdf8',
    'mat_arcane_crystal',
    false,
  );
  assert.equal(r2.changed, true);
  map = r2.nextMap;

  // Attempt overlapping placement at (1, 1, 1) -> must be rejected
  const overlapRes = applyBuildBlock(
    map,
    { x: 1, y: 1, z: 1 },
    { w: 2, h: 2, d: 2 },
    '#ef4444',
    DEFAULT_MATERIAL_ID,
    false,
  );
  assert.equal(overlapRes.changed, false);
  assert.equal(map.size, 2);
});

test('resize modifies W/H/D independently without moving adjacent blocks or causing overlap', () => {
  let map = createBlockMapFromList([
    { id: 'a', x: 0, y: 0, z: 0, w: 2, h: 2, d: 2, color: '#f59e0b', materialId: DEFAULT_MATERIAL_ID },
    { id: 'b', x: 3, y: 0, z: 0, w: 2, h: 2, d: 2, color: '#94a3b8', materialId: 'mat_forged_steel' },
  ]);

  // Resize 'a' width to 3 (touching 'b' flush at x=3) -> succeeds, 'b' stays at x=3
  const okResize = applyResizeBlock(map, 'a', { w: 3, h: 4, d: 2 }, false);
  assert.equal(okResize.changed, true);
  map = okResize.nextMap;
  assert.equal(map.get('a')!.w, 3);
  assert.equal(map.get('a')!.h, 4);
  assert.equal(map.get('b')!.x, 3);

  // Resize 'a' width to 4 -> overlaps 'b' at x=3 -> must be rejected
  const badResize = applyResizeBlock(map, 'a', { w: 4 }, false);
  assert.equal(badResize.changed, false);
  assert.equal(map.get('a')!.w, 3);
});

test('subdivide 4x4x4 into eight 2x2x2 blocks and merge back to 4x4x4 preserving volume and material', () => {
  let map = createBlockMapFromList([
    {
      id: 'big',
      x: 0,
      y: 0,
      z: 0,
      w: 4,
      h: 4,
      d: 4,
      color: '#38bdf8',
      materialId: 'mat_forged_steel',
      groupId: 'grp_blade',
    },
  ]);

  const initialVol = computeTotalUnitVolume(map);
  assert.equal(initialVol, 64);

  const subRes = subdivideBlocks(map, ['big'], false);
  assert.equal(subRes.changed, true);
  map = subRes.nextMap;
  assert.equal(map.size, 8);
  assert.equal(computeTotalUnitVolume(map), 64);

  for (const blk of map.values()) {
    assert.equal(blk.w, 2);
    assert.equal(blk.h, 2);
    assert.equal(blk.d, 2);
    assert.equal(blk.color, '#38bdf8');
    assert.equal(blk.materialId, 'mat_forged_steel');
    assert.equal(blk.groupId, 'grp_blade');
  }

  // Merge all 8 back into 1 block of 4x4x4
  const mergeRes = mergeBlocks(map, Array.from(map.keys()));
  assert.equal(mergeRes.changed, true);
  map = mergeRes.nextMap;
  assert.equal(map.size, 1);
  const merged = Array.from(map.values())[0];
  assert.equal(merged.w, 4);
  assert.equal(merged.h, 4);
  assert.equal(merged.d, 4);
  assert.equal(merged.x, 0);
  assert.equal(merged.y, 0);
  assert.equal(merged.z, 0);
  assert.equal(merged.materialId, 'mat_forged_steel');
  assert.equal(merged.groupId, 'grp_blade');
});

test('X symmetry handles rectangular blocks, symmetric resize, paint, erase, and centered blocks without duplication', () => {
  let map = createBlockMapFromList([]);

  // Build 2x3x2 at x=2 (mirrors to x=-4, w=2)
  const r1 = applyBuildBlock(
    map,
    { x: 2, y: 0, z: 0 },
    { w: 2, h: 3, d: 2 },
    '#f59e0b',
    DEFAULT_MATERIAL_ID,
    true,
  );
  assert.equal(r1.affectedIds.length, 2);
  map = r1.nextMap;

  const primary = map.get(r1.affectedIds[0])!;
  const mirror = map.get(r1.affectedIds[1])!;
  assert.equal(primary.x, 2);
  assert.equal(mirror.x, -4);
  assert.equal(mirror.w, 2);

  // Build centered 2x2x2 at x=-1 (straddles X=0 symmetrically -> no duplicate!)
  const rCenter = applyBuildBlock(
    map,
    { x: -1, y: 0, z: 0 },
    { w: 2, h: 2, d: 2 },
    '#10b981',
    DEFAULT_MATERIAL_ID,
    true,
  );
  assert.equal(rCenter.affectedIds.length, 1);
  map = rCenter.nextMap;
  assert.equal(map.size, 3);

  // Paint primary -> mirror gets painted too
  const paintRes = applyPaintBlocks(map, [primary.id], '#ef4444', 'mat_forged_steel', true);
  assert.equal(paintRes.changed, true);
  map = paintRes.nextMap;
  assert.equal(map.get(mirror.id)!.color, '#ef4444');
  assert.equal(map.get(mirror.id)!.materialId, 'mat_forged_steel');

  // Resize primary -> mirror resizes symmetrically and keeps mirror x = -(x+w)
  const resizeRes = applyResizeBlock(map, primary.id, { w: 4, h: 5 }, true);
  assert.equal(resizeRes.changed, true);
  map = resizeRes.nextMap;
  assert.equal(map.get(primary.id)!.w, 4);
  assert.equal(map.get(mirror.id)!.w, 4);
  assert.equal(map.get(mirror.id)!.x, -6);
  assert.equal(map.get(mirror.id)!.h, 5);

  // Erase primary -> mirror gets erased too
  const eraseRes = applyEraseBlocks(map, [primary.id], true);
  assert.equal(eraseRes.changed, true);
  map = eraseRes.nextMap;
  assert.equal(map.size, 1); // only center block remains
});

test('move, duplicate, mirror selection, and model bounds work accurately', () => {
  let map = createBlockMapFromList([
    { id: 'b1', x: 1, y: 0, z: 0, w: 2, h: 4, d: 2, color: '#f59e0b', materialId: DEFAULT_MATERIAL_ID },
  ]);

  const moveRes = applyMoveBlocks(map, ['b1'], { x: 1, y: 2, z: -1 }, false);
  assert.equal(moveRes.changed, true);
  map = moveRes.nextMap;
  assert.equal(map.get('b1')!.x, 2);
  assert.equal(map.get('b1')!.y, 2);
  assert.equal(map.get('b1')!.z, -1);

  const dupRes = duplicateBlocks(map, ['b1']);
  assert.equal(dupRes.changed, true);
  map = dupRes.nextMap;
  assert.equal(map.size, 2);

  const mirRes = mirrorSelectionAcrossX(map, ['b1']);
  assert.equal(mirRes.changed, true);
  map = mirRes.nextMap;
  assert.equal(map.size, 3);

  const bounds = computeModelBounds(map)!;
  assert.equal(bounds.minX, -4);
  assert.equal(bounds.maxX, 6);
  assert.equal(bounds.width, 10);
});
