import type {
  AiGeneratedVoxelResult,
} from './types';
import { filterAiResultByGroups } from './voxelBlueprintCompiler';
import type {
  MfsAnchorPoint,
  MfsGroup,
  MfsMaterial,
  VoxelBlock,
  VoxelCoord,
} from '../types/voxel';
import {
  cloneBlockMap,
  computeModelBounds,
  findOverlappingBlock,
  generateBlockId,
  isBlockWithinBounds,
  type BlockMap,
} from '../voxel/voxelStore';

export interface MergeAiResultOutput {
  nextMap: BlockMap;
  nextGroups: MfsGroup[];
  nextMaterials: MfsMaterial[];
  nextAnchors: MfsAnchorPoint[];
  importedBlockIds: string[];
  offsetApplied: VoxelCoord;
}

export function mergeAiResultIntoScene(params: {
  existingBlocks: BlockMap;
  existingGroups: MfsGroup[];
  existingMaterials: MfsMaterial[];
  existingAnchors: MfsAnchorPoint[];
  activeLayerId: string;
  result: AiGeneratedVoxelResult;
  selectedGroupIds?: string[];
}): MergeAiResultOutput {
  const {
    existingBlocks,
    existingGroups,
    existingMaterials,
    existingAnchors,
    activeLayerId,
    result,
    selectedGroupIds,
  } = params;

  const filtered =
    selectedGroupIds && selectedGroupIds.length > 0
      ? filterAiResultByGroups(result, selectedGroupIds)
      : {
          blocks: result.blocks,
          groups: result.groups,
          materials: result.materials,
          anchors: result.anchors,
        };

  // Remap colliding group IDs cleanly
  const existingGroupIds = new Set(existingGroups.map((g) => g.id));
  const groupIdMap = new Map<string, string>();
  const appendedGroups: MfsGroup[] = [];
  for (const g of filtered.groups) {
    let targetId = g.id;
    if (existingGroupIds.has(targetId)) {
      targetId = `${g.id}_ai_${Date.now().toString(36).slice(-4)}`;
    }
    existingGroupIds.add(targetId);
    groupIdMap.set(g.id, targetId);
    appendedGroups.push({
      ...g,
      id: targetId,
      layerId: activeLayerId,
    });
  }

  // Merge missing materials
  const existingMatIds = new Set(existingMaterials.map((m) => m.id));
  const nextMaterials = [...existingMaterials];
  for (const mat of filtered.materials) {
    if (!existingMatIds.has(mat.id)) {
      existingMatIds.add(mat.id);
      nextMaterials.push({ ...mat });
    }
  }

  // Choose collision-free offset if existing scene already occupies the origin
  const incomingMap = new Map<string, VoxelBlock>();
  for (const b of filtered.blocks) {
    incomingMap.set(b.id, b);
  }
  const existingBounds = computeModelBounds(existingBlocks);
  const incomingBounds = computeModelBounds(incomingMap);

  const candidateOffsets: VoxelCoord[] = [{ x: 0, y: 0, z: 0 }];
  if (existingBlocks.size > 0 && existingBounds && incomingBounds) {
    const rightX = Math.ceil(existingBounds.maxX - incomingBounds.minX + 2);
    const leftX = Math.floor(existingBounds.minX - incomingBounds.maxX - 2);
    const frontZ = Math.ceil(existingBounds.maxZ - incomingBounds.minZ + 2);
    const backZ = Math.floor(existingBounds.minZ - incomingBounds.maxZ - 2);
    candidateOffsets.push(
      { x: rightX, y: 0, z: 0 },
      { x: leftX, y: 0, z: 0 },
      { x: 0, y: 0, z: frontZ },
      { x: 0, y: 0, z: backZ },
    );
  }

  let chosenOffset: VoxelCoord = { x: 0, y: 0, z: 0 };
  for (const offset of candidateOffsets) {
    const allFitAndClear = filtered.blocks.every((b) => {
      const shifted: VoxelBlock = {
        ...b,
        x: b.x + offset.x,
        y: b.y + offset.y,
        z: b.z + offset.z,
      };
      return isBlockWithinBounds(shifted) && !findOverlappingBlock(existingBlocks, shifted);
    });
    if (allFitAndClear) {
      chosenOffset = offset;
      break;
    }
  }

  const nextMap = cloneBlockMap(existingBlocks);
  const importedBlockIds: string[] = [];

  for (const b of filtered.blocks) {
    const candidate: VoxelBlock = {
      ...b,
      id: generateBlockId(),
      x: b.x + chosenOffset.x,
      y: b.y + chosenOffset.y,
      z: b.z + chosenOffset.z,
      layerId: activeLayerId,
      ...(b.groupId && groupIdMap.has(b.groupId)
        ? { groupId: groupIdMap.get(b.groupId) }
        : {}),
    };
    if (!isBlockWithinBounds(candidate) || findOverlappingBlock(nextMap, candidate)) {
      continue;
    }
    nextMap.set(candidate.id, candidate);
    importedBlockIds.push(candidate.id);
  }

  const existingAnchorIds = new Set(existingAnchors.map((a) => a.id));
  const nextAnchors = [...existingAnchors];
  for (const a of filtered.anchors) {
    const nextId = existingAnchorIds.has(a.id)
      ? `${a.id}_${Date.now().toString(36).slice(-4)}`
      : a.id;
    existingAnchorIds.add(nextId);
    nextAnchors.push({
      ...a,
      id: nextId,
      position: {
        x: a.position.x + chosenOffset.x,
        y: a.position.y + chosenOffset.y,
        z: a.position.z + chosenOffset.z,
      },
    });
  }

  return {
    nextMap,
    nextGroups: [...existingGroups, ...appendedGroups],
    nextMaterials,
    nextAnchors,
    importedBlockIds,
    offsetApplied: chosenOffset,
  };
}
