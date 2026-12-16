import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HUMANOID_TUTORIAL } from './humanoidTutorial';
import { getInteractiveTutorialById } from './interactiveTutorials';
import type {
  TutorialActionEvent,
  TutorialPersistedState,
  TutorialStepEvaluation,
  TutorialVerificationSnapshot,
} from './types';

export const TUTORIAL_STORAGE_KEY = 'mythforge_tutorial_progress_v1';

export function createInitialTutorialState(): TutorialPersistedState {
  return {
    activeTutorialId: null,
    isRunning: false,
    isMinimized: false,
    currentStepIndex: 0,
    completedStepIds: [],
    stepMilestones: {},
    exploredPartIdsByStep: {},
    finishedTutorials: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadTutorialState(): TutorialPersistedState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialTutorialState();
  }
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return createInitialTutorialState();
    const parsed = JSON.parse(raw) as Partial<TutorialPersistedState>;
    return {
      activeTutorialId:
        typeof parsed.activeTutorialId === 'string' ? parsed.activeTutorialId : null,
      isRunning: Boolean(parsed.isRunning),
      isMinimized: Boolean(parsed.isMinimized),
      currentStepIndex:
        typeof parsed.currentStepIndex === 'number' && parsed.currentStepIndex >= 0
          ? parsed.currentStepIndex
          : 0,
      completedStepIds: Array.isArray(parsed.completedStepIds)
        ? parsed.completedStepIds.filter((x): x is string => typeof x === 'string')
        : [],
      stepMilestones:
        parsed.stepMilestones && typeof parsed.stepMilestones === 'object'
          ? parsed.stepMilestones
          : {},
      exploredPartIdsByStep:
        parsed.exploredPartIdsByStep && typeof parsed.exploredPartIdsByStep === 'object'
          ? parsed.exploredPartIdsByStep
          : {},
      finishedTutorials: Array.isArray(parsed.finishedTutorials)
        ? parsed.finishedTutorials.filter((x): x is string => typeof x === 'string')
        : [],
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return createInitialTutorialState();
  }
}

export function saveTutorialState(state: TutorialPersistedState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

/**
 * Pure reducer that applies a real editor action event onto the persisted tutorial state
 * for the currently active tutorial step (supports all 8 interactive tutorials).
 */
export function applyTutorialActionEvent(
  prev: TutorialPersistedState,
  event: TutorialActionEvent,
  context: {
    studioMode: TutorialVerificationSnapshot['studioMode'];
    entityType: TutorialVerificationSnapshot['entityType'];
    workspaceMode: TutorialVerificationSnapshot['workspaceMode'];
    chestVisible: boolean;
  },
): TutorialPersistedState {
  if (!prev.activeTutorialId || !prev.isRunning) return prev;
  const def = getInteractiveTutorialById(prev.activeTutorialId);
  if (!def) return prev;
  const step = def.steps[prev.currentStepIndex];
  if (!step) return prev;

  const currentMilestones = { ...(prev.stepMilestones[step.id] ?? {}) };
  let milestonesChanged = false;
  let exploredChanged = false;
  let nextExplored = prev.exploredPartIdsByStep[step.id] ?? [];

  const setMilestone = (key: string, value = true) => {
    if (currentMilestones[key] !== value) {
      currentMilestones[key] = value;
      milestonesChanged = true;
    }
  };

  if (
    (event.type === 'hovered_skeleton_part' || event.type === 'selected_component') &&
    event.componentId &&
    event.componentId.startsWith('hum_')
  ) {
    if (!nextExplored.includes(event.componentId)) {
      nextExplored = [...nextExplored, event.componentId];
      exploredChanged = true;
    }
  }

  switch (step.id) {
    // --- Humanoid 10-step tutorial ---
    case 'step_create_humanoid': {
      if (event.type === 'created_humanoid') {
        setMilestone('createdHumanoid', true);
      }
      break;
    }
    case 'step_hide_show_parts': {
      if (!context.chestVisible) {
        setMilestone('hidChest', true);
      }
      if (
        event.type === 'built_voxel' &&
        !context.chestVisible &&
        currentMilestones.hidChest
      ) {
        setMilestone('sculptedWhileHidden', true);
      }
      if (
        event.type === 'toggled_visibility' &&
        context.chestVisible &&
        currentMilestones.hidChest
      ) {
        setMilestone('restoredChest', true);
      }
      break;
    }
    case 'step_model_other_parts': {
      if (
        event.type === 'selected_component' &&
        event.componentId &&
        event.componentId !== 'hum_right_forearm'
      ) {
        setMilestone('selectedOtherPart', true);
      }
      break;
    }
    case 'step_materials_colors': {
      if (
        event.type === 'painted_or_material' ||
        event.type === 'painted_face' ||
        event.type === 'painted_cell'
      ) {
        setMilestone('paintedOrMaterial', true);
      }
      break;
    }
    case 'step_assemble_character': {
      if (event.type === 'framed_or_camera') {
        setMilestone('framedOrCamera', true);
      }
      break;
    }
    case 'step_test_joints': {
      if (context.workspaceMode === 'rig_test') {
        setMilestone('enteredRigTest', true);
      }
      if (event.type === 'moved_joint') {
        setMilestone('enteredRigTest', true);
        setMilestone('movedJoint', true);
      }
      if (event.type === 'reset_pose' && currentMilestones.movedJoint) {
        setMilestone('restoredPose', true);
      }
      break;
    }
    case 'step_save_mfs': {
      if (event.type === 'exported_mfs') {
        setMilestone('exportedMfs', true);
      }
      if (event.type === 'saved_local') {
        setMilestone('savedLocal', true);
      }
      break;
    }

    // --- New focused interactive tutorials ---
    case 'fb_step_place_block': {
      if (event.type === 'built_voxel') {
        setMilestone('builtVoxel', true);
      }
      break;
    }
    case 'fb_step_select_and_frame': {
      if (event.type === 'framed_or_camera') {
        setMilestone('framedOrCamera', true);
      }
      break;
    }
    case 'dim_step_choose_size': {
      if (event.type === 'changed_build_size') {
        setMilestone('changedBuildSize', true);
      }
      break;
    }
    case 'dim_step_place_or_resize': {
      if (event.type === 'resized_block') {
        setMilestone('resizedBlock', true);
      }
      break;
    }
    case 'pf_step_pick_and_paint': {
      if (event.type === 'painted_face' || event.type === 'painted_or_material') {
        setMilestone('paintedFace', true);
        setMilestone('paintedOrMaterial', true);
      }
      break;
    }
    case 'pc_step_paint_cells': {
      if (event.type === 'painted_cell') {
        setMilestone('paintedCell', true);
      }
      break;
    }
    case 'sk_step_move_and_reset': {
      if (event.type === 'moved_joint') {
        setMilestone('movedJoint', true);
      }
      if (event.type === 'reset_pose' && currentMilestones.movedJoint) {
        setMilestone('resetPose', true);
      }
      break;
    }
    case 'exp_step_save_local': {
      if (event.type === 'saved_local') {
        setMilestone('savedLocal', true);
      }
      break;
    }
    case 'exp_step_export_mfs_or_glb': {
      if (event.type === 'exported_mfs') {
        setMilestone('exportedMfs', true);
      }
      if (event.type === 'exported_glb') {
        setMilestone('exportedGlb', true);
      }
      if (event.type === 'opened_export_modal') {
        setMilestone('openedExportModal', true);
      }
      break;
    }
    default:
      break;
  }

  if (!milestonesChanged && !exploredChanged) return prev;

  return {
    ...prev,
    stepMilestones: milestonesChanged
      ? { ...prev.stepMilestones, [step.id]: currentMilestones }
      : prev.stepMilestones,
    exploredPartIdsByStep: exploredChanged
      ? { ...prev.exploredPartIdsByStep, [step.id]: nextExplored }
      : prev.exploredPartIdsByStep,
    updatedAt: new Date().toISOString(),
  };
}

export interface UseTutorialInputSnapshot {
  studioMode: TutorialVerificationSnapshot['studioMode'];
  entityType: TutorialVerificationSnapshot['entityType'];
  workspaceMode: TutorialVerificationSnapshot['workspaceMode'];
  activeTool: TutorialVerificationSnapshot['activeTool'];
  paintMode?: TutorialVerificationSnapshot['paintMode'];
  buildSize?: TutorialVerificationSnapshot['buildSize'];
  selectedIds?: string[];
  components: TutorialVerificationSnapshot['components'];
  selectedComponentId: string | null;
  isolatedComponentId: string | null;
  activeGroupId: string | null;
  blockMap: TutorialVerificationSnapshot['blockMap'];
  poseRotations: TutorialVerificationSnapshot['poseRotations'];
  newProjectModalVisible: boolean;
  openModalVisible: boolean;
  exportModalVisible: boolean;
  hoveredComponentId: string | null;
}

export type LearningModalTab = 'modules' | 'tutorials' | 'free';

export function useTutorial(snapshot: UseTutorialInputSnapshot) {
  const [state, setState] = useState<TutorialPersistedState>(() => loadTutorialState());
  const [learningModalVisible, setLearningModalVisible] = useState<boolean>(false);
  const [learningInitialTab, setLearningInitialTab] =
    useState<LearningModalTab>('modules');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [selectedFreeConceptId, setSelectedFreeConceptId] = useState<string | null>(
    null,
  );
  const [blockedAdvanceHint, setBlockedAdvanceHint] = useState<string | null>(null);

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  useEffect(() => {
    saveTutorialState(state);
  }, [state]);

  const activeTutorial = useMemo(
    () => (state.activeTutorialId ? getInteractiveTutorialById(state.activeTutorialId) : null),
    [state.activeTutorialId],
  );

  const currentStep = useMemo(() => {
    if (!activeTutorial) return null;
    const clampedIdx = Math.max(
      0,
      Math.min(state.currentStepIndex, activeTutorial.steps.length - 1),
    );
    return activeTutorial.steps[clampedIdx] ?? null;
  }, [activeTutorial, state.currentStepIndex]);

  // Passive state-change observer for chest toggle, skeleton hover & rig_test entry/pose
  useEffect(() => {
    if (!state.isRunning || !currentStep) return;
    const chest = snapshot.components.find((c) => c.id === 'hum_chest');
    const chestVisible = chest ? chest.visible : true;

    setState((prev) => {
      const curM = prev.stepMilestones[currentStep.id] ?? {};
      let changed = false;
      const nextM = { ...curM };

      if (currentStep.id === 'step_hide_show_parts') {
        if (!chestVisible && !nextM.hidChest) {
          nextM.hidChest = true;
          changed = true;
        }
        if (chestVisible && nextM.hidChest && nextM.sculptedWhileHidden && !nextM.restoredChest) {
          nextM.restoredChest = true;
          changed = true;
        }
      }

      if (currentStep.id === 'step_test_joints' || currentStep.id === 'sk_step_move_and_reset') {
        if (snapshot.workspaceMode === 'rig_test' && !nextM.enteredRigTest) {
          nextM.enteredRigTest = true;
          changed = true;
        }
        const anyMoved = Object.values(snapshot.poseRotations).some(
          (r) => Math.abs(r.x) >= 5 || Math.abs(r.y) >= 5 || Math.abs(r.z) >= 5,
        );
        if (anyMoved && !nextM.movedJoint) {
          nextM.movedJoint = true;
          changed = true;
        }
      }

      if (
        currentStep.id === 'step_explore_skeleton' &&
        snapshot.hoveredComponentId &&
        snapshot.hoveredComponentId.startsWith('hum_')
      ) {
        const list = prev.exploredPartIdsByStep[currentStep.id] ?? [];
        if (!list.includes(snapshot.hoveredComponentId)) {
          return {
            ...prev,
            stepMilestones: changed
              ? { ...prev.stepMilestones, [currentStep.id]: nextM }
              : prev.stepMilestones,
            exploredPartIdsByStep: {
              ...prev.exploredPartIdsByStep,
              [currentStep.id]: [...list, snapshot.hoveredComponentId],
            },
            updatedAt: new Date().toISOString(),
          };
        }
      }

      if (!changed) return prev;
      return {
        ...prev,
        stepMilestones: { ...prev.stepMilestones, [currentStep.id]: nextM },
        updatedAt: new Date().toISOString(),
      };
    });
  }, [
    currentStep,
    snapshot.components,
    snapshot.hoveredComponentId,
    snapshot.poseRotations,
    snapshot.workspaceMode,
    state.isRunning,
  ]);

  const currentEvaluation: TutorialStepEvaluation | null = useMemo(() => {
    if (!state.isRunning || !currentStep) return null;
    const verificationSnapshot: TutorialVerificationSnapshot = {
      ...snapshot,
      milestones: state.stepMilestones[currentStep.id] ?? {},
      exploredPartIds: state.exploredPartIdsByStep[currentStep.id] ?? [],
    };
    return currentStep.evaluate(verificationSnapshot);
  }, [
    currentStep,
    snapshot,
    state.exploredPartIdsByStep,
    state.isRunning,
    state.stepMilestones,
  ]);

  // Clear blocked hint once step completes
  useEffect(() => {
    if (currentEvaluation?.completed) {
      setBlockedAdvanceHint(null);
      if (currentStep && !state.completedStepIds.includes(currentStep.id)) {
        setState((prev) => {
          if (prev.completedStepIds.includes(currentStep.id)) return prev;
          const nextCompleted = [...prev.completedStepIds, currentStep.id];
          const finished =
            activeTutorial &&
            activeTutorial.steps.every((s) => nextCompleted.includes(s.id)) &&
            !prev.finishedTutorials.includes(activeTutorial.id)
              ? [...prev.finishedTutorials, activeTutorial.id]
              : prev.finishedTutorials;
          return {
            ...prev,
            completedStepIds: nextCompleted,
            finishedTutorials: finished,
            updatedAt: new Date().toISOString(),
          };
        });
      }
    }
  }, [activeTutorial, currentEvaluation?.completed, currentStep, state.completedStepIds]);

  const recordEvent = useCallback((event: TutorialActionEvent) => {
    setState((prev) => {
      const snap = snapshotRef.current;
      const chest = snap.components.find((c) => c.id === 'hum_chest');
      return applyTutorialActionEvent(prev, event, {
        studioMode: snap.studioMode,
        entityType: snap.entityType,
        workspaceMode: snap.workspaceMode,
        chestVisible: chest ? chest.visible : true,
      });
    });
  }, []);

  const startTutorial = useCallback((tutorialId = HUMANOID_TUTORIAL.id) => {
    const def = getInteractiveTutorialById(tutorialId);
    if (!def) return;
    setBlockedAdvanceHint(null);
    setLearningModalVisible(false);
    setState((prev) => {
      const isSame = prev.activeTutorialId === tutorialId;
      return {
        ...prev,
        activeTutorialId: tutorialId,
        isRunning: true,
        isMinimized: false,
        currentStepIndex: isSame
          ? Math.min(prev.currentStepIndex, def.steps.length - 1)
          : 0,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const restartTutorial = useCallback((tutorialId = HUMANOID_TUTORIAL.id) => {
    const def = getInteractiveTutorialById(tutorialId);
    if (!def) return;
    const stepIdSet = new Set(def.steps.map((s) => s.id));
    setBlockedAdvanceHint(null);
    setLearningModalVisible(false);
    setState((prev) => {
      const nextMilestones = { ...prev.stepMilestones };
      const nextExplored = { ...prev.exploredPartIdsByStep };
      for (const sid of stepIdSet) {
        delete nextMilestones[sid];
        delete nextExplored[sid];
      }
      return {
        activeTutorialId: tutorialId,
        isRunning: true,
        isMinimized: false,
        currentStepIndex: 0,
        completedStepIds: prev.completedStepIds.filter((id) => !stepIdSet.has(id)),
        stepMilestones: nextMilestones,
        exploredPartIdsByStep: nextExplored,
        finishedTutorials: prev.finishedTutorials.filter((id) => id !== tutorialId),
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const pauseAndExitTutorial = useCallback(() => {
    setBlockedAdvanceHint(null);
    setState((prev) => ({
      ...prev,
      isRunning: false,
      isMinimized: false,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const toggleMinimizeTutorial = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isMinimized: !prev.isMinimized,
    }));
  }, []);

  const nextStep = useCallback(() => {
    if (!activeTutorial || !currentStep || !currentEvaluation) return;
    if (!currentEvaluation.completed) {
      setBlockedAdvanceHint(
        currentEvaluation.missingHint ??
          'Conclua a instrução prática desta etapa antes de avançar.',
      );
      return;
    }
    setBlockedAdvanceHint(null);
    setState((prev) => {
      const nextIdx = Math.min(prev.currentStepIndex + 1, activeTutorial.steps.length - 1);
      return {
        ...prev,
        currentStepIndex: nextIdx,
        updatedAt: new Date().toISOString(),
      };
    });
  }, [activeTutorial, currentEvaluation, currentStep]);

  const prevStep = useCallback(() => {
    setBlockedAdvanceHint(null);
    setState((prev) => ({
      ...prev,
      currentStepIndex: Math.max(0, prev.currentStepIndex - 1),
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const repeatCurrentStep = useCallback(() => {
    if (!currentStep) return;
    setBlockedAdvanceHint(null);
    setState((prev) => {
      const nextMilestones = { ...prev.stepMilestones };
      delete nextMilestones[currentStep.id];
      const nextExplored = { ...prev.exploredPartIdsByStep };
      delete nextExplored[currentStep.id];
      return {
        ...prev,
        completedStepIds: prev.completedStepIds.filter((id) => id !== currentStep.id),
        stepMilestones: nextMilestones,
        exploredPartIdsByStep: nextExplored,
        updatedAt: new Date().toISOString(),
      };
    });
  }, [currentStep]);

  const openLearningCenter = useCallback(
    (tab: LearningModalTab = 'modules', targetId?: string) => {
      setLearningInitialTab(tab);
      if (tab === 'modules' && targetId) {
        setSelectedArticleId(targetId);
      } else if (targetId) {
        setSelectedFreeConceptId(targetId);
      }
      setLearningModalVisible(true);
    },
    [],
  );

  const isTutorialCompleted = Boolean(
    activeTutorial &&
      activeTutorial.steps.every((s) => state.completedStepIds.includes(s.id)),
  );

  const savedResumeAvailable = Boolean(
    state.activeTutorialId &&
      (state.currentStepIndex > 0 || state.completedStepIds.length > 0),
  );

  return {
    state,
    activeTutorial,
    currentStep,
    currentEvaluation,
    blockedAdvanceHint,
    isTutorialCompleted,
    savedResumeAvailable,
    learningModalVisible,
    setLearningModalVisible,
    learningInitialTab,
    setLearningInitialTab,
    selectedArticleId,
    setSelectedArticleId,
    selectedFreeConceptId,
    setSelectedFreeConceptId,
    openLearningCenter,
    startTutorial,
    restartTutorial,
    pauseAndExitTutorial,
    toggleMinimizeTutorial,
    nextStep,
    prevStep,
    repeatCurrentStep,
    recordEvent,
  };
}
