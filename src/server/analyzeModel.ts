import { GoogleGenAI } from '@google/genai';

export interface AnalyzeModelBounds {
  width: number;
  height: number;
  depth: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface AnalyzeModelSampleCoord {
  x: number;
  y: number;
  z: number;
  w?: number;
  h?: number;
  d?: number;
  color: string;
}

export interface AnalyzeModelPayload {
  projectName: string;
  assetType?: string;
  voxelCount: number;
  symmetryX: boolean;
  bounds: AnalyzeModelBounds | null;
  uniqueColors: number;
  sampleCoords: AnalyzeModelSampleCoord[];
  snapshotBase64?: string;
}

export interface AnalyzeModelResponse {
  status: number;
  body: Record<string, unknown>;
}

const MAX_SNAPSHOT_CHARS = 4_500_000;
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const DETAIL_CRITERIA = [
  'Rascunho inicial (poucos blocos ou forma plana)',
  'Estrutura básica (volume 3D simples)',
  'Ativo intermediário (múltiplas partes e cores)',
  'Ativo avançado (silhueta rica e detalhada)',
];

function sanitizeBounds(raw: unknown): AnalyzeModelBounds | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const keys = ['width', 'height', 'depth', 'minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ'] as const;
  const out = {} as AnalyzeModelBounds;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return null;
    }
    out[key] = val;
  }
  return out;
}

function sanitizeSampleCoords(raw: unknown): AnalyzeModelSampleCoord[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: AnalyzeModelSampleCoord[] = [];
  for (const item of raw.slice(0, 64)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const entry = item as Record<string, unknown>;
    if (
      typeof entry.x !== 'number' || !Number.isFinite(entry.x) ||
      typeof entry.y !== 'number' || !Number.isFinite(entry.y) ||
      typeof entry.z !== 'number' || !Number.isFinite(entry.z)
    ) {
      continue;
    }
    const sanitized: AnalyzeModelSampleCoord = {
      x: entry.x,
      y: entry.y,
      z: entry.z,
      color: typeof entry.color === 'string' ? entry.color.slice(0, 32) : '#ffffff',
    };
    if (typeof entry.w === 'number' && Number.isFinite(entry.w)) sanitized.w = entry.w;
    if (typeof entry.h === 'number' && Number.isFinite(entry.h)) sanitized.h = entry.h;
    if (typeof entry.d === 'number' && Number.isFinite(entry.d)) sanitized.d = entry.d;
    result.push(sanitized);
  }
  return result;
}

function extractSnapshotImage(raw: unknown): { data: string; mimeType: string } | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > MAX_SNAPSHOT_CHARS) {
    throw Object.assign(new Error('Imagem de prévia excede o tamanho máximo permitido.'), { status: 413 });
  }

  let mimeType = 'image/png';
  let data = trimmed;
  const dataUriMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataUriMatch) {
    mimeType = dataUriMatch[1].toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      throw Object.assign(new Error('Formato de imagem não suportado.'), { status: 400 });
    }
    data = dataUriMatch[2].replace(/\s+/g, '');
  } else if (trimmed.startsWith('data:')) {
    throw Object.assign(new Error('Imagem de prévia inválida.'), { status: 400 });
  } else if (!/^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
    throw Object.assign(new Error('Imagem de prévia em base64 inválida.'), { status: 400 });
  } else {
    data = trimmed.replace(/\s+/g, '');
  }

  return { data, mimeType };
}

export function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw Object.assign(new Error('GEMINI_API_KEY não configurada no servidor.'), { status: 503 });
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function analyzeVoxelModel(rawBody: unknown): Promise<AnalyzeModelResponse> {
  try {
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return {
        status: 400,
        body: { error: 'O modelo precisa conter pelo menos 1 voxel para análise.' },
      };
    }

    const body = rawBody as Partial<AnalyzeModelPayload>;
    if (
      typeof body.voxelCount !== 'number' ||
      !Number.isFinite(body.voxelCount) ||
      body.voxelCount <= 0 ||
      body.voxelCount > 5_000_000
    ) {
      return {
        status: 400,
        body: { error: 'O modelo precisa conter pelo menos 1 voxel para análise.' },
      };
    }

    const snapshot = extractSnapshotImage(body.snapshotBase64);
    const decisionsAi = getDecisionsClient();

    const uniqueColorsRaw =
      typeof body.uniqueColors === 'number' && Number.isFinite(body.uniqueColors)
        ? Math.max(1, Math.min(4096, Math.round(body.uniqueColors)))
        : 1;

    const summary = {
      projectName:
        typeof body.projectName === 'string' && body.projectName.trim()
          ? body.projectName.trim().slice(0, 120)
          : 'Sem Título',
      declaredAssetType:
        typeof body.assetType === 'string' && body.assetType.trim()
          ? body.assetType.trim().slice(0, 40)
          : undefined,
      voxelCount: Math.round(body.voxelCount),
      symmetryX: Boolean(body.symmetryX),
      bounds: sanitizeBounds(body.bounds),
      uniqueColors: uniqueColorsRaw,
      sampleCoords: sanitizeSampleCoords(body.sampleCoords),
    };

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mime_type: string; resolution: 'low' | 'medium' }
    > = [
      {
        type: 'text',
        text:
          '3D voxel model metadata from MYTHFORGE VOXEL STUDIO for MYTHFORGE FRONTIER:\n' +
          JSON.stringify(summary) +
          '\n',
      },
    ];

    if (snapshot) {
      inputBlocks.push({
        type: 'image',
        data: snapshot.data,
        mime_type: snapshot.mimeType,
        resolution: 'low',
      });
    }

    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-1',
      input: inputBlocks,
      questions: {
        asset_category: {
          type: 'choice',
          instructions:
            'Which MYTHFORGE FRONTIER game asset category best fits this voxel model?',
          criteria: {
            character: 'Humanoid hero, warrior, mage, or bipedal NPC.',
            creature: 'Monster, beast, dragon, golem, or non-humanoid boss.',
            weapon: 'Sword, axe, bow, staff, shield, or combat weapon.',
            tool: 'Pickaxe, hatchet, forge hammer, shovel, or harvesting tool.',
            armor: 'Helm, chestplate, pauldrons, gauntlets, boots, or combat armor piece.',
            accessory: 'Backpack, quiver, belt lantern, cape, amulet, or wearable accessory.',
            resource: 'Raw ore vein, timber log, crystal cluster, or harvestable resource node.',
            item: 'Collectible drop item, ingot, gem, potion, or trophy.',
            furniture: 'Table, chair, shelf, bed, barrel, or interior furniture prop.',
            station: 'Forge, anvil, workbench, cauldron, alchemy altar, or interactive crafting station.',
            structure: 'Modular building block: wall, floor, pillar, roof, door, or window.',
            environment: 'Vegetation, tree, bush, rock, or biome environmental prop.',
            other: 'Abstract test, incomplete sketch, or unidentified shape.',
          },
        },
        silhouette_readability: {
          type: 'noul',
          instructions:
            'Does this voxel model present a recognizable 3D game asset silhouette with vertical depth?',
          criteria: {
            true_description: 'Distinct 3D volume with clear silhouette and multi-axis structure.',
            false_description: 'Single isolated voxel, flat line, or shapeless scatter.',
          },
        },
        detail_tier: {
          type: 'score',
          instructions: 'Rate the structural detail and completeness of this voxel build.',
          criteria: DETAIL_CRITERIA,
        },
      },
    });

    const answers = result.answers;
    if (!answers) {
      return {
        status: 422,
        body: {
          error: 'A análise não retornou respostas válidas.',
          promptFeedback: result.prompt_feedback ?? null,
        },
      };
    }

    const categoryAnswer = answers.asset_category;
    const silhouetteAnswer = answers.silhouette_readability;
    const detailAnswer = answers.detail_tier;

    return {
      status: 200,
      body: {
        category:
          categoryAnswer?.type === 'choice'
            ? {
                choice: categoryAnswer.choice,
                confidence: categoryAnswer.confidence,
                probabilities: categoryAnswer.probabilities,
              }
            : null,
        silhouette:
          silhouetteAnswer?.type === 'noul'
            ? {
                readable: silhouetteAnswer.noul >= 0.5,
                probability: silhouetteAnswer.noul,
                confidence: silhouetteAnswer.confidence,
              }
            : null,
        detail:
          detailAnswer?.type === 'score'
            ? {
                score: detailAnswer.score,
                normalized: detailAnswer.score / (DETAIL_CRITERIA.length - 1),
                legend: detailAnswer.legend,
                confidence: detailAnswer.confidence,
              }
            : null,
      },
    };
  } catch (err) {
    const e = err as Error & { status?: number };
    const status =
      typeof e.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) {
      console.error('[analyze-model]', e.message || 'Erro interno ao analisar modelo.');
    }
    const safeMessage =
      status < 500 || status === 503
        ? e.message || 'Erro ao analisar o modelo voxel.'
        : 'Erro interno ao analisar o modelo voxel.';
    return {
      status,
      body: { error: safeMessage },
    };
  }
}
