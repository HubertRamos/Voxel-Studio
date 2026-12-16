import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  GraduationCap,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { HUMANOID_TUTORIAL } from '../tutorial/humanoidTutorial';
import {
  FREE_LEARNING_CONCEPTS,
  LEARNING_CATALOG,
} from '../tutorial/learningCatalog';
import type { TutorialPersistedState } from '../tutorial/types';
import { StepIllustration } from './StepIllustration';

interface LearningCenterModalProps {
  visible: boolean;
  initialTab: 'tutorials' | 'free';
  selectedConceptId: string | null;
  tutorialState: TutorialPersistedState;
  onClose: () => void;
  onStartTutorial: (tutorialId?: string) => void;
  onRestartTutorial: (tutorialId?: string) => void;
  onSelectConcept: (conceptId: string) => void;
}

type CatalogFilter =
  | 'all'
  | 'Primeiros Passos'
  | 'Entity Studio · Humanoid'
  | 'Acabamento & Exportação';

export const LearningCenterModal: React.FC<LearningCenterModalProps> = ({
  visible,
  initialTab,
  selectedConceptId,
  tutorialState,
  onClose,
  onStartTutorial,
  onRestartTutorial,
  onSelectConcept,
}) => {
  const [tab, setTab] = useState<'tutorials' | 'free'>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<CatalogFilter>('all');

  React.useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [initialTab, visible]);

  const activeConcept = useMemo(() => {
    return (
      FREE_LEARNING_CONCEPTS.find((c) => c.id === selectedConceptId) ??
      FREE_LEARNING_CONCEPTS[0]
    );
  }, [selectedConceptId]);

  const filteredCatalog = useMemo(() => {
    if (categoryFilter === 'all') return LEARNING_CATALOG;
    return LEARNING_CATALOG.filter((item) => item.category === categoryFilter);
  }, [categoryFilter]);

  if (!visible) return null;

  const completedCount = tutorialState.completedStepIds.length;
  const totalSteps = HUMANOID_TUTORIAL.steps.length;
  const hasSavedProgress =
    tutorialState.activeTutorialId === HUMANOID_TUTORIAL.id &&
    (tutorialState.currentStepIndex > 0 || completedCount > 0);
  const isFinished = tutorialState.finishedTutorials.includes(HUMANOID_TUTORIAL.id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="learning-center-title"
      data-testid="learning-center-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] bg-[#151922] border border-[#2a3242] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#252c3b] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-5 h-5 text-amber-400" />
            <div>
              <h2
                id="learning-center-title"
                className="text-base font-semibold text-slate-100"
              >
                Central de Aprendizagem · MYTHFORGE VOXEL STUDIO
              </h2>
              <p className="text-xs text-slate-400">
                Aprenda praticando diretamente dentro do editor ou consulte guias rápidos a qualquer momento.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-learning-center-btn"
            onClick={onClose}
            aria-label="Fechar Central de Aprendizagem"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-5 pt-2.5 border-b border-[#252c3b] bg-[#12161f] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="learning-tab-tutorials"
              onClick={() => setTab('tutorials')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === 'tutorials'
                  ? 'border-amber-500 text-amber-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Tutoriais Guiados</span>
            </button>
            <button
              type="button"
              data-testid="learning-tab-free"
              onClick={() => setTab('free')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === 'free'
                  ? 'border-sky-400 text-sky-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Aprendizagem Livre (Conceitos)</span>
            </button>
          </div>

          <div className="text-xs text-slate-400 font-mono-tabular pb-2 hidden sm:block">
            Progresso Humanoid: {completedCount}/{totalSteps} etapas
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {tab === 'tutorials' ? (
            <div className="flex flex-col gap-5">
              {/* Featured Interactive Tutorial */}
              <section
                aria-label="Tutorial interativo em destaque"
                className="rounded-lg bg-[#191f2b] border border-amber-500/40 p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="text-xs text-amber-300 font-medium">
                    Entity Studio · Humanoid · {totalSteps} etapas interativas · ~{HUMANOID_TUTORIAL.estimatedMinutes} min
                  </div>
                  <h3 className="text-base font-semibold text-slate-100">
                    {HUMANOID_TUTORIAL.title}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                    {HUMANOID_TUTORIAL.subtitle}
                  </p>

                  {hasSavedProgress && (
                    <div className="flex items-center gap-2 text-xs text-emerald-300 mt-1 font-mono-tabular">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isFinished
                          ? 'Tutorial concluído! Você pode revisar ou reiniciar quando quiser.'
                          : `Progresso salvo na Etapa ${tutorialState.currentStepIndex + 1} de ${totalSteps} (${completedCount} concluída(s)).`}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {hasSavedProgress && (
                    <button
                      type="button"
                      data-testid="restart-humanoid-tutorial-btn"
                      onClick={() => onRestartTutorial(HUMANOID_TUTORIAL.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-medium text-slate-200 bg-[#222938] hover:bg-[#2c3548] border border-[#354057] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reiniciar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="start-humanoid-tutorial-btn"
                    onClick={() => onStartTutorial(HUMANOID_TUTORIAL.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      {hasSavedProgress && !isFinished
                        ? `Continuar (Etapa ${tutorialState.currentStepIndex + 1})`
                        : 'Iniciar Tutorial'}
                    </span>
                  </button>
                </div>
              </section>

              {/* Category Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-300">
                  Trilha de Aprendizagem por Categoria
                </h3>
                <div className="flex flex-wrap items-center gap-1 bg-[#11151d] p-1 rounded border border-[#232a38]">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'Primeiros Passos', label: 'Primeiros Passos' },
                      { id: 'Entity Studio · Humanoid', label: 'Humanoid' },
                      { id: 'Acabamento & Exportação', label: 'Pintura & Exportação' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCategoryFilter(f.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        categoryFilter === f.id
                          ? 'bg-[#222938] text-amber-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Curriculum List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredCatalog.map((item) => (
                  <div
                    key={item.id}
                    data-testid={`catalog-item-${item.id}`}
                    className="p-3 rounded-md bg-[#181c26] border border-[#262e3e] hover:border-[#374359] transition-colors flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="text-[11px] text-slate-400">
                        {item.category} · {item.durationLabel}
                      </div>
                      <h4 className="text-xs font-semibold text-slate-100 mt-1">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {item.summary}
                      </p>
                    </div>
                    <div className="flex items-center justify-end">
                      {item.kind === 'interactive' && item.tutorialId ? (
                        <button
                          type="button"
                          onClick={() => onStartTutorial(item.tutorialId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold text-amber-300 bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/35 whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          <span>Praticar no Editor</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (item.freeConceptId) {
                              onSelectConcept(item.freeConceptId);
                            }
                            setTab('free');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 whitespace-nowrap"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>Ver Explicação</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Free Learning Mode */
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 flex flex-col gap-1.5">
                <div className="text-xs font-semibold text-slate-300 mb-1">
                  Escolha uma dúvida ou ferramenta
                </div>
                {FREE_LEARNING_CONCEPTS.map((concept) => {
                  const selected = concept.id === activeConcept.id;
                  return (
                    <button
                      key={concept.id}
                      type="button"
                      data-testid={`free-concept-${concept.id}`}
                      onClick={() => onSelectConcept(concept.id)}
                      className={`p-2.5 rounded text-left border transition-colors ${
                        selected
                          ? 'bg-sky-500/12 border-sky-400/50 text-slate-100'
                          : 'bg-[#181c26] border-[#262e3e] text-slate-300 hover:border-[#39455e]'
                      }`}
                    >
                      <div className="text-[10px] text-slate-400">
                        {concept.category}
                      </div>
                      <div className="text-xs font-semibold mt-0.5">
                        {concept.question}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-7">
                <article
                  data-testid="free-concept-detail"
                  className="p-4 rounded-lg bg-[#181c26] border border-[#283142] flex flex-col gap-3"
                >
                  <div>
                    <div className="text-[11px] text-sky-300 font-medium">
                      {activeConcept.category}
                    </div>
                    <h3 className="text-base font-semibold text-slate-100 mt-0.5">
                      {activeConcept.title}
                    </h3>
                  </div>

                  <StepIllustration kind={activeConcept.illustrationId} />

                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeConcept.answer}
                  </p>

                  <div className="rounded bg-[#11151d] border border-[#242c3b] p-3 flex flex-col gap-1.5 text-xs">
                    <div>
                      <span className="font-semibold text-amber-300">Dica prática: </span>
                      <span className="text-slate-300">{activeConcept.practicalTip}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-sky-300">Onde encontrar: </span>
                      <span className="text-slate-300">{activeConcept.whereInEditor}</span>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
