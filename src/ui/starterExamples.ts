import { createDefaultMaterials } from '../materials/materials';
import {
  buildMfsProject,
  createDefaultLayers,
  createDefaultSpatialUnit,
  createEmptyProject,
  generateProjectId,
} from '../project/mfsFormat';
import type { MfsProjectFile, VoxelBlock } from '../types/voxel';
import { createBlockMapFromList } from '../voxel/voxelStore';

export type StarterExampleId =
  | 'example_sword'
  | 'example_watchtower'
  | 'example_humanoid';

export interface StarterExampleMeta {
  id: StarterExampleId;
  title: string;
  categoryLabel: string;
  description: string;
  highlights: string;
}

export const STARTER_EXAMPLES: StarterExampleMeta[] = [
  {
    id: 'example_sword',
    title: 'Espada Runada',
    categoryLabel: 'Arma · Asset Studio',
    description:
      'Modelo pronto com blocos retangulares, materiais PBR (aço forjado, ouro e madeira) e runas pintadas por células na lâmina.',
    highlights: 'Ideal para testar pintura por células, materiais PBR e exportação GLB.',
  },
  {
    id: 'example_watchtower',
    title: 'Torre de Vigia Medieval',
    categoryLabel: 'Estrutura · Asset Studio',
    description:
      'Estrutura organizada em grupos (Base de Pedra, Madeira e Farol) demonstrando dimensões variáveis e iluminação emissiva.',
    highlights: 'Ideal para explorar grupos, subdivisão, redimensionamento e pintura de faces.',
  },
  {
    id: 'example_humanoid',
    title: 'Personagem Humanoide (Esqueleto)',
    categoryLabel: 'Personagem · Entity Studio',
    description:
      'Projeto Humanoide com esqueleto articulado em pose T neutra pronto para selecionar partes, adicionar corpo-base e testar articulações.',
    highlights: 'Ideal para aprender anatomia, pivôs, visibilidade e teste de articulações.',
  },
];

export function buildStarterExampleProject(id: StarterExampleId): MfsProjectFile {
  const materials = createDefaultMaterials();
  const now = new Date().toISOString();

  if (id === 'example_humanoid') {
    return createEmptyProject({
      studioMode: 'entity',
      entityType: 'humanoid',
      projectName: 'Exemplo — Guardião Humanoide',
    });
  }

  if (id === 'example_sword') {
    const blocks: VoxelBlock[] = [
      // Pommel
      {
        id: 'sw_pommel',
        x: -1,
        y: 0,
        z: -1,
        w: 2,
        h: 2,
        d: 2,
        color: '#d97706',
        materialId: 'mat_burnished_gold',
        groupId: 'grp_hilt',
        layerId: 'layer_main',
      },
      // Grip
      {
        id: 'sw_grip',
        x: -1,
        y: 2,
        z: -1,
        w: 2,
        h: 6,
        d: 2,
        color: '#78350f',
        materialId: 'mat_oak_wood',
        groupId: 'grp_hilt',
        layerId: 'layer_main',
      },
      // Crossguard
      {
        id: 'sw_guard',
        x: -4,
        y: 8,
        z: -1,
        w: 8,
        h: 2,
        d: 2,
        color: '#eab308',
        materialId: 'mat_burnished_gold',
        groupId: 'grp_hilt',
        layerId: 'layer_main',
      },
      // Blade base with cell-painted arcane runes on +Z face
      {
        id: 'sw_blade_main',
        x: -1,
        y: 10,
        z: -1,
        w: 2,
        h: 12,
        d: 2,
        color: '#cbd5e1',
        materialId: 'mat_forged_steel',
        groupId: 'grp_blade',
        layerId: 'layer_main',
        faces: {
          pz: {
            color: '#cbd5e1',
            materialId: 'mat_forged_steel',
            cellGrid: {
              cols: 4,
              rows: 8,
              cells: {
                '1,1': { color: '#38bdf8', materialId: 'mat_arcane_crystal' },
                '2,1': { color: '#38bdf8', materialId: 'mat_arcane_crystal' },
                '1,3': { color: '#38bdf8', materialId: 'mat_arcane_crystal' },
                '2,3': { color: '#38bdf8', materialId: 'mat_arcane_crystal' },
                '1,5': { color: '#38bdf8', materialId: 'mat_arcane_crystal' },
                '2,5': { color: '#38bdf8', materialId: 'mat_arcane_crystal' },
              },
            },
          },
        },
      },
      // Blade tip
      {
        id: 'sw_blade_tip',
        x: -1,
        y: 22,
        z: -1,
        w: 2,
        h: 3,
        d: 1,
        color: '#e2e8f0',
        materialId: 'mat_forged_steel',
        groupId: 'grp_blade',
        layerId: 'layer_main',
      },
    ];

    return buildMfsProject({
      projectId: generateProjectId(),
      projectName: 'Exemplo — Espada Runada',
      assetType: 'weapon',
      voxelUnit: 1,
      spatialUnit: createDefaultSpatialUnit(),
      createdAt: now,
      transform: { pivot: { x: 0, y: 4, z: 0 } },
      categoryData: {},
      voxels: createBlockMapFromList(blocks),
      symmetryX: false,
      groups: [
        { id: 'grp_hilt', name: 'Empunhadura e Guarda', visible: true, locked: false },
        { id: 'grp_blade', name: 'Lâmina Runada', visible: true, locked: false },
      ],
      layers: createDefaultLayers(),
      materials,
    });
  }

  // example_watchtower
  const towerBlocks: VoxelBlock[] = [
    {
      id: 'tw_base',
      x: -4,
      y: 0,
      z: -4,
      w: 8,
      h: 2,
      d: 8,
      color: '#64748b',
      materialId: 'mat_rough_stone',
      groupId: 'grp_stone',
      layerId: 'layer_main',
    },
    {
      id: 'tw_body',
      x: -3,
      y: 2,
      z: -3,
      w: 6,
      h: 10,
      d: 6,
      color: '#94a3b8',
      materialId: 'mat_rough_stone',
      groupId: 'grp_stone',
      layerId: 'layer_main',
      faces: {
        pz: {
          color: '#94a3b8',
          materialId: 'mat_rough_stone',
          cellGrid: {
            cols: 6,
            rows: 6,
            cells: {
              '2,4': { color: '#451a03', materialId: 'mat_oak_wood' },
              '3,4': { color: '#451a03', materialId: 'mat_oak_wood' },
              '2,5': { color: '#451a03', materialId: 'mat_oak_wood' },
              '3,5': { color: '#451a03', materialId: 'mat_oak_wood' },
              '2,1': { color: '#1e293b', materialId: 'mat_rough_stone' },
              '3,1': { color: '#1e293b', materialId: 'mat_rough_stone' },
            },
          },
        },
      },
    },
    {
      id: 'tw_deck',
      x: -4,
      y: 12,
      z: -4,
      w: 8,
      h: 2,
      d: 8,
      color: '#78350f',
      materialId: 'mat_oak_wood',
      groupId: 'grp_wood',
      layerId: 'layer_main',
    },
    {
      id: 'tw_cren_1',
      x: -4,
      y: 14,
      z: -4,
      w: 2,
      h: 2,
      d: 2,
      color: '#64748b',
      materialId: 'mat_rough_stone',
      groupId: 'grp_stone',
      layerId: 'layer_main',
    },
    {
      id: 'tw_cren_2',
      x: 2,
      y: 14,
      z: -4,
      w: 2,
      h: 2,
      d: 2,
      color: '#64748b',
      materialId: 'mat_rough_stone',
      groupId: 'grp_stone',
      layerId: 'layer_main',
    },
    {
      id: 'tw_cren_3',
      x: -4,
      y: 14,
      z: 2,
      w: 2,
      h: 2,
      d: 2,
      color: '#64748b',
      materialId: 'mat_rough_stone',
      groupId: 'grp_stone',
      layerId: 'layer_main',
    },
    {
      id: 'tw_cren_4',
      x: 2,
      y: 14,
      z: 2,
      w: 2,
      h: 2,
      d: 2,
      color: '#64748b',
      materialId: 'mat_rough_stone',
      groupId: 'grp_stone',
      layerId: 'layer_main',
    },
    {
      id: 'tw_beacon',
      x: -1,
      y: 14,
      z: -1,
      w: 2,
      h: 2,
      d: 2,
      color: '#f97316',
      materialId: 'mat_ember_glow',
      groupId: 'grp_beacon',
      layerId: 'layer_main',
    },
  ];

  return buildMfsProject({
    projectId: generateProjectId(),
    projectName: 'Exemplo — Torre de Vigia Medieval',
    assetType: 'structure',
    voxelUnit: 1,
    spatialUnit: createDefaultSpatialUnit(),
    createdAt: now,
    transform: { pivot: { x: 0, y: 0, z: 0 } },
    categoryData: {},
    voxels: createBlockMapFromList(towerBlocks),
    symmetryX: false,
    groups: [
      { id: 'grp_stone', name: 'Alvenaria de Pedra', visible: true, locked: false },
      { id: 'grp_wood', name: 'Plataforma de Madeira', visible: true, locked: false },
      { id: 'grp_beacon', name: 'Fogueira / Sinalizador', visible: true, locked: false },
    ],
    layers: createDefaultLayers(),
    materials,
  });
}
