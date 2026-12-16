import * as THREE from 'three';
import type {
  EntityComponent,
  Vector3Tuple,
  WorkspaceMode,
} from '../types/voxel';
import { orderComponentsTopologically } from '../entity/componentSystem';
import { clampJointRotation, type PoseMap } from '../entity/kinematics';

export interface SkeletonBuildParams {
  components: EntityComponent[];
  poseRotations: PoseMap;
  selectedComponentId: string | null;
  isolatedComponentId: string | null;
  hiddenGroups: Set<string>;
  workspaceMode: WorkspaceMode;
  isSoftwareGl: boolean;
  tutorialHighlightId?: string | null;
  tutorialSecondaryIds?: string[];
}

export interface SkeletonBuildResult {
  pivotNodes: Map<string, THREE.Group>;
  pickTargets: THREE.Mesh[];
}

const UP_VEC = new THREE.Vector3(0, 1, 0);

const TECHNICAL_JOINT_PARENT_FALLBACK: Record<string, string> = {
  hum_root: 'hum_pelvis',
  hum_spine: 'hum_chest',
  hum_left_elbow: 'hum_left_forearm',
  hum_right_elbow: 'hum_right_forearm',
  hum_left_hip: 'hum_left_upper_leg',
  hum_right_hip: 'hum_right_upper_leg',
  hum_left_knee: 'hum_left_lower_leg',
  hum_right_knee: 'hum_right_lower_leg',
};

/**
 * Maps a clicked skeleton segment or technical joint ID to the active sculptable body part in sculpt mode.
 */
export function resolveSelectablePartId(
  components: EntityComponent[],
  clickedId: string | null,
  workspaceMode: WorkspaceMode = 'sculpt',
): string | null {
  if (!clickedId) return null;
  const comp = components.find((c) => c.id === clickedId);
  if (!comp) return null;

  if (workspaceMode === 'sculpt' && comp.kind === 'joint') {
    const mappedId = TECHNICAL_JOINT_PARENT_FALLBACK[comp.id];
    if (mappedId && components.some((c) => c.id === mappedId && c.visible)) {
      return mappedId;
    }
    const visibleChild = components.find(
      (c) => c.parentId === comp.id && c.kind === 'part' && c.visible,
    );
    if (visibleChild) return visibleChild.id;
  }

  return comp.id;
}

/**
 * Determines whether a component's skeleton geometry should be rendered/pickable.
 * Technical joints (elbow, knee, hip, spine) automatically hide when their connected limb parts are hidden.
 */
export function isSkeletonComponentVisible(
  comp: EntityComponent,
  byId: Map<string, EntityComponent>,
  hiddenGroups: Set<string>,
  isolatedComponentId: string | null,
): boolean {
  if (!comp.visible || hiddenGroups.has(comp.groupId)) return false;
  if (isolatedComponentId && isolatedComponentId !== comp.id) return false;

  const isPartVis = (id: string): boolean => {
    const target = byId.get(id);
    return Boolean(target && target.visible && !hiddenGroups.has(target.groupId));
  };

  switch (comp.id) {
    case 'hum_left_elbow':
      return isPartVis('hum_left_upper_arm') || isPartVis('hum_left_forearm');
    case 'hum_right_elbow':
      return isPartVis('hum_right_upper_arm') || isPartVis('hum_right_forearm');
    case 'hum_left_knee':
      return isPartVis('hum_left_upper_leg') || isPartVis('hum_left_lower_leg');
    case 'hum_right_knee':
      return isPartVis('hum_right_upper_leg') || isPartVis('hum_right_lower_leg');
    case 'hum_left_hip':
      return isPartVis('hum_pelvis') || isPartVis('hum_left_upper_leg');
    case 'hum_right_hip':
      return isPartVis('hum_pelvis') || isPartVis('hum_right_upper_leg');
    case 'hum_spine':
      return isPartVis('hum_pelvis') || isPartVis('hum_chest');
    case 'hum_root': {
      for (const c of byId.values()) {
        if (c.kind === 'part' && isPartVis(c.id)) return true;
      }
      return false;
    }
    default:
      return true;
  }
}

/**
 * Computes combined world bounds for all visible skeleton components (used for camera framing even with 0 voxel blocks).
 */
export function computeEntitySkeletonBounds(
  components: EntityComponent[],
  hiddenGroups: Set<string>,
  isolatedComponentId: string | null,
): { min: Vector3Tuple; max: Vector3Tuple } | null {
  const byId = new Map(components.map((c) => [c.id, c]));
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const c of components) {
    if (!isSkeletonComponentVisible(c, byId, hiddenGroups, isolatedComponentId)) {
      continue;
    }
    if (c.guideBounds) {
      minX = Math.min(minX, c.guideBounds.min.x);
      minY = Math.min(minY, c.guideBounds.min.y);
      minZ = Math.min(minZ, c.guideBounds.min.z);
      maxX = Math.max(maxX, c.guideBounds.max.x);
      maxY = Math.max(maxY, c.guideBounds.max.y);
      maxZ = Math.max(maxZ, c.guideBounds.max.z);
    } else {
      minX = Math.min(minX, c.pivot.x - 0.5);
      minY = Math.min(minY, c.pivot.y - 0.5);
      minZ = Math.min(minZ, c.pivot.z - 0.5);
      maxX = Math.max(maxX, c.pivot.x + 0.5);
      maxY = Math.max(maxY, c.pivot.y + 0.5);
      maxZ = Math.max(maxZ, c.pivot.z + 0.5);
    }
  }

  if (!Number.isFinite(minX)) return null;
  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
  };
}

function createRigGuideMaterial(
  baseHex: number,
  isSelected: boolean,
  tutorialRole: 'none' | 'primary' | 'secondary' = 'none',
  roughness = 0.38,
  metalness = 0.25,
): THREE.MeshStandardMaterial {
  if (isSelected) {
    return new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.28,
      metalness: 0.2,
      emissive: new THREE.Color(0xb45309),
      emissiveIntensity: 0.72,
    });
  }
  if (tutorialRole === 'primary') {
    return new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.28,
      metalness: 0.2,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.8,
    });
  }
  if (tutorialRole === 'secondary') {
    return new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.35,
      metalness: 0.16,
      emissive: new THREE.Color(0x0369a1),
      emissiveIntensity: 0.36,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: baseHex,
    roughness,
    metalness,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });
}

function createRigLineMaterial(
  baseHex: number,
  isSelected: boolean,
  tutorialRole: 'none' | 'primary' | 'secondary' = 'none',
): THREE.LineBasicMaterial {
  const color = isSelected
    ? 0xfef08a
    : tutorialRole === 'primary'
      ? 0x7dd3fc
      : tutorialRole === 'secondary'
        ? 0xbae6fd
        : baseHex;
  return new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: isSelected || tutorialRole !== 'none' ? 0.96 : 0.82,
  });
}

function addBoneRod(
  parent: THREE.Group,
  pivot: Vector3Tuple,
  worldStart: [number, number, number],
  worldEnd: [number, number, number],
  radius: number,
  rodMat: THREE.Material,
  lineMat: THREE.LineBasicMaterial,
  componentId: string,
  pickTargets: THREE.Mesh[],
) {
  const s = new THREE.Vector3(
    worldStart[0] - pivot.x,
    worldStart[1] - pivot.y,
    worldStart[2] - pivot.z,
  );
  const e = new THREE.Vector3(
    worldEnd[0] - pivot.x,
    worldEnd[1] - pivot.y,
    worldEnd[2] - pivot.z,
  );
  const dir = e.clone().sub(s);
  const len = dir.length();
  if (len < 0.001) return;

  const mid = s.clone().add(e).multiplyScalar(0.5);
  const rodGeo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const rodMesh = new THREE.Mesh(rodGeo, rodMat);
  rodMesh.position.copy(mid);
  rodMesh.quaternion.setFromUnitVectors(UP_VEC, dir.normalize());
  rodMesh.castShadow = false;
  rodMesh.receiveShadow = false;
  rodMesh.userData.componentId = componentId;
  rodMesh.userData.isSkeletonSegment = true;
  rodMesh.userData.isSkeletonCollider = false;
  parent.add(rodMesh);
  pickTargets.push(rodMesh);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([s, e]);
  const line = new THREE.Line(lineGeo, lineMat);
  line.renderOrder = 12;
  line.raycast = () => {};
  line.userData.componentId = componentId;
  line.userData.isSkeletonSegment = true;
  parent.add(line);
}

function addJointDot(
  parent: THREE.Group,
  pivot: Vector3Tuple,
  worldPos: [number, number, number],
  radius: number,
  jointMat: THREE.Material,
  componentId: string,
  pickTargets: THREE.Mesh[],
  ringSpec?: { radius: number; rot: [number, number, number]; mat: THREE.Material },
) {
  const lx = worldPos[0] - pivot.x;
  const ly = worldPos[1] - pivot.y;
  const lz = worldPos[2] - pivot.z;

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), jointMat);
  sphere.position.set(lx, ly, lz);
  sphere.castShadow = false;
  sphere.receiveShadow = false;
  sphere.userData.componentId = componentId;
  sphere.userData.isSkeletonSegment = true;
  sphere.userData.isSkeletonCollider = false;
  parent.add(sphere);
  pickTargets.push(sphere);

  if (ringSpec) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(ringSpec.radius, 0.04, 6, 20),
      ringSpec.mat,
    );
    ring.position.set(lx, ly, lz);
    ring.rotation.set(ringSpec.rot[0], ringSpec.rot[1], ringSpec.rot[2]);
    ring.castShadow = false;
    ring.receiveShadow = false;
    ring.raycast = () => {};
    ring.userData.componentId = componentId;
    ring.userData.isSkeletonSegment = true;
    ring.userData.isSkeletonCollider = false;
    parent.add(ring);
  }
}

function addVisibleWireMesh(
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  componentId: string,
  pos: [number, number, number],
  rot: [number, number, number] | null,
  pickTargets: THREE.Mesh[],
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.componentId = componentId;
  mesh.userData.isSkeletonSegment = true;
  mesh.userData.isSkeletonCollider = false;
  parent.add(mesh);
  pickTargets.push(mesh);
}

function addHitboxCylinder(
  parent: THREE.Group,
  pivot: Vector3Tuple,
  worldStart: [number, number, number],
  worldEnd: [number, number, number],
  radius: number,
  hitboxMat: THREE.Material,
  componentId: string,
  pickTargets: THREE.Mesh[],
) {
  const s = new THREE.Vector3(
    worldStart[0] - pivot.x,
    worldStart[1] - pivot.y,
    worldStart[2] - pivot.z,
  );
  const e = new THREE.Vector3(
    worldEnd[0] - pivot.x,
    worldEnd[1] - pivot.y,
    worldEnd[2] - pivot.z,
  );
  const dir = e.clone().sub(s);
  const len = Math.max(0.6, dir.length() + 0.35);
  const mid = s.clone().add(e).multiplyScalar(0.5);

  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), hitboxMat);
  mesh.position.copy(mid);
  if (dir.lengthSq() > 0.0001) {
    mesh.quaternion.setFromUnitVectors(UP_VEC, dir.normalize());
  }
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.componentId = componentId;
  mesh.userData.isSkeletonSegment = true;
  mesh.userData.isSkeletonCollider = true;
  parent.add(mesh);
  pickTargets.push(mesh);
}

function addHitboxSphere(
  parent: THREE.Group,
  pivot: Vector3Tuple,
  worldPos: [number, number, number],
  radius: number,
  hitboxMat: THREE.Material,
  componentId: string,
  pickTargets: THREE.Mesh[],
) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), hitboxMat);
  mesh.position.set(
    worldPos[0] - pivot.x,
    worldPos[1] - pivot.y,
    worldPos[2] - pivot.z,
  );
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.componentId = componentId;
  mesh.userData.isSkeletonSegment = true;
  mesh.userData.isSkeletonCollider = true;
  parent.add(mesh);
  pickTargets.push(mesh);
}

function addHitboxBox(
  parent: THREE.Group,
  pivot: Vector3Tuple,
  worldCenter: [number, number, number],
  size: [number, number, number],
  hitboxMat: THREE.Material,
  componentId: string,
  pickTargets: THREE.Mesh[],
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), hitboxMat);
  mesh.position.set(
    worldCenter[0] - pivot.x,
    worldCenter[1] - pivot.y,
    worldCenter[2] - pivot.z,
  );
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.componentId = componentId;
  mesh.userData.isSkeletonSegment = true;
  mesh.userData.isSkeletonCollider = true;
  parent.add(mesh);
  pickTargets.push(mesh);
}

/**
 * Builds an ultra-thin 3D rig/guide skeleton (thin bone rods, lines, small joint markers, and wireframe head/root cues)
 * paired with generous invisible raycast collider hitboxes for effortless part selection.
 */
export function buildEntitySkeletonHierarchy(
  root: THREE.Group,
  params: SkeletonBuildParams,
): SkeletonBuildResult {
  const pivotNodes = new Map<string, THREE.Group>();
  const pickTargets: THREE.Mesh[] = [];
  const {
    components,
    poseRotations,
    selectedComponentId,
    isolatedComponentId,
    hiddenGroups,
    workspaceMode,
    tutorialHighlightId = null,
    tutorialSecondaryIds = [],
  } = params;

  if (components.length === 0) {
    return { pivotNodes, pickTargets };
  }

  // Invisible raycast-only collider material: visible stays true so THREE.Raycaster hits it,
  // while colorWrite=false + opacity=0 + depthWrite=false ensures zero visual rendering.
  const hitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  const secondarySet = new Set(tutorialSecondaryIds);
  const byId = new Map(components.map((c) => [c.id, c]));
  const ordered = orderComponentsTopologically(components);
  const applyPose = workspaceMode === 'rig_test' || workspaceMode === 'assembly';

  for (const comp of ordered) {
    const pivotNode = new THREE.Group();
    pivotNode.name = `skel_${comp.name}`;
    pivotNode.userData.componentId = comp.id;

    const parentComp = comp.parentId ? byId.get(comp.parentId) ?? null : null;
    const parentPivot = parentComp ? parentComp.pivot : { x: 0, y: 0, z: 0 };

    pivotNode.position.set(
      comp.pivot.x - parentPivot.x + (applyPose ? comp.localOffset.x : 0),
      comp.pivot.y - parentPivot.y + (applyPose ? comp.localOffset.y : 0),
      comp.pivot.z - parentPivot.z + (applyPose ? comp.localOffset.z : 0),
    );

    if (applyPose) {
      const pose = clampJointRotation(
        comp,
        poseRotations[comp.id] ?? { x: 0, y: 0, z: 0 },
      );
      pivotNode.rotation.order = 'YXZ';
      pivotNode.rotation.set(
        THREE.MathUtils.degToRad(comp.orientation.x + pose.x),
        THREE.MathUtils.degToRad(comp.orientation.y + pose.y),
        THREE.MathUtils.degToRad(comp.orientation.z + pose.z),
      );
      pivotNode.scale.set(comp.localScale.x, comp.localScale.y, comp.localScale.z);
    }

    const parentNode =
      comp.parentId && pivotNodes.has(comp.parentId)
        ? pivotNodes.get(comp.parentId)!
        : root;
    parentNode.add(pivotNode);
    pivotNodes.set(comp.id, pivotNode);

    if (!isSkeletonComponentVisible(comp, byId, hiddenGroups, isolatedComponentId)) {
      continue;
    }

    const isSelected = comp.id === selectedComponentId;
    const tutorialRole: 'none' | 'primary' | 'secondary' =
      tutorialHighlightId === comp.id
        ? 'primary'
        : secondarySet.has(comp.id)
          ? 'secondary'
          : 'none';

    const rodBaseColor =
      comp.side === 'left'
        ? 0x93c5fd
        : comp.side === 'right'
          ? 0xd8b4fe
          : 0xcbd5e1;
    const rodMat = createRigGuideMaterial(rodBaseColor, isSelected, tutorialRole, 0.36, 0.25);
    const wireAccentMat = createRigGuideMaterial(0x64748b, isSelected, tutorialRole, 0.4, 0.25);
    const jointMat = createRigGuideMaterial(
      comp.side === 'left'
        ? 0x38bdf8
        : comp.side === 'right'
          ? 0xc084fc
          : 0x34d399,
      isSelected,
      tutorialRole,
      0.28,
      0.35,
    );
    const ringMat = createRigGuideMaterial(0x94a3b8, isSelected, tutorialRole, 0.35, 0.35);
    const lineMat = createRigLineMaterial(rodBaseColor, isSelected, tutorialRole);

    const p = comp.pivot;

    switch (comp.id) {
      case 'hum_root': {
        addVisibleWireMesh(
          pivotNode,
          new THREE.TorusGeometry(2.25, 0.045, 6, 32),
          wireAccentMat,
          comp.id,
          [0, 0.05, 0],
          [-Math.PI / 2, 0, 0],
          pickTargets,
        );
        const crossPts = [
          new THREE.Vector3(-2.25, 0.05, 0),
          new THREE.Vector3(2.25, 0.05, 0),
          new THREE.Vector3(0, 0.05, -2.25),
          new THREE.Vector3(0, 0.05, 2.95),
        ];
        const crossLine = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(crossPts),
          lineMat,
        );
        crossLine.raycast = () => {};
        crossLine.userData.componentId = comp.id;
        crossLine.userData.isSkeletonSegment = true;
        pivotNode.add(crossLine);

        addJointDot(pivotNode, p, [0, 0.16, 0], 0.24, jointMat, comp.id, pickTargets);
        addHitboxCylinder(
          pivotNode,
          p,
          [0, 0, 0],
          [0, 0.6, 0],
          2.4,
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_pelvis': {
        addJointDot(pivotNode, p, [0, 11, 0], 0.27, jointMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 11, 0], [0, 13, 0], 0.11, rodMat, lineMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 11, 0], [2.5, 11, 0.5], 0.095, rodMat, lineMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 11, 0], [-2.5, 11, 0.5], 0.095, rodMat, lineMat, comp.id, pickTargets);
        addHitboxBox(pivotNode, p, [0, 11.9, 0.2], [5.8, 2.3, 2.2], hitboxMat, comp.id, pickTargets);
        break;
      }

      case 'hum_spine': {
        addJointDot(pivotNode, p, [0, 13, 0], 0.32, jointMat, comp.id, pickTargets, {
          radius: 0.52,
          rot: [Math.PI / 2, 0, 0],
          mat: ringMat,
        });
        addHitboxSphere(pivotNode, p, [0, 13, 0], 1.1, hitboxMat, comp.id, pickTargets);
        break;
      }

      case 'hum_chest': {
        // Central spine axis + clavicle yoke + minimal ribcage crossbar & +Z direction tick
        addBoneRod(pivotNode, p, [0, 13, 0], [0, 20, 0], 0.115, rodMat, lineMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 18.5, 0], [4, 18.5, 0.5], 0.095, rodMat, lineMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 18.5, 0], [-4, 18.5, 0.5], 0.095, rodMat, lineMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [-2.6, 16.0, 0], [2.6, 16.0, 0], 0.065, wireAccentMat, lineMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 17.8, 0], [0, 17.8, 1.35], 0.06, wireAccentMat, lineMat, comp.id, pickTargets);
        addJointDot(pivotNode, p, [0, 18.5, 0], 0.22, jointMat, comp.id, pickTargets);
        addHitboxBox(pivotNode, p, [0, 16.5, 0.2], [6.4, 6.4, 2.4], hitboxMat, comp.id, pickTargets);
        break;
      }

      case 'hum_neck': {
        addJointDot(pivotNode, p, [0, 20, 0], 0.26, jointMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 20, 0], [0, 21, 0], 0.095, rodMat, lineMat, comp.id, pickTargets);
        addHitboxCylinder(
          pivotNode,
          p,
          [0, 19.9, 0],
          [0, 21.1, 0],
          1.0,
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_head': {
        addJointDot(pivotNode, p, [0, 21, 0], 0.26, jointMat, comp.id, pickTargets);
        addBoneRod(pivotNode, p, [0, 21, 0], [0, 26.8, 0], 0.09, rodMat, lineMat, comp.id, pickTargets);
        addJointDot(pivotNode, p, [0, 26.8, 0], 0.17, jointMat, comp.id, pickTargets);

        // Minimalist wireframe cranium halo rings (zero solid volume)
        addVisibleWireMesh(
          pivotNode,
          new THREE.TorusGeometry(2.15, 0.05, 8, 32),
          rodMat,
          comp.id,
          [0 - p.x, 24.0 - p.y, 0 - p.z],
          [Math.PI / 2, 0, 0],
          pickTargets,
        );
        addVisibleWireMesh(
          pivotNode,
          new THREE.TorusGeometry(2.15, 0.045, 8, 32),
          wireAccentMat,
          comp.id,
          [0 - p.x, 24.0 - p.y, 0 - p.z],
          [0, Math.PI / 2, 0],
          pickTargets,
        );
        // Tiny +Z forward face/nose tick
        addBoneRod(pivotNode, p, [0, 24.0, 2.15], [0, 24.0, 2.85], 0.055, wireAccentMat, lineMat, comp.id, pickTargets);
        addJointDot(pivotNode, p, [0, 24.0, 2.85], 0.12, jointMat, comp.id, pickTargets);

        addHitboxSphere(pivotNode, p, [0, 24.0, 0], 2.65, hitboxMat, comp.id, pickTargets);
        break;
      }

      case 'hum_left_shoulder':
      case 'hum_right_shoulder': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addJointDot(pivotNode, p, [sgn * 4, 18.5, 0.5], 0.26, jointMat, comp.id, pickTargets);
        addBoneRod(
          pivotNode,
          p,
          [sgn * 4, 18.5, 0.5],
          [sgn * 6, 18, 0],
          0.095,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addJointDot(pivotNode, p, [sgn * 6, 18, 0], 0.29, jointMat, comp.id, pickTargets);
        addHitboxCylinder(
          pivotNode,
          p,
          [sgn * 4, 18.5, 0.5],
          [sgn * 6, 18, 0],
          1.1,
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_left_upper_arm':
      case 'hum_right_upper_arm': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addBoneRod(
          pivotNode,
          p,
          [sgn * 6, 18, 0],
          [sgn * 10, 18, 0],
          0.1,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addHitboxCylinder(
          pivotNode,
          p,
          [sgn * 6, 18, 0],
          [sgn * 10, 18, 0],
          1.05,
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_left_elbow':
      case 'hum_right_elbow': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addJointDot(pivotNode, p, [sgn * 10, 18, 0], 0.29, jointMat, comp.id, pickTargets, {
          radius: 0.45,
          rot: [0, 0, 0],
          mat: ringMat,
        });
        addHitboxSphere(pivotNode, p, [sgn * 10, 18, 0], 1.05, hitboxMat, comp.id, pickTargets);
        break;
      }

      case 'hum_left_forearm':
      case 'hum_right_forearm': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addBoneRod(
          pivotNode,
          p,
          [sgn * 10, 18, 0],
          [sgn * 14, 18, 0.5],
          0.09,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addHitboxCylinder(
          pivotNode,
          p,
          [sgn * 10, 18, 0],
          [sgn * 14, 18, 0.5],
          1.0,
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_left_hand':
      case 'hum_right_hand': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addJointDot(pivotNode, p, [sgn * 14, 18, 0.5], 0.25, jointMat, comp.id, pickTargets);
        addBoneRod(
          pivotNode,
          p,
          [sgn * 14, 18, 0.5],
          [sgn * 16.2, 18, 0.5],
          0.08,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addJointDot(pivotNode, p, [sgn * 16.2, 18, 0.5], 0.19, jointMat, comp.id, pickTargets);
        // Thin thumb direction tick (+Z)
        addBoneRod(
          pivotNode,
          p,
          [sgn * 14.4, 18, 0.5],
          [sgn * 14.9, 18.05, 1.45],
          0.06,
          wireAccentMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addJointDot(pivotNode, p, [sgn * 14.9, 18.05, 1.45], 0.12, jointMat, comp.id, pickTargets);
        addHitboxBox(
          pivotNode,
          p,
          [sgn * 15.1, 18, 0.7],
          [2.6, 1.8, 2.2],
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_left_hip':
      case 'hum_right_hip': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addJointDot(pivotNode, p, [sgn * 2.5, 11, 0.5], 0.31, jointMat, comp.id, pickTargets, {
          radius: 0.48,
          rot: [Math.PI / 2, 0, 0],
          mat: ringMat,
        });
        addHitboxSphere(pivotNode, p, [sgn * 2.5, 11, 0.5], 1.1, hitboxMat, comp.id, pickTargets);
        break;
      }

      case 'hum_left_upper_leg':
      case 'hum_right_upper_leg': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addBoneRod(
          pivotNode,
          p,
          [sgn * 2.5, 11, 0.5],
          [sgn * 2.5, 6, 0.5],
          0.105,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addHitboxCylinder(
          pivotNode,
          p,
          [sgn * 2.5, 11, 0.5],
          [sgn * 2.5, 6, 0.5],
          1.15,
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_left_knee':
      case 'hum_right_knee': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addJointDot(pivotNode, p, [sgn * 2.5, 6, 0.5], 0.3, jointMat, comp.id, pickTargets, {
          radius: 0.46,
          rot: [0, Math.PI / 2, 0],
          mat: ringMat,
        });
        addHitboxSphere(pivotNode, p, [sgn * 2.5, 6, 0.5], 1.1, hitboxMat, comp.id, pickTargets);
        break;
      }

      case 'hum_left_lower_leg':
      case 'hum_right_lower_leg': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addBoneRod(
          pivotNode,
          p,
          [sgn * 2.5, 6, 0.5],
          [sgn * 2.5, 2, 0.5],
          0.095,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addHitboxCylinder(
          pivotNode,
          p,
          [sgn * 2.5, 6, 0.5],
          [sgn * 2.5, 2, 0.5],
          1.05,
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      case 'hum_left_foot':
      case 'hum_right_foot': {
        const sgn = comp.side === 'left' ? 1 : -1;
        addJointDot(pivotNode, p, [sgn * 2.5, 2, 0.5], 0.26, jointMat, comp.id, pickTargets);
        addBoneRod(
          pivotNode,
          p,
          [sgn * 2.5, 2, 0.5],
          [sgn * 2.5, 0.2, 0.2],
          0.085,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addJointDot(pivotNode, p, [sgn * 2.5, 0.2, 0.2], 0.16, jointMat, comp.id, pickTargets);
        addBoneRod(
          pivotNode,
          p,
          [sgn * 2.5, 0.2, 0.2],
          [sgn * 2.5, 0.2, 2.8],
          0.085,
          rodMat,
          lineMat,
          comp.id,
          pickTargets,
        );
        addJointDot(pivotNode, p, [sgn * 2.5, 0.2, 2.8], 0.19, jointMat, comp.id, pickTargets);
        addHitboxBox(
          pivotNode,
          p,
          [sgn * 2.5, 1.0, 1.3],
          [2.2, 2.0, 3.2],
          hitboxMat,
          comp.id,
          pickTargets,
        );
        break;
      }

      default: {
        // Custom user-added parts/joints: thin rod from pivot to guide center or clean joint marker
        addJointDot(pivotNode, p, [p.x, p.y, p.z], 0.26, jointMat, comp.id, pickTargets, {
          radius: 0.42,
          rot: [Math.PI / 2, 0, 0],
          mat: ringMat,
        });
        if (comp.guideBounds) {
          const min = comp.guideBounds.min;
          const max = comp.guideBounds.max;
          const cx = (min.x + max.x) / 2;
          const cy = (min.y + max.y) / 2;
          const cz = (min.z + max.z) / 2;
          addBoneRod(
            pivotNode,
            p,
            [p.x, p.y, p.z],
            [cx, cy, cz],
            0.085,
            rodMat,
            lineMat,
            comp.id,
            pickTargets,
          );
          addJointDot(pivotNode, p, [cx, cy, cz], 0.17, jointMat, comp.id, pickTargets);
          addHitboxBox(
            pivotNode,
            p,
            [cx, cy, cz],
            [
              Math.max(1.2, max.x - min.x),
              Math.max(1.2, max.y - min.y),
              Math.max(1.2, max.z - min.z),
            ],
            hitboxMat,
            comp.id,
            pickTargets,
          );
        } else {
          addHitboxSphere(pivotNode, p, [p.x, p.y, p.z], 1.0, hitboxMat, comp.id, pickTargets);
        }
        break;
      }
    }
  }

  return { pivotNodes, pickTargets };
}
