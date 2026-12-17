import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnchorKind,
  AssetAnalysisResult,
  AssetCategoryId,
  BaseBodyPresetId,
  BlockFaceId,
  BlockSize,
  CameraPreset,
  CameraProjectionMode,
  CategorySpecificData,
  ComponentKind,
  CopiedFaceProperties,
  EntityComponent,
  EntityTemplateId,
  FaceAppearance,
  FaceCellSelectionKey,
  FaceSelectionKey,
  FaceUvConfig,
  FavoriteBrushBlockTemplate,
  FillPreserveMode,
  GltfExportOptions,
  ImageExportOptions,
  JointAxesConfig,
  JointRotationLimits,
  MfsAnchorPoint,
  MfsBaseBodyRecord,
  MfsEntityData,
  MfsGroup,
  MfsLayer,
  MfsMaterial,
  MfsMetadata,
  MfsProjectFile,
  MfsTransform,
  PaintMode,
  PaintSubTool,
  RandomBrushHitContext,
  RandomBrushPlan,
  RandomBrushSettings,
  SavedProjectRecord,
  SpatialUnitConfig,
  StudioMode,
  ToolId,
  TransformPivotMode,
  TransformSnapSettings,
  TransformSpace,
  TransformToolMode,
  Vector3Tuple,
  VoxelBlock,
  VoxelCoord,
  WorkspaceMode,
} from '../types/voxel';
import {
  applyRandomBrushPlan,
  computeRandomBrushPlan,
  createDefaultRandomBrushSettings,
  DEFAULT_FAVORITE_BRUSH_BLOCKS,
  generateInteractiveBrushSeed,
  nextDeterministicSeed,
  sanitizeBrushSeed,
} from '../voxel/randomBrush';
import {
  applyTranslationDeltaToBlocks,
  computeSelectionCenter,
  DEFAULT_TRANSFORM_SNAP_SETTINGS,
  getBlockEffectiveOrigin,
  getBlockTransformOrIdentity,
  hasBlockTransform,
  isFreeTransformedBlockWithinBounds,
  resetBlockTransform,
  sanitizeScaleValue,
  setBlockTransformFields,
} from '../voxel/blockTransform';
import {
  applyBuildBlock,
  applyEraseBlocks,
  applyEraseFaceCells,
  applyEraseFaceOverrides,
  applyFillBlockAllFaces,
  applyFillFacesWithMode,
  applyMoveBlocks,
  applyPaintBlocks,
  applyPaintFaceCells,
  applyPaintFaces,
  applyResizeBlock,
  applySetBlockCellResolution,
  applySetFaceCellResolution,
  blocksOverlap,
  clampInt,
  cloneBlockMap,
  computeFacePlacement,
  computeModelBounds,
  computeTotalUnitVolume,
  countUniqueColors,
  createBlockMapFromList,
  duplicateBlocks,
  findOverlappingBlock,
  generateBlockId,
  isBlockWithinBounds,
  MAX_BLOCK_DIM,
  mergeBlocks,
  mirrorBlockAcrossX,
  mirrorSelectionAcrossX,
  normalizeBlockSize,
  serializeBlockMap,
  subdivideBlocks,
  type BlockMap,
  type FaceSnapMode,
} from '../voxel/voxelStore';
import {
  BLOCK_FACE_IDS,
  BLOCK_FACE_SHORT_LABELS,
  clearAllBlockFaceOverrides,
  extractCopiedFaceProperties,
  faceSelectionKeyStr,
  normalizeFaceSelectionKeys,
  normalToBlockFaceId,
  resolveFaceAppearance,
} from '../voxel/facePaint';
import {
  clampCellResolution,
  cloneFaceCellGrid,
  DEFAULT_CELL_GRID_RES,
  faceCellSelectionKeyStr,
  normalizeFaceCellSelectionKeys,
  resolveCellAppearance,
} from '../voxel/faceCellPaint';
import {
  createCustomMaterial,
  createDefaultMaterials,
  DEFAULT_MATERIAL_ID,
  getMaterialById,
  normalizeHexColor,
  PRESET_PALETTE,
} from '../materials/materials';
import {
  addColorToPaletteState,
  clearRecentColorsState,
  createFavoriteSetState,
  createPaletteState,
  deleteFavoriteSetState,
  deletePaletteState,
  duplicatePaletteState,
  isColorInFavoriteSet,
  loadColorStudioState,
  recordRecentColor,
  removeColorFromPaletteState,
  renameFavoriteSetState,
  renamePaletteState,
  saveColorStudioState,
  toggleFavoriteColorInSet,
  updateColorInPaletteState,
  type ColorStudioState,
} from '../materials/colorSystem';
import {
  DEFAULT_FACE_UV,
  normalizeTextureMapId,
  sanitizeFaceUvConfig,
} from '../materials/textures';
import {
  cloneVector3,
  getAssetCategory,
  resolveCategoryData,
} from '../assets/registry';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type EditorHistory,
} from './history';
import {
  buildMfsProject,
  createDefaultLayers,
  createDefaultSpatialUnit,
  createEmptyProject,
  deleteSavedProject,
  duplicateSavedProject,
  exportToMfsJson,
  generateProjectId,
  listSavedProjects,
  parseMfsFileWithInfo,
  sanitizeFilename,
  saveProjectToLocalStorage,
  type CreateProjectOptions,
} from '../project/mfsFormat';
import type {
  BlockGizmoPreview,
  GizmoMode,
  ViewportHitInfo,
  VoxelViewportEngine,
} from '../viewport/VoxelViewportEngine';
import {
  buildSkeletonFromComponents,
  cloneAnchorPoint,
  cloneComponent,
  computeJointBindingDiagnostics,
  createEntityComponent,
  filterBlockIdsForComponent,
  getComponentDisplayName,
  isGroupBoundToComponent,
  removeComponentFromHierarchy,
  reorderComponentAmongSiblings,
  reparentComponent,
  replaceComponentGeometry,
  resolveBlockJointComponentId,
  restoreAllComponentsVisibility,
  setComponentsVisibility,
  syncGroupsWithComponents,
} from '../entity/componentSystem';
import {
  buildBaseBodyBlocksAndGroups,
  getBaseBodyPreset,
} from '../entity/baseBodies';
import { getEntityTemplate } from '../entity/entityTemplates';
import { clampJointRotation, type PoseMap } from '../entity/kinematics';
import { resolveSelectablePartId } from '../viewport/humanoidSkeletonBuilder';
import {
  exportSceneToGltfOrGlb,
  type BuiltExportStats,
} from '../export/gltfExporter';
import {
  renderVisualAssetExport,
  type RenderedImageResult,
} from '../export/imageExporter';
import type { TutorialActionEvent } from '../tutorial/types';
import type { AiApplyMode, AiGeneratedVoxelResult } from '../ai/types';
import { filterAiResultByGroups } from '../ai/voxelBlueprintCompiler';
import { mergeAiResultIntoScene } from '../ai/applyAiResult';

export interface UseVoxelEditorOptions {
  onTutorialEvent?: (event: TutorialActionEvent) => void;
}

export function useVoxelEditor(options?: UseVoxelEditorOptions) {
  const tutorialEventRef = useRef(options?.onTutorialEvent);
  tutorialEventRef.current = options?.onTutorialEvent;
  const emitTutorialEvent = useCallback((event: TutorialActionEvent) => {
    tutorialEventRef.current?.(event);
  }, []);

  const initialProject = useMemo(() => createEmptyProject('Novo Ativo'), []);

  const [projectId, setProjectId] = useState<string>(initialProject.projectId);
  const [projectName, setProjectName] = useState<string>(initialProject.projectName);
  const [assetType, setAssetTypeState] = useState<AssetCategoryId>(
    initialProject.assetType,
  );
  const [voxelUnit, setVoxelUnit] = useState<number>(initialProject.voxelUnit);
  const [spatialUnit, setSpatialUnit] = useState<SpatialUnitConfig>(
    initialProject.spatialUnit,
  );
  const [createdAt, setCreatedAt] = useState<string>(initialProject.createdAt);
  const [transform, setTransform] = useState<MfsTransform>(initialProject.transform);
  const [categoryData, setCategoryData] = useState<CategorySpecificData>(
    initialProject.metadata.categoryData,
  );
  const [projectMetadata, setProjectMetadata] = useState<MfsMetadata>(
    initialProject.metadata,
  );

  const [studioMode, setStudioMode] = useState<StudioMode>('asset');
  const [entityType, setEntityType] = useState<EntityTemplateId | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('sculpt');
  const [components, setComponents] = useState<EntityComponent[]>([]);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [isolatedComponentId, setIsolatedComponentId] = useState<string | null>(null);
  const [anchors, setAnchors] = useState<MfsAnchorPoint[]>(
    () => initialProject.metadata.anchors ?? [],
  );
  const [selectedAnchorId, setSelectedAnchorId] = useState<string | null>(null);
  const [poseRotations, setPoseRotations] = useState<PoseMap>({});
  const [showSkeletonGuide, setShowSkeletonGuide] = useState<boolean>(true);
  const [showGeometry, setShowGeometry] = useState<boolean>(true);
  const [showJoints, setShowJoints] = useState<boolean>(true);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [showConnectionPoints, setShowConnectionPoints] = useState<boolean>(true);
  const [showBindingLinks, setShowBindingLinks] = useState<boolean>(false);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');

  const [blockMap, setBlockMap] = useState<BlockMap>(() => createBlockMapFromList([]));
  const [groups, setGroups] = useState<MfsGroup[]>(() => []);
  const [layers, setLayers] = useState<MfsLayer[]>(() => createDefaultLayers());
  const [materials, setMaterials] = useState<MfsMaterial[]>(() =>
    createDefaultMaterials(),
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedFaces, setSelectedFaces] = useState<FaceSelectionKey[]>([]);
  const [baseBodies, setBaseBodies] = useState<MfsBaseBodyRecord[]>(() => []);

  const [history, setHistory] = useState<EditorHistory>(() =>
    createHistory(
      createBlockMapFromList([]),
      [],
      createDefaultLayers(),
      createDefaultMaterials(),
      [],
      100,
      [],
      initialProject.metadata.anchors ?? [],
      [],
      [],
    ),
  );

  const [activeTool, setActiveTool] = useState<ToolId>('build');
  const [buildSize, setBuildSizeState] = useState<BlockSize>({ w: 1, h: 1, d: 1 });
  const [snapMode, setSnapMode] = useState<FaceSnapMode>('cursor');
  const [proportionLock, setProportionLock] = useState<boolean>(false);

  // Per-face & per-cell painting state
  const [paintMode, setPaintMode] = useState<PaintMode>('face');
  const [paintSubTool, setPaintSubTool] = useState<PaintSubTool>('brush');
  const [activeTextureMapId, setActiveTextureMapId] = useState<string>('voxel_grid');
  const [activeFaceUv, setActiveFaceUv] = useState<FaceUvConfig>(() => ({
    ...DEFAULT_FACE_UV,
  }));
  const [copiedFaceAppearance, setCopiedFaceAppearance] =
    useState<CopiedFaceProperties | null>(null);
  const [selectedCells, setSelectedCells] = useState<FaceCellSelectionKey[]>([]);
  const [cellGridCols, setCellGridCols] = useState<number>(DEFAULT_CELL_GRID_RES);
  const [cellGridRows, setCellGridRows] = useState<number>(DEFAULT_CELL_GRID_RES);
  const [showCellGrid, setShowCellGrid] = useState<boolean>(true);
  const [fillPreserveMode, setFillPreserveMode] =
    useState<FillPreserveMode>('replace');
  const cellStrokeActiveChangedRef = useRef<boolean>(false);
  const cellStrokeAffectedCountRef = useRef<number>(0);
  const cellStrokeFirstSelectStepRef = useRef<boolean>(true);

  // Randomizer Brush state & continuous drag batching refs
  const [randomBrushSettings, setRandomBrushSettings] = useState<RandomBrushSettings>(() =>
    createDefaultRandomBrushSettings(PRESET_PALETTE[7].hex),
  );
  const [favoriteBrushBlocks, setFavoriteBrushBlocks] = useState<
    FavoriteBrushBlockTemplate[]
  >(() => {
    try {
      const raw =
        typeof window !== 'undefined' && window.localStorage
          ? window.localStorage.getItem('mythforge_random_brush_favorites_v1')
          : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to defaults
    }
    return DEFAULT_FAVORITE_BRUSH_BLOCKS;
  });
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          'mythforge_random_brush_favorites_v1',
          JSON.stringify(favoriteBrushBlocks),
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [favoriteBrushBlocks]);

  const [randomBrushHoverContext, setRandomBrushHoverContext] =
    useState<RandomBrushHitContext | null>(null);
  const [stagedRandomBrushHit, setStagedRandomBrushHit] =
    useState<RandomBrushHitContext | null>(null);
  const [lastRandomBrushRun, setLastRandomBrushRun] = useState<{
    hit: RandomBrushHitContext;
    seedUsed: number;
  } | null>(null);
  const brushDragActiveRef = useRef<boolean>(false);
  const brushDragChangedRef = useRef<boolean>(false);
  const brushDragVisitedKeysRef = useRef<Set<string>>(new Set());
  const brushDragSeedRef = useRef<number>(133742);
  const brushDragLastHitRef = useRef<RandomBrushHitContext | null>(null);
  const brushDragAffectedCountRef = useRef<number>(0);

  // Free 3D Block Transform state
  const [blockGizmoMode, setBlockGizmoMode] = useState<TransformToolMode>('translate');
  const [transformSpace, setTransformSpace] = useState<TransformSpace>('world');
  const [pivotMode, setPivotMode] = useState<TransformPivotMode>('selection_center');
  const [cursor3d, setCursor3d] = useState<Vector3Tuple>({ x: 0, y: 0, z: 0 });
  const [customPivot, setCustomPivot] = useState<Vector3Tuple>({ x: 0, y: 0, z: 0 });
  const [snapSettings, setSnapSettings] = useState<TransformSnapSettings>(
    DEFAULT_TRANSFORM_SNAP_SETTINGS,
  );
  const [marqueeMode, setMarqueeMode] = useState<boolean>(false);
  const [gizmoDragPreview, setGizmoDragPreview] = useState<BlockGizmoPreview | null>(null);

  const [activeColor, setActiveColor] = useState<string>(PRESET_PALETTE[7].hex);
  const [activeMaterialId, setActiveMaterialId] =
    useState<string>(DEFAULT_MATERIAL_ID);
  const [colorStudio, setColorStudio] = useState<ColorStudioState>(() =>
    loadColorStudioState(),
  );

  useEffect(() => {
    saveColorStudioState(colorStudio);
  }, [colorStudio]);

  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [activeLayerId, setActiveLayerId] = useState<string>('layer_main');

  const [symmetryX, setSymmetryX] = useState<boolean>(false);
  const [showPivot, setShowPivot] = useState<boolean>(false);
  const [hoverHit, setHoverHit] = useState<ViewportHitInfo | null>(null);
  const [projectionMode, setProjectionMode] =
    useState<CameraProjectionMode>('perspective');
  const [fov, setFov] = useState<number>(45);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord[]>(() =>
    listSavedProjects(),
  );
  const [openModalVisible, setOpenModalVisible] = useState<boolean>(false);
  const [newProjectModalVisible, setNewProjectModalVisible] = useState<boolean>(false);
  const [exportModalVisible, setExportModalVisible] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AssetAnalysisResult | null>(
    null,
  );
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const engineRef = useRef<VoxelViewportEngine | null>(null);

  const lockedGroupIds = useMemo(() => {
    const next = new Set(groups.filter((g) => g.locked).map((g) => g.id));
    for (const c of components) {
      if (c.locked) next.add(c.groupId);
    }
    return next;
  }, [components, groups]);
  const hiddenGroupIds = useMemo(() => {
    const next = new Set(groups.filter((g) => !g.visible).map((g) => g.id));
    for (const c of components) {
      if (!c.visible) next.add(c.groupId);
    }
    return next;
  }, [components, groups]);
  const lockedLayerIds = useMemo(
    () => new Set(layers.filter((l) => l.locked).map((l) => l.id)),
    [layers],
  );
  const hiddenLayerIds = useMemo(
    () => new Set(layers.filter((l) => !l.visible).map((l) => l.id)),
    [layers],
  );

  // Refs for stable WebGL engine callbacks
  const stateRef = useRef({
    blockMap,
    groups,
    layers,
    materials,
    selectedIds,
    selectedFaces,
    baseBodies,
    components,
    anchors,
    studioMode,
    workspaceMode,
    selectedComponentId,
    isolatedComponentId,
    history,
    activeTool,
    paintMode,
    paintSubTool,
    activeTextureMapId,
    activeFaceUv,
    cellGridCols,
    cellGridRows,
    showCellGrid,
    fillPreserveMode,
    selectedCells,
    buildSize,
    snapMode,
    activeColor,
    activeMaterialId,
    activeGroupId,
    activeLayerId,
    symmetryX,
    lockedGroupIds,
    hiddenGroupIds,
    lockedLayerIds,
    hiddenLayerIds,
    randomBrushSettings,
    favoriteBrushBlocks,
  });
  stateRef.current = {
    blockMap,
    groups,
    layers,
    materials,
    selectedIds,
    selectedFaces,
    baseBodies,
    components,
    anchors,
    studioMode,
    workspaceMode,
    selectedComponentId,
    isolatedComponentId,
    history,
    activeTool,
    paintMode,
    paintSubTool,
    activeTextureMapId,
    activeFaceUv,
    cellGridCols,
    cellGridRows,
    showCellGrid,
    fillPreserveMode,
    selectedCells,
    buildSize,
    snapMode,
    activeColor,
    activeMaterialId,
    activeGroupId,
    activeLayerId,
    symmetryX,
    lockedGroupIds,
    hiddenGroupIds,
    lockedLayerIds,
    hiddenLayerIds,
    randomBrushSettings,
    favoriteBrushBlocks,
  };

  const notifyStatus = useCallback((msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
  }, []);

  const notifyError = useCallback((msg: string) => {
    setStatusMessage(null);
    setErrorMessage(msg);
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 3500);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  useEffect(() => {
    if (!errorMessage) return;
    const t = window.setTimeout(() => setErrorMessage(null), 4500);
    return () => window.clearTimeout(t);
  }, [errorMessage]);

  const setBuildSize = useCallback((next: Partial<BlockSize>) => {
    setBuildSizeState((prev) =>
      normalizeBlockSize({
        w: next.w ?? prev.w,
        h: next.h ?? prev.h,
        d: next.d ?? prev.d,
      }),
    );
    emitTutorialEvent({ type: 'changed_build_size' });
  }, [emitTutorialEvent]);

  const recordColorUsed = useCallback((hex: string) => {
    setColorStudio((prev) => recordRecentColor(prev, hex));
  }, []);

  const selectColor = useCallback(
    (hex: string, options?: { fromSwatch?: boolean }) => {
      const normalized = normalizeHexColor(hex);
      setActiveColor(normalized);
      recordColorUsed(normalized);
      emitTutorialEvent({ type: 'selected_color' });
      if (options?.fromSwatch && stateRef.current.activeTool === 'eyedropper') {
        notifyStatus(`Cor ${normalized.toUpperCase()} capturada da amostra.`);
      }
    },
    [emitTutorialEvent, notifyStatus, recordColorUsed],
  );

  const toggleFavoriteColor = useCallback(
    (hex: string, setId?: string) => {
      const normalized = normalizeHexColor(hex);
      setColorStudio((prev) => {
        const wasFav = isColorInFavoriteSet(prev, normalized, setId);
        notifyStatus(
          wasFav
            ? `Cor ${normalized.toUpperCase()} removida dos favoritos.`
            : `Cor ${normalized.toUpperCase()} adicionada aos favoritos.`,
        );
        return toggleFavoriteColorInSet(prev, normalized, setId);
      });
    },
    [notifyStatus],
  );

  const setActiveFavoriteSet = useCallback((setId: string) => {
    setColorStudio((prev) =>
      prev.favoriteSets.some((s) => s.id === setId)
        ? { ...prev, activeFavoriteSetId: setId }
        : prev,
    );
  }, []);

  const createFavoriteSet = useCallback(
    (name: string) => {
      setColorStudio((prev) => createFavoriteSetState(prev, name));
      notifyStatus(`Conjunto de favoritos "${name.trim() || 'Novo Conjunto'}" criado.`);
    },
    [notifyStatus],
  );

  const renameFavoriteSet = useCallback(
    (setId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setColorStudio((prev) => renameFavoriteSetState(prev, setId, clean));
      notifyStatus(`Conjunto de favoritos renomeado para "${clean}".`);
    },
    [notifyStatus],
  );

  const deleteFavoriteSet = useCallback(
    (setId: string) => {
      setColorStudio((prev) => {
        if (prev.favoriteSets.length <= 1) return prev;
        notifyStatus('Conjunto de favoritos excluído.');
        return deleteFavoriteSetState(prev, setId);
      });
    },
    [notifyStatus],
  );

  const clearRecentColors = useCallback(() => {
    setColorStudio((prev) => clearRecentColorsState(prev));
    notifyStatus('Histórico de cores recentes limpo.');
  }, [notifyStatus]);

  const setActivePalette = useCallback((paletteId: string) => {
    setColorStudio((prev) =>
      prev.palettes.some((p) => p.id === paletteId)
        ? { ...prev, activePaletteId: paletteId }
        : prev,
    );
  }, []);

  const createPalette = useCallback(
    (name: string, initialColors?: string[]) => {
      const clean = name.trim();
      setColorStudio((prev) =>
        createPaletteState(prev, clean, initialColors ?? [stateRef.current.activeColor]),
      );
      notifyStatus(`Paleta "${clean || 'Minha Paleta'}" criada.`);
    },
    [notifyStatus],
  );

  const renamePalette = useCallback(
    (paletteId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setColorStudio((prev) => renamePaletteState(prev, paletteId, clean));
      notifyStatus(`Paleta renomeada para "${clean}".`);
    },
    [notifyStatus],
  );

  const duplicatePalette = useCallback(
    (paletteId: string) => {
      setColorStudio((prev) => duplicatePaletteState(prev, paletteId));
      notifyStatus('Paleta duplicada.');
    },
    [notifyStatus],
  );

  const deletePalette = useCallback(
    (paletteId: string) => {
      setColorStudio((prev) => {
        if (prev.palettes.length <= 1) return prev;
        notifyStatus('Paleta excluída.');
        return deletePaletteState(prev, paletteId);
      });
    },
    [notifyStatus],
  );

  const addColorToPalette = useCallback(
    (paletteId: string, hex: string) => {
      const normalized = normalizeHexColor(hex);
      setColorStudio((prev) => addColorToPaletteState(prev, paletteId, normalized));
      notifyStatus(`Cor ${normalized.toUpperCase()} adicionada à paleta.`);
    },
    [notifyStatus],
  );

  const updateColorInPalette = useCallback(
    (paletteId: string, index: number, hex: string) => {
      const normalized = normalizeHexColor(hex);
      setColorStudio((prev) =>
        updateColorInPaletteState(prev, paletteId, index, normalized),
      );
      notifyStatus(`Amostra atualizada para ${normalized.toUpperCase()}.`);
    },
    [notifyStatus],
  );

  const removeColorFromPalette = useCallback(
    (paletteId: string, index: number) => {
      setColorStudio((prev) => removeColorFromPaletteState(prev, paletteId, index));
      notifyStatus('Cor removida da paleta.');
    },
    [notifyStatus],
  );

  const commitSceneMutation = useCallback(
    (
      nextMap: BlockMap,
      nextGroups: MfsGroup[],
      nextLayers: MfsLayer[],
      nextMaterials: MfsMaterial[],
      nextSelectedIds: string[],
      nextComponents?: EntityComponent[],
      nextAnchors?: MfsAnchorPoint[],
      nextSelectedFaces?: FaceSelectionKey[],
      nextBaseBodies?: MfsBaseBodyRecord[],
    ) => {
      const comps = nextComponents ?? stateRef.current.components;
      const ancs = nextAnchors ?? stateRef.current.anchors;
      const bbs = nextBaseBodies ?? stateRef.current.baseBodies;
      const rawFaces = nextSelectedFaces ?? stateRef.current.selectedFaces;
      const cleanedFaces = normalizeFaceSelectionKeys(
        rawFaces.filter((f) => nextMap.has(f.blockId)),
      );
      const syncedGroups =
        comps.length > 0 ? syncGroupsWithComponents(nextGroups, comps) : nextGroups;

      setBlockMap(nextMap);
      setGroups(syncedGroups);
      setLayers(nextLayers);
      setMaterials(nextMaterials);
      setSelectedIds(nextSelectedIds);
      setSelectedFaces(cleanedFaces);
      if (nextComponents !== undefined) setComponents(comps);
      if (nextAnchors !== undefined) setAnchors(ancs);
      if (nextBaseBodies !== undefined) setBaseBodies(bbs);

      setHistory((prev) =>
        pushHistory(
          prev,
          nextMap,
          syncedGroups,
          nextLayers,
          nextMaterials,
          nextSelectedIds,
          comps,
          ancs,
          cleanedFaces,
          bbs,
        ),
      );
      setIsDirty(true);
      setAnalysisResult(null);
      setAnalysisError(null);
    },
    [],
  );

  const isBlockLocked = useCallback(
    (block: VoxelBlock, lockedGrps: Set<string>, lockedLyrs: Set<string>) => {
      if (block.groupId && lockedGrps.has(block.groupId)) return true;
      if (block.layerId && lockedLyrs.has(block.layerId)) return true;
      return false;
    },
    [],
  );

  const handleViewportAction = useCallback(
    (
      tool: ToolId,
      hit: ViewportHitInfo,
      modifiers: { shiftKey: boolean; altKey: boolean },
    ) => {
      const s = stateRef.current;
      const isEntityActive = s.studioMode === 'entity' && s.components.length > 0;
      const activeComp =
        isEntityActive && s.selectedComponentId
          ? s.components.find((c) => c.id === s.selectedComponentId) ?? null
          : null;

      if (tool === 'build') {
        if (isEntityActive) {
          if (!activeComp) {
            notifyError('Selecione uma parte do personagem para modelar.');
            return;
          }
          if (!activeComp.visible) {
            notifyError(
              `A parte "${getComponentDisplayName(activeComp)}" está oculta. Torne-a visível para modelar.`,
            );
            return;
          }
          if (activeComp.locked) {
            notifyError(`A parte "${getComponentDisplayName(activeComp)}" está bloqueada.`);
            return;
          }
        }

        const activeSubGroup = isEntityActive
          ? s.groups.find(
              (g) => g.id === s.activeGroupId && isGroupBoundToComponent(g, activeComp),
            ) ?? null
          : null;
        const effectiveGroupId = isEntityActive
          ? activeSubGroup?.id ?? activeComp!.groupId
          : s.activeGroupId;

        if (effectiveGroupId) {
          const grp = s.groups.find((g) => g.id === effectiveGroupId);
          if (grp?.locked) {
            notifyError(`O grupo "${grp.name}" está bloqueado.`);
            return;
          }
          if (grp && !grp.visible) {
            notifyError(`O grupo "${grp.name}" está oculto.`);
            return;
          }
        }
        if (s.lockedLayerIds.has(s.activeLayerId)) {
          notifyError('A camada ativa está bloqueada.');
          return;
        }

        const anchorBlock = hit.blockId ? s.blockMap.get(hit.blockId) ?? null : null;
        if (
          isEntityActive &&
          activeComp &&
          !hit.isGround &&
          anchorBlock
        ) {
          const anchorCompId = resolveBlockJointComponentId(
            anchorBlock,
            s.components,
            s.groups,
          );
          if (anchorCompId !== null && anchorCompId !== activeComp.id) {
            const otherComp = s.components.find((c) => c.id === anchorCompId);
            const otherLabel = otherComp ? getComponentDisplayName(otherComp) : 'outra parte';
            notifyError(
              `Esta face pertence a "${otherLabel}". Use Selecionar (S) ou Alt+Clique para editar "${otherLabel}".`,
            );
            return;
          }
        }

        if (
          isEntityActive &&
          activeComp &&
          !hit.isGround &&
          hit.isSkeletonSurface &&
          hit.skeletonComponentId
        ) {
          const hitPartId = resolveSelectablePartId(
            s.components,
            hit.skeletonComponentId,
            s.workspaceMode,
          );
          if (hitPartId && hitPartId !== activeComp.id) {
            const otherComp = s.components.find((c) => c.id === hitPartId);
            const otherLabel = otherComp ? getComponentDisplayName(otherComp) : 'outra parte';
            notifyError(
              `Esta região pertence a "${otherLabel}". Use Selecionar (S) ou Alt+Clique para trocar para "${otherLabel}".`,
            );
            return;
          }
        }

        const pos = computeFacePlacement({
          isGround: hit.isGround,
          hitCell: hit.hitCell,
          faceNormal: hit.faceNormal,
          anchorBlock,
          isSkeletonSurface: hit.isSkeletonSurface,
          buildSize: s.buildSize,
          snapMode: s.snapMode,
        });

        const useCenterSymmetry =
          s.symmetryX && (!isEntityActive || activeComp?.side === 'center');

        const res = applyBuildBlock(
          s.blockMap,
          pos,
          s.buildSize,
          s.activeColor,
          s.activeMaterialId,
          useCenterSymmetry,
          effectiveGroupId ?? undefined,
          s.activeLayerId,
        );

        if (res.changed) {
          let nextMap = res.nextMap;
          if (isEntityActive && s.symmetryX && activeComp?.mirrorComponentId) {
            const mirrorComp = s.components.find(
              (c) => c.id === activeComp.mirrorComponentId,
            );
            if (mirrorComp && mirrorComp.visible && !mirrorComp.locked) {
              const mirrored = mirrorBlockAcrossX({
                id: generateBlockId(),
                x: pos.x,
                y: pos.y,
                z: pos.z,
                w: s.buildSize.w,
                h: s.buildSize.h,
                d: s.buildSize.d,
                color: s.activeColor,
                materialId: s.activeMaterialId,
                groupId: mirrorComp.groupId,
                layerId: s.activeLayerId,
              });
              const primaryCandidate = nextMap.get(res.affectedIds[0]);
              if (
                isBlockWithinBounds(mirrored) &&
                (!primaryCandidate || !blocksOverlap(primaryCandidate, mirrored)) &&
                !findOverlappingBlock(nextMap, mirrored)
              ) {
                nextMap = cloneBlockMap(nextMap);
                nextMap.set(mirrored.id, mirrored);
              }
            }
          }

          recordColorUsed(s.activeColor);
          commitSceneMutation(
            nextMap,
            s.groups,
            s.layers,
            s.materials,
            [res.affectedIds[0]],
          );
          emitTutorialEvent({
            type: 'built_voxel',
            componentId: activeComp?.id ?? null,
            groupId: effectiveGroupId ?? null,
          });
        } else if (res.reason) {
          notifyError(res.reason);
        }
        return;
      }

      if (tool === 'select' && isEntityActive && hit.isSkeletonSurface && hit.skeletonComponentId) {
        const resolvedId = resolveSelectablePartId(
          s.components,
          hit.skeletonComponentId,
          s.workspaceMode,
        );
        const hitComp = resolvedId
          ? s.components.find((c) => c.id === resolvedId) ?? null
          : null;
        if (hitComp) {
          setSelectedComponentId(hitComp.id);
          setSelectedAnchorId(null);
          setActiveGroupId(hitComp.groupId);
          setSelectedIds([]);
          notifyStatus(`Parte selecionada: ${getComponentDisplayName(hitComp)}`);
          emitTutorialEvent({
            type: 'selected_component',
            componentId: hitComp.id,
            groupId: hitComp.groupId,
          });
        }
        return;
      }

      if (hit.isGround || !hit.blockId) return;
      const hitBlock = s.blockMap.get(hit.blockId);
      if (!hitBlock) return;

      if (tool === 'select') {
        const hitCompId = resolveBlockJointComponentId(
          hitBlock,
          s.components,
          s.groups,
        );
        const hitComp = hitCompId
          ? s.components.find((c) => c.id === hitCompId) ?? null
          : null;
        if (isEntityActive && hitComp && hitComp.id !== s.selectedComponentId && !modifiers.shiftKey) {
          setSelectedComponentId(hitComp.id);
          setSelectedAnchorId(null);
          const hitGroup = hitBlock.groupId
            ? s.groups.find((g) => g.id === hitBlock.groupId)
            : null;
          setActiveGroupId(
            hitGroup && isGroupBoundToComponent(hitGroup, hitComp)
              ? hitGroup.id
              : hitComp.groupId,
          );
          setSelectedIds([hitBlock.id]);
          notifyStatus(`Parte selecionada: ${getComponentDisplayName(hitComp)}`);
          emitTutorialEvent({
            type: 'selected_component',
            componentId: hitComp.id,
            groupId: hitComp.groupId,
          });
          return;
        }

        if (modifiers.shiftKey) {
          setSelectedIds((prev) =>
            prev.includes(hitBlock.id)
              ? prev.filter((id) => id !== hitBlock.id)
              : [...prev, hitBlock.id],
          );
        } else {
          setSelectedIds((prev) =>
            prev.length === 1 && prev[0] === hitBlock.id ? [] : [hitBlock.id],
          );
        }
        return;
      }

      const hitFaceId: BlockFaceId =
        hit.faceId ??
        normalToBlockFaceId(hit.faceNormal.x, hit.faceNormal.y, hit.faceNormal.z);

      if (tool === 'eyedropper') {
        if (hit.cellCoord) {
          const cellResolved = resolveCellAppearance(
            hitBlock,
            hitFaceId,
            hit.cellCoord.col,
            hit.cellCoord.row,
            s.materials,
          );
          const faceResolved = resolveFaceAppearance(hitBlock, hitFaceId, s.materials);
          selectColor(cellResolved.color);
          setActiveMaterialId(cellResolved.materialId);
          setActiveTextureMapId(faceResolved.textureMapId ?? 'voxel_grid');
          setActiveFaceUv(
            faceResolved.uv ? { ...faceResolved.uv } : { ...DEFAULT_FACE_UV },
          );
          const mat = getMaterialById(s.materials, cellResolved.materialId);
          notifyStatus(
            `Célula (${hit.cellCoord.col + 1},${hit.cellCoord.row + 1}) da face ${BLOCK_FACE_SHORT_LABELS[hitFaceId]} capturada: ${cellResolved.color.toUpperCase()} · ${mat.name}`,
          );
          return;
        }
        const resolved = resolveFaceAppearance(hitBlock, hitFaceId, s.materials);
        selectColor(resolved.color);
        setActiveMaterialId(resolved.materialId);
        setActiveTextureMapId(resolved.textureMapId ?? 'voxel_grid');
        setActiveFaceUv(resolved.uv ? { ...resolved.uv } : { ...DEFAULT_FACE_UV });
        const mat = getMaterialById(s.materials, resolved.materialId);
        notifyStatus(
          `Face ${BLOCK_FACE_SHORT_LABELS[hitFaceId]} capturada: ${resolved.color.toUpperCase()} · ${mat.name}`,
        );
        return;
      }

      if (
        tool === 'paint' &&
        (s.paintSubTool === 'select_face' ||
          (modifiers.shiftKey && s.paintMode !== 'block' && s.paintMode !== 'cell'))
      ) {
        const targetStr = faceSelectionKeyStr({ blockId: hitBlock.id, face: hitFaceId });
        if (modifiers.shiftKey || s.paintSubTool === 'select_face') {
          setSelectedFaces((prev) => {
            const exists = prev.some((item) => faceSelectionKeyStr(item) === targetStr);
            if (exists) {
              return prev.filter((item) => faceSelectionKeyStr(item) !== targetStr);
            }
            return [...prev, { blockId: hitBlock.id, face: hitFaceId }];
          });
          notifyStatus(
            `Face ${BLOCK_FACE_SHORT_LABELS[hitFaceId]} alternada na seleção.`,
          );
        }
        return;
      }

      const hitResolvedCompId = resolveBlockJointComponentId(
        hitBlock,
        s.components,
        s.groups,
      );

      if (isEntityActive) {
        if (!activeComp && hitResolvedCompId !== null) {
          notifyError('Selecione uma parte do personagem para editar.');
          return;
        }
        if (activeComp && !activeComp.visible && hitResolvedCompId === activeComp.id) {
          notifyError(`A parte "${getComponentDisplayName(activeComp)}" está oculta.`);
          return;
        }
        if (activeComp && activeComp.locked && hitResolvedCompId === activeComp.id) {
          notifyError(`A parte "${getComponentDisplayName(activeComp)}" está bloqueada.`);
          return;
        }
        if (
          activeComp &&
          hitResolvedCompId !== null &&
          hitResolvedCompId !== activeComp.id
        ) {
          const otherComp = s.components.find((c) => c.id === hitResolvedCompId);
          const otherLabel = otherComp ? getComponentDisplayName(otherComp) : 'outra parte';
          notifyError(
            `Este bloco pertence a "${otherLabel}". Selecione "${otherLabel}" (S ou Alt+Clique) para editá-lo.`,
          );
          return;
        }
      }

      if (isBlockLocked(hitBlock, s.lockedGroupIds, s.lockedLayerIds)) {
        notifyError('Este bloco pertence a um grupo ou camada bloqueada.');
        return;
      }

      const guardGroupIds = new Set(s.lockedGroupIds);
      for (const hid of s.hiddenGroupIds) guardGroupIds.add(hid);

      const scopedSelectedIds =
        isEntityActive && activeComp && hitResolvedCompId === activeComp.id
          ? filterBlockIdsForComponent(
              s.blockMap,
              s.selectedIds,
              activeComp.id,
              s.components,
              s.groups,
            )
          : s.selectedIds;

      const allowSymmetryEdit =
        s.symmetryX &&
        (!isEntityActive ||
          activeComp?.side === 'center' ||
          Boolean(activeComp?.mirrorComponentId));

      if (tool === 'erase') {
        const res = applyEraseBlocks(
          s.blockMap,
          [hitBlock.id],
          allowSymmetryEdit,
          guardGroupIds,
        );
        if (res.changed) {
          const nextSel = scopedSelectedIds.filter((id) => res.nextMap.has(id));
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            nextSel,
          );
        }
        return;
      }

      if (tool === 'paint') {
        const resolvedTex =
          s.activeTextureMapId === 'voxel_grid'
            ? undefined
            : s.activeTextureMapId === 'none'
              ? 'none'
              : s.activeTextureMapId;
        const cleanUv = sanitizeFaceUvConfig(s.activeFaceUv);
        const facePatch: FaceAppearance = {
          color: s.activeColor,
          materialId: s.activeMaterialId,
          ...(resolvedTex !== undefined ? { textureMapId: resolvedTex } : { textureMapId: null }),
          ...(cleanUv ? { uv: cleanUv } : {}),
        };

        if (s.paintSubTool === 'eraser') {
          const targets: FaceSelectionKey[] =
            s.paintMode === 'block'
              ? BLOCK_FACE_IDS.map((f) => ({ blockId: hitBlock.id, face: f }))
              : s.paintMode === 'selection' && s.selectedFaces.length > 0
                ? s.selectedFaces
                : [{ blockId: hitBlock.id, face: hitFaceId }];
          const res = applyEraseFaceOverrides(
            s.blockMap,
            targets,
            allowSymmetryEdit,
            guardGroupIds,
          );
          if (res.changed) {
            commitSceneMutation(
              res.nextMap,
              s.groups,
              s.layers,
              s.materials,
              s.selectedIds,
            );
            notifyStatus('Pintura da face restaurada para o padrão do bloco.');
          }
          return;
        }

        if (s.paintMode === 'block') {
          const res = applyFillBlockAllFaces(
            s.blockMap,
            [hitBlock.id],
            facePatch,
            s.fillPreserveMode,
            allowSymmetryEdit,
            guardGroupIds,
          );

          if (res.changed) {
            recordColorUsed(s.activeColor);
            commitSceneMutation(
              res.nextMap,
              s.groups,
              s.layers,
              s.materials,
              [hitBlock.id],
            );
            notifyStatus(
              s.fillPreserveMode === 'preserve_painted'
                ? 'Bloco preenchido preservando células pintadas.'
                : 'Todas as faces do bloco preenchidas.',
            );
            emitTutorialEvent({
              type: 'painted_or_material',
              componentId: activeComp?.id ?? null,
              groupId: hitBlock.groupId ?? null,
            });
            emitTutorialEvent({
              type: 'painted_face',
              componentId: activeComp?.id ?? null,
              groupId: hitBlock.groupId ?? null,
            });
          }
          return;
        }

        if (s.paintMode === 'selection') {
          const targets =
            s.selectedFaces.length > 0
              ? s.selectedFaces
              : [{ blockId: hitBlock.id, face: hitFaceId }];
          const res = applyFillFacesWithMode(
            s.blockMap,
            targets,
            facePatch,
            s.fillPreserveMode,
            allowSymmetryEdit,
            guardGroupIds,
          );
          if (res.changed) {
            recordColorUsed(s.activeColor);
            commitSceneMutation(
              res.nextMap,
              s.groups,
              s.layers,
              s.materials,
              s.selectedIds,
            );
            notifyStatus(`Pintura aplicada a ${targets.length} face(s).`);
            emitTutorialEvent({
              type: 'painted_or_material',
              componentId: activeComp?.id ?? null,
              groupId: hitBlock.groupId ?? null,
            });
            emitTutorialEvent({
              type: 'painted_face',
              componentId: activeComp?.id ?? null,
              groupId: hitBlock.groupId ?? null,
            });
          }
          return;
        }

        // Fill subtool or Face mode: fill the clicked face (honoring fillPreserveMode)
        const res = applyFillFacesWithMode(
          s.blockMap,
          [{ blockId: hitBlock.id, face: hitFaceId }],
          facePatch,
          s.fillPreserveMode,
          allowSymmetryEdit,
          guardGroupIds,
        );
        if (res.changed) {
          recordColorUsed(s.activeColor);
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            [hitBlock.id],
          );
          notifyStatus(
            s.fillPreserveMode === 'preserve_painted'
              ? `Face ${BLOCK_FACE_SHORT_LABELS[hitFaceId]} preenchida preservando células pintadas.`
              : `Face ${BLOCK_FACE_SHORT_LABELS[hitFaceId]} preenchida.`,
          );
          emitTutorialEvent({
            type: 'painted_or_material',
            componentId: activeComp?.id ?? null,
            groupId: hitBlock.groupId ?? null,
          });
          emitTutorialEvent({
            type: 'painted_face',
            componentId: activeComp?.id ?? null,
            groupId: hitBlock.groupId ?? null,
          });
        }
        return;
      }

      if (tool === 'move') {
        const targets = scopedSelectedIds.includes(hitBlock.id)
          ? scopedSelectedIds
          : [hitBlock.id];
        const sign = modifiers.shiftKey ? -1 : 1;
        const delta: VoxelCoord = {
          x: hit.faceNormal.x * sign,
          y: hit.faceNormal.y * sign,
          z: hit.faceNormal.z * sign,
        };
        const res = applyMoveBlocks(
          s.blockMap,
          targets,
          delta,
          allowSymmetryEdit,
          guardGroupIds,
        );
        if (res.changed) {
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            targets,
          );
        } else if (res.reason) {
          notifyError(res.reason);
        }
        return;
      }

      if (tool === 'resize') {
        const dir = modifiers.shiftKey ? -1 : 1;
        const patch: Partial<Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>> = {};
        if (hit.faceNormal.x > 0) {
          patch.w = hitBlock.w + dir;
        } else if (hit.faceNormal.x < 0) {
          if (hitBlock.w + dir >= 1) {
            patch.x = hitBlock.x - dir;
            patch.w = hitBlock.w + dir;
          }
        } else if (hit.faceNormal.y > 0) {
          patch.h = hitBlock.h + dir;
        } else if (hit.faceNormal.y < 0) {
          if (hitBlock.h + dir >= 1) {
            patch.y = hitBlock.y - dir;
            patch.h = hitBlock.h + dir;
          }
        } else if (hit.faceNormal.z > 0) {
          patch.d = hitBlock.d + dir;
        } else if (hit.faceNormal.z < 0) {
          if (hitBlock.d + dir >= 1) {
            patch.z = hitBlock.z - dir;
            patch.d = hitBlock.d + dir;
          }
        }

        const res = applyResizeBlock(
          s.blockMap,
          hitBlock.id,
          patch,
          allowSymmetryEdit,
          guardGroupIds,
        );
        if (res.changed) {
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            [hitBlock.id],
          );
          emitTutorialEvent({ type: 'resized_block' });
        } else if (res.reason) {
          notifyError(res.reason);
        }
        return;
      }

      if (tool === 'subdivide') {
        const targets = scopedSelectedIds.includes(hitBlock.id)
          ? scopedSelectedIds
          : [hitBlock.id];
        const res = subdivideBlocks(
          s.blockMap,
          targets,
          allowSymmetryEdit,
          guardGroupIds,
        );
        if (res.changed) {
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            res.affectedIds,
          );
          notifyStatus(`Subdividido em ${res.affectedIds.length} blocos.`);
        } else if (res.reason) {
          notifyError(res.reason);
        }
        return;
      }

      if (tool === 'merge') {
        const nextSelection = scopedSelectedIds.includes(hitBlock.id)
          ? scopedSelectedIds
          : [...scopedSelectedIds, hitBlock.id];

        if (nextSelection.length < 2) {
          setSelectedIds(nextSelection);
          notifyStatus('Selecione outro bloco adjacente da mesma parte para unir.');
          return;
        }

        const res = mergeBlocks(s.blockMap, nextSelection, guardGroupIds);
        if (res.changed) {
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            res.affectedIds,
          );
          notifyStatus(`Blocos unidos em ${res.affectedIds.length} volume(s).`);
        } else {
          setSelectedIds(modifiers.shiftKey ? nextSelection : [hitBlock.id]);
          if (res.reason) notifyError(res.reason);
        }
        return;
      }

      if (tool === 'duplicate') {
        const targets = scopedSelectedIds.includes(hitBlock.id)
          ? scopedSelectedIds
          : [hitBlock.id];
        const res = duplicateBlocks(s.blockMap, targets);
        if (res.changed) {
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            res.affectedIds,
          );
          notifyStatus('Seleção duplicada.');
        } else if (res.reason) {
          notifyError(res.reason);
        }
        return;
      }

      if (tool === 'mirror') {
        const targets = scopedSelectedIds.includes(hitBlock.id)
          ? scopedSelectedIds
          : [hitBlock.id];
        const res = mirrorSelectionAcrossX(s.blockMap, targets);
        if (res.changed) {
          let nextMap = res.nextMap;
          if (isEntityActive && activeComp?.mirrorComponentId) {
            const mirrorComp = s.components.find(
              (c) => c.id === activeComp.mirrorComponentId,
            );
            if (mirrorComp) {
              nextMap = cloneBlockMap(res.nextMap);
              for (const newId of res.affectedIds) {
                const nb = nextMap.get(newId);
                if (nb) nextMap.set(newId, { ...nb, groupId: mirrorComp.groupId });
              }
            }
          }
          commitSceneMutation(
            nextMap,
            s.groups,
            s.layers,
            s.materials,
            res.affectedIds,
          );
          notifyStatus('Espelhamento no eixo X aplicado.');
        } else if (res.reason) {
          notifyError(res.reason);
        }
      }
    },
    [commitSceneMutation, isBlockLocked, notifyError, notifyStatus, selectColor],
  );

  const activeEntityComponent = useMemo(() => {
    if (studioMode !== 'entity' || components.length === 0 || !selectedComponentId) {
      return null;
    }
    return components.find((c) => c.id === selectedComponentId) ?? null;
  }, [components, selectedComponentId, studioMode]);

  const effectiveSelectedIds = useMemo(
    () => selectedIds.filter((id) => blockMap.has(id)),
    [blockMap, selectedIds],
  );

  // Selection Inspector Operations
  const primarySelectedBlock: VoxelBlock | null = useMemo(() => {
    if (effectiveSelectedIds.length === 0) return null;
    return blockMap.get(effectiveSelectedIds[0]) ?? null;
  }, [blockMap, effectiveSelectedIds]);

  const updateSelectedGeometry = useCallback(
    (field: 'x' | 'y' | 'z' | 'w' | 'h' | 'd', rawValue: number) => {
      if (!primarySelectedBlock || !Number.isFinite(rawValue)) return;
      if (activeEntityComponent && (!activeEntityComponent.visible || activeEntityComponent.locked)) {
        notifyError(
          `A parte "${getComponentDisplayName(activeEntityComponent)}" não pode ser editada agora.`,
        );
        return;
      }

      if (
        (field === 'x' || field === 'y' || field === 'z') &&
        (hasBlockTransform(primarySelectedBlock) || !Number.isInteger(rawValue))
      ) {
        const curOrigin = getBlockEffectiveOrigin(primarySelectedBlock);
        const delta = rawValue - curOrigin[field];
        const nextMap = cloneBlockMap(blockMap);
        let changed = false;
        const targets = effectiveSelectedIds.length > 0 ? effectiveSelectedIds : [primarySelectedBlock.id];
        for (const id of targets) {
          const blk = nextMap.get(id);
          if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
          const o = getBlockEffectiveOrigin(blk);
          const updated = setBlockTransformFields(blk, {
            origin: { ...o, [field]: o[field] + delta },
          });
          if (isFreeTransformedBlockWithinBounds(updated)) {
            nextMap.set(id, updated);
            changed = true;
          }
        }
        if (changed) {
          commitSceneMutation(nextMap, groups, layers, materials, effectiveSelectedIds);
        }
        return;
      }

      const patch: Partial<Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>> = {};

      if (field === 'x' || field === 'y' || field === 'z') {
        patch[field] = Math.round(rawValue);
      } else {
        const nextVal = clampInt(rawValue, 1, MAX_BLOCK_DIM);
        if (proportionLock) {
          const oldVal = primarySelectedBlock[field];
          const ratio = nextVal / Math.max(1, oldVal);
          patch.w =
            field === 'w'
              ? nextVal
              : clampInt(primarySelectedBlock.w * ratio, 1, MAX_BLOCK_DIM);
          patch.h =
            field === 'h'
              ? nextVal
              : clampInt(primarySelectedBlock.h * ratio, 1, MAX_BLOCK_DIM);
          patch.d =
            field === 'd'
              ? nextVal
              : clampInt(primarySelectedBlock.d * ratio, 1, MAX_BLOCK_DIM);
        } else {
          patch[field] = nextVal;
        }
      }

      const allowSymmetry =
        symmetryX &&
        (!activeEntityComponent ||
          activeEntityComponent.side === 'center' ||
          Boolean(activeEntityComponent.mirrorComponentId));

      const res = applyResizeBlock(
        blockMap,
        primarySelectedBlock.id,
        patch,
        allowSymmetry,
        lockedGroupIds,
      );
      if (res.changed) {
        commitSceneMutation(res.nextMap, groups, layers, materials, effectiveSelectedIds);
        if (field === 'w' || field === 'h' || field === 'd') {
          emitTutorialEvent({ type: 'resized_block' });
        }
      } else if (res.reason) {
        notifyError(res.reason);
      }
    },
    [
      activeEntityComponent,
      blockMap,
      commitSceneMutation,
      effectiveSelectedIds,
      emitTutorialEvent,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyError,
      primarySelectedBlock,
      proportionLock,
      symmetryX,
    ],
  );

  const stepSelectedPosition = useCallback(
    (dx: number, dy: number, dz: number) => {
      if (effectiveSelectedIds.length === 0) return;
      if (activeEntityComponent && (!activeEntityComponent.visible || activeEntityComponent.locked)) {
        notifyError(
          `A parte "${getComponentDisplayName(activeEntityComponent)}" não pode ser editada agora.`,
        );
        return;
      }

      const anyTransformed = effectiveSelectedIds.some((id) => {
        const b = blockMap.get(id);
        return b ? hasBlockTransform(b) : false;
      });

      if (anyTransformed || !Number.isInteger(dx) || !Number.isInteger(dy) || !Number.isInteger(dz)) {
        const nextMap = cloneBlockMap(blockMap);
        const targets: VoxelBlock[] = [];
        for (const id of effectiveSelectedIds) {
          const b = nextMap.get(id);
          if (b && !isBlockLocked(b, lockedGroupIds, lockedLayerIds)) {
            targets.push(b);
          }
        }
        const moved = applyTranslationDeltaToBlocks(targets, { x: dx, y: dy, z: dz });
        let changed = false;
        for (const b of moved) {
          if (isFreeTransformedBlockWithinBounds(b)) {
            nextMap.set(b.id, b);
            changed = true;
          }
        }
        if (changed) {
          commitSceneMutation(nextMap, groups, layers, materials, effectiveSelectedIds);
        }
        return;
      }

      const allowSymmetry =
        symmetryX &&
        (!activeEntityComponent ||
          activeEntityComponent.side === 'center' ||
          Boolean(activeEntityComponent.mirrorComponentId));
      const res = applyMoveBlocks(
        blockMap,
        effectiveSelectedIds,
        { x: dx, y: dy, z: dz },
        allowSymmetry,
        lockedGroupIds,
      );
      if (res.changed) {
        commitSceneMutation(res.nextMap, groups, layers, materials, effectiveSelectedIds);
      } else if (res.reason) {
        notifyError(res.reason);
      }
    },
    [
      activeEntityComponent,
      blockMap,
      commitSceneMutation,
      effectiveSelectedIds,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyError,
      symmetryX,
    ],
  );

  const commitFreeBlockTransforms = useCallback(
    (updatedBlocks: VoxelBlock[]) => {
      if (updatedBlocks.length === 0) return;
      const s = stateRef.current;
      const nextMap = cloneBlockMap(s.blockMap);
      let changed = false;
      for (const blk of updatedBlocks) {
        const existing = nextMap.get(blk.id);
        if (!existing || isBlockLocked(existing, s.lockedGroupIds, s.lockedLayerIds)) continue;
        if (!isFreeTransformedBlockWithinBounds(blk)) {
          notifyError('Transformação fora dos limites permitidos da área de trabalho.');
          return;
        }
        nextMap.set(blk.id, blk);
        changed = true;
      }
      if (changed) {
        commitSceneMutation(nextMap, s.groups, s.layers, s.materials, s.selectedIds);
      }
    },
    [commitSceneMutation, isBlockLocked, notifyError],
  );

  const updateSelectedTransform = useCallback(
    (kind: 'pos' | 'rot' | 'scale', axis: 'x' | 'y' | 'z', rawValue: number) => {
      if (!primarySelectedBlock || !Number.isFinite(rawValue)) return;
      if (activeEntityComponent && (!activeEntityComponent.visible || activeEntityComponent.locked)) {
        notifyError(
          `A parte "${getComponentDisplayName(activeEntityComponent)}" não pode ser editada agora.`,
        );
        return;
      }

      const curOrigin = getBlockEffectiveOrigin(primarySelectedBlock);
      const curTransform = getBlockTransformOrIdentity(primarySelectedBlock);
      const targets =
        effectiveSelectedIds.length > 0 ? effectiveSelectedIds : [primarySelectedBlock.id];
      const nextMap = cloneBlockMap(blockMap);
      let changed = false;

      if (kind === 'pos') {
        const delta = rawValue - curOrigin[axis];
        for (const id of targets) {
          const blk = nextMap.get(id);
          if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
          const o = getBlockEffectiveOrigin(blk);
          const updated = setBlockTransformFields(blk, {
            origin: { ...o, [axis]: o[axis] + delta },
          });
          if (isFreeTransformedBlockWithinBounds(updated)) {
            nextMap.set(id, updated);
            changed = true;
          }
        }
      } else if (kind === 'rot') {
        const delta = rawValue - curTransform.rotation[axis];
        for (const id of targets) {
          const blk = nextMap.get(id);
          if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
          const t = getBlockTransformOrIdentity(blk);
          const updated = setBlockTransformFields(blk, {
            rotation: { ...t.rotation, [axis]: t.rotation[axis] + delta },
          });
          if (isFreeTransformedBlockWithinBounds(updated)) {
            nextMap.set(id, updated);
            changed = true;
          }
        }
      } else if (kind === 'scale') {
        const safeNext = sanitizeScaleValue(rawValue);
        const ratio = safeNext / Math.max(0.05, curTransform.scale[axis]);
        for (const id of targets) {
          const blk = nextMap.get(id);
          if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
          const t = getBlockTransformOrIdentity(blk);
          const nextScale = proportionLock
            ? {
                x: sanitizeScaleValue(t.scale.x * ratio),
                y: sanitizeScaleValue(t.scale.y * ratio),
                z: sanitizeScaleValue(t.scale.z * ratio),
              }
            : {
                ...t.scale,
                [axis]: id === primarySelectedBlock.id ? safeNext : sanitizeScaleValue(t.scale[axis] * ratio),
              };
          const updated = setBlockTransformFields(blk, { scale: nextScale });
          if (isFreeTransformedBlockWithinBounds(updated)) {
            nextMap.set(id, updated);
            changed = true;
          }
        }
      }

      if (changed) {
        commitSceneMutation(nextMap, groups, layers, materials, effectiveSelectedIds);
      }
    },
    [
      activeEntityComponent,
      blockMap,
      commitSceneMutation,
      effectiveSelectedIds,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyError,
      primarySelectedBlock,
      proportionLock,
    ],
  );

  const resetSelectedTransform = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const nextMap = cloneBlockMap(blockMap);
    let changed = false;
    for (const id of effectiveSelectedIds) {
      const blk = nextMap.get(id);
      if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
      if (hasBlockTransform(blk)) {
        nextMap.set(id, resetBlockTransform(blk));
        changed = true;
      }
    }
    if (changed) {
      commitSceneMutation(nextMap, groups, layers, materials, effectiveSelectedIds);
      notifyStatus('Transformação 3D redefinida.');
    }
  }, [
    blockMap,
    commitSceneMutation,
    effectiveSelectedIds,
    groups,
    isBlockLocked,
    layers,
    lockedGroupIds,
    lockedLayerIds,
    materials,
    notifyStatus,
  ]);

  const handleMarqueeSelect = useCallback(
    (hitIds: string[], additive: boolean) => {
      const s = stateRef.current;
      const isEntityActive = s.studioMode === 'entity' && s.components.length > 0;
      const activeComp =
        isEntityActive && s.selectedComponentId
          ? s.components.find((c) => c.id === s.selectedComponentId) ?? null
          : null;

      let scopedHits = hitIds.filter((id) => {
        const b = s.blockMap.get(id);
        return Boolean(b && !isBlockLocked(b, s.lockedGroupIds, s.lockedLayerIds));
      });

      if (isEntityActive && activeComp) {
        const sameCompHits = filterBlockIdsForComponent(
          s.blockMap,
          scopedHits,
          activeComp.id,
          s.components,
          s.groups,
        );
        if (sameCompHits.length > 0 || scopedHits.length === 0) {
          scopedHits = sameCompHits;
        } else if (!additive) {
          // Switch active part if marquee cleanly hit another bound part
          const firstBlk = s.blockMap.get(scopedHits[0]);
          const hitCompId = firstBlk
            ? resolveBlockJointComponentId(firstBlk, s.components, s.groups)
            : null;
          const hitComp = hitCompId
            ? s.components.find((c) => c.id === hitCompId) ?? null
            : null;
          if (hitComp) {
            setSelectedComponentId(hitComp.id);
            setActiveGroupId(hitComp.groupId);
            scopedHits = filterBlockIdsForComponent(
              s.blockMap,
              scopedHits,
              hitComp.id,
              s.components,
              s.groups,
            );
          }
        }
      }

      if (additive) {
        setSelectedIds((prev) => {
          const merged = new Set(prev);
          for (const id of scopedHits) merged.add(id);
          return Array.from(merged);
        });
      } else {
        setSelectedIds(scopedHits);
      }

      if (scopedHits.length > 0) {
        notifyStatus(`${scopedHits.length} bloco(s) selecionados por área.`);
      }
    },
    [isBlockLocked, notifyStatus],
  );

  const deselectBlockId = useCallback((blockId: string) => {
    setSelectedIds((prev) => prev.filter((id) => id !== blockId));
  }, []);

  const clearBlockSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const snapCursor3dToSelection = useCallback(() => {
    const selected: VoxelBlock[] = [];
    for (const id of effectiveSelectedIds) {
      const b = blockMap.get(id);
      if (b) selected.push(b);
    }
    const center =
      selected.length > 0 ? computeSelectionCenter(selected) : { x: 0, y: 0, z: 0 };
    const rounded = {
      x: Math.round(center.x * 100) / 100,
      y: Math.round(center.y * 100) / 100,
      z: Math.round(center.z * 100) / 100,
    };
    setCursor3d(rounded);
    notifyStatus(`Cursor 3D posicionado em (${rounded.x}, ${rounded.y}, ${rounded.z}).`);
  }, [blockMap, effectiveSelectedIds, notifyStatus]);

  const snapCustomPivotToSelection = useCallback(() => {
    const selected: VoxelBlock[] = [];
    for (const id of effectiveSelectedIds) {
      const b = blockMap.get(id);
      if (b) selected.push(b);
    }
    const center =
      selected.length > 0 ? computeSelectionCenter(selected) : { x: 0, y: 0, z: 0 };
    const rounded = {
      x: Math.round(center.x * 100) / 100,
      y: Math.round(center.y * 100) / 100,
      z: Math.round(center.z * 100) / 100,
    };
    setCustomPivot(rounded);
    notifyStatus(`Pivô customizado em (${rounded.x}, ${rounded.y}, ${rounded.z}).`);
  }, [blockMap, effectiveSelectedIds, notifyStatus]);

  const selectTransformGizmoTool = useCallback((mode: TransformToolMode) => {
    setBlockGizmoMode(mode);
    if (stateRef.current.workspaceMode === 'sculpt') {
      setActiveTool('select');
    } else if (stateRef.current.workspaceMode === 'pivot' && mode !== 'scale') {
      setGizmoMode(mode);
    }
  }, []);

  const stepSelectedSize = useCallback(
    (axis: 'w' | 'h' | 'd', delta: number) => {
      if (!primarySelectedBlock) return;
      updateSelectedGeometry(axis, primarySelectedBlock[axis] + delta);
    },
    [primarySelectedBlock, updateSelectedGeometry],
  );

  const addAdjacentToSelected = useCallback(
    (normal: VoxelCoord) => {
      if (!primarySelectedBlock) return;
      if (activeEntityComponent && (!activeEntityComponent.visible || activeEntityComponent.locked)) {
        notifyError(
          `A parte "${getComponentDisplayName(activeEntityComponent)}" não pode ser editada agora.`,
        );
        return;
      }
      const activeBoundSubGroup =
        activeEntityComponent &&
        groups.find(
          (g) =>
            g.id === activeGroupId &&
            isGroupBoundToComponent(g, activeEntityComponent),
        );
      const targetGroupId = activeEntityComponent
        ? activeBoundSubGroup?.id ?? activeEntityComponent.groupId
        : activeGroupId;
      const pos = computeFacePlacement({
        isGround: false,
        hitCell: {
          x: primarySelectedBlock.x + Math.floor(primarySelectedBlock.w / 2),
          y: primarySelectedBlock.y + Math.floor(primarySelectedBlock.h / 2),
          z: primarySelectedBlock.z + Math.floor(primarySelectedBlock.d / 2),
        },
        faceNormal: normal,
        anchorBlock: primarySelectedBlock,
        buildSize,
        snapMode: 'center',
      });
      const useCenterSym = symmetryX && (!activeEntityComponent || activeEntityComponent.side === 'center');
      const res = applyBuildBlock(
        blockMap,
        pos,
        buildSize,
        activeColor,
        activeMaterialId,
        useCenterSym,
        targetGroupId ?? undefined,
        activeLayerId,
      );
      if (res.changed) {
        recordColorUsed(activeColor);
        commitSceneMutation(
          res.nextMap,
          groups,
          layers,
          materials,
          [res.affectedIds[0]],
        );
        emitTutorialEvent({
          type: 'built_voxel',
          componentId: activeEntityComponent?.id ?? null,
          groupId: targetGroupId ?? null,
        });
      } else if (res.reason) {
        notifyError(res.reason);
      }
    },
    [
      activeColor,
      activeEntityComponent,
      activeGroupId,
      activeLayerId,
      activeMaterialId,
      blockMap,
      buildSize,
      commitSceneMutation,
      groups,
      layers,
      materials,
      notifyError,
      primarySelectedBlock,
      symmetryX,
    ],
  );

  const paintSelectedBlocks = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const allowSym =
      symmetryX &&
      (!activeEntityComponent ||
        activeEntityComponent.side === 'center' ||
        Boolean(activeEntityComponent.mirrorComponentId));
    const res = applyPaintBlocks(
      blockMap,
      effectiveSelectedIds,
      activeColor,
      activeMaterialId,
      allowSym,
      lockedGroupIds,
    );
    if (res.changed) {
      recordColorUsed(activeColor);
      commitSceneMutation(res.nextMap, groups, layers, materials, effectiveSelectedIds);
      emitTutorialEvent({ type: 'painted_or_material' });
    }
  }, [
    activeColor,
    activeEntityComponent,
    activeMaterialId,
    blockMap,
    commitSceneMutation,
    effectiveSelectedIds,
    groups,
    layers,
    lockedGroupIds,
    materials,
    symmetryX,
  ]);

  const deleteSelectedBlocks = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const allowSym =
      symmetryX &&
      (!activeEntityComponent ||
        activeEntityComponent.side === 'center' ||
        Boolean(activeEntityComponent.mirrorComponentId));
    const res = applyEraseBlocks(
      blockMap,
      effectiveSelectedIds,
      allowSym,
      lockedGroupIds,
    );
    if (res.changed) {
      commitSceneMutation(res.nextMap, groups, layers, materials, []);
    }
  }, [
    activeEntityComponent,
    blockMap,
    commitSceneMutation,
    effectiveSelectedIds,
    groups,
    layers,
    lockedGroupIds,
    materials,
    symmetryX,
  ]);

  const subdivideSelected = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const allowSym =
      symmetryX &&
      (!activeEntityComponent ||
        activeEntityComponent.side === 'center' ||
        Boolean(activeEntityComponent.mirrorComponentId));
    const res = subdivideBlocks(
      blockMap,
      effectiveSelectedIds,
      allowSym,
      lockedGroupIds,
    );
    if (res.changed) {
      commitSceneMutation(
        res.nextMap,
        groups,
        layers,
        materials,
        res.affectedIds,
      );
      notifyStatus(`Subdividido em ${res.affectedIds.length} blocos.`);
    } else if (res.reason) {
      notifyError(res.reason);
    }
  }, [
    activeEntityComponent,
    blockMap,
    commitSceneMutation,
    effectiveSelectedIds,
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyError,
    notifyStatus,
    symmetryX,
  ]);

  const mergeSelected = useCallback(() => {
    if (effectiveSelectedIds.length < 2) {
      notifyError('Selecione 2 ou mais blocos compatíveis (Shift+Clique) na mesma parte para unir.');
      return;
    }
    const res = mergeBlocks(blockMap, effectiveSelectedIds, lockedGroupIds);
    if (res.changed) {
      commitSceneMutation(
        res.nextMap,
        groups,
        layers,
        materials,
        res.affectedIds,
      );
      notifyStatus(`Blocos unidos em ${res.affectedIds.length} volume(s).`);
    } else if (res.reason) {
      notifyError(res.reason);
    }
  }, [
    blockMap,
    commitSceneMutation,
    effectiveSelectedIds,
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyError,
    notifyStatus,
  ]);

  const duplicateSelected = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const res = duplicateBlocks(blockMap, effectiveSelectedIds);
    if (res.changed) {
      commitSceneMutation(
        res.nextMap,
        groups,
        layers,
        materials,
        res.affectedIds,
      );
      notifyStatus(`Duplicado (${res.affectedIds.length} bloco(s)).`);
    } else if (res.reason) {
      notifyError(res.reason);
    }
  }, [
    blockMap,
    commitSceneMutation,
    effectiveSelectedIds,
    groups,
    layers,
    materials,
    notifyError,
    notifyStatus,
  ]);

  const mirrorSelected = useCallback(() => {
    if (effectiveSelectedIds.length === 0) return;
    const res = mirrorSelectionAcrossX(blockMap, effectiveSelectedIds);
    if (res.changed) {
      let nextMap = res.nextMap;
      if (activeEntityComponent?.mirrorComponentId) {
        const mirrorComp = components.find(
          (c) => c.id === activeEntityComponent.mirrorComponentId,
        );
        if (mirrorComp) {
          nextMap = cloneBlockMap(res.nextMap);
          for (const newId of res.affectedIds) {
            const nb = nextMap.get(newId);
            if (nb) nextMap.set(newId, { ...nb, groupId: mirrorComp.groupId });
          }
        }
      }
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        res.affectedIds,
      );
      notifyStatus(`Espelhado (${res.affectedIds.length} bloco(s)).`);
    } else if (res.reason) {
      notifyError(res.reason);
    }
  }, [
    activeEntityComponent,
    blockMap,
    commitSceneMutation,
    components,
    effectiveSelectedIds,
    groups,
    layers,
    materials,
    notifyError,
    notifyStatus,
  ]);

  // Materials Operations
  const updateMaterial = useCallback(
    (materialId: string, patch: Partial<MfsMaterial>) => {
      const nextMaterials = materials.map((m) =>
        m.id === materialId ? { ...m, ...patch } : m,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        nextMaterials,
        selectedIds,
      );
    },
    [blockMap, commitSceneMutation, groups, layers, materials, selectedIds],
  );

  const addCustomMaterial = useCallback(
    (name: string) => {
      const created = createCustomMaterial(name, activeColor);
      const nextMaterials = [...materials, created];
      setActiveMaterialId(created.id);
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        nextMaterials,
        selectedIds,
      );
      notifyStatus(`Material "${created.name}" criado.`);
    },
    [
      activeColor,
      blockMap,
      commitSceneMutation,
      groups,
      layers,
      materials,
      notifyStatus,
      selectedIds,
    ],
  );

  const applyMaterialToSelected = useCallback(
    (materialId: string) => {
      setActiveMaterialId(materialId);
      if (effectiveSelectedIds.length === 0) return;
      const nextMap = new Map(blockMap);
      let changed = false;
      for (const id of effectiveSelectedIds) {
        const b = nextMap.get(id);
        if (!b || isBlockLocked(b, lockedGroupIds, lockedLayerIds)) continue;
        if (b.materialId !== materialId) {
          nextMap.set(id, { ...b, materialId });
          changed = true;
        }
      }
      if (changed) {
        commitSceneMutation(nextMap, groups, layers, materials, effectiveSelectedIds);
        emitTutorialEvent({ type: 'painted_or_material' });
      }
    },
    [
      blockMap,
      commitSceneMutation,
      effectiveSelectedIds,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
    ],
  );

  // Groups & Layers Operations
  const createGroup = useCallback(
    (name?: string) => {
      const id = `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const nextGroup: MfsGroup = {
        id,
        name: (name || `Grupo ${groups.length + 1}`).trim(),
        visible: true,
        locked: false,
        layerId: activeLayerId,
      };
      const nextGroups = [...groups, nextGroup];

      // Assign selected blocks to the newly created group if any
      const nextMap = new Map(blockMap);
      for (const sid of selectedIds) {
        const b = nextMap.get(sid);
        if (b && !isBlockLocked(b, lockedGroupIds, lockedLayerIds)) {
          nextMap.set(sid, { ...b, groupId: id });
        }
      }

      setActiveGroupId(id);
      commitSceneMutation(nextMap, nextGroups, layers, materials, selectedIds);
      notifyStatus(`Grupo "${nextGroup.name}" criado.`);
      emitTutorialEvent({ type: 'created_group', groupId: id });
    },
    [
      activeLayerId,
      blockMap,
      commitSceneMutation,
      emitTutorialEvent,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyStatus,
      selectedIds,
    ],
  );

  const renameGroup = useCallback(
    (groupId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const nextGroups = groups.map((g) =>
        g.id === groupId ? { ...g, name: trimmed } : g,
      );
      commitSceneMutation(blockMap, nextGroups, layers, materials, selectedIds);
    },
    [blockMap, commitSceneMutation, groups, layers, materials, selectedIds],
  );

  const reorderGroup = useCallback(
    (groupId: string, direction: -1 | 1) => {
      const idx = groups.findIndex((g) => g.id === groupId);
      if (idx < 0) return;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= groups.length) return;
      const nextGroups = [...groups];
      const [moved] = nextGroups.splice(idx, 1);
      nextGroups.splice(targetIdx, 0, moved);
      commitSceneMutation(blockMap, nextGroups, layers, materials, selectedIds);
    },
    [blockMap, commitSceneMutation, groups, layers, materials, selectedIds],
  );

  const toggleGroupVisible = useCallback(
    (groupId: string) => {
      const nextGroups = groups.map((g) =>
        g.id === groupId ? { ...g, visible: !g.visible } : g,
      );
      commitSceneMutation(blockMap, nextGroups, layers, materials, selectedIds);
    },
    [blockMap, commitSceneMutation, groups, layers, materials, selectedIds],
  );

  const toggleGroupLocked = useCallback(
    (groupId: string) => {
      const nextGroups = groups.map((g) =>
        g.id === groupId ? { ...g, locked: !g.locked } : g,
      );
      commitSceneMutation(blockMap, nextGroups, layers, materials, selectedIds);
    },
    [blockMap, commitSceneMutation, groups, layers, materials, selectedIds],
  );

  const selectGroupBlocks = useCallback(
    (groupId: string) => {
      const ids: string[] = [];
      for (const b of blockMap.values()) {
        if (b.groupId === groupId) ids.push(b.id);
      }
      setActiveGroupId(groupId);
      setSelectedIds(ids);
      notifyStatus(`${ids.length} bloco(s) selecionados no grupo.`);
    },
    [blockMap, notifyStatus],
  );

  const assignSelectedToGroup = useCallback(
    (groupId: string | null) => {
      if (selectedIds.length === 0) return;
      const nextMap = new Map(blockMap);
      let changed = false;
      for (const id of selectedIds) {
        const b = nextMap.get(id);
        if (!b || isBlockLocked(b, lockedGroupIds, lockedLayerIds)) continue;
        const nextBlock: VoxelBlock = { ...b };
        if (groupId) nextBlock.groupId = groupId;
        else delete nextBlock.groupId;
        nextMap.set(id, nextBlock);
        changed = true;
      }
      if (changed) {
        commitSceneMutation(nextMap, groups, layers, materials, selectedIds);
        notifyStatus(groupId ? 'Seleção associada ao grupo.' : 'Seleção removida do grupo.');
      }
    },
    [
      blockMap,
      commitSceneMutation,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyStatus,
      selectedIds,
    ],
  );

  const moveGroupBlocks = useCallback(
    (groupId: string, delta: VoxelCoord) => {
      const grp = groups.find((g) => g.id === groupId);
      if (grp?.locked) {
        notifyError(`O grupo "${grp.name}" está bloqueado.`);
        return;
      }
      const ids: string[] = [];
      for (const b of blockMap.values()) {
        if (b.groupId === groupId) ids.push(b.id);
      }
      if (ids.length === 0) return;
      const res = applyMoveBlocks(
        blockMap,
        ids,
        delta,
        false,
        lockedGroupIds,
      );
      if (res.changed) {
        commitSceneMutation(res.nextMap, groups, layers, materials, ids);
      } else if (res.reason) {
        notifyError(res.reason);
      }
    },
    [
      blockMap,
      commitSceneMutation,
      groups,
      layers,
      lockedGroupIds,
      materials,
      notifyError,
    ],
  );

  const duplicateGroup = useCallback(
    (groupId: string) => {
      const sourceGrp = groups.find((g) => g.id === groupId);
      if (!sourceGrp) return;
      const ids: string[] = [];
      for (const b of blockMap.values()) {
        if (b.groupId === groupId) ids.push(b.id);
      }
      if (ids.length === 0) {
        notifyError('O grupo está vazio.');
        return;
      }
      const newGroupId = `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const clonedGroup: MfsGroup = {
        ...sourceGrp,
        id: newGroupId,
        name: `${sourceGrp.name} (Cópia)`,
        locked: false,
      };
      const res = duplicateBlocks(blockMap, ids, newGroupId);
      if (res.changed) {
        const nextGroups = [...groups, clonedGroup];
        setActiveGroupId(newGroupId);
        commitSceneMutation(
          res.nextMap,
          nextGroups,
          layers,
          materials,
          res.affectedIds,
        );
        notifyStatus(`Grupo "${clonedGroup.name}" duplicado.`);
      } else if (res.reason) {
        notifyError(res.reason);
      }
    },
    [
      blockMap,
      commitSceneMutation,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
    ],
  );

  const applyMaterialToGroup = useCallback(
    (groupId: string, materialId: string) => {
      const grp = groups.find((g) => g.id === groupId);
      if (grp?.locked) {
        notifyError(`O grupo "${grp.name}" está bloqueado.`);
        return;
      }
      const nextMap = new Map(blockMap);
      let changed = false;
      for (const [id, b] of nextMap.entries()) {
        if (b.groupId === groupId && b.materialId !== materialId) {
          nextMap.set(id, { ...b, materialId });
          changed = true;
        }
      }
      if (changed) {
        commitSceneMutation(nextMap, groups, layers, materials, selectedIds);
        notifyStatus('Material aplicado ao grupo.');
        emitTutorialEvent({ type: 'painted_or_material', groupId });
      }
    },
    [
      blockMap,
      commitSceneMutation,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
      selectedIds,
    ],
  );

  const toggleLayerVisible = useCallback(
    (layerId: string) => {
      const nextLayers = layers.map((l) =>
        l.id === layerId ? { ...l, visible: !l.visible } : l,
      );
      commitSceneMutation(blockMap, groups, nextLayers, materials, selectedIds);
    },
    [blockMap, commitSceneMutation, groups, layers, materials, selectedIds],
  );

  const toggleLayerLocked = useCallback(
    (layerId: string) => {
      const nextLayers = layers.map((l) =>
        l.id === layerId ? { ...l, locked: !l.locked } : l,
      );
      commitSceneMutation(blockMap, groups, nextLayers, materials, selectedIds);
    },
    [blockMap, commitSceneMutation, groups, layers, materials, selectedIds],
  );

  // History
  const undo = useCallback(() => {
    const res = undoHistory(history);
    if (res.didChange) {
      setHistory(res.history);
      setBlockMap(res.map);
      setGroups(res.groups);
      setLayers(res.layers);
      setMaterials(res.materials);
      setSelectedIds(res.selectedIds);
      setSelectedFaces(res.selectedFaces ?? []);
      setSelectedCells((prev) => prev.filter((c) => res.map.has(c.blockId)));
      setBaseBodies(res.baseBodies ?? []);
      if (res.components) setComponents(res.components);
      if (res.anchors) setAnchors(res.anchors);
      setIsDirty(true);
      setAnalysisResult(null);
    }
  }, [history]);

  const redo = useCallback(() => {
    const res = redoHistory(history);
    if (res.didChange) {
      setHistory(res.history);
      setBlockMap(res.map);
      setGroups(res.groups);
      setLayers(res.layers);
      setMaterials(res.materials);
      setSelectedIds(res.selectedIds);
      setSelectedFaces(res.selectedFaces ?? []);
      setSelectedCells((prev) => prev.filter((c) => res.map.has(c.blockId)));
      setBaseBodies(res.baseBodies ?? []);
      if (res.components) setComponents(res.components);
      if (res.anchors) setAnchors(res.anchors);
      setIsDirty(true);
      setAnalysisResult(null);
    }
  }, [history]);

  // Asset Type & Pivot
  const setAssetType = useCallback(
    (nextType: AssetCategoryId) => {
      const prevModule = getAssetCategory(assetType);
      const nextModule = getAssetCategory(nextType);

      setAssetTypeState(nextType);
      setCategoryData(resolveCategoryData(nextType));

      setTransform((prev) => {
        const matchesPrevDefault =
          prev.pivot.x === prevModule.defaultPivot.x &&
          prev.pivot.y === prevModule.defaultPivot.y &&
          prev.pivot.z === prevModule.defaultPivot.z;
        return {
          ...prev,
          pivot: matchesPrevDefault ? cloneVector3(nextModule.defaultPivot) : prev.pivot,
        };
      });

      setProjectMetadata((prev) => ({
        ...prev,
        anchors: nextModule.defaultAnchors.map((a) => ({
          ...a,
          position: cloneVector3(a.position),
          ...(a.direction ? { direction: cloneVector3(a.direction) } : {}),
        })),
        colliders: nextModule.defaultColliders.map((c) => ({
          ...c,
          center: cloneVector3(c.center),
          size: cloneVector3(c.size),
        })),
      }));

      setIsDirty(true);
      notifyStatus(`Categoria alterada para ${nextModule.label}.`);
    },
    [assetType, notifyStatus],
  );

  const setPivotCoord = useCallback((axis: 'x' | 'y' | 'z', value: number) => {
    if (!Number.isFinite(value)) return;
    setTransform((prev) => ({
      ...prev,
      pivot: {
        ...prev.pivot,
        [axis]: value,
      },
    }));
    setIsDirty(true);
  }, []);

  const resetPivotToOrigin = useCallback(() => {
    setTransform((prev) => ({
      ...prev,
      pivot: { x: 0, y: 0, z: 0 },
    }));
    setShowPivot(true);
    setIsDirty(true);
    notifyStatus('Pivô redefinido para a origem (0, 0, 0).');
  }, [notifyStatus]);

  const snapPivotToModelBase = useCallback(() => {
    const bounds = computeModelBounds(blockMap);
    if (!bounds) return;
    const pivot: Vector3Tuple = {
      x: Math.round((bounds.minX + bounds.maxX) / 2),
      y: bounds.minY,
      z: Math.round((bounds.minZ + bounds.maxZ) / 2),
    };
    setTransform((prev) => ({
      ...prev,
      pivot,
    }));
    setShowPivot(true);
    setIsDirty(true);
    notifyStatus(`Pivô ajustado para a base (${pivot.x}, ${pivot.y}, ${pivot.z}).`);
  }, [blockMap, notifyStatus]);

  const updateCategoryField = useCallback(
    (key: string, value: string | number | boolean | Vector3Tuple) => {
      setCategoryData((prev) => ({
        ...prev,
        [key]: value,
      }));
      setIsDirty(true);
    },
    [],
  );

  // =========================================================
  // Entity Studio: Components, Pivots, Rig Test & Anchors
  // =========================================================

  const currentEntityPayload = useCallback((): MfsEntityData | null => {
    if (studioMode !== 'entity' && components.length === 0) return null;
    return {
      studioMode,
      entityType,
      components: components.map(cloneComponent),
      assembled: true,
    };
  }, [components, entityType, studioMode]);

  const selectComponent = useCallback(
    (componentId: string | null) => {
      setSelectedComponentId(componentId);
      setSelectedAnchorId(null);
      if (componentId) {
        const s = stateRef.current;
        const comp = s.components.find((c) => c.id === componentId);
        if (comp) {
          const curGrp = s.groups.find((g) => g.id === s.activeGroupId);
          if (!isGroupBoundToComponent(curGrp, comp)) {
            setActiveGroupId(comp.groupId);
          }
          setSelectedIds((prev) =>
            filterBlockIdsForComponent(
              s.blockMap,
              prev,
              comp.id,
              s.components,
              s.groups,
            ),
          );
          emitTutorialEvent({
            type: 'selected_component',
            componentId: comp.id,
            groupId: comp.groupId,
          });
        }
      } else {
        setSelectedIds([]);
      }
    },
    [emitTutorialEvent],
  );

  const toggleComponentVisible = useCallback(
    (componentId: string) => {
      const nextComps = components.map((c) =>
        c.id === componentId ? { ...c, visible: !c.visible } : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
      emitTutorialEvent({ type: 'toggled_visibility', componentId });
    },
    [anchors, blockMap, commitSceneMutation, components, emitTutorialEvent, groups, layers, materials, selectedIds],
  );

  const setComponentsVisibilityByIds = useCallback(
    (componentIds: string[], visible: boolean) => {
      const nextComps = setComponentsVisibility(components, componentIds, visible);
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
      emitTutorialEvent({ type: 'toggled_visibility' });
    },
    [anchors, blockMap, commitSceneMutation, components, emitTutorialEvent, groups, layers, materials, selectedIds],
  );

  const restoreAllVisibility = useCallback(() => {
    const nextComps = restoreAllComponentsVisibility(components);
    commitSceneMutation(
      blockMap,
      groups,
      layers,
      materials,
      selectedIds,
      nextComps,
      anchors,
    );
    notifyStatus('Visibilidade de todas as partes restaurada.');
    emitTutorialEvent({ type: 'toggled_visibility' });
  }, [
    anchors,
    blockMap,
    commitSceneMutation,
    components,
    groups,
    layers,
    materials,
    notifyStatus,
    selectedIds,
  ]);

  const toggleComponentLocked = useCallback(
    (componentId: string) => {
      const nextComps = components.map((c) =>
        c.id === componentId ? { ...c, locked: !c.locked } : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const isolateComponent = useCallback(
    (componentId: string | null) => {
      setIsolatedComponentId((prev) => {
        const next = prev === componentId ? null : componentId;
        if (next) {
          setSelectedComponentId(next);
          const comp = stateRef.current.components.find((c) => c.id === next);
          if (comp) setActiveGroupId(comp.groupId);
        }
        return next;
      });
    },
    [],
  );

  const addChildComponent = useCallback(
    (parentId: string | null, name?: string, kind: ComponentKind = 'part') => {
      const parentComp = parentId ? components.find((c) => c.id === parentId) ?? null : null;
      const created = createEntityComponent({
        name: name?.trim() || `Componente ${components.length + 1}`,
        parentId: parentComp ? parentComp.id : null,
        kind,
        side: parentComp?.side ?? 'center',
        pivot: parentComp ? { ...parentComp.pivot } : { x: 0, y: 0, z: 0 },
      });
      const nextComps = [...components, created];
      setStudioMode('entity');
      setSelectedComponentId(created.id);
      setActiveGroupId(created.groupId);
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
      notifyStatus(`Articulação/peça "${created.name}" adicionada.`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyStatus,
      selectedIds,
    ],
  );

  const renameComponent = useCallback(
    (componentId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const nextComps = components.map((c) =>
        c.id === componentId ? { ...c, name: trimmed } : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const reparentComponentById = useCallback(
    (componentId: string, newParentId: string | null) => {
      const nextComps = reparentComponent(components, componentId, newParentId);
      if (nextComps === components) {
        notifyError('Não é possível definir um descendente como pai.');
        return;
      }
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
      notifyStatus('Hierarquia atualizada.');
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
      selectedIds,
    ],
  );

  const reorderComponent = useCallback(
    (componentId: string, direction: -1 | 1) => {
      const nextComps = reorderComponentAmongSiblings(components, componentId, direction);
      if (nextComps === components) return;
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const removeComponent = useCallback(
    (componentId: string, cascade = false) => {
      const target = components.find((c) => c.id === componentId);
      if (!target) return;
      const { nextComponents, removedGroupIds } = removeComponentFromHierarchy(
        components,
        componentId,
        cascade,
      );
      const nextMap = cloneBlockMap(blockMap);
      for (const [id, blk] of nextMap.entries()) {
        if (blk.groupId && removedGroupIds.has(blk.groupId)) {
          nextMap.delete(id);
        }
      }
      const nextGroups = groups.filter((g) => !removedGroupIds.has(g.id));
      const nextAnchors = anchors.map((a) =>
        a.parentComponentId === componentId ? { ...a, parentComponentId: target.parentId ?? null } : a,
      );
      if (selectedComponentId === componentId) {
        setSelectedComponentId(nextComponents[0]?.id ?? null);
        setActiveGroupId(nextComponents[0]?.groupId ?? null);
      }
      if (isolatedComponentId === componentId) {
        setIsolatedComponentId(null);
      }
      commitSceneMutation(
        nextMap,
        nextGroups,
        layers,
        materials,
        [],
        nextComponents,
        nextAnchors,
      );
      notifyStatus(`Componente "${target.name}" removido.`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      isolatedComponentId,
      layers,
      materials,
      notifyStatus,
      selectedComponentId,
    ],
  );

  const selectComponentBlocks = useCallback(
    (componentId: string) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      const ids: string[] = [];
      for (const blk of blockMap.values()) {
        if (resolveBlockJointComponentId(blk, components, groups) === comp.id) {
          ids.push(blk.id);
        }
      }
      setSelectedComponentId(comp.id);
      const curGrp = groups.find((g) => g.id === activeGroupId);
      if (!isGroupBoundToComponent(curGrp, comp)) {
        setActiveGroupId(comp.groupId);
      }
      setSelectedIds(ids);
      notifyStatus(`${ids.length} bloco(s) vinculados à parte "${comp.name}".`);
    },
    [activeGroupId, blockMap, components, groups, notifyStatus],
  );

  const assignSelectedToComponent = useCallback(
    (componentId: string, targetGroupId?: string) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      if (comp.locked) {
        notifyError(`A parte "${comp.name}" está bloqueada.`);
        return;
      }
      if (selectedIds.length === 0) {
        notifyError('Selecione blocos antes de associar à parte.');
        return;
      }
      const nextGroupId = targetGroupId ?? comp.groupId;
      const nextMap = new Map(blockMap);
      for (const id of selectedIds) {
        const blk = nextMap.get(id);
        if (blk) {
          const updated: VoxelBlock = { ...blk, groupId: nextGroupId };
          delete updated.jointComponentId;
          nextMap.set(id, updated);
        }
      }
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
      notifyStatus(`Seleção associada à parte "${comp.name}".`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
      selectedIds,
    ],
  );

  // Anatomical Sub-Groups & Flexible Joint Binding Operations
  const createAnatomicalSubGroup = useCallback(
    (componentId: string, name?: string) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      const existingCount = groups.filter((g) =>
        isGroupBoundToComponent(g, comp),
      ).length;
      const id = `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const nextGroup: MfsGroup = {
        id,
        name:
          (name || `${getComponentDisplayName(comp)} · Subgrupo ${existingCount}`).trim(),
        parentId: comp.groupId,
        visible: true,
        locked: false,
        layerId: activeLayerId,
        role: 'anatomical_subgroup',
        jointComponentId: comp.id,
      };
      const nextGroups = [...groups, nextGroup];
      setActiveGroupId(id);
      commitSceneMutation(
        blockMap,
        nextGroups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
      notifyStatus(
        `Subgrupo anatômico "${nextGroup.name}" vinculado a "${getComponentDisplayName(comp)}".`,
      );
    },
    [
      activeLayerId,
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyStatus,
      selectedIds,
    ],
  );

  const bindGroupToComponent = useCallback(
    (groupId: string, componentId: string | null) => {
      const targetGrp = groups.find((g) => g.id === groupId);
      if (!targetGrp) return;
      const comp = componentId
        ? components.find((c) => c.id === componentId) ?? null
        : null;
      const nextGroups = groups.map((g) => {
        if (g.id !== groupId) return g;
        const next: MfsGroup = {
          ...g,
          jointComponentId: comp ? comp.id : null,
        };
        if (comp && next.secondaryJointComponentId === comp.id) {
          next.secondaryJointComponentId = null;
          next.secondaryWeight = 0;
        }
        return next;
      });
      commitSceneMutation(
        blockMap,
        nextGroups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
      notifyStatus(
        comp
          ? `Grupo "${targetGrp.name}" vinculado a "${getComponentDisplayName(comp)}".`
          : `Grupo "${targetGrp.name}" desvinculado (estático/independente).`,
      );
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyStatus,
      selectedIds,
    ],
  );

  const setGroupSecondaryBinding = useCallback(
    (
      groupId: string,
      secondaryComponentId: string | null,
      secondaryWeight = 0.35,
    ) => {
      const clampedWeight = Math.max(0, Math.min(1, secondaryWeight));
      const nextGroups = groups.map((g) => {
        if (g.id !== groupId) return g;
        if (!secondaryComponentId || secondaryComponentId === g.jointComponentId) {
          return {
            ...g,
            secondaryJointComponentId: null,
            secondaryWeight: 0,
          };
        }
        return {
          ...g,
          secondaryJointComponentId: secondaryComponentId,
          secondaryWeight: clampedWeight,
        };
      });
      commitSceneMutation(
        blockMap,
        nextGroups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      selectedIds,
    ],
  );

  const bindSelectedBlocksToComponent = useCallback(
    (componentId: string | null | 'inherit') => {
      if (selectedIds.length === 0) {
        notifyError('Selecione um ou mais blocos para alterar o vínculo.');
        return;
      }
      const nextMap = cloneBlockMap(blockMap);
      let changed = false;
      for (const id of selectedIds) {
        const blk = nextMap.get(id);
        if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
        const updated: VoxelBlock = { ...blk };
        if (componentId === 'inherit') {
          delete updated.jointComponentId;
        } else {
          updated.jointComponentId = componentId;
          if (componentId && updated.secondaryJointComponentId === componentId) {
            updated.secondaryJointComponentId = null;
            updated.secondaryWeight = 0;
          }
        }
        nextMap.set(id, updated);
        changed = true;
      }
      if (!changed) return;
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
      if (componentId === null) {
        notifyStatus(`${selectedIds.length} bloco(s) desvinculado(s) do esqueleto.`);
      } else if (componentId === 'inherit') {
        notifyStatus(`${selectedIds.length} bloco(s) herdando o vínculo do grupo.`);
      } else {
        const comp = components.find((c) => c.id === componentId);
        notifyStatus(
          `${selectedIds.length} bloco(s) vinculado(s) diretamente a "${comp ? getComponentDisplayName(comp) : componentId}".`,
        );
      }
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyError,
      notifyStatus,
      selectedIds,
    ],
  );

  const setSelectedBlocksSecondaryBinding = useCallback(
    (secondaryComponentId: string | null, secondaryWeight = 0.35) => {
      if (selectedIds.length === 0) return;
      const clampedWeight = Math.max(0, Math.min(1, secondaryWeight));
      const nextMap = cloneBlockMap(blockMap);
      let changed = false;
      for (const id of selectedIds) {
        const blk = nextMap.get(id);
        if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
        const primaryId = resolveBlockJointComponentId(blk, components, groups);
        const updated: VoxelBlock = { ...blk };
        if (!secondaryComponentId || secondaryComponentId === primaryId) {
          updated.secondaryJointComponentId = null;
          updated.secondaryWeight = 0;
        } else {
          updated.secondaryJointComponentId = secondaryComponentId;
          updated.secondaryWeight = clampedWeight;
        }
        nextMap.set(id, updated);
        changed = true;
      }
      if (!changed) return;
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      selectedIds,
    ],
  );

  const transferSelectedBlocksToGroup = useCallback(
    (groupId: string) => {
      const grp = groups.find((g) => g.id === groupId);
      if (!grp) return;
      if (selectedIds.length === 0) {
        notifyError('Selecione blocos antes de transferir para um grupo.');
        return;
      }
      const nextMap = cloneBlockMap(blockMap);
      let changed = false;
      for (const id of selectedIds) {
        const blk = nextMap.get(id);
        if (!blk || isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) continue;
        const updated: VoxelBlock = { ...blk, groupId: grp.id };
        delete updated.jointComponentId;
        nextMap.set(id, updated);
        changed = true;
      }
      if (!changed) return;
      setActiveGroupId(grp.id);
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
      notifyStatus(`${selectedIds.length} bloco(s) transferido(s) para "${grp.name}".`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyError,
      notifyStatus,
      selectedIds,
    ],
  );

  const splitSelectedBlocksToSubGroup = useCallback(
    (componentId: string | null, name?: string) => {
      if (selectedIds.length === 0) {
        notifyError('Selecione blocos para criar um novo subgrupo anatômico.');
        return;
      }
      const comp = componentId
        ? components.find((c) => c.id === componentId) ?? null
        : null;
      const id = `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const nextGroup: MfsGroup = {
        id,
        name:
          (
            name ||
            (comp
              ? `${getComponentDisplayName(comp)} · Detalhe`
              : `Grupo Independente ${groups.length + 1}`)
          ).trim(),
        parentId: comp ? comp.groupId : null,
        visible: true,
        locked: false,
        layerId: activeLayerId,
        role: 'anatomical_subgroup',
        jointComponentId: comp ? comp.id : null,
      };
      const nextGroups = [...groups, nextGroup];
      const nextMap = cloneBlockMap(blockMap);
      for (const sid of selectedIds) {
        const blk = nextMap.get(sid);
        if (blk && !isBlockLocked(blk, lockedGroupIds, lockedLayerIds)) {
          const updated: VoxelBlock = { ...blk, groupId: id };
          delete updated.jointComponentId;
          nextMap.set(sid, updated);
        }
      }
      setActiveGroupId(id);
      commitSceneMutation(
        nextMap,
        nextGroups,
        layers,
        materials,
        selectedIds,
        components,
        anchors,
      );
      notifyStatus(`Subgrupo "${nextGroup.name}" criado com ${selectedIds.length} bloco(s).`);
    },
    [
      activeLayerId,
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      isBlockLocked,
      layers,
      lockedGroupIds,
      lockedLayerIds,
      materials,
      notifyError,
      notifyStatus,
      selectedIds,
    ],
  );

  const insertStarterBlockInComponent = useCallback(
    (componentId: string) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      if (comp.locked) {
        notifyError(`A parte "${comp.name}" está bloqueada.`);
        return;
      }
      const g = comp.guideBounds;
      const newBlock: VoxelBlock = g
        ? {
            id: generateBlockId(),
            x: Math.round(g.min.x),
            y: Math.round(g.min.y),
            z: Math.round(g.min.z),
            w: Math.max(1, Math.round(g.max.x - g.min.x)),
            h: Math.max(1, Math.round(g.max.y - g.min.y)),
            d: Math.max(1, Math.round(g.max.z - g.min.z)),
            color: activeColor,
            materialId: activeMaterialId,
            groupId: comp.groupId,
            layerId: activeLayerId,
          }
        : {
            id: generateBlockId(),
            x: Math.round(comp.pivot.x) - 1,
            y: Math.round(comp.pivot.y),
            z: Math.round(comp.pivot.z) - 1,
            w: 2,
            h: 2,
            d: 2,
            color: activeColor,
            materialId: activeMaterialId,
            groupId: comp.groupId,
            layerId: activeLayerId,
          };

      const nextMap = replaceComponentGeometry(blockMap, comp.groupId, [newBlock]);
      setSelectedComponentId(comp.id);
      setActiveGroupId(comp.groupId);
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        [newBlock.id],
        components,
        anchors,
      );
      notifyStatus(`Bloco base criado em "${comp.name}" para escultura.`);
      emitTutorialEvent({
        type: 'built_voxel',
        componentId: comp.id,
        groupId: comp.groupId,
      });
    },
    [
      activeColor,
      activeLayerId,
      activeMaterialId,
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
    ],
  );

  const duplicateComponentGeometry = useCallback(
    (componentId: string) => {
      const source = components.find((c) => c.id === componentId);
      if (!source) return;
      const clonedComp = createEntityComponent({
        name: `${source.name} (Cópia)`,
        parentId: source.parentId,
        kind: source.kind,
        side: source.side,
        pivot: { ...source.pivot },
        localOffset: { ...source.localOffset },
        orientation: { ...source.orientation },
        localScale: { ...source.localScale },
        enabledAxes: { ...source.enabledAxes },
        rotationLimits: source.rotationLimits,
        guideBounds: source.guideBounds,
      });
      const sourceBlocks: VoxelBlock[] = [];
      for (const blk of blockMap.values()) {
        if (resolveBlockJointComponentId(blk, components, groups) === source.id) {
          sourceBlocks.push({
            ...blk,
            id: generateBlockId(),
            groupId: clonedComp.groupId,
            jointComponentId: clonedComp.id,
          });
        }
      }
      const nextMap = cloneBlockMap(blockMap);
      for (const blk of sourceBlocks) {
        nextMap.set(blk.id, blk);
      }
      const nextComps = [...components, clonedComp];
      setSelectedComponentId(clonedComp.id);
      setActiveGroupId(clonedComp.groupId);
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        sourceBlocks.map((b) => b.id),
        nextComps,
        anchors,
      );
      notifyStatus(`Componente "${source.name}" duplicado.`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyStatus,
    ],
  );

  const mirrorComponentGeometry = useCallback(
    (componentId: string) => {
      const source = components.find((c) => c.id === componentId);
      if (!source) return;
      const sourceBlocks: VoxelBlock[] = [];
      for (const blk of blockMap.values()) {
        if (resolveBlockJointComponentId(blk, components, groups) === source.id) {
          sourceBlocks.push(blk);
        }
      }
      if (sourceBlocks.length === 0) {
        notifyError(`A parte "${source.name}" não possui blocos para espelhar.`);
        return;
      }

      const target =
        (source.mirrorComponentId
          ? components.find((c) => c.id === source.mirrorComponentId)
          : null) ??
        (source.side === 'left'
          ? components.find(
              (c) =>
                c.id !== source.id &&
                c.name.replace(/^Left/, 'Right') === source.name.replace(/^Left/, 'Right') &&
                c.side === 'right',
            )
          : source.side === 'right'
            ? components.find(
                (c) =>
                  c.id !== source.id &&
                  c.name.replace(/^Right/, 'Left') === source.name.replace(/^Right/, 'Left') &&
                  c.side === 'left',
              )
            : null);

      const targetComp =
        target ??
        createEntityComponent({
          name: `${source.name} (Espelho)`,
          parentId: source.parentId,
          kind: source.kind,
          side: source.side === 'left' ? 'right' : source.side === 'right' ? 'left' : 'center',
          mirrorComponentId: source.id,
          pivot: { x: -source.pivot.x, y: source.pivot.y, z: source.pivot.z },
          localOffset: { x: -source.localOffset.x, y: source.localOffset.y, z: source.localOffset.z },
          orientation: { ...source.orientation },
          enabledAxes: { ...source.enabledAxes },
          rotationLimits: source.rotationLimits,
          guideBounds: source.guideBounds
            ? {
                min: {
                  x: -source.guideBounds.max.x,
                  y: source.guideBounds.min.y,
                  z: source.guideBounds.min.z,
                },
                max: {
                  x: -source.guideBounds.min.x,
                  y: source.guideBounds.max.y,
                  z: source.guideBounds.max.z,
                },
              }
            : null,
        });

      const mirroredBlocks = sourceBlocks.map((blk) => {
        const mirrored = {
          ...mirrorBlockAcrossX(blk),
          id: generateBlockId(),
          groupId: targetComp.groupId,
        };
        delete mirrored.jointComponentId;
        return mirrored;
      });

      const nextMap = replaceComponentGeometry(blockMap, targetComp.groupId, mirroredBlocks);
      const nextComps = target ? components : [...components, targetComp];
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        mirroredBlocks.map((b) => b.id),
        nextComps,
        anchors,
      );
      notifyStatus(`Geometria de "${source.name}" espelhada para "${targetComp.name}".`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
    ],
  );

  const clearComponentGeometry = useCallback(
    (componentId: string) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      if (comp.locked) {
        notifyError(`A parte "${comp.name}" está bloqueada.`);
        return;
      }
      const nextMap = cloneBlockMap(blockMap);
      for (const [id, blk] of nextMap.entries()) {
        if (resolveBlockJointComponentId(blk, components, groups) === comp.id) {
          nextMap.delete(id);
        }
      }
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        [],
        components,
        anchors,
      );
      notifyStatus(`Geometria de "${comp.name}" limpa.`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
    ],
  );

  const replaceComponentGeometryFromSelection = useCallback(
    (componentId: string) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      if (selectedIds.length === 0) {
        notifyError('Selecione blocos para substituir a geometria da parte.');
        return;
      }
      const replacement: VoxelBlock[] = [];
      for (const id of selectedIds) {
        const blk = blockMap.get(id);
        if (blk) {
          replacement.push({
            ...blk,
            id: generateBlockId(),
            groupId: comp.groupId,
          });
        }
      }
      const nextMap = replaceComponentGeometry(blockMap, comp.groupId, replacement);
      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        replacement.map((b) => b.id),
        components,
        anchors,
      );
      notifyStatus(`Geometria de "${comp.name}" substituída (${replacement.length} blocos).`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
      selectedIds,
    ],
  );

  const updateComponentPivot = useCallback(
    (componentId: string, pivot: Vector3Tuple) => {
      // Pivots MUST remain completely independent from visual voxel geometry/dimensions.
      const nextComps = components.map((c) =>
        c.id === componentId ? { ...c, pivot: { ...pivot } } : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const updateComponentOrientation = useCallback(
    (componentId: string, orientation: Vector3Tuple) => {
      const nextComps = components.map((c) =>
        c.id === componentId ? { ...c, orientation: { ...orientation } } : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const updateComponentOffset = useCallback(
    (componentId: string, offset: Vector3Tuple) => {
      const nextComps = components.map((c) =>
        c.id === componentId ? { ...c, localOffset: { ...offset } } : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const updateComponentAxes = useCallback(
    (componentId: string, axes: JointAxesConfig) => {
      const nextComps = components.map((c) =>
        c.id === componentId ? { ...c, enabledAxes: { ...axes } } : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const updateComponentLimits = useCallback(
    (componentId: string, limits: JointRotationLimits) => {
      const nextComps = components.map((c) =>
        c.id === componentId
          ? {
              ...c,
              rotationLimits: {
                x: { ...limits.x },
                y: { ...limits.y },
                z: { ...limits.z },
              },
            }
          : c,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        nextComps,
        anchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const autoCenterPivotOnPart = useCallback(
    (componentId: string) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      const partBlocks: VoxelBlock[] = [];
      for (const b of blockMap.values()) {
        if (resolveBlockJointComponentId(b, components, groups) === comp.id) {
          partBlocks.push(b);
        }
      }
      let nextPivot: Vector3Tuple;
      if (partBlocks.length > 0) {
        const partMap = createBlockMapFromList(partBlocks);
        const bounds = computeModelBounds(partMap)!;
        nextPivot = {
          x: Number(((bounds.minX + bounds.maxX) / 2).toFixed(2)),
          y: Number(((bounds.minY + bounds.maxY) / 2).toFixed(2)),
          z: Number(((bounds.minZ + bounds.maxZ) / 2).toFixed(2)),
        };
      } else if (comp.guideBounds) {
        nextPivot = {
          x: Number(((comp.guideBounds.min.x + comp.guideBounds.max.x) / 2).toFixed(2)),
          y: Number(((comp.guideBounds.min.y + comp.guideBounds.max.y) / 2).toFixed(2)),
          z: Number(((comp.guideBounds.min.z + comp.guideBounds.max.z) / 2).toFixed(2)),
        };
      } else {
        return;
      }
      updateComponentPivot(componentId, nextPivot);
      notifyStatus(`Pivô de "${comp.name}" centralizado.`);
    },
    [blockMap, components, groups, notifyStatus, updateComponentPivot],
  );

  const setJointPoseRotation = useCallback(
    (componentId: string, axis: 'x' | 'y' | 'z', deg: number) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp || !Number.isFinite(deg)) return;
      setPoseRotations((prev) => {
        const cur = prev[componentId] ?? { x: 0, y: 0, z: 0 };
        const clamped = clampJointRotation(comp, { ...cur, [axis]: deg });
        return { ...prev, [componentId]: clamped };
      });
      if (Math.abs(deg) >= 5) {
        emitTutorialEvent({ type: 'moved_joint', componentId });
      }
    },
    [components, emitTutorialEvent],
  );

  const setJointPoseTuple = useCallback(
    (componentId: string, poseDeg: Vector3Tuple) => {
      const comp = components.find((c) => c.id === componentId);
      if (!comp) return;
      const clamped = clampJointRotation(comp, poseDeg);
      setPoseRotations((prev) => ({ ...prev, [componentId]: clamped }));
      if (
        Math.abs(clamped.x) >= 5 ||
        Math.abs(clamped.y) >= 5 ||
        Math.abs(clamped.z) >= 5
      ) {
        emitTutorialEvent({ type: 'moved_joint', componentId });
      }
    },
    [components, emitTutorialEvent],
  );

  const resetJointPose = useCallback((componentId: string) => {
    setPoseRotations((prev) => {
      const next = { ...prev };
      delete next[componentId];
      return next;
    });
  }, []);

  const resetAllJointPoses = useCallback(() => {
    setPoseRotations({});
    notifyStatus('Pose inicial restaurada.');
    emitTutorialEvent({ type: 'reset_pose' });
  }, [emitTutorialEvent, notifyStatus]);

  // Connection Points (Anchors)
  const selectAnchor = useCallback((anchorId: string | null) => {
    setSelectedAnchorId(anchorId);
    if (anchorId) setSelectedComponentId(null);
  }, []);

  const addAnchorPoint = useCallback(
    (params?: {
      label?: string;
      kind?: AnchorKind;
      parentComponentId?: string | null;
    }) => {
      const parentId =
        params?.parentComponentId !== undefined
          ? params.parentComponentId
          : selectedComponentId;
      const parentComp = parentId
        ? components.find((c) => c.id === parentId) ?? null
        : null;
      const created: MfsAnchorPoint = {
        id: `anc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        kind: params?.kind ?? 'socket',
        label: params?.label?.trim() || `Conexão ${anchors.length + 1}`,
        position: parentComp ? { ...parentComp.pivot } : { x: 0, y: 8, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        parentComponentId: parentComp ? parentComp.id : null,
      };
      const nextAnchors = [...anchors, created];
      setSelectedAnchorId(created.id);
      setSelectedComponentId(null);
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        components,
        nextAnchors,
      );
      notifyStatus(`Ponto de conexão "${created.label}" criado.`);
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyStatus,
      selectedComponentId,
      selectedIds,
    ],
  );

  const updateAnchorPoint = useCallback(
    (anchorId: string, patch: Partial<MfsAnchorPoint>) => {
      const nextAnchors = anchors.map((a) =>
        a.id === anchorId ? { ...a, ...patch } : a,
      );
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        components,
        nextAnchors,
      );
    },
    [anchors, blockMap, commitSceneMutation, components, groups, layers, materials, selectedIds],
  );

  const updateAnchorTransformFromViewport = useCallback(
    (anchorId: string, position: Vector3Tuple, rotation?: Vector3Tuple) => {
      updateAnchorPoint(anchorId, {
        position: { ...position },
        ...(rotation ? { rotation: { ...rotation } } : {}),
      });
    },
    [updateAnchorPoint],
  );

  const deleteAnchorPoint = useCallback(
    (anchorId: string) => {
      const nextAnchors = anchors.filter((a) => a.id !== anchorId);
      if (selectedAnchorId === anchorId) {
        setSelectedAnchorId(null);
      }
      commitSceneMutation(
        blockMap,
        groups,
        layers,
        materials,
        selectedIds,
        components,
        nextAnchors,
      );
      notifyStatus('Ponto de conexão removido.');
    },
    [
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyStatus,
      selectedAnchorId,
      selectedIds,
    ],
  );

  // Project Management
  const createNewProject = useCallback(
    (options?: CreateProjectOptions) => {
      const fresh = createEmptyProject(
        options ?? {
          projectName: 'Novo Ativo',
          assetType,
          studioMode: 'asset',
        },
      );
      const initialMap = createBlockMapFromList(fresh.voxels);
      const defaultLayers = createDefaultLayers();
      const defaultMaterials = createDefaultMaterials();
      const nextEntity = fresh.metadata.entity ?? null;
      const nextComps = nextEntity?.components ?? [];
      const nextAnchors = fresh.metadata.anchors ?? [];
      const nextGroups = fresh.metadata.groups ?? [];
      const nextBaseBodies = fresh.metadata.baseBodies ?? [];
      const isEntity = nextEntity?.studioMode === 'entity';
      const defaultPart =
        nextComps.find((c) => c.id === 'hum_head') ??
        nextComps.find((c) => c.kind === 'part') ??
        nextComps[0] ??
        null;

      setProjectId(fresh.projectId);
      setProjectName(fresh.projectName);
      setAssetTypeState(fresh.assetType);
      setVoxelUnit(fresh.voxelUnit);
      setSpatialUnit(fresh.spatialUnit);
      setCreatedAt(fresh.createdAt);
      setTransform(fresh.transform);
      setCategoryData(fresh.metadata.categoryData);
      setProjectMetadata(fresh.metadata);
      setStudioMode(nextEntity?.studioMode ?? 'asset');
      setEntityType(nextEntity?.entityType ?? null);
      setComponents(nextComps);
      setAnchors(nextAnchors);
      setBaseBodies(nextBaseBodies);
      setSelectedComponentId(defaultPart?.id ?? null);
      setIsolatedComponentId(null);
      setSelectedAnchorId(null);
      setPoseRotations({});
      setWorkspaceMode('sculpt');
      setActiveTool(isEntity ? 'select' : 'build');
      setShowJoints(true);
      setShowGeometry(true);
      setShowBindingLinks(false);
      setShowConnectionPoints(!isEntity);
      setShowGuides(true);

      setBlockMap(initialMap);
      setGroups(nextGroups);
      setLayers(defaultLayers);
      setMaterials(defaultMaterials);
      setSelectedIds([]);
      setSelectedFaces([]);
      setActiveGroupId(defaultPart?.groupId ?? null);
      setActiveLayerId(defaultLayers[0].id);
      setActiveMaterialId(DEFAULT_MATERIAL_ID);
      setHistory(
        createHistory(
          initialMap,
          nextGroups,
          defaultLayers,
          defaultMaterials,
          [],
          100,
          nextComps,
          nextAnchors,
          [],
          nextBaseBodies,
        ),
      );
      setSymmetryX(false);
      setIsDirty(false);
      setAnalysisResult(null);
      setAnalysisError(null);
      setNewProjectModalVisible(false);

      if (isEntity) {
        notifyStatus(
          nextEntity?.entityType === 'humanoid'
            ? nextBaseBodies.length > 0
              ? `Corpo-base "${nextBaseBodies[0].name}" carregado e pronto para edição.`
              : 'Humanoid criado em pose T neutra. Clique em qualquer parte para modelar.'
            : `Entity Studio (${nextEntity?.entityType}) criado com ${nextComps.length} partes.`,
        );
        if (nextEntity?.entityType === 'humanoid') {
          emitTutorialEvent({ type: 'created_humanoid' });
        }
      } else {
        notifyStatus('Novo projeto vazio criado.');
      }
      window.setTimeout(() => engineRef.current?.frameModel(), 40);
    },
    [assetType, emitTutorialEvent, notifyStatus],
  );

  // =========================================================
  // Base-Body Anatomical Library Actions
  // =========================================================

  const addBaseBodyToProject = useCallback(
    (presetId: BaseBodyPresetId) => {
      const preset = getBaseBodyPreset(presetId);
      if (!preset) {
        notifyError('Modelo de corpo-base não encontrado.');
        return;
      }

      let nextComps = components;
      let nextAnchors = anchors;
      let nextGroups = groups;

      if (nextComps.length === 0) {
        const template = getEntityTemplate('humanoid');
        nextComps = template.createInitialComponents();
        nextAnchors = template.createInitialAnchors();
        nextGroups = syncGroupsWithComponents(groups, nextComps);
        setStudioMode('entity');
        setEntityType('humanoid');
        setSelectedComponentId('hum_chest');
      }

      const built = buildBaseBodyBlocksAndGroups({
        presetId,
        materialId: activeMaterialId,
        layerId: activeLayerId,
        existingBlocks: blockMap,
        existingGroups: nextGroups,
        components: nextComps,
        preserveExisting: blockMap.size > 0,
      });

      const nextMap = cloneBlockMap(blockMap);
      for (const blk of built.blocks) {
        nextMap.set(blk.id, blk);
      }

      const mergedGroups = syncGroupsWithComponents(
        [...nextGroups, ...built.newGroups],
        nextComps,
      );
      const nextBaseBodies = [...baseBodies, built.record];
      const addedIds = built.blocks.map((b) => b.id);

      commitSceneMutation(
        nextMap,
        mergedGroups,
        layers,
        materials,
        addedIds,
        nextComps,
        nextAnchors,
        [],
        nextBaseBodies,
      );
      notifyStatus(
        `"${preset.name}" adicionado ao projeto (${built.blocks.length} blocos editáveis).`,
      );
      window.setTimeout(() => engineRef.current?.frameModel(), 40);
    },
    [
      activeLayerId,
      activeMaterialId,
      anchors,
      baseBodies,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
    ],
  );

  const removeBaseBodyGeometry = useCallback(
    (instanceId?: string) => {
      const nextMap = cloneBlockMap(blockMap);
      let removedCount = 0;
      for (const [id, blk] of nextMap.entries()) {
        if (instanceId ? blk.baseBodyId === instanceId : Boolean(blk.baseBodyId)) {
          nextMap.delete(id);
          removedCount++;
        }
      }
      const nextBaseBodies = instanceId
        ? baseBodies.filter((b) => b.instanceId !== instanceId)
        : [];
      if (removedCount === 0 && nextBaseBodies.length === baseBodies.length) {
        notifyStatus('Nenhuma geometria de corpo-base encontrada para remover.');
        return;
      }

      const nextSelectedIds = effectiveSelectedIds.filter((id) => nextMap.has(id));
      const nextFaces = selectedFaces.filter((f) => nextMap.has(f.blockId));

      commitSceneMutation(
        nextMap,
        groups,
        layers,
        materials,
        nextSelectedIds,
        components,
        anchors,
        nextFaces,
        nextBaseBodies,
      );
      notifyStatus(
        `Geometria do corpo-base removida (${removedCount} bloco(s)). O esqueleto foi preservado.`,
      );
    },
    [
      anchors,
      baseBodies,
      blockMap,
      commitSceneMutation,
      components,
      effectiveSelectedIds,
      groups,
      layers,
      materials,
      notifyStatus,
      selectedFaces,
    ],
  );

  const replaceBaseBody = useCallback(
    (presetId: BaseBodyPresetId) => {
      const preset = getBaseBodyPreset(presetId);
      if (!preset) {
        notifyError('Modelo de corpo-base não encontrado.');
        return;
      }

      let nextComps = components;
      let nextAnchors = anchors;
      let nextGroups = groups;

      if (nextComps.length === 0) {
        const template = getEntityTemplate('humanoid');
        nextComps = template.createInitialComponents();
        nextAnchors = template.createInitialAnchors();
        nextGroups = syncGroupsWithComponents(groups, nextComps);
        setStudioMode('entity');
        setEntityType('humanoid');
        setSelectedComponentId('hum_chest');
      }

      const strippedMap = cloneBlockMap(blockMap);
      for (const [id, blk] of strippedMap.entries()) {
        if (blk.baseBodyId) {
          strippedMap.delete(id);
        }
      }

      const built = buildBaseBodyBlocksAndGroups({
        presetId,
        materialId: activeMaterialId,
        layerId: activeLayerId,
        existingBlocks: strippedMap,
        existingGroups: nextGroups,
        components: nextComps,
        preserveExisting: strippedMap.size > 0,
      });

      for (const blk of built.blocks) {
        strippedMap.set(blk.id, blk);
      }

      const mergedGroups = syncGroupsWithComponents(
        [...nextGroups, ...built.newGroups],
        nextComps,
      );
      const nextBaseBodies = [built.record];

      commitSceneMutation(
        strippedMap,
        mergedGroups,
        layers,
        materials,
        built.blocks.map((b) => b.id),
        nextComps,
        nextAnchors,
        [],
        nextBaseBodies,
      );
      notifyStatus(
        `Corpo-base substituído por "${preset.name}" (${built.blocks.length} blocos).`,
      );
      window.setTimeout(() => engineRef.current?.frameModel(), 40);
    },
    [
      activeLayerId,
      activeMaterialId,
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      groups,
      layers,
      materials,
      notifyError,
      notifyStatus,
    ],
  );

  // =========================================================
  // Per-Face Selection & Face Appearance Actions
  // =========================================================

  const effectiveSelectedFaces = useMemo(
    () => selectedFaces.filter((f) => blockMap.has(f.blockId)),
    [blockMap, selectedFaces],
  );

  const selectFace = useCallback(
    (blockId: string, face: BlockFaceId, additive = false) => {
      if (!blockMap.has(blockId)) return;
      const target: FaceSelectionKey = { blockId, face };
      const targetKey = faceSelectionKeyStr(target);
      setSelectedFaces((prev) => {
        if (!additive) return [target];
        const exists = prev.some((item) => faceSelectionKeyStr(item) === targetKey);
        if (exists) {
          return prev.filter((item) => faceSelectionKeyStr(item) !== targetKey);
        }
        return [...prev, target];
      });
    },
    [blockMap],
  );

  const deselectFace = useCallback((target: FaceSelectionKey) => {
    const key = faceSelectionKeyStr(target);
    setSelectedFaces((prev) =>
      prev.filter((item) => faceSelectionKeyStr(item) !== key),
    );
  }, []);

  const clearFaceSelection = useCallback(() => {
    setSelectedFaces([]);
  }, []);

  const selectAllFacesOfSelectedBlocks = useCallback(
    (blockIdsOverride?: string[]) => {
      const ids = blockIdsOverride ?? effectiveSelectedIds;
      if (ids.length === 0) {
        notifyError('Selecione pelo menos um bloco para selecionar todas as suas faces.');
        return;
      }
      const next: FaceSelectionKey[] = [];
      for (const bid of ids) {
        if (!blockMap.has(bid)) continue;
        for (const face of BLOCK_FACE_IDS) {
          next.push({ blockId: bid, face });
        }
      }
      const normalized = normalizeFaceSelectionKeys(next);
      setSelectedFaces(normalized);
      notifyStatus(`${normalized.length} face(s) selecionadas.`);
    },
    [blockMap, effectiveSelectedIds, notifyError, notifyStatus],
  );

  const paintSelectedFaces = useCallback(
    (overridePatch?: FaceAppearance) => {
      const realOverride =
        overridePatch &&
        typeof overridePatch === 'object' &&
        !('nativeEvent' in overridePatch)
          ? overridePatch
          : undefined;
      const targets =
        effectiveSelectedFaces.length > 0
          ? effectiveSelectedFaces
          : effectiveSelectedIds.flatMap((bid) =>
              BLOCK_FACE_IDS.map((face) => ({ blockId: bid, face })),
            );
      if (targets.length === 0) {
        notifyError('Selecione uma ou mais faces (ou blocos) para preencher.');
        return;
      }

      const resolvedTex =
        activeTextureMapId === 'voxel_grid'
          ? null
          : activeTextureMapId === 'none'
            ? 'none'
            : activeTextureMapId;
      const cleanUv = sanitizeFaceUvConfig(activeFaceUv);
      const patch: FaceAppearance = realOverride ?? {
        color: activeColor,
        materialId: activeMaterialId,
        textureMapId: resolvedTex,
        ...(cleanUv ? { uv: cleanUv } : {}),
      };

      const allowSym =
        symmetryX &&
        (!activeEntityComponent ||
          activeEntityComponent.side === 'center' ||
          Boolean(activeEntityComponent.mirrorComponentId));

      const res = applyFillFacesWithMode(
        blockMap,
        targets,
        patch,
        realOverride ? 'replace' : fillPreserveMode,
        allowSym,
        lockedGroupIds,
      );
      if (res.changed) {
        if (patch.color) {
          recordColorUsed(patch.color!);
        }
        commitSceneMutation(
          res.nextMap,
          groups,
          layers,
          materials,
          effectiveSelectedIds,
          components,
          anchors,
          effectiveSelectedFaces,
        );
        notifyStatus(`Aparência aplicada a ${targets.length} face(s).`);
        emitTutorialEvent({ type: 'painted_or_material' });
      }
    },
    [
      activeColor,
      activeEntityComponent,
      activeFaceUv,
      activeMaterialId,
      activeTextureMapId,
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      effectiveSelectedFaces,
      effectiveSelectedIds,
      emitTutorialEvent,
      fillPreserveMode,
      groups,
      layers,
      lockedGroupIds,
      materials,
      notifyError,
      notifyStatus,
      symmetryX,
    ],
  );

  const eraseSelectedFacesPaint = useCallback(() => {
    const targets =
      effectiveSelectedFaces.length > 0
        ? effectiveSelectedFaces
        : effectiveSelectedIds.flatMap((bid) =>
            BLOCK_FACE_IDS.map((face) => ({ blockId: bid, face })),
          );
    if (targets.length === 0) return;

    const allowSym =
      symmetryX &&
      (!activeEntityComponent ||
        activeEntityComponent.side === 'center' ||
        Boolean(activeEntityComponent.mirrorComponentId));

    const res = applyEraseFaceOverrides(
      blockMap,
      targets,
      allowSym,
      lockedGroupIds,
    );
    if (res.changed) {
      commitSceneMutation(
        res.nextMap,
        groups,
        layers,
        materials,
        effectiveSelectedIds,
        components,
        anchors,
        effectiveSelectedFaces,
      );
      notifyStatus(`Pintura individual removida de ${targets.length} face(s).`);
    }
  }, [
    activeEntityComponent,
    anchors,
    blockMap,
    commitSceneMutation,
    components,
    effectiveSelectedFaces,
    effectiveSelectedIds,
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyStatus,
    symmetryX,
  ]);

  const copyFaceProperties = useCallback(
    (blockId?: string, face?: BlockFaceId) => {
      const target =
        blockId && face
          ? { blockId, face }
          : effectiveSelectedFaces[0] ??
            (primarySelectedBlock
              ? { blockId: primarySelectedBlock.id, face: 'pz' as BlockFaceId }
              : null);
      if (!target) {
        notifyError('Selecione uma face ou bloco para copiar suas propriedades.');
        return;
      }
      const blk = blockMap.get(target.blockId);
      if (!blk) return;
      const copied = extractCopiedFaceProperties(blk, target.face, materials);
      setCopiedFaceAppearance(copied);
      notifyStatus(
        `Face ${BLOCK_FACE_SHORT_LABELS[target.face]} copiada (${copied.color.toUpperCase()}).`,
      );
    },
    [blockMap, effectiveSelectedFaces, materials, notifyError, notifyStatus, primarySelectedBlock],
  );

  const pasteFaceProperties = useCallback(
    (targetFacesOverride?: FaceSelectionKey[]) => {
      if (!copiedFaceAppearance) {
        notifyError('Nenhuma propriedade de face copiada ainda.');
        return;
      }
      const targets =
        targetFacesOverride && targetFacesOverride.length > 0
          ? targetFacesOverride
          : effectiveSelectedFaces.length > 0
            ? effectiveSelectedFaces
            : effectiveSelectedIds.flatMap((bid) =>
                BLOCK_FACE_IDS.map((face) => ({ blockId: bid, face })),
              );
      if (targets.length === 0) {
        notifyError('Selecione uma ou mais faces (ou blocos) de destino para colar.');
        return;
      }

      const patch: FaceAppearance = {
        color: copiedFaceAppearance.color,
        materialId: copiedFaceAppearance.materialId,
        textureMapId: copiedFaceAppearance.textureMapId,
        ...(copiedFaceAppearance.uv ? { uv: { ...copiedFaceAppearance.uv } } : {}),
        cellGrid: copiedFaceAppearance.cellGrid
          ? cloneFaceCellGrid(copiedFaceAppearance.cellGrid)
          : undefined,
      };

      const allowSym =
        symmetryX &&
        (!activeEntityComponent ||
          activeEntityComponent.side === 'center' ||
          Boolean(activeEntityComponent.mirrorComponentId));

      const res = applyPaintFaces(
        blockMap,
        targets,
        patch,
        allowSym,
        lockedGroupIds,
      );
      if (res.changed) {
        commitSceneMutation(
          res.nextMap,
          groups,
          layers,
          materials,
          effectiveSelectedIds,
          components,
          anchors,
          effectiveSelectedFaces,
        );
        notifyStatus(`Propriedades coladas em ${targets.length} face(s).`);
      }
    },
    [
      activeEntityComponent,
      anchors,
      blockMap,
      commitSceneMutation,
      components,
      copiedFaceAppearance,
      effectiveSelectedFaces,
      effectiveSelectedIds,
      groups,
      layers,
      lockedGroupIds,
      materials,
      notifyError,
      notifyStatus,
      symmetryX,
    ],
  );

  // =========================================================
  // Per-Cell Surface Painting Actions & Live Stroke Handlers
  // =========================================================

  const effectiveSelectedCells = useMemo(
    () => selectedCells.filter((c) => blockMap.has(c.blockId)),
    [blockMap, selectedCells],
  );

  const setCellGridResolution = useCallback((cols: number, rows: number) => {
    setCellGridCols(clampCellResolution(cols));
    setCellGridRows(clampCellResolution(rows));
  }, []);

  const handleSetPaintMode = useCallback((nextMode: PaintMode) => {
    setPaintMode(nextMode);
    setPaintSubTool((prev) => {
      if (nextMode === 'cell' && prev === 'select_face') return 'select_cell';
      if (nextMode !== 'cell' && prev === 'select_cell') return 'select_face';
      return prev;
    });
  }, []);

  const toggleShowCellGrid = useCallback(() => {
    setShowCellGrid((prev) => !prev);
  }, []);

  const clearCellSelection = useCallback(() => {
    setSelectedCells([]);
  }, []);

  const handleCellStrokeStep = useCallback(
    (
      subTool: 'brush' | 'eraser' | 'select_cell',
      cells: FaceCellSelectionKey[],
      modifiers: { shiftKey: boolean },
    ) => {
      if (cells.length === 0) return;
      const s = stateRef.current;

      if (subTool === 'select_cell') {
        const isFirst = cellStrokeFirstSelectStepRef.current;
        cellStrokeFirstSelectStepRef.current = false;
        setSelectedCells((prev) => {
          const base = isFirst && !modifiers.shiftKey ? [] : [...prev];
          const map = new Map<string, FaceCellSelectionKey>();
          for (const item of base) {
            map.set(faceCellSelectionKeyStr(item), item);
          }
          for (const cell of cells) {
            const key = faceCellSelectionKeyStr(cell);
            if (isFirst && modifiers.shiftKey && cells.length === 1 && map.has(key)) {
              map.delete(key);
            } else {
              map.set(key, cell);
            }
          }
          return normalizeFaceCellSelectionKeys(Array.from(map.values()));
        });
        return;
      }

      const isEntityActive = s.studioMode === 'entity' && s.components.length > 0;
      const activeComp =
        isEntityActive && s.selectedComponentId
          ? s.components.find((c) => c.id === s.selectedComponentId) ?? null
          : null;

      const guardGroupIds = new Set(s.lockedGroupIds);
      for (const hid of s.hiddenGroupIds) guardGroupIds.add(hid);

      const allowedCells = cells.filter((cell) => {
        const blk = s.blockMap.get(cell.blockId);
        if (!blk) return false;
        if (isBlockLocked(blk, s.lockedGroupIds, s.lockedLayerIds)) return false;
        if (isEntityActive) {
          const compId = resolveBlockJointComponentId(blk, s.components, s.groups);
          if (compId !== null) {
            if (!activeComp || !activeComp.visible || activeComp.locked) return false;
            if (compId !== activeComp.id) return false;
          }
        }
        return true;
      });
      if (allowedCells.length === 0) return;

      const allowSym =
        s.symmetryX &&
        (!isEntityActive ||
          activeComp?.side === 'center' ||
          Boolean(activeComp?.mirrorComponentId));

      const res =
        subTool === 'eraser'
          ? applyEraseFaceCells(s.blockMap, allowedCells, allowSym, guardGroupIds)
          : applyPaintFaceCells(
              s.blockMap,
              allowedCells,
              { color: s.activeColor, materialId: s.activeMaterialId },
              s.cellGridCols,
              s.cellGridRows,
              allowSym,
              guardGroupIds,
            );

      if (res.changed) {
        stateRef.current.blockMap = res.nextMap;
        setBlockMap(res.nextMap);
        cellStrokeActiveChangedRef.current = true;
        cellStrokeAffectedCountRef.current += allowedCells.length;
      }
    },
    [isBlockLocked],
  );

  const handleCellStrokeEnd = useCallback(
    (
      subTool: 'brush' | 'eraser' | 'select_cell',
      cells: FaceCellSelectionKey[],
      _modifiers: { shiftKey: boolean },
    ) => {
      cellStrokeFirstSelectStepRef.current = true;
      if (subTool === 'select_cell') {
        if (cells.length > 0) {
          notifyStatus(`${cells.length} célula(s) atualizadas na seleção.`);
        }
        return;
      }

      if (!cellStrokeActiveChangedRef.current) {
        cellStrokeAffectedCountRef.current = 0;
        return;
      }

      const s = stateRef.current;
      const count = cellStrokeAffectedCountRef.current;
      cellStrokeActiveChangedRef.current = false;
      cellStrokeAffectedCountRef.current = 0;

      const cleanedFaces = normalizeFaceSelectionKeys(
        s.selectedFaces.filter((f) => s.blockMap.has(f.blockId)),
      );
      const syncedGroups =
        s.components.length > 0
          ? syncGroupsWithComponents(s.groups, s.components)
          : s.groups;

      setHistory((prev) =>
        pushHistory(
          prev,
          s.blockMap,
          syncedGroups,
          s.layers,
          s.materials,
          s.selectedIds,
          s.components,
          s.anchors,
          cleanedFaces,
          s.baseBodies,
        ),
      );
      setIsDirty(true);
      setAnalysisResult(null);
      setAnalysisError(null);

      if (subTool === 'brush') {
        recordColorUsed(s.activeColor);
        notifyStatus(
          count > 1
            ? `${count} células pintadas (${s.activeColor.toUpperCase()}).`
            : `Célula pintada (${s.activeColor.toUpperCase()}).`,
        );
        emitTutorialEvent({ type: 'painted_or_material' });
        emitTutorialEvent({ type: 'painted_cell' });
      } else {
        notifyStatus(
          count > 1
            ? `${count} células apagadas para a cor base da face.`
            : 'Célula apagada para a cor base da face.',
        );
      }
    },
    [emitTutorialEvent, notifyStatus],
  );

  // Randomizer Brush Planning, Execution & Atomic History Batching
  const resolveRandomBrushEntityContext = useCallback(() => {
    const s = stateRef.current;
    const isEntityActive = s.studioMode === 'entity' && s.components.length > 0;
    const activeComp =
      isEntityActive && s.selectedComponentId
        ? s.components.find((c) => c.id === s.selectedComponentId) ?? null
        : null;
    const activeSubGroup = isEntityActive
      ? s.groups.find(
          (g) => g.id === s.activeGroupId && isGroupBoundToComponent(g, activeComp),
        ) ?? null
      : null;
    const effectiveGroupId = isEntityActive
      ? activeSubGroup?.id ?? activeComp?.groupId ?? undefined
      : s.activeGroupId ?? undefined;
    return {
      effectiveGroupId,
      effectiveLayerId: s.activeLayerId,
      activeJointComponentId:
        isEntityActive && activeComp ? activeComp.id : undefined,
    };
  }, []);

  const executeSingleRandomBrushStep = useCallback(
    (
      hitCtx: RandomBrushHitContext,
      seedUsed: number,
      excludeTargetKeys?: Set<string>,
    ) => {
      const s = stateRef.current;
      const entityCtx = resolveRandomBrushEntityContext();
      const plan = computeRandomBrushPlan({
        map: s.blockMap,
        hit: hitCtx,
        settings: s.randomBrushSettings,
        materials: s.materials,
        colorStudio,
        activeColor: s.activeColor,
        activeMaterialId: s.activeMaterialId,
        selectedIds: s.selectedIds,
        favoriteBlocks: s.favoriteBrushBlocks,
        activeGroupId: entityCtx.effectiveGroupId,
        activeLayerId: entityCtx.effectiveLayerId,
        activeJointComponentId: entityCtx.activeJointComponentId,
        lockedGroups: s.lockedGroupIds,
        lockedLayers: s.lockedLayerIds,
        hiddenGroups: s.hiddenGroupIds,
        hiddenLayers: s.hiddenLayerIds,
        defaultCellCols: s.cellGridCols,
        defaultCellRows: s.cellGridRows,
        excludeTargetKeys,
        seedOverride: seedUsed,
      });
      const result = applyRandomBrushPlan(s.blockMap, plan);
      return { plan, result };
    },
    [colorStudio, resolveRandomBrushEntityContext],
  );

  const handleRandomBrushStrokeStart = useCallback(
    (
      hitCtx: RandomBrushHitContext,
      _modifiers: { shiftKey: boolean; altKey: boolean },
    ) => {
      const s = stateRef.current;
      if (s.randomBrushSettings.applyMode === 'confirm') {
        setStagedRandomBrushHit(hitCtx);
        notifyStatus(
          'Prévia do Pincel Aleatório fixada. Clique em Confirmar (ou Enter) para aplicar.',
        );
        return;
      }

      brushDragActiveRef.current = true;
      brushDragChangedRef.current = false;
      brushDragVisitedKeysRef.current.clear();
      brushDragAffectedCountRef.current = 0;
      const startSeed = sanitizeBrushSeed(s.randomBrushSettings.seed);
      brushDragSeedRef.current = startSeed;
      brushDragLastHitRef.current = hitCtx;

      const { result } = executeSingleRandomBrushStep(
        hitCtx,
        startSeed,
        brushDragVisitedKeysRef.current,
      );
      if (result.changed) {
        for (const k of result.touchedTargetKeys) {
          brushDragVisitedKeysRef.current.add(k);
        }
        stateRef.current.blockMap = result.nextMap;
        setBlockMap(result.nextMap);
        brushDragChangedRef.current = true;
        brushDragAffectedCountRef.current += result.affectedIds.length;
      }
    },
    [executeSingleRandomBrushStep, notifyStatus],
  );

  const handleRandomBrushStrokeStep = useCallback(
    (
      hitCtx: RandomBrushHitContext,
      _modifiers: { shiftKey: boolean; altKey: boolean },
    ) => {
      if (!brushDragActiveRef.current) return;
      const s = stateRef.current;
      if (s.randomBrushSettings.applyMode !== 'immediate') return;

      const nextSeed = s.randomBrushSettings.lockSeed
        ? sanitizeBrushSeed(s.randomBrushSettings.seed)
        : nextDeterministicSeed(brushDragSeedRef.current);
      brushDragSeedRef.current = nextSeed;
      brushDragLastHitRef.current = hitCtx;

      const { result } = executeSingleRandomBrushStep(
        hitCtx,
        nextSeed,
        brushDragVisitedKeysRef.current,
      );
      if (result.changed) {
        for (const k of result.touchedTargetKeys) {
          brushDragVisitedKeysRef.current.add(k);
        }
        stateRef.current.blockMap = result.nextMap;
        setBlockMap(result.nextMap);
        brushDragChangedRef.current = true;
        brushDragAffectedCountRef.current += result.affectedIds.length;
      }
    },
    [executeSingleRandomBrushStep],
  );

  const handleRandomBrushStrokeEnd = useCallback(() => {
    if (!brushDragActiveRef.current) return;
    brushDragActiveRef.current = false;

    const s = stateRef.current;
    const lastHit = brushDragLastHitRef.current;
    const lastSeed = brushDragSeedRef.current;
    const changed = brushDragChangedRef.current;
    brushDragChangedRef.current = false;
    brushDragVisitedKeysRef.current.clear();

    if (!changed) {
      return;
    }

    const cleanedSelectedIds = s.selectedIds.filter((id) => s.blockMap.has(id));
    const cleanedFaces = normalizeFaceSelectionKeys(
      s.selectedFaces.filter((f) => s.blockMap.has(f.blockId)),
    );
    const syncedGroups =
      s.components.length > 0
        ? syncGroupsWithComponents(s.groups, s.components)
        : s.groups;

    setSelectedIds(cleanedSelectedIds);
    setSelectedFaces(cleanedFaces);
    setHistory((prev) =>
      pushHistory(
        prev,
        s.blockMap,
        syncedGroups,
        s.layers,
        s.materials,
        cleanedSelectedIds,
        s.components,
        s.anchors,
        cleanedFaces,
        s.baseBodies,
      ),
    );
    setIsDirty(true);
    setAnalysisResult(null);
    setAnalysisError(null);

    if (lastHit) {
      setLastRandomBrushRun({ hit: lastHit, seedUsed: lastSeed });
    }
    if (!s.randomBrushSettings.lockSeed) {
      setRandomBrushSettings((prev) => ({
        ...prev,
        seed: nextDeterministicSeed(lastSeed),
      }));
    }
    notifyStatus(
      `Pincel Aleatório aplicado (${brushDragAffectedCountRef.current} alvo(s) atualizado(s)).`,
    );
    brushDragAffectedCountRef.current = 0;
  }, [notifyStatus]);

  const confirmStagedRandomBrush = useCallback(() => {
    if (!stagedRandomBrushHit) {
      notifyError('Nenhuma prévia pendente para confirmar.');
      return;
    }
    const s = stateRef.current;
    const seedUsed = sanitizeBrushSeed(s.randomBrushSettings.seed);
    const { result } = executeSingleRandomBrushStep(stagedRandomBrushHit, seedUsed);
    if (!result.changed) {
      setStagedRandomBrushHit(null);
      notifyError(result.summaryText);
      return;
    }
    const nextSelectedIds = s.selectedIds.filter((id) => result.nextMap.has(id));
    commitSceneMutation(
      result.nextMap,
      s.groups,
      s.layers,
      s.materials,
      nextSelectedIds,
    );
    setLastRandomBrushRun({ hit: stagedRandomBrushHit, seedUsed });
    setStagedRandomBrushHit(null);
    if (!s.randomBrushSettings.lockSeed) {
      setRandomBrushSettings((prev) => ({
        ...prev,
        seed: nextDeterministicSeed(seedUsed),
      }));
    }
    notifyStatus(result.summaryText);
  }, [
    commitSceneMutation,
    executeSingleRandomBrushStep,
    notifyError,
    notifyStatus,
    stagedRandomBrushHit,
  ]);

  const cancelStagedRandomBrush = useCallback(() => {
    setStagedRandomBrushHit(null);
    notifyStatus('Prévia do Pincel Aleatório cancelada.');
  }, [notifyStatus]);

  const repeatLastRandomBrush = useCallback(() => {
    const target =
      lastRandomBrushRun ??
      (randomBrushHoverContext
        ? {
            hit: randomBrushHoverContext,
            seedUsed: sanitizeBrushSeed(stateRef.current.randomBrushSettings.seed),
          }
        : null);
    if (!target) {
      notifyError('Aplique o Pincel Aleatório pelo menos uma vez antes de repetir.');
      return;
    }
    const s = stateRef.current;
    const { result } = executeSingleRandomBrushStep(target.hit, target.seedUsed);
    if (!result.changed) {
      notifyError(result.summaryText);
      return;
    }
    const nextSelectedIds = s.selectedIds.filter((id) => result.nextMap.has(id));
    commitSceneMutation(
      result.nextMap,
      s.groups,
      s.layers,
      s.materials,
      nextSelectedIds,
    );
    notifyStatus(`Última geração repetida (Seed ${target.seedUsed}): ${result.summaryText}`);
  }, [
    commitSceneMutation,
    executeSingleRandomBrushStep,
    lastRandomBrushRun,
    notifyError,
    notifyStatus,
    randomBrushHoverContext,
  ]);

  const generateNewRandomBrushSeed = useCallback(() => {
    const seed = generateInteractiveBrushSeed();
    setRandomBrushSettings((prev) => ({ ...prev, seed }));
    notifyStatus(`Nova seed gerada: ${seed}`);
  }, [notifyStatus]);

  const addSelectedBlockToBrushFavorites = useCallback(() => {
    const s = stateRef.current;
    const selected =
      s.selectedIds.length > 0 ? s.blockMap.get(s.selectedIds[0]) ?? null : null;
    const tpl: FavoriteBrushBlockTemplate = selected
      ? {
          id: `fav_blk_${Date.now().toString(36)}`,
          name: `${selected.w}×${selected.h}×${selected.d}`,
          w: selected.w,
          h: selected.h,
          d: selected.d,
          color: selected.color,
          materialId: selected.materialId,
        }
      : {
          id: `fav_blk_${Date.now().toString(36)}`,
          name: `${s.buildSize.w}×${s.buildSize.h}×${s.buildSize.d}`,
          w: s.buildSize.w,
          h: s.buildSize.h,
          d: s.buildSize.d,
          color: s.activeColor,
          materialId: s.activeMaterialId,
        };
    setFavoriteBrushBlocks((prev) => [...prev, tpl]);
    notifyStatus(`Bloco favorito salvo: ${tpl.name}`);
  }, [notifyStatus]);

  const removeBrushFavoriteBlock = useCallback((id: string) => {
    setFavoriteBrushBlocks((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const liveRandomBrushPreviewPlan = useMemo<RandomBrushPlan | null>(() => {
    if (activeTool !== 'random_brush' || workspaceMode !== 'sculpt') return null;
    const anchorHit = stagedRandomBrushHit ?? randomBrushHoverContext;
    if (!anchorHit) return null;
    const isEntityActive = studioMode === 'entity' && components.length > 0;
    const activeComp =
      isEntityActive && selectedComponentId
        ? components.find((c) => c.id === selectedComponentId) ?? null
        : null;
    return computeRandomBrushPlan({
      map: blockMap,
      hit: anchorHit,
      settings: randomBrushSettings,
      materials,
      colorStudio,
      activeColor,
      activeMaterialId,
      selectedIds,
      favoriteBlocks: favoriteBrushBlocks,
      activeGroupId: isEntityActive
        ? activeComp?.groupId ?? undefined
        : activeGroupId ?? undefined,
      activeLayerId,
      activeJointComponentId:
        isEntityActive && activeComp ? activeComp.id : undefined,
      lockedGroups: lockedGroupIds,
      lockedLayers: lockedLayerIds,
      hiddenGroups: hiddenGroupIds,
      hiddenLayers: hiddenLayerIds,
      defaultCellCols: cellGridCols,
      defaultCellRows: cellGridRows,
    });
  }, [
    activeColor,
    activeGroupId,
    activeLayerId,
    activeMaterialId,
    activeTool,
    blockMap,
    cellGridCols,
    cellGridRows,
    colorStudio,
    components,
    favoriteBrushBlocks,
    hiddenGroupIds,
    hiddenLayerIds,
    lockedGroupIds,
    lockedLayerIds,
    materials,
    randomBrushHoverContext,
    randomBrushSettings,
    selectedComponentId,
    selectedIds,
    stagedRandomBrushHit,
    studioMode,
    workspaceMode,
  ]);

  const paintSelectedCells = useCallback(() => {
    if (effectiveSelectedCells.length === 0) {
      notifyError('Selecione uma ou mais células primeiro.');
      return;
    }
    const allowSym =
      symmetryX &&
      (!activeEntityComponent ||
        activeEntityComponent.side === 'center' ||
        Boolean(activeEntityComponent.mirrorComponentId));

    const res = applyPaintFaceCells(
      blockMap,
      effectiveSelectedCells,
      { color: activeColor, materialId: activeMaterialId },
      cellGridCols,
      cellGridRows,
      allowSym,
      lockedGroupIds,
    );
    if (res.changed) {
      recordColorUsed(activeColor);
      commitSceneMutation(
        res.nextMap,
        groups,
        layers,
        materials,
        effectiveSelectedIds,
        components,
        anchors,
        effectiveSelectedFaces,
      );
      notifyStatus(`${effectiveSelectedCells.length} célula(s) preenchidas.`);
      emitTutorialEvent({ type: 'painted_or_material' });
      emitTutorialEvent({ type: 'painted_cell' });
    }
  }, [
    activeColor,
    activeEntityComponent,
    activeMaterialId,
    anchors,
    blockMap,
    cellGridCols,
    cellGridRows,
    commitSceneMutation,
    components,
    effectiveSelectedCells,
    effectiveSelectedFaces,
    effectiveSelectedIds,
    emitTutorialEvent,
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyError,
    notifyStatus,
    symmetryX,
  ]);

  const eraseSelectedCells = useCallback(() => {
    if (effectiveSelectedCells.length === 0) return;
    const allowSym =
      symmetryX &&
      (!activeEntityComponent ||
        activeEntityComponent.side === 'center' ||
        Boolean(activeEntityComponent.mirrorComponentId));

    const res = applyEraseFaceCells(
      blockMap,
      effectiveSelectedCells,
      allowSym,
      lockedGroupIds,
    );
    if (res.changed) {
      commitSceneMutation(
        res.nextMap,
        groups,
        layers,
        materials,
        effectiveSelectedIds,
        components,
        anchors,
        effectiveSelectedFaces,
      );
      notifyStatus(`${effectiveSelectedCells.length} célula(s) apagadas.`);
    }
  }, [
    activeEntityComponent,
    anchors,
    blockMap,
    commitSceneMutation,
    components,
    effectiveSelectedCells,
    effectiveSelectedFaces,
    effectiveSelectedIds,
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyStatus,
    symmetryX,
  ]);

  const applyCellResolutionToSelectedFaces = useCallback(
    (colsOverride?: number, rowsOverride?: number) => {
      const cols = clampCellResolution(colsOverride ?? cellGridCols);
      const rows = clampCellResolution(rowsOverride ?? cellGridRows);
      const targets: FaceSelectionKey[] =
        effectiveSelectedFaces.length > 0
          ? effectiveSelectedFaces
          : effectiveSelectedCells.length > 0
            ? normalizeFaceSelectionKeys(
                effectiveSelectedCells.map((c) => ({
                  blockId: c.blockId,
                  face: c.face,
                })),
              )
            : [];

      if (targets.length === 0) {
        notifyError('Selecione uma ou mais faces para aplicar a resolução da grade.');
        return;
      }

      const allowSym =
        symmetryX &&
        (!activeEntityComponent ||
          activeEntityComponent.side === 'center' ||
          Boolean(activeEntityComponent.mirrorComponentId));

      const res = applySetFaceCellResolution(
        blockMap,
        targets,
        cols,
        rows,
        allowSym,
        lockedGroupIds,
      );
      if (res.changed) {
        setSelectedCells([]);
        commitSceneMutation(
          res.nextMap,
          groups,
          layers,
          materials,
          effectiveSelectedIds,
          components,
          anchors,
          effectiveSelectedFaces,
        );
        notifyStatus(
          `Resolução ${cols}×${rows} aplicada a ${targets.length} face(s).`,
        );
      } else {
        notifyStatus(`Face(s) já estão na resolução ${cols}×${rows}.`);
      }
    },
    [
      activeEntityComponent,
      anchors,
      blockMap,
      cellGridCols,
      cellGridRows,
      commitSceneMutation,
      components,
      effectiveSelectedCells,
      effectiveSelectedFaces,
      effectiveSelectedIds,
      groups,
      layers,
      lockedGroupIds,
      materials,
      notifyError,
      notifyStatus,
      symmetryX,
    ],
  );

  const applyCellResolutionToSelectedBlocks = useCallback(
    (colsOverride?: number, rowsOverride?: number) => {
      const cols = clampCellResolution(colsOverride ?? cellGridCols);
      const rows = clampCellResolution(rowsOverride ?? cellGridRows);
      if (effectiveSelectedIds.length === 0) {
        notifyError('Selecione pelo menos um bloco para aplicar a resolução.');
        return;
      }
      const allowSym =
        symmetryX &&
        (!activeEntityComponent ||
          activeEntityComponent.side === 'center' ||
          Boolean(activeEntityComponent.mirrorComponentId));

      const res = applySetBlockCellResolution(
        blockMap,
        effectiveSelectedIds,
        cols,
        rows,
        allowSym,
        lockedGroupIds,
      );
      if (res.changed) {
        setSelectedCells([]);
        commitSceneMutation(
          res.nextMap,
          groups,
          layers,
          materials,
          effectiveSelectedIds,
          components,
          anchors,
          effectiveSelectedFaces,
        );
        notifyStatus(
          `Resolução ${cols}×${rows} aplicada a ${effectiveSelectedIds.length} bloco(s).`,
        );
      } else {
        notifyStatus(`Bloco(s) já estão na resolução ${cols}×${rows}.`);
      }
    },
    [
      activeEntityComponent,
      anchors,
      blockMap,
      cellGridCols,
      cellGridRows,
      commitSceneMutation,
      components,
      effectiveSelectedFaces,
      effectiveSelectedIds,
      groups,
      layers,
      lockedGroupIds,
      materials,
      notifyError,
      notifyStatus,
      symmetryX,
    ],
  );

  const fillSelectedBlocksAllFaces = useCallback(() => {
    if (effectiveSelectedIds.length === 0) {
      notifyError('Selecione um ou mais blocos para preencher todas as faces.');
      return;
    }
    const resolvedTex =
      activeTextureMapId === 'voxel_grid'
        ? null
        : activeTextureMapId === 'none'
          ? 'none'
          : activeTextureMapId;
    const cleanUv = sanitizeFaceUvConfig(activeFaceUv);
    const patch: FaceAppearance = {
      color: activeColor,
      materialId: activeMaterialId,
      textureMapId: resolvedTex,
      ...(cleanUv ? { uv: cleanUv } : {}),
    };
    const allowSym =
      symmetryX &&
      (!activeEntityComponent ||
        activeEntityComponent.side === 'center' ||
        Boolean(activeEntityComponent.mirrorComponentId));

    const res = applyFillBlockAllFaces(
      blockMap,
      effectiveSelectedIds,
      patch,
      fillPreserveMode,
      allowSym,
      lockedGroupIds,
    );
    if (res.changed) {
      recordColorUsed(activeColor);
      commitSceneMutation(
        res.nextMap,
        groups,
        layers,
        materials,
        effectiveSelectedIds,
        components,
        anchors,
        effectiveSelectedFaces,
      );
      notifyStatus(
        fillPreserveMode === 'preserve_painted'
          ? `${effectiveSelectedIds.length} bloco(s) preenchidos preservando células pintadas.`
          : `Todas as faces de ${effectiveSelectedIds.length} bloco(s) preenchidas.`,
      );
      emitTutorialEvent({ type: 'painted_or_material' });
    }
  }, [
    activeColor,
    activeEntityComponent,
    activeFaceUv,
    activeMaterialId,
    activeTextureMapId,
    anchors,
    blockMap,
    commitSceneMutation,
    components,
    effectiveSelectedFaces,
    effectiveSelectedIds,
    emitTutorialEvent,
    fillPreserveMode,
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyError,
    notifyStatus,
    symmetryX,
  ]);

  const duplicateCurrentProject = useCallback(() => {
    const newId = generateProjectId();
    const copyName = `${projectName.trim() || 'Ativo'} (Cópia)`;
    const now = new Date().toISOString();
    setProjectId(newId);
    setProjectName(copyName);
    setCreatedAt(now);

    const skel =
      components.length > 0 ? buildSkeletonFromComponents(components) : null;
    const project = buildMfsProject({
      projectId: newId,
      projectName: copyName,
      assetType,
      voxelUnit,
      spatialUnit,
      createdAt: now,
      transform,
      voxels: blockMap,
      symmetryX,
      groups,
      layers,
      materials,
      anchors,
      joints: skel?.joints,
      skeleton: skel?.skeleton,
      entity: currentEntityPayload(),
      baseBodies,
      categoryData,
      existingMetadata: projectMetadata,
    });
    const updatedList = saveProjectToLocalStorage(project);
    setSavedProjects(updatedList);
    setIsDirty(false);
    notifyStatus(`Projeto duplicado como "${copyName}".`);
  }, [
    anchors,
    assetType,
    baseBodies,
    blockMap,
    categoryData,
    components,
    currentEntityPayload,
    groups,
    layers,
    materials,
    notifyStatus,
    projectMetadata,
    projectName,
    spatialUnit,
    symmetryX,
    transform,
    voxelUnit,
  ]);

  const duplicateSavedRecord = useCallback(
    (record: SavedProjectRecord) => {
      const updated = duplicateSavedProject(record);
      setSavedProjects(updated);
      notifyStatus(`Cópia de "${record.projectName}" criada.`);
    },
    [notifyStatus],
  );

  const loadProjectData = useCallback(
    (
      project: MfsProjectFile,
      sourceLabel: string,
      migratedFromVersion?: string | null,
    ) => {
      const nextMap = createBlockMapFromList(project.voxels);
      const nextGroups = project.metadata.groups ?? [];
      const nextLayers =
        project.metadata.layers && project.metadata.layers.length > 0
          ? project.metadata.layers
          : createDefaultLayers();
      const nextMaterials =
        project.metadata.materials && project.metadata.materials.length > 0
          ? project.metadata.materials
          : createDefaultMaterials();
      const nextEntity = project.metadata.entity ?? null;
      const nextComps = nextEntity?.components ?? [];
      const nextAnchors = project.metadata.anchors ?? [];
      const nextBaseBodies = project.metadata.baseBodies ?? [];
      const isEntity = nextEntity?.studioMode === 'entity';
      const defaultPart =
        nextComps.find((c) => c.id === 'hum_head') ??
        nextComps.find((c) => c.kind === 'part') ??
        nextComps[0] ??
        null;

      setProjectId(project.projectId);
      setProjectName(project.projectName);
      setAssetTypeState(project.assetType);
      setVoxelUnit(project.voxelUnit);
      setSpatialUnit(project.spatialUnit ?? createDefaultSpatialUnit());
      setCreatedAt(project.createdAt);
      setTransform(project.transform);
      setCategoryData(
        resolveCategoryData(
          project.assetType,
          project.metadata.categoryData as Record<string, unknown>,
        ),
      );
      setProjectMetadata(project.metadata);
      setStudioMode(nextEntity?.studioMode ?? 'asset');
      setEntityType(nextEntity?.entityType ?? null);
      setComponents(nextComps);
      setAnchors(nextAnchors);
      setBaseBodies(nextBaseBodies);
      setSelectedComponentId(defaultPart?.id ?? null);
      setIsolatedComponentId(null);
      setSelectedAnchorId(null);
      setPoseRotations({});
      setWorkspaceMode('sculpt');
      setActiveTool(isEntity ? 'select' : 'build');
      setShowJoints(true);
      setShowGeometry(true);
      setShowBindingLinks(false);
      setShowConnectionPoints(!isEntity);
      setShowGuides(true);

      setSymmetryX(Boolean(project.metadata.symmetryX));
      setBlockMap(nextMap);
      setGroups(nextGroups);
      setLayers(nextLayers);
      setMaterials(nextMaterials);
      setSelectedIds([]);
      setSelectedFaces([]);
      setActiveGroupId(defaultPart?.groupId ?? null);
      setActiveLayerId(nextLayers[0]?.id ?? 'layer_main');
      setActiveMaterialId(nextMaterials[0]?.id ?? DEFAULT_MATERIAL_ID);
      setHistory(
        createHistory(
          nextMap,
          nextGroups,
          nextLayers,
          nextMaterials,
          [],
          100,
          nextComps,
          nextAnchors,
          [],
          nextBaseBodies,
        ),
      );
      setIsDirty(false);
      setAnalysisResult(null);
      setAnalysisError(null);
      setOpenModalVisible(false);

      const migrationNote =
        migratedFromVersion && migratedFromVersion !== project.version
          ? ` (migrado de v${migratedFromVersion})`
          : '';
      notifyStatus(
        `Projeto "${project.projectName}" carregado (${sourceLabel})${migrationNote}.`,
      );
      window.setTimeout(() => engineRef.current?.frameModel(), 40);
    },
    [notifyStatus],
  );

  const saveLocalProject = useCallback(() => {
    const skel =
      components.length > 0 ? buildSkeletonFromComponents(components) : null;
    const project = buildMfsProject({
      projectId,
      projectName,
      assetType,
      voxelUnit,
      spatialUnit,
      createdAt,
      transform,
      voxels: blockMap,
      symmetryX,
      groups,
      layers,
      materials,
      anchors,
      joints: skel?.joints,
      skeleton: skel?.skeleton,
      entity: currentEntityPayload(),
      baseBodies,
      categoryData,
      existingMetadata: projectMetadata,
    });
    const updatedList = saveProjectToLocalStorage(project);
    setSavedProjects(updatedList);
    setIsDirty(false);
    notifyStatus(`Projeto "${project.projectName}" salvo localmente.`);
    emitTutorialEvent({ type: 'saved_local' });
  }, [
    anchors,
    assetType,
    baseBodies,
    blockMap,
    categoryData,
    components,
    createdAt,
    currentEntityPayload,
    groups,
    layers,
    materials,
    notifyStatus,
    projectId,
    projectMetadata,
    projectName,
    spatialUnit,
    symmetryX,
    transform,
    voxelUnit,
  ]);

  const removeSavedProject = useCallback(
    (id: string) => {
      const updated = deleteSavedProject(id);
      setSavedProjects(updated);
      notifyStatus('Projeto removido do armazenamento local.');
    },
    [notifyStatus],
  );

  const exportMfs = useCallback(() => {
    const skel =
      components.length > 0 ? buildSkeletonFromComponents(components) : null;
    const project = buildMfsProject({
      projectId,
      projectName,
      assetType,
      voxelUnit,
      spatialUnit,
      createdAt,
      transform,
      voxels: blockMap,
      symmetryX,
      groups,
      layers,
      materials,
      anchors,
      joints: skel?.joints,
      skeleton: skel?.skeleton,
      entity: currentEntityPayload(),
      baseBodies,
      categoryData,
      existingMetadata: projectMetadata,
    });
    const json = exportToMfsJson(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFilename(project.projectName);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notifyStatus(`Arquivo ${sanitizeFilename(project.projectName)} exportado.`);
    emitTutorialEvent({ type: 'exported_mfs' });
  }, [
    anchors,
    assetType,
    baseBodies,
    blockMap,
    categoryData,
    components,
    createdAt,
    currentEntityPayload,
    groups,
    layers,
    materials,
    notifyStatus,
    projectId,
    projectMetadata,
    projectName,
    spatialUnit,
    symmetryX,
    transform,
    voxelUnit,
  ]);

  const importMfsFromFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const { project, migratedFromVersion } = parseMfsFileWithInfo(text);
        loadProjectData(project, file.name, migratedFromVersion);
      } catch (err) {
        notifyError((err as Error).message || 'Falha ao importar o arquivo .mfs.');
      }
    },
    [loadProjectData, notifyError],
  );

  const exportGltfOrGlb = useCallback(
    async (
      options: GltfExportOptions,
    ): Promise<{ stats: BuiltExportStats; byteLength: number }> => {
      const res = await exportSceneToGltfOrGlb(
        {
          projectName,
          blocks: blockMap,
          materials,
          groups,
          components,
          anchors,
          transform,
          hiddenLayers: hiddenLayerIds,
          poseRotations: options.includePose ? poseRotations : {},
        },
        options,
      );
      const blob =
        options.format === 'glb'
          ? new Blob([res.data as ArrayBuffer], { type: 'model/gltf-binary' })
          : new Blob([JSON.stringify(res.data, null, 2)], {
              type: 'model/gltf+json',
            });
      const filename = sanitizeFilename(projectName, options.format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notifyStatus(
        `${filename} exportado (${res.stats.meshCount} malhas, ${res.stats.jointCount} juntas).`,
      );
      emitTutorialEvent({ type: 'exported_glb' });
      return { stats: res.stats, byteLength: blob.size };
    },
    [
      anchors,
      blockMap,
      components,
      emitTutorialEvent,
      groups,
      hiddenLayerIds,
      materials,
      notifyStatus,
      poseRotations,
      projectName,
      transform,
    ],
  );

  const previewVisualImage = useCallback(
    async (options: ImageExportOptions): Promise<RenderedImageResult> => {
      return renderVisualAssetExport(
        {
          projectName,
          blocks: blockMap,
          materials,
          groups,
          components,
          anchors,
          transform,
          hiddenLayers: hiddenLayerIds,
          poseRotations,
        },
        options,
      );
    },
    [
      anchors,
      blockMap,
      components,
      groups,
      hiddenLayerIds,
      materials,
      poseRotations,
      projectName,
      transform,
    ],
  );

  const exportVisualImage = useCallback(
    async (options: ImageExportOptions): Promise<RenderedImageResult> => {
      const rendered = await previewVisualImage(options);
      const filename = sanitizeFilename(projectName, options.format);
      const url = URL.createObjectURL(rendered.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notifyStatus(
        `Imagem ${filename} exportada (${rendered.width}×${rendered.height}px).`,
      );
      return rendered;
    },
    [notifyStatus, previewVisualImage, projectName],
  );

  // Camera
  const setCameraPreset = useCallback(
    (preset: CameraPreset) => {
      engineRef.current?.setCameraPreset(preset);
      emitTutorialEvent({ type: 'framed_or_camera' });
    },
    [emitTutorialEvent],
  );

  const frameModel = useCallback(() => {
    engineRef.current?.frameModel();
    emitTutorialEvent({ type: 'framed_or_camera' });
  }, [emitTutorialEvent]);

  const toggleProjectionMode = useCallback(() => {
    setProjectionMode((prev) =>
      prev === 'perspective' ? 'orthographic' : 'perspective',
    );
  }, []);

  // Gemini Decision 1 Classification
  const analyzeModel = useCallback(async () => {
    if (blockMap.size === 0) {
      setAnalysisError('Adicione pelo menos 1 bloco antes de analisar.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const bounds = computeModelBounds(blockMap);
      const blocks = serializeBlockMap(blockMap);
      const snapshotBase64 = engineRef.current?.capturePngBase64();

      const response = await fetch('/api/analyze-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName,
          assetType,
          voxelCount: blocks.length,
          symmetryX,
          bounds,
          uniqueColors: countUniqueColors(blockMap),
          sampleCoords: blocks.slice(0, 64).map((b) => ({
            x: b.x,
            y: b.y,
            z: b.z,
            w: b.w,
            h: b.h,
            d: b.d,
            color: b.color,
          })),
          snapshotBase64,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `Erro HTTP ${response.status}`);
      }
      setAnalysisResult(data as AssetAnalysisResult);
    } catch (err) {
      setAnalysisError((err as Error).message || 'Erro ao classificar modelo.');
    } finally {
      setAnalyzing(false);
    }
  }, [assetType, blockMap, projectName, symmetryX]);

  const createCurrentBackupSnapshot = useCallback(
    (suffixLabel = '(Backup antes do AI Lab)') => {
      if (blockMap.size === 0) return;
      const skel =
        components.length > 0 ? buildSkeletonFromComponents(components) : null;
      const backup = buildMfsProject({
        projectId: generateProjectId(),
        projectName: `${projectName.trim() || 'Ativo'} ${suffixLabel}`,
        assetType,
        voxelUnit,
        spatialUnit,
        createdAt: new Date().toISOString(),
        transform,
        voxels: blockMap,
        symmetryX,
        groups,
        layers,
        materials,
        anchors,
        joints: skel?.joints,
        skeleton: skel?.skeleton,
        entity: currentEntityPayload(),
        baseBodies,
        categoryData,
        existingMetadata: projectMetadata,
      });
      const updatedList = saveProjectToLocalStorage(backup);
      setSavedProjects(updatedList);
    },
    [
      anchors,
      assetType,
      baseBodies,
      blockMap,
      categoryData,
      components,
      currentEntityPayload,
      groups,
      layers,
      materials,
      projectMetadata,
      projectName,
      spatialUnit,
      symmetryX,
      transform,
      voxelUnit,
    ],
  );

  const applyAiVoxelResult = useCallback(
    (
      result: AiGeneratedVoxelResult,
      mode: AiApplyMode,
      selectedGroupIds?: string[],
    ) => {
      if (mode === 'new_project') {
        createCurrentBackupSnapshot();
        const filtered =
          selectedGroupIds && selectedGroupIds.length > 0
            ? filterAiResultByGroups(result, selectedGroupIds)
            : null;
        if (filtered) {
          const nextProj = buildMfsProject({
            projectId: generateProjectId(),
            projectName: result.project.projectName,
            assetType: result.project.assetType,
            voxelUnit: result.project.voxelUnit,
            spatialUnit: result.project.spatialUnit,
            createdAt: new Date().toISOString(),
            voxels: createBlockMapFromList(filtered.blocks),
            symmetryX: result.project.metadata.symmetryX,
            groups: filtered.groups,
            materials: result.materials,
            anchors: filtered.anchors,
            existingMetadata: result.project.metadata,
          });
          loadProjectData(nextProj, 'AI Lab');
        } else {
          loadProjectData(result.project, 'AI Lab');
        }
        return;
      }

      if (mode === 'replace_with_backup') {
        createCurrentBackupSnapshot();
        const filtered =
          selectedGroupIds && selectedGroupIds.length > 0
            ? filterAiResultByGroups(result, selectedGroupIds)
            : {
                blocks: result.blocks,
                groups: result.groups,
                materials: result.materials,
                anchors: result.anchors,
              };
        const nextMap = createBlockMapFromList(
          filtered.blocks.map((b) => ({
            ...b,
            id: generateBlockId(),
            layerId: activeLayerId,
          })),
        );
        const nextMats = [...materials];
        const existingMatIds = new Set(nextMats.map((m) => m.id));
        for (const m of filtered.materials) {
          if (!existingMatIds.has(m.id)) {
            existingMatIds.add(m.id);
            nextMats.push({ ...m });
          }
        }
        const nextGroups = filtered.groups.map((g) => ({
          ...g,
          layerId: activeLayerId,
        }));
        const allNewIds = Array.from(nextMap.keys());
        commitSceneMutation(
          nextMap,
          nextGroups,
          layers,
          nextMats,
          allNewIds,
          undefined,
          filtered.anchors,
          [],
        );
        notifyStatus(
          `Modelo AI Lab aplicado (${allNewIds.length} blocos). Cópia de segurança salva localmente e Ctrl+Z disponível.`,
        );
        window.setTimeout(() => engineRef.current?.frameModel(), 40);
        return;
      }

      // mode === 'merge_into_scene'
      const merged = mergeAiResultIntoScene({
        existingBlocks: blockMap,
        existingGroups: groups,
        existingMaterials: materials,
        existingAnchors: anchors,
        activeLayerId,
        result,
        selectedGroupIds,
      });

      if (merged.importedBlockIds.length === 0) {
        notifyError(
          'Não foi possível mesclar blocos sem colisão nos limites atuais do workspace.',
        );
        return;
      }

      commitSceneMutation(
        merged.nextMap,
        merged.nextGroups,
        layers,
        merged.nextMaterials,
        merged.importedBlockIds,
        undefined,
        merged.nextAnchors,
        [],
      );
      const offsetNote =
        merged.offsetApplied.x !== 0 || merged.offsetApplied.z !== 0
          ? ` (deslocado em X=${merged.offsetApplied.x}, Z=${merged.offsetApplied.z} para evitar sobreposição)`
          : '';
      notifyStatus(
        `${merged.importedBlockIds.length} blocos do AI Lab mesclados à cena${offsetNote}.`,
      );
      window.setTimeout(() => engineRef.current?.frameModel(), 40);
    },
    [
      activeLayerId,
      anchors,
      blockMap,
      commitSceneMutation,
      createCurrentBackupSnapshot,
      groups,
      layers,
      loadProjectData,
      materials,
      notifyError,
      notifyStatus,
    ],
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditingInput) return;

      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (isMod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if (isMod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveLocalProject();
        return;
      }

      if (isMod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelected();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (stateRef.current.selectedIds.length > 0) {
          e.preventDefault();
          deleteSelectedBlocks();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (stagedRandomBrushHit) {
          cancelStagedRandomBrush();
          return;
        }
        if (engineRef.current?.cancelActiveGizmoDrag()) {
          notifyStatus('Transformação 3D cancelada.');
          return;
        }
        if (marqueeMode) {
          setMarqueeMode(false);
          return;
        }
        if (stateRef.current.selectedFaces.length > 0) {
          setSelectedFaces([]);
          return;
        }
        if (stateRef.current.selectedIds.length > 0) {
          setSelectedIds([]);
          return;
        }
      }

      if (e.key === 'Enter' && stagedRandomBrushHit) {
        e.preventDefault();
        confirmStagedRandomBrush();
        return;
      }

      if (!isMod && !e.altKey) {
        switch (e.key.toLowerCase()) {
          case 'w':
            selectTransformGizmoTool('translate');
            break;
          case 'e':
            selectTransformGizmoTool('rotate');
            break;
          case 'r':
            selectTransformGizmoTool('scale');
            break;
          case 'b':
            setActiveTool('build');
            break;
          case 'q':
            setActiveTool('erase');
            break;
          case 's':
            setActiveTool('select');
            break;
          case 'p':
            setActiveTool('paint');
            break;
          case 'i':
            setActiveTool('eyedropper');
            break;
          case 'g':
            setActiveTool('move');
            break;
          case 't':
            setActiveTool('resize');
            break;
          case 'v':
            setActiveTool('subdivide');
            break;
          case 'u':
            setActiveTool('merge');
            break;
          case 'd':
            setActiveTool('duplicate');
            break;
          case 'x':
            setActiveTool('mirror');
            break;
          case 'n':
            setActiveTool('random_brush');
            break;
          case 'l':
            setTransformSpace((prev) => (prev === 'world' ? 'local' : 'world'));
            break;
          case 'm':
            setSymmetryX((prev) => !prev);
            break;
          case 'f':
            frameModel();
            break;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cancelStagedRandomBrush,
    confirmStagedRandomBrush,
    deleteSelectedBlocks,
    duplicateSelected,
    frameModel,
    marqueeMode,
    notifyStatus,
    redo,
    saveLocalProject,
    selectTransformGizmoTool,
    stagedRandomBrushHit,
    undo,
  ]);

  // Sync reactive state into Three.js Viewport Engine
  useEffect(() => {
    engineRef.current?.syncSceneData({
      blocks: blockMap,
      materials,
      hiddenGroups: hiddenGroupIds,
      hiddenLayers: hiddenLayerIds,
      lockedGroups: lockedGroupIds,
      lockedLayers: lockedLayerIds,
      groups,
    });
  }, [blockMap, groups, hiddenGroupIds, hiddenLayerIds, lockedGroupIds, lockedLayerIds, materials]);

  useEffect(() => {
    engineRef.current?.setTool(activeTool);
  }, [activeTool]);

  useEffect(() => {
    engineRef.current?.setPaintConfig({
      paintMode,
      paintSubTool,
      selectedFaces: effectiveSelectedFaces,
      selectedCells: effectiveSelectedCells,
      cellGridCols,
      cellGridRows,
      showCellGrid,
    });
  }, [
    cellGridCols,
    cellGridRows,
    effectiveSelectedCells,
    effectiveSelectedFaces,
    paintMode,
    paintSubTool,
    showCellGrid,
  ]);

  useEffect(() => {
    engineRef.current?.setActiveColor(activeColor);
  }, [activeColor]);

  useEffect(() => {
    engineRef.current?.setBuildSize(buildSize);
  }, [buildSize]);

  useEffect(() => {
    engineRef.current?.setSnapMode(snapMode);
  }, [snapMode]);

  useEffect(() => {
    engineRef.current?.setSymmetryX(symmetryX);
  }, [symmetryX]);

  useEffect(() => {
    engineRef.current?.setSelectedIds(selectedIds);
  }, [selectedIds]);

  useEffect(() => {
    engineRef.current?.setFreeTransformConfig({
      mode: blockGizmoMode,
      space: transformSpace,
      pivotMode,
      cursor3d,
      customPivot,
      proportionalScale: proportionLock,
      snapSettings,
      marqueeMode,
    });
  }, [
    blockGizmoMode,
    cursor3d,
    customPivot,
    marqueeMode,
    pivotMode,
    proportionLock,
    snapSettings,
    transformSpace,
  ]);

  useEffect(() => {
    engineRef.current?.setProjectionMode(projectionMode);
  }, [projectionMode]);

  useEffect(() => {
    engineRef.current?.setFov(fov);
  }, [fov]);

  useEffect(() => {
    engineRef.current?.setPivotMarker(transform.pivot, showPivot);
  }, [transform.pivot, showPivot]);

  useEffect(() => {
    engineRef.current?.setRandomBrushConfig({
      operation: randomBrushSettings.operation,
      radius: randomBrushSettings.radius,
      unitMode: randomBrushSettings.unitMode,
      strokeMode: randomBrushSettings.strokeMode,
      strokeSpacing: randomBrushSettings.strokeSpacing,
      strokeFrequencyMs: randomBrushSettings.strokeFrequencyMs,
      symmetry: randomBrushSettings.symmetry,
    });
  }, [
    randomBrushSettings.operation,
    randomBrushSettings.radius,
    randomBrushSettings.strokeFrequencyMs,
    randomBrushSettings.strokeMode,
    randomBrushSettings.strokeSpacing,
    randomBrushSettings.symmetry,
    randomBrushSettings.unitMode,
  ]);

  useEffect(() => {
    engineRef.current?.setRandomBrushPreviewPlan(liveRandomBrushPreviewPlan);
  }, [liveRandomBrushPreviewPlan]);

  useEffect(() => {
    engineRef.current?.syncEntityState({
      workspaceMode,
      components,
      groups,
      poseRotations,
      selectedComponentId,
      isolatedComponentId,
      anchors,
      selectedAnchorId,
      showSkeletonGuide,
      showGeometry,
      showJoints,
      showGuides,
      showConnectionPoints,
      showBindingLinks,
      gizmoMode,
    });
  }, [
    anchors,
    components,
    gizmoMode,
    groups,
    isolatedComponentId,
    poseRotations,
    selectedAnchorId,
    selectedComponentId,
    showBindingLinks,
    showConnectionPoints,
    showGeometry,
    showGuides,
    showJoints,
    showSkeletonGuide,
    workspaceMode,
  ]);

  const modelBounds = useMemo(() => computeModelBounds(blockMap), [blockMap]);
  const uniqueColorsCount = useMemo(() => countUniqueColors(blockMap), [blockMap]);
  const totalUnitVolume = useMemo(() => computeTotalUnitVolume(blockMap), [blockMap]);
  const bindingDiagnostics = useMemo(
    () => computeJointBindingDiagnostics(blockMap, components, groups),
    [blockMap, components, groups],
  );

  return {
    engineRef,
    projectId,
    projectName,
    setProjectName: (name: string) => {
      setProjectName(name);
      setIsDirty(true);
    },
    studioMode,
    entityType,
    workspaceMode,
    setWorkspaceMode,
    components,
    selectedComponentId,
    isolatedComponentId,
    anchors,
    selectedAnchorId,
    poseRotations,
    showSkeletonGuide,
    toggleShowSkeletonGuide: () => setShowSkeletonGuide((prev) => !prev),
    showGeometry,
    toggleShowGeometry: () => setShowGeometry((prev) => !prev),
    showJoints,
    toggleShowJoints: () => setShowJoints((prev) => !prev),
    showGuides,
    toggleShowGuides: () => setShowGuides((prev) => !prev),
    showConnectionPoints,
    toggleShowConnectionPoints: () => setShowConnectionPoints((prev) => !prev),
    showBindingLinks,
    toggleShowBindingLinks: () => setShowBindingLinks((prev) => !prev),
    bindingDiagnostics,
    gizmoMode,
    setGizmoMode,
    selectComponent,
    toggleComponentVisible,
    setComponentsVisibilityByIds,
    restoreAllVisibility,
    toggleComponentLocked,
    isolateComponent,
    addChildComponent,
    renameComponent,
    reparentComponentById,
    reorderComponent,
    removeComponent,
    selectComponentBlocks,
    assignSelectedToComponent,
    createAnatomicalSubGroup,
    bindGroupToComponent,
    setGroupSecondaryBinding,
    bindSelectedBlocksToComponent,
    setSelectedBlocksSecondaryBinding,
    transferSelectedBlocksToGroup,
    splitSelectedBlocksToSubGroup,
    insertStarterBlockInComponent,
    duplicateComponentGeometry,
    mirrorComponentGeometry,
    clearComponentGeometry,
    replaceComponentGeometryFromSelection,
    updateComponentPivot,
    updateComponentOrientation,
    updateComponentOffset,
    updateComponentAxes,
    updateComponentLimits,
    autoCenterPivotOnPart,
    setJointPoseRotation,
    setJointPoseTuple,
    resetJointPose,
    resetAllJointPoses,
    selectAnchor,
    addAnchorPoint,
    updateAnchorPoint,
    updateAnchorTransformFromViewport,
    deleteAnchorPoint,
    assetType,
    setAssetType,
    spatialUnit,
    voxelUnit,
    transform,
    setPivotCoord,
    resetPivotToOrigin,
    snapPivotToModelBase,
    categoryData,
    updateCategoryField,
    showPivot,
    toggleShowPivot: () => setShowPivot((prev) => !prev),
    blockMap,
    blockCount: blockMap.size,
    totalUnitVolume,
    modelBounds,
    uniqueColorsCount,
    groups,
    layers,
    materials,
    hiddenGroupIds,
    hiddenLayerIds,
    activeGroupId,
    setActiveGroupId,
    activeLayerId,
    setActiveLayerId,
    createGroup,
    renameGroup,
    reorderGroup,
    toggleGroupVisible,
    toggleGroupLocked,
    selectGroupBlocks,
    assignSelectedToGroup,
    moveGroupBlocks,
    duplicateGroup,
    applyMaterialToGroup,
    toggleLayerVisible,
    toggleLayerLocked,
    activeTool,
    setActiveTool,
    paintMode,
    setPaintMode: handleSetPaintMode,
    paintSubTool,
    setPaintSubTool,
    activeTextureMapId,
    setActiveTextureMapId,
    activeFaceUv,
    setActiveFaceUv,
    selectedFaces: effectiveSelectedFaces,
    selectFace,
    deselectFace,
    clearFaceSelection,
    selectAllFacesOfSelectedBlocks,
    paintSelectedFaces,
    eraseSelectedFacesPaint,
    copiedFaceAppearance,
    copyFaceProperties,
    pasteFaceProperties,
    selectedCells: effectiveSelectedCells,
    cellGridCols,
    cellGridRows,
    setCellGridResolution,
    showCellGrid,
    toggleShowCellGrid,
    fillPreserveMode,
    setFillPreserveMode,
    handleCellStrokeStep,
    handleCellStrokeEnd,
    paintSelectedCells,
    eraseSelectedCells,
    clearCellSelection,
    applyCellResolutionToSelectedFaces,
    applyCellResolutionToSelectedBlocks,
    fillSelectedBlocksAllFaces,
    randomBrushSettings,
    setRandomBrushSettings,
    favoriteBrushBlocks,
    addSelectedBlockToBrushFavorites,
    removeBrushFavoriteBlock,
    randomBrushPreviewPlan: liveRandomBrushPreviewPlan,
    hasStagedRandomBrush: Boolean(stagedRandomBrushHit),
    confirmStagedRandomBrush,
    cancelStagedRandomBrush,
    repeatLastRandomBrush,
    canRepeatLastRandomBrush: Boolean(lastRandomBrushRun || randomBrushHoverContext),
    generateNewRandomBrushSeed,
    handleRandomBrushHoverContext: setRandomBrushHoverContext,
    handleRandomBrushStrokeStart,
    handleRandomBrushStrokeStep,
    handleRandomBrushStrokeEnd,
    baseBodies,
    addBaseBodyToProject,
    removeBaseBodyGeometry,
    replaceBaseBody,
    buildSize,
    setBuildSize,
    snapMode,
    setSnapMode,
    proportionLock,
    toggleProportionLock: () => setProportionLock((prev) => !prev),
    activeColor,
    selectColor,
    colorStudio,
    toggleFavoriteColor,
    setActiveFavoriteSet,
    createFavoriteSet,
    renameFavoriteSet,
    deleteFavoriteSet,
    clearRecentColors,
    setActivePalette,
    createPalette,
    renamePalette,
    duplicatePalette,
    deletePalette,
    addColorToPalette,
    updateColorInPalette,
    removeColorFromPalette,
    activeMaterialId,
    setActiveMaterialId,
    updateMaterial,
    addCustomMaterial,
    applyMaterialToSelected,
    colorHistory: colorStudio.recentColors,
    symmetryX,
    toggleSymmetryX: () => setSymmetryX((prev) => !prev),
    selectedIds: effectiveSelectedIds,
    setSelectedIds,
    deselectBlockId,
    clearBlockSelection,
    primarySelectedBlock,
    blockGizmoMode,
    setBlockGizmoMode: selectTransformGizmoTool,
    transformSpace,
    setTransformSpace,
    pivotMode,
    setPivotMode,
    cursor3d,
    setCursor3d,
    snapCursor3dToSelection,
    customPivot,
    setCustomPivot,
    snapCustomPivotToSelection,
    snapSettings,
    setSnapSettings,
    marqueeMode,
    setMarqueeMode,
    gizmoDragPreview,
    setGizmoDragPreview,
    commitFreeBlockTransforms,
    updateSelectedTransform,
    resetSelectedTransform,
    handleMarqueeSelect,
    hoverHit,
    setHoverHit,
    projectionMode,
    toggleProjectionMode,
    fov,
    setFov,
    isDirty,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    undo,
    redo,
    handleViewportAction,
    updateSelectedGeometry,
    stepSelectedPosition,
    stepSelectedSize,
    addAdjacentToSelected,
    paintSelectedBlocks,
    deleteSelectedBlocks,
    subdivideSelected,
    mergeSelected,
    duplicateSelected,
    mirrorSelected,
    createNewProject,
    duplicateCurrentProject,
    duplicateSavedRecord,
    saveLocalProject,
    loadProjectData,
    savedProjects,
    removeSavedProject,
    exportMfs,
    importMfsFromFile,
    exportGltfOrGlb,
    previewVisualImage,
    exportVisualImage,
    openModalVisible,
    setOpenModalVisible: (open: boolean) => {
      if (open) setSavedProjects(listSavedProjects());
      setOpenModalVisible(open);
    },
    newProjectModalVisible,
    setNewProjectModalVisible,
    exportModalVisible,
    setExportModalVisible,
    setCameraPreset,
    frameModel,
    statusMessage,
    errorMessage,
    clearMessages: () => {
      setStatusMessage(null);
      setErrorMessage(null);
    },
    analyzing,
    analysisResult,
    analysisError,
    analyzeModel,
    applyAiVoxelResult,
  };
}
