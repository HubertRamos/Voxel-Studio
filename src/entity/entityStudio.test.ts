import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEmptyProject } from '../project/mfsFormat';
import {
  createEntityComponent,
  filterBlockIdsForGroup,
  findComponentByGroupId,
  getComponentDisplayName,
  removeComponentFromHierarchy,
  reorderComponentAmongSiblings,
  reparentComponent,
  replaceComponentGeometry,
  restoreAllComponentsVisibility,
  setComponentsVisibility,
} from './componentSystem';
import {
  clampJointRotation,
  computeHierarchyWorldTransforms,
  transformModelPointWithComponent,
} from './kinematics';
import { getEntityTemplate, listEntityTemplates } from './entityTemplates';
import {
  applyBuildBlock,
  computeFacePlacement,
  createBlockMapFromList,
  mirrorBlockAcrossX,
} from '../voxel/voxelStore';
import { groupBlocksByChunk, SpatialOccupancyIndex } from '../voxel/voxelMesher';
import { createDefaultMaterials } from '../materials/materials';
import {
  buildEntitySkeletonHierarchy,
  computeEntitySkeletonBounds,
  resolveSelectablePartId,
} from '../viewport/humanoidSkeletonBuilder';

const EXPECTED_HUMANOID_JOINTS = [
  'Root',
  'Pelvis',
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftUpperArm',
  'LeftElbow',
  'LeftForearm',
  'LeftHand',
  'RightShoulder',
  'RightUpperArm',
  'RightElbow',
  'RightForearm',
  'RightHand',
  'LeftHip',
  'LeftUpperLeg',
  'LeftKnee',
  'LeftLowerLeg',
  'LeftFoot',
  'RightHip',
  'RightUpperLeg',
  'RightKnee',
  'RightLowerLeg',
  'RightFoot',
];

const EXPECTED_VISUAL_PART_IDS = [
  'hum_head',
  'hum_neck',
  'hum_chest',
  'hum_pelvis',
  'hum_left_shoulder',
  'hum_left_upper_arm',
  'hum_left_forearm',
  'hum_left_hand',
  'hum_right_shoulder',
  'hum_right_upper_arm',
  'hum_right_forearm',
  'hum_right_hand',
  'hum_left_upper_leg',
  'hum_left_lower_leg',
  'hum_left_foot',
  'hum_right_upper_leg',
  'hum_right_lower_leg',
  'hum_right_foot',
];

test('Humanoid entity creation generates 26 symmetrical joints and stores user voxels separately from visual skeleton', () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Guardião Teste',
  });

  const entity = project.metadata.entity!;
  assert.equal(entity.studioMode, 'entity');
  assert.equal(entity.entityType, 'humanoid');
  assert.equal(project.voxels.length, 0);

  const names = entity.components.map((c) => c.name);
  assert.equal(names.length, 26);
  for (const expected of EXPECTED_HUMANOID_JOINTS) {
    assert.ok(names.includes(expected), `Missing joint ${expected}`);
  }

  for (const partId of EXPECTED_VISUAL_PART_IDS) {
    const comp = entity.components.find((c) => c.id === partId)!;
    assert.ok(comp, `Missing visual part ${partId}`);
    assert.equal(comp.kind, 'part');
    assert.ok(comp.guideBounds, `Missing bounds on ${partId}`);
  }

  // Verify symmetry across X = 0
  const leftElbow = entity.components.find((c) => c.name === 'LeftElbow')!;
  const rightElbow = entity.components.find((c) => c.name === 'RightElbow')!;
  assert.equal(leftElbow.pivot.x, -rightElbow.pivot.x);
  assert.equal(leftElbow.pivot.y, rightElbow.pivot.y);
  assert.equal(leftElbow.pivot.z, rightElbow.pivot.z);

  // Verify default connection points exist
  assert.ok(project.metadata.anchors.length >= 3);
  assert.ok(
    project.metadata.anchors.some((a) => a.parentComponentId === 'hum_right_hand'),
  );
});

test('Component hierarchy supports add, rename, reparent with cycle guard, reorder, and removal', () => {
  const tpl = getEntityTemplate('humanoid');
  let comps = tpl.createInitialComponents();

  const cape = createEntityComponent({
    id: 'hum_cape',
    name: 'Cape',
    parentId: 'hum_chest',
    kind: 'part',
    pivot: { x: 0, y: 19, z: -2 },
  });
  comps = [...comps, cape];

  // Rename
  comps = comps.map((c) => (c.id === 'hum_cape' ? { ...c, name: 'Cloak' } : c));
  assert.equal(comps.find((c) => c.id === 'hum_cape')?.name, 'Cloak');

  // Cycle guard: Chest cannot become a child of Cloak (its own child)
  const cycleAttempt = reparentComponent(comps, 'hum_chest', 'hum_cape');
  assert.equal(cycleAttempt, comps);

  // Valid reparent: Cloak -> Spine
  comps = reparentComponent(comps, 'hum_cape', 'hum_spine');
  assert.equal(comps.find((c) => c.id === 'hum_cape')?.parentId, 'hum_spine');

  // Reorder among siblings under Spine
  const reordered = reorderComponentAmongSiblings(comps, 'hum_cape', -1);
  assert.notEqual(reordered, comps);

  // Remove non-cascade reparents children
  const sub = createEntityComponent({
    id: 'hum_cape_tip',
    name: 'CloakTip',
    parentId: 'hum_cape',
    kind: 'part',
  });
  const withSub = [...comps, sub];
  const { nextComponents } = removeComponentFromHierarchy(withSub, 'hum_cape', false);
  assert.equal(nextComponents.find((c) => c.id === 'hum_cape'), undefined);
  assert.equal(
    nextComponents.find((c) => c.id === 'hum_cape_tip')?.parentId,
    'hum_spine',
  );
});

test('Per-part geometry supports variable dimensions and mirroring without affecting pivots or other parts', () => {
  const tpl = getEntityTemplate('humanoid');
  const comps = tpl.createInitialComponents();
  const leftForearm = comps.find((c) => c.name === 'LeftForearm')!;
  const rightForearm = comps.find((c) => c.name === 'RightForearm')!;

  let map = createBlockMapFromList([]);
  const res = applyBuildBlock(
    map,
    { x: 5, y: 12, z: -1 },
    { w: 2, h: 4, d: 2 },
    '#38bdf8',
    'mat_forged_steel',
    false,
    leftForearm.groupId,
  );
  assert.equal(res.changed, true);
  map = res.nextMap;

  // Mirror LeftForearm blocks to RightForearm
  const leftBlocks = Array.from(map.values()).filter(
    (b) => b.groupId === leftForearm.groupId,
  );
  const mirrored = leftBlocks.map((b, i) => ({
    ...mirrorBlockAcrossX(b),
    id: `mir_${i}`,
    groupId: rightForearm.groupId,
  }));
  map = replaceComponentGeometry(map, rightForearm.groupId, mirrored);

  assert.equal(map.size, 2);
  const rightBlk = Array.from(map.values()).find(
    (b) => b.groupId === rightForearm.groupId,
  )!;
  assert.equal(rightBlk.w, 2);
  assert.equal(rightBlk.h, 4);
  assert.equal(rightBlk.d, 2);
  assert.equal(rightBlk.x, -7);

  // Changing LeftForearm pivot does NOT alter block coordinates or dimensions
  const updatedPivot = { ...leftForearm.pivot, x: 5.5, y: 15.5 };
  const afterPivot = comps.map((c) =>
    c.id === leftForearm.id ? { ...c, pivot: updatedPivot } : c,
  );
  const leftBlkAfter = Array.from(map.values()).find(
    (b) => b.groupId === leftForearm.groupId,
  )!;
  assert.equal(leftBlkAfter.x, 5);
  assert.equal(leftBlkAfter.w, 2);
  assert.equal(
    afterPivot.find((c) => c.id === leftForearm.id)?.pivot.x,
    5.5,
  );
});

test('Hierarchical kinematics propagate parent rotations to children and clamp limits', () => {
  const tpl = getEntityTemplate('humanoid');
  const comps = tpl.createInitialComponents();
  const leftUpperArm = comps.find((c) => c.name === 'LeftUpperArm')!;
  const leftElbow = comps.find((c) => c.name === 'LeftElbow')!;
  const leftHand = comps.find((c) => c.name === 'LeftHand')!;

  // Limit clamping
  const clamped = clampJointRotation(leftElbow, { x: -200, y: 90, z: 50 });
  assert.equal(clamped.x, leftElbow.rotationLimits.x.min);
  assert.equal(clamped.y, leftElbow.rotationLimits.y.max);
  assert.equal(clamped.z, leftElbow.rotationLimits.z.max);

  const restTransforms = computeHierarchyWorldTransforms(comps, {});
  const restHandPos = restTransforms.get(leftHand.id)!.worldPosition;

  // Raise LeftUpperArm forward (-70 deg around X or sideways around Z)
  const posedTransforms = computeHierarchyWorldTransforms(comps, {
    [leftUpperArm.id]: { x: -60, y: 0, z: 30 },
  });
  const posedHandTransform = posedTransforms.get(leftHand.id)!;
  assert.notEqual(
    Math.round(posedHandTransform.worldPosition.y * 10),
    Math.round(restHandPos.y * 10),
  );

  // Attached connection point on LeftHand follows LeftHand world matrix
  const anchorOnHand = { x: leftHand.pivot.x, y: leftHand.pivot.y - 1, z: leftHand.pivot.z };
  const worldAnchor = transformModelPointWithComponent(
    anchorOnHand,
    leftHand,
    posedHandTransform,
  );
  assert.ok(Number.isFinite(worldAnchor.x));
  assert.notEqual(
    Math.round(worldAnchor.y * 10),
    Math.round(anchorOnHand.y * 10),
  );
});

test('Entity template registry exposes humanoid and extensible future archetypes', () => {
  const templates = listEntityTemplates();
  const ids = templates.map((t) => t.id);
  assert.ok(ids.includes('humanoid'));
  assert.ok(ids.includes('quadruped'));
  assert.ok(ids.includes('mechanical'));
  assert.ok(ids.includes('custom'));
  assert.equal(getEntityTemplate('humanoid').implemented, true);
});

test('Direct viewport raycasting on 3D skeleton selects individual body parts and maps Portuguese labels', () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Esqueleto Visível 3D',
  });
  const components = project.metadata.entity!.components;
  assert.equal(project.voxels.length, 0, 'Skeleton reference must not pollute user voxel array');

  const root = new THREE.Group();
  const result = buildEntitySkeletonHierarchy(root, {
    components,
    poseRotations: {},
    selectedComponentId: 'hum_chest',
    isolatedComponentId: null,
    hiddenGroups: new Set(),
    workspaceMode: 'sculpt',
    isSoftwareGl: true,
  });
  root.updateMatrixWorld(true);

  // Every visual body part AND major visible articulations exist as real 3D meshes
  assert.ok(result.pickTargets.length >= 25, 'Expected solid 3D segments and articulation hubs');
  const renderedComponentIds = new Set(
    result.pickTargets.map((m) => m.userData.componentId as string),
  );
  for (const partId of [
    'hum_head',
    'hum_neck',
    'hum_chest',
    'hum_pelvis',
    'hum_left_shoulder',
    'hum_left_upper_arm',
    'hum_left_forearm',
    'hum_left_hand',
    'hum_right_shoulder',
    'hum_right_upper_arm',
    'hum_right_forearm',
    'hum_right_hand',
    'hum_left_upper_leg',
    'hum_left_lower_leg',
    'hum_left_foot',
    'hum_right_upper_leg',
    'hum_right_lower_leg',
    'hum_right_foot',
    'hum_spine',
    'hum_left_elbow',
    'hum_right_elbow',
    'hum_left_hip',
    'hum_right_hip',
    'hum_left_knee',
    'hum_right_knee',
  ]) {
    assert.ok(renderedComponentIds.has(partId), `Missing 3D skeleton segment for ${partId}`);
  }

  // Camera framing bounds cover full standing humanoid height (0..27) and T-pose span (-16..16)
  const bounds = computeEntitySkeletonBounds(components, new Set(), null);
  assert.ok(bounds);
  assert.ok(bounds.min.y <= 0 && bounds.min.y >= -0.5);
  assert.ok(bounds.max.y >= 26);
  assert.ok(bounds.min.x <= -15 && bounds.max.x >= 15);

  // Raycast directly onto 3D skeleton meshes from front-facing perspective camera
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 500);
  camera.position.set(0, 14, 60);
  camera.lookAt(0, 13.5, 0);
  camera.updateMatrixWorld(true);

  const castAtWorldPoint = (tx: number, ty: number, tz: number) => {
    const dir = new THREE.Vector3(tx, ty, tz).sub(camera.position).normalize();
    const raycaster = new THREE.Raycaster(camera.position.clone(), dir);
    const hits = raycaster.intersectObjects(result.pickTargets, false);
    assert.ok(hits.length > 0, `Expected raycast hit near (${tx}, ${ty}, ${tz})`);
    const rawId = hits[0].object.userData.componentId as string;
    return resolveSelectablePartId(components, rawId, 'sculpt');
  };

  assert.equal(castAtWorldPoint(0, 24.4, 0), 'hum_head');
  assert.equal(castAtWorldPoint(0, 18.0, 0), 'hum_chest');
  assert.equal(castAtWorldPoint(-12.0, 18.0, 0), 'hum_right_forearm');
  assert.equal(castAtWorldPoint(2.5, 8.5, 0), 'hum_left_upper_leg');

  const rightForearm = components.find((c) => c.id === 'hum_right_forearm')!;
  assert.equal(getComponentDisplayName(rightForearm), 'Antebraço direito');
});

test('Sculpting onto selected skeleton part creates separate user voxels and unified hide hides both skeleton and voxels', () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Modelagem Separada',
  });
  const components = project.metadata.entity!.components;
  const materials = createDefaultMaterials();
  const rightForearm = components.find((c) => c.id === 'hum_right_forearm')!;
  const head = components.find((c) => c.id === 'hum_head')!;

  // 1. Place voxel directly on Right Forearm skeleton surface
  const placement = computeFacePlacement({
    isGround: false,
    isSkeletonSurface: true,
    hitCell: { x: -12, y: 18, z: 0 },
    faceNormal: { x: 0, y: 1, z: 0 },
    buildSize: { w: 2, h: 2, d: 2 },
  });
  assert.deepEqual(placement, { x: -12, y: 18, z: 0 });

  let map = createBlockMapFromList(project.voxels);
  const built = applyBuildBlock(
    map,
    placement,
    { w: 2, h: 2, d: 2 },
    '#d97706',
    'mat_forged_steel',
    false,
    rightForearm.groupId,
  );
  assert.ok(built.changed);
  assert.equal(built.affectedIds.length, 1);
  const builtBlockId = built.affectedIds[0];
  map = built.nextMap;
  assert.equal(map.size, 1);
  assert.equal(map.get(builtBlockId)?.groupId, rightForearm.groupId);

  // Strict per-part isolation: filterBlockIdsForGroup & replaceComponentGeometry only touch target groupId
  const headReplacement = replaceComponentGeometry(map, head.groupId, [
    {
      id: 'custom_helm_1',
      x: -2,
      y: 22,
      z: -2,
      w: 4,
      h: 4,
      d: 4,
      color: '#f59e0b',
      materialId: 'mat_forged_steel',
      groupId: rightForearm.groupId, // intentionally mismatched; replaceComponentGeometry enforces head.groupId
    },
  ]);
  assert.equal(headReplacement.size, 2);
  const headOnly = filterBlockIdsForGroup(
    headReplacement,
    Array.from(headReplacement.keys()),
    head.groupId,
  );
  assert.deepEqual(headOnly, ['custom_helm_1']);

  // 2. Unified visibility: hiding Left Arm + Head hides both their skeleton segments (including dependent LeftElbow) AND Head user voxels without deleting data
  const hiddenIds = [
    'hum_head',
    'hum_left_shoulder',
    'hum_left_upper_arm',
    'hum_left_forearm',
    'hum_left_hand',
  ];
  const afterHide = setComponentsVisibility(components, hiddenIds, false);
  const hiddenGroups = new Set(afterHide.filter((c) => !c.visible).map((c) => c.groupId));

  const root = new THREE.Group();
  const hiddenSkeleton = buildEntitySkeletonHierarchy(root, {
    components: afterHide,
    poseRotations: {},
    selectedComponentId: rightForearm.id,
    isolatedComponentId: null,
    hiddenGroups,
    workspaceMode: 'sculpt',
    isSoftwareGl: true,
  });
  const visibleSkeletonIds = new Set(
    hiddenSkeleton.pickTargets.map((m) => m.userData.componentId as string),
  );
  assert.equal(visibleSkeletonIds.has('hum_head'), false);
  assert.equal(visibleSkeletonIds.has('hum_left_forearm'), false);
  assert.equal(visibleSkeletonIds.has('hum_left_elbow'), false, 'Dependent joint hides with limb');
  assert.equal(visibleSkeletonIds.has('hum_right_forearm'), true);
  assert.equal(visibleSkeletonIds.has('hum_chest'), true);

  // Head user voxel is hidden from occupancy and chunks, while Right Forearm voxel stays visible and Head data remains in BlockMap
  const occupancy = new SpatialOccupancyIndex(headReplacement, materials, hiddenGroups);
  assert.equal(occupancy.get(-2, 22, -2), undefined);
  assert.equal(occupancy.get(-12, 18, 0)?.blockId, builtBlockId);

  const chunks = groupBlocksByChunk(headReplacement, hiddenGroups);
  let visibleChunkBlockCount = 0;
  for (const list of chunks.values()) visibleChunkBlockCount += list.length;
  assert.equal(visibleChunkBlockCount, 1);
  assert.equal(headReplacement.size, 2, 'Hiding parts must never delete user voxel geometry');

  const restored = restoreAllComponentsVisibility(afterHide);
  assert.ok(restored.every((c) => c.visible));
});

test('Articulated 3D skeleton hierarchy propagates joint rotations in rig_test mode', () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Pose Articulada 3D',
  });
  const components = project.metadata.entity!.components;

  const restRoot = new THREE.Group();
  const restBuild = buildEntitySkeletonHierarchy(restRoot, {
    components,
    poseRotations: {},
    selectedComponentId: 'hum_right_upper_arm',
    isolatedComponentId: null,
    hiddenGroups: new Set(),
    workspaceMode: 'rig_test',
    isSoftwareGl: true,
  });
  restRoot.updateMatrixWorld(true);
  const restHandPos = new THREE.Vector3();
  restBuild.pivotNodes.get('hum_right_hand')!.getWorldPosition(restHandPos);

  const posedRoot = new THREE.Group();
  const posedBuild = buildEntitySkeletonHierarchy(posedRoot, {
    components,
    poseRotations: { hum_right_upper_arm: { x: 0, y: 0, z: 55 } },
    selectedComponentId: 'hum_right_upper_arm',
    isolatedComponentId: null,
    hiddenGroups: new Set(),
    workspaceMode: 'rig_test',
    isSoftwareGl: true,
  });
  posedRoot.updateMatrixWorld(true);
  const posedHandPos = new THREE.Vector3();
  posedBuild.pivotNodes.get('hum_right_hand')!.getWorldPosition(posedHandPos);

  assert.ok(
    restHandPos.distanceTo(posedHandPos) > 2.0,
    'Rotating RightUpperArm must move downstream RightHand 3D skeleton mesh',
  );
});

test('Thin guide skeleton uses slim rods/markers (no solid mannequin volumes), effortless off-axis hitboxes, free proportions, and zero export leakage', async () => {
  const { buildExportSceneGraph, createDefaultGltfOptions, exportSceneToGltfOrGlb } =
    await import('../export/gltfExporter');
  const { buildMfsProject } = await import('../project/mfsFormat');

  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Esqueleto Fino Rig',
  });
  const components = project.metadata.entity!.components;
  const materials = createDefaultMaterials();

  const root = new THREE.Group();
  const built = buildEntitySkeletonHierarchy(root, {
    components,
    poseRotations: {},
    selectedComponentId: 'hum_chest',
    isolatedComponentId: null,
    hiddenGroups: new Set(),
    workspaceMode: 'sculpt',
    isSoftwareGl: true,
  });
  root.updateMatrixWorld(true);

  const visibleMeshes = built.pickTargets.filter((m) => !m.userData.isSkeletonCollider);
  const colliderMeshes = built.pickTargets.filter((m) => Boolean(m.userData.isSkeletonCollider));
  assert.ok(visibleMeshes.length >= 25, 'Expected visible thin guide rods and joint markers');
  assert.ok(colliderMeshes.length >= 25, 'Expected generous invisible raycast hitboxes');

  // Assert zero bulky solid BoxGeometry or thick CylinderGeometry on visible skeleton meshes
  for (const mesh of visibleMeshes) {
    assert.notEqual(
      mesh.geometry.type,
      'BoxGeometry',
      `Visible guide mesh for ${mesh.userData.componentId} must not use solid BoxGeometry`,
    );
    if (mesh.geometry instanceof THREE.CylinderGeometry) {
      assert.ok(
        mesh.geometry.parameters.radiusTop <= 0.15 &&
          mesh.geometry.parameters.radiusBottom <= 0.15,
        `Visible bone rod radius too thick: ${mesh.geometry.parameters.radiusTop}`,
      );
    }
    if (mesh.geometry instanceof THREE.SphereGeometry) {
      assert.ok(
        mesh.geometry.parameters.radius <= 0.35,
        `Visible joint marker radius too large: ${mesh.geometry.parameters.radius}`,
      );
    }
  }

  // Assert every collider mesh stays visible=true for THREE.Raycaster while rendering 0 pixels
  for (const col of colliderMeshes) {
    assert.equal(col.visible, true);
    const mat = col.material as THREE.MeshBasicMaterial;
    assert.equal(mat.colorWrite, false);
    assert.equal(mat.opacity, 0);
  }

  // Raycast slightly off the thin rod (y=18.75, 0.75 units above y=18 bone) still selects hum_right_forearm cleanly
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 500);
  cam.position.set(0, 14, 60);
  cam.lookAt(0, 13.5, 0);
  cam.updateMatrixWorld(true);

  const rayPoint = (tx: number, ty: number, tz: number) => {
    const dir = new THREE.Vector3(tx, ty, tz).sub(cam.position).normalize();
    const rc = new THREE.Raycaster(cam.position.clone(), dir);
    const hits = rc.intersectObjects(built.pickTargets, false);
    assert.ok(hits.length > 0, `Expected off-axis hitbox hit near (${tx}, ${ty}, ${tz})`);
    return resolveSelectablePartId(
      components,
      hits[0].object.userData.componentId as string,
      'sculpt',
    );
  };

  assert.equal(rayPoint(-12, 18.75, 0.25), 'hum_right_forearm');
  assert.equal(rayPoint(2.5, 8.5, 1.15), 'hum_left_upper_leg');
  assert.equal(rayPoint(1.8, 24.5, 0), 'hum_head');
  assert.equal(rayPoint(2.2, 16.0, 0.5), 'hum_chest');

  // Free anatomy modeling: sculpt oversized armor chest & thick forearm beyond thin guide dimensions
  const chest = components.find((c) => c.id === 'hum_chest')!;
  const rightForearm = components.find((c) => c.id === 'hum_right_forearm')!;
  let map = createBlockMapFromList([]);
  const chestRes = applyBuildBlock(
    map,
    { x: -6, y: 13, z: -3 },
    { w: 12, h: 7, d: 6 },
    '#64748b',
    'mat_forged_steel',
    false,
    chest.groupId,
  );
  assert.equal(chestRes.changed, true, 'User must be free to sculpt wider/deeper chest anatomy');
  map = chestRes.nextMap;

  const armRes = applyBuildBlock(
    map,
    { x: -15, y: 15, z: -3 },
    { w: 5, h: 6, d: 6 },
    '#d97706',
    'mat_forged_steel',
    false,
    rightForearm.groupId,
  );
  assert.equal(armRes.changed, true, 'User must be free to sculpt thick/custom limbs');
  map = armRes.nextMap;

  // Export scene graph and GLB: ONLY user voxel meshes are exported (2 sculpted parts = 2 meshes, 0 guide skeleton meshes)
  const mfs = buildMfsProject({
    projectId: project.projectId,
    projectName: project.projectName,
    assetType: project.assetType,
    voxelUnit: project.voxelUnit,
    spatialUnit: project.spatialUnit,
    createdAt: project.createdAt,
    transform: project.transform,
    voxels: map,
    symmetryX: false,
    groups: project.metadata.groups,
    layers: project.metadata.layers,
    materials,
    anchors: project.metadata.anchors,
    entity: project.metadata.entity,
  });

  const gltfOpts = createDefaultGltfOptions('game');
  const builtExport = buildExportSceneGraph(
    {
      projectName: mfs.projectName,
      blocks: map,
      materials,
      groups: mfs.metadata.groups,
      components,
      anchors: mfs.metadata.anchors,
      transform: mfs.transform,
    },
    gltfOpts,
  );
  assert.equal(builtExport.stats.meshCount, 2, 'Only user voxel meshes should export');
  assert.equal(builtExport.stats.jointCount, 26);

  let exportedMeshNodes = 0;
  builtExport.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      exportedMeshNodes++;
      assert.ok(!obj.userData.isSkeletonSegment, 'Guide skeleton must never export');
    }
  });
  assert.equal(exportedMeshNodes, 2);
  builtExport.dispose();

  const glbOut = await exportSceneToGltfOrGlb(
    {
      projectName: mfs.projectName,
      blocks: map,
      materials,
      groups: mfs.metadata.groups,
      components,
      anchors: mfs.metadata.anchors,
      transform: mfs.transform,
    },
    gltfOpts,
  );
  assert.ok((glbOut.data as ArrayBuffer).byteLength > 100);
  assert.equal(glbOut.stats.meshCount, 2);
});



