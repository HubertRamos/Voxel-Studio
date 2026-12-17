import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiClientProvider,
  AiGeneratedVoxelResult,
  AiLabCategoryId,
  AiProviderStatusResponse,
  AiTaskRecord,
  TextToVoxelConfig,
} from './types';
import {
  AiServiceUnavailableError,
  AiTaskCancelledError,
  createDefaultAiProviderRegistry,
  fetchAiProviderStatus,
} from './providerRegistry';
import { compileBlueprintToVoxelResult } from './voxelBlueprintCompiler';
import { createBlockMapFromList } from '../voxel/voxelStore';
import {
  createDefaultImageExportOptions,
  renderVisualAssetExport,
} from '../export/imageExporter';

function generateTaskId(): string {
  return `aitask_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

async function tryRenderPreviewImages(
  result: AiGeneratedVoxelResult,
): Promise<{ iso: string | null; front: string | null }> {
  if (typeof document === 'undefined' || result.blocks.length === 0) {
    return { iso: null, front: null };
  }
  try {
    const blockMap = createBlockMapFromList(result.blocks);
    const baseOpts = {
      ...createDefaultImageExportOptions(),
      width: 384,
      height: 384,
      transparentBackground: false,
      backgroundColor: '#0e1118',
      includeHelpers: false,
    };
    const iso = await renderVisualAssetExport(
      {
        projectName: result.project.projectName,
        blocks: blockMap,
        materials: result.materials,
        groups: result.groups,
        components: [],
        anchors: result.anchors,
        transform: result.project.transform,
      },
      { ...baseOpts, cameraAngle: 'iso' },
    );
    const front = await renderVisualAssetExport(
      {
        projectName: result.project.projectName,
        blocks: blockMap,
        materials: result.materials,
        groups: result.groups,
        components: [],
        anchors: result.anchors,
        transform: result.project.transform,
      },
      { ...baseOpts, cameraAngle: 'front' },
    );
    return { iso: iso.dataUrl, front: front.dataUrl };
  } catch {
    return { iso: null, front: null };
  }
}

export function useAiLab() {
  const registryRef = useRef(createDefaultAiProviderRegistry());
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [activeCategory, setActiveCategory] = useState<AiLabCategoryId>('generate');

  const [providerStatus, setProviderStatus] =
    useState<AiProviderStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [tasks, setTasks] = useState<AiTaskRecord[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const refreshProviderStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const status = await fetchAiProviderStatus();
      setProviderStatus(status);
    } catch (err) {
      setStatusError(
        (err as Error).message || 'Não foi possível verificar o serviço de IA.',
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProviderStatus();
    return () => {
      for (const ctrl of controllersRef.current.values()) {
        ctrl.abort();
      }
      controllersRef.current.clear();
    };
  }, [refreshProviderStatus]);

  const updateTask = useCallback(
    (taskId: string, updater: (prev: AiTaskRecord) => AiTaskRecord) => {
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? updater(t) : t)),
      );
    },
    [],
  );

  const startTextToVoxelTask = useCallback(
    async (
      config: TextToVoxelConfig,
      customProvider?: AiClientProvider,
    ): Promise<AiTaskRecord | null> => {
      const provider =
        customProvider ??
        registryRef.current.getDefaultForCapability(
          'text_to_voxel',
          providerStatus?.activeProviderId ?? null,
        );

      const taskId = generateTaskId();
      const now = new Date().toISOString();
      const initialTask: AiTaskRecord = {
        id: taskId,
        category: 'generate',
        toolId: 'text_to_voxel',
        title:
          config.prompt.trim().length > 42
            ? `${config.prompt.trim().slice(0, 42)}…`
            : config.prompt.trim(),
        prompt: config.prompt.trim(),
        providerId: provider?.id ?? null,
        status: 'queued',
        statusDetail: 'Aguardando início da geração 3D...',
        createdAt: now,
        updatedAt: now,
      };

      setTasks((prev) => [initialTask, ...prev].slice(0, 12));
      setSelectedTaskId(taskId);

      if (!provider) {
        updateTask(taskId, (t) => ({
          ...t,
          status: 'unavailable',
          statusDetail: 'Nenhum provedor de IA compatível disponível.',
          errorMessage: 'Serviço indisponível.',
          updatedAt: new Date().toISOString(),
        }));
        return null;
      }

      const controller = new AbortController();
      controllersRef.current.set(taskId, controller);

      // Yield briefly to allow queued state paint, keeping viewport non-blocked
      await Promise.resolve();
      if (controller.signal.aborted) {
        return null;
      }

      updateTask(taskId, (t) => ({
        ...t,
        status: 'processing',
        statusDetail: 'Gerando planta estrutural 3D com IA...',
        updatedAt: new Date().toISOString(),
      }));

      try {
        const generated = await provider.generateBlueprintFromText(
          config,
          controller.signal,
        );
        if (controller.signal.aborted) {
          throw new AiTaskCancelledError();
        }

        updateTask(taskId, (t) => ({
          ...t,
          statusDetail: 'Compilando e validando geometria voxel...',
          updatedAt: new Date().toISOString(),
        }));

        const compiled = compileBlueprintToVoxelResult({
          taskId,
          providerId: generated.providerId,
          providerName: generated.providerName,
          config,
          blueprint: generated.blueprint,
        });

        const previews = await tryRenderPreviewImages(compiled);
        if (controller.signal.aborted) {
          throw new AiTaskCancelledError();
        }

        const readyResult: AiGeneratedVoxelResult = {
          ...compiled,
          previewIsoDataUrl: previews.iso,
          previewFrontDataUrl: previews.front,
        };

        const finalTask: AiTaskRecord = {
          ...initialTask,
          providerId: generated.providerId,
          status: 'ready',
          statusDetail: `Resultado disponível (${readyResult.blocks.length} blocos).`,
          result: readyResult,
          updatedAt: new Date().toISOString(),
        };

        updateTask(taskId, () => finalTask);
        return finalTask;
      } catch (err) {
        if (err instanceof AiTaskCancelledError || controller.signal.aborted) {
          updateTask(taskId, (t) => ({
            ...t,
            status: 'cancelled',
            statusDetail: 'Tarefa cancelada pelo usuário.',
            errorMessage: undefined,
            updatedAt: new Date().toISOString(),
          }));
          return null;
        }
        if (err instanceof AiServiceUnavailableError) {
          updateTask(taskId, (t) => ({
            ...t,
            status: 'unavailable',
            statusDetail: 'Serviço indisponível no servidor.',
            errorMessage: err.message,
            updatedAt: new Date().toISOString(),
          }));
          void refreshProviderStatus();
          return null;
        }
        const message = (err as Error).message || 'Erro ao gerar modelo 3D.';
        updateTask(taskId, (t) => ({
          ...t,
          status: 'error',
          statusDetail: 'Falha durante a geração.',
          errorMessage: message,
          updatedAt: new Date().toISOString(),
        }));
        return null;
      } finally {
        controllersRef.current.delete(taskId);
      }
    },
    [providerStatus?.activeProviderId, refreshProviderStatus, updateTask],
  );

  const cancelTask = useCallback(
    (taskId: string) => {
      const ctrl = controllersRef.current.get(taskId);
      if (ctrl) {
        ctrl.abort();
        controllersRef.current.delete(taskId);
      }
      updateTask(taskId, (t) =>
        t.status === 'queued' || t.status === 'processing'
          ? {
              ...t,
              status: 'cancelled',
              statusDetail: 'Cancelado pelo usuário.',
              updatedAt: new Date().toISOString(),
            }
          : t,
      );
    },
    [updateTask],
  );

  const removeTask = useCallback(
    (taskId: string) => {
      const ctrl = controllersRef.current.get(taskId);
      if (ctrl) {
        ctrl.abort();
        controllersRef.current.delete(taskId);
      }
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setSelectedTaskId((cur) => (cur === taskId ? null : cur));
    },
    [],
  );

  const selectedTask = useMemo(() => {
    if (tasks.length === 0) return null;
    if (selectedTaskId) {
      const found = tasks.find((t) => t.id === selectedTaskId);
      if (found) return found;
    }
    return tasks[0] ?? null;
  }, [selectedTaskId, tasks]);

  const activeProcessingCount = useMemo(
    () =>
      tasks.filter((t) => t.status === 'queued' || t.status === 'processing')
        .length,
    [tasks],
  );

  const readyCount = useMemo(
    () => tasks.filter((t) => t.status === 'ready').length,
    [tasks],
  );

  return {
    isOpen,
    setIsOpen,
    openAiLab: () => {
      setIsOpen(true);
      setIsMinimized(false);
    },
    closeAiLab: () => setIsOpen(false),
    isMinimized,
    setIsMinimized,
    toggleMinimized: () => setIsMinimized((v) => !v),
    activeCategory,
    setActiveCategory,
    providerStatus,
    statusLoading,
    statusError,
    refreshProviderStatus,
    tasks,
    selectedTask,
    selectedTaskId: selectedTask?.id ?? null,
    setSelectedTaskId,
    activeProcessingCount,
    readyCount,
    startTextToVoxelTask,
    cancelTask,
    removeTask,
  };
}
