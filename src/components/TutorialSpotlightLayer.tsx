import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import type { TutorialHighlightTarget } from '../tutorial/types';

interface TutorialSpotlightLayerProps {
  target: TutorialHighlightTarget | null;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const TutorialSpotlightLayer: React.FC<TutorialSpotlightLayerProps> = ({
  target,
}) => {
  const [rect, setRect] = useState<RectBox | null>(null);

  useEffect(() => {
    if (!target) {
      setRect(null);
      return;
    }

    let rafId = 0;

    const measure = () => {
      const el = document.querySelector(target.selector);
      if (!(el instanceof HTMLElement)) {
        setRect(null);
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) {
        setRect(null);
        return;
      }
      setRect((prev) => {
        if (
          prev &&
          Math.abs(prev.top - box.top) < 1 &&
          Math.abs(prev.left - box.left) < 1 &&
          Math.abs(prev.width - box.width) < 1 &&
          Math.abs(prev.height - box.height) < 1
        ) {
          return prev;
        }
        return {
          top: box.top,
          left: box.left,
          width: box.width,
          height: box.height,
        };
      });
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    measure();
    const interval = window.setInterval(measure, 250);
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(interval);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
    };
  }, [target]);

  if (!target || !rect) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  let placement = target.placement ?? 'bottom';
  if (placement === 'bottom' && rect.top + rect.height + 70 > vh) placement = 'top';
  if (placement === 'top' && rect.top < 76) placement = 'bottom';
  if (placement === 'left' && rect.left < 270) placement = 'right';
  if (placement === 'right' && rect.left + rect.width + 270 > vw) placement = 'left';

  let bubbleStyle: React.CSSProperties = {};
  let ArrowIcon = ArrowUp;

  if (placement === 'bottom') {
    ArrowIcon = ArrowUp;
    bubbleStyle = {
      top: Math.min(vh - 54, rect.top + rect.height + 10),
      left: Math.max(12, Math.min(vw - 270, rect.left + rect.width / 2 - 125)),
    };
  } else if (placement === 'top') {
    ArrowIcon = ArrowDown;
    bubbleStyle = {
      top: Math.max(10, rect.top - 52),
      left: Math.max(12, Math.min(vw - 270, rect.left + rect.width / 2 - 125)),
    };
  } else if (placement === 'left') {
    ArrowIcon = ArrowRight;
    bubbleStyle = {
      top: Math.max(12, Math.min(vh - 60, rect.top + rect.height / 2 - 20)),
      left: Math.max(12, rect.left - 262),
    };
  } else {
    ArrowIcon = ArrowLeft;
    bubbleStyle = {
      top: Math.max(12, Math.min(vh - 60, rect.top + rect.height / 2 - 20)),
      left: Math.min(vw - 262, rect.left + rect.width + 12),
    };
  }

  return (
    <div
      data-testid="tutorial-spotlight-layer"
      aria-hidden="true"
      className="fixed inset-0 z-[60] pointer-events-none"
    >
      {/* Non-blocking highlight ring around the real target button/control */}
      <div
        style={{
          top: rect.top - 4,
          left: rect.left - 4,
          width: rect.width + 8,
          height: rect.height + 8,
        }}
        className="fixed rounded-md border-2 border-amber-400 shadow-[0_0_0_3px_rgba(245,158,11,0.22)] transition-all duration-150"
      />

      {/* Contextual arrow callout */}
      <div
        style={bubbleStyle}
        data-testid="tutorial-spotlight-callout"
        className="fixed max-w-[252px] rounded-md bg-[#121722] border border-amber-400/75 px-2.5 py-1.5 shadow-xl flex items-center gap-2 text-[11px] font-medium text-amber-200"
      >
        <span className="w-5 h-5 rounded bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
          <ArrowIcon className="w-3.5 h-3.5" />
        </span>
        <span className="leading-snug">{target.label}</span>
      </div>
    </div>
  );
};
