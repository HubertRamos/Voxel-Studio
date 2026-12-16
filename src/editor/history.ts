import type {
  EntityComponent,
  MfsAnchorPoint,
  MfsGroup,
  MfsLayer,
  MfsMaterial,
  VoxelBlock,
} from '../types/voxel';
import {
  createBlockMapFromList,
  serializeBlockMap,
  type BlockMap,
} from '../voxel/voxelStore';
import { cloneAnchorPoint, cloneComponent } from '../entity/componentSystem';

export interface HistorySnapshot {
  blocks: VoxelBlock[];
  groups: MfsGroup[];
  layers: MfsLayer[];
  materials: MfsMaterial[];
  selectedIds: string[];
  components: EntityComponent[];
  anchors: MfsAnchorPoint[];
}

export interface EditorHistory {
  past: HistorySnapshot[];
  present: HistorySnapshot;
  future: HistorySnapshot[];
  maxEntries: number;
}

export function createSnapshot(
  map: BlockMap,
  groups: MfsGroup[],
  layers: MfsLayer[],
  materials: MfsMaterial[],
  selectedIds: string[],
  components: EntityComponent[] = [],
  anchors: MfsAnchorPoint[] = [],
): HistorySnapshot {
  return {
    blocks: serializeBlockMap(map),
    groups: groups.map((g) => ({ ...g })),
    layers: layers.map((l) => ({ ...l })),
    materials: materials.map((m) => ({ ...m })),
    selectedIds: [...selectedIds],
    components: components.map(cloneComponent),
    anchors: anchors.map(cloneAnchorPoint),
  };
}

export function createHistory(
  initialMap: BlockMap,
  initialGroups: MfsGroup[],
  initialLayers: MfsLayer[],
  initialMaterials: MfsMaterial[],
  initialSelectedIds: string[] = [],
  maxEntries = 100,
  initialComponents: EntityComponent[] = [],
  initialAnchors: MfsAnchorPoint[] = [],
): EditorHistory {
  return {
    past: [],
    present: createSnapshot(
      initialMap,
      initialGroups,
      initialLayers,
      initialMaterials,
      initialSelectedIds,
      initialComponents,
      initialAnchors,
    ),
    future: [],
    maxEntries,
  };
}

export function pushHistory(
  history: EditorHistory,
  nextMap: BlockMap,
  nextGroups: MfsGroup[],
  nextLayers: MfsLayer[],
  nextMaterials: MfsMaterial[],
  nextSelectedIds: string[],
  nextComponents: EntityComponent[] = history.present.components,
  nextAnchors: MfsAnchorPoint[] = history.present.anchors,
): EditorHistory {
  const nextSnapshot = createSnapshot(
    nextMap,
    nextGroups,
    nextLayers,
    nextMaterials,
    nextSelectedIds,
    nextComponents,
    nextAnchors,
  );
  const nextPast = [...history.past, history.present];
  if (nextPast.length > history.maxEntries) {
    nextPast.shift();
  }
  return {
    ...history,
    past: nextPast,
    present: nextSnapshot,
    future: [],
  };
}

export interface HistoryRestoreResult {
  history: EditorHistory;
  map: BlockMap;
  groups: MfsGroup[];
  layers: MfsLayer[];
  materials: MfsMaterial[];
  selectedIds: string[];
  components: EntityComponent[];
  anchors: MfsAnchorPoint[];
  didChange: boolean;
}

function hydrateSnapshot(snap: HistorySnapshot): Omit<HistoryRestoreResult, 'history' | 'didChange'> {
  return {
    map: createBlockMapFromList(snap.blocks),
    groups: snap.groups.map((g) => ({ ...g })),
    layers: snap.layers.map((l) => ({ ...l })),
    materials: snap.materials.map((m) => ({ ...m })),
    selectedIds: [...snap.selectedIds],
    components: snap.components.map(cloneComponent),
    anchors: snap.anchors.map(cloneAnchorPoint),
  };
}

export function undoHistory(history: EditorHistory): HistoryRestoreResult {
  if (history.past.length === 0) {
    return {
      history,
      ...hydrateSnapshot(history.present),
      didChange: false,
    };
  }

  const previous = history.past[history.past.length - 1];
  const nextPast = history.past.slice(0, -1);
  const nextFuture = [history.present, ...history.future];

  return {
    history: {
      ...history,
      past: nextPast,
      present: previous,
      future: nextFuture,
    },
    ...hydrateSnapshot(previous),
    didChange: true,
  };
}

export function redoHistory(history: EditorHistory): HistoryRestoreResult {
  if (history.future.length === 0) {
    return {
      history,
      ...hydrateSnapshot(history.present),
      didChange: false,
    };
  }

  const next = history.future[0];
  const nextFuture = history.future.slice(1);
  const nextPast = [...history.past, history.present];

  return {
    history: {
      ...history,
      past: nextPast,
      present: next,
      future: nextFuture,
    },
    ...hydrateSnapshot(next),
    didChange: true,
  };
}

export function canUndo(history: EditorHistory): boolean {
  return history.past.length > 0;
}

export function canRedo(history: EditorHistory): boolean {
  return history.future.length > 0;
}
