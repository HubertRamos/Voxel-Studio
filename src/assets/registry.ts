import type {
  AssetCategoryId,
  CategorySpecificData,
  MfsAnchorPoint,
  MfsCollider,
  MfsTransform,
  Vector3Tuple,
} from '../types/voxel';

export type AssetFieldType = 'text' | 'number' | 'select' | 'boolean' | 'vector3';

export interface AssetCategoryFieldOption {
  value: string;
  label: string;
}

export interface AssetCategoryField {
  key: string;
  label: string;
  type: AssetFieldType;
  options?: AssetCategoryFieldOption[];
  min?: number;
  max?: number;
  step?: number;
  helper?: string;
}

export interface AssetCategoryModule {
  id: AssetCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  defaultOrigin: Vector3Tuple;
  defaultPivot: Vector3Tuple;
  defaultAnchors: MfsAnchorPoint[];
  defaultColliders: MfsCollider[];
  fields: AssetCategoryField[];
  defaultCategoryData: CategorySpecificData;
}

const BUILTIN_CATEGORIES: AssetCategoryModule[] = [
  {
    id: 'character',
    label: 'Personagem / NPC',
    shortLabel: 'Personagem',
    description: 'Heróis, NPCs e unidades articuláveis para MYTHFORGE FRONTIER.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_hand_r',
        kind: 'socket',
        label: 'Mão Direita',
        position: { x: -3, y: 6, z: 1 },
        direction: { x: 0, y: 0, z: 1 },
      },
    ],
    defaultColliders: [
      {
        id: 'col_body',
        shape: 'capsule',
        center: { x: 0, y: 6, z: 0 },
        size: { x: 4, y: 12, z: 4 },
      },
    ],
    fields: [
      {
        key: 'rigProfile',
        label: 'Perfil Anatômico',
        type: 'select',
        options: [
          { value: 'biped', label: 'Bípede Humanoide' },
          { value: 'npc_merchant', label: 'NPC / Comerciante' },
          { value: 'hero_armored', label: 'Herói Blindado' },
        ],
      },
      {
        key: 'baseHeightVoxels',
        label: 'Altura de Referência (vox)',
        type: 'number',
        min: 1,
        max: 64,
        step: 1,
      },
      {
        key: 'prepareJoints',
        label: 'Preparar Articulações',
        type: 'boolean',
      },
    ],
    defaultCategoryData: {
      rigProfile: 'biped',
      baseHeightVoxels: 16,
      prepareJoints: true,
    },
  },
  {
    id: 'creature',
    label: 'Criatura / Monstro',
    shortLabel: 'Criatura',
    description: 'Monstros, feras, golems e chefes com volumes e encaixes próprios.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_core',
        kind: 'socket',
        label: 'Núcleo / Montaria',
        position: { x: 0, y: 6, z: 0 },
      },
    ],
    defaultColliders: [
      {
        id: 'col_creature',
        shape: 'box',
        center: { x: 0, y: 6, z: 0 },
        size: { x: 8, y: 12, z: 8 },
      },
    ],
    fields: [
      {
        key: 'locomotion',
        label: 'Locomoção',
        type: 'select',
        options: [
          { value: 'biped', label: 'Bípede' },
          { value: 'quadruped', label: 'Quadrúpede' },
          { value: 'flying', label: 'Voador' },
          { value: 'boss_heavy', label: 'Chefe Colossal' },
        ],
      },
      {
        key: 'threatTier',
        label: 'Porte / Ameaça',
        type: 'select',
        options: [
          { value: 'common', label: 'Comum' },
          { value: 'elite', label: 'Elite' },
          { value: 'boss', label: 'Chefe' },
        ],
      },
      {
        key: 'prepareJoints',
        label: 'Preparar Esqueleto',
        type: 'boolean',
      },
    ],
    defaultCategoryData: {
      locomotion: 'quadruped',
      threatTier: 'elite',
      prepareJoints: true,
    },
  },
  {
    id: 'weapon',
    label: 'Arma',
    shortLabel: 'Arma',
    description: 'Espadas, machados, cajados, arcos e escudos com empunhadura e orientação.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 2, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_grip',
        kind: 'grip',
        label: 'Ponto de Empunhadura',
        position: { x: 0, y: 2, z: 0 },
        direction: { x: 0, y: 1, z: 0 },
      },
    ],
    defaultColliders: [
      {
        id: 'col_weapon',
        shape: 'box',
        center: { x: 0, y: 6, z: 0 },
        size: { x: 2, y: 12, z: 2 },
        isTrigger: true,
      },
    ],
    fields: [
      {
        key: 'weaponClass',
        label: 'Classe da Arma',
        type: 'select',
        options: [
          { value: 'sword_1h', label: 'Espada (1 Mão)' },
          { value: 'greatsword_2h', label: 'Espada Grande (2 Mãos)' },
          { value: 'axe', label: 'Machado' },
          { value: 'staff', label: 'Cajado' },
          { value: 'bow', label: 'Arco' },
          { value: 'shield', label: 'Escudo' },
        ],
      },
      {
        key: 'gripPoint',
        label: 'Empunhadura (X, Y, Z)',
        type: 'vector3',
      },
      {
        key: 'forwardAxis',
        label: 'Eixo de Orientação',
        type: 'select',
        options: [
          { value: '+Y', label: '+Y (Lâmina para cima)' },
          { value: '+Z', label: '+Z (Apontando à frente)' },
          { value: '+X', label: '+X (Lateral)' },
        ],
      },
    ],
    defaultCategoryData: {
      weaponClass: 'sword_1h',
      gripPoint: { x: 0, y: 2, z: 0 },
      forwardAxis: '+Y',
    },
  },
  {
    id: 'tool',
    label: 'Ferramenta',
    shortLabel: 'Ferramenta',
    description: 'Picaretas, machados de coleta, martelos de forja e instrumentos.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 2, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_tool_use',
        kind: 'grip',
        label: 'Ponto de Utilização',
        position: { x: 0, y: 2, z: 0 },
        direction: { x: 0, y: 1, z: 1 },
      },
    ],
    defaultColliders: [],
    fields: [
      {
        key: 'toolRole',
        label: 'Tipo de Ferramenta',
        type: 'select',
        options: [
          { value: 'pickaxe', label: 'Picareta' },
          { value: 'hatchet', label: 'Machado de Corte' },
          { value: 'hammer', label: 'Martelo de Forja' },
          { value: 'shovel', label: 'Pá / Escavação' },
          { value: 'sickle', label: 'Foice' },
        ],
      },
      {
        key: 'usePoint',
        label: 'Ponto de Utilização',
        type: 'vector3',
      },
      {
        key: 'forwardAxis',
        label: 'Orientação de Uso',
        type: 'select',
        options: [
          { value: '+Y', label: '+Y (Vertical)' },
          { value: '+Z', label: '+Z (Frontal)' },
        ],
      },
    ],
    defaultCategoryData: {
      toolRole: 'pickaxe',
      usePoint: { x: 0, y: 2, z: 0 },
      forwardAxis: '+Y',
    },
  },
  {
    id: 'armor',
    label: 'Armadura / Acessório',
    shortLabel: 'Armadura',
    description: 'Elmos, peitorais, ombreiras, botas e acessórios acopláveis.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_equip_socket',
        kind: 'socket',
        label: 'Encaixe de Equipamento',
        position: { x: 0, y: 0, z: 0 },
      },
    ],
    defaultColliders: [],
    fields: [
      {
        key: 'equipSlot',
        label: 'Slot de Equipamento',
        type: 'select',
        options: [
          { value: 'helm', label: 'Cabeça / Elmo' },
          { value: 'chest', label: 'Torso / Peitoral' },
          { value: 'shoulders', label: 'Ombreiras' },
          { value: 'gauntlets', label: 'Manoplas' },
          { value: 'boots', label: 'Botas' },
          { value: 'cape', label: 'Capa / Mochila' },
        ],
      },
      {
        key: 'bodySocket',
        label: 'Articulação Alvo',
        type: 'select',
        options: [
          { value: 'head', label: 'Cabeça' },
          { value: 'spine', label: 'Tronco' },
          { value: 'arms', label: 'Braços' },
          { value: 'legs', label: 'Pernas' },
        ],
      },
    ],
    defaultCategoryData: {
      equipSlot: 'helm',
      bodySocket: 'head',
    },
  },
  {
    id: 'accessory',
    label: 'Acessório',
    shortLabel: 'Acessório',
    description: 'Mochilas, aljavas, lanternas de cintura, amuletos e capas acopláveis.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_accessory',
        kind: 'socket',
        label: 'Ponto de Acoplamento',
        position: { x: 0, y: 0, z: 0 },
      },
    ],
    defaultColliders: [],
    fields: [
      {
        key: 'attachSocket',
        label: 'Encaixe',
        type: 'select',
        options: [
          { value: 'back', label: 'Costas / Mochila' },
          { value: 'belt', label: 'Cintura' },
          { value: 'shoulder', label: 'Ombro' },
        ],
      },
    ],
    defaultCategoryData: {
      attachSocket: 'back',
    },
  },
  {
    id: 'resource',
    label: 'Recurso Bruto',
    shortLabel: 'Recurso',
    description: 'Veios de minério, toras de madeira, feixes e matérias-primas de coleta.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [],
    defaultColliders: [
      {
        id: 'col_resource',
        shape: 'box',
        center: { x: 0, y: 2, z: 0 },
        size: { x: 4, y: 4, z: 4 },
      },
    ],
    fields: [
      {
        key: 'resourceTier',
        label: 'Raridade / Camada',
        type: 'select',
        options: [
          { value: 'common', label: 'Comum' },
          { value: 'uncommon', label: 'Incomum' },
          { value: 'rare', label: 'Raro' },
        ],
      },
      {
        key: 'harvestTool',
        label: 'Ferramenta Ideal',
        type: 'select',
        options: [
          { value: 'pickaxe', label: 'Picareta' },
          { value: 'hatchet', label: 'Machado' },
          { value: 'hand', label: 'Coleta Manual' },
        ],
      },
    ],
    defaultCategoryData: {
      resourceTier: 'common',
      harvestTool: 'pickaxe',
    },
  },
  {
    id: 'item',
    label: 'Recurso / Item Coletável',
    shortLabel: 'Item',
    description: 'Minérios, gemas, poções, madeira e itens dropáveis no mundo.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [],
    defaultColliders: [
      {
        id: 'col_pickup',
        shape: 'sphere',
        center: { x: 0, y: 1, z: 0 },
        size: { x: 2, y: 2, z: 2 },
        isTrigger: true,
      },
    ],
    fields: [
      {
        key: 'itemKind',
        label: 'Natureza do Item',
        type: 'select',
        options: [
          { value: 'ore', label: 'Minério / Lingote' },
          { value: 'consumable', label: 'Poção / Alimento' },
          { value: 'material', label: 'Recurso Bruto' },
          { value: 'relic', label: 'Relíquia / Troféu' },
        ],
      },
      {
        key: 'pickupScale',
        label: 'Escala de Coleta',
        type: 'number',
        min: 0.1,
        max: 4,
        step: 0.1,
      },
      {
        key: 'autoCollider',
        label: 'Colisão de Coleta',
        type: 'select',
        options: [
          { value: 'sphere', label: 'Esfera (Trigger)' },
          { value: 'box', label: 'Caixa Envolvente' },
        ],
      },
    ],
    defaultCategoryData: {
      itemKind: 'ore',
      pickupScale: 0.6,
      autoCollider: 'sphere',
    },
  },
  {
    id: 'furniture',
    label: 'Móvel / Decoração',
    shortLabel: 'Móvel',
    description: 'Mesas, cadeiras, estantes, camas, barris e mobiliário de interiores.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [],
    defaultColliders: [
      {
        id: 'col_furniture',
        shape: 'box',
        center: { x: 0, y: 2, z: 0 },
        size: { x: 6, y: 4, z: 4 },
      },
    ],
    fields: [
      {
        key: 'furnitureRole',
        label: 'Tipo de Móvel',
        type: 'select',
        options: [
          { value: 'table', label: 'Mesa / Balcão' },
          { value: 'chair', label: 'Assento / Banco' },
          { value: 'shelf', label: 'Estante / Armário' },
          { value: 'bed', label: 'Cama' },
        ],
      },
    ],
    defaultCategoryData: {
      furnitureRole: 'table',
    },
  },
  {
    id: 'station',
    label: 'Móvel / Estação de Fabricação',
    shortLabel: 'Estação',
    description: 'Forjas, bigornas, bancadas, altares, mesas e mobiliário interativo.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_interact',
        kind: 'interaction',
        label: 'Ponto de Interação',
        position: { x: 0, y: 1, z: 3 },
        direction: { x: 0, y: 0, z: -1 },
      },
    ],
    defaultColliders: [
      {
        id: 'col_station',
        shape: 'box',
        center: { x: 0, y: 3, z: 0 },
        size: { x: 6, y: 6, z: 4 },
      },
    ],
    fields: [
      {
        key: 'stationRole',
        label: 'Função no Jogo',
        type: 'select',
        options: [
          { value: 'forge', label: 'Forja / Fundição' },
          { value: 'workbench', label: 'Bancada de Criação' },
          { value: 'alchemy', label: 'Altar / Alquimia' },
          { value: 'storage', label: 'Baú / Armazenamento' },
          { value: 'furniture', label: 'Mobiliário Decorativo' },
        ],
      },
      {
        key: 'interactionPoint',
        label: 'Ponto de Interação',
        type: 'vector3',
      },
      {
        key: 'interactionRadius',
        label: 'Raio de Interação (u)',
        type: 'number',
        min: 0.5,
        max: 12,
        step: 0.5,
      },
    ],
    defaultCategoryData: {
      stationRole: 'forge',
      interactionPoint: { x: 0, y: 1, z: 3 },
      interactionRadius: 2.5,
    },
  },
  {
    id: 'structure',
    label: 'Construção / Estrutura Modular',
    shortLabel: 'Estrutura',
    description: 'Paredes, pisos, pilares, telhados e portas com pivô, eixo de abertura e encaixes.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [
      {
        id: 'anchor_snap_a',
        kind: 'mount',
        label: 'Encaixe Modular A',
        position: { x: 4, y: 0, z: 0 },
        direction: { x: 1, y: 0, z: 0 },
      },
    ],
    defaultColliders: [
      {
        id: 'col_structure',
        shape: 'box',
        center: { x: 0, y: 4, z: 0 },
        size: { x: 8, y: 8, z: 2 },
      },
    ],
    fields: [
      {
        key: 'moduleRole',
        label: 'Peça Modular',
        type: 'select',
        options: [
          { value: 'wall', label: 'Parede' },
          { value: 'floor', label: 'Piso / Laje' },
          { value: 'pillar', label: 'Pilar / Coluna' },
          { value: 'roof', label: 'Telhado' },
          { value: 'door', label: 'Porta (Articulada)' },
          { value: 'window', label: 'Janela / Grade' },
        ],
      },
      {
        key: 'hingeAxis',
        label: 'Eixo de Abertura (Portas)',
        type: 'select',
        options: [
          { value: 'none', label: 'Fixo (Sem abertura)' },
          { value: 'Y', label: 'Eixo Y (Dobradiça vertical)' },
          { value: 'X', label: 'Eixo X (Basculante)' },
          { value: 'slide_X', label: 'Deslizante X' },
        ],
      },
      {
        key: 'snapGridUnit',
        label: 'Módulo de Encaixe (vox)',
        type: 'number',
        min: 1,
        max: 32,
        step: 1,
      },
    ],
    defaultCategoryData: {
      moduleRole: 'wall',
      hingeAxis: 'none',
      snapGridUnit: 8,
    },
  },
  {
    id: 'environment',
    label: 'Vegetação / Elemento Ambiental',
    shortLabel: 'Ambiente',
    description: 'Árvores, arbustos, rochas, cristais e adereços de bioma.',
    defaultOrigin: { x: 0, y: 0, z: 0 },
    defaultPivot: { x: 0, y: 0, z: 0 },
    defaultAnchors: [],
    defaultColliders: [
      {
        id: 'col_env',
        shape: 'capsule',
        center: { x: 0, y: 4, z: 0 },
        size: { x: 4, y: 8, z: 4 },
      },
    ],
    fields: [
      {
        key: 'envKind',
        label: 'Tipo Ambiental',
        type: 'select',
        options: [
          { value: 'tree', label: 'Árvore / Tronco' },
          { value: 'foliage', label: 'Arbusto / Folhagem' },
          { value: 'rock', label: 'Rocha / Cristal' },
          { value: 'ruin_prop', label: 'Ruína / Detalhe' },
        ],
      },
      {
        key: 'placementSurface',
        label: 'Superfície de Apoio',
        type: 'select',
        options: [
          { value: 'ground', label: 'Terreno' },
          { value: 'cliff', label: 'Encosta / Rocha' },
          { value: 'water', label: 'Superfície Aquática' },
        ],
      },
      {
        key: 'solidCollision',
        label: 'Colisão Sólida',
        type: 'boolean',
      },
    ],
    defaultCategoryData: {
      envKind: 'tree',
      placementSurface: 'ground',
      solidCollision: true,
    },
  },
];

const registryMap = new Map<AssetCategoryId, AssetCategoryModule>(
  BUILTIN_CATEGORIES.map((cat) => [cat.id, cat]),
);

export function registerAssetCategory(moduleDef: AssetCategoryModule): void {
  registryMap.set(moduleDef.id, moduleDef);
}

export function listAssetCategories(): AssetCategoryModule[] {
  return Array.from(registryMap.values());
}

export function getAssetCategory(id: AssetCategoryId | undefined | null): AssetCategoryModule {
  if (id && registryMap.has(id)) {
    return registryMap.get(id)!;
  }
  return registryMap.get('character')!;
}

export function cloneVector3(v: Vector3Tuple): Vector3Tuple {
  return { x: v.x, y: v.y, z: v.z };
}

export function createDefaultTransformForCategory(id: AssetCategoryId): MfsTransform {
  const cat = getAssetCategory(id);
  return {
    origin: cloneVector3(cat.defaultOrigin),
    pivot: cloneVector3(cat.defaultPivot),
    orientation: { x: 0, y: 0, z: 0 },
    scale: 1,
  };
}

export function resolveCategoryData(
  id: AssetCategoryId,
  existing?: Record<string, unknown>,
): CategorySpecificData {
  const cat = getAssetCategory(id);
  const resolved: CategorySpecificData = {};

  for (const [k, defaultVal] of Object.entries(cat.defaultCategoryData)) {
    const raw = existing?.[k];
    if (typeof defaultVal === 'object' && defaultVal !== null) {
      if (
        raw &&
        typeof raw === 'object' &&
        typeof (raw as Vector3Tuple).x === 'number' &&
        typeof (raw as Vector3Tuple).y === 'number' &&
        typeof (raw as Vector3Tuple).z === 'number'
      ) {
        resolved[k] = {
          x: (raw as Vector3Tuple).x,
          y: (raw as Vector3Tuple).y,
          z: (raw as Vector3Tuple).z,
        };
      } else {
        resolved[k] = cloneVector3(defaultVal);
      }
    } else if (typeof raw === typeof defaultVal) {
      resolved[k] = raw as string | number | boolean;
    } else {
      resolved[k] = defaultVal;
    }
  }

  return resolved;
}
