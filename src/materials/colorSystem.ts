import { normalizeHexColor } from './materials';

export interface RgbColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

export interface NamedColorSwatch {
  hex: string;
  label: string;
}

export type ColorFamilyId =
  | 'vermelhos'
  | 'laranjas'
  | 'amarelos'
  | 'verdes'
  | 'cianos'
  | 'azuis'
  | 'roxos'
  | 'rosas'
  | 'marrons'
  | 'tons_de_pele'
  | 'cinzas'
  | 'pretos'
  | 'brancos';

export interface ColorFamilyDefinition {
  id: ColorFamilyId;
  name: string;
  previewHex: string;
  swatches: NamedColorSwatch[];
}

export interface FavoriteColorSet {
  id: string;
  name: string;
  colors: string[];
}

export interface UserColorPalette {
  id: string;
  name: string;
  colors: string[];
  createdAt: string;
  updatedAt: string;
  isStarter?: boolean;
}

export interface ColorStudioState {
  version: number;
  recentColors: string[];
  favoriteSets: FavoriteColorSet[];
  activeFavoriteSetId: string;
  palettes: UserColorPalette[];
  activePaletteId: string;
}

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const COLOR_STUDIO_STORAGE_KEY = 'mythforge_voxel_studio_color_system_v1';
export const MAX_RECENT_COLORS = 18;
export const MAX_COLORS_PER_PALETTE = 48;

// =========================================================
// Color Space Conversions & Input Parsing
// =========================================================

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function parseHexInput(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(cleaned)) {
    return `#${cleaned}`;
  }
  if (/^[0-9a-f]{3}$/.test(cleaned)) {
    const r = cleaned[0];
    const g = cleaned[1];
    const b = cleaned[2];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHexColor(hex);
  const intVal = parseInt(norm.slice(1), 16);
  return {
    r: (intVal >> 16) & 255,
    g: (intVal >> 8) & 255,
    b: intVal & 255,
  };
}

export function rgbToHex(rgb: RgbColor): string {
  const r = Math.round(clampNumber(rgb.r, 0, 255));
  const g = Math.round(clampNumber(rgb.g, 0, 255));
  const b = Math.round(clampNumber(rgb.b, 0, 255));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

export function rgbToHsl(rgb: RgbColor): HslColor {
  const r = clampNumber(rgb.r, 0, 255) / 255;
  const g = clampNumber(rgb.g, 0, 255) / 255;
  const b = clampNumber(rgb.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (delta > 1e-6) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case r:
        h = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      default:
        h = (r - g) / delta + 4;
        break;
    }
    h *= 60;
  }

  return {
    h: Math.round(h) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb(hsl: HslColor): RgbColor {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = clampNumber(hsl.s, 0, 100) / 100;
  const l = clampNumber(hsl.l, 0, 100) / 100;

  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hexToHsl(hex: string): HslColor {
  return rgbToHsl(hexToRgb(hex));
}

export function hslToHex(hsl: HslColor): string {
  return rgbToHex(hslToRgb(hsl));
}

export function rgbToHsv(rgb: RgbColor): HsvColor {
  const r = clampNumber(rgb.r, 0, 255) / 255;
  const g = clampNumber(rgb.g, 0, 255) / 255;
  const b = clampNumber(rgb.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta > 1e-6) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
    if (h < 0) h += 360;
  }

  const s = max <= 1e-6 ? 0 : (delta / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h) % 360,
    s: Math.round(s),
    v: Math.round(v),
  };
}

export function hsvToRgb(hsv: HsvColor): RgbColor {
  const h = ((hsv.h % 360) + 360) % 360;
  const s = clampNumber(hsv.s, 0, 100) / 100;
  const v = clampNumber(hsv.v, 0, 100) / 100;

  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hexToHsv(hex: string): HsvColor {
  return rgbToHsv(hexToRgb(hex));
}

export function hsvToHex(hsv: HsvColor): string {
  return rgbToHex(hsvToRgb(hsv));
}

export function parseRgbString(raw: string): RgbColor | null {
  const trimmed = raw.trim();
  const match =
    trimmed.match(/^rgba?\s*\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/i) ??
    trimmed.match(/^(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})$/);
  if (!match) return null;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  if (r > 255 || g > 255 || b > 255) return null;
  return { r, g, b };
}

export function parseHslString(raw: string): HslColor | null {
  const trimmed = raw.trim();
  const match =
    trimmed.match(
      /^hsla?\s*\(\s*(-?\d+(?:\.\d+)?)\s*(?:deg)?\s*[,\s]\s*(\d{1,3}(?:\.\d+)?)%?\s*[,\s]\s*(\d{1,3}(?:\.\d+)?)%?/i,
    ) ??
    trimmed.match(
      /^(-?\d+(?:\.\d+)?)(?:\s*,\s*|\s+)(\d{1,3}(?:\.\d+)?)%?(?:\s*,\s*|\s+)(\d{1,3}(?:\.\d+)?)%?$/,
    );
  if (!match) return null;
  const h = ((Number(match[1]) % 360) + 360) % 360;
  const s = Number(match[2]);
  const l = Number(match[3]);
  if (s > 100 || l > 100) return null;
  return { h: Math.round(h), s: Math.round(s), l: Math.round(l) };
}

export function formatRgbString(rgb: RgbColor): string {
  return `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`;
}

export function formatHslString(hsl: HslColor): string {
  return `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)`;
}

export function getContrastTextColor(hex: string): '#0f172a' | '#f8fafc' {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0f172a' : '#f8fafc';
}

// =========================================================
// Comprehensive 13-Family Color Library (Light -> Dark)
// =========================================================

export const COLOR_FAMILIES: ColorFamilyDefinition[] = [
  {
    id: 'vermelhos',
    name: 'Vermelhos',
    previewHex: '#dc2626',
    swatches: [
      { hex: '#fee2e2', label: 'Vermelho Névoa' },
      { hex: '#fecaca', label: 'Coral Pálido' },
      { hex: '#fca5a5', label: 'Salmão Claro' },
      { hex: '#f87171', label: 'Rubi Claro' },
      { hex: '#ef4444', label: 'Vermelho Vivo' },
      { hex: '#dc2626', label: 'Carmesim' },
      { hex: '#b91c1c', label: 'Escarlate' },
      { hex: '#991b1b', label: 'Sangue Antigo' },
      { hex: '#7f1d1d', label: 'Vinho Escuro' },
      { hex: '#450a0a', label: 'Rubi Abissal' },
    ],
  },
  {
    id: 'laranjas',
    name: 'Laranjas',
    previewHex: '#f97316',
    swatches: [
      { hex: '#ffedd5', label: 'Pêssego Suave' },
      { hex: '#fed7aa', label: 'Damasco Claro' },
      { hex: '#fdba74', label: 'Tangerina Clara' },
      { hex: '#fb923c', label: 'Âmbar Quente' },
      { hex: '#f97316', label: 'Brasa Viva' },
      { hex: '#ea580c', label: 'Laranja Forja' },
      { hex: '#c2410c', label: 'Cobre Queimado' },
      { hex: '#9a3412', label: 'Ferrugem' },
      { hex: '#7c2d12', label: 'Terracota Escura' },
      { hex: '#431407', label: 'Brasa Profunda' },
    ],
  },
  {
    id: 'amarelos',
    name: 'Amarelos',
    previewHex: '#eab308',
    swatches: [
      { hex: '#fefce8', label: 'Creme Solar' },
      { hex: '#fef9c3', label: 'Palha Clara' },
      { hex: '#fef08a', label: 'Limão Suave' },
      { hex: '#fde047', label: 'Ouro Solar' },
      { hex: '#facc15', label: 'Amarelo Vivo' },
      { hex: '#eab308', label: 'Ouro Real' },
      { hex: '#ca8a04', label: 'Mostarda' },
      { hex: '#a16207', label: 'Ocre Dourado' },
      { hex: '#854d0e', label: 'Bronze Antigo' },
      { hex: '#422006', label: 'Ocre Profundo' },
    ],
  },
  {
    id: 'verdes',
    name: 'Verdes',
    previewHex: '#16a34a',
    swatches: [
      { hex: '#dcfce7', label: 'Menta Pálida' },
      { hex: '#bbf7d0', label: 'Broto Claro' },
      { hex: '#86efac', label: 'Jade Suave' },
      { hex: '#4ade80', label: 'Esmeralda Clara' },
      { hex: '#22c55e', label: 'Verde Vivo' },
      { hex: '#16a34a', label: 'Folhagem' },
      { hex: '#15803d', label: 'Musgo' },
      { hex: '#166534', label: 'Floresta' },
      { hex: '#14532d', label: 'Pinheiro Escuro' },
      { hex: '#052e16', label: 'Selva Abissal' },
    ],
  },
  {
    id: 'cianos',
    name: 'Cianos',
    previewHex: '#06b6d4',
    swatches: [
      { hex: '#ecfeff', label: 'Gelo Claro' },
      { hex: '#cffafe', label: 'Cristal Pálido' },
      { hex: '#a5f3fc', label: 'Água-Marinha' },
      { hex: '#67e8f9', label: 'Ciano Rúnico' },
      { hex: '#22d3ee', label: 'Turquesa Viva' },
      { hex: '#06b6d4', label: 'Ciano Brilhante' },
      { hex: '#0891b2', label: 'Lagoa Profunda' },
      { hex: '#0e7490', label: 'Petróleo Claro' },
      { hex: '#155e75', label: 'Abismo Marinho' },
      { hex: '#083344', label: 'Petróleo Escuro' },
    ],
  },
  {
    id: 'azuis',
    name: 'Azuis',
    previewHex: '#2563eb',
    swatches: [
      { hex: '#dbeafe', label: 'Celeste Pálido' },
      { hex: '#bfdbfe', label: 'Céu Claro' },
      { hex: '#93c5fd', label: 'Azul Glacial' },
      { hex: '#60a5fa', label: 'Safira Clara' },
      { hex: '#3b82f6', label: 'Azul Real' },
      { hex: '#2563eb', label: 'Cobalto' },
      { hex: '#1d4ed8', label: 'Safira Escura' },
      { hex: '#1e40af', label: 'Azul Marinho' },
      { hex: '#1e3a8a', label: 'Noite Profunda' },
      { hex: '#172554', label: 'Meia-Noite' },
    ],
  },
  {
    id: 'roxos',
    name: 'Roxos',
    previewHex: '#9333ea',
    swatches: [
      { hex: '#f3e8ff', label: 'Lavanda Pálida' },
      { hex: '#e9d5ff', label: 'Lilás Claro' },
      { hex: '#d8b4fe', label: 'Ametista Clara' },
      { hex: '#c084fc', label: 'Violeta Etéreo' },
      { hex: '#a855f7', label: 'Roxo Arcano' },
      { hex: '#9333ea', label: 'Púrpura Real' },
      { hex: '#7e22ce', label: 'Ametista Escura' },
      { hex: '#6b21a8', label: 'Uva Profunda' },
      { hex: '#581c87', label: 'Berinjela' },
      { hex: '#3b0764', label: 'Vazio Arcano' },
    ],
  },
  {
    id: 'rosas',
    name: 'Rosas',
    previewHex: '#ec4899',
    swatches: [
      { hex: '#fce7f3', label: 'Pétala Pálida' },
      { hex: '#fbcfe8', label: 'Rosa Suave' },
      { hex: '#f9a8d4', label: 'Flor de Cerejeira' },
      { hex: '#f472b6', label: 'Rosa Vivo' },
      { hex: '#ec4899', label: 'Magenta' },
      { hex: '#db2777', label: 'Fúcsia' },
      { hex: '#be185d', label: 'Framboesa' },
      { hex: '#9d174d', label: 'Rubi Rosado' },
      { hex: '#831843', label: 'Ameixa Rosa' },
      { hex: '#500724', label: 'Bordô Rosa' },
    ],
  },
  {
    id: 'marrons',
    name: 'Marrons',
    previewHex: '#92400e',
    swatches: [
      { hex: '#f5e6d3', label: 'Areia Clara' },
      { hex: '#e6c9a8', label: 'Bege Trigo' },
      { hex: '#d4a373', label: 'Caramelo Claro' },
      { hex: '#b87d4b', label: 'Madeira Clara' },
      { hex: '#9c6644', label: 'Couro Médio' },
      { hex: '#7f4f24', label: 'Carvalho' },
      { hex: '#6c3c1b', label: 'Mogno' },
      { hex: '#582f0e', label: 'Couro Escuro' },
      { hex: '#3d1f0a', label: 'Café Torrado' },
      { hex: '#261206', label: 'Ébano Marrom' },
    ],
  },
  {
    id: 'tons_de_pele',
    name: 'Tons de Pele',
    previewHex: '#d6a27b',
    swatches: [
      { hex: '#fdeee4', label: 'Porcelana' },
      { hex: '#f9dcc4', label: 'Marfim Rosado' },
      { hex: '#f3c6a5', label: 'Pele Clara' },
      { hex: '#e8b08a', label: 'Pêssego Dourado' },
      { hex: '#d69971', label: 'Pele Média Clara' },
      { hex: '#c68642', label: 'Pele Bronzeada' },
      { hex: '#a96e44', label: 'Canela' },
      { hex: '#8d5524', label: 'Castanho Quente' },
      { hex: '#6b3e26', label: 'Cacau' },
      { hex: '#462617', label: 'Ébano Profundo' },
    ],
  },
  {
    id: 'cinzas',
    name: 'Cinzas',
    previewHex: '#64748b',
    swatches: [
      { hex: '#e2e8f0', label: 'Platina Clara' },
      { hex: '#cbd5e1', label: 'Prata Suave' },
      { hex: '#94a3b8', label: 'Aço Claro' },
      { hex: '#64748b', label: 'Pedra Média' },
      { hex: '#475569', label: 'Ardósia' },
      { hex: '#334155', label: 'Grafite' },
      { hex: '#71717a', label: 'Cinza Neutro' },
      { hex: '#52525b', label: 'Chumbo' },
      { hex: '#3f3f46', label: 'Basalto' },
      { hex: '#27272a', label: 'Carvão Fosco' },
    ],
  },
  {
    id: 'pretos',
    name: 'Pretos',
    previewHex: '#0f172a',
    swatches: [
      { hex: '#262626', label: 'Fumaça Escura' },
      { hex: '#1c1917', label: 'Carvão Quente' },
      { hex: '#1e293b', label: 'Ferro Escuro' },
      { hex: '#18181b', label: 'Grafite Negro' },
      { hex: '#0f172a', label: 'Obsidiana' },
      { hex: '#0a0a0c', label: 'Ônix' },
      { hex: '#050608', label: 'Abismo' },
      { hex: '#000000', label: 'Preto Puro' },
    ],
  },
  {
    id: 'brancos',
    name: 'Brancos',
    previewHex: '#f8fafc',
    swatches: [
      { hex: '#ffffff', label: 'Branco Puro' },
      { hex: '#f8fafc', label: 'Neve' },
      { hex: '#f1f5f9', label: 'Nuvem' },
      { hex: '#fafaf9', label: 'Calcário' },
      { hex: '#fffbeb', label: 'Marfim Quente' },
      { hex: '#f5f0e6', label: 'Pergaminho' },
      { hex: '#f0f9ff', label: 'Branco Glacial' },
      { hex: '#eef2f6', label: 'Pérola' },
    ],
  },
];

// =========================================================
// Starter Curated Palettes
// =========================================================

export function createStarterPalettes(): UserColorPalette[] {
  const ts = '2026-01-01T00:00:00.000Z';
  return [
    {
      id: 'pal_fantasia_medieval',
      name: 'Fantasia Medieval',
      colors: [
        '#94a3b8',
        '#475569',
        '#1e293b',
        '#eab308',
        '#b91c1c',
        '#1e3a8a',
        '#7f4f24',
        '#582f0e',
        '#f5f0e6',
        '#64748b',
        '#ca8a04',
        '#3d1f0a',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
    {
      id: 'pal_florestas',
      name: 'Florestas',
      colors: [
        '#bbf7d0',
        '#4ade80',
        '#22c55e',
        '#16a34a',
        '#15803d',
        '#14532d',
        '#84cc16',
        '#a16207',
        '#7f4f24',
        '#582f0e',
        '#3d1f0a',
        '#0891b2',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
    {
      id: 'pal_deserto',
      name: 'Deserto',
      colors: [
        '#fef9c3',
        '#f5e6d3',
        '#e6c9a8',
        '#d4a373',
        '#eab308',
        '#f97316',
        '#c2410c',
        '#9a3412',
        '#7c2d12',
        '#582f0e',
        '#38bdf8',
        '#0e7490',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
    {
      id: 'pal_gelo',
      name: 'Gelo',
      colors: [
        '#ffffff',
        '#f0f9ff',
        '#ecfeff',
        '#cffafe',
        '#a5f3fc',
        '#67e8f9',
        '#38bdf8',
        '#60a5fa',
        '#1d4ed8',
        '#155e75',
        '#334155',
        '#0f172a',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
    {
      id: 'pal_magia',
      name: 'Magia',
      colors: [
        '#e9d5ff',
        '#c084fc',
        '#a855f7',
        '#7e22ce',
        '#3b0764',
        '#ec4899',
        '#22d3ee',
        '#06b6d4',
        '#fde047',
        '#f59e0b',
        '#1e1b4b',
        '#0f172a',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
    {
      id: 'pal_metal_armaduras',
      name: 'Metal e Armaduras',
      colors: [
        '#f8fafc',
        '#e2e8f0',
        '#cbd5e1',
        '#94a3b8',
        '#64748b',
        '#334155',
        '#1e293b',
        '#0f172a',
        '#fde047',
        '#ca8a04',
        '#c2410c',
        '#78350f',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
    {
      id: 'pal_tons_de_pele',
      name: 'Tons de Pele',
      colors: [
        '#fdeee4',
        '#f9dcc4',
        '#f3c6a5',
        '#e8b08a',
        '#d69971',
        '#c68642',
        '#a96e44',
        '#8d5524',
        '#6b3e26',
        '#462617',
        '#f472b6',
        '#991b1b',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
    {
      id: 'pal_criaturas_fantasticas',
      name: 'Criaturas Fantásticas',
      colors: [
        '#84cc16',
        '#15803d',
        '#052e16',
        '#dc2626',
        '#7f1d1d',
        '#f97316',
        '#a855f7',
        '#581c87',
        '#22d3ee',
        '#f5f0e6',
        '#d4a373',
        '#18181b',
      ],
      createdAt: ts,
      updatedAt: ts,
      isStarter: true,
    },
  ];
}

// =========================================================
// State Initialization, Mutations & Persistence
// =========================================================

export function createDefaultColorStudioState(): ColorStudioState {
  const palettes = createStarterPalettes();
  return {
    version: 1,
    recentColors: ['#f59e0b', '#f1f5f9', '#334155', '#dc2626', '#2563eb', '#16a34a'],
    favoriteSets: [
      {
        id: 'fav_geral',
        name: 'Geral',
        colors: ['#f59e0b', '#dc2626', '#38bdf8', '#22c55e', '#a855f7', '#f1f5f9'],
      },
    ],
    activeFavoriteSetId: 'fav_geral',
    palettes,
    activePaletteId: palettes[0].id,
  };
}

function dedupeHexColors(colors: unknown, maxCount: number): string[] {
  if (!Array.isArray(colors)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of colors) {
    if (typeof item !== 'string') continue;
    const parsed = parseHexInput(item);
    if (!parsed || seen.has(parsed)) continue;
    seen.add(parsed);
    out.push(parsed);
    if (out.length >= maxCount) break;
  }
  return out;
}

export function sanitizeColorStudioState(raw: unknown): ColorStudioState {
  const defaults = createDefaultColorStudioState();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const recentColors = dedupeHexColors(obj.recentColors, MAX_RECENT_COLORS);

  const rawFavSets = Array.isArray(obj.favoriteSets) ? obj.favoriteSets : [];
  const favoriteSets: FavoriteColorSet[] = [];
  const seenFavIds = new Set<string>();
  for (const item of rawFavSets) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const name =
      typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : 'Favoritos';
    if (!id || seenFavIds.has(id)) continue;
    seenFavIds.add(id);
    favoriteSets.push({
      id,
      name,
      colors: dedupeHexColors(rec.colors, MAX_COLORS_PER_PALETTE),
    });
  }
  if (favoriteSets.length === 0) {
    favoriteSets.push(...defaults.favoriteSets);
  }

  const rawPalettes = Array.isArray(obj.palettes) ? obj.palettes : [];
  const palettes: UserColorPalette[] = [];
  const seenPalIds = new Set<string>();
  for (const item of rawPalettes) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const name =
      typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : 'Paleta';
    if (!id || seenPalIds.has(id)) continue;
    seenPalIds.add(id);
    palettes.push({
      id,
      name,
      colors: dedupeHexColors(rec.colors, MAX_COLORS_PER_PALETTE),
      createdAt:
        typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString(),
      updatedAt:
        typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
      ...(rec.isStarter ? { isStarter: true } : {}),
    });
  }
  if (palettes.length === 0) {
    palettes.push(...defaults.palettes);
  }

  const activeFavoriteSetId =
    typeof obj.activeFavoriteSetId === 'string' &&
    favoriteSets.some((s) => s.id === obj.activeFavoriteSetId)
      ? obj.activeFavoriteSetId
      : favoriteSets[0].id;

  const activePaletteId =
    typeof obj.activePaletteId === 'string' &&
    palettes.some((p) => p.id === obj.activePaletteId)
      ? obj.activePaletteId
      : palettes[0].id;

  return {
    version: 1,
    recentColors: recentColors.length > 0 ? recentColors : defaults.recentColors,
    favoriteSets,
    activeFavoriteSetId,
    palettes,
    activePaletteId,
  };
}

function getDefaultStorage(): KeyValueStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

export function loadColorStudioState(
  storage?: KeyValueStorageLike | null,
): ColorStudioState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createDefaultColorStudioState();
  try {
    const raw = store.getItem(COLOR_STUDIO_STORAGE_KEY);
    if (!raw) return createDefaultColorStudioState();
    return sanitizeColorStudioState(JSON.parse(raw));
  } catch {
    return createDefaultColorStudioState();
  }
}

export function saveColorStudioState(
  state: ColorStudioState,
  storage?: KeyValueStorageLike | null,
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(COLOR_STUDIO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function generateColorItemId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

// Recent Colors
export function recordRecentColor(
  state: ColorStudioState,
  hex: string,
): ColorStudioState {
  const norm = normalizeHexColor(hex);
  const filtered = state.recentColors.filter((c) => normalizeHexColor(c) !== norm);
  return {
    ...state,
    recentColors: [norm, ...filtered].slice(0, MAX_RECENT_COLORS),
  };
}

export function clearRecentColorsState(state: ColorStudioState): ColorStudioState {
  return {
    ...state,
    recentColors: [],
  };
}

// Favorite Sets
export function isColorInFavoriteSet(
  state: ColorStudioState,
  hex: string,
  setId?: string,
): boolean {
  const norm = normalizeHexColor(hex);
  const targetId = setId ?? state.activeFavoriteSetId;
  const set = state.favoriteSets.find((s) => s.id === targetId);
  return Boolean(set?.colors.includes(norm));
}

export function toggleFavoriteColorInSet(
  state: ColorStudioState,
  hex: string,
  setId?: string,
): ColorStudioState {
  const norm = normalizeHexColor(hex);
  const targetId = setId ?? state.activeFavoriteSetId;
  return {
    ...state,
    favoriteSets: state.favoriteSets.map((set) => {
      if (set.id !== targetId) return set;
      const exists = set.colors.includes(norm);
      return {
        ...set,
        colors: exists
          ? set.colors.filter((c) => c !== norm)
          : [norm, ...set.colors].slice(0, MAX_COLORS_PER_PALETTE),
      };
    }),
  };
}

export function createFavoriteSetState(
  state: ColorStudioState,
  name: string,
  initialColors: string[] = [],
): ColorStudioState {
  const cleanName = name.trim() || `Favoritos ${state.favoriteSets.length + 1}`;
  const created: FavoriteColorSet = {
    id: generateColorItemId('fav'),
    name: cleanName,
    colors: dedupeHexColors(initialColors, MAX_COLORS_PER_PALETTE),
  };
  return {
    ...state,
    favoriteSets: [...state.favoriteSets, created],
    activeFavoriteSetId: created.id,
  };
}

export function renameFavoriteSetState(
  state: ColorStudioState,
  setId: string,
  nextName: string,
): ColorStudioState {
  const clean = nextName.trim();
  if (!clean) return state;
  return {
    ...state,
    favoriteSets: state.favoriteSets.map((set) =>
      set.id === setId ? { ...set, name: clean } : set,
    ),
  };
}

export function deleteFavoriteSetState(
  state: ColorStudioState,
  setId: string,
): ColorStudioState {
  if (state.favoriteSets.length <= 1) return state;
  const nextSets = state.favoriteSets.filter((s) => s.id !== setId);
  return {
    ...state,
    favoriteSets: nextSets,
    activeFavoriteSetId:
      state.activeFavoriteSetId === setId
        ? nextSets[0].id
        : state.activeFavoriteSetId,
  };
}

// Custom User Palettes
export function createPaletteState(
  state: ColorStudioState,
  name: string,
  initialColors: string[] = [],
): ColorStudioState {
  const now = new Date().toISOString();
  const cleanName = name.trim() || `Minha Paleta ${state.palettes.length + 1}`;
  const created: UserColorPalette = {
    id: generateColorItemId('pal'),
    name: cleanName,
    colors: dedupeHexColors(initialColors, MAX_COLORS_PER_PALETTE),
    createdAt: now,
    updatedAt: now,
  };
  return {
    ...state,
    palettes: [created, ...state.palettes],
    activePaletteId: created.id,
  };
}

export function renamePaletteState(
  state: ColorStudioState,
  paletteId: string,
  nextName: string,
): ColorStudioState {
  const clean = nextName.trim();
  if (!clean) return state;
  const now = new Date().toISOString();
  return {
    ...state,
    palettes: state.palettes.map((p) =>
      p.id === paletteId ? { ...p, name: clean, updatedAt: now } : p,
    ),
  };
}

export function duplicatePaletteState(
  state: ColorStudioState,
  paletteId: string,
): ColorStudioState {
  const source = state.palettes.find((p) => p.id === paletteId);
  if (!source) return state;
  const now = new Date().toISOString();
  const copy: UserColorPalette = {
    id: generateColorItemId('pal'),
    name: `${source.name} (Cópia)`,
    colors: [...source.colors],
    createdAt: now,
    updatedAt: now,
  };
  const idx = state.palettes.findIndex((p) => p.id === paletteId);
  const nextPalettes = [...state.palettes];
  nextPalettes.splice(idx + 1, 0, copy);
  return {
    ...state,
    palettes: nextPalettes,
    activePaletteId: copy.id,
  };
}

export function deletePaletteState(
  state: ColorStudioState,
  paletteId: string,
): ColorStudioState {
  if (state.palettes.length <= 1) return state;
  const nextPalettes = state.palettes.filter((p) => p.id !== paletteId);
  return {
    ...state,
    palettes: nextPalettes,
    activePaletteId:
      state.activePaletteId === paletteId
        ? nextPalettes[0].id
        : state.activePaletteId,
  };
}

export function addColorToPaletteState(
  state: ColorStudioState,
  paletteId: string,
  hex: string,
): ColorStudioState {
  const norm = normalizeHexColor(hex);
  const now = new Date().toISOString();
  return {
    ...state,
    palettes: state.palettes.map((p) => {
      if (p.id !== paletteId) return p;
      if (p.colors.includes(norm) || p.colors.length >= MAX_COLORS_PER_PALETTE) {
        return p;
      }
      return {
        ...p,
        colors: [...p.colors, norm],
        updatedAt: now,
      };
    }),
  };
}

export function updateColorInPaletteState(
  state: ColorStudioState,
  paletteId: string,
  index: number,
  nextHex: string,
): ColorStudioState {
  const norm = normalizeHexColor(nextHex);
  const now = new Date().toISOString();
  return {
    ...state,
    palettes: state.palettes.map((p) => {
      if (p.id !== paletteId) return p;
      if (index < 0 || index >= p.colors.length) return p;
      const nextColors = [...p.colors];
      nextColors[index] = norm;
      return {
        ...p,
        colors: dedupeHexColors(nextColors, MAX_COLORS_PER_PALETTE),
        updatedAt: now,
      };
    }),
  };
}

export function removeColorFromPaletteState(
  state: ColorStudioState,
  paletteId: string,
  index: number,
): ColorStudioState {
  const now = new Date().toISOString();
  return {
    ...state,
    palettes: state.palettes.map((p) => {
      if (p.id !== paletteId) return p;
      if (index < 0 || index >= p.colors.length) return p;
      const nextColors = p.colors.filter((_, idx) => idx !== index);
      return {
        ...p,
        colors: nextColors,
        updatedAt: now,
      };
    }),
  };
}
