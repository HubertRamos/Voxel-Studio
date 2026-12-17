import React from 'react';
import type {
  PaintMode,
  PaintSubTool,
  SpatialUnitConfig,
  ToolId,
  TransformSpace,
  TransformToolMode,
  WorkspaceMode,
} from '../types/voxel';
import type { ViewportHitInfo } from '../viewport/VoxelViewportEngine';
import { BLOCK_FACE_SHORT_LABELS } from '../voxel/facePaint';
import { formatCm, type BlockMap } from '../voxel/voxelStore';

interface StatusBarProps {
  blockCount: number;
  totalUnitVolume: number;
  spatialUnit: SpatialUnitConfig;
  activeTool: ToolId;
  paintMode?: PaintMode;
  paintSubTool?: PaintSubTool;
  selectedFacesCount?: number;
  selectedCellsCount?: number;
  blockGizmoMode?: TransformToolMode;
  transformSpace?: TransformSpace;
  symmetryX: boolean;
  activeComponentName?: string | null;
  workspaceMode?: WorkspaceMode;
  hoverHit: ViewportHitInfo | null;
  blockMap: BlockMap;
  statusMessage: string | null;
  errorMessage: string | null;
}

const TOOL_LABELS: Record<ToolId, string> = {
  build: 'Construir',
  erase: 'Apagar',
  select: 'Selecionar',
  paint: 'Pintar',
  eyedropper: 'Conta-gotas',
  move: 'Mover',
  resize: 'Redimensionar',
  subdivide: 'Subdividir',
  merge: 'Unir',
  duplicate: 'Duplicar',
  mirror: 'Espelhar',
  random_brush: 'Pincel Aleatório',
};

const PAINT_MODE_LABELS: Record<PaintMode, string> = {
  cell: 'Por Célula',
  face: 'Por Face',
  block: 'Por Bloco',
  selection: 'Por Seleção',
};

const PAINT_SUBTOOL_LABELS: Record<PaintSubTool, string> = {
  brush: 'Pincel',
  fill: 'Preenchimento',
  select_face: 'Selecionar Faces',
  select_cell: 'Selecionar Células',
  eraser: 'Borracha',
};

const GIZMO_LABELS: Record<TransformToolMode, string> = {
  translate: 'Mover 3D (W)',
  rotate: 'Girar 3D (E)',
  scale: 'Escalar 3D (R)',
};

const WORKSPACE_LABELS: Record<WorkspaceMode, string> = {
  sculpt: 'Modelar',
  pivot: 'Pivôs',
  assembly: 'Montagem',
  rig_test: 'Testar Articulações',
};

export const StatusBar: React.FC<StatusBarProps> = ({
  blockCount,
  totalUnitVolume,
  spatialUnit,
  activeTool,
  paintMode,
  paintSubTool,
  selectedFacesCount = 0,
  selectedCellsCount = 0,
  blockGizmoMode,
  transformSpace,
  symmetryX,
  activeComponentName,
  workspaceMode,
  hoverHit,
  blockMap,
  statusMessage,
  errorMessage,
}) => {
  const hoveredBlock = hoverHit?.blockId ? blockMap.get(hoverHit.blockId) : null;

  return (
    <footer className="h-8 shrink-0 bg-[#14171f] border-t border-[#252b38] px-3 flex items-center justify-between gap-4 text-xs text-slate-300 select-none">
      <div className="flex items-center gap-3 min-w-0">
        <span data-testid="status-voxel-count" className="font-mono-tabular whitespace-nowrap">
          Blocos: <strong className="text-slate-100">{blockCount}</strong> ({totalUnitVolume} u³)
        </span>

        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>

        <span className="font-mono-tabular text-slate-400 whitespace-nowrap">
          1 u = {spatialUnit.label}
        </span>

        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>

        <span data-testid="status-active-tool" className="whitespace-nowrap">
          Ferramenta:{' '}
          <strong className="text-amber-300">
            {activeTool === 'select' && blockGizmoMode
              ? `${GIZMO_LABELS[blockGizmoMode]} · ${
                  transformSpace === 'local' ? 'Local' : 'Global'
                }`
              : activeTool === 'paint' && paintMode
                ? `${TOOL_LABELS[activeTool]} (${PAINT_MODE_LABELS[paintMode]}${
                    paintSubTool && paintSubTool !== 'brush'
                      ? ` · ${PAINT_SUBTOOL_LABELS[paintSubTool]}`
                      : ''
                  })`
                : TOOL_LABELS[activeTool]}
          </strong>
        </span>

        {selectedFacesCount > 0 && (
          <>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-cyan-300 whitespace-nowrap">
              Faces sel.: {selectedFacesCount}
            </span>
          </>
        )}

        {selectedCellsCount > 0 && (
          <>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-amber-300 whitespace-nowrap">
              Células sel.: {selectedCellsCount}
            </span>
          </>
        )}

        {activeComponentName && (
          <>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="whitespace-nowrap">
              Parte:{' '}
              <strong className="text-sky-300">{activeComponentName}</strong>
              {workspaceMode ? ` (${WORKSPACE_LABELS[workspaceMode]})` : ''}
            </span>
          </>
        )}

        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>

        <span data-testid="status-symmetry" className="whitespace-nowrap">
          Simetria X:{' '}
          <strong className={symmetryX ? 'text-amber-300' : 'text-slate-400'}>
            {symmetryX ? 'Ativa' : 'Inativa'}
          </strong>
        </span>

        {hoverHit && (
          <>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-slate-400 whitespace-nowrap">
              Cursor: ({hoverHit.hitCell.x}, {hoverHit.hitCell.y}, {hoverHit.hitCell.z})
              {hoveredBlock
                ? ` · Bloco ${hoveredBlock.w}×${hoveredBlock.h}×${hoveredBlock.d} (${formatCm(
                    hoveredBlock.w,
                    spatialUnit.baseUnitCm,
                  )} × ${formatCm(hoveredBlock.h, spatialUnit.baseUnitCm)} × ${formatCm(
                    hoveredBlock.d,
                    spatialUnit.baseUnitCm,
                  )})${
                  hoverHit.faceId
                    ? ` · Face ${BLOCK_FACE_SHORT_LABELS[hoverHit.faceId]}${
                        hoverHit.cellCoord && hoverHit.cellResolution
                          ? ` · Cél. (${hoverHit.cellCoord.col + 1},${hoverHit.cellCoord.row + 1} / ${hoverHit.cellResolution.cols}×${hoverHit.cellResolution.rows})`
                          : ''
                      }`
                    : ''
                }`
                : ''}
            </span>
          </>
        )}
      </div>

      <div className="min-w-0 truncate text-right">
        {errorMessage && (
          <span role="alert" data-testid="status-error" className="text-red-400 font-medium">
            {errorMessage}
          </span>
        )}
        {!errorMessage && statusMessage && (
          <span role="status" data-testid="status-message" className="text-emerald-400 font-medium">
            {statusMessage}
          </span>
        )}
      </div>
    </footer>
  );
};
