import type {
  BaseBodyArchetypeId,
  BaseBodyPresetId,
  EntityComponent,
  MfsBaseBodyRecord,
  MfsGroup,
  VoxelBlock,
} from '../types/voxel';
import { DEFAULT_MATERIAL_ID } from '../materials/materials';
import {
  blocksOverlap,
  computeModelBounds,
  findOverlappingBlock,
  generateBlockId,
  isBlockWithinBounds,
  type BlockMap,
} from '../voxel/voxelStore';
import { getEntityTemplate } from './entityTemplates';

export interface BaseBodyBlockBlueprint {
  componentId: string;
  regionLabel: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  materialId?: string;
}

export interface BaseBodyArchetypeInfo {
  id: BaseBodyArchetypeId;
  name: string;
  description: string;
  implemented: boolean;
}

export interface BaseBodyPreset {
  id: BaseBodyPresetId;
  archetypeId: BaseBodyArchetypeId;
  name: string;
  subtitle: string;
  description: string;
  heightVoxels: number;
  /** Optional preset-level material overrides; blocks use DEFAULT_MATERIAL_ID by default */
  buildBlueprints: (baseMaterialId: string) => BaseBodyBlockBlueprint[];
}

export const HUMANOID_ANATOMICAL_REGIONS: Array<{
  key: string;
  label: string;
  componentIds: string[];
}> = [
  { key: 'head', label: 'Cabeça', componentIds: ['hum_head'] },
  { key: 'neck', label: 'Pescoço', componentIds: ['hum_neck'] },
  { key: 'torso', label: 'Tronco', componentIds: ['hum_chest'] },
  {
    key: 'shoulders',
    label: 'Ombros',
    componentIds: ['hum_left_shoulder', 'hum_right_shoulder'],
  },
  {
    key: 'upper_arms',
    label: 'Braços superiores',
    componentIds: ['hum_left_upper_arm', 'hum_right_upper_arm'],
  },
  {
    key: 'forearms',
    label: 'Antebraços',
    componentIds: ['hum_left_forearm', 'hum_right_forearm'],
  },
  {
    key: 'hands',
    label: 'Mãos',
    componentIds: ['hum_left_hand', 'hum_right_hand'],
  },
  { key: 'pelvis', label: 'Pelve', componentIds: ['hum_pelvis'] },
  {
    key: 'thighs',
    label: 'Coxas',
    componentIds: ['hum_left_upper_leg', 'hum_right_upper_leg'],
  },
  {
    key: 'shins',
    label: 'Pernas inferiores',
    componentIds: ['hum_left_lower_leg', 'hum_right_lower_leg'],
  },
  {
    key: 'feet',
    label: 'Pés',
    componentIds: ['hum_left_foot', 'hum_right_foot'],
  },
];

const ARCHETYPE_REGISTRY = new Map<BaseBodyArchetypeId, BaseBodyArchetypeInfo>([
  [
    'humanoid',
    {
      id: 'humanoid',
      name: 'Humanoide',
      description: 'Anatomias bípedes articuladas com tronco, cabeça, braços e pernas.',
      implemented: true,
    },
  ],
  [
    'quadruped',
    {
      id: 'quadruped',
      name: 'Quadrúpede',
      description: 'Estrutura extensível reservada para montarias e feras quadrúpedes.',
      implemented: false,
    },
  ],
  [
    'creature',
    {
      id: 'creature',
      name: 'Criatura / Monstro',
      description: 'Estrutura extensível reservada para monstros e chefes.',
      implemented: false,
    },
  ],
  [
    'animal',
    {
      id: 'animal',
      name: 'Animal',
      description: 'Estrutura extensível reservada para fauna e companheiros.',
      implemented: false,
    },
  ],
  [
    'fantastic',
    {
      id: 'fantastic',
      name: 'Ser Fantástico',
      description: 'Estrutura extensível reservada para seres alados e fantásticos.',
      implemented: false,
    },
  ],
]);

const BASE_BODY_REGISTRY = new Map<BaseBodyPresetId, BaseBodyPreset>();

export function registerBaseBodyArchetype(info: BaseBodyArchetypeInfo): void {
  ARCHETYPE_REGISTRY.set(info.id, info);
}

export function listBaseBodyArchetypes(): BaseBodyArchetypeInfo[] {
  return Array.from(ARCHETYPE_REGISTRY.values());
}

export function registerBaseBodyPreset(preset: BaseBodyPreset): void {
  BASE_BODY_REGISTRY.set(preset.id, preset);
}

export function listBaseBodyPresets(
  archetypeId?: BaseBodyArchetypeId,
): BaseBodyPreset[] {
  const all = Array.from(BASE_BODY_REGISTRY.values());
  if (!archetypeId) return all;
  return all.filter((p) => p.archetypeId === archetypeId);
}

export function getBaseBodyPreset(
  presetId: BaseBodyPresetId,
): BaseBodyPreset | null {
  return BASE_BODY_REGISTRY.get(presetId) ?? null;
}

const SKIN_NEUTRAL = '#d6b394';
const SKIN_SHADE = '#c49d7d';
const TORSO_TUNIC = '#475569';
const PELVIS_BELT = '#334155';
const LIMB_CLOTH = '#3f4c63';
const BOOT_NEUTRAL = '#292524';

registerBaseBodyPreset({
  id: 'humanoid_basic',
  archetypeId: 'humanoid',
  name: 'Corpo Humanoide Básico',
  subtitle: 'Proporções equilibradas (27u)',
  description:
    'Anatomia humanoide padrão com 11 regiões editáveis prontas para escultura, armaduras e vestes.',
  heightVoxels: 27,
  buildBlueprints: (baseMat) => [
    // Pés (y: 0..2)
    { componentId: 'hum_left_foot', regionLabel: 'Pés', x: 1, y: 0, z: -1, w: 2, h: 2, d: 4, color: BOOT_NEUTRAL, materialId: baseMat },
    { componentId: 'hum_right_foot', regionLabel: 'Pés', x: -3, y: 0, z: -1, w: 2, h: 2, d: 4, color: BOOT_NEUTRAL, materialId: baseMat },
    // Pernas inferiores (y: 2..7)
    { componentId: 'hum_left_lower_leg', regionLabel: 'Pernas inferiores', x: 1, y: 2, z: -1, w: 2, h: 5, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_lower_leg', regionLabel: 'Pernas inferiores', x: -3, y: 2, z: -1, w: 2, h: 5, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    // Coxas (y: 7..12)
    { componentId: 'hum_left_upper_leg', regionLabel: 'Coxas', x: 1, y: 7, z: -1, w: 2, h: 5, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_upper_leg', regionLabel: 'Coxas', x: -3, y: 7, z: -1, w: 2, h: 5, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    // Pelve (y: 12..14)
    { componentId: 'hum_pelvis', regionLabel: 'Pelve', x: -3, y: 12, z: -1, w: 6, h: 2, d: 2, color: PELVIS_BELT, materialId: baseMat },
    // Tronco / Abdômen + Peitoral (y: 14..21)
    { componentId: 'hum_chest', regionLabel: 'Tronco', x: -3, y: 14, z: -1, w: 6, h: 3, d: 2, color: TORSO_TUNIC, materialId: baseMat },
    { componentId: 'hum_chest', regionLabel: 'Tronco', x: -3, y: 17, z: -1, w: 6, h: 4, d: 3, color: TORSO_TUNIC, materialId: baseMat },
    // Pescoço (y: 21..22)
    { componentId: 'hum_neck', regionLabel: 'Pescoço', x: -1, y: 21, z: -1, w: 2, h: 1, d: 2, color: SKIN_SHADE, materialId: baseMat },
    // Cabeça (y: 22..27)
    { componentId: 'hum_head', regionLabel: 'Cabeça', x: -2, y: 22, z: -2, w: 4, h: 5, d: 4, color: SKIN_NEUTRAL, materialId: baseMat },
    // Ombros (y: 19..21)
    { componentId: 'hum_left_shoulder', regionLabel: 'Ombros', x: 3, y: 19, z: -1, w: 2, h: 2, d: 2, color: TORSO_TUNIC, materialId: baseMat },
    { componentId: 'hum_right_shoulder', regionLabel: 'Ombros', x: -5, y: 19, z: -1, w: 2, h: 2, d: 2, color: TORSO_TUNIC, materialId: baseMat },
    // Braços superiores
    { componentId: 'hum_left_upper_arm', regionLabel: 'Braços superiores', x: 5, y: 19, z: -1, w: 4, h: 2, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_upper_arm', regionLabel: 'Braços superiores', x: -9, y: 19, z: -1, w: 4, h: 2, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    // Antebraços
    { componentId: 'hum_left_forearm', regionLabel: 'Antebraços', x: 9, y: 19, z: -1, w: 4, h: 2, d: 2, color: SKIN_SHADE, materialId: baseMat },
    { componentId: 'hum_right_forearm', regionLabel: 'Antebraços', x: -13, y: 19, z: -1, w: 4, h: 2, d: 2, color: SKIN_SHADE, materialId: baseMat },
    // Mãos
    { componentId: 'hum_left_hand', regionLabel: 'Mãos', x: 13, y: 19, z: -1, w: 2, h: 2, d: 2, color: SKIN_NEUTRAL, materialId: baseMat },
    { componentId: 'hum_right_hand', regionLabel: 'Mãos', x: -15, y: 19, z: -1, w: 2, h: 2, d: 2, color: SKIN_NEUTRAL, materialId: baseMat },
  ],
});

registerBaseBodyPreset({
  id: 'humanoid_simplified',
  archetypeId: 'humanoid',
  name: 'Humanoide Simplificado',
  subtitle: 'Proporções compactas e estilizadas (20u)',
  description:
    'Silhueta estilizada com cabeça expressiva e membros compactos, ideal para personagens cartunescos ou NPCs.',
  heightVoxels: 20,
  buildBlueprints: (baseMat) => [
    // Pés (y: 0..1)
    { componentId: 'hum_left_foot', regionLabel: 'Pés', x: 1, y: 0, z: -1, w: 2, h: 1, d: 3, color: BOOT_NEUTRAL, materialId: baseMat },
    { componentId: 'hum_right_foot', regionLabel: 'Pés', x: -3, y: 0, z: -1, w: 2, h: 1, d: 3, color: BOOT_NEUTRAL, materialId: baseMat },
    // Pernas inferiores (y: 1..4)
    { componentId: 'hum_left_lower_leg', regionLabel: 'Pernas inferiores', x: 1, y: 1, z: -1, w: 2, h: 3, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_lower_leg', regionLabel: 'Pernas inferiores', x: -3, y: 1, z: -1, w: 2, h: 3, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    // Coxas (y: 4..7)
    { componentId: 'hum_left_upper_leg', regionLabel: 'Coxas', x: 1, y: 4, z: -1, w: 2, h: 3, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_upper_leg', regionLabel: 'Coxas', x: -3, y: 4, z: -1, w: 2, h: 3, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    // Pelve (y: 7..9)
    { componentId: 'hum_pelvis', regionLabel: 'Pelve', x: -2, y: 7, z: -1, w: 4, h: 2, d: 2, color: PELVIS_BELT, materialId: baseMat },
    // Tronco (y: 9..14)
    { componentId: 'hum_chest', regionLabel: 'Tronco', x: -2, y: 9, z: -1, w: 4, h: 2, d: 2, color: TORSO_TUNIC, materialId: baseMat },
    { componentId: 'hum_chest', regionLabel: 'Tronco', x: -3, y: 11, z: -1, w: 6, h: 3, d: 2, color: TORSO_TUNIC, materialId: baseMat },
    // Pescoço (y: 14..15)
    { componentId: 'hum_neck', regionLabel: 'Pescoço', x: -1, y: 14, z: -1, w: 2, h: 1, d: 2, color: SKIN_SHADE, materialId: baseMat },
    // Cabeça (y: 15..20)
    { componentId: 'hum_head', regionLabel: 'Cabeça', x: -3, y: 15, z: -2, w: 6, h: 5, d: 5, color: SKIN_NEUTRAL, materialId: baseMat },
    // Ombros (y: 12..14)
    { componentId: 'hum_left_shoulder', regionLabel: 'Ombros', x: 3, y: 12, z: -1, w: 1, h: 2, d: 2, color: TORSO_TUNIC, materialId: baseMat },
    { componentId: 'hum_right_shoulder', regionLabel: 'Ombros', x: -4, y: 12, z: -1, w: 1, h: 2, d: 2, color: TORSO_TUNIC, materialId: baseMat },
    // Braços superiores
    { componentId: 'hum_left_upper_arm', regionLabel: 'Braços superiores', x: 4, y: 12, z: -1, w: 3, h: 2, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_upper_arm', regionLabel: 'Braços superiores', x: -7, y: 12, z: -1, w: 3, h: 2, d: 2, color: LIMB_CLOTH, materialId: baseMat },
    // Antebraços
    { componentId: 'hum_left_forearm', regionLabel: 'Antebraços', x: 7, y: 12, z: -1, w: 2, h: 2, d: 2, color: SKIN_SHADE, materialId: baseMat },
    { componentId: 'hum_right_forearm', regionLabel: 'Antebraços', x: -9, y: 12, z: -1, w: 2, h: 2, d: 2, color: SKIN_SHADE, materialId: baseMat },
    // Mãos
    { componentId: 'hum_left_hand', regionLabel: 'Mãos', x: 9, y: 12, z: -1, w: 2, h: 2, d: 2, color: SKIN_NEUTRAL, materialId: baseMat },
    { componentId: 'hum_right_hand', regionLabel: 'Mãos', x: -11, y: 12, z: -1, w: 2, h: 2, d: 2, color: SKIN_NEUTRAL, materialId: baseMat },
  ],
});

registerBaseBodyPreset({
  id: 'humanoid_robust',
  archetypeId: 'humanoid',
  name: 'Humanoide Robusto',
  subtitle: 'Proporções largas e musculosas (30u)',
  description:
    'Tórax largo, ombros reforçados e membros espessos para guerreiros, gigantes e guardiões.',
  heightVoxels: 30,
  buildBlueprints: (baseMat) => [
    // Pés (y: 0..2)
    { componentId: 'hum_left_foot', regionLabel: 'Pés', x: 1, y: 0, z: -1, w: 3, h: 2, d: 4, color: BOOT_NEUTRAL, materialId: baseMat },
    { componentId: 'hum_right_foot', regionLabel: 'Pés', x: -4, y: 0, z: -1, w: 3, h: 2, d: 4, color: BOOT_NEUTRAL, materialId: baseMat },
    // Pernas inferiores (y: 2..7)
    { componentId: 'hum_left_lower_leg', regionLabel: 'Pernas inferiores', x: 1, y: 2, z: -1, w: 3, h: 5, d: 3, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_lower_leg', regionLabel: 'Pernas inferiores', x: -4, y: 2, z: -1, w: 3, h: 5, d: 3, color: LIMB_CLOTH, materialId: baseMat },
    // Coxas (y: 7..12)
    { componentId: 'hum_left_upper_leg', regionLabel: 'Coxas', x: 1, y: 7, z: -1, w: 3, h: 5, d: 3, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_upper_leg', regionLabel: 'Coxas', x: -4, y: 7, z: -1, w: 3, h: 5, d: 3, color: LIMB_CLOTH, materialId: baseMat },
    // Pelve (y: 12..15)
    { componentId: 'hum_pelvis', regionLabel: 'Pelve', x: -4, y: 12, z: -1, w: 8, h: 3, d: 3, color: PELVIS_BELT, materialId: baseMat },
    // Tronco (y: 15..23)
    { componentId: 'hum_chest', regionLabel: 'Tronco', x: -4, y: 15, z: -1, w: 8, h: 3, d: 3, color: TORSO_TUNIC, materialId: baseMat },
    { componentId: 'hum_chest', regionLabel: 'Tronco', x: -5, y: 18, z: -2, w: 10, h: 5, d: 4, color: TORSO_TUNIC, materialId: baseMat },
    // Pescoço (y: 23..25)
    { componentId: 'hum_neck', regionLabel: 'Pescoço', x: -2, y: 23, z: -1, w: 4, h: 2, d: 2, color: SKIN_SHADE, materialId: baseMat },
    // Cabeça (y: 25..30)
    { componentId: 'hum_head', regionLabel: 'Cabeça', x: -3, y: 25, z: -2, w: 6, h: 5, d: 4, color: SKIN_NEUTRAL, materialId: baseMat },
    // Ombros (y: 20..23)
    { componentId: 'hum_left_shoulder', regionLabel: 'Ombros', x: 5, y: 20, z: -2, w: 3, h: 3, d: 4, color: TORSO_TUNIC, materialId: baseMat },
    { componentId: 'hum_right_shoulder', regionLabel: 'Ombros', x: -8, y: 20, z: -2, w: 3, h: 3, d: 4, color: TORSO_TUNIC, materialId: baseMat },
    // Braços superiores (y: 20..23)
    { componentId: 'hum_left_upper_arm', regionLabel: 'Braços superiores', x: 8, y: 20, z: -1, w: 4, h: 3, d: 3, color: LIMB_CLOTH, materialId: baseMat },
    { componentId: 'hum_right_upper_arm', regionLabel: 'Braços superiores', x: -12, y: 20, z: -1, w: 4, h: 3, d: 3, color: LIMB_CLOTH, materialId: baseMat },
    // Antebraços
    { componentId: 'hum_left_forearm', regionLabel: 'Antebraços', x: 12, y: 20, z: -1, w: 4, h: 3, d: 3, color: SKIN_SHADE, materialId: baseMat },
    { componentId: 'hum_right_forearm', regionLabel: 'Antebraços', x: -16, y: 20, z: -1, w: 4, h: 3, d: 3, color: SKIN_SHADE, materialId: baseMat },
    // Mãos
    { componentId: 'hum_left_hand', regionLabel: 'Mãos', x: 16, y: 20, z: -2, w: 3, h: 3, d: 4, color: SKIN_NEUTRAL, materialId: baseMat },
    { componentId: 'hum_right_hand', regionLabel: 'Mãos', x: -19, y: 20, z: -2, w: 3, h: 3, d: 4, color: SKIN_NEUTRAL, materialId: baseMat },
  ],
});

export function generateBaseBodyInstanceId(presetId: BaseBodyPresetId): string {
  return `bb_${presetId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultBaseBodyGroupName(componentId: string, components: EntityComponent[]): string {
  const comp = components.find((c) => c.id === componentId);
  return comp?.displayName ?? comp?.name ?? componentId;
}

export function buildBaseBodyBlocksAndGroups(params: {
  presetId: BaseBodyPresetId;
  instanceId?: string;
  materialId?: string;
  layerId?: string;
  existingBlocks?: BlockMap;
  existingGroups?: MfsGroup[];
  components?: EntityComponent[];
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  preserveExisting?: boolean;
}): {
  record: MfsBaseBodyRecord;
  blocks: VoxelBlock[];
  newGroups: MfsGroup[];
} {
  const preset = getBaseBodyPreset(params.presetId);
  if (!preset) {
    throw new Error(`Modelo de corpo-base desconhecido: "${params.presetId}"`);
  }

  const instanceId = params.instanceId ?? generateBaseBodyInstanceId(preset.id);
  const materialId = params.materialId || DEFAULT_MATERIAL_ID;
  const blueprints = preset.buildBlueprints(materialId);
  const components = params.components?.length
    ? params.components
    : getEntityTemplate('humanoid').createInitialComponents();

  const compById = new Map(components.map((c) => [c.id, c]));
  const existingGroupIds = new Set((params.existingGroups ?? []).map((g) => g.id));
  const newGroups: MfsGroup[] = [];
  const createdGroupIds = new Set<string>();

  // Find non-overlapping offset if adding to a populated scene
  let offsetX = params.offsetX ?? 0;
  let offsetY = params.offsetY ?? 0;
  let offsetZ = params.offsetZ ?? 0;

  if (params.preserveExisting && params.existingBlocks && params.existingBlocks.size > 0) {
    const candidateOffsetIsClean = (ox: number, oy: number, oz: number): boolean =>
      blueprints.every((bp) => {
        const test = {
          x: bp.x + ox,
          y: bp.y + oy,
          z: bp.z + oz,
          w: bp.w,
          h: bp.h,
          d: bp.d,
        };
        return (
          isBlockWithinBounds(test) &&
          !findOverlappingBlock(params.existingBlocks!, test)
        );
      });

    if (!candidateOffsetIsClean(offsetX, offsetY, offsetZ)) {
      const existingBounds = computeModelBounds(params.existingBlocks);
      const minBpX = Math.min(...blueprints.map((b) => b.x));
      const maxBpX = Math.max(...blueprints.map((b) => b.x + b.w));
      const minBpZ = Math.min(...blueprints.map((b) => b.z));
      const maxBpZ = Math.max(...blueprints.map((b) => b.z + b.d));

      const tryOffsets: Array<[number, number, number]> = [];
      if (existingBounds) {
        tryOffsets.push([Math.ceil(existingBounds.maxX) + 3 - minBpX, 0, 0]);
        tryOffsets.push([Math.floor(existingBounds.minX) - 3 - maxBpX, 0, 0]);
        tryOffsets.push([0, 0, Math.ceil(existingBounds.maxZ) + 3 - minBpZ]);
        tryOffsets.push([0, 0, Math.floor(existingBounds.minZ) - 3 - maxBpZ]);
      }
      for (let step = 2; step <= 28; step += 2) {
        tryOffsets.push([step, 0, 0], [-step, 0, 0], [0, 0, step], [0, 0, -step]);
      }

      for (const [cx, cy, cz] of tryOffsets) {
        if (candidateOffsetIsClean(cx, cy, cz)) {
          offsetX = cx;
          offsetY = cy;
          offsetZ = cz;
          break;
        }
      }
    }
  }

  const blocks: VoxelBlock[] = [];
  const createDistinctInstanceGroups = Boolean(
    params.preserveExisting && params.existingBlocks && params.existingBlocks.size > 0,
  );
  const instanceTag = instanceId.slice(-4);

  for (const bp of blueprints) {
    const comp = compById.get(bp.componentId);
    const defaultGroupId = comp?.groupId ?? `grp_${bp.componentId}`;
    const groupId = createDistinctInstanceGroups
      ? `${defaultGroupId}__${instanceTag}`
      : defaultGroupId;

    if (!existingGroupIds.has(groupId) && !createdGroupIds.has(groupId)) {
      createdGroupIds.add(groupId);
      const baseLabel = createDefaultBaseBodyGroupName(bp.componentId, components);
      newGroups.push({
        id: groupId,
        name: createDistinctInstanceGroups
          ? `${baseLabel} (${preset.name.split(' ').pop()})`
          : baseLabel,
        visible: true,
        locked: false,
        role: comp?.name ?? bp.regionLabel,
        jointComponentId: comp ? comp.id : bp.componentId,
      });
    }

    const blk: VoxelBlock = {
      id: generateBlockId(),
      x: bp.x + offsetX,
      y: bp.y + offsetY,
      z: bp.z + offsetZ,
      w: bp.w,
      h: bp.h,
      d: bp.d,
      color: bp.color,
      materialId: bp.materialId ?? materialId,
      groupId,
      ...(params.layerId ? { layerId: params.layerId } : {}),
      jointComponentId: comp ? comp.id : bp.componentId,
      baseBodyId: instanceId,
    };

    if (!isBlockWithinBounds(blk)) continue;
    if (
      params.preserveExisting &&
      params.existingBlocks &&
      findOverlappingBlock(params.existingBlocks, blk)
    ) {
      continue;
    }
    if (blocks.some((other) => blocksOverlap(other, blk))) {
      continue;
    }

    blocks.push(blk);
  }

  return {
    record: {
      instanceId,
      presetId: preset.id,
      archetypeId: preset.archetypeId,
      name: preset.name,
      createdAt: new Date().toISOString(),
    },
    blocks,
    newGroups,
  };
}

export function countBaseBodyBlocks(
  blocks: BlockMap,
  instanceId?: string,
): number {
  let count = 0;
  for (const b of blocks.values()) {
    if (instanceId) {
      if (b.baseBodyId === instanceId) count++;
    } else if (b.baseBodyId) {
      count++;
    }
  }
  return count;
}

export function hasAnyBaseBodyGeometry(blocks: BlockMap): boolean {
  return countBaseBodyBlocks(blocks) > 0;
}
