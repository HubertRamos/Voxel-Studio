import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Box,
  BoxSelect,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Dices,
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  Grid,
  Link2,
  Lock,
  Maximize2,
  Move,
  Play,
  RotateCcw,
  RotateCw,
  Scaling,
  Shapes,
  Unlock,
  X,
} from 'lucide-react';
import type {
  BlockSize,
  CameraPreset,
  CameraProjectionMode,
  FaceCellSelectionKey,
  MfsMaterial,
  RandomBrushHitContext,
  RandomBrushPlan,
  ToolId,
  TransformPivotMode,
  TransformSnapSettings,
  TransformSpace,
  TransformToolMode,
  Vector3Tuple,
  VoxelBlock,
  WorkspaceMode,
} from '../types/voxel';
import {
  VoxelViewportEngine,
  type BlockGizmoPreview,
  type GizmoMode,
  type MarqueeRect,
  type ViewportHitInfo,
} from '../viewport/VoxelViewportEngine';
import type { BlockMap, FaceSnapMode } from '../voxel/voxelStore';

interface ViewportAreaProps {
  engineRef: React.MutableRefObject<VoxelViewportEngine | null>;
  initialBlocks: BlockMap;
  initialMaterials: MfsMaterial[];
  initialHiddenGroups: Set<string>;
  initialHiddenLayers: Set<string>;
  initialTool: ToolId;
  initialColor: string;
  initialBuildSize: BlockSize;
  initialSnapMode: FaceSnapMode;
  initialSymmetryX: boolean;
  initialProjectionMode: CameraProjectionMode;
  initialFov: number;
  initialPivot: Vector3Tuple;
  initialShowPivot: boolean;
  projectionMode: CameraProjectionMode;
  fov: number;
  showPivot: boolean;
  hasEntityRig: boolean;
  activeComponentLabel?: string | null;
  activeTool?: ToolId;
  onSelectTool?: (tool: ToolId) => void;
  workspaceMode: WorkspaceMode;
  gizmoMode: GizmoMode;
  showSkeletonGuide: boolean;
  showGeometry: boolean;
  showJoints: boolean;
  showGuides: boolean;
  showConnectionPoints: boolean;
  showBindingLinks: boolean;
  unboundBlockCount?: number;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
  onGizmoModeChange: (mode: GizmoMode) => void;
  onToggleShowSkeletonGuide: () => void;
  onToggleShowGeometry: () => void;
  onToggleShowJoints: () => void;
  onToggleShowGuides: () => void;
  onToggleShowConnectionPoints: () => void;
  onToggleShowBindingLinks: () => void;
  onFocusUnboundBlocks?: () => void;
  onResetAllPoses: () => void;
  onToggleProjectionMode: () => void;
  onFovChange: (fov: number) => void;
  onToggleShowPivot: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onFrameModel: () => void;
  onViewportAction: (
    tool: ToolId,
    hit: ViewportHitInfo,
    modifiers: { shiftKey: boolean; altKey: boolean },
  ) => void;
  onHoverChange: (hit: ViewportHitInfo | null) => void;
  onCellStrokeStep?: (
    subTool: 'brush' | 'eraser' | 'select_cell',
    cells: FaceCellSelectionKey[],
    modifiers: { shiftKey: boolean },
  ) => void;
  onCellStrokeEnd?: (
    subTool: 'brush' | 'eraser' | 'select_cell',
    cells: FaceCellSelectionKey[],
    modifiers: { shiftKey: boolean },
  ) => void;
  onSelectComponent: (componentId: string | null) => void;
  onSelectAnchor: (anchorId: string | null) => void;
  onUpdateComponentPivot: (componentId: string, pivot: Vector3Tuple) => void;
  onUpdateComponentOrientation: (componentId: string, orientation: Vector3Tuple) => void;
  onUpdateComponentOffset: (componentId: string, offset: Vector3Tuple) => void;
  onUpdateJointPose: (componentId: string, poseDeg: Vector3Tuple) => void;
  onUpdateAnchorTransform: (
    anchorId: string,
    position: Vector3Tuple,
    rotation?: Vector3Tuple,
  ) => void;
  blockGizmoMode: TransformToolMode;
  onBlockGizmoModeChange: (mode: TransformToolMode) => void;
  transformSpace: TransformSpace;
  onTransformSpaceChange: (space: TransformSpace) => void;
  pivotMode: TransformPivotMode;
  onPivotModeChange: (mode: TransformPivotMode) => void;
  proportionLock: boolean;
  onToggleProportionLock: () => void;
  snapSettings: TransformSnapSettings;
  onSnapSettingsChange: (next: TransformSnapSettings) => void;
  marqueeMode: boolean;
  onToggleMarqueeMode: () => void;
  selectedCount: number;
  gizmoDragPreview: BlockGizmoPreview | null;
  onBlockGizmoPreview: (preview: BlockGizmoPreview | null) => void;
  onCommitBlockTransforms: (updatedBlocks: VoxelBlock[]) => void;
  onMarqueeSelect: (blockIds: string[], additive: boolean) => void;
  onClearBlockSelection: () => void;
  onSetCursor3d: (pos: Vector3Tuple) => void;
  onRandomBrushStrokeStart?: (
    hit: RandomBrushHitContext,
    modifiers: { shiftKey: boolean; altKey: boolean },
  ) => void;
  onRandomBrushStrokeStep?: (
    hit: RandomBrushHitContext,
    modifiers: { shiftKey: boolean; altKey: boolean },
  ) => void;
  onRandomBrushStrokeEnd?: () => void;
  onRandomBrushHoverContext?: (hit: RandomBrushHitContext | null) => void;
  hasStagedRandomBrush?: boolean;
  randomBrushPreviewPlan?: RandomBrushPlan | null;
  onConfirmStagedRandomBrush?: () => void;
  onCancelStagedRandomBrush?: () => void;
  tutorialHighlightId?: string | null;
  tutorialSecondaryIds?: string[];
  tutorialOverlay?: React.ReactNode;
}

export const ViewportArea: React.FC<ViewportAreaProps> = ({
  engineRef,
  initialBlocks,
  initialMaterials,
  initialHiddenGroups,
  initialHiddenLayers,
  initialTool,
  initialColor,
  initialBuildSize,
  initialSnapMode,
  initialSymmetryX,
  initialProjectionMode,
  initialFov,
  initialPivot,
  initialShowPivot,
  projectionMode,
  fov,
  showPivot,
  hasEntityRig,
  activeComponentLabel,
  activeTool,
  onSelectTool,
  workspaceMode,
  gizmoMode,
  showSkeletonGuide,
  showGeometry,
  showJoints,
  showGuides,
  showConnectionPoints,
  showBindingLinks,
  unboundBlockCount = 0,
  onWorkspaceModeChange,
  onGizmoModeChange,
  onToggleShowSkeletonGuide,
  onToggleShowGeometry,
  onToggleShowJoints,
  onToggleShowGuides,
  onToggleShowConnectionPoints,
  onToggleShowBindingLinks,
  onFocusUnboundBlocks,
  onResetAllPoses,
  onToggleProjectionMode,
  onFovChange,
  onToggleShowPivot,
  onCameraPreset,
  onFrameModel,
  onViewportAction,
  onHoverChange,
  onCellStrokeStep,
  onCellStrokeEnd,
  onSelectComponent,
  onSelectAnchor,
  onUpdateComponentPivot,
  onUpdateComponentOrientation,
  onUpdateComponentOffset,
  onUpdateJointPose,
  onUpdateAnchorTransform,
  blockGizmoMode,
  onBlockGizmoModeChange,
  transformSpace,
  onTransformSpaceChange,
  pivotMode,
  onPivotModeChange,
  proportionLock,
  onToggleProportionLock,
  snapSettings,
  onSnapSettingsChange,
  marqueeMode,
  onToggleMarqueeMode,
  selectedCount,
  gizmoDragPreview,
  onBlockGizmoPreview,
  onCommitBlockTransforms,
  onMarqueeSelect,
  onClearBlockSelection,
  onSetCursor3d,
  onRandomBrushStrokeStart,
  onRandomBrushStrokeStep,
  onRandomBrushStrokeEnd,
  onRandomBrushHoverContext,
  hasStagedRandomBrush = false,
  randomBrushPreviewPlan = null,
  onConfirmStagedRandomBrush,
  onCancelStagedRandomBrush,
  tutorialHighlightId = null,
  tutorialSecondaryIds,
  tutorialOverlay,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [showAdvancedToolbar, setShowAdvancedToolbar] = useState(false);
  const [showSnapMenu, setShowSnapMenu] = useState(false);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);

  const callbacksRef = useRef({
    onViewportAction,
    onHoverChange,
    onCellStrokeStep,
    onCellStrokeEnd,
    onSelectComponent,
    onSelectAnchor,
    onUpdateComponentPivot,
    onUpdateComponentOrientation,
    onUpdateComponentOffset,
    onUpdateJointPose,
    onUpdateAnchorTransform,
    onBlockGizmoPreview,
    onCommitBlockTransforms,
    onMarqueeSelect,
    onClearBlockSelection,
    onSetCursor3d,
    onRandomBrushStrokeStart,
    onRandomBrushStrokeStep,
    onRandomBrushStrokeEnd,
    onRandomBrushHoverContext,
  });
  callbacksRef.current = {
    onViewportAction,
    onHoverChange,
    onCellStrokeStep,
    onCellStrokeEnd,
    onSelectComponent,
    onSelectAnchor,
    onUpdateComponentPivot,
    onUpdateComponentOrientation,
    onUpdateComponentOffset,
    onUpdateJointPose,
    onUpdateAnchorTransform,
    onBlockGizmoPreview,
    onCommitBlockTransforms,
    onMarqueeSelect,
    onClearBlockSelection,
    onSetCursor3d,
    onRandomBrushStrokeStart,
    onRandomBrushStrokeStep,
    onRandomBrushStrokeEnd,
    onRandomBrushHoverContext,
  };

  const initialRef = useRef({
    initialBlocks,
    initialMaterials,
    initialHiddenGroups,
    initialHiddenLayers,
    initialTool,
    initialColor,
    initialBuildSize,
    initialSnapMode,
    initialSymmetryX,
    initialProjectionMode,
    initialFov,
    initialPivot,
    initialShowPivot,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new VoxelViewportEngine(container, {
      onViewportAction: (tool, hit, modifiers) =>
        callbacksRef.current.onViewportAction(tool, hit, modifiers),
      onHoverChange: (hit) => callbacksRef.current.onHoverChange(hit),
      onCellStrokeStep: (subTool, cells, modifiers) =>
        callbacksRef.current.onCellStrokeStep?.(subTool, cells, modifiers),
      onCellStrokeEnd: (subTool, cells, modifiers) =>
        callbacksRef.current.onCellStrokeEnd?.(subTool, cells, modifiers),
      onContextLostChange: (lost) => setContextLost(lost),
      onSelectComponent: (id) => callbacksRef.current.onSelectComponent(id),
      onSelectAnchor: (id) => callbacksRef.current.onSelectAnchor(id),
      onUpdateComponentPivot: (id, p) =>
        callbacksRef.current.onUpdateComponentPivot(id, p),
      onUpdateComponentOrientation: (id, o) =>
        callbacksRef.current.onUpdateComponentOrientation(id, o),
      onUpdateComponentOffset: (id, off) =>
        callbacksRef.current.onUpdateComponentOffset(id, off),
      onUpdateJointPose: (id, pose) =>
        callbacksRef.current.onUpdateJointPose(id, pose),
      onUpdateAnchorTransform: (id, pos, rot) =>
        callbacksRef.current.onUpdateAnchorTransform(id, pos, rot),
      onCommitBlockTransforms: (blocks) =>
        callbacksRef.current.onCommitBlockTransforms(blocks),
      onBlockGizmoPreview: (preview) =>
        callbacksRef.current.onBlockGizmoPreview(preview),
      onMarqueeChange: (rect) => setMarqueeRect(rect),
      onMarqueeSelect: (ids, additive) =>
        callbacksRef.current.onMarqueeSelect(ids, additive),
      onClearBlockSelection: () =>
        callbacksRef.current.onClearBlockSelection(),
      onSetCursor3d: (pos) => callbacksRef.current.onSetCursor3d(pos),
      onRandomBrushStrokeStart: (hit, modifiers) =>
        callbacksRef.current.onRandomBrushStrokeStart?.(hit, modifiers),
      onRandomBrushStrokeStep: (hit, modifiers) =>
        callbacksRef.current.onRandomBrushStrokeStep?.(hit, modifiers),
      onRandomBrushStrokeEnd: () =>
        callbacksRef.current.onRandomBrushStrokeEnd?.(),
      onRandomBrushHoverContext: (hit) =>
        callbacksRef.current.onRandomBrushHoverContext?.(hit),
    });

    engine.syncSceneData({
      blocks: initialRef.current.initialBlocks,
      materials: initialRef.current.initialMaterials,
      hiddenGroups: initialRef.current.initialHiddenGroups,
      hiddenLayers: initialRef.current.initialHiddenLayers,
    });
    engine.setTool(initialRef.current.initialTool);
    engine.setActiveColor(initialRef.current.initialColor);
    engine.setBuildSize(initialRef.current.initialBuildSize);
    engine.setSnapMode(initialRef.current.initialSnapMode);
    engine.setSymmetryX(initialRef.current.initialSymmetryX);
    engine.setProjectionMode(initialRef.current.initialProjectionMode);
    engine.setFov(initialRef.current.initialFov);
    engine.setPivotMarker(
      initialRef.current.initialPivot,
      initialRef.current.initialShowPivot,
    );

    engineRef.current = engine;

    return () => {
      engineRef.current = null;
      engine.dispose();
    };
  }, [engineRef]);

  useEffect(() => {
    engineRef.current?.setTutorialHighlights(
      tutorialHighlightId ?? null,
      tutorialSecondaryIds ?? [],
    );
  }, [engineRef, tutorialHighlightId, tutorialSecondaryIds]);

  return (
    <main className="flex-1 min-w-0 min-h-0 relative bg-[#11141a] overflow-hidden">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        data-testid="voxel-viewport-container"
        className={`w-full h-full ${
          activeTool === 'random_brush' ? 'cursor-cell' : 'cursor-crosshair'
        }`}
      />

      {/* Camera & Projection Toolbar (top-left, solid surface, zero backdrop-blur) */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 bg-[#161a22]/95 border border-[#2a3140] rounded px-2.5 py-1.5 select-none">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 pr-0.5">
          <Camera className="w-3.5 h-3.5 text-amber-400" />
        </span>

        <div className="flex items-center gap-1">
          {(
            [
              { id: 'iso', label: 'Iso' },
              { id: 'front', label: 'Frente' },
              { id: 'right', label: 'Lado' },
              { id: 'top', label: 'Topo' },
            ] as const
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`cam-preset-${preset.id}`}
              onClick={() => onCameraPreset(preset.id)}
              className="px-2 py-1 rounded text-xs font-medium text-slate-200 bg-[#1e2430] hover:bg-[#2a3142] border border-[#2e3647] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="cam-frame-btn"
          onClick={onFrameModel}
          title="Enquadrar modelo na câmera (F)"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-slate-200 bg-[#1e2430] hover:bg-[#2a3142] border border-[#2e3647] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <Maximize2 className="w-3 h-3 text-amber-400" />
          <span>Enquadrar</span>
        </button>

        <div className="w-px h-4 bg-[#2a3140]" aria-hidden="true" />

        <button
          type="button"
          data-testid="cam-projection-toggle"
          onClick={onToggleProjectionMode}
          aria-pressed={projectionMode === 'orthographic'}
          title="Alternar entre projeção Perspectiva e Ortográfica"
          className={`px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
            projectionMode === 'orthographic'
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : 'bg-[#1e2430] text-slate-200 hover:bg-[#2a3142] border-[#2e3647]'
          }`}
        >
          {projectionMode === 'orthographic' ? 'Ortográfica' : 'Perspectiva'}
        </button>

        {projectionMode === 'perspective' && (
          <label
            htmlFor="camera-fov-slider"
            className="flex items-center gap-1.5 text-xs text-slate-300"
          >
            <input
              id="camera-fov-slider"
              type="range"
              min={25}
              max={85}
              step={1}
              value={fov}
              aria-label="Campo de visão (FOV)"
              onChange={(e) => onFovChange(Number(e.target.value))}
              className="w-16 accent-amber-500 cursor-pointer"
            />
            <span className="font-mono-tabular text-xs text-slate-200 w-7 text-right">
              {fov}°
            </span>
          </label>
        )}

        <div className="w-px h-4 bg-[#2a3140]" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleShowPivot}
          aria-pressed={showPivot}
          data-testid="toggle-pivot-btn"
          title="Exibir ou ocultar o marcador de pivô 3D do ativo"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
            showPivot
              ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
              : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Pivô</span>
        </button>
      </div>

      {/* Entity Studio / Character Parts Mode Bar (top-left second row when entity active) */}
      {hasEntityRig && (
        <div
          data-testid="entity-workspace-bar"
          className="absolute top-14 left-3 z-10 flex flex-wrap items-center gap-1.5 bg-[#161a22]/95 border border-[#2a3140] rounded px-2 py-1 select-none"
        >
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'sculpt', label: 'Modelar', icon: <Box className="w-3 h-3" /> },
                { id: 'rig_test', label: 'Testar Articulações', icon: <Play className="w-3 h-3" /> },
              ] as const
            ).map((m) => {
              const active = workspaceMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`workspace-mode-${m.id}`}
                  onClick={() => onWorkspaceModeChange(m.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {activeComponentLabel && (
            <>
              <div className="w-px h-4 bg-[#2a3140]" aria-hidden="true" />
              <span
                data-testid="viewport-active-part"
                className="text-[11px] text-slate-300 px-1 whitespace-nowrap"
              >
                Parte ativa:{' '}
                <strong className="text-amber-300 font-semibold">
                  {activeComponentLabel}
                </strong>
              </span>
            </>
          )}

          {workspaceMode === 'sculpt' && onSelectTool && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="btn-viewport-select-part"
                onClick={() => onSelectTool('select')}
                aria-pressed={activeTool === 'select'}
                title="Clique diretamente em qualquer parte do esqueleto para selecioná-la (S)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                  activeTool === 'select'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                    : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
                }`}
              >
                <BoxSelect className="w-3 h-3" />
                <span>Selecionar Parte (S)</span>
              </button>
              <button
                type="button"
                data-testid="btn-viewport-build-part"
                onClick={() => onSelectTool('build')}
                aria-pressed={activeTool === 'build'}
                title="Adicionar blocos voxel sobre a parte ativa selecionada (B)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                  activeTool === 'build'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
                }`}
              >
                <Box className="w-3 h-3" />
                <span>Construir (B)</span>
              </button>
            </div>
          )}

          {(workspaceMode === 'assembly' || workspaceMode === 'rig_test') && (
            <button
              type="button"
              data-testid="btn-reset-pose"
              onClick={onResetAllPoses}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#1e2430] hover:bg-[#2a3142] text-amber-300 border border-[#3a4256]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restaurar Pose</span>
            </button>
          )}

          <div className="w-px h-4 bg-[#2a3140]" aria-hidden="true" />

          <button
            type="button"
            data-testid="btn-toggle-skeleton-guide"
            onClick={onToggleShowSkeletonGuide}
            aria-pressed={showSkeletonGuide}
            title="Exibir ou ocultar o esqueleto-guia mantendo os voxels do personagem visíveis"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
              showSkeletonGuide
                ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                : 'bg-[#1e2430] text-slate-400 hover:text-slate-200 border-[#2e3647]'
            }`}
          >
            {showSkeletonGuide ? (
              <Eye className="w-3 h-3" />
            ) : (
              <EyeOff className="w-3 h-3" />
            )}
            <span>{showSkeletonGuide ? 'Esqueleto-Guia' : 'Guia Oculto'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-toggle-geometry"
            onClick={onToggleShowGeometry}
            aria-pressed={showGeometry}
            title="Exibir ou ocultar a geometria voxel de forma independente do esqueleto"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
              showGeometry
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-[#1e2430] text-slate-400 hover:text-slate-200 border-[#2e3647]'
            }`}
          >
            <Box className="w-3 h-3" />
            <span>{showGeometry ? 'Geometria' : 'Geometria Oculta'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-toggle-joints-bar"
            onClick={onToggleShowJoints}
            aria-pressed={showJoints}
            title="Exibir ou ocultar articulações e pivôs"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
              showJoints
                ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                : 'bg-[#1e2430] text-slate-400 hover:text-slate-200 border-[#2e3647]'
            }`}
          >
            <GitBranch className="w-3 h-3" />
            <span>Articulações</span>
          </button>

          <button
            type="button"
            data-testid="btn-toggle-binding-links"
            onClick={onToggleShowBindingLinks}
            aria-pressed={showBindingLinks}
            title="Visualizar linhas de vínculo entre grupos/blocos e articulações"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
              showBindingLinks
                ? 'bg-teal-500/20 text-teal-300 border-teal-500/45'
                : 'bg-[#1e2430] text-slate-400 hover:text-slate-200 border-[#2e3647]'
            }`}
          >
            <Link2 className="w-3 h-3" />
            <span>Vínculos</span>
          </button>

          {workspaceMode === 'rig_test' && unboundBlockCount > 0 && (
            <button
              type="button"
              data-testid="btn-rig-unbound-warning"
              onClick={onFocusUnboundBlocks}
              title="Existem blocos sem vínculo a nenhuma articulação (permanecerão estáticos na pose)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40"
            >
              <AlertTriangle className="w-3 h-3" />
              <span>{unboundBlockCount} sem vínculo</span>
            </button>
          )}

          <div className="w-px h-4 bg-[#2a3140]" aria-hidden="true" />

          <button
            type="button"
            data-testid="btn-viewport-advanced"
            aria-expanded={showAdvancedToolbar}
            onClick={() => setShowAdvancedToolbar((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border transition-colors ${
              showAdvancedToolbar || workspaceMode === 'pivot' || workspaceMode === 'assembly'
                ? 'bg-[#232a38] text-slate-100 border-[#384257]'
                : 'bg-[#1e2430] text-slate-400 hover:text-slate-200 border-[#2e3647]'
            }`}
          >
            <span>Avançado</span>
            {showAdvancedToolbar ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
          </button>

          {showAdvancedToolbar && (
            <>
              <button
                type="button"
                data-testid="workspace-mode-pivot"
                onClick={() => onWorkspaceModeChange('pivot')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                  workspaceMode === 'pivot'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                <span>Pivôs</span>
              </button>
              <button
                type="button"
                data-testid="workspace-mode-assembly"
                onClick={() => onWorkspaceModeChange('assembly')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                  workspaceMode === 'assembly'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
                }`}
              >
                <Shapes className="w-3 h-3" />
                <span>Montagem</span>
              </button>

              {workspaceMode === 'pivot' && (
                <>
                  <button
                    type="button"
                    onClick={() => onGizmoModeChange('translate')}
                    className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] border ${
                      gizmoMode === 'translate'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                        : 'bg-[#1e2430] text-slate-300 border-[#2e3647]'
                    }`}
                  >
                    <Move className="w-3 h-3" />
                    <span>Posição</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onGizmoModeChange('rotate')}
                    className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] border ${
                      gizmoMode === 'rotate'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                        : 'bg-[#1e2430] text-slate-300 border-[#2e3647]'
                    }`}
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Orientação</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onToggleShowJoints}
                aria-pressed={showJoints}
                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] border ${
                  showJoints
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                    : 'bg-[#1e2430] text-slate-400 border-[#2e3647]'
                }`}
              >
                <GitBranch className="w-3 h-3" />
                <span>Juntas</span>
              </button>

              <button
                type="button"
                onClick={onToggleShowGuides}
                aria-pressed={showGuides}
                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] border ${
                  showGuides
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#1e2430] text-slate-400 border-[#2e3647]'
                }`}
              >
                <span>Guias</span>
              </button>

              <button
                type="button"
                onClick={onToggleShowConnectionPoints}
                aria-pressed={showConnectionPoints}
                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] border ${
                  showConnectionPoints
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-[#1e2430] text-slate-400 border-[#2e3647]'
                }`}
              >
                <Anchor className="w-3 h-3" />
                <span>Conexões</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Compact 3D Free Manipulation Toolbar (bottom-right, solid surface, zero backdrop-blur) */}
      {workspaceMode === 'sculpt' && (
        <div
          data-testid="transform-gizmo-bar"
          className="absolute bottom-3 right-3 z-10 flex flex-wrap items-center justify-end gap-1.5 max-w-[calc(100%-1.5rem)] bg-[#161a22]/95 border border-[#2a3140] rounded px-2 py-1.5 select-none"
        >
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'translate', label: 'Mover', key: 'W', icon: Move },
                { id: 'rotate', label: 'Girar', key: 'E', icon: RotateCw },
                { id: 'scale', label: 'Escalar', key: 'R', icon: Scaling },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTool === 'select' && blockGizmoMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`gizmo-tool-${item.id}`}
                  aria-pressed={active}
                  title={`${item.label} 3D (${item.key})`}
                  onClick={() => onBlockGizmoModeChange(item.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-[#1e2430] text-slate-200 hover:bg-[#2a3142] border-[#2e3647]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  <kbd className="font-mono-tabular text-[10px] opacity-75">
                    {item.key}
                  </kbd>
                </button>
              );
            })}
          </div>

          <div className="w-px h-4 bg-[#2a3140]" aria-hidden="true" />

          <button
            type="button"
            data-testid="toggle-transform-space"
            onClick={() =>
              onTransformSpaceChange(
                transformSpace === 'world' ? 'local' : 'world',
              )
            }
            title="Alternar orientação Global / Local (L)"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
              transformSpace === 'local'
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                : 'bg-[#1e2430] text-slate-200 hover:bg-[#2a3142] border-[#2e3647]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{transformSpace === 'local' ? 'Local' : 'Global'}</span>
          </button>

          <select
            aria-label="Pivô de transformação"
            data-testid="select-pivot-mode"
            value={pivotMode}
            onChange={(e) =>
              onPivotModeChange(e.target.value as TransformPivotMode)
            }
            title="Centro usado para rotação e escala"
            className="bg-[#1e2430] border border-[#2e3647] rounded px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="block_center">Centro do Bloco</option>
            <option value="selection_center">Centro da Seleção</option>
            <option value="cursor_3d">Cursor 3D</option>
            <option value="custom_pivot">Pivô Custom</option>
          </select>

          <button
            type="button"
            data-testid="btn-gizmo-proportion-lock"
            onClick={onToggleProportionLock}
            aria-pressed={proportionLock}
            title="Manter proporções ao escalar"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
              proportionLock
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
            }`}
          >
            {proportionLock ? (
              <Lock className="w-3 h-3" />
            ) : (
              <Unlock className="w-3 h-3" />
            )}
            <span>Prop.</span>
          </button>

          <button
            type="button"
            data-testid="btn-marquee-mode"
            onClick={() => {
              if (activeTool !== 'select' && onSelectTool) onSelectTool('select');
              onToggleMarqueeMode();
            }}
            aria-pressed={marqueeMode}
            title="Seleção por área retangular (ou Shift + Arrastar)"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
              marqueeMode
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
            }`}
          >
            <BoxSelect className="w-3.5 h-3.5" />
            <span>Caixa</span>
          </button>

          <div className="relative">
            <button
              type="button"
              data-testid="btn-snap-popover"
              onClick={() => setShowSnapMenu((v) => !v)}
              aria-expanded={showSnapMenu}
              title="Configurar encaixe independente de Posição, Rotação e Escala"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                snapSettings.positionEnabled ||
                snapSettings.rotationEnabled ||
                snapSettings.scaleEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  : 'bg-[#1e2430] text-slate-300 hover:bg-[#2a3142] border-[#2e3647]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Encaixe</span>
            </button>

            {showSnapMenu && (
              <div
                data-testid="snap-popover-panel"
                className="absolute right-0 bottom-full mb-1.5 w-60 bg-[#161a22] border border-[#2d3546] rounded p-2.5 shadow-xl flex flex-col gap-2 z-20"
              >
                <div className="text-[11px] font-semibold text-slate-200 border-b border-[#252b38] pb-1">
                  Encaixes Independentes
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-200">
                  <span className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="snap-pos-toggle"
                      checked={snapSettings.positionEnabled}
                      onChange={(e) =>
                        onSnapSettingsChange({
                          ...snapSettings,
                          positionEnabled: e.target.checked,
                        })
                      }
                      className="accent-amber-500"
                    />
                    <span>Posição (u)</span>
                  </span>
                  <input
                    type="number"
                    min={0.05}
                    max={8}
                    step={0.05}
                    value={snapSettings.positionStep}
                    onChange={(e) =>
                      onSnapSettingsChange({
                        ...snapSettings,
                        positionStep: Math.max(0.05, Number(e.target.value) || 0.5),
                      })
                    }
                    className="w-16 bg-[#11141a] border border-[#2a3242] rounded px-1.5 py-0.5 text-xs font-mono-tabular text-right text-slate-100"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-200">
                  <span className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="snap-rot-toggle"
                      checked={snapSettings.rotationEnabled}
                      onChange={(e) =>
                        onSnapSettingsChange({
                          ...snapSettings,
                          rotationEnabled: e.target.checked,
                        })
                      }
                      className="accent-amber-500"
                    />
                    <span>Rotação (°)</span>
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    step={1}
                    value={snapSettings.rotationStepDeg}
                    onChange={(e) =>
                      onSnapSettingsChange({
                        ...snapSettings,
                        rotationStepDeg: Math.max(1, Number(e.target.value) || 15),
                      })
                    }
                    className="w-16 bg-[#11141a] border border-[#2a3242] rounded px-1.5 py-0.5 text-xs font-mono-tabular text-right text-slate-100"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-200">
                  <span className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="snap-scale-toggle"
                      checked={snapSettings.scaleEnabled}
                      onChange={(e) =>
                        onSnapSettingsChange({
                          ...snapSettings,
                          scaleEnabled: e.target.checked,
                        })
                      }
                      className="accent-amber-500"
                    />
                    <span>Escala (×)</span>
                  </span>
                  <input
                    type="number"
                    min={0.05}
                    max={4}
                    step={0.05}
                    value={snapSettings.scaleStep}
                    onChange={(e) =>
                      onSnapSettingsChange({
                        ...snapSettings,
                        scaleStep: Math.max(0.05, Number(e.target.value) || 0.25),
                      })
                    }
                    className="w-16 bg-[#11141a] border border-[#2a3242] rounded px-1.5 py-0.5 text-xs font-mono-tabular text-right text-slate-100"
                  />
                </label>

                <p className="text-[10px] text-slate-400 leading-snug pt-1 border-t border-[#252b38]">
                  Desative para transformação contínua livre. Use{' '}
                  <strong className="text-slate-200">Alt+Botão Direito</strong>{' '}
                  para posicionar o Cursor 3D.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Marquee Area Selection Rectangle */}
      {marqueeRect && (
        <div
          data-testid="marquee-selection-box"
          className="pointer-events-none absolute z-10 border border-amber-400 bg-amber-400/15"
          style={{
            left: marqueeRect.x,
            top: marqueeRect.y,
            width: marqueeRect.width,
            height: marqueeRect.height,
          }}
        />
      )}

      {/* Live Numeric Readout HUD during Gizmo Drag */}
      {gizmoDragPreview && (
        <div
          data-testid="gizmo-live-hud"
          className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center gap-3 bg-[#161a22]/95 border border-amber-500/50 rounded px-3 py-1.5 text-xs font-mono-tabular text-slate-100 select-none"
        >
          <span className="text-amber-300 font-semibold">
            {gizmoDragPreview.mode === 'translate'
              ? 'Mover'
              : gizmoDragPreview.mode === 'rotate'
                ? 'Girar'
                : 'Escalar'}{' '}
            ({gizmoDragPreview.space === 'local' ? 'Local' : 'Global'})
          </span>
          {gizmoDragPreview.mode === 'rotate' && (
            <span className="text-amber-200 font-semibold">
              Δ {gizmoDragPreview.deltaAngleDeg.toFixed(1)}°
            </span>
          )}
          <span className="text-slate-300">
            Pos ({gizmoDragPreview.position.x.toFixed(2)},{' '}
            {gizmoDragPreview.position.y.toFixed(2)},{' '}
            {gizmoDragPreview.position.z.toFixed(2)})
          </span>
          <span className="text-slate-300">
            Rot ({gizmoDragPreview.rotation.x.toFixed(1)}°,{' '}
            {gizmoDragPreview.rotation.y.toFixed(1)}°,{' '}
            {gizmoDragPreview.rotation.z.toFixed(1)}°)
          </span>
          <span className="text-slate-300">
            Esc ({gizmoDragPreview.scale.x.toFixed(2)},{' '}
            {gizmoDragPreview.scale.y.toFixed(2)},{' '}
            {gizmoDragPreview.scale.z.toFixed(2)})
          </span>
          <span className="text-slate-400 font-sans text-[11px]">
            ESC cancelar
          </span>
        </div>
      )}

      {/* Staged Random Brush Preview Confirm / Cancel Banner */}
      {activeTool === 'random_brush' && hasStagedRandomBrush && (
        <div
          data-testid="random-brush-confirm-hud"
          className="absolute bottom-16 left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center gap-2.5 bg-[#161a22]/95 border border-amber-500/50 rounded px-3 py-1.5 text-xs text-slate-100 shadow-xl select-none"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
            <Dices className="w-3.5 h-3.5" />
            <span>Pré-visualização do Pincel</span>
          </span>
          {randomBrushPreviewPlan && (
            <span className="font-mono-tabular text-[11px] text-slate-300">
              {[
                randomBrushPreviewPlan.addBlocks.length > 0
                  ? `+${randomBrushPreviewPlan.addBlocks.length} bl.`
                  : null,
                randomBrushPreviewPlan.removeBlockIds.length > 0
                  ? `-${randomBrushPreviewPlan.removeBlockIds.length} bl.`
                  : null,
                randomBrushPreviewPlan.paintBlocks.length +
                  randomBrushPreviewPlan.paintFaces.length +
                  randomBrushPreviewPlan.paintCells.length >
                0
                  ? `${
                      randomBrushPreviewPlan.paintBlocks.length +
                      randomBrushPreviewPlan.paintFaces.length +
                      randomBrushPreviewPlan.paintCells.length
                    } pint.`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Nenhum alvo na área'}
            </span>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="btn-confirm-random-brush"
              onClick={onConfirmStagedRandomBrush}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              <Check className="w-3 h-3" />
              <span>Confirmar (Enter)</span>
            </button>
            <button
              type="button"
              data-testid="btn-cancel-random-brush"
              onClick={onCancelStagedRandomBrush}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#1e2430] hover:bg-[#2a3142] text-slate-300 border border-[#2e3647] transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Cancelar (Esc)</span>
            </button>
          </div>
        </div>
      )}

      {/* Axes & Navigation Legend (bottom-left) */}
      <div className="pointer-events-none absolute bottom-14 2xl:bottom-3 left-3 z-10 flex items-center gap-3 bg-[#161a22]/90 border border-[#252c3a] rounded px-2.5 py-1 text-xs text-slate-400 select-none">
        <span className="font-mono-tabular flex items-center gap-2">
          <span className="text-red-400 font-semibold">+X</span>
          <span className="text-emerald-400 font-semibold">+Y</span>
          <span className="text-blue-400 font-semibold">+Z</span>
        </span>
        <span aria-hidden="true">·</span>
        {activeTool === 'random_brush' ? (
          <span>
            Clique/Arrastar: Aplicar pincel · Botão Direito: Girar/Mover · Roda: Zoom
          </span>
        ) : (
          <span>
            Arrastar: Girar · Botão Direito: Mover · Roda: Zoom · Shift+Clique/Arrastar:
            Multi
            {selectedCount > 0 ? ` (${selectedCount} sel.)` : ''}
          </span>
        )}
      </div>

      {tutorialOverlay}

      {contextLost && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex items-center justify-center bg-[#0e1015]/90 p-6"
        >
          <div className="bg-[#181c25] border border-[#2d3546] rounded p-4 max-w-sm text-center">
            <p className="text-sm font-semibold text-slate-100">
              Contexto WebGL interrompido
            </p>
            <p className="text-xs text-slate-400 mt-1">
              O navegador suspendeu o renderizador 3D temporariamente. Recarregue a
              página se a viewport não restaurar automaticamente.
            </p>
          </div>
        </div>
      )}
    </main>
  );
};
