import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEmptyProject } from '../project/mfsFormat';
import {
  applyBuildBlock,
  applyPaintBlocks,
  createBlockMapFromList,
  type BlockMap,
} from '../voxel/voxelStore';
import { createDefaultMaterials, DEFAULT_MATERIAL_ID } from '../materials/materials';
import { setComponentsVisibility } from '../entity/componentSystem';
import { buildEntitySkeletonHierarchy } from '../viewport/humanoidSkeletonBuilder';
import { HUMANOID_TUTORIAL } from './humanoidTutorial';
import { FREE_LEARNING_CONCEPTS, LEARNING_CATALOG } from './learningCatalog';
import {
  applyTutorialActionEvent,
  createInitialTutorialState,
} from './useTutorial';
import type {
  TutorialPersistedState,
  TutorialVerificationSnapshot,
} from './types';

function makeSnapshot(
  overrides: Partial<TutorialVerificationSnapshot> = {},
): TutorialVerificationSnapshot {
  return {
    studioMode: 'asset',
    entityType: null,
    workspaceMode: 'sculpt',
    activeTool: 'build',
    components: [],
    selectedComponentId: null,
    isolatedComponentId: null,
    activeGroupId: null,
    blockMap: new Map(),
    poseRotations: {},
    newProjectModalVisible: false,
    openModalVisible: false,
    exportModalVisible: false,
    hoveredComponentId: null,
    milestones: {},
    exploredPartIds: [],
    ...overrides,
  };
}

test('Learning Center catalog includes all required topics and Free Learning concepts', () => {
  assert.ok(LEARNING_CATALOG.length >= 10);
  const titles = LEARNING_CATALOG.map((c) => c.title).join(' | ');
  for (const keyword of [
    'Introdução',
    'Primeiros passos',
    'tamanhos diferentes',
    'Humanoid',
    'selecionar partes',
    'modelar cada parte',
    'esconder e mostrar',
    'pintura',
    'articulações',
    'salvar e exportar',
  ]) {
    assert.ok(
      titles.toLowerCase().includes(keyword.toLowerCase()),
      `Missing learning catalog entry for ${keyword}`,
    );
  }
  assert.ok(FREE_LEARNING_CONCEPTS.length >= 6);
  assert.equal(HUMANOID_TUTORIAL.steps.length, 10);
});

test('Full 10-step Humanoid tutorial validates real editor state, blocks incomplete steps, resumes, and restarts', () => {
  let tutState: TutorialPersistedState = {
    ...createInitialTutorialState(),
    activeTutorialId: HUMANOID_TUTORIAL.id,
    isRunning: true,
    currentStepIndex: 0,
  };

  const evaluateCurrent = (snapBase: Omit<TutorialVerificationSnapshot, 'milestones' | 'exploredPartIds'>) => {
    const step = HUMANOID_TUTORIAL.steps[tutState.currentStepIndex];
    return step.evaluate({
      ...snapBase,
      milestones: tutState.stepMilestones[step.id] ?? {},
      exploredPartIds: tutState.exploredPartIdsByStep[step.id] ?? [],
    });
  };

  // --- STEP 1: Create Humanoid (blocked while in Asset Studio) ---
  const assetProj = createEmptyProject('Ativo Inicial');
  let snapBase: Omit<TutorialVerificationSnapshot, 'milestones' | 'exploredPartIds'> = {
    studioMode: 'asset',
    entityType: null,
    workspaceMode: 'sculpt',
    activeTool: 'build',
    components: [],
    selectedComponentId: null,
    isolatedComponentId: null,
    activeGroupId: null,
    blockMap: createBlockMapFromList(assetProj.voxels),
    poseRotations: {},
    newProjectModalVisible: false,
    openModalVisible: false,
    exportModalVisible: false,
    hoveredComponentId: null,
  };

  let evalRes = evaluateCurrent(snapBase);
  assert.equal(evalRes.completed, false, 'Step 1 must not complete in Asset mode');
  assert.equal(evalRes.highlightTarget?.selector, '[data-testid="btn-new-project"]');

  // Open NewProjectModal shifts highlight inside modal
  evalRes = evaluateCurrent({ ...snapBase, newProjectModalVisible: true });
  assert.equal(evalRes.completed, false);
  assert.equal(
    evalRes.highlightTarget?.selector,
    '[data-testid="confirm-new-project-btn"]',
  );

  // Create Humanoid project
  const humProj = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Guardião Tutorial',
  });
  const comps = humProj.metadata.entity!.components;
  const head = comps.find((c) => c.id === 'hum_head')!;
  const chest = comps.find((c) => c.id === 'hum_chest')!;
  const rForearm = comps.find((c) => c.id === 'hum_right_forearm')!;
  const materials = createDefaultMaterials();

  snapBase = {
    ...snapBase,
    studioMode: 'entity',
    entityType: 'humanoid',
    components: comps,
    selectedComponentId: head.id,
    activeGroupId: head.groupId,
    activeTool: 'select',
    blockMap: createBlockMapFromList(humProj.voxels),
    newProjectModalVisible: false,
  };
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'created_humanoid' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'sculpt',
      chestVisible: true,
    },
  );
  evalRes = evaluateCurrent(snapBase);
  assert.equal(evalRes.completed, true, 'Step 1 completes once Humanoid is created');

  // --- STEP 2: Explore skeleton (requires 3 distinct parts) ---
  tutState = { ...tutState, currentStepIndex: 1, completedStepIds: ['step_create_humanoid'] };
  evalRes = evaluateCurrent(snapBase);
  assert.equal(evalRes.completed, false, 'Step 2 requires exploring 3 parts');

  for (const partId of ['hum_head', 'hum_chest']) {
    tutState = applyTutorialActionEvent(
      tutState,
      { type: 'hovered_skeleton_part', componentId: partId },
      {
        studioMode: 'entity',
        entityType: 'humanoid',
        workspaceMode: 'sculpt',
        chestVisible: true,
      },
    );
  }
  assert.equal(evaluateCurrent(snapBase).completed, false, '2 parts is not enough');

  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'hovered_skeleton_part', componentId: 'hum_left_forearm' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'sculpt',
      chestVisible: true,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, true, '3 distinct parts completes Step 2');

  // --- STEP 3: Select Right Forearm ---
  tutState = { ...tutState, currentStepIndex: 2 };
  evalRes = evaluateCurrent(snapBase);
  assert.equal(evalRes.completed, false, 'Head selected instead of Right Forearm');
  assert.equal(evalRes.skeletonHighlightId, 'hum_right_forearm');

  // Verify Three.js skeleton builder accepts tutorialHighlightId cleanly
  const skelRoot = new THREE.Group();
  const builtSkel = buildEntitySkeletonHierarchy(skelRoot, {
    components: comps,
    poseRotations: {},
    selectedComponentId: head.id,
    isolatedComponentId: null,
    hiddenGroups: new Set(),
    workspaceMode: 'sculpt',
    isSoftwareGl: true,
    tutorialHighlightId: evalRes.skeletonHighlightId,
  });
  assert.ok(builtSkel.pickTargets.some((m) => m.userData.componentId === 'hum_right_forearm'));

  snapBase = {
    ...snapBase,
    selectedComponentId: rForearm.id,
    activeGroupId: rForearm.groupId,
  };
  assert.equal(evaluateCurrent(snapBase).completed, true, 'Selecting Right Forearm passes Step 3');

  // --- STEP 4: Build >= 2 voxels on Right Forearm ---
  tutState = { ...tutState, currentStepIndex: 3 };
  assert.equal(evaluateCurrent(snapBase).completed, false, '0 voxels must block Step 4');

  snapBase = { ...snapBase, activeTool: 'build' };
  let map: BlockMap = snapBase.blockMap;
  const b1 = applyBuildBlock(
    map,
    { x: -12, y: 18, z: 0 },
    { w: 2, h: 2, d: 2 },
    '#f59e0b',
    DEFAULT_MATERIAL_ID,
    false,
    rForearm.groupId,
  );
  assert.ok(b1.changed);
  map = b1.nextMap;
  snapBase = { ...snapBase, blockMap: map };
  assert.equal(evaluateCurrent(snapBase).completed, false, 'Only 1 block still blocks Step 4');

  const b2 = applyBuildBlock(
    map,
    { x: -10, y: 18, z: 0 },
    { w: 2, h: 2, d: 2 },
    '#f59e0b',
    DEFAULT_MATERIAL_ID,
    false,
    rForearm.groupId,
  );
  assert.ok(b2.changed);
  map = b2.nextMap;
  snapBase = { ...snapBase, blockMap: map };
  assert.equal(evaluateCurrent(snapBase).completed, true, '2 blocks on Right Forearm passes Step 4');

  // --- STEP 5: Hide Chest -> Sculpt while hidden -> Show Chest ---
  tutState = { ...tutState, currentStepIndex: 4 };
  assert.equal(evaluateCurrent(snapBase).completed, false);

  // Hide chest
  const hiddenComps = setComponentsVisibility(comps, ['hum_chest'], false);
  snapBase = { ...snapBase, components: hiddenComps };
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'toggled_visibility', componentId: 'hum_chest' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'sculpt',
      chestVisible: false,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, false, 'Must still sculpt & restore chest');

  // Sculpt while chest is hidden
  const b3 = applyBuildBlock(
    map,
    { x: -14, y: 18, z: 0 },
    { w: 2, h: 2, d: 2 },
    '#f59e0b',
    DEFAULT_MATERIAL_ID,
    false,
    rForearm.groupId,
  );
  assert.ok(b3.changed);
  map = b3.nextMap;
  snapBase = { ...snapBase, blockMap: map };
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'built_voxel', componentId: rForearm.id },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'sculpt',
      chestVisible: false,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, false, 'Must restore chest visibility');

  // Restore chest
  const restoredComps = setComponentsVisibility(hiddenComps, ['hum_chest'], true);
  snapBase = { ...snapBase, components: restoredComps };
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'toggled_visibility', componentId: 'hum_chest' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'sculpt',
      chestVisible: true,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, true, 'Step 5 passes after hide + sculpt + show');

  // --- STEP 6: Model another part (Head) ---
  tutState = { ...tutState, currentStepIndex: 5 };
  assert.equal(evaluateCurrent(snapBase).completed, false, 'Only 1 populated part so far');
  snapBase = {
    ...snapBase,
    selectedComponentId: head.id,
    activeGroupId: head.groupId,
  };
  const bHead = applyBuildBlock(
    map,
    { x: -2, y: 23, z: -2 },
    { w: 4, h: 4, d: 4 },
    '#38bdf8',
    DEFAULT_MATERIAL_ID,
    false,
    head.groupId,
  );
  assert.ok(bHead.changed);
  map = bHead.nextMap;
  snapBase = { ...snapBase, blockMap: map };
  assert.equal(evaluateCurrent(snapBase).completed, true, '2 populated parts completes Step 6');

  // --- STEP 7: Materials & Colors ---
  tutState = { ...tutState, currentStepIndex: 6 };
  assert.equal(evaluateCurrent(snapBase).completed, false);
  const painted = applyPaintBlocks(
    map,
    [bHead.affectedIds[0]],
    '#dc2626',
    materials[1].id,
    false,
  );
  assert.ok(painted.changed);
  map = painted.nextMap;
  snapBase = { ...snapBase, blockMap: map, activeTool: 'paint' };
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'painted_or_material', componentId: head.id },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'sculpt',
      chestVisible: true,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, true, 'Step 7 passes on real paint/material action');

  // --- STEP 8: Assemble & Frame full character ---
  tutState = { ...tutState, currentStepIndex: 7 };
  assert.equal(evaluateCurrent({ ...snapBase, isolatedComponentId: head.id }).completed, false);
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'framed_or_camera' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'sculpt',
      chestVisible: true,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, true, 'Step 8 completes with all visible + framed');

  // --- STEP 9: Test Joints + Reset Pose ---
  tutState = { ...tutState, currentStepIndex: 8 };
  assert.equal(evaluateCurrent(snapBase).completed, false);

  snapBase = {
    ...snapBase,
    workspaceMode: 'rig_test',
    poseRotations: { hum_right_upper_arm: { x: 0, y: 0, z: 45 } },
  };
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'moved_joint', componentId: 'hum_right_upper_arm' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'rig_test',
      chestVisible: true,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, false, 'Must reset pose before advancing Step 9');

  snapBase = { ...snapBase, poseRotations: {} };
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'reset_pose' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'rig_test',
      chestVisible: true,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, true, 'Step 9 passes after rig_test + move + reset');

  // --- PAUSE / RESUME CHECK ---
  const pausedState: TutorialPersistedState = { ...tutState, isRunning: false };
  const resumedState: TutorialPersistedState = { ...pausedState, isRunning: true };
  assert.equal(resumedState.currentStepIndex, 8);
  assert.equal(resumedState.stepMilestones['step_test_joints']?.restoredPose, true);

  // --- STEP 10: Save / Export .mfs ---
  tutState = { ...resumedState, currentStepIndex: 9 };
  assert.equal(evaluateCurrent(snapBase).completed, false, 'Step 10 blocks until .mfs export');
  tutState = applyTutorialActionEvent(
    tutState,
    { type: 'exported_mfs' },
    {
      studioMode: 'entity',
      entityType: 'humanoid',
      workspaceMode: 'rig_test',
      chestVisible: true,
    },
  );
  assert.equal(evaluateCurrent(snapBase).completed, true, 'Step 10 passes after .mfs export');

  // --- RESTART CHECK ---
  const restarted = createInitialTutorialState();
  assert.equal(restarted.currentStepIndex, 0);
  assert.equal(restarted.completedStepIds.length, 0);
  assert.deepEqual(restarted.stepMilestones, {});
});
