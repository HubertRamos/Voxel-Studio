import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AssetAnalysisResult,
  AssetCategoryId,
  BlockSize,
  CameraPreset,
  CameraProjectionMode,
  CategorySpecificData,
  MfsGroup,
  MfsLayer,
  MfsMaterial,
  MfsMetadata,
  MfsProjectFile,
  MfsTransform,
  SavedProjectRecord,
  SpatialUnitConfig,
  ToolId,
  Vector3Tuple,
  VoxelBlock,
  VoxelCoord,
} from '../types/voxel';
import {
  applyBuildBlock,
  applyEraseBlocks,
  applyMoveBlocks,
  applyPaintBlocks,
  applyResizeBlock,
  clampInt,
  computeFacePlacement,
  computeModelBounds,
  computeTotalUnitVolume,
  countUniqueColors,
  createBlockMapFromList,
  duplicateBlocks,
  MAX_BLOCK_DIM,
  mergeBlocks,
  mirrorSelectionAcrossX,
  normalizeBlockSize,
  serializeBlockMap,
  subdivideBlocks,
  type BlockMap,
  type FaceSnapMode,
} from '../voxel/voxelStore';
import {
  createCustomMaterial,
  createDefaultMaterials,
  DEFAULT_MATERIAL_ID,
  getMaterialById,
  normalizeHexColor,
  PRESET_PALETTE,
  pushColorHistory,
} from '../materials/materials';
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
  parseMfsFile,
  sanitizeFilename,
  saveProjectToLocalStorage,
} from '../project/mfsFormat';
import type {
  ViewportHitInfo,
  VoxelViewportEngine,
} from '../viewport/VoxelViewportEngine';

export function useVoxelEditor() {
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

  const [blockMap, setBlockMap] = useState<BlockMap>(() => createBlockMapFromList([]));
  const [groups, setGroups] = useState<MfsGroup[]>(() => []);
  const [layers, setLayers] = useState<MfsLayer[]>(() => createDefaultLayers());
  const [materials, setMaterials] = useState<MfsMaterial[]>(() =>
    createDefaultMaterials(),
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [history, setHistory] = useState<EditorHistory>(() =>
    createHistory(
      createBlockMapFromList([]),
      [],
      createDefaultLayers(),
      createDefaultMaterials(),
      [],
    ),
  );

  const [activeTool, setActiveTool] = useState<ToolId>('build');
  const [buildSize, setBuildSizeState] = useState<BlockSize>({ w: 1, h: 1, d: 1 });
  const [snapMode, setSnapMode] = useState<FaceSnapMode>('cursor');
  const [proportionLock, setProportionLock] = useState<boolean>(false);

  const [activeColor, setActiveColor] = useState<string>(PRESET_PALETTE[7].hex);
  const [activeMaterialId, setActiveMaterialId] =
    useState<string>(DEFAULT_MATERIAL_ID);
  const [colorHistory, setColorHistory] = useState<string[]>([
    PRESET_PALETTE[7].hex,
    PRESET_PALETTE[0].hex,
    PRESET_PALETTE[3].hex,
  ]);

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
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AssetAnalysisResult | null>(
    null,
  );
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const engineRef = useRef<VoxelViewportEngine | null>(null);

  const lockedGroupIds = useMemo(
    () => new Set(groups.filter((g) => g.locked).map((g) => g.id)),
    [groups],
  );
  const hiddenGroupIds = useMemo(
    () => new Set(groups.filter((g) => !g.visible).map((g) => g.id)),
    [groups],
  );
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
    history,
    activeTool,
    buildSize,
    snapMode,
    activeColor,
    activeMaterialId,
    activeGroupId,
    activeLayerId,
    symmetryX,
    lockedGroupIds,
    lockedLayerIds,
  });
  stateRef.current = {
    blockMap,
    groups,
    layers,
    materials,
    selectedIds,
    history,
    activeTool,
    buildSize,
    snapMode,
    activeColor,
    activeMaterialId,
    activeGroupId,
    activeLayerId,
    symmetryX,
    lockedGroupIds,
    lockedLayerIds,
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
  }, []);

  const selectColor = useCallback((hex: string) => {
    const normalized = normalizeHexColor(hex);
    setActiveColor(normalized);
    setColorHistory((prev) => pushColorHistory(prev, normalized));
  }, []);

  const commitSceneMutation = useCallback(
    (
      nextMap: BlockMap,
      nextGroups: MfsGroup[],
      nextLayers: MfsLayer[],
      nextMaterials: MfsMaterial[],
      nextSelectedIds: string[],
    ) => {
      setBlockMap(nextMap);
      setGroups(nextGroups);
      setLayers(nextLayers);
      setMaterials(nextMaterials);
      setSelectedIds(nextSelectedIds);
      setHistory((prev) =>
        pushHistory(
          prev,
          nextMap,
          nextGroups,
          nextLayers,
          nextMaterials,
          nextSelectedIds,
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

      if (tool === 'build') {
        if (s.activeGroupId) {
          const grp = s.groups.find((g) => g.id === s.activeGroupId);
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
        const pos = computeFacePlacement({
          isGround: hit.isGround,
          hitCell: hit.hitCell,
          faceNormal: hit.faceNormal,
          anchorBlock,
          buildSize: s.buildSize,
          snapMode: s.snapMode,
        });

        const res = applyBuildBlock(
          s.blockMap,
          pos,
          s.buildSize,
          s.activeColor,
          s.activeMaterialId,
          s.symmetryX,
          s.activeGroupId ?? undefined,
          s.activeLayerId,
        );

        if (res.changed) {
          setColorHistory((prev) => pushColorHistory(prev, s.activeColor));
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            [res.affectedIds[0]],
          );
        } else if (res.reason) {
          notifyError(res.reason);
        }
        return;
      }

      if (hit.isGround || !hit.blockId) return;
      const hitBlock = s.blockMap.get(hit.blockId);
      if (!hitBlock) return;

      if (tool === 'select') {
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

      if (tool === 'eyedropper') {
        selectColor(hitBlock.color);
        setActiveMaterialId(hitBlock.materialId);
        const mat = getMaterialById(s.materials, hitBlock.materialId);
        notifyStatus(`Capturado: ${hitBlock.color.toUpperCase()} · ${mat.name}`);
        return;
      }

      if (isBlockLocked(hitBlock, s.lockedGroupIds, s.lockedLayerIds)) {
        notifyError('Este bloco pertence a um grupo ou camada bloqueada.');
        return;
      }

      if (tool === 'erase') {
        const res = applyEraseBlocks(
          s.blockMap,
          [hitBlock.id],
          s.symmetryX,
          s.lockedGroupIds,
        );
        if (res.changed) {
          const nextSel = s.selectedIds.filter((id) => res.nextMap.has(id));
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
        const res = applyPaintBlocks(
          s.blockMap,
          [hitBlock.id],
          s.activeColor,
          s.activeMaterialId,
          s.symmetryX,
          s.lockedGroupIds,
        );
        if (res.changed) {
          setColorHistory((prev) => pushColorHistory(prev, s.activeColor));
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            [hitBlock.id],
          );
        }
        return;
      }

      if (tool === 'move') {
        const targets = s.selectedIds.includes(hitBlock.id)
          ? s.selectedIds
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
          s.symmetryX,
          s.lockedGroupIds,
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
          s.symmetryX,
          s.lockedGroupIds,
        );
        if (res.changed) {
          commitSceneMutation(
            res.nextMap,
            s.groups,
            s.layers,
            s.materials,
            [hitBlock.id],
          );
        } else if (res.reason) {
          notifyError(res.reason);
        }
        return;
      }

      if (tool === 'subdivide') {
        const targets = s.selectedIds.includes(hitBlock.id)
          ? s.selectedIds
          : [hitBlock.id];
        const res = subdivideBlocks(
          s.blockMap,
          targets,
          s.symmetryX,
          s.lockedGroupIds,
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
        const nextSelection = s.selectedIds.includes(hitBlock.id)
          ? s.selectedIds
          : [...s.selectedIds, hitBlock.id];

        if (nextSelection.length < 2) {
          setSelectedIds(nextSelection);
          notifyStatus('Selecione outro bloco adjacente e compatível para unir.');
          return;
        }

        const res = mergeBlocks(s.blockMap, nextSelection, s.lockedGroupIds);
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
        const targets = s.selectedIds.includes(hitBlock.id)
          ? s.selectedIds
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
        const targets = s.selectedIds.includes(hitBlock.id)
          ? s.selectedIds
          : [hitBlock.id];
        const res = mirrorSelectionAcrossX(s.blockMap, targets);
        if (res.changed) {
          commitSceneMutation(
            res.nextMap,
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

  // Selection Inspector Operations
  const primarySelectedBlock: VoxelBlock | null = useMemo(() => {
    if (selectedIds.length === 0) return null;
    return blockMap.get(selectedIds[0]) ?? null;
  }, [blockMap, selectedIds]);

  const updateSelectedGeometry = useCallback(
    (field: 'x' | 'y' | 'z' | 'w' | 'h' | 'd', rawValue: number) => {
      if (!primarySelectedBlock || !Number.isFinite(rawValue)) return;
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

      const res = applyResizeBlock(
        blockMap,
        primarySelectedBlock.id,
        patch,
        symmetryX,
        lockedGroupIds,
      );
      if (res.changed) {
        commitSceneMutation(res.nextMap, groups, layers, materials, selectedIds);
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
      primarySelectedBlock,
      proportionLock,
      selectedIds,
      symmetryX,
    ],
  );

  const stepSelectedPosition = useCallback(
    (dx: number, dy: number, dz: number) => {
      if (selectedIds.length === 0) return;
      const res = applyMoveBlocks(
        blockMap,
        selectedIds,
        { x: dx, y: dy, z: dz },
        symmetryX,
        lockedGroupIds,
      );
      if (res.changed) {
        commitSceneMutation(res.nextMap, groups, layers, materials, selectedIds);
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
      selectedIds,
      symmetryX,
    ],
  );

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
      const res = applyBuildBlock(
        blockMap,
        pos,
        buildSize,
        activeColor,
        activeMaterialId,
        symmetryX,
        activeGroupId ?? undefined,
        activeLayerId,
      );
      if (res.changed) {
        setColorHistory((prev) => pushColorHistory(prev, activeColor));
        commitSceneMutation(
          res.nextMap,
          groups,
          layers,
          materials,
          [res.affectedIds[0]],
        );
      } else if (res.reason) {
        notifyError(res.reason);
      }
    },
    [
      activeColor,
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
    if (selectedIds.length === 0) return;
    const res = applyPaintBlocks(
      blockMap,
      selectedIds,
      activeColor,
      activeMaterialId,
      symmetryX,
      lockedGroupIds,
    );
    if (res.changed) {
      setColorHistory((prev) => pushColorHistory(prev, activeColor));
      commitSceneMutation(res.nextMap, groups, layers, materials, selectedIds);
    }
  }, [
    activeColor,
    activeMaterialId,
    blockMap,
    commitSceneMutation,
    groups,
    layers,
    lockedGroupIds,
    materials,
    selectedIds,
    symmetryX,
  ]);

  const deleteSelectedBlocks = useCallback(() => {
    if (selectedIds.length === 0) return;
    const res = applyEraseBlocks(
      blockMap,
      selectedIds,
      symmetryX,
      lockedGroupIds,
    );
    if (res.changed) {
      commitSceneMutation(res.nextMap, groups, layers, materials, []);
    }
  }, [
    blockMap,
    commitSceneMutation,
    groups,
    layers,
    lockedGroupIds,
    materials,
    selectedIds,
    symmetryX,
  ]);

  const subdivideSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const res = subdivideBlocks(
      blockMap,
      selectedIds,
      symmetryX,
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
    blockMap,
    commitSceneMutation,
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyError,
    notifyStatus,
    selectedIds,
    symmetryX,
  ]);

  const mergeSelected = useCallback(() => {
    if (selectedIds.length < 2) {
      notifyError('Selecione 2 ou mais blocos compatíveis (Shift+Clique) para unir.');
      return;
    }
    const res = mergeBlocks(blockMap, selectedIds, lockedGroupIds);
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
    groups,
    layers,
    lockedGroupIds,
    materials,
    notifyError,
    notifyStatus,
    selectedIds,
  ]);

  const duplicateSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const res = duplicateBlocks(blockMap, selectedIds);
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
    groups,
    layers,
    materials,
    notifyError,
    notifyStatus,
    selectedIds,
  ]);

  const mirrorSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const res = mirrorSelectionAcrossX(blockMap, selectedIds);
    if (res.changed) {
      commitSceneMutation(
        res.nextMap,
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
    blockMap,
    commitSceneMutation,
    groups,
    layers,
    materials,
    notifyError,
    notifyStatus,
    selectedIds,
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
      if (selectedIds.length === 0) return;
      const nextMap = new Map(blockMap);
      let changed = false;
      for (const id of selectedIds) {
        const b = nextMap.get(id);
        if (!b || isBlockLocked(b, lockedGroupIds, lockedLayerIds)) continue;
        if (b.materialId !== materialId) {
          nextMap.set(id, { ...b, materialId });
          changed = true;
        }
      }
      if (changed) {
        commitSceneMutation(nextMap, groups, layers, materials, selectedIds);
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
      selectedIds,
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
    },
    [
      activeLayerId,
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

  // Project Management
  const createNewProject = useCallback(() => {
    const fresh = createEmptyProject('Novo Ativo', assetType);
    const emptyMap = createBlockMapFromList([]);
    const defaultLayers = createDefaultLayers();
    const defaultMaterials = createDefaultMaterials();

    setProjectId(fresh.projectId);
    setProjectName(fresh.projectName);
    setAssetTypeState(fresh.assetType);
    setVoxelUnit(fresh.voxelUnit);
    setSpatialUnit(fresh.spatialUnit);
    setCreatedAt(fresh.createdAt);
    setTransform(fresh.transform);
    setCategoryData(fresh.metadata.categoryData);
    setProjectMetadata(fresh.metadata);
    setBlockMap(emptyMap);
    setGroups([]);
    setLayers(defaultLayers);
    setMaterials(defaultMaterials);
    setSelectedIds([]);
    setActiveGroupId(null);
    setActiveLayerId(defaultLayers[0].id);
    setActiveMaterialId(DEFAULT_MATERIAL_ID);
    setHistory(
      createHistory(emptyMap, [], defaultLayers, defaultMaterials, []),
    );
    setSymmetryX(false);
    setIsDirty(false);
    setAnalysisResult(null);
    setAnalysisError(null);
    notifyStatus('Novo projeto vazio criado.');
  }, [assetType, notifyStatus]);

  const duplicateCurrentProject = useCallback(() => {
    const newId = generateProjectId();
    const copyName = `${projectName.trim() || 'Ativo'} (Cópia)`;
    const now = new Date().toISOString();
    setProjectId(newId);
    setProjectName(copyName);
    setCreatedAt(now);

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
      categoryData,
      existingMetadata: projectMetadata,
    });
    const updatedList = saveProjectToLocalStorage(project);
    setSavedProjects(updatedList);
    setIsDirty(false);
    notifyStatus(`Projeto duplicado como "${copyName}".`);
  }, [
    assetType,
    blockMap,
    categoryData,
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
    (project: MfsProjectFile, sourceLabel: string) => {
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
      setSymmetryX(Boolean(project.metadata.symmetryX));
      setBlockMap(nextMap);
      setGroups(nextGroups);
      setLayers(nextLayers);
      setMaterials(nextMaterials);
      setSelectedIds([]);
      setActiveGroupId(null);
      setActiveLayerId(nextLayers[0]?.id ?? 'layer_main');
      setActiveMaterialId(nextMaterials[0]?.id ?? DEFAULT_MATERIAL_ID);
      setHistory(
        createHistory(nextMap, nextGroups, nextLayers, nextMaterials, []),
      );
      setIsDirty(false);
      setAnalysisResult(null);
      setAnalysisError(null);
      setOpenModalVisible(false);
      notifyStatus(`Projeto "${project.projectName}" carregado (${sourceLabel}).`);
    },
    [notifyStatus],
  );

  const saveLocalProject = useCallback(() => {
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
      categoryData,
      existingMetadata: projectMetadata,
    });
    const updatedList = saveProjectToLocalStorage(project);
    setSavedProjects(updatedList);
    setIsDirty(false);
    notifyStatus(`Projeto "${project.projectName}" salvo localmente.`);
  }, [
    assetType,
    blockMap,
    categoryData,
    createdAt,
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
  }, [
    assetType,
    blockMap,
    categoryData,
    createdAt,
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
        const project = parseMfsFile(text);
        loadProjectData(project, file.name);
      } catch (err) {
        notifyError((err as Error).message || 'Falha ao importar o arquivo .mfs.');
      }
    },
    [loadProjectData, notifyError],
  );

  // Camera
  const setCameraPreset = useCallback((preset: CameraPreset) => {
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const frameModel = useCallback(() => {
    engineRef.current?.frameModel();
  }, []);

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

      if (!isMod && !e.altKey) {
        switch (e.key.toLowerCase()) {
          case 'b':
            setActiveTool('build');
            break;
          case 'e':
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
          case 'r':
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
  }, [deleteSelectedBlocks, duplicateSelected, frameModel, redo, saveLocalProject, undo]);

  // Sync reactive state into Three.js Viewport Engine
  useEffect(() => {
    engineRef.current?.syncSceneData({
      blocks: blockMap,
      materials,
      hiddenGroups: hiddenGroupIds,
      hiddenLayers: hiddenLayerIds,
    });
  }, [blockMap, hiddenGroupIds, hiddenLayerIds, materials]);

  useEffect(() => {
    engineRef.current?.setTool(activeTool);
  }, [activeTool]);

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
    engineRef.current?.setProjectionMode(projectionMode);
  }, [projectionMode]);

  useEffect(() => {
    engineRef.current?.setFov(fov);
  }, [fov]);

  useEffect(() => {
    engineRef.current?.setPivotMarker(transform.pivot, showPivot);
  }, [transform.pivot, showPivot]);

  const modelBounds = useMemo(() => computeModelBounds(blockMap), [blockMap]);
  const uniqueColorsCount = useMemo(() => countUniqueColors(blockMap), [blockMap]);
  const totalUnitVolume = useMemo(() => computeTotalUnitVolume(blockMap), [blockMap]);

  return {
    engineRef,
    projectId,
    projectName,
    setProjectName: (name: string) => {
      setProjectName(name);
      setIsDirty(true);
    },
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
    buildSize,
    setBuildSize,
    snapMode,
    setSnapMode,
    proportionLock,
    toggleProportionLock: () => setProportionLock((prev) => !prev),
    activeColor,
    selectColor,
    activeMaterialId,
    setActiveMaterialId,
    updateMaterial,
    addCustomMaterial,
    applyMaterialToSelected,
    colorHistory,
    symmetryX,
    toggleSymmetryX: () => setSymmetryX((prev) => !prev),
    selectedIds,
    setSelectedIds,
    primarySelectedBlock,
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
    openModalVisible,
    setOpenModalVisible: (open: boolean) => {
      if (open) setSavedProjects(listSavedProjects());
      setOpenModalVisible(open);
    },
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
  };
}
