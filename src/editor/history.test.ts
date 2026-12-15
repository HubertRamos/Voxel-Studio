import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './history';
import { applyBuildBlock, applyResizeBlock, createBlockMapFromList } from '../voxel/voxelStore';
import { createDefaultMaterials, DEFAULT_MATERIAL_ID } from '../materials/materials';

test('undo and redo restore variable-size block geometry, materials, groups, and selection', () => {
  const materials = createDefaultMaterials();
  const initialMap = createBlockMapFromList([]);
  const initialGroups = [{ id: 'g1', name: 'Base', visible: true, locked: false }];
  const initialLayers = [{ id: 'layer_default', name: 'Camada Principal', visible: true, locked: false }];

  let hist = createHistory(initialMap, initialGroups, initialLayers, materials, []);
  assert.equal(canUndo(hist), false);

  const build1 = applyBuildBlock(
    initialMap,
    { x: 0, y: 0, z: 0 },
    { w: 2, h: 4, d: 2 },
    '#f59e0b',
    DEFAULT_MATERIAL_ID,
    false,
    'g1',
  );
  const bId = build1.affectedIds[0];
  hist = pushHistory(hist, build1.nextMap, initialGroups, initialLayers, materials, [bId]);

  const resized = applyResizeBlock(build1.nextMap, bId, { w: 4, h: 6 }, false);
  const updatedGroups = [...initialGroups, { id: 'g2', name: 'Lâmina', visible: true, locked: false }];
  hist = pushHistory(hist, resized.nextMap, updatedGroups, initialLayers, materials, [bId]);

  assert.equal(canUndo(hist), true);
  const u1 = undoHistory(hist);
  assert.equal(u1.didChange, true);
  assert.equal(u1.map.get(bId)!.w, 2);
  assert.equal(u1.map.get(bId)!.h, 4);
  assert.equal(u1.groups.length, 1);

  const u2 = undoHistory(u1.history);
  assert.equal(u2.map.size, 0);

  assert.equal(canRedo(u2.history), true);
  const r1 = redoHistory(u2.history);
  assert.equal(r1.map.size, 1);
  assert.equal(r1.map.get(bId)!.w, 2);

  const r2 = redoHistory(r1.history);
  assert.equal(r2.map.get(bId)!.w, 4);
  assert.equal(r2.groups.length, 2);
});
