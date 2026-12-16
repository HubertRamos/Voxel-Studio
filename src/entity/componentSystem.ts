import type {
  EntityComponent,
  JointAxesConfig,
  JointRotationLimits,
  MfsAnchorPoint,
  MfsGroup,
  MfsJoint,
  MfsSkeleton,
  Vector3Tuple,
  VoxelBlock,
} from '../types/voxel';
import type { BlockMap } from '../voxel/voxelStore';

export function createDefaultAxes(): JointAxesConfig {
  return { x: true, y: true, z: true };
}

export function createDefaultLimits(
  overrides?: Partial<JointRotationLimits>,
): JointRotationLimits {
  return {
    x: overrides?.x ? { ...overrides.x } : { min: -180, max: 180 },
    y: overrides?.y ? { ...overrides.y } : { min: -180, max: 180 },
    z: overrides?.z ? { ...overrides.z } : { min: -180, max: 180 },
  };
}

export function cloneComponent(c: EntityComponent): EntityComponent {
  return {
    ...c,
    ...(c.displayName ? { displayName: c.displayName } : {}),
    pivot: { ...c.pivot },
    localOffset: { ...c.localOffset },
    orientation: { ...c.orientation },
    localScale: { ...c.localScale },
    enabledAxes: { ...c.enabledAxes },
    rotationLimits: {
      x: { ...c.rotationLimits.x },
      y: { ...c.rotationLimits.y },
      z: { ...c.rotationLimits.z },
    },
    guideBounds: c.guideBounds
      ? {
          min: { ...c.guideBounds.min },
          max: { ...c.guideBounds.max },
        }
      : null,
    tags: c.tags ? [...c.tags] : undefined,
  };
}

export function cloneAnchorPoint(a: MfsAnchorPoint): MfsAnchorPoint {
  return {
    ...a,
    position: { ...a.position },
    ...(a.rotation ? { rotation: { ...a.rotation } } : {}),
    ...(a.direction ? { direction: { ...a.direction } } : {}),
  };
}

export function generateComponentId(prefix = 'cmp'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getComponentDisplayName(
  comp: Pick<EntityComponent, 'name' | 'displayName'>,
): string {
  return comp.displayName?.trim() || comp.name;
}

export function findComponentByGroupId(
  components: EntityComponent[],
  groupId: string | undefined | null,
  groups?: MfsGroup[],
): EntityComponent | null {
  if (!groupId) return null;
  if (groups) {
    const grp = groups.find((g) => g.id === groupId);
    if (grp) {
      if (grp.jointComponentId === null) return null;
      if (typeof grp.jointComponentId === 'string') {
        const bound = components.find((c) => c.id === grp.jointComponentId);
        if (bound) return bound;
      }
    }
  }
  return components.find((c) => c.groupId === groupId) ?? null;
}

export function setComponentsVisibility(
  components: EntityComponent[],
  componentIds: Iterable<string>,
  visible: boolean,
): EntityComponent[] {
  const idSet = new Set(componentIds);
  if (idSet.size === 0) return components;
  return components.map((c) => (idSet.has(c.id) ? { ...c, visible } : c));
}

export function restoreAllComponentsVisibility(
  components: EntityComponent[],
): EntityComponent[] {
  return components.map((c) => (c.visible ? c : { ...c, visible: true }));
}

export function filterBlockIdsForGroup(
  blockMap: BlockMap,
  ids: string[],
  groupId: string | null | undefined,
): string[] {
  if (!groupId) return ids;
  return ids.filter((id) => blockMap.get(id)?.groupId === groupId);
}

export interface ResolvedBlockBinding {
  primaryComponentId: string | null;
  secondaryComponentId: string | null;
  secondaryWeight: number;
  source: 'block' | 'group' | 'unbound';
}

export function resolveBlockBinding(
  block: Pick<
    VoxelBlock,
    'groupId' | 'jointComponentId' | 'secondaryJointComponentId' | 'secondaryWeight'
  >,
  components: EntityComponent[],
  groups: MfsGroup[] = [],
  componentByIdInput?: Map<string, EntityComponent>,
  componentByGroupIdInput?: Map<string, EntityComponent>,
  groupByIdInput?: Map<string, MfsGroup>,
): ResolvedBlockBinding {
  const componentById =
    componentByIdInput ?? new Map(components.map((c) => [c.id, c]));
  const componentByGroupId =
    componentByGroupIdInput ?? new Map(components.map((c) => [c.groupId, c]));
  const groupById = groupByIdInput ?? new Map(groups.map((g) => [g.id, g]));

  const grp = block.groupId ? groupById.get(block.groupId) ?? null : null;

  let primaryComponentId: string | null = null;
  let source: ResolvedBlockBinding['source'] = 'unbound';

  if (block.jointComponentId === null) {
    primaryComponentId = null;
    source = 'unbound';
  } else if (typeof block.jointComponentId === 'string') {
    if (componentById.has(block.jointComponentId)) {
      primaryComponentId = block.jointComponentId;
      source = 'block';
    }
  } else if (block.groupId) {
    if (grp) {
      if (grp.jointComponentId === null) {
        primaryComponentId = null;
        source = 'unbound';
      } else if (
        typeof grp.jointComponentId === 'string' &&
        componentById.has(grp.jointComponentId)
      ) {
        primaryComponentId = grp.jointComponentId;
        source = 'group';
      } else {
        const owner = componentByGroupId.get(block.groupId) ?? null;
        if (owner) {
          primaryComponentId = owner.id;
          source = 'group';
        }
      }
    } else {
      const owner = componentByGroupId.get(block.groupId) ?? null;
      if (owner) {
        primaryComponentId = owner.id;
        source = 'group';
      }
    }
  }

  const rawSecId =
    block.secondaryJointComponentId !== undefined
      ? block.secondaryJointComponentId
      : grp?.secondaryJointComponentId ?? null;
  const secondaryComponentId =
    typeof rawSecId === 'string' &&
    rawSecId !== primaryComponentId &&
    componentById.has(rawSecId)
      ? rawSecId
      : null;

  const rawWeight =
    typeof block.secondaryWeight === 'number' && Number.isFinite(block.secondaryWeight)
      ? block.secondaryWeight
      : typeof grp?.secondaryWeight === 'number' && Number.isFinite(grp.secondaryWeight)
        ? grp.secondaryWeight
        : 0;
  const secondaryWeight =
    secondaryComponentId !== null ? Math.max(0, Math.min(1, rawWeight)) : 0;

  return {
    primaryComponentId,
    secondaryComponentId,
    secondaryWeight,
    source,
  };
}

export function resolveBlockJointComponentId(
  block: Pick<
    VoxelBlock,
    'groupId' | 'jointComponentId' | 'secondaryJointComponentId' | 'secondaryWeight'
  >,
  components: EntityComponent[],
  groups: MfsGroup[] = [],
): string | null {
  return resolveBlockBinding(block, components, groups).primaryComponentId;
}

export function getGroupsBoundToComponent(
  groups: MfsGroup[],
  components: EntityComponent[],
  componentId: string,
): MfsGroup[] {
  const comp = components.find((c) => c.id === componentId) ?? null;
  return groups.filter((g) => {
    if (g.jointComponentId === null) return false;
    if (typeof g.jointComponentId === 'string') {
      return g.jointComponentId === componentId;
    }
    return comp ? g.id === comp.groupId : false;
  });
}

export function isGroupBoundToComponent(
  group: MfsGroup | undefined | null,
  component: EntityComponent | undefined | null,
): boolean {
  if (!group || !component) return false;
  if (group.jointComponentId === null) return false;
  if (typeof group.jointComponentId === 'string') {
    return group.jointComponentId === component.id;
  }
  return group.id === component.groupId;
}

export function filterBlockIdsForComponent(
  blockMap: BlockMap,
  ids: string[],
  componentId: string | null | undefined,
  components: EntityComponent[],
  groups: MfsGroup[],
): string[] {
  if (!componentId) return ids;
  const compById = new Map(components.map((c) => [c.id, c]));
  const compByGrp = new Map(components.map((c) => [c.groupId, c]));
  const grpById = new Map(groups.map((g) => [g.id, g]));
  return ids.filter((id) => {
    const blk = blockMap.get(id);
    if (!blk) return false;
    const resolved = resolveBlockBinding(
      blk,
      components,
      groups,
      compById,
      compByGrp,
      grpById,
    );
    return resolved.primaryComponentId === componentId;
  });
}

export function createEntityComponent(params: {
  id?: string;
  name: string;
  displayName?: string;
  parentId?: string | null;
  groupId?: string;
  kind?: EntityComponent['kind'];
  side?: EntityComponent['side'];
  mirrorComponentId?: string | null;
  pivot?: Vector3Tuple;
  localOffset?: Vector3Tuple;
  orientation?: Vector3Tuple;
  localScale?: Vector3Tuple;
  enabledAxes?: JointAxesConfig;
  rotationLimits?: JointRotationLimits;
  guideBounds?: EntityComponent['guideBounds'];
  visible?: boolean;
  locked?: boolean;
  tags?: string[];
}): EntityComponent {
  const id = params.id || generateComponentId('cmp');
  const groupId = params.groupId || `grp_${id}`;
  const cleanName = params.name.trim() || 'Componente';
  const cleanDisplay = params.displayName?.trim();
  return {
    id,
    name: cleanName,
    ...(cleanDisplay ? { displayName: cleanDisplay } : {}),
    parentId: params.parentId ?? null,
    groupId,
    kind: params.kind ?? 'joint',
    side: params.side ?? 'center',
    mirrorComponentId: params.mirrorComponentId ?? null,
    pivot: params.pivot ? { ...params.pivot } : { x: 0, y: 0, z: 0 },
    localOffset: params.localOffset ? { ...params.localOffset } : { x: 0, y: 0, z: 0 },
    orientation: params.orientation ? { ...params.orientation } : { x: 0, y: 0, z: 0 },
    localScale: params.localScale ? { ...params.localScale } : { x: 1, y: 1, z: 1 },
    enabledAxes: params.enabledAxes ? { ...params.enabledAxes } : createDefaultAxes(),
    rotationLimits: createDefaultLimits(params.rotationLimits),
    guideBounds: params.guideBounds
      ? { min: { ...params.guideBounds.min }, max: { ...params.guideBounds.max } }
      : null,
    visible: params.visible ?? true,
    locked: params.locked ?? false,
    tags: params.tags ? [...params.tags] : undefined,
  };
}

/**
 * Ensures every component has a matching MfsGroup and keeps visibility/lock/name/parent synced.
 */
export function syncGroupsWithComponents(
  existingGroups: MfsGroup[],
  components: EntityComponent[],
): MfsGroup[] {
  const componentByGroupId = new Map<string, EntityComponent>();
  const componentById = new Map<string, EntityComponent>();
  for (const c of components) {
    componentByGroupId.set(c.groupId, c);
    componentById.set(c.id, c);
  }

  const nextGroups: MfsGroup[] = [];
  const seenGroupIds = new Set<string>();

  for (const g of existingGroups) {
    const linked = componentByGroupId.get(g.id);
    if (linked) {
      const parentComp = linked.parentId ? componentById.get(linked.parentId) : null;
      nextGroups.push({
        ...g,
        name: getComponentDisplayName(linked),
        parentId: parentComp ? parentComp.groupId : null,
        visible: linked.visible,
        locked: linked.locked,
        role: linked.kind,
        jointComponentId:
          g.jointComponentId === null
            ? null
            : typeof g.jointComponentId === 'string' && componentById.has(g.jointComponentId)
              ? g.jointComponentId
              : linked.id,
      });
    } else {
      const cleanJointId =
        g.jointComponentId === null
          ? null
          : typeof g.jointComponentId === 'string' && componentById.has(g.jointComponentId)
            ? g.jointComponentId
            : null;
      const cleanSecId =
        typeof g.secondaryJointComponentId === 'string' &&
        g.secondaryJointComponentId !== cleanJointId &&
        componentById.has(g.secondaryJointComponentId)
          ? g.secondaryJointComponentId
          : null;
      nextGroups.push({
        ...g,
        ...(g.jointComponentId !== undefined ? { jointComponentId: cleanJointId } : {}),
        ...(g.secondaryJointComponentId !== undefined
          ? {
              secondaryJointComponentId: cleanSecId,
              secondaryWeight: cleanSecId ? g.secondaryWeight ?? 0.5 : 0,
            }
          : {}),
      });
    }
    seenGroupIds.add(g.id);
  }

  for (const c of components) {
    if (!seenGroupIds.has(c.groupId)) {
      const parentComp = c.parentId ? componentById.get(c.parentId) : null;
      nextGroups.push({
        id: c.groupId,
        name: getComponentDisplayName(c),
        parentId: parentComp ? parentComp.groupId : null,
        visible: c.visible,
        locked: c.locked,
        role: c.kind,
        jointComponentId: c.id,
      });
      seenGroupIds.add(c.groupId);
    }
  }

  return nextGroups;
}

/**
 * Builds MfsJoint[] and MfsSkeleton from the current component hierarchy for .mfs persistence & engine export.
 */
export function buildSkeletonFromComponents(components: EntityComponent[]): {
  joints: MfsJoint[];
  skeleton: MfsSkeleton | null;
} {
  if (components.length === 0) {
    return { joints: [], skeleton: null };
  }

  const joints: MfsJoint[] = components.map((c) => ({
    id: `jnt_${c.id}`,
    name: c.name,
    parentJointId: c.parentId ? `jnt_${c.parentId}` : null,
    componentId: c.id,
    pivot: { ...c.pivot },
    orientation: { ...c.orientation },
    enabledAxes: { ...c.enabledAxes },
    rotationLimits: {
      x: { ...c.rotationLimits.x },
      y: { ...c.rotationLimits.y },
      z: { ...c.rotationLimits.z },
    },
  }));

  const root = components.find((c) => c.parentId === null) ?? components[0];
  return {
    joints,
    skeleton: {
      rootJointId: root ? `jnt_${root.id}` : null,
      joints,
    },
  };
}

/**
 * Prevents cycles when reparenting a component.
 */
export function isDescendantOf(
  components: EntityComponent[],
  candidateChildId: string,
  potentialParentId: string | null,
): boolean {
  if (!potentialParentId) return false;
  if (candidateChildId === potentialParentId) return true;
  const byId = new Map(components.map((c) => [c.id, c]));
  let cur: string | null = potentialParentId;
  const visited = new Set<string>();
  while (cur) {
    if (cur === candidateChildId) return true;
    if (visited.has(cur)) break;
    visited.add(cur);
    cur = byId.get(cur)?.parentId ?? null;
  }
  return false;
}

export function reparentComponent(
  components: EntityComponent[],
  componentId: string,
  newParentId: string | null,
): EntityComponent[] {
  if (isDescendantOf(components, componentId, newParentId)) {
    return components;
  }
  return components.map((c) =>
    c.id === componentId ? { ...c, parentId: newParentId } : c,
  );
}

/**
 * Removes a component and reparents its direct children to its parent (or deletes subtree if cascade=true).
 */
export function removeComponentFromHierarchy(
  components: EntityComponent[],
  componentId: string,
  cascade = false,
): { nextComponents: EntityComponent[]; removedGroupIds: Set<string> } {
  const target = components.find((c) => c.id === componentId);
  if (!target) return { nextComponents: components, removedGroupIds: new Set() };

  const removedIds = new Set<string>([componentId]);
  if (cascade) {
    let added = true;
    while (added) {
      added = false;
      for (const c of components) {
        if (!removedIds.has(c.id) && c.parentId && removedIds.has(c.parentId)) {
          removedIds.add(c.id);
          added = true;
        }
      }
    }
  }

  const removedGroupIds = new Set<string>();
  const nextComponents: EntityComponent[] = [];

  for (const c of components) {
    if (removedIds.has(c.id)) {
      removedGroupIds.add(c.groupId);
      continue;
    }
    if (!cascade && c.parentId === componentId) {
      nextComponents.push({ ...cloneComponent(c), parentId: target.parentId });
    } else {
      nextComponents.push(cloneComponent(c));
    }
  }

  return { nextComponents, removedGroupIds };
}

/**
 * Reorders a component up or down among its siblings while preserving hierarchy order.
 */
export function reorderComponentAmongSiblings(
  components: EntityComponent[],
  componentId: string,
  direction: -1 | 1,
): EntityComponent[] {
  const target = components.find((c) => c.id === componentId);
  if (!target) return components;

  const siblingIndices: number[] = [];
  components.forEach((c, idx) => {
    if (c.parentId === target.parentId) siblingIndices.push(idx);
  });

  const posInSiblings = siblingIndices.findIndex(
    (idx) => components[idx].id === componentId,
  );
  const swapPos = posInSiblings + direction;
  if (posInSiblings < 0 || swapPos < 0 || swapPos >= siblingIndices.length) {
    return components;
  }

  const aIdx = siblingIndices[posInSiblings];
  const bIdx = siblingIndices[swapPos];
  const next = components.map(cloneComponent);
  const temp = next[aIdx];
  next[aIdx] = next[bIdx];
  next[bIdx] = temp;
  return next;
}

/**
 * Returns a topological ordering (parents always before children).
 */
export function orderComponentsTopologically(
  components: EntityComponent[],
): EntityComponent[] {
  const byId = new Map(components.map((c) => [c.id, c]));
  const childrenMap = new Map<string | null, EntityComponent[]>();

  for (const c of components) {
    const parentKey = c.parentId && byId.has(c.parentId) ? c.parentId : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(c);
    childrenMap.set(parentKey, list);
  }

  const ordered: EntityComponent[] = [];
  const visited = new Set<string>();

  const visit = (parentId: string | null) => {
    const children = childrenMap.get(parentId) ?? [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      ordered.push(child);
      visit(child.id);
    }
  };

  visit(null);
  return ordered;
}

/**
 * Splits a global BlockMap into per-groupId BlockMaps + an unassigned BlockMap.
 */
export function partitionBlocksByGroup(blocks: BlockMap): {
  byGroup: Map<string, Map<string, VoxelBlock>>;
  unassigned: Map<string, VoxelBlock>;
} {
  const byGroup = new Map<string, Map<string, VoxelBlock>>();
  const unassigned = new Map<string, VoxelBlock>();

  for (const blk of blocks.values()) {
    if (blk.groupId) {
      let gMap = byGroup.get(blk.groupId);
      if (!gMap) {
        gMap = new Map();
        byGroup.set(blk.groupId, gMap);
      }
      gMap.set(blk.id, blk);
    } else {
      unassigned.set(blk.id, blk);
    }
  }

  return { byGroup, unassigned };
}

/**
 * Partitions blocks by resolved anatomical jointComponentId (supporting primary group,
 * multiple anatomical sub-groups per body part, and per-block binding overrides).
 */
export function partitionBlocksByJointComponent(
  blocks: BlockMap,
  components: EntityComponent[],
  groups: MfsGroup[],
): {
  byComponentId: Map<string, Map<string, VoxelBlock>>;
  unassigned: Map<string, VoxelBlock>;
} {
  const byComponentId = new Map<string, Map<string, VoxelBlock>>();
  const unassigned = new Map<string, VoxelBlock>();

  const compById = new Map(components.map((c) => [c.id, c]));
  const compByGrp = new Map(components.map((c) => [c.groupId, c]));
  const grpById = new Map(groups.map((g) => [g.id, g]));

  for (const blk of blocks.values()) {
    const resolved = resolveBlockBinding(
      blk,
      components,
      groups,
      compById,
      compByGrp,
      grpById,
    );
    if (resolved.primaryComponentId) {
      let cMap = byComponentId.get(resolved.primaryComponentId);
      if (!cMap) {
        cMap = new Map();
        byComponentId.set(resolved.primaryComponentId, cMap);
      }
      cMap.set(blk.id, blk);
    } else {
      unassigned.set(blk.id, blk);
    }
  }

  return { byComponentId, unassigned };
}

export interface JointBindingDiagnostics {
  totalBlocks: number;
  boundBlocks: number;
  unboundBlockIds: string[];
  boundCountByComponent: Map<string, number>;
  boundCountByGroup: Map<string, number>;
}

export function computeJointBindingDiagnostics(
  blocks: BlockMap,
  components: EntityComponent[],
  groups: MfsGroup[],
): JointBindingDiagnostics {
  const compById = new Map(components.map((c) => [c.id, c]));
  const compByGrp = new Map(components.map((c) => [c.groupId, c]));
  const grpById = new Map(groups.map((g) => [g.id, g]));

  const unboundBlockIds: string[] = [];
  const boundCountByComponent = new Map<string, number>();
  const boundCountByGroup = new Map<string, number>();
  let boundBlocks = 0;

  for (const blk of blocks.values()) {
    if (blk.groupId) {
      boundCountByGroup.set(blk.groupId, (boundCountByGroup.get(blk.groupId) ?? 0) + 1);
    }
    const resolved = resolveBlockBinding(
      blk,
      components,
      groups,
      compById,
      compByGrp,
      grpById,
    );
    if (resolved.primaryComponentId) {
      boundBlocks++;
      boundCountByComponent.set(
        resolved.primaryComponentId,
        (boundCountByComponent.get(resolved.primaryComponentId) ?? 0) + 1,
      );
    } else {
      unboundBlockIds.push(blk.id);
    }
  }

  return {
    totalBlocks: blocks.size,
    boundBlocks,
    unboundBlockIds,
    boundCountByComponent,
    boundCountByGroup,
  };
}

/**
 * Replaces all blocks belonging to a component's groupId with new blocks (preserving other parts).
 */
export function replaceComponentGeometry(
  blocks: BlockMap,
  targetGroupId: string,
  replacementBlocks: VoxelBlock[],
): BlockMap {
  const next = new Map<string, VoxelBlock>();
  for (const [id, blk] of blocks.entries()) {
    if (blk.groupId !== targetGroupId) {
      next.set(id, { ...blk });
    }
  }
  for (const blk of replacementBlocks) {
    next.set(blk.id, {
      ...blk,
      groupId: targetGroupId,
    });
  }
  return next;
}
