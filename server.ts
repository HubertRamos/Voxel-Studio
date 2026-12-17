import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeVoxelModel } from './src/server/analyzeModel.ts';
import { getAiProvidersStatus } from './src/server/aiProviders.ts';
import { generateVoxelBlueprintFromText } from './src/server/textToVoxel.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/ai/status', (_req, res) => {
    return res.status(200).json(getAiProvidersStatus());
  });

  app.post('/api/ai/text-to-voxel', async (req, res) => {
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });
    const result = await generateVoxelBlueprintFromText(req.body, controller.signal);
    if (res.writableEnded || controller.signal.aborted) {
      return;
    }
    return res.status(result.status).json(result.body);
  });

  app.post('/api/analyze-model', async (req, res) => {
    const result = await analyzeVoxelModel(req.body);
    return res.status(result.status).json(result.body);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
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
