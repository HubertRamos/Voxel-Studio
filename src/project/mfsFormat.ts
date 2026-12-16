import type {
  AnchorKind,
  AssetCategoryId,
  BaseBodyPresetId,
  CategorySpecificData,
  EntityComponent,
  EntityTemplateId,
  JointAxesConfig,
  JointRotationLimits,
  MfsAnchorPoint,
  MfsBaseBodyRecord,
  MfsCollider,
  MfsEntityData,
  MfsGroup,
  MfsJoint,
  MfsLayer,
  MfsMaterial,
  MfsMetadata,
  MfsProjectFile,
  MfsSkeleton,
  MfsTransform,
  SavedProjectRecord,
  SpatialUnitConfig,
  StudioMode,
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
  hasBlockTransform,
  isFreeTransformedBlockWithinBounds,
  normalizeBlockTransform,
} from '../voxel/blockTransform';
import { sanitizeBlockFaces } from '../voxel/facePaint';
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
import {
  buildSkeletonFromComponents,
  cloneAnchorPoint,
  cloneComponent,
  createDefaultAxes,
  createDefaultLimits,
  createEntityComponent,
  syncGroupsWithComponents,
} from '../entity/componentSystem';
import { getEntityTemplate } from '../entity/entityTemplates';
import { buildBaseBodyBlocksAndGroups } from '../entity/baseBodies';

export const MFS_FORMAT_ID = 'MYTHFORGE_MFS' as const;
export const MFS_FORMAT_VERSION = '1.4.0' as const;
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

function parseAxes(raw: unknown): JointAxesConfig {
  if (!raw || typeof raw !== 'object') return createDefaultAxes();
  const r = raw as Record<string, unknown>;
  return {
    x: r.x === undefined ? true : Boolean(r.x),
    y: r.y === undefined ? true : Boolean(r.y),
    z: r.z === undefined ? true : Boolean(r.z),
  };
}

function parseLimits(raw: unknown): JointRotationLimits {
  const defaults = createDefaultLimits();
  if (!raw || typeof raw !== 'object') return defaults;
  const r = raw as Record<string, unknown>;
  const parseAxis = (val: unknown, fb: { min: number; max: number }) => {
    if (!val || typeof val !== 'object') return { ...fb };
    const o = val as Record<string, unknown>;
    const min = typeof o.min === 'number' && Number.isFinite(o.min) ? Math.max(-180, Math.min(180, o.min)) : fb.min;
    const max = typeof o.max === 'number' && Number.isFinite(o.max) ? Math.max(-180, Math.min(180, o.max)) : fb.max;
    return { min: Math.min(min, max), max: Math.max(min, max) };
  };
  return {
    x: parseAxis(r.x, defaults.x),
    y: parseAxis(r.y, defaults.y),
    z: parseAxis(r.z, defaults.z),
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
      ...(a.rotation ? { rotation: cloneVector3(a.rotation) } : {}),
      ...(a.direction ? { direction: cloneVector3(a.direction) } : {}),
    })),
    joints: [],
    skeleton: null,
    animations: [],
    entity: null,
    baseBodies: [],
    categoryData: resolveCategoryData(assetType),
    extensions: {},
  };
}

export interface CreateProjectOptions {
  projectName?: string;
  assetType?: AssetCategoryId;
  studioMode?: StudioMode;
  entityType?: EntityTemplateId | null;
  baseBodyPresetId?: BaseBodyPresetId | null;
}

export function createEmptyProject(
  projectNameOrOptions: string | CreateProjectOptions = 'Novo Ativo',
  assetTypeArg: AssetCategoryId = DEFAULT_ASSET_TYPE,
): MfsProjectFile {
  const opts: CreateProjectOptions =
    typeof projectNameOrOptions === 'string'
      ? { projectName: projectNameOrOptions, assetType: assetTypeArg }
      : projectNameOrOptions;

  const studioMode: StudioMode =
    opts.studioMode ?? (opts.entityType ? 'entity' : 'asset');
  const entityType: EntityTemplateId | null =
    studioMode === 'entity' ? (opts.entityType ?? 'humanoid') : null;

  const assetType: AssetCategoryId =
    opts.assetType ?? (studioMode === 'entity' ? 'character' : DEFAULT_ASSET_TYPE);
  const projectName = (opts.projectName ?? (entityType === 'humanoid' ? 'Novo Humanoide' : 'Novo Ativo')).trim() || 'Novo Ativo';

  const now = new Date().toISOString();
  const baseMeta = createDefaultMetadata(assetType, false);

  if (studioMode === 'entity' && entityType) {
    const template = getEntityTemplate(entityType);
    const components = template.createInitialComponents();
    let groups = syncGroupsWithComponents([], components);
    const { joints, skeleton } = buildSkeletonFromComponents(components);
    const anchors = template.createInitialAnchors();
    let initialVoxels = template.createInitialVoxels
      ? template.createInitialVoxels(DEFAULT_MATERIAL_ID)
      : [];
    const baseBodies: MfsBaseBodyRecord[] = [];

    if (opts.baseBodyPresetId) {
      const builtBody = buildBaseBodyBlocksAndGroups({
        presetId: opts.baseBodyPresetId,
        materialId: DEFAULT_MATERIAL_ID,
        layerId: baseMeta.layers[0]?.id,
        existingGroups: groups,
        components,
        preserveExisting: false,
      });
      initialVoxels = builtBody.blocks;
      groups = syncGroupsWithComponents([...groups, ...builtBody.newGroups], components);
      baseBodies.push(builtBody.record);
    }

    return {
      format: MFS_FORMAT_ID,
      version: MFS_FORMAT_VERSION,
      projectId: generateProjectId(),
      projectName,
      assetType,
      voxelUnit: DEFAULT_VOXEL_UNIT,
      spatialUnit: createDefaultSpatialUnit(),
      createdAt: now,
      updatedAt: now,
      transform: createDefaultTransformForCategory(assetType),
      voxels: initialVoxels,
      metadata: {
        ...baseMeta,
        groups,
        anchors,
        joints,
        skeleton,
        baseBodies,
        entity: {
          studioMode: 'entity',
          entityType,
          components,
          assembled: true,
        },
        categoryData: {
          ...baseMeta.categoryData,
          rigProfile: entityType === 'humanoid' ? 'biped' : String(baseMeta.categoryData.rigProfile ?? 'biped'),
          baseHeightVoxels: template.defaultBaseHeightVoxels,
          prepareJoints: true,
        },
      },
    };
  }

  return {
    format: MFS_FORMAT_ID,
    version: MFS_FORMAT_VERSION,
    projectId: generateProjectId(),
    projectName,
    assetType,
    voxelUnit: DEFAULT_VOXEL_UNIT,
    spatialUnit: createDefaultSpatialUnit(),
    createdAt: now,
    updatedAt: now,
    transform: createDefaultTransformForCategory(assetType),
    voxels: [],
    metadata: baseMeta,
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
  joints?: MfsJoint[];
  skeleton?: MfsSkeleton | null;
  entity?: MfsEntityData | null;
  baseBodies?: MfsBaseBodyRecord[];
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

  const rawGroups = params.groups
    ? params.groups.map((g) => ({ ...g }))
    : Array.isArray(existing?.groups)
      ? existing.groups.map((g) => ({ ...g }))
      : [];

  const entityData =
    params.entity !== undefined ? params.entity : existing?.entity ?? null;

  const components = entityData?.components?.map(cloneComponent) ?? [];
  const syncedGroups =
    components.length > 0 ? syncGroupsWithComponents(rawGroups, components) : rawGroups;

  const derivedSkeleton =
    components.length > 0 ? buildSkeletonFromComponents(components) : null;

  const joints = derivedSkeleton
    ? derivedSkeleton.joints
    : Array.isArray(params.joints)
      ? params.joints
      : Array.isArray(existing?.joints)
        ? existing.joints
        : [];

  const skeleton = derivedSkeleton
    ? derivedSkeleton.skeleton
    : params.skeleton !== undefined
      ? params.skeleton
      : existing?.skeleton ?? null;

  const anchors = Array.isArray(params.anchors)
    ? params.anchors.map(cloneAnchorPoint)
    : Array.isArray(existing?.anchors)
      ? existing.anchors.map(cloneAnchorPoint)
      : baseMeta.anchors;

  const baseBodies = Array.isArray(params.baseBodies)
    ? params.baseBodies.map((b) => ({ ...b }))
    : Array.isArray(existing?.baseBodies)
      ? existing.baseBodies.map((b) => ({ ...b }))
      : [];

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
      groups: syncedGroups,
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
      anchors,
      joints,
      skeleton,
      baseBodies,
      entity: entityData
        ? {
            studioMode: entityData.studioMode,
            entityType: entityData.entityType ?? null,
            components,
            assembled: entityData.assembled ?? true,
          }
        : null,
      animations: Array.isArray(existing?.animations) ? existing.animations : [],
      categoryData: resolveCategoryData(
        assetType,
        (params.categoryData ?? existing?.categoryData) as Record<string, unknown> | undefined,
      ),
      extensions:
        existing?.extensions && typeof existing.extensions === 'object'
          ? { ...existing.extensions }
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
      ...(g.jointComponentId === null
        ? { jointComponentId: null }
        : typeof g.jointComponentId === 'string' && g.jointComponentId.trim()
          ? { jointComponentId: g.jointComponentId.trim() }
          : {}),
      ...(g.secondaryJointComponentId === null
        ? { secondaryJointComponentId: null }
        : typeof g.secondaryJointComponentId === 'string' &&
            g.secondaryJointComponentId.trim()
          ? { secondaryJointComponentId: g.secondaryJointComponentId.trim() }
          : {}),
      ...(typeof g.secondaryWeight === 'number' && Number.isFinite(g.secondaryWeight)
        ? { secondaryWeight: Math.max(0, Math.min(1, g.secondaryWeight)) }
        : {}),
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

const VALID_ANCHOR_KINDS = new Set<AnchorKind>([
  'grip',
  'socket',
  'interaction',
  'hinge',
  'mount',
  'custom',
]);

function sanitizeAnchors(raw: unknown, fallback: MfsAnchorPoint[]): MfsAnchorPoint[] {
  if (!Array.isArray(raw)) return fallback;
  const out: MfsAnchorPoint[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const id =
      typeof a.id === 'string' && a.id.trim()
        ? a.id.trim()
        : `anchor_${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const kind: AnchorKind =
      typeof a.kind === 'string' && VALID_ANCHOR_KINDS.has(a.kind as AnchorKind)
        ? (a.kind as AnchorKind)
        : 'custom';

    out.push({
      id,
      kind,
      label: typeof a.label === 'string' && a.label.trim() ? a.label.trim() : 'Ponto de Conexão',
      position: parseVector3(a.position, { x: 0, y: 0, z: 0 }),
      ...(a.rotation ? { rotation: parseVector3(a.rotation, { x: 0, y: 0, z: 0 }) } : {}),
      ...(a.direction ? { direction: parseVector3(a.direction, { x: 0, y: 0, z: 1 }) } : {}),
      parentComponentId:
        typeof a.parentComponentId === 'string' && a.parentComponentId.trim()
          ? a.parentComponentId.trim()
          : null,
    });
  }
  return out;
}

function sanitizeJoints(raw: unknown): MfsJoint[] {
  if (!Array.isArray(raw)) return [];
  const out: MfsJoint[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const j = item as Record<string, unknown>;
    if (typeof j.id !== 'string' || !j.id.trim()) continue;
    out.push({
      id: j.id.trim(),
      name: typeof j.name === 'string' && j.name.trim() ? j.name.trim() : 'Joint',
      parentJointId: typeof j.parentJointId === 'string' ? j.parentJointId : null,
      ...(typeof j.componentId === 'string' ? { componentId: j.componentId } : {}),
      pivot: parseVector3(j.pivot, { x: 0, y: 0, z: 0 }),
      ...(j.orientation ? { orientation: parseVector3(j.orientation, { x: 0, y: 0, z: 0 }) } : {}),
      ...(j.enabledAxes ? { enabledAxes: parseAxes(j.enabledAxes) } : {}),
      ...(j.rotationLimits ? { rotationLimits: parseLimits(j.rotationLimits) } : {}),
    });
  }
  return out;
}

function sanitizeComponents(raw: unknown): EntityComponent[] {
  if (!Array.isArray(raw)) return [];
  const out: EntityComponent[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const id = typeof c.id === 'string' && c.id.trim() ? c.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const rawGuide =
      c.guideBounds && typeof c.guideBounds === 'object'
        ? (c.guideBounds as Record<string, unknown>)
        : null;

    out.push(
      createEntityComponent({
        id,
        name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : 'Componente',
        displayName:
          typeof c.displayName === 'string' && c.displayName.trim()
            ? c.displayName.trim()
            : undefined,
        parentId: typeof c.parentId === 'string' && c.parentId.trim() ? c.parentId.trim() : null,
        groupId: typeof c.groupId === 'string' && c.groupId.trim() ? c.groupId.trim() : `grp_${id}`,
        kind:
          c.kind === 'joint' || c.kind === 'part' || c.kind === 'group' ? c.kind : 'part',
        side:
          c.side === 'center' || c.side === 'left' || c.side === 'right'
            ? c.side
            : 'center',
        mirrorComponentId:
          typeof c.mirrorComponentId === 'string' && c.mirrorComponentId.trim()
            ? c.mirrorComponentId.trim()
            : null,
        pivot: parseVector3(c.pivot, { x: 0, y: 0, z: 0 }),
        localOffset: parseVector3(c.localOffset, { x: 0, y: 0, z: 0 }),
        orientation: parseVector3(c.orientation, { x: 0, y: 0, z: 0 }),
        localScale: parseVector3(c.localScale, { x: 1, y: 1, z: 1 }),
        enabledAxes: parseAxes(c.enabledAxes),
        rotationLimits: parseLimits(c.rotationLimits),
        guideBounds:
          rawGuide && rawGuide.min && rawGuide.max
            ? {
                min: parseVector3(rawGuide.min, { x: 0, y: 0, z: 0 }),
                max: parseVector3(rawGuide.max, { x: 1, y: 1, z: 1 }),
              }
            : null,
        visible: c.visible === undefined ? true : Boolean(c.visible),
        locked: Boolean(c.locked),
        tags: Array.isArray(c.tags)
          ? c.tags.filter((t): t is string => typeof t === 'string')
          : undefined,
      }),
    );
  }
  return out;
}

function sanitizeEntityData(raw: unknown): MfsEntityData | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  const components = sanitizeComponents(e.components);
  const studioMode: StudioMode = e.studioMode === 'entity' ? 'entity' : 'asset';
  if (studioMode === 'asset' && components.length === 0 && !e.entityType) {
    return null;
  }
  return {
    studioMode,
    entityType:
      typeof e.entityType === 'string' && e.entityType.trim()
        ? (e.entityType.trim() as EntityTemplateId)
        : null,
    components,
    assembled: e.assembled === undefined ? true : Boolean(e.assembled),
  };
}

export interface ParseMfsResult {
  project: MfsProjectFile;
  migratedFromVersion: string | null;
}

export function parseMfsFileWithInfo(rawText: string): ParseMfsResult {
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

  const sourceVersion = obj.version;
  const migratedFromVersion =
    sourceVersion !== MFS_FORMAT_VERSION ? sourceVersion : null;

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
  const rawGroups = sanitizeGroups(rawMeta.groups);
  const layers = sanitizeLayers(rawMeta.layers);
  const entityData = sanitizeEntityData(rawMeta.entity);
  const groups =
    entityData && entityData.components.length > 0
      ? syncGroupsWithComponents(rawGroups, entityData.components)
      : rawGroups;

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

    let parsedTransform = undefined;
    if (raw.transform && typeof raw.transform === 'object') {
      const rt = raw.transform as Record<string, unknown>;
      parsedTransform = normalizeBlockTransform({
        position: parseVector3(rt.position, { x: 0, y: 0, z: 0 }),
        rotation: parseVector3(rt.rotation, { x: 0, y: 0, z: 0 }),
        scale: parseVector3(rt.scale, { x: 1, y: 1, z: 1 }),
      });
    }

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
      ...(parsedTransform ? { transform: parsedTransform } : {}),
    };

    if (typeof raw.groupId === 'string' && raw.groupId) block.groupId = raw.groupId;
    if (typeof raw.layerId === 'string' && raw.layerId) block.layerId = raw.layerId;
    if (raw.jointComponentId === null) {
      block.jointComponentId = null;
    } else if (typeof raw.jointComponentId === 'string' && raw.jointComponentId.trim()) {
      block.jointComponentId = raw.jointComponentId.trim();
    }
    if (raw.secondaryJointComponentId === null) {
      block.secondaryJointComponentId = null;
    } else if (
      typeof raw.secondaryJointComponentId === 'string' &&
      raw.secondaryJointComponentId.trim()
    ) {
      block.secondaryJointComponentId = raw.secondaryJointComponentId.trim();
    }
    if (typeof raw.secondaryWeight === 'number' && Number.isFinite(raw.secondaryWeight)) {
      block.secondaryWeight = Math.max(0, Math.min(1, raw.secondaryWeight));
    }
    if (raw.faces && typeof raw.faces === 'object') {
      const cleanFaces = sanitizeBlockFaces(raw.faces as Record<string, unknown>);
      if (cleanFaces) {
        block.faces = cleanFaces;
      }
    }
    if (raw.baseBodyId === null) {
      block.baseBodyId = null;
    } else if (typeof raw.baseBodyId === 'string' && raw.baseBodyId.trim()) {
      block.baseBodyId = raw.baseBodyId.trim();
    }

    if (hasBlockTransform(block)) {
      if (!isFreeTransformedBlockWithinBounds(block)) continue;
    } else {
      if (!isBlockWithinBounds(block)) continue;
      if (
        validatedBlocks.some(
          (existing) => !hasBlockTransform(existing) && blocksOverlap(existing, block),
        )
      ) {
        continue;
      }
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
  const joints = sanitizeJoints(rawMeta.joints);
  const rawSkel =
    rawMeta.skeleton && typeof rawMeta.skeleton === 'object'
      ? (rawMeta.skeleton as Record<string, unknown>)
      : null;

  const skeleton: MfsSkeleton | null = rawSkel
    ? {
        rootJointId:
          typeof rawSkel.rootJointId === 'string' ? rawSkel.rootJointId : null,
        joints: Array.isArray(rawSkel.joints) ? sanitizeJoints(rawSkel.joints) : joints,
      }
    : null;

  const baseBodies: MfsBaseBodyRecord[] = Array.isArray(rawMeta.baseBodies)
    ? rawMeta.baseBodies
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          instanceId:
            typeof item.instanceId === 'string' && item.instanceId.trim()
              ? item.instanceId.trim()
              : `bb_${Math.random().toString(36).slice(2, 8)}`,
          presetId:
            typeof item.presetId === 'string' && item.presetId.trim()
              ? item.presetId.trim()
              : 'humanoid_basic',
          archetypeId:
            typeof item.archetypeId === 'string' && item.archetypeId.trim()
              ? item.archetypeId.trim()
              : 'humanoid',
          name:
            typeof item.name === 'string' && item.name.trim()
              ? item.name.trim()
              : 'Corpo-Base',
          createdAt:
            typeof item.createdAt === 'string' && item.createdAt
              ? item.createdAt
              : new Date().toISOString(),
        }))
    : [];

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
    anchors: sanitizeAnchors(rawMeta.anchors, baseMeta.anchors),
    joints,
    skeleton,
    baseBodies,
    animations: Array.isArray(rawMeta.animations)
      ? (rawMeta.animations as MfsMetadata['animations'])
      : [],
    entity: entityData,
    categoryData: resolveCategoryData(
      assetType,
      rawMeta.categoryData && typeof rawMeta.categoryData === 'object'
        ? (rawMeta.categoryData as Record<string, unknown>)
        : undefined,
    ),
    extensions:
      rawMeta.extensions && typeof rawMeta.extensions === 'object'
        ? { ...(rawMeta.extensions as Record<string, unknown>) }
        : {},
  };

  const now = new Date().toISOString();

  return {
    migratedFromVersion,
    project: {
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
    },
  };
}

export function parseMfsFile(rawText: string): MfsProjectFile {
  return parseMfsFileWithInfo(rawText).project;
}

export function sanitizeFilename(projectName: string, ext = 'mfs'): string {
  const base = projectName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${base || 'mythforge_modelo'}.${ext}`;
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
