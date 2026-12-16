import React, { useRef } from 'react';
import { CopyPlus, FolderOpen, Trash2, Upload, X } from 'lucide-react';
import type { MfsProjectFile, SavedProjectRecord } from '../types/voxel';
import { getAssetCategory } from '../assets/registry';

interface OpenProjectModalProps {
  visible: boolean;
  savedProjects: SavedProjectRecord[];
  onClose: () => void;
  onSelectSaved: (project: MfsProjectFile, label: string) => void;
  onDuplicateSaved: (record: SavedProjectRecord) => void;
  onDeleteSaved: (projectId: string) => void;
  onImportMfsFile: (file: File) => void;
}

export const OpenProjectModal: React.FC<OpenProjectModalProps> = ({
  visible,
  savedProjects,
  onClose,
  onSelectSaved,
  onDuplicateSaved,
  onDeleteSaved,
  onImportMfsFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-project-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg bg-[#161a23] border border-[#2a3242] rounded-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#252c3b]">
          <h2 id="open-project-title" className="text-sm font-semibold text-slate-100">
            Abrir Projeto ou Importar .mfs
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4">
          {/* Import .mfs from file */}
          <div className="flex items-center justify-between gap-3 p-3 rounded bg-[#1b202b] border border-[#2a3242]">
            <div>
              <div className="text-xs font-semibold text-slate-100">
                Importar arquivo .mfs
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Carregue um modelo salvo no formato MYTHFORGE (.mfs).
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mfs,.json,application/json"
              data-testid="import-mfs-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportMfsFile(file);
                }
                e.target.value = '';
              }}
              aria-label="Selecionar arquivo .mfs"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Escolher .mfs</span>
            </button>
          </div>

          {/* Local saved projects */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-2">
              Projetos Salvos Localmente
            </h3>
            {savedProjects.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-[#272e3d] rounded">
                Nenhum projeto salvo localmente ainda. Use "Salvar" na barra superior.
              </p>
            ) : (
              <ul className="max-h-64 overflow-y-auto flex flex-col gap-1.5">
                {savedProjects.map((record) => {
                  const categoryLabel = getAssetCategory(record.assetType).shortLabel;
                  const entityInfo = record.data.metadata?.entity;
                  return (
                    <li
                      key={record.projectId}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-[#1a1f29] border border-[#272f3e]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {record.projectName}
                          </span>
                          {entityInfo?.studioMode === 'entity' && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-[10px] font-semibold text-sky-300 shrink-0">
                              Entity ({entityInfo.components.length})
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-tabular">
                          {categoryLabel} · {record.voxelCount} blocos ·{' '}
                          {new Date(record.updatedAt).toLocaleString('pt-BR')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectSaved(record.data, 'Armazenamento local')
                          }
                          aria-label={`Abrir ${record.projectName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-slate-100 bg-[#252d3d] hover:bg-[#313b50] transition-colors"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Abrir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateSaved(record)}
                          aria-label={`Duplicar ${record.projectName}`}
                          title="Duplicar projeto salvo"
                          className="p-1.5 rounded text-slate-300 hover:text-amber-300 hover:bg-[#252d3d] transition-colors"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSaved(record.projectId)}
                          aria-label={`Excluir ${record.projectName}`}
                          className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
