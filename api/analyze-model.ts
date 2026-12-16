import type { IncomingMessage, ServerResponse } from 'node:http';
import { analyzeVoxelModel } from '../src/server/analyzeModel.ts';

const MAX_BODY_BYTES = 6 * 1024 * 1024;

type VercelNodeRequest = IncomingMessage & {
  body?: unknown;
};

function sendJson(res: ServerResponse, status: number, payload: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: VercelNodeRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : null;
    }
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8');
      return text.trim() ? JSON.parse(text) : null;
    }
    return req.body;
  }

  return await new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        req.destroy();
        reject(Object.assign(new Error('Corpo da requisição excede o limite de 6 MB.'), { status: 413 }));
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw.trim() ? JSON.parse(raw) : null);
      } catch {
        reject(Object.assign(new Error('JSON inválido na requisição.'), { status: 400 }));
      }
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

export default async function handler(req: VercelNodeRequest, res: ServerResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'POST, OPTIONS');
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' });
    return;
  }

  let parsedBody: unknown;
  try {
    parsedBody = await readJsonBody(req);
  } catch (err) {
    const e = err as Error & { status?: number };
    const status = typeof e.status === 'number' && e.status >= 400 && e.status < 500 ? e.status : 400;
    sendJson(res, status, { error: e.message || 'Corpo JSON inválido.' });
    return;
  }

  const result = await analyzeVoxelModel(parsedBody);
  sendJson(res, result.status, result.body);
}
