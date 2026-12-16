import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  GraduationCap,
  Keyboard,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ALL_INTERACTIVE_TUTORIALS } from '../tutorial/interactiveTutorials';
import {
  FREE_LEARNING_CONCEPTS,
  LEARNING_ARTICLES,
  LEARNING_MODULES,
  searchLearningContent,
} from '../tutorial/learningCatalog';
import type {
  LearningModuleId,
  TutorialPersistedState,
} from '../tutorial/types';
import type { LearningModalTab } from '../tutorial/useTutorial';
import { StepIllustration } from './StepIllustration';

interface LearningCenterModalProps {
  visible: boolean;
  initialTab: LearningModalTab;
  selectedConceptId: string | null;
  selectedArticleId?: string | null;
  tutorialState: TutorialPersistedState;
  onClose: () => void;
  onStartTutorial: (tutorialId?: string) => void;
  onRestartTutorial: (tutorialId?: string) => void;
  onSelectConcept: (conceptId: string) => void;
  onSelectArticle?: (articleId: string) => void;
}

const QUICK_SEARCH_PROMPTS = [
  'Como pintar um bloco?',
  'Como mudar o tamanho?',
  'Como criar um personagem?',
  'Como exportar?',
  'Como salvar?',
];

const SHORTCUT_REFERENCE: Array<{ key: string; label: string; group: string }> = [
  { key: 'B', label: 'Construir blocos', group: 'Modelagem' },
  { key: 'S', label: 'Selecionar blocos', group: 'Modelagem' },
  { key: 'W', label: 'Mover 3D (Gizmo)', group: 'Transformação' },
  { key: 'E', label: 'Girar 3D (Gizmo)', group: 'Transformação' },
  { key: 'R', label: 'Escalar 3D (Gizmo)', group: 'Transformação' },
  { key: 'Q', label: 'Apagar bloco', group: 'Modelagem' },
  { key: 'G', label: 'Mover bloco na grade', group: 'Edição' },
  { key: 'T', label: 'Redimensionar face', group: 'Edição' },
  { key: 'V', label: 'Subdividir bloco', group: 'Edição' },
  { key: 'U', label: 'Unir blocos', group: 'Edição' },
  { key: 'D', label: 'Duplicar seleção', group: 'Edição' },
  { key: 'X', label: 'Espelhar seleção', group: 'Edição' },
  { key: 'P', label: 'Pintar (célula / face / bloco)', group: 'Pintura' },
  { key: 'I', label: 'Conta-gotas de cor', group: 'Pintura' },
  { key: 'F', label: 'Enquadrar modelo na câmera', group: 'Viewport' },
  { key: 'L', label: 'Alternar espaço Local / Global', group: 'Transformação' },
  { key: 'M', label: 'Seleção retangular (Marquee)', group: 'Seleção' },
  { key: 'Ctrl+Z', label: 'Desfazer ação', group: 'Histórico' },
  { key: 'Ctrl+Shift+Z', label: 'Refazer ação', group: 'Histórico' },
  { key: 'Ctrl+S', label: 'Salvar projeto localmente', group: 'Arquivo' },
];

export const LearningCenterModal: React.FC<LearningCenterModalProps> = ({
  visible,
  initialTab,
  selectedConceptId,
  selectedArticleId,
  tutorialState,
  onClose,
  onStartTutorial,
  onRestartTutorial,
  onSelectConcept,
  onSelectArticle,
}) => {
  const [tab, setTab] = useState<LearningModalTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeModuleId, setActiveModuleId] = useState<LearningModuleId>(
    'mod_1_primeiros_passos',
  );
  const [localArticleId, setLocalArticleId] = useState<string>(
    selectedArticleId ?? LEARNING_ARTICLES[0].id,
  );

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [initialTab, visible]);

  useEffect(() => {
    if (selectedArticleId) {
      const found = LEARNING_ARTICLES.find((a) => a.id === selectedArticleId);
      if (found) {
        setLocalArticleId(found.id);
        setActiveModuleId(found.moduleId);
      }
    }
  }, [selectedArticleId]);

  const activeArticle = useMemo(() => {
    return (
      LEARNING_ARTICLES.find((a) => a.id === localArticleId) ??
      LEARNING_ARTICLES[0]
    );
  }, [localArticleId]);

  const moduleArticles = useMemo(() => {
    return LEARNING_ARTICLES.filter((a) => a.moduleId === activeModuleId);
  }, [activeModuleId]);

  const activeConcept = useMemo(() => {
    return (
      FREE_LEARNING_CONCEPTS.find((c) => c.id === selectedConceptId) ??
      FREE_LEARNING_CONCEPTS[0]
    );
  }, [selectedConceptId]);

  const searchResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return null;
    return searchLearningContent(trimmed);
  }, [searchQuery]);

  if (!visible) return null;

  const finishedCount = tutorialState.finishedTutorials.length;
  const totalTutorials = ALL_INTERACTIVE_TUTORIALS.length;

  const handleOpenArticle = (articleId: string) => {
    const found = LEARNING_ARTICLES.find((a) => a.id === articleId);
    if (!found) return;
    setActiveModuleId(found.moduleId);
    setLocalArticleId(found.id);
    onSelectArticle?.(found.id);
    setSearchQuery('');
    setTab('modules');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="learning-center-title"
      data-testid="learning-center-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-5xl h-[88vh] bg-[#151922] border border-[#2a3242] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#252c3b] bg-[#11151d] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <GraduationCap className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2
                id="learning-center-title"
                className="text-base font-semibold text-slate-100 truncate"
              >
                Central de Aprendizagem · MYTHFORGE VOXEL STUDIO
              </h2>
              <p className="text-xs text-slate-400 truncate">
                6 módulos completos, busca instantânea de dúvidas e {totalTutorials} tutoriais interativos reais no editor.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-learning-center-btn"
            onClick={onClose}
            aria-label="Fechar Central de Aprendizagem"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar + Quick Prompts */}
        <div className="px-5 py-3 border-b border-[#252c3b] bg-[#131720] flex flex-col gap-2 shrink-0">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              data-testid="learning-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Busque uma dúvida, ferramenta ou tutorial (ex.: Como pintar um bloco?, Como exportar?, esqueleto...)"
              aria-label="Buscar na Central de Aprendizagem"
              className="w-full pl-9 pr-9 py-2 rounded-md bg-[#0e1118] border border-[#2a3346] focus:border-amber-500 focus:outline-none text-xs text-slate-100 placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 p-0.5 rounded text-slate-400 hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500">Perguntas frequentes:</span>
            {QUICK_SEARCH_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setSearchQuery(prompt)}
                className="px-2 py-0.5 rounded bg-[#1a202d] hover:bg-[#232c3d] text-slate-300 border border-[#283145] transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Mode Switcher Tabs (hidden while showing search results) */}
        {!searchResults && (
          <div className="px-5 pt-2 border-b border-[#252c3b] bg-[#12161f] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto">
              <button
                type="button"
                data-testid="learning-tab-modules"
                onClick={() => setTab('modules')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  tab === 'modules'
                    ? 'border-amber-500 text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Módulos de Estudo (1–6)</span>
              </button>
              <button
                type="button"
                data-testid="learning-tab-tutorials"
                onClick={() => setTab('tutorials')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  tab === 'tutorials'
                    ? 'border-emerald-400 text-emerald-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Tutoriais Interativos ({totalTutorials})</span>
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
                <Keyboard className="w-3.5 h-3.5" />
                <span>Conceitos & Atalhos</span>
              </button>
            </div>

            <div className="text-xs text-slate-400 font-mono-tabular pb-2 hidden md:block">
              Tutoriais concluídos: {finishedCount}/{totalTutorials}
            </div>
          </div>
        )}

        {/* Main Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {searchResults ? (
            /* Live Search Results */
            <div data-testid="learning-search-results" className="flex flex-col gap-5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-slate-300">
                  Resultados para <strong className="text-amber-300">“{searchQuery}”</strong>:{' '}
                  {searchResults.tutorials.length} tutorial(is) e {searchResults.articles.length} guia(s)
                </div>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-sky-300 hover:underline"
                >
                  Voltar aos módulos
                </button>
              </div>

              {searchResults.tutorials.length === 0 &&
                searchResults.articles.length === 0 && (
                  <div className="p-6 rounded-md bg-[#181c26] border border-[#262e3e] text-center">
                    <p className="text-sm font-medium text-slate-200">
                      Nenhum resultado encontrado para “{searchQuery}”.
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Tente termos como “bloco”, “pintar”, “célula”, “tamanho”, “personagem”, “esqueleto”, “salvar” ou “exportar”.
                    </p>
                  </div>
                )}

              {searchResults.tutorials.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Tutoriais Interativos Relacionados
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {searchResults.tutorials.map((tut) => (
                      <div
                        key={tut.id}
                        className="p-3.5 rounded-md bg-[#181e2a] border border-emerald-500/35 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="text-[11px] text-emerald-300">
                            {tut.category} · {tut.steps.length} etapas · ~{tut.estimatedMinutes} min
                          </div>
                          <div className="text-sm font-semibold text-slate-100 mt-0.5">
                            {tut.title}
                          </div>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {tut.subtitle}
                          </p>
                        </div>
                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => onStartTutorial(tut.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-emerald-400 hover:bg-emerald-300 transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Praticar no Editor</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {searchResults.articles.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Guias e Artigos dos Módulos
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {searchResults.articles.map((article) => {
                      const mod = LEARNING_MODULES.find((m) => m.id === article.moduleId);
                      return (
                        <div
                          key={article.id}
                          className="p-3.5 rounded-md bg-[#181c26] border border-[#273042] flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="text-[11px] text-slate-400">
                              Módulo {mod?.number}: {mod?.title}
                            </div>
                            <div className="text-xs font-semibold text-slate-100 mt-0.5">
                              {article.title}
                            </div>
                            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                              {article.summary}
                            </p>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenArticle(article.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-sky-300 bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/30"
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>Ler guia</span>
                            </button>
                            {article.relatedTutorialId && (
                              <button
                                type="button"
                                onClick={() => onStartTutorial(article.relatedTutorialId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold text-amber-300 bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/35"
                              >
                                <Play className="w-3 h-3" />
                                <span>Praticar</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          ) : tab === 'modules' ? (
            /* 6 Structured Modules Browser */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
              {/* Module & Article Navigation */}
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
                  {LEARNING_MODULES.map((mod) => {
                    const isActive = mod.id === activeModuleId;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        data-testid={`learning-module-${mod.id}`}
                        onClick={() => {
                          setActiveModuleId(mod.id);
                          const first = LEARNING_ARTICLES.find((a) => a.moduleId === mod.id);
                          if (first) {
                            setLocalArticleId(first.id);
                            onSelectArticle?.(first.id);
                          }
                        }}
                        className={`p-2 rounded text-left border transition-colors ${
                          isActive
                            ? 'bg-amber-500/12 border-amber-500/50 text-slate-100'
                            : 'bg-[#181c26] border-[#252d3e] text-slate-300 hover:border-[#374359]'
                        }`}
                      >
                        <div className="text-[10px] font-mono-tabular text-amber-300">
                          Módulo {mod.number}
                        </div>
                        <div className="text-[11px] font-semibold leading-snug mt-0.5">
                          {mod.title}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Articles in Active Module */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-[#242b3a]">
                  <div className="text-[11px] font-semibold text-slate-400">
                    Lições deste módulo ({moduleArticles.length})
                  </div>
                  {moduleArticles.map((article) => {
                    const selected = article.id === activeArticle.id;
                    return (
                      <button
                        key={article.id}
                        type="button"
                        data-testid={`learning-article-${article.id}`}
                        onClick={() => {
                          setLocalArticleId(article.id);
                          onSelectArticle?.(article.id);
                        }}
                        className={`p-2.5 rounded text-left border transition-colors ${
                          selected
                            ? 'bg-[#1e2636] border-sky-400/55 text-slate-100'
                            : 'bg-[#171b24] border-[#252d3d] text-slate-300 hover:border-[#374359]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{article.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                          {article.summary}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Article Reader */}
              <div className="lg:col-span-7">
                <article
                  data-testid="learning-article-reader"
                  className="p-4 rounded-lg bg-[#181c26] border border-[#283142] flex flex-col gap-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-medium text-amber-300">
                        Módulo{' '}
                        {LEARNING_MODULES.find((m) => m.id === activeArticle.moduleId)?.number} ·{' '}
                        {LEARNING_MODULES.find((m) => m.id === activeArticle.moduleId)?.title}
                      </div>
                      <h3 className="text-base font-semibold text-slate-100 mt-0.5">
                        {activeArticle.title}
                      </h3>
                    </div>

                    {activeArticle.relatedTutorialId && (
                      <button
                        type="button"
                        data-testid="article-launch-tutorial-btn"
                        onClick={() => onStartTutorial(activeArticle.relatedTutorialId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors shrink-0 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Praticar no Editor</span>
                      </button>
                    )}
                  </div>

                  <StepIllustration kind={activeArticle.illustrationId} />

                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeArticle.content}
                  </p>

                  {activeArticle.steps.length > 0 && (
                    <div className="rounded bg-[#11151d] border border-[#242c3b] p-3 flex flex-col gap-1.5">
                      <div className="text-[11px] font-semibold text-slate-300">
                        Passo a passo no MYTHFORGE VOXEL STUDIO:
                      </div>
                      <ol className="list-decimal list-inside flex flex-col gap-1 text-xs text-slate-300">
                        {activeArticle.steps.map((s, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {s}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="rounded bg-[#11151d] border border-[#242c3b] p-3 flex flex-col gap-1.5 text-xs">
                    <div>
                      <span className="font-semibold text-amber-300">Dica prática: </span>
                      <span className="text-slate-300">{activeArticle.practicalTip}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-sky-300">Onde encontrar: </span>
                      <span className="text-slate-300">{activeArticle.whereInEditor}</span>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          ) : tab === 'tutorials' ? (
            /* All 8 Real Interactive Tutorials */
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span>Prática Guiada Diretamente no Editor 3D</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Cada etapa observa suas ações reais na viewport e nas ferramentas. Você pode pausar, repetir ou reiniciar quando quiser.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ALL_INTERACTIVE_TUTORIALS.map((tut) => {
                  const isCurrent = tutorialState.activeTutorialId === tut.id;
                  const isFinished = tutorialState.finishedTutorials.includes(tut.id);
                  const stepCount = tut.steps.length;
                  const currentStepNum = isCurrent
                    ? Math.min(tutorialState.currentStepIndex + 1, stepCount)
                    : 0;
                  const hasSaved =
                    isCurrent &&
                    (tutorialState.currentStepIndex > 0 ||
                      tutorialState.completedStepIds.length > 0);
                  const isHumanoid = tut.id === 'humanoid_first_character';

                  return (
                    <div
                      key={tut.id}
                      data-testid={`tutorial-card-${tut.id}`}
                      className={`p-4 rounded-lg bg-[#181c26] border flex flex-col justify-between gap-3 ${
                        isCurrent
                          ? 'border-amber-500/55'
                          : isFinished
                            ? 'border-emerald-500/40'
                            : 'border-[#273042]'
                      }`}
                    >
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-amber-300 font-medium">
                            {tut.category} · {stepCount} etapas · ~{tut.estimatedMinutes} min
                          </span>
                          {isFinished && (
                            <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Concluído
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-100">
                          {tut.title}
                        </h4>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {tut.subtitle}
                        </p>
                        {hasSaved && !isFinished && (
                          <div className="text-[11px] text-sky-300 font-mono-tabular mt-0.5">
                            Em andamento · Etapa {currentStepNum}/{stepCount}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#242b3a]">
                        {(hasSaved || isFinished) && (
                          <button
                            type="button"
                            data-testid={
                              isHumanoid
                                ? 'restart-humanoid-tutorial-btn'
                                : `restart-tutorial-${tut.id}`
                            }
                            onClick={() => onRestartTutorial(tut.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#222938] hover:bg-[#2c3548] border border-[#354057] transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reiniciar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid={
                            isHumanoid
                              ? 'start-humanoid-tutorial-btn'
                              : `start-tutorial-${tut.id}`
                          }
                          onClick={() => onStartTutorial(tut.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>
                            {hasSaved && !isFinished
                              ? `Continuar (Etapa ${currentStepNum})`
                              : isFinished
                                ? 'Repetir Tutorial'
                                : 'Iniciar Tutorial'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Concepts & Keyboard Shortcuts Reference */
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-5 flex flex-col gap-1.5">
                  <div className="text-xs font-semibold text-slate-300 mb-1">
                    Conceitos Essenciais do Studio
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

              {/* Keyboard Shortcuts Cheat Sheet */}
              <section
                aria-label="Atalhos de teclado"
                className="pt-4 border-t border-[#252c3b] flex flex-col gap-2.5"
              >
                <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Keyboard className="w-4 h-4 text-amber-400" />
                  <span>Mapa Completo de Atalhos de Teclado</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                  {SHORTCUT_REFERENCE.map((item) => (
                    <div
                      key={item.key}
                      className="px-2.5 py-2 rounded bg-[#181c26] border border-[#252d3e] flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-slate-300 truncate">{item.label}</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-[#0e1118] border border-[#2e384d] text-[10px] font-mono-tabular text-amber-300 shrink-0">
                        {item.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
