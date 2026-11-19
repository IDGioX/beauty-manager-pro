import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

// Pannello accanto al contenuto (dal mockup dell'agenda): si lavora senza coprire la griglia.
// Come una finestra: il fuoco entra all'apertura, Esc chiude, il fuoco torna dov'era.
export function PannelloLaterale({ aperto, onClose, titolo, children }: {
  aperto: boolean;
  onClose: () => void;
  titolo: string;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!aperto) return;
    const prima = document.activeElement as HTMLElement | null;
    const campo = ref.current?.querySelector<HTMLElement>('input, select, textarea, [autofocus]');
    (campo ?? ref.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      // Un'altra finestra aperta sopra (conferme) gestisce Esc da sé
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prima?.focus?.();
    };
  }, [aperto]);

  if (!aperto) return null;

  return (
    <aside ref={ref} role="dialog" aria-labelledby={titleId} tabIndex={-1} className="surface animate-in w-[440px] shrink-0 flex flex-col min-h-0 overflow-hidden outline-none">
      <div className="flex items-center justify-between gap-4 pl-5 pr-3 pt-4 pb-1 shrink-0">
        <h2 id={titleId} className="text-[17px] font-semibold truncate">{titolo}</h2>
        <button type="button" onClick={onClose} className="close-button" aria-label="Chiudi">
          <X size={15} strokeWidth={2.5} />
        </button>
      </div>
      {/* Mai scorrimento orizzontale: il pannello resta ancorato anche quando un campo prende il fuoco */}
      <div className="px-5 pt-2 pb-5 flex-1 min-h-0 overflow-y-auto overflow-x-hidden" onScroll={(e) => { if (e.currentTarget.scrollLeft) e.currentTarget.scrollLeft = 0; }}>{children}</div>
    </aside>
  );
}
