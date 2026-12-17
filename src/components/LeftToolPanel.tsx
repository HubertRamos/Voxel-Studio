import React, { useState } from 'react';
import {
  Accessibility,
  Box,
  BoxSelect,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Combine,
  Copy,
  CopyPlus,
  Crosshair,
  Dices,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  FlipHorizontal2,
  FolderKanban,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Globe,
  GraduationCap,
  Grid2x2,
  Grid3x3,
  Home,
  Layers,
  Link2,
  Lock,
  MousePointerClick,
  Move,
  PackageOpen,
  PaintBucket,
  Paintbrush,
  Palette,
  Pipette,
  Play,
  Plus,
  PlusSquare,
  RotateCcw,
  RotateCw,
  Save,
  Scaling,
  Shapes,
  SplitSquareHorizontal,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  BaseBodyPresetId,
  BlockSize,
  FaceUvConfig,
  FavoriteBrushBlockTemplate,
  FillPreserveMode,
  MfsGroup,
  MfsLayer,
  MfsMaterial,
  PaintMode,
  PaintSubTool,
  RandomBrushPlan,
  RandomBrushSettings,
  ToolId,
  TransformPivotMode,
  TransformSpace,
  TransformToolMode,
  WorkspaceMode,
} from '../types/voxel';
import { getMaterialById } from '../materials/materials';
import type { ColorStudioState } from '../materials/colorSystem';
import { ColorStudioSection } from './ColorStudioSection';
import { ContextualHelpPopover } from './ContextualHelpPopover';
import { RandomBrushPanel } from './RandomBrushPanel';
import {
  DEFAULT_FACE_UV,
  PROCEDURAL_TEXTURE_PRESETS,
} from '../materials/textures';
import {
  CELL_GRID_PRESETS,
  MAX_CELL_GRID_RES,
  MIN_CELL_GRID_RES,
} from '../voxel/faceCellPaint';
import { formatCm, MAX_BLOCK_DIM, type FaceSnapMode } from '../voxel/voxelStore';
import { getToolHelp } from '../tutorial/toolHelpRegistry';
import {
  WORKSPACE_CATEGORIES,
  type ExperienceMode,
  type WorkspaceCategoryId,
} from '../ui/workspacePreferences';

export interface LeftToolPanelProps {
  activeCategory: WorkspaceCategoryId;
  onSelectCategory: (category: WorkspaceCategoryId) => void;
  panelOpen: boolean;
  onTogglePanelOpen: () => void;
  panelWidth: number;
  swapSidePanels: boolean;
  experienceMode: ExperienceMode;
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  blockGizmoMode: TransformToolMode;
  onSelectTransformGizmo: (mode: TransformToolMode) => void;
  transformSpace: TransformSpace;
  onTransformSpaceChange: (space: TransformSpace) => void;
  pivotMode: TransformPivotMode;
  onPivotModeChange: (mode: TransformPivotMode) => void;
  proportionLock: boolean;
  onToggleProportionLock: () => void;
  marqueeMode: boolean;
  onToggleMarqueeMode: () => void;
  showPivot: boolean;
  onToggleShowPivot: () => void;
  paintMode: PaintMode;
  onPaintModeChange: (mode: PaintMode) => void;
  paintSubTool: PaintSubTool;
  onPaintSubToolChange: (sub: PaintSubTool) => void;
  activeTextureMapId: string;
  onSelectTextureMapId: (id: string) => void;
  activeFaceUv: FaceUvConfig;
  onActiveFaceUvChange: (uv: FaceUvConfig) => void;
  selectedFacesCount: number;
  selectedCellsCount: number;
  selectedBlocksCount: number;
  hasCopiedFaceAppearance: boolean;
  cellGridCols: number;
  cellGridRows: number;
  onCellGridResolutionChange: (cols: number, rows: number) => void;
  showCellGrid: boolean;
  onToggleShowCellGrid: () => void;
  fillPreserveMode: FillPreserveMode;
  onFillPreserveModeChange: (mode: FillPreserveMode) => void;
  onApplyCellResolutionToFaces: () => void;
  onApplyCellResolutionToBlocks: () => void;
  onFillSelectedBlocksAllFaces: () => void;
  onPaintSelectedCells: () => void;
  onEraseSelectedCells: () => void;
  onClearCellSelection: () => void;
  onPaintSelectedFaces: () => void;
  onEraseSelectedFacesPaint: () => void;
  onCopyFaceProperties: () => void;
  onPasteFaceProperties: () => void;
  onSelectAllFacesOfSelectedBlocks: () => void;
  onClearFaceSelection: () => void;
  buildSize: BlockSize;
  onBuildSizeChange: (next: Partial<BlockSize>) => void;
  snapMode: FaceSnapMode;
  onSnapModeChange: (mode: FaceSnapMode) => void;
  symmetryX: boolean;
  onToggleSymmetryX: () => void;
  activeColor: string;
  onSelectColor: (hex: string, options?: { fromSwatch?: boolean }) => void;
  colorStudio: ColorStudioState;
  onToggleFavoriteColor: (hex: string, setId?: string) => void;
  onSetActiveFavoriteSet: (setId: string) => void;
  onCreateFavoriteSet: (name: string) => void;
  onRenameFavoriteSet: (setId: string, name: string) => void;
  onDeleteFavoriteSet: (setId: string) => void;
  onClearRecentColors: () => void;
  onSetActivePalette: (paletteId: string) => void;
  onCreatePalette: (name: string, initialColors?: string[]) => void;
  onRenamePalette: (paletteId: string, name: string) => void;
  onDuplicatePalette: (paletteId: string) => void;
  onDeletePalette: (paletteId: string) => void;
  onAddColorToPalette: (paletteId: string, hex: string) => void;
  onUpdateColorInPalette: (paletteId: string, index: number, hex: string) => void;
  onRemoveColorFromPalette: (paletteId: string, index: number) => void;
  materials: MfsMaterial[];
  activeMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onUpdateMaterial: (id: string, patch: Partial<MfsMaterial>) => void;
  onAddCustomMaterial: (name: string) => void;
  // Anatomy & Entity quick hub
  hasEntityRig: boolean;
  activeComponentName: string | null;
  workspaceMode: WorkspaceMode;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
  showSkeletonGuide: boolean;
  showGeometry: boolean;
  showJoints: boolean;
  showGuides: boolean;
  showConnectionPoints: boolean;
  showBindingLinks: boolean;
  onToggleShowSkeletonGuide: () => void;
  onToggleShowGeometry: () => void;
  onToggleShowJoints: () => void;
  onToggleShowGuides: () => void;
  onToggleShowConnectionPoints: () => void;
  onToggleShowBindingLinks: () => void;
  onResetAllPoses: () => void;
  onAddBaseBody: (presetId: BaseBodyPresetId) => void;
  onCreateHumanoidQuick: () => void;
  // Scene & Organization quick hub
  blockCount: number;
  totalUnitVolume: number;
  uniqueColorsCount: number;
  groups: MfsGroup[];
  layers: MfsLayer[];
  onCreateGroup: (name?: string) => void;
  onToggleGroupVisible: (id: string) => void;
  onToggleGroupLocked: (id: string) => void;
  onSelectGroupBlocks: (id: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onToggleLayerLocked: (id: string) => void;
  onOpenInspectorTab: (tab: 'selection' | 'entity' | 'groups' | 'asset') => void;
  // Files & Export quick hub
  onNewProject: () => void;
  onOpenProject: () => void;
  onSaveProject: () => void;
  onDuplicateProject: () => void;
  onExportMfs: () => void;
  onOpenExportModal: () => void;
  onOpenWelcome: () => void;
  // Learning & Contextual Help
  onStartTutorial: (tutorialId: string) => void;
  onOpenLearningArticle: (articleId: string) => void;
  onOpenLearningCenter: () => void;
  // Randomizer Brush
  randomBrushSettings: RandomBrushSettings;
  onRandomBrushSettingsChange: React.Dispatch<React.SetStateAction<RandomBrushSettings>>;
  favoriteBrushBlocks: FavoriteBrushBlockTemplate[];
  onAddSelectedBlockToBrushFavorites: () => void;
  onRemoveBrushFavoriteBlock: (id: string) => void;
  hasStagedRandomBrush: boolean;
  randomBrushPreviewPlan: RandomBrushPlan | null;
  onConfirmStagedRandomBrush: () => void;
  onCancelStagedRandomBrush: () => void;
  onRepeatLastRandomBrush: () => void;
  canRepeatLastRandomBrush: boolean;
  onGenerateNewRandomBrushSeed: () => void;
}

const CATEGORY_ICONS: Record<WorkspaceCategoryId, React.FC<{ className?: string }>> = {
  modeling: Box,
  paint: Palette,
  anatomy: Accessibility,
  scene: Layers,
  files: FolderKanban,
};

const CREATE_SELECT_TOOLS: Array<{
  id: ToolId;
  label: string;
  shortcut: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'build',
    label: 'Construir',
    shortcut: 'B',
    description: 'Adicionar bloco volumétrico (L×A×P) no piso ou em uma face',
    icon: PlusSquare,
  },
  {
    id: 'select',
    label: 'Selecionar',
    shortcut: 'S',
    description: 'Selecionar blocos ou partes e ativar transformações 3D',
    icon: BoxSelect,
  },
  {
    id: 'erase',
    label: 'Apagar',
    shortcut: 'Q',
    description: 'Remover bloco clicado',
    icon: Eraser,
  },
];

const EDIT_BLOCK_TOOLS: Array<{
  id: ToolId;
  label: string;
  shortcut: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'move',
    label: 'Mover Face',
    shortcut: 'G',
    description: 'Empurrar bloco 1 unidade na grade pela face (Shift: oposta)',
    icon: Move,
  },
  {
    id: 'resize',
    label: 'Redimensionar',
    shortcut: 'T',
    description: 'Expandir face +1u (Shift+Clique: reduzir -1u)',
    icon: Scaling,
  },
  {
    id: 'subdivide',
    label: 'Subdividir',
    shortcut: 'V',
    description: 'Dividir bloco grande em sub-blocos menores',
    icon: Grid2x2,
  },
  {
    id: 'merge',
    label: 'Unir',
    shortcut: 'U',
    description: 'Unir blocos adjacentes compatíveis em uma única peça',
    icon: Combine,
  },
  {
    id: 'duplicate',
    label: 'Duplicar',
    shortcut: 'D',
    description: 'Criar cópia do bloco ou seleção atual',
    icon: Copy,
  },
  {
    id: 'mirror',
    label: 'Espelhar',
    shortcut: 'X',
    description: 'Espelhar bloco ou seleção no eixo X',
    icon: SplitSquareHorizontal,
  },
  {
    id: 'random_brush',
    label: 'Pincel Aleatório',
    shortcut: 'N',
    description: 'Aplicar blocos, remoções ou pinturas aleatórias sob o cursor 3D',
    icon: Dices,
  },
];

const SIZE_PRESETS: Array<{ label: string; size: BlockSize }> = [
  { label: '1×1×1', size: { w: 1, h: 1, d: 1 } },
  { label: '2×2×2', size: { w: 2, h: 2, d: 2 } },
  { label: '1×2×4', size: { w: 1, h: 2, d: 4 } },
  { label: '2×4×8', size: { w: 2, h: 4, d: 8 } },
  { label: '4×4×4', size: { w: 4, h: 4, d: 4 } },
];

export const LeftToolPanel: React.FC<LeftToolPanelProps> = ({
  activeCategory,
  onSelectCategory,
  panelOpen,
  onTogglePanelOpen,
  panelWidth,
  swapSidePanels,
  experienceMode,
  activeTool,
  onSelectTool,
  blockGizmoMode,
  onSelectTransformGizmo,
  transformSpace,
  onTransformSpaceChange,
  pivotMode,
  onPivotModeChange,
  proportionLock,
  onToggleProportionLock,
  marqueeMode,
  onToggleMarqueeMode,
  showPivot,
  onToggleShowPivot,
  paintMode,
  onPaintModeChange,
  paintSubTool,
  onPaintSubToolChange,
  activeTextureMapId,
  onSelectTextureMapId,
  activeFaceUv,
  onActiveFaceUvChange,
  selectedFacesCount,
  selectedCellsCount,
  selectedBlocksCount,
  hasCopiedFaceAppearance,
  cellGridCols,
  cellGridRows,
  onCellGridResolutionChange,
  showCellGrid,
  onToggleShowCellGrid,
  fillPreserveMode,
  onFillPreserveModeChange,
  onApplyCellResolutionToFaces,
  onApplyCellResolutionToBlocks,
  onFillSelectedBlocksAllFaces,
  onPaintSelectedCells,
  onEraseSelectedCells,
  onClearCellSelection,
  onPaintSelectedFaces,
  onEraseSelectedFacesPaint,
  onCopyFaceProperties,
  onPasteFaceProperties,
  onSelectAllFacesOfSelectedBlocks,
  onClearFaceSelection,
  buildSize,
  onBuildSizeChange,
  snapMode,
  onSnapModeChange,
  symmetryX,
  onToggleSymmetryX,
  activeColor,
  onSelectColor,
  colorStudio,
  onToggleFavoriteColor,
  onSetActiveFavoriteSet,
  onCreateFavoriteSet,
  onRenameFavoriteSet,
  onDeleteFavoriteSet,
  onClearRecentColors,
  onSetActivePalette,
  onCreatePalette,
  onRenamePalette,
  onDuplicatePalette,
  onDeletePalette,
  onAddColorToPalette,
  onUpdateColorInPalette,
  onRemoveColorFromPalette,
  materials,
  activeMaterialId,
  onSelectMaterial,
  onUpdateMaterial,
  onAddCustomMaterial,
  hasEntityRig,
  activeComponentName,
  workspaceMode,
  onWorkspaceModeChange,
  showSkeletonGuide,
  showGeometry,
  showJoints,
  showGuides,
  showConnectionPoints,
  showBindingLinks,
  onToggleShowSkeletonGuide,
  onToggleShowGeometry,
  onToggleShowJoints,
  onToggleShowGuides,
  onToggleShowConnectionPoints,
  onToggleShowBindingLinks,
  onResetAllPoses,
  onAddBaseBody,
  onCreateHumanoidQuick,
  blockCount,
  totalUnitVolume,
  uniqueColorsCount,
  groups,
  layers,
  onCreateGroup,
  onToggleGroupVisible,
  onToggleGroupLocked,
  onSelectGroupBlocks,
  onToggleLayerVisible,
  onToggleLayerLocked,
  onOpenInspectorTab,
  onNewProject,
  onOpenProject,
  onSaveProject,
  onDuplicateProject,
  onExportMfs,
  onOpenExportModal,
  onOpenWelcome,
  onStartTutorial,
  onOpenLearningArticle,
  onOpenLearningCenter,
  randomBrushSettings,
  onRandomBrushSettingsChange,
  favoriteBrushBlocks,
  onAddSelectedBlockToBrushFavorites,
  onRemoveBrushFavoriteBlock,
  hasStagedRandomBrush,
  randomBrushPreviewPlan,
  onConfirmStagedRandomBrush,
  onCancelStagedRandomBrush,
  onRepeatLastRandomBrush,
  canRepeatLastRandomBrush,
  onGenerateNewRandomBrushSeed,
}) => {
  const [newMatName, setNewMatName] = useState('');
  const [showNewMatForm, setShowNewMatForm] = useState(false);
  const [showUvControls, setShowUvControls] = useState(false);
  const [showMaterialsSection, setShowMaterialsSection] = useState(true);
  const [quickGroupName, setQuickGroupName] = useState('');

  const activeMaterial = getMaterialById(materials, activeMaterialId);
  const activeCatMeta =
    WORKSPACE_CATEGORIES.find((c) => c.id === activeCategory) ?? WORKSPACE_CATEGORIES[0];
  const isBeginner = experienceMode === 'beginner';

  const activeHelpId =
    activeTool === 'select'
      ? blockGizmoMode === 'rotate'
        ? 'gizmo_rotate'
        : blockGizmoMode === 'scale'
          ? 'gizmo_scale'
          : 'select'
      : activeTool;
  const activeToolHelp = getToolHelp(activeHelpId);

  const rail = (
    <nav
      aria-label="Categorias de trabalho"
      data-testid="workspace-category-rail"
      className={`w-[60px] shrink-0 bg-[#10131a] flex flex-col justify-between py-2 px-1 select-none ${
        swapSidePanels ? 'border-l border-[#252b38]' : 'border-r border-[#252b38]'
      }`}
    >
      <div className="flex flex-col gap-1">
        {WORKSPACE_CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id];
          const isActive = activeCategory === cat.id && panelOpen;
          return (
            <button
              key={cat.id}
              type="button"
              data-testid={`category-btn-${cat.id}`}
              aria-pressed={isActive}
              title={`${cat.label} — ${cat.description}`}
              onClick={() => {
                if (activeCategory === cat.id && panelOpen) {
                  onTogglePanelOpen();
                } else {
                  onSelectCategory(cat.id);
                  if (!panelOpen) onTogglePanelOpen();
                }
              }}
              className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[10px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-500 ${
                isActive
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-[#1a1f2b] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full leading-none">{cat.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-1 pt-2 border-t border-[#1f2533]">
        <button
          type="button"
          data-testid="btn-collapse-left-panel"
          onClick={onTogglePanelOpen}
          title={panelOpen ? 'Recolher painel de ferramentas' : 'Expandir painel de ferramentas'}
          aria-label={panelOpen ? 'Recolher painel de ferramentas' : 'Expandir painel de ferramentas'}
          className="w-full flex flex-col items-center justify-center gap-0.5 py-1.5 rounded text-[10px] text-slate-400 hover:text-slate-100 hover:bg-[#1a1f2b] transition-colors"
        >
          {panelOpen ? (
            swapSidePanels ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )
          ) : swapSidePanels ? (
            <ChevronLeft className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
          <span className="leading-none">{panelOpen ? 'Ocultar' : 'Abrir'}</span>
        </button>
      </div>
    </nav>
  );

  const drawer = panelOpen ? (
    <aside
      aria-label={`Painel ${activeCatMeta.label}`}
      data-testid="left-tool-drawer"
      style={{ width: `${panelWidth}px` }}
      className={`shrink-0 bg-[#14171f] flex flex-col overflow-hidden select-none ${
        swapSidePanels ? 'border-l border-[#252b38]' : 'border-r border-[#252b38]'
      }`}
    >
      {/* Category Header */}
      <div className="px-3 py-2.5 bg-[#12151d] border-b border-[#252b38] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-slate-100 truncate">
            {activeCatMeta.label}
          </h2>
          {isBeginner && (
            <p className="text-[11px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
              {activeCatMeta.description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onTogglePanelOpen}
          aria-label="Recolher painel"
          title="Recolher painel para ampliar a viewport 3D"
          className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#1e2432] shrink-0"
        >
          {swapSidePanels ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Scrollable Contextual Body */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {/* ==================== 1. MODELAGEM ==================== */}
        {activeCategory === 'modeling' && (
          <>
            {/* Criar & Selecionar */}
            <section className="p-2.5 border-b border-[#252b38] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-slate-400">
                  Criar e Selecionar
                </h3>
                <ContextualHelpPopover
                  helpId={activeHelpId}
                  onStartTutorial={onStartTutorial}
                  onOpenArticle={onOpenLearningArticle}
                  align="right"
                  label={isBeginner ? 'Ajuda' : undefined}
                />
              </div>

              <div className="grid grid-cols-3 gap-1">
                {CREATE_SELECT_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  const isActive = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      data-testid={`tool-btn-${tool.id}`}
                      onClick={() => onSelectTool(tool.id)}
                      aria-pressed={isActive}
                      title={`${tool.label} (${tool.shortcut}) — ${tool.description}`}
                      className={`flex flex-col items-center justify-center gap-1 px-1.5 py-2 rounded text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-500 ${
                        isActive
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/45'
                          : 'bg-[#1a1f29] text-slate-300 hover:bg-[#222836] border border-[#262e3e]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-full">{tool.label}</span>
                      <kbd className="font-mono-tabular text-[9px] text-slate-400">
                        {tool.shortcut}
                      </kbd>
                    </button>
                  );
                })}
              </div>

              {/* Transformar 3D (Mover W, Girar E, Escalar R) */}
              <div className="pt-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Transformação 3D Livre
                  </span>
                  <ContextualHelpPopover
                    helpId="gizmo_translate"
                    onStartTutorial={onStartTutorial}
                    onOpenArticle={onOpenLearningArticle}
                    align="right"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'translate', label: 'Mover 3D', shortcut: 'W', icon: Move },
                      { id: 'rotate', label: 'Girar 3D', shortcut: 'E', icon: RotateCw },
                      { id: 'scale', label: 'Escalar 3D', shortcut: 'R', icon: Scaling },
                    ] as const
                  ).map((gz) => {
                    const Icon = gz.icon;
                    const isActive =
                      activeTool === 'select' && blockGizmoMode === gz.id;
                    return (
                      <button
                        key={gz.id}
                        type="button"
                        data-testid={`modeling-gizmo-${gz.id}`}
                        onClick={() => onSelectTransformGizmo(gz.id)}
                        aria-pressed={isActive}
                        title={`${gz.label} (${gz.shortcut}) — Transformação livre no manipulador 3D`}
                        className={`flex items-center justify-between gap-1 px-1.5 py-1.5 rounded text-[11px] font-medium transition-colors ${
                          isActive
                            ? 'bg-sky-500/18 text-sky-200 border border-sky-400/50'
                            : 'bg-[#181d27] text-slate-300 hover:bg-[#222836] border border-[#252d3d]'
                        }`}
                      >
                        <span className="flex items-center gap-1 min-w-0">
                          <Icon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{gz.label.replace(' 3D', '')}</span>
                        </span>
                        <kbd className="font-mono-tabular text-[9px] text-slate-400 shrink-0">
                          {gz.shortcut}
                        </kbd>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Editar Blocos */}
              <div className="pt-1">
                <div className="text-[11px] font-semibold text-slate-400 mb-1">
                  Editar e Modificar Blocos
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {EDIT_BLOCK_TOOLS.map((tool) => {
                    const Icon = tool.icon;
                    const isActive = activeTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        data-testid={`tool-btn-${tool.id}`}
                        onClick={() => onSelectTool(tool.id)}
                        aria-pressed={isActive}
                        title={`${tool.label} (${tool.shortcut}) — ${tool.description}`}
                        className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-500 ${
                          tool.id === 'random_brush' ? 'col-span-2' : ''
                        } ${
                          isActive
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/45'
                            : 'text-slate-300 hover:bg-[#1d222e] border border-[#222836]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{tool.label}</span>
                        </span>
                        <kbd className="font-mono-tabular text-[10px] text-slate-400 bg-[#0e1015] border border-[#272d3b] rounded px-1 shrink-0">
                          {tool.shortcut}
                        </kbd>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Beginner Contextual Tip for Active Tool */}
              {isBeginner && activeToolHelp && (
                <div
                  data-testid="beginner-tool-tip"
                  className="rounded bg-[#11151d] border border-[#242c3b] px-2.5 py-2 text-[11px] text-slate-300 leading-relaxed"
                >
                  <span className="font-semibold text-amber-300">
                    {activeToolHelp.title}:{' '}
                  </span>
                  <span>{activeToolHelp.whatItDoes}</span>
                </div>
              )}
            </section>

            {/* Contextual Options: Transform Controls when Select is active */}
            {activeTool === 'select' && (
              <section
                data-testid="contextual-transform-options"
                className="p-2.5 border-b border-[#252b38] bg-[#12161e] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold text-sky-300">
                    Opções de Transformação e Pivô
                  </h3>
                  <ContextualHelpPopover
                    helpId="pivot"
                    onStartTutorial={onStartTutorial}
                    onOpenArticle={onOpenLearningArticle}
                    align="right"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Eixo (L)</span>
                  <div className="inline-flex rounded border border-[#2a3140] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onTransformSpaceChange('world')}
                      className={`px-2 py-0.5 transition-colors ${
                        transformSpace === 'world'
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Global
                    </button>
                    <button
                      type="button"
                      onClick={() => onTransformSpaceChange('local')}
                      className={`px-2 py-0.5 transition-colors ${
                        transformSpace === 'local'
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Local
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Pivô de Rotação</span>
                  <select
                    value={pivotMode}
                    onChange={(e) => onPivotModeChange(e.target.value as TransformPivotMode)}
                    className="bg-[#1a1f29] border border-[#2a3242] rounded px-1.5 py-1 text-[11px] text-slate-100 focus:border-sky-400 focus:outline-none"
                  >
                    <option value="selection_center">Centro da Seleção</option>
                    <option value="individual">Individual</option>
                    <option value="cursor_3d">Cursor 3D</option>
                    <option value="custom_pivot">Pivô Personalizado</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={onToggleProportionLock}
                    aria-pressed={proportionLock}
                    className={`inline-flex items-center justify-center gap-1 py-1 rounded border transition-colors ${
                      proportionLock
                        ? 'bg-amber-500/18 text-amber-200 border-amber-500/45'
                        : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                    }`}
                  >
                    {proportionLock ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                    <span>Proporção</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMarqueeMode}
                    aria-pressed={marqueeMode}
                    className={`inline-flex items-center justify-center gap-1 py-1 rounded border transition-colors ${
                      marqueeMode
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                        : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                    }`}
                  >
                    <BoxSelect className="w-3 h-3" />
                    <span>Caixa Sel.</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenInspectorTab('selection')}
                  className="w-full py-1.5 rounded text-[11px] font-medium text-sky-200 bg-[#1a2230] hover:bg-[#232d40] border border-sky-500/35 transition-colors"
                >
                  Abrir Propriedades Numéricas ({selectedBlocksCount} sel.)
                </button>
              </section>
            )}

            {/* Contextual Options: Randomizer Brush Panel */}
            {activeTool === 'random_brush' && (
              <RandomBrushPanel
                settings={randomBrushSettings}
                onChangeSettings={onRandomBrushSettingsChange}
                favoriteBlocks={favoriteBrushBlocks}
                onAddSelectedBlockToFavorites={onAddSelectedBlockToBrushFavorites}
                onRemoveFavoriteBlock={onRemoveBrushFavoriteBlock}
                materials={materials}
                groups={groups}
                activeColor={activeColor}
                selectedBlocksCount={selectedBlocksCount}
                hasStagedStroke={hasStagedRandomBrush}
                previewPlan={randomBrushPreviewPlan}
                onConfirmStaged={onConfirmStagedRandomBrush}
                onCancelStaged={onCancelStagedRandomBrush}
                onRepeatLast={onRepeatLastRandomBrush}
                canRepeatLast={canRepeatLastRandomBrush}
                onGenerateNewSeed={onGenerateNewRandomBrushSeed}
              />
            )}

            {/* Contextual Options: Variable Block Dimensions (shown for Build or when not in Select/RandomBrush focus) */}
            {activeTool !== 'select' && activeTool !== 'random_brush' && (
              <section
                data-testid="contextual-dimensions-section"
                className="p-2.5 border-b border-[#252b38] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold text-slate-400">
                    Dimensão do Bloco
                  </h3>
                  <span className="font-mono-tabular text-[10px] text-slate-400">
                    1 u = 0,8 cm
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { key: 'w', label: 'Larg. (X)', colorClass: 'text-red-400' },
                      { key: 'h', label: 'Alt. (Y)', colorClass: 'text-emerald-400' },
                      { key: 'd', label: 'Prof. (Z)', colorClass: 'text-blue-400' },
                    ] as const
                  ).map((axis) => (
                    <label
                      key={axis.key}
                      className="flex flex-col bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
                    >
                      <span className={`text-[10px] font-semibold ${axis.colorClass}`}>
                        {axis.label}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={MAX_BLOCK_DIM}
                        step={1}
                        value={buildSize[axis.key]}
                        data-testid={`build-size-${axis.key}`}
                        aria-label={`Dimensão de construção ${axis.label}`}
                        onChange={(e) =>
                          onBuildSizeChange({ [axis.key]: Number(e.target.value) || 1 })
                        }
                        className="w-full bg-transparent text-xs font-mono-tabular text-slate-100 focus:outline-none mt-0.5"
                      />
                    </label>
                  ))}
                </div>

                <div className="text-[11px] font-mono-tabular text-slate-400 flex items-center justify-between">
                  <span>Tamanho real:</span>
                  <span className="text-slate-300">
                    {formatCm(buildSize.w)} × {formatCm(buildSize.h)} × {formatCm(buildSize.d)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {SIZE_PRESETS.map((preset) => {
                    const active =
                      buildSize.w === preset.size.w &&
                      buildSize.h === preset.size.h &&
                      buildSize.d === preset.size.d;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        data-testid={`size-preset-${preset.label}`}
                        onClick={() => onBuildSizeChange(preset.size)}
                        className={`px-1.5 py-0.5 rounded text-[11px] font-mono-tabular border transition-colors ${
                          active
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                            : 'bg-[#1a1f29] text-slate-300 hover:bg-[#232a38] border-[#283040]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#222836]">
                  <span className="text-[11px] text-slate-400">Encaixe na Face</span>
                  <div className="inline-flex rounded border border-[#2a3140] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onSnapModeChange('cursor')}
                      className={`px-2 py-0.5 text-[11px] transition-colors ${
                        snapMode === 'cursor'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Cursor
                    </button>
                    <button
                      type="button"
                      onClick={() => onSnapModeChange('center')}
                      className={`px-2 py-0.5 text-[11px] transition-colors ${
                        snapMode === 'center'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Centro
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Symmetry + Active Color & Pivot Quick Bar */}
            <section className="p-2.5 flex flex-col gap-2">
              <button
                type="button"
                data-testid="btn-symmetry-x"
                onClick={onToggleSymmetryX}
                aria-pressed={symmetryX}
                title="Alternar espelhamento automático no eixo X (M)"
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  symmetryX
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                    : 'bg-[#1b202b] text-slate-300 hover:bg-[#232937] border border-[#2a3140]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Simetria Eixo X (M)</span>
                </span>
                <span className="font-mono-tabular text-[11px]">
                  {symmetryX ? 'Ativa' : 'Inativa'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleShowPivot}
                aria-pressed={showPivot}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs font-medium transition-colors ${
                  showPivot
                    ? 'bg-sky-500/15 text-sky-200 border border-sky-400/40'
                    : 'bg-[#1b202b] text-slate-300 hover:bg-[#232937] border border-[#2a3140]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Crosshair className="w-3.5 h-3.5 shrink-0" />
                  <span>Exibir Pivô do Modelo</span>
                </span>
                <span className="font-mono-tabular text-[11px]">
                  {showPivot ? 'Visível' : 'Oculto'}
                </span>
              </button>

              {/* Quick Active Color/Material Jump to Paint Category */}
              <button
                type="button"
                onClick={() => onSelectCategory('paint')}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#181c26] hover:bg-[#202634] border border-[#262e3e] transition-colors text-left"
                title="Abrir Pintura e Materiais para mudar cor ou material"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-4 h-4 rounded border border-white/25 shrink-0"
                    style={{ backgroundColor: activeColor }}
                  />
                  <span className="text-[11px] text-slate-200 truncate">
                    {activeMaterial.name}
                  </span>
                </span>
                <span className="text-[10px] font-mono-tabular text-amber-300 uppercase shrink-0">
                  {activeColor}
                </span>
              </button>
            </section>
          </>
        )}

        {/* ==================== 2. PINTURA E MATERIAIS ==================== */}
        {activeCategory === 'paint' && (
          <>
            {/* Paint & Eyedropper Primary Tools */}
            <section className="p-2.5 border-b border-[#252b38] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-slate-400">
                  Ferramentas de Pintura
                </h3>
                <ContextualHelpPopover
                  helpId={activeTool === 'eyedropper' ? 'eyedropper' : 'paint'}
                  onStartTutorial={onStartTutorial}
                  onOpenArticle={onOpenLearningArticle}
                  align="right"
                  label={isBeginner ? 'Ajuda' : undefined}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="tool-btn-paint"
                  onClick={() => onSelectTool('paint')}
                  aria-pressed={activeTool === 'paint'}
                  title="Pintar células individuais, faces, blocos ou seleção (P)"
                  className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                    activeTool === 'paint'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/45'
                      : 'bg-[#1a1f29] text-slate-300 hover:bg-[#222836] border border-[#262e3e]'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Paintbrush className="w-3.5 h-3.5 shrink-0" />
                    <span>Pintar</span>
                  </span>
                  <kbd className="font-mono-tabular text-[10px] text-slate-400">P</kbd>
                </button>
                <button
                  type="button"
                  data-testid="tool-btn-eyedropper"
                  onClick={() => onSelectTool('eyedropper')}
                  aria-pressed={activeTool === 'eyedropper'}
                  title="Capturar cor e material de qualquer célula, face ou amostra (I)"
                  className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                    activeTool === 'eyedropper'
                      ? 'bg-sky-500/18 text-sky-200 border border-sky-400/50'
                      : 'bg-[#1a1f29] text-slate-300 hover:bg-[#222836] border border-[#262e3e]'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Pipette className="w-3.5 h-3.5 shrink-0" />
                    <span>Conta-gotas</span>
                  </span>
                  <kbd className="font-mono-tabular text-[10px] text-slate-400">I</kbd>
                </button>
              </div>
            </section>

            {/* Surface & Per-Cell Painting Controls */}
            <section
              data-testid="face-paint-panel"
              className="p-2.5 border-b border-[#252b38] bg-[#12161e] flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[11px] font-semibold text-cyan-300">
                    Pintura de Superfície
                  </h3>
                  <ContextualHelpPopover
                    helpId="cell_paint"
                    onStartTutorial={onStartTutorial}
                    onOpenArticle={onOpenLearningArticle}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular">
                  {selectedCellsCount > 0 && (
                    <span className="text-amber-300">{selectedCellsCount} cél.</span>
                  )}
                  {selectedFacesCount > 0 && (
                    <span className="text-cyan-300">{selectedFacesCount} face(s)</span>
                  )}
                </div>
              </div>

              {/* Paint Mode: Cell / Face / Block / Selection */}
              <div className="grid grid-cols-4 rounded border border-[#2a3140] overflow-hidden text-[10px]">
                {(
                  [
                    { id: 'cell', label: 'Célula' },
                    { id: 'face', label: 'Face' },
                    { id: 'block', label: 'Bloco' },
                    { id: 'selection', label: 'Seleção' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    data-testid={`paint-mode-${mode.id}`}
                    onClick={() => {
                      if (activeTool !== 'paint') onSelectTool('paint');
                      onPaintModeChange(mode.id);
                    }}
                    className={`py-1 font-medium transition-colors ${
                      paintMode === mode.id
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'bg-[#181d27] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {/* Sub-Tools: Brush / Fill / Select / Eraser */}
              <div className="grid grid-cols-4 gap-1 text-[10px]">
                <button
                  type="button"
                  data-testid="paint-subtool-brush"
                  onClick={() => onPaintSubToolChange('brush')}
                  title={
                    paintMode === 'cell'
                      ? 'Pintar células individuais ou arrastando sobre a superfície'
                      : 'Pincel de pintura'
                  }
                  className={`inline-flex items-center justify-center gap-0.5 py-1 rounded border transition-colors ${
                    paintSubTool === 'brush'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  <Paintbrush className="w-3 h-3 shrink-0" />
                  <span>Pincel</span>
                </button>
                <button
                  type="button"
                  data-testid="paint-subtool-fill"
                  onClick={() => onPaintSubToolChange('fill')}
                  title="Preencher a face inteira (ou todas as faces no modo Bloco)"
                  className={`inline-flex items-center justify-center gap-0.5 py-1 rounded border transition-colors ${
                    paintSubTool === 'fill'
                      ? 'bg-sky-500/20 text-sky-200 border-sky-500/45'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  <PaintBucket className="w-3 h-3 shrink-0" />
                  <span>Balde</span>
                </button>
                {paintMode === 'cell' ? (
                  <button
                    type="button"
                    data-testid="paint-subtool-select_cell"
                    onClick={() => onPaintSubToolChange('select_cell')}
                    title="Selecionar células individuais ou arrastando (Shift adiciona)"
                    className={`inline-flex items-center justify-center gap-0.5 py-1 rounded border transition-colors ${
                      paintSubTool === 'select_cell'
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/45'
                        : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                    }`}
                  >
                    <MousePointerClick className="w-3 h-3 shrink-0" />
                    <span>Células</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="paint-subtool-select_face"
                    onClick={() => onPaintSubToolChange('select_face')}
                    title="Selecionar múltiplas faces (ou Shift+Clique)"
                    className={`inline-flex items-center justify-center gap-0.5 py-1 rounded border transition-colors ${
                      paintSubTool === 'select_face'
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/45'
                        : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                    }`}
                  >
                    <MousePointerClick className="w-3 h-3 shrink-0" />
                    <span>Faces</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="paint-subtool-eraser"
                  onClick={() => onPaintSubToolChange('eraser')}
                  title={
                    paintMode === 'cell'
                      ? 'Apagar células individuais (clique ou arraste)'
                      : 'Remover pintura específica da face e restaurar padrão do bloco'
                  }
                  className={`inline-flex items-center justify-center gap-0.5 py-1 rounded border transition-colors ${
                    paintSubTool === 'eraser'
                      ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  <Eraser className="w-3 h-3 shrink-0" />
                  <span>Apagar</span>
                </button>
              </div>

              {/* Cell Grid Resolution & Visual Overlay Controls */}
              {(paintMode === 'cell' || selectedCellsCount > 0) && (
                <div
                  data-testid="cell-grid-controls"
                  className="bg-[#171c26] border border-[#252d3d] rounded p-2 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-200">
                      <Grid3x3 className="w-3 h-3 text-cyan-400" />
                      <span>Grade de Células</span>
                    </span>
                    <button
                      type="button"
                      data-testid="btn-toggle-cell-grid"
                      aria-pressed={showCellGrid}
                      onClick={onToggleShowCellGrid}
                      title="Exibir ou ocultar a grade visual de edição sobre as faces"
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
                        showCellGrid
                          ? 'bg-cyan-500/15 text-cyan-200 border-cyan-500/40'
                          : 'bg-[#11141a] text-slate-400 border-[#283040] hover:text-slate-200'
                      }`}
                    >
                      {showCellGrid ? (
                        <Eye className="w-2.5 h-2.5" />
                      ) : (
                        <EyeOff className="w-2.5 h-2.5" />
                      )}
                      <span>{showCellGrid ? 'Grade' : 'Oculta'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-6 gap-1">
                    {CELL_GRID_PRESETS.map((res) => {
                      const active = cellGridCols === res && cellGridRows === res;
                      return (
                        <button
                          key={res}
                          type="button"
                          data-testid={`cell-res-preset-${res}`}
                          onClick={() => onCellGridResolutionChange(res, res)}
                          className={`py-0.5 rounded text-[10px] font-mono-tabular border transition-colors ${
                            active
                              ? 'bg-cyan-500/25 text-cyan-100 border-cyan-400/60'
                              : 'bg-[#11141a] text-slate-300 border-[#262e3e] hover:bg-[#1e2432]'
                          }`}
                        >
                          {res}×{res}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    <label className="flex items-center justify-between bg-[#11141a] border border-[#252c3b] rounded px-1.5 py-0.5">
                      <span className="text-slate-400">Colunas</span>
                      <input
                        type="number"
                        data-testid="cell-res-cols-input"
                        min={MIN_CELL_GRID_RES}
                        max={MAX_CELL_GRID_RES}
                        step={1}
                        value={cellGridCols}
                        onChange={(e) =>
                          onCellGridResolutionChange(
                            Number(e.target.value) || 1,
                            cellGridRows,
                          )
                        }
                        className="w-10 bg-transparent font-mono-tabular text-slate-100 text-right focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center justify-between bg-[#11141a] border border-[#252c3b] rounded px-1.5 py-0.5">
                      <span className="text-slate-400">Linhas</span>
                      <input
                        type="number"
                        data-testid="cell-res-rows-input"
                        min={MIN_CELL_GRID_RES}
                        max={MAX_CELL_GRID_RES}
                        step={1}
                        value={cellGridRows}
                        onChange={(e) =>
                          onCellGridResolutionChange(
                            cellGridCols,
                            Number(e.target.value) || 1,
                          )
                        }
                        className="w-10 bg-transparent font-mono-tabular text-slate-100 text-right focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    <button
                      type="button"
                      data-testid="btn-apply-res-faces"
                      disabled={selectedFacesCount === 0 && selectedCellsCount === 0}
                      onClick={onApplyCellResolutionToFaces}
                      title="Alterar resolução apenas da(s) face(s) selecionada(s)"
                      className="px-1.5 py-1 rounded bg-[#1a2230] hover:bg-[#232d40] text-cyan-200 border border-cyan-500/35 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      Aplicar na Face
                    </button>
                    <button
                      type="button"
                      data-testid="btn-apply-res-blocks"
                      disabled={selectedBlocksCount === 0}
                      onClick={onApplyCellResolutionToBlocks}
                      title="Alterar resolução em todas as 6 faces do(s) bloco(s) selecionado(s)"
                      className="px-1.5 py-1 rounded bg-[#1a2230] hover:bg-[#232d40] text-slate-200 border border-[#2b3446] disabled:opacity-40 disabled:pointer-events-none"
                    >
                      Aplicar no Bloco
                    </button>
                  </div>

                  {selectedCellsCount > 0 && (
                    <div className="pt-1 border-t border-[#252d3d] grid grid-cols-3 gap-1 text-[10px]">
                      <button
                        type="button"
                        data-testid="btn-paint-selected-cells"
                        onClick={onPaintSelectedCells}
                        className="px-1 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40"
                      >
                        Pintar ({selectedCellsCount})
                      </button>
                      <button
                        type="button"
                        data-testid="btn-erase-selected-cells"
                        onClick={onEraseSelectedCells}
                        className="px-1 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/35"
                      >
                        Apagar
                      </button>
                      <button
                        type="button"
                        data-testid="btn-clear-cell-selection"
                        onClick={onClearCellSelection}
                        className="px-1 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-300 border border-[#283040]"
                      >
                        Limpar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Fill Mode Options */}
              {(paintSubTool === 'fill' || paintMode !== 'cell') && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Preenchimento</span>
                    <div className="inline-flex rounded border border-[#2a3140] overflow-hidden">
                      <button
                        type="button"
                        data-testid="fill-mode-replace"
                        onClick={() => onFillPreserveModeChange('replace')}
                        className={`px-1.5 py-0.5 transition-colors ${
                          fillPreserveMode === 'replace'
                            ? 'bg-sky-500/25 text-sky-200'
                            : 'bg-[#171c26] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Substituir
                      </button>
                      <button
                        type="button"
                        data-testid="fill-mode-preserve"
                        onClick={() => onFillPreserveModeChange('preserve_painted')}
                        title="Mantém intactas as células já pintadas e preenche o fundo restante"
                        className={`px-1.5 py-0.5 transition-colors ${
                          fillPreserveMode === 'preserve_painted'
                            ? 'bg-sky-500/25 text-sky-200'
                            : 'bg-[#171c26] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Preservar Cél.
                      </button>
                    </div>
                  </div>
                  {selectedBlocksCount > 0 && (
                    <button
                      type="button"
                      data-testid="btn-fill-all-block-faces"
                      onClick={onFillSelectedBlocksAllFaces}
                      className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10px] bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-500/35"
                    >
                      <PaintBucket className="w-3 h-3" />
                      <span>Preencher Todas as 6 Faces do Bloco</span>
                    </button>
                  )}
                </div>
              )}

              {/* Procedural Texture Selector */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="face-texture-select"
                    className="text-[10px] text-slate-400"
                  >
                    Textura da Superfície
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowUvControls((v) => !v)}
                    className="text-[10px] text-cyan-300 hover:underline"
                  >
                    {showUvControls ? 'Ocultar UV' : 'Ajustar UV'}
                  </button>
                </div>
                <select
                  id="face-texture-select"
                  data-testid="face-texture-select"
                  value={activeTextureMapId}
                  onChange={(e) => onSelectTextureMapId(e.target.value)}
                  className="bg-[#1a1f29] border border-[#2a3242] focus:border-cyan-500 focus:outline-none rounded px-2 py-1 text-xs text-slate-100"
                >
                  {PROCEDURAL_TEXTURE_PRESETS.map((tex) => (
                    <option key={tex.id} value={tex.id}>
                      {tex.name}
                    </option>
                  ))}
                </select>
              </div>

              {showUvControls && (
                <div className="bg-[#171c26] border border-[#252d3d] rounded p-2 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Mapeamento UV da Face</span>
                    <button
                      type="button"
                      onClick={() => onActiveFaceUvChange({ ...DEFAULT_FACE_UV })}
                      className="inline-flex items-center gap-0.5 text-slate-300 hover:text-amber-300"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>Reset</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    <label className="flex flex-col bg-[#11141a] border border-[#252c3b] rounded px-1 py-0.5">
                      <span className="text-slate-400">Escala U</span>
                      <input
                        type="number"
                        step={0.25}
                        min={0.1}
                        max={8}
                        value={activeFaceUv.scaleX}
                        onChange={(e) =>
                          onActiveFaceUvChange({
                            ...activeFaceUv,
                            scaleX: Number(e.target.value) || 1,
                          })
                        }
                        className="w-full bg-transparent font-mono-tabular text-slate-100 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col bg-[#11141a] border border-[#252c3b] rounded px-1 py-0.5">
                      <span className="text-slate-400">Escala V</span>
                      <input
                        type="number"
                        step={0.25}
                        min={0.1}
                        max={8}
                        value={activeFaceUv.scaleY}
                        onChange={(e) =>
                          onActiveFaceUvChange({
                            ...activeFaceUv,
                            scaleY: Number(e.target.value) || 1,
                          })
                        }
                        className="w-full bg-transparent font-mono-tabular text-slate-100 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col bg-[#11141a] border border-[#252c3b] rounded px-1 py-0.5">
                      <span className="text-slate-400">Rot (°)</span>
                      <input
                        type="number"
                        step={15}
                        value={activeFaceUv.rotationDeg}
                        onChange={(e) =>
                          onActiveFaceUvChange({
                            ...activeFaceUv,
                            rotationDeg: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full bg-transparent font-mono-tabular text-slate-100 focus:outline-none"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    <label className="flex items-center justify-between bg-[#11141a] border border-[#252c3b] rounded px-1.5 py-0.5">
                      <span className="text-slate-400">Off U</span>
                      <input
                        type="number"
                        step={0.1}
                        value={activeFaceUv.offsetX}
                        onChange={(e) =>
                          onActiveFaceUvChange({
                            ...activeFaceUv,
                            offsetX: Number(e.target.value) || 0,
                          })
                        }
                        className="w-12 bg-transparent font-mono-tabular text-slate-100 text-right focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center justify-between bg-[#11141a] border border-[#252c3b] rounded px-1.5 py-0.5">
                      <span className="text-slate-400">Off V</span>
                      <input
                        type="number"
                        step={0.1}
                        value={activeFaceUv.offsetY}
                        onChange={(e) =>
                          onActiveFaceUvChange({
                            ...activeFaceUv,
                            offsetY: Number(e.target.value) || 0,
                          })
                        }
                        className="w-12 bg-transparent font-mono-tabular text-slate-100 text-right focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Quick Face Actions */}
              <div className="grid grid-cols-2 gap-1 text-[11px]">
                <button
                  type="button"
                  data-testid="btn-paint-selected-faces"
                  disabled={selectedFacesCount === 0}
                  onClick={onPaintSelectedFaces}
                  className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <PaintBucket className="w-3 h-3" />
                  <span>Pintar Sel.</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-erase-selected-faces"
                  disabled={selectedFacesCount === 0}
                  onClick={onEraseSelectedFacesPaint}
                  className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/35 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Eraser className="w-3 h-3" />
                  <span>Restaurar</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-copy-face-props"
                  onClick={onCopyFaceProperties}
                  className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-200 border border-[#283040]"
                >
                  <ClipboardCopy className="w-3 h-3" />
                  <span>Copiar Face</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-paste-face-props"
                  disabled={!hasCopiedFaceAppearance}
                  onClick={onPasteFaceProperties}
                  className="inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-200 border border-[#283040] disabled:opacity-40 disabled:pointer-events-none"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  <span>Colar</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-select-all-block-faces"
                  disabled={selectedBlocksCount === 0}
                  onClick={onSelectAllFacesOfSelectedBlocks}
                  className="px-1.5 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-300 border border-[#283040] disabled:opacity-40 disabled:pointer-events-none"
                >
                  6 Faces do Bloco
                </button>
                <button
                  type="button"
                  data-testid="btn-clear-face-selection"
                  disabled={selectedFacesCount === 0}
                  onClick={onClearFaceSelection}
                  className="px-1.5 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-300 border border-[#283040] disabled:opacity-40 disabled:pointer-events-none"
                >
                  Limpar Sel.
                </button>
              </div>
            </section>

            {/* Full Color Studio (13 Families, Custom Picker, Recent/Favorites, Custom Palettes) */}
            <ColorStudioSection
              activeColor={activeColor}
              activeTool={activeTool}
              colorStudio={colorStudio}
              onSelectColor={onSelectColor}
              onSelectTool={onSelectTool}
              onToggleFavoriteColor={onToggleFavoriteColor}
              onSetActiveFavoriteSet={onSetActiveFavoriteSet}
              onCreateFavoriteSet={onCreateFavoriteSet}
              onRenameFavoriteSet={onRenameFavoriteSet}
              onDeleteFavoriteSet={onDeleteFavoriteSet}
              onClearRecentColors={onClearRecentColors}
              onSetActivePalette={onSetActivePalette}
              onCreatePalette={onCreatePalette}
              onRenamePalette={onRenamePalette}
              onDuplicatePalette={onDuplicatePalette}
              onDeletePalette={onDeletePalette}
              onAddColorToPalette={onAddColorToPalette}
              onUpdateColorInPalette={onUpdateColorInPalette}
              onRemoveColorFromPalette={onRemoveColorFromPalette}
            />

            {/* PBR Surface Materials (Expandable) */}
            <section className="p-2.5 border-t border-[#252b38] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowMaterialsSection((v) => !v)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-slate-100"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showMaterialsSection ? '' : '-rotate-90'
                    }`}
                  />
                  <span>Material de Superfície (PBR)</span>
                </button>
                <div className="flex items-center gap-1">
                  <ContextualHelpPopover
                    helpId="pbr_material"
                    onStartTutorial={onStartTutorial}
                    onOpenArticle={onOpenLearningArticle}
                    align="right"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowMaterialsSection(true);
                      setShowNewMatForm((v) => !v);
                    }}
                    className="inline-flex items-center gap-0.5 text-[11px] text-amber-400 hover:text-amber-300"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Novo</span>
                  </button>
                </div>
              </div>

              {showMaterialsSection && (
                <>
                  {showNewMatForm && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newMatName}
                        onChange={(e) => setNewMatName(e.target.value)}
                        placeholder="Nome do material"
                        className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onAddCustomMaterial(
                            newMatName || `Material ${materials.length + 1}`,
                          );
                          setNewMatName('');
                          setShowNewMatForm(false);
                        }}
                        className="px-2 py-1 rounded text-xs font-semibold bg-amber-500 text-[#11141a] hover:bg-amber-400"
                      >
                        Criar
                      </button>
                    </div>
                  )}

                  <label htmlFor="active-material-select" className="sr-only">
                    Material ativo
                  </label>
                  <select
                    id="active-material-select"
                    data-testid="active-material-select"
                    value={activeMaterial.id}
                    onChange={(e) => onSelectMaterial(e.target.value)}
                    className="bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1.5 text-xs text-slate-100"
                  >
                    {materials.map((mat) => (
                      <option key={mat.id} value={mat.id}>
                        {mat.name}
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-col gap-1.5 text-[11px]">
                    <label
                      className="flex items-center justify-between gap-2 text-slate-300"
                      title="Controla se a superfície é brilhante (0.0) ou fosca (1.0)"
                    >
                      <span className="w-[78px] shrink-0 text-slate-400">Rugosidade</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={activeMaterial.roughness}
                        onChange={(e) =>
                          onUpdateMaterial(activeMaterial.id, {
                            roughness: Number(e.target.value),
                          })
                        }
                        className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
                      />
                      <span className="font-mono-tabular w-9 shrink-0 text-right">
                        {activeMaterial.roughness.toFixed(2)}
                      </span>
                    </label>

                    <label
                      className="flex items-center justify-between gap-2 text-slate-300"
                      title="Define reflexo metálico (0 = não metal, 1 = metal puro)"
                    >
                      <span className="w-[78px] shrink-0 text-slate-400">Metalicidade</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={activeMaterial.metalness}
                        onChange={(e) =>
                          onUpdateMaterial(activeMaterial.id, {
                            metalness: Number(e.target.value),
                          })
                        }
                        className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
                      />
                      <span className="font-mono-tabular w-9 shrink-0 text-right">
                        {activeMaterial.metalness.toFixed(2)}
                      </span>
                    </label>

                    <label
                      className="flex items-center justify-between gap-2 text-slate-300"
                      title="Controla transparência da superfície"
                    >
                      <span className="w-[78px] shrink-0 text-slate-400">Opacidade</span>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={activeMaterial.opacity}
                        onChange={(e) =>
                          onUpdateMaterial(activeMaterial.id, {
                            opacity: Number(e.target.value),
                          })
                        }
                        className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
                      />
                      <span className="font-mono-tabular w-9 shrink-0 text-right">
                        {Math.round(activeMaterial.opacity * 100)}%
                      </span>
                    </label>

                    <label
                      className="flex items-center justify-between gap-2 text-slate-300"
                      title="Luz própria emitida pelo material (cristais, olhos, runas)"
                    >
                      <span className="w-[78px] shrink-0 text-slate-400">Brilho</span>
                      <input
                        type="range"
                        min={0}
                        max={2.5}
                        step={0.05}
                        value={activeMaterial.emissiveIntensity}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onUpdateMaterial(activeMaterial.id, {
                            emissiveIntensity: val,
                            emissive:
                              val > 0 && activeMaterial.emissive === '#000000'
                                ? activeColor
                                : activeMaterial.emissive,
                          });
                        }}
                        className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
                      />
                      <span className="font-mono-tabular w-9 shrink-0 text-right">
                        {activeMaterial.emissiveIntensity.toFixed(2)}
                      </span>
                    </label>
                  </div>
                </>
              )}
            </section>
          </>
        )}

        {/* ==================== 3. ANATOMIA E ESQUELETO ==================== */}
        {activeCategory === 'anatomy' && (
          <div className="p-3 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold text-slate-300">
                Estrutura de Personagem (Entity Studio)
              </h3>
              <ContextualHelpPopover
                helpId="skeleton"
                onStartTutorial={onStartTutorial}
                onOpenArticle={onOpenLearningArticle}
                align="right"
                label={isBeginner ? 'Ajuda' : undefined}
              />
            </div>

            {!hasEntityRig ? (
              <div className="rounded-md bg-[#181d28] border border-[#283144] p-3 flex flex-col gap-2.5">
                <div className="text-xs font-semibold text-slate-100">
                  Este projeto está no modo Objeto (Asset Studio)
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Para trabalhar com corpo-base, partes anatômicas, esqueleto articulado e
                  teste de articulações, inicie um projeto no modo Entity Studio (Humanoide).
                </p>
                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    type="button"
                    data-testid="btn-quick-create-humanoid"
                    onClick={onCreateHumanoidQuick}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors"
                  >
                    <Accessibility className="w-3.5 h-3.5" />
                    <span>Criar Projeto Humanoide</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNewProject}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#202635] hover:bg-[#2a3346] border border-[#303a4f] transition-colors"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Ver Todos os Templates</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartTutorial('tut_basic_character')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Tutorial: Criar Personagem Básico</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded bg-[#11151d] border border-[#242c3b] px-2.5 py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Parte ativa:</span>
                  <strong className="text-sky-300 truncate ml-2">
                    {activeComponentName ?? 'Nenhuma selecionada'}
                  </strong>
                </div>

                {/* Entity Workspace Mode */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Modo de Edição da Estrutura
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: 'sculpt', label: 'Modelar', icon: Box },
                        { id: 'pivot', label: 'Pivôs', icon: Crosshair },
                        { id: 'assembly', label: 'Montagem', icon: GitBranch },
                        { id: 'rig_test', label: 'Articulações', icon: Play },
                      ] as const
                    ).map((m) => {
                      const Icon = m.icon;
                      const active = workspaceMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onWorkspaceModeChange(m.id)}
                          aria-pressed={active}
                          className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                              : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Visual Helpers */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Exibição na Viewport
                  </span>
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    {[
                      {
                        label: 'Esqueleto',
                        active: showSkeletonGuide,
                        toggle: onToggleShowSkeletonGuide,
                        icon: Accessibility,
                      },
                      {
                        label: 'Geometria',
                        active: showGeometry,
                        toggle: onToggleShowGeometry,
                        icon: Shapes,
                      },
                      {
                        label: 'Articulações',
                        active: showJoints,
                        toggle: onToggleShowJoints,
                        icon: Globe,
                      },
                      {
                        label: 'Guias',
                        active: showGuides,
                        toggle: onToggleShowGuides,
                        icon: Eye,
                      },
                      {
                        label: 'Conexões',
                        active: showConnectionPoints,
                        toggle: onToggleShowConnectionPoints,
                        icon: Crosshair,
                      },
                      {
                        label: 'Vínculos',
                        active: showBindingLinks,
                        toggle: onToggleShowBindingLinks,
                        icon: Link2,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={item.toggle}
                          aria-pressed={item.active}
                          className={`flex items-center justify-between px-2 py-1.5 rounded border transition-colors ${
                            item.active
                              ? 'bg-[#1e2636] text-slate-100 border-sky-500/40'
                              : 'bg-[#171b24] text-slate-400 border-[#242c3b] hover:text-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <Icon className="w-3 h-3 shrink-0" />
                            <span>{item.label}</span>
                          </span>
                          {item.active ? (
                            <Eye className="w-3 h-3 text-sky-300 shrink-0" />
                          ) : (
                            <EyeOff className="w-3 h-3 text-slate-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Base Body Quick Insert */}
                <div className="flex flex-col gap-1.5 pt-1 border-t border-[#252b38]">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Corpo-Base Rápido
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => onAddBaseBody('humanoid_basic')}
                      className="px-2 py-1.5 rounded text-[11px] font-medium bg-[#1a2230] hover:bg-[#232d40] text-slate-200 border border-[#2c384e]"
                    >
                      + Corpo Básico
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddBaseBody('humanoid_robust')}
                      className="px-2 py-1.5 rounded text-[11px] font-medium bg-[#1a2230] hover:bg-[#232d40] text-slate-200 border border-[#2c384e]"
                    >
                      + Corpo Robusto
                    </button>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-1.5 pt-1 border-t border-[#252b38]">
                  <button
                    type="button"
                    onClick={onResetAllPoses}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#242b3a] border border-[#2a3242]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Resetar Todas as Poses</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInspectorTab('entity')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40"
                  >
                    <Accessibility className="w-3.5 h-3.5" />
                    <span>Abrir Hierarquia Completa de Partes</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== 4. CENA E ORGANIZAÇÃO ==================== */}
        {activeCategory === 'scene' && (
          <div className="p-3 flex flex-col gap-3">
            {/* Compact Scene Summary (unboxed, tabular numerals) */}
            <div className="rounded bg-[#11151d] border border-[#242c3b] p-2.5 flex flex-col gap-1.5 text-xs">
              <div className="text-[11px] font-semibold text-slate-400">Resumo da Cena</div>
              <div className="grid grid-cols-2 gap-y-1 text-[11px] font-mono-tabular">
                <span className="text-slate-400">Blocos:</span>
                <span className="text-right text-slate-100 font-semibold">{blockCount}</span>
                <span className="text-slate-400">Volume total:</span>
                <span className="text-right text-slate-100">{totalUnitVolume} u³</span>
                <span className="text-slate-400">Cores usadas:</span>
                <span className="text-right text-slate-100">{uniqueColorsCount}</span>
                <span className="text-slate-400">Grupos / Camadas:</span>
                <span className="text-right text-slate-100">
                  {groups.length} / {layers.length}
                </span>
              </div>
            </div>

            {/* Quick Layers Visibility & Lock */}
            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] font-semibold text-slate-400">Camadas da Cena</div>
              <div className="flex flex-col gap-1">
                {layers.map((layer) => (
                  <div
                    key={layer.id}
                    className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded bg-[#181c26] border border-[#252d3d] text-xs"
                  >
                    <span className="truncate text-slate-200">{layer.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleLayerVisible(layer.id)}
                        title={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
                        className="p-1 rounded text-slate-300 hover:bg-[#242c3c]"
                      >
                        {layer.visible ? (
                          <Eye className="w-3.5 h-3.5 text-sky-300" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleLayerLocked(layer.id)}
                        title={layer.locked ? 'Desbloquear camada' : 'Bloquear camada'}
                        className="p-1 rounded text-slate-300 hover:bg-[#242c3c]"
                      >
                        {layer.locked ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Groups */}
            <div className="flex flex-col gap-1.5 pt-1 border-t border-[#252b38]">
              <div className="text-[11px] font-semibold text-slate-400">Grupos</div>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={quickGroupName}
                  onChange={(e) => setQuickGroupName(e.target.value)}
                  placeholder="Nome do novo grupo..."
                  className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    onCreateGroup(quickGroupName.trim() || undefined);
                    setQuickGroupName('');
                  }}
                  title="Criar novo grupo"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-amber-500 text-[#11141a] hover:bg-amber-400 shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>

              {groups.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhum grupo criado ainda. Crie grupos para organizar partes do modelo.
                </p>
              ) : (
                <div className="flex flex-col gap-1 max-h-44 overflow-y-auto">
                  {groups.map((grp) => (
                    <div
                      key={grp.id}
                      className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[#181c26] border border-[#252d3d] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectGroupBlocks(grp.id)}
                        className="truncate text-left text-slate-200 hover:text-amber-300 flex-1"
                        title="Selecionar todos os blocos deste grupo"
                      >
                        {grp.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleGroupVisible(grp.id)}
                        className="p-0.5 text-slate-300 hover:text-sky-300"
                        title={grp.visible ? 'Ocultar grupo' : 'Mostrar grupo'}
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
                        className="p-0.5 text-slate-300 hover:text-amber-300"
                        title={grp.locked ? 'Desbloquear grupo' : 'Bloquear grupo'}
                      >
                        {grp.locked ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Jump to full right inspector tabs */}
            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#252b38]">
              <button
                type="button"
                onClick={() => onOpenInspectorTab('groups')}
                className="px-2 py-1.5 rounded text-[11px] font-medium text-amber-200 bg-[#1e2432] hover:bg-[#273044] border border-amber-500/35"
              >
                Gerenciar Grupos
              </button>
              <button
                type="button"
                onClick={() => onOpenInspectorTab('asset')}
                className="px-2 py-1.5 rounded text-[11px] font-medium text-slate-200 bg-[#1e2432] hover:bg-[#273044] border border-[#2f394e]"
              >
                Dados do Ativo
              </button>
            </div>
          </div>
        )}

        {/* ==================== 5. ARQUIVOS E EXPORTAÇÃO ==================== */}
        {activeCategory === 'files' && (
          <div className="p-3 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] font-semibold text-slate-400">
                Gerenciamento do Projeto
              </div>
              <button
                type="button"
                onClick={onNewProject}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-slate-100 bg-[#1b202b] hover:bg-[#242b3a] border border-[#2a3242] transition-colors"
              >
                <FilePlus2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Novo Projeto (Asset ou Personagem)</span>
              </button>
              <button
                type="button"
                onClick={onOpenProject}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-slate-100 bg-[#1b202b] hover:bg-[#242b3a] border border-[#2a3242] transition-colors"
              >
                <FolderOpen className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Abrir Projeto Salvo</span>
              </button>
              <button
                type="button"
                onClick={onSaveProject}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded text-xs font-medium text-slate-100 bg-[#1b202b] hover:bg-[#242b3a] border border-[#2a3242] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Save className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Salvar Localmente</span>
                </span>
                <kbd className="font-mono-tabular text-[10px] text-slate-400">Ctrl+S</kbd>
              </button>
              <button
                type="button"
                onClick={onDuplicateProject}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-slate-100 bg-[#1b202b] hover:bg-[#242b3a] border border-[#2a3242] transition-colors"
              >
                <CopyPlus className="w-4 h-4 text-slate-300 shrink-0" />
                <span>Salvar Como (Duplicar Projeto)</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5 pt-2 border-t border-[#252b38]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">
                  Importar e Exportar
                </span>
                <div className="flex items-center gap-1">
                  <ContextualHelpPopover
                    helpId="mfs_format"
                    onStartTutorial={onStartTutorial}
                    onOpenArticle={onOpenLearningArticle}
                    align="right"
                  />
                  <ContextualHelpPopover
                    helpId="glb_export"
                    onStartTutorial={onStartTutorial}
                    onOpenArticle={onOpenLearningArticle}
                    align="right"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenProject}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-slate-100 bg-[#1b202b] hover:bg-[#242b3a] border border-[#2a3242] transition-colors"
              >
                <Upload className="w-4 h-4 text-slate-300 shrink-0" />
                <span>Importar Arquivo .mfs</span>
              </button>
              <button
                type="button"
                onClick={onExportMfs}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-slate-100 bg-[#1b202b] hover:bg-[#242b3a] border border-[#2a3242] transition-colors"
              >
                <Download className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Exportar Editável (.mfs)</span>
              </button>
              <button
                type="button"
                onClick={onOpenExportModal}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors"
              >
                <PackageOpen className="w-4 h-4 shrink-0" />
                <span>Exportar 3D (.glb / .gltf) e Imagens</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5 pt-2 border-t border-[#252b38]">
              <div className="text-[11px] font-semibold text-slate-400">
                Início e Aprendizagem
              </div>
              <button
                type="button"
                onClick={onOpenWelcome}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-slate-200 bg-[#181c26] hover:bg-[#222836] border border-[#262e3e] transition-colors"
              >
                <Home className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Tela Inicial e Exemplos Prontos</span>
              </button>
              <button
                type="button"
                onClick={onOpenLearningCenter}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-sky-200 bg-sky-500/12 hover:bg-sky-500/20 border border-sky-400/35 transition-colors"
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Central de Aprendizagem</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  ) : null;

  return (
    <div className="flex shrink-0 h-full">
      {swapSidePanels ? (
        <>
          {drawer}
          {rail}
        </>
      ) : (
        <>
          {rail}
          {drawer}
        </>
      )}
    </div>
  );
};
