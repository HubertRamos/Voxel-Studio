import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bone,
  CheckCircle2,
  Cpu,
  Image as ImageIcon,
  Layers,
  Loader2,
  Minimize2,
  Maximize2,
  Paintbrush,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AiApplyMode,
  AiComplexityLevel,
  AiDetailDensity,
  AiGeneratedVoxelResult,
  AiLabCategoryId,
  AiProviderStatusResponse,
  AiTaskRecord,
  AiTaskStatus,
  AiVisualStyle,
  TextToVoxelConfig,
} from '../ai/types';
import type {
  AssetAnalysisResult,
  AssetCategoryId,
  ModelBounds,
  SpatialUnitConfig,
} from '../types/voxel';
import { formatCm } from '../voxel/voxelStore';

interface AiLabDrawerProps {
  isOpen: boolean;
  isMinimized: boolean;
  onClose: () => void;
  onToggleMinimize: () => void;
  activeCategory: AiLabCategoryId;
  onSelectCategory: (cat: AiLabCategoryId) => void;
  providerStatus: AiProviderStatusResponse | null;
  statusLoading: boolean;
  statusError: string | null;
  onRefreshStatus: () => void;
  tasks: AiTaskRecord[];
  selectedTask: AiTaskRecord | null;
  onSelectTask: (taskId: string) => void;
  onStartTextToVoxel: (config: TextToVoxelConfig) => Promise<AiTaskRecord | null>;
  onCancelTask: (taskId: string) => void;
  onRemoveTask: (taskId: string) => void;
  onApplyResult: (
    result: AiGeneratedVoxelResult,
    mode: AiApplyMode,
    selectedGroupIds?: string[],
  ) => void;
  // Current editor scene context for comparison & Category 5 Analysis
  currentBlockCount: number;
  currentUnitVolume: number;
  currentUniqueColors: number;
  currentBounds: ModelBounds | null;
  currentSelectedCount: number;
  spatialUnit: SpatialUnitConfig;
  activePaletteColors: string[];
  analyzing: boolean;
  analysisResult: AssetAnalysisResult | null;
  analysisError: string | null;
  onAnalyzeModel: () => void;
}

interface CategoryMeta {
  id: AiLabCategoryId;
  label: string;
  phase: 1 | 2;
  icon: React.FC<{ className?: string }>;
  description: string;
}

const CATEGORIES: CategoryMeta[] = [
  {
    id: 'generate',
    label: 'Gerar modelos',
    phase: 1,
    icon: Wand2,
    description: 'Texto para Modelo 3D editável em voxels com materiais PBR e grupos.',
  },
  {
    id: 'analysis',
    label: 'Análise e otimização',
    phase: 1,
    icon: Activity,
    description: 'Classificação por IA e métricas estruturais do modelo atual.',
  },
  {
    id: 'modify',
    label: 'Modificar modelos',
    phase: 2,
    icon: Wrench,
    description: 'Variações estruturais e adaptações assistidas sobre seleção.',
  },
  {
    id: 'image_ref',
    label: 'Imagens de referência',
    phase: 2,
    icon: ImageIcon,
    description: 'Reconstrução 3D guiada por imagem única ou multi-vista.',
  },
  {
    id: 'materials_paint',
    label: 'Materiais e pintura',
    phase: 2,
    icon: Paintbrush,
    description: 'Pintura inteligente por blocos, faces e células.',
  },
  {
    id: 'anatomy',
    label: 'Anatomia e esqueletos',
    phase: 2,
    icon: Bone,
    description: 'Sugestão de proporções, vínculos e pivôs anatômicos.',
  },
];

const PROMPT_EXAMPLES = [
  'Elmo medieval de aço forjado com chifres curvados e visor aberto',
  'Espada rúnica com lâmina de cristal brilhante e guarda de ouro',
  'Baú de madeira nobre com ferragens de aço e fecho dourado',
  'Lanterna arcana de ferro escuro com núcleo de cristal azul',
];

function getStatusBadge(status: AiTaskStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'queued':
      return {
        label: 'Aguardando',
        className: 'bg-slate-700/60 text-slate-200 border-slate-500/40',
      };
    case 'processing':
      return {
        label: 'Processando',
        className: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
      };
    case 'ready':
      return {
        label: 'Resultado disponível',
        className: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
      };
    case 'unavailable':
      return {
        label: 'Serviço indisponível',
        className: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
      };
    case 'cancelled':
      return {
        label: 'Cancelado',
        className: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
      };
    case 'error':
    default:
      return {
        label: 'Erro',
        className: 'bg-rose-500/20 text-rose-200 border-rose-400/50',
      };
  }
}

export const AiLabDrawer: React.FC<AiLabDrawerProps> = ({
  isOpen,
  isMinimized,
  onClose,
  onToggleMinimize,
  activeCategory,
  onSelectCategory,
  providerStatus,
  statusLoading,
  statusError,
  onRefreshStatus,
  tasks,
  selectedTask,
  onSelectTask,
  onStartTextToVoxel,
  onCancelTask,
  onRemoveTask,
  onApplyResult,
  currentBlockCount,
  currentUnitVolume,
  currentUniqueColors,
  currentBounds,
  currentSelectedCount,
  spatialUnit,
  activePaletteColors,
  analyzing,
  analysisResult,
  analysisError,
  onAnalyzeModel,
}) => {
  const [prompt, setPrompt] = useState(
    'Elmo medieval de aço forjado com chifres curvados e detalhes em ouro',
  );
  const [targetWidth, setTargetWidth] = useState(14);
  const [targetHeight, setTargetHeight] = useState(16);
  const [targetDepth, setTargetDepth] = useState(14);
  const [detailDensity, setDetailDensity] = useState<AiDetailDensity>('medium');
  const [complexity, setComplexity] = useState<AiComplexityLevel>('balanced');
  const [style, setStyle] = useState<AiVisualStyle>('medieval');
  const [maxBlocks, setMaxBlocks] = useState(260);
  const [assetType, setAssetType] = useState<AssetCategoryId | ''>('');
  const [useActivePalette, setUseActivePalette] = useState(true);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  const readyResult =
    selectedTask?.status === 'ready' ? selectedTask.result ?? null : null;

  useEffect(() => {
    if (readyResult) {
      setSelectedGroupIds(readyResult.groups.map((g) => g.id));
    } else {
      setSelectedGroupIds([]);
    }
  }, [readyResult]);

  const activeProvider = useMemo(
    () =>
      providerStatus?.providers.find(
        (p) => p.id === providerStatus.activeProviderId,
      ) ??
      providerStatus?.providers[0] ??
      null,
    [providerStatus],
  );
  const serviceConfigured = Boolean(providerStatus?.activeProviderId);
  const processingTask = tasks.find(
    (t) => t.status === 'queued' || t.status === 'processing',
  );

  if (!isOpen) return null;

  if (isMinimized) {
    return (
      <div
        data-testid="ai-lab-minimized-bar"
        className="fixed bottom-10 right-4 z-40 flex items-center gap-2.5 rounded-lg bg-[#161b26]/95 border border-[#2f384b] px-3 py-2 shadow-2xl backdrop-blur-md text-xs"
      >
        <span className="flex items-center gap-1.5 font-semibold text-amber-300">
          <Cpu className="w-3.5 h-3.5" />
          <span>AI LAB</span>
        </span>
        {processingTask ? (
          <span className="inline-flex items-center gap-1.5 text-sky-200">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{processingTask.statusDetail}</span>
          </span>
        ) : readyResult ? (
          <span className="text-emerald-300">
            Resultado pronto ({readyResult.blocks.length} blocos)
          </span>
        ) : (
          <span className="text-slate-400">
            {serviceConfigured ? 'Pronto' : 'Serviço indisponível'}
          </span>
        )}
        <button
          type="button"
          onClick={onToggleMinimize}
          className="inline-flex items-center gap-1 rounded bg-[#232a3a] hover:bg-[#2d364b] px-2 py-1 text-slate-100 border border-[#3a455e]"
        >
          <Maximize2 className="w-3 h-3" />
          <span>Expandir</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar AI Lab"
          className="rounded p-1 text-slate-400 hover:text-slate-100 hover:bg-[#232a3a]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const handleSubmitGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (trimmed.length < 3) return;
    await onStartTextToVoxel({
      prompt: trimmed,
      targetWidth,
      targetHeight,
      targetDepth,
      detailDensity,
      spatialUnitCm: spatialUnit.baseUnitCm,
      maxBlocks,
      complexity,
      style,
      paletteColors: useActivePalette ? activePaletteColors.slice(0, 8) : [],
      ...(assetType ? { assetType } : {}),
    });
  };

  const toggleGroupCheckbox = (groupId: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId],
    );
  };

  const allGroupsSelected =
    readyResult !== null &&
    readyResult.groups.length > 0 &&
    selectedGroupIds.length === readyResult.groups.length;

  return (
    <aside
      data-testid="ai-lab-drawer"
      aria-label="AI Lab — Ferramentas de Inteligência Artificial"
      className="fixed top-14 right-3 bottom-9 w-[min(780px,calc(100vw-24px))] z-40 rounded-xl bg-[#131720]/96 border border-[#2d3648] shadow-2xl backdrop-blur-md flex flex-col overflow-hidden text-xs text-slate-200"
    >
      {/* Top Header */}
      <div className="shrink-0 px-4 py-2.5 bg-[#171c27] border-b border-[#272f40] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
            <Cpu className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight text-slate-100">
                AI LAB
              </h2>
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#232b3b] text-slate-300 border border-[#343f56]">
                Fase 1 · Modelagem Assistida
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Geometria voxel real, editável e compatível com .mfs v{`1.4.0`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            data-testid="ai-provider-status-pill"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
              statusLoading
                ? 'bg-slate-800/70 border-slate-600/50 text-slate-300'
                : serviceConfigured
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
            }`}
            title={activeProvider?.statusMessage || statusError || undefined}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                statusLoading
                  ? 'bg-slate-400'
                  : serviceConfigured
                    ? 'bg-emerald-400'
                    : 'bg-amber-400'
              }`}
            />
            <span>
              {statusLoading
                ? 'Verificando...'
                : serviceConfigured
                  ? `Conectado: ${activeProvider?.name ?? 'Servidor'}`
                  : 'Serviço indisponível'}
            </span>
          </div>

          <button
            type="button"
            onClick={onRefreshStatus}
            disabled={statusLoading}
            title="Atualizar estado do provedor no servidor"
            className="p-1.5 rounded bg-[#1e2432] hover:bg-[#272f42] border border-[#2f384b] text-slate-300 disabled:opacity-40"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={onToggleMinimize}
            title="Minimizar para inspecionar e navegar livremente no Viewport 3D"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1e2432] hover:bg-[#272f42] border border-[#2f384b] text-slate-200"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Viewport</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar AI Lab"
            className="p-1.5 rounded bg-[#1e2432] hover:bg-[#272f42] border border-[#2f384b] text-slate-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Category Navigation (6 Required Categories) */}
        <nav
          aria-label="Categorias do AI Lab"
          className="w-48 shrink-0 bg-[#10141c] border-r border-[#242b3b] p-2 flex flex-col gap-1 overflow-y-auto"
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Categorias
          </div>
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`ai-cat-${cat.id}`}
                onClick={() => onSelectCategory(cat.id)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors border ${
                  active
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-200 font-semibold'
                    : 'bg-transparent border-transparent text-slate-300 hover:bg-[#19202d]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{cat.label}</span>
                </span>
                {cat.phase === 2 && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-[#1d2331] text-slate-400 border border-[#2c3548] shrink-0">
                    F2
                  </span>
                )}
              </button>
            );
          })}

          {/* Recent Task Strip inside Sidebar */}
          <div className="mt-3 pt-2.5 border-t border-[#202736] flex flex-col gap-1.5">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Tarefas ({tasks.length})
            </div>
            {tasks.length === 0 ? (
              <p className="px-2 text-[11px] text-slate-500 leading-relaxed">
                Nenhuma tarefa iniciada nesta sessão.
              </p>
            ) : (
              tasks.map((task) => {
                const badge = getStatusBadge(task.status);
                const selected = selectedTask?.id === task.id;
                return (
                  <div
                    key={task.id}
                    className={`rounded-lg border p-2 transition-colors ${
                      selected
                        ? 'bg-[#1a2130] border-amber-500/40'
                        : 'bg-[#141923] border-[#232b3b] hover:border-[#323d54]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCategory('generate');
                        onSelectTask(task.id);
                      }}
                      className="w-full text-left"
                    >
                      <div className="font-medium text-slate-200 truncate">
                        {task.title}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border ${badge.className}`}
                        >
                          {task.status === 'processing' && (
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          )}
                          <span>{badge.label}</span>
                        </span>
                      </div>
                    </button>
                    <div className="mt-1.5 flex items-center justify-end gap-1">
                      {(task.status === 'queued' ||
                        task.status === 'processing') && (
                        <button
                          type="button"
                          onClick={() => onCancelTask(task.id)}
                          className="text-[10px] text-rose-300 hover:underline px-1"
                        >
                          Cancelar
                        </button>
                      )}
                      {task.status !== 'queued' &&
                        task.status !== 'processing' && (
                          <button
                            type="button"
                            onClick={() => onRemoveTask(task.id)}
                            title="Remover do histórico"
                            className="text-slate-500 hover:text-slate-300 p-0.5"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </nav>

        {/* Category Content Area */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4 flex flex-col gap-4">
          {!serviceConfigured && (
            <div
              data-testid="ai-unavailable-banner"
              className="rounded-lg bg-amber-500/10 border border-amber-500/35 px-3 py-2.5 flex items-start gap-2.5 text-amber-100"
            >
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold text-amber-200">
                  Serviço de IA indisponível no servidor
                </div>
                <p className="text-[11px] text-amber-100/80 leading-relaxed">
                  {activeProvider?.statusMessage ||
                    'A variável de ambiente GEMINI_API_KEY não está configurada no servidor. Configure-a no ambiente do servidor para habilitar a geração 3D.'}
                </p>
              </div>
            </div>
          )}

          {/* Category 1: Gerar modelos (Texto para Modelo 3D — Phase 1) */}
          {activeCategory === 'generate' && (
            <div className="flex flex-col gap-4">
              <form
                onSubmit={handleSubmitGenerate}
                className="rounded-xl bg-[#171c27] border border-[#283142] p-3.5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Texto para Modelo 3D</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Gera planta estrutural 3D via IA e compila blocos multi-dimensão
                      reais na unidade {spatialUnit.label}.
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ai-prompt-input"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    Descrição do objeto 3D
                  </label>
                  <textarea
                    id="ai-prompt-input"
                    data-testid="ai-prompt-input"
                    rows={3}
                    maxLength={1200}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ex: Elmo medieval de aço forjado com chifres curvados, visor aberto e crista dourada..."
                    className="w-full rounded-lg bg-[#10141c] border border-[#2a3346] focus:border-amber-500 focus:outline-none px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 resize-y"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {PROMPT_EXAMPLES.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setPrompt(ex)}
                        className="text-[10px] px-2 py-0.5 rounded bg-[#1d2332] hover:bg-[#262e42] border border-[#2e384d] text-slate-300 truncate max-w-[260px]"
                        title={`Usar texto de exemplo: ${ex}`}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dimensions & Spatial Controls */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Largura (W · {formatCm(targetWidth, spatialUnit.baseUnitCm)})
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={32}
                      value={targetWidth}
                      onChange={(e) =>
                        setTargetWidth(
                          Math.max(4, Math.min(32, Number(e.target.value) || 14)),
                        )
                      }
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Altura (H · {formatCm(targetHeight, spatialUnit.baseUnitCm)})
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={48}
                      value={targetHeight}
                      onChange={(e) =>
                        setTargetHeight(
                          Math.max(4, Math.min(48, Number(e.target.value) || 16)),
                        )
                      }
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Profundidade (D · {formatCm(targetDepth, spatialUnit.baseUnitCm)})
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={32}
                      value={targetDepth}
                      onChange={(e) =>
                        setTargetDepth(
                          Math.max(4, Math.min(32, Number(e.target.value) || 14)),
                        )
                      }
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Máximo de blocos
                    </label>
                    <input
                      type="number"
                      min={16}
                      max={800}
                      step={10}
                      value={maxBlocks}
                      onChange={(e) =>
                        setMaxBlocks(
                          Math.max(16, Math.min(800, Number(e.target.value) || 260)),
                        )
                      }
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1 text-xs font-mono-tabular text-slate-100"
                    />
                  </div>
                </div>

                {/* Density, Complexity, Style, Category */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Densidade de detalhe
                    </label>
                    <select
                      value={detailDensity}
                      onChange={(e) =>
                        setDetailDensity(e.target.value as AiDetailDensity)
                      }
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="low">Baixa</option>
                      <option value="medium">Média</option>
                      <option value="high">Alta</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Complexidade
                    </label>
                    <select
                      value={complexity}
                      onChange={(e) =>
                        setComplexity(e.target.value as AiComplexityLevel)
                      }
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="simple">Simples</option>
                      <option value="balanced">Equilibrada</option>
                      <option value="detailed">Detalhada</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Estilo visual
                    </label>
                    <select
                      value={style}
                      onChange={(e) => setStyle(e.target.value as AiVisualStyle)}
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="medieval">Medieval / Forja</option>
                      <option value="fantasy">Fantasia Arcana</option>
                      <option value="stylized">Estilizado</option>
                      <option value="realistic_voxel">Voxel Realista</option>
                      <option value="sci_fi">Sci-Fi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Categoria do ativo
                    </label>
                    <select
                      value={assetType}
                      onChange={(e) =>
                        setAssetType(e.target.value as AssetCategoryId | '')
                      }
                      className="w-full rounded bg-[#10141c] border border-[#2a3346] px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="">Detectar automaticamente</option>
                      <option value="armor">Armadura / Elmo</option>
                      <option value="weapon">Arma</option>
                      <option value="tool">Ferramenta</option>
                      <option value="accessory">Acessório</option>
                      <option value="item">Item / Tesouro</option>
                      <option value="furniture">Mobiliário</option>
                      <option value="station">Estação de Forja</option>
                      <option value="structure">Estrutura</option>
                      <option value="environment">Ambiente</option>
                      <option value="character">Personagem</option>
                      <option value="creature">Criatura</option>
                    </select>
                  </div>
                </div>

                {/* Palette Preference + Submit */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#232b3b]">
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useActivePalette}
                      onChange={(e) => setUseActivePalette(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Sugerir cores da paleta ativa</span>
                    {useActivePalette && activePaletteColors.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 ml-1">
                        {activePaletteColors.slice(0, 6).map((hex) => (
                          <span
                            key={hex}
                            className="w-3 h-3 rounded-sm border border-black/40"
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </span>
                    )}
                  </label>

                  <div className="flex items-center gap-2">
                    {processingTask && (
                      <button
                        type="button"
                        onClick={() => onCancelTask(processingTask.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 font-medium"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancelar tarefa</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      data-testid="ai-generate-submit"
                      disabled={
                        prompt.trim().length < 3 ||
                        Boolean(processingTask) ||
                        !serviceConfigured
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11141a] font-semibold disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      {processingTask ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {processingTask ? 'Processando...' : 'Gerar Modelo 3D'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Selected Task Status / Error */}
              {selectedTask && selectedTask.status !== 'ready' && (
                <div
                  data-testid="ai-task-status-box"
                  className="rounded-xl bg-[#161b26] border border-[#283142] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    {selectedTask.status === 'processing' ||
                    selectedTask.status === 'queued' ? (
                      <Loader2 className="w-4 h-4 text-sky-300 animate-spin mt-0.5 shrink-0" />
                    ) : selectedTask.status === 'unavailable' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-300 mt-0.5 shrink-0" />
                    )}
                    <div>
                      <div className="font-semibold text-slate-100">
                        {getStatusBadge(selectedTask.status).label} —{' '}
                        {selectedTask.title}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {selectedTask.errorMessage || selectedTask.statusDetail}
                      </p>
                    </div>
                  </div>
                  {(selectedTask.status === 'queued' ||
                    selectedTask.status === 'processing') && (
                    <button
                      type="button"
                      onClick={() => onCancelTask(selectedTask.id)}
                      className="px-2.5 py-1 rounded bg-[#232a3a] hover:bg-[#2d364b] text-slate-200 border border-[#3a455e]"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              )}

              {/* Preview, Comparison & Approval System */}
              {readyResult && (
                <section
                  data-testid="ai-preview-approval"
                  className="rounded-xl bg-[#161b26] border border-emerald-500/35 p-3.5 flex flex-col gap-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <h4 className="text-xs font-bold text-slate-100">
                          Pré-visualização e Aprovação: {readyResult.project.projectName}
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {readyResult.blueprint.summary}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 shrink-0">
                      <ShieldCheck className="w-3 h-3" />
                      <span>
                        {readyResult.validation.mfsRoundTripOk
                          ? '.mfs v1.4.0 válido'
                          : 'Requer revisão'}
                      </span>
                    </span>
                  </div>

                  {/* Multi-angle Rendered Previews + Comparison Table */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-[#0d1016] border border-[#242c3d] p-1.5 flex flex-col items-center">
                        {readyResult.previewIsoDataUrl ? (
                          <img
                            src={readyResult.previewIsoDataUrl}
                            alt="Prévia isométrica 3D do modelo gerado"
                            className="w-full h-36 object-contain rounded"
                          />
                        ) : (
                          <div className="w-full h-36 flex items-center justify-center text-[11px] text-slate-500">
                            Prévia 3D Isométrica
                          </div>
                        )}
                        <span className="text-[10px] text-slate-400 mt-1">
                          Vista Isométrica
                        </span>
                      </div>

                      <div className="rounded-lg bg-[#0d1016] border border-[#242c3d] p-1.5 flex flex-col items-center">
                        {readyResult.previewFrontDataUrl ? (
                          <img
                            src={readyResult.previewFrontDataUrl}
                            alt="Prévia frontal 3D do modelo gerado"
                            className="w-full h-36 object-contain rounded"
                          />
                        ) : (
                          <div className="w-full h-36 flex items-center justify-center text-[11px] text-slate-500">
                            Prévia 3D Frontal
                          </div>
                        )}
                        <span className="text-[10px] text-slate-400 mt-1">
                          Vista Frontal
                        </span>
                      </div>
                    </div>

                    {/* Original vs Generated Comparison */}
                    <div className="rounded-lg bg-[#11151e] border border-[#252d3e] p-2.5 flex flex-col justify-between">
                      <div className="text-[11px] font-semibold text-slate-200 mb-1.5">
                        Comparação: Cena Atual vs. Resultado Gerado
                      </div>
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="text-slate-400 border-b border-[#222a3a]">
                            <th className="text-left py-1 font-medium">Métrica</th>
                            <th className="text-right py-1 font-medium">Atual</th>
                            <th className="text-right py-1 font-medium text-emerald-300">
                              IA Gerado
                            </th>
                          </tr>
                        </thead>
                        <tbody className="font-mono-tabular">
                          <tr className="border-b border-[#1d2332]">
                            <td className="py-1 text-slate-300 font-sans">Blocos</td>
                            <td className="py-1 text-right text-slate-400">
                              {currentBlockCount}
                            </td>
                            <td className="py-1 text-right text-slate-100">
                              {readyResult.validation.blockCount}
                            </td>
                          </tr>
                          <tr className="border-b border-[#1d2332]">
                            <td className="py-1 text-slate-300 font-sans">
                              Dimensões (u)
                            </td>
                            <td className="py-1 text-right text-slate-400">
                              {currentBounds
                                ? `${currentBounds.width}×${currentBounds.height}×${currentBounds.depth}`
                                : '—'}
                            </td>
                            <td className="py-1 text-right text-slate-100">
                              {readyResult.validation.bounds
                                ? `${readyResult.validation.bounds.width}×${readyResult.validation.bounds.height}×${readyResult.validation.bounds.depth}`
                                : '—'}
                            </td>
                          </tr>
                          <tr className="border-b border-[#1d2332]">
                            <td className="py-1 text-slate-300 font-sans">
                              Volume (u³)
                            </td>
                            <td className="py-1 text-right text-slate-400">
                              {currentUnitVolume}
                            </td>
                            <td className="py-1 text-right text-slate-100">
                              {readyResult.validation.totalUnitVolume}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1 text-slate-300 font-sans">
                              Partes / Grupos
                            </td>
                            <td className="py-1 text-right text-slate-400">—</td>
                            <td className="py-1 text-right text-slate-100">
                              {readyResult.groups.length}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      {readyResult.validation.warnings.length > 0 && (
                        <div className="mt-2 text-[10px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1">
                          {readyResult.validation.warnings[0]}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Selective Part / Group Application */}
                  {readyResult.groups.length > 0 && (
                    <div className="rounded-lg bg-[#11151e] border border-[#252d3e] p-2.5">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-sky-300" />
                          <span>
                            Partes geradas para aplicação ({selectedGroupIds.length}/
                            {readyResult.groups.length})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedGroupIds(
                              allGroupsSelected
                                ? []
                                : readyResult.groups.map((g) => g.id),
                            )
                          }
                          className="text-[10px] text-sky-300 hover:underline"
                        >
                          {allGroupsSelected ? 'Desmarcar todas' : 'Selecionar todas'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {readyResult.groups.map((grp) => {
                          const count = readyResult.blocks.filter(
                            (b) => b.groupId === grp.id,
                          ).length;
                          const checked = selectedGroupIds.includes(grp.id);
                          return (
                            <label
                              key={grp.id}
                              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-sky-500/15 border-sky-400/45 text-sky-100'
                                  : 'bg-[#171c27] border-[#293245] text-slate-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleGroupCheckbox(grp.id)}
                                className="accent-sky-400"
                              />
                              <span>{grp.name}</span>
                              <span className="text-[10px] text-slate-400 font-mono-tabular">
                                ({count})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Approval Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#232b3b]">
                    <button
                      type="button"
                      onClick={() => onRemoveTask(selectedTask!.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202634] hover:bg-[#2a3142] border border-[#343e54] text-slate-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Rejeitar / Descartar</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="ai-apply-merge"
                        disabled={selectedGroupIds.length === 0}
                        onClick={() =>
                          onApplyResult(
                            readyResult,
                            'merge_into_scene',
                            allGroupsSelected ? undefined : selectedGroupIds,
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 font-medium disabled:opacity-40"
                      >
                        Mesclar na Cena
                      </button>

                      <button
                        type="button"
                        data-testid="ai-apply-replace"
                        disabled={selectedGroupIds.length === 0}
                        onClick={() =>
                          onApplyResult(
                            readyResult,
                            'replace_with_backup',
                            allGroupsSelected ? undefined : selectedGroupIds,
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-100 font-medium disabled:opacity-40"
                      >
                        Substituir (Guardar Cópia)
                      </button>

                      <button
                        type="button"
                        data-testid="ai-apply-new"
                        disabled={selectedGroupIds.length === 0}
                        onClick={() =>
                          onApplyResult(
                            readyResult,
                            'new_project',
                            allGroupsSelected ? undefined : selectedGroupIds,
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0d1216] font-semibold disabled:opacity-40"
                      >
                        Importar como Novo Projeto
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Category 5: Análise e Otimização (Connected to existing /api/analyze-model) */}
          {activeCategory === 'analysis' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl bg-[#171c27] border border-[#283142] p-3.5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-100">
                      Análise e Classificação por IA
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Analisa o modelo aberto no viewport usando o endpoint oficial de
                      classificação e legibilidade de silhueta.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onAnalyzeModel}
                    disabled={analyzing || currentBlockCount === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11141a] font-semibold disabled:opacity-40 shrink-0"
                  >
                    {analyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Activity className="w-3.5 h-3.5" />
                    )}
                    <span>{analyzing ? 'Analisando...' : 'Analisar Modelo Atual'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg bg-[#10141c] border border-[#232b3b] p-2">
                    <div className="text-slate-400">Blocos atuais</div>
                    <div className="text-sm font-bold font-mono-tabular text-slate-100">
                      {currentBlockCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#10141c] border border-[#232b3b] p-2">
                    <div className="text-slate-400">Volume total</div>
                    <div className="text-sm font-bold font-mono-tabular text-slate-100">
                      {currentUnitVolume} u³
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#10141c] border border-[#232b3b] p-2">
                    <div className="text-slate-400">Cores únicas</div>
                    <div className="text-sm font-bold font-mono-tabular text-slate-100">
                      {currentUniqueColors}
                    </div>
                  </div>
                </div>

                {analysisError && (
                  <div className="rounded-lg bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-rose-200">
                    {analysisError}
                  </div>
                )}

                {analysisResult && (
                  <div className="rounded-lg bg-[#10141c] border border-emerald-500/35 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                    <div>
                      <div className="text-slate-400">Categoria identificada</div>
                      <div className="font-semibold text-emerald-300 mt-0.5">
                        {analysisResult.category?.choice ?? '—'} (
                        {analysisResult.category
                          ? `${Math.round(analysisResult.category.confidence * 100)}%`
                          : '—'}
                        )
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Silhueta 3D</div>
                      <div className="font-semibold text-slate-100 mt-0.5">
                        {analysisResult.silhouette?.readable
                          ? 'Legível em 3D'
                          : 'Básica / Plana'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Nível de detalhe</div>
                      <div className="font-semibold text-slate-100 mt-0.5">
                        Nível {analysisResult.detail?.score ?? '—'}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#141822] border border-[#252d3d] p-3.5 text-[11px] text-slate-400">
                <div className="font-semibold text-slate-200 mb-1">
                  Otimização automática de malha e blocos (Fase 2)
                </div>
                Sugestões automáticas de fusão de blocos redundantes, detecção de blocos
                flutuantes e revisão estrutural serão disponibilizadas na próxima etapa.
              </div>
            </div>
          )}

          {/* Phase 2 Honest Roadmap Categories (No Fake Buttons) */}
          {(activeCategory === 'modify' ||
            activeCategory === 'image_ref' ||
            activeCategory === 'materials_paint' ||
            activeCategory === 'anatomy') && (
            <div
              data-testid={`ai-phase2-roadmap-${activeCategory}`}
              className="rounded-xl bg-[#161b26] border border-[#2a3346] p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-100">
                  {CATEGORIES.find((c) => c.id === activeCategory)?.label}
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-sky-200">
                  Em preparação — Fase 2
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {CATEGORIES.find((c) => c.id === activeCategory)?.description}
              </p>

              {activeCategory === 'modify' && (
                <div className="rounded-lg bg-[#10141c] border border-[#232b3b] p-3 text-[11px] text-slate-400 space-y-1">
                  <div className="text-slate-200 font-medium">
                    Contexto pronto para Fase 2:
                  </div>
                  <p>
                    Blocos selecionados atualmente no viewport:{' '}
                    <strong className="text-slate-100">{currentSelectedCount}</strong>.
                    A modificação inteligente atuará diretamente sobre a seleção ativa com
                    histórico Undo/Redo completo.
                  </p>
                </div>
              )}

              {activeCategory === 'image_ref' && (
                <div className="rounded-lg bg-[#10141c] border border-[#232b3b] p-3 text-[11px] text-slate-400 space-y-1">
                  <div className="text-slate-200 font-medium">
                    Arquitetura prevista para Imagem → Modelo 3D:
                  </div>
                  <p>
                    Suportará modo 1 imagem (com explicitação de partes inferidas) e modo
                    multi-vista (frente, lado, costas, topo) conectável a provedores de
                    reconstrução volumétrica sem alterar o formato .mfs.
                  </p>
                </div>
              )}

              {activeCategory === 'materials_paint' && (
                <div className="rounded-lg bg-[#10141c] border border-[#232b3b] p-3 text-[11px] text-slate-400 space-y-1">
                  <div className="text-slate-200 font-medium">
                    Compatibilidade garantida:
                  </div>
                  <p>
                    Integrará pintura assistida por IA ao sistema existente de materiais PBR
                    ({`roughness`, `metalness`, `emissive`}) e pintura por faces/células.
                  </p>
                </div>
              )}

              {activeCategory === 'anatomy' && (
                <div className="rounded-lg bg-[#10141c] border border-[#232b3b] p-3 text-[11px] text-slate-400 space-y-1">
                  <div className="text-slate-200 font-medium">
                    Independência anatômica preservada:
                  </div>
                  <p>
                    Respeitará a regra fundamental do Studio: o esqueleto controla
                    articulação e movimento, enquanto a geometria define volumes livres.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
