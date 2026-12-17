import type {
  AiClientProvider,
  AiProviderCapability,
  AiProviderId,
  AiProviderStatusResponse,
  AiVoxelBlueprint,
  TextToVoxelConfig,
} from './types';

export class AiServiceUnavailableError extends Error {
  readonly code = 'SERVICE_UNAVAILABLE';
  constructor(message: string) {
    super(message);
    this.name = 'AiServiceUnavailableError';
  }
}

export class AiTaskCancelledError extends Error {
  readonly code = 'CANCELLED';
  constructor(message = 'Tarefa cancelada pelo usuário.') {
    super(message);
    this.name = 'AiTaskCancelledError';
  }
}

export class ServerGeminiProvider implements AiClientProvider {
  readonly id: AiProviderId = 'gemini';
  readonly name = 'Gemini AI (Servidor)';
  readonly capabilities: AiProviderCapability[] = ['text_to_voxel', 'model_analysis'];

  async generateBlueprintFromText(
    config: TextToVoxelConfig,
    signal?: AbortSignal,
  ): Promise<{
    blueprint: AiVoxelBlueprint;
    providerId: AiProviderId;
    providerName: string;
  }> {
    if (signal?.aborted) {
      throw new AiTaskCancelledError();
    }

    let response: Response;
    try {
      response = await fetch('/api/ai/text-to-voxel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
        signal,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || signal?.aborted) {
        throw new AiTaskCancelledError();
      }
      throw new Error('Falha de conexão com o servidor do AI Lab.');
    }

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (!response.ok) {
      const msg =
        typeof payload.error === 'string' && payload.error.trim()
          ? payload.error
          : `Erro HTTP ${response.status} ao executar geração 3D.`;
      if (response.status === 503 || payload.code === 'SERVICE_UNAVAILABLE') {
        throw new AiServiceUnavailableError(msg);
      }
      if (response.status === 499 || payload.code === 'CANCELLED') {
        throw new AiTaskCancelledError(msg);
      }
      throw new Error(msg);
    }

    if (!payload.blueprint || typeof payload.blueprint !== 'object') {
      throw new Error('Resposta do servidor sem planta estrutural 3D.');
    }

    return {
      blueprint: payload.blueprint as AiVoxelBlueprint,
      providerId:
        typeof payload.providerId === 'string'
          ? (payload.providerId as AiProviderId)
          : this.id,
      providerName:
        typeof payload.providerName === 'string' ? payload.providerName : this.name,
    };
  }
}

export class AiProviderRegistry {
  private readonly providers = new Map<AiProviderId, AiClientProvider>();

  constructor(initialProviders: AiClientProvider[] = []) {
    for (const p of initialProviders) {
      this.register(p);
    }
  }

  register(provider: AiClientProvider): void {
    this.providers.set(provider.id, provider);
  }

  get(id: AiProviderId): AiClientProvider | undefined {
    return this.providers.get(id);
  }

  list(): AiClientProvider[] {
    return Array.from(this.providers.values());
  }

  getDefaultForCapability(
    capability: AiProviderCapability,
    preferredId?: AiProviderId | null,
  ): AiClientProvider | null {
    if (preferredId) {
      const pref = this.providers.get(preferredId);
      if (pref && pref.capabilities.includes(capability)) {
        return pref;
      }
    }
    for (const p of this.providers.values()) {
      if (p.capabilities.includes(capability)) {
        return p;
      }
    }
    return null;
  }
}

export function createDefaultAiProviderRegistry(): AiProviderRegistry {
  return new AiProviderRegistry([new ServerGeminiProvider()]);
}

export async function fetchAiProviderStatus(
  signal?: AbortSignal,
): Promise<AiProviderStatusResponse> {
  const response = await fetch('/api/ai/status', { method: 'GET', signal });
  if (!response.ok) {
    throw new Error(`Erro HTTP ${response.status} ao consultar provedores de IA.`);
  }
  return (await response.json()) as AiProviderStatusResponse;
}
