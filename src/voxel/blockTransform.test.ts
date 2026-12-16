import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { VoxelBlock } from '../types/voxel';
import {
  BLOCK_EULER_ORDER,
  applyRotationDeltaAroundPivot,
  applyScaleDeltaAroundPivot,
  applyTranslationDeltaToBlocks,
  getBlockEffectiveOrigin,
  getBlockQuaternion,
  getBlockWorldCenter,
  hasBlockTransform,
  isFreeTransformedBlockWithinBounds,
  normalizeBlockTransform,
  resolveTransformPivot,
  setBlockTransformFields,
  snapScalarValue,
} from './blockTransform';
import {
  createBlockMapFromList,
  mergeBlocks,
  mirrorSelectionAcrossX,
  subdivideBlocks,
} from './voxelStore';
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from '../editor/history';
import {
  buildMfsProject,
  createEmptyProject,
  exportToMfsJson,
  parseMfsFileWithInfo,
} from '../project/mfsFormat';
import { createDefaultMaterials } from '../materials/materials';
import {
  buildExportSceneGraph,
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
} from '../export/gltfExporter';

function makeBlock(overrides: Partial<VoxelBlock> = {}): VoxelBlock {
  return {
    id: overrides.id ?? 'blk_1',
    x: overrides.x ?? 0,
    y: overrides.y ?? 0,
    z: overrides.z ?? 0,
    w: overrides.w ?? 2,
    h: overrides.h ?? 3,
    d: overrides.d ?? 1,
    color: overrides.color ?? '#f59e0b',
    materialId: overrides.materialId ?? 'mat_forged_steel',
    groupId: overrides.groupId,
    layerId: overrides.layerId,
    transform: overrides.transform,
  };
}

function approxEqual(a: number, b: number, eps = 1e-5, msg?: string) {
  assert.ok(Math.abs(a - b) <= eps, `${msg ?? 'Mismatch'}: expected ${b}, got ${a}`);
}

test('1. Free translation along all 3 axes preserves original w, h, d, color, and material', () => {
  const b = makeBlock({ id: 'b_move', x: 1, y: 2, z: -3, w: 3, h: 4, d: 2 });
  const [moved] = applyTranslationDeltaToBlocks([b], { x: 1.375, y: -0.625, z: 4.125 });

  assert.equal(moved.x, 1);
  assert.equal(moved.y, 2);
  assert.equal(moved.z, -3);
  assert.equal(moved.w, 3);
  assert.equal(moved.h, 4);
  assert.equal(moved.d, 2);
  assert.equal(moved.color, '#f59e0b');
  assert.equal(moved.materialId, 'mat_forged_steel');
  assert.equal(hasBlockTransform(moved), true);

  const origin = getBlockEffectiveOrigin(moved);
  approxEqual(origin.x, 2.375);
  approxEqual(origin.y, 1.375);
  approxEqual(origin.z, 1.125);
  assert.equal(isFreeTransformedBlockWithinBounds(moved), true);
});

test('2 & 3. Arbitrary angle rotation and simultaneous 3-axis tilt preserve continuous float angles without 90° rounding', () => {
  const b = makeBlock({ id: 'b_tilt', w: 2, h: 5, d: 1 });
  const tilted = setBlockTransformFields(b, {
    rotation: { x: 23.5, y: -41.25, z: 18.75 },
  });

  assert.ok(tilted.transform);
  approxEqual(tilted.transform.rotation.x, 23.5);
  approxEqual(tilted.transform.rotation.y, -41.25);
  approxEqual(tilted.transform.rotation.z, 18.75);

  // Rotate around block center by an arbitrary 37.4° around an oblique axis
  const center = getBlockWorldCenter(tilted);
  const axis = new THREE.Vector3(1, 0.5, -0.25).normalize();
  const deltaQuat = new THREE.Quaternion().setFromAxisAngle(
    axis,
    THREE.MathUtils.degToRad(37.4),
  );
  const [rotated] = applyRotationDeltaAroundPivot([tilted], center, deltaQuat);

  const expectedQuat = deltaQuat.clone().multiply(getBlockQuaternion(tilted)).normalize();
  const actualQuat = getBlockQuaternion(rotated);
  approxEqual(Math.abs(expectedQuat.dot(actualQuat)), 1, 1e-5, 'Quaternion rotation mismatch');

  // Ensure rotation angle was not quantized to multiples of 90°
  const ryMod90 = Math.abs((rotated.transform?.rotation.y ?? 0) % 90);
  assert.ok(ryMod90 > 0.1 && ryMod90 < 89.9, 'Rotation should remain non-90-degree arbitrary angle');
});

test('4. Independent X, Y, Z and proportional scaling preserve rectangular block base dimensions', () => {
  const b = makeBlock({ id: 'b_scale', w: 4, h: 2, d: 3 });
  const pivot = getBlockWorldCenter(b);
  const identityQuat = new THREE.Quaternion();

  const [nonUniform] = applyScaleDeltaAroundPivot(
    [b],
    pivot,
    identityQuat,
    { x: 1.75, y: 0.4, z: 2.35 },
  );

  assert.equal(nonUniform.w, 4);
  assert.equal(nonUniform.h, 2);
  assert.equal(nonUniform.d, 3);
  approxEqual(nonUniform.transform!.scale.x, 1.75);
  approxEqual(nonUniform.transform!.scale.y, 0.4);
  approxEqual(nonUniform.transform!.scale.z, 2.35);

  // Center should stay fixed when scaling around block_center
  const cAfter = getBlockWorldCenter(nonUniform);
  approxEqual(cAfter.x, pivot.x);
  approxEqual(cAfter.y, pivot.y);
  approxEqual(cAfter.z, pivot.z);

  // Proportional scaling around local frame
  const [uniform] = applyScaleDeltaAroundPivot(
    [nonUniform],
    pivot,
    identityQuat,
    { x: 2, y: 2, z: 2 },
  );
  approxEqual(uniform.transform!.scale.x, 3.5);
  approxEqual(uniform.transform!.scale.y, 0.8);
  approxEqual(uniform.transform!.scale.z, 4.7);
});

test('5 & 6. Multi-selection transforms and rotation around selection_center, cursor_3d, and custom_pivot preserve relative geometry', () => {
  const b1 = makeBlock({ id: 'm1', x: 0, y: 0, z: 0, w: 2, h: 2, d: 2 });
  const b2 = makeBlock({ id: 'm2', x: 4, y: 0, z: 0, w: 2, h: 2, d: 2 });

  // Selection center pivot: midpoint between [0..2] and [4..6] = (3, 1, 1)
  const selPivot = resolveTransformPivot({
    selectedBlocks: [b1, b2],
    pivotMode: 'selection_center',
    cursor3d: { x: 10, y: 0, z: 0 },
    customPivot: { x: -5, y: 2, z: 0 },
  });
  approxEqual(selPivot.x, 3);
  approxEqual(selPivot.y, 1);
  approxEqual(selPivot.z, 1);

  // Rotate 90° around Y around selection_center -> centers (1,1,1) and (5,1,1) move to (3,1,3) and (3,1,-1)
  const rot90Y = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    THREE.MathUtils.degToRad(90),
  );
  const rotatedSel = applyRotationDeltaAroundPivot([b1, b2], selPivot, rot90Y);
  const c1 = getBlockWorldCenter(rotatedSel[0]);
  const c2 = getBlockWorldCenter(rotatedSel[1]);
  approxEqual(c1.distanceTo(c2), 4, 1e-5, 'Relative distance must be preserved');
  approxEqual(c1.x, 3);
  approxEqual(c1.z, 3);
  approxEqual(c2.x, 3);
  approxEqual(c2.z, -1);

  // Rotate around 3D cursor pivot at (10, 0, 0)
  const cursorPivot = resolveTransformPivot({
    selectedBlocks: [b1, b2],
    pivotMode: 'cursor_3d',
    cursor3d: { x: 10, y: 0, z: 0 },
    customPivot: { x: -5, y: 2, z: 0 },
  });
  approxEqual(cursorPivot.x, 10);
  const rot45Z = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    THREE.MathUtils.degToRad(45),
  );
  const rotatedCursor = applyRotationDeltaAroundPivot([b1, b2], cursorPivot, rot45Z);
  const cc1 = getBlockWorldCenter(rotatedCursor[0]);
  const cc2 = getBlockWorldCenter(rotatedCursor[1]);
  approxEqual(
    cc1.distanceTo(new THREE.Vector3(10, 0, 0)),
    getBlockWorldCenter(b1).distanceTo(new THREE.Vector3(10, 0, 0)),
    1e-5,
  );
  approxEqual(cc1.distanceTo(cc2), 4, 1e-5);

  // Rotate around custom_pivot (-5, 2, 0)
  const customPivot = resolveTransformPivot({
    selectedBlocks: [b1, b2],
    pivotMode: 'custom_pivot',
    cursor3d: { x: 10, y: 0, z: 0 },
    customPivot: { x: -5, y: 2, z: 0 },
  });
  approxEqual(customPivot.x, -5);
  approxEqual(customPivot.y, 2);
  const rotatedCustom = applyRotationDeltaAroundPivot([b1, b2], customPivot, rot45Z);
  const cp1 = getBlockWorldCenter(rotatedCustom[0]);
  approxEqual(
    cp1.distanceTo(new THREE.Vector3(-5, 2, 0)),
    getBlockWorldCenter(b1).distanceTo(new THREE.Vector3(-5, 2, 0)),
    1e-5,
  );

  // Independent snapping helper
  approxEqual(snapScalarValue(1.37, 0.5), 1.5);
  approxEqual(snapScalarValue(37.4, 15), 30);
});

test('7. History Undo/Redo commits a complete free transform drag as a single atomic action with full float precision', () => {
  const materials = createDefaultMaterials();
  const b0 = makeBlock({ id: 'b_hist', x: 0, y: 0, z: 0, w: 2, h: 4, d: 2 });
  const initialMap = createBlockMapFromList([b0]);
  const groups = [{ id: 'g1', name: 'Corpo', visible: true, locked: false }];
  const layers = [{ id: 'layer_default', name: 'Camada Principal', visible: true, locked: false }];

  let hist = createHistory(initialMap, groups, layers, materials, [b0.id]);

  // Simulate committing a full gizmo drag (translate + tilt + non-uniform scale) in one action
  const bTransformed = setBlockTransformFields(b0, {
    origin: { x: 3.125, y: 1.625, z: -2.25 },
    rotation: { x: 17.33, y: 52.8, z: -11.4 },
    scale: { x: 1.45, y: 0.85, z: 2.1 },
  });
  const nextMap = createBlockMapFromList([bTransformed]);
  hist = pushHistory(hist, nextMap, groups, layers, materials, [b0.id]);

  const undone = undoHistory(hist);
  assert.equal(undone.didChange, true);
  assert.equal(hasBlockTransform(undone.map.get('b_hist')!), false);

  const redone = redoHistory(undone.history);
  assert.equal(redone.didChange, true);
  const restored = redone.map.get('b_hist')!;
  assert.ok(restored.transform);
  approxEqual(restored.transform.position.x, 3.125);
  approxEqual(restored.transform.rotation.y, 52.8);
  approxEqual(restored.transform.scale.z, 2.1);
});

test('8 & 9. Saving and reopening an MFS project preserves full floating-point transform precision without loss', () => {
  const materials = createDefaultMaterials();
  const bFree = makeBlock({
    id: 'b_mfs_free',
    x: 2,
    y: 4,
    z: -1,
    w: 2,
    h: 5,
    d: 3,
    transform: normalizeBlockTransform({
      position: { x: 0.123456, y: -1.875, z: 2.333333 },
      rotation: { x: 14.275, y: 127.64, z: -33.125 },
      scale: { x: 1.375, y: 0.625, z: 2.05 },
    }),
  });
  const bGrid = makeBlock({
    id: 'b_mfs_grid',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
  });

  const project = buildMfsProject({
    projectId: 'proj-free-3d',
    projectName: 'Peça Inclinada',
    assetType: 'weapon',
    voxelUnit: 1,
    createdAt: '2026-12-15T00:00:00.000Z',
    voxels: createBlockMapFromList([bFree, bGrid]),
    symmetryX: false,
    groups: [],
    materials,
  });

  const json = exportToMfsJson(project);
  const { project: reopened, migratedFromVersion } = parseMfsFileWithInfo(json);
  assert.equal(migratedFromVersion, null);
  assert.equal(reopened.voxels.length, 2);

  const reopenedFree = reopened.voxels.find((v) => v.id === 'b_mfs_free')!;
  assert.ok(reopenedFree.transform);
  assert.equal(reopenedFree.w, 2);
  assert.equal(reopenedFree.h, 5);
  assert.equal(reopenedFree.d, 3);
  approxEqual(reopenedFree.transform.position.x, 0.123456, 1e-9);
  approxEqual(reopenedFree.transform.position.y, -1.875, 1e-9);
  approxEqual(reopenedFree.transform.position.z, 2.333333, 1e-9);
  approxEqual(reopenedFree.transform.rotation.x, 14.275, 1e-9);
  approxEqual(reopenedFree.transform.rotation.y, 127.64, 1e-9);
  approxEqual(reopenedFree.transform.rotation.z, -33.125, 1e-9);
  approxEqual(reopenedFree.transform.scale.x, 1.375, 1e-9);
  approxEqual(reopenedFree.transform.scale.y, 0.625, 1e-9);
  approxEqual(reopenedFree.transform.scale.z, 2.05, 1e-9);
});

test('10. Humanoid entity rig, GLTF/GLB export, mirror, subdivide, and merge preserve free transforms properly', async () => {
  // 10a. Subdivide preserves transform orientation & frame
  const transformed = makeBlock({
    id: 'b_sub',
    x: 0,
    y: 0,
    z: 0,
    w: 2,
    h: 2,
    d: 2,
    transform: normalizeBlockTransform({
      position: { x: 1.5, y: 0, z: 0 },
      rotation: { x: 0, y: 35, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    }),
  });
  const sub = subdivideBlocks(createBlockMapFromList([transformed]), ['b_sub'], false);
  assert.equal(sub.nextMap.size, 8);
  for (const child of sub.nextMap.values()) {
    assert.ok(hasBlockTransform(child));
    approxEqual(child.transform!.rotation.y, 35, 1e-4);
  }

  // 10b. Mirror across X reflects rotation cleanly for YXZ Euler order
  const mirrored = mirrorSelectionAcrossX(createBlockMapFromList([transformed]), ['b_sub']);
  assert.equal(mirrored.nextMap.size, 2);
  const mirrorCopy = Array.from(mirrored.nextMap.values()).find((b) => b.id !== 'b_sub')!;
  assert.ok(mirrorCopy.transform);
  approxEqual(mirrorCopy.transform.rotation.y, -35, 1e-4);

  // 10c. Merge requires matching transform frame (blocks with differing rotation cannot falsely fuse)
  const bPlain = makeBlock({ id: 'b_plain', x: 2, y: 0, z: 0, w: 2, h: 2, d: 2 });
  assert.equal(
    mergeBlocks(createBlockMapFromList([transformed, bPlain]), ['b_sub', 'b_plain']).changed,
    false,
  );

  // 10d. Humanoid entity export preserves hierarchy and exports transformed limb blocks with YXZ rotation
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Cavaleiro Transformado',
  });
  const entity = project.metadata.entity!;
  const rightArm = entity.components.find((c) => c.name === 'RightUpperArm')!;
  const limbBlock = makeBlock({
    id: 'blk_arm_angled',
    x: -6,
    y: 16,
    z: 0,
    w: 2,
    h: 4,
    d: 2,
    groupId: rightArm.groupId,
    transform: normalizeBlockTransform({
      position: { x: 0.25, y: 0.5, z: -0.25 },
      rotation: { x: 12.5, y: -22.5, z: 33.75 },
      scale: { x: 1.2, y: 1.1, z: 0.9 },
    }),
  });

  const exportInput = {
    projectName: project.projectName,
    blocks: createBlockMapFromList([limbBlock]),
    materials: createDefaultMaterials(),
    groups: project.metadata.groups,
    components: entity.components,
    anchors: project.metadata.anchors,
    transform: project.transform,
  };

  const graph = buildExportSceneGraph(exportInput, createDefaultGltfOptions('game'));
  let foundTransformedMesh: THREE.Mesh | null = null;
  graph.root.traverse((obj: THREE.Object3D) => {
    if (obj instanceof THREE.Mesh && obj.name.endsWith('_Free_blk_arm_angled')) {
      foundTransformedMesh = obj;
    }
  });
  assert.ok(foundTransformedMesh, 'Transformed block mesh must exist in exported scene graph');
  assert.equal((foundTransformedMesh as THREE.Mesh).rotation.order, BLOCK_EULER_ORDER);
  approxEqual((foundTransformedMesh as THREE.Mesh).scale.x, 1.2, 1e-4);
  approxEqual(
    THREE.MathUtils.radToDeg((foundTransformedMesh as THREE.Mesh).rotation.y),
    -22.5,
    1e-4,
  );
  graph.dispose();

  const glb = await exportSceneToGltfOrGlb(exportInput, createDefaultGltfOptions('web'));
  assert.ok(glb.data instanceof ArrayBuffer);
  assert.ok(glb.data.byteLength > 100);
});
