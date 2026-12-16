import React, { useState } from 'react';
import {
  BoxSelect,
  Combine,
  Copy,
  Eraser,
  FlipHorizontal2,
  Grid2x2,
  Move,
  Paintbrush,
  Pipette,
  Plus,
  PlusSquare,
  Scaling,
  SplitSquareHorizontal,
} from 'lucide-react';
import type { BlockSize, MfsMaterial, ToolId } from '../types/voxel';
import { getMaterialById, PRESET_PALETTE } from '../materials/materials';
import { formatCm, MAX_BLOCK_DIM, type FaceSnapMode } from '../voxel/voxelStore';

interface LeftToolPanelProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  buildSize: BlockSize;
  onBuildSizeChange: (next: Partial<BlockSize>) => void;
  snapMode: FaceSnapMode;
  onSnapModeChange: (mode: FaceSnapMode) => void;
  symmetryX: boolean;
  onToggleSymmetryX: () => void;
  activeColor: string;
  onSelectColor: (hex: string) => void;
  colorHistory: string[];
  materials: MfsMaterial[];
  activeMaterialId: string;
  onSelectMaterial: (id: string) => void;
  onUpdateMaterial: (id: string, patch: Partial<MfsMaterial>) => void;
  onAddCustomMaterial: (name: string) => void;
}

const TOOLS: Array<{
  id: ToolId;
  label: string;
  shortcut: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'build',
    label: 'Construir',
    shortcut: 'B',
    description: 'Adicionar bloco com dimensões L×A×P na grade ou face',
    icon: PlusSquare,
  },
  {
    id: 'erase',
    label: 'Apagar',
    shortcut: 'Q',
    description: 'Remover bloco clicado',
    icon: Eraser,
  },
  {
    id: 'select',
    label: 'Selecionar',
    shortcut: 'S',
    description: 'Selecionar e manipular 3D (W/E/R · Shift+Clique ou Caixa para múltiplos)',
    icon: BoxSelect,
  },
  {
    id: 'paint',
    label: 'Pintar',
    shortcut: 'P',
    description: 'Aplicar cor e material ativos ao bloco',
    icon: Paintbrush,
  },
  {
    id: 'eyedropper',
    label: 'Conta-gotas',
    shortcut: 'I',
    description: 'Capturar cor e material de um bloco existente',
    icon: Pipette,
  },
  {
    id: 'move',
    label: 'Mover',
    shortcut: 'G',
    description: 'Mover bloco/seleção 1u na direção da face (Shift: oposta)',
    icon: Move,
  },
  {
    id: 'resize',
    label: 'Redimens.',
    shortcut: 'T',
    description: 'Expandir face +1u (Shift+Clique: encolher -1u)',
    icon: Scaling,
  },
  {
    id: 'subdivide',
    label: 'Subdividir',
    shortcut: 'V',
    description: 'Dividir bloco grande em sub-blocos menores',
    icon: Grid2x2,
  },
  {
    id: 'merge',
    label: 'Unir',
    shortcut: 'U',
    description: 'Unir blocos adjacentes compatíveis em um volume único',
    icon: Combine,
  },
  {
    id: 'duplicate',
    label: 'Duplicar',
    shortcut: 'D',
    description: 'Duplicar bloco ou seleção atual',
    icon: Copy,
  },
  {
    id: 'mirror',
    label: 'Espelhar',
    shortcut: 'X',
    description: 'Espelhar bloco ou seleção no eixo X',
    icon: SplitSquareHorizontal,
  },
];

const SIZE_PRESETS: Array<{ label: string; size: BlockSize }> = [
  { label: '1×1×1', size: { w: 1, h: 1, d: 1 } },
  { label: '2×2×2', size: { w: 2, h: 2, d: 2 } },
  { label: '1×2×4', size: { w: 1, h: 2, d: 4 } },
  { label: '2×4×8', size: { w: 2, h: 4, d: 8 } },
  { label: '4×4×4', size: { w: 4, h: 4, d: 4 } },
];

export const LeftToolPanel: React.FC<LeftToolPanelProps> = ({
  activeTool,
  onSelectTool,
  buildSize,
  onBuildSizeChange,
  snapMode,
  onSnapModeChange,
  symmetryX,
  onToggleSymmetryX,
  activeColor,
  onSelectColor,
  colorHistory,
  materials,
  activeMaterialId,
  onSelectMaterial,
  onUpdateMaterial,
  onAddCustomMaterial,
}) => {
  const [newMatName, setNewMatName] = useState('');
  const [showNewMatForm, setShowNewMatForm] = useState(false);

  const activeMaterial = getMaterialById(materials, activeMaterialId);

  return (
    <aside
      aria-label="Ferramentas, dimensões e materiais"
      className="w-[272px] shrink-0 bg-[#14171f] border-r border-[#252b38] flex flex-col overflow-y-auto select-none"
    >
      {/* 11 Modeling Tools */}
      <section className="p-2.5 border-b border-[#252b38]">
        <h2 className="text-[11px] font-semibold text-slate-400 mb-2">
          Ferramentas de Modelagem
        </h2>
        <div className="grid grid-cols-2 gap-1">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                data-testid={`tool-btn-${tool.id}`}
                onClick={() => onSelectTool(tool.id)}
                aria-pressed={isActive}
                title={`${tool.label} (${tool.shortcut}) — ${tool.description}`}
                className={`flex items-center justify-between gap-1 px-1.5 py-1.5 rounded text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  isActive
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                    : 'text-slate-300 hover:bg-[#1d222e] border border-[#222836]'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tool.label}</span>
                </span>
                <kbd className="font-mono-tabular text-[10px] text-slate-400 bg-[#0e1015] border border-[#272d3b] rounded px-1 shrink-0">
                  {tool.shortcut}
                </kbd>
              </button>
            );
          })}
        </div>
      </section>

      {/* Variable Block Dimensions + Snap Mode */}
      <section className="p-2.5 border-b border-[#252b38] flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold text-slate-400">
            Dimensão do Bloco
          </h2>
          <span className="font-mono-tabular text-[10px] text-slate-400">
            1 u = 0,8 cm
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { key: 'w', label: 'L (X)', colorClass: 'text-red-400' },
              { key: 'h', label: 'A (Y)', colorClass: 'text-emerald-400' },
              { key: 'd', label: 'P (Z)', colorClass: 'text-blue-400' },
            ] as const
          ).map((axis) => (
            <label
              key={axis.key}
              className="flex flex-col bg-[#1a1f29] border border-[#283040] rounded px-1.5 py-1"
            >
              <span className={`text-[10px] font-semibold ${axis.colorClass}`}>
                {axis.label}
              </span>
              <input
                type="number"
                min={1}
                max={MAX_BLOCK_DIM}
                step={1}
                value={buildSize[axis.key]}
                data-testid={`build-size-${axis.key}`}
                aria-label={`Dimensão de construção ${axis.label}`}
                onChange={(e) =>
                  onBuildSizeChange({ [axis.key]: Number(e.target.value) || 1 })
                }
                className="w-full bg-transparent text-xs font-mono-tabular text-slate-100 focus:outline-none mt-0.5"
              />
            </label>
          ))}
        </div>

        <div className="text-[11px] font-mono-tabular text-slate-400 flex items-center justify-between">
          <span>Físico:</span>
          <span className="text-slate-300">
            {formatCm(buildSize.w)} × {formatCm(buildSize.h)} × {formatCm(buildSize.d)}
          </span>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-1">
          {SIZE_PRESETS.map((preset) => {
            const active =
              buildSize.w === preset.size.w &&
              buildSize.h === preset.size.h &&
              buildSize.d === preset.size.d;
            return (
              <button
                key={preset.label}
                type="button"
                data-testid={`size-preset-${preset.label}`}
                onClick={() => onBuildSizeChange(preset.size)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono-tabular border transition-colors ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-[#1a1f29] text-slate-300 hover:bg-[#232a38] border-[#283040]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Face Snap Alignment */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#222836]">
          <span className="text-[11px] text-slate-400">Encaixe na Face</span>
          <div className="inline-flex rounded border border-[#2a3140] overflow-hidden">
            <button
              type="button"
              onClick={() => onSnapModeChange('cursor')}
              className={`px-2 py-0.5 text-[11px] transition-colors ${
                snapMode === 'cursor'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
              }`}
            >
              Cursor
            </button>
            <button
              type="button"
              onClick={() => onSnapModeChange('center')}
              className={`px-2 py-0.5 text-[11px] transition-colors ${
                snapMode === 'center'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-[#1a1f29] text-slate-400 hover:text-slate-200'
              }`}
            >
              Centro
            </button>
          </div>
        </div>
      </section>

      {/* Symmetry Section */}
      <section className="p-2.5 border-b border-[#252b38]">
        <button
          type="button"
          data-testid="btn-symmetry-x"
          onClick={onToggleSymmetryX}
          aria-pressed={symmetryX}
          title="Alternar espelhamento automático no eixo X (M)"
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-500 ${
            symmetryX
              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
              : 'bg-[#1b202b] text-slate-300 hover:bg-[#232937] border border-[#2a3140]'
          }`}
        >
          <span className="flex items-center gap-2">
            <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
            <span>Simetria Eixo X (M)</span>
          </span>
          <span className="font-mono-tabular text-[11px]">
            {symmetryX ? 'Ativa' : 'Inativa'}
          </span>
        </button>
      </section>

      {/* PBR Materials Section */}
      <section className="p-2.5 border-b border-[#252b38] flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold text-slate-400">Material PBR</h2>
          <button
            type="button"
            onClick={() => setShowNewMatForm((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300"
          >
            <Plus className="w-3 h-3" />
            <span>Novo</span>
          </button>
        </div>

        {showNewMatForm && (
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={newMatName}
              onChange={(e) => setNewMatName(e.target.value)}
              placeholder="Nome do material"
              className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                onAddCustomMaterial(newMatName || `Material ${materials.length + 1}`);
                setNewMatName('');
                setShowNewMatForm(false);
              }}
              className="px-2 py-1 rounded text-xs font-semibold bg-amber-500 text-[#11141a] hover:bg-amber-400"
            >
              Criar
            </button>
          </div>
        )}

        <label htmlFor="active-material-select" className="sr-only">
          Material ativo
        </label>
        <select
          id="active-material-select"
          data-testid="active-material-select"
          value={activeMaterial.id}
          onChange={(e) => onSelectMaterial(e.target.value)}
          className="bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1.5 text-xs text-slate-100"
        >
          {materials.map((mat) => (
            <option key={mat.id} value={mat.id}>
              {mat.name}
            </option>
          ))}
        </select>

        {/* Compact PBR Properties */}
        <div className="flex flex-col gap-1.5 text-[11px]">
          <label className="flex items-center justify-between gap-2 text-slate-300">
            <span className="w-[68px] shrink-0 text-slate-400">Rugosidade</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={activeMaterial.roughness}
              onChange={(e) =>
                onUpdateMaterial(activeMaterial.id, {
                  roughness: Number(e.target.value),
                })
              }
              className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
            />
            <span className="font-mono-tabular w-9 shrink-0 text-right">
              {activeMaterial.roughness.toFixed(2)}
            </span>
          </label>

          <label className="flex items-center justify-between gap-2 text-slate-300">
            <span className="w-[68px] shrink-0 text-slate-400">Metalic.</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={activeMaterial.metalness}
              onChange={(e) =>
                onUpdateMaterial(activeMaterial.id, {
                  metalness: Number(e.target.value),
                })
              }
              className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
            />
            <span className="font-mono-tabular w-9 shrink-0 text-right">
              {activeMaterial.metalness.toFixed(2)}
            </span>
          </label>

          <label className="flex items-center justify-between gap-2 text-slate-300">
            <span className="w-[68px] shrink-0 text-slate-400">Opacidade</span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={activeMaterial.opacity}
              onChange={(e) =>
                onUpdateMaterial(activeMaterial.id, {
                  opacity: Number(e.target.value),
                })
              }
              className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
            />
            <span className="font-mono-tabular w-9 shrink-0 text-right">
              {Math.round(activeMaterial.opacity * 100)}%
            </span>
          </label>

          <label className="flex items-center justify-between gap-2 text-slate-300">
            <span className="w-[68px] shrink-0 text-slate-400">Emissão</span>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={activeMaterial.emissiveIntensity}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateMaterial(activeMaterial.id, {
                  emissiveIntensity: val,
                  emissive:
                    val > 0 && activeMaterial.emissive === '#000000'
                      ? activeColor
                      : activeMaterial.emissive,
                });
              }}
              className="flex-1 min-w-0 accent-amber-500 cursor-pointer"
            />
            <span className="font-mono-tabular w-9 shrink-0 text-right">
              {activeMaterial.emissiveIntensity.toFixed(2)}
            </span>
          </label>
        </div>
      </section>

      {/* Color Palette Section */}
      <section className="p-2.5 flex-1 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold text-slate-400">Paleta de Cores</h2>
          <span className="font-mono-tabular text-[11px] text-slate-300 uppercase">
            {activeColor}
          </span>
        </div>

        {/* Active Color + Native Custom Picker */}
        <div className="flex items-center gap-2 p-1.5 rounded bg-[#1a1f29] border border-[#283040]">
          <label
            htmlFor="custom-color-picker"
            className="relative w-8 h-8 rounded border border-white/15 cursor-pointer shrink-0 overflow-hidden"
            style={{ backgroundColor: activeColor }}
            title="Selecionar cor personalizada"
          >
            <input
              id="custom-color-picker"
              type="color"
              value={activeColor}
              onChange={(e) => onSelectColor(e.target.value)}
              aria-label="Seletor de cor personalizado"
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
          <div className="min-w-0 flex-1">
            <label htmlFor="custom-color-hex" className="sr-only">
              Código hexadecimal da cor ativa
            </label>
            <input
              id="custom-color-hex"
              type="text"
              value={activeColor.toUpperCase()}
              onChange={(e) => {
                const v = e.target.value.trim();
                if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                  onSelectColor(v);
                }
              }}
              aria-label="Código hexadecimal da cor"
              className="w-full bg-[#11141a] border border-[#2a3140] rounded px-1.5 py-1 text-xs font-mono-tabular text-slate-200 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Preset Swatches */}
        <div className="grid grid-cols-6 gap-1">
          {PRESET_PALETTE.map((swatch) => {
            const selected = activeColor.toLowerCase() === swatch.hex.toLowerCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => onSelectColor(swatch.hex)}
                aria-label={`Cor ${swatch.label} (${swatch.hex})`}
                title={`${swatch.label} (${swatch.hex.toUpperCase()})`}
                style={{ backgroundColor: swatch.hex }}
                className={`h-6 rounded border transition-transform focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  selected
                    ? 'border-white ring-2 ring-amber-400 scale-105'
                    : 'border-white/15 hover:scale-105'
                }`}
              />
            );
          })}
        </div>

        {/* Color History */}
        <div>
          <div className="text-[11px] text-slate-400 mb-1">Histórico Recente</div>
          <div className="grid grid-cols-6 gap-1">
            {colorHistory.map((hex) => {
              const selected = activeColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onSelectColor(hex)}
                  aria-label={`Usar cor recente ${hex}`}
                  title={hex.toUpperCase()}
                  style={{ backgroundColor: hex }}
                  className={`h-5 rounded border transition-transform focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    selected
                      ? 'border-white ring-1 ring-amber-400'
                      : 'border-white/15 hover:scale-105'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </section>
    </aside>
  );
};
