import React, { useState } from 'react';
import { Accessibility, Box, Layers, Sparkles, X } from 'lucide-react';
import type { AssetCategoryId, EntityTemplateId, StudioMode } from '../types/voxel';
import { listAssetCategories } from '../assets/registry';
import { listEntityTemplates } from '../entity/entityTemplates';
import type { CreateProjectOptions } from '../project/mfsFormat';

interface NewProjectModalProps {
  visible: boolean;
  defaultAssetType: AssetCategoryId;
  onClose: () => void;
  onCreate: (options: CreateProjectOptions) => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  visible,
  defaultAssetType,
  onClose,
  onCreate,
}) => {
  const [studioMode, setStudioMode] = useState<StudioMode>('entity');
  const [projectName, setProjectName] = useState<string>('');
  const [selectedAssetType, setSelectedAssetType] =
    useState<AssetCategoryId>(defaultAssetType);
  const [selectedEntityType, setSelectedEntityType] =
    useState<EntityTemplateId>('humanoid');

  if (!visible) return null;

  const assetCategories = listAssetCategories();
  const entityTemplates = listEntityTemplates();
  const activeEntityTemplate =
    entityTemplates.find((t) => t.id === selectedEntityType) ?? entityTemplates[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (studioMode === 'entity') {
      const fallbackName =
        selectedEntityType === 'humanoid' ? 'Novo Humanoide' : 'Nova Entidade';
      onCreate({
        studioMode: 'entity',
        entityType: selectedEntityType,
        assetType: 'character',
        projectName: projectName.trim() || fallbackName,
      });
    } else {
      onCreate({
        studioMode: 'asset',
        assetType: selectedAssetType,
        projectName: projectName.trim() || 'Novo Ativo',
      });
    }
    setProjectName('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl bg-[#161a23] border border-[#2a3242] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#252c3b] shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h2
              id="new-project-modal-title"
              className="text-sm font-semibold text-slate-100"
            >
              Criar Novo Projeto
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
          {/* Studio Mode Selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="mode-select-entity"
              onClick={() => setStudioMode('entity')}
              className={`p-3 rounded-md border text-left transition-colors flex items-start gap-2.5 ${
                studioMode === 'entity'
                  ? 'bg-amber-500/12 border-amber-500/60 text-slate-100'
                  : 'bg-[#1b202b] border-[#293142] text-slate-300 hover:border-[#39455c]'
              }`}
            >
              <Accessibility className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold">Entity Studio</div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Entidades articuladas com esqueleto, pivôs, partes independentes e
                  pontos de conexão.
                </p>
              </div>
            </button>

            <button
              type="button"
              data-testid="mode-select-asset"
              onClick={() => setStudioMode('asset')}
              className={`p-3 rounded-md border text-left transition-colors flex items-start gap-2.5 ${
                studioMode === 'asset'
                  ? 'bg-amber-500/12 border-amber-500/60 text-slate-100'
                  : 'bg-[#1b202b] border-[#293142] text-slate-300 hover:border-[#39455c]'
              }`}
            >
              <Box className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold">Asset Studio</div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Armas, ferramentas, armaduras, móveis, estruturas e objetos voxel
                  gerais.
                </p>
              </div>
            </button>
          </div>

          {/* Project Name */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="new-project-name"
              className="text-xs font-medium text-slate-300"
            >
              Nome do Projeto
            </label>
            <input
              id="new-project-name"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              maxLength={64}
              placeholder={
                studioMode === 'entity'
                  ? selectedEntityType === 'humanoid'
                    ? 'Ex: Guardião da Fronteira'
                    : 'Ex: Entidade Customizada'
                  : 'Ex: Espada Rúnica'
              }
              className="bg-[#11141a] border border-[#2a3140] focus:border-amber-500 focus:outline-none rounded px-3 py-2 text-xs text-slate-100"
            />
          </div>

          {/* Archetype / Category List */}
          {studioMode === 'entity' ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">
                  Arquétipo de Entidade
                </span>
                <span className="text-[11px] text-slate-400">
                  Base extensível para múltiplos esqueletos
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {entityTemplates.map((tpl) => {
                  const selected = selectedEntityType === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={!tpl.implemented}
                      data-testid={`entity-tpl-${tpl.id}`}
                      onClick={() => setSelectedEntityType(tpl.id)}
                      className={`p-2.5 rounded border text-left transition-colors flex flex-col gap-1 ${
                        !tpl.implemented
                          ? 'bg-[#131720] border-[#222836] text-slate-500 opacity-60 cursor-not-allowed'
                          : selected
                            ? 'bg-amber-500/15 border-amber-500 text-slate-100'
                            : 'bg-[#1a1f29] border-[#283040] text-slate-200 hover:border-[#3a465e]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold">{tpl.label}</span>
                        {!tpl.implemented && (
                          <span className="text-[10px] text-slate-500">Em breve</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                        {tpl.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeEntityTemplate?.id === 'humanoid' && (
                <div className="bg-[#11151d] border border-[#252d3d] rounded p-3 text-[11px] text-slate-300 leading-relaxed flex items-start gap-2">
                  <Layers className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-100">
                      Boneco Humanoide Articulado (pose T neutra):
                    </strong>{' '}
                    Cria imediatamente um boneco voxel articulado com cabeça, pescoço,
                    tronco, quadril, braços e pernas simétricos. Clique diretamente em
                    qualquer parte na viewport para esculpir de forma isolada e testar
                    articulações.
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-slate-300">
                Categoria do Ativo
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                {assetCategories.map((cat) => {
                  const selected = selectedAssetType === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      data-testid={`asset-cat-${cat.id}`}
                      onClick={() => setSelectedAssetType(cat.id)}
                      className={`p-2 rounded border text-left transition-colors ${
                        selected
                          ? 'bg-amber-500/15 border-amber-500 text-slate-100'
                          : 'bg-[#1a1f29] border-[#283040] text-slate-200 hover:border-[#3a465e]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{cat.shortLabel}</div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {cat.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#252c3b] bg-[#131720] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs font-medium text-slate-300 bg-[#1c222e] hover:bg-[#252c3b] border border-[#2c3446]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            data-testid="confirm-new-project-btn"
            className="px-4 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors"
          >
            {studioMode === 'entity'
              ? `Criar ${activeEntityTemplate?.shortLabel ?? 'Entidade'}`
              : 'Criar Ativo'}
          </button>
        </div>
      </form>
    </div>
  );
};
