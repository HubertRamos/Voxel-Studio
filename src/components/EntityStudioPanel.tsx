import React, { useMemo, useState } from 'react';
import {
  Anchor,
  ArrowDown,
  ArrowUp,
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  FolderPlus,
  GitBranch,
  Link2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  SplitSquareHorizontal,
  Trash2,
  Unlink2,
  Unlock,
  UserCheck,
  UserX,
} from 'lucide-react';
import type {
  AnchorKind,
  BaseBodyPresetId,
  ComponentKind,
  EntityComponent,
  EntityTemplateId,
  JointAxesConfig,
  JointRotationLimits,
  MfsAnchorPoint,
  MfsBaseBodyRecord,
  MfsGroup,
  Vector3Tuple,
  WorkspaceMode,
} from '../types/voxel';
import type { BlockMap } from '../voxel/voxelStore';
import type { PoseMap } from '../entity/kinematics';
import {
  getComponentDisplayName,
  getGroupsBoundToComponent,
  resolveBlockBinding,
  type JointBindingDiagnostics,
} from '../entity/componentSystem';
import {
  countBaseBodyBlocks,
  hasAnyBaseBodyGeometry,
  listBaseBodyPresets,
} from '../entity/baseBodies';

interface EntityStudioPanelProps {
  entityType: EntityTemplateId | null;
  workspaceMode: WorkspaceMode;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
  components: EntityComponent[];
  groups: MfsGroup[];
  activeGroupId: string | null;
  bindingDiagnostics: JointBindingDiagnostics;
  selectedComponentId: string | null;
  isolatedComponentId: string | null;
  blockMap: BlockMap;
  selectedBlockIds: string[];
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
  onSetActiveGroupId: (id: string | null) => void;
  onToggleGroupVisible: (id: string) => void;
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
  onUpdatePivot: (id: string, pivot: Vector3Tuple) => void;
  onUpdateOrientation: (id: string, orientation: Vector3Tuple) => void;
  onUpdateOffset: (id: string, offset: Vector3Tuple) => void;
  onUpdateAxes: (id: string, axes: JointAxesConfig) => void;
  onUpdateLimits: (id: string, limits: JointRotationLimits) => void;
  onAutoCenterPivot: (id: string) => void;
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
}

const ANCHOR_KINDS: Array<{ id: AnchorKind; label: string }> = [
  { id: 'grip', label: 'Empunhadura (Grip)' },
  { id: 'socket', label: 'Encaixe (Socket)' },
  { id: 'interaction', label: 'Interação' },
  { id: 'hinge', label: 'Dobradiça (Hinge)' },
  { id: 'mount', label: 'Montaria / Suporte' },
  { id: 'custom', label: 'Personalizado' },
];

const HUMANOID_TOP_PART_IDS = [
  'hum_head',
  'hum_neck',
  'hum_chest',
  'hum_pelvis',
] as const;

const HUMANOID_LIMB_GROUPS: Array<{
  key: string;
  label: string;
  items: Array<{ id: string; shortLabel: string }>;
}> = [
  {
    key: 'left_arm',
    label: 'Braço esquerdo',
    items: [
      { id: 'hum_left_shoulder', shortLabel: 'Ombro' },
      { id: 'hum_left_upper_arm', shortLabel: 'Braço superior' },
      { id: 'hum_left_forearm', shortLabel: 'Antebraço' },
      { id: 'hum_left_hand', shortLabel: 'Mão' },
    ],
  },
  {
    key: 'right_arm',
    label: 'Braço direito',
    items: [
      { id: 'hum_right_shoulder', shortLabel: 'Ombro' },
      { id: 'hum_right_upper_arm', shortLabel: 'Braço superior' },
      { id: 'hum_right_forearm', shortLabel: 'Antebraço' },
      { id: 'hum_right_hand', shortLabel: 'Mão' },
    ],
  },
  {
    key: 'left_leg',
    label: 'Perna esquerda',
    items: [
      { id: 'hum_left_upper_leg', shortLabel: 'Coxa' },
      { id: 'hum_left_lower_leg', shortLabel: 'Canela' },
      { id: 'hum_left_foot', shortLabel: 'Pé' },
    ],
  },
  {
    key: 'right_leg',
    label: 'Perna direita',
    items: [
      { id: 'hum_right_upper_leg', shortLabel: 'Coxa' },
      { id: 'hum_right_lower_leg', shortLabel: 'Canela' },
      { id: 'hum_right_foot', shortLabel: 'Pé' },
    ],
  },
];

const HUMANOID_STANDARD_PART_ID_SET = new Set<string>([
  ...HUMANOID_TOP_PART_IDS,
  ...HUMANOID_LIMB_GROUPS.flatMap((g) => g.items.map((item) => item.id)),
]);

const HUMANOID_TECH_JOINT_IDS = new Set<string>([
  'hum_root',
  'hum_spine',
  'hum_left_elbow',
  'hum_right_elbow',
  'hum_left_hip',
  'hum_right_hip',
  'hum_left_knee',
  'hum_right_knee',
]);

const AXIS_FRIENDLY_LABELS: Record<'x' | 'y' | 'z', string> = {
  x: 'Inclinar',
  y: 'Girar',
  z: 'Lateral',
};

export const EntityStudioPanel: React.FC<EntityStudioPanelProps> = ({
  entityType,
  workspaceMode,
  onWorkspaceModeChange,
  components,
  groups,
  activeGroupId,
  bindingDiagnostics,
  selectedComponentId,
  isolatedComponentId,
  blockMap,
  selectedBlockIds,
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
  onSetActiveGroupId,
  onToggleGroupVisible,
  onCreateAnatomicalSubGroup,
  onBindGroupToComponent,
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
  onUpdatePivot,
  onUpdateOrientation,
  onUpdateOffset,
  onUpdateAxes,
  onUpdateLimits,
  onAutoCenterPivot,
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
}) => {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    left_arm: true,
    right_arm: true,
    left_leg: true,
    right_leg: true,
  });
  const [showAdvancedRig, setShowAdvancedRig] = useState(false);
  const [newCompName, setNewCompName] = useState('');
  const [newSubGroupName, setNewSubGroupName] = useState('');
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [editingCompName, setEditingCompName] = useState('');
  const [newAnchorLabel, setNewAnchorLabel] = useState('');
  const [newAnchorKind, setNewAnchorKind] = useState<AnchorKind>('socket');
  const [selectedBasePresetId, setSelectedBasePresetId] =
    useState<BaseBodyPresetId>('humanoid_basic');
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  const baseBodyPresets = useMemo(() => listBaseBodyPresets('humanoid'), []);
  const baseBodyBlockCount = useMemo(
    () => countBaseBodyBlocks(blockMap),
    [blockMap],
  );
  const hasBaseGeometry = useMemo(
    () => hasAnyBaseBodyGeometry(blockMap) || baseBodies.length > 0,
    [baseBodies.length, blockMap],
  );

  const byId = useMemo(
    () => new Map(components.map((c) => [c.id, c])),
    [components],
  );

  const isHumanoidLayout = useMemo(
    () =>
      entityType === 'humanoid' ||
      (byId.has('hum_head') && byId.has('hum_chest')),
    [byId, entityType],
  );

  const hasHiddenParts = useMemo(
    () => components.some((c) => !c.visible),
    [components],
  );

  const customExtraParts = useMemo(() => {
    if (!isHumanoidLayout) {
      const partOnly = components.filter((c) => c.kind === 'part');
      return partOnly.length > 0 ? partOnly : components;
    }
    return components.filter(
      (c) =>
        !HUMANOID_STANDARD_PART_ID_SET.has(c.id) &&
        !HUMANOID_TECH_JOINT_IDS.has(c.id),
    );
  }, [components, isHumanoidLayout]);

  const orderedTree = useMemo(() => {
    const byParent = new Map<string | null, EntityComponent[]>();
    for (const c of components) {
      const pKey = c.parentId && byId.has(c.parentId) ? c.parentId : null;
      const list = byParent.get(pKey) ?? [];
      list.push(c);
      byParent.set(pKey, list);
    }
    const flat: Array<{ comp: EntityComponent; depth: number }> = [];
    const seen = new Set<string>();
    const walk = (parentId: string | null, depth: number) => {
      for (const c of byParent.get(parentId) ?? []) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        flat.push({ comp: c, depth });
        walk(c.id, depth + 1);
      }
    };
    walk(null, 0);
    return flat;
  }, [byId, components]);

  const selectedComp =
    components.find((c) => c.id === selectedComponentId) ?? null;
  const selectedAnchor =
    anchors.find((a) => a.id === selectedAnchorId) ?? null;

  const selectedPose = selectedComp
    ? poseRotations[selectedComp.id] ?? { x: 0, y: 0, z: 0 }
    : { x: 0, y: 0, z: 0 };

  const selectedBlockCount = selectedComp
    ? bindingDiagnostics.boundCountByComponent.get(selectedComp.id) ?? 0
    : 0;

  const activePartSubGroups = useMemo(
    () =>
      selectedComp
        ? getGroupsBoundToComponent(groups, components, selectedComp.id)
        : [],
    [components, groups, selectedComp],
  );

  const primarySelectedBlk =
    selectedBlockIds.length > 0 ? blockMap.get(selectedBlockIds[0]) ?? null : null;
  const primarySelectedBinding = useMemo(
    () =>
      primarySelectedBlk
        ? resolveBlockBinding(primarySelectedBlk, components, groups)
        : null,
    [components, groups, primarySelectedBlk],
  );

  const renderPartRow = (
    comp: EntityComponent,
    displayLabel: string,
    indented = false,
  ) => {
    const isSelected = comp.id === selectedComponentId;
    const isIsolated = comp.id === isolatedComponentId;
    const blkCount = bindingDiagnostics.boundCountByComponent.get(comp.id) ?? 0;

    return (
      <div
        key={comp.id}
        data-testid={`part-item-${comp.id}`}
        className={`flex items-center justify-between gap-1 py-1 pr-1 rounded text-xs transition-colors ${
          indented ? 'pl-5' : 'pl-2'
        } ${
          isSelected
            ? 'bg-amber-500/18 text-amber-200 border border-amber-500/45'
            : 'text-slate-200 hover:bg-[#1a1f2b] border border-transparent'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectComponent(comp.id)}
          className="flex-1 min-w-0 text-left flex items-center gap-1.5 truncate"
        >
          <span
            className={`truncate font-medium ${
              !comp.visible ? 'text-slate-500 line-through' : ''
            }`}
          >
            {displayLabel}
          </span>
          {!comp.visible && (
            <span className="text-[10px] text-slate-500 shrink-0">
              Oculta
            </span>
          )}
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <span className="font-mono-tabular text-[10px] text-slate-500 mr-1">
            {blkCount}
          </span>
          <button
            type="button"
            onClick={() => onIsolateComponent(comp.id)}
            aria-label={`Isolar ${displayLabel}`}
            title={isIsolated ? 'Mostrar todas as partes' : 'Isolar parte no viewport'}
            className={`p-0.5 rounded ${
              isIsolated
                ? 'text-amber-300 bg-amber-500/20'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Focus className="w-3 h-3" />
          </button>
          <button
            type="button"
            data-testid={`part-lock-${comp.id}`}
            onClick={() => onToggleComponentLocked(comp.id)}
            aria-label={comp.locked ? `Desbloquear ${displayLabel}` : `Bloquear ${displayLabel}`}
            title={comp.locked ? 'Desbloquear parte' : 'Bloquear parte'}
            className={`p-0.5 rounded ${
              comp.locked ? 'text-amber-400' : 'text-slate-500 hover:text-slate-100'
            }`}
          >
            {comp.locked ? (
              <Lock className="w-3 h-3" />
            ) : (
              <Unlock className="w-3 h-3" />
            )}
          </button>
          <button
            type="button"
            data-testid={`part-vis-${comp.id}`}
            onClick={() => onToggleComponentVisible(comp.id)}
            aria-label={comp.visible ? `Ocultar ${displayLabel}` : `Mostrar ${displayLabel}`}
            title={comp.visible ? 'Ocultar parte' : 'Mostrar parte'}
            className="p-0.5 rounded text-slate-400 hover:text-slate-100"
          >
            {comp.visible ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-slate-600" />
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-3 flex flex-col gap-3">
      {/* CORPO-BASE ANATÔMICO */}
      {isHumanoidLayout && (
        <section
          data-testid="base-body-library-panel"
          className="flex flex-col gap-2 p-2.5 rounded border border-[#252d3d] bg-[#12161f]"
        >
          <div className="flex items-center justify-between gap-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              <span>Corpo-Base Anatômico</span>
            </h3>
            <span className="font-mono-tabular text-[10px] text-slate-400">
              {baseBodyBlockCount} bloco(s)
            </span>
          </div>

          <select
            aria-label="Selecionar modelo de corpo-base"
            data-testid="entity-base-body-select"
            value={selectedBasePresetId}
            onChange={(e) => {
              setSelectedBasePresetId(e.target.value as BaseBodyPresetId);
              setConfirmReplaceOpen(false);
            }}
            className="bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-xs text-slate-100"
          >
            {baseBodyPresets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name} ({preset.heightVoxels}u)
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-1 text-[11px]">
            <button
              type="button"
              data-testid="btn-add-base-body"
              onClick={() => {
                setConfirmReplaceOpen(false);
                onAddBaseBody(selectedBasePresetId);
              }}
              title="Adicionar blocos do corpo-base sem apagar blocos existentes"
              className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-amber-500/18 hover:bg-amber-500/28 text-amber-200 border border-amber-500/40"
            >
              <Plus className="w-3 h-3" />
              <span>Adicionar</span>
            </button>
            <button
              type="button"
              data-testid="btn-replace-base-body"
              onClick={() => {
                if (blockMap.size > 0) {
                  setConfirmReplaceOpen(true);
                } else {
                  onReplaceBaseBody(selectedBasePresetId);
                }
              }}
              title="Substituir corpo-base preservando esqueleto"
              className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-[#1b202b] hover:bg-[#252c3b] text-slate-200 border border-[#2b3344]"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Substituir</span>
            </button>
            <button
              type="button"
              data-testid="btn-remove-base-body"
              disabled={!hasBaseGeometry}
              onClick={() => {
                setConfirmReplaceOpen(false);
                onRemoveBaseBodyGeometry();
              }}
              title="Remover geometria do corpo-base mantendo o esqueleto intacto"
              className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-rose-500/12 hover:bg-rose-500/22 text-rose-200 border border-rose-500/30 disabled:opacity-40 disabled:pointer-events-none"
            >
              <UserX className="w-3 h-3" />
              <span>Remover</span>
            </button>
          </div>

          {confirmReplaceOpen && (
            <div
              data-testid="confirm-replace-base-body-banner"
              className="bg-amber-500/12 border border-amber-500/40 rounded p-2 flex flex-col gap-1.5 text-[11px]"
            >
              <p className="text-amber-200 leading-snug">
                Substituir a geometria do corpo-base atual pelo modelo selecionado? O
                esqueleto será preservado (Ctrl+Z desfaz).
              </p>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmReplaceOpen(false)}
                  className="px-2 py-0.5 rounded bg-[#1b202b] text-slate-300 border border-[#2c3446]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  data-testid="btn-confirm-replace-base-body"
                  onClick={() => {
                    setConfirmReplaceOpen(false);
                    onReplaceBaseBody(selectedBasePresetId);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-500 text-[#11141a] font-semibold hover:bg-amber-400"
                >
                  Confirmar
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* PARTES DO PERSONAGEM */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Partes do Personagem
          </h3>
          <div className="flex items-center gap-1">
            {hasHiddenParts && (
              <button
                type="button"
                data-testid="btn-restore-visibility"
                onClick={onRestoreAllVisibility}
                title="Mostrar todas as partes ocultas"
                className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#1d2330] hover:bg-[#272f40] text-sky-300 border border-[#2d364a] whitespace-nowrap"
              >
                Restaurar visibilidade
              </button>
            )}
            {isolatedComponentId && (
              <button
                type="button"
                onClick={() => onIsolateComponent(null)}
                className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/40 whitespace-nowrap"
              >
                Mostrar todas
              </button>
            )}
          </div>
        </div>

        {components.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center border border-dashed border-[#272e3d] rounded">
            Sem partes articuladas neste ativo. Crie um projeto Humanoid ou use
            Controles Avançados para adicionar componentes.
          </p>
        ) : (
          <div
            data-testid="entity-hierarchy-tree"
            className="max-h-72 overflow-y-auto flex flex-col gap-0.5 border border-[#232938] bg-[#101319] rounded p-1.5"
          >
            {isHumanoidLayout && (
              <div className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Humanoid
              </div>
            )}

            {isHumanoidLayout ? (
              <>
                {HUMANOID_TOP_PART_IDS.map((id) => {
                  const comp = byId.get(id);
                  if (!comp) return null;
                  return renderPartRow(comp, getComponentDisplayName(comp), false);
                })}

                {HUMANOID_LIMB_GROUPS.map((group) => {
                  const items = group.items
                    .map((item) => ({
                      item,
                      comp: byId.get(item.id) ?? null,
                    }))
                    .filter((entry): entry is { item: { id: string; shortLabel: string }; comp: EntityComponent } =>
                      Boolean(entry.comp),
                    );
                  if (items.length === 0) return null;

                  const isExpanded = expandedGroups[group.key] !== false;
                  const visibleCount = items.filter((e) => e.comp.visible).length;
                  const allVisible = visibleCount === items.length;
                  const groupHasSelected = items.some(
                    (e) => e.comp.id === selectedComponentId,
                  );

                  return (
                    <div
                      key={group.key}
                      data-testid={`limb-group-${group.key}`}
                      className="mt-0.5 flex flex-col"
                    >
                      <div
                        className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded text-xs transition-colors ${
                          groupHasSelected
                            ? 'text-amber-300 bg-[#171c26]'
                            : 'text-slate-300 hover:bg-[#171c26]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroups((prev) => ({
                              ...prev,
                              [group.key]: !isExpanded,
                            }))
                          }
                          className="flex-1 min-w-0 flex items-center gap-1 text-left font-medium truncate"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate">{group.label}</span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono-tabular text-[10px] text-slate-500">
                            {visibleCount}/{items.length}
                          </span>
                          <button
                            type="button"
                            data-testid={`limb-vis-${group.key}`}
                            onClick={() =>
                              onSetComponentsVisibility(
                                items.map((e) => e.comp.id),
                                !allVisible,
                              )
                            }
                            aria-label={
                              allVisible
                                ? `Ocultar ${group.label}`
                                : `Mostrar ${group.label}`
                            }
                            title={
                              allVisible
                                ? `Ocultar ${group.label}`
                                : `Mostrar ${group.label}`
                            }
                            className="p-0.5 rounded text-slate-400 hover:text-slate-100"
                          >
                            {allVisible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="flex flex-col gap-0.5 mt-0.5">
                          {items.map(({ item, comp }) =>
                            renderPartRow(comp, item.shortLabel, true),
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {customExtraParts.length > 0 && (
                  <div className="mt-1 pt-1 border-t border-[#1e2432] flex flex-col gap-0.5">
                    <div className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Partes personalizadas
                    </div>
                    {customExtraParts.map((comp) =>
                      renderPartRow(comp, getComponentDisplayName(comp), false),
                    )}
                  </div>
                )}
              </>
            ) : (
              customExtraParts.map((comp) =>
                renderPartRow(comp, getComponentDisplayName(comp), false),
              )
            )}

            {bindingDiagnostics.unboundBlockIds.length > 0 && (
              <div className="mt-1 pt-1 border-t border-[#1e2432] flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-rose-500/10 border border-rose-500/25 text-[11px]">
                <span className="text-rose-300 truncate">
                  {bindingDiagnostics.unboundBlockIds.length} bloco(s) sem vínculo
                </span>
                <button
                  type="button"
                  data-testid="btn-select-unbound-blocks"
                  onClick={onSelectUnboundBlocks}
                  className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-[10px] font-medium shrink-0"
                >
                  Selecionar
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Active Part Modeling Actions */}
      {selectedComp && (
        <section className="flex flex-col gap-2 pt-2.5 border-t border-[#222836]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                Parte Ativa
              </div>
              <h4
                data-testid="active-part-title"
                className="text-xs font-semibold text-amber-300 truncate"
              >
                {getComponentDisplayName(selectedComp)}
              </h4>
              <span className="text-[11px] text-slate-400 font-mono-tabular">
                {selectedBlockCount} bloco(s) ·{' '}
                {selectedComp.visible ? 'Visível' : 'Oculta'}
              </span>
            </div>
            {!selectedComp.visible && (
              <button
                type="button"
                onClick={() => onToggleComponentVisible(selectedComp.id)}
                className="px-2 py-1 rounded text-[11px] font-medium bg-sky-500/20 text-sky-300 border border-sky-500/40 whitespace-nowrap"
              >
                Mostrar parte
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onSelectComponentBlocks(selectedComp.id)}
              className="px-2 py-1 rounded text-[11px] bg-[#1b202b] hover:bg-[#262d3d] border border-[#2b3344] text-slate-200"
            >
              Selecionar Blocos
            </button>
            <button
              type="button"
              onClick={() => onMirrorComponentGeometry(selectedComp.id)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] bg-[#1b202b] hover:bg-[#262d3d] border border-[#2b3344] text-slate-200"
            >
              <SplitSquareHorizontal className="w-3 h-3" />
              <span>Espelhar Lado</span>
            </button>
            <button
              type="button"
              onClick={() => onDuplicateComponentGeometry(selectedComp.id)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] bg-[#1b202b] hover:bg-[#262d3d] border border-[#2b3344] text-slate-200"
            >
              <Copy className="w-3 h-3" />
              <span>Duplicar Parte</span>
            </button>
            <button
              type="button"
              data-testid="btn-part-starter-block"
              onClick={() => onInsertStarterBlock(selectedComp.id)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] bg-[#1b202b] hover:bg-[#262d3d] border border-[#2b3344] text-slate-200"
            >
              <Box className="w-3 h-3 text-amber-400" />
              <span>Bloco Base</span>
            </button>

            {selectedBlockIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => onAssignSelectedToComponent(selectedComp.id)}
                  className="px-2 py-1 rounded text-[11px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-300"
                >
                  Associar Seleção
                </button>
                <button
                  type="button"
                  onClick={() => onReplaceComponentFromSelection(selectedComp.id)}
                  className="px-2 py-1 rounded text-[11px] bg-sky-500/15 hover:bg-sky-500/25 text-sky-300"
                >
                  Substituir Parte
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onClearComponentGeometry(selectedComp.id)}
              className="col-span-2 px-2 py-1 rounded text-[11px] bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/20"
            >
              Limpar Geometria da Parte
            </button>
          </div>

          {/* Anatomical Sub-Groups under Active Part */}
          <div className="flex flex-col gap-1.5 pt-2 border-t border-[#1e2431]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-300 flex items-center gap-1">
                <Link2 className="w-3 h-3 text-teal-400" />
                <span>Subgrupos Anatômicos ({activePartSubGroups.length})</span>
              </span>
            </div>

            <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
              {activePartSubGroups.map((grp) => {
                const isActiveGrp = activeGroupId === grp.id;
                const isPrimary = grp.id === selectedComp.groupId;
                const grpCount = bindingDiagnostics.boundCountByGroup.get(grp.id) ?? 0;
                return (
                  <div
                    key={grp.id}
                    data-testid={`anatomical-subgroup-${grp.id}`}
                    className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded text-[11px] border ${
                      isActiveGrp
                        ? 'bg-teal-500/15 border-teal-500/45 text-teal-200'
                        : 'bg-[#161a23] border-[#252c3b] text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSetActiveGroupId(grp.id)}
                      title="Ativar subgrupo para novos blocos"
                      className="flex-1 min-w-0 text-left truncate font-medium"
                    >
                      {grp.name}
                    </button>
                    <span className="font-mono-tabular text-[10px] text-slate-400 shrink-0">
                      {grpCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleGroupVisible(grp.id)}
                      aria-label={grp.visible ? `Ocultar ${grp.name}` : `Mostrar ${grp.name}`}
                      className="p-0.5 text-slate-400 hover:text-slate-100"
                    >
                      {grp.visible ? (
                        <Eye className="w-3 h-3" />
                      ) : (
                        <EyeOff className="w-3 h-3 text-slate-600" />
                      )}
                    </button>
                    {!isPrimary && (
                      <button
                        type="button"
                        onClick={() => onBindGroupToComponent(grp.id, null)}
                        title="Desvincular subgrupo desta articulação"
                        className="p-0.5 text-slate-400 hover:text-rose-300"
                      >
                        <Unlink2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <input
                type="text"
                value={newSubGroupName}
                onChange={(e) => setNewSubGroupName(e.target.value)}
                placeholder="Ex: Ombro, Armadura, Mão..."
                data-testid="new-anatomical-subgroup-input"
                className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1 text-[11px] text-slate-100 focus:border-teal-500 focus:outline-none"
              />
              <button
                type="button"
                data-testid="btn-add-anatomical-subgroup"
                onClick={() => {
                  onCreateAnatomicalSubGroup(
                    selectedComp.id,
                    newSubGroupName || undefined,
                  );
                  setNewSubGroupName('');
                }}
                title="Criar subgrupo anatômico vinculado a esta parte"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 border border-teal-500/40 whitespace-nowrap"
              >
                <FolderPlus className="w-3 h-3" />
                <span>Subgrupo</span>
              </button>
            </div>
          </div>

          {/* Flexible Block Binding Controls for Current Selection */}
          {selectedBlockIds.length > 0 && primarySelectedBinding && (
            <div
              data-testid="selection-binding-controls"
              className="flex flex-col gap-1.5 pt-2 border-t border-[#1e2431] bg-[#141821] rounded p-2 border border-[#232a38]"
            >
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="font-semibold text-slate-200">
                  Vínculo da Seleção ({selectedBlockIds.length})
                </span>
                <span className="text-[10px] text-teal-300 truncate max-w-[140px]">
                  {primarySelectedBinding.primaryComponentId
                    ? (() => {
                        const c = byId.get(primarySelectedBinding.primaryComponentId);
                        return c ? getComponentDisplayName(c) : primarySelectedBinding.primaryComponentId;
                      })()
                    : 'Sem vínculo (estático)'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  data-testid="btn-bind-selection-to-active"
                  onClick={() => onBindSelectedBlocksToComponent(selectedComp.id)}
                  className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10px] font-medium bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 border border-teal-500/40 truncate"
                >
                  <Link2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">Vincular à Junta</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-unbind-selection"
                  onClick={() => onBindSelectedBlocksToComponent(null)}
                  className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10px] font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35"
                >
                  <Unlink2 className="w-3 h-3 shrink-0" />
                  <span>Desvincular</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-inherit-group-binding"
                  onClick={() => onBindSelectedBlocksToComponent('inherit')}
                  className="px-1.5 py-1 rounded text-[10px] bg-[#1b202b] hover:bg-[#262d3d] border border-[#2b3344] text-slate-300"
                >
                  Herdar do Grupo
                </button>
                <button
                  type="button"
                  data-testid="btn-split-selection-subgroup"
                  onClick={() => {
                    onSplitSelectedBlocksToSubGroup(
                      selectedComp.id,
                      newSubGroupName || undefined,
                    );
                    setNewSubGroupName('');
                  }}
                  className="px-1.5 py-1 rounded text-[10px] bg-[#1b202b] hover:bg-[#262d3d] border border-[#2b3344] text-slate-200"
                >
                  Separar p/ Subgrupo
                </button>
              </div>

              {groups.length > 0 && (
                <div className="flex items-center gap-1">
                  <select
                    aria-label="Transferir seleção para grupo"
                    data-testid="select-transfer-group"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        onTransferSelectedBlocksToGroup(e.target.value);
                      }
                    }}
                    className="w-full bg-[#11141a] border border-[#2a3140] rounded px-1.5 py-1 text-[10px] text-slate-200"
                  >
                    <option value="">Transferir seleção para grupo...</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-col gap-1 pt-1 border-t border-[#1e2431]">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Junta Secundária (peso)</span>
                  {primarySelectedBinding.secondaryComponentId && (
                    <span className="font-mono-tabular text-pink-300">
                      {Math.round(primarySelectedBinding.secondaryWeight * 100)}%
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <select
                    aria-label="Junta secundária opcional"
                    data-testid="select-secondary-joint"
                    value={primarySelectedBinding.secondaryComponentId ?? ''}
                    onChange={(e) =>
                      onSetSelectedBlocksSecondaryBinding(
                        e.target.value || null,
                        primarySelectedBinding.secondaryWeight || 0.35,
                      )
                    }
                    className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-1.5 py-1 text-[10px] text-slate-200"
                  >
                    <option value="">Nenhuma (vínculo único)</option>
                    {components
                      .filter((c) => c.id !== primarySelectedBinding.primaryComponentId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {getComponentDisplayName(c)}
                        </option>
                      ))}
                  </select>
                  {primarySelectedBinding.secondaryComponentId && (
                    <input
                      type="range"
                      min={0.05}
                      max={0.95}
                      step={0.05}
                      value={primarySelectedBinding.secondaryWeight}
                      aria-label="Peso da junta secundária"
                      onChange={(e) =>
                        onSetSelectedBlocksSecondaryBinding(
                          primarySelectedBinding.secondaryComponentId,
                          Number(e.target.value),
                        )
                      }
                      className="w-16 accent-pink-400 cursor-pointer"
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Visual Joint Test (Simple, Non-Technical) */}
      {selectedComp && (
        <section className="flex flex-col gap-1.5 pt-2.5 border-t border-[#222836]">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                onWorkspaceModeChange(
                  workspaceMode === 'rig_test' ? 'sculpt' : 'rig_test',
                )
              }
              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                workspaceMode === 'rig_test' ? 'text-amber-300' : 'text-slate-300 hover:text-amber-300'
              }`}
            >
              <Play className="w-3 h-3" />
              <span>Testar Articulações</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onResetJointPose(selectedComp.id)}
                className="text-[10px] text-slate-400 hover:text-slate-200"
              >
                Zerar parte
              </button>
              <button
                type="button"
                onClick={onResetAllPoses}
                className="inline-flex items-center gap-0.5 text-[10px] text-amber-400 hover:underline"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Restaurar Pose</span>
              </button>
            </div>
          </div>

          {(['x', 'y', 'z'] as const).map((axis) => {
            const enabled = selectedComp.enabledAxes[axis];
            const lim = selectedComp.rotationLimits[axis];
            const val = selectedPose[axis];
            return (
              <div key={axis} className="flex items-center gap-2 text-xs">
                <span className="w-12 text-[11px] text-slate-400 shrink-0">
                  {AXIS_FRIENDLY_LABELS[axis]}
                </span>
                <input
                  type="range"
                  min={Math.min(lim.min, lim.max)}
                  max={Math.max(lim.min, lim.max)}
                  step={1}
                  disabled={!enabled}
                  value={val}
                  aria-label={`${AXIS_FRIENDLY_LABELS[axis]} (${axis.toUpperCase()})`}
                  data-testid={`pose-slider-${axis}`}
                  onChange={(e) => {
                    if (workspaceMode !== 'rig_test' && workspaceMode !== 'assembly') {
                      onWorkspaceModeChange('rig_test');
                    }
                    onSetPoseRotation(
                      selectedComp.id,
                      axis,
                      Number(e.target.value),
                    );
                  }}
                  className="flex-1 accent-amber-500 cursor-pointer disabled:opacity-35"
                />
                <span className="w-9 text-right font-mono-tabular text-[11px] text-slate-200">
                  {Math.round(val)}°
                </span>
              </div>
            );
          })}

          {/* Quick Pivot Adjustment directly in Articulation Test */}
          <div className="flex flex-col gap-1 pt-1.5 border-t border-[#1e2431]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-400">
                Pivô da Articulação (u)
              </span>
              <button
                type="button"
                data-testid="btn-quick-autocenter-pivot"
                onClick={() => onAutoCenterPivot(selectedComp.id)}
                className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:underline"
              >
                <Crosshair className="w-2.5 h-2.5" />
                <span>Centralizar</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['x', 'y', 'z'] as const).map((axis) => (
                <label
                  key={axis}
                  className="flex items-center gap-1 bg-[#181c26] border border-[#262d3d] rounded px-1.5 py-0.5"
                >
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    {axis}
                  </span>
                  <input
                    type="number"
                    step={0.5}
                    value={selectedComp.pivot[axis]}
                    aria-label={`Pivô rápido ${axis.toUpperCase()}`}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        onUpdatePivot(selectedComp.id, {
                          ...selectedComp.pivot,
                          [axis]: val,
                        });
                      }
                    }}
                    className="w-full min-w-0 bg-transparent text-[11px] font-mono-tabular text-slate-100 text-right focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>

          {isHumanoidLayout && (
            <div className="flex flex-wrap gap-1 pt-1">
              {(
                [
                  { id: 'hum_right_forearm', label: 'Cotovelo D' },
                  { id: 'hum_left_forearm', label: 'Cotovelo E' },
                  { id: 'hum_right_lower_leg', label: 'Joelho D' },
                  { id: 'hum_left_lower_leg', label: 'Joelho E' },
                  { id: 'hum_head', label: 'Cabeça' },
                ] as const
              )
                .filter((q) => byId.has(q.id))
                .map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      if (workspaceMode !== 'rig_test') {
                        onWorkspaceModeChange('rig_test');
                      }
                      onSelectComponent(q.id);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] border ${
                      selectedComp.id === q.id
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                        : 'bg-[#171b24] text-slate-300 hover:bg-[#1f2533] border-[#262d3d]'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
            </div>
          )}
        </section>
      )}

      {/* Controles Avançados (Collapsed by Default) */}
      <section className="pt-2.5 border-t border-[#222836] flex flex-col gap-2">
        <button
          type="button"
          data-testid="btn-toggle-advanced-rig"
          aria-expanded={showAdvancedRig}
          onClick={() => setShowAdvancedRig((v) => !v)}
          className="flex items-center justify-between w-full px-2 py-1.5 rounded bg-[#181c26] hover:bg-[#1f2533] border border-[#262d3d] text-xs font-medium text-slate-300"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-slate-400" />
            <span>Controles Avançados</span>
          </span>
          {showAdvancedRig ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {showAdvancedRig && (
          <div className="flex flex-col gap-3 pt-1">
            {/* Full Technical Hierarchy */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                  <GitBranch className="w-3 h-3 text-amber-400" />
                  <span>Hierarquia Técnica ({components.length})</span>
                </span>
              </div>

              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="Nova articulação ou parte..."
                  data-testid="new-component-name-input"
                  className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="btn-add-component"
                  onClick={() => {
                    onAddChildComponent(
                      selectedComponentId,
                      newCompName || undefined,
                      'part',
                    );
                    setNewCompName('');
                  }}
                  title="Adicionar componente filho do selecionado"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Filho</span>
                </button>
              </div>

              <div className="max-h-44 overflow-y-auto flex flex-col gap-0.5 border border-[#232938] bg-[#101319] rounded p-1">
                {orderedTree.map(({ comp, depth }) => {
                  const isSelected = comp.id === selectedComponentId;
                  const isEditing = editingCompId === comp.id;
                  return (
                    <div
                      key={comp.id}
                      data-testid={`entity-node-${comp.name}`}
                      style={{ paddingLeft: `${Math.min(depth, 6) * 10 + 4}px` }}
                      className={`flex items-center justify-between gap-1 pr-1 py-0.5 rounded text-[11px] ${
                        isSelected
                          ? 'bg-amber-500/18 text-amber-200 border border-amber-500/40'
                          : 'text-slate-300 hover:bg-[#1a1f2b] border border-transparent'
                      }`}
                    >
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingCompName}
                          onChange={(e) => setEditingCompName(e.target.value)}
                          onBlur={() => {
                            onRenameComponent(comp.id, editingCompName);
                            setEditingCompId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onRenameComponent(comp.id, editingCompName);
                              setEditingCompId(null);
                            }
                          }}
                          className="flex-1 min-w-0 bg-[#11141a] border border-amber-500 rounded px-1 py-0.5 text-xs text-slate-100"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectComponent(comp.id)}
                          onDoubleClick={() => {
                            setEditingCompId(comp.id);
                            setEditingCompName(comp.name);
                          }}
                          className="flex-1 min-w-0 text-left truncate"
                        >
                          {comp.name}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleComponentLocked(comp.id)}
                        aria-label={
                          comp.locked ? `Desbloquear ${comp.name}` : `Bloquear ${comp.name}`
                        }
                        className={`p-0.5 rounded ${
                          comp.locked
                            ? 'text-amber-400'
                            : 'text-slate-500 hover:text-slate-200'
                        }`}
                      >
                        {comp.locked ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {selectedComp && (
              <>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1e2431]">
                  <span className="text-[11px] font-medium text-slate-300 truncate">
                    {selectedComp.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReorderComponent(selectedComp.id, -1)}
                      title="Mover para cima"
                      className="p-1 rounded bg-[#1b202b] hover:bg-[#262d3d] text-slate-300"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderComponent(selectedComp.id, 1)}
                      title="Mover para baixo"
                      className="p-1 rounded bg-[#1b202b] hover:bg-[#262d3d] text-slate-300"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveComponent(selectedComp.id)}
                      title="Remover componente"
                      className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="comp-rename-input"
                      className="text-[10px] text-slate-400"
                    >
                      Identificador Técnico
                    </label>
                    <input
                      id="comp-rename-input"
                      type="text"
                      value={selectedComp.name}
                      onChange={(e) => onRenameComponent(selectedComp.id, e.target.value)}
                      className="bg-[#1a1f29] border border-[#2a3242] rounded px-1.5 py-1 text-xs text-slate-100"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="comp-parent-select"
                      className="text-[10px] text-slate-400"
                    >
                      Articulação Pai
                    </label>
                    <select
                      id="comp-parent-select"
                      value={selectedComp.parentId ?? ''}
                      onChange={(e) =>
                        onReparentComponent(selectedComp.id, e.target.value || null)
                      }
                      className="bg-[#1a1f29] border border-[#2a3242] rounded px-1.5 py-1 text-xs text-slate-100"
                    >
                      <option value="">Raiz (Nenhum)</option>
                      {components
                        .filter((c) => c.id !== selectedComp.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Pivot & Orientation & Assembly Offset */}
                <div className="flex flex-col gap-1.5 pt-1.5 border-t border-[#1e2431]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">
                      Pivô da Articulação (u)
                    </span>
                    <button
                      type="button"
                      data-testid="btn-autocenter-pivot"
                      onClick={() => onAutoCenterPivot(selectedComp.id)}
                      className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:underline"
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>Centralizar</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label
                        key={axis}
                        className="flex items-center gap-1 bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
                      >
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={0.5}
                          value={selectedComp.pivot[axis]}
                          data-testid={`joint-pivot-input-${axis}`}
                          aria-label={`Pivô da junta ${axis.toUpperCase()}`}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              onUpdatePivot(selectedComp.id, {
                                ...selectedComp.pivot,
                                [axis]: val,
                              });
                            }
                          }}
                          className="w-full min-w-0 bg-transparent text-xs font-mono-tabular text-slate-100 text-right focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>

                  <span className="text-[10px] text-slate-400">
                    Orientação Base (°)
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label
                        key={axis}
                        className="flex items-center gap-1 bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
                      >
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={5}
                          value={selectedComp.orientation[axis]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              onUpdateOrientation(selectedComp.id, {
                                ...selectedComp.orientation,
                                [axis]: val,
                              });
                            }
                          }}
                          className="w-full min-w-0 bg-transparent text-xs font-mono-tabular text-slate-100 text-right focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>

                  <span className="text-[10px] text-slate-400">
                    Deslocamento de Montagem (u)
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label
                        key={axis}
                        className="flex items-center gap-1 bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
                      >
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={0.5}
                          value={selectedComp.localOffset[axis]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              onUpdateOffset(selectedComp.id, {
                                ...selectedComp.localOffset,
                                [axis]: val,
                              });
                            }
                          }}
                          className="w-full min-w-0 bg-transparent text-xs font-mono-tabular text-slate-100 text-right focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Joint Axes & Limits */}
                <div className="flex flex-col gap-1.5 pt-1.5 border-t border-[#1e2431]">
                  <span className="text-[11px] font-medium text-slate-400">
                    Eixos e Limites de Rotação (°)
                  </span>
                  {(['x', 'y', 'z'] as const).map((axis) => {
                    const enabled = selectedComp.enabledAxes[axis];
                    const lim = selectedComp.rotationLimits[axis];
                    return (
                      <div
                        key={axis}
                        className="flex items-center justify-between gap-1.5 bg-[#1a1f29] border border-[#283040] rounded px-2 py-1"
                      >
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) =>
                              onUpdateAxes(selectedComp.id, {
                                ...selectedComp.enabledAxes,
                                [axis]: e.target.checked,
                              })
                            }
                            className="accent-amber-500"
                          />
                          <span className="uppercase">{axis}</span>
                        </label>
                        <div className="flex items-center gap-1 font-mono-tabular text-[11px]">
                          <input
                            type="number"
                            min={-180}
                            max={180}
                            step={5}
                            disabled={!enabled}
                            value={lim.min}
                            aria-label={`Limite mínimo ${axis.toUpperCase()}`}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isFinite(val)) {
                                onUpdateLimits(selectedComp.id, {
                                  ...selectedComp.rotationLimits,
                                  [axis]: { ...lim, min: val },
                                });
                              }
                            }}
                            className="w-12 bg-[#11141a] border border-[#2a3242] rounded px-1 py-0.5 text-right text-slate-200 disabled:opacity-40"
                          />
                          <span className="text-slate-500">a</span>
                          <input
                            type="number"
                            min={-180}
                            max={180}
                            step={5}
                            disabled={!enabled}
                            value={lim.max}
                            aria-label={`Limite máximo ${axis.toUpperCase()}`}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isFinite(val)) {
                                onUpdateLimits(selectedComp.id, {
                                  ...selectedComp.rotationLimits,
                                  [axis]: { ...lim, max: val },
                                });
                              }
                            }}
                            className="w-12 bg-[#11141a] border border-[#2a3242] rounded px-1 py-0.5 text-right text-slate-200 disabled:opacity-40"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Connection Points (Anchors) */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[#1e2431]">
              <h4 className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Anchor className="w-3.5 h-3.5 text-sky-400" />
                <span>Pontos de Conexão ({anchors.length})</span>
              </h4>

              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newAnchorLabel}
                  onChange={(e) => setNewAnchorLabel(e.target.value)}
                  placeholder="Nome do ponto..."
                  className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1 text-xs text-slate-100"
                />
                <select
                  aria-label="Tipo do ponto de conexão"
                  value={newAnchorKind}
                  onChange={(e) => setNewAnchorKind(e.target.value as AnchorKind)}
                  className="bg-[#1a1f29] border border-[#2a3242] rounded px-1.5 py-1 text-[11px] text-slate-100"
                >
                  {ANCHOR_KINDS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label.split(' ')[0]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="btn-add-anchor"
                  onClick={() => {
                    onAddAnchor({
                      label: newAnchorLabel || undefined,
                      kind: newAnchorKind,
                      parentComponentId: selectedComponentId,
                    });
                    setNewAnchorLabel('');
                  }}
                  className="px-2 py-1 rounded text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40"
                >
                  +
                </button>
              </div>

              <div className="flex flex-col gap-1 max-h-36 overflow-y-auto">
                {anchors.map((anc) => {
                  const active = anc.id === selectedAnchorId;
                  return (
                    <div
                      key={anc.id}
                      className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-xs border ${
                        active
                          ? 'bg-sky-500/15 border-sky-500/50 text-sky-200'
                          : 'bg-[#171b24] border-[#252c3b] text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectAnchor(anc.id)}
                        className="flex-1 min-w-0 text-left truncate"
                      >
                        <span className="font-medium">{anc.label}</span>{' '}
                        <span className="text-[10px] text-slate-400">({anc.kind})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnchor(anc.id)}
                        aria-label={`Remover ${anc.label}`}
                        className="p-0.5 text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {selectedAnchor && (
                <div className="bg-[#181c26] border border-[#2a3447] rounded p-2 flex flex-col gap-1.5">
                  <div className="grid grid-cols-2 gap-1">
                    <input
                      type="text"
                      value={selectedAnchor.label}
                      aria-label="Rótulo da conexão"
                      onChange={(e) =>
                        onUpdateAnchor(selectedAnchor.id, { label: e.target.value })
                      }
                      className="bg-[#11141a] border border-[#283040] rounded px-1.5 py-1 text-xs text-slate-100"
                    />
                    <select
                      value={selectedAnchor.parentComponentId ?? ''}
                      aria-label="Componente pai da conexão"
                      onChange={(e) =>
                        onUpdateAnchor(selectedAnchor.id, {
                          parentComponentId: e.target.value || null,
                        })
                      }
                      className="bg-[#11141a] border border-[#283040] rounded px-1.5 py-1 text-xs text-slate-100"
                    >
                      <option value="">Raiz do Modelo</option>
                      {components.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <label
                        key={axis}
                        className="flex items-center gap-1 bg-[#11141a] border border-[#283040] rounded px-1.5 py-0.5"
                      >
                        <span className="text-[10px] uppercase text-slate-400">
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={0.5}
                          value={selectedAnchor.position[axis]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              onUpdateAnchor(selectedAnchor.id, {
                                position: {
                                  ...selectedAnchor.position,
                                  [axis]: val,
                                },
                              });
                            }
                          }}
                          className="w-full min-w-0 bg-transparent text-xs font-mono-tabular text-slate-100 text-right focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
