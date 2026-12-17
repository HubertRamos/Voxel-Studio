import type {
  AiBlueprintAnchorSpec,
  AiBlueprintFaceOverride,
  AiBlueprintGroupSpec,
  AiBlueprintMaterialSpec,
  AiBlueprintPrimitive,
  AiBlueprintPrimitiveType,
  AiComplexityLevel,
  AiDetailDensity,
  AiVisualStyle,
  AiVoxelBlueprint,
  TextToVoxelConfig,
} from '../ai/types';
import type { AnchorKind, AssetCategoryId, BlockFaceId } from '../types/voxel';
import { createServerGeminiClient, isGeminiConfigured } from './aiProviders';

export interface TextToVoxelServerResponse {
  status: number;
  body: Record<string, unknown>;
}

const VALID_DENSITIES = new Set<AiDetailDensity>(['low', 'medium', 'high']);
const VALID_COMPLEXITIES = new Set<AiComplexityLevel>([
  'simple',
  'balanced',
  'detailed',
]);
const VALID_STYLES = new Set<AiVisualStyle>([
  'medieval',
  'stylized',
  'realistic_voxel',
  'fantasy',
  'sci_fi',
]);
const VALID_ASSET_TYPES = new Set<AssetCategoryId>([
  'character',
  'creature',
  'weapon',
  'tool',
  'armor',
  'accessory',
  'resource',
  'item',
  'furniture',
  'station',
  'structure',
  'environment',
]);
const VALID_PRIMITIVE_TYPES = new Set<AiBlueprintPrimitiveType>([
  'box',
  'hollow_box',
  'arch',
  'tapered_prism',
  'cylinder_y',
  'dome',
  'curved_horn',
  'bevel_bar',
]);
const VALID_FACES = new Set<BlockFaceId>(['px', 'nx', 'py', 'ny', 'pz', 'nz']);
const VALID_ANCHOR_KINDS = new Set<AnchorKind>([
  'grip',
  'socket',
  'interaction',
  'hinge',
  'mount',
  'custom',
]);

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  return Math.round(clampNum(val, fallback, min, max));
}

function sanitizeHex(raw: unknown, fallback = '#94a3b8'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return fallback;
}

function sanitizeTuple3(
  raw: unknown,
  fallback: [number, number, number],
  minVal: number,
  maxVal: number,
): [number, number, number] {
  if (!Array.isArray(raw) || raw.length < 3) return fallback;
  return [
    clampNum(raw[0], fallback[0], minVal, maxVal),
    clampNum(raw[1], fallback[1], minVal, maxVal),
    clampNum(raw[2], fallback[2], minVal, maxVal),
  ];
}

function sanitizeTuple2(
  raw: unknown,
  fallback: [number, number],
  minVal: number,
  maxVal: number,
): [number, number] {
  if (!Array.isArray(raw) || raw.length < 2) return fallback;
  return [
    clampNum(raw[0], fallback[0], minVal, maxVal),
    clampNum(raw[1], fallback[1], minVal, maxVal),
  ];
}

export function sanitizeTextToVoxelRequest(rawBody: unknown): TextToVoxelConfig {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw Object.assign(new Error('Requisição inválida para geração 3D.'), {
      status: 400,
    });
  }

  const body = rawBody as Record<string, unknown>;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (prompt.length < 3) {
    throw Object.assign(
      new Error('Descreva o objeto desejado com pelo menos 3 caracteres.'),
      { status: 400 },
    );
  }
  if (prompt.length > 1200) {
    throw Object.assign(
      new Error('A descrição excede o limite de 1200 caracteres.'),
      { status: 400 },
    );
  }

  const detailDensity: AiDetailDensity =
    typeof body.detailDensity === 'string' &&
    VALID_DENSITIES.has(body.detailDensity as AiDetailDensity)
      ? (body.detailDensity as AiDetailDensity)
      : 'medium';

  const complexity: AiComplexityLevel =
    typeof body.complexity === 'string' &&
    VALID_COMPLEXITIES.has(body.complexity as AiComplexityLevel)
      ? (body.complexity as AiComplexityLevel)
      : 'balanced';

  const style: AiVisualStyle =
    typeof body.style === 'string' && VALID_STYLES.has(body.style as AiVisualStyle)
      ? (body.style as AiVisualStyle)
      : 'medieval';

  const assetType: AssetCategoryId | undefined =
    typeof body.assetType === 'string' &&
    VALID_ASSET_TYPES.has(body.assetType as AssetCategoryId)
      ? (body.assetType as AssetCategoryId)
      : undefined;

  const paletteColors: string[] = Array.isArray(body.paletteColors)
    ? body.paletteColors
        .slice(0, 12)
        .filter((c): c is string => typeof c === 'string')
        .map((c) => sanitizeHex(c, '#94a3b8'))
    : [];

  return {
    prompt,
    targetWidth: clampInt(body.targetWidth, 16, 4, 32),
    targetHeight: clampInt(body.targetHeight, 18, 4, 48),
    targetDepth: clampInt(body.targetDepth, 16, 4, 32),
    detailDensity,
    spatialUnitCm: clampNum(body.spatialUnitCm, 0.8, 0.1, 10),
    maxBlocks: clampInt(body.maxBlocks, 260, 8, 800),
    complexity,
    style,
    paletteColors,
    ...(assetType ? { assetType } : {}),
  };
}

const BLUEPRINT_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['projectName', 'assetType', 'symmetryX', 'summary', 'materials', 'groups', 'parts'],
  properties: {
    projectName: { type: 'string' },
    assetType: {
      type: 'string',
      enum: [
        'character',
        'creature',
        'weapon',
        'tool',
        'armor',
        'accessory',
        'resource',
        'item',
        'furniture',
        'station',
        'structure',
        'environment',
      ],
    },
    symmetryX: { type: 'boolean' },
    summary: { type: 'string' },
    materials: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'key',
          'name',
          'baseColor',
          'roughness',
          'metalness',
          'opacity',
          'emissive',
          'emissiveIntensity',
        ],
        properties: {
          key: { type: 'string' },
          name: { type: 'string' },
          baseColor: { type: 'string' },
          roughness: { type: 'number' },
          metalness: { type: 'number' },
          opacity: { type: 'number' },
          emissive: { type: 'string' },
          emissiveIntensity: { type: 'number' },
        },
      },
    },
    groups: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'name'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          role: { type: 'string' },
        },
      },
    },
    parts: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'name', 'type', 'groupId', 'materialKey', 'color'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          type: {
            type: 'string',
            enum: [
              'box',
              'hollow_box',
              'arch',
              'tapered_prism',
              'cylinder_y',
              'dome',
              'curved_horn',
              'bevel_bar',
            ],
          },
          groupId: { type: 'string' },
          materialKey: { type: 'string' },
          color: { type: 'string' },
          mirrorX: { type: 'boolean' },
          min: { type: 'array', items: { type: 'number' } },
          max: { type: 'array', items: { type: 'number' } },
          wallThickness: { type: 'number' },
          openFaces: {
            type: 'array',
            items: { type: 'string', enum: ['px', 'nx', 'py', 'ny', 'pz', 'nz'] },
          },
          archThickness: { type: 'number' },
          archAxis: { type: 'string', enum: ['x', 'z'] },
          center: { type: 'array', items: { type: 'number' } },
          baseSize: { type: 'array', items: { type: 'number' } },
          topSize: { type: 'array', items: { type: 'number' } },
          topOffset: { type: 'array', items: { type: 'number' } },
          height: { type: 'number' },
          radiusX: { type: 'number' },
          radiusY: { type: 'number' },
          radiusZ: { type: 'number' },
          hollow: { type: 'boolean' },
          hollowRadiusRatio: { type: 'number' },
          start: { type: 'array', items: { type: 'number' } },
          control: { type: 'array', items: { type: 'number' } },
          end: { type: 'array', items: { type: 'number' } },
          startRadius: { type: 'number' },
          endRadius: { type: 'number' },
          segments: { type: 'number' },
          faceOverrides: {
            type: 'object',
            properties: {
              px: {
                type: 'object',
                properties: { color: { type: 'string' }, materialKey: { type: 'string' } },
              },
              nx: {
                type: 'object',
                properties: { color: { type: 'string' }, materialKey: { type: 'string' } },
              },
              py: {
                type: 'object',
                properties: { color: { type: 'string' }, materialKey: { type: 'string' } },
              },
              ny: {
                type: 'object',
                properties: { color: { type: 'string' }, materialKey: { type: 'string' } },
              },
              pz: {
                type: 'object',
                properties: { color: { type: 'string' }, materialKey: { type: 'string' } },
              },
              nz: {
                type: 'object',
                properties: { color: { type: 'string' }, materialKey: { type: 'string' } },
              },
            },
          },
        },
      },
    },
    anchors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['kind', 'label', 'position'],
        properties: {
          kind: {
            type: 'string',
            enum: ['grip', 'socket', 'interaction', 'hinge', 'mount', 'custom'],
          },
          label: { type: 'string' },
          position: { type: 'array', items: { type: 'number' } },
        },
      },
    },
  },
};

function sanitizeBlueprint(
  raw: unknown,
  config: TextToVoxelConfig,
): AiVoxelBlueprint {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw Object.assign(
      new Error('A IA não retornou uma planta estrutural 3D válida.'),
      { status: 422 },
    );
  }
  const obj = raw as Record<string, unknown>;
  const halfW = Math.floor(config.targetWidth / 2);
  const halfD = Math.floor(config.targetDepth / 2);
  const maxX = Math.max(halfW, config.targetWidth - halfW);
  const minX = -halfW;
  const maxY = config.targetHeight;
  const maxZ = Math.max(halfD, config.targetDepth - halfD);
  const minZ = -halfD;

  const rawMaterials = Array.isArray(obj.materials) ? obj.materials : [];
  const materials: AiBlueprintMaterialSpec[] = [];
  const seenMatKeys = new Set<string>();
  for (const m of rawMaterials.slice(0, 12)) {
    if (!m || typeof m !== 'object') continue;
    const item = m as Record<string, unknown>;
    const key =
      typeof item.key === 'string' && item.key.trim()
        ? item.key.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)
        : `mat_${materials.length + 1}`;
    if (seenMatKeys.has(key)) continue;
    seenMatKeys.add(key);
    materials.push({
      key,
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 40)
          : `Material ${materials.length + 1}`,
      baseColor: sanitizeHex(item.baseColor, config.paletteColors[0] ?? '#94a3b8'),
      roughness: clampNum(item.roughness, 0.5, 0.05, 1),
      metalness: clampNum(item.metalness, 0.2, 0, 1),
      opacity: clampNum(item.opacity, 1, 0.15, 1),
      emissive: sanitizeHex(item.emissive, '#000000'),
      emissiveIntensity: clampNum(item.emissiveIntensity, 0, 0, 2),
    });
  }
  if (materials.length === 0) {
    materials.push({
      key: 'base_mat',
      name: 'Material Base',
      baseColor: config.paletteColors[0] ?? '#94a3b8',
      roughness: 0.55,
      metalness: 0.2,
      opacity: 1,
      emissive: '#000000',
      emissiveIntensity: 0,
    });
  }
  const fallbackMatKey = materials[0].key;

  const rawGroups = Array.isArray(obj.groups) ? obj.groups : [];
  const groups: AiBlueprintGroupSpec[] = [];
  const seenGroupIds = new Set<string>();
  for (const g of rawGroups.slice(0, 16)) {
    if (!g || typeof g !== 'object') continue;
    const item = g as Record<string, unknown>;
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)
        : `grp_${groups.length + 1}`;
    if (seenGroupIds.has(id)) continue;
    seenGroupIds.add(id);
    groups.push({
      id,
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 48)
          : `Parte ${groups.length + 1}`,
      ...(typeof item.role === 'string' && item.role.trim()
        ? { role: item.role.trim().slice(0, 32) }
        : {}),
    });
  }
  if (groups.length === 0) {
    groups.push({ id: 'grp_main', name: 'Corpo Principal', role: 'primary' });
  }
  const fallbackGroupId = groups[0].id;

  const rawParts = Array.isArray(obj.parts) ? obj.parts : [];
  const parts: AiBlueprintPrimitive[] = [];
  for (const p of rawParts.slice(0, 48)) {
    if (!p || typeof p !== 'object') continue;
    const item = p as Record<string, unknown>;
    const rawType = typeof item.type === 'string' ? item.type : 'box';
    const type: AiBlueprintPrimitiveType = VALID_PRIMITIVE_TYPES.has(
      rawType as AiBlueprintPrimitiveType,
    )
      ? (rawType as AiBlueprintPrimitiveType)
      : 'box';
    const materialKey =
      typeof item.materialKey === 'string' && seenMatKeys.has(item.materialKey.trim())
        ? item.materialKey.trim()
        : fallbackMatKey;
    const groupId =
      typeof item.groupId === 'string' && seenGroupIds.has(item.groupId.trim())
        ? item.groupId.trim()
        : fallbackGroupId;

    const minBound = Math.min(minX, minZ, -32);
    const maxBound = Math.max(maxX, maxY, maxZ, 48);

    const prim: AiBlueprintPrimitive = {
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 36)
          : `part_${parts.length + 1}`,
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 48)
          : `Componente ${parts.length + 1}`,
      type,
      groupId,
      materialKey,
      color: sanitizeHex(
        item.color,
        materials.find((m) => m.key === materialKey)?.baseColor ?? '#94a3b8',
      ),
      mirrorX: Boolean(item.mirrorX),
    };

    if (item.min) {
      prim.min = sanitizeTuple3(item.min, [minX, 0, minZ], -32, 64);
    }
    if (item.max) {
      prim.max = sanitizeTuple3(item.max, [maxX, maxY, maxZ], -32, 64);
    }
    if (item.center) {
      prim.center = sanitizeTuple3(item.center, [0, 0, 0], -32, 64);
    }
    if (typeof item.wallThickness === 'number') {
      prim.wallThickness = clampNum(item.wallThickness, 1, 1, 8);
    }
    if (Array.isArray(item.openFaces)) {
      prim.openFaces = item.openFaces.filter(
        (f): f is BlockFaceId => typeof f === 'string' && VALID_FACES.has(f as BlockFaceId),
      );
    }
    if (typeof item.archThickness === 'number') {
      prim.archThickness = clampNum(item.archThickness, 2, 1, 10);
    }
    if (item.archAxis === 'x' || item.archAxis === 'z') {
      prim.archAxis = item.archAxis;
    }
    if (item.baseSize) {
      prim.baseSize = sanitizeTuple2(item.baseSize, [6, 6], 1, 32);
    }
    if (item.topSize) {
      prim.topSize = sanitizeTuple2(item.topSize, [4, 4], 1, 32);
    }
    if (item.topOffset) {
      prim.topOffset = sanitizeTuple2(item.topOffset, [0, 0], -16, 16);
    }
    if (typeof item.height === 'number') {
      prim.height = clampNum(item.height, 4, 1, 48);
    }
    if (typeof item.radiusX === 'number') {
      prim.radiusX = clampNum(item.radiusX, 4, 0.5, 24);
    }
    if (typeof item.radiusY === 'number') {
      prim.radiusY = clampNum(item.radiusY, 4, 0.5, 24);
    }
    if (typeof item.radiusZ === 'number') {
      prim.radiusZ = clampNum(item.radiusZ, 4, 0.5, 24);
    }
    if (typeof item.hollow === 'boolean') {
      prim.hollow = item.hollow;
    }
    if (typeof item.hollowRadiusRatio === 'number') {
      prim.hollowRadiusRatio = clampNum(item.hollowRadiusRatio, 0.65, 0.1, 0.92);
    }
    if (item.start) {
      prim.start = sanitizeTuple3(item.start, [0, 0, 0], minBound, maxBound);
    }
    if (item.control) {
      prim.control = sanitizeTuple3(item.control, [0, 4, 0], minBound, maxBound);
    }
    if (item.end) {
      prim.end = sanitizeTuple3(item.end, [4, 8, 0], minBound, maxBound);
    }
    if (typeof item.startRadius === 'number') {
      prim.startRadius = clampNum(item.startRadius, 1.5, 0.4, 8);
    }
    if (typeof item.endRadius === 'number') {
      prim.endRadius = clampNum(item.endRadius, 0.6, 0.3, 8);
    }
    if (typeof item.segments === 'number') {
      prim.segments = clampInt(item.segments, 14, 4, 32);
    }
    if (item.faceOverrides && typeof item.faceOverrides === 'object') {
      const cleanFaces: Partial<Record<BlockFaceId, AiBlueprintFaceOverride>> = {};
      for (const [fKey, fVal] of Object.entries(
        item.faceOverrides as Record<string, unknown>,
      )) {
        if (!VALID_FACES.has(fKey as BlockFaceId) || !fVal || typeof fVal !== 'object') {
          continue;
        }
        const fv = fVal as Record<string, unknown>;
        const entry: AiBlueprintFaceOverride = {};
        if (typeof fv.color === 'string') entry.color = sanitizeHex(fv.color, prim.color);
        if (typeof fv.materialKey === 'string' && seenMatKeys.has(fv.materialKey.trim())) {
          entry.materialKey = fv.materialKey.trim();
        }
        if (entry.color || entry.materialKey) {
          cleanFaces[fKey as BlockFaceId] = entry;
        }
      }
      if (Object.keys(cleanFaces).length > 0) {
        prim.faceOverrides = cleanFaces;
      }
    }

    parts.push(prim);
  }

  if (parts.length === 0) {
    throw Object.assign(
      new Error('A IA não retornou nenhuma peça geométrica na planta 3D.'),
      { status: 422 },
    );
  }

  const rawAnchors = Array.isArray(obj.anchors) ? obj.anchors : [];
  const anchors: AiBlueprintAnchorSpec[] = [];
  for (const a of rawAnchors.slice(0, 6)) {
    if (!a || typeof a !== 'object') continue;
    const item = a as Record<string, unknown>;
    const kind: AnchorKind =
      typeof item.kind === 'string' && VALID_ANCHOR_KINDS.has(item.kind as AnchorKind)
        ? (item.kind as AnchorKind)
        : 'custom';
    anchors.push({
      kind,
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 40)
          : 'Ponto de Conexão',
      position: sanitizeTuple3(item.position, [0, 0, 0], -32, 64),
    });
  }

  const rawAssetType = typeof obj.assetType === 'string' ? obj.assetType : 'item';
  const assetType: AssetCategoryId =
    config.assetType ??
    (VALID_ASSET_TYPES.has(rawAssetType as AssetCategoryId)
      ? (rawAssetType as AssetCategoryId)
      : 'item');

  return {
    projectName:
      typeof obj.projectName === 'string' && obj.projectName.trim()
        ? obj.projectName.trim().slice(0, 64)
        : 'Modelo IA',
    assetType,
    symmetryX: Boolean(obj.symmetryX),
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim().slice(0, 260)
        : 'Modelo 3D paramétrico gerado para compilação em voxels.',
    materials,
    groups,
    parts,
    ...(anchors.length > 0 ? { anchors } : {}),
  };
}

function buildSystemInstruction(config: TextToVoxelConfig): string {
  const halfW = Math.floor(config.targetWidth / 2);
  const halfD = Math.floor(config.targetDepth / 2);
  return [
    'You are the 3D Parametric Voxel Blueprint Architect for MYTHFORGE VOXEL STUDIO.',
    'Instead of outputting raw cubes, you output a multi-part 3D parametric blueprint using volumetric primitives that a deterministic voxel compiler will rasterize into clean non-overlapping multi-dimension blocks.',
    '',
    'COORDINATE SYSTEM:',
    `- Model is centered around X=0, Z=0, resting with base at Y=0 going upward (+Y).`,
    `- Target bounding box: X in [${-halfW}, ${config.targetWidth - halfW}], Y in [0, ${config.targetHeight}], Z in [${-halfD}, ${config.targetDepth - halfD}].`,
    `- Forward faces toward +Z, Right is +X, Left is -X, Up is +Y.`,
    `- 1 voxel unit = ${config.spatialUnitCm} cm.`,
    '',
    'PRIMITIVE TYPES YOU MUST COMBINE FOR RICH SILHOUETTES:',
    '1. "dome": { center:[x,y,z], radiusX, radiusY, radiusZ, hollow?:boolean } — upper half-ellipsoid dome (y >= center[1]). Great for helmets, domes, shoulders, shields.',
    '2. "hollow_box": { min:[x1,y1,z1], max:[x2,y2,z2], wallThickness, openFaces?:["ny","pz",...] } — hollow armor shell, open visor, chest, room, lantern frame.',
    '3. "arch": { min:[x1,y1,z1], max:[x2,y2,z2], archThickness, archAxis:"z"|"x" } — curved archway, visor opening, bridge, curved handle.',
    '4. "tapered_prism": { center:[x,baseY,z], baseSize:[w,d], topSize:[w,d], height, topOffset?:[dx,dz] } — tapered blade, roof, skirt, nasal guard, torso.',
    '5. "cylinder_y": { center:[x,baseY,z], radiusX, radiusZ, height, hollowRadiusRatio?:0..0.9 } — vertical cylinder or ring/crown/barrel/pillar.',
    '6. "curved_horn": { start:[x,y,z], control:[x,y,z], end:[x,y,z], startRadius, endRadius, segments, mirrorX?:true } — 3D Bezier curved horn, tusk, wing rib, tail, handle.',
    '7. "bevel_bar": { start:[x,y,z], end:[x,y,z], startRadius } — diagonal strut, crossguard, trim bar, handle.',
    '8. "box": { min:[x1,y1,z1], max:[x2,y2,z2] } — solid structural plates, bases, studs, trim, gems.',
    '',
    'ARCHITECTURAL RULES:',
    '- Always break the object into meaningful named groups (e.g., shell, visor, trim, horns, blade, hilt, runes) so the user can inspect or selectively import parts.',
    '- Use "mirrorX": true on bilateral features placed on +X (e.g., right horn, right cheekguard, right crossguard wing) so left/right sides match cleanly.',
    '- Ensure all parts connect structurally without floating disconnected fragments.',
    '- Use appropriate PBR material values (steel metalness ~0.85 roughness ~0.28; gold metalness ~0.9 roughness ~0.22; wood/leather metalness 0 roughness ~0.82; glowing runes emissiveIntensity ~0.8).',
    '- Set projectName and group/material names in Portuguese (pt-BR).',
  ].join('\n');
}

function buildUserPrompt(config: TextToVoxelConfig): string {
  const lines = [
    `Create a detailed 3D parametric voxel blueprint for: "${config.prompt}"`,
    `Style: ${config.style}`,
    `Complexity: ${config.complexity} | Detail density: ${config.detailDensity}`,
    `Target dimensions (voxels): width=${config.targetWidth}, height=${config.targetHeight}, depth=${config.targetDepth} (unit=${config.spatialUnitCm} cm).`,
    `Maximum block budget after compilation: ~${config.maxBlocks} blocks.`,
  ];
  if (config.assetType) {
    lines.push(`Preferred game asset category: ${config.assetType}.`);
  }
  if (config.paletteColors.length > 0) {
    lines.push(
      `Prefer colors harmonious with this palette (hex): ${config.paletteColors.join(', ')}.`,
    );
  }
  lines.push(
    'Return strictly valid JSON matching the schema with well-proportioned connected 3D primitives.',
  );
  return lines.join('\n');
}

export async function generateVoxelBlueprintFromText(
  rawBody: unknown,
  abortSignal?: AbortSignal,
): Promise<TextToVoxelServerResponse> {
  try {
    const config = sanitizeTextToVoxelRequest(rawBody);

    if (!isGeminiConfigured()) {
      return {
        status: 503,
        body: {
          code: 'SERVICE_UNAVAILABLE',
          error:
            'Serviço de IA indisponível no servidor. Configure a variável GEMINI_API_KEY no ambiente para habilitar a geração 3D.',
        },
      };
    }

    if (abortSignal?.aborted) {
      return {
        status: 499,
        body: { code: 'CANCELLED', error: 'Solicitação cancelada pelo usuário.' },
      };
    }

    const ai = createServerGeminiClient();

    const interactionPromise = ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: buildSystemInstruction(config),
      input: buildUserPrompt(config),
      generation_config: {
        temperature: 0.45,
        max_output_tokens: 4096,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: BLUEPRINT_RESPONSE_SCHEMA,
      },
      store: false,
    });

    const interaction = abortSignal
      ? await Promise.race([
          interactionPromise,
          new Promise<never>((_resolve, reject) => {
            const onAbort = () => {
              reject(
                Object.assign(new Error('Solicitação cancelada pelo usuário.'), {
                  status: 499,
                  code: 'CANCELLED',
                }),
              );
            };
            if (abortSignal.aborted) onAbort();
            else abortSignal.addEventListener('abort', onAbort, { once: true });
          }),
        ])
      : await interactionPromise;

    const textOutput = interaction.outputs?.find((o) => o.type === 'text');
    const rawJsonText =
      textOutput && 'text' in textOutput && typeof textOutput.text === 'string'
        ? textOutput.text.trim()
        : '';

    if (!rawJsonText) {
      return {
        status: 422,
        body: {
          code: 'EMPTY_RESPONSE',
          error: 'O modelo de IA não retornou uma planta estrutural válida.',
        },
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawJsonText);
    } catch {
      return {
        status: 422,
        body: {
          code: 'INVALID_JSON',
          error: 'A resposta da IA não pôde ser interpretada como estrutura 3D.',
        },
      };
    }

    const blueprint = sanitizeBlueprint(parsedJson, config);

    return {
      status: 200,
      body: {
        providerId: 'gemini',
        providerName: 'Gemini AI (Servidor)',
        config,
        blueprint,
      },
    };
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    const status =
      typeof e.status === 'number' && e.status >= 400 && e.status < 600
        ? e.status
        : 500;
    if (status >= 500 && status !== 503) {
      console.error('[ai/text-to-voxel]', e.message || 'Erro interno na geração 3D.');
    }

    if (status === 429) {
      return {
        status: 429,
        body: {
          code: 'RATE_LIMITED',
          error: 'Limite temporário de requisições da IA atingido. Aguarde e tente novamente.',
        },
      };
    }

    if (status === 401 || status === 403) {
      return {
        status: 503,
        body: {
          code: 'PROVIDER_AUTH_ERROR',
          error: 'Serviço de IA indisponível por falha de credencial no servidor.',
        },
      };
    }

    const safeMessage =
      status < 500 || status === 503
        ? e.message || 'Não foi possível gerar o modelo 3D.'
        : 'Erro interno no serviço de geração 3D. Tente novamente.';

    return {
      status,
      body: {
        code: e.code || 'AI_ERROR',
        error: safeMessage,
      },
    };
  }
}
