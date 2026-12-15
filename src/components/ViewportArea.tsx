import React, { useEffect, useRef, useState } from 'react';
import { Camera, Crosshair, Maximize2 } from 'lucide-react';
import type {
  BlockSize,
  CameraPreset,
  CameraProjectionMode,
  MfsMaterial,
  ToolId,
  Vector3Tuple,
} from '../types/voxel';
import {
  VoxelViewportEngine,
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
  onToggleProjectionMode,
  onFovChange,
  onToggleShowPivot,
  onCameraPreset,
  onFrameModel,
  onViewportAction,
  onHoverChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({ onViewportAction, onHoverChange });
  callbacksRef.current = { onViewportAction, onHoverChange };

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
