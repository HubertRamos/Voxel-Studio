import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Pencil,
  Pipette,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { ToolId } from '../types/voxel';
import {
  COLOR_FAMILIES,
  formatHslString,
  formatRgbString,
  getContrastTextColor,
  hexToHsl,
  hexToHsv,
  hexToRgb,
  hslToHex,
  hsvToHex,
  isColorInFavoriteSet,
  parseHexInput,
  parseHslString,
  parseRgbString,
  rgbToHex,
  type ColorFamilyId,
  type ColorStudioState,
} from '../materials/colorSystem';

type ColorStudioTab = 'families' | 'picker' | 'quick' | 'palettes';
type ColorCodeFormat = 'hex' | 'rgb' | 'hsl';

export interface ColorStudioSectionProps {
  activeColor: string;
  activeTool: ToolId;
  colorStudio: ColorStudioState;
  onSelectColor: (hex: string, options?: { fromSwatch?: boolean }) => void;
  onSelectTool: (tool: ToolId) => void;
  onToggleFavoriteColor: (hex: string, setId?: string) => void;
  onSetActiveFavoriteSet: (setId: string) => void;
  onCreateFavoriteSet: (name: string) => void;
  onRenameFavoriteSet: (setId: string, name: string) => void;
  onDeleteFavoriteSet: (setId: string) => void;
  onClearRecentColors: () => void;
  onSetActivePalette: (paletteId: string) => void;
  onCreatePalette: (name: string, initialColors?: string[]) => void;
  onRenamePalette: (paletteId: string, name: string) => void;
  onDuplicatePalette: (paletteId: string) => void;
  onDeletePalette: (paletteId: string) => void;
  onAddColorToPalette: (paletteId: string, hex: string) => void;
  onUpdateColorInPalette: (paletteId: string, index: number, hex: string) => void;
  onRemoveColorFromPalette: (paletteId: string, index: number) => void;
}

export const ColorStudioSection: React.FC<ColorStudioSectionProps> = ({
  activeColor,
  activeTool,
  colorStudio,
  onSelectColor,
  onSelectTool,
  onToggleFavoriteColor,
  onSetActiveFavoriteSet,
  onCreateFavoriteSet,
  onRenameFavoriteSet,
  onDeleteFavoriteSet,
  onClearRecentColors,
  onSetActivePalette,
  onCreatePalette,
  onRenamePalette,
  onDuplicatePalette,
  onDeletePalette,
  onAddColorToPalette,
  onUpdateColorInPalette,
  onRemoveColorFromPalette,
}) => {
  const [activeTab, setActiveTab] = useState<ColorStudioTab>('families');
  const [selectedFamily, setSelectedFamily] = useState<ColorFamilyId | 'all'>('vermelhos');
  const [codeFormat, setCodeFormat] = useState<ColorCodeFormat>('hex');
  const [copiedHex, setCopiedHex] = useState(false);

  // Preserve hue when dragging into achromatic tones (white/gray/black)
  const [hsv, setHsv] = useState(() => hexToHsv(activeColor));
  const [hexDraft, setHexDraft] = useState(activeColor.toUpperCase());
  const [codeDraft, setCodeDraft] = useState('');
  const svBoxRef = useRef<HTMLDivElement | null>(null);
  const draggingSvRef = useRef(false);

  // Favorite Set inline form state
  const [favFormMode, setFavFormMode] = useState<'none' | 'create' | 'rename'>('none');
  const [favNameInput, setFavNameInput] = useState('');

  // User Palette inline form state
  const [palFormMode, setPalFormMode] = useState<'none' | 'create' | 'rename'>('none');
  const [palNameInput, setPalNameInput] = useState('');
  const [editingSwatchIdx, setEditingSwatchIdx] = useState<number | null>(null);

  const rgb = useMemo(() => hexToRgb(activeColor), [activeColor]);
  const hsl = useMemo(() => hexToHsl(activeColor), [activeColor]);

  useEffect(() => {
    const nextHsv = hexToHsv(activeColor);
    setHsv((prev) => ({
      h: nextHsv.s === 0 || nextHsv.v === 0 ? prev.h : nextHsv.h,
      s: nextHsv.s,
      v: nextHsv.v,
    }));
    setHexDraft(activeColor.toUpperCase());
    setCodeDraft(
      codeFormat === 'rgb'
        ? formatRgbString(hexToRgb(activeColor))
        : formatHslString(hexToHsl(activeColor)),
    );
  }, [activeColor, codeFormat]);

  const activeFavoriteSet = useMemo(
    () =>
      colorStudio.favoriteSets.find((s) => s.id === colorStudio.activeFavoriteSetId) ??
      colorStudio.favoriteSets[0],
    [colorStudio.activeFavoriteSetId, colorStudio.favoriteSets],
  );

  const activePalette = useMemo(
    () =>
      colorStudio.palettes.find((p) => p.id === colorStudio.activePaletteId) ??
      colorStudio.palettes[0],
    [colorStudio.activePaletteId, colorStudio.palettes],
  );

  const isCurrentFavorite = isColorInFavoriteSet(
    colorStudio,
    activeColor,
    activeFavoriteSet?.id,
  );

  useEffect(() => {
    setEditingSwatchIdx(null);
  }, [activePalette?.id]);

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const box = svBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const yRatio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const nextS = Math.round(xRatio * 100);
    const nextV = Math.round((1 - yRatio) * 100);
    const next = { h: hsv.h, s: nextS, v: nextV };
    setHsv(next);
    onSelectColor(hsvToHex(next));
  };

  const handleCopyHex = () => {
    const upper = activeColor.toUpperCase();
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(upper).catch(() => {});
    }
    setCopiedHex(true);
    window.setTimeout(() => setCopiedHex(false), 1200);
  };

  const handleSwatchPick = (hex: string) => {
    onSelectColor(hex, { fromSwatch: true });
  };

  const activeFamilyDef =
    selectedFamily === 'all'
      ? null
      : COLOR_FAMILIES.find((f) => f.id === selectedFamily) ?? COLOR_FAMILIES[0];

  const pureHueHex = hsvToHex({ h: hsv.h, s: 100, v: 100 });
  const contrastOnActive = getContrastTextColor(activeColor);

  return (
    <section
      data-testid="color-studio-section"
      className="p-2.5 flex-1 flex flex-col gap-2"
    >
      {/* Always-Visible Active Color Header */}
      <div className="flex items-center justify-between gap-2 p-1.5 rounded bg-[#181d27] border border-[#283040]">
        <div className="flex items-center gap-2 min-w-0">
          <div
            data-testid="active-color-preview"
            className="w-8 h-8 rounded border border-white/20 shrink-0 flex items-center justify-center"
            style={{ backgroundColor: activeColor }}
            title={`Cor ativa: ${activeColor.toUpperCase()} · ${formatRgbString(rgb)} · ${formatHslString(hsl)}`}
          >
            {activeTool === 'eyedropper' && (
              <Pipette
                className="w-3.5 h-3.5"
                style={{ color: contrastOnActive }}
              />
            )}
          </div>
          <div className="min-w-0 flex flex-col">
            <span
              data-testid="active-color-hex-readout"
              className="font-mono-tabular text-xs font-semibold text-slate-100 leading-tight"
            >
              {activeColor.toUpperCase()}
            </span>
            <span className="font-mono-tabular text-[10px] text-slate-400 truncate">
              {rgb.r},{rgb.g},{rgb.b} · {hsl.h}° {hsl.s}% {hsl.l}%
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="color-eyedropper-btn"
            aria-pressed={activeTool === 'eyedropper'}
            onClick={() =>
              onSelectTool(activeTool === 'eyedropper' ? 'paint' : 'eyedropper')
            }
            title="Conta-gotas (I) — Clique em uma célula, face ou amostra de paleta para capturar a cor"
            className={`p-1.5 rounded border transition-colors ${
              activeTool === 'eyedropper'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                : 'bg-[#12161f] text-slate-300 border-[#283040] hover:bg-[#1e2432]'
            }`}
          >
            <Pipette className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="btn-toggle-favorite-color"
            aria-pressed={isCurrentFavorite}
            onClick={() => onToggleFavoriteColor(activeColor, activeFavoriteSet?.id)}
            title={
              isCurrentFavorite
                ? `Remover dos favoritos (${activeFavoriteSet?.name ?? 'Geral'})`
                : `Favoritar cor em "${activeFavoriteSet?.name ?? 'Geral'}"`
            }
            className={`p-1.5 rounded border transition-colors ${
              isCurrentFavorite
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                : 'bg-[#12161f] text-slate-300 border-[#283040] hover:bg-[#1e2432]'
            }`}
          >
            <Star
              className="w-3.5 h-3.5"
              fill={isCurrentFavorite ? 'currentColor' : 'none'}
            />
          </button>
          <button
            type="button"
            data-testid="btn-copy-hex"
            onClick={handleCopyHex}
            title="Copiar código HEX"
            className="p-1.5 rounded border bg-[#12161f] text-slate-300 border-[#283040] hover:bg-[#1e2432] transition-colors"
          >
            {copiedHex ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Compact 4-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Seções do sistema de cores"
        className="grid grid-cols-4 rounded border border-[#2a3140] overflow-hidden text-[10px]"
      >
        {(
          [
            { id: 'families', label: 'Paleta' },
            { id: 'picker', label: 'Seletor' },
            { id: 'quick', label: 'Favoritos' },
            { id: 'palettes', label: 'Minhas' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`color-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`py-1 font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'bg-[#171c26] text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Wide 13-Family Color Library */}
      {activeTab === 'families' && (
        <div data-testid="color-panel-families" className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <label htmlFor="color-family-select" className="sr-only">
              Família de cores
            </label>
            <select
              id="color-family-select"
              data-testid="color-family-select"
              value={selectedFamily}
              onChange={(e) =>
                setSelectedFamily(e.target.value as ColorFamilyId | 'all')
              }
              className="flex-1 min-w-0 bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-xs text-slate-100"
            >
              <option value="all">Todas as Famílias (13)</option>
              {COLOR_FAMILIES.map((fam) => (
                <option key={fam.id} value={fam.id}>
                  {fam.name} ({fam.swatches.length})
                </option>
              ))}
            </select>
          </div>

          {/* Quick Family Color Strip */}
          <div className="grid grid-cols-7 gap-1" aria-label="Atalho de famílias">
            {COLOR_FAMILIES.map((fam) => {
              const isSelected = selectedFamily === fam.id;
              return (
                <button
                  key={fam.id}
                  type="button"
                  data-testid={`family-dot-${fam.id}`}
                  onClick={() => setSelectedFamily(fam.id)}
                  title={fam.name}
                  aria-label={`Família ${fam.name}`}
                  style={{ backgroundColor: fam.previewHex }}
                  className={`h-4 rounded-xs border transition-transform ${
                    isSelected
                      ? 'border-white ring-1 ring-amber-400 scale-105'
                      : 'border-white/20 opacity-85 hover:opacity-100 hover:scale-105'
                  }`}
                />
              );
            })}
            <button
              type="button"
              data-testid="family-dot-all"
              onClick={() => setSelectedFamily('all')}
              title="Ver todas as 13 famílias"
              className={`h-4 rounded-xs border text-[9px] font-medium flex items-center justify-center ${
                selectedFamily === 'all'
                  ? 'bg-amber-500/25 text-amber-200 border-amber-400'
                  : 'bg-[#1a1f29] text-slate-300 border-[#2b3446] hover:bg-[#242c3c]'
              }`}
            >
              13
            </button>
          </div>

          {/* Swatches for Selected Family or All Families */}
          {activeFamilyDef ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>{activeFamilyDef.name}</span>
                <span>Claro → Escuro</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {activeFamilyDef.swatches.map((swatch) => {
                  const isSelected =
                    activeColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      data-testid={`swatch-${swatch.hex.slice(1)}`}
                      onClick={() => handleSwatchPick(swatch.hex)}
                      aria-label={`${swatch.label} (${swatch.hex})`}
                      title={`${swatch.label} (${swatch.hex.toUpperCase()})`}
                      style={{ backgroundColor: swatch.hex }}
                      className={`h-7 rounded border transition-transform focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        isSelected
                          ? 'border-white ring-2 ring-amber-400 scale-105 z-10'
                          : 'border-white/15 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-0.5">
              {COLOR_FAMILIES.map((fam) => (
                <div key={fam.id} className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">{fam.name}</span>
                  <div className="grid grid-cols-5 gap-1">
                    {fam.swatches.map((swatch) => {
                      const isSelected =
                        activeColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={`${fam.id}-${swatch.hex}`}
                          type="button"
                          onClick={() => handleSwatchPick(swatch.hex)}
                          aria-label={`${swatch.label} (${swatch.hex})`}
                          title={`${swatch.label} (${swatch.hex.toUpperCase()})`}
                          style={{ backgroundColor: swatch.hex }}
                          className={`h-5 rounded-xs border transition-transform ${
                            isSelected
                              ? 'border-white ring-1 ring-amber-400 scale-105'
                              : 'border-white/15 hover:scale-105'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Custom Visual Color Picker + HEX / RGB / HSL */}
      {activeTab === 'picker' && (
        <div data-testid="color-panel-picker" className="flex flex-col gap-2">
          {/* Interactive 2D Saturation / Brightness Field */}
          <div
            ref={svBoxRef}
            data-testid="color-sv-field"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              draggingSvRef.current = true;
              updateSvFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingSvRef.current) return;
              updateSvFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              draggingSvRef.current = false;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            style={{
              backgroundColor: pureHueHex,
              backgroundImage:
                'linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #ffffff, rgba(255,255,255,0))',
            }}
            className="relative h-28 w-full rounded border border-white/20 cursor-crosshair touch-none select-none overflow-hidden"
          >
            <div
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: activeColor,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.85)]"
            />
          </div>

          {/* Hue, Saturation & Lightness Precision Sliders */}
          <div className="flex flex-col gap-1.5 text-[10px]">
            <label className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-slate-400">
                <span>Matiz (H)</span>
                <span className="font-mono-tabular text-slate-200">{hsv.h}°</span>
              </div>
              <input
                type="range"
                data-testid="slider-hue"
                aria-label="Matiz"
                min={0}
                max={359}
                step={1}
                value={hsv.h}
                onChange={(e) => {
                  const nextH = Number(e.target.value);
                  const next = { h: nextH, s: hsv.s, v: hsv.v };
                  setHsv(next);
                  onSelectColor(hsvToHex(next));
                }}
                style={{
                  background:
                    'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                }}
                className="w-full h-2.5 rounded appearance-none cursor-pointer border border-white/15 accent-white"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-slate-400">
                <span>Saturação (S)</span>
                <span className="font-mono-tabular text-slate-200">{hsl.s}%</span>
              </div>
              <input
                type="range"
                data-testid="slider-saturation"
                aria-label="Saturação"
                min={0}
                max={100}
                step={1}
                value={hsl.s}
                onChange={(e) => {
                  const nextS = Number(e.target.value);
                  onSelectColor(hslToHex({ h: hsv.h, s: nextS, l: hsl.l }));
                }}
                style={{
                  background: `linear-gradient(to right, ${hslToHex({
                    h: hsv.h,
                    s: 0,
                    l: hsl.l,
                  })}, ${hslToHex({ h: hsv.h, s: 100, l: hsl.l })})`,
                }}
                className="w-full h-2 rounded appearance-none cursor-pointer border border-white/15 accent-white"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-slate-400">
                <span>Luminosidade (L)</span>
                <span className="font-mono-tabular text-slate-200">{hsl.l}%</span>
              </div>
              <input
                type="range"
                data-testid="slider-lightness"
                aria-label="Luminosidade"
                min={0}
                max={100}
                step={1}
                value={hsl.l}
                onChange={(e) => {
                  const nextL = Number(e.target.value);
                  onSelectColor(hslToHex({ h: hsv.h, s: hsl.s, l: nextL }));
                }}
                style={{
                  background: `linear-gradient(to right, #000000, ${hslToHex({
                    h: hsv.h,
                    s: Math.max(hsl.s, 10),
                    l: 50,
                  })}, #ffffff)`,
                }}
                className="w-full h-2 rounded appearance-none cursor-pointer border border-white/15 accent-white"
              />
            </label>
          </div>

          {/* Format Switcher: HEX / RGB / HSL */}
          <div className="flex flex-col gap-1.5 pt-1 border-t border-[#222836]">
            <div className="grid grid-cols-3 rounded border border-[#2a3140] overflow-hidden text-[10px]">
              {(
                [
                  { id: 'hex', label: 'HEX' },
                  { id: 'rgb', label: 'RGB' },
                  { id: 'hsl', label: 'HSL' },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  data-testid={`format-tab-${fmt.id}`}
                  onClick={() => setCodeFormat(fmt.id)}
                  className={`py-0.5 font-mono-tabular font-medium transition-colors ${
                    codeFormat === fmt.id
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'bg-[#171c26] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            {codeFormat === 'hex' && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="custom-color-hex" className="text-[10px] text-slate-400">
                  HEX
                </label>
                <input
                  id="custom-color-hex"
                  data-testid="input-color-hex"
                  type="text"
                  value={hexDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHexDraft(val);
                    const parsed = parseHexInput(val);
                    if (parsed) onSelectColor(parsed);
                  }}
                  onBlur={() => setHexDraft(activeColor.toUpperCase())}
                  placeholder="#F59E0B"
                  className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-xs font-mono-tabular text-slate-100 uppercase"
                />
              </div>
            )}

            {codeFormat === 'rgb' && (
              <div className="flex flex-col gap-1">
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  {(
                    [
                      { key: 'r', label: 'R', value: rgb.r },
                      { key: 'g', label: 'G', value: rgb.g },
                      { key: 'b', label: 'B', value: rgb.b },
                    ] as const
                  ).map((ch) => (
                    <label
                      key={ch.key}
                      className="flex flex-col bg-[#11141a] border border-[#252c3b] rounded px-1.5 py-0.5"
                    >
                      <span className="text-slate-400">{ch.label}</span>
                      <input
                        type="number"
                        data-testid={`input-rgb-${ch.key}`}
                        min={0}
                        max={255}
                        step={1}
                        value={ch.value}
                        onChange={(e) => {
                          const num = Math.max(
                            0,
                            Math.min(255, Math.round(Number(e.target.value) || 0)),
                          );
                          onSelectColor(rgbToHex({ ...rgb, [ch.key]: num }));
                        }}
                        className="w-full bg-transparent font-mono-tabular text-xs text-slate-100 focus:outline-none"
                      />
                    </label>
                  ))}
                </div>
                <input
                  type="text"
                  data-testid="input-rgb-string"
                  aria-label="Código RGB completo"
                  value={codeDraft}
                  onChange={(e) => {
                    setCodeDraft(e.target.value);
                    const parsed = parseRgbString(e.target.value);
                    if (parsed) onSelectColor(rgbToHex(parsed));
                  }}
                  onBlur={() => setCodeDraft(formatRgbString(rgb))}
                  placeholder="rgb(245, 158, 11)"
                  className="w-full bg-[#11141a] border border-[#2a3140] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-[11px] font-mono-tabular text-slate-200"
                />
              </div>
            )}

            {codeFormat === 'hsl' && (
              <div className="flex flex-col gap-1">
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  {(
                    [
                      { key: 'h', label: 'H°', value: hsl.h, max: 360 },
                      { key: 's', label: 'S%', value: hsl.s, max: 100 },
                      { key: 'l', label: 'L%', value: hsl.l, max: 100 },
                    ] as const
                  ).map((ch) => (
                    <label
                      key={ch.key}
                      className="flex flex-col bg-[#11141a] border border-[#252c3b] rounded px-1.5 py-0.5"
                    >
                      <span className="text-slate-400">{ch.label}</span>
                      <input
                        type="number"
                        data-testid={`input-hsl-${ch.key}`}
                        min={0}
                        max={ch.max}
                        step={1}
                        value={ch.value}
                        onChange={(e) => {
                          const num = Math.max(
                            0,
                            Math.min(ch.max, Math.round(Number(e.target.value) || 0)),
                          );
                          onSelectColor(hslToHex({ ...hsl, [ch.key]: num }));
                        }}
                        className="w-full bg-transparent font-mono-tabular text-xs text-slate-100 focus:outline-none"
                      />
                    </label>
                  ))}
                </div>
                <input
                  type="text"
                  data-testid="input-hsl-string"
                  aria-label="Código HSL completo"
                  value={codeDraft}
                  onChange={(e) => {
                    setCodeDraft(e.target.value);
                    const parsed = parseHslString(e.target.value);
                    if (parsed) onSelectColor(hslToHex(parsed));
                  }}
                  onBlur={() => setCodeDraft(formatHslString(hsl))}
                  placeholder="hsl(38, 92%, 50%)"
                  className="w-full bg-[#11141a] border border-[#2a3140] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-[11px] font-mono-tabular text-slate-200"
                />
              </div>
            )}
          </div>

          {/* Quick Save Custom Color to Active Palette */}
          {activePalette && (
            <button
              type="button"
              data-testid="btn-picker-save-to-palette"
              onClick={() => onAddColorToPalette(activePalette.id, activeColor)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] bg-[#1a2230] hover:bg-[#232d40] text-amber-200 border border-amber-500/35 transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span className="truncate">Salvar em &ldquo;{activePalette.name}&rdquo;</span>
            </button>
          )}
        </div>
      )}

      {/* TAB 3: Recent Colors & Organized Favorite Sets */}
      {activeTab === 'quick' && (
        <div data-testid="color-panel-quick" className="flex flex-col gap-2.5">
          {/* Recent Colors */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-slate-300">
                Cores Recentes ({colorStudio.recentColors.length})
              </span>
              {colorStudio.recentColors.length > 0 && (
                <button
                  type="button"
                  data-testid="btn-clear-recent-colors"
                  onClick={onClearRecentColors}
                  className="text-slate-400 hover:text-rose-300"
                >
                  Limpar
                </button>
              )}
            </div>
            {colorStudio.recentColors.length > 0 ? (
              <div className="grid grid-cols-6 gap-1">
                {colorStudio.recentColors.map((hex) => {
                  const isSelected = activeColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => handleSwatchPick(hex)}
                      aria-label={`Cor recente ${hex}`}
                      title={hex.toUpperCase()}
                      style={{ backgroundColor: hex }}
                      className={`h-6 rounded border transition-transform ${
                        isSelected
                          ? 'border-white ring-2 ring-amber-400 scale-105'
                          : 'border-white/15 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 py-1">
                As cores usadas na pintura aparecerão aqui automaticamente.
              </p>
            )}
          </div>

          {/* Favorites Organized in Sets */}
          <div className="pt-2 border-t border-[#222836] flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-amber-300">
                Favoritos por Conjunto
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="btn-new-fav-set"
                  onClick={() => {
                    setFavNameInput('');
                    setFavFormMode(favFormMode === 'create' ? 'none' : 'create');
                  }}
                  title="Novo conjunto de favoritos"
                  className="p-0.5 text-amber-300 hover:text-amber-200"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  data-testid="btn-rename-fav-set"
                  onClick={() => {
                    setFavNameInput(activeFavoriteSet?.name ?? '');
                    setFavFormMode(favFormMode === 'rename' ? 'none' : 'rename');
                  }}
                  title="Renomear conjunto"
                  className="p-0.5 text-slate-400 hover:text-slate-200"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  data-testid="btn-delete-fav-set"
                  disabled={colorStudio.favoriteSets.length <= 1}
                  onClick={() =>
                    activeFavoriteSet && onDeleteFavoriteSet(activeFavoriteSet.id)
                  }
                  title="Excluir conjunto de favoritos"
                  className="p-0.5 text-slate-400 hover:text-rose-400 disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            <select
              aria-label="Conjunto de favoritos"
              data-testid="select-fav-set"
              value={activeFavoriteSet?.id ?? ''}
              onChange={(e) => onSetActiveFavoriteSet(e.target.value)}
              className="bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-xs text-slate-100"
            >
              {colorStudio.favoriteSets.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.name} ({set.colors.length})
                </option>
              ))}
            </select>

            {favFormMode !== 'none' && (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  data-testid="input-fav-set-name"
                  value={favNameInput}
                  onChange={(e) => setFavNameInput(e.target.value)}
                  placeholder="Nome do conjunto"
                  className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-1.5 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="btn-confirm-fav-set"
                  onClick={() => {
                    if (favFormMode === 'create') {
                      onCreateFavoriteSet(favNameInput);
                    } else if (activeFavoriteSet) {
                      onRenameFavoriteSet(activeFavoriteSet.id, favNameInput);
                    }
                    setFavFormMode('none');
                    setFavNameInput('');
                  }}
                  className="px-2 py-1 rounded text-[11px] font-semibold bg-amber-500 text-[#11141a] hover:bg-amber-400"
                >
                  OK
                </button>
              </div>
            )}

            {activeFavoriteSet && activeFavoriteSet.colors.length > 0 ? (
              <div className="grid grid-cols-6 gap-1">
                {activeFavoriteSet.colors.map((hex) => {
                  const isSelected = activeColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <div key={hex} className="relative group">
                      <button
                        type="button"
                        onClick={() => handleSwatchPick(hex)}
                        aria-label={`Favorito ${hex}`}
                        title={`${hex.toUpperCase()} — Clique para selecionar`}
                        style={{ backgroundColor: hex }}
                        className={`w-full h-6 rounded border transition-transform ${
                          isSelected
                            ? 'border-white ring-2 ring-amber-400 scale-105'
                            : 'border-white/15 hover:scale-105'
                        }`}
                      />
                      <button
                        type="button"
                        aria-label={`Remover favorito ${hex}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoriteColor(hex, activeFavoriteSet.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#0e1015] border border-slate-600 text-slate-200 hover:text-rose-400 flex items-center justify-center transition-opacity"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Nenhuma cor neste conjunto. Clique na estrela acima para favoritar a cor ativa.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Custom & Starter User Palettes */}
      {activeTab === 'palettes' && (
        <div data-testid="color-panel-palettes" className="flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <select
              aria-label="Selecionar paleta de cores"
              data-testid="select-user-palette"
              value={activePalette?.id ?? ''}
              onChange={(e) => onSetActivePalette(e.target.value)}
              className="flex-1 min-w-0 bg-[#1a1f29] border border-[#2a3242] focus:border-amber-500 focus:outline-none rounded px-2 py-1 text-xs text-slate-100"
            >
              {colorStudio.palettes.map((pal) => (
                <option key={pal.id} value={pal.id}>
                  {pal.name} ({pal.colors.length})
                </option>
              ))}
            </select>
          </div>

          {/* Palette Management Actions */}
          <div className="grid grid-cols-4 gap-1 text-[10px]">
            <button
              type="button"
              data-testid="btn-new-palette"
              onClick={() => {
                setPalNameInput('');
                setPalFormMode(palFormMode === 'create' ? 'none' : 'create');
              }}
              className="px-1 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 whitespace-nowrap"
            >
              Nova
            </button>
            <button
              type="button"
              data-testid="btn-rename-palette"
              onClick={() => {
                setPalNameInput(activePalette?.name ?? '');
                setPalFormMode(palFormMode === 'rename' ? 'none' : 'rename');
              }}
              className="px-1 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-200 border border-[#283040] whitespace-nowrap"
            >
              Nome
            </button>
            <button
              type="button"
              data-testid="btn-duplicate-palette"
              onClick={() => activePalette && onDuplicatePalette(activePalette.id)}
              className="px-1 py-1 rounded bg-[#1a1f29] hover:bg-[#242b39] text-slate-200 border border-[#283040] whitespace-nowrap"
            >
              Duplicar
            </button>
            <button
              type="button"
              data-testid="btn-delete-palette"
              disabled={colorStudio.palettes.length <= 1}
              onClick={() => activePalette && onDeletePalette(activePalette.id)}
              className="px-1 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/35 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
            >
              Excluir
            </button>
          </div>

          {palFormMode !== 'none' && (
            <div className="flex items-center gap-1">
              <input
                type="text"
                data-testid="input-palette-name"
                value={palNameInput}
                onChange={(e) => setPalNameInput(e.target.value)}
                placeholder="Nome da paleta"
                className="flex-1 min-w-0 bg-[#11141a] border border-[#2a3140] rounded px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                data-testid="btn-confirm-palette-form"
                onClick={() => {
                  if (palFormMode === 'create') {
                    onCreatePalette(palNameInput, [activeColor]);
                  } else if (activePalette) {
                    onRenamePalette(activePalette.id, palNameInput);
                  }
                  setPalFormMode('none');
                  setPalNameInput('');
                }}
                className="px-2 py-1 rounded text-xs font-semibold bg-amber-500 text-[#11141a] hover:bg-amber-400"
              >
                Salvar
              </button>
            </div>
          )}

          {/* Active Palette Swatches */}
          {activePalette && (
            <>
              <div className="grid grid-cols-6 gap-1">
                {activePalette.colors.map((hex, idx) => {
                  const isSelected = activeColor.toLowerCase() === hex.toLowerCase();
                  const isEditing = editingSwatchIdx === idx;
                  return (
                    <button
                      key={`${hex}-${idx}`}
                      type="button"
                      data-testid={`palette-swatch-${idx}`}
                      onClick={() => {
                        handleSwatchPick(hex);
                        setEditingSwatchIdx(isEditing ? null : idx);
                      }}
                      aria-label={`Cor ${hex} da paleta ${activePalette.name}`}
                      title={`${hex.toUpperCase()} — Clique para usar ou editar`}
                      style={{ backgroundColor: hex }}
                      className={`h-6 rounded border transition-transform ${
                        isEditing
                          ? 'border-cyan-300 ring-2 ring-cyan-400 scale-105'
                          : isSelected
                            ? 'border-white ring-2 ring-amber-400 scale-105'
                            : 'border-white/15 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Add Current Color + Edit/Remove Selected Palette Swatch */}
              <div className="flex flex-col gap-1 pt-1 border-t border-[#222836]">
                <button
                  type="button"
                  data-testid="btn-add-color-to-palette"
                  onClick={() => onAddColorToPalette(activePalette.id, activeColor)}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] bg-[#1a2230] hover:bg-[#232d40] text-amber-200 border border-amber-500/35 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Adicionar {activeColor.toUpperCase()}</span>
                </button>

                {editingSwatchIdx !== null &&
                  editingSwatchIdx < activePalette.colors.length && (
                    <div className="grid grid-cols-2 gap-1 text-[10px]">
                      <button
                        type="button"
                        data-testid="btn-replace-palette-swatch"
                        onClick={() => {
                          onUpdateColorInPalette(
                            activePalette.id,
                            editingSwatchIdx,
                            activeColor,
                          );
                          setEditingSwatchIdx(null);
                        }}
                        className="px-1.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40"
                      >
                        Substituir Cor
                      </button>
                      <button
                        type="button"
                        data-testid="btn-remove-palette-swatch"
                        onClick={() => {
                          onRemoveColorFromPalette(activePalette.id, editingSwatchIdx);
                          setEditingSwatchIdx(null);
                        }}
                        className="px-1.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/35"
                      >
                        Remover Cor
                      </button>
                    </div>
                  )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
