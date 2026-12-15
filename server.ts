import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface AnalyzeModelPayload {
  projectName: string;
  assetType?: string;
  voxelCount: number;
  symmetryX: boolean;
  bounds: {
    width: number;
    height: number;
    depth: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  } | null;
  uniqueColors: number;
  sampleCoords: Array<{ x: number; y: number; z: number; color: string }>;
  snapshotBase64?: string;
}

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY não configurada no servidor.');
    (err as Error & { status?: number }).status = 503;
    throw err;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.post('/api/analyze-model', async (req, res) => {
    try {
      const body = req.body as Partial<AnalyzeModelPayload> | undefined;
      if (!body || typeof body.voxelCount !== 'number' || body.voxelCount <= 0) {
        return res.status(400).json({
          error: 'O modelo precisa conter pelo menos 1 voxel para análise.',
        });
      }

      const decisionsAi = getDecisionsClient();

      const summary = {
        projectName: String(body.projectName || 'Sem Título'),
        declaredAssetType: typeof body.assetType === 'string' ? body.assetType : undefined,
        voxelCount: body.voxelCount,
        symmetryX: Boolean(body.symmetryX),
        bounds: body.bounds ?? null,
        uniqueColors: Number(body.uniqueColors || 1),
        sampleCoords: Array.isArray(body.sampleCoords) ? body.sampleCoords.slice(0, 64) : [],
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

      if (typeof body.snapshotBase64 === 'string' && body.snapshotBase64.length > 0) {
        const cleaned = body.snapshotBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        inputBlocks.push({
          type: 'image',
          data: cleaned,
          mime_type: 'image/png',
          resolution: 'low',
        });
      }

      const detailCriteria = [
        'Rascunho inicial (poucos blocos ou forma plana)',
        'Estrutura básica (volume 3D simples)',
        'Ativo intermediário (múltiplas partes e cores)',
        'Ativo avançado (silhueta rica e detalhada)',
      ];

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
            criteria: detailCriteria,
          },
        },
      });

      const answers = result.answers;
      if (!answers) {
        return res.status(422).json({
          error: 'A análise não retornou respostas válidas.',
          promptFeedback: result.prompt_feedback ?? null,
        });
      }

      const categoryAnswer = answers.asset_category;
      const silhouetteAnswer = answers.silhouette_readability;
      const detailAnswer = answers.detail_tier;

      return res.json({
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
                normalized: detailAnswer.score / (detailCriteria.length - 1),
                legend: detailAnswer.legend,
                confidence: detailAnswer.confidence,
              }
            : null,
      });
    } catch (err) {
      const e = err as Error & { status?: number };
      const status = typeof e.status === 'number' ? e.status : 500;
      return res.status(status).json({
        error: e.message || 'Erro ao analisar o modelo voxel.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const fs = await import('node:fs');
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MYTHFORGE VOXEL STUDIO server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
