import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  ClipboardPaste,
  Combine,
  Copy,
  Crosshair,
  Eraser,
  Eye,
  EyeOff,
  FolderPlus,
  Grid2x2,
  Lock,
  PaintBucket,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { ExperienceMode } from '../ui/workspacePreferences';
import type {
  AnchorKind,
  AssetAnalysisResult,
  AssetCategoryId,
  BaseBodyPresetId,
  CategorySpecificData,
  ComponentKind,
  EntityComponent,
  EntityTemplateId,
  FaceSelectionKey,
  JointAxesConfig,
  JointRotationLimits,
  MfsAnchorPoint,
  MfsBaseBodyRecord,
  MfsGroup,
  MfsLayer,
  MfsMaterial,
  MfsTransform,
  ModelBounds,
  SpatialUnitConfig,
  StudioMode,
  TransformPivotMode,
  Vector3Tuple,
  VoxelBlock,
  VoxelCoord,
  WorkspaceMode,
} from '../types/voxel';
import {
  getAssetCategory,
  listAssetCategories,
  type AssetCategoryField,
} from '../assets/registry';
import { formatCm, MAX_BLOCK_DIM, type BlockMap } from '../voxel/voxelStore';
import {
  BLOCK_FACE_IDS,
  BLOCK_FACE_SHORT_LABELS,
  faceSelectionKeyStr,
  resolveFaceAppearance,
} from '../voxel/facePaint';
import {
  getBlockEffectiveOrigin,
  getBlockTransformOrIdentity,
  hasBlockTransform,
} from '../voxel/blockTransform';
import { getMaterialById } from '../materials/materials';
import { MFS_FORMAT_VERSION } from '../project/mfsFormat';
import type { PoseMap } from '../entity/kinematics';
import {
  getComponentDisplayName,
  type JointBindingDiagnostics,
} from '../entity/componentSystem';
import { EntityStudioPanel } from './EntityStudioPanel';

type InspectorTab = 'selection' | 'entity' | 'groups' | 'asset';

interface RightInspectorPanelProps {
  projectName: string;
  studioMode: StudioMode;
  entityType: EntityTemplateId | null;
  activeComponentLabel?: string | null;
  workspaceMode: WorkspaceMode;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
  components: EntityComponent[];
  selectedComponentId: string | null;
  isolatedComponentId: string | null;
  blockMap: BlockMap;
  poseRotations: PoseMap;
  anchors: MfsAnchorPoint[];
  selectedAnchorId: string | null;
  onSelectComponent: (id: string | null) => void;
  onToggleComponentVisible: (id: string) => void;
  onSetComponentsVisibility: (ids: string[], visible: boolean) => void;
  onRestoreAllVisibility: () => void;
  onToggleComponentLocked: (id: string) => void;
  onIsolateComponent: (id: string | null) => void;
  onAddChildComponent: (
    parentId: string | null,
    name?: string,
    kind?: ComponentKind,
  ) => void;
  onRenameComponent: (id: string, name: string) => void;
  onReparentComponent: (id: string, newParentId: string | null) => void;
  onReorderComponent: (id: string, direction: -1 | 1) => void;
  onRemoveComponent: (id: string) => void;
  onSelectComponentBlocks: (id: string) => void;
  onAssignSelectedToComponent: (id: string) => void;
  bindingDiagnostics: JointBindingDiagnostics;
  onCreateAnatomicalSubGroup: (componentId: string, name?: string) => void;
  onBindGroupToComponent: (groupId: string, componentId: string | null) => void;
  onSetGroupSecondaryBinding: (
    groupId: string,
    secondaryComponentId: string | null,
    secondaryWeight?: number,
  ) => void;
  onBindSelectedBlocksToComponent: (componentId: string | null | 'inherit') => void;
  onSetSelectedBlocksSecondaryBinding: (
    secondaryComponentId: string | null,
    secondaryWeight?: number,
  ) => void;
  onTransferSelectedBlocksToGroup: (groupId: string) => void;
  onSplitSelectedBlocksToSubGroup: (componentId: string | null, name?: string) => void;
  onSelectUnboundBlocks: () => void;
  onInsertStarterBlock: (id: string) => void;
  onDuplicateComponentGeometry: (id: string) => void;
  onMirrorComponentGeometry: (id: string) => void;
  onClearComponentGeometry: (id: string) => void;
  onReplaceComponentFromSelection: (id: string) => void;
  onUpdateComponentPivot: (id: string, pivot: Vector3Tuple) => void;
  onUpdateComponentOrientation: (id: string, orientation: Vector3Tuple) => void;
  onUpdateComponentOffset: (id: string, offset: Vector3Tuple) => void;
  onUpdateComponentAxes: (id: string, axes: JointAxesConfig) => void;
  onUpdateComponentLimits: (id: string, limits: JointRotationLimits) => void;
  onAutoCenterComponentPivot: (id: string) => void;
  onSetPoseRotation: (id: string, axis: 'x' | 'y' | 'z', deg: number) => void;
  onResetJointPose: (id: string) => void;
  onResetAllPoses: () => void;
  onSelectAnchor: (id: string | null) => void;
  onAddAnchor: (params?: {
    label?: string;
    kind?: AnchorKind;
    parentComponentId?: string | null;
  }) => void;
  onUpdateAnchor: (id: string, patch: Partial<MfsAnchorPoint>) => void;
  onDeleteAnchor: (id: string) => void;
  baseBodies: MfsBaseBodyRecord[];
  onAddBaseBody: (presetId: BaseBodyPresetId) => void;
  onReplaceBaseBody: (presetId: BaseBodyPresetId) => void;
  onRemoveBaseBodyGeometry: () => void;
  assetType: AssetCategoryId;
  onAssetTypeChange: (nextType: AssetCategoryId) => void;
  spatialUnit: SpatialUnitConfig;
  transform: MfsTransform;
  showPivot: boolean;
  onToggleShowPivot: () => void;
  onPivotCoordChange: (axis: 'x' | 'y' | 'z', value: number) => void;
  onResetPivotToOrigin: () => void;
  onSnapPivotToBase: () => void;
  categoryData: CategorySpecificData;
  onUpdateCategoryField: (
    key: string,
    value: string | number | boolean | Vector3Tuple,
  ) => void;
  blockCount: number;
  totalUnitVolume: number;
  uniqueColorsCount: number;
  bounds: ModelBounds | null;
  isDirty: boolean;
  selectedIds: string[];
  selectedFaces: FaceSelectionKey[];
  onDeselectFace: (item: FaceSelectionKey) => void;
  onClearFaceSelection: () => void;
  onPaintSelectedFaces: () => void;
  onEraseSelectedFacesPaint: () => void;
  onCopyFaceProperties: () => void;
  onPasteFaceProperties: () => void;
  hasCopiedFaceAppearance: boolean;
  primarySelectedBlock: VoxelBlock | null;
  proportionLock: boolean;
  onToggleProportionLock: () => void;
  activeColor: string;
  activeMaterialId: string;
  materials: MfsMaterial[];
  onUpdateSelectedGeometry: (
    field: 'x' | 'y' | 'z' | 'w' | 'h' | 'd',
    value: number,
  ) => void;
  onStepSelectedPosition: (dx: number, dy: number, dz: number) => void;
  onStepSelectedSize: (axis: 'w' | 'h' | 'd', delta: number) => void;
  pivotMode: TransformPivotMode;
  cursor3d: Vector3Tuple;
  onCursor3dChange: (pos: Vector3Tuple) => void;
  onSnapCursor3dToSelection: () => void;
  customPivot: Vector3Tuple;
  onCustomPivotChange: (pos: Vector3Tuple) => void;
  onSnapCustomPivotToSelection: () => void;
  onUpdateSelectedTransform: (
    kind: 'pos' | 'rot' | 'scale',
    axis: 'x' | 'y' | 'z',
    value: number,
  ) => void;
  onResetSelectedTransform: () => void;
  onDeselectBlockId: (id: string) => void;
  onClearBlockSelection: () => void;
  onAddAdjacentToSelected: (normal: VoxelCoord) => void;
  onPaintSelected: () => void;
  onApplyMaterialToSelected: (materialId: string) => void;
  onSubdivideSelected: () => void;
  onMergeSelected: () => void;
  onDuplicateSelected: () => void;
  onMirrorSelected: () => void;
  onDeleteSelected: () => void;
  groups: MfsGroup[];
  layers: MfsLayer[];
  activeGroupId: string | null;
  onSetActiveGroupId: (id: string | null) => void;
  activeLayerId: string;
  onSetActiveLayerId: (id: string) => void;
  onCreateGroup: (name?: string) => void;
  onRenameGroup: (id: string, name: string) => void;
  onReorderGroup: (id: string, direction: -1 | 1) => void;
  onToggleGroupVisible: (id: string) => void;
  onToggleGroupLocked: (id: string) => void;
  onSelectGroupBlocks: (id: string) => void;
  onAssignSelectedToGroup: (id: string | null) => void;
  onMoveGroupBlocks: (id: string, delta: VoxelCoord) => void;
  onDuplicateGroup: (id: string) => void;
  onApplyMaterialToGroup: (groupId: string, materialId: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onToggleLayerLocked: (id: string) => void;
  analyzing: boolean;
  analysisResult: AssetAnalysisResult | null;
  analysisError: string | null;
  onAnalyzeModel: () => void;
  suggestedTab?: InspectorTab | null;
  requestedTab?: { tab: InspectorTab; nonce: number } | null;
  panelOpen?: boolean;
  onTogglePanelOpen?: () => void;
  panelWidth?: number;
  swapSidePanels?: boolean;
  experienceMode?: ExperienceMode;
}

const FACE_ACTIONS: Array<{ label: string; normal: VoxelCoord }> = [
  { label: '+X', normal: { x: 1, y: 0, z: 0 } },
  { label: '-X', normal: { x: -1, y: 0, z: 0 } },
  { label: '+Y', normal: { x: 0, y: 1, z: 0 } },
  { label: '-Y', normal: { x: 0, y: -1, z: 0 } },
  { label: '+Z', normal: { x: 0, y: 0, z: 1 } },
  { label: '-Z', normal: { x: 0, y: 0, z: -1 } },
];

const CATEGORY_LABELS: Record<string, string> = {
  character: 'Personagem / NPC',
  creature: 'Criatura / Monstro',
  weapon: 'Arma',
  tool: 'Ferramenta',
  armor: 'Armadura',
  accessory: 'Acessório',
  resource: 'Recurso Bruto',
  item: 'Item Coletável',
  furniture: 'Móvel',
  station: 'Estação de Fabricação',
  structure: 'Construção / Estrutura',
  environment: 'Vegetação / Ambiente',
  other: 'Esboço / Outro',
};

export const RightInspectorPanel: React.FC<RightInspectorPanelProps> = ({
  projectName,
  studioMode,
  entityType,
  activeComponentLabel,
  workspaceMode,
  onWorkspaceModeChange,
  components,
  selectedComponentId,
  isolatedComponentId,
  blockMap,
  poseRotations,
  anchors,
  selectedAnchorId,
  onSelectComponent,
  onToggleComponentVisible,
  onSetComponentsVisibility,
  onRestoreAllVisibility,
  onToggleComponentLocked,
  onIsolateComponent,
  onAddChildComponent,
  onRenameComponent,
  onReparentComponent,
  onReorderComponent,
  onRemoveComponent,
  onSelectComponentBlocks,
  onAssignSelectedToComponent,
  bindingDiagnostics,
  onCreateAnatomicalSubGroup,
  onBindGroupToComponent,
  onSetGroupSecondaryBinding,
  onBindSelectedBlocksToComponent,
  onSetSelectedBlocksSecondaryBinding,
  onTransferSelectedBlocksToGroup,
  onSplitSelectedBlocksToSubGroup,
  onSelectUnboundBlocks,
  onInsertStarterBlock,
  onDuplicateComponentGeometry,
  onMirrorComponentGeometry,
  onClearComponentGeometry,
  onReplaceComponentFromSelection,
  onUpdateComponentPivot,
  onUpdateComponentOrientation,
  onUpdateComponentOffset,
  onUpdateComponentAxes,
  onUpdateComponentLimits,
  onAutoCenterComponentPivot,
  onSetPoseRotation,
  onResetJointPose,
  onResetAllPoses,
  onSelectAnchor,
  onAddAnchor,
  onUpdateAnchor,
  onDeleteAnchor,
  baseBodies,
  onAddBaseBody,
  onReplaceBaseBody,
  onRemoveBaseBodyGeometry,
  assetType,
  onAssetTypeChange,
  spatialUnit,
  transform,
  showPivot,
  onToggleShowPivot,
  onPivotCoordChange,
  onResetPivotToOrigin,
  onSnapPivotToBase,
  categoryData,
  onUpdateCategoryField,
  blockCount,
  totalUnitVolume,
  uniqueColorsCount,
  bounds,
  isDirty,
  selectedIds,
  selectedFaces,
  onDeselectFace,
  onClearFaceSelection,
  onPaintSelectedFaces,
  onEraseSelectedFacesPaint,
  onCopyFaceProperties,
  onPasteFaceProperties,
  hasCopiedFaceAppearance,
  primarySelectedBlock,
  proportionLock,
  onToggleProportionLock,
  activeColor,
  activeMaterialId,
  materials,
  onUpdateSelectedGeometry,
  onStepSelectedPosition,
  onStepSelectedSize,
  pivotMode,
  cursor3d,
  onCursor3dChange,
  onSnapCursor3dToSelection,
  customPivot,
  onCustomPivotChange,
  onSnapCustomPivotToSelection,
  onUpdateSelectedTransform,
  onResetSelectedTransform,
  onDeselectBlockId,
  onClearBlockSelection,
  onAddAdjacentToSelected,
  onPaintSelected,
  onApplyMaterialToSelected,
  onSubdivideSelected,
  onMergeSelected,
  onDuplicateSelected,
  onMirrorSelected,
  onDeleteSelected,
  groups,
  layers,
  activeGroupId,
  onSetActiveGroupId,
  activeLayerId,
  onSetActiveLayerId,
  onCreateGroup,
  onRenameGroup,
  onReorderGroup,
  onToggleGroupVisible,
  onToggleGroupLocked,
  onSelectGroupBlocks,
  onAssignSelectedToGroup,
  onMoveGroupBlocks,
  onDuplicateGroup,
  onApplyMaterialToGroup,
  onToggleLayerVisible,
  onToggleLayerLocked,
  analyzing,
  analysisResult,
  analysisError,
  onAnalyzeModel,
  suggestedTab = null,
  requestedTab = null,
  panelOpen = true,
  onTogglePanelOpen,
  panelWidth = 312,
  swapSidePanels = false,
  experienceMode = 'beginner',
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('selection');
  const [newGroupName, setNewGroupName] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');

  const roundDisplay = (v: number) => Math.round(v * 1000) / 1000;

  useEffect(() => {
    if (studioMode === 'entity') {
      setActiveTab('entity');
    }
  }, [studioMode]);

  useEffect(() => {
    if (suggestedTab) {
      setActiveTab(suggestedTab);
    }
  }, [suggestedTab]);

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const categories = listAssetCategories();
  const activeCategory = getAssetCategory(assetType);

  const renderCategoryField = (field: AssetCategoryField) => {
    const rawValue =
      categoryData[field.key] ?? activeCategory.defaultCategoryData[field.key];

    if (field.type === 'select' && field.options) {
      return (
        <div key={field.key} className="flex flex-col gap-1">
          <label
            htmlFor={`cat-field-${field.key}`}
            className="text-[11px] text-slate-400"
          >
            {field.label}
          </label>
          <select
            id={`cat-field-${field.key}`}
            value={String(rawValue ?? '')}
            onChange={(e) => onUpdateCategoryField(field.key, e.target.value)}
            className="bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1.5 text-xs text-slate-100"
          >
            {field.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (field.type === 'number') {
      const numVal = typeof rawValue === 'number' ? rawValue : 0;
      return (
        <div key={field.key} className="flex items-center justify-between gap-2">
          <label
            htmlFor={`cat-field-${field.key}`}
            className="text-[11px] text-slate-400"
          >
            {field.label}
          </label>
          <input
            id={`cat-field-${field.key}`}
            type="number"
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            value={numVal}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed)) {
                onUpdateCategoryField(field.key, parsed);
              }
            }}
            className="w-20 bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-xs font-mono-tabular text-slate-100 text-right"
          />
        </div>
      );
    }

    if (field.type === 'boolean') {
      const checked = Boolean(rawValue);
      return (
        <label
          key={field.key}
          htmlFor={`cat-field-${field.key}`}
          className="flex items-center justify-between gap-2 cursor-pointer py-0.5"
        >
          <span className="text-[11px] text-slate-300">{field.label}</span>
          <input
            id={`cat-field-${field.key}`}
            type="checkbox"
            checked={checked}
            onChange={(e) => onUpdateCategoryField(field.key, e.target.checked)}
            className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
          />
        </label>
      );
    }

    if (field.type === 'vector3') {
      const vec: Vector3Tuple =
        rawValue && typeof rawValue === 'object'
          ? (rawValue as Vector3Tuple)
          : { x: 0, y: 0, z: 0 };

      return (
        <div key={field.key} className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400">{field.label}</span>
          <div className="grid grid-cols-3 gap-1">
            {(['x', 'y', 'z'] as const).map((axis) => (
              <label
                key={axis}
                className="flex items-center gap-1 bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
              >
                <span className="text-[10px] font-semibold uppercase text-slate-400">
                  {axis}
                </span>
                <input
                  type="number"
                  step={0.5}
                  value={vec[axis]}
                  aria-label={`${field.label} ${axis.toUpperCase()}`}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (Number.isFinite(parsed)) {
                      onUpdateCategoryField(field.key, {
                        ...vec,
                        [axis]: parsed,
                      });
                    }
                  }}
                  className="w-full min-w-0 bg-transparent text-xs font-mono-tabular text-slate-100 focus:outline-none text-right"
                />
              </label>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div key={field.key} className="flex flex-col gap-1">
        <label
          htmlFor={`cat-field-${field.key}`}
          className="text-[11px] text-slate-400"
        >
          {field.label}
        </label>
        <input
          id={`cat-field-${field.key}`}
          type="text"
          value={String(rawValue ?? '')}
          onChange={(e) => onUpdateCategoryField(field.key, e.target.value)}
          className="bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-xs text-slate-100"
        />
      </div>
    );
  };

  const borderEdgeClass = swapSidePanels
    ? 'border-r border-[#252b38]'
    : 'border-l border-[#252b38]';

  if (!panelOpen) {
    return (
      <aside
        aria-label="Inspetor recolhido"
        data-testid="right-inspector-collapsed"
        className={`w-9 shrink-0 bg-[#11141a] ${borderEdgeClass} flex flex-col items-center py-2.5 gap-3 select-none`}
      >
        {onTogglePanelOpen && (
          <button
            type="button"
            data-testid="btn-expand-right-panel"
            onClick={onTogglePanelOpen}
            title="Expandir Inspetor"
            aria-label="Expandir Inspetor"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-amber-300 hover:bg-[#1e2432] transition-colors"
          >
            <PanelRightOpen className="w-4 h-4" />
          </button>
        )}
        <div
          className="text-[10px] font-semibold tracking-wider uppercase text-slate-500"
          style={{ writingMode: 'vertical-rl' }}
        >
          Inspetor
        </div>
        {selectedIds.length > 0 && (
          <div
            title={`${selectedIds.length} bloco(s) selecionado(s)`}
            className="text-[10px] font-mono-tabular text-amber-300"
          >
            {selectedIds.length}
          </div>
        )}
      </aside>
    );
  }

  return (
    <aside
      aria-label="Inspetor de seleção, grupos e ativo"
      data-testid="right-inspector-panel"
      style={{ width: `${panelWidth}px` }}
      className={`shrink-0 bg-[#14171f] ${borderEdgeClass} flex flex-col overflow-hidden select-none`}
    >
      {/* Compact Inspector Header */}
      <div className="px-3 py-1.5 bg-[#0f1218] border-b border-[#222836] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-200 truncate">
            Inspetor
          </span>
          {experienceMode === 'beginner' && (
            <span className="text-[10px] text-slate-400 truncate">
              {activeTab === 'selection'
                ? selectedIds.length > 0
                  ? `${selectedIds.length} selecionado(s)`
                  : 'Propriedades'
                : activeTab === 'entity'
                  ? 'Esqueleto e Partes'
                  : activeTab === 'groups'
                    ? 'Grupos e Camadas'
                    : 'Configurações do Ativo'}
            </span>
          )}
        </div>
        {onTogglePanelOpen && (
          <button
            type="button"
            data-testid="btn-collapse-right-panel"
            onClick={onTogglePanelOpen}
            title="Recolher Inspetor para ampliar a viewport 3D"
            aria-label="Recolher Inspetor"
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#1e2432] transition-colors shrink-0"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Inspector Tab Switcher */}
      <div
        role="tablist"
        aria-label="Abas do inspetor"
        className="grid grid-cols-4 border-b border-[#252b38] bg-[#11141a] shrink-0"
      >
        {(
          [
            { id: 'selection', label: 'Seleção' },
            { id: 'entity', label: studioMode === 'entity' ? 'Partes' : 'Entidade' },
            { id: 'groups', label: `Grupos` },
            { id: 'asset', label: 'Ativo' },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`inspector-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 text-[11px] font-semibold border-b-2 transition-colors whitespace-nowrap ${
                isActive
                  ? 'border-amber-500 text-amber-300 bg-[#14171f]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'entity' && (
          <EntityStudioPanel
            entityType={entityType}
            workspaceMode={workspaceMode}
            onWorkspaceModeChange={onWorkspaceModeChange}
            components={components}
            groups={groups}
            activeGroupId={activeGroupId}
            bindingDiagnostics={bindingDiagnostics}
            selectedComponentId={selectedComponentId}
            isolatedComponentId={isolatedComponentId}
            blockMap={blockMap}
            selectedBlockIds={selectedIds}
            poseRotations={poseRotations}
            anchors={anchors}
            selectedAnchorId={selectedAnchorId}
            onSelectComponent={onSelectComponent}
            onToggleComponentVisible={onToggleComponentVisible}
            onSetComponentsVisibility={onSetComponentsVisibility}
            onRestoreAllVisibility={onRestoreAllVisibility}
            onToggleComponentLocked={onToggleComponentLocked}
            onIsolateComponent={onIsolateComponent}
            onAddChildComponent={onAddChildComponent}
            onRenameComponent={onRenameComponent}
            onReparentComponent={onReparentComponent}
            onReorderComponent={onReorderComponent}
            onRemoveComponent={onRemoveComponent}
            onSelectComponentBlocks={onSelectComponentBlocks}
            onAssignSelectedToComponent={onAssignSelectedToComponent}
            onSetActiveGroupId={onSetActiveGroupId}
            onToggleGroupVisible={onToggleGroupVisible}
            onCreateAnatomicalSubGroup={onCreateAnatomicalSubGroup}
            onBindGroupToComponent={onBindGroupToComponent}
            onSetGroupSecondaryBinding={onSetGroupSecondaryBinding}
            onBindSelectedBlocksToComponent={onBindSelectedBlocksToComponent}
            onSetSelectedBlocksSecondaryBinding={onSetSelectedBlocksSecondaryBinding}
            onTransferSelectedBlocksToGroup={onTransferSelectedBlocksToGroup}
            onSplitSelectedBlocksToSubGroup={onSplitSelectedBlocksToSubGroup}
            onSelectUnboundBlocks={onSelectUnboundBlocks}
            onInsertStarterBlock={onInsertStarterBlock}
            onDuplicateComponentGeometry={onDuplicateComponentGeometry}
            onMirrorComponentGeometry={onMirrorComponentGeometry}
            onClearComponentGeometry={onClearComponentGeometry}
            onReplaceComponentFromSelection={onReplaceComponentFromSelection}
            onUpdatePivot={onUpdateComponentPivot}
            onUpdateOrientation={onUpdateComponentOrientation}
            onUpdateOffset={onUpdateComponentOffset}
            onUpdateAxes={onUpdateComponentAxes}
            onUpdateLimits={onUpdateComponentLimits}
            onAutoCenterPivot={onAutoCenterComponentPivot}
            onSetPoseRotation={onSetPoseRotation}
            onResetJointPose={onResetJointPose}
            onResetAllPoses={onResetAllPoses}
            onSelectAnchor={onSelectAnchor}
            onAddAnchor={onAddAnchor}
            onUpdateAnchor={onUpdateAnchor}
            onDeleteAnchor={onDeleteAnchor}
            baseBodies={baseBodies}
            onAddBaseBody={onAddBaseBody}
            onReplaceBaseBody={onReplaceBaseBody}
            onRemoveBaseBodyGeometry={onRemoveBaseBodyGeometry}
          />
        )}

        {activeTab === 'selection' && (
          <div className="p-3 flex flex-col gap-3">
            {activeComponentLabel && (
              <div className="flex items-center justify-between px-2 py-1 rounded bg-[#181c26] border border-[#262d3d] text-[11px]">
                <span className="text-slate-400">Parte ativa</span>
                <span className="text-amber-300 font-semibold truncate max-w-[160px]">
                  {activeComponentLabel}
                </span>
              </div>
            )}
            {selectedFaces.length > 0 && (
              <div
                data-testid="inspector-selected-faces"
                className="bg-[#121822] border border-cyan-500/35 rounded p-2 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-cyan-300">
                    Faces Selecionadas ({selectedFaces.length})
                  </span>
                  <button
                    type="button"
                    onClick={onClearFaceSelection}
                    className="text-[10px] text-slate-400 hover:text-cyan-200"
                  >
                    Limpar
                  </button>
                </div>
                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                  {selectedFaces.map((item) => {
                    const key = faceSelectionKeyStr(item);
                    const blk = blockMap.get(item.blockId);
                    const resolved = blk ? resolveFaceAppearance(blk, item.face) : null;
                    return (
                      <span
                        key={key}
                        className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded bg-[#0f131b] border border-[#283244] text-[10px] font-mono-tabular text-slate-200"
                      >
                        {resolved && (
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: resolved.color }}
                          />
                        )}
                        <span>
                          {BLOCK_FACE_SHORT_LABELS[item.face]}
                          {resolved?.cellGrid
                            ? ` ${resolved.cellGrid.cols}×${resolved.cellGrid.rows}`
                            : ''}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remover face ${BLOCK_FACE_SHORT_LABELS[item.face]}`}
                          onClick={() => onDeselectFace(item)}
                          className="text-slate-400 hover:text-rose-400 p-0.5 leading-none"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={onPaintSelectedFaces}
                    className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40"
                  >
                    <PaintBucket className="w-3 h-3" />
                    <span>Pintar Faces</span>
                  </button>
                  <button
                    type="button"
                    onClick={onEraseSelectedFacesPaint}
                    className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/35"
                  >
                    <Eraser className="w-3 h-3" />
                    <span>Restaurar</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCopyFaceProperties}
                    className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-200 border border-[#283040]"
                  >
                    <ClipboardCopy className="w-3 h-3" />
                    <span>Copiar</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasCopiedFaceAppearance}
                    onClick={onPasteFaceProperties}
                    className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-200 border border-[#283040] disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    <span>Colar</span>
                  </button>
                </div>
              </div>
            )}
            {primarySelectedBlock ? (
              (() => {
                const origin = getBlockEffectiveOrigin(primarySelectedBlock);
                const blockTransform = getBlockTransformOrIdentity(primarySelectedBlock);
                const isTransformed = hasBlockTransform(primarySelectedBlock);
                const anySelectedTransformed = selectedIds.some((id) => {
                  const b = blockMap.get(id);
                  return b ? hasBlockTransform(b) : false;
                });

                return (
                  <>
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-slate-300">
                        {selectedIds.length > 1
                          ? `${selectedIds.length} blocos selecionados`
                          : 'Bloco Selecionado'}
                      </h2>
                      <span className="font-mono-tabular text-[11px] text-amber-300">
                        {primarySelectedBlock.w}×{primarySelectedBlock.h}×
                        {primarySelectedBlock.d} u
                      </span>
                    </div>

                    {selectedIds.length > 1 && (
                      <div className="bg-[#181c26] border border-[#262d3d] rounded p-2 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            Conjunto ({selectedIds.length})
                          </span>
                          <button
                            type="button"
                            data-testid="btn-clear-multi-selection"
                            onClick={onClearBlockSelection}
                            className="text-[10px] text-slate-400 hover:text-amber-300 transition-colors"
                          >
                            Limpar
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                          {selectedIds.map((id) => {
                            const blk = blockMap.get(id);
                            if (!blk) return null;
                            return (
                              <span
                                key={id}
                                className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded bg-[#11141a] border border-[#2a3140] text-[10px] font-mono-tabular text-slate-200"
                              >
                                <span
                                  className="w-2 h-2 rounded-xs shrink-0"
                                  style={{ backgroundColor: blk.color }}
                                />
                                <span>
                                  {blk.w}×{blk.h}×{blk.d}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Desselecionar bloco ${id}`}
                                  onClick={() => onDeselectBlockId(id)}
                                  className="text-slate-400 hover:text-red-400 p-0.5 leading-none"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Position X Y Z */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-slate-400">
                          Posição (u)
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-500">
                          {formatCm(origin.x, spatialUnit.baseUnitCm)},{' '}
                          {formatCm(origin.y, spatialUnit.baseUnitCm)},{' '}
                          {formatCm(origin.z, spatialUnit.baseUnitCm)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { axis: 'x', label: 'X', color: 'text-red-400', step: [1, 0, 0] },
                            {
                              axis: 'y',
                              label: 'Y',
                              color: 'text-emerald-400',
                              step: [0, 1, 0],
                            },
                            { axis: 'z', label: 'Z', color: 'text-blue-400', step: [0, 0, 1] },
                          ] as const
                        ).map((item) => (
                          <div
                            key={item.axis}
                            className="bg-[#1a1f29] border border-[#283040] rounded p-1.5 flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className={`text-[10px] font-bold ${item.color}`}>
                                {item.label}
                              </span>
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label={`Mover ${item.label} -1`}
                                  data-testid={`pos-dec-${item.axis}`}
                                  onClick={() =>
                                    onStepSelectedPosition(
                                      -item.step[0],
                                      -item.step[1],
                                      -item.step[2],
                                    )
                                  }
                                  className="w-4 h-4 rounded bg-[#232a38] hover:bg-[#313a4e] text-[10px] text-slate-200 leading-none"
                                >
                                  -
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Mover ${item.label} +1`}
                                  data-testid={`pos-inc-${item.axis}`}
                                  onClick={() =>
                                    onStepSelectedPosition(
                                      item.step[0],
                                      item.step[1],
                                      item.step[2],
                                    )
                                  }
                                  className="w-4 h-4 rounded bg-[#232a38] hover:bg-[#313a4e] text-[10px] text-slate-200 leading-none"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                            <input
                              type="number"
                              step={0.5}
                              value={roundDisplay(origin[item.axis])}
                              aria-label={`Posição ${item.label}`}
                              data-testid={`pos-input-${item.axis}`}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                if (!Number.isFinite(parsed)) return;
                                if (isTransformed) {
                                  onUpdateSelectedTransform('pos', item.axis, parsed);
                                } else {
                                  onUpdateSelectedGeometry(item.axis, parsed);
                                }
                              }}
                              className="w-full bg-[#11141a] border border-[#252c3b] rounded px-1 py-0.5 text-xs font-mono-tabular text-slate-100 text-right focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Free Rotation (°) & Scale (×) */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-[#222836]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-slate-400">
                          Rotação (°)
                        </span>
                        <button
                          type="button"
                          data-testid="btn-reset-transform"
                          disabled={!isTransformed && !anySelectedTransformed}
                          onClick={onResetSelectedTransform}
                          title="Redefinir deslocamento livre, rotação e escala"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-300 bg-[#1a1f29] hover:bg-[#242b38] border border-[#283040] disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Resetar</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { axis: 'x', label: 'X', color: 'text-red-400' },
                            { axis: 'y', label: 'Y', color: 'text-emerald-400' },
                            { axis: 'z', label: 'Z', color: 'text-blue-400' },
                          ] as const
                        ).map((item) => (
                          <div
                            key={item.axis}
                            className="bg-[#1a1f29] border border-[#283040] rounded p-1.5 flex flex-col gap-1"
                          >
                            <span className={`text-[10px] font-bold ${item.color}`}>
                              {item.label}°
                            </span>
                            <input
                              type="number"
                              step={1}
                              value={roundDisplay(blockTransform.rotation[item.axis])}
                              aria-label={`Rotação ${item.label}`}
                              data-testid={`rot-input-${item.axis}`}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                if (Number.isFinite(parsed)) {
                                  onUpdateSelectedTransform('rot', item.axis, parsed);
                                }
                              }}
                              className="w-full bg-[#11141a] border border-[#252c3b] rounded px-1 py-0.5 text-xs font-mono-tabular text-slate-100 text-right focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-slate-400">
                          Escala Livre (×)
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono-tabular">
                          {proportionLock ? 'Proporcional' : 'Independente'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { axis: 'x', label: 'X', color: 'text-red-400' },
                            { axis: 'y', label: 'Y', color: 'text-emerald-400' },
                            { axis: 'z', label: 'Z', color: 'text-blue-400' },
                          ] as const
                        ).map((item) => (
                          <div
                            key={item.axis}
                            className="bg-[#1a1f29] border border-[#283040] rounded p-1.5 flex flex-col gap-1"
                          >
                            <span className={`text-[10px] font-bold ${item.color}`}>
                              {item.label}×
                            </span>
                            <input
                              type="number"
                              min={0.05}
                              step={0.1}
                              value={roundDisplay(blockTransform.scale[item.axis])}
                              aria-label={`Escala ${item.label}`}
                              data-testid={`scale-input-${item.axis}`}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                if (Number.isFinite(parsed)) {
                                  onUpdateSelectedTransform('scale', item.axis, parsed);
                                }
                              }}
                              className="w-full bg-[#11141a] border border-[#252c3b] rounded px-1 py-0.5 text-xs font-mono-tabular text-slate-100 text-right focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                {/* Dimensions W H D + Proportion Lock */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222836]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">
                      Dimensões (L × A × P)
                    </span>
                    <button
                      type="button"
                      data-testid="toggle-proportion-lock"
                      onClick={onToggleProportionLock}
                      aria-pressed={proportionLock}
                      title="Bloquear proporções ao redimensionar"
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                        proportionLock
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200 border-[#283040]'
                      }`}
                    >
                      {proportionLock ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                      <span>Proporção</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { axis: 'w', label: 'L (X)', color: 'text-red-400' },
                        { axis: 'h', label: 'A (Y)', color: 'text-emerald-400' },
                        { axis: 'd', label: 'P (Z)', color: 'text-blue-400' },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.axis}
                        className="bg-[#1a1f29] border border-[#283040] rounded p-1.5 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[10px] font-bold ${item.color}`}>
                            {item.label}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              aria-label={`Reduzir ${item.label}`}
                              data-testid={`size-dec-${item.axis}`}
                              onClick={() => onStepSelectedSize(item.axis, -1)}
                              className="w-4 h-4 rounded bg-[#232a38] hover:bg-[#313a4e] text-[10px] text-slate-200 leading-none"
                            >
                              -
                            </button>
                            <button
                              type="button"
                              aria-label={`Aumentar ${item.label}`}
                              data-testid={`size-inc-${item.axis}`}
                              onClick={() => onStepSelectedSize(item.axis, 1)}
                              className="w-4 h-4 rounded bg-[#232a38] hover:bg-[#313a4e] text-[10px] text-slate-200 leading-none"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <input
                          type="number"
                          min={1}
                          max={MAX_BLOCK_DIM}
                          step={1}
                          value={primarySelectedBlock[item.axis]}
                          aria-label={`Tamanho ${item.label}`}
                          data-testid={`size-input-${item.axis}`}
                          onChange={(e) =>
                            onUpdateSelectedGeometry(
                              item.axis,
                              Number(e.target.value),
                            )
                          }
                          className="w-full bg-[#11141a] border border-[#252c3b] rounded px-1 py-0.5 text-xs font-mono-tabular text-slate-100 text-right focus:border-amber-500 focus:outline-none"
                        />
                        <span className="font-mono-tabular text-[10px] text-slate-400 text-right">
                          {formatCm(
                            primarySelectedBlock[item.axis],
                            spatialUnit.baseUnitCm,
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Color & Material */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222836]">
                  <div className="flex items-center justify-between bg-[#1a1f29] border border-[#283040] rounded px-2 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-4 h-4 rounded border border-white/20 shrink-0"
                        style={{ backgroundColor: primarySelectedBlock.color }}
                      />
                      <span className="font-mono-tabular text-xs text-slate-200 uppercase">
                        {primarySelectedBlock.color}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onPaintSelected}
                      title={`Aplicar cor ativa (${activeColor.toUpperCase()})`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-slate-200 bg-[#232a38] hover:bg-[#2d3648] border border-[#353f54]"
                    >
                      <PaintBucket className="w-3 h-3" />
                      <span>Pintar</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Material do bloco selecionado"
                      value={primarySelectedBlock.materialId}
                      onChange={(e) => onApplyMaterialToSelected(e.target.value)}
                      className="flex-1 min-w-0 bg-[#1a1f29] border border-[#2a3242] rounded px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                      <button
                        type="button"
                        onClick={() => onApplyMaterialToSelected(activeMaterialId)}
                        title={`Aplicar ${getMaterialById(materials, activeMaterialId).name}`}
                        className="px-2 py-1 rounded text-[11px] font-medium text-slate-200 bg-[#232a38] hover:bg-[#2d3648] border border-[#353f54] whitespace-nowrap"
                      >
                        Usar Ativo
                      </button>
                    </div>

                    {primarySelectedBlock.faces &&
                      Object.keys(primarySelectedBlock.faces).length > 0 && (
                        <div className="flex flex-col gap-1 pt-1">
                          <span className="text-[10px] text-cyan-300">
                            Pintura por Face (local do bloco)
                          </span>
                          <div className="grid grid-cols-6 gap-1">
                            {BLOCK_FACE_IDS.map((fid) => {
                              const resolved = resolveFaceAppearance(
                                primarySelectedBlock,
                                fid,
                              );
                              return (
                                <div
                                  key={fid}
                                  title={`Face ${BLOCK_FACE_SHORT_LABELS[fid]}: ${resolved.color}${
                                    resolved.cellGrid
                                      ? ` · Grade ${resolved.cellGrid.cols}×${resolved.cellGrid.rows}`
                                      : ''
                                  }`}
                                  className="flex flex-col items-center gap-0.5 bg-[#11141a] border border-[#262e3e] rounded py-0.5"
                                >
                                  <span
                                    className="w-3 h-3 rounded-xs border border-white/20"
                                    style={{ backgroundColor: resolved.color }}
                                  />
                                  <span className="text-[9px] font-mono-tabular text-slate-400">
                                    {BLOCK_FACE_SHORT_LABELS[fid]}
                                  </span>
                                  {resolved.cellGrid && (
                                    <span className="text-[8px] font-mono-tabular text-cyan-300 leading-none">
                                      {resolved.cellGrid.cols}×{resolved.cellGrid.rows}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                  </div>

                {/* Add on Face */}
                <div className="pt-2 border-t border-[#222836]">
                  <div className="text-[11px] text-slate-400 mb-1.5">
                    Adicionar bloco na face
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {FACE_ACTIONS.map((face) => (
                      <button
                        key={face.label}
                        type="button"
                        onClick={() => onAddAdjacentToSelected(face.normal)}
                        className="px-2 py-1 rounded text-xs font-mono-tabular font-medium text-slate-200 bg-[#1b202b] hover:bg-[#262d3d] border border-[#2b3344] transition-colors"
                      >
                        {face.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Volume Operations */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222836]">
                  <div className="text-[11px] text-slate-400">
                    Operações na Seleção
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="btn-subdivide-selected"
                      onClick={onSubdivideSelected}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#252c3b] border border-[#2b3344]"
                    >
                      <Grid2x2 className="w-3.5 h-3.5" />
                      <span>Subdividir</span>
                    </button>
                    <button
                      type="button"
                      data-testid="btn-merge-selected"
                      onClick={onMergeSelected}
                      disabled={selectedIds.length < 2}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#252c3b] border border-[#2b3344] disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <Combine className="w-3.5 h-3.5" />
                      <span>Unir ({selectedIds.length})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="btn-duplicate-selected"
                      onClick={onDuplicateSelected}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#252c3b] border border-[#2b3344]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicar</span>
                    </button>
                    <button
                      type="button"
                      data-testid="btn-mirror-selected"
                      onClick={onMirrorSelected}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#252c3b] border border-[#2b3344]"
                    >
                      <SplitSquareHorizontal className="w-3.5 h-3.5" />
                      <span>Espelhar X</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="btn-delete-selected"
                    onClick={onDeleteSelected}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover Seleção (Del)</span>
                  </button>
                </div>
                  </>
                );
              })()
            ) : (
              <div className="py-4 text-xs text-slate-400 leading-relaxed flex flex-col gap-2">
                <p>
                  Nenhum bloco selecionado. Use{' '}
                  <strong className="text-slate-200 font-medium">
                    Selecionar (S)
                  </strong>{' '}
                  ou as ferramentas{' '}
                  <strong className="text-slate-200 font-medium">
                    Mover (W) · Girar (E) · Escalar (R)
                  </strong>{' '}
                  para manipular blocos diretamente na viewport.
                </p>
                <p className="text-[11px] text-slate-500">
                  Dica: use <strong className="text-slate-300">Shift + Clique</strong>{' '}
                  ou arraste com caixa de seleção para manipular múltiplos blocos ao mesmo tempo.
                </p>
              </div>
            )}

            {/* 3D Cursor & Custom Pivot Coordinates */}
            {(pivotMode === 'cursor_3d' || pivotMode === 'custom_pivot') && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222836]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-amber-300">
                    {pivotMode === 'cursor_3d' ? 'Cursor 3D (Alt + Dir.)' : 'Pivô Personalizado'}
                  </span>
                  <button
                    type="button"
                    data-testid="btn-snap-pivot-to-selection"
                    onClick={
                      pivotMode === 'cursor_3d'
                        ? onSnapCursor3dToSelection
                        : onSnapCustomPivotToSelection
                    }
                    className="px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-200 bg-[#1a1f29] hover:bg-[#252c3b] border border-[#283040]"
                  >
                    Centralizar
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['x', 'y', 'z'] as const).map((axis) => {
                    const activeCoord = pivotMode === 'cursor_3d' ? cursor3d : customPivot;
                    return (
                      <label
                        key={axis}
                        className="flex items-center gap-1 bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
                      >
                        <span className="text-[10px] font-semibold uppercase text-slate-400">
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={0.5}
                          value={roundDisplay(activeCoord[axis])}
                          aria-label={`Pivô ${axis.toUpperCase()}`}
                          data-testid={`pivot-coord-${axis}`}
                          onChange={(e) => {
                            const parsed = Number(e.target.value);
                            if (!Number.isFinite(parsed)) return;
                            const next = { ...activeCoord, [axis]: parsed };
                            if (pivotMode === 'cursor_3d') {
                              onCursor3dChange(next);
                            } else {
                              onCustomPivotChange(next);
                            }
                          }}
                          className="w-full min-w-0 bg-transparent text-xs font-mono-tabular text-slate-100 focus:outline-none text-right"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'groups' && (
          <div className="p-3 flex flex-col gap-3">
            {/* Active Group + Create Group */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="active-group-select"
                className="text-[11px] font-semibold text-slate-400"
              >
                Grupo Ativo para Construção
              </label>
              <select
                id="active-group-select"
                value={activeGroupId ?? ''}
                onChange={(e) => onSetActiveGroupId(e.target.value || null)}
                className="bg-[#1a1f29] border border-[#2a3242] rounded px-2 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                <option value="">Sem Grupo (Raiz)</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Nome do novo grupo..."
                  data-testid="new-group-name-input"
                  className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="btn-create-group"
                  onClick={() => {
                    onCreateGroup(newGroupName || undefined);
                    setNewGroupName('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Criar</span>
                </button>
              </div>
            </div>

            {/* Groups List */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[#222836]">
              <h3 className="text-[11px] font-semibold text-slate-400">
                Grupos do Modelo
              </h3>
              {groups.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center border border-dashed border-[#272e3d] rounded">
                  Nenhum grupo criado ainda.
                </p>
              ) : (
                groups.map((grp) => {
                  const isActive = activeGroupId === grp.id;
                  const isEditing = editingGroupId === grp.id;
                  return (
                    <div
                      key={grp.id}
                      data-testid={`group-card-${grp.id}`}
                      className={`rounded border p-2 flex flex-col gap-2 ${
                        isActive
                          ? 'bg-[#1b202b] border-amber-500/40'
                          : 'bg-[#171b24] border-[#262d3c]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingGroupName}
                            onChange={(e) => setEditingGroupName(e.target.value)}
                            onBlur={() => {
                              onRenameGroup(grp.id, editingGroupName);
                              setEditingGroupId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                onRenameGroup(grp.id, editingGroupName);
                                setEditingGroupId(null);
                              }
                            }}
                            className="flex-1 min-w-0 bg-[#11141a] border border-amber-500 rounded px-1.5 py-0.5 text-xs text-slate-100"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSetActiveGroupId(grp.id)}
                            onDoubleClick={() => {
                              setEditingGroupId(grp.id);
                              setEditingGroupName(grp.name);
                            }}
                            title="Clique para ativar · Duplo clique para renomear"
                            className="text-left text-xs font-semibold text-slate-100 truncate flex-1"
                          >
                            {grp.name}
                          </button>
                        )}

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onReorderGroup(grp.id, -1)}
                            aria-label="Mover grupo para cima"
                            title="Mover grupo para cima"
                            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#252c3c]"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onReorderGroup(grp.id, 1)}
                            aria-label="Mover grupo para baixo"
                            title="Mover grupo para baixo"
                            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#252c3c]"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleGroupVisible(grp.id)}
                            aria-label={grp.visible ? 'Ocultar grupo' : 'Mostrar grupo'}
                            className="p-1 rounded text-slate-300 hover:bg-[#252c3c]"
                          >
                            {grp.visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleGroupLocked(grp.id)}
                            aria-label={grp.locked ? 'Desbloquear grupo' : 'Bloquear grupo'}
                            className={`p-1 rounded hover:bg-[#252c3c] ${
                              grp.locked ? 'text-amber-400' : 'text-slate-300'
                            }`}
                          >
                            {grp.locked ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectGroupBlocks(grp.id)}
                          className="px-1.5 py-0.5 rounded text-[11px] bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                        >
                          Selecionar
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateGroup(grp.id)}
                          className="px-1.5 py-0.5 rounded text-[11px] bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                        >
                          Duplicar
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplyMaterialToGroup(grp.id, activeMaterialId)}
                          className="px-1.5 py-0.5 rounded text-[11px] bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                        >
                          Material Ativo
                        </button>
                        {selectedIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onAssignSelectedToGroup(grp.id)}
                            className="px-1.5 py-0.5 rounded text-[11px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-300"
                          >
                            Associar Seleção
                          </button>
                        )}
                      </div>

                      {components.length > 0 && (
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span className="text-slate-400 shrink-0">Junta:</span>
                          <select
                            aria-label={`Vínculo do grupo ${grp.name}`}
                            value={
                              grp.jointComponentId === null
                                ? ''
                                : grp.jointComponentId ??
                                  components.find((c) => c.groupId === grp.id)?.id ??
                                  ''
                            }
                            onChange={(e) =>
                              onBindGroupToComponent(grp.id, e.target.value || null)
                            }
                            className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-1.5 py-0.5 text-[11px] text-slate-200"
                          >
                            <option value="">Sem vínculo (estático)</option>
                            {components.map((c) => (
                              <option key={c.id} value={c.id}>
                                {getComponentDisplayName(c)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-1 text-[10px] font-mono-tabular text-slate-400">
                        <span>Mover:</span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onMoveGroupBlocks(grp.id, { x: -1, y: 0, z: 0 })}
                            className="px-1 py-0.5 rounded bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                          >
                            -X
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveGroupBlocks(grp.id, { x: 1, y: 0, z: 0 })}
                            className="px-1 py-0.5 rounded bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                          >
                            +X
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveGroupBlocks(grp.id, { x: 0, y: 1, z: 0 })}
                            className="px-1 py-0.5 rounded bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                          >
                            +Y
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveGroupBlocks(grp.id, { x: 0, y: -1, z: 0 })}
                            className="px-1 py-0.5 rounded bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                          >
                            -Y
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveGroupBlocks(grp.id, { x: 0, y: 0, z: 1 })}
                            className="px-1 py-0.5 rounded bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                          >
                            +Z
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveGroupBlocks(grp.id, { x: 0, y: 0, z: -1 })}
                            className="px-1 py-0.5 rounded bg-[#222938] hover:bg-[#2d364a] text-slate-200"
                          >
                            -Z
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Layers */}
            <div className="flex flex-col gap-1.5 pt-2 border-t border-[#222836]">
              <h3 className="text-[11px] font-semibold text-slate-400">Camadas</h3>
              {layers.map((layer) => (
                <div
                  key={layer.id}
                  className={`flex items-center justify-between px-2 py-1.5 rounded border text-xs ${
                    activeLayerId === layer.id
                      ? 'bg-[#1b202b] border-amber-500/40 text-slate-100'
                      : 'bg-[#171b24] border-[#262d3c] text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSetActiveLayerId(layer.id)}
                    className="text-left truncate flex-1 font-medium"
                  >
                    {layer.name}
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleLayerVisible(layer.id)}
                      aria-label={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
                      className="p-1 rounded hover:bg-[#252c3c]"
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLayerLocked(layer.id)}
                      aria-label={layer.locked ? 'Desbloquear camada' : 'Bloquear camada'}
                      className={`p-1 rounded hover:bg-[#252c3c] ${
                        layer.locked ? 'text-amber-400' : 'text-slate-300'
                      }`}
                    >
                      {layer.locked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'asset' && (
          <div className="p-3 flex flex-col gap-3">
            {/* Asset Type & Category Properties */}
            <section className="flex flex-col gap-2.5 pb-3 border-b border-[#252b38]">
              <h2 className="text-xs font-semibold text-slate-400">
                Ativo e Categoria
              </h2>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="asset-type-select"
                  className="text-[11px] text-slate-400"
                >
                  Tipo de Asset
                </label>
                <select
                  id="asset-type-select"
                  data-testid="asset-type-select"
                  value={assetType}
                  onChange={(e) =>
                    onAssetTypeChange(e.target.value as AssetCategoryId)
                  }
                  className="bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1.5 text-xs font-medium text-slate-100"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 leading-snug">
                  {activeCategory.description}
                </p>
              </div>

              {/* Pivot Controls */}
              <div className="flex flex-col gap-1.5 pt-1 border-t border-[#222836]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    Pivô do Ativo (X, Y, Z)
                  </span>
                  <button
                    type="button"
                    onClick={onToggleShowPivot}
                    aria-pressed={showPivot}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                      showPivot
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-[#1a1f29] text-slate-300 hover:bg-[#232a38] border-[#2a3242]'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>{showPivot ? 'Visível' : 'Oculto'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(['x', 'y', 'z'] as const).map((axis) => (
                    <label
                      key={axis}
                      className="flex items-center gap-1 bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
                    >
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          axis === 'x'
                            ? 'text-red-400'
                            : axis === 'y'
                              ? 'text-emerald-400'
                              : 'text-blue-400'
                        }`}
                      >
                        {axis}
                      </span>
                      <input
                        type="number"
                        step={0.5}
                        value={transform.pivot[axis]}
                        aria-label={`Pivô ${axis.toUpperCase()}`}
                        data-testid={`pivot-input-${axis}`}
                        onChange={(e) =>
                          onPivotCoordChange(axis, Number(e.target.value))
                        }
                        className="w-full min-w-0 bg-transparent text-xs font-mono-tabular text-slate-100 focus:outline-none text-right"
                      />
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onResetPivotToOrigin}
                    className="px-2 py-1 rounded text-[11px] font-medium text-slate-200 bg-[#1a1f29] hover:bg-[#232a38] border border-[#2a3242] transition-colors"
                  >
                    Origem (0,0,0)
                  </button>
                  <button
                    type="button"
                    onClick={onSnapPivotToBase}
                    disabled={blockCount === 0}
                    className="px-2 py-1 rounded text-[11px] font-medium text-slate-200 bg-[#1a1f29] hover:bg-[#232a38] border border-[#2a3242] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  >
                    Base do Modelo
                  </button>
                </div>
              </div>

              {activeCategory.fields.length > 0 && (
                <div className="flex flex-col gap-2 pt-1.5 border-t border-[#222836]">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Propriedades: {activeCategory.shortLabel}
                  </span>
                  {activeCategory.fields.map(renderCategoryField)}
                </div>
              )}
            </section>

            {/* Project Info */}
            <section className="pb-3 border-b border-[#252b38]">
              <h2 className="text-xs font-semibold text-slate-400 mb-2">
                Informações do Projeto
              </h2>
              <dl className="flex flex-col gap-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Projeto</dt>
                  <dd className="text-slate-100 font-medium truncate max-w-[140px]">
                    {projectName || 'Sem Título'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Categoria</dt>
                  <dd className="text-amber-300 font-medium">
                    {activeCategory.shortLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Formato</dt>
                  <dd className="font-mono-tabular text-slate-300">
                    MFS {MFS_FORMAT_VERSION}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Unidade Espacial</dt>
                  <dd className="font-mono-tabular text-slate-300">
                    1 u = {spatialUnit.label}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Blocos</dt>
                  <dd className="font-mono-tabular text-slate-100 font-semibold">
                    {blockCount} ({totalUnitVolume} u³)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Cores Utilizadas</dt>
                  <dd className="font-mono-tabular text-slate-300">
                    {uniqueColorsCount}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Dimensões (L×A×P)</dt>
                  <dd className="font-mono-tabular text-slate-300 text-right">
                    {bounds
                      ? `${bounds.width} × ${bounds.height} × ${bounds.depth} u`
                      : '0 × 0 × 0 u'}
                  </dd>
                </div>
                {bounds && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-400">Tamanho Físico</dt>
                    <dd className="font-mono-tabular text-slate-300 text-right">
                      {formatCm(bounds.width, spatialUnit.baseUnitCm)} ×{' '}
                      {formatCm(bounds.height, spatialUnit.baseUnitCm)} ×{' '}
                      {formatCm(bounds.depth, spatialUnit.baseUnitCm)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">Estado</dt>
                  <dd className={isDirty ? 'text-amber-400' : 'text-slate-300'}>
                    {isDirty ? 'Não salvo' : 'Sincronizado'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Gemini Decision 1 Classification */}
            <section className="flex flex-col gap-2">
              <h2 className="text-xs font-semibold text-slate-400">
                Classificação Mythforge
              </h2>

              <button
                type="button"
                onClick={onAnalyzeModel}
                disabled={analyzing || blockCount === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-medium text-slate-100 bg-[#1e2431] hover:bg-[#272f40] border border-[#30394d] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>{analyzing ? 'Analisando...' : 'Classificar Ativo'}</span>
              </button>

              {analysisError && (
                <p role="alert" className="text-xs text-red-400 leading-relaxed">
                  {analysisError}
                </p>
              )}

              {analysisResult && (
                <div className="flex flex-col gap-2 bg-[#1a1f29] border border-[#283040] rounded p-2.5 text-xs">
                  {analysisResult.category && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Categoria</span>
                      <span className="text-amber-300 font-medium">
                        {CATEGORY_LABELS[analysisResult.category.choice] ??
                          analysisResult.category.choice}{' '}
                        <span className="font-mono-tabular text-slate-400">
                          ({Math.round(analysisResult.category.confidence * 100)}%)
                        </span>
                      </span>
                    </div>
                  )}

                  {analysisResult.silhouette && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Silhueta 3D</span>
                      <span
                        className={
                          analysisResult.silhouette.readable
                            ? 'text-emerald-400 font-medium'
                            : 'text-slate-300'
                        }
                      >
                        {analysisResult.silhouette.readable ? 'Definida' : 'Inicial'}{' '}
                        <span className="font-mono-tabular text-slate-400">
                          ({Math.round(analysisResult.silhouette.probability * 100)}%)
                        </span>
                      </span>
                    </div>
                  )}

                  {analysisResult.detail && (
                    <div className="flex flex-col gap-1 pt-1 border-t border-[#262d3c]">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Nível Estrutural</span>
                        <span className="font-mono-tabular text-slate-200">
                          {Math.round(analysisResult.detail.normalized * 100)}%
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-300 leading-snug">
                        {analysisResult.detail.legend[
                          String(Math.round(analysisResult.detail.score))
                        ] ?? ''}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </aside>
  );
};
