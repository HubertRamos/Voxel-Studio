import * as THREE from 'three';
import type { FaceUvConfig } from '../types/voxel';

export type ProceduralTextureId =
  | 'voxel_grid'
  | 'none'
  | 'brushed_metal'
  | 'wood_grain'
  | 'stone_grain'
  | 'leather_weave'
  | 'fabric_knit'
  | 'scales_runic';

export interface ProceduralTexturePreset {
  id: ProceduralTextureId;
  name: string;
  description: string;
  previewAccent: string;
}

export const PROCEDURAL_TEXTURE_PRESETS: ProceduralTexturePreset[] = [
  {
    id: 'voxel_grid',
    name: 'Grade Voxel (Padrão)',
    description: 'Textura sutil com borda de unidade voxel.',
    previewAccent: '#64748b',
  },
  {
    id: 'none',
    name: 'Liso Sólido',
    description: 'Superfície limpa sem textura adicional.',
    previewAccent: '#94a3b8',
  },
  {
    id: 'stone_grain',
    name: 'Pedra Granulada',
    description: 'Microvariações orgânicas para rocha e alvenaria.',
    previewAccent: '#78716c',
  },
  {
    id: 'wood_grain',
    name: 'Veios de Madeira',
    description: 'Fibras longitudinais estilizadas para madeira.',
    previewAccent: '#b45309',
  },
  {
    id: 'brushed_metal',
    name: 'Metal Escovado',
    description: 'Ranhuras finas para armaduras, lâminas e metal.',
    previewAccent: '#9ca3af',
  },
  {
    id: 'leather_weave',
    name: 'Couro Curtido',
    description: 'Padrão orgânico tátil para cintos e vestes.',
    previewAccent: '#92400e',
  },
  {
    id: 'fabric_knit',
    name: 'Tecido Tramado',
    description: 'Trama cruzada sutil para roupas e mantos.',
    previewAccent: '#6366f1',
  },
  {
    id: 'scales_runic',
    name: 'Escamas / Placas',
    description: 'Padrão geométrico para armaduras e criaturas.',
    previewAccent: '#0d9488',
  },
];

export const DEFAULT_FACE_UV: FaceUvConfig = {
  scaleX: 1,
  scaleY: 1,
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
};

export function sanitizeFaceUvConfig(uv?: Partial<FaceUvConfig> | null): FaceUvConfig | undefined {
  if (!uv || typeof uv !== 'object') return undefined;
  const scaleX = Number.isFinite(uv.scaleX) ? Math.max(0.05, Math.min(32, Number(uv.scaleX))) : 1;
  const scaleY = Number.isFinite(uv.scaleY) ? Math.max(0.05, Math.min(32, Number(uv.scaleY))) : 1;
  const offsetX = Number.isFinite(uv.offsetX) ? Math.max(-16, Math.min(16, Number(uv.offsetX))) : 0;
  const offsetY = Number.isFinite(uv.offsetY) ? Math.max(-16, Math.min(16, Number(uv.offsetY))) : 0;
  const rotationDeg = Number.isFinite(uv.rotationDeg) ? Number(uv.rotationDeg) % 360 : 0;
  if (
    Math.abs(scaleX - 1) < 1e-4 &&
    Math.abs(scaleY - 1) < 1e-4 &&
    Math.abs(offsetX) < 1e-4 &&
    Math.abs(offsetY) < 1e-4 &&
    Math.abs(rotationDeg) < 1e-4
  ) {
    return undefined;
  }
  return { scaleX, scaleY, offsetX, offsetY, rotationDeg };
}

export function faceUvEquals(a?: FaceUvConfig, b?: FaceUvConfig): boolean {
  const ua = a ?? DEFAULT_FACE_UV;
  const ub = b ?? DEFAULT_FACE_UV;
  return (
    Math.abs(ua.scaleX - ub.scaleX) < 1e-4 &&
    Math.abs(ua.scaleY - ub.scaleY) < 1e-4 &&
    Math.abs(ua.offsetX - ub.offsetX) < 1e-4 &&
    Math.abs(ua.offsetY - ub.offsetY) < 1e-4 &&
    Math.abs((ua.rotationDeg % 360) - (ub.rotationDeg % 360)) < 1e-3
  );
}

export function applyUvTransform(u: number, v: number, uv?: FaceUvConfig): [number, number] {
  if (!uv) return [u, v];
  const rad = (uv.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = u - 0.5;
  const cy = v - 0.5;
  const rx = cx * cos - cy * sin + 0.5;
  const ry = cx * sin + cy * cos + 0.5;
  return [rx * uv.scaleX + uv.offsetX, ry * uv.scaleY + uv.offsetY];
}

export function getTexturePresetDef(id?: string | null): ProceduralTexturePreset {
  return (
    PROCEDURAL_TEXTURE_PRESETS.find((item) => item.id === id) ??
    PROCEDURAL_TEXTURE_PRESETS[0]
  );
}

export function normalizeTextureMapId(id?: string | null): string | null {
  if (!id) return null;
  const trimmed = String(id).trim();
  if (!trimmed || trimmed === 'voxel_grid') return null;
  return trimmed;
}

/**
 * Generates a tileable procedural THREE.Texture in browser environments.
 * Returns null in headless Node environments where DOM Canvas is unavailable.
 */
export function createProceduralTexture(
  textureMapId?: string | null,
  fallbackBaseTexture: THREE.Texture | null = null,
): THREE.Texture | null {
  const normalized = textureMapId || 'voxel_grid';
  if (normalized === 'voxel_grid' && fallbackBaseTexture) {
    return fallbackBaseTexture;
  }
  if (normalized === 'none') {
    return null;
  }
  if (typeof document === 'undefined') {
    return null;
  }

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  if (normalized === 'voxel_grid') {
    ctx.strokeStyle = 'rgba(0,0,0,0.09)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
  } else if (normalized === 'stone_grain') {
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
        const shade = 224 + (hash % 32);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  } else if (normalized === 'wood_grain') {
    for (let x = 0; x < size; x += 2) {
      const wave = Math.sin(x * 0.42) * 0.5 + 0.5;
      const shade = Math.round(218 + wave * 34);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, 0, 2, size);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 16, size, 1);
    ctx.fillRect(0, 48, size, 1);
  } else if (normalized === 'brushed_metal') {
    for (let y = 0; y < size; y++) {
      const shade = y % 3 === 0 ? 230 : y % 2 === 0 ? 245 : 255;
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(size, 12);
    ctx.moveTo(0, 44);
    ctx.lineTo(size, 44);
    ctx.stroke();
  } else if (normalized === 'leather_weave') {
    ctx.fillStyle = '#f3f3f3';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#e4e4e4' : '#fbfbfb';
        ctx.fillRect(x + 1, y + 1, 6, 6);
      }
    }
  } else if (normalized === 'fabric_knit') {
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const alt = ((x / 4) + (y / 4)) % 2 === 0;
        ctx.fillStyle = alt ? '#e8e8e8' : '#ffffff';
        ctx.fillRect(x, y, 4, 4);
      }
    }
  } else if (normalized === 'scales_runic') {
    ctx.fillStyle = '#ececec';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#c8c8c8';
    ctx.lineWidth = 2;
    const step = 16;
    for (let row = 0; row < size / step + 1; row++) {
      const offset = (row % 2) * (step / 2);
      for (let col = -1; col < size / step + 1; col++) {
        ctx.beginPath();
        ctx.arc(col * step + offset, row * step, step * 0.52, 0, Math.PI);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
