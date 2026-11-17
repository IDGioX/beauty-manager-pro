import React, { useEffect, useId, useRef } from 'react';
import ReactDOM from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

// Finestra di vetro spesso: il velo dietro oscura senza sfocare, il modulo dentro resta opaco
export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = 'md' }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    // Il fuoco entra nella finestra e torna dov'era alla chiusura
    const first = panelRef.current?.querySelector<HTMLElement>('input, select, textarea, [autofocus]');
    (first ?? panelRef.current)?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const firstEl = focusable[0];
        const lastEl = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      previous?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <>
      <div className="glass-backdrop fixed inset-0 z-[100]" onClick={onClose} aria-hidden />
      <div className="fixed inset-0 z-[101] overflow-y-auto pointer-events-none">
        <div className="min-h-full flex items-start justify-center p-4 pt-[7vh] pb-8">
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={`glass-thick pointer-events-auto relative w-full ${SIZES[size]} rounded-sheet animate-glass-in`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pl-6 pr-4 pt-5 pb-2">
              <h2 id={titleId} className="text-[17px] font-semibold truncate">{title}</h2>
              <button onClick={onClose} className="close-button" aria-label="Chiudi">
                <X size={15} strokeWidth={2.5} />
              </button>
            </div>
            <div className="px-6 pt-2 pb-6 max-h-[74vh] overflow-y-auto">
              {children}
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
};
