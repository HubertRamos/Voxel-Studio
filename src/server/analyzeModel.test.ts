import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { analyzeVoxelModel } from './analyzeModel.ts';
import handler from '../../api/analyze-model.ts';

test('analyzeVoxelModel rejects empty or missing voxel payload', async () => {
  const emptyRes = await analyzeVoxelModel({ voxelCount: 0 });
  assert.equal(emptyRes.status, 400);

  const nullRes = await analyzeVoxelModel(null);
  assert.equal(nullRes.status, 400);
});

test('analyzeVoxelModel rejects unsupported snapshot image mime types', async () => {
  const res = await analyzeVoxelModel({
    projectName: 'Espada',
    voxelCount: 12,
    symmetryX: true,
    bounds: null,
    uniqueColors: 2,
    sampleCoords: [],
    snapshotBase64: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
  });
  assert.equal(res.status, 400);
});

test('analyzeVoxelModel returns 503 when GEMINI_API_KEY is missing', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const res = await analyzeVoxelModel({
      projectName: 'Heroi',
      voxelCount: 8,
      symmetryX: false,
      bounds: null,
      uniqueColors: 1,
      sampleCoords: [{ x: 0, y: 0, z: 0, color: '#ffffff' }],
    });
    assert.equal(res.status, 503);
  } finally {
    if (previousKey !== undefined) {
      process.env.GEMINI_API_KEY = previousKey;
    }
  }
});

test('Vercel api/analyze-model handler enforces POST method and validates body', async () => {
  const req = new EventEmitter() as IncomingMessage & { body?: unknown };
  req.method = 'GET';

  let statusCode = 0;
  let bodyText = '';
  const headers = new Map<string, string>();

  const res = {
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    end(chunk?: string) {
      bodyText = chunk ?? '';
      return this;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    get statusCode() {
      return statusCode;
    },
  } as unknown as ServerResponse;

  await handler(req, res);
  assert.equal(statusCode, 405);
  assert.equal(headers.get('allow'), 'POST, OPTIONS');
  assert.match(bodyText, /Método não permitido/);
});
