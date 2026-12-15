import type {
  AssetCategoryId,
  CategorySpecificData,
  MfsAnchorPoint,
  MfsCollider,
  MfsGroup,
  MfsLayer,
  MfsMaterial,
  MfsMetadata,
  MfsProjectFile,
  MfsTransform,
  SavedProjectRecord,
  SpatialUnitConfig,
  Vector3Tuple,
  VoxelBlock,
} from '../types/voxel';
import {
  BASE_UNIT_CM,
  blocksOverlap,
  generateBlockId,
  isBlockWithinBounds,
  normalizeBlockSize,
  serializeBlockMap,
  type BlockMap,
} from '../voxel/voxelStore';
import {
  createDefaultMaterials,
  DEFAULT_MATERIAL_ID,
  normalizeHexColor,
} from '../materials/materials';
import {
  cloneVector3,
  createDefaultTransformForCategory,
  getAssetCategory,
  resolveCategoryData,
} from '../assets/registry';

export const MFS_FORMAT_ID = 'MYTHFORGE_MFS' as const;
export const MFS_FORMAT_VERSION = '1.2.0' as const;
export const DEFAULT_VOXEL_UNIT = 1.0;
export const DEFAULT_ASSET_TYPE: AssetCategoryId = 'character';
const LOCAL_STORAGE_KEY = 'mythforge_voxel_studio_projects_v2';
const LEGACY_LOCAL_STORAGE_KEY = 'mythforge_voxel_studio_projects_v1';

export function createDefaultSpatialUnit(): SpatialUnitConfig {
  return {
    baseUnitCm: BASE_UNIT_CM,
    label: '0,8 cm',
  };
}

export function createDefaultLayers(): MfsLayer[] {
  return [
    {
      id: 'layer_main',
      name: 'Camada Principal',
      visible: true,
      locked: false,
    },
  ];
}

export function generateProjectId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mfs_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function parseVector3(raw: unknown, fallback: Vector3Tuple): Vector3Tuple {
  if (!raw || typeof raw !== 'object') return cloneVector3(fallback);
  const v = raw as Record<string, unknown>;
  return {
    x: typeof v.x === 'number' && Number.isFinite(v.x) ? v.x : fallback.x,
    y: typeof v.y === 'number' && Number.isFinite(v.y) ? v.y : fallback.y,
    z: typeof v.z === 'number' && Number.isFinite(v.z) ? v.z : fallback.z,
  };
}

export function createDefaultMetadata(
  assetType: AssetCategoryId = DEFAULT_ASSET_TYPE,
  symmetryX = false,
): MfsMetadata {
  const cat = getAssetCategory(assetType);
  return {
    targetGame: 'MYTHFORGE FRONTIER',
    symmetryX,
    groups: [],
    layers: createDefaultLayers(),
    materials: createDefaultMaterials(),
    colliders: cat.defaultColliders.map((c) => ({
      ...c,
      center: cloneVector3(c.center),
      size: cloneVector3(c.size),
    })),
    anchors: cat.defaultAnchors.map((a) => ({
      ...a,
      position: cloneVector3(a.position),
      ...(a.direction ? { direction: cloneVector3(a.direction) } : {}),
    })),
    joints: [],
    skeleton: null,
    animations: [],
    categoryData: resolveCategoryData(assetType),
    extensions: {},
  };
}

export function createEmptyProject(
  projectName = 'Novo Ativo',
  assetType: AssetCategoryId = DEFAULT_ASSET_TYPE,
): MfsProjectFile {
  const now = new Date().toISOString();
  return {
    format: MFS_FORMAT_ID,
    version: MFS_FORMAT_VERSION,
    projectId: generateProjectId(),
    projectName: projectName.trim() || 'Novo Ativo',
    assetType,
    voxelUnit: DEFAULT_VOXEL_UNIT,
    spatialUnit: createDefaultSpatialUnit(),
    createdAt: now,
    updatedAt: now,
    transform: createDefaultTransformForCategory(assetType),
    voxels: [],
    metadata: createDefaultMetadata(assetType, false),
  };
}

export function buildMfsProject(params: {
  projectId: string;
  projectName: string;
  assetType?: AssetCategoryId;
  voxelUnit: number;
  spatialUnit?: SpatialUnitConfig;
  createdAt: string;
  transform?: Partial<MfsTransform>;
  voxels: BlockMap;
  symmetryX: boolean;
  groups?: MfsGroup[];
  layers?: MfsLayer[];
  materials?: MfsMaterial[];
  colliders?: MfsCollider[];
  anchors?: MfsAnchorPoint[];
  categoryData?: CategorySpecificData;
  existingMetadata?: Partial<MfsMetadata>;
}): MfsProjectFile {
  const assetType = params.assetType || DEFAULT_ASSET_TYPE;
  const baseTransform = createDefaultTransformForCategory(assetType);
  const baseMeta = createDefaultMetadata(assetType, params.symmetryX);
  const existing = params.existingMetadata;

  const transform: MfsTransform = {
    origin: parseVector3(params.transform?.origin, baseTransform.origin),
    pivot: parseVector3(params.transform?.pivot, baseTransform.pivot),
    orientation: parseVector3(params.transform?.orientation, baseTransform.orientation),
    scale:
      typeof params.transform?.scale === 'number' &&
      Number.isFinite(params.transform.scale) &&
      params.transform.scale > 0
        ? params.transform.scale
        : baseTransform.scale,
  };

  return {
    format: MFS_FORMAT_ID,
    version: MFS_FORMAT_VERSION,
    projectId: params.projectId || generateProjectId(),
    projectName: params.projectName.trim() || 'Sem Título',
    assetType,
    voxelUnit: Number.isFinite(params.voxelUnit) && params.voxelUnit > 0 ? params.voxelUnit : 1,
    spatialUnit: params.spatialUnit ?? createDefaultSpatialUnit(),
    createdAt: params.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    transform,
    voxels: serializeBlockMap(params.voxels),
    metadata: {
      ...baseMeta,
      groups: params.groups
        ? params.groups.map((g) => ({ ...g }))
        : Array.isArray(existing?.groups)
          ? existing.groups
          : [],
      layers: params.layers
        ? params.layers.map((l) => ({ ...l }))
        : Array.isArray(existing?.layers) && existing.layers.length > 0
          ? existing.layers
          : baseMeta.layers,
      materials: params.materials
        ? params.materials.map((m) => ({ ...m }))
        : Array.isArray(existing?.materials) && existing.materials.length > 0
          ? existing.materials
          : baseMeta.materials,
      colliders: Array.isArray(params.colliders)
        ? params.colliders
        : Array.isArray(existing?.colliders)
          ? existing.colliders
          : baseMeta.colliders,
      anchors: Array.isArray(params.anchors)
        ? params.anchors
        : Array.isArray(existing?.anchors)
          ? existing.anchors
          : baseMeta.anchors,
      joints: Array.isArray(existing?.joints) ? existing.joints : [],
      skeleton: existing?.skeleton ?? null,
      animations: Array.isArray(existing?.animations) ? existing.animations : [],
      categoryData: resolveCategoryData(
        assetType,
        (params.categoryData ?? existing?.categoryData) as Record<string, unknown> | undefined,
      ),
      extensions:
        existing?.extensions && typeof existing.extensions === 'object'
          ? existing.extensions
          : {},
      symmetryX: params.symmetryX,
    },
  };
}

export function exportToMfsJson(project: MfsProjectFile): string {
  return JSON.stringify(project, null, 2);
}

function sanitizeMaterials(raw: unknown): MfsMaterial[] {
  const defaults = createDefaultMaterials();
  if (!Array.isArray(raw) || raw.length === 0) return defaults;

  const list: MfsMaterial[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const id = typeof m.id === 'string' && m.id.trim() ? m.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);

    list.push({
      id,
      name: typeof m.name === 'string' && m.name.trim() ? m.name.trim() : 'Material',
      baseColor: typeof m.baseColor === 'string' ? normalizeHexColor(m.baseColor) : '#f59e0b',
      roughness:
        typeof m.roughness === 'number' && Number.isFinite(m.roughness)
          ? Math.max(0, Math.min(1, m.roughness))
          : 0.7,
      metalness:
        typeof m.metalness === 'number' && Number.isFinite(m.metalness)
          ? Math.max(0, Math.min(1, m.metalness))
          : 0.05,
      opacity:
        typeof m.opacity === 'number' && Number.isFinite(m.opacity)
          ? Math.max(0.1, Math.min(1, m.opacity))
          : 1,
      emissive: typeof m.emissive === 'string' ? normalizeHexColor(m.emissive) : '#000000',
      emissiveIntensity:
        typeof m.emissiveIntensity === 'number' && Number.isFinite(m.emissiveIntensity)
          ? Math.max(0, Math.min(2, m.emissiveIntensity))
          : 0,
      textureMapId: typeof m.textureMapId === 'string' ? m.textureMapId : null,
    });
  }

  return list.length > 0 ? list : defaults;
}

function sanitizeGroups(raw: unknown): MfsGroup[] {
  if (!Array.isArray(raw)) return [];
  const out: MfsGroup[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    if (typeof g.id !== 'string' || !g.id.trim()) continue;
    out.push({
      id: g.id.trim(),
      name: typeof g.name === 'string' && g.name.trim() ? g.name.trim() : 'Grupo',
      parentId: typeof g.parentId === 'string' ? g.parentId : null,
      visible: g.visible === undefined ? true : Boolean(g.visible),
      locked: Boolean(g.locked),
      layerId: typeof g.layerId === 'string' ? g.layerId : undefined,
      role: typeof g.role === 'string' ? g.role : undefined,
    });
  }
  return out;
}

function sanitizeLayers(raw: unknown): MfsLayer[] {
  if (!Array.isArray(raw) || raw.length === 0) return createDefaultLayers();
  const out: MfsLayer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const l = item as Record<string, unknown>;
    if (typeof l.id !== 'string' || !l.id.trim()) continue;
    out.push({
      id: l.id.trim(),
      name: typeof l.name === 'string' && l.name.trim() ? l.name.trim() : 'Camada',
      visible: l.visible === undefined ? true : Boolean(l.visible),
      locked: Boolean(l.locked),
    });
  }
  return out.length > 0 ? out : createDefaultLayers();
}

export function parseMfsFile(rawText: string): MfsProjectFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo .mfs não contém um JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estrutura do arquivo .mfs inválida.');
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.format !== MFS_FORMAT_ID) {
    throw new Error(
      `Identificador de formato inválido. Esperado "${MFS_FORMAT_ID}".`,
    );
  }

  if (typeof obj.version !== 'string' || !obj.version.startsWith('1.')) {
    throw new Error(
      `Versão do formato .mfs incompatível: "${String(obj.version)}".`,
    );
  }

  if (typeof obj.projectName !== 'string' || obj.projectName.trim().length === 0) {
    throw new Error('O arquivo .mfs não possui um nome de projeto válido.');
  }

  const assetType: AssetCategoryId =
    typeof obj.assetType === 'string' && obj.assetType.trim().length > 0
      ? obj.assetType.trim()
      : DEFAULT_ASSET_TYPE;

  const voxelUnit =
    typeof obj.voxelUnit === 'number' && Number.isFinite(obj.voxelUnit) && obj.voxelUnit > 0
      ? obj.voxelUnit
      : DEFAULT_VOXEL_UNIT;

  const rawSpatial =
    obj.spatialUnit && typeof obj.spatialUnit === 'object'
      ? (obj.spatialUnit as Record<string, unknown>)
      : {};
  const baseUnitCm =
    typeof rawSpatial.baseUnitCm === 'number' &&
    Number.isFinite(rawSpatial.baseUnitCm) &&
    rawSpatial.baseUnitCm > 0
      ? rawSpatial.baseUnitCm
      : BASE_UNIT_CM;
  const spatialUnit: SpatialUnitConfig = {
    baseUnitCm,
    label:
      typeof rawSpatial.label === 'string' && rawSpatial.label.trim()
        ? rawSpatial.label.trim()
        : `${String(baseUnitCm).replace('.', ',')} cm`,
  };

  if (!Array.isArray(obj.voxels)) {
    throw new Error('A lista de blocos do arquivo .mfs está ausente ou corrompida.');
  }

  const rawMeta =
    obj.metadata && typeof obj.metadata === 'object'
      ? (obj.metadata as Record<string, unknown>)
      : {};

  const materials = sanitizeMaterials(rawMeta.materials);
  const materialIds = new Set(materials.map((m) => m.id));
  const groups = sanitizeGroups(rawMeta.groups);
  const layers = sanitizeLayers(rawMeta.layers);

  const validatedBlocks: VoxelBlock[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < obj.voxels.length; i++) {
    const raw = obj.voxels[i] as Record<string, unknown> | null;
    if (
      !raw ||
      typeof raw !== 'object' ||
      typeof raw.x !== 'number' ||
      typeof raw.y !== 'number' ||
      typeof raw.z !== 'number' ||
      !Number.isFinite(raw.x) ||
      !Number.isFinite(raw.y) ||
      !Number.isFinite(raw.z)
    ) {
      throw new Error(`Bloco inválido no índice ${i}.`);
    }

    const size = normalizeBlockSize({
      w: typeof raw.w === 'number' && Number.isFinite(raw.w) ? raw.w : 1,
      h: typeof raw.h === 'number' && Number.isFinite(raw.h) ? raw.h : 1,
      d: typeof raw.d === 'number' && Number.isFinite(raw.d) ? raw.d : 1,
    });

    let id =
      typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateBlockId();
    while (seenIds.has(id)) {
      id = generateBlockId();
    }
    seenIds.add(id);

    const block: VoxelBlock = {
      id,
      x: Math.round(raw.x) || 0,
      y: Math.round(raw.y) || 0,
      z: Math.round(raw.z) || 0,
      w: size.w,
      h: size.h,
      d: size.d,
      color: typeof raw.color === 'string' ? normalizeHexColor(raw.color) : '#d97706',
      materialId:
        typeof raw.materialId === 'string' && materialIds.has(raw.materialId)
          ? raw.materialId
          : DEFAULT_MATERIAL_ID,
    };

    if (typeof raw.groupId === 'string' && raw.groupId) block.groupId = raw.groupId;
    if (typeof raw.layerId === 'string' && raw.layerId) block.layerId = raw.layerId;

    if (!isBlockWithinBounds(block)) continue;
    if (validatedBlocks.some((existing) => blocksOverlap(existing, block))) {
      continue;
    }

    validatedBlocks.push(block);
  }

  const defaultTransform = createDefaultTransformForCategory(assetType);
  const rawTransform =
    obj.transform && typeof obj.transform === 'object'
      ? (obj.transform as Record<string, unknown>)
      : {};

  const transform: MfsTransform = {
    origin: parseVector3(rawTransform.origin, defaultTransform.origin),
    pivot: parseVector3(rawTransform.pivot, defaultTransform.pivot),
    orientation: parseVector3(rawTransform.orientation, defaultTransform.orientation),
    scale:
      typeof rawTransform.scale === 'number' &&
      Number.isFinite(rawTransform.scale) &&
      rawTransform.scale > 0
        ? rawTransform.scale
        : defaultTransform.scale,
  };

  const baseMeta = createDefaultMetadata(assetType, false);

  const metadata: MfsMetadata = {
    targetGame:
      typeof rawMeta.targetGame === 'string' && rawMeta.targetGame.trim()
        ? rawMeta.targetGame.trim()
        : 'MYTHFORGE FRONTIER',
    symmetryX: Boolean(rawMeta.symmetryX),
    groups,
    layers,
    materials,
    colliders: Array.isArray(rawMeta.colliders)
      ? (rawMeta.colliders as MfsMetadata['colliders'])
      : baseMeta.colliders,
    anchors: Array.isArray(rawMeta.anchors)
      ? (rawMeta.anchors as MfsMetadata['anchors'])
      : baseMeta.anchors,
    joints: Array.isArray(rawMeta.joints) ? (rawMeta.joints as MfsMetadata['joints']) : [],
    skeleton:
      rawMeta.skeleton && typeof rawMeta.skeleton === 'object'
        ? (rawMeta.skeleton as MfsMetadata['skeleton'])
        : null,
    animations: Array.isArray(rawMeta.animations)
      ? (rawMeta.animations as MfsMetadata['animations'])
      : [],
    categoryData: resolveCategoryData(
      assetType,
      rawMeta.categoryData && typeof rawMeta.categoryData === 'object'
        ? (rawMeta.categoryData as Record<string, unknown>)
        : undefined,
    ),
    extensions:
      rawMeta.extensions && typeof rawMeta.extensions === 'object'
        ? (rawMeta.extensions as Record<string, unknown>)
        : {},
  };

  const now = new Date().toISOString();

  return {
    format: MFS_FORMAT_ID,
    version: MFS_FORMAT_VERSION,
    projectId:
      typeof obj.projectId === 'string' && obj.projectId.trim()
        ? obj.projectId
        : generateProjectId(),
    projectName: obj.projectName.trim(),
    assetType,
    voxelUnit,
    spatialUnit,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : now,
    transform,
    voxels: validatedBlocks,
    metadata,
  };
}

export function sanitizeFilename(projectName: string): string {
  const base = projectName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${base || 'mythforge_modelo'}.mfs`;
}

export function listSavedProjects(): SavedProjectRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw =
      window.localStorage.getItem(LOCAL_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedProjectRecord => Boolean(item && item.projectId && item.data))
      .map((item) => {
        const normalizedData = parseMfsFile(JSON.stringify(item.data));
        return {
          ...item,
          assetType: item.assetType || normalizedData.assetType,
          data: normalizedData,
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export function saveProjectToLocalStorage(project: MfsProjectFile): SavedProjectRecord[] {
  const existing = listSavedProjects().filter((r) => r.projectId !== project.projectId);
  const record: SavedProjectRecord = {
    projectId: project.projectId,
    projectName: project.projectName,
    assetType: project.assetType,
    updatedAt: project.updatedAt,
    voxelCount: project.voxels.length,
    data: project,
  };
  const next = [record, ...existing];
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function duplicateSavedProject(record: SavedProjectRecord): SavedProjectRecord[] {
  const now = new Date().toISOString();
  const cloned: MfsProjectFile = {
    ...record.data,
    projectId: generateProjectId(),
    projectName: `${record.projectName} (Cópia)`,
    createdAt: now,
    updatedAt: now,
  };
  return saveProjectToLocalStorage(cloned);
}

export function deleteSavedProject(projectId: string): SavedProjectRecord[] {
  const next = listSavedProjects().filter((r) => r.projectId !== projectId);
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}
