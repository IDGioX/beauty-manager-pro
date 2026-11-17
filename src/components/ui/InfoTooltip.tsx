import React, { useState, useRef, useEffect, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { Info } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
  size?: number;
}

const WIDTH = 280;

// Spiegazione di un indicatore: si apre al clic (o Invio), si chiude fuori o con Esc
export const InfoTooltip: React.FC<InfoTooltipProps> = ({ text, size = 14 }) => {
  const [open, setOpen] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number }>({ top: 0, left: 0 });

  const updatePosition = useCallback(() => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const above = window.innerHeight - rect.bottom < 180;
    const left = Math.min(Math.max(8, rect.right - WIDTH), window.innerWidth - WIDTH - 8);
    setPos(above ? { bottom: window.innerHeight - rect.top + 8, left } : { top: rect.bottom + 8, left });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const outside = (e: MouseEvent) => {
      if (!tooltipRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        aria-label="Come si calcola"
        aria-expanded={open}
        className="inline-grid place-items-center w-6 h-6 -my-1 rounded-full align-middle hover:bg-[var(--fill-2)]"
        style={{ color: open ? 'var(--color-primary)' : 'var(--color-text-muted)' }}
      >
        <Info size={size} />
      </button>
      {open && ReactDOM.createPortal(
        <div
          ref={tooltipRef}
          role="tooltip"
          className="glass fixed z-[150] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed animate-glass-in"
          style={{
            top: pos.top,
            bottom: pos.bottom,
            left: pos.left,
            width: WIDTH,
            color: 'var(--color-text-secondary)',
          }}
        >
          {text}
        </div>,
        document.body
      )}
    </>
  );
};
