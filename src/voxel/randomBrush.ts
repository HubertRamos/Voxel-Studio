import * as THREE from 'three';
import type {
  BlockFaceId,
  BlockTransform,
  FaceAppearance,
  FaceCellSelectionKey,
  FavoriteBrushBlockTemplate,
  MfsMaterial,
  RandomBrushDistributionPattern,
  RandomBrushFilters,
  RandomBrushHitContext,
  RandomBrushOperationId,
  RandomBrushPlan,
  RandomBrushPlannedBlockPaint,
  RandomBrushPlannedCellPaint,
  RandomBrushPlannedFacePaint,
  RandomBrushSettings,
  RandomBrushSymmetry,
  Vector3Tuple,
  VoxelBlock,
} from '../types/voxel';
import {
  DEFAULT_MATERIAL_ID,
  normalizeHexColor,
} from '../materials/materials';
import {
  hexToHsl,
  hslToHex,
  type ColorStudioState,
} from '../materials/colorSystem';
import {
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
  BLOCK_FACE_IDS,
  blockFaceIdToNormal,
  blockFacesMatch,
  cloneBlockFaces,
  setBlockFaceAppearance,
} from './facePaint';
import {
  applyCellsPaintToGrid,
  clampCellResolution,
  computeCellWorldTransform,
  DEFAULT_CELL_GRID_RES,
  getFaceCanonicalBasis,
  getFaceCellResolution,
  getFaceSpans,
} from './faceCellPaint';
import {
  blocksOverlap,
  cloneBlockMap,
  generateBlockId,
  isBlockWithinBounds,
  MAX_BLOCK_DIM,
  WORKSPACE_MAX_X,
  WORKSPACE_MAX_Y,
  WORKSPACE_MAX_Z,
  WORKSPACE_MIN_X,
  WORKSPACE_MIN_Y,
  WORKSPACE_MIN_Z,
  type BlockMap,
} from './voxelStore';

export const DEFAULT_FAVORITE_BRUSH_BLOCKS: FavoriteBrushBlockTemplate[] = [
  {
    id: 'fav_blk_cube_1',
    name: 'Cubo 1×1×1',
    w: 1,
    h: 1,
    d: 1,
    color: '#f59e0b',
    materialId: 'mat_matte_clay',
  },
  {
    id: 'fav_blk_pillar_1x2x1',
    name: 'Pilar 1×2×1',
    w: 1,
    h: 2,
    d: 1,
    color: '#94a3b8',
    materialId: 'mat_rough_stone',
  },
  {
    id: 'fav_blk_slab_2x1x2',
    name: 'Laje 2×1×2',
    w: 2,
    h: 1,
    d: 2,
    color: '#78716c',
    materialId: 'mat_rough_stone',
  },
  {
    id: 'fav_blk_plank_2x1x4',
    name: 'Prancha 2×1×4',
    w: 2,
    h: 1,
    d: 4,
    color: '#92400e',
    materialId: 'mat_oak_wood',
  },
];

export function createDefaultRandomBrushSettings(
  activeColor = '#f59e0b',
): RandomBrushSettings {
  return {
    operation: 'place',
    radius: 3,
    unitMode: 'world',
    intensity: 0.75,
    density: 0.65,
    strokeMode: 'continuous',
    strokeSpacing: 1.5,
    strokeFrequencyMs: 90,
    applyMode: 'immediate',
    surfaceMode: 'surface',
    distribution: 'uniform',
    distributionIntensity: 0.65,
    directionalAngleDeg: 0,
    seed: 133742,
    lockSeed: false,
    place: {
      sourceMode: 'random_dimensions',
      minCount: 2,
      maxCount: 6,
      minW: 1,
      maxW: 2,
      minH: 1,
      maxH: 3,
      minD: 1,
      maxD: 2,
      randomRotation: false,
      maxRotationDeg: 25,
      minSpacing: 0,
      placementProbability: 0.85,
      allowOverlap: false,
    },
    remove: {
      removalProbability: 0.65,
      minCount: 1,
      maxCount: 6,
      sizePreference: 'any',
      depthMode: 'surface',
      maxDepth: 2,
      preserveMaterials: [],
    },
    paint: {
      targetScope: 'cell',
      colorSource: 'base_variation',
      customColors: ['#f59e0b', '#d97706', '#92400e', '#fef3c7'],
      baseColor: normalizeHexColor(activeColor),
      variationCount: 6,
      variationIntensity: 0.6,
      satMin: 30,
      satMax: 90,
      lightMin: 25,
      lightMax: 78,
      hueJitter: 18,
      varyMaterial: false,
      allowedMaterials: [],
    },
    filters: {
      selectedBlocksOnly: false,
      allowedMaterials: [],
      allowedColors: [],
      visibleFacesOnly: true,
      upwardFacesOnly: false,
      minBlockDim: null,
      maxBlockDim: null,
      ignoreLocked: true,
      ignoredGroupIds: [],
    },
    symmetry: {
      mirrorX: false,
      mirrorY: false,
      mirrorZ: false,
      center: { x: 0, y: 0, z: 0 },
    },
  };
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG (Mulberry32)
// ---------------------------------------------------------------------------

export const MIN_BRUSH_SEED = 1;
export const MAX_BRUSH_SEED = 2_147_483_647;

export function sanitizeBrushSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 133742;
  const n = Math.abs(Math.trunc(seed)) % MAX_BRUSH_SEED;
  return n < MIN_BRUSH_SEED ? 1 : n;
}

export function nextDeterministicSeed(seed: number): number {
  let x = sanitizeBrushSeed(seed) | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return sanitizeBrushSeed(x);
}

export function generateInteractiveBrushSeed(): number {
  return sanitizeBrushSeed(Math.floor(Math.random() * MAX_BRUSH_SEED));
}

export interface SeededRng {
  next: () => number;
  range: (min: number, max: number) => number;
  int: (min: number, max: number) => number;
  chance: (probability: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
}

export function createSeededRng(seed: number): SeededRng {
  let a = sanitizeBrushSeed(seed) >>> 0;
  const next = (): number => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => {
      const lo = Math.ceil(Math.min(min, max));
      const hi = Math.floor(Math.max(min, max));
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    chance: (p) => next() < Math.max(0, Math.min(1, p)),
    pick: <T>(items: readonly T[]): T =>
      items[Math.min(items.length - 1, Math.floor(next() * items.length))],
  };
}

// ---------------------------------------------------------------------------
// World vs Screen Brush Size Calculation
// ---------------------------------------------------------------------------

export interface BrushCameraMetrics {
  distance: number;
  fovDeg: number;
  isOrthographic: boolean;
  orthoHalfHeight: number;
}

export function computeEffectiveBrushRadius(
  radius: number,
  unitMode: RandomBrushSettings['unitMode'],
  camera?: BrushCameraMetrics | null,
): number {
  const clamped = Math.max(0.25, Math.min(24, Number.isFinite(radius) ? radius : 3));
  if (unitMode === 'world' || !camera) {
    return clamped;
  }
  const referenceViewportWorldSpan = 28;
  let visibleWorldHeight = referenceViewportWorldSpan;
  if (camera.isOrthographic) {
    visibleWorldHeight = Math.max(1, camera.orthoHalfHeight * 2);
  } else {
    const dist = Math.max(0.5, camera.distance);
    const halfFovRad = ((Math.max(10, Math.min(120, camera.fovDeg)) * Math.PI) / 180) * 0.5;
    visibleWorldHeight = 2 * dist * Math.tan(halfFovRad);
  }
  const scaled = clamped * (visibleWorldHeight / referenceViewportWorldSpan);
  return Math.max(0.25, Math.min(36, Math.round(scaled * 1000) / 1000));
}

// ---------------------------------------------------------------------------
// Surface Basis & Distribution Patterns
// ---------------------------------------------------------------------------

export function buildSurfaceBasis(normalInput: Vector3Tuple): {
  normal: THREE.Vector3;
  tangentU: THREE.Vector3;
  tangentV: THREE.Vector3;
} {
  const normal = new THREE.Vector3(
    normalInput.x,
    normalInput.y,
    normalInput.z,
  );
  if (normal.lengthSq() < 1e-6) {
    normal.set(0, 1, 0);
  } else {
    normal.normalize();
  }
  const upRef =
    Math.abs(normal.y) > 0.92
      ? new THREE.Vector3(0, 0, 1)
      : new THREE.Vector3(0, 1, 0);
  const tangentU = new THREE.Vector3().crossVectors(upRef, normal).normalize();
  const tangentV = new THREE.Vector3().crossVectors(normal, tangentU).normalize();
  return { normal, tangentU, tangentV };
}

export interface SampledOffset2D {
  u: number;
  v: number;
  radialFraction: number;
}

export function sampleDistribution2D(
  rng: SeededRng,
  pattern: RandomBrushDistributionPattern,
  intensity: number,
  directionalAngleDeg: number,
  clusterCenters?: Array<{ u: number; v: number }>,
): SampledOffset2D {
  const t = Math.max(0, Math.min(1, intensity));
  let angle = rng.next() * Math.PI * 2;
  let r = Math.sqrt(rng.next());

  if (pattern === 'concentrated') {
    const exp = 0.5 + t * 2.8;
    r = Math.pow(rng.next(), exp);
  } else if (pattern === 'dispersed') {
    const exp = 1 / (1.8 + t * 3.0);
    r = Math.pow(rng.next(), exp);
  } else if (pattern === 'clustered') {
    const centers =
      clusterCenters && clusterCenters.length > 0
        ? clusterCenters
        : [{ u: 0, v: 0 }];
    const anchor = rng.pick(centers);
    const spread = 0.45 - t * 0.28;
    const localR = Math.pow(rng.next(), 1.3 + t * 1.4) * spread;
    const localA = rng.next() * Math.PI * 2;
    let u = anchor.u + Math.cos(localA) * localR;
    let v = anchor.v + Math.sin(localA) * localR;
    const mag = Math.hypot(u, v);
    if (mag > 1) {
      u /= mag;
      v /= mag;
    }
    return { u, v, radialFraction: Math.min(1, Math.hypot(u, v)) };
  } else if (pattern === 'organic') {
    const theta = rng.next() * Math.PI * 2;
    const wave =
      0.5 +
      0.3 * Math.sin(theta * 3 + 0.7) +
      0.2 * Math.cos(theta * 5 - 1.1);
    const baseR = Math.sqrt(rng.next());
    r = Math.max(0, Math.min(1, baseR * (1 - t * 0.45 + t * 0.55 * wave)));
    angle = theta + t * 0.4 * Math.sin(baseR * 6);
  } else if (pattern === 'directional') {
    const dirRad = (directionalAngleDeg * Math.PI) / 180;
    const cosA = Math.cos(dirRad);
    const sinA = Math.sin(dirRad);
    const along = rng.range(-1, 1);
    const perp = rng.range(-1, 1) * (1 - t * 0.72);
    const shiftedAlong = Math.max(-1, Math.min(1, along * 0.8 + t * 0.25));
    let u = shiftedAlong * cosA - perp * sinA;
    let v = shiftedAlong * sinA + perp * cosA;
    const mag = Math.hypot(u, v);
    if (mag > 1) {
      u /= mag;
      v /= mag;
    }
    return { u, v, radialFraction: Math.min(1, Math.hypot(u, v)) };
  }

  return {
    u: Math.cos(angle) * r,
    v: Math.sin(angle) * r,
    radialFraction: r,
  };
}

export function createDistributionClusters(
  rng: SeededRng,
  intensity: number,
): Array<{ u: number; v: number }> {
  const count = intensity > 0.65 ? 3 : 4;
  const clusters: Array<{ u: number; v: number }> = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rng.range(-0.4, 0.4);
    const dist = rng.range(0.22, 0.68);
    clusters.push({
      u: Math.cos(angle) * dist,
      v: Math.sin(angle) * dist,
    });
  }
  return clusters;
}

export function generateDistributionPreviewPoints(
  settings: Pick<
    RandomBrushSettings,
    'distribution' | 'distributionIntensity' | 'directionalAngleDeg' | 'density' | 'seed'
  >,
  maxPoints = 64,
): Array<{ x: number; y: number }> {
  const rng = createSeededRng(settings.seed);
  const count = Math.max(
    6,
    Math.min(maxPoints, Math.round(10 + settings.density * (maxPoints - 10))),
  );
  const clusters =
    settings.distribution === 'clustered'
      ? createDistributionClusters(rng, settings.distributionIntensity)
      : undefined;

  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const sample = sampleDistribution2D(
      rng,
      settings.distribution,
      settings.distributionIntensity,
      settings.directionalAngleDeg,
      clusters,
    );
    out.push({ x: sample.u, y: sample.v });
  }
  return out;
}

export function scoreWeightForDistribution(
  normDist: number,
  uOffset: number,
  vOffset: number,
  pattern: RandomBrushDistributionPattern,
  intensity: number,
  directionalAngleDeg: number,
  rng: SeededRng,
): number {
  const d = Math.max(0, Math.min(1, normDist));
  const t = Math.max(0, Math.min(1, intensity));
  switch (pattern) {
    case 'concentrated':
      return Math.pow(1 - d * 0.92, 1 + t * 2.5);
    case 'dispersed':
      return 0.2 + Math.pow(d, 1 + t * 2.0) * 0.8;
    case 'clustered': {
      const wave = 0.5 + 0.5 * Math.sin(uOffset * 5.2 + vOffset * 4.1);
      return 0.25 + wave * (0.4 + t * 0.6);
    }
    case 'organic': {
      const noise =
        0.5 +
        0.28 * Math.sin(uOffset * 6.3 - vOffset * 3.7) +
        0.22 * Math.cos(vOffset * 7.1 + uOffset * 2.4);
      return Math.max(0.1, (1 - t * 0.4) + t * 0.6 * noise) * (1 - d * 0.35);
    }
    case 'directional': {
      const rad = (directionalAngleDeg * Math.PI) / 180;
      const proj = uOffset * Math.cos(rad) + vOffset * Math.sin(rad);
      const normProj = (proj + 1) * 0.5;
      return Math.max(0.08, (1 - t * 0.75) + t * 0.95 * normProj);
    }
    case 'uniform':
    default:
      return 0.85 + rng.next() * 0.15;
  }
}

// ---------------------------------------------------------------------------
// 3-Axis Independent & Combined Symmetry
// ---------------------------------------------------------------------------

export interface SymmetryAxisSign {
  sx: 1 | -1;
  sy: 1 | -1;
  sz: 1 | -1;
}

export function expandSymmetryAxes(
  symmetry: RandomBrushSymmetry,
): SymmetryAxisSign[] {
  const xs: Array<1 | -1> = symmetry.mirrorX ? [1, -1] : [1];
  const ys: Array<1 | -1> = symmetry.mirrorY ? [1, -1] : [1];
  const zs: Array<1 | -1> = symmetry.mirrorZ ? [1, -1] : [1];
  const out: SymmetryAxisSign[] = [];
  for (const sx of xs) {
    for (const sy of ys) {
      for (const sz of zs) {
        out.push({ sx, sy, sz });
      }
    }
  }
  return out;
}

export function reflectPointAcrossAxes(
  pt: Vector3Tuple,
  center: Vector3Tuple,
  sx: 1 | -1,
  sy: 1 | -1,
  sz: 1 | -1,
): Vector3Tuple {
  return {
    x: center.x + sx * (pt.x - center.x),
    y: center.y + sy * (pt.y - center.y),
    z: center.z + sz * (pt.z - center.z),
  };
}

export function mirrorFaceIdAcrossAxes(
  face: BlockFaceId,
  sx: 1 | -1,
  sy: 1 | -1,
  sz: 1 | -1,
): BlockFaceId {
  if (sx === -1) {
    if (face === 'px') return 'nx';
    if (face === 'nx') return 'px';
  }
  if (sy === -1) {
    if (face === 'py') return 'ny';
    if (face === 'ny') return 'py';
  }
  if (sz === -1) {
    if (face === 'pz') return 'nz';
    if (face === 'nz') return 'pz';
  }
  return face;
}

export function mirrorCellCoordAcrossAxes(
  sourceFace: BlockFaceId,
  col: number,
  row: number,
  cols: number,
  rows: number,
  sx: 1 | -1,
  sy: 1 | -1,
  sz: 1 | -1,
): { col: number; row: number } {
  let c = col;
  let r = row;
  if (sx === -1) {
    c = cols - 1 - c;
  }
  if (sy === -1) {
    r = rows - 1 - r;
  }
  if (sz === -1) {
    if (sourceFace === 'py' || sourceFace === 'ny') {
      r = rows - 1 - r;
    } else {
      c = cols - 1 - c;
    }
  }
  return {
    col: Math.max(0, Math.min(cols - 1, c)),
    row: Math.max(0, Math.min(rows - 1, r)),
  };
}

export function mirrorBlockAcrossAxes(
  block: VoxelBlock,
  center: Vector3Tuple,
  sx: 1 | -1,
  sy: 1 | -1,
  sz: 1 | -1,
): VoxelBlock {
  if (sx === 1 && sy === 1 && sz === 1) {
    return {
      ...block,
      ...(block.transform ? { transform: cloneBlockTransform(block.transform) } : {}),
      ...(block.faces ? { faces: cloneBlockFaces(block.faces) } : {}),
    };
  }

  const srcCenter = getBlockWorldCenter(block);
  const dstCenter = reflectPointAcrossAxes(srcCenter, center, sx, sy, sz);

  let nextFaces: Partial<Record<BlockFaceId, FaceAppearance>> | undefined = undefined;
  if (block.faces) {
    nextFaces = {};
    for (const face of BLOCK_FACE_IDS) {
      const f = block.faces[face];
      if (!f) continue;
      const targetFace = mirrorFaceIdAcrossAxes(face, sx, sy, sz);
      nextFaces[targetFace] = {
        ...f,
        ...(f.uv ? { uv: { ...f.uv } } : {}),
      };
    }
  }

  const idealOriginX = dstCenter.x - block.w / 2;
  const idealOriginY = dstCenter.y - block.h / 2;
  const idealOriginZ = dstCenter.z - block.d / 2;

  const isIntAligned =
    !hasBlockTransform(block) &&
    Math.abs(idealOriginX - Math.round(idealOriginX)) < 1e-5 &&
    Math.abs(idealOriginY - Math.round(idealOriginY)) < 1e-5 &&
    Math.abs(idealOriginZ - Math.round(idealOriginZ)) < 1e-5;

  if (isIntAligned) {
    return {
      ...block,
      id: generateBlockId(),
      x: Math.round(idealOriginX),
      y: Math.round(idealOriginY),
      z: Math.round(idealOriginZ),
      ...(nextFaces ? { faces: nextFaces } : {}),
    };
  }

  const baseX = Math.floor(idealOriginX);
  const baseY = Math.floor(idealOriginY);
  const baseZ = Math.floor(idealOriginZ);
  const srcRot = block.transform?.rotation ?? { x: 0, y: 0, z: 0 };
  const srcScale = block.transform?.scale ?? { x: 1, y: 1, z: 1 };

  const rotFlipX = sy * sz < 0 ? -1 : 1;
  const rotFlipY = sx * sz < 0 ? -1 : 1;
  const rotFlipZ = sx * sy < 0 ? -1 : 1;

  const normTransform: BlockTransform | undefined = normalizeBlockTransform({
    position: {
      x: idealOriginX - baseX,
      y: idealOriginY - baseY,
      z: idealOriginZ - baseZ,
    },
    rotation: {
      x: srcRot.x * rotFlipX,
      y: srcRot.y * rotFlipY,
      z: srcRot.z * rotFlipZ,
    },
    scale: { ...srcScale },
  });

  const out: VoxelBlock = {
    ...block,
    id: generateBlockId(),
    x: baseX,
    y: baseY,
    z: baseZ,
    ...(normTransform ? { transform: normTransform } : {}),
    ...(nextFaces ? { faces: nextFaces } : {}),
  };
  if (!normTransform) delete out.transform;
  return out;
}

export function findSymmetryBlockAtAxes(
  map: BlockMap,
  source: VoxelBlock,
  center: Vector3Tuple,
  sx: 1 | -1,
  sy: 1 | -1,
  sz: 1 | -1,
): VoxelBlock | null {
  if (sx === 1 && sy === 1 && sz === 1) return source;
  const srcCenter = getBlockWorldCenter(source);
  const expectedCenter = reflectPointAcrossAxes(srcCenter, center, sx, sy, sz);

  let best: VoxelBlock | null = null;
  let bestDist = 0.22;
  for (const cand of map.values()) {
    if (cand.id === source.id) continue;
    if (cand.w !== source.w || cand.h !== source.h || cand.d !== source.d) continue;
    const cCenter = getBlockWorldCenter(cand);
    const dist = Math.hypot(
      cCenter.x - expectedCenter.x,
      cCenter.y - expectedCenter.y,
      cCenter.z - expectedCenter.z,
    );
    if (dist <= bestDist) {
      bestDist = dist;
      best = cand;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Occupancy & Visibility Helpers
// ---------------------------------------------------------------------------

export function buildGridOccupancySet(map: BlockMap): Set<string> {
  const occupied = new Set<string>();
  for (const blk of map.values()) {
    if (hasBlockTransform(blk)) continue;
    for (let ix = 0; ix < blk.w; ix++) {
      for (let iy = 0; iy < blk.h; iy++) {
        for (let iz = 0; iz < blk.d; iz++) {
          occupied.add(`${blk.x + ix},${blk.y + iy},${blk.z + iz}`);
        }
      }
    }
  }
  return occupied;
}

export function isBlockFaceVisible(
  block: VoxelBlock,
  face: BlockFaceId,
  occupancySet: Set<string>,
): boolean {
  if (hasBlockTransform(block)) {
    return true;
  }
  const n = blockFaceIdToNormal(face);
  if (n.x !== 0) {
    const checkX = n.x > 0 ? block.x + block.w : block.x - 1;
    for (let iy = 0; iy < block.h; iy++) {
      for (let iz = 0; iz < block.d; iz++) {
        if (!occupancySet.has(`${checkX},${block.y + iy},${block.z + iz}`)) {
          return true;
        }
      }
    }
    return false;
  }
  if (n.y !== 0) {
    const checkY = n.y > 0 ? block.y + block.h : block.y - 1;
    for (let ix = 0; ix < block.w; ix++) {
      for (let iz = 0; iz < block.d; iz++) {
        if (!occupancySet.has(`${block.x + ix},${checkY},${block.z + iz}`)) {
          return true;
        }
      }
    }
    return false;
  }
  const checkZ = n.z > 0 ? block.z + block.d : block.z - 1;
  for (let ix = 0; ix < block.w; ix++) {
    for (let iy = 0; iy < block.h; iy++) {
      if (!occupancySet.has(`${block.x + ix},${block.y + iy},${checkZ}`)) {
        return true;
      }
    }
  }
  return false;
}

export function getWorldNormalForBlockFace(
  block: Pick<VoxelBlock, 'transform'>,
  face: BlockFaceId,
): Vector3Tuple {
  const local = blockFaceIdToNormal(face);
  if (!hasBlockTransform(block)) return local;
  const quat = getBlockQuaternion(block);
  const v = new THREE.Vector3(local.x, local.y, local.z)
    .applyQuaternion(quat)
    .normalize();
  return { x: v.x, y: v.y, z: v.z };
}

export function getFaceWorldCenterAndSize(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'transform'>,
  face: BlockFaceId,
): { center: Vector3Tuple; size: { u: number; v: number }; normal: Vector3Tuple } {
  const basis = getFaceCanonicalBasis(face);
  const { uSpan, vSpan, nSpan } = getFaceSpans(block, face);
  const blkCenter = getBlockWorldCenter(block);
  const quat = getBlockQuaternion(block);
  const scl = getBlockScaleVector(block);

  const localPos = new THREE.Vector3(
    basis.normal.x * (nSpan / 2) * scl.x,
    basis.normal.y * (nSpan / 2) * scl.y,
    basis.normal.z * (nSpan / 2) * scl.z,
  ).applyQuaternion(quat);

  const worldNormal = new THREE.Vector3(
    basis.normal.x,
    basis.normal.y,
    basis.normal.z,
  )
    .applyQuaternion(quat)
    .normalize();

  const uScale =
    Math.abs(basis.uAxis.x) * scl.x +
    Math.abs(basis.uAxis.y) * scl.y +
    Math.abs(basis.uAxis.z) * scl.z;
  const vScale =
    Math.abs(basis.vAxis.x) * scl.x +
    Math.abs(basis.vAxis.y) * scl.y +
    Math.abs(basis.vAxis.z) * scl.z;

  return {
    center: {
      x: blkCenter.x + localPos.x,
      y: blkCenter.y + localPos.y,
      z: blkCenter.z + localPos.z,
    },
    size: {
      u: uSpan * uScale,
      v: vSpan * vScale,
    },
    normal: { x: worldNormal.x, y: worldNormal.y, z: worldNormal.z },
  };
}

// ---------------------------------------------------------------------------
// Combinable Filters
// ---------------------------------------------------------------------------

export interface RandomBrushExecutionContext {
  map: BlockMap;
  hit: RandomBrushHitContext;
  settings: RandomBrushSettings;
  materials: MfsMaterial[];
  colorStudio: ColorStudioState;
  activeColor: string;
  activeMaterialId: string;
  selectedIds: string[];
  favoriteBlocks: FavoriteBrushBlockTemplate[];
  activeGroupId?: string;
  activeLayerId?: string;
  activeJointComponentId?: string | null;
  lockedGroups?: Set<string>;
  lockedLayers?: Set<string>;
  hiddenGroups?: Set<string>;
  hiddenLayers?: Set<string>;
  defaultCellCols?: number;
  defaultCellRows?: number;
  excludeBlockIds?: Set<string>;
  excludeTargetKeys?: Set<string>;
  /** Optional explicit seed override (e.g. Repeat Last) */
  seedOverride?: number;
}

export function isBlockLockedOrIgnored(
  block: VoxelBlock,
  filters: RandomBrushFilters,
  lockedGroups?: Set<string>,
  lockedLayers?: Set<string>,
): boolean {
  if (block.groupId && filters.ignoredGroupIds.includes(block.groupId)) {
    return true;
  }
  if (filters.ignoreLocked) {
    if (block.groupId && lockedGroups?.has(block.groupId)) return true;
    if (block.layerId && lockedLayers?.has(block.layerId)) return true;
  }
  return false;
}

export function isBlockHidden(
  block: VoxelBlock,
  hiddenGroups?: Set<string>,
  hiddenLayers?: Set<string>,
): boolean {
  if (block.groupId && hiddenGroups?.has(block.groupId)) return true;
  if (block.layerId && hiddenLayers?.has(block.layerId)) return true;
  return false;
}

export function passesBlockFilters(
  block: VoxelBlock,
  filters: RandomBrushFilters,
  selectedSet: Set<string>,
  lockedGroups?: Set<string>,
  lockedLayers?: Set<string>,
  hiddenGroups?: Set<string>,
  hiddenLayers?: Set<string>,
): boolean {
  if (isBlockHidden(block, hiddenGroups, hiddenLayers)) return false;
  if (isBlockLockedOrIgnored(block, filters, lockedGroups, lockedLayers)) return false;
  if (filters.selectedBlocksOnly && !selectedSet.has(block.id)) return false;

  if (
    filters.allowedMaterials.length > 0 &&
    !filters.allowedMaterials.includes(block.materialId)
  ) {
    return false;
  }
  if (filters.allowedColors.length > 0) {
    const blkColor = normalizeHexColor(block.color).toLowerCase();
    const matchesBlock = filters.allowedColors.some(
      (c) => normalizeHexColor(c).toLowerCase() === blkColor,
    );
    const matchesAnyFace =
      block.faces &&
      Object.values(block.faces).some(
        (f) =>
          f?.color &&
          filters.allowedColors.some(
            (c) => normalizeHexColor(c).toLowerCase() === normalizeHexColor(f.color!).toLowerCase(),
          ),
      );
    if (!matchesBlock && !matchesAnyFace) return false;
  }

  const effW = block.w * (block.transform?.scale.x ?? 1);
  const effH = block.h * (block.transform?.scale.y ?? 1);
  const effD = block.d * (block.transform?.scale.z ?? 1);
  const minD = Math.min(effW, effH, effD);
  const maxD = Math.max(effW, effH, effD);

  if (filters.minBlockDim !== null && maxD < filters.minBlockDim) return false;
  if (filters.maxBlockDim !== null && minD > filters.maxBlockDim) return false;

  return true;
}

function pointToBlockAABBDisSq(
  pt: Vector3Tuple,
  block: VoxelBlock,
): number {
  const aabb = getBlockWorldAABB(block);
  const dx = pt.x < aabb.min.x ? aabb.min.x - pt.x : pt.x > aabb.max.x ? pt.x - aabb.max.x : 0;
  const dy = pt.y < aabb.min.y ? aabb.min.y - pt.y : pt.y > aabb.max.y ? pt.y - aabb.max.y : 0;
  const dz = pt.z < aabb.min.z ? aabb.min.z - pt.z : pt.z > aabb.max.z ? pt.z - aabb.max.z : 0;
  return dx * dx + dy * dy + dz * dz;
}

function blockOverlapsAny(
  candidate: VoxelBlock,
  existingList: Iterable<VoxelBlock>,
  minSpacing = 0,
): boolean {
  const candAABB = getBlockWorldAABB(candidate);
  const pad = Math.max(0, minSpacing);
  for (const other of existingList) {
    if (!hasBlockTransform(candidate) && !hasBlockTransform(other) && pad === 0) {
      if (blocksOverlap(candidate, other)) return true;
    } else {
      const otherAABB = getBlockWorldAABB(other);
      const overlapX =
        candAABB.min.x - pad < otherAABB.max.x - 1e-4 &&
        candAABB.max.x + pad > otherAABB.min.x + 1e-4;
      const overlapY =
        candAABB.min.y - pad < otherAABB.max.y - 1e-4 &&
        candAABB.max.y + pad > otherAABB.min.y + 1e-4;
      const overlapZ =
        candAABB.min.z - pad < otherAABB.max.z - 1e-4 &&
        candAABB.max.z + pad > otherAABB.min.z + 1e-4;
      if (overlapX && overlapY && overlapZ) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Color & Material Pools (Operation C)
// ---------------------------------------------------------------------------

export function generateBaseColorVariations(
  baseHex: string,
  count: number,
  intensity: number,
  satMin: number,
  satMax: number,
  lightMin: number,
  lightMax: number,
  hueJitter: number,
  rng: SeededRng,
): string[] {
  const hsl = hexToHsl(normalizeHexColor(baseHex));
  const safeCount = Math.max(2, Math.min(24, Math.round(count)));
  const sLo = Math.max(0, Math.min(100, Math.min(satMin, satMax)));
  const sHi = Math.max(0, Math.min(100, Math.max(satMin, satMax)));
  const lLo = Math.max(0, Math.min(100, Math.min(lightMin, lightMax)));
  const lHi = Math.max(0, Math.min(100, Math.max(lightMin, lightMax)));
  const t = Math.max(0, Math.min(1, intensity));
  const hJit = Math.max(0, Math.min(180, hueJitter)) * t;

  const out: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const frac = safeCount === 1 ? 0.5 : i / (safeCount - 1);
    const targetL =
      hsl.l * (1 - t) + (lLo + (lHi - lLo) * frac + rng.range(-5, 5) * t) * t;
    const targetS =
      hsl.s * (1 - t) + rng.range(sLo, sHi) * t;
    const targetH = (hsl.h + rng.range(-hJit, hJit) + 360) % 360;
    out.push(
      hslToHex({
        h: targetH,
        s: Math.max(sLo, Math.min(sHi, targetS)),
        l: Math.max(lLo, Math.min(lHi, targetL)),
      }),
    );
  }
  return out;
}

export function resolvePaintColorPool(
  settings: RandomBrushSettings,
  colorStudio: ColorStudioState,
  activeColor: string,
  rng: SeededRng,
): string[] {
  const paint = settings.paint;
  if (paint.colorSource === 'palette') {
    const activePal =
      colorStudio.palettes.find((p) => p.id === colorStudio.activePaletteId) ??
      colorStudio.palettes[0];
    if (activePal && activePal.colors.length > 0) {
      return activePal.colors.map((c) => normalizeHexColor(c));
    }
  } else if (paint.colorSource === 'favorites') {
    const activeFavSet =
      colorStudio.favoriteSets.find((s) => s.id === colorStudio.activeFavoriteSetId) ??
      colorStudio.favoriteSets[0];
    const favs = activeFavSet?.colors?.length
      ? activeFavSet.colors
      : colorStudio.favoriteSets.flatMap((s) => s.colors);
    if (favs.length > 0) {
      return favs.map((c) => normalizeHexColor(c));
    }
  } else if (paint.colorSource === 'custom_list') {
    if (paint.customColors.length > 0) {
      return paint.customColors.map((c) => normalizeHexColor(c));
    }
  } else if (paint.colorSource === 'base_variation') {
    const base = paint.baseColor || activeColor;
    return generateBaseColorVariations(
      base,
      paint.variationCount,
      paint.variationIntensity,
      paint.satMin,
      paint.satMax,
      paint.lightMin,
      paint.lightMax,
      paint.hueJitter,
      rng,
    );
  } else if (paint.colorSource === 'material_set') {
    return [normalizeHexColor(activeColor)];
  }
  return [normalizeHexColor(activeColor)];
}

export function resolvePaintMaterialPool(
  settings: RandomBrushSettings,
  materials: MfsMaterial[],
  activeMaterialId: string,
): string[] {
  const validIds = new Set(materials.map((m) => m.id));
  const selectedMats = settings.paint.allowedMaterials.filter((id) =>
    validIds.has(id),
  );
  if (
    (settings.paint.varyMaterial || settings.paint.colorSource === 'material_set') &&
    selectedMats.length > 0
  ) {
    return selectedMats;
  }
  if (
    settings.paint.varyMaterial ||
    settings.paint.colorSource === 'material_set'
  ) {
    return materials.length > 0
      ? materials.map((m) => m.id)
      : [DEFAULT_MATERIAL_ID];
  }
  return [activeMaterialId || DEFAULT_MATERIAL_ID];
}

// ---------------------------------------------------------------------------
// Operation Handler Registry (Extensible Architecture)
// ---------------------------------------------------------------------------

export interface RandomBrushOperationHandler {
  id: RandomBrushOperationId;
  label: string;
  description: string;
  plan: (ctx: RandomBrushExecutionContext, rng: SeededRng, effectiveRadius: number, seedUsed: number) => RandomBrushPlan;
}

const OPERATION_REGISTRY = new Map<string, RandomBrushOperationHandler>();

export function registerRandomBrushOperation(
  handler: RandomBrushOperationHandler,
): void {
  OPERATION_REGISTRY.set(handler.id, handler);
}

export function getRandomBrushOperation(
  id: RandomBrushOperationId,
): RandomBrushOperationHandler | undefined {
  return OPERATION_REGISTRY.get(id);
}

export function listRandomBrushOperations(): RandomBrushOperationHandler[] {
  return Array.from(OPERATION_REGISTRY.values());
}

function emptyPlan(
  ctx: RandomBrushExecutionContext,
  effectiveRadius: number,
  seedUsed: number,
): RandomBrushPlan {
  return {
    operation: ctx.settings.operation,
    seedUsed,
    effectiveRadius,
    anchorPoint: { ...ctx.hit.worldPoint },
    anchorNormal: { ...ctx.hit.faceNormal },
    addBlocks: [],
    removeBlockIds: [],
    paintBlocks: [],
    paintFaces: [],
    paintCells: [],
    touchedTargetKeys: [],
  };
}

// ---------------------------------------------------------------------------
// Operation A: Colocar Blocos ('place')
// ---------------------------------------------------------------------------

function planPlaceBlocks(
  ctx: RandomBrushExecutionContext,
  rng: SeededRng,
  effectiveRadius: number,
  seedUsed: number,
): RandomBrushPlan {
  const plan = emptyPlan(ctx, effectiveRadius, seedUsed);
  const { settings, map, hit, favoriteBlocks, selectedIds } = ctx;
  const p = settings.place;

  const minCount = Math.max(1, Math.min(48, Math.round(p.minCount)));
  const maxCount = Math.max(minCount, Math.min(64, Math.round(p.maxCount)));
  const scaleFactor = Math.max(0.15, Math.min(1, settings.intensity * 0.6 + settings.density * 0.4));
  const rawTarget = rng.int(minCount, maxCount);
  const attemptBudget = Math.max(
    minCount,
    Math.min(64, Math.round(rawTarget * scaleFactor) + 2),
  );

  const selectedTemplate =
    selectedIds.length > 0 ? map.get(selectedIds[0]) ?? null : null;
  const basis = buildSurfaceBasis(hit.faceNormal);
  const clusters =
    settings.distribution === 'clustered'
      ? createDistributionClusters(rng, settings.distributionIntensity)
      : undefined;
  const symAxes = expandSymmetryAxes(settings.symmetry);

  const minW = Math.max(1, Math.min(MAX_BLOCK_DIM, Math.round(Math.min(p.minW, p.maxW))));
  const maxW = Math.max(minW, Math.min(MAX_BLOCK_DIM, Math.round(Math.max(p.minW, p.maxW))));
  const minH = Math.max(1, Math.min(MAX_BLOCK_DIM, Math.round(Math.min(p.minH, p.maxH))));
  const maxH = Math.max(minH, Math.min(MAX_BLOCK_DIM, Math.round(Math.max(p.minH, p.maxH))));
  const minD = Math.max(1, Math.min(MAX_BLOCK_DIM, Math.round(Math.min(p.minD, p.maxD))));
  const maxD = Math.max(minD, Math.min(MAX_BLOCK_DIM, Math.round(Math.max(p.minD, p.maxD))));

  const allExistingBlocks = Array.from(map.values());
  let placedPrimaryCount = 0;

  for (let i = 0; i < attemptBudget * 3 && placedPrimaryCount < rawTarget; i++) {
    if (!rng.chance(p.placementProbability)) continue;

    // Resolve block template dimensions, color, material
    let w = 1;
    let h = 1;
    let d = 1;
    let color = normalizeHexColor(ctx.activeColor);
    let materialId = ctx.activeMaterialId || DEFAULT_MATERIAL_ID;
    let templateFaces: Partial<Record<BlockFaceId, FaceAppearance>> | undefined = undefined;

    if (p.sourceMode === 'selected_block' && selectedTemplate) {
      w = selectedTemplate.w;
      h = selectedTemplate.h;
      d = selectedTemplate.d;
      color = selectedTemplate.color;
      materialId = selectedTemplate.materialId;
      templateFaces = cloneBlockFaces(selectedTemplate.faces);
    } else if (p.sourceMode === 'favorite_blocks' && favoriteBlocks.length > 0) {
      const tpl = rng.pick(favoriteBlocks);
      w = Math.max(1, Math.min(MAX_BLOCK_DIM, Math.round(tpl.w)));
      h = Math.max(1, Math.min(MAX_BLOCK_DIM, Math.round(tpl.h)));
      d = Math.max(1, Math.min(MAX_BLOCK_DIM, Math.round(tpl.d)));
      color = normalizeHexColor(tpl.color);
      materialId = tpl.materialId || DEFAULT_MATERIAL_ID;
    } else {
      w = rng.int(minW, maxW);
      h = rng.int(minH, maxH);
      d = rng.int(minD, maxD);
    }

    const offset2D = sampleDistribution2D(
      rng,
      settings.distribution,
      settings.distributionIntensity,
      settings.directionalAngleDeg,
      clusters,
    );

    const worldPos = new THREE.Vector3(
      hit.worldPoint.x,
      hit.worldPoint.y,
      hit.worldPoint.z,
    )
      .addScaledVector(basis.tangentU, offset2D.u * effectiveRadius)
      .addScaledVector(basis.tangentV, offset2D.v * effectiveRadius);

    // Along face normal: sit flush on surface in surfaceMode, or fill 3D volume in volumetric mode
    const normalExtent =
      Math.abs(basis.normal.x) * w +
      Math.abs(basis.normal.y) * h +
      Math.abs(basis.normal.z) * d;
    if (settings.surfaceMode === 'volumetric') {
      const normalShift = rng.range(-0.5, 1.0) * effectiveRadius * 0.65;
      worldPos.addScaledVector(basis.normal, normalShift);
    } else {
      worldPos.addScaledVector(basis.normal, normalExtent * 0.5);
    }

    let candidate: VoxelBlock;
    if (p.randomRotation) {
      const maxDeg = Math.max(0, Math.min(180, p.maxRotationDeg)) * settings.intensity;
      const rx = Math.round(rng.range(-maxDeg, maxDeg) * 10) / 10;
      const ry = Math.round(rng.range(-maxDeg, maxDeg) * 10) / 10;
      const rz = Math.round(rng.range(-maxDeg, maxDeg) * 10) / 10;
      const originX = worldPos.x - w / 2;
      const originY = Math.max(WORKSPACE_MIN_Y, worldPos.y - h / 2);
      const originZ = worldPos.z - d / 2;
      const bx = Math.floor(originX);
      const by = Math.floor(originY);
      const bz = Math.floor(originZ);
      const transform = normalizeBlockTransform({
        position: {
          x: originX - bx,
          y: originY - by,
          z: originZ - bz,
        },
        rotation: { x: rx, y: ry, z: rz },
        scale: { x: 1, y: 1, z: 1 },
      });
      candidate = {
        id: generateBlockId(),
        x: bx,
        y: by,
        z: bz,
        w,
        h,
        d,
        color,
        materialId,
        ...(ctx.activeGroupId ? { groupId: ctx.activeGroupId } : {}),
        ...(ctx.activeLayerId ? { layerId: ctx.activeLayerId } : {}),
        ...(ctx.activeJointComponentId !== undefined
          ? { jointComponentId: ctx.activeJointComponentId }
          : {}),
        ...(templateFaces ? { faces: templateFaces } : {}),
        ...(transform ? { transform } : {}),
      };
    } else {
      const gx = Math.max(
        WORKSPACE_MIN_X,
        Math.min(WORKSPACE_MAX_X - w, Math.round(worldPos.x - w / 2)),
      );
      const gy = Math.max(
        hit.isGround ? 0 : WORKSPACE_MIN_Y,
        Math.min(WORKSPACE_MAX_Y - h, Math.round(worldPos.y - h / 2)),
      );
      const gz = Math.max(
        WORKSPACE_MIN_Z,
        Math.min(WORKSPACE_MAX_Z - d, Math.round(worldPos.z - d / 2)),
      );
      candidate = {
        id: generateBlockId(),
        x: gx,
        y: gy,
        z: gz,
        w,
        h,
        d,
        color,
        materialId,
        ...(ctx.activeGroupId ? { groupId: ctx.activeGroupId } : {}),
        ...(ctx.activeLayerId ? { layerId: ctx.activeLayerId } : {}),
        ...(ctx.activeJointComponentId !== undefined
          ? { jointComponentId: ctx.activeJointComponentId }
          : {}),
        ...(templateFaces ? { faces: templateFaces } : {}),
      };
    }

    const inBounds = hasBlockTransform(candidate)
      ? isFreeTransformedBlockWithinBounds(candidate)
      : isBlockWithinBounds(candidate);
    if (!inBounds) continue;

    if (!p.allowOverlap) {
      if (
        blockOverlapsAny(candidate, allExistingBlocks, p.minSpacing) ||
        blockOverlapsAny(candidate, plan.addBlocks, p.minSpacing)
      ) {
        continue;
      }
    } else if (p.minSpacing > 0 && blockOverlapsAny(candidate, plan.addBlocks, p.minSpacing)) {
      continue;
    }

    plan.addBlocks.push(candidate);
    placedPrimaryCount++;
    const cCenter = getBlockWorldCenter(candidate);
    plan.touchedTargetKeys.push(
      `place:${Math.round(cCenter.x * 2)}:${Math.round(cCenter.y * 2)}:${Math.round(cCenter.z * 2)}`,
    );

    // Mirror across active symmetry axes
    for (let sIdx = 1; sIdx < symAxes.length; sIdx++) {
      const { sx, sy, sz } = symAxes[sIdx];
      const mirrored = mirrorBlockAcrossAxes(
        candidate,
        settings.symmetry.center,
        sx,
        sy,
        sz,
      );
      const mBounds = hasBlockTransform(mirrored)
        ? isFreeTransformedBlockWithinBounds(mirrored)
        : isBlockWithinBounds(mirrored);
      if (!mBounds) continue;
      if (
        !p.allowOverlap &&
        (blockOverlapsAny(mirrored, allExistingBlocks, 0) ||
          blockOverlapsAny(mirrored, plan.addBlocks, 0))
      ) {
        continue;
      }
      // Avoid adding duplicate identical block right on symmetry plane
      if (blockOverlapsAny(mirrored, [candidate], 0)) continue;
      plan.addBlocks.push(mirrored);
    }
  }

  return plan;
}

// ---------------------------------------------------------------------------
// Operation B: Remover Blocos ('remove')
// ---------------------------------------------------------------------------

function planRemoveBlocks(
  ctx: RandomBrushExecutionContext,
  rng: SeededRng,
  effectiveRadius: number,
  seedUsed: number,
): RandomBrushPlan {
  const plan = emptyPlan(ctx, effectiveRadius, seedUsed);
  const { settings, map, hit } = ctx;
  const r = settings.remove;
  const selectedSet = new Set(ctx.selectedIds);
  const occupancy = buildGridOccupancySet(map);
  const basis = buildSurfaceBasis(hit.faceNormal);
  const rSq = effectiveRadius * effectiveRadius;

  interface CandidateEntry {
    block: VoxelBlock;
    weight: number;
    dist: number;
  }

  const candidates: CandidateEntry[] = [];
  let minVol = Infinity;
  let maxVol = 0;

  for (const blk of map.values()) {
    if (ctx.excludeBlockIds?.has(blk.id)) continue;
    if (r.preserveMaterials.includes(blk.materialId)) continue;
    if (
      !passesBlockFilters(
        blk,
        settings.filters,
        selectedSet,
        ctx.lockedGroups,
        ctx.lockedLayers,
        ctx.hiddenGroups,
        ctx.hiddenLayers,
      )
    ) {
      continue;
    }

    const dSq = pointToBlockAABBDisSq(hit.worldPoint, blk);
    const blkCenter = getBlockWorldCenter(blk);
    const centerDist = Math.hypot(
      blkCenter.x - hit.worldPoint.x,
      blkCenter.y - hit.worldPoint.y,
      blkCenter.z - hit.worldPoint.z,
    );
    const maxAllowed =
      r.depthMode === 'volumetric'
        ? Math.max(effectiveRadius, r.maxDepth)
        : effectiveRadius;
    if (dSq > maxAllowed * maxAllowed && centerDist > maxAllowed + 0.5) continue;

    if (r.depthMode === 'surface') {
      const hasExposedFace = BLOCK_FACE_IDS.some((face) => {
        if (!isBlockFaceVisible(blk, face, occupancy)) return false;
        if (settings.filters.upwardFacesOnly) {
          const wn = getWorldNormalForBlockFace(blk, face);
          if (wn.y <= 0.5) return false;
        }
        return true;
      });
      if (!hasExposedFace) continue;
      if (dSq > rSq + 0.25) continue;
    } else {
      // Volumetric interior depth check along inward normal
      const delta = new THREE.Vector3(
        blkCenter.x - hit.worldPoint.x,
        blkCenter.y - hit.worldPoint.y,
        blkCenter.z - hit.worldPoint.z,
      );
      const inwardDepth = Math.max(0, -delta.dot(basis.normal));
      if (inwardDepth > Math.max(0.5, r.maxDepth)) continue;
      if (dSq > rSq + r.maxDepth * r.maxDepth * 0.25) continue;
    }

    const vol = blk.w * blk.h * blk.d;
    if (vol < minVol) minVol = vol;
    if (vol > maxVol) maxVol = vol;
    candidates.push({ block: blk, weight: 1, dist: Math.sqrt(dSq) });
  }

  if (candidates.length === 0) return plan;

  for (const entry of candidates) {
    const vol = entry.block.w * entry.block.h * entry.block.d;
    const volRange = Math.max(1, maxVol - minVol);
    let sizeW = 1;
    if (r.sizePreference === 'smaller') {
      sizeW = 0.25 + 1.5 * (1 - (vol - minVol) / volRange);
    } else if (r.sizePreference === 'larger') {
      sizeW = 0.25 + 1.5 * ((vol - minVol) / volRange);
    }

    const blkCenter = getBlockWorldCenter(entry.block);
    const rel = new THREE.Vector3(
      blkCenter.x - hit.worldPoint.x,
      blkCenter.y - hit.worldPoint.y,
      blkCenter.z - hit.worldPoint.z,
    );
    const uOff = rel.dot(basis.tangentU) / Math.max(0.5, effectiveRadius);
    const vOff = rel.dot(basis.tangentV) / Math.max(0.5, effectiveRadius);
    const distW = scoreWeightForDistribution(
      entry.dist / Math.max(0.5, effectiveRadius),
      uOff,
      vOff,
      settings.distribution,
      settings.distributionIntensity,
      settings.directionalAngleDeg,
      rng,
    );
    entry.weight = sizeW * distW * (0.4 + rng.next() * 0.6);
  }

  candidates.sort((a, b) => b.weight - a.weight);

  const minCount = Math.max(1, Math.min(64, Math.round(r.minCount)));
  const maxCount = Math.max(minCount, Math.min(128, Math.round(r.maxCount)));
  const scaledBudget = Math.max(
    minCount,
    Math.round(rng.int(minCount, maxCount) * Math.max(0.2, settings.intensity * 0.7 + settings.density * 0.3)),
  );

  const symAxes = expandSymmetryAxes(settings.symmetry);
  const removeSet = new Set<string>();

  for (const entry of candidates) {
    if (removeSet.size >= scaledBudget) break;
    const effProb = Math.max(
      0.02,
      Math.min(1, r.removalProbability * (0.35 + settings.intensity * 0.65)),
    );
    if (!rng.chance(effProb)) continue;

    removeSet.add(entry.block.id);
    plan.touchedTargetKeys.push(`remove:${entry.block.id}`);

    for (let sIdx = 1; sIdx < symAxes.length; sIdx++) {
      const { sx, sy, sz } = symAxes[sIdx];
      const counter = findSymmetryBlockAtAxes(
        map,
        entry.block,
        settings.symmetry.center,
        sx,
        sy,
        sz,
      );
      if (
        counter &&
        !removeSet.has(counter.id) &&
        !r.preserveMaterials.includes(counter.materialId) &&
        !isBlockLockedOrIgnored(
          counter,
          settings.filters,
          ctx.lockedGroups,
          ctx.lockedLayers,
        )
      ) {
        removeSet.add(counter.id);
      }
    }
  }

  plan.removeBlockIds = Array.from(removeSet);
  return plan;
}

// ---------------------------------------------------------------------------
// Operation C: Pintar Aleatoriamente ('paint')
// ---------------------------------------------------------------------------

function planPaintRandomly(
  ctx: RandomBrushExecutionContext,
  rng: SeededRng,
  effectiveRadius: number,
  seedUsed: number,
): RandomBrushPlan {
  const plan = emptyPlan(ctx, effectiveRadius, seedUsed);
  const { settings, map, hit } = ctx;
  const paint = settings.paint;
  const selectedSet = new Set(ctx.selectedIds);
  const colorPool = resolvePaintColorPool(
    settings,
    ctx.colorStudio,
    ctx.activeColor,
    rng,
  );
  const materialPool = resolvePaintMaterialPool(
    settings,
    ctx.materials,
    ctx.activeMaterialId,
  );
  const basis = buildSurfaceBasis(hit.faceNormal);
  const symAxes = expandSymmetryAxes(settings.symmetry);
  const occupancy = buildGridOccupancySet(map);
  const rSq = effectiveRadius * effectiveRadius;
  const defaultCols = clampCellResolution(ctx.defaultCellCols ?? DEFAULT_CELL_GRID_RES);
  const defaultRows = clampCellResolution(ctx.defaultCellRows ?? DEFAULT_CELL_GRID_RES);

  const pickColor = () => rng.pick(colorPool);
  const pickMaterial = () => rng.pick(materialPool);

  // Scope 1: Block-level random painting
  if (paint.targetScope === 'block') {
    const addedBlocks = new Set<string>();
    for (const blk of map.values()) {
      if (ctx.excludeBlockIds?.has(blk.id)) continue;
      if (
        !passesBlockFilters(
          blk,
          settings.filters,
          selectedSet,
          ctx.lockedGroups,
          ctx.lockedLayers,
          ctx.hiddenGroups,
          ctx.hiddenLayers,
        )
      ) {
        continue;
      }
      const dSq = pointToBlockAABBDisSq(hit.worldPoint, blk);
      if (dSq > rSq + 0.15) continue;

      const blkCenter = getBlockWorldCenter(blk);
      const rel = new THREE.Vector3(
        blkCenter.x - hit.worldPoint.x,
        blkCenter.y - hit.worldPoint.y,
        blkCenter.z - hit.worldPoint.z,
      );
      const weight = scoreWeightForDistribution(
        Math.sqrt(dSq) / Math.max(0.5, effectiveRadius),
        rel.dot(basis.tangentU) / Math.max(0.5, effectiveRadius),
        rel.dot(basis.tangentV) / Math.max(0.5, effectiveRadius),
        settings.distribution,
        settings.distributionIntensity,
        settings.directionalAngleDeg,
        rng,
      );
      const prob = Math.max(
        0.08,
        Math.min(1, settings.density * settings.intensity * weight * 1.35),
      );
      if (!rng.chance(prob)) continue;

      const chosenColor = pickColor();
      const chosenMat = pickMaterial();
      const assignBlock = (b: VoxelBlock) => {
        if (addedBlocks.has(b.id)) return;
        addedBlocks.add(b.id);
        plan.paintBlocks.push({
          blockId: b.id,
          color: chosenColor,
          materialId: chosenMat,
        });
        plan.touchedTargetKeys.push(`paint_blk:${b.id}`);
      };

      assignBlock(blk);
      for (let sIdx = 1; sIdx < symAxes.length; sIdx++) {
        const { sx, sy, sz } = symAxes[sIdx];
        const counter = findSymmetryBlockAtAxes(
          map,
          blk,
          settings.symmetry.center,
          sx,
          sy,
          sz,
        );
        if (
          counter &&
          !isBlockLockedOrIgnored(
            counter,
            settings.filters,
            ctx.lockedGroups,
            ctx.lockedLayers,
          )
        ) {
          assignBlock(counter);
        }
      }
    }
    return plan;
  }

  // Scope 2: Per-face random painting
  if (paint.targetScope === 'face') {
    const seenFaces = new Set<string>();
    const enqueueFace = (
      b: VoxelBlock,
      face: BlockFaceId,
      color: string,
      materialId: string,
    ) => {
      const key = `paint_face:${b.id}:${face}`;
      if (seenFaces.has(key) || ctx.excludeTargetKeys?.has(key)) return;
      seenFaces.add(key);
      const meta = getFaceWorldCenterAndSize(b, face);
      plan.paintFaces.push({
        blockId: b.id,
        face,
        color,
        materialId,
        worldCenter: meta.center,
        normal: meta.normal,
        size: meta.size,
      });
      plan.touchedTargetKeys.push(key);
    };

    for (const blk of map.values()) {
      if (
        !passesBlockFilters(
          blk,
          settings.filters,
          selectedSet,
          ctx.lockedGroups,
          ctx.lockedLayers,
          ctx.hiddenGroups,
          ctx.hiddenLayers,
        )
      ) {
        continue;
      }
      const dSq = pointToBlockAABBDisSq(hit.worldPoint, blk);
      if (dSq > rSq + 0.5) continue;

      for (const face of BLOCK_FACE_IDS) {
        const faceKey = `paint_face:${blk.id}:${face}`;
        if (seenFaces.has(faceKey) || ctx.excludeTargetKeys?.has(faceKey)) continue;
        if (settings.filters.visibleFacesOnly && !isBlockFaceVisible(blk, face, occupancy)) {
          continue;
        }
        const meta = getFaceWorldCenterAndSize(blk, face);
        if (settings.filters.upwardFacesOnly && meta.normal.y <= 0.5) continue;

        const faceHalfSpan = Math.max(meta.size.u, meta.size.v) * 0.5;
        const centerDist = Math.hypot(
          meta.center.x - hit.worldPoint.x,
          meta.center.y - hit.worldPoint.y,
          meta.center.z - hit.worldPoint.z,
        );
        if (centerDist > effectiveRadius + faceHalfSpan) continue;

        const rel = new THREE.Vector3(
          meta.center.x - hit.worldPoint.x,
          meta.center.y - hit.worldPoint.y,
          meta.center.z - hit.worldPoint.z,
        );
        const weight = scoreWeightForDistribution(
          Math.min(1, centerDist / Math.max(0.5, effectiveRadius)),
          rel.dot(basis.tangentU) / Math.max(0.5, effectiveRadius),
          rel.dot(basis.tangentV) / Math.max(0.5, effectiveRadius),
          settings.distribution,
          settings.distributionIntensity,
          settings.directionalAngleDeg,
          rng,
        );
        const prob = Math.max(
          0.08,
          Math.min(1, settings.density * settings.intensity * weight * 1.4),
        );
        if (!rng.chance(prob)) continue;

        const chosenColor = pickColor();
        const chosenMat = pickMaterial();
        enqueueFace(blk, face, chosenColor, chosenMat);

        for (let sIdx = 1; sIdx < symAxes.length; sIdx++) {
          const { sx, sy, sz } = symAxes[sIdx];
          const counter = findSymmetryBlockAtAxes(
            map,
            blk,
            settings.symmetry.center,
            sx,
            sy,
            sz,
          );
          if (
            counter &&
            !isBlockLockedOrIgnored(
              counter,
              settings.filters,
              ctx.lockedGroups,
              ctx.lockedLayers,
            )
          ) {
            const mFace = mirrorFaceIdAcrossAxes(face, sx, sy, sz);
            enqueueFace(counter, mFace, chosenColor, chosenMat);
          }
        }
      }
    }
    return plan;
  }

  // Scope 3: Per-cell random painting (without subdividing geometry)
  const seenCells = new Set<string>();
  const enqueueCell = (
    b: VoxelBlock,
    face: BlockFaceId,
    col: number,
    row: number,
    cols: number,
    rows: number,
    color: string,
    materialId: string,
  ) => {
    const key = `paint_cell:${b.id}:${face}:${col},${row}`;
    if (seenCells.has(key) || ctx.excludeTargetKeys?.has(key)) return;
    seenCells.add(key);
    const xform = computeCellWorldTransform(b, face, cols, rows, col, row, 0.01);
    const normal = getWorldNormalForBlockFace(b, face);
    plan.paintCells.push({
      blockId: b.id,
      face,
      col,
      row,
      cols,
      rows,
      color,
      materialId,
      worldCenter: {
        x: xform.position.x,
        y: xform.position.y,
        z: xform.position.z,
      },
      normal,
      cellWidth: xform.cellWidth,
      cellHeight: xform.cellHeight,
    });
    plan.touchedTargetKeys.push(key);
  };

  for (const blk of map.values()) {
    if (
      !passesBlockFilters(
        blk,
        settings.filters,
        selectedSet,
        ctx.lockedGroups,
        ctx.lockedLayers,
        ctx.hiddenGroups,
        ctx.hiddenLayers,
      )
    ) {
      continue;
    }
    const dSq = pointToBlockAABBDisSq(hit.worldPoint, blk);
    if (dSq > rSq + 0.5) continue;

    for (const face of BLOCK_FACE_IDS) {
      if (settings.filters.visibleFacesOnly && !isBlockFaceVisible(blk, face, occupancy)) {
        continue;
      }
      const meta = getFaceWorldCenterAndSize(blk, face);
      if (settings.filters.upwardFacesOnly && meta.normal.y <= 0.5) continue;

      const faceHalfDiag = Math.hypot(meta.size.u, meta.size.v) * 0.5;
      const faceCenterDist = Math.hypot(
        meta.center.x - hit.worldPoint.x,
        meta.center.y - hit.worldPoint.y,
        meta.center.z - hit.worldPoint.z,
      );
      if (faceCenterDist > effectiveRadius + faceHalfDiag + 0.25) continue;

      const res = getFaceCellResolution(blk, face, defaultCols, defaultRows);
      for (let row = 0; row < res.rows; row++) {
        for (let col = 0; col < res.cols; col++) {
          const cellKey = `paint_cell:${blk.id}:${face}:${col},${row}`;
          if (seenCells.has(cellKey) || ctx.excludeTargetKeys?.has(cellKey)) {
            continue;
          }
          const cellXform = computeCellWorldTransform(
            blk,
            face,
            res.cols,
            res.rows,
            col,
            row,
            0,
          );
          const dx = cellXform.position.x - hit.worldPoint.x;
          const dy = cellXform.position.y - hit.worldPoint.y;
          const dz = cellXform.position.z - hit.worldPoint.z;
          const cellDist = Math.hypot(dx, dy, dz);
          if (cellDist > effectiveRadius) continue;

          const rel = new THREE.Vector3(dx, dy, dz);
          const weight = scoreWeightForDistribution(
            cellDist / Math.max(0.25, effectiveRadius),
            rel.dot(basis.tangentU) / Math.max(0.25, effectiveRadius),
            rel.dot(basis.tangentV) / Math.max(0.25, effectiveRadius),
            settings.distribution,
            settings.distributionIntensity,
            settings.directionalAngleDeg,
            rng,
          );
          const prob = Math.max(
            0.06,
            Math.min(1, settings.density * settings.intensity * weight * 1.25),
          );
          if (!rng.chance(prob)) continue;

          const chosenColor = pickColor();
          const chosenMat = pickMaterial();
          enqueueCell(
            blk,
            face,
            col,
            row,
            res.cols,
            res.rows,
            chosenColor,
            chosenMat,
          );

          for (let sIdx = 1; sIdx < symAxes.length; sIdx++) {
            const { sx, sy, sz } = symAxes[sIdx];
            const mFace = mirrorFaceIdAcrossAxes(face, sx, sy, sz);
            const counter = findSymmetryBlockAtAxes(
              map,
              blk,
              settings.symmetry.center,
              sx,
              sy,
              sz,
            );
            if (
              counter &&
              !isBlockLockedOrIgnored(
                counter,
                settings.filters,
                ctx.lockedGroups,
                ctx.lockedLayers,
              )
            ) {
              const cRes = getFaceCellResolution(
                counter,
                mFace,
                defaultCols,
                defaultRows,
              );
              const mc = mirrorCellCoordAcrossAxes(
                face,
                col,
                row,
                cRes.cols,
                cRes.rows,
                sx,
                sy,
                sz,
              );
              enqueueCell(
                counter,
                mFace,
                mc.col,
                mc.row,
                cRes.cols,
                cRes.rows,
                chosenColor,
                chosenMat,
              );
            }
          }
        }
      }
    }
  }

  return plan;
}

registerRandomBrushOperation({
  id: 'place',
  label: 'Colocar Blocos',
  description: 'Adiciona blocos aleatórios ao redor do cursor seguindo superfície e distribuição.',
  plan: planPlaceBlocks,
});

registerRandomBrushOperation({
  id: 'remove',
  label: 'Remover Blocos',
  description: 'Remove blocos existentes na área do pincel com controle de profundidade e filtros.',
  plan: planRemoveBlocks,
});

registerRandomBrushOperation({
  id: 'paint',
  label: 'Pintar Aleatoriamente',
  description: 'Pinta células, faces ou blocos com variações cromáticas e de materiais.',
  plan: planPaintRandomly,
});

// ---------------------------------------------------------------------------
// Public Planning & Execution API
// ---------------------------------------------------------------------------

export function computeRandomBrushPlan(
  ctx: RandomBrushExecutionContext,
  camera?: BrushCameraMetrics | null,
): RandomBrushPlan {
  const seedUsed = sanitizeBrushSeed(ctx.seedOverride ?? ctx.settings.seed);
  const effectiveRadius =
    ctx.hit.effectiveRadius ??
    computeEffectiveBrushRadius(
      ctx.settings.radius,
      ctx.settings.unitMode,
      camera,
    );
  const rng = createSeededRng(seedUsed);
  const handler = getRandomBrushOperation(ctx.settings.operation);
  if (!handler) {
    return emptyPlan(ctx, effectiveRadius, seedUsed);
  }
  return handler.plan(ctx, rng, effectiveRadius, seedUsed);
}

export interface RandomBrushApplyResult {
  nextMap: BlockMap;
  changed: boolean;
  addedIds: string[];
  removedIds: string[];
  affectedIds: string[];
  touchedTargetKeys: string[];
  summaryText: string;
}

export function applyRandomBrushPlan(
  map: BlockMap,
  plan: RandomBrushPlan,
): RandomBrushApplyResult {
  const hasChanges =
    plan.addBlocks.length > 0 ||
    plan.removeBlockIds.length > 0 ||
    plan.paintBlocks.length > 0 ||
    plan.paintFaces.length > 0 ||
    plan.paintCells.length > 0;

  if (!hasChanges) {
    return {
      nextMap: map,
      changed: false,
      addedIds: [],
      removedIds: [],
      affectedIds: [],
      touchedTargetKeys: [],
      summaryText: 'Nenhuma alteração aplicada na área do pincel.',
    };
  }

  const nextMap = cloneBlockMap(map);
  const addedIds: string[] = [];
  const removedIds: string[] = [];
  const affectedSet = new Set<string>();

  for (const blk of plan.addBlocks) {
    const copy: VoxelBlock = {
      ...blk,
      ...(blk.transform ? { transform: cloneBlockTransform(blk.transform) } : {}),
      ...(blk.faces ? { faces: cloneBlockFaces(blk.faces) } : {}),
    };
    nextMap.set(copy.id, copy);
    addedIds.push(copy.id);
    affectedSet.add(copy.id);
  }

  for (const id of plan.removeBlockIds) {
    if (nextMap.delete(id)) {
      removedIds.push(id);
      affectedSet.add(id);
    }
  }

  for (const pb of plan.paintBlocks) {
    const cur = nextMap.get(pb.blockId);
    if (!cur) continue;
    const nextColor = normalizeHexColor(pb.color);
    const nextMat = pb.materialId || cur.materialId;
    if (cur.color !== nextColor || cur.materialId !== nextMat) {
      nextMap.set(cur.id, {
        ...cur,
        color: nextColor,
        materialId: nextMat,
      });
      affectedSet.add(cur.id);
    }
  }

  for (const pf of plan.paintFaces) {
    const cur = nextMap.get(pf.blockId);
    if (!cur) continue;
    const updated = setBlockFaceAppearance(cur, pf.face, {
      ...(pf.color ? { color: normalizeHexColor(pf.color) } : {}),
      ...(pf.materialId ? { materialId: pf.materialId } : {}),
    });
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(cur.id, updated);
      affectedSet.add(cur.id);
    }
  }

  // Group cell paints by (blockId, face) for efficient in-place grid mutation
  const cellGroups = new Map<
    string,
    {
      blockId: string;
      face: BlockFaceId;
      cols: number;
      rows: number;
      items: RandomBrushPlannedCellPaint[];
    }
  >();
  for (const pc of plan.paintCells) {
    const k = `${pc.blockId}:${pc.face}`;
    let grp = cellGroups.get(k);
    if (!grp) {
      grp = {
        blockId: pc.blockId,
        face: pc.face,
        cols: pc.cols,
        rows: pc.rows,
        items: [],
      };
      cellGroups.set(k, grp);
    }
    grp.items.push(pc);
  }

  for (const grp of cellGroups.values()) {
    const cur = nextMap.get(grp.blockId);
    if (!cur) continue;
    let workingGrid = cur.faces?.[grp.face]?.cellGrid;
    for (const item of grp.items) {
      workingGrid = applyCellsPaintToGrid(
        workingGrid,
        [{ col: item.col, row: item.row }],
        { color: normalizeHexColor(item.color), materialId: item.materialId },
        grp.cols,
        grp.rows,
      );
    }
    const updated = setBlockFaceAppearance(cur, grp.face, { cellGrid: workingGrid });
    if (!blockFacesMatch(cur.faces, updated.faces)) {
      nextMap.set(cur.id, updated);
      affectedSet.add(cur.id);
    }
  }

  const parts: string[] = [];
  if (addedIds.length > 0) parts.push(`${addedIds.length} bloco(s) adicionado(s)`);
  if (removedIds.length > 0) parts.push(`${removedIds.length} bloco(s) removido(s)`);
  if (plan.paintBlocks.length > 0) parts.push(`${plan.paintBlocks.length} bloco(s) pintado(s)`);
  if (plan.paintFaces.length > 0) parts.push(`${plan.paintFaces.length} face(s) pintada(s)`);
  if (plan.paintCells.length > 0) parts.push(`${plan.paintCells.length} célula(s) pintada(s)`);

  return {
    nextMap: affectedSet.size > 0 ? nextMap : map,
    changed: affectedSet.size > 0,
    addedIds,
    removedIds,
    affectedIds: Array.from(affectedSet),
    touchedTargetKeys: plan.touchedTargetKeys,
    summaryText: parts.join(' · ') || 'Pincel Aleatório aplicado.',
  };
}
