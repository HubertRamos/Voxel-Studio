import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Box,
  BoxSelect,
  Camera,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  GitBranch,
  Maximize2,
  Move,
  Play,
  RotateCcw,
  RotateCw,
  Shapes,
} from 'lucide-react';
import type {
  BlockSize,
  CameraPreset,
  CameraProjectionMode,
  MfsMaterial,
  ToolId,
  Vector3Tuple,
  WorkspaceMode,
} from '../types/voxel';
import {
  VoxelViewportEngine,
  type GizmoMode,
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
  showJoints: boolean;
  showGuides: boolean;
  showConnectionPoints: boolean;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
  onGizmoModeChange: (mode: GizmoMode) => void;
  onToggleShowSkeletonGuide: () => void;
  onToggleShowJoints: () => void;
  onToggleShowGuides: () => void;
  onToggleShowConnectionPoints: () => void;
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
  showJoints,
  showGuides,
  showConnectionPoints,
  onWorkspaceModeChange,
  onGizmoModeChange,
  onToggleShowSkeletonGuide,
  onToggleShowJoints,
  onToggleShowGuides,
  onToggleShowConnectionPoints,
  onResetAllPoses,
  onToggleProjectionMode,
  onFovChange,
  onToggleShowPivot,
  onCameraPreset,
  onFrameModel,
  onViewportAction,
  onHoverChange,
  onSelectComponent,
  onSelectAnchor,
  onUpdateComponentPivot,
  onUpdateComponentOrientation,
  onUpdateComponentOffset,
  onUpdateJointPose,
  onUpdateAnchorTransform,
  tutorialHighlightId = null,
  tutorialSecondaryIds,
  tutorialOverlay,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [showAdvancedToolbar, setShowAdvancedToolbar] = useState(false);

  const callbacksRef = useRef({
    onViewportAction,
    onHoverChange,
    onSelectComponent,
    onSelectAnchor,
    onUpdateComponentPivot,
    onUpdateComponentOrientation,
    onUpdateComponentOffset,
    onUpdateJointPose,
    onUpdateAnchorTransform,
  });
  callbacksRef.current = {
    onViewportAction,
    onHoverChange,
    onSelectComponent,
    onSelectAnchor,
    onUpdateComponentPivot,
    onUpdateComponentOrientation,
    onUpdateComponentOffset,
    onUpdateJointPose,
    onUpdateAnchorTransform,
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
        className="w-full h-full cursor-crosshair"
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

      {/* Axes & Navigation Legend (bottom-left) */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-3 bg-[#161a22]/90 border border-[#252c3a] rounded px-2.5 py-1 text-xs text-slate-400 select-none">
        <span className="font-mono-tabular flex items-center gap-2">
          <span className="text-red-400 font-semibold">+X</span>
          <span className="text-emerald-400 font-semibold">+Y</span>
          <span className="text-blue-400 font-semibold">+Z</span>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Arrastar: Girar · Botão Direito: Mover · Roda: Zoom · Shift+Clique:
          Multi/Inverso
        </span>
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
