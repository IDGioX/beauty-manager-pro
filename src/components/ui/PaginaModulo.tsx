import React from 'react';
import { ChevronLeft } from 'lucide-react';

// Pagina di inserimento (dal mockup): creare qualcosa prende tutta la pagina.
// A sinistra le sezioni del modulo, a destra il riepilogo dal vivo con l'azione principale, sempre a vista.
export function PaginaModulo({
  indietro,
  titolo,
  sotto,
  riepilogo,
  azioni,
  onSubmit,
  children,
}: {
  indietro?: { testo: string; onClick: () => void };
  titolo?: string; // senza titolo: solo modulo e riepilogo, per usarlo dentro una scheda
  sotto?: React.ReactNode;
  riepilogo?: React.ReactNode;
  azioni: React.ReactNode;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} className="w-full max-w-[1180px] flex flex-col gap-6 pb-10">
      {titolo && (
        <header>
          {indietro && (
            <button type="button" onClick={indietro.onClick} className="btn btn-ghost btn-sm -ml-2.5">
              <ChevronLeft size={16} aria-hidden /> {indietro.testo}
            </button>
          )}
          <h1 className="mt-1 text-[28px] font-bold" style={{ letterSpacing: '-0.022em' }}>{titolo}</h1>
          {sotto && <p className="mt-1 max-w-[70ch] text-[15px]" style={{ color: 'var(--color-text-secondary)' }}>{sotto}</p>}
        </header>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] items-start gap-6">
        <div className="flex flex-col gap-5 min-w-0">{children}</div>
        <aside aria-label="Riepilogo" className="lg:sticky lg:top-[76px] flex flex-col gap-3 min-w-0">
          {riepilogo && <div className="surface p-5 flex flex-col gap-3">{riepilogo}</div>}
          <div className="flex flex-col gap-2">{azioni}</div>
        </aside>
      </div>
    </form>
  );
}

export const SezioneModulo: React.FC<{ titolo: string; aiuto?: React.ReactNode; children: React.ReactNode }> = ({ titolo, aiuto, children }) => (
  <section className="surface p-6 flex flex-col gap-4">
    <div>
      <h2 className="text-[17px] font-semibold">{titolo}</h2>
      {aiuto && <p className="mt-0.5 text-sm" style={{ color: 'var(--color-text-muted)' }}>{aiuto}</p>}
    </div>
    {children}
  </section>
);

// Riga del riepilogo: etichetta a sinistra, valore allineato a destra
export const RigaRiepilogo: React.FC<{ label: string; children: React.ReactNode; forte?: boolean }> = ({ label, children, forte }) => (
  <div className="flex items-baseline justify-between gap-4 text-sm">
    <span style={{ color: 'var(--color-text-secondary)' }}>{label}</span>
    <span className={`text-right tabular ${forte ? 'text-[17px] font-semibold' : 'font-medium'}`}>{children}</span>
  </div>
);

// Conferma a tutta pagina dopo un inserimento: cosa è successo e il passo successivo
export const PaginaFatto: React.FC<{ titolo: string; children?: React.ReactNode; azioni: React.ReactNode }> = ({ titolo, children, azioni }) => (
  <div role="status" className="w-full max-w-[560px] mx-auto pt-10 flex flex-col gap-4">
    <h1 className="text-[28px] font-bold" style={{ letterSpacing: '-0.022em' }}>{titolo}</h1>
    {children && <div className="text-[15px]" style={{ color: 'var(--color-text-secondary)' }}>{children}</div>}
    <div className="flex flex-wrap gap-2 mt-2">{azioni}</div>
  </div>
);
