import { GoogleGenAI } from '@google/genai';
import type {
  AiProviderDescriptor,
  AiProviderStatusResponse,
} from '../ai/types';

export function readGeminiApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return raw;
}

export function isGeminiConfigured(): boolean {
  return readGeminiApiKey() !== null;
}

export function createServerGeminiClient(): GoogleGenAI {
  const apiKey = readGeminiApiKey();
  if (!apiKey) {
    throw Object.assign(
      new Error(
        'Serviço de IA indisponível: variável GEMINI_API_KEY não configurada no servidor.',
      ),
      { status: 503, code: 'SERVICE_UNAVAILABLE' },
    );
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

export function getAiProvidersStatus(): AiProviderStatusResponse {
  const geminiReady = isGeminiConfigured();

  const geminiDescriptor: AiProviderDescriptor = {
    id: 'gemini',
    name: 'Gemini AI (Servidor)',
    description:
      'Geração estrutural 3D via API oficial Gemini no servidor + compilador paramétrico de voxels.',
    configured: geminiReady,
    capabilities: ['text_to_voxel', 'model_analysis'],
    statusMessage: geminiReady
      ? 'Conectado e pronto no servidor.'
      : 'Serviço indisponível: configure GEMINI_API_KEY no ambiente do servidor.',
  };

  return {
    activeProviderId: geminiReady ? 'gemini' : null,
    providers: [geminiDescriptor],
    checkedAt: new Date().toISOString(),
  };
}
