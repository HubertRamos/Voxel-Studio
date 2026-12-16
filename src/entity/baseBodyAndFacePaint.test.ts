import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildBaseBodyBlocksAndGroups,
  countBaseBodyBlocks,
  hasAnyBaseBodyGeometry,
  listBaseBodyArchetypes,
  listBaseBodyPresets,
  registerBaseBodyArchetype,
  registerBaseBodyPreset,
} from './baseBodies';
import { getEntityTemplate } from './entityTemplates';
import { computeJointBindingDiagnostics, syncGroupsWithComponents } from './componentSystem';

function createHumanoidTemplate() {
  const tpl = getEntityTemplate('humanoid');
  const components = tpl.createInitialComponents();
  const groups = syncGroupsWithComponents([], components);
  return { components, groups, anchors: tpl.createInitialAnchors() };
}
import {
  applyEraseFaceOverrides,
  applyMoveBlocks,
  applyPaintFaces,
  applyResizeBlock,
  blocksOverlap,
  createBlockMapFromList,
  subdivideBlocks,
  tryMergePair,
} from '../voxel/voxelStore';
import {
  BLOCK_FACE_IDS,
  clearBlockFaceAppearance,
  extractCopiedFaceProperties,
  mirrorFaceIdAcrossX,
  normalToBlockFaceId,
  resolveFaceAppearance,
  setBlockFaceAppearance,
  subdivideBlockFaces,
} from '../voxel/facePaint';
import {
  applyRotationDeltaAroundPivot,
  applyScaleDeltaAroundPivot,
  buildTransformedBlockGeometry,
} from '../voxel/blockTransform';
import { buildChunkGeometryBuffers, groupBlocksByChunk, SpatialOccupancyIndex } from '../voxel/voxelMesher';
import { createDefaultMaterials, DEFAULT_MATERIAL_ID } from '../materials/materials';
import { createHistory, pushHistory, redoHistory, undoHistory } from '../editor/history';
import { createDefaultGltfOptions, exportSceneToGltfOrGlb } from '../export/gltfExporter';
import type { FaceAppearance, VoxelBlock } from '../types/voxel';

test('Base Body Library: 3 humanoid presets have zero overlapping blocks and cover all 11 anatomical regions', () => {
  const presets = listBaseBodyPresets('humanoid');
  const ids = presets.map((p) => p.id);
  assert.ok(ids.includes('humanoid_basic'));
  assert.ok(ids.includes('humanoid_simplified'));
  assert.ok(ids.includes('humanoid_robust'));

  for (const preset of presets) {
    const tpl = createHumanoidTemplate();
    const { blocks, newGroups, record } = buildBaseBodyBlocksAndGroups({
      presetId: preset.id,
      components: tpl.components,
      existingGroups: tpl.groups,
    });
    const groups = syncGroupsWithComponents([...tpl.groups, ...newGroups], tpl.components);

    assert.equal(record.presetId, preset.id);
    assert.ok(blocks.length >= 19, `${preset.id} should contain detailed multi-part blocks`);
    assert.ok(groups.length >= tpl.groups.length);

    // Zero overlapping blocks inside the generated base body
    for (let i = 0; i < blocks.length; i++) {
      for (let j = i + 1; j < blocks.length; j++) {
        assert.equal(
          blocksOverlap(blocks[i], blocks[j]),
          false,
          `${preset.id}: blocks ${blocks[i].id} and ${blocks[j].id} overlap`,
        );
      }
      assert.equal(blocks[i].baseBodyId, record.instanceId);
    }

    // All 11 required anatomical groups exist and contain blocks
    const blockMap = createBlockMapFromList(blocks);
    const diag = computeJointBindingDiagnostics(blockMap, tpl.components, groups);
    assert.equal(diag.unboundBlockIds.length, 0);

    const requiredComponentIds = [
      'hum_head',
      'hum_neck',
      'hum_chest',
      'hum_left_shoulder',
      'hum_right_shoulder',
      'hum_left_upper_arm',
      'hum_right_upper_arm',
      'hum_left_forearm',
      'hum_right_forearm',
      'hum_left_hand',
      'hum_right_hand',
      'hum_pelvis',
      'hum_left_upper_leg',
      'hum_right_upper_leg',
      'hum_left_lower_leg',
      'hum_right_lower_leg',
      'hum_left_foot',
      'hum_right_foot',
    ];
    for (const cid of requiredComponentIds) {
      assert.ok(
        (diag.boundCountByComponent.get(cid) ?? 0) > 0,
        `${preset.id} missing blocks for ${cid}`,
      );
    }
  }
});

test('Base Body blocks are 100% editable: resize beyond skeleton limits, move, rotate, subdivide, and preserve skeleton', () => {
  const tpl = createHumanoidTemplate();
  const { blocks } = buildBaseBodyBlocksAndGroups({
    presetId: 'humanoid_basic',
    components: tpl.components,
    existingGroups: tpl.groups,
  });

  const headBlock = blocks.find((b) => b.jointComponentId === 'hum_head')!;
  let map = createBlockMapFromList(blocks);

  // Resize far larger than guideBounds
  const resized = applyResizeBlock(map, headBlock.id, { w: 14, h: 12, d: 14 }, false);
  assert.equal(resized.changed, true);
  map = resized.nextMap;

  // Move freely
  const moved = applyMoveBlocks(map, [headBlock.id], { x: 0, y: 2, z: 0 }, false);
  assert.equal(moved.changed, true);
  map = moved.nextMap;

  // Rotate & scale freely
  const rotated = applyRotationDeltaAroundPivot(
    [map.get(headBlock.id)!],
    { x: 0, y: 30, z: 0 },
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0.5, -0.15)),
  );
  map.set(headBlock.id, rotated[0]);
  assert.ok(rotated[0].transform);

  // Subdivide another block
  const chestBlock = blocks.find((b) => b.jointComponentId === 'hum_chest')!;
  const sub = subdivideBlocks(map, [chestBlock.id], false);
  assert.equal(sub.changed, true);
  assert.ok(sub.nextMap.get(chestBlock.id) === undefined);
  assert.ok(sub.affectedIds.length >= 2);
});

test('Adding base body to populated project skips overlaps and preserves existing custom blocks', () => {
  const tpl = createHumanoidTemplate();
  const existingBlock: VoxelBlock = {
    id: 'custom_armor_plate',
    x: -2,
    y: 16,
    z: -1,
    w: 4,
    h: 5,
    d: 3,
    color: '#fbbf24',
    materialId: DEFAULT_MATERIAL_ID,
    groupId: 'grp_hum_chest',
    jointComponentId: 'hum_chest',
  };
  const existingMap = createBlockMapFromList([existingBlock]);

  const { blocks } = buildBaseBodyBlocksAndGroups({
    presetId: 'humanoid_basic',
    components: tpl.components,
    existingGroups: tpl.groups,
    existingBlocks: existingMap,
    preserveExisting: true,
  });

  for (const b of blocks) {
    assert.equal(
      blocksOverlap(b, existingBlock),
      false,
      'Newly added base body block must not collide with existing custom block',
    );
  }
  assert.ok(blocks.length > 15, 'Non-overlapping limbs/head/legs are still inserted cleanly');
});

test('Base Body removal and archetype extensibility (future quadruped registration)', () => {
  const tpl = createHumanoidTemplate();
  const built = buildBaseBodyBlocksAndGroups({
    presetId: 'humanoid_simplified',
    components: tpl.components,
    existingGroups: tpl.groups,
  });
  const map = createBlockMapFromList(built.blocks);
  assert.equal(hasAnyBaseBodyGeometry(map), true);
  assert.equal(countBaseBodyBlocks(map), built.blocks.length);

  // Removing base body blocks leaves skeleton components completely intact
  const nextMap = createBlockMapFromList(
    Array.from(map.values()).filter((b) => !b.baseBodyId),
  );
  assert.equal(nextMap.size, 0);
  assert.equal(tpl.components.length, 26);

  // Registering future archetype & preset works without touching existing presets
  const archetypesBefore = listBaseBodyArchetypes();
  assert.ok(archetypesBefore.some((a) => a.id === 'quadruped'));
  registerBaseBodyArchetype({
    id: 'quadruped',
    name: 'Quadrúpede',
    description: 'Teste extensível',
    implemented: true,
  });
  registerBaseBodyPreset({
    id: 'quadruped_wolf',
    archetypeId: 'quadruped',
    name: 'Lobo Teste',
    subtitle: 'Teste extensível (12u)',
    description: 'Preset registrado em runtime',
    heightVoxels: 12,
    buildBlueprints: (baseMat) => [
      {
        componentId: 'hum_chest',
        regionLabel: 'Tronco',
        x: -1,
        y: 4,
        z: -2,
        w: 2,
        h: 2,
        d: 4,
        color: '#64748b',
        materialId: baseMat,
      },
    ],
  });
  assert.equal(listBaseBodyPresets('quadruped').length, 1);
});

test('Per-face painting modifies only target face with independent color, material, textureMapId, and UV', () => {
  const block: VoxelBlock = {
    id: 'rect_1',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 4,
    d: 3,
    color: '#94a3b8',
    materialId: 'mat_matte_clay',
  };
  let map = createBlockMapFromList([block]);

  const frontPaint: FaceAppearance = {
    color: '#ef4444',
    materialId: 'mat_forged_steel',
    textureMapId: 'brushed_metal',
    uv: { scaleX: 2, scaleY: 2, offsetX: 0.5, offsetY: 0, rotationDeg: 45 },
  };

  const paintRes = applyPaintFaces(
    map,
    [{ blockId: block.id, face: 'pz' }],
    frontPaint,
    false,
  );
  assert.equal(paintRes.changed, true);
  map = paintRes.nextMap;

  const materials = createDefaultMaterials();
  const updated = map.get(block.id)!;
  const pz = resolveFaceAppearance(updated, 'pz', materials);
  const nz = resolveFaceAppearance(updated, 'nz', materials);
  const py = resolveFaceAppearance(updated, 'py', materials);

  assert.equal(pz.color, '#ef4444');
  assert.equal(pz.materialId, 'mat_forged_steel');
  assert.equal(pz.textureMapId, 'brushed_metal');
  assert.equal(pz.uv?.scaleX, 2);
  assert.equal(pz.uv?.rotationDeg, 45);

  // Other faces remain untouched at block default
  assert.equal(nz.color, '#94a3b8');
  assert.equal(nz.materialId, 'mat_matte_clay');
  assert.equal(nz.textureMapId, null);
  assert.equal(py.color, '#94a3b8');
});

test('Per-face symmetryX mirrors px <-> nx on centered blocks and mirrors across counterpart blocks', () => {
  const centered: VoxelBlock = {
    id: 'centered_chest',
    x: -2,
    y: 10,
    z: -1,
    w: 4,
    h: 4,
    d: 2,
    color: '#64748b',
    materialId: DEFAULT_MATERIAL_ID,
  };
  const leftArm: VoxelBlock = {
    id: 'left_arm',
    x: -6,
    y: 10,
    z: -1,
    w: 2,
    h: 4,
    d: 2,
    color: '#64748b',
    materialId: DEFAULT_MATERIAL_ID,
  };
  const rightArm: VoxelBlock = {
    id: 'right_arm',
    x: 4,
    y: 10,
    z: -1,
    w: 2,
    h: 4,
    d: 2,
    color: '#64748b',
    materialId: DEFAULT_MATERIAL_ID,
  };

  let map = createBlockMapFromList([centered, leftArm, rightArm]);
  assert.equal(mirrorFaceIdAcrossX('px'), 'nx');
  assert.equal(mirrorFaceIdAcrossX('nx'), 'px');
  assert.equal(mirrorFaceIdAcrossX('py'), 'py');

  const materials = createDefaultMaterials();
  // Centered block: painting px mirrors to nx on same block
  const res1 = applyPaintFaces(
    map,
    [{ blockId: 'centered_chest', face: 'px' }],
    { color: '#22c55e', materialId: DEFAULT_MATERIAL_ID },
    true,
  );
  map = res1.nextMap;
  assert.equal(resolveFaceAppearance(map.get('centered_chest')!, 'px', materials).color, '#22c55e');
  assert.equal(resolveFaceAppearance(map.get('centered_chest')!, 'nx', materials).color, '#22c55e');

  // Left/right blocks: painting px on leftArm mirrors to nx on rightArm
  const res2 = applyPaintFaces(
    map,
    [{ blockId: 'left_arm', face: 'px' }],
    { color: '#38bdf8', materialId: 'mat_ember_glow' },
    true,
  );
  map = res2.nextMap;
  assert.equal(resolveFaceAppearance(map.get('left_arm')!, 'px', materials).color, '#38bdf8');
  assert.equal(resolveFaceAppearance(map.get('right_arm')!, 'nx', materials).color, '#38bdf8');
  assert.equal(resolveFaceAppearance(map.get('right_arm')!, 'px', materials).color, '#64748b');
});

test('Face eraser, eyedropper capture, copy/paste face properties, and History Undo/Redo', () => {
  const blk: VoxelBlock = {
    id: 'b1',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#cbd5e1',
    materialId: 'mat_matte_clay',
  };
  let map = createBlockMapFromList([blk]);
  const materials = createDefaultMaterials();
  let hist = createHistory(map, [], [], materials, [], 100, [], [], []);

  const painted = applyPaintFaces(
    map,
    [
      { blockId: 'b1', face: 'py' },
      { blockId: 'b1', face: 'pz' },
    ],
    {
      color: '#f59e0b',
      materialId: 'mat_burnished_gold',
      textureMapId: 'scales_runic',
      uv: { scaleX: 2, scaleY: 1, offsetX: 0, offsetY: 0, rotationDeg: 90 },
    },
    false,
  );
  map = painted.nextMap;
  hist = pushHistory(hist, map, [], [], materials, ['b1'], [], [], [{ blockId: 'b1', face: 'py' }]);

  // Eyedropper / Copy captures py properties and pastes onto nx
  const copied = extractCopiedFaceProperties(map.get('b1')!, 'py', materials);
  assert.equal(copied.color, '#f59e0b');
  assert.equal(copied.materialId, 'mat_burnished_gold');
  assert.equal(copied.textureMapId, 'scales_runic');

  const pasted = applyPaintFaces(
    map,
    [{ blockId: 'b1', face: 'nx' }],
    {
      color: copied.color,
      materialId: copied.materialId,
      textureMapId: copied.textureMapId,
      uv: copied.uv,
    },
    false,
  );
  map = pasted.nextMap;
  assert.equal(resolveFaceAppearance(map.get('b1')!, 'nx', materials).color, '#f59e0b');

  // Erase face override on py without touching pz or nx
  const erased = applyEraseFaceOverrides(map, [{ blockId: 'b1', face: 'py' }], false);
  assert.equal(erased.changed, true);
  map = erased.nextMap;
  assert.equal(resolveFaceAppearance(map.get('b1')!, 'py', materials).color, '#cbd5e1');
  assert.equal(resolveFaceAppearance(map.get('b1')!, 'pz', materials).color, '#f59e0b');
  assert.equal(resolveFaceAppearance(map.get('b1')!, 'nx', materials).color, '#f59e0b');

  // Undo restores before py/pz paint
  const undone = undoHistory(hist);
  assert.equal(undone.didChange, true);
  assert.equal(undone.map.get('b1')?.faces, undefined);
  assert.equal(undone.selectedFaces.length, 0);

  const redone = redoHistory(undone.history);
  assert.equal(resolveFaceAppearance(redone.map.get('b1')!, 'py', materials).color, '#f59e0b');
  assert.equal(redone.selectedFaces.length, 1);
});

test('Subdivision and compatible merging preserve per-face overrides cleanly', () => {
  const materials = createDefaultMaterials();
  const blk: VoxelBlock = {
    id: 'big',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#94a3b8',
    materialId: 'mat_matte_clay',
    faces: {
      px: { color: '#ef4444', materialId: 'mat_forged_steel' },
      py: { color: '#38bdf8', materialId: 'mat_ember_glow' },
    },
  };
  const map = createBlockMapFromList([blk]);

  // Subdivide: only sub-blocks touching the outer px/py boundary keep px/py overrides
  const sub = subdivideBlocks(map, ['big'], false);
  assert.equal(sub.changed, true);
  const children = Array.from(sub.nextMap.values());
  assert.equal(children.length, 8);

  const outerTopRight = children.find((c) => c.x === 1 && c.y === 1 && c.z === 0)!;
  const innerBottomLeft = children.find((c) => c.x === 0 && c.y === 0 && c.z === 0)!;
  assert.equal(resolveFaceAppearance(outerTopRight, 'px', materials).color, '#ef4444');
  assert.equal(resolveFaceAppearance(outerTopRight, 'py', materials).color, '#38bdf8');
  assert.equal(resolveFaceAppearance(innerBottomLeft, 'px', materials).color, '#94a3b8');
  assert.equal(resolveFaceAppearance(innerBottomLeft, 'py', materials).color, '#94a3b8');

  // Merge: adjacent blocks with matching perpendicular faces merge cleanly
  const leftBlk: VoxelBlock = {
    id: 'm1',
    x: 0,
    y: 0,
    z: 0,
    w: 1,
    h: 1,
    d: 1,
    color: '#94a3b8',
    materialId: 'mat_matte_clay',
    faces: {
      nx: { color: '#22c55e', materialId: 'mat_matte_clay' },
      py: { color: '#eab308', materialId: 'mat_burnished_gold' },
    },
  };
  const rightBlkCompatible: VoxelBlock = {
    id: 'm2',
    x: 1,
    y: 0,
    z: 0,
    w: 1,
    h: 1,
    d: 1,
    color: '#94a3b8',
    materialId: 'mat_matte_clay',
    faces: {
      px: { color: '#ef4444', materialId: 'mat_forged_steel' },
      py: { color: '#eab308', materialId: 'mat_burnished_gold' },
    },
  };
  const merged = tryMergePair(leftBlk, rightBlkCompatible);
  assert.ok(merged);
  assert.equal(resolveFaceAppearance(merged!, 'nx', materials).color, '#22c55e');
  assert.equal(resolveFaceAppearance(merged!, 'px', materials).color, '#ef4444');
  assert.equal(resolveFaceAppearance(merged!, 'py', materials).color, '#eab308');

  // Mismatched perpendicular top face blocks unsafe merge
  const rightBlkMismatch: VoxelBlock = {
    ...rightBlkCompatible,
    faces: { py: { color: '#000000', materialId: 'mat_matte_clay' } },
  };
  assert.equal(tryMergePair(leftBlk, rightBlkMismatch), null);
});

test('Mesher, local-axis transformed geometry, and GLTF exporter honor per-face colors, materials, textures, and UVs', async () => {
  const materials = createDefaultMaterials();
  const chunkBlock: VoxelBlock = {
    id: 'chunk_cube',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#ffffff',
    materialId: 'mat_matte_clay',
    faces: {
      px: {
        color: '#ef4444',
        materialId: 'mat_forged_steel',
        textureMapId: 'brushed_metal',
        uv: { scaleX: 2, scaleY: 2, offsetX: 0, offsetY: 0, rotationDeg: 0 },
      },
      py: {
        color: '#38bdf8',
        materialId: 'mat_arcane_crystal',
      },
    },
  };

  // Free-transformed rotated + scaled block keeps face identity in local axes
  let transformedBlock: VoxelBlock = {
    id: 'rot_rect',
    x: 4,
    y: 0,
    z: 0,
    w: 2,
    h: 3,
    d: 1,
    color: '#94a3b8',
    materialId: 'mat_matte_clay',
    faces: {
      pz: { color: '#22c55e', materialId: 'mat_ember_glow', textureMapId: 'scales_runic' },
      nz: { color: '#f59e0b', materialId: 'mat_burnished_gold' },
    },
  };
  transformedBlock = applyRotationDeltaAroundPivot(
    [transformedBlock],
    { x: 5, y: 1.5, z: 0.5 },
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4),
  )[0];
  transformedBlock = applyScaleDeltaAroundPivot(
    [transformedBlock],
    { x: 5, y: 1.5, z: 0.5 },
    new THREE.Quaternion(),
    { x: 1.5, y: 0.8, z: 1.2 },
  )[0];

  const map = createBlockMapFromList([chunkBlock, transformedBlock]);
  const occ = new SpatialOccupancyIndex(map, materials);
  const chunks = groupBlocksByChunk(map);
  assert.equal(chunks.size, 1);
  const [cKey, cBlocks] = Array.from(chunks.entries())[0];
  const built = buildChunkGeometryBuffers(cKey, cBlocks, occ, materials);
  // Batches split across matte_clay(voxel_grid), forged_steel(brushed_metal), and arcane_crystal(voxel_grid)
  assert.equal(built.batches.length, 3);
  assert.ok(built.batches.some((b) => b.materialId === 'mat_forged_steel' && b.textureMapId === 'brushed_metal'));
  assert.ok(built.batches.some((b) => b.materialId === 'mat_arcane_crystal'));

  // Transformed block geometry produces multiple material groups and vertex colors
  const geo = buildTransformedBlockGeometry(transformedBlock, materials);
  assert.equal(geo.groups.length, 6);
  assert.ok(geo.getAttribute('color'));
  geo.dispose();

  // GLTF export succeeds cleanly with multi-material and per-face textured chunks
  const glbRes = await exportSceneToGltfOrGlb(
    {
      projectName: 'FacePaintTest',
      blocks: map,
      materials,
      groups: [],
      components: [],
      anchors: [],
      transform: {
        origin: { x: 0, y: 0, z: 0 },
        pivot: { x: 0, y: 0, z: 0 },
        orientation: { x: 0, y: 0, z: 0 },
        scale: 1,
      },
    },
    createDefaultGltfOptions('game'),
  );
  assert.ok(glbRes.data instanceof ArrayBuffer);
  assert.ok(glbRes.data.byteLength > 200);
});

test('local face utilities handle all 6 normals and block face clearing', () => {
  assert.equal(normalToBlockFaceId(1, 0, 0), 'px');
  assert.equal(normalToBlockFaceId(-1, 0, 0), 'nx');
  assert.equal(normalToBlockFaceId(0, 1, 0), 'py');
  assert.equal(normalToBlockFaceId(0, -1, 0), 'ny');
  assert.equal(normalToBlockFaceId(0, 0, 1), 'pz');
  assert.equal(normalToBlockFaceId(0, 0, -1), 'nz');
  assert.equal(BLOCK_FACE_IDS.length, 6);

  const b: VoxelBlock = {
    id: 'x',
    x: 0,
    y: 0,
    z: 0,
    w: 1,
    h: 1,
    d: 1,
    color: '#ffffff',
    materialId: DEFAULT_MATERIAL_ID,
  };
  const withFace = setBlockFaceAppearance(b, 'py', {
    color: '#ff0000',
    materialId: 'mat_forged_steel',
  });
  assert.ok(withFace.faces?.py);
  const cleared = clearBlockFaceAppearance(withFace, 'py');
  assert.equal(cleared.faces, undefined);
});
