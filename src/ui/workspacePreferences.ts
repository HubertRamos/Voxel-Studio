import type { KeyValueStorageLike } from '../materials/colorSystem';
import type { ToolId } from '../types/voxel';

export type WorkspaceCategoryId =
  | 'modeling'
  | 'paint'
  | 'anatomy'
  | 'scene'
  | 'files';

export type ExperienceMode = 'beginner' | 'advanced';

export interface WorkspaceCategoryMeta {
  id: WorkspaceCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export const WORKSPACE_CATEGORIES: WorkspaceCategoryMeta[] = [
  {
    id: 'modeling',
    label: 'Modelagem',
    shortLabel: 'Modelar',
    description:
      'Criar blocos, selecionar, transformar (mover, girar, escalar), ajustar dimensões, subdividir, unir e espelhar.',
  },
  {
    id: 'paint',
    label: 'Pintura e Materiais',
    shortLabel: 'Pintar',
    description:
      'Cores, paletas personalizadas, conta-gotas, pintura por face ou por células individuais, materiais PBR e texturas.',
  },
  {
    id: 'anatomy',
    label: 'Anatomia e Esqueleto',
    shortLabel: 'Anatomia',
    description:
      'Corpo-base, partes anatômicas, esqueleto articulado, pivôs, pontos de conexão e teste de articulações.',
  },
  {
    id: 'scene',
    label: 'Cena e Organização',
    shortLabel: 'Cena',
    description:
      'Hierarquia de objetos, grupos, camadas, visibilidade, bloqueio, renomeação e metadados do ativo.',
  },
  {
    id: 'files',
    label: 'Arquivos e Exportação',
    shortLabel: 'Arquivos',
    description:
      'Novo projeto, abrir, salvar, duplicar (salvar como), importar .mfs, exportar .mfs, GLB/GLTF e imagens.',
  },
];

export const WORKSPACE_PREFS_STORAGE_KEY = 'mythforge_voxel_studio_ui_prefs_v1';

export const MIN_LEFT_PANEL_WIDTH = 256;
export const MAX_LEFT_PANEL_WIDTH = 420;
export const DEFAULT_LEFT_PANEL_WIDTH = 296;

export const MIN_RIGHT_PANEL_WIDTH = 264;
export const MAX_RIGHT_PANEL_WIDTH = 440;
export const DEFAULT_RIGHT_PANEL_WIDTH = 312;

export interface WorkspaceLayoutPrefs {
  experienceMode: ExperienceMode;
  activeCategory: WorkspaceCategoryId;
  leftPanelOpen: boolean;
  leftPanelWidth: number;
  rightPanelOpen: boolean;
  rightPanelWidth: number;
  swapSidePanels: boolean;
  hasCompletedOnboarding: boolean;
  showContextualHints: boolean;
}

export function clampLeftPanelWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_LEFT_PANEL_WIDTH;
  return Math.max(MIN_LEFT_PANEL_WIDTH, Math.min(MAX_LEFT_PANEL_WIDTH, Math.round(width)));
}

export function clampRightPanelWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_RIGHT_PANEL_WIDTH;
  return Math.max(MIN_RIGHT_PANEL_WIDTH, Math.min(MAX_RIGHT_PANEL_WIDTH, Math.round(width)));
}

export function isValidWorkspaceCategory(value: unknown): value is WorkspaceCategoryId {
  return (
    value === 'modeling' ||
    value === 'paint' ||
    value === 'anatomy' ||
    value === 'scene' ||
    value === 'files'
  );
}

export function createDefaultWorkspacePrefs(): WorkspaceLayoutPrefs {
  return {
    experienceMode: 'beginner',
    activeCategory: 'modeling',
    leftPanelOpen: true,
    leftPanelWidth: DEFAULT_LEFT_PANEL_WIDTH,
    rightPanelOpen: true,
    rightPanelWidth: DEFAULT_RIGHT_PANEL_WIDTH,
    swapSidePanels: false,
    hasCompletedOnboarding: false,
    showContextualHints: true,
  };
}

export function sanitizeWorkspacePrefs(raw: unknown): WorkspaceLayoutPrefs {
  const defaults = createDefaultWorkspacePrefs();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const experienceMode: ExperienceMode =
    obj.experienceMode === 'advanced' ? 'advanced' : 'beginner';
  const activeCategory: WorkspaceCategoryId = isValidWorkspaceCategory(obj.activeCategory)
    ? obj.activeCategory
    : defaults.activeCategory;

  return {
    experienceMode,
    activeCategory,
    leftPanelOpen:
      typeof obj.leftPanelOpen === 'boolean' ? obj.leftPanelOpen : defaults.leftPanelOpen,
    leftPanelWidth:
      typeof obj.leftPanelWidth === 'number'
        ? clampLeftPanelWidth(obj.leftPanelWidth)
        : defaults.leftPanelWidth,
    rightPanelOpen:
      typeof obj.rightPanelOpen === 'boolean' ? obj.rightPanelOpen : defaults.rightPanelOpen,
    rightPanelWidth:
      typeof obj.rightPanelWidth === 'number'
        ? clampRightPanelWidth(obj.rightPanelWidth)
        : defaults.rightPanelWidth,
    swapSidePanels:
      typeof obj.swapSidePanels === 'boolean'
        ? obj.swapSidePanels
        : defaults.swapSidePanels,
    hasCompletedOnboarding:
      typeof obj.hasCompletedOnboarding === 'boolean'
        ? obj.hasCompletedOnboarding
        : defaults.hasCompletedOnboarding,
    showContextualHints:
      typeof obj.showContextualHints === 'boolean'
        ? obj.showContextualHints
        : defaults.showContextualHints,
  };
}

function getDefaultStorage(): KeyValueStorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

export function loadWorkspacePrefs(
  storage?: KeyValueStorageLike | null,
): WorkspaceLayoutPrefs {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return createDefaultWorkspacePrefs();
  try {
    const raw = target.getItem(WORKSPACE_PREFS_STORAGE_KEY);
    if (!raw) return createDefaultWorkspacePrefs();
    return sanitizeWorkspacePrefs(JSON.parse(raw));
  } catch {
    return createDefaultWorkspacePrefs();
  }
}

export function saveWorkspacePrefs(
  prefs: WorkspaceLayoutPrefs,
  storage?: KeyValueStorageLike | null,
): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(WORKSPACE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function resetWorkspaceLayoutPrefs(
  current: WorkspaceLayoutPrefs,
): WorkspaceLayoutPrefs {
  const defaults = createDefaultWorkspacePrefs();
  return {
    ...defaults,
    experienceMode: current.experienceMode,
    hasCompletedOnboarding: current.hasCompletedOnboarding,
  };
}

/**
 * Maps a modeling/painting ToolId to its primary workflow category so keyboard
 * shortcuts and tutorial steps keep the left panel contextually aligned.
 */
export function resolveCategoryForTool(tool: ToolId): WorkspaceCategoryId {
  if (tool === 'paint' || tool === 'eyedropper') {
    return 'paint';
  }
  return 'modeling';
}
