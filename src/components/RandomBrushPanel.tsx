import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Dices,
  Filter,
  FlipHorizontal2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  FavoriteBrushBlockTemplate,
  MfsGroup,
  MfsMaterial,
  RandomBrushDistributionPattern,
  RandomBrushPaintColorSource,
  RandomBrushPaintTargetScope,
  RandomBrushPlaceSourceMode,
  RandomBrushPlan,
  RandomBrushRemoveDepthMode,
  RandomBrushRemoveSizePreference,
  RandomBrushSettings,
} from '../types/voxel';
import {
  createSeededRng,
  generateBaseColorVariations,
  generateDistributionPreviewPoints,
  listRandomBrushOperations,
  sanitizeBrushSeed,
} from '../voxel/randomBrush';
import { MAX_BLOCK_DIM } from '../voxel/voxelStore';
import { normalizeHexColor } from '../materials/materials';

export interface RandomBrushPanelProps {
  settings: RandomBrushSettings;
  onChangeSettings: React.Dispatch<React.SetStateAction<RandomBrushSettings>>;
  favoriteBlocks: FavoriteBrushBlockTemplate[];
  onAddSelectedBlockToFavorites: () => void;
  onRemoveFavoriteBlock: (id: string) => void;
  materials: MfsMaterial[];
  groups: MfsGroup[];
  activeColor: string;
  selectedBlocksCount: number;
  hasStagedStroke: boolean;
  previewPlan: RandomBrushPlan | null;
  onConfirmStaged: () => void;
  onCancelStaged: () => void;
  onRepeatLast: () => void;
  canRepeatLast: boolean;
  onGenerateNewSeed: () => void;
}

const DISTRIBUTION_OPTIONS: Array<{
  id: RandomBrushDistributionPattern;
  label: string;
}> = [
  { id: 'uniform', label: 'Uniforme' },
  { id: 'concentrated', label: 'Concentrado' },
  { id: 'dispersed', label: 'Disperso' },
  { id: 'clustered', label: 'Agrupado' },
  { id: 'organic', label: 'Orgânico' },
  { id: 'directional', label: 'Direcional' },
];

const SHORT_OP_LABELS: Record<string, string> = {
  place: 'Colocar',
  remove: 'Remover',
  paint: 'Pintar',
};

export const RandomBrushPanel: React.FC<RandomBrushPanelProps> = ({
  settings,
  onChangeSettings,
  favoriteBlocks,
  onAddSelectedBlockToFavorites,
  onRemoveFavoriteBlock,
  materials,
  groups,
  activeColor,
  selectedBlocksCount,
  hasStagedStroke,
  previewPlan,
  onConfirmStaged,
  onCancelStaged,
  onRepeatLast,
  canRepeatLast,
  onGenerateNewSeed,
}) => {
  const [seedCopied, setSeedCopied] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showSymmetry, setShowSymmetry] = useState(true);
  const [newCustomColor, setNewCustomColor] = useState('#38bdf8');
  const [newFilterColor, setNewFilterColor] = useState('#f59e0b');

  const registeredOperations = useMemo(() => listRandomBrushOperations(), []);

  const previewDots = useMemo(
    () => generateDistributionPreviewPoints(settings, 64),
    [
      settings.distribution,
      settings.distributionIntensity,
      settings.directionalAngleDeg,
      settings.density,
      settings.seed,
    ],
  );

  const variationSwatches = useMemo(() => {
    const rng = createSeededRng(settings.seed);
    return generateBaseColorVariations(
      settings.paint.baseColor || activeColor,
      settings.paint.variationCount,
      settings.paint.variationIntensity,
      settings.paint.satMin,
      settings.paint.satMax,
      settings.paint.lightMin,
      settings.paint.lightMax,
      settings.paint.hueJitter,
      rng,
    );
  }, [
    activeColor,
    settings.paint.baseColor,
    settings.paint.hueJitter,
    settings.paint.lightMax,
    settings.paint.lightMin,
    settings.paint.satMax,
    settings.paint.satMin,
    settings.paint.variationCount,
    settings.paint.variationIntensity,
    settings.seed,
  ]);

  const patchRoot = (patch: Partial<RandomBrushSettings>) => {
    onChangeSettings((prev) => ({ ...prev, ...patch }));
  };

  const patchPlace = (patch: Partial<RandomBrushSettings['place']>) => {
    onChangeSettings((prev) => ({
      ...prev,
      place: { ...prev.place, ...patch },
    }));
  };

  const patchRemove = (patch: Partial<RandomBrushSettings['remove']>) => {
    onChangeSettings((prev) => ({
      ...prev,
      remove: { ...prev.remove, ...patch },
    }));
  };

  const patchPaint = (patch: Partial<RandomBrushSettings['paint']>) => {
    onChangeSettings((prev) => ({
      ...prev,
      paint: { ...prev.paint, ...patch },
    }));
  };

  const patchFilters = (patch: Partial<RandomBrushSettings['filters']>) => {
    onChangeSettings((prev) => ({
      ...prev,
      filters: { ...prev.filters, ...patch },
    }));
  };

  const patchSymmetry = (patch: Partial<RandomBrushSettings['symmetry']>) => {
    onChangeSettings((prev) => ({
      ...prev,
      symmetry: { ...prev.symmetry, ...patch },
    }));
  };

  const handleCopySeed = async () => {
    try {
      await navigator.clipboard?.writeText(String(settings.seed));
      setSeedCopied(true);
      window.setTimeout(() => setSeedCopied(false), 1200);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const toggleInList = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const activeFiltersCount =
    (settings.filters.selectedBlocksOnly ? 1 : 0) +
    (settings.filters.upwardFacesOnly ? 1 : 0) +
    (settings.filters.allowedMaterials.length > 0 ? 1 : 0) +
    (settings.filters.allowedColors.length > 0 ? 1 : 0) +
    (settings.filters.minBlockDim !== null ? 1 : 0) +
    (settings.filters.maxBlockDim !== null ? 1 : 0) +
    (settings.filters.ignoredGroupIds.length > 0 ? 1 : 0);

  const activeSymmetryCount =
    (settings.symmetry.mirrorX ? 1 : 0) +
    (settings.symmetry.mirrorY ? 1 : 0) +
    (settings.symmetry.mirrorZ ? 1 : 0);

  const diameter = Math.round(settings.radius * 2 * 100) / 100;

  return (
    <section
      data-testid="contextual-random-brush-panel"
      className="p-2.5 border-b border-[#252b38] bg-[#12161e] flex flex-col gap-2.5 text-[11px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Dices className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <h3 className="text-[11px] font-semibold text-amber-300 truncate">
            Pincel Aleatório
          </h3>
        </div>
        <span className="font-mono-tabular text-[10px] text-slate-400">
          Atalho N
        </span>
      </div>

      {/* Quick Operation Selector */}
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="Operação do Pincel Aleatório">
        {registeredOperations.map((op) => {
          const active = settings.operation === op.id;
          return (
            <button
              key={op.id}
              type="button"
              data-testid={`rb-op-${op.id}`}
              aria-pressed={active}
              title={op.description}
              onClick={() => patchRoot({ operation: op.id })}
              className={`py-1.5 px-1.5 rounded font-medium border transition-colors truncate ${
                active
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                  : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
              }`}
            >
              {SHORT_OP_LABELS[op.id] ?? op.label}
            </button>
          );
        })}
      </div>

      {/* Staged Confirmation Inline Banner */}
      {hasStagedStroke && (
        <div
          data-testid="rb-panel-confirm-box"
          className="rounded border border-amber-500/45 bg-amber-500/10 p-2 flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between text-[11px] text-amber-200 font-medium">
            <span>Pré-visualização pronta</span>
            {previewPlan && (
              <span className="font-mono-tabular text-[10px]">
                +{previewPlan.addBlocks.length} / -{previewPlan.removeBlockIds.length} /{' '}
                {previewPlan.paintBlocks.length +
                  previewPlan.paintFaces.length +
                  previewPlan.paintCells.length}{' '}
                pint.
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              data-testid="rb-panel-confirm-btn"
              onClick={onConfirmStaged}
              className="inline-flex items-center justify-center gap-1 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
            >
              <Check className="w-3 h-3" />
              <span>Confirmar</span>
            </button>
            <button
              type="button"
              data-testid="rb-panel-cancel-btn"
              onClick={onCancelStaged}
              className="inline-flex items-center justify-center gap-1 py-1 rounded bg-[#1a1f29] hover:bg-[#252c3b] text-slate-300 border border-[#2e3647] transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Cancelar</span>
            </button>
          </div>
        </div>
      )}

      {/* Brush Core Controls: Radius/Diameter, Unit, Intensity, Density */}
      <div className="rounded bg-[#161b24] border border-[#252d3c] p-2 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-300 font-medium">Área de Influência</span>
          <div className="inline-flex rounded border border-[#2a3140] overflow-hidden">
            <button
              type="button"
              data-testid="rb-unit-world"
              onClick={() => patchRoot({ unitMode: 'world' })}
              className={`px-2 py-0.5 text-[10px] transition-colors ${
                settings.unitMode === 'world'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
              }`}
              title="Tamanho fixo em unidades do mundo 3D"
            >
              Mundo (u)
            </button>
            <button
              type="button"
              data-testid="rb-unit-screen"
              onClick={() => patchRoot({ unitMode: 'screen' })}
              className={`px-2 py-0.5 text-[10px] transition-colors ${
                settings.unitMode === 'screen'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
              }`}
              title="Tamanho proporcional à câmera / tela"
            >
              Tela
            </button>
          </div>
        </div>

        {/* Radius Slider + Synced Radius / Diameter Inputs */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>Raio: {settings.radius.toFixed(2)} u</span>
            <span>Diâmetro: {diameter.toFixed(2)} u</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={12}
            step={0.25}
            value={settings.radius}
            aria-label="Raio do pincel"
            data-testid="rb-radius-slider"
            onChange={(e) => patchRoot({ radius: Number(e.target.value) || 0.5 })}
            className="w-full accent-amber-500 cursor-pointer"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Raio</span>
              <input
                type="number"
                min={0.25}
                max={24}
                step={0.25}
                value={settings.radius}
                data-testid="rb-radius-input"
                onChange={(e) => {
                  const val = Math.max(0.25, Math.min(24, Number(e.target.value) || 0.25));
                  patchRoot({ radius: val });
                }}
                className="w-12 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Diâm.</span>
              <input
                type="number"
                min={0.5}
                max={48}
                step={0.5}
                value={diameter}
                data-testid="rb-diameter-input"
                onChange={(e) => {
                  const d = Math.max(0.5, Math.min(48, Number(e.target.value) || 0.5));
                  patchRoot({ radius: Math.round((d / 2) * 100) / 100 });
                }}
                className="w-12 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
          </div>
        </div>

        {/* Intensity & Density */}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-0.5">
            <span className="flex items-center justify-between text-[10px] text-slate-400">
              <span>Intensidade</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(settings.intensity * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={settings.intensity}
              onChange={(e) => patchRoot({ intensity: Number(e.target.value) })}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="flex items-center justify-between text-[10px] text-slate-400">
              <span>Densidade</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(settings.density * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={settings.density}
              onChange={(e) => patchRoot({ density: Number(e.target.value) })}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </label>
        </div>

        {/* Stroke Mode, Surface Mode, Apply Mode */}
        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#222938]">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Modo de Traço</span>
            <div className="grid grid-cols-2 rounded border border-[#2a3140] overflow-hidden">
              <button
                type="button"
                onClick={() => patchRoot({ strokeMode: 'click' })}
                className={`py-0.5 text-[10px] ${
                  settings.strokeMode === 'click'
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                }`}
              >
                Clique
              </button>
              <button
                type="button"
                onClick={() => patchRoot({ strokeMode: 'continuous' })}
                className={`py-0.5 text-[10px] ${
                  settings.strokeMode === 'continuous'
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                }`}
              >
                Arrastar
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Aplicação</span>
            <div className="grid grid-cols-2 rounded border border-[#2a3140] overflow-hidden">
              <button
                type="button"
                data-testid="rb-apply-immediate"
                onClick={() => patchRoot({ applyMode: 'immediate' })}
                className={`py-0.5 text-[10px] ${
                  settings.applyMode === 'immediate'
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                }`}
              >
                Imediata
              </button>
              <button
                type="button"
                data-testid="rb-apply-confirm"
                onClick={() => patchRoot({ applyMode: 'confirm' })}
                className={`py-0.5 text-[10px] ${
                  settings.applyMode === 'confirm'
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                }`}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>

        {settings.strokeMode === 'continuous' && (
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Passo (u)</span>
              <input
                type="number"
                min={0.25}
                max={8}
                step={0.25}
                value={settings.strokeSpacing}
                onChange={(e) =>
                  patchRoot({
                    strokeSpacing: Math.max(0.25, Math.min(8, Number(e.target.value) || 1)),
                  })
                }
                className="w-11 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Freq (ms)</span>
              <input
                type="number"
                min={30}
                max={600}
                step={10}
                value={settings.strokeFrequencyMs}
                onChange={(e) =>
                  patchRoot({
                    strokeFrequencyMs: Math.max(30, Math.min(600, Number(e.target.value) || 90)),
                  })
                }
                className="w-11 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-slate-400">Superfície</span>
          <div className="inline-flex rounded border border-[#2a3140] overflow-hidden">
            <button
              type="button"
              onClick={() => patchRoot({ surfaceMode: 'surface' })}
              className={`px-2 py-0.5 text-[10px] ${
                settings.surfaceMode === 'surface'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
              }`}
            >
              Seguir Superfície
            </button>
            <button
              type="button"
              onClick={() => patchRoot({ surfaceMode: 'volumetric' })}
              className={`px-2 py-0.5 text-[10px] ${
                settings.surfaceMode === 'volumetric'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
              }`}
            >
              Região 3D
            </button>
          </div>
        </div>
      </div>

      {/* Distribution Pattern + Live Visual Preview */}
      <div className="rounded bg-[#161b24] border border-[#252d3c] p-2 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-slate-300 font-medium">Padrão de Distribuição</span>
          <span className="text-[10px] text-slate-400">Prévia 2D</span>
        </div>

        <div className="flex items-start gap-2">
          <div className="flex-1 grid grid-cols-2 gap-1">
            {DISTRIBUTION_OPTIONS.map((dist) => {
              const active = settings.distribution === dist.id;
              return (
                <button
                  key={dist.id}
                  type="button"
                  data-testid={`rb-dist-${dist.id}`}
                  aria-pressed={active}
                  onClick={() => patchRoot({ distribution: dist.id })}
                  className={`px-1.5 py-1 rounded text-[10px] font-medium border text-left truncate transition-colors ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  {dist.label}
                </button>
              );
            })}
          </div>

          {/* Live SVG Distribution Preview */}
          <svg
            width={74}
            height={74}
            viewBox="-1.15 -1.15 2.3 2.3"
            data-testid="rb-distribution-preview"
            aria-label="Pré-visualização do padrão de distribuição"
            className="shrink-0 rounded bg-[#0e1117] border border-[#2a3242]"
          >
            <circle
              cx={0}
              cy={0}
              r={1}
              fill="none"
              stroke="#334155"
              strokeWidth={0.04}
              strokeDasharray="0.12 0.08"
            />
            <line x1={-1} y1={0} x2={1} y2={0} stroke="#1e293b" strokeWidth={0.03} />
            <line x1={0} y1={-1} x2={0} y2={1} stroke="#1e293b" strokeWidth={0.03} />
            {settings.distribution === 'directional' && (() => {
              const rad = (settings.directionalAngleDeg * Math.PI) / 180;
              const x2 = Math.cos(rad) * 0.88;
              const y2 = -Math.sin(rad) * 0.88;
              return (
                <line
                  x1={-x2 * 0.6}
                  y1={-y2 * 0.6}
                  x2={x2}
                  y2={y2}
                  stroke="#38bdf8"
                  strokeWidth={0.06}
                  strokeLinecap="round"
                />
              );
            })()}
            {previewDots.map((dot, idx) => (
              <circle
                key={idx}
                cx={dot.x}
                cy={-dot.y}
                r={0.055}
                fill="#f59e0b"
                fillOpacity={0.85}
              />
            ))}
          </svg>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex-1 flex flex-col gap-0.5">
            <span className="flex items-center justify-between text-[10px] text-slate-400">
              <span>Força do Padrão</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(settings.distributionIntensity * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.distributionIntensity}
              onChange={(e) =>
                patchRoot({ distributionIntensity: Number(e.target.value) })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
          </label>

          {settings.distribution === 'directional' && (
            <label className="w-20 flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400">Ângulo (°)</span>
              <input
                type="number"
                min={0}
                max={360}
                step={15}
                value={settings.directionalAngleDeg}
                onChange={(e) =>
                  patchRoot({
                    directionalAngleDeg: ((Number(e.target.value) || 0) + 360) % 360,
                  })
                }
                className="w-full bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5 font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
          )}
        </div>
      </div>

      {/* Deterministic Seed Controls */}
      <div className="rounded bg-[#161b24] border border-[#252d3c] p-2 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-300 font-medium">Seed Determinística</span>
          <button
            type="button"
            data-testid="rb-lock-seed-btn"
            aria-pressed={settings.lockSeed}
            onClick={() => patchRoot({ lockSeed: !settings.lockSeed })}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
              settings.lockSeed
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                : 'bg-[#1a1f29] text-slate-400 border-[#283040] hover:text-slate-200'
            }`}
            title="Quando travada, cada aplicação repete exatamente a mesma variação"
          >
            {settings.lockSeed ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>{settings.lockSeed ? 'Travada' : 'Livre'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <input
            type="number"
            min={1}
            max={2147483647}
            value={settings.seed}
            data-testid="rb-seed-input"
            aria-label="Seed numérica do pincel"
            onChange={(e) =>
              patchRoot({ seed: sanitizeBrushSeed(Number(e.target.value)) })
            }
            className="flex-1 min-w-0 bg-[#11151d] border border-[#262e3e] rounded px-2 py-1 font-mono-tabular text-slate-100 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            data-testid="rb-new-seed-btn"
            onClick={onGenerateNewSeed}
            title="Gerar nova seed aleatória"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1a1f29] hover:bg-[#232a38] text-slate-200 border border-[#283040] transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Nova</span>
          </button>
          <button
            type="button"
            data-testid="rb-copy-seed-btn"
            onClick={handleCopySeed}
            title="Copiar seed atual"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1a1f29] hover:bg-[#232a38] text-slate-200 border border-[#283040] transition-colors"
          >
            <Copy className="w-3 h-3" />
            <span>{seedCopied ? 'Copiada!' : 'Copiar'}</span>
          </button>
        </div>

        <button
          type="button"
          data-testid="rb-repeat-last-btn"
          disabled={!canRepeatLast}
          onClick={onRepeatLast}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1 rounded bg-[#1a212e] hover:bg-[#232d3f] disabled:opacity-45 disabled:pointer-events-none text-sky-200 border border-sky-500/35 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Repetir Última Variação</span>
        </button>
      </div>

      {/* ==================== OPERATION-SPECIFIC SETTINGS ==================== */}

      {/* A. PLACE */}
      {settings.operation === 'place' && (
        <div
          data-testid="rb-place-settings"
          className="rounded bg-[#161b24] border border-[#252d3c] p-2 flex flex-col gap-2"
        >
          <span className="text-slate-200 font-semibold">Colocar Blocos</span>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Origem do Bloco</span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'selected_block', label: 'Seleção' },
                  { id: 'favorite_blocks', label: 'Favoritos' },
                  { id: 'random_dimensions', label: 'Aleatório' },
                ] as Array<{ id: RandomBrushPlaceSourceMode; label: string }>
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => patchPlace({ sourceMode: src.id })}
                  className={`py-1 px-1 rounded text-[10px] border transition-colors ${
                    settings.place.sourceMode === src.id
                      ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>

          {settings.place.sourceMode === 'favorite_blocks' && (
            <div className="flex flex-col gap-1.5 rounded bg-[#11151d] border border-[#242c3b] p-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] text-slate-400">
                  Blocos Favoritos ({favoriteBlocks.length})
                </span>
                <button
                  type="button"
                  data-testid="rb-add-favorite-block"
                  onClick={onAddSelectedBlockToFavorites}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 text-[10px]"
                  title={
                    selectedBlocksCount > 0
                      ? 'Salvar bloco selecionado nos favoritos'
                      : 'Salvar dimensão/cor/material atual nos favoritos'
                  }
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>Salvar Atual</span>
                </button>
              </div>
              <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
                {favoriteBlocks.map((fav) => (
                  <div
                    key={fav.id}
                    className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded bg-[#171c26] border border-[#252d3c]"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm border border-white/20 shrink-0"
                        style={{ backgroundColor: fav.color }}
                      />
                      <span className="text-[10px] text-slate-200 truncate">
                        {fav.name}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveFavoriteBlock(fav.id)}
                      aria-label={`Remover favorito ${fav.name}`}
                      className="text-slate-500 hover:text-rose-400 p-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Qtd Mín</span>
              <input
                type="number"
                min={1}
                max={32}
                value={settings.place.minCount}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(32, Number(e.target.value) || 1));
                  patchPlace({
                    minCount: v,
                    maxCount: Math.max(v, settings.place.maxCount),
                  });
                }}
                className="w-10 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Qtd Máx</span>
              <input
                type="number"
                min={1}
                max={32}
                value={settings.place.maxCount}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(32, Number(e.target.value) || 1));
                  patchPlace({
                    maxCount: v,
                    minCount: Math.min(v, settings.place.minCount),
                  });
                }}
                className="w-10 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
          </div>

          {/* Independent X / Y / Z size ranges */}
          {settings.place.sourceMode === 'random_dimensions' && (
            <div className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">
                Faixas de Dimensão (Larg. × Alt. × Prof.)
              </span>
              {(
                [
                  { label: 'X (Larg)', minKey: 'minW', maxKey: 'maxW', cls: 'text-red-400' },
                  { label: 'Y (Alt)', minKey: 'minH', maxKey: 'maxH', cls: 'text-emerald-400' },
                  { label: 'Z (Prof)', minKey: 'minD', maxKey: 'maxD', cls: 'text-blue-400' },
                ] as const
              ).map((ax) => (
                <div
                  key={ax.label}
                  className="grid grid-cols-[62px_1fr_1fr] items-center gap-1"
                >
                  <span className={`text-[10px] font-semibold ${ax.cls}`}>
                    {ax.label}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_BLOCK_DIM}
                    value={settings.place[ax.minKey]}
                    aria-label={`${ax.label} mínima`}
                    onChange={(e) => {
                      const v = Math.max(
                        1,
                        Math.min(MAX_BLOCK_DIM, Number(e.target.value) || 1),
                      );
                      patchPlace({
                        [ax.minKey]: v,
                        [ax.maxKey]: Math.max(v, settings.place[ax.maxKey]),
                      });
                    }}
                    className="bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5 font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={1}
                    max={MAX_BLOCK_DIM}
                    value={settings.place[ax.maxKey]}
                    aria-label={`${ax.label} máxima`}
                    onChange={(e) => {
                      const v = Math.max(
                        1,
                        Math.min(MAX_BLOCK_DIM, Number(e.target.value) || 1),
                      );
                      patchPlace({
                        [ax.maxKey]: v,
                        [ax.minKey]: Math.min(v, settings.place[ax.minKey]),
                      });
                    }}
                    className="bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5 font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Espaço Mín</span>
              <input
                type="number"
                min={0}
                max={4}
                step={0.25}
                value={settings.place.minSpacing}
                onChange={(e) =>
                  patchPlace({
                    minSpacing: Math.max(0, Math.min(4, Number(e.target.value) || 0)),
                  })
                }
                className="w-11 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Prob. %</span>
              <input
                type="number"
                min={10}
                max={100}
                step={5}
                value={Math.round(settings.place.placementProbability * 100)}
                onChange={(e) =>
                  patchPlace({
                    placementProbability: Math.max(
                      0.1,
                      Math.min(1, (Number(e.target.value) || 10) / 100),
                    ),
                  })
                }
                className="w-11 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-col gap-1 pt-0.5">
            <label className="flex items-center justify-between gap-2 text-[10px] text-slate-300 cursor-pointer">
              <span>Permitir sobreposição</span>
              <input
                type="checkbox"
                checked={settings.place.allowOverlap}
                onChange={(e) => patchPlace({ allowOverlap: e.target.checked })}
                className="accent-amber-500"
              />
            </label>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.place.randomRotation}
                  onChange={(e) => patchPlace({ randomRotation: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Rotação aleatória</span>
              </label>
              {settings.place.randomRotation && (
                <label className="flex items-center gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
                  <span className="text-[10px] text-slate-400">±°</span>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    step={5}
                    value={settings.place.maxRotationDeg}
                    onChange={(e) =>
                      patchPlace({
                        maxRotationDeg: Math.max(
                          5,
                          Math.min(180, Number(e.target.value) || 25),
                        ),
                      })
                    }
                    className="w-10 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </label>
              )}
            </div>
          </div>
        </div>
      )}

      {/* B. REMOVE */}
      {settings.operation === 'remove' && (
        <div
          data-testid="rb-remove-settings"
          className="rounded bg-[#161b24] border border-[#252d3c] p-2 flex flex-col gap-2"
        >
          <span className="text-slate-200 font-semibold">Remover Blocos</span>

          <label className="flex flex-col gap-0.5">
            <span className="flex items-center justify-between text-[10px] text-slate-400">
              <span>Probabilidade de Remoção</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(settings.remove.removalProbability * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={settings.remove.removalProbability}
              onChange={(e) =>
                patchRemove({ removalProbability: Number(e.target.value) })
              }
              className="w-full accent-rose-500 cursor-pointer"
            />
          </label>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Qtd Mín</span>
              <input
                type="number"
                min={1}
                max={48}
                value={settings.remove.minCount}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(48, Number(e.target.value) || 1));
                  patchRemove({
                    minCount: v,
                    maxCount: Math.max(v, settings.remove.maxCount),
                  });
                }}
                className="w-10 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
            <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
              <span className="text-[10px] text-slate-400">Qtd Máx</span>
              <input
                type="number"
                min={1}
                max={48}
                value={settings.remove.maxCount}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(48, Number(e.target.value) || 1));
                  patchRemove({
                    maxCount: v,
                    minCount: Math.min(v, settings.remove.minCount),
                  });
                }}
                className="w-10 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Preferência de Tamanho</span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'any', label: 'Qualquer' },
                  { id: 'smaller', label: 'Menores' },
                  { id: 'larger', label: 'Maiores' },
                ] as Array<{ id: RandomBrushRemoveSizePreference; label: string }>
              ).map((pref) => (
                <button
                  key={pref.id}
                  type="button"
                  onClick={() => patchRemove({ sizePreference: pref.id })}
                  className={`py-1 rounded text-[10px] border ${
                    settings.remove.sizePreference === pref.id
                      ? 'bg-rose-500/20 text-rose-200 border-rose-500/50'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  {pref.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Profundidade</span>
            <div className="inline-flex rounded border border-[#2a3140] overflow-hidden">
              {(
                [
                  { id: 'surface', label: 'Superfície' },
                  { id: 'volumetric', label: 'Superf. + Interior' },
                ] as Array<{ id: RandomBrushRemoveDepthMode; label: string }>
              ).map((dm) => (
                <button
                  key={dm.id}
                  type="button"
                  onClick={() => patchRemove({ depthMode: dm.id })}
                  className={`px-2 py-0.5 text-[10px] ${
                    settings.remove.depthMode === dm.id
                      ? 'bg-rose-500/20 text-rose-200'
                      : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dm.label}
                </button>
              ))}
            </div>
          </div>

          {settings.remove.depthMode === 'volumetric' && (
            <label className="flex items-center justify-between gap-2 bg-[#11151d] border border-[#262e3e] rounded px-2 py-1">
              <span className="text-[10px] text-slate-400">Profundidade Máx (u)</span>
              <input
                type="number"
                min={1}
                max={12}
                step={0.5}
                value={settings.remove.maxDepth}
                onChange={(e) =>
                  patchRemove({
                    maxDepth: Math.max(0.5, Math.min(12, Number(e.target.value) || 2)),
                  })
                }
                className="w-12 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
              />
            </label>
          )}

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Preservar Materiais</span>
            <div className="flex flex-wrap gap-1">
              {materials.map((mat) => {
                const preserved = settings.remove.preserveMaterials.includes(mat.id);
                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() =>
                      patchRemove({
                        preserveMaterials: toggleInList(
                          settings.remove.preserveMaterials,
                          mat.id,
                        ),
                      })
                    }
                    className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
                      preserved
                        ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/45'
                        : 'bg-[#1a1f29] text-slate-400 border-[#283040] hover:text-slate-200'
                    }`}
                  >
                    {mat.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* C. PAINT */}
      {settings.operation === 'paint' && (
        <div
          data-testid="rb-paint-settings"
          className="rounded bg-[#161b24] border border-[#252d3c] p-2 flex flex-col gap-2"
        >
          <span className="text-slate-200 font-semibold">Pintar Aleatoriamente</span>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Alvo da Pintura</span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'cell', label: 'Células' },
                  { id: 'face', label: 'Faces' },
                  { id: 'block', label: 'Blocos' },
                ] as Array<{ id: RandomBrushPaintTargetScope; label: string }>
              ).map((scope) => (
                <button
                  key={scope.id}
                  type="button"
                  data-testid={`rb-paint-scope-${scope.id}`}
                  onClick={() => patchPaint({ targetScope: scope.id })}
                  className={`py-1 rounded text-[10px] font-medium border ${
                    settings.paint.targetScope === scope.id
                      ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  {scope.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Fonte de Cores</span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'base_variation', label: 'Variação' },
                  { id: 'palette', label: 'Paleta' },
                  { id: 'favorites', label: 'Favoritas' },
                  { id: 'custom_list', label: 'Lista' },
                  { id: 'material_set', label: 'Materiais' },
                ] as Array<{ id: RandomBrushPaintColorSource; label: string }>
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => patchPaint({ colorSource: src.id })}
                  className={`py-1 px-1 rounded text-[10px] border truncate ${
                    settings.paint.colorSource === src.id
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'bg-[#1a1f29] text-slate-300 border-[#283040] hover:bg-[#222836]'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>

          {settings.paint.colorSource === 'base_variation' && (
            <div className="rounded bg-[#11151d] border border-[#242c3b] p-1.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-300 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>Cor Base</span>
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    value={normalizeHexColor(settings.paint.baseColor || activeColor)}
                    onChange={(e) => patchPaint({ baseColor: e.target.value })}
                    className="w-6 h-5 rounded border border-[#2d3648] bg-transparent cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => patchPaint({ baseColor: activeColor })}
                    className="px-1.5 py-0.5 rounded bg-[#1a1f29] hover:bg-[#232a38] text-[10px] text-slate-300 border border-[#283040]"
                  >
                    Usar Ativa
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {variationSwatches.map((hex, i) => (
                  <span
                    key={`${hex}-${i}`}
                    title={hex}
                    className="w-4 h-4 rounded-sm border border-white/20"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center justify-between gap-1 bg-[#161b24] border border-[#252d3c] rounded px-1.5 py-0.5">
                  <span className="text-[10px] text-slate-400">Variações</span>
                  <input
                    type="number"
                    min={2}
                    max={16}
                    value={settings.paint.variationCount}
                    onChange={(e) =>
                      patchPaint({
                        variationCount: Math.max(
                          2,
                          Math.min(16, Number(e.target.value) || 6),
                        ),
                      })
                    }
                    className="w-9 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 bg-[#161b24] border border-[#252d3c] rounded px-1.5 py-0.5">
                  <span className="text-[10px] text-slate-400">Matiz ±°</span>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    step={5}
                    value={settings.paint.hueJitter}
                    onChange={(e) =>
                      patchPaint({
                        hueJitter: Math.max(0, Math.min(180, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-9 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-0.5">
                <span className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Intensidade da Variação</span>
                  <span className="font-mono-tabular text-slate-200">
                    {Math.round(settings.paint.variationIntensity * 100)}%
                  </span>
                </span>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={settings.paint.variationIntensity}
                  onChange={(e) =>
                    patchPaint({ variationIntensity: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center justify-between gap-1 bg-[#161b24] border border-[#252d3c] rounded px-1.5 py-0.5">
                  <span className="text-[10px] text-slate-400">Sat Min</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.paint.satMin}
                    onChange={(e) =>
                      patchPaint({
                        satMin: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-9 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 bg-[#161b24] border border-[#252d3c] rounded px-1.5 py-0.5">
                  <span className="text-[10px] text-slate-400">Sat Máx</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.paint.satMax}
                    onChange={(e) =>
                      patchPaint({
                        satMax: Math.max(0, Math.min(100, Number(e.target.value) || 100)),
                      })
                    }
                    className="w-9 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 bg-[#161b24] border border-[#252d3c] rounded px-1.5 py-0.5">
                  <span className="text-[10px] text-slate-400">Lum Min</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.paint.lightMin}
                    onChange={(e) =>
                      patchPaint({
                        lightMin: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-9 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 bg-[#161b24] border border-[#252d3c] rounded px-1.5 py-0.5">
                  <span className="text-[10px] text-slate-400">Lum Máx</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.paint.lightMax}
                    onChange={(e) =>
                      patchPaint({
                        lightMax: Math.max(0, Math.min(100, Number(e.target.value) || 100)),
                      })
                    }
                    className="w-9 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {settings.paint.colorSource === 'custom_list' && (
            <div className="rounded bg-[#11151d] border border-[#242c3b] p-1.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] text-slate-400">Cores da Lista</span>
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    value={newCustomColor}
                    onChange={(e) => setNewCustomColor(e.target.value)}
                    className="w-5 h-5 rounded border border-[#2d3648] bg-transparent cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchPaint({
                        customColors: [
                          ...settings.paint.customColors,
                          normalizeHexColor(newCustomColor),
                        ],
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/40 text-[10px]"
                  >
                    + Cor
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {settings.paint.customColors.map((hex, i) => (
                  <button
                    key={`${hex}-${i}`}
                    type="button"
                    title={`Remover ${hex}`}
                    onClick={() => {
                      if (settings.paint.customColors.length <= 1) return;
                      patchPaint({
                        customColors: settings.paint.customColors.filter((_, idx) => idx !== i),
                      });
                    }}
                    className="group relative w-5 h-5 rounded border border-white/25"
                    style={{ backgroundColor: hex }}
                  >
                    <span className="hidden group-hover:flex items-center justify-center absolute inset-0 bg-black/60 text-white text-[9px]">
                      ×
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Material Variation */}
          <div className="flex flex-col gap-1 pt-1 border-t border-[#222938]">
            <label className="flex items-center justify-between gap-2 text-[10px] text-slate-300 cursor-pointer">
              <span>Variar material PBR aleatoriamente</span>
              <input
                type="checkbox"
                checked={settings.paint.varyMaterial}
                onChange={(e) => patchPaint({ varyMaterial: e.target.checked })}
                className="accent-amber-500"
              />
            </label>
            {(settings.paint.varyMaterial ||
              settings.paint.colorSource === 'material_set') && (
              <div className="flex flex-wrap gap-1">
                {materials.map((mat) => {
                  const active = settings.paint.allowedMaterials.includes(mat.id);
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() =>
                        patchPaint({
                          allowedMaterials: toggleInList(
                            settings.paint.allowedMaterials,
                            mat.id,
                          ),
                        })
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
                        active
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                          : 'bg-[#1a1f29] text-slate-400 border-[#283040] hover:text-slate-200'
                      }`}
                    >
                      {mat.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== COMBINABLE FILTERS ==================== */}
      <div className="rounded bg-[#161b24] border border-[#252d3c] overflow-hidden">
        <button
          type="button"
          data-testid="rb-filters-toggle"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((v) => !v)}
          className="w-full px-2 py-1.5 flex items-center justify-between text-slate-200 hover:bg-[#1c222e] transition-colors"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <Filter className="w-3 h-3 text-sky-400" />
            <span>Filtros e Restrições</span>
            {activeFiltersCount > 0 && (
              <span className="font-mono-tabular text-[10px] px-1 rounded bg-sky-500/20 text-sky-200">
                {activeFiltersCount}
              </span>
            )}
          </span>
          {showFilters ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {showFilters && (
          <div className="p-2 border-t border-[#222938] flex flex-col gap-1.5">
            <label className="flex items-center justify-between gap-2 text-[10px] text-slate-300 cursor-pointer">
              <span>Apenas blocos selecionados ({selectedBlocksCount})</span>
              <input
                type="checkbox"
                checked={settings.filters.selectedBlocksOnly}
                onChange={(e) =>
                  patchFilters({ selectedBlocksOnly: e.target.checked })
                }
                className="accent-sky-400"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-[10px] text-slate-300 cursor-pointer">
              <span>Apenas faces visíveis (sem oclusão)</span>
              <input
                type="checkbox"
                checked={settings.filters.visibleFacesOnly}
                onChange={(e) =>
                  patchFilters({ visibleFacesOnly: e.target.checked })
                }
                className="accent-sky-400"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-[10px] text-slate-300 cursor-pointer">
              <span>Apenas faces voltadas para cima (+Y)</span>
              <input
                type="checkbox"
                checked={settings.filters.upwardFacesOnly}
                onChange={(e) =>
                  patchFilters({ upwardFacesOnly: e.target.checked })
                }
                className="accent-sky-400"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-[10px] text-slate-300 cursor-pointer">
              <span>Ignorar grupos/camadas bloqueados</span>
              <input
                type="checkbox"
                checked={settings.filters.ignoreLocked}
                onChange={(e) => patchFilters({ ignoreLocked: e.target.checked })}
                className="accent-sky-400"
              />
            </label>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
                <span className="text-[10px] text-slate-400">Dim Mín</span>
                <input
                  type="number"
                  min={1}
                  max={MAX_BLOCK_DIM}
                  placeholder="—"
                  value={settings.filters.minBlockDim ?? ''}
                  onChange={(e) =>
                    patchFilters({
                      minBlockDim: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-10 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                />
              </label>
              <label className="flex items-center justify-between gap-1 bg-[#11151d] border border-[#262e3e] rounded px-1.5 py-0.5">
                <span className="text-[10px] text-slate-400">Dim Máx</span>
                <input
                  type="number"
                  min={1}
                  max={MAX_BLOCK_DIM}
                  placeholder="—"
                  value={settings.filters.maxBlockDim ?? ''}
                  onChange={(e) =>
                    patchFilters({
                      maxBlockDim: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-10 bg-transparent font-mono-tabular text-right text-slate-100 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1 pt-1">
              <span className="text-[10px] text-slate-400">Materiais Permitidos</span>
              <div className="flex flex-wrap gap-1">
                {materials.map((mat) => {
                  const active = settings.filters.allowedMaterials.includes(mat.id);
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() =>
                        patchFilters({
                          allowedMaterials: toggleInList(
                            settings.filters.allowedMaterials,
                            mat.id,
                          ),
                        })
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] border ${
                        active
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                          : 'bg-[#1a1f29] text-slate-400 border-[#283040]'
                      }`}
                    >
                      {mat.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-400">Cores Permitidas</span>
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    value={newFilterColor}
                    onChange={(e) => setNewFilterColor(e.target.value)}
                    className="w-5 h-4 rounded border border-[#2d3648] bg-transparent cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const hex = normalizeHexColor(newFilterColor);
                      if (!settings.filters.allowedColors.includes(hex)) {
                        patchFilters({
                          allowedColors: [...settings.filters.allowedColors, hex],
                        });
                      }
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#1a1f29] text-slate-300 border border-[#283040] text-[10px]"
                  >
                    + Filtrar
                  </button>
                </div>
              </div>
              {settings.filters.allowedColors.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {settings.filters.allowedColors.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={`Remover filtro ${hex}`}
                      onClick={() =>
                        patchFilters({
                          allowedColors: settings.filters.allowedColors.filter(
                            (c) => c !== hex,
                          ),
                        })
                      }
                      className="w-4 h-4 rounded border border-white/25"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}
            </div>

            {groups.length > 0 && (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-[10px] text-slate-400">Ignorar Grupos</span>
                <div className="flex flex-wrap gap-1">
                  {groups.map((grp) => {
                    const ignored = settings.filters.ignoredGroupIds.includes(grp.id);
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() =>
                          patchFilters({
                            ignoredGroupIds: toggleInList(
                              settings.filters.ignoredGroupIds,
                              grp.id,
                            ),
                          })
                        }
                        className={`px-1.5 py-0.5 rounded text-[10px] border ${
                          ignored
                            ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                            : 'bg-[#1a1f29] text-slate-400 border-[#283040]'
                        }`}
                      >
                        {grp.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==================== 3-AXIS SYMMETRY ==================== */}
      <div className="rounded bg-[#161b24] border border-[#252d3c] overflow-hidden">
        <button
          type="button"
          data-testid="rb-symmetry-toggle"
          aria-expanded={showSymmetry}
          onClick={() => setShowSymmetry((v) => !v)}
          className="w-full px-2 py-1.5 flex items-center justify-between text-slate-200 hover:bg-[#1c222e] transition-colors"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <FlipHorizontal2 className="w-3 h-3 text-amber-400" />
            <span>Simetria Multi-Eixos</span>
            {activeSymmetryCount > 0 && (
              <span className="font-mono-tabular text-[10px] px-1 rounded bg-amber-500/20 text-amber-200">
                {[
                  settings.symmetry.mirrorX ? 'X' : null,
                  settings.symmetry.mirrorY ? 'Y' : null,
                  settings.symmetry.mirrorZ ? 'Z' : null,
                ]
                  .filter(Boolean)
                  .join('+')}
              </span>
            )}
          </span>
          {showSymmetry ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {showSymmetry && (
          <div className="p-2 border-t border-[#222938] flex flex-col gap-1.5">
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { key: 'mirrorX', label: 'Eixo X', cls: 'text-red-300' },
                  { key: 'mirrorY', label: 'Eixo Y', cls: 'text-emerald-300' },
                  { key: 'mirrorZ', label: 'Eixo Z', cls: 'text-blue-300' },
                ] as const
              ).map((ax) => {
                const active = settings.symmetry[ax.key];
                return (
                  <button
                    key={ax.key}
                    type="button"
                    data-testid={`rb-sym-${ax.key}`}
                    aria-pressed={active}
                    onClick={() => patchSymmetry({ [ax.key]: !active })}
                    className={`py-1 rounded text-[10px] font-medium border transition-colors ${
                      active
                        ? `bg-amber-500/20 ${ax.cls} border-amber-500/50`
                        : 'bg-[#1a1f29] text-slate-400 border-[#283040] hover:text-slate-200'
                    }`}
                  >
                    {ax.label}
                  </button>
                );
              })}
              <button
                type="button"
                data-testid="rb-sym-xyz"
                onClick={() => {
                  const allOn =
                    settings.symmetry.mirrorX &&
                    settings.symmetry.mirrorY &&
                    settings.symmetry.mirrorZ;
                  patchSymmetry({
                    mirrorX: !allOn,
                    mirrorY: !allOn,
                    mirrorZ: !allOn,
                  });
                }}
                className={`py-1 rounded text-[10px] font-medium border transition-colors ${
                  settings.symmetry.mirrorX &&
                  settings.symmetry.mirrorY &&
                  settings.symmetry.mirrorZ
                    ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                    : 'bg-[#1a1f29] text-slate-400 border-[#283040] hover:text-slate-200'
                }`}
              >
                X+Y+Z
              </button>
            </div>

            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] text-slate-400 shrink-0">Centro</span>
              <div className="grid grid-cols-3 gap-1 flex-1">
                {(['x', 'y', 'z'] as const).map((axis) => (
                  <input
                    key={axis}
                    type="number"
                    step={0.5}
                    value={settings.symmetry.center[axis]}
                    aria-label={`Centro de simetria ${axis.toUpperCase()}`}
                    onChange={(e) =>
                      patchSymmetry({
                        center: {
                          ...settings.symmetry.center,
                          [axis]: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="bg-[#11151d] border border-[#262e3e] rounded px-1 py-0.5 font-mono-tabular text-right text-[10px] text-slate-100 focus:outline-none"
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => patchSymmetry({ center: { x: 0, y: 0, z: 0 } })}
                title="Redefinir centro para (0, 0, 0)"
                className="px-1.5 py-0.5 rounded bg-[#1a1f29] hover:bg-[#232a38] text-[10px] text-slate-300 border border-[#283040]"
              >
                0,0
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
