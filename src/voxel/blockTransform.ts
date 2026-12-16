import * as THREE from 'three';
import type {
  BlockTransform,
  TransformPivotMode,
  TransformSnapSettings,
  Vector3Tuple,
  VoxelBlock,
} from '../types/voxel';

export const BLOCK_EULER_ORDER: THREE.EulerOrder = 'YXZ';
export const FREE_BLOCK_MIN_POS = -512;
export const FREE_BLOCK_MAX_POS = 512;
export const FREE_BLOCK_MIN_SCALE = 0.05;
export const FREE_BLOCK_MAX_SCALE = 64;
const EPS = 1e-6;

export const DEFAULT_TRANSFORM_SNAP_SETTINGS: TransformSnapSettings = {
  positionEnabled: false,
  positionStep: 0.5,
  rotationEnabled: false,
  rotationStepDeg: 15,
  scaleEnabled: false,
  scaleStep: 0.25,
};

function cleanZero(n: number): number {
  return Math.abs(n) < 1e-12 ? 0 : n;
}

export function createIdentityBlockTransform(): BlockTransform {
  return {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
  };
}

export function cloneBlockTransform(transform?: BlockTransform): BlockTransform | undefined {
  if (!transform) return undefined;
  return {
    position: { ...transform.position },
    rotation: { ...transform.rotation },
    scale: { ...transform.scale },
  };
}

export function sanitizeScaleValue(val: number): number {
  if (!Number.isFinite(val)) return 1;
  return Math.max(FREE_BLOCK_MIN_SCALE, Math.min(FREE_BLOCK_MAX_SCALE, val));
}

export function isIdentityTransform(transform?: BlockTransform | null): boolean {
  if (!transform) return true;
  return (
    Math.abs(transform.position.x) <= EPS &&
    Math.abs(transform.position.y) <= EPS &&
    Math.abs(transform.position.z) <= EPS &&
    Math.abs(transform.rotation.x) <= EPS &&
    Math.abs(transform.rotation.y) <= EPS &&
    Math.abs(transform.rotation.z) <= EPS &&
    Math.abs(transform.scale.x - 1) <= EPS &&
    Math.abs(transform.scale.y - 1) <= EPS &&
    Math.abs(transform.scale.z - 1) <= EPS
  );
}

export function hasBlockTransform(block: Pick<VoxelBlock, 'transform'>): boolean {
  return Boolean(block.transform && !isIdentityTransform(block.transform));
}

export function normalizeBlockTransform(
  transform?: Partial<BlockTransform> | null,
): BlockTransform | undefined {
  if (!transform) return undefined;
  const pos = transform.position ?? { x: 0, y: 0, z: 0 };
  const rot = transform.rotation ?? { x: 0, y: 0, z: 0 };
  const scl = transform.scale ?? { x: 1, y: 1, z: 1 };

  const normalized: BlockTransform = {
    position: {
      x: cleanZero(Number.isFinite(pos.x) ? pos.x : 0),
      y: cleanZero(Number.isFinite(pos.y) ? pos.y : 0),
      z: cleanZero(Number.isFinite(pos.z) ? pos.z : 0),
    },
    rotation: {
      x: cleanZero(Number.isFinite(rot.x) ? rot.x : 0),
      y: cleanZero(Number.isFinite(rot.y) ? rot.y : 0),
      z: cleanZero(Number.isFinite(rot.z) ? rot.z : 0),
    },
    scale: {
      x: sanitizeScaleValue(scl.x),
      y: sanitizeScaleValue(scl.y),
      z: sanitizeScaleValue(scl.z),
    },
  };

  return isIdentityTransform(normalized) ? undefined : normalized;
}

export function blockTransformsMatch(
  a?: BlockTransform,
  b?: BlockTransform,
): boolean {
  const ha = Boolean(a && !isIdentityTransform(a));
  const hb = Boolean(b && !isIdentityTransform(b));
  if (!ha && !hb) return true;
  if (ha !== hb || !a || !b) return false;
  return (
    a.position.x === b.position.x &&
    a.position.y === b.position.y &&
    a.position.z === b.position.z &&
    a.rotation.x === b.rotation.x &&
    a.rotation.y === b.rotation.y &&
    a.rotation.z === b.rotation.z &&
    a.scale.x === b.scale.x &&
    a.scale.y === b.scale.y &&
    a.scale.z === b.scale.z
  );
}

export function isFreeTransformedBlockWithinBounds(b: VoxelBlock): boolean {
  if (b.w < 1 || b.h < 1 || b.d < 1) return false;
  const eff = getBlockEffectiveOrigin(b);
  const t = getBlockTransformOrIdentity(b);
  return (
    Number.isFinite(eff.x) &&
    Number.isFinite(eff.y) &&
    Number.isFinite(eff.z) &&
    eff.x >= FREE_BLOCK_MIN_POS &&
    eff.x <= FREE_BLOCK_MAX_POS &&
    eff.y >= FREE_BLOCK_MIN_POS &&
    eff.y <= FREE_BLOCK_MAX_POS &&
    eff.z >= FREE_BLOCK_MIN_POS &&
    eff.z <= FREE_BLOCK_MAX_POS &&
    Number.isFinite(t.rotation.x) &&
    Number.isFinite(t.rotation.y) &&
    Number.isFinite(t.rotation.z) &&
    t.scale.x >= FREE_BLOCK_MIN_SCALE &&
    t.scale.x <= FREE_BLOCK_MAX_SCALE &&
    t.scale.y >= FREE_BLOCK_MIN_SCALE &&
    t.scale.y <= FREE_BLOCK_MAX_SCALE &&
    t.scale.z >= FREE_BLOCK_MIN_SCALE &&
    t.scale.z <= FREE_BLOCK_MAX_SCALE
  );
}

export function getBlockTransformOrIdentity(
  block: Pick<VoxelBlock, 'transform'>,
): BlockTransform {
  if (!block.transform) return createIdentityBlockTransform();
  return {
    position: { ...block.transform.position },
    rotation: { ...block.transform.rotation },
    scale: { ...block.transform.scale },
  };
}

export function getBlockEffectiveOrigin(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'transform'>,
): Vector3Tuple {
  const tx = block.transform?.position.x ?? 0;
  const ty = block.transform?.position.y ?? 0;
  const tz = block.transform?.position.z ?? 0;
  return {
    x: cleanZero(block.x + tx),
    y: cleanZero(block.y + ty),
    z: cleanZero(block.z + tz),
  };
}

export function getBlockWorldCenter(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'transform'>,
): THREE.Vector3 {
  const tx = block.transform?.position.x ?? 0;
  const ty = block.transform?.position.y ?? 0;
  const tz = block.transform?.position.z ?? 0;
  return new THREE.Vector3(
    block.x + block.w / 2 + tx,
    block.y + block.h / 2 + ty,
    block.z + block.d / 2 + tz,
  );
}

export function getBlockQuaternion(
  block: Pick<VoxelBlock, 'transform'>,
): THREE.Quaternion {
  const rot = block.transform?.rotation;
  if (!rot) return new THREE.Quaternion();
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(rot.x),
    THREE.MathUtils.degToRad(rot.y),
    THREE.MathUtils.degToRad(rot.z),
    BLOCK_EULER_ORDER,
  );
  return new THREE.Quaternion().setFromEuler(euler);
}

export function getBlockScaleVector(
  block: Pick<VoxelBlock, 'transform'>,
): THREE.Vector3 {
  const scl = block.transform?.scale;
  return new THREE.Vector3(
    scl ? sanitizeScaleValue(scl.x) : 1,
    scl ? sanitizeScaleValue(scl.y) : 1,
    scl ? sanitizeScaleValue(scl.z) : 1,
  );
}

export function setBlockEffectiveOrigin(
  block: VoxelBlock,
  origin: Vector3Tuple,
): VoxelBlock {
  const cur = getBlockTransformOrIdentity(block);
  const nextTransform = normalizeBlockTransform({
    ...cur,
    position: {
      x: origin.x - block.x,
      y: origin.y - block.y,
      z: origin.z - block.z,
    },
  });
  const next: VoxelBlock = { ...block };
  if (nextTransform) next.transform = nextTransform;
  else delete next.transform;
  return next;
}

export function setBlockTransformFields(
  block: VoxelBlock,
  patch: {
    origin?: Vector3Tuple;
    rotation?: Vector3Tuple;
    scale?: Vector3Tuple;
  },
): VoxelBlock {
  const cur = getBlockTransformOrIdentity(block);
  const nextPosition = patch.origin
    ? {
        x: patch.origin.x - block.x,
        y: patch.origin.y - block.y,
        z: patch.origin.z - block.z,
      }
    : cur.position;
  const nextRotation = patch.rotation ? { ...patch.rotation } : cur.rotation;
  const nextScale = patch.scale ? { ...patch.scale } : cur.scale;

  const normalized = normalizeBlockTransform({
    position: nextPosition,
    rotation: nextRotation,
    scale: nextScale,
  });

  const next: VoxelBlock = { ...block };
  if (normalized) next.transform = normalized;
  else delete next.transform;
  return next;
}

export function resetBlockTransform(block: VoxelBlock): VoxelBlock {
  const next: VoxelBlock = { ...block };
  delete next.transform;
  return next;
}

export function getBlockWorldCorners(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'transform'>,
): THREE.Vector3[] {
  const center = getBlockWorldCenter(block);
  const quat = getBlockQuaternion(block);
  const scl = getBlockScaleVector(block);
  const hx = (block.w * scl.x) / 2;
  const hy = (block.h * scl.y) / 2;
  const hz = (block.d * scl.z) / 2;

  const corners: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const v = new THREE.Vector3(sx * hx, sy * hy, sz * hz);
        v.applyQuaternion(quat).add(center);
        corners.push(v);
      }
    }
  }
  return corners;
}

export function getBlockWorldAABB(
  block: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'transform'>,
): { min: Vector3Tuple; max: Vector3Tuple } {
  if (!hasBlockTransform(block)) {
    return {
      min: { x: block.x, y: block.y, z: block.z },
      max: { x: block.x + block.w, y: block.y + block.h, z: block.z + block.d },
    };
  }
  const corners = getBlockWorldCorners(block);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.z < minZ) minZ = c.z;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
    if (c.z > maxZ) maxZ = c.z;
  }
  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
  };
}

export function computeSelectionCenter(blocks: VoxelBlock[]): Vector3Tuple {
  if (blocks.length === 0) return { x: 0, y: 0, z: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const b of blocks) {
    const aabb = getBlockWorldAABB(b);
    if (aabb.min.x < minX) minX = aabb.min.x;
    if (aabb.min.y < minY) minY = aabb.min.y;
    if (aabb.min.z < minZ) minZ = aabb.min.z;
    if (aabb.max.x > maxX) maxX = aabb.max.x;
    if (aabb.max.y > maxY) maxY = aabb.max.y;
    if (aabb.max.z > maxZ) maxZ = aabb.max.z;
  }
  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    z: (minZ + maxZ) / 2,
  };
}

export function resolveTransformPivot(params: {
  selectedBlocks: VoxelBlock[];
  pivotMode: TransformPivotMode;
  cursor3d: Vector3Tuple;
  customPivot: Vector3Tuple;
}): Vector3Tuple {
  const { selectedBlocks, pivotMode, cursor3d, customPivot } = params;
  if (pivotMode === 'cursor_3d') {
    return { ...cursor3d };
  }
  if (pivotMode === 'custom_pivot') {
    return { ...customPivot };
  }
  if (selectedBlocks.length === 0) {
    return { ...cursor3d };
  }
  if (pivotMode === 'block_center') {
    const c = getBlockWorldCenter(selectedBlocks[0]);
    return { x: c.x, y: c.y, z: c.z };
  }
  return computeSelectionCenter(selectedBlocks);
}

export function applyTranslationDeltaToBlocks(
  blocks: VoxelBlock[],
  delta: Vector3Tuple,
): VoxelBlock[] {
  return blocks.map((b) => {
    const cur = getBlockTransformOrIdentity(b);
    const nextTransform = normalizeBlockTransform({
      ...cur,
      position: {
        x: cur.position.x + delta.x,
        y: cur.position.y + delta.y,
        z: cur.position.z + delta.z,
      },
    });
    const next: VoxelBlock = { ...b };
    if (nextTransform) next.transform = nextTransform;
    else delete next.transform;
    return next;
  });
}

export function applyRotationDeltaAroundPivot(
  blocks: VoxelBlock[],
  pivot: Vector3Tuple,
  deltaQuat: THREE.Quaternion,
): VoxelBlock[] {
  const pivotVec = new THREE.Vector3(pivot.x, pivot.y, pivot.z);
  const euler = new THREE.Euler(0, 0, 0, BLOCK_EULER_ORDER);

  return blocks.map((b) => {
    const cur = getBlockTransformOrIdentity(b);
    const center0 = getBlockWorldCenter(b);
    const quat0 = getBlockQuaternion(b);

    const rel = center0.clone().sub(pivotVec).applyQuaternion(deltaQuat);
    const newCenter = pivotVec.clone().add(rel);
    const newQuat = deltaQuat.clone().multiply(quat0).normalize();
    euler.setFromQuaternion(newQuat, BLOCK_EULER_ORDER);

    const nextTransform = normalizeBlockTransform({
      position: {
        x: newCenter.x - (b.x + b.w / 2),
        y: newCenter.y - (b.y + b.h / 2),
        z: newCenter.z - (b.z + b.d / 2),
      },
      rotation: {
        x: THREE.MathUtils.radToDeg(euler.x),
        y: THREE.MathUtils.radToDeg(euler.y),
        z: THREE.MathUtils.radToDeg(euler.z),
      },
      scale: cur.scale,
    });

    const next: VoxelBlock = { ...b };
    if (nextTransform) next.transform = nextTransform;
    else delete next.transform;
    return next;
  });
}

export function applyScaleDeltaAroundPivot(
  blocks: VoxelBlock[],
  pivot: Vector3Tuple,
  gizmoQuat: THREE.Quaternion,
  scaleFactors: Vector3Tuple,
): VoxelBlock[] {
  const pivotVec = new THREE.Vector3(pivot.x, pivot.y, pivot.z);
  const invGizmoQuat = gizmoQuat.clone().invert();
  const sx = sanitizeScaleValue(scaleFactors.x);
  const sy = sanitizeScaleValue(scaleFactors.y);
  const sz = sanitizeScaleValue(scaleFactors.z);
  const localAxis = new THREE.Vector3();

  return blocks.map((b) => {
    const cur = getBlockTransformOrIdentity(b);
    const center0 = getBlockWorldCenter(b);
    const quat0 = getBlockQuaternion(b);

    // Transform center offset in gizmo coordinate frame
    const relGizmo = center0.clone().sub(pivotVec).applyQuaternion(invGizmoQuat);
    relGizmo.set(relGizmo.x * sx, relGizmo.y * sy, relGizmo.z * sz);
    const newCenter = pivotVec.clone().add(relGizmo.applyQuaternion(gizmoQuat));

    // Project gizmo scale factors onto block's own local X, Y, Z axes cleanly
    const relRot = invGizmoQuat.clone().multiply(quat0);

    localAxis.set(1, 0, 0).applyQuaternion(relRot);
    const fx = Math.hypot(localAxis.x * sx, localAxis.y * sy, localAxis.z * sz);

    localAxis.set(0, 1, 0).applyQuaternion(relRot);
    const fy = Math.hypot(localAxis.x * sx, localAxis.y * sy, localAxis.z * sz);

    localAxis.set(0, 0, 1).applyQuaternion(relRot);
    const fz = Math.hypot(localAxis.x * sx, localAxis.y * sy, localAxis.z * sz);

    const nextTransform = normalizeBlockTransform({
      position: {
        x: newCenter.x - (b.x + b.w / 2),
        y: newCenter.y - (b.y + b.h / 2),
        z: newCenter.z - (b.z + b.d / 2),
      },
      rotation: cur.rotation,
      scale: {
        x: sanitizeScaleValue(cur.scale.x * fx),
        y: sanitizeScaleValue(cur.scale.y * fy),
        z: sanitizeScaleValue(cur.scale.z * fz),
      },
    });

    const next: VoxelBlock = { ...b };
    if (nextTransform) next.transform = nextTransform;
    else delete next.transform;
    return next;
  });
}

export function snapScalarValue(val: number, step: number): number {
  if (!Number.isFinite(val) || !Number.isFinite(step) || step <= 0) return val;
  return cleanZero(Math.round(val / step) * step);
}

import { applyUvTransform } from '../materials/textures';
import type { MfsMaterial } from '../types/voxel';
import {
  BLOCK_FACE_IDS,
  getBlockFaceMaterialSlotKeys,
  normalToBlockFaceId,
} from './facePaint';
import { hasPaintedCellsOnFace } from './faceCellPaint';

/**
 * Builds a centered BoxGeometry(w, h, d) with unit-tiled UVs (1 UV unit per voxel unit)
 * and per-face vertex RGB colors, UV transforms, and compacted material slot indices.
 * Cell-painted faces retain canonical [0..1] UVs and white vertex colors so their cell texture renders 1:1.
 */
export function buildTransformedBlockGeometry(
  block: Pick<VoxelBlock, 'w' | 'h' | 'd' | 'color' | 'materialId' | 'faces'> & {
    id?: string;
  },
  materials?: MfsMaterial[],
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(block.w, block.h, block.d);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute;
  const vCount = posAttr.count;

  const colors = new Float32Array(vCount * 3);
  const col = new THREE.Color();

  for (let i = 0; i < vCount; i++) {
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const faceId = normalToBlockFaceId(nx, ny, nz);
    const faceOv = block.faces?.[faceId];
    const useCellTexture = hasPaintedCellsOnFace(faceOv);

    const u = uvAttr.getX(i);
    const v = uvAttr.getY(i);

    if (useCellTexture) {
      // BoxGeometry native UVs already match canonical [0..1] face coordinates
      uvAttr.setXY(i, u, v);
      colors[i * 3] = 1;
      colors[i * 3 + 1] = 1;
      colors[i * 3 + 2] = 1;
    } else {
      const uSpan = Math.abs(nx) > 0.5 ? block.d : block.w;
      const vSpan = Math.abs(ny) > 0.5 ? block.d : block.h;

      if (faceOv?.uv) {
        const [tu, tv] = applyUvTransform(u, v, faceOv.uv);
        uvAttr.setXY(i, tu * uSpan, tv * vSpan);
      } else {
        uvAttr.setXY(i, u * uSpan, v * vSpan);
      }

      col.set(faceOv?.color ?? block.color);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
  }
  uvAttr.needsUpdate = true;

  if (materials && geo.groups.length === BLOCK_FACE_IDS.length) {
    const { faceSlotIndices } = getBlockFaceMaterialSlotKeys(block, materials);
    for (let f = 0; f < geo.groups.length; f++) {
      geo.groups[f].materialIndex = faceSlotIndices[f];
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}
