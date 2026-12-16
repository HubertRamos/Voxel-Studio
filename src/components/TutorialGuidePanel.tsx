import React from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  GraduationCap,
  Maximize2,
  Minimize2,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import type {
  TutorialDefinition,
  TutorialStepDefinition,
  TutorialStepEvaluation,
} from '../tutorial/types';
import { StepIllustration } from './StepIllustration';

interface TutorialGuidePanelProps {
  tutorial: TutorialDefinition;
  step: TutorialStepDefinition;
  stepIndex: number;
  evaluation: TutorialStepEvaluation;
  isMinimized: boolean;
  isTutorialCompleted: boolean;
  blockedAdvanceHint: string | null;
  hoveredPartLabel?: string | null;
  activePartLabel?: string | null;
  onPrev: () => void;
  onNext: () => void;
  onRepeatStep: () => void;
  onRestartTutorial: () => void;
  onToggleMinimize: () => void;
  onExit: () => void;
  onOpenFreeLearning: () => void;
}

export const TutorialGuidePanel: React.FC<TutorialGuidePanelProps> = ({
  tutorial,
  step,
  stepIndex,
  evaluation,
  isMinimized,
  isTutorialCompleted,
  blockedAdvanceHint,
  hoveredPartLabel,
  activePartLabel,
  onPrev,
  onNext,
  onRepeatStep,
  onRestartTutorial,
  onToggleMinimize,
  onExit,
  onOpenFreeLearning,
}) => {
  const totalSteps = tutorial.steps.length;
  const isLastStep = stepIndex === totalSteps - 1;
  const progressPct = Math.round(((stepIndex + (evaluation.completed ? 1 : 0)) / totalSteps) * 100);

  if (isMinimized) {
    return (
      <aside
        aria-label="Tutorial interativo minimizado"
        data-testid="tutorial-guide-minimized"
        className="absolute bottom-3 right-3 z-20 flex items-center gap-2.5 bg-[#151923]/95 border border-amber-500/45 rounded-lg px-3 py-2 shadow-xl max-w-[360px]"
      >
        <GraduationCap className="w-4 h-4 text-amber-400 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-slate-100 truncate">
            {step.number}/{totalSteps}. {step.shortTitle}
          </div>
          <div className="text-[10px] text-slate-400 truncate">
            {evaluation.completed ? 'Etapa concluída — pronto para avançar' : step.uiTargetHint}
          </div>
        </div>
        <button
          type="button"
          data-testid="tutorial-expand-btn"
          onClick={onToggleMinimize}
          aria-label="Expandir painel do tutorial"
          className="p-1 rounded bg-[#1f2634] hover:bg-[#2a3346] text-amber-300 border border-[#323d52]"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="tutorial-exit-min-btn"
          onClick={onExit}
          aria-label="Sair do tutorial"
          className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Painel do tutorial interativo"
      data-testid="tutorial-guide-panel"
      className="absolute bottom-3 right-3 z-20 w-[356px] max-w-[calc(100%-24px)] max-h-[calc(100%-88px)] flex flex-col bg-[#141822]/96 border border-[#2d3648] rounded-lg shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#181d29] border-b border-[#262e3e] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <GraduationCap className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-amber-300 truncate">
              {tutorial.title}
            </div>
            <div className="text-xs font-semibold text-slate-100 font-mono-tabular">
              Etapa {step.number} de {totalSteps} · {progressPct}%
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="tutorial-quick-help-btn"
            onClick={onOpenFreeLearning}
            title="Abrir Aprendizagem Livre (conceitos e dicas)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-sky-300 bg-[#1e2534] hover:bg-[#273145] border border-[#2f3a4f] transition-colors"
          >
            <BookOpen className="w-3 h-3" />
            <span>Dúvidas</span>
          </button>
          <button
            type="button"
            data-testid="tutorial-minimize-btn"
            onClick={onToggleMinimize}
            aria-label="Minimizar tutorial"
            title="Minimizar sem interromper"
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938]"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="tutorial-exit-btn"
            onClick={onExit}
            aria-label="Sair do tutorial (salva seu progresso)"
            title="Sair e salvar progresso para continuar depois"
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232938]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1 bg-[#1e2432] shrink-0">
        <div
          className="h-full bg-amber-400 transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Scrollable Body */}
      <div className="p-3.5 flex flex-col gap-2.5 overflow-y-auto">
        <div>
          <h3
            data-testid="tutorial-step-title"
            className="text-sm font-semibold text-slate-100 leading-snug"
          >
            {step.number}. {step.title}
          </h3>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            {step.explanation}
          </p>
        </div>

        <StepIllustration kind={step.illustrationId} compact />

        {/* Practical Instruction */}
        <div className="rounded-md bg-[#1a202d] border border-[#2b3548] p-2.5">
          <div className="text-[11px] font-semibold text-amber-300 mb-1">
            Sua tarefa agora
          </div>
          <p className="text-xs text-slate-100 leading-relaxed">{step.instruction}</p>
          <div className="text-[11px] text-slate-400 mt-1.5">
            Onde usar: <span className="text-slate-300">{step.uiTargetHint}</span>
          </div>
        </div>

        {/* Live Part Readout during skeleton / selection steps */}
        {(step.id === 'step_explore_skeleton' || step.id === 'step_select_right_forearm') && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#11151e] border border-[#232b3b] text-[11px]">
            <span className="text-slate-400">
              {hoveredPartLabel ? 'Sob o cursor:' : 'Parte ativa:'}
            </span>
            <span
              data-testid="tutorial-live-part-readout"
              className="font-semibold text-sky-300 truncate"
            >
              {hoveredPartLabel || activePartLabel || 'Passe o mouse no boneco'}
            </span>
          </div>
        )}

        {/* Real-event Sub-checks */}
        <ul className="flex flex-col gap-1.5" aria-label="Verificações da etapa">
          {evaluation.subChecks.map((chk) => (
            <li
              key={chk.id}
              data-testid={`tutorial-check-${chk.id}`}
              className={`flex items-start gap-2 text-xs rounded px-2 py-1 border ${
                chk.done
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-[#11151d] border-[#232b3a] text-slate-300'
              }`}
            >
              {chk.done ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span className="leading-snug">{chk.label}</span>
            </li>
          ))}
        </ul>

        {/* Blocked Advance Warning (only when user tries Next before completing) */}
        {blockedAdvanceHint && !evaluation.completed && (
          <div
            role="status"
            data-testid="tutorial-blocked-hint"
            className="flex items-start gap-2 rounded bg-amber-500/12 border border-amber-500/40 px-2.5 py-2 text-xs text-amber-200"
          >
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span className="leading-snug">Falta concluir: {blockedAdvanceHint}</span>
          </div>
        )}

        {/* Completed Step Confirmation or Final Congrats */}
        {evaluation.completed && !isLastStep && (
          <div
            data-testid="tutorial-step-complete-banner"
            className="flex items-center gap-2 rounded bg-emerald-500/12 border border-emerald-500/35 px-2.5 py-1.5 text-xs text-emerald-200"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Etapa concluída! Clique em Próximo para continuar.</span>
          </div>
        )}

        {isLastStep && (isTutorialCompleted || evaluation.completed) && (
          <div
            data-testid="tutorial-congrats-banner"
            className="rounded-md bg-emerald-500/15 border border-emerald-500/40 p-3 flex flex-col gap-1.5 text-xs text-emerald-100"
          >
            <div className="flex items-center gap-2 font-semibold text-emerald-300">
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Parabéns! Tutorial concluído: {tutorial.title}</span>
            </div>
            <p className="text-emerald-200/90 leading-relaxed">
              Você completou todas as etapas práticas no editor. Continue criando livremente,
              explore outros tutoriais na Central de Aprendizagem ou reinicie quando quiser praticar.
            </p>
          </div>
        )}

        <p className="text-[11px] text-slate-400 leading-snug">
          Dica: {step.tip}
        </p>
      </div>

      {/* Footer Navigation */}
      <div className="px-3.5 py-2.5 bg-[#171b26] border-t border-[#262e3e] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="tutorial-prev-btn"
            onClick={onPrev}
            disabled={stepIndex === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#202635] hover:bg-[#2a3245] border border-[#2f394e] disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Voltar</span>
          </button>

          <button
            type="button"
            data-testid="tutorial-repeat-btn"
            onClick={onRepeatStep}
            title="Repetir verificação desta etapa"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium text-slate-300 bg-[#1c212e] hover:bg-[#262d3e] border border-[#2c3548] whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Repetir</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {isLastStep && evaluation.completed ? (
            <>
              <button
                type="button"
                data-testid="tutorial-restart-btn"
                onClick={onRestartTutorial}
                className="px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 bg-[#202635] hover:bg-[#2a3245] border border-[#2f394e] whitespace-nowrap"
              >
                Reiniciar
              </button>
              <button
                type="button"
                data-testid="tutorial-finish-btn"
                onClick={onExit}
                className="px-3 py-1.5 rounded text-xs font-semibold text-[#11141a] bg-emerald-400 hover:bg-emerald-300 whitespace-nowrap"
              >
                Concluir
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="tutorial-next-btn"
              onClick={onNext}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                evaluation.completed
                  ? 'text-[#11141a] bg-amber-500 hover:bg-amber-400'
                  : 'text-slate-300 bg-[#222837] hover:bg-[#2b3347] border border-[#343e54]'
              }`}
            >
              <span>Próximo</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
