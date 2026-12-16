import React from 'react';
import {
  BookOpen,
  Boxes,
  Compass,
  FolderOpen,
  GraduationCap,
  Layers,
  MousePointer2,
  Paintbrush,
  Play,
  Plus,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { STARTER_EXAMPLES, type StarterExampleId } from '../ui/starterExamples';
import type { ExperienceMode } from '../ui/workspacePreferences';

interface WelcomeStartModalProps {
  visible: boolean;
  experienceMode: ExperienceMode;
  savedProjectCount: number;
  onChangeExperienceMode: (mode: ExperienceMode) => void;
  onCreateProject: () => void;
  onOpenProject: () => void;
  onLoadExample: (exampleId: StarterExampleId) => void;
  onOpenLearningCenter: () => void;
  onStartFirstTutorial: () => void;
  onSkip: () => void;
}

const EXAMPLE_ACCENT: Record<StarterExampleId, string> = {
  example_sword: 'border-sky-500/35 hover:border-sky-400/70',
  example_watchtower: 'border-amber-500/35 hover:border-amber-400/70',
  example_humanoid: 'border-emerald-500/35 hover:border-emerald-400/70',
};

export const WelcomeStartModal: React.FC<WelcomeStartModalProps> = ({
  visible,
  experienceMode,
  savedProjectCount,
  onChangeExperienceMode,
  onCreateProject,
  onOpenProject,
  onLoadExample,
  onOpenLearningCenter,
  onStartFirstTutorial,
  onSkip,
}) => {
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-hub-title"
      data-testid="welcome-start-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#141821] border border-[#2a3345] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-[#242c3b] bg-[#10131b] flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0 mt-0.5">
              <Boxes className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2
                id="welcome-hub-title"
                className="text-base font-bold tracking-tight text-slate-100"
              >
                Bem-vindo ao MYTHFORGE VOXEL STUDIO
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 max-w-2xl leading-relaxed">
                Crie blocos de dimensões livres, pinte faces ou células pixel-art, monte personagens articulados com esqueleto 3D e exporte em <code className="text-amber-300">.mfs</code> e <code className="text-amber-300">.glb</code>.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="welcome-close-btn"
            onClick={onSkip}
            aria-label="Fechar tela inicial"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#212836] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 flex flex-col gap-6">
          {/* Experience Mode Choice */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#222938]">
            <div>
              <div className="text-xs font-semibold text-slate-200">
                Como você prefere a interface hoje?
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Todas as ferramentas continuam disponíveis nos dois modos — você pode alternar em Layout quando quiser.
              </p>
            </div>

            <div className="inline-flex rounded-md bg-[#0e1118] border border-[#252d3d] p-0.5 shrink-0">
              <button
                type="button"
                data-testid="welcome-mode-beginner"
                onClick={() => onChangeExperienceMode('beginner')}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                  experienceMode === 'beginner'
                    ? 'bg-amber-500 text-[#11141a]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Guiado (Iniciante)
              </button>
              <button
                type="button"
                data-testid="welcome-mode-advanced"
                onClick={() => onChangeExperienceMode('advanced')}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                  experienceMode === 'advanced'
                    ? 'bg-sky-500 text-[#0c1118]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Compacto (Avançado)
              </button>
            </div>
          </div>

          {/* 4 Direct Start Actions */}
          <section aria-label="Ações iniciais rápidas" className="flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Comece em um clique
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                data-testid="welcome-action-create"
                onClick={onCreateProject}
                className="p-3.5 rounded-md bg-[#181e2a] hover:bg-[#1e2636] border border-amber-500/40 text-left transition-colors flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <Plus className="w-4 h-4 text-amber-400" />
                  <span className="text-[10px] font-mono-tabular text-amber-300">Novo</span>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-100">Criar projeto</div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    Escolha objeto livre, arma, estrutura ou personagem humanoide.
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="welcome-action-open"
                onClick={onOpenProject}
                className="p-3.5 rounded-md bg-[#181e2a] hover:bg-[#1e2636] border border-[#2a3346] hover:border-[#3c4a66] text-left transition-colors flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <FolderOpen className="w-4 h-4 text-sky-400" />
                  <span className="text-[10px] font-mono-tabular text-slate-400">
                    {savedProjectCount} salvo(s)
                  </span>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-100">Abrir projeto</div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    Retome projetos salvos localmente ou importe um arquivo .mfs.
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="welcome-action-tutorial"
                onClick={onStartFirstTutorial}
                className="p-3.5 rounded-md bg-[#181e2a] hover:bg-[#1e2636] border border-emerald-500/35 hover:border-emerald-400/70 text-left transition-colors flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <Play className="w-4 h-4 text-emerald-400" />
                  <span className="text-[10px] font-mono-tabular text-emerald-300">~2 min</span>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-100">Praticar agora</div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    Tutorial interativo real: crie seu primeiro bloco na viewport 3D.
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="welcome-action-learning"
                onClick={onOpenLearningCenter}
                className="p-3.5 rounded-md bg-[#181e2a] hover:bg-[#1e2636] border border-[#2a3346] hover:border-[#3c4a66] text-left transition-colors flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <GraduationCap className="w-4 h-4 text-violet-400" />
                  <span className="text-[10px] font-mono-tabular text-slate-400">6 módulos</span>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-100">Continuar aprendendo</div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    Abra a Central de Aprendizagem com busca, guias e 8 tutoriais.
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Explore Real Examples */}
          <section aria-label="Explorar exemplos prontos" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Explorar exemplos prontos (100% editáveis)</span>
              </h3>
              <span className="text-[11px] text-slate-500">
                Abre um modelo real na cena para testar pintura, dimensões ou esqueleto
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {STARTER_EXAMPLES.map((example) => (
                <button
                  key={example.id}
                  type="button"
                  data-testid={`welcome-example-${example.id}`}
                  onClick={() => onLoadExample(example.id)}
                  className={`p-3.5 rounded-md bg-[#171c27] border transition-colors text-left flex flex-col justify-between gap-2 ${EXAMPLE_ACCENT[example.id]}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span>{example.categoryLabel}</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-100 mt-1">
                      {example.title}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      {example.description}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-1.5 leading-snug">
                      {example.highlights}
                    </p>
                  </div>
                  <div className="text-[11px] font-semibold text-amber-300 flex items-center gap-1">
                    <span>Abrir exemplo no editor</span>
                    <span aria-hidden="true">→</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Compact 3-Column Orientation Guide */}
          <section
            aria-label="Como se orientar no Studio"
            className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-[#222938]"
          >
            <div className="flex items-start gap-2.5">
              <Compass className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Navegação na Viewport 3D
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Botão direito gira a câmera · Botão do meio (ou Shift + direito) arrasta · Scroll aproxima · Tecla <kbd className="px-1 py-0.5 rounded bg-[#0e1118] border border-[#2a3244] text-slate-200">F</kbd> centraliza o modelo.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="flex flex-col gap-0.5 shrink-0 mt-0.5">
                <Paintbrush className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  5 Categorias na Esquerda
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Alterne entre <strong>Modelagem</strong>, <strong>Pintura</strong>, <strong>Anatomia</strong>, <strong>Cena</strong> e <strong>Arquivos</strong>. Recolha ou redimensione os painéis para ganhar área 3D.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="flex items-center gap-1 shrink-0 mt-0.5 text-emerald-400">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Ajuda Contextual (?)
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Clique no ícone <strong>?</strong> ao lado das ferramentas para ver o que ela faz, quando usar, exemplos práticos e abrir o tutorial ligado a ela.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#242c3b] bg-[#10131b] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MousePointer2 className="w-3.5 h-3.5 text-slate-500" />
              Atalhos: B Construir · S Selecionar · P Pintar · W/E/R Transformar
            </span>
            <span className="hidden md:inline-flex items-center gap-1">
              <UserRound className="w-3.5 h-3.5 text-slate-500" />
              <BookOpen className="w-3.5 h-3.5 text-slate-500" />
              Você pode reabrir esta tela em Arquivo → Tela Inicial
            </span>
          </div>

          <button
            type="button"
            data-testid="welcome-skip-btn"
            onClick={onSkip}
            className="px-4 py-1.5 rounded text-xs font-semibold bg-[#222a3a] hover:bg-[#2c374d] text-slate-100 border border-[#35425c] transition-colors whitespace-nowrap"
          >
            Pular introdução e ir para o editor
          </button>
        </div>
      </div>
    </div>
  );
};
