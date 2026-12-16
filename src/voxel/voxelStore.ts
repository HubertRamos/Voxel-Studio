import type {
  BlockFaceId,
  BlockSize,
  FaceAppearance,
  FaceCellPaint,
  FaceCellSelectionKey,
  FaceSelectionKey,
  FillPreserveMode,
  LegacyVoxelData,
  ModelBounds,
  VoxelBlock,
  VoxelCoord,
} from '../types/voxel';
import { DEFAULT_MATERIAL_ID, normalizeHexColor } from '../materials/materials';
import {
  BLOCK_EULER_ORDER,
  blockTransformsMatch,
  cloneBlockTransform,
  getBlockQuaternion,
  getBlockScaleVector,
  getBlockWorldAABB,
  getBlockWorldCenter,
  hasBlockTransform,
  isFreeTransformedBlockWithinBounds,
  normalizeBlockTransform,
} from './blockTransform';
import {
  areFacesCompatibleForMerge,
  BLOCK_FACE_IDS,
  blockFacesMatch,
  clearBlockFaceAppearance,
  cloneBlockFaces,
  mergeBlockFaces,
  mirrorBlockFacesAcrossX,
  mirrorFaceIdAcrossX,
  sanitizeBlockFaces,
  setBlockFaceAppearance,
  subdivideBlockFaces,
} from './facePaint';
import {
  applyCellsPaintToGrid,
  buildFilledFaceAppearance,
  clampCellResolution,
  cloneFaceCellGrid,
  eraseCellsFromGrid,
  mirrorCellCoordAcrossX,
  mirrorFaceCellGridAcrossX,
  resizeFaceCellGrid,
} from './faceCellPaint';
import * as THREE from 'three';

export const WORKSPACE_MIN_X = -32;
export const WORKSPACE_MAX_X = 32;
export const WORKSPACE_MIN_Y = -16;
export const WORKSPACE_MAX_Y = 64;
export const WORKSPACE_MIN_Z = -32;
export const WORKSPACE_MAX_Z = 32;
export const MAX_BLOCK_DIM = 32;
export const BASE_UNIT_CM = 0.8;

export type BlockMap = Map<string, VoxelBlock>;
export type FaceSnapMode = 'cursor' | 'center';

let blockCounter = 0;

export function generateBlockId(): string {
  blockCounter = (blockCounter + 1) % 1_000_000;
  return `blk_${Date.now().toString(36)}_${blockCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function unitsToCm(units: number, baseUnitCm = BASE_UNIT_CM): number {
  return Math.round(units * baseUnitCm * 100) / 100;
}

export function formatCm(units: number, baseUnitCm = BASE_UNIT_CM): string {
  return `${unitsToCm(units, baseUnitCm).toFixed(1).replace('.', ',')} cm`;
}

export function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function normalizeBlockSize(size: Partial<BlockSize>): BlockSize {
  return {
    w: clampInt(size.w ?? 1, 1, MAX_BLOCK_DIM),
    h: clampInt(size.h ?? 1, 1, MAX_BLOCK_DIM),
    d: clampInt(size.d ?? 1, 1, MAX_BLOCK_DIM),
  };
}

export function isBlockWithinBounds(b: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>): boolean {
  return (
    b.w >= 1 &&
    b.h >= 1 &&
    b.d >= 1 &&
    b.w <= MAX_BLOCK_DIM &&
    b.h <= MAX_BLOCK_DIM &&
    b.d <= MAX_BLOCK_DIM &&
    b.x >= WORKSPACE_MIN_X &&
    b.x + b.w <= WORKSPACE_MAX_X &&
    b.y >= WORKSPACE_MIN_Y &&
    b.y + b.h <= WORKSPACE_MAX_Y &&
    b.z >= WORKSPACE_MIN_Z &&
    b.z + b.d <= WORKSPACE_MAX_Z
  );
}

export function blocksOverlap(
  a: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>,
  b: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>,
): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y &&
    a.z < b.z + b.d &&
    a.z + a.d > b.z
  );
}

export function findOverlappingBlock(
  map: BlockMap,
  candidate: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>,
  ignoreIds?: Set<string>,
): VoxelBlock | null {
  for (const existing of map.values()) {
    if (ignoreIds?.has(existing.id)) continue;
    if (hasBlockTransform(existing)) continue;
    if (blocksOverlap(candidate, existing)) {
      return existing;
    }
  }
  return null;
}

export function isCenteredOnSymmetryX(b: Pick<VoxelBlock, 'x' | 'w' | 'transform'>): boolean {
  if (hasBlockTransform(b)) {
    const center = getBlockWorldCenter({ ...b, y: 0, z: 0, h: 1, d: 1 });
    return Math.abs(center.x) < 1e-6 && Math.abs(b.transform?.rotation.y ?? 0) < 1e-6 && Math.abs(b.transform?.rotation.z ?? 0) < 1e-6;
  }
  return 2 * b.x + b.w === 0;
}

export function mirrorBlockAcrossX(b: VoxelBlock): VoxelBlock {
  const mirroredFaces = mirrorBlockFacesAcrossX(b.faces);
  const mirrored: VoxelBlock = {
    ...b,
    x: -(b.x + b.w),
  };
  if (mirroredFaces) {
    mirrored.faces = mirroredFaces;
  } else {
    delete mirrored.faces;
  }
  if (b.transform) {
    mirrored.transform = {
      position: {
        x: -b.transform.position.x,
        y: b.transform.position.y,
        z: b.transform.position.z,
      },
      rotation: {
        x: b.transform.rotation.x,
        y: -b.transform.rotation.y,
        z: -b.transform.rotation.z,
      },
      scale: { ...b.transform.scale },
    };
  }
  return mirrored;
}

export function findSymmetryCounterpart(
  map: BlockMap,
  b: VoxelBlock,
): VoxelBlock | null {
  if (hasBlockTransform(b) || isCenteredOnSymmetryX(b)) return null;
  const mx = -(b.x + b.w);
  for (const candidate of map.values()) {
    if (
      candidate.id !== b.id &&
      !hasBlockTransform(candidate) &&
      candidate.x === mx &&
      candidate.y === b.y &&
      candidate.z === b.z &&
      candidate.w === b.w &&
      candidate.h === b.h &&
      candidate.d === b.d
    ) {
      return candidate;
    }
  }
  return null;
}

export function cloneBlockMap(map: BlockMap): BlockMap {
  const next: BlockMap = new Map();
  for (const [id, block] of map.entries()) {
    const clonedFaces = cloneBlockFaces(block.faces);
    next.set(id, {
      ...block,
      ...(block.transform ? { transform: cloneBlockTransform(block.transform) } : {}),
      ...(clonedFaces ? { faces: clonedFaces } : {}),
    });
  }
  return next;
}

export function createBlockMapFromList(
  list: Array<VoxelBlock | LegacyVoxelData>,
): BlockMap {
  const map: BlockMap = new Map();
  for (const raw of list) {
    const anyRaw = raw as Partial<VoxelBlock>;
    const size = normalizeBlockSize({
      w: typeof anyRaw.w === 'number' ? anyRaw.w : 1,
      h: typeof anyRaw.h === 'number' ? anyRaw.h : 1,
      d: typeof anyRaw.d === 'number' ? anyRaw.d : 1,
    });
    const normTransform = normalizeBlockTransform(anyRaw.transform);
    const cleanFaces = sanitizeBlockFaces(anyRaw.faces);
    const block: VoxelBlock = {
      id: typeof anyRaw.id === 'string' && anyRaw.id.trim() ? anyRaw.id : generateBlockId(),
      x: Math.round(raw.x) || 0,
      y: Math.round(raw.y) || 0,
      z: Math.round(raw.z) || 0,
      w: size.w,
      h: size.h,
      d: size.d,
      color: normalizeHexColor(raw.color || '#f59e0b'),
      materialId:
        typeof anyRaw.materialId === 'string' && anyRaw.materialId.trim()
          ? anyRaw.materialId
          : DEFAULT_MATERIAL_ID,
      ...(typeof raw.groupId === 'string' && raw.groupId ? { groupId: raw.groupId } : {}),
      ...(typeof anyRaw.layerId === 'string' && anyRaw.layerId
        ? { layerId: anyRaw.layerId }
        : {}),
      ...(normTransform ? { transform: normTransform } : {}),
      ...(anyRaw.jointComponentId === null || typeof anyRaw.jointComponentId === 'string'
        ? { jointComponentId: anyRaw.jointComponentId }
        : {}),
      ...(anyRaw.secondaryJointComponentId === null ||
      typeof anyRaw.secondaryJointComponentId === 'string'
        ? { secondaryJointComponentId: anyRaw.secondaryJointComponentId }
        : {}),
      ...(typeof anyRaw.secondaryWeight === 'number' &&
      Number.isFinite(anyRaw.secondaryWeight)
        ? { secondaryWeight: Math.max(0, Math.min(1, anyRaw.secondaryWeight)) }
        : {}),
      ...(cleanFaces ? { faces: cleanFaces } : {}),
      ...(anyRaw.baseBodyId === null || typeof anyRaw.baseBodyId === 'string'
        ? { baseBodyId: anyRaw.baseBodyId }
        : {}),
    };
    if (hasBlockTransform(block)) {
      if (!isFreeTransformedBlockWithinBounds(block)) continue;
    } else {
      if (!isBlockWithinBounds(block)) continue;
      if (findOverlappingBlock(map, block)) continue;
    }
    map.set(block.id, block);
  }
  return map;
}

export function serializeBlockMap(map: BlockMap): VoxelBlock[] {
  return Array.from(map.values())
    .map((b) => {
      const clonedFaces = cloneBlockFaces(b.faces);
      return {
        ...b,
        ...(b.transform ? { transform: cloneBlockTransform(b.transform) } : {}),
        ...(clonedFaces ? { faces: clonedFaces } : {}),
      };
    })
    .sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x || a.id.localeCompare(b.id));
}

export interface FacePlacementInput {
  isGround: boolean;
  hitCell: VoxelCoord;
  faceNormal: VoxelCoord;
  anchorBlock?: VoxelBlock | null;
  isSkeletonSurface?: boolean;
  buildSize: BlockSize;
  snapMode?: FaceSnapMode;
}

export function computeFacePlacement(input: FacePlacementInput): VoxelCoord {
  const size = normalizeBlockSize(input.buildSize);
  const snapMode = input.snapMode ?? 'cursor';

  if (input.isSkeletonSurface && !input.anchorBlock) {
    return {
      x: input.hitCell.x - Math.floor((size.w - 1) / 2),
      y: Math.max(0, input.hitCell.y - Math.floor((size.h - 1) / 2)),
      z: input.hitCell.z - Math.floor((size.d - 1) / 2),
    };
  }

  if (input.isGround || !input.anchorBlock) {
    return {
      x: input.hitCell.x - Math.floor((size.w - 1) / 2),
      y: 0,
      z: input.hitCell.z - Math.floor((size.d - 1) / 2),
    };
  }

  const a = input.anchorBlock;
  const n = input.faceNormal;

  const computeTangent = (
    anchorOrigin: number,
    anchorSpan: number,
    hitPos: number,
    placeSpan: number,
  ): number => {
    if (snapMode === 'center') {
      return anchorOrigin + Math.floor((anchorSpan - placeSpan) / 2);
    }
    if (placeSpan <= anchorSpan) {
      const ideal = hitPos - Math.floor((placeSpan - 1) / 2);
      return clampInt(ideal, anchorOrigin, anchorOrigin + anchorSpan - placeSpan);
    }
    return anchorOrigin + Math.floor((anchorSpan - placeSpan) / 2);
  };

  let x = computeTangent(a.x, a.w, input.hitCell.x, size.w);
  let y = computeTangent(a.y, a.h, input.hitCell.y, size.h);
  let z = computeTangent(a.z, a.d, input.hitCell.z, size.d);

  if (n.x > 0) x = a.x + a.w;
  else if (n.x < 0) x = a.x - size.w;

  if (n.y > 0) y = a.y + a.h;
  else if (n.y < 0) y = a.y - size.h;

  if (n.z > 0) z = a.z + a.d;
  else if (n.z < 0) z = a.z - size.d;

  return { x, y, z };
}

export interface BlockMutationResult {
  nextMap: BlockMap;
  changed: boolean;
  affectedIds: string[];
  reason?: string;
}

export function applyBuildBlock(
  map: BlockMap,
  coord: VoxelCoord,
  size: BlockSize,
  color: string,
  materialId: string,
  symmetryX: boolean,
  groupId?: string,
  layerId?: string,
  jointComponentId?: string | null,
): BlockMutationResult {
  const normSize = normalizeBlockSize(size);
  const primary: VoxelBlock = {
    id: generateBlockId(),
    x: Math.round(coord.x) || 0,
    y: Math.round(coord.y) || 0,
    z: Math.round(coord.z) || 0,
    w: normSize.w,
    h: normSize.h,
    d: normSize.d,
    color: normalizeHexColor(color),
    materialId: materialId || DEFAULT_MATERIAL_ID,
    ...(groupId ? { groupId } : {}),
    ...(layerId ? { layerId } : {}),
    ...(jointComponentId !== undefined ? { jointComponentId } : {}),
  };

  if (!isBlockWithinBounds(primary)) {
    return {
      nextMap: map,
      changed: false,
      affectedIds: [],
      reason: 'Bloco fora dos limites da área de modelagem.',
    };
  }

  if (findOverlappingBlock(map, primary)) {
    return {
      nextMap: map,
      changed: false,
      affectedIds: [],
      reason: 'Sobreposição detectada com bloco existente.',
    };
  }

  const nextMap = cloneBlockMap(map);
  nextMap.set(primary.id, primary);
  const affectedIds = [primary.id];

  if (symmetryX && !isCenteredOnSymmetryX(primary)) {
    const mirror = mirrorBlockAcrossX({
      ...primary,
      id: generateBlockId(),
    });
    if (
      isBlockWithinBounds(mirror) &&
      !blocksOverlap(primary, mirror) &&
      !findOverlappingBlock(nextMap, mirror)
    ) {
      nextMap.set(mirror.id, mirror);
      affectedIds.push(mirror.id);
    }
  }

  return {
    nextMap,
    changed: true,
    affectedIds,
  };
}

export function applyEraseBlocks(
  map: BlockMap,
  targetIds: string[],
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const nextMap = cloneBlockMap(map);
  const removedIds: string[] = [];

  for (const id of targetIds) {
    const block = nextMap.get(id);
    if (!block) continue;
    if (block.groupId && lockedGroups?.has(block.groupId)) continue;

    if (symmetryX) {
      const counter = findSymmetryCounterpart(nextMap, block);
      if (counter && !(counter.groupId && lockedGroups?.has(counter.groupId))) {
        nextMap.delete(counter.id);
        removedIds.push(counter.id);
      }
    }

    if (nextMap.delete(id)) {
      removedIds.push(id);
    }
  }

  return {
    nextMap: removedIds.length > 0 ? nextMap : map,
    changed: removedIds.length > 0,
    affectedIds: removedIds,
  };
}

export function applyPaintBlocks(
  map: BlockMap,
  targetIds: string[],
  color: string,
  materialId: string | null,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const normalizedColor = normalizeHexColor(color);
  const nextMap = cloneBlockMap(map);
  const affectedIds: string[] = [];

  const paintOne = (blk: VoxelBlock) => {
    if (blk.groupId && lockedGroups?.has(blk.groupId)) return;
    const nextMat = materialId ?? blk.materialId;
    if (blk.color !== normalizedColor || blk.materialId !== nextMat) {
      nextMap.set(blk.id, {
        ...blk,
        color: normalizedColor,
        materialId: nextMat,
      });
      affectedIds.push(blk.id);
    }
  };

  for (const id of targetIds) {
    const block = nextMap.get(id);
    if (!block) continue;
    paintOne(block);

    if (symmetryX) {
      const counter = findSymmetryCounterpart(nextMap, block);
      if (counter) {
        paintOne(counter);
      }
    }
  }

  return {
    nextMap: affectedIds.length > 0 ? nextMap : map,
    changed: affectedIds.length > 0,
    affectedIds,
  };
}

export function applyPaintFaces(
  map: BlockMap,
  targets: FaceSelectionKey[],
  patch: FaceAppearance,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const cleanPatch: FaceAppearance = {
    ...(patch.color !== undefined ? { color: normalizeHexColor(patch.color) } : {}),
    ...(patch.materialId !== undefined ? { materialId: patch.materialId } : {}),
    ...(patch.textureMapId !== undefined ? { textureMapId: patch.textureMapId } : {}),
    ...(patch.uv !== undefined ? { uv: patch.uv } : {}),
    ...('cellGrid' in patch
      ? { cellGrid: patch.cellGrid ? cloneFaceCellGrid(patch.cellGrid) : undefined }
      : {}),
  };

  const nextMap = cloneBlockMap(map);
  const affectedSet = new Set<string>();

  const applyToTarget = (blockId: string, face: BlockFaceId, mirrored = false) => {
    const cur = nextMap.get(blockId);
    if (!cur) return;
    if (cur.groupId && lockedGroups?.has(cur.groupId)) return;
    const effectivePatch: FaceAppearance =
      mirrored && cleanPatch.cellGrid
        ? { ...cleanPatch, cellGrid: mirrorFaceCellGridAcrossX(cleanPatch.cellGrid) }
        : cleanPatch;
    const updated = setBlockFaceAppearance(cur, face, effectivePatch);
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(blockId, updated);
      affectedSet.add(blockId);
    }
  };

  for (const target of targets) {
    const blk = nextMap.get(target.blockId);
    if (!blk) continue;
    applyToTarget(blk.id, target.face, false);

    if (symmetryX) {
      const mirrorFace = mirrorFaceIdAcrossX(target.face);
      if (isCenteredOnSymmetryX(blk)) {
        if (mirrorFace !== target.face) {
          applyToTarget(blk.id, mirrorFace, true);
        }
      } else {
        const counter = findSymmetryCounterpart(nextMap, blk);
        if (counter) {
          applyToTarget(counter.id, mirrorFace, true);
        }
      }
    }
  }

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    affectedIds: Array.from(affectedSet),
  };
}

export function applyFillFacesWithMode(
  map: BlockMap,
  targets: FaceSelectionKey[],
  patch: Pick<FaceAppearance, 'color' | 'materialId' | 'textureMapId' | 'uv'>,
  preserveMode: FillPreserveMode,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const nextMap = cloneBlockMap(map);
  const affectedSet = new Set<string>();

  const fillOne = (blockId: string, face: BlockFaceId) => {
    const cur = nextMap.get(blockId);
    if (!cur) return;
    if (cur.groupId && lockedGroups?.has(cur.groupId)) return;
    const filled = buildFilledFaceAppearance(cur.faces?.[face], patch, preserveMode);
    const updated = setBlockFaceAppearance(cur, face, filled);
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(blockId, updated);
      affectedSet.add(blockId);
    }
  };

  for (const target of targets) {
    const blk = nextMap.get(target.blockId);
    if (!blk) continue;
    fillOne(blk.id, target.face);

    if (symmetryX) {
      const mirrorFace = mirrorFaceIdAcrossX(target.face);
      if (isCenteredOnSymmetryX(blk)) {
        if (mirrorFace !== target.face) {
          fillOne(blk.id, mirrorFace);
        }
      } else {
        const counter = findSymmetryCounterpart(nextMap, blk);
        if (counter) {
          fillOne(counter.id, mirrorFace);
        }
      }
    }
  }

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    affectedIds: Array.from(affectedSet),
  };
}

export function applyFillBlockAllFaces(
  map: BlockMap,
  blockIds: string[],
  patch: Pick<FaceAppearance, 'color' | 'materialId' | 'textureMapId' | 'uv'>,
  preserveMode: FillPreserveMode,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const nextMap = cloneBlockMap(map);
  const affectedSet = new Set<string>();

  const fillBlock = (blockId: string) => {
    const cur = nextMap.get(blockId);
    if (!cur) return;
    if (cur.groupId && lockedGroups?.has(cur.groupId)) return;
    let working: VoxelBlock = {
      ...cur,
      ...(preserveMode === 'replace' && patch.color
        ? { color: normalizeHexColor(patch.color) }
        : {}),
      ...(preserveMode === 'replace' && patch.materialId
        ? { materialId: patch.materialId }
        : {}),
    };
    for (const face of BLOCK_FACE_IDS) {
      const filled = buildFilledFaceAppearance(working.faces?.[face], patch, preserveMode);
      working = setBlockFaceAppearance(working, face, filled);
    }
    if (
      working.color !== cur.color ||
      working.materialId !== cur.materialId ||
      !blockFacesMatch(cur.faces, working.faces)
    ) {
      nextMap.set(blockId, working);
      affectedSet.add(blockId);
    }
  };

  for (const id of blockIds) {
    const blk = nextMap.get(id);
    if (!blk) continue;
    fillBlock(blk.id);
    if (symmetryX) {
      const counter = findSymmetryCounterpart(nextMap, blk);
      if (counter) {
        fillBlock(counter.id);
      }
    }
  }

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    affectedIds: Array.from(affectedSet),
  };
}

export function applyPaintFaceCells(
  map: BlockMap,
  targets: FaceCellSelectionKey[],
  paint: FaceCellPaint,
  defaultCols: number,
  defaultRows: number,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  if (targets.length === 0) {
    return { nextMap: map, changed: false, affectedIds: [] };
  }

  const nextMap = cloneBlockMap(map);
  const affectedSet = new Set<string>();

  // Group cells per (blockId, face) so each face updates cleanly in one pass
  const grouped = new Map<string, { blockId: string; face: BlockFaceId; coords: Array<{ col: number; row: number }> }>();
  const enqueue = (blockId: string, face: BlockFaceId, col: number, row: number) => {
    const key = `${blockId}:${face}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = { blockId, face, coords: [] };
      grouped.set(key, entry);
    }
    entry.coords.push({ col, row });
  };

  for (const target of targets) {
    const blk = nextMap.get(target.blockId);
    if (!blk) continue;
    if (blk.groupId && lockedGroups?.has(blk.groupId)) continue;
    const cols = blk.faces?.[target.face]?.cellGrid?.cols ?? clampCellResolution(defaultCols);
    enqueue(blk.id, target.face, target.col, target.row);

    if (symmetryX) {
      const mirrorFace = mirrorFaceIdAcrossX(target.face);
      const mc = mirrorCellCoordAcrossX(target.col, target.row, cols);
      if (isCenteredOnSymmetryX(blk)) {
        if (mirrorFace !== target.face || mc.col !== target.col) {
          enqueue(blk.id, mirrorFace, mc.col, mc.row);
        }
      } else {
        const counter = findSymmetryCounterpart(nextMap, blk);
        if (counter && !(counter.groupId && lockedGroups?.has(counter.groupId))) {
          const counterCols =
            counter.faces?.[mirrorFace]?.cellGrid?.cols ?? clampCellResolution(defaultCols);
          const cmc = mirrorCellCoordAcrossX(target.col, target.row, counterCols);
          enqueue(counter.id, mirrorFace, cmc.col, cmc.row);
        }
      }
    }
  }

  for (const entry of grouped.values()) {
    const cur = nextMap.get(entry.blockId);
    if (!cur) continue;
    const existingGrid = cur.faces?.[entry.face]?.cellGrid;
    const nextGrid = applyCellsPaintToGrid(
      existingGrid,
      entry.coords,
      paint,
      defaultCols,
      defaultRows,
    );
    const updated = setBlockFaceAppearance(cur, entry.face, { cellGrid: nextGrid });
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(entry.blockId, updated);
      affectedSet.add(entry.blockId);
    }
  }

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    affectedIds: Array.from(affectedSet),
  };
}

export function applyEraseFaceCells(
  map: BlockMap,
  targets: FaceCellSelectionKey[],
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  if (targets.length === 0) {
    return { nextMap: map, changed: false, affectedIds: [] };
  }

  const nextMap = cloneBlockMap(map);
  const affectedSet = new Set<string>();

  const grouped = new Map<string, { blockId: string; face: BlockFaceId; coords: Array<{ col: number; row: number }> }>();
  const enqueue = (blockId: string, face: BlockFaceId, col: number, row: number) => {
    const key = `${blockId}:${face}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = { blockId, face, coords: [] };
      grouped.set(key, entry);
    }
    entry.coords.push({ col, row });
  };

  for (const target of targets) {
    const blk = nextMap.get(target.blockId);
    if (!blk) continue;
    if (blk.groupId && lockedGroups?.has(blk.groupId)) continue;
    const grid = blk.faces?.[target.face]?.cellGrid;
    enqueue(blk.id, target.face, target.col, target.row);

    if (symmetryX && grid) {
      const mirrorFace = mirrorFaceIdAcrossX(target.face);
      const mc = mirrorCellCoordAcrossX(target.col, target.row, grid.cols);
      if (isCenteredOnSymmetryX(blk)) {
        if (mirrorFace !== target.face || mc.col !== target.col) {
          enqueue(blk.id, mirrorFace, mc.col, mc.row);
        }
      } else {
        const counter = findSymmetryCounterpart(nextMap, blk);
        if (counter && !(counter.groupId && lockedGroups?.has(counter.groupId))) {
          const counterCols = counter.faces?.[mirrorFace]?.cellGrid?.cols ?? grid.cols;
          const cmc = mirrorCellCoordAcrossX(target.col, target.row, counterCols);
          enqueue(counter.id, mirrorFace, cmc.col, cmc.row);
        }
      }
    }
  }

  for (const entry of grouped.values()) {
    const cur = nextMap.get(entry.blockId);
    if (!cur) continue;
    const existingGrid = cur.faces?.[entry.face]?.cellGrid;
    if (!existingGrid) continue;
    const nextGrid = eraseCellsFromGrid(existingGrid, entry.coords);
    const updated = setBlockFaceAppearance(cur, entry.face, { cellGrid: nextGrid });
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(entry.blockId, updated);
      affectedSet.add(entry.blockId);
    }
  }

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    affectedIds: Array.from(affectedSet),
  };
}

export function applySetFaceCellResolution(
  map: BlockMap,
  targets: FaceSelectionKey[],
  cols: number,
  rows: number,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const nextCols = clampCellResolution(cols);
  const nextRows = clampCellResolution(rows);
  const nextMap = cloneBlockMap(map);
  const affectedSet = new Set<string>();

  const updateOne = (blockId: string, face: BlockFaceId) => {
    const cur = nextMap.get(blockId);
    if (!cur) return;
    if (cur.groupId && lockedGroups?.has(cur.groupId)) return;
    const resized = resizeFaceCellGrid(cur.faces?.[face]?.cellGrid, nextCols, nextRows);
    const updated = setBlockFaceAppearance(cur, face, { cellGrid: resized });
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(blockId, updated);
      affectedSet.add(blockId);
    }
  };

  for (const target of targets) {
    const blk = nextMap.get(target.blockId);
    if (!blk) continue;
    updateOne(blk.id, target.face);
    if (symmetryX) {
      const mirrorFace = mirrorFaceIdAcrossX(target.face);
      if (isCenteredOnSymmetryX(blk)) {
        if (mirrorFace !== target.face) {
          updateOne(blk.id, mirrorFace);
        }
      } else {
        const counter = findSymmetryCounterpart(nextMap, blk);
        if (counter) {
          updateOne(counter.id, mirrorFace);
        }
      }
    }
  }

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    affectedIds: Array.from(affectedSet),
  };
}

export function applySetBlockCellResolution(
  map: BlockMap,
  blockIds: string[],
  cols: number,
  rows: number,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const targets: FaceSelectionKey[] = [];
  for (const blockId of blockIds) {
    for (const face of BLOCK_FACE_IDS) {
      targets.push({ blockId, face });
    }
  }
  return applySetFaceCellResolution(map, targets, cols, rows, symmetryX, lockedGroups);
}

export function applyEraseFaceOverrides(
  map: BlockMap,
  targets: FaceSelectionKey[],
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const nextMap = cloneBlockMap(map);
  const affectedSet = new Set<string>();

  const eraseFromTarget = (blockId: string, face: BlockFaceId) => {
    const cur = nextMap.get(blockId);
    if (!cur || !cur.faces?.[face]) return;
    if (cur.groupId && lockedGroups?.has(cur.groupId)) return;
    const updated = clearBlockFaceAppearance(cur, face);
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(blockId, updated);
      affectedSet.add(blockId);
    }
  };

  for (const target of targets) {
    const blk = nextMap.get(target.blockId);
    if (!blk) continue;
    eraseFromTarget(blk.id, target.face);

    if (symmetryX) {
      const mirrorFace = mirrorFaceIdAcrossX(target.face);
      if (isCenteredOnSymmetryX(blk)) {
        if (mirrorFace !== target.face) {
          eraseFromTarget(blk.id, mirrorFace);
        }
      } else {
        const counter = findSymmetryCounterpart(nextMap, blk);
        if (counter) {
          eraseFromTarget(counter.id, mirrorFace);
        }
      }
    }
  }

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    affectedIds: Array.from(affectedSet),
  };
}

export function applyMoveBlocks(
  map: BlockMap,
  targetIds: string[],
  delta: VoxelCoord,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const dx = Math.round(delta.x) || 0;
  const dy = Math.round(delta.y) || 0;
  const dz = Math.round(delta.z) || 0;
  if (dx === 0 && dy === 0 && dz === 0) {
    return { nextMap: map, changed: false, affectedIds: [] };
  }

  const moveSet = new Set<string>();
  const mirrorSet = new Set<string>();

  for (const id of targetIds) {
    const b = map.get(id);
    if (!b) continue;
    if (b.groupId && lockedGroups?.has(b.groupId)) continue;
    moveSet.add(id);
    if (symmetryX) {
      const counter = findSymmetryCounterpart(map, b);
      if (counter && !(counter.groupId && lockedGroups?.has(counter.groupId))) {
        mirrorSet.add(counter.id);
      }
    }
  }

  if (moveSet.size === 0) {
    return { nextMap: map, changed: false, affectedIds: [] };
  }

  const allMoving = new Set([...moveSet, ...mirrorSet]);
  const proposals = new Map<string, VoxelBlock>();

  for (const id of moveSet) {
    const b = map.get(id)!;
    const moved: VoxelBlock = {
      ...b,
      x: b.x + dx,
      y: b.y + dy,
      z: b.z + dz,
    };
    if (!isBlockWithinBounds(moved)) {
      return {
        nextMap: map,
        changed: false,
        affectedIds: [],
        reason: 'Movimento excede os limites da área de modelagem.',
      };
    }
    proposals.set(id, moved);
  }

  for (const id of mirrorSet) {
    if (moveSet.has(id)) continue;
    const b = map.get(id)!;
    const moved: VoxelBlock = {
      ...b,
      x: b.x - dx,
      y: b.y + dy,
      z: b.z + dz,
    };
    if (!isBlockWithinBounds(moved)) {
      return {
        nextMap: map,
        changed: false,
        affectedIds: [],
        reason: 'Movimento simétrico excede os limites da área de modelagem.',
      };
    }
    proposals.set(id, moved);
  }

  // Check collisions against stationary blocks and among moving blocks
  for (const prop of proposals.values()) {
    if (findOverlappingBlock(map, prop, allMoving)) {
      return {
        nextMap: map,
        changed: false,
        affectedIds: [],
        reason: 'Movimento bloqueado por colisão com outro bloco.',
      };
    }
    for (const other of proposals.values()) {
      if (other.id !== prop.id && blocksOverlap(prop, other)) {
        return {
          nextMap: map,
          changed: false,
          affectedIds: [],
          reason: 'Blocos em movimento colidiram entre si.',
        };
      }
    }
  }

  const nextMap = cloneBlockMap(map);
  for (const [id, blk] of proposals.entries()) {
    nextMap.set(id, blk);
  }

  return {
    nextMap,
    changed: true,
    affectedIds: Array.from(proposals.keys()),
  };
}

export function applyResizeBlock(
  map: BlockMap,
  blockId: string,
  nextGeometry: Partial<Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>>,
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const existing = map.get(blockId);
  if (!existing) return { nextMap: map, changed: false, affectedIds: [] };
  if (existing.groupId && lockedGroups?.has(existing.groupId)) {
    return {
      nextMap: map,
      changed: false,
      affectedIds: [],
      reason: 'O bloco pertence a um grupo bloqueado.',
    };
  }

  const size = normalizeBlockSize({
    w: nextGeometry.w ?? existing.w,
    h: nextGeometry.h ?? existing.h,
    d: nextGeometry.d ?? existing.d,
  });

  const resized: VoxelBlock = {
    ...existing,
    x: nextGeometry.x !== undefined ? Math.round(nextGeometry.x) : existing.x,
    y: nextGeometry.y !== undefined ? Math.round(nextGeometry.y) : existing.y,
    z: nextGeometry.z !== undefined ? Math.round(nextGeometry.z) : existing.z,
    w: size.w,
    h: size.h,
    d: size.d,
  };

  if (
    resized.x === existing.x &&
    resized.y === existing.y &&
    resized.z === existing.z &&
    resized.w === existing.w &&
    resized.h === existing.h &&
    resized.d === existing.d
  ) {
    return { nextMap: map, changed: false, affectedIds: [] };
  }

  if (!isBlockWithinBounds(resized)) {
    return {
      nextMap: map,
      changed: false,
      affectedIds: [],
      reason: 'Dimensão ou posição fora dos limites.',
    };
  }

  const ignoreIds = new Set<string>([existing.id]);
  const counter = symmetryX ? findSymmetryCounterpart(map, existing) : null;
  if (counter && !(counter.groupId && lockedGroups?.has(counter.groupId))) {
    ignoreIds.add(counter.id);
  }

  if (findOverlappingBlock(map, resized, ignoreIds)) {
    return {
      nextMap: map,
      changed: false,
      affectedIds: [],
      reason: 'Redimensionamento bloqueado para evitar sobreposição com outros blocos.',
    };
  }

  const nextMap = cloneBlockMap(map);
  nextMap.set(resized.id, resized);
  const affectedIds = [resized.id];

  if (counter && ignoreIds.has(counter.id) && !isCenteredOnSymmetryX(resized)) {
    const mirroredResized: VoxelBlock = {
      ...counter,
      x: -(resized.x + resized.w),
      y: resized.y,
      z: resized.z,
      w: resized.w,
      h: resized.h,
      d: resized.d,
    };
    if (
      isBlockWithinBounds(mirroredResized) &&
      !blocksOverlap(resized, mirroredResized) &&
      !findOverlappingBlock(nextMap, mirroredResized, ignoreIds)
    ) {
      nextMap.set(mirroredResized.id, mirroredResized);
      affectedIds.push(mirroredResized.id);
    }
  }

  return {
    nextMap,
    changed: true,
    affectedIds,
  };
}

function splitDimension(len: number): number[] {
  if (len <= 1) return [1];
  const first = Math.floor(len / 2);
  return [first, len - first];
}

export function subdivideBlocks(
  map: BlockMap,
  targetIds: string[],
  symmetryX: boolean,
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const nextMap = cloneBlockMap(map);
  const workIds = new Set<string>();

  for (const id of targetIds) {
    const blk = map.get(id);
    if (!blk) continue;
    if (blk.groupId && lockedGroups?.has(blk.groupId)) continue;
    workIds.add(id);
    if (symmetryX) {
      const counter = findSymmetryCounterpart(map, blk);
      if (counter && !(counter.groupId && lockedGroups?.has(counter.groupId))) {
        workIds.add(counter.id);
      }
    }
  }

  const createdIds: string[] = [];

  for (const id of workIds) {
    const b = nextMap.get(id);
    if (!b) continue;
    if (b.w <= 1 && b.h <= 1 && b.d <= 1) continue;

    const xs = splitDimension(b.w);
    const ys = splitDimension(b.h);
    const zs = splitDimension(b.d);

    nextMap.delete(id);

    const parentWorldCenter = hasBlockTransform(b) ? getBlockWorldCenter(b) : null;
    const parentQuat = hasBlockTransform(b) ? getBlockQuaternion(b) : null;
    const parentScale = hasBlockTransform(b) ? getBlockScaleVector(b) : null;
    const parentBaseCenter = new THREE.Vector3(b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2);

    let curY = b.y;
    for (let iy = 0; iy < ys.length; iy++) {
      const sh = ys[iy];
      let curZ = b.z;
      for (let iz = 0; iz < zs.length; iz++) {
        const sd = zs[iz];
        let curX = b.x;
        for (let ix = 0; ix < xs.length; ix++) {
          const sw = xs[ix];
          let subTransform = undefined;
          if (parentWorldCenter && parentQuat && parentScale && b.transform) {
            const subBaseCenter = new THREE.Vector3(curX + sw / 2, curY + sh / 2, curZ + sd / 2);
            const rel = subBaseCenter.clone().sub(parentBaseCenter);
            rel.multiply(parentScale).applyQuaternion(parentQuat).add(parentWorldCenter);
            subTransform = normalizeBlockTransform({
              position: {
                x: rel.x - subBaseCenter.x,
                y: rel.y - subBaseCenter.y,
                z: rel.z - subBaseCenter.z,
              },
              rotation: { ...b.transform.rotation },
              scale: { ...b.transform.scale },
            });
          }

          const subFaces = subdivideBlockFaces(
            b,
            ix,
            iy,
            iz,
            xs.length,
            ys.length,
            zs.length,
          );

          const sub: VoxelBlock = {
            id: generateBlockId(),
            x: curX,
            y: curY,
            z: curZ,
            w: sw,
            h: sh,
            d: sd,
            color: b.color,
            materialId: b.materialId,
            ...(b.groupId ? { groupId: b.groupId } : {}),
            ...(b.layerId ? { layerId: b.layerId } : {}),
            ...(subTransform ? { transform: subTransform } : {}),
            ...(b.jointComponentId !== undefined
              ? { jointComponentId: b.jointComponentId }
              : {}),
            ...(b.secondaryJointComponentId !== undefined
              ? { secondaryJointComponentId: b.secondaryJointComponentId }
              : {}),
            ...(b.secondaryWeight !== undefined
              ? { secondaryWeight: b.secondaryWeight }
              : {}),
            ...(subFaces ? { faces: subFaces } : {}),
            ...(b.baseBodyId !== undefined ? { baseBodyId: b.baseBodyId } : {}),
          };
          nextMap.set(sub.id, sub);
          createdIds.push(sub.id);
          curX += sw;
        }
        curZ += sd;
      }
      curY += sh;
    }
  }

  return {
    nextMap: createdIds.length > 0 ? nextMap : map,
    changed: createdIds.length > 0,
    affectedIds: createdIds,
    reason: createdIds.length === 0 ? 'Blocos 1×1×1 já estão na menor subdivisão.' : undefined,
  };
}

function bindingKeyPart(val: string | null | undefined): string {
  if (val === undefined) return '__inherit__';
  if (val === null) return '__null__';
  return val;
}

function buildMergedBlock(
  neg: VoxelBlock,
  pos: VoxelBlock,
  axis: 'x' | 'y' | 'z',
  dims: Partial<Pick<VoxelBlock, 'w' | 'h' | 'd'>>,
): VoxelBlock {
  const mergedFaces = mergeBlockFaces(neg, pos, axis);
  const next: VoxelBlock = {
    ...neg,
    ...dims,
    ...(neg.baseBodyId !== undefined || pos.baseBodyId !== undefined
      ? { baseBodyId: neg.baseBodyId ?? pos.baseBodyId }
      : {}),
  };
  if (mergedFaces) {
    next.faces = mergedFaces;
  } else {
    delete next.faces;
  }
  return next;
}

export function tryMergePair(a: VoxelBlock, b: VoxelBlock): VoxelBlock | null {
  if (
    a.color !== b.color ||
    a.materialId !== b.materialId ||
    (a.groupId ?? '') !== (b.groupId ?? '') ||
    (a.layerId ?? '') !== (b.layerId ?? '') ||
    bindingKeyPart(a.jointComponentId) !== bindingKeyPart(b.jointComponentId) ||
    bindingKeyPart(a.secondaryJointComponentId) !==
      bindingKeyPart(b.secondaryJointComponentId) ||
    (a.secondaryWeight ?? 0) !== (b.secondaryWeight ?? 0) ||
    !blockTransformsMatch(a.transform, b.transform)
  ) {
    return null;
  }

  // Merge along X
  if (
    a.y === b.y &&
    a.h === b.h &&
    a.z === b.z &&
    a.d === b.d &&
    a.w + b.w <= MAX_BLOCK_DIM
  ) {
    if (a.x + a.w === b.x && areFacesCompatibleForMerge(a, b, 'x')) {
      return buildMergedBlock(a, b, 'x', { w: a.w + b.w });
    }
    if (b.x + b.w === a.x && areFacesCompatibleForMerge(b, a, 'x')) {
      return buildMergedBlock(b, a, 'x', { w: a.w + b.w });
    }
  }

  // Merge along Y
  if (
    a.x === b.x &&
    a.w === b.w &&
    a.z === b.z &&
    a.d === b.d &&
    a.h + b.h <= MAX_BLOCK_DIM
  ) {
    if (a.y + a.h === b.y && areFacesCompatibleForMerge(a, b, 'y')) {
      return buildMergedBlock(a, b, 'y', { h: a.h + b.h });
    }
    if (b.y + b.h === a.y && areFacesCompatibleForMerge(b, a, 'y')) {
      return buildMergedBlock(b, a, 'y', { h: a.h + b.h });
    }
  }

  // Merge along Z
  if (
    a.x === b.x &&
    a.w === b.w &&
    a.y === b.y &&
    a.h === b.h &&
    a.d + b.d <= MAX_BLOCK_DIM
  ) {
    if (a.z + a.d === b.z && areFacesCompatibleForMerge(a, b, 'z')) {
      return buildMergedBlock(a, b, 'z', { d: a.d + b.d });
    }
    if (b.z + b.d === a.z && areFacesCompatibleForMerge(b, a, 'z')) {
      return buildMergedBlock(b, a, 'z', { d: a.d + b.d });
    }
  }

  return null;
}

export function mergeBlocks(
  map: BlockMap,
  targetIds: string[],
  lockedGroups?: Set<string>,
): BlockMutationResult {
  const pool: VoxelBlock[] = [];
  for (const id of targetIds) {
    const b = map.get(id);
    if (!b) continue;
    if (b.groupId && lockedGroups?.has(b.groupId)) continue;
    pool.push({ ...b });
  }

  if (pool.length < 2) {
    return {
      nextMap: map,
      changed: false,
      affectedIds: [],
      reason: 'Selecione pelo menos 2 blocos compatíveis e adjacentes para unir.',
    };
  }

  let mergedAny = false;
  let passChanged = true;

  while (passChanged) {
    passChanged = false;
    outer: for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const combined = tryMergePair(pool[i], pool[j]);
        if (combined) {
          pool[i] = combined;
          pool.splice(j, 1);
          mergedAny = true;
          passChanged = true;
          break outer;
        }
      }
    }
  }

  if (!mergedAny) {
    return {
      nextMap: map,
      changed: false,
      affectedIds: [],
      reason: 'Os blocos selecionados não são compatíveis ou não têm faces coincidentes.',
    };
  }

  const nextMap = cloneBlockMap(map);
  for (const id of targetIds) {
    const b = map.get(id);
    if (b && !(b.groupId && lockedGroups?.has(b.groupId))) {
      nextMap.delete(id);
    }
  }
  const resultIds: string[] = [];
  for (const b of pool) {
    nextMap.set(b.id, b);
    resultIds.push(b.id);
  }

  return {
    nextMap,
    changed: true,
    affectedIds: resultIds,
  };
}

export function duplicateBlocks(
  map: BlockMap,
  targetIds: string[],
  groupOverride?: string,
): BlockMutationResult {
  const sources = targetIds
    .map((id) => map.get(id))
    .filter((b): b is VoxelBlock => Boolean(b));

  if (sources.length === 0) {
    return { nextMap: map, changed: false, affectedIds: [] };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of sources) {
    minX = Math.min(minX, b.x);
    maxX = Math.max(maxX, b.x + b.w);
    minY = Math.min(minY, b.y);
    maxY = Math.max(maxY, b.y + b.h);
    minZ = Math.min(minZ, b.z);
    maxZ = Math.max(maxZ, b.z + b.d);
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;

  const candidateOffsets: VoxelCoord[] = [
    { x: spanX, y: 0, z: 0 },
    { x: -spanX, y: 0, z: 0 },
    { x: 0, y: 0, z: spanZ },
    { x: 0, y: 0, z: -spanZ },
    { x: 0, y: spanY, z: 0 },
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
  ];

  for (const offset of candidateOffsets) {
    const copies = sources.map((b) => {
      const clonedFaces = cloneBlockFaces(b.faces);
      return {
        ...b,
        id: generateBlockId(),
        x: b.x + offset.x,
        y: b.y + offset.y,
        z: b.z + offset.z,
        ...(groupOverride !== undefined ? { groupId: groupOverride } : {}),
        ...(b.transform ? { transform: cloneBlockTransform(b.transform) } : {}),
        ...(clonedFaces ? { faces: clonedFaces } : {}),
      };
    });

    const valid = copies.every((c) =>
      hasBlockTransform(c)
        ? isFreeTransformedBlockWithinBounds(c)
        : isBlockWithinBounds(c) && !findOverlappingBlock(map, c),
    );
    if (valid) {
      const nextMap = cloneBlockMap(map);
      const affectedIds: string[] = [];
      for (const c of copies) {
        nextMap.set(c.id, c);
        affectedIds.push(c.id);
      }
      return {
        nextMap,
        changed: true,
        affectedIds,
      };
    }
  }

  return {
    nextMap: map,
    changed: false,
    affectedIds: [],
    reason: 'Não foi encontrado espaço livre adjacente para duplicar a seleção.',
  };
}

export function mirrorSelectionAcrossX(
  map: BlockMap,
  targetIds: string[],
): BlockMutationResult {
  const nextMap = cloneBlockMap(map);
  const createdIds: string[] = [];

  for (const id of targetIds) {
    const b = map.get(id);
    if (!b || isCenteredOnSymmetryX(b)) continue;
    const mirrored: VoxelBlock = mirrorBlockAcrossX({
      ...b,
      id: generateBlockId(),
      ...(b.transform ? { transform: cloneBlockTransform(b.transform) } : {}),
    });
    const valid = hasBlockTransform(mirrored)
      ? isFreeTransformedBlockWithinBounds(mirrored)
      : isBlockWithinBounds(mirrored) && !findOverlappingBlock(nextMap, mirrored);
    if (valid) {
      nextMap.set(mirrored.id, mirrored);
      createdIds.push(mirrored.id);
    }
  }

  return {
    nextMap: createdIds.length > 0 ? nextMap : map,
    changed: createdIds.length > 0,
    affectedIds: createdIds,
    reason:
      createdIds.length === 0
        ? 'Espelhamento indisponível (posição já ocupada ou centralizada no eixo X).'
        : undefined,
  };
}

export function computeModelBounds(map: BlockMap): ModelBounds | null {
  if (map.size === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const b of map.values()) {
    const aabb = getBlockWorldAABB(b);
    if (aabb.min.x < minX) minX = aabb.min.x;
    if (aabb.max.x > maxX) maxX = aabb.max.x;
    if (aabb.min.y < minY) minY = aabb.min.y;
    if (aabb.max.y > maxY) maxY = aabb.max.y;
    if (aabb.min.z < minZ) minZ = aabb.min.z;
    if (aabb.max.z > maxZ) maxZ = aabb.max.z;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    width: maxX - minX,
    height: maxY - minY,
    depth: maxZ - minZ,
  };
}

export function countUniqueColors(map: BlockMap): number {
  const colors = new Set<string>();
  for (const b of map.values()) {
    colors.add(b.color);
    if (b.faces) {
      for (const face of Object.values(b.faces)) {
        if (face?.color) colors.add(face.color);
        if (face?.cellGrid) {
          for (const cell of Object.values(face.cellGrid.cells)) {
            if (cell?.color) colors.add(cell.color);
          }
        }
      }
    }
  }
  return colors.size;
}

export function computeTotalUnitVolume(map: BlockMap): number {
  let vol = 0;
  for (const b of map.values()) {
    const scaleFactor = b.transform
      ? b.transform.scale.x * b.transform.scale.y * b.transform.scale.z
      : 1;
    vol += b.w * b.h * b.d * scaleFactor;
  }
  return Math.round(vol * 100) / 100;
}
