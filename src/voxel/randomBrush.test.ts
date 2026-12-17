import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  MfsMaterial,
  RandomBrushHitContext,
  RandomBrushSettings,
  VoxelBlock,
} from '../types/voxel';
import { createDefaultMaterials } from '../materials/materials';
import { createDefaultColorStudioState } from '../materials/colorSystem';
import {
  createBlockMapFromList,
  blocksOverlap,
} from './voxelStore';
import { hasBlockTransform } from './blockTransform';
import {
  createHistory,
  pushHistory,
  undoHistory,
  redoHistory,
} from '../editor/history';
import {
  createEmptyProject,
  exportToMfsJson,
  parseMfsFile,
} from '../project/mfsFormat';
import {
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
} from '../export/gltfExporter';
import {
  applyRandomBrushPlan,
  computeEffectiveBrushRadius,
  computeRandomBrushPlan,
  createDefaultRandomBrushSettings,
  DEFAULT_FAVORITE_BRUSH_BLOCKS,
  generateDistributionPreviewPoints,
  getRandomBrushOperation,
  nextDeterministicSeed,
  registerRandomBrushOperation,
  type RandomBrushExecutionContext,
} from './randomBrush';

function makeHit(
  x = 0,
  y = 0,
  z = 0,
  nx = 0,
  ny = 1,
  nz = 0,
  isGround = true,
): RandomBrushHitContext {
  return {
    worldPoint: { x, y, z },
    faceNormal: { x: nx, y: ny, z: nz },
    hitCell: { x: Math.round(x), y: Math.round(y), z: Math.round(z) },
    blockId: null,
    faceId: null,
    isGround,
  };
}

function makeCtx(
  blocks: VoxelBlock[],
  settings: RandomBrushSettings,
  overrides: Partial<RandomBrushExecutionContext> = {},
): RandomBrushExecutionContext {
  const materials: MfsMaterial[] = createDefaultMaterials();
  return {
    map: createBlockMapFromList(blocks),
    hit: makeHit(),
    settings,
    materials,
    colorStudio: createDefaultColorStudioState(),
    activeColor: '#f59e0b',
    activeMaterialId: 'mat_stone',
    selectedIds: [],
    favoriteBlocks: DEFAULT_FAVORITE_BRUSH_BLOCKS,
    defaultCellCols: 4,
    defaultCellRows: 4,
    ...overrides,
  };
}

test('1. Varied-dimension block placement respects bounds and overlap avoidance', () => {
  const existing: VoxelBlock = {
    id: 'base_1',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 1,
    d: 2,
    color: '#64748b',
    materialId: 'mat_stone',
  };

  const settings = createDefaultRandomBrushSettings('#f59e0b');
  settings.operation = 'place';
  settings.radius = 5;
  settings.intensity = 1;
  settings.density = 1;
  settings.place = {
    ...settings.place,
    sourceMode: 'random_dimensions',
    minCount: 4,
    maxCount: 8,
    minW: 1,
    maxW: 3,
    minH: 1,
    maxH: 3,
    minD: 1,
    maxD: 3,
    placementProbability: 1,
    allowOverlap: false,
    randomRotation: false,
  };

  const plan = computeRandomBrushPlan(makeCtx([existing], settings));
  assert.ok(plan.addBlocks.length >= 2, 'Expected placed blocks');

  const applied = applyRandomBrushPlan(createBlockMapFromList([existing]), plan);
  assert.equal(applied.changed, true);
  assert.equal(applied.addedIds.length, plan.addBlocks.length);

  // Verify no new block overlaps existing block or any sibling placed block
  const allBlocks = Array.from(applied.nextMap.values());
  for (let i = 0; i < allBlocks.length; i++) {
    for (let j = i + 1; j < allBlocks.length; j++) {
      assert.equal(
        blocksOverlap(allBlocks[i], allBlocks[j]),
        false,
        `Blocks ${allBlocks[i].id} and ${allBlocks[j].id} must not overlap`,
      );
    }
  }
});

test('2. Rectangular block placement (w != h != d) and rotated blocks work seamlessly', () => {
  const settings = createDefaultRandomBrushSettings('#22c55e');
  settings.operation = 'place';
  settings.radius = 6;
  settings.intensity = 1;
  settings.density = 1;
  settings.place = {
    ...settings.place,
    sourceMode: 'random_dimensions',
    minCount: 4,
    maxCount: 6,
    minW: 1,
    maxW: 1,
    minH: 2,
    maxH: 3,
    minD: 4,
    maxD: 4,
    randomRotation: true,
    maxRotationDeg: 35,
    placementProbability: 1,
    allowOverlap: false,
  };

  const plan = computeRandomBrushPlan(makeCtx([], settings));
  assert.ok(plan.addBlocks.length >= 1);
  for (const blk of plan.addBlocks) {
    assert.equal(blk.w, 1);
    assert.ok(blk.h >= 2 && blk.h <= 3);
    assert.equal(blk.d, 4);
    assert.ok(hasBlockTransform(blk), 'Rotated placed block must store transform');
  }
});

test('3. Block removal handles surface vs volumetric depth and preserves protected materials without breaking neighbors', () => {
  // Build a 3x2x3 stack of 1x1x1 blocks centered around (0..2, 0..1, 0..2)
  const blocks: VoxelBlock[] = [];
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 3; x++) {
      for (let z = 0; z < 3; z++) {
        blocks.push({
          id: `b_${x}_${y}_${z}`,
          x,
          y,
          z,
          w: 1,
          h: 1,
          d: 1,
          color: '#94a3b8',
          materialId: x === 0 && y === 1 && z === 0 ? 'mat_gold' : 'mat_stone',
        });
      }
    }
  }

  // Case A: preserve mat_gold and target top surface
  const settings = createDefaultRandomBrushSettings();
  settings.operation = 'remove';
  settings.radius = 4;
  settings.intensity = 1;
  settings.density = 1;
  settings.remove = {
    removalProbability: 1,
    minCount: 2,
    maxCount: 6,
    sizePreference: 'any',
    depthMode: 'surface',
    maxDepth: 1,
    preserveMaterials: ['mat_gold'],
  };

  const hit = makeHit(1.5, 2, 1.5, 0, 1, 0, false);
  const planSurface = computeRandomBrushPlan(makeCtx(blocks, settings, { hit }));
  assert.ok(planSurface.removeBlockIds.length >= 2);
  assert.equal(
    planSurface.removeBlockIds.includes('b_0_1_0'),
    false,
    'Protected material mat_gold must not be removed',
  );

  const applied = applyRandomBrushPlan(createBlockMapFromList(blocks), planSurface);
  assert.ok(applied.nextMap.has('b_0_1_0'));
  assert.equal(applied.nextMap.size, blocks.length - planSurface.removeBlockIds.length);
  // Neighboring remaining blocks retain intact properties
  const survivor = applied.nextMap.get('b_0_1_0')!;
  assert.equal(survivor.w, 1);
  assert.equal(survivor.materialId, 'mat_gold');

  // Case B: volumetric interior depth allows reaching y=0 layer
  settings.remove.depthMode = 'volumetric';
  settings.remove.maxDepth = 3;
  settings.remove.maxCount = 18;
  settings.remove.preserveMaterials = [];
  const planVol = computeRandomBrushPlan(makeCtx(blocks, settings, { hit }));
  assert.ok(
    planVol.removeBlockIds.some((id) => id.includes('_0_')),
    'Volumetric removal must reach lower interior depth layer',
  );
});

test('4. Random per-face painting modifies faces with colors and materials independently', () => {
  const block: VoxelBlock = {
    id: 'cube_face',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#64748b',
    materialId: 'mat_rough_stone',
  };

  const settings = createDefaultRandomBrushSettings('#38bdf8');
  settings.operation = 'paint';
  settings.radius = 4;
  settings.intensity = 1;
  settings.density = 1;
  settings.filters.upwardFacesOnly = false;
  settings.filters.visibleFacesOnly = true;
  settings.paint = {
    ...settings.paint,
    targetScope: 'face',
    colorSource: 'custom_list',
    customColors: ['#ef4444', '#22c55e', '#3b82f6'],
    varyMaterial: true,
    allowedMaterials: ['mat_rough_stone', 'mat_oak_wood'],
  };

  const hit = makeHit(1, 2, 1, 0, 1, 0, false);
  const plan = computeRandomBrushPlan(makeCtx([block], settings, { hit }));
  assert.ok(plan.paintFaces.length >= 2, 'Expected multiple painted faces');

  const applied = applyRandomBrushPlan(createBlockMapFromList([block]), plan);
  const updated = applied.nextMap.get('cube_face')!;
  assert.ok(updated.faces, 'Block faces map must be populated');
  assert.equal(updated.color, '#64748b', 'Base block color remains untouched');
  const paintedFaces = Object.values(updated.faces!);
  assert.ok(paintedFaces.length >= 2);
  for (const fa of paintedFaces) {
    assert.ok(['#ef4444', '#22c55e', '#3b82f6'].includes(fa!.color!));
    assert.ok(['mat_rough_stone', 'mat_oak_wood'].includes(fa!.materialId!));
  }
});

test('5. Random per-cell painting respects existing face cellGrid resolution without subdividing geometry', () => {
  const block: VoxelBlock = {
    id: 'canvas_blk',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#e2e8f0',
    materialId: 'mat_matte_clay',
    faces: {
      py: {
        cellGrid: {
          cols: 6,
          rows: 6,
          cells: {},
        },
      },
    },
  };

  const settings = createDefaultRandomBrushSettings('#f59e0b');
  settings.operation = 'paint';
  settings.radius = 3;
  settings.intensity = 1;
  settings.density = 1;
  settings.filters.upwardFacesOnly = true;
  settings.paint = {
    ...settings.paint,
    targetScope: 'cell',
    colorSource: 'base_variation',
    baseColor: '#f59e0b',
    variationCount: 6,
    variationIntensity: 0.85,
  };

  const hit = makeHit(1, 2, 1, 0, 1, 0, false);
  const plan = computeRandomBrushPlan(makeCtx([block], settings, { hit }));
  assert.ok(plan.paintCells.length >= 4, 'Expected multiple cell hits on top face');
  assert.ok(plan.paintCells.every((c) => c.face === 'py'));
  assert.ok(plan.paintCells.every((c) => c.cols === 6 && c.rows === 6));

  const applied = applyRandomBrushPlan(createBlockMapFromList([block]), plan);
  assert.equal(applied.nextMap.size, 1, 'Must NOT subdivide block geometry');
  const updated = applied.nextMap.get('canvas_blk')!;
  const pyGrid = updated.faces?.py?.cellGrid;
  assert.ok(pyGrid);
  assert.equal(pyGrid.cols, 6);
  assert.equal(pyGrid.rows, 6);
  assert.ok(Object.keys(pyGrid.cells).length >= 4);
});

test('6. Deterministic seed replay produces identical plans and Repeat Last reproduces prior stroke', () => {
  const block: VoxelBlock = {
    id: 'det_blk',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#94a3b8',
    materialId: 'mat_stone',
  };
  const settings = createDefaultRandomBrushSettings('#eab308');
  settings.operation = 'paint';
  settings.seed = 987654;
  settings.paint.targetScope = 'cell';
  settings.density = 0.7;
  settings.intensity = 0.8;

  const hit = makeHit(1, 2, 1, 0, 1, 0, false);
  const planA = computeRandomBrushPlan(makeCtx([block], settings, { hit }));
  const planB = computeRandomBrushPlan(makeCtx([block], settings, { hit }));

  assert.equal(planA.seedUsed, 987654);
  assert.deepEqual(planA.paintCells, planB.paintCells);

  // Repeat last with explicit seedOverride matches even if current settings.seed changed
  const mutatedSettings = { ...settings, seed: nextDeterministicSeed(settings.seed) };
  const planRepeat = computeRandomBrushPlan(
    makeCtx([block], mutatedSettings, { hit, seedOverride: planA.seedUsed }),
  );
  assert.deepEqual(planRepeat.paintCells, planA.paintCells);
});

test('7. Combinable filters (selected, material, color, occluded, upward, size, locked/groups) work together', () => {
  const blocks: VoxelBlock[] = [
    // Bottom occluded top face, selected, stone, red, 1x1x1
    {
      id: 'occluded_bottom',
      x: 0,
      y: 0,
      z: 0,
      w: 1,
      h: 1,
      d: 1,
      color: '#ef4444',
      materialId: 'mat_stone',
      groupId: 'grp_open',
    },
    // Top exposed block, selected, stone, red, 1x1x1
    {
      id: 'exposed_top',
      x: 0,
      y: 1,
      z: 0,
      w: 1,
      h: 1,
      d: 1,
      color: '#ef4444',
      materialId: 'mat_stone',
      groupId: 'grp_open',
    },
    // Locked group block
    {
      id: 'locked_blk',
      x: 1,
      y: 1,
      z: 0,
      w: 1,
      h: 1,
      d: 1,
      color: '#ef4444',
      materialId: 'mat_stone',
      groupId: 'grp_locked',
    },
    // Too large block (3x3x3)
    {
      id: 'big_blk',
      x: 2,
      y: 0,
      z: 0,
      w: 3,
      h: 3,
      d: 3,
      color: '#ef4444',
      materialId: 'mat_stone',
      groupId: 'grp_open',
    },
    // Wrong color / material block
    {
      id: 'wrong_mat',
      x: 0,
      y: 1,
      z: 1,
      w: 1,
      h: 1,
      d: 1,
      color: '#3b82f6',
      materialId: 'mat_wood',
      groupId: 'grp_open',
    },
  ];

  const settings = createDefaultRandomBrushSettings('#ffffff');
  settings.operation = 'paint';
  settings.radius = 6;
  settings.intensity = 1;
  settings.density = 1;
  settings.paint.targetScope = 'face';
  settings.filters = {
    selectedBlocksOnly: true,
    allowedMaterials: ['mat_stone'],
    allowedColors: ['#ef4444'],
    visibleFacesOnly: true,
    upwardFacesOnly: true,
    minBlockDim: 1,
    maxBlockDim: 2,
    ignoreLocked: true,
    ignoredGroupIds: [],
  };

  const hit = makeHit(0.5, 2, 0.5, 0, 1, 0, false);
  const plan = computeRandomBrushPlan(
    makeCtx(blocks, settings, {
      hit,
      selectedIds: ['occluded_bottom', 'exposed_top', 'locked_blk', 'big_blk', 'wrong_mat'],
      lockedGroups: new Set(['grp_locked']),
    }),
  );

  // Only exposed_top's py face satisfies ALL combined filters!
  assert.equal(plan.paintFaces.length, 1);
  assert.equal(plan.paintFaces[0].blockId, 'exposed_top');
  assert.equal(plan.paintFaces[0].face, 'py');
});

test('8. Symmetry across X, Y, Z and combined X+Y+Z mirrors blocks, faces, and cells accurately', () => {
  // 8a. Block placement symmetry across X+Y+Z
  const placeSettings = createDefaultRandomBrushSettings('#f59e0b');
  placeSettings.operation = 'place';
  placeSettings.radius = 2;
  placeSettings.intensity = 1;
  placeSettings.density = 1;
  placeSettings.place = {
    ...placeSettings.place,
    minCount: 1,
    maxCount: 1,
    minW: 1,
    maxW: 1,
    minH: 1,
    maxH: 1,
    minD: 1,
    maxD: 1,
    placementProbability: 1,
    randomRotation: false,
  };
  placeSettings.symmetry = {
    mirrorX: true,
    mirrorY: true,
    mirrorZ: true,
    center: { x: 0, y: 5, z: 0 },
  };

  const hitOffCenter = makeHit(4, 8, 4, 0, 1, 0, false);
  const placePlan = computeRandomBrushPlan(
    makeCtx([], placeSettings, { hit: hitOffCenter }),
  );
  // 1 primary + up to 7 mirrored octants = 8 symmetric blocks
  assert.equal(placePlan.addBlocks.length, 8, 'X+Y+Z symmetry must create 8 octant blocks');

  // 8b. Cell paint symmetry across X
  const leftBlk: VoxelBlock = {
    id: 'sym_l',
    x: -3,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#cbd5e1',
    materialId: 'mat_stone',
  };
  const rightBlk: VoxelBlock = {
    id: 'sym_r',
    x: 1,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#cbd5e1',
    materialId: 'mat_stone',
  };
  const paintSettings = createDefaultRandomBrushSettings('#ec4899');
  paintSettings.operation = 'paint';
  paintSettings.radius = 2.5;
  paintSettings.intensity = 1;
  paintSettings.density = 1;
  paintSettings.filters.upwardFacesOnly = true;
  paintSettings.paint.targetScope = 'cell';
  paintSettings.symmetry = {
    mirrorX: true,
    mirrorY: false,
    mirrorZ: false,
    center: { x: 0, y: 0, z: 0 },
  };

  const paintPlan = computeRandomBrushPlan(
    makeCtx([leftBlk, rightBlk], paintSettings, {
      hit: makeHit(2, 2, 1, 0, 1, 0, false),
    }),
  );
  const applied = applyRandomBrushPlan(
    createBlockMapFromList([leftBlk, rightBlk]),
    paintPlan,
  );
  const updatedL = applied.nextMap.get('sym_l')!;
  const updatedR = applied.nextMap.get('sym_r')!;
  assert.ok(Object.keys(updatedR.faces?.py?.cellGrid?.cells ?? {}).length > 0);
  assert.equal(
    Object.keys(updatedL.faces?.py?.cellGrid?.cells ?? {}).length,
    Object.keys(updatedR.faces?.py?.cellGrid?.cells ?? {}).length,
    'Mirrored block must receive equal count of symmetric cell paints',
  );
});

test('9. Atomic single-entry Undo/Redo across multi-step continuous stroke + target deduplication', () => {
  const blk: VoxelBlock = {
    id: 'stroke_blk',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    color: '#94a3b8',
    materialId: 'mat_stone',
  };
  const initialMap = createBlockMapFromList([blk]);
  let history = createHistory(initialMap, [], [], []);

  const settings = createDefaultRandomBrushSettings('#14b8a6');
  settings.operation = 'paint';
  settings.radius = 2.5;
  settings.intensity = 1;
  settings.density = 1;
  settings.paint.targetScope = 'cell';

  // Simulate 3 continuous stroke steps accumulating mutations without intermediate history entries
  let workingMap = initialMap;
  const visitedTargets = new Set<string>();
  for (let step = 0; step < 3; step++) {
    const stepPlan = computeRandomBrushPlan(
      makeCtx(Array.from(workingMap.values()), settings, {
        hit: makeHit(0.5 + step * 0.5, 2, 1, 0, 1, 0, false),
        excludeTargetKeys: visitedTargets,
        seedOverride: settings.seed + step,
      }),
    );
    for (const k of stepPlan.touchedTargetKeys) {
      assert.equal(visitedTargets.has(k), false, 'Target must not be duplicated within same stroke');
      visitedTargets.add(k);
    }
    const res = applyRandomBrushPlan(workingMap, stepPlan);
    workingMap = res.nextMap;
  }

  // Commit ONE atomic history entry on stroke end
  history = pushHistory(history, workingMap, [], [], [], []);
  assert.equal(history.past.length, 1, 'Continuous stroke must add only ONE history entry');

  const undone = undoHistory(history);
  assert.equal(undone.didChange, true);
  assert.equal(undone.map.get('stroke_blk')?.faces, undefined, 'Single Undo must revert entire continuous stroke');

  const redone = redoHistory(undone.history);
  assert.equal(redone.didChange, true);
  assert.ok(
    Object.keys(redone.map.get('stroke_blk')?.faces?.py?.cellGrid?.cells ?? {}).length > 0,
    'Single Redo must restore entire continuous stroke',
  );
});

test('10 & 11. Randomized blocks, faces, cells, and rotated transforms survive .mfs v1.4.0 round-trip and .glb export', async () => {
  const base: VoxelBlock = {
    id: 'painted_floor',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 1,
    d: 2,
    color: '#64748b',
    materialId: 'mat_stone',
  };

  // Paint cells on floor
  const paintSettings = createDefaultRandomBrushSettings('#f97316');
  paintSettings.operation = 'paint';
  paintSettings.radius = 4;
  paintSettings.intensity = 1;
  paintSettings.density = 1;
  paintSettings.paint.targetScope = 'cell';
  paintSettings.paint.varyMaterial = true;
  const paintPlan = computeRandomBrushPlan(
    makeCtx([base], paintSettings, { hit: makeHit(1, 1, 1, 0, 1, 0, false) }),
  );
  const afterPaint = applyRandomBrushPlan(createBlockMapFromList([base]), paintPlan);

  // Place rotated rectangular blocks around floor
  const placeSettings = createDefaultRandomBrushSettings('#38bdf8');
  placeSettings.operation = 'place';
  placeSettings.radius = 4;
  placeSettings.intensity = 1;
  placeSettings.density = 1;
  placeSettings.place.minCount = 2;
  placeSettings.place.maxCount = 4;
  placeSettings.place.randomRotation = true;
  placeSettings.place.placementProbability = 1;
  const placePlan = computeRandomBrushPlan(
    makeCtx(Array.from(afterPaint.nextMap.values()), placeSettings, {
      hit: makeHit(3, 0, 3, 0, 1, 0, true),
    }),
  );
  const afterPlace = applyRandomBrushPlan(afterPaint.nextMap, placePlan);

  const project = createEmptyProject({
    projectName: 'Random Brush Asset',
    studioMode: 'asset',
    assetType: 'object',
  });
  project.voxels = Array.from(afterPlace.nextMap.values());

  const serialized = exportToMfsJson(project);
  const parsed = parseMfsFile(serialized);
  assert.equal(parsed.version, '1.4.0');
  assert.equal(parsed.voxels.length, project.voxels.length);

  const reparsedFloor = parsed.voxels.find((b) => b.id === 'painted_floor');
  assert.ok(reparsedFloor?.faces?.py?.cellGrid);
  assert.ok(Object.keys(reparsedFloor.faces.py.cellGrid.cells).length >= 1);

  const glb = await exportSceneToGltfOrGlb(
    {
      projectName: parsed.projectName,
      blocks: createBlockMapFromList(parsed.voxels),
      materials: parsed.metadata.materials,
      groups: parsed.metadata.groups ?? [],
      components: [],
      anchors: [],
      transform: parsed.transform,
    },
    createDefaultGltfOptions('game'),
  );
  assert.ok(glb.data instanceof ArrayBuffer);
  assert.ok((glb.data as ArrayBuffer).byteLength > 200);
  assert.ok(glb.stats.meshCount >= 1);
});

test('12. World vs Screen radius scaling, distribution patterns differentiation, and extensible operation registry', () => {
  // World unit stays constant regardless of camera distance
  const rWorldNear = computeEffectiveBrushRadius(3, 'world', {
    distance: 6,
    fovDeg: 50,
    isOrthographic: false,
    orthoHalfHeight: 8,
  });
  const rWorldFar = computeEffectiveBrushRadius(3, 'world', {
    distance: 40,
    fovDeg: 50,
    isOrthographic: false,
    orthoHalfHeight: 8,
  });
  assert.equal(rWorldNear, 3);
  assert.equal(rWorldFar, 3);

  // Screen unit scales dynamically with camera distance
  const rScreenNear = computeEffectiveBrushRadius(3, 'screen', {
    distance: 8,
    fovDeg: 50,
    isOrthographic: false,
    orthoHalfHeight: 8,
  });
  const rScreenFar = computeEffectiveBrushRadius(3, 'screen', {
    distance: 32,
    fovDeg: 50,
    isOrthographic: false,
    orthoHalfHeight: 8,
  });
  assert.ok(
    rScreenFar > rScreenNear * 2,
    `Expected screen-space radius to grow with camera distance (${rScreenNear} vs ${rScreenFar})`,
  );

  // Concentrated vs Dispersed radial distribution check
  const concPts = generateDistributionPreviewPoints(
    {
      distribution: 'concentrated',
      distributionIntensity: 1,
      directionalAngleDeg: 0,
      density: 1,
      seed: 42,
    },
    64,
  );
  const dispPts = generateDistributionPreviewPoints(
    {
      distribution: 'dispersed',
      distributionIntensity: 1,
      directionalAngleDeg: 0,
      density: 1,
      seed: 42,
    },
    64,
  );
  const avgDist = (pts: Array<{ x: number; y: number }>) =>
    pts.reduce((acc, p) => acc + Math.hypot(p.x, p.y), 0) / pts.length;
  assert.ok(
    avgDist(concPts) < avgDist(dispPts),
    'Concentrated distribution must cluster closer to center than Dispersed distribution',
  );

  // Extensible operation registry supports custom operation registration
  registerRandomBrushOperation({
    id: 'test_custom_op',
    label: 'Custom Test',
    description: 'Extensible operation verification',
    plan: (ctx, _rng, effectiveRadius, seedUsed) => ({
      operation: 'test_custom_op',
      seedUsed,
      effectiveRadius,
      anchorPoint: ctx.hit.worldPoint,
      anchorNormal: ctx.hit.faceNormal,
      addBlocks: [],
      removeBlockIds: [],
      paintBlocks: [],
      paintFaces: [],
      paintCells: [],
      touchedTargetKeys: ['custom:1'],
    }),
  });
  const custom = getRandomBrushOperation('test_custom_op');
  assert.ok(custom);
  const customSettings = createDefaultRandomBrushSettings();
  customSettings.operation = 'test_custom_op';
  const customPlan = computeRandomBrushPlan(makeCtx([], customSettings));
  assert.deepEqual(customPlan.touchedTargetKeys, ['custom:1']);
});
