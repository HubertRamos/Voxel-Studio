import React from 'react';
import {
  Box,
  CopyPlus,
  Download,
  FilePlus2,
  FolderOpen,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';

interface TopBarProps {
  projectName: string;
  onProjectNameChange: (name: string) => void;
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
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onProjectNameChange,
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
}) => {
  return (
    <header className="h-12 shrink-0 bg-[#14171f] border-b border-[#252b38] px-3 flex items-center justify-between gap-3 select-none">
      {/* Brand + Editable Project Name */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <span className="w-7 h-7 rounded bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <Box className="w-4 h-4" />
          </span>
          <span className="text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap">
            MYTHFORGE VOXEL STUDIO
          </span>
        </div>

        <span className="text-slate-600 select-none" aria-hidden="true">
          /
        </span>

        <div className="flex items-center gap-1.5 min-w-0">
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
            className="bg-[#1b202b] border border-[#2a3140] focus:border-amber-500 focus:outline-none rounded px-2.5 py-1 text-xs font-medium text-slate-100 w-44 truncate transition-colors"
          />
          {isDirty && (
            <span
              className="text-xs text-amber-400 whitespace-nowrap"
              title="Alterações não salvas"
            >
              (modificado)
            </span>
          )}
        </div>
      </div>

      {/* File & History Actions */}
      <nav aria-label="Ações do projeto" className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onNew}
          data-testid="btn-new-project"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1c212c] hover:bg-[#252b39] border border-[#2b3344] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
          title="Criar projeto vazio"
        >
          <FilePlus2 className="w-3.5 h-3.5 text-slate-300" />
          <span>Novo</span>
        </button>

        <button
          type="button"
          onClick={onOpen}
          data-testid="btn-open-project"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1c212c] hover:bg-[#252b39] border border-[#2b3344] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
          title="Abrir projeto salvo ou importar arquivo .mfs"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-300" />
          <span>Abrir</span>
        </button>

        <button
          type="button"
          onClick={onDuplicateProject}
          data-testid="btn-duplicate-project"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1c212c] hover:bg-[#252b39] border border-[#2b3344] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
          title="Criar uma cópia deste projeto"
        >
          <CopyPlus className="w-3.5 h-3.5 text-slate-300" />
          <span className="hidden lg:inline">Duplicar</span>
        </button>

        <button
          type="button"
          onClick={onSave}
          data-testid="btn-save-project"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1c212c] hover:bg-[#252b39] border border-[#2b3344] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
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
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1c212c] hover:bg-[#252b39] border border-[#2b3344] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Desfazer</span>
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          data-testid="btn-redo"
          aria-label="Refazer"
          title="Refazer (Ctrl+Shift+Z)"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#1c212c] hover:bg-[#252b39] border border-[#2b3344] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <Redo2 className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Refazer</span>
        </button>

        <div className="w-px h-5 bg-[#2a3140] mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={onExport}
          data-testid="btn-export-mfs"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300"
          title="Exportar modelo no formato .mfs"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar .mfs</span>
        </button>
      </nav>
    </header>
  );
};
