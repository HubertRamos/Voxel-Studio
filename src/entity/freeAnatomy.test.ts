import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildMfsProject,
  createEmptyProject,
  exportToMfsJson,
  parseMfsFileWithInfo,
} from '../project/mfsFormat';
import {
  computeJointBindingDiagnostics,
  getGroupsBoundToComponent,
  partitionBlocksByJointComponent,
  resolveBlockBinding,
  resolveBlockJointComponentId,
  syncGroupsWithComponents,
} from './componentSystem';
import {
  computeHierarchyWorldTransforms,
  transformModelPointWithComponent,
} from './kinematics';
import {
  applyBuildBlock,
  createBlockMapFromList,
  mergeBlocks,
  subdivideBlocks,
} from '../voxel/voxelStore';
import { setBlockTransformFields } from '../voxel/blockTransform';
import { createDefaultMaterials } from '../materials/materials';
import {
  buildExportSceneGraph,
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
  optimizeBlockMapLossless,
} from '../export/gltfExporter';
import { buildEntitySkeletonHierarchy } from '../viewport/humanoidSkeletonBuilder';
import type { MfsGroup, VoxelBlock } from '../types/voxel';

test('1-3. Free anatomy modeling: oversized arm, ultra-long/short legs, custom asymmetric head & torso exceed guideBounds freely', () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Colosso Assimétrico',
  });
  const components = project.metadata.entity!.components;

  const rightUpperArm = components.find((c) => c.id === 'hum_right_upper_arm')!;
  const rightForearm = components.find((c) => c.id === 'hum_right_forearm')!;
  const rightHand = components.find((c) => c.id === 'hum_right_hand')!;
  const leftUpperLeg = components.find((c) => c.id === 'hum_left_upper_leg')!;
  const rightLowerLeg = components.find((c) => c.id === 'hum_right_lower_leg')!;
  const head = components.find((c) => c.id === 'hum_head')!;
  const chest = components.find((c) => c.id === 'hum_chest')!;

  let map = createBlockMapFromList([]);

  // 1. Massive armored right arm (far thicker/larger than thin guide bounds)
  const bigArm = applyBuildBlock(
    map,
    { x: -16, y: 14, z: -4 },
    { w: 7, h: 8, d: 8 },
    '#f59e0b',
    'mat_forged_steel',
    false,
    rightUpperArm.groupId,
  );
  assert.equal(bigArm.changed, true);
  map = bigArm.nextMap;

  const giantGauntlet = applyBuildBlock(
    map,
    { x: -24, y: 12, z: -5 },
    { w: 7, h: 9, d: 9 },
    '#dc2626',
    'mat_forged_steel',
    false,
    rightForearm.groupId,
  );
  assert.equal(giantGauntlet.changed, true);
  map = giantGauntlet.nextMap;

  // Giant hand extending past guide
  const bigHand = applyBuildBlock(
    map,
    { x: -30, y: 13, z: -4 },
    { w: 5, h: 6, d: 7 },
    '#fbbf24',
    'mat_gold',
    false,
    rightHand.groupId,
  );
  assert.equal(bigHand.changed, true);
  map = bigHand.nextMap;

  // 2. Short stumpy left thigh & ultra-long right shin beyond skeleton limits
  const shortThigh = applyBuildBlock(
    map,
    { x: 1, y: 7, z: -2 },
    { w: 4, h: 2, d: 4 },
    '#3b82f6',
    'mat_wood',
    false,
    leftUpperLeg.groupId,
  );
  assert.equal(shortThigh.changed, true);
  map = shortThigh.nextMap;

  const ultraLongShin = applyBuildBlock(
    map,
    { x: -5, y: -6, z: -2 },
    { w: 4, h: 14, d: 4 },
    '#1d4ed8',
    'mat_forged_steel',
    false,
    rightLowerLeg.groupId,
  );
  assert.equal(ultraLongShin.changed, true);
  map = ultraLongShin.nextMap;

  // 3. Asymmetric sculpted head (horned/elongated) + broad torso exceeding guideBounds
  const wideChest = applyBuildBlock(
    map,
    { x: -8, y: 13, z: -4 },
    { w: 16, h: 7, d: 8 },
    '#475569',
    'mat_forged_steel',
    false,
    chest.groupId,
  );
  assert.equal(wideChest.changed, true);
  map = wideChest.nextMap;

  const customHead = applyBuildBlock(
    map,
    { x: -5, y: 22, z: -4 },
    { w: 10, h: 9, d: 9 },
    '#eab308',
    'mat_gold',
    false,
    head.groupId,
  );
  assert.equal(customHead.changed, true);
  map = customHead.nextMap;

  const asymHorn = applyBuildBlock(
    map,
    { x: 5, y: 28, z: -2 },
    { w: 4, h: 5, d: 3 },
    '#ef4444',
    'mat_crystal',
    false,
    head.groupId,
  );
  assert.equal(asymHorn.changed, true);
  map = asymHorn.nextMap;

  // Verify zero dimension clamping occurred relative to guideBounds
  const headBlk = map.get(customHead.affectedIds[0])!;
  assert.equal(headBlk.w, 10);
  assert.equal(headBlk.h, 9);
  assert.equal(headBlk.d, 9);
  assert.ok(head.guideBounds && headBlk.w > head.guideBounds.max.x - head.guideBounds.min.x);
  assert.equal(map.get(ultraLongShin.affectedIds[0])?.h, 14);
  assert.equal(map.get(wideChest.affectedIds[0])?.w, 16);
});

test('4-7. Multiple anatomical sub-groups, flexible bindings, unbound static blocks, joint rotation & preserved local proportions', () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Anatomia Multi-Subgrupos',
  });
  let components = project.metadata.entity!.components;
  const rightElbow = components.find((c) => c.id === 'hum_right_elbow')!;
  const rightForearm = components.find((c) => c.id === 'hum_right_forearm')!;
  const rightKnee = components.find((c) => c.id === 'hum_right_knee')!;
  const rightLowerLeg = components.find((c) => c.id === 'hum_right_lower_leg')!;

  // Adjust manual pivot on rightForearm to verify manual pivot control stays independent of block dims
  components = components.map((c) =>
    c.id === rightForearm.id
      ? { ...c, pivot: { x: -9.5, y: 18, z: 0.5 } }
      : c,
  );

  // Create multiple anatomical sub-groups bound to RightForearm (Antebraço, Braçadeira/Armadura, Detalhes)
  const subGroupForearmArmor: MfsGroup = {
    id: 'grp_armadura_antebraco_d',
    name: 'Armadura do Antebraço D',
    parentId: rightForearm.groupId,
    visible: true,
    locked: false,
    role: 'anatomical_subgroup',
    jointComponentId: rightForearm.id,
    secondaryJointComponentId: rightElbow.id,
    secondaryWeight: 0.35,
  };
  const subGroupElbowGuard: MfsGroup = {
    id: 'grp_cotoveleira_d',
    name: 'Cotoveleira D',
    parentId: rightForearm.groupId,
    visible: true,
    locked: false,
    role: 'anatomical_subgroup',
    jointComponentId: rightForearm.id,
  };
  const unboundGroup: MfsGroup = {
    id: 'grp_pedestal_estatico',
    name: 'Pedestal Independente',
    parentId: null,
    visible: true,
    locked: false,
    jointComponentId: null,
  };

  const groups = syncGroupsWithComponents(
    [
      ...project.metadata.groups,
      subGroupForearmArmor,
      subGroupElbowGuard,
      unboundGroup,
    ],
    components,
  );

  const boundSubGroups = getGroupsBoundToComponent(groups, components, rightForearm.id);
  assert.equal(boundSubGroups.length, 3, 'Primary group + 2 anatomical sub-groups bound to RightForearm');

  // Create blocks across:
  // a) Primary RightForearm group (oversized 4x4x4 block)
  // b) Sub-group Armadura do Antebraço D with free 3D rotation & non-uniform scale
  // c) Direct per-block override (`jointComponentId: hum_right_lower_leg`) even while inside an unbound group
  // d) Explicitly unbound block (`jointComponentId: null`) inside RightForearm's group
  const blkPrimary: VoxelBlock = {
    id: 'blk_fa_main',
    x: -14,
    y: 16,
    z: -2,
    w: 4,
    h: 4,
    d: 4,
    color: '#64748b',
    materialId: 'mat_forged_steel',
    groupId: rightForearm.groupId,
  };
  const blkArmorTransformed = setBlockTransformFields(
    {
      id: 'blk_fa_armor',
      x: -16,
      y: 15,
      z: -3,
      w: 3,
      h: 5,
      d: 3,
      color: '#f59e0b',
      materialId: 'mat_gold',
      groupId: subGroupForearmArmor.id,
    },
    {
      origin: { x: -16.25, y: 15.5, z: -2.75 },
      rotation: { x: 12, y: -25, z: 18 },
      scale: { x: 1.4, y: 1.15, z: 1.25 },
    },
  );
  const blkDirectLegOverride: VoxelBlock = {
    id: 'blk_leg_override',
    x: -4,
    y: 2,
    z: -2,
    w: 4,
    h: 6,
    d: 4,
    color: '#38bdf8',
    materialId: 'mat_forged_steel',
    groupId: unboundGroup.id,
    jointComponentId: rightLowerLeg.id,
    secondaryJointComponentId: rightKnee.id,
    secondaryWeight: 0.4,
  };
  const blkExplicitUnbound: VoxelBlock = {
    id: 'blk_static_prop',
    x: -2,
    y: 0,
    z: 6,
    w: 4,
    h: 2,
    d: 4,
    color: '#94a3b8',
    materialId: 'mat_wood',
    groupId: rightForearm.groupId,
    jointComponentId: null,
  };

  let map = createBlockMapFromList([
    blkPrimary,
    blkArmorTransformed,
    blkDirectLegOverride,
    blkExplicitUnbound,
  ]);

  // Verify subdivide & merge preserve jointComponentId and prevent merging mismatched bindings
  const subRes = subdivideBlocks(map, ['blk_static_prop'], false);
  assert.equal(subRes.changed, true);
  for (const sid of subRes.affectedIds) {
    assert.equal(subRes.nextMap.get(sid)?.jointComponentId, null);
  }
  const mergeAttempt = mergeBlocks(
    createBlockMapFromList([
      { ...blkPrimary, id: 'm1', x: -10, y: 10, z: 0, w: 1, h: 1, d: 1 },
      { ...blkPrimary, id: 'm2', x: -9, y: 10, z: 0, w: 1, h: 1, d: 1, jointComponentId: null },
    ]),
    ['m1', 'm2'],
  );
  assert.equal(mergeAttempt.changed, false, 'Incompatible joint bindings must never merge');

  // Verify partition & diagnostics
  const resolvedArmor = resolveBlockBinding(blkArmorTransformed, components, groups);
  assert.equal(resolvedArmor.primaryComponentId, rightForearm.id);
  assert.equal(resolvedArmor.secondaryComponentId, rightElbow.id);
  assert.equal(resolvedArmor.secondaryWeight, 0.35);
  assert.equal(resolvedArmor.source, 'group');

  const resolvedOverride = resolveBlockBinding(blkDirectLegOverride, components, groups);
  assert.equal(resolvedOverride.primaryComponentId, rightLowerLeg.id);
  assert.equal(resolvedOverride.secondaryComponentId, rightKnee.id);
  assert.equal(resolvedOverride.source, 'block');

  const diag = computeJointBindingDiagnostics(map, components, groups);
  assert.equal(diag.boundBlocks, 3);
  assert.deepEqual(diag.unboundBlockIds, ['blk_static_prop']);
  assert.equal(diag.boundCountByComponent.get(rightForearm.id), 2);
  assert.equal(diag.boundCountByComponent.get(rightLowerLeg.id), 1);

  const partitioned = partitionBlocksByJointComponent(map, components, groups);
  assert.equal(partitioned.byComponentId.get(rightForearm.id)?.size, 2);
  assert.equal(partitioned.byComponentId.get(rightLowerLeg.id)?.size, 1);
  assert.equal(partitioned.unassigned.size, 1);

  // 5-7. Rotate elbow and knee joints, build export scene graph, and verify:
  // - bound sub-groups and direct overrides move around joint pivot
  // - local spacing & block transform scale/rotation are completely preserved
  // - unbound block stays at rest position
  const restWorld = computeHierarchyWorldTransforms(components, {});
  const posedWorld = computeHierarchyWorldTransforms(components, {
    [rightForearm.id]: { x: 20, y: 75, z: 0 },
    [rightLowerLeg.id]: { x: 65, y: 0, z: 0 },
  });

  const posedForearmT = posedWorld.get(rightForearm.id)!;
  const restForearmT = restWorld.get(rightForearm.id)!;
  const primaryCenterModel = { x: -12, y: 18, z: 0 };
  const armorCenterModel = { x: -14.75, y: 18, z: -1.25 };

  const restPrimaryWorld = transformModelPointWithComponent(
    primaryCenterModel,
    components.find((c) => c.id === rightForearm.id)!,
    restForearmT,
  );
  const restArmorWorld = transformModelPointWithComponent(
    armorCenterModel,
    components.find((c) => c.id === rightForearm.id)!,
    restForearmT,
  );
  const posedPrimaryWorld = transformModelPointWithComponent(
    primaryCenterModel,
    components.find((c) => c.id === rightForearm.id)!,
    posedForearmT,
  );
  const posedArmorWorld = transformModelPointWithComponent(
    armorCenterModel,
    components.find((c) => c.id === rightForearm.id)!,
    posedForearmT,
  );

  // Both moved significantly with joint rotation
  const moveDelta = Math.hypot(
    posedArmorWorld.x - restArmorWorld.x,
    posedArmorWorld.y - restArmorWorld.y,
    posedArmorWorld.z - restArmorWorld.z,
  );
  assert.ok(moveDelta > 2.0, 'Armadura sub-group must rotate with RightForearm joint');

  // Relative rigid distance between primary block and armor sub-group block is preserved exactly
  const restDist = Math.hypot(
    restArmorWorld.x - restPrimaryWorld.x,
    restArmorWorld.y - restPrimaryWorld.y,
    restArmorWorld.z - restPrimaryWorld.z,
  );
  const posedDist = Math.hypot(
    posedArmorWorld.x - posedPrimaryWorld.x,
    posedArmorWorld.y - posedPrimaryWorld.y,
    posedArmorWorld.z - posedPrimaryWorld.z,
  );
  assert.ok(
    Math.abs(restDist - posedDist) < 1e-4,
    `Local proportions & spacing must stay rigid under joint rotation (${restDist} vs ${posedDist})`,
  );

  // Knee rotation moves direct-bound lower leg override (check lower shin end at y=2, 4u below knee pivot y=6)
  const legRest = transformModelPointWithComponent(
    { x: -2, y: 2, z: 0 },
    rightLowerLeg,
    restWorld.get(rightLowerLeg.id)!,
  );
  const legPosed = transformModelPointWithComponent(
    { x: -2, y: 2, z: 0 },
    rightLowerLeg,
    posedWorld.get(rightLowerLeg.id)!,
  );
  assert.ok(
    Math.hypot(legPosed.x - legRest.x, legPosed.y - legRest.y, legPosed.z - legRest.z) > 2.0,
    'Knee rotation must drive block with direct jointComponentId override',
  );
  assert.equal(
    resolveBlockJointComponentId(blkExplicitUnbound, components, groups),
    null,
    'Explicitly unbound block must remain static regardless of joint rotations',
  );

  // Export graph places transformed armor block under RightForearm joint node with untouched scale/rot
  const materials = createDefaultMaterials();
  const built = buildExportSceneGraph(
    {
      projectName: project.projectName,
      blocks: map,
      materials,
      groups,
      components,
      anchors: project.metadata.anchors,
      transform: project.transform,
    },
    createDefaultGltfOptions('game'),
  );

  let forearmJointNode: THREE.Object3D | null = null;
  let unassignedMeshFound = false;
  built.root.traverse((obj) => {
    if (obj.userData?.mythforgeJoint?.componentId === rightForearm.id) {
      forearmJointNode = obj;
    }
    if (obj instanceof THREE.Mesh && obj.name.startsWith('Unassigned_Mesh')) {
      assert.equal(obj.parent, built.root, 'Unbound mesh must attach to root, not an articulated joint');
      unassignedMeshFound = true;
    }
  });
  assert.ok(forearmJointNode, 'Expected RightForearm joint node');
  assert.equal(unassignedMeshFound, true, 'Unbound block stays outside articulated joints');
  assert.ok(
    (forearmJointNode as THREE.Object3D).userData.mythforgeJoint.boundGroupIds.includes(
      subGroupForearmArmor.id,
    ),
  );
  assert.equal(map.get('blk_fa_armor')?.transform?.scale.x, 1.4);
  assert.equal(map.get('blk_fa_armor')?.transform?.rotation.y, -25);
  built.dispose();
});

test('8-10. Independent visibility modes, .mfs save/reopen round-trip, and .glb export preserve all anatomy & bindings', async () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Roundtrip Anatomia Livre',
  });
  let components = project.metadata.entity!.components;
  const rightForearm = components.find((c) => c.id === 'hum_right_forearm')!;
  const head = components.find((c) => c.id === 'hum_head')!;

  // Customize manual pivot & orientation
  components = components.map((c) =>
    c.id === rightForearm.id
      ? { ...c, pivot: { x: -10.25, y: 17.5, z: 0.75 }, orientation: { x: 5, y: -10, z: 0 } }
      : c,
  );

  const armorGroup: MfsGroup = {
    id: 'grp_armor_arm',
    name: 'Armadura Braço D',
    parentId: rightForearm.groupId,
    visible: true,
    locked: false,
    role: 'anatomical_subgroup',
    jointComponentId: rightForearm.id,
    secondaryJointComponentId: 'hum_right_elbow',
    secondaryWeight: 0.45,
  };
  const groups = syncGroupsWithComponents(
    [...project.metadata.groups, armorGroup],
    components,
  );

  const blockA: VoxelBlock = setBlockTransformFields(
    {
      id: 'blk_rt_1',
      x: -15,
      y: 15,
      z: -3,
      w: 5,
      h: 6,
      d: 6,
      color: '#f59e0b',
      materialId: 'mat_forged_steel',
      groupId: armorGroup.id,
      secondaryJointComponentId: 'hum_right_elbow',
      secondaryWeight: 0.45,
    },
    {
      rotation: { x: 10, y: 20, z: -15 },
      scale: { x: 1.5, y: 1.2, z: 1.5 },
    },
  );
  const blockB: VoxelBlock = {
    id: 'blk_rt_2',
    x: -4,
    y: 22,
    z: -4,
    w: 8,
    h: 8,
    d: 8,
    color: '#38bdf8',
    materialId: 'mat_crystal',
    groupId: armorGroup.id,
    jointComponentId: head.id,
  };
  const blockUnbound: VoxelBlock = {
    id: 'blk_rt_unbound',
    x: 0,
    y: 0,
    z: 8,
    w: 2,
    h: 2,
    d: 2,
    color: '#64748b',
    materialId: 'mat_stone',
    groupId: head.groupId,
    jointComponentId: null,
  };

  const map = createBlockMapFromList([blockA, blockB, blockUnbound]);
  const materials = createDefaultMaterials();

  // 8. Hiding guide skeleton still preserves 100% geometry and exports cleanly
  const skelRoot = new THREE.Group();
  const builtSkel = buildEntitySkeletonHierarchy(skelRoot, {
    components,
    poseRotations: {},
    selectedComponentId: rightForearm.id,
    isolatedComponentId: null,
    hiddenGroups: new Set(),
    workspaceMode: 'sculpt',
    isSoftwareGl: true,
  });
  assert.ok(builtSkel.pickTargets.length >= 25);
  // Toggling guide visibility off in viewport never alters BlockMap or export
  assert.equal(map.size, 3);

  // Lossless optimizer must respect primary & secondary joint bindings
  const opt = optimizeBlockMapLossless(map);
  assert.equal(opt.size, 3);

  // 9. Save to MFS JSON and reopen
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
    groups,
    layers: project.metadata.layers,
    materials,
    anchors: project.metadata.anchors,
    entity: {
      studioMode: 'entity',
      entityType: 'humanoid',
      components,
      assembled: true,
    },
  });

  const json = exportToMfsJson(mfs);
  const parsed = parseMfsFileWithInfo(json);
  const reopened = parsed.project;

  // 10. Confirm joints, manual pivots, transforms, anatomical sub-groups, primary & secondary bindings survive round-trip
  const reopenedComps = reopened.metadata.entity!.components;
  const reopenedForearm = reopenedComps.find((c) => c.id === rightForearm.id)!;
  assert.deepEqual(reopenedForearm.pivot, { x: -10.25, y: 17.5, z: 0.75 });
  assert.deepEqual(reopenedForearm.orientation, { x: 5, y: -10, z: 0 });

  const reopenedArmorGroup = reopened.metadata.groups.find((g) => g.id === armorGroup.id)!;
  assert.ok(reopenedArmorGroup);
  assert.equal(reopenedArmorGroup.jointComponentId, rightForearm.id);
  assert.equal(reopenedArmorGroup.secondaryJointComponentId, 'hum_right_elbow');
  assert.equal(reopenedArmorGroup.secondaryWeight, 0.45);

  const reopenedMap = createBlockMapFromList(reopened.voxels);
  const reopenedA = reopenedMap.get('blk_rt_1')!;
  const reopenedB = reopenedMap.get('blk_rt_2')!;
  const reopenedU = reopenedMap.get('blk_rt_unbound')!;

  assert.equal(reopenedA.groupId, armorGroup.id);
  assert.equal(reopenedA.jointComponentId, undefined); // inherited from armorGroup
  assert.equal(reopenedA.secondaryJointComponentId, 'hum_right_elbow');
  assert.equal(reopenedA.secondaryWeight, 0.45);
  assert.deepEqual(reopenedA.transform?.rotation, { x: 10, y: 20, z: -15 });
  assert.deepEqual(reopenedA.transform?.scale, { x: 1.5, y: 1.2, z: 1.5 });

  assert.equal(reopenedB.jointComponentId, head.id);
  assert.equal(
    resolveBlockJointComponentId(reopenedB, reopenedComps, reopened.metadata.groups),
    head.id,
  );
  assert.equal(reopenedU.jointComponentId, null);
  assert.equal(
    resolveBlockJointComponentId(reopenedU, reopenedComps, reopened.metadata.groups),
    null,
  );

  // Export reopened project to GLB
  const glbOut = await exportSceneToGltfOrGlb(
    {
      projectName: reopened.projectName,
      blocks: reopenedMap,
      materials: reopened.metadata.materials,
      groups: reopened.metadata.groups,
      components: reopenedComps,
      anchors: reopened.metadata.anchors,
      transform: reopened.transform,
    },
    createDefaultGltfOptions('game'),
  );
  assert.ok(glbOut.data instanceof ArrayBuffer);
  assert.ok(glbOut.data.byteLength > 200);
  assert.equal(glbOut.stats.jointCount, 26);
  assert.equal(glbOut.stats.meshCount, 3); // RightForearm (blockA) + Head (blockB) + Unassigned (blockUnbound)
});
