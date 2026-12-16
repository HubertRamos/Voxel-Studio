import * as THREE from 'three';
import type { EntityComponent, Vector3Tuple } from '../types/voxel';
import { orderComponentsTopologically } from './componentSystem';

export type PoseMap = Record<string, Vector3Tuple>;

export interface ComponentWorldTransform {
  componentId: string;
  localPosition: Vector3Tuple;
  localRotationDeg: Vector3Tuple;
  worldPosition: Vector3Tuple;
  worldQuaternion: [number, number, number, number];
  worldMatrix: THREE.Matrix4;
}

const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpScale = new THREE.Vector3();

export function clampJointRotation(
  component: EntityComponent,
  rotation: Partial<Vector3Tuple>,
): Vector3Tuple {
  const clampAxis = (axis: 'x' | 'y' | 'z', raw: number): number => {
    if (!component.enabledAxes[axis]) return 0;
    const lim = component.rotationLimits[axis];
    const min = Math.min(lim.min, lim.max);
    const max = Math.max(lim.min, lim.max);
    return Math.max(min, Math.min(max, raw));
  };

  return {
    x: clampAxis('x', rotation.x ?? 0),
    y: clampAxis('y', rotation.y ?? 0),
    z: clampAxis('z', rotation.z ?? 0),
  };
}

/**
 * Computes exact local and global transforms across the component hierarchy.
 * Moving/rotating a parent component propagates through all children while preserving each part's local geometry.
 */
export function computeHierarchyWorldTransforms(
  components: EntityComponent[],
  poseRotations: PoseMap = {},
): Map<string, ComponentWorldTransform> {
  const ordered = orderComponentsTopologically(components);
  const byId = new Map(components.map((c) => [c.id, c]));
  const result = new Map<string, ComponentWorldTransform>();

  for (const comp of ordered) {
    const parentComp = comp.parentId ? byId.get(comp.parentId) ?? null : null;
    const parentTransform = parentComp ? result.get(parentComp.id) ?? null : null;

    const parentRestPivot = parentComp ? parentComp.pivot : { x: 0, y: 0, z: 0 };
    const localPosition: Vector3Tuple = {
      x: comp.pivot.x - parentRestPivot.x + comp.localOffset.x,
      y: comp.pivot.y - parentRestPivot.y + comp.localOffset.y,
      z: comp.pivot.z - parentRestPivot.z + comp.localOffset.z,
    };

    const pose = clampJointRotation(comp, poseRotations[comp.id] ?? { x: 0, y: 0, z: 0 });
    const localRotationDeg: Vector3Tuple = {
      x: comp.orientation.x + pose.x,
      y: comp.orientation.y + pose.y,
      z: comp.orientation.z + pose.z,
    };

    _tmpEuler.set(
      THREE.MathUtils.degToRad(localRotationDeg.x),
      THREE.MathUtils.degToRad(localRotationDeg.y),
      THREE.MathUtils.degToRad(localRotationDeg.z),
      'YXZ',
    );
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpPos.set(localPosition.x, localPosition.y, localPosition.z);
    _tmpScale.set(comp.localScale.x, comp.localScale.y, comp.localScale.z);

    const localMatrix = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
    const worldMatrix = parentTransform
      ? new THREE.Matrix4().multiplyMatrices(parentTransform.worldMatrix, localMatrix)
      : localMatrix;

    const wPos = new THREE.Vector3();
    const wQuat = new THREE.Quaternion();
    const wScale = new THREE.Vector3();
    worldMatrix.decompose(wPos, wQuat, wScale);

    result.set(comp.id, {
      componentId: comp.id,
      localPosition,
      localRotationDeg,
      worldPosition: { x: wPos.x, y: wPos.y, z: wPos.z },
      worldQuaternion: [wQuat.x, wQuat.y, wQuat.z, wQuat.w],
      worldMatrix,
    });
  }

  return result;
}

/**
 * Transforms a point defined in a component's rest-pose model space into current animated world space.
 */
export function transformModelPointWithComponent(
  point: Vector3Tuple,
  component: EntityComponent,
  worldTransform: ComponentWorldTransform,
): Vector3Tuple {
  const localVec = new THREE.Vector3(
    point.x - component.pivot.x,
    point.y - component.pivot.y,
    point.z - component.pivot.z,
  );
  localVec.applyMatrix4(worldTransform.worldMatrix);
  return { x: localVec.x, y: localVec.y, z: localVec.z };
}
