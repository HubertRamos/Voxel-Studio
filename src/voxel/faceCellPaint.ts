import * as THREE from 'three';
import type {
  BlockFaceId,
  FaceAppearance,
  FaceCellCoord,
  FaceCellGrid,
  FaceCellPaint,
  FaceCellSelectionKey,
  FillPreserveMode,
  MfsMaterial,
  Vector3Tuple,
  VoxelBlock,
} from '../types/voxel';
import { getMaterialById, normalizeHexColor, PRESET_MATERIALS } from '../materials/materials';
import {
  getBlockQuaternion,
  getBlockScaleVector,
  getBlockWorldCenter,
} from './blockTransform';

export const MIN_CELL_GRID_RES = 1;
export const MAX_CELL_GRID_RES = 32;
export const DEFAULT_CELL_GRID_RES = 4;
export const CELL_GRID_PRESETS = [1, 2, 4, 6, 8, 16] as const;

export const CELL_TEX_KEY_PREFIX = '__cellgrid__:';

export interface FaceCanonicalBasis {
  uAxis: Vector3Tuple;
  vAxis: Vector3Tuple;
  normal: Vector3Tuple;
}

const FACE_CANONICAL_BASIS: Record<BlockFaceId, FaceCanonicalBasis> = {
  px: {
    uAxis: { x: 0, y: 0, z: -1 },
    vAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 1, y: 0, z: 0 },
  },
  nx: {
    uAxis: { x: 0, y: 0, z: 1 },
    vAxis: { x: 0, y: 1, z: 0 },
    normal: { x: -1, y: 0, z: 0 },
  },
  py: {
    uAxis: { x: 1, y: 0, z: 0 },
    vAxis: { x: 0, y: 0, z: -1 },
    normal: { x: 0, y: 1, z: 0 },
  },
  ny: {
    uAxis: { x: 1, y: 0, z: 0 },
    vAxis: { x: 0, y: 0, z: 1 },
    normal: { x: 0, y: -1, z: 0 },
  },
  pz: {
    uAxis: { x: 1, y: 0, z: 0 },
    vAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  },
  nz: {
    uAxis: { x: -1, y: 0, z: 0 },
    vAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: -1 },
  },
};

export function getFaceCanonicalBasis(face: BlockFaceId): FaceCanonicalBasis {
  return FACE_CANONICAL_BASIS[face];
}

export function getFaceSpans(
  block: Pick<VoxelBlock, 'w' | 'h' | 'd'>,
  face: BlockFaceId,
): { uSpan: number; vSpan: number; nSpan: number } {
  if (face === 'px' || face === 'nx') {
    return { uSpan: block.d, vSpan: block.h, nSpan: block.w };
  }
  if (face === 'py' || face === 'ny') {
    return { uSpan: block.w, vSpan: block.d, nSpan: block.h };
  }
  return { uSpan: block.w, vSpan: block.h, nSpan: block.d };
}

export function clampCellResolution(val: number): number {
  if (!Number.isFinite(val)) return MIN_CELL_GRID_RES;
  return Math.max(MIN_CELL_GRID_RES, Math.min(MAX_CELL_GRID_RES, Math.round(val)));
}

export function cellCoordKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function parseCellCoordKey(key: string): FaceCellCoord | null {
  const parts = key.split(',');
  if (parts.length !== 2) return null;
  const col = Number(parts[0]);
  const row = Number(parts[1]);
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0) {
    return null;
  }
  return { col, row };
}

export function faceCellSelectionKeyStr(sel: FaceCellSelectionKey): string {
  return `${sel.blockId}:${sel.face}:${sel.col},${sel.row}`;
}

export function normalizeFaceCellSelectionKeys(
  items: FaceCellSelectionKey[],
): FaceCellSelectionKey[] {
  const seen = new Set<string>();
  const out: FaceCellSelectionKey[] = [];
  for (const item of items) {
    if (!item || !item.blockId) continue;
    if (!Number.isInteger(item.col) || !Number.isInteger(item.row)) continue;
    if (item.col < 0 || item.row < 0) continue;
    const key = faceCellSelectionKeyStr(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      blockId: item.blockId,
      face: item.face,
      col: item.col,
      row: item.row,
    });
  }
  return out;
}

export function encodeCellTextureMapId(blockId: string, face: BlockFaceId): string {
  return `${CELL_TEX_KEY_PREFIX}${blockId}:${face}`;
}

export function decodeCellTextureMapId(
  textureMapId?: string | null,
): { blockId: string; face: BlockFaceId } | null {
  if (!textureMapId || !textureMapId.startsWith(CELL_TEX_KEY_PREFIX)) {
    return null;
  }
  const rest = textureMapId.slice(CELL_TEX_KEY_PREFIX.length);
  const idx = rest.lastIndexOf(':');
  if (idx <= 0) return null;
  const blockId = rest.slice(0, idx);
  const face = rest.slice(idx + 1) as BlockFaceId;
  if (
    face !== 'px' &&
    face !== 'nx' &&
    face !== 'py' &&
    face !== 'ny' &&
    face !== 'pz' &&
    face !== 'nz'
  ) {
    return null;
  }
  return { blockId, face };
}

export function isCellTextureMapId(textureMapId?: string | null): boolean {
  return Boolean(textureMapId && textureMapId.startsWith(CELL_TEX_KEY_PREFIX));
}

export function sanitizeFaceCellPaint(
  raw?: Partial<FaceCellPaint> | null,
): FaceCellPaint | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: FaceCellPaint = {};
  if (typeof raw.color === 'string' && raw.color.trim()) {
    out.color = normalizeHexColor(raw.color);
  }
  if (typeof raw.materialId === 'string' && raw.materialId.trim()) {
    out.materialId = raw.materialId.trim();
  }
  if (out.color === undefined && out.materialId === undefined) {
    return undefined;
  }
  return out;
}

export function sanitizeFaceCellGrid(
  raw?: Partial<FaceCellGrid> | null,
): FaceCellGrid | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const cols = clampCellResolution(typeof raw.cols === 'number' ? raw.cols : 1);
  const rows = clampCellResolution(typeof raw.rows === 'number' ? raw.rows : 1);
  const cells: Record<string, FaceCellPaint> = {};
  let cellCount = 0;

  if (raw.cells && typeof raw.cells === 'object') {
    for (const [key, val] of Object.entries(raw.cells)) {
      const coord = parseCellCoordKey(key);
      if (!coord) continue;
      if (coord.col >= cols || coord.row >= rows) continue;
      const cleanPaint = sanitizeFaceCellPaint(val);
      if (!cleanPaint) continue;
      cells[cellCoordKey(coord.col, coord.row)] = cleanPaint;
      cellCount++;
    }
  }

  // A 1x1 grid with zero cell overrides is equivalent to standard uniform face painting
  if (cols === 1 && rows === 1 && cellCount === 0) {
    return undefined;
  }

  return { cols, rows, cells };
}

export function cloneFaceCellGrid(
  grid?: FaceCellGrid | null,
): FaceCellGrid | undefined {
  if (!grid) return undefined;
  return sanitizeFaceCellGrid(grid);
}

export function faceCellGridEquals(
  a?: FaceCellGrid | null,
  b?: FaceCellGrid | null,
): boolean {
  const ca = sanitizeFaceCellGrid(a);
  const cb = sanitizeFaceCellGrid(b);
  if (!ca && !cb) return true;
  if (!ca || !cb) return false;
  if (ca.cols !== cb.cols || ca.rows !== cb.rows) return false;
  const aKeys = Object.keys(ca.cells);
  const bKeys = Object.keys(cb.cells);
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    const av = ca.cells[k];
    const bv = cb.cells[k];
    if (!bv) return false;
    if (av.color !== bv.color || av.materialId !== bv.materialId) return false;
  }
  return true;
}

/**
 * Returns true if a face has at least one painted cell that requires a surface cell texture.
 */
export function hasPaintedCellsOnFace(face?: FaceAppearance | null): boolean {
  if (!face?.cellGrid) return false;
  return Object.keys(face.cellGrid.cells).length > 0;
}

export function getFaceCellResolution(
  block: Pick<VoxelBlock, 'faces'>,
  face: BlockFaceId,
  fallbackCols = DEFAULT_CELL_GRID_RES,
  fallbackRows = DEFAULT_CELL_GRID_RES,
): { cols: number; rows: number; configured: boolean } {
  const grid = block.faces?.[face]?.cellGrid;
  if (grid) {
    return {
      cols: clampCellResolution(grid.cols),
      rows: clampCellResolution(grid.rows),
      configured: true,
    };
  }
  return {
    cols: clampCellResolution(fallbackCols),
    rows: clampCellResolution(fallbackRows),
    configured: false,
  };
}

export function mirrorCellCoordAcrossX(
  col: number,
  row: number,
  cols: number,
): FaceCellCoord {
  return {
    col: Math.max(0, Math.min(cols - 1, cols - 1 - col)),
    row,
  };
}

export function mirrorFaceCellGridAcrossX(
  grid?: FaceCellGrid | null,
): FaceCellGrid | undefined {
  const clean = sanitizeFaceCellGrid(grid);
  if (!clean) return undefined;
  const mirroredCells: Record<string, FaceCellPaint> = {};
  for (const [key, paint] of Object.entries(clean.cells)) {
    const coord = parseCellCoordKey(key);
    if (!coord) continue;
    const mc = mirrorCellCoordAcrossX(coord.col, coord.row, clean.cols);
    mirroredCells[cellCoordKey(mc.col, mc.row)] = { ...paint };
  }
  return {
    cols: clean.cols,
    rows: clean.rows,
    cells: mirroredCells,
  };
}

/**
 * Resizes a FaceCellGrid to a new (nextCols, nextRows) resolution while preserving
 * existing painted cells via nearest-neighbor center sampling.
 */
export function resizeFaceCellGrid(
  grid: FaceCellGrid | undefined | null,
  nextColsRaw: number,
  nextRowsRaw: number,
): FaceCellGrid | undefined {
  const nextCols = clampCellResolution(nextColsRaw);
  const nextRows = clampCellResolution(nextRowsRaw);
  const clean = sanitizeFaceCellGrid(grid);
  if (!clean) {
    return nextCols === 1 && nextRows === 1
      ? undefined
      : { cols: nextCols, rows: nextRows, cells: {} };
  }
  if (clean.cols === nextCols && clean.rows === nextRows) {
    return cloneFaceCellGrid(clean);
  }
  const nextCells: Record<string, FaceCellPaint> = {};
  if (Object.keys(clean.cells).length > 0) {
    for (let r = 0; r < nextRows; r++) {
      const vCenter = (r + 0.5) / nextRows;
      const srcRow = Math.min(clean.rows - 1, Math.floor(vCenter * clean.rows));
      for (let c = 0; c < nextCols; c++) {
        const uCenter = (c + 0.5) / nextCols;
        const srcCol = Math.min(clean.cols - 1, Math.floor(uCenter * clean.cols));
        const srcPaint = clean.cells[cellCoordKey(srcCol, srcRow)];
        if (srcPaint) {
          nextCells[cellCoordKey(c, r)] = { ...srcPaint };
        }
      }
    }
  }
  return sanitizeFaceCellGrid({
    cols: nextCols,
    rows: nextRows,
    cells: nextCells,
  });
}

/**
 * Slices a parent face's cellGrid onto a subdivided child face spanning [uMin..uMax] x [vMin..vMax].
 */
export function sliceFaceCellGrid(
  grid: FaceCellGrid | undefined | null,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
): FaceCellGrid | undefined {
  const clean = sanitizeFaceCellGrid(grid);
  if (!clean) return undefined;
  const uFrac = Math.max(0.001, Math.min(1, uMax - uMin));
  const vFrac = Math.max(0.001, Math.min(1, vMax - vMin));
  const nextCols = clampCellResolution(Math.max(1, Math.round(clean.cols * uFrac)));
  const nextRows = clampCellResolution(Math.max(1, Math.round(clean.rows * vFrac)));
  const nextCells: Record<string, FaceCellPaint> = {};
  for (let r = 0; r < nextRows; r++) {
    const vParent = vMin + ((r + 0.5) / nextRows) * vFrac;
    const srcRow = Math.max(0, Math.min(clean.rows - 1, Math.floor(vParent * clean.rows)));
    for (let c = 0; c < nextCols; c++) {
      const uParent = uMin + ((c + 0.5) / nextCols) * uFrac;
      const srcCol = Math.max(0, Math.min(clean.cols - 1, Math.floor(uParent * clean.cols)));
      const srcPaint = clean.cells[cellCoordKey(srcCol, srcRow)];
      if (srcPaint) {
        nextCells[cellCoordKey(c, r)] = { ...srcPaint };
      }
    }
  }
  return sanitizeFaceCellGrid({
    cols: nextCols,
    rows: nextRows,
    cells: nextCells,
  });
}

/**
 * Projects a block-local point (relative to block center, unscaled) onto canonical face (u, v) in [0, 1].
 */
export function computeCanonicalFaceUvFromLocalPoint(
  block: Pick<VoxelBlock, 'w' | 'h' | 'd'>,
  face: BlockFaceId,
  localPoint: Vector3Tuple,
): { u: number; v: number } {
  const basis = getFaceCanonicalBasis(face);
  const { uSpan, vSpan } = getFaceSpans(block, face);
  const dotU =
    localPoint.x * basis.uAxis.x +
    localPoint.y * basis.uAxis.y +
    localPoint.z * basis.uAxis.z;
  const dotV =
    localPoint.x * basis.vAxis.x +
    localPoint.y * basis.vAxis.y +
    localPoint.z * basis.vAxis.z;
  const u = Math.max(0, Math.min(1, dotU / Math.max(1e-6, uSpan) + 0.5));
  const v = Math.max(0, Math.min(1, dotV / Math.max(1e-6, vSpan) + 0.5));
  return { u, v };
}

/**
 * Converts a 3D world-space hit point on a block face into exact canonical face (u, v) in [0, 1],
 * accurately handling cubes, rectangular blocks, and rotated/scaled/translated blocks.
 */
export function computeFaceUvFromWorldPoint(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'transform'>,
  face: BlockFaceId,
  worldPoint: Vector3Tuple,
): { u: number; v: number } {
  const center = getBlockWorldCenter(block);
  const quat = getBlockQuaternion(block);
  const scl = getBlockScaleVector(block);

  const local = new THREE.Vector3(
    worldPoint.x - center.x,
    worldPoint.y - center.y,
    worldPoint.z - center.z,
  );
  local.applyQuaternion(quat.clone().invert());
  local.set(
    local.x / Math.max(1e-6, scl.x),
    local.y / Math.max(1e-6, scl.y),
    local.z / Math.max(1e-6, scl.z),
  );

  return computeCanonicalFaceUvFromLocalPoint(block, face, local);
}

export function uvToCellCoord(
  u: number,
  v: number,
  cols: number,
  rows: number,
): FaceCellCoord {
  const cCols = clampCellResolution(cols);
  const cRows = clampCellResolution(rows);
  const cu = Math.max(0, Math.min(0.999999, u));
  const cv = Math.max(0, Math.min(0.999999, v));
  return {
    col: Math.min(cCols - 1, Math.floor(cu * cCols)),
    row: Math.min(cRows - 1, Math.floor(cv * cRows)),
  };
}

export function computeFaceCellFromWorldPoint(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'transform'>,
  face: BlockFaceId,
  worldPoint: Vector3Tuple,
  cols: number,
  rows: number,
): FaceCellCoord & { u: number; v: number } {
  const { u, v } = computeFaceUvFromWorldPoint(block, face, worldPoint);
  const { col, row } = uvToCellCoord(u, v, cols, rows);
  return { col, row, u, v };
}

/**
 * Returns the world-space center and dimensions of a single cell on a block face,
 * matching the canonical basis and block transform.
 */
export function computeCellWorldTransform(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'transform'>,
  face: BlockFaceId,
  cols: number,
  rows: number,
  col: number,
  row: number,
  normalOffset = 0.008,
): {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  cellWidth: number;
  cellHeight: number;
} {
  const cCols = clampCellResolution(cols);
  const cRows = clampCellResolution(rows);
  const basis = getFaceCanonicalBasis(face);
  const { uSpan, vSpan, nSpan } = getFaceSpans(block, face);
  const center = getBlockWorldCenter(block);
  const blockQuat = getBlockQuaternion(block);
  const scl = getBlockScaleVector(block);

  const uNorm = (col + 0.5) / cCols - 0.5;
  const vNorm = (row + 0.5) / cRows - 0.5;

  const localPos = new THREE.Vector3(
    basis.uAxis.x * (uNorm * uSpan) +
      basis.vAxis.x * (vNorm * vSpan) +
      basis.normal.x * (nSpan / 2),
    basis.uAxis.y * (uNorm * uSpan) +
      basis.vAxis.y * (vNorm * vSpan) +
      basis.normal.y * (nSpan / 2),
    basis.uAxis.z * (uNorm * uSpan) +
      basis.vAxis.z * (vNorm * vSpan) +
      basis.normal.z * (nSpan / 2),
  );
  localPos.multiply(scl);
  const worldNormal = new THREE.Vector3(
    basis.normal.x,
    basis.normal.y,
    basis.normal.z,
  )
    .applyQuaternion(blockQuat)
    .normalize();
  const worldPos = localPos
    .applyQuaternion(blockQuat)
    .add(center)
    .addScaledVector(worldNormal, normalOffset);

  const faceRot = new THREE.Quaternion();
  if (face === 'px') faceRot.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  else if (face === 'nx') faceRot.setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));
  else if (face === 'py') faceRot.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  else if (face === 'ny') faceRot.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  else if (face === 'nz') faceRot.setFromEuler(new THREE.Euler(0, Math.PI, 0));

  const worldQuat = blockQuat.clone().multiply(faceRot);

  const uScale =
    Math.abs(basis.uAxis.x) * scl.x +
    Math.abs(basis.uAxis.y) * scl.y +
    Math.abs(basis.uAxis.z) * scl.z;
  const vScale =
    Math.abs(basis.vAxis.x) * scl.x +
    Math.abs(basis.vAxis.y) * scl.y +
    Math.abs(basis.vAxis.z) * scl.z;

  return {
    position: worldPos,
    quaternion: worldQuat,
    cellWidth: (uSpan * uScale) / cCols,
    cellHeight: (vSpan * vScale) / cRows,
  };
}

export interface ResolvedCellAppearance {
  color: string;
  materialId: string;
  isCellPainted: boolean;
}

export function resolveCellAppearance(
  block: Pick<VoxelBlock, 'color' | 'materialId' | 'faces'>,
  face: BlockFaceId,
  col: number,
  row: number,
  materials: MfsMaterial[] = PRESET_MATERIALS,
): ResolvedCellAppearance {
  const faceOv = block.faces?.[face];
  const baseColor = faceOv?.color ?? block.color;
  const baseMaterialId = faceOv?.materialId ?? block.materialId;
  const cell = faceOv?.cellGrid?.cells[cellCoordKey(col, row)];
  const mat = getMaterialById(materials, cell?.materialId ?? baseMaterialId);
  return {
    color: cell?.color ?? baseColor,
    materialId: mat.id,
    isCellPainted: Boolean(cell),
  };
}

export function applyCellsPaintToGrid(
  existing: FaceCellGrid | undefined,
  coords: FaceCellCoord[],
  paint: FaceCellPaint,
  defaultCols: number,
  defaultRows: number,
): FaceCellGrid | undefined {
  const cols = existing ? clampCellResolution(existing.cols) : clampCellResolution(defaultCols);
  const rows = existing ? clampCellResolution(existing.rows) : clampCellResolution(defaultRows);
  const nextCells: Record<string, FaceCellPaint> = existing
    ? Object.fromEntries(
        Object.entries(existing.cells).map(([k, v]) => [k, { ...v }]),
      )
    : {};
  const cleanPaint = sanitizeFaceCellPaint(paint);
  if (!cleanPaint) {
    return sanitizeFaceCellGrid({ cols, rows, cells: nextCells });
  }
  for (const coord of coords) {
    if (
      !Number.isInteger(coord.col) ||
      !Number.isInteger(coord.row) ||
      coord.col < 0 ||
      coord.col >= cols ||
      coord.row < 0 ||
      coord.row >= rows
    ) {
      continue;
    }
    const key = cellCoordKey(coord.col, coord.row);
    nextCells[key] = {
      ...nextCells[key],
      ...cleanPaint,
    };
  }
  return sanitizeFaceCellGrid({ cols, rows, cells: nextCells });
}

export function eraseCellsFromGrid(
  existing: FaceCellGrid | undefined,
  coords: FaceCellCoord[],
): FaceCellGrid | undefined {
  if (!existing) return undefined;
  const cols = clampCellResolution(existing.cols);
  const rows = clampCellResolution(existing.rows);
  const nextCells: Record<string, FaceCellPaint> = {};
  const removeSet = new Set(coords.map((c) => cellCoordKey(c.col, c.row)));
  for (const [k, v] of Object.entries(existing.cells)) {
    if (!removeSet.has(k)) {
      nextCells[k] = { ...v };
    }
  }
  return sanitizeFaceCellGrid({ cols, rows, cells: nextCells });
}

export function buildFilledFaceAppearance(
  existing: FaceAppearance | undefined,
  patch: Pick<FaceAppearance, 'color' | 'materialId' | 'textureMapId' | 'uv'>,
  preserveMode: FillPreserveMode,
): FaceAppearance {
  const next: FaceAppearance = {
    ...(existing ? { ...existing } : {}),
    ...(patch.color !== undefined ? { color: normalizeHexColor(patch.color) } : {}),
    ...(patch.materialId !== undefined ? { materialId: patch.materialId } : {}),
    ...(patch.textureMapId !== undefined ? { textureMapId: patch.textureMapId } : {}),
    ...(patch.uv !== undefined ? { uv: { ...patch.uv } } : {}),
  };

  if (existing?.cellGrid) {
    if (preserveMode === 'replace') {
      // Uniform fill replaces all cell paints while keeping configured grid resolution (>1x1)
      if (existing.cellGrid.cols > 1 || existing.cellGrid.rows > 1) {
        next.cellGrid = {
          cols: existing.cellGrid.cols,
          rows: existing.cellGrid.rows,
          cells: {},
        };
      } else {
        delete next.cellGrid;
      }
    } else {
      // preserve_painted: keep already-painted cells intact; unpainted cells inherit the new face fill
      next.cellGrid = cloneFaceCellGrid(existing.cellGrid);
    }
  }

  return next;
}

export interface BakedFaceCellPixelBuffers {
  width: number;
  height: number;
  cols: number;
  rows: number;
  albedoRgba: Uint8Array;
  hasMixedMaterials: boolean;
  roughnessRgba: Uint8Array | null;
  metalnessRgba: Uint8Array | null;
  emissiveRgba: Uint8Array | null;
  maxEmissiveIntensity: number;
  baseMaterial: MfsMaterial;
}

const _bakeColor = new THREE.Color();

/**
 * Bakes a face's cellGrid into crisp RGBA pixel buffers (bottom-to-top rows matching WebGL v=0..1).
 * `pixelScale` lets callers bake upscaled crisp textures (e.g., for GLB export) while keeping
 * viewport updates at 1x exact cell resolution with NearestFilter.
 */
export function buildFaceCellTextureBuffers(
  block: Pick<VoxelBlock, 'color' | 'materialId' | 'faces'>,
  face: BlockFaceId,
  materials: MfsMaterial[] = PRESET_MATERIALS,
  pixelScale = 1,
): BakedFaceCellPixelBuffers {
  const faceOv = block.faces?.[face];
  const grid = faceOv?.cellGrid;
  const cols = clampCellResolution(grid?.cols ?? 1);
  const rows = clampCellResolution(grid?.rows ?? 1);
  const scale = Math.max(1, Math.min(32, Math.round(pixelScale)));
  const width = cols * scale;
  const height = rows * scale;

  const baseColorHex = faceOv?.color ?? block.color;
  const baseMat = getMaterialById(materials, faceOv?.materialId ?? block.materialId);

  // Detect whether any painted cell overrides material properties
  let hasMixedMaterials = false;
  let maxEmissiveIntensity = baseMat.emissiveIntensity;
  if (grid) {
    for (const cell of Object.values(grid.cells)) {
      if (cell.materialId && cell.materialId !== baseMat.id) {
        const cm = getMaterialById(materials, cell.materialId);
        if (
          Math.abs(cm.roughness - baseMat.roughness) > 1e-4 ||
          Math.abs(cm.metalness - baseMat.metalness) > 1e-4 ||
          cm.emissive !== baseMat.emissive ||
          Math.abs(cm.emissiveIntensity - baseMat.emissiveIntensity) > 1e-4
        ) {
          hasMixedMaterials = true;
        }
        if (cm.emissiveIntensity > maxEmissiveIntensity) {
          maxEmissiveIntensity = cm.emissiveIntensity;
        }
      }
    }
  }

  const pixelCount = width * height;
  const albedoRgba = new Uint8Array(pixelCount * 4);
  const roughnessRgba = hasMixedMaterials ? new Uint8Array(pixelCount * 4) : null;
  const metalnessRgba = hasMixedMaterials ? new Uint8Array(pixelCount * 4) : null;
  const emissiveRgba =
    hasMixedMaterials && maxEmissiveIntensity > 1e-4
      ? new Uint8Array(pixelCount * 4)
      : null;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cell = grid?.cells[cellCoordKey(col, row)];
      const hex = cell?.color ?? baseColorHex;
      const mat = cell?.materialId
        ? getMaterialById(materials, cell.materialId)
        : baseMat;

      // Convert sRGB hex directly to 0..255 sRGB bytes
      _bakeColor.set(hex);
      const rByte = Math.round(
        Math.max(0, Math.min(1, _bakeColor.clone().convertLinearToSRGB().r)) * 255,
      );
      const gByte = Math.round(
        Math.max(0, Math.min(1, _bakeColor.clone().convertLinearToSRGB().g)) * 255,
      );
      const bByte = Math.round(
        Math.max(0, Math.min(1, _bakeColor.clone().convertLinearToSRGB().b)) * 255,
      );
      const aByte = Math.round(Math.max(0, Math.min(1, mat.opacity)) * 255);

      const roughByte = Math.round(Math.max(0, Math.min(1, mat.roughness)) * 255);
      const metalByte = Math.round(Math.max(0, Math.min(1, mat.metalness)) * 255);

      let emR = 0;
      let emG = 0;
      let emB = 0;
      if (emissiveRgba && maxEmissiveIntensity > 1e-4 && mat.emissiveIntensity > 1e-4) {
        const ratio = Math.max(0, Math.min(1, mat.emissiveIntensity / maxEmissiveIntensity));
        _bakeColor.set(mat.emissive || '#000000');
        const srgb = _bakeColor.clone().multiplyScalar(ratio).convertLinearToSRGB();
        emR = Math.round(Math.max(0, Math.min(1, srgb.r)) * 255);
        emG = Math.round(Math.max(0, Math.min(1, srgb.g)) * 255);
        emB = Math.round(Math.max(0, Math.min(1, srgb.b)) * 255);
      }

      for (let sy = 0; sy < scale; sy++) {
        const py = row * scale + sy;
        for (let sx = 0; sx < scale; sx++) {
          const px = col * scale + sx;
          const idx = (py * width + px) * 4;
          albedoRgba[idx] = rByte;
          albedoRgba[idx + 1] = gByte;
          albedoRgba[idx + 2] = bByte;
          albedoRgba[idx + 3] = aByte;

          if (roughnessRgba) {
            roughnessRgba[idx] = roughByte;
            roughnessRgba[idx + 1] = roughByte;
            roughnessRgba[idx + 2] = roughByte;
            roughnessRgba[idx + 3] = 255;
          }
          if (metalnessRgba) {
            metalnessRgba[idx] = metalByte;
            metalnessRgba[idx + 1] = metalByte;
            metalnessRgba[idx + 2] = metalByte;
            metalnessRgba[idx + 3] = 255;
          }
          if (emissiveRgba) {
            emissiveRgba[idx] = emR;
            emissiveRgba[idx + 1] = emG;
            emissiveRgba[idx + 2] = emB;
            emissiveRgba[idx + 3] = 255;
          }
        }
      }
    }
  }

  return {
    width,
    height,
    cols,
    rows,
    albedoRgba,
    hasMixedMaterials,
    roughnessRgba,
    metalnessRgba,
    emissiveRgba,
    maxEmissiveIntensity,
    baseMaterial: baseMat,
  };
}

function writeRgbaBottomUpToCanvas(
  canvas: HTMLCanvasElement,
  rgbaBottomUp: Uint8Array,
  width: number,
  height: number,
): void {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imgData = ctx.createImageData(width, height);
  const dst = imgData.data;
  // Canvas row 0 is top (v=1), while rgbaBottomUp row 0 is bottom (v=0)
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const srcOff = srcRow * width * 4;
    const dstOff = y * width * 4;
    dst.set(rgbaBottomUp.subarray(srcOff, srcOff + width * 4), dstOff);
  }
  ctx.putImageData(imgData, 0, 0);
}

function configureCellTexture(
  tex: THREE.Texture,
  isColorMap: boolean,
): THREE.Texture {
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = isColorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface FaceCellGpuMaterialBundle {
  material: THREE.MeshStandardMaterial;
  albedoTex: THREE.Texture;
  roughnessTex: THREE.Texture | null;
  metalnessTex: THREE.Texture | null;
  emissiveTex: THREE.Texture | null;
  width: number;
  height: number;
  dispose: () => void;
}

function createTextureFromRgba(
  rgbaBottomUp: Uint8Array,
  width: number,
  height: number,
  isColorMap: boolean,
  preferCanvas: boolean,
): THREE.Texture {
  if (preferCanvas && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    writeRgbaBottomUpToCanvas(canvas, rgbaBottomUp, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = true;
    return configureCellTexture(tex, isColorMap);
  }
  const copy = new Uint8Array(rgbaBottomUp);
  const tex = new THREE.DataTexture(copy, width, height, THREE.RGBAFormat);
  tex.flipY = false;
  return configureCellTexture(tex, isColorMap);
}

function updateExistingTextureFromRgba(
  tex: THREE.Texture,
  rgbaBottomUp: Uint8Array,
  width: number,
  height: number,
): boolean {
  if (tex instanceof THREE.CanvasTexture && typeof document !== 'undefined') {
    const canvas = tex.image as HTMLCanvasElement;
    writeRgbaBottomUpToCanvas(canvas, rgbaBottomUp, width, height);
    tex.needsUpdate = true;
    return true;
  }
  if (tex instanceof THREE.DataTexture) {
    const img = tex.image as { data: Uint8Array; width: number; height: number };
    if (img.width === width && img.height === height && img.data.length === rgbaBottomUp.length) {
      img.data.set(rgbaBottomUp);
      tex.needsUpdate = true;
      return true;
    }
  }
  return false;
}

/**
 * Creates a MeshStandardMaterial backed by crisp cell-grid textures (or updates an existing bundle in-place).
 * Supports both browser WebGL (CanvasTexture/DataTexture) and headless Node GLB export.
 */
export function createFaceCellMaterialBundle(
  block: Pick<VoxelBlock, 'id' | 'color' | 'materialId' | 'faces'>,
  face: BlockFaceId,
  materials: MfsMaterial[],
  options?: { pixelScale?: number; preferCanvas?: boolean; name?: string },
): FaceCellGpuMaterialBundle {
  const pixelScale = options?.pixelScale ?? 1;
  const preferCanvas = options?.preferCanvas ?? typeof document !== 'undefined';
  const baked = buildFaceCellTextureBuffers(block, face, materials, pixelScale);

  const albedoTex = createTextureFromRgba(
    baked.albedoRgba,
    baked.width,
    baked.height,
    true,
    preferCanvas,
  );
  const roughnessTex = baked.roughnessRgba
    ? createTextureFromRgba(baked.roughnessRgba, baked.width, baked.height, false, preferCanvas)
    : null;
  const metalnessTex = baked.metalnessRgba
    ? createTextureFromRgba(baked.metalnessRgba, baked.width, baked.height, false, preferCanvas)
    : null;
  const emissiveTex = baked.emissiveRgba
    ? createTextureFromRgba(baked.emissiveRgba, baked.width, baked.height, true, preferCanvas)
    : null;

  const isTransparent = baked.baseMaterial.opacity < 0.999;
  const mat = new THREE.MeshStandardMaterial({
    name: options?.name ?? `CellFace_${block.id}_${face}`,
    color: 0xffffff,
    vertexColors: true,
    map: albedoTex,
    roughness: baked.hasMixedMaterials ? 1.0 : baked.baseMaterial.roughness,
    metalness: baked.hasMixedMaterials ? 1.0 : baked.baseMaterial.metalness,
    roughnessMap: roughnessTex,
    metalnessMap: metalnessTex,
    emissive: new THREE.Color(
      emissiveTex ? '#ffffff' : baked.baseMaterial.emissive || '#000000',
    ),
    emissiveIntensity: emissiveTex
      ? baked.maxEmissiveIntensity
      : baked.baseMaterial.emissiveIntensity,
    emissiveMap: emissiveTex,
    opacity: baked.baseMaterial.opacity,
    transparent: isTransparent,
    depthWrite: !isTransparent,
  });

  const bundle: FaceCellGpuMaterialBundle = {
    material: mat,
    albedoTex,
    roughnessTex,
    metalnessTex,
    emissiveTex,
    width: baked.width,
    height: baked.height,
    dispose: () => {
      bundle.albedoTex.dispose();
      bundle.roughnessTex?.dispose();
      bundle.metalnessTex?.dispose();
      bundle.emissiveTex?.dispose();
      bundle.material.dispose();
    },
  };

  return bundle;
}

/**
 * Updates an existing FaceCellGpuMaterialBundle in-place on cell paint,
 * avoiding geometry rebuilds and avoiding recreating Three.js materials.
 */
export function updateFaceCellMaterialBundleInPlace(
  bundle: FaceCellGpuMaterialBundle,
  block: Pick<VoxelBlock, 'id' | 'color' | 'materialId' | 'faces'>,
  face: BlockFaceId,
  materials: MfsMaterial[],
  options?: { pixelScale?: number; preferCanvas?: boolean },
): void {
  const pixelScale = options?.pixelScale ?? 1;
  const preferCanvas = options?.preferCanvas ?? typeof document !== 'undefined';
  const baked = buildFaceCellTextureBuffers(block, face, materials, pixelScale);

  const sameDimensions =
    bundle.width === baked.width && bundle.height === baked.height;
  let needsMaterialUpdate = false;

  if (
    sameDimensions &&
    updateExistingTextureFromRgba(bundle.albedoTex, baked.albedoRgba, baked.width, baked.height)
  ) {
    // Updated in-place
  } else {
    bundle.albedoTex.dispose();
    bundle.albedoTex = createTextureFromRgba(
      baked.albedoRgba,
      baked.width,
      baked.height,
      true,
      preferCanvas,
    );
    bundle.material.map = bundle.albedoTex;
    needsMaterialUpdate = true;
  }

  // Roughness map
  if (baked.roughnessRgba) {
    if (
      sameDimensions &&
      bundle.roughnessTex &&
      updateExistingTextureFromRgba(
        bundle.roughnessTex,
        baked.roughnessRgba,
        baked.width,
        baked.height,
      )
    ) {
      // Updated in-place
    } else {
      bundle.roughnessTex?.dispose();
      bundle.roughnessTex = createTextureFromRgba(
        baked.roughnessRgba,
        baked.width,
        baked.height,
        false,
        preferCanvas,
      );
      bundle.material.roughnessMap = bundle.roughnessTex;
      needsMaterialUpdate = true;
    }
  } else if (bundle.roughnessTex) {
    bundle.roughnessTex.dispose();
    bundle.roughnessTex = null;
    bundle.material.roughnessMap = null;
    needsMaterialUpdate = true;
  }

  // Metalness map
  if (baked.metalnessRgba) {
    if (
      sameDimensions &&
      bundle.metalnessTex &&
      updateExistingTextureFromRgba(
        bundle.metalnessTex,
        baked.metalnessRgba,
        baked.width,
        baked.height,
      )
    ) {
      // Updated in-place
    } else {
      bundle.metalnessTex?.dispose();
      bundle.metalnessTex = createTextureFromRgba(
        baked.metalnessRgba,
        baked.width,
        baked.height,
        false,
        preferCanvas,
      );
      bundle.material.metalnessMap = bundle.metalnessTex;
      needsMaterialUpdate = true;
    }
  } else if (bundle.metalnessTex) {
    bundle.metalnessTex.dispose();
    bundle.metalnessTex = null;
    bundle.material.metalnessMap = null;
    needsMaterialUpdate = true;
  }

  // Emissive map
  if (baked.emissiveRgba) {
    if (
      sameDimensions &&
      bundle.emissiveTex &&
      updateExistingTextureFromRgba(
        bundle.emissiveTex,
        baked.emissiveRgba,
        baked.width,
        baked.height,
      )
    ) {
      // Updated in-place
    } else {
      bundle.emissiveTex?.dispose();
      bundle.emissiveTex = createTextureFromRgba(
        baked.emissiveRgba,
        baked.width,
        baked.height,
        true,
        preferCanvas,
      );
      bundle.material.emissiveMap = bundle.emissiveTex;
      needsMaterialUpdate = true;
    }
  } else if (bundle.emissiveTex) {
    bundle.emissiveTex.dispose();
    bundle.emissiveTex = null;
    bundle.material.emissiveMap = null;
    needsMaterialUpdate = true;
  }

  bundle.width = baked.width;
  bundle.height = baked.height;

  const isTransparent = baked.baseMaterial.opacity < 0.999;
  bundle.material.roughness = baked.hasMixedMaterials
    ? 1.0
    : baked.baseMaterial.roughness;
  bundle.material.metalness = baked.hasMixedMaterials
    ? 1.0
    : baked.baseMaterial.metalness;
  bundle.material.emissive.set(
    bundle.emissiveTex ? '#ffffff' : baked.baseMaterial.emissive || '#000000',
  );
  bundle.material.emissiveIntensity = bundle.emissiveTex
    ? baked.maxEmissiveIntensity
    : baked.baseMaterial.emissiveIntensity;
  bundle.material.opacity = baked.baseMaterial.opacity;
  bundle.material.transparent = isTransparent;
  bundle.material.depthWrite = !isTransparent;

  if (needsMaterialUpdate) {
    bundle.material.needsUpdate = true;
  }
}
