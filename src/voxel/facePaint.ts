import type {
  BlockFaceId,
  CopiedFaceProperties,
  FaceAppearance,
  FaceCellGrid,
  FaceSelectionKey,
  FaceUvConfig,
  MfsMaterial,
  VoxelBlock,
  VoxelCoord,
} from '../types/voxel';
import { getMaterialById, normalizeHexColor, PRESET_MATERIALS } from '../materials/materials';
import {
  faceUvEquals,
  normalizeTextureMapId,
  sanitizeFaceUvConfig,
} from '../materials/textures';
import {
  cloneFaceCellGrid,
  encodeCellTextureMapId,
  faceCellGridEquals,
  hasPaintedCellsOnFace,
  mirrorFaceCellGridAcrossX,
  sanitizeFaceCellGrid,
  sliceFaceCellGrid,
} from './faceCellPaint';

export const BLOCK_FACE_IDS: readonly BlockFaceId[] = [
  'px',
  'nx',
  'py',
  'ny',
  'pz',
  'nz',
] as const;

export const BLOCK_FACE_LABELS: Record<BlockFaceId, string> = {
  px: '+X (Direita)',
  nx: '-X (Esquerda)',
  py: '+Y (Topo)',
  ny: '-Y (Base)',
  pz: '+Z (Frente)',
  nz: '-Z (Trás)',
};

export const BLOCK_FACE_SHORT_LABELS: Record<BlockFaceId, string> = {
  px: '+X',
  nx: '-X',
  py: '+Y',
  ny: '-Y',
  pz: '+Z',
  nz: '-Z',
};

export function isBlockFaceId(val: unknown): val is BlockFaceId {
  return (
    val === 'px' ||
    val === 'nx' ||
    val === 'py' ||
    val === 'ny' ||
    val === 'pz' ||
    val === 'nz'
  );
}

export function blockFaceIdToNormal(face: BlockFaceId): VoxelCoord {
  switch (face) {
    case 'px':
      return { x: 1, y: 0, z: 0 };
    case 'nx':
      return { x: -1, y: 0, z: 0 };
    case 'py':
      return { x: 0, y: 1, z: 0 };
    case 'ny':
      return { x: 0, y: -1, z: 0 };
    case 'pz':
      return { x: 0, y: 0, z: 1 };
    case 'nz':
      return { x: 0, y: 0, z: -1 };
  }
}

export function normalToBlockFaceId(nx: number, ny: number, nz: number): BlockFaceId {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ax >= ay && ax >= az) {
    return nx >= 0 ? 'px' : 'nx';
  }
  if (ay >= ax && ay >= az) {
    return ny >= 0 ? 'py' : 'ny';
  }
  return nz >= 0 ? 'pz' : 'nz';
}

export function mirrorFaceIdAcrossX(face: BlockFaceId): BlockFaceId {
  if (face === 'px') return 'nx';
  if (face === 'nx') return 'px';
  return face;
}

export function faceSelectionKeyStr(sel: FaceSelectionKey): string {
  return `${sel.blockId}:${sel.face}`;
}

export function parseFaceSelectionKey(raw: string): FaceSelectionKey | null {
  const idx = raw.lastIndexOf(':');
  if (idx <= 0) return null;
  const blockId = raw.slice(0, idx);
  const face = raw.slice(idx + 1);
  if (!isBlockFaceId(face)) return null;
  return { blockId, face };
}

export function normalizeFaceSelectionKeys(
  items: FaceSelectionKey[],
): FaceSelectionKey[] {
  const seen = new Set<string>();
  const out: FaceSelectionKey[] = [];
  for (const item of items) {
    if (!item || !item.blockId || !isBlockFaceId(item.face)) continue;
    const key = faceSelectionKeyStr(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ blockId: item.blockId, face: item.face });
  }
  return out;
}

export function sanitizeFaceAppearance(
  raw?: Partial<FaceAppearance> | null,
): FaceAppearance | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: FaceAppearance = {};
  if (typeof raw.color === 'string' && raw.color.trim()) {
    out.color = normalizeHexColor(raw.color);
  }
  if (typeof raw.materialId === 'string' && raw.materialId.trim()) {
    out.materialId = raw.materialId.trim();
  }
  if (raw.textureMapId !== undefined) {
    if (raw.textureMapId === null) {
      out.textureMapId = null;
    } else if (typeof raw.textureMapId === 'string' && raw.textureMapId.trim()) {
      out.textureMapId = raw.textureMapId.trim();
    }
  }
  const cleanUv = sanitizeFaceUvConfig(raw.uv);
  if (cleanUv) {
    out.uv = cleanUv;
  }
  const cleanCellGrid = sanitizeFaceCellGrid(raw.cellGrid);
  if (cleanCellGrid) {
    out.cellGrid = cleanCellGrid;
  }
  if (
    out.color === undefined &&
    out.materialId === undefined &&
    out.textureMapId === undefined &&
    out.uv === undefined &&
    out.cellGrid === undefined
  ) {
    return undefined;
  }
  return out;
}

export function sanitizeBlockFaces(
  raw?: Partial<Record<BlockFaceId, Partial<FaceAppearance>>> | null,
): Partial<Record<BlockFaceId, FaceAppearance>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<BlockFaceId, FaceAppearance>> = {};
  let count = 0;
  for (const face of BLOCK_FACE_IDS) {
    const clean = sanitizeFaceAppearance(raw[face]);
    if (clean) {
      out[face] = clean;
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

export function cloneBlockFaces(
  faces?: Partial<Record<BlockFaceId, FaceAppearance>> | null,
): Partial<Record<BlockFaceId, FaceAppearance>> | undefined {
  if (!faces) return undefined;
  const out: Partial<Record<BlockFaceId, FaceAppearance>> = {};
  let hasAny = false;
  for (const face of BLOCK_FACE_IDS) {
    const f = faces[face];
    if (!f) continue;
    const cloned = sanitizeFaceAppearance({
      ...f,
      uv: f.uv ? { ...f.uv } : undefined,
      cellGrid: f.cellGrid ? cloneFaceCellGrid(f.cellGrid) : undefined,
    });
    if (cloned) {
      out[face] = cloned;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

export function mirrorBlockFacesAcrossX(
  faces?: Partial<Record<BlockFaceId, FaceAppearance>> | null,
): Partial<Record<BlockFaceId, FaceAppearance>> | undefined {
  if (!faces) return undefined;
  const out: Partial<Record<BlockFaceId, FaceAppearance>> = {};
  let hasAny = false;
  for (const face of BLOCK_FACE_IDS) {
    const f = faces[face];
    if (!f) continue;
    const mirroredFace = mirrorFaceIdAcrossX(face);
    const cloned = sanitizeFaceAppearance({
      ...f,
      uv: f.uv ? { ...f.uv } : undefined,
      cellGrid: f.cellGrid ? mirrorFaceCellGridAcrossX(f.cellGrid) : undefined,
    });
    if (cloned) {
      out[mirroredFace] = cloned;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

export function faceAppearanceEquals(
  a?: FaceAppearance | null,
  b?: FaceAppearance | null,
): boolean {
  const ca = sanitizeFaceAppearance(a);
  const cb = sanitizeFaceAppearance(b);
  if (!ca && !cb) return true;
  if (!ca || !cb) return false;
  return (
    ca.color === cb.color &&
    ca.materialId === cb.materialId &&
    ca.textureMapId === cb.textureMapId &&
    faceUvEquals(ca.uv, cb.uv) &&
    faceCellGridEquals(ca.cellGrid, cb.cellGrid)
  );
}

export function blockFacesMatch(
  a?: Partial<Record<BlockFaceId, FaceAppearance>> | null,
  b?: Partial<Record<BlockFaceId, FaceAppearance>> | null,
): boolean {
  if (!a && !b) return true;
  for (const face of BLOCK_FACE_IDS) {
    if (!faceAppearanceEquals(a?.[face], b?.[face])) {
      return false;
    }
  }
  return true;
}

export interface ResolvedFaceAppearance {
  color: string;
  materialId: string;
  textureMapId: string | null;
  uv?: FaceUvConfig;
  cellGrid?: FaceCellGrid;
  hasPaintedCells: boolean;
  opacity: number;
  hasOverride: boolean;
}

export function resolveFaceAppearance(
  block: Pick<VoxelBlock, 'color' | 'materialId' | 'faces'>,
  face: BlockFaceId,
  materials: MfsMaterial[] = PRESET_MATERIALS,
): ResolvedFaceAppearance {
  const ov = block.faces?.[face];
  const materialId = ov?.materialId ?? block.materialId;
  const mat = getMaterialById(materials, materialId);
  const color = ov?.color ?? block.color;
  const textureMapId =
    ov?.textureMapId !== undefined
      ? ov.textureMapId
      : normalizeTextureMapId(mat.textureMapId);
  const hasPaintedCells = hasPaintedCellsOnFace(ov);
  return {
    color,
    materialId: mat.id,
    textureMapId: textureMapId ?? null,
    uv: ov?.uv,
    cellGrid: ov?.cellGrid,
    hasPaintedCells,
    opacity: mat.opacity,
    hasOverride: Boolean(ov),
  };
}

export function setBlockFaceAppearance(
  block: VoxelBlock,
  face: BlockFaceId,
  patch: Partial<FaceAppearance>,
): VoxelBlock {
  const prevFaces = cloneBlockFaces(block.faces) ?? {};
  const existing = prevFaces[face] ?? {};
  const merged = sanitizeFaceAppearance({
    ...existing,
    ...patch,
    uv: 'uv' in patch ? patch.uv : existing.uv,
    cellGrid: 'cellGrid' in patch ? patch.cellGrid : existing.cellGrid,
  });

  if (merged) {
    prevFaces[face] = merged;
  } else {
    delete prevFaces[face];
  }

  const next: VoxelBlock = { ...block };
  const cleaned = cloneBlockFaces(prevFaces);
  if (cleaned) {
    next.faces = cleaned;
  } else {
    delete next.faces;
  }
  return next;
}

export function clearBlockFaceAppearance(
  block: VoxelBlock,
  face: BlockFaceId,
): VoxelBlock {
  if (!block.faces || !block.faces[face]) return block;
  const nextFaces = cloneBlockFaces(block.faces);
  if (nextFaces) {
    delete nextFaces[face];
  }
  const cleaned = cloneBlockFaces(nextFaces);
  const next: VoxelBlock = { ...block };
  if (cleaned) {
    next.faces = cleaned;
  } else {
    delete next.faces;
  }
  return next;
}

export function clearAllBlockFaceOverrides(block: VoxelBlock): VoxelBlock {
  if (!block.faces) return block;
  const next: VoxelBlock = { ...block };
  delete next.faces;
  return next;
}

export function extractCopiedFaceProperties(
  block: Pick<VoxelBlock, 'color' | 'materialId' | 'faces'>,
  face: BlockFaceId,
  materials: MfsMaterial[] = PRESET_MATERIALS,
): CopiedFaceProperties {
  const resolved = resolveFaceAppearance(block, face, materials);
  return {
    color: resolved.color,
    materialId: resolved.materialId,
    textureMapId: resolved.textureMapId,
    ...(resolved.uv ? { uv: { ...resolved.uv } } : {}),
    ...(resolved.cellGrid ? { cellGrid: cloneFaceCellGrid(resolved.cellGrid) } : {}),
  };
}

function sliceFaceAppearanceForSubdivide(
  faceApp: FaceAppearance,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
): FaceAppearance | undefined {
  if (!faceApp.cellGrid) {
    return sanitizeFaceAppearance(faceApp);
  }
  const slicedGrid = sliceFaceCellGrid(faceApp.cellGrid, uMin, uMax, vMin, vMax);
  return sanitizeFaceAppearance({
    ...faceApp,
    cellGrid: slicedGrid,
  });
}

export function subdivideBlockFaces(
  parentBlock: Pick<VoxelBlock, 'faces'>,
  ix: number,
  iy: number,
  iz: number,
  nxCount: number,
  nyCount: number,
  nzCount: number,
): Partial<Record<BlockFaceId, FaceAppearance>> | undefined {
  if (!parentBlock.faces) return undefined;
  const out: Partial<Record<BlockFaceId, FaceAppearance>> = {};
  if (ix === nxCount - 1 && parentBlock.faces.px) {
    out.px = sliceFaceAppearanceForSubdivide(
      parentBlock.faces.px,
      1 - (iz + 1) / nzCount,
      1 - iz / nzCount,
      iy / nyCount,
      (iy + 1) / nyCount,
    );
  }
  if (ix === 0 && parentBlock.faces.nx) {
    out.nx = sliceFaceAppearanceForSubdivide(
      parentBlock.faces.nx,
      iz / nzCount,
      (iz + 1) / nzCount,
      iy / nyCount,
      (iy + 1) / nyCount,
    );
  }
  if (iy === nyCount - 1 && parentBlock.faces.py) {
    out.py = sliceFaceAppearanceForSubdivide(
      parentBlock.faces.py,
      ix / nxCount,
      (ix + 1) / nxCount,
      1 - (iz + 1) / nzCount,
      1 - iz / nzCount,
    );
  }
  if (iy === 0 && parentBlock.faces.ny) {
    out.ny = sliceFaceAppearanceForSubdivide(
      parentBlock.faces.ny,
      ix / nxCount,
      (ix + 1) / nxCount,
      iz / nzCount,
      (iz + 1) / nzCount,
    );
  }
  if (iz === nzCount - 1 && parentBlock.faces.pz) {
    out.pz = sliceFaceAppearanceForSubdivide(
      parentBlock.faces.pz,
      ix / nxCount,
      (ix + 1) / nxCount,
      iy / nyCount,
      (iy + 1) / nyCount,
    );
  }
  if (iz === 0 && parentBlock.faces.nz) {
    out.nz = sliceFaceAppearanceForSubdivide(
      parentBlock.faces.nz,
      1 - (ix + 1) / nxCount,
      1 - ix / nxCount,
      iy / nyCount,
      (iy + 1) / nyCount,
    );
  }
  return cloneBlockFaces(out);
}

export function areFacesCompatibleForMerge(
  negBlock: Pick<VoxelBlock, 'faces'>,
  posBlock: Pick<VoxelBlock, 'faces'>,
  mergeAxis: 'x' | 'y' | 'z',
): boolean {
  if (!negBlock.faces && !posBlock.faces) return true;
  const sideFaces: BlockFaceId[] =
    mergeAxis === 'x'
      ? ['py', 'ny', 'pz', 'nz']
      : mergeAxis === 'y'
        ? ['px', 'nx', 'pz', 'nz']
        : ['px', 'nx', 'py', 'ny'];
  for (const f of sideFaces) {
    // Never merge blocks whose side faces carry per-cell artwork (would stretch/distort cells)
    if (
      hasPaintedCellsOnFace(negBlock.faces?.[f]) ||
      hasPaintedCellsOnFace(posBlock.faces?.[f])
    ) {
      return false;
    }
    if (!faceAppearanceEquals(negBlock.faces?.[f], posBlock.faces?.[f])) {
      return false;
    }
  }
  return true;
}

export function mergeBlockFaces(
  negBlock: Pick<VoxelBlock, 'faces'>,
  posBlock: Pick<VoxelBlock, 'faces'>,
  mergeAxis: 'x' | 'y' | 'z',
): Partial<Record<BlockFaceId, FaceAppearance>> | undefined {
  if (!negBlock.faces && !posBlock.faces) return undefined;
  const out: Partial<Record<BlockFaceId, FaceAppearance>> = {};
  for (const f of BLOCK_FACE_IDS) {
    if (mergeAxis === 'x') {
      if (f === 'nx') {
        if (negBlock.faces?.nx) out.nx = negBlock.faces.nx;
      } else if (f === 'px') {
        if (posBlock.faces?.px) out.px = posBlock.faces.px;
      } else if (negBlock.faces?.[f]) {
        out[f] = negBlock.faces[f];
      }
    } else if (mergeAxis === 'y') {
      if (f === 'ny') {
        if (negBlock.faces?.ny) out.ny = negBlock.faces.ny;
      } else if (f === 'py') {
        if (posBlock.faces?.py) out.py = posBlock.faces.py;
      } else if (negBlock.faces?.[f]) {
        out[f] = negBlock.faces[f];
      }
    } else {
      if (f === 'nz') {
        if (negBlock.faces?.nz) out.nz = negBlock.faces.nz;
      } else if (f === 'pz') {
        if (posBlock.faces?.pz) out.pz = posBlock.faces.pz;
      } else if (negBlock.faces?.[f]) {
        out[f] = negBlock.faces[f];
      }
    }
  }
  return cloneBlockFaces(out);
}

const BATCH_KEY_SEP = '::tex::';

export function encodeBatchKey(
  materialId: string,
  textureMapId?: string | null,
): string {
  const normTex = normalizeTextureMapId(textureMapId);
  return normTex ? `${materialId}${BATCH_KEY_SEP}${normTex}` : materialId;
}

export function decodeBatchKey(key: string): {
  materialId: string;
  textureMapId: string | null;
} {
  const idx = key.indexOf(BATCH_KEY_SEP);
  if (idx === -1) {
    return { materialId: key, textureMapId: null };
  }
  return {
    materialId: key.slice(0, idx),
    textureMapId: key.slice(idx + BATCH_KEY_SEP.length) || null,
  };
}

export interface MaterialSlotDescriptor {
  key: string;
  materialId: string;
  textureMapId: string | null;
}

export function getBlockFaceMaterialSlotKeys(
  block: Pick<VoxelBlock, 'color' | 'materialId' | 'faces'> & { id?: string },
  materials: MfsMaterial[],
): {
  slots: MaterialSlotDescriptor[];
  faceSlotIndices: [number, number, number, number, number, number];
} {
  const slotMap = new Map<string, number>();
  const slots: MaterialSlotDescriptor[] = [];
  const faceSlotIndices: [number, number, number, number, number, number] = [
    0, 0, 0, 0, 0, 0,
  ];

  BLOCK_FACE_IDS.forEach((face, idx) => {
    const resolved = resolveFaceAppearance(block, face, materials);
    const effectiveTexId =
      resolved.hasPaintedCells && block.id
        ? encodeCellTextureMapId(block.id, face)
        : resolved.textureMapId;
    const key = encodeBatchKey(resolved.materialId, effectiveTexId);
    let slotIdx = slotMap.get(key);
    if (slotIdx === undefined) {
      slotIdx = slots.length;
      slotMap.set(key, slotIdx);
      slots.push({
        key,
        materialId: resolved.materialId,
        textureMapId: effectiveTexId,
      });
    }
    faceSlotIndices[idx] = slotIdx;
  });

  return { slots, faceSlotIndices };
}
