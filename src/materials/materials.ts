import type { MfsMaterial } from '../types/voxel';

export interface PaletteSwatch {
  hex: string;
  label: string;
}

export const DEFAULT_MATERIAL_ID = 'mat_matte_clay';

export const PRESET_MATERIALS: MfsMaterial[] = [
  {
    id: 'mat_matte_clay',
    name: 'Fosco Padrão',
    baseColor: '#f59e0b',
    roughness: 0.72,
    metalness: 0.04,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    textureMapId: null,
  },
  {
    id: 'mat_forged_steel',
    name: 'Aço Forjado',
    baseColor: '#94a3b8',
    roughness: 0.28,
    metalness: 0.86,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    textureMapId: null,
  },
  {
    id: 'mat_burnished_gold',
    name: 'Ouro Polido',
    baseColor: '#fde047',
    roughness: 0.22,
    metalness: 0.9,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    textureMapId: null,
  },
  {
    id: 'mat_oak_wood',
    name: 'Madeira Nobre',
    baseColor: '#78350f',
    roughness: 0.86,
    metalness: 0.0,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    textureMapId: null,
  },
  {
    id: 'mat_rough_stone',
    name: 'Pedra Bruta',
    baseColor: '#64748b',
    roughness: 0.92,
    metalness: 0.03,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    textureMapId: null,
  },
  {
    id: 'mat_arcane_crystal',
    name: 'Cristal Translúcido',
    baseColor: '#38bdf8',
    roughness: 0.14,
    metalness: 0.08,
    opacity: 0.62,
    emissive: '#0ea5e9',
    emissiveIntensity: 0.22,
    textureMapId: null,
  },
  {
    id: 'mat_ember_glow',
    name: 'Runa Emissiva',
    baseColor: '#f97316',
    roughness: 0.35,
    metalness: 0.1,
    opacity: 1,
    emissive: '#f97316',
    emissiveIntensity: 0.75,
    textureMapId: null,
  },
];

export const PRESET_PALETTE: PaletteSwatch[] = [
  // Stone, Steel & Obsidian
  { hex: '#f1f5f9', label: 'Marfim' },
  { hex: '#94a3b8', label: 'Aço Claro' },
  { hex: '#64748b', label: 'Pedra' },
  { hex: '#334155', label: 'Ardósia' },
  { hex: '#1e293b', label: 'Ferro Escuro' },
  { hex: '#0f172a', label: 'Obsidiana' },

  // Forge Metals, Gold, Amber & Leather
  { hex: '#fde047', label: 'Ouro Solar' },
  { hex: '#f59e0b', label: 'Âmbar Forja' },
  { hex: '#d97706', label: 'Bronze' },
  { hex: '#9a3412', label: 'Cobre Queimado' },
  { hex: '#78350f', label: 'Couro Escuro' },
  { hex: '#451a03', label: 'Madeira Nobre' },

  // Crimson, Ember & Arcane
  { hex: '#ef4444', label: 'Rubi' },
  { hex: '#b91c1c', label: 'Carmesim' },
  { hex: '#f97316', label: 'Brasa' },
  { hex: '#a855f7', label: 'Arcano' },
  { hex: '#6366f1', label: 'Índigo' },
  { hex: '#38bdf8', label: 'Gelo Rúnico' },

  // Nature, Venom & Skin tones
  { hex: '#10b981', label: 'Esmeralda' },
  { hex: '#15803d', label: 'Musgo' },
  { hex: '#84cc16', label: 'Veneno' },
  { hex: '#f5d0a9', label: 'Pele Clara' },
  { hex: '#c68642', label: 'Pele Bronze' },
  { hex: '#6b4226', label: 'Pele Escura' },
];

export const MAX_COLOR_HISTORY = 12;

export function normalizeHexColor(hex: string): string {
  const trimmed = hex.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return '#d97706';
}

export function pushColorHistory(history: string[], color: string): string[] {
  const normalized = normalizeHexColor(color);
  const filtered = history.filter((c) => normalizeHexColor(c) !== normalized);
  return [normalized, ...filtered].slice(0, MAX_COLOR_HISTORY);
}

export function createDefaultMaterials(): MfsMaterial[] {
  return PRESET_MATERIALS.map((m) => ({ ...m }));
}

export function getMaterialById(
  materials: MfsMaterial[],
  materialId?: string | null,
): MfsMaterial {
  if (materialId) {
    const found = materials.find((m) => m.id === materialId);
    if (found) return found;
  }
  return materials[0] ?? PRESET_MATERIALS[0];
}

export function createCustomMaterial(name: string, baseColor: string): MfsMaterial {
  return {
    id: `mat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Material Personalizado',
    baseColor: normalizeHexColor(baseColor),
    roughness: 0.5,
    metalness: 0.15,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    textureMapId: null,
  };
}
