import type {
  EntityComponent,
  EntityTemplateId,
  MfsAnchorPoint,
  Vector3Tuple,
  VoxelBlock,
} from '../types/voxel';
import { DEFAULT_MATERIAL_ID } from '../materials/materials';
import { createEntityComponent } from './componentSystem';

export interface EntityTemplateDefinition {
  id: EntityTemplateId;
  label: string;
  shortLabel: string;
  description: string;
  implemented: boolean;
  defaultBaseHeightVoxels: number;
  createInitialComponents: () => EntityComponent[];
  createInitialVoxels?: (materialId?: string) => VoxelBlock[];
  createInitialAnchors: () => MfsAnchorPoint[];
}

const templateRegistry = new Map<EntityTemplateId, EntityTemplateDefinition>();

export function registerEntityTemplate(def: EntityTemplateDefinition): void {
  templateRegistry.set(def.id, def);
}

export function listEntityTemplates(): EntityTemplateDefinition[] {
  return Array.from(templateRegistry.values());
}

export function getEntityTemplate(
  id: EntityTemplateId | null | undefined,
): EntityTemplateDefinition {
  if (id && templateRegistry.has(id)) {
    return templateRegistry.get(id)!;
  }
  return templateRegistry.get('humanoid')!;
}

function guide(
  min: [number, number, number],
  max: [number, number, number],
): { min: Vector3Tuple; max: Vector3Tuple } {
  return {
    min: { x: min[0], y: min[1], z: min[2] },
    max: { x: max[0], y: max[1], z: max[2] },
  };
}

function createHumanoidSkeleton(): EntityComponent[] {
  // Exact 26-joint anatomical hierarchy (symmetrical across X=0, facing +Z, ground Y=0, neutral T-pose).
  return [
    createEntityComponent({
      id: 'hum_root',
      name: 'Root',
      displayName: 'Base (Root)',
      parentId: null,
      groupId: 'grp_hum_root',
      kind: 'joint',
      side: 'center',
      pivot: { x: 0, y: 0, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -180, max: 180 },
        y: { min: -180, max: 180 },
        z: { min: -180, max: 180 },
      },
      guideBounds: null,
      tags: ['root', 'anchor_base'],
    }),
    createEntityComponent({
      id: 'hum_pelvis',
      name: 'Pelvis',
      displayName: 'Quadril',
      parentId: 'hum_root',
      groupId: 'grp_hum_pelvis',
      kind: 'part',
      side: 'center',
      pivot: { x: 0, y: 11, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -45, max: 45 },
        y: { min: -60, max: 60 },
        z: { min: -35, max: 35 },
      },
      guideBounds: guide([-4, 11, -2], [4, 13, 2]),
      tags: ['core', 'pelvis'],
    }),
    createEntityComponent({
      id: 'hum_spine',
      name: 'Spine',
      displayName: 'Cintura',
      parentId: 'hum_pelvis',
      groupId: 'grp_hum_spine',
      kind: 'joint',
      side: 'center',
      pivot: { x: 0, y: 13, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -40, max: 45 },
        y: { min: -45, max: 45 },
        z: { min: -30, max: 30 },
      },
      guideBounds: null,
      tags: ['core', 'spine'],
    }),
    createEntityComponent({
      id: 'hum_chest',
      name: 'Chest',
      displayName: 'Tronco',
      parentId: 'hum_spine',
      groupId: 'grp_hum_chest',
      kind: 'part',
      side: 'center',
      pivot: { x: 0, y: 13, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -30, max: 35 },
        y: { min: -45, max: 45 },
        z: { min: -25, max: 25 },
      },
      guideBounds: guide([-4, 13, -2], [4, 20, 2]),
      tags: ['core', 'chest'],
    }),
    createEntityComponent({
      id: 'hum_neck',
      name: 'Neck',
      displayName: 'Pescoço',
      parentId: 'hum_chest',
      groupId: 'grp_hum_neck',
      kind: 'part',
      side: 'center',
      pivot: { x: 0, y: 20, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -35, max: 35 },
        y: { min: -60, max: 60 },
        z: { min: -25, max: 25 },
      },
      guideBounds: guide([-1, 20, -1], [1, 21, 1]),
      tags: ['head_chain', 'neck'],
    }),
    createEntityComponent({
      id: 'hum_head',
      name: 'Head',
      displayName: 'Cabeça',
      parentId: 'hum_neck',
      groupId: 'grp_hum_head',
      kind: 'part',
      side: 'center',
      pivot: { x: 0, y: 21, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -45, max: 45 },
        y: { min: -80, max: 80 },
        z: { min: -35, max: 35 },
      },
      guideBounds: guide([-3, 21, -3], [3, 27, 3]),
      tags: ['head_chain', 'head'],
    }),

    // Left Arm Chain (+X side in character space facing +Z, neutral T-pose)
    createEntityComponent({
      id: 'hum_left_shoulder',
      name: 'LeftShoulder',
      displayName: 'Ombro esquerdo',
      parentId: 'hum_chest',
      groupId: 'grp_hum_left_shoulder',
      kind: 'part',
      side: 'left',
      mirrorComponentId: 'hum_right_shoulder',
      pivot: { x: 4, y: 18.5, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -35, max: 35 },
        y: { min: -30, max: 30 },
        z: { min: -35, max: 35 },
      },
      guideBounds: guide([4, 17, -1], [6, 20, 2]),
      tags: ['arm_left', 'shoulder'],
    }),
    createEntityComponent({
      id: 'hum_left_upper_arm',
      name: 'LeftUpperArm',
      displayName: 'Braço superior esquerdo',
      parentId: 'hum_left_shoulder',
      groupId: 'grp_hum_left_upper_arm',
      kind: 'part',
      side: 'left',
      mirrorComponentId: 'hum_right_upper_arm',
      pivot: { x: 6, y: 18, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -165, max: 90 },
        y: { min: -90, max: 120 },
        z: { min: -100, max: 75 },
      },
      guideBounds: guide([6, 17, -1], [10, 19, 1]),
      tags: ['arm_left', 'upper_arm'],
    }),
    createEntityComponent({
      id: 'hum_left_elbow',
      name: 'LeftElbow',
      displayName: 'Cotovelo esquerdo',
      parentId: 'hum_left_upper_arm',
      groupId: 'grp_hum_left_elbow',
      kind: 'joint',
      side: 'left',
      mirrorComponentId: 'hum_right_elbow',
      pivot: { x: 10, y: 18, z: 0 },
      enabledAxes: { x: true, y: true, z: false },
      rotationLimits: {
        x: { min: -45, max: 45 },
        y: { min: -145, max: 15 },
        z: { min: 0, max: 0 },
      },
      guideBounds: null,
      tags: ['arm_left', 'elbow'],
    }),
    createEntityComponent({
      id: 'hum_left_forearm',
      name: 'LeftForearm',
      displayName: 'Antebraço esquerdo',
      parentId: 'hum_left_elbow',
      groupId: 'grp_hum_left_forearm',
      kind: 'part',
      side: 'left',
      mirrorComponentId: 'hum_right_forearm',
      pivot: { x: 10, y: 18, z: 0 },
      enabledAxes: { x: true, y: true, z: false },
      rotationLimits: {
        x: { min: -45, max: 45 },
        y: { min: -145, max: 15 },
        z: { min: 0, max: 0 },
      },
      guideBounds: guide([10, 17, -1], [14, 19, 1]),
      tags: ['arm_left', 'forearm'],
    }),
    createEntityComponent({
      id: 'hum_left_hand',
      name: 'LeftHand',
      displayName: 'Mão esquerda',
      parentId: 'hum_left_forearm',
      groupId: 'grp_hum_left_hand',
      kind: 'part',
      side: 'left',
      mirrorComponentId: 'hum_right_hand',
      pivot: { x: 14, y: 18, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -75, max: 75 },
        y: { min: -60, max: 60 },
        z: { min: -60, max: 60 },
      },
      guideBounds: guide([14, 17, -1], [16, 19, 2]),
      tags: ['arm_left', 'hand'],
    }),

    // Right Arm Chain (-X side in character space facing +Z, neutral T-pose)
    createEntityComponent({
      id: 'hum_right_shoulder',
      name: 'RightShoulder',
      displayName: 'Ombro direito',
      parentId: 'hum_chest',
      groupId: 'grp_hum_right_shoulder',
      kind: 'part',
      side: 'right',
      mirrorComponentId: 'hum_left_shoulder',
      pivot: { x: -4, y: 18.5, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -35, max: 35 },
        y: { min: -30, max: 30 },
        z: { min: -35, max: 35 },
      },
      guideBounds: guide([-6, 17, -1], [-4, 20, 2]),
      tags: ['arm_right', 'shoulder'],
    }),
    createEntityComponent({
      id: 'hum_right_upper_arm',
      name: 'RightUpperArm',
      displayName: 'Braço superior direito',
      parentId: 'hum_right_shoulder',
      groupId: 'grp_hum_right_upper_arm',
      kind: 'part',
      side: 'right',
      mirrorComponentId: 'hum_left_upper_arm',
      pivot: { x: -6, y: 18, z: 0 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -165, max: 90 },
        y: { min: -120, max: 90 },
        z: { min: -75, max: 100 },
      },
      guideBounds: guide([-10, 17, -1], [-6, 19, 1]),
      tags: ['arm_right', 'upper_arm'],
    }),
    createEntityComponent({
      id: 'hum_right_elbow',
      name: 'RightElbow',
      displayName: 'Cotovelo direito',
      parentId: 'hum_right_upper_arm',
      groupId: 'grp_hum_right_elbow',
      kind: 'joint',
      side: 'right',
      mirrorComponentId: 'hum_left_elbow',
      pivot: { x: -10, y: 18, z: 0 },
      enabledAxes: { x: true, y: true, z: false },
      rotationLimits: {
        x: { min: -45, max: 45 },
        y: { min: -15, max: 145 },
        z: { min: 0, max: 0 },
      },
      guideBounds: null,
      tags: ['arm_right', 'elbow'],
    }),
    createEntityComponent({
      id: 'hum_right_forearm',
      name: 'RightForearm',
      displayName: 'Antebraço direito',
      parentId: 'hum_right_elbow',
      groupId: 'grp_hum_right_forearm',
      kind: 'part',
      side: 'right',
      mirrorComponentId: 'hum_left_forearm',
      pivot: { x: -10, y: 18, z: 0 },
      enabledAxes: { x: true, y: true, z: false },
      rotationLimits: {
        x: { min: -45, max: 45 },
        y: { min: -15, max: 145 },
        z: { min: 0, max: 0 },
      },
      guideBounds: guide([-14, 17, -1], [-10, 19, 1]),
      tags: ['arm_right', 'forearm'],
    }),
    createEntityComponent({
      id: 'hum_right_hand',
      name: 'RightHand',
      displayName: 'Mão direita',
      parentId: 'hum_right_forearm',
      groupId: 'grp_hum_right_hand',
      kind: 'part',
      side: 'right',
      mirrorComponentId: 'hum_left_hand',
      pivot: { x: -14, y: 18, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -75, max: 75 },
        y: { min: -60, max: 60 },
        z: { min: -60, max: 60 },
      },
      guideBounds: guide([-16, 17, -1], [-14, 19, 2]),
      tags: ['arm_right', 'hand'],
    }),

    // Left Leg Chain (+X)
    createEntityComponent({
      id: 'hum_left_hip',
      name: 'LeftHip',
      displayName: 'Quadril esquerdo',
      parentId: 'hum_pelvis',
      groupId: 'grp_hum_left_hip',
      kind: 'joint',
      side: 'left',
      mirrorComponentId: 'hum_right_hip',
      pivot: { x: 2.5, y: 11, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -120, max: 60 },
        y: { min: -45, max: 45 },
        z: { min: -25, max: 60 },
      },
      guideBounds: null,
      tags: ['leg_left', 'hip'],
    }),
    createEntityComponent({
      id: 'hum_left_upper_leg',
      name: 'LeftUpperLeg',
      displayName: 'Coxa esquerda',
      parentId: 'hum_left_hip',
      groupId: 'grp_hum_left_upper_leg',
      kind: 'part',
      side: 'left',
      mirrorComponentId: 'hum_right_upper_leg',
      pivot: { x: 2.5, y: 11, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -115, max: 55 },
        y: { min: -45, max: 45 },
        z: { min: -25, max: 55 },
      },
      guideBounds: guide([1, 6, -1], [4, 11, 2]),
      tags: ['leg_left', 'upper_leg'],
    }),
    createEntityComponent({
      id: 'hum_left_knee',
      name: 'LeftKnee',
      displayName: 'Joelho esquerdo',
      parentId: 'hum_left_upper_leg',
      groupId: 'grp_hum_left_knee',
      kind: 'joint',
      side: 'left',
      mirrorComponentId: 'hum_right_knee',
      pivot: { x: 2.5, y: 6, z: 0.5 },
      enabledAxes: { x: true, y: false, z: false },
      rotationLimits: {
        x: { min: 0, max: 145 },
        y: { min: 0, max: 0 },
        z: { min: 0, max: 0 },
      },
      guideBounds: null,
      tags: ['leg_left', 'knee'],
    }),
    createEntityComponent({
      id: 'hum_left_lower_leg',
      name: 'LeftLowerLeg',
      displayName: 'Canela esquerda',
      parentId: 'hum_left_knee',
      groupId: 'grp_hum_left_lower_leg',
      kind: 'part',
      side: 'left',
      mirrorComponentId: 'hum_right_lower_leg',
      pivot: { x: 2.5, y: 6, z: 0.5 },
      enabledAxes: { x: true, y: true, z: false },
      rotationLimits: {
        x: { min: -10, max: 145 },
        y: { min: -25, max: 25 },
        z: { min: 0, max: 0 },
      },
      guideBounds: guide([1, 2, -1], [4, 6, 2]),
      tags: ['leg_left', 'lower_leg'],
    }),
    createEntityComponent({
      id: 'hum_left_foot',
      name: 'LeftFoot',
      displayName: 'Pé esquerdo',
      parentId: 'hum_left_lower_leg',
      groupId: 'grp_hum_left_foot',
      kind: 'part',
      side: 'left',
      mirrorComponentId: 'hum_right_foot',
      pivot: { x: 2.5, y: 2, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -55, max: 65 },
        y: { min: -35, max: 35 },
        z: { min: -25, max: 25 },
      },
      guideBounds: guide([1, 0, -1], [4, 2, 3]),
      tags: ['leg_left', 'foot'],
    }),

    // Right Leg Chain (-X)
    createEntityComponent({
      id: 'hum_right_hip',
      name: 'RightHip',
      displayName: 'Quadril direito',
      parentId: 'hum_pelvis',
      groupId: 'grp_hum_right_hip',
      kind: 'joint',
      side: 'right',
      mirrorComponentId: 'hum_left_hip',
      pivot: { x: -2.5, y: 11, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -120, max: 60 },
        y: { min: -45, max: 45 },
        z: { min: -60, max: 25 },
      },
      guideBounds: null,
      tags: ['leg_right', 'hip'],
    }),
    createEntityComponent({
      id: 'hum_right_upper_leg',
      name: 'RightUpperLeg',
      displayName: 'Coxa direita',
      parentId: 'hum_right_hip',
      groupId: 'grp_hum_right_upper_leg',
      kind: 'part',
      side: 'right',
      mirrorComponentId: 'hum_left_upper_leg',
      pivot: { x: -2.5, y: 11, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -115, max: 55 },
        y: { min: -45, max: 45 },
        z: { min: -55, max: 25 },
      },
      guideBounds: guide([-4, 6, -1], [-1, 11, 2]),
      tags: ['leg_right', 'upper_leg'],
    }),
    createEntityComponent({
      id: 'hum_right_knee',
      name: 'RightKnee',
      displayName: 'Joelho direito',
      parentId: 'hum_right_upper_leg',
      groupId: 'grp_hum_right_knee',
      kind: 'joint',
      side: 'right',
      mirrorComponentId: 'hum_left_knee',
      pivot: { x: -2.5, y: 6, z: 0.5 },
      enabledAxes: { x: true, y: false, z: false },
      rotationLimits: {
        x: { min: 0, max: 145 },
        y: { min: 0, max: 0 },
        z: { min: 0, max: 0 },
      },
      guideBounds: null,
      tags: ['leg_right', 'knee'],
    }),
    createEntityComponent({
      id: 'hum_right_lower_leg',
      name: 'RightLowerLeg',
      displayName: 'Canela direita',
      parentId: 'hum_right_knee',
      groupId: 'grp_hum_right_lower_leg',
      kind: 'part',
      side: 'right',
      mirrorComponentId: 'hum_left_lower_leg',
      pivot: { x: -2.5, y: 6, z: 0.5 },
      enabledAxes: { x: true, y: true, z: false },
      rotationLimits: {
        x: { min: -10, max: 145 },
        y: { min: -25, max: 25 },
        z: { min: 0, max: 0 },
      },
      guideBounds: guide([-4, 2, -1], [-1, 6, 2]),
      tags: ['leg_right', 'lower_leg'],
    }),
    createEntityComponent({
      id: 'hum_right_foot',
      name: 'RightFoot',
      displayName: 'Pé direito',
      parentId: 'hum_right_lower_leg',
      groupId: 'grp_hum_right_foot',
      kind: 'part',
      side: 'right',
      mirrorComponentId: 'hum_left_foot',
      pivot: { x: -2.5, y: 2, z: 0.5 },
      enabledAxes: { x: true, y: true, z: true },
      rotationLimits: {
        x: { min: -55, max: 65 },
        y: { min: -35, max: 35 },
        z: { min: -25, max: 25 },
      },
      guideBounds: guide([-4, 0, -1], [-1, 2, 3]),
      tags: ['leg_right', 'foot'],
    }),
  ];
}

// Register Humanoid (implemented) + future expansion templates (extensible registry)
registerEntityTemplate({
  id: 'humanoid',
  label: 'Humanoid',
  shortLabel: 'Humanoid',
  description:
    'Esqueleto humanoide articulado em pose T neutra pronto para selecionar e modelar por partes.',
  implemented: true,
  defaultBaseHeightVoxels: 27,
  createInitialComponents: createHumanoidSkeleton,
  createInitialAnchors: () => [
    {
      id: 'anchor_hand_right',
      kind: 'grip',
      label: 'Empunhadura Direita',
      position: { x: -15, y: 18, z: 0.5 },
      rotation: { x: 0, y: 0, z: 0 },
      direction: { x: 0, y: 0, z: 1 },
      parentComponentId: 'hum_right_hand',
    },
    {
      id: 'anchor_hand_left',
      kind: 'socket',
      label: 'Encaixe Esquerdo',
      position: { x: 15, y: 18, z: 0.5 },
      rotation: { x: 0, y: 0, z: 0 },
      direction: { x: 0, y: 0, z: 1 },
      parentComponentId: 'hum_left_hand',
    },
    {
      id: 'anchor_back_mount',
      kind: 'mount',
      label: 'Acoplamento Costas',
      position: { x: 0, y: 17, z: -2.5 },
      rotation: { x: 0, y: 180, z: 0 },
      direction: { x: 0, y: 0, z: -1 },
      parentComponentId: 'hum_chest',
    },
  ],
});

const PLANNED_TEMPLATES: Array<
  Pick<
    EntityTemplateDefinition,
    'id' | 'label' | 'shortLabel' | 'description' | 'defaultBaseHeightVoxels'
  >
> = [
  {
    id: 'quadruped',
    label: 'Quadruped',
    shortLabel: 'Quadrúpede',
    description: 'Lobos, montarias, feras e criaturas quadrúpedes (planejado).',
    defaultBaseHeightVoxels: 16,
  },
  {
    id: 'creature',
    label: 'Creature',
    shortLabel: 'Criatura',
    description: 'Dragões, golems e chefes não-humanoides (planejado).',
    defaultBaseHeightVoxels: 24,
  },
  {
    id: 'insect',
    label: 'Insect',
    shortLabel: 'Inseto',
    description: 'Aracnídeos, besouros e enxames segmentados (planejado).',
    defaultBaseHeightVoxels: 10,
  },
  {
    id: 'bird',
    label: 'Bird',
    shortLabel: 'Ave',
    description: 'Criaturas aladas com articulação de asas e cauda (planejado).',
    defaultBaseHeightVoxels: 14,
  },
  {
    id: 'serpentine',
    label: 'Serpentine',
    shortLabel: 'Serpentina',
    description: 'Cadeias vertebrais segmentadas contínuas (planejado).',
    defaultBaseHeightVoxels: 8,
  },
  {
    id: 'mechanical',
    label: 'Mechanical Entity',
    shortLabel: 'Mecânica',
    description: 'Autômatos, torres e engenhocas articuladas (planejado).',
    defaultBaseHeightVoxels: 20,
  },
  {
    id: 'custom',
    label: 'Custom Entity',
    shortLabel: 'Custom',
    description: 'Estrutura articulada vazia com Root personalizável.',
    defaultBaseHeightVoxels: 16,
  },
];

for (const tmpl of PLANNED_TEMPLATES) {
  const isCustom = tmpl.id === 'custom';
  registerEntityTemplate({
    ...tmpl,
    implemented: isCustom,
    createInitialComponents: () => [
      createEntityComponent({
        id: `${tmpl.id}_root`,
        name: 'Root',
        displayName: 'Base (Root)',
        parentId: null,
        groupId: `grp_${tmpl.id}_root`,
        kind: 'joint',
        side: 'center',
        pivot: { x: 0, y: 0, z: 0 },
      }),
    ],
    createInitialAnchors: () => [],
  });
}
