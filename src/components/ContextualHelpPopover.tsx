import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, HelpCircle, Play, X } from 'lucide-react';
import { getToolHelp } from '../tutorial/toolHelpRegistry';

interface ContextualHelpPopoverProps {
  helpId: string;
  onStartTutorial?: (tutorialId: string) => void;
  onOpenArticle?: (articleId: string) => void;
  align?: 'left' | 'right';
  size?: 'xs' | 'sm';
  label?: string;
}

export const ContextualHelpPopover: React.FC<ContextualHelpPopoverProps> = ({
  helpId,
  onStartTutorial,
  onOpenArticle,
  align = 'left',
  size = 'xs',
  label,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const help = getToolHelp(helpId);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!help) return null;

  return (
    <div ref={rootRef} className="relative inline-flex items-center">
      <button
        type="button"
        data-testid={`help-btn-${helpId}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={`Ajuda sobre ${help.title}`}
        title={`Entender: ${help.title}`}
        className={`inline-flex items-center gap-1 rounded transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
          open
            ? 'text-sky-200 bg-sky-500/20 border border-sky-400/45'
            : 'text-slate-400 hover:text-sky-300 hover:bg-[#1e2432] border border-transparent'
        } ${size === 'xs' ? 'p-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[11px]'}`}
      >
        <HelpCircle className={size === 'xs' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5'} />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Ajuda contextual: ${help.title}`}
          data-testid={`help-popover-${helpId}`}
          className={`absolute top-full mt-1.5 z-50 w-72 max-w-[85vw] rounded-lg bg-[#161b26] border border-[#313c52] shadow-2xl p-3 text-left flex flex-col gap-2 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] text-sky-300 font-medium">
                {help.category}
                {help.shortcut ? ` · Atalho: ${help.shortcut}` : ''}
              </div>
              <h4 className="text-xs font-semibold text-slate-100 leading-snug mt-0.5">
                {help.title}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar ajuda"
              className="p-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#232a3a]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col gap-1.5 text-[11px] leading-relaxed">
            <div>
              <span className="font-semibold text-slate-200">O que faz: </span>
              <span className="text-slate-300">{help.whatItDoes}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-200">Quando usar: </span>
              <span className="text-slate-300">{help.whenToUse}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-200">Como usar: </span>
              <span className="text-slate-300">{help.howToUse}</span>
            </div>
            <div className="rounded bg-[#11151d] border border-[#252d3d] px-2 py-1.5 text-slate-300">
              <span className="font-semibold text-amber-300">Exemplo prático: </span>
              {help.practicalExample}
            </div>
          </div>

          {(help.relatedTutorialId || help.relatedArticleId) && (
            <div className="flex items-center gap-1.5 pt-1 border-t border-[#252d3d]">
              {help.relatedTutorialId && onStartTutorial && (
                <button
                  type="button"
                  data-testid={`help-start-tutorial-${helpId}`}
                  onClick={() => {
                    setOpen(false);
                    onStartTutorial(help.relatedTutorialId!);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-[#11141a] bg-amber-500 hover:bg-amber-400 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3 h-3" />
                  <span>Praticar Tutorial</span>
                </button>
              )}
              {help.relatedArticleId && onOpenArticle && (
                <button
                  type="button"
                  data-testid={`help-open-article-${helpId}`}
                  onClick={() => {
                    setOpen(false);
                    onOpenArticle(help.relatedArticleId!);
                  }}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-sky-300 bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/35 transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Ler Guia</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
