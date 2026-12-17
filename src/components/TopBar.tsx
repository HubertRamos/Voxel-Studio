import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowLeftRight,
  Box,
  ChevronDown,
  CopyPlus,
  Cpu,
  Download,
  FilePlus2,
  FolderOpen,
  GraduationCap,
  Home,
  LayoutPanelLeft,
  PackageOpen,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import type { EntityTemplateId, StudioMode } from '../types/voxel';
import type { ExperienceMode } from '../ui/workspacePreferences';

interface TopBarProps {
  projectName: string;
  onProjectNameChange: (name: string) => void;
  studioMode: StudioMode;
  entityType: EntityTemplateId | null;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onNew: () => void;
  onOpen: () => void;
  onDuplicateProject: () => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExport: () => void;
  onOpenExportModal: () => void;
  onOpenLearning: () => void;
  onOpenWelcome: () => void;
  tutorialActive?: boolean;
  experienceMode: ExperienceMode;
  onExperienceModeChange: (mode: ExperienceMode) => void;
  leftPanelOpen: boolean;
  onToggleLeftPanel: () => void;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  swapSidePanels: boolean;
  onToggleSwapSidePanels: () => void;
  onResetLayout: () => void;
  aiLabOpen?: boolean;
  aiLabProcessingCount?: number;
  aiLabReadyCount?: number;
  onToggleAiLab: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onProjectNameChange,
  studioMode,
  entityType,
  isDirty,
  canUndo,
  canRedo,
  onNew,
  onOpen,
  onDuplicateProject,
  onSave,
  onUndo,
  onRedo,
  onExport,
  onOpenExportModal,
  onOpenLearning,
  onOpenWelcome,
  tutorialActive = false,
  experienceMode,
  onExperienceModeChange,
  leftPanelOpen,
  onToggleLeftPanel,
  rightPanelOpen,
  onToggleRightPanel,
  swapSidePanels,
  onToggleSwapSidePanels,
  onResetLayout,
  aiLabOpen = false,
  aiLabProcessingCount = 0,
  aiLabReadyCount = 0,
  onToggleAiLab,
}) => {
  const [openMenu, setOpenMenu] = useState<'none' | 'file' | 'layout'>('none');
  const menusRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openMenu === 'none') return;
    const onDown = (e: MouseEvent) => {
      if (menusRef.current && !menusRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu('none');
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  return (
    <header className="h-12 shrink-0 bg-[#13161e] border-b border-[#252b38] px-3 flex items-center justify-between gap-3 select-none z-30">
      {/* Left Zone: Brand + Editable Project Name + Quiet Status Text */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenWelcome}
          data-testid="btn-open-welcome"
          title="Abrir Tela Inicial, Introdução e Exemplos"
          className="flex items-center gap-2 shrink-0 rounded px-1 py-0.5 hover:bg-[#1c212c] transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <span className="w-7 h-7 rounded bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <Box className="w-4 h-4" />
          </span>
          <span className="text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap">
            MYTHFORGE VOXEL STUDIO
          </span>
        </button>

        <span className="text-slate-600 select-none hidden sm:inline" aria-hidden="true">
          /
        </span>

        <div className="flex items-center gap-2 min-w-0">
          <label htmlFor="project-name-input" className="sr-only">
            Nome do projeto
          </label>
          <input
            id="project-name-input"
            type="text"
            value={projectName}
            onChange={(e) => onProjectNameChange(e.target.value)}
            maxLength={64}
            placeholder="Nome do ativo"
            className="bg-[#1b202b] border border-[#2a3140] focus:border-amber-500 focus:outline-none rounded px-2.5 py-1 text-xs font-medium text-slate-100 w-36 sm:w-44 truncate transition-colors"
          />
          {studioMode === 'entity' && (
            <span
              data-testid="badge-entity-studio"
              className="hidden lg:inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 whitespace-nowrap"
            >
              <Accessibility className="w-3.5 h-3.5" />
              <span>Entity{entityType === 'humanoid' ? ' · Humanoide' : ''}</span>
            </span>
          )}
          {isDirty && (
            <span
              className="text-xs text-amber-400 whitespace-nowrap hidden md:inline"
              title="Existem alterações ainda não salvas"
            >
              · modificado
            </span>
          )}
        </div>
      </div>

      {/* Right Zone: Organized Project Actions, History, Layout/Experience & Learning */}
      <div ref={menusRef} className="flex items-center gap-1.5 shrink-0">
        {/* File Dropdown + Direct Quick Triggers */}
        <div className="relative">
          <button
            type="button"
            data-testid="btn-file-menu"
            onClick={() => setOpenMenu((m) => (m === 'file' ? 'none' : 'file'))}
            aria-expanded={openMenu === 'file'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
              openMenu === 'file'
                ? 'bg-[#252c3b] text-slate-100 border-[#39455e]'
                : 'text-slate-200 bg-[#1b202b] hover:bg-[#232937] border-[#2a3242]'
            }`}
            title="Menu de arquivos do projeto (Novo, Abrir, Salvar como, Importar, Exportar)"
          >
            <span>Arquivo</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === 'file' && (
            <div
              role="menu"
              data-testid="file-menu-dropdown"
              className="absolute left-0 top-full mt-1.5 w-56 rounded-lg bg-[#161b26] border border-[#2d3648] shadow-2xl py-1.5 z-50 flex flex-col text-xs"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu('none');
                  onNew();
                }}
                className="flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#222938] text-left"
              >
                <span className="flex items-center gap-2">
                  <FilePlus2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Novo Projeto</span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu('none');
                  onOpen();
                }}
                className="flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#222938] text-left"
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5 text-slate-300" />
                  <span>Abrir / Importar .mfs</span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu('none');
                  onSave();
                }}
                className="flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#222938] text-left"
              >
                <span className="flex items-center gap-2">
                  <Save className="w-3.5 h-3.5 text-slate-300" />
                  <span>Salvar Localmente</span>
                </span>
                <kbd className="font-mono-tabular text-[10px] text-slate-400">Ctrl+S</kbd>
              </button>
              <button
                type="button"
                role="menuitem"
                data-testid="btn-duplicate-project"
                onClick={() => {
                  setOpenMenu('none');
                  onDuplicateProject();
                }}
                className="flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#222938] text-left"
              >
                <span className="flex items-center gap-2">
                  <CopyPlus className="w-3.5 h-3.5 text-slate-300" />
                  <span>Salvar como (Duplicar)</span>
                </span>
              </button>

              <div className="my-1 border-t border-[#252d3d]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu('none');
                  onExport();
                }}
                className="flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#222938] text-left"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Exportar editável (.mfs)</span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu('none');
                  onOpenExportModal();
                }}
                className="flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#222938] text-left"
              >
                <span className="flex items-center gap-2">
                  <PackageOpen className="w-3.5 h-3.5 text-sky-300" />
                  <span>Exportar 3D (.glb) e Imagens</span>
                </span>
              </button>

              <div className="my-1 border-t border-[#252d3d]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu('none');
                  onOpenWelcome();
                }}
                className="flex items-center justify-between px-3 py-1.5 text-slate-200 hover:bg-[#222938] text-left"
              >
                <span className="flex items-center gap-2">
                  <Home className="w-3.5 h-3.5 text-slate-300" />
                  <span>Tela Inicial e Exemplos</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Direct quick triggers kept visible for instant access & tutorial highlights */}
        <button
          type="button"
          onClick={onNew}
          data-testid="btn-new-project"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#232937] border border-[#2a3242] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
          title="Criar novo projeto (Asset ou Entity Studio)"
        >
          <FilePlus2 className="w-3.5 h-3.5 text-slate-300" />
          <span>Novo</span>
        </button>

        <button
          type="button"
          onClick={onOpen}
          data-testid="btn-open-project"
          className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#232937] border border-[#2a3242] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
          title="Abrir projeto salvo ou importar arquivo .mfs"
        >
          <Upload className="w-3.5 h-3.5 text-slate-300" />
          <span>Abrir</span>
        </button>

        <button
          type="button"
          onClick={onSave}
          data-testid="btn-save-project"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#232937] border border-[#2a3242] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
          title="Salvar projeto localmente (Ctrl+S)"
        >
          <Save className="w-3.5 h-3.5 text-slate-300" />
          <span>Salvar</span>
        </button>

        <div className="w-px h-5 bg-[#2a3140] mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          data-testid="btn-undo"
          aria-label="Desfazer"
          title="Desfazer (Ctrl+Z)"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#232937] border border-[#2a3242] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          data-testid="btn-redo"
          aria-label="Refazer"
          title="Refazer (Ctrl+Shift+Z)"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#232937] border border-[#2a3242] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-5 bg-[#2a3140] mx-0.5" aria-hidden="true" />

        {/* Layout & Experience Mode Dropdown */}
        <div className="relative">
          <button
            type="button"
            data-testid="btn-layout-menu"
            onClick={() => setOpenMenu((m) => (m === 'layout' ? 'none' : 'layout'))}
            aria-expanded={openMenu === 'layout'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
              openMenu === 'layout'
                ? 'bg-[#252c3b] text-slate-100 border-[#39455e]'
                : 'text-slate-200 bg-[#1b202b] hover:bg-[#232937] border-[#2a3242]'
            }`}
            title="Configurar interface, painéis e nível de experiência (Iniciante / Avançado)"
          >
            <LayoutPanelLeft className="w-3.5 h-3.5 text-slate-300" />
            <span className="hidden lg:inline">
              {experienceMode === 'beginner' ? 'Iniciante' : 'Avançado'}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === 'layout' && (
            <div
              role="menu"
              data-testid="layout-menu-dropdown"
              className="absolute right-0 top-full mt-1.5 w-64 rounded-lg bg-[#161b26] border border-[#2d3648] shadow-2xl p-2 z-50 flex flex-col gap-2 text-xs"
            >
              <div>
                <div className="text-[11px] font-semibold text-slate-400 px-1.5 mb-1">
                  Modo de Experiência
                </div>
                <div className="grid grid-cols-2 gap-1 bg-[#10141c] p-1 rounded border border-[#242c3b]">
                  <button
                    type="button"
                    data-testid="experience-mode-beginner"
                    onClick={() => onExperienceModeChange('beginner')}
                    className={`inline-flex items-center justify-center gap-1 py-1 rounded text-[11px] font-medium transition-colors ${
                      experienceMode === 'beginner'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Iniciante</span>
                  </button>
                  <button
                    type="button"
                    data-testid="experience-mode-advanced"
                    onClick={() => onExperienceModeChange('advanced')}
                    className={`inline-flex items-center justify-center gap-1 py-1 rounded text-[11px] font-medium transition-colors ${
                      experienceMode === 'advanced'
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Avançado</span>
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 px-1.5 mt-1 leading-snug">
                  {experienceMode === 'beginner'
                    ? 'Exibe dicas contextuais, explicações curtas e atalhos de ajuda.'
                    : 'Interface compacta focada em produtividade e atalhos diretos.'}
                </p>
              </div>

              <div className="border-t border-[#252d3d] pt-1.5 flex flex-col gap-0.5">
                <div className="text-[11px] font-semibold text-slate-400 px-1.5 mb-0.5">
                  Painéis e Organização
                </div>
                <button
                  type="button"
                  data-testid="menu-toggle-left-panel"
                  onClick={onToggleLeftPanel}
                  className="flex items-center justify-between px-2 py-1.5 rounded text-slate-200 hover:bg-[#222938]"
                >
                  <span className="flex items-center gap-2">
                    <PanelLeft className="w-3.5 h-3.5 text-slate-300" />
                    <span>Painel de Ferramentas</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {leftPanelOpen ? 'Visível' : 'Oculto'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="menu-toggle-right-panel"
                  onClick={onToggleRightPanel}
                  className="flex items-center justify-between px-2 py-1.5 rounded text-slate-200 hover:bg-[#222938]"
                >
                  <span className="flex items-center gap-2">
                    <PanelRight className="w-3.5 h-3.5 text-slate-300" />
                    <span>Inspetor de Propriedades</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {rightPanelOpen ? 'Visível' : 'Oculto'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="menu-swap-panels"
                  onClick={onToggleSwapSidePanels}
                  className="flex items-center justify-between px-2 py-1.5 rounded text-slate-200 hover:bg-[#222938]"
                >
                  <span className="flex items-center gap-2">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-300" />
                    <span>Inverter lado dos painéis</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {swapSidePanels ? 'Invertido' : 'Padrão'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="menu-reset-layout"
                  onClick={() => {
                    onResetLayout();
                    setOpenMenu('none');
                  }}
                  className="flex items-center gap-2 px-2 py-1.5 rounded text-amber-300 hover:bg-[#222938] mt-0.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar layout padrão</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onExport}
          data-testid="btn-export-mfs"
          className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1b202b] hover:bg-[#232937] border border-[#2a3242] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
          title="Exportar projeto editável no formato .mfs"
        >
          <Download className="w-3.5 h-3.5 text-amber-400" />
          <span>.mfs</span>
        </button>

        <button
          type="button"
          onClick={onOpenExportModal}
          data-testid="btn-open-export"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300"
          title="Exportar para Jogos, Web (GLB/GLTF) ou Imagens (PNG/WebP)"
        >
          <PackageOpen className="w-3.5 h-3.5" />
          <span>Exportar</span>
        </button>

        <button
          type="button"
          onClick={onToggleAiLab}
          data-testid="btn-open-ai-lab"
          aria-pressed={aiLabOpen}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
            aiLabOpen
              ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
              : 'text-slate-200 bg-[#1b202b] hover:bg-[#232937] border-[#2a3242]'
          }`}
          title="Abrir AI LAB (ferramentas de geração e análise 3D por IA)"
        >
          <Cpu className="w-3.5 h-3.5 text-amber-300" />
          <span>AI Lab</span>
          {aiLabProcessingCount > 0 ? (
            <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
          ) : aiLabReadyCount > 0 ? (
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          ) : null}
        </button>

        <button
          type="button"
          onClick={onOpenLearning}
          data-testid="btn-open-learning"
          aria-pressed={tutorialActive}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
            tutorialActive
              ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
              : 'text-slate-200 bg-[#1b202b] hover:bg-[#232937] border-[#2a3242]'
          }`}
          title="Abrir Central de Aprendizagem, Busca e Tutoriais Interativos"
        >
          <GraduationCap className="w-3.5 h-3.5 text-sky-300" />
          <span>Aprender</span>
        </button>
      </div>
    </header>
  );
};
