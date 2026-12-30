import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface TipState {
  text: string;
  rect: DOMRect;
  preferPos?: 'top' | 'bottom';
}

/**
 * Global instant hover tooltip for any element with `data-tip="..."`.
 * Uses fixed positioning and viewport clamping so tooltips never clip
 * inside scroll containers or near window edges (works reliably in VS Code & RSCode).
 */
export const TooltipLayer: React.FC = () => {
  const [tip, setTip] = useState<TipState | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false,
  });
  const bubbleRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const clearPending = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const hide = () => {
      clearPending();
      activeElRef.current = null;
      setTip(null);
      setCoords((c) => (c.ready ? { ...c, ready: false } : c));
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tip]');
      if (!target) {
        if (activeElRef.current) hide();
        return;
      }
      if (target === activeElRef.current) return;

      const text = target.getAttribute('data-tip');
      if (!text) {
        hide();
        return;
      }

      clearPending();
      activeElRef.current = target;
      const preferPos = target.getAttribute('data-tip-pos') as 'top' | 'bottom' | null;
      timerRef.current = window.setTimeout(() => {
        if (activeElRef.current !== target) return;
        setTip({
          text,
          rect: target.getBoundingClientRect(),
          preferPos: preferPos ?? undefined,
        });
      }, 140);
    };

    const onMouseOut = (e: MouseEvent) => {
      const leaving = activeElRef.current;
      if (!leaving) return;
      const related = e.relatedTarget as Node | null;
      if (related && leaving.contains(related)) return;
      hide();
    };

    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('mouseout', onMouseOut, true);
    document.addEventListener('mousedown', hide, true);
    window.addEventListener('blur', hide);
    window.addEventListener('scroll', hide, true);

    return () => {
      clearPending();
      document.removeEventListener('mouseover', onMouseOver, true);
      document.removeEventListener('mouseout', onMouseOut, true);
      document.removeEventListener('mousedown', hide, true);
      window.removeEventListener('blur', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !bubbleRef.current) return;
    const bRect = bubbleRef.current.getBoundingClientRect();
    const gap = 7;
    const pad = 8;

    const placeBelow =
      tip.preferPos === 'bottom'
        ? true
        : tip.preferPos === 'top'
          ? false
          : tip.rect.top < bRect.height + gap + 16;

    let top = placeBelow ? tip.rect.bottom + gap : tip.rect.top - bRect.height - gap;
    if (top + bRect.height > window.innerHeight - pad) {
      top = Math.max(pad, tip.rect.top - bRect.height - gap);
    }
    if (top < pad) {
      top = Math.min(window.innerHeight - bRect.height - pad, tip.rect.bottom + gap);
    }

    let left = tip.rect.left + tip.rect.width / 2 - bRect.width / 2;
    left = Math.max(pad, Math.min(window.innerWidth - bRect.width - pad, left));

    setCoords({ left, top, ready: true });
  }, [tip]);

  if (!tip) return null;

  return (
    <div
      ref={bubbleRef}
      className={`floating-tooltip ${coords.ready ? 'is-visible' : ''}`}
      style={{ left: coords.left, top: coords.top }}
      role="tooltip"
    >
      {tip.text}
    </div>
  );
};
