import type {
  BlockSize,
  EntityComponent,
  EntityTemplateId,
  PaintMode,
  StudioMode,
  ToolId,
  WorkspaceMode,
} from '../types/voxel';
import type { PoseMap } from '../entity/kinematics';
import type { BlockMap } from '../voxel/voxelStore';

export type TutorialActionEventType =
  | 'created_humanoid'
  | 'hovered_skeleton_part'
  | 'selected_component'
  | 'built_voxel'
  | 'changed_build_size'
  | 'resized_block'
  | 'selected_color'
  | 'painted_or_material'
  | 'painted_face'
  | 'painted_cell'
  | 'toggled_visibility'
  | 'framed_or_camera'
  | 'moved_joint'
  | 'reset_pose'
  | 'saved_local'
  | 'exported_mfs'
  | 'exported_glb'
  | 'opened_export_modal'
  | 'created_group';

export interface TutorialActionEvent {
  type: TutorialActionEventType;
  componentId?: string | null;
  groupId?: string | null;
  paintMode?: PaintMode;
}

export interface TutorialVerificationSnapshot {
  studioMode: StudioMode;
  entityType: EntityTemplateId | null;
  workspaceMode: WorkspaceMode;
  activeTool: ToolId;
  paintMode?: PaintMode;
  buildSize?: BlockSize;
  selectedIds?: string[];
  components: EntityComponent[];
  selectedComponentId: string | null;
  isolatedComponentId: string | null;
  activeGroupId: string | null;
  blockMap: BlockMap;
  poseRotations: PoseMap;
  newProjectModalVisible: boolean;
  openModalVisible: boolean;
  exportModalVisible: boolean;
  hoveredComponentId: string | null;
  milestones: Record<string, boolean>;
  exploredPartIds: string[];
}

export interface TutorialSubCheck {
  id: string;
  label: string;
  done: boolean;
}

export interface TutorialHighlightTarget {
  /** CSS selector (typically data-testid) for the real UI control to highlight */
  selector: string;
  /** Short contextual label rendered next to the arrow */
  label: string;
  /** Preferred side to place the callout bubble */
  placement?: 'top' | 'bottom' | 'left' | 'right';
}

export interface TutorialStepEvaluation {
  completed: boolean;
  subChecks: TutorialSubCheck[];
  missingHint: string | null;
  highlightTarget: TutorialHighlightTarget | null;
  skeletonHighlightId: string | null;
  skeletonSecondaryIds?: string[];
  /** Optional hint to automatically open the right inspector tab when needed, never altering scene geometry */
  suggestedInspectorTab?: 'selection' | 'entity' | 'groups' | 'asset' | null;
  /** Optional hint to align the left workflow category without blocking normal usage */
  suggestedCategory?: 'modeling' | 'paint' | 'anatomy' | 'scene' | 'files' | null;
}

export type StepIllustrationKind =
  | 'create_humanoid'
  | 'skeleton_anatomy'
  | 'select_part'
  | 'build_voxels'
  | 'hide_show_parts'
  | 'multi_part'
  | 'paint_materials'
  | 'assemble_view'
  | 'test_joints'
  | 'save_mfs'
  | 'joint_concept'
  | 'pivot_concept'
  | 'part_selection'
  | 'visibility_concept'
  | 'voxel_vs_block'
  | 'symmetry_concept';

export interface TutorialStepDefinition {
  id: string;
  number: number;
  title: string;
  shortTitle: string;
  explanation: string;
  instruction: string;
  tip: string;
  illustrationId: StepIllustrationKind;
  uiTargetHint: string;
  evaluate: (snapshot: TutorialVerificationSnapshot) => TutorialStepEvaluation;
}

export interface TutorialDefinition {
  id: string;
  title: string;
  subtitle: string;
  category:
    | 'Primeiros Passos'
    | 'Fundamentos da Modelagem'
    | 'Pintura e Materiais'
    | 'Entity Studio · Humanoid'
    | 'Acabamento & Exportação';
  moduleId?: LearningModuleId;
  estimatedMinutes: number;
  beginnerFriendly: boolean;
  steps: TutorialStepDefinition[];
}

export interface TutorialPersistedState {
  activeTutorialId: string | null;
  isRunning: boolean;
  isMinimized: boolean;
  currentStepIndex: number;
  completedStepIds: string[];
  stepMilestones: Record<string, Record<string, boolean>>;
  exploredPartIdsByStep: Record<string, string[]>;
  finishedTutorials: string[];
  updatedAt: string;
}

export type LearningModuleId =
  | 'mod_1_primeiros_passos'
  | 'mod_2_modelagem'
  | 'mod_3_pintura_materiais'
  | 'mod_4_personagens'
  | 'mod_5_organizacao'
  | 'mod_6_importacao_exportacao';

export interface LearningModuleDefinition {
  id: LearningModuleId;
  number: number;
  title: string;
  subtitle: string;
  recommendedTutorialId?: string;
}

export interface LearningArticle {
  id: string;
  moduleId: LearningModuleId;
  title: string;
  question: string;
  summary: string;
  content: string;
  steps: string[];
  practicalTip: string;
  whereInEditor: string;
  keywords: string[];
  durationLabel: string;
  illustrationId: StepIllustrationKind;
  relatedTutorialId?: string;
}

export interface LearningSearchResult {
  articles: LearningArticle[];
  tutorials: TutorialDefinition[];
}

export interface LearningCatalogItem {
  id: string;
  title: string;
  category: 'Primeiros Passos' | 'Entity Studio · Humanoid' | 'Acabamento & Exportação';
  summary: string;
  kind: 'interactive' | 'guide';
  tutorialId?: string;
  freeConceptId?: string;
  durationLabel: string;
}

export interface FreeLearningConcept {
  id: string;
  title: string;
  question: string;
  category: 'Modelagem Voxel' | 'Esqueleto & Partes' | 'Pintura & Exportação';
  answer: string;
  practicalTip: string;
  whereInEditor: string;
  relatedSelector?: string;
  illustrationId:
    | 'joint_concept'
    | 'pivot_concept'
    | 'part_selection'
    | 'visibility_concept'
    | 'voxel_vs_block'
    | 'symmetry_concept'
    | 'paint_materials'
    | 'save_mfs';
}
