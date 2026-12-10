import React, { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, MoreHorizontal } from 'lucide-react';
import { Button } from './Button';

// Scheda di un elemento (cliente, operatore, trattamento, articolo), come Contatti del Mac:
// si legge, si crea e si modifica nello stesso pannello, con le stesse sezioni nello stesso ordine.
// In modifica cambia solo questo: i valori diventano campi e in alto compaiono Annulla e Salva.

export const elenco = (v: string[]) => (v.length > 1 ? `${v.slice(0, -1).join(', ')} e ${v[v.length - 1]}` : v[0]);

export function Scheda({
  immagine, titolo, sotto, azioni, barra, inModifica = false, salvando, mancano = [], errore,
  onSalva, onAnnulla, testoSalva = 'Salva', children,
}: {
  immagine?: React.ReactNode;
  titolo: string;
  sotto?: React.ReactNode;
  azioni?: React.ReactNode; // in lettura: Modifica e il menu ⋯
  barra?: React.ReactNode; // in lettura: azioni rapide e viste, sotto la testata
  inModifica?: boolean;
  salvando?: boolean;
  mancano?: string[]; // dati obbligatori ancora assenti: Salva resta spento e la testata dice cosa manca
  errore?: string;
  onSalva?: () => void;
  onAnnulla?: () => void;
  testoSalva?: string;
  children: React.ReactNode;
}) {
  const corpo = (
    <>
      <header className="scheda-testata">
        {immagine}
        <div className="min-w-0 flex-1">
          <h2 className="scheda-titolo">{titolo}</h2>
          {inModifica && mancano.length > 0
            ? <p className="scheda-sotto">Manca {elenco(mancano)}.</p>
            : sotto && <div className="scheda-sotto">{sotto}</div>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {inModifica ? (
            <>
              <Button type="button" variant="secondary" size="sm" onClick={onAnnulla}>Annulla</Button>
              <Button type="submit" size="sm" loading={salvando} disabled={mancano.length > 0}>{testoSalva}</Button>
            </>
          ) : azioni}
        </div>
      </header>
      {!inModifica && barra && <div className="scheda-barra">{barra}</div>}
      {errore && (
        <p role="alert" className="field-error mx-6 mb-3"><AlertCircle size={14} aria-hidden />{errore}</p>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="scheda-corpo">{children}</div>
      </div>
    </>
  );

  if (!inModifica) return <div className="flex flex-col flex-1 min-h-0">{corpo}</div>;
  return (
    <form
      className="flex flex-col flex-1 min-h-0"
      noValidate // i controlli li fa la scheda, con messaggi in italiano accanto al campo
      onSubmit={(e) => { e.preventDefault(); if (!mancano.length && !salvando) onSalva?.(); }}
      onKeyDown={(e) => {
        // Esc annulla, come nelle schede del Mac; una finestra aperta sopra gestisce Esc da sé
        if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) onAnnulla?.();
      }}
    >
      {corpo}
    </form>
  );
}

// Sezione con righe raggruppate in un riquadro; sparisce se non ha righe (in lettura i valori vuoti non si mostrano)
export const Gruppo: React.FC<{ titolo?: string; aiuto?: React.ReactNode; children?: React.ReactNode }> = ({ titolo, aiuto, children }) => {
  const id = useId();
  if (React.Children.toArray(children).length === 0) return null;
  return (
    <section aria-labelledby={titolo ? id : undefined}>
      {titolo && <h3 id={id} className="scheda-sezione-titolo">{titolo}</h3>}
      <div className="scheda-gruppo">{children}</div>
      {aiuto && <p className="scheda-sezione-aiuto">{aiuto}</p>}
    </section>
  );
};

// Riga in lettura: etichetta a sinistra, valore a destra
export const Riga: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="scheda-riga">
    <span className="scheda-etichetta">{label}</span>
    <span className="scheda-valore">{children}</span>
  </div>
);

// Riga in modifica: stessa griglia della lettura, il valore diventa il campo (Input, Select, Textarea senza etichetta propria)
export const Campo: React.FC<{ label: string; aiuto?: string; errore?: string; children: React.ReactElement<Record<string, unknown>> }> = ({ label, aiuto, errore, children }) => {
  const id = useId();
  const desc = errore || aiuto ? `${id}-desc` : undefined;
  return (
    <div className="scheda-riga">
      <label htmlFor={id} className="scheda-etichetta">{label}</label>
      <div className="min-w-0">
        {cloneElement(children, { id, 'aria-describedby': desc, 'aria-invalid': errore ? true : undefined })}
        {errore ? (
          <p id={desc} className="field-error"><AlertCircle size={13} aria-hidden />{errore}</p>
        ) : aiuto ? (
          <p id={desc} className="field-help">{aiuto}</p>
        ) : null}
      </div>
    </div>
  );
};

// Sì/no come nelle Impostazioni: testo a sinistra, interruttore a destra
export const CampoSi: React.FC<{ label: string; aiuto?: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, aiuto, checked, onChange }) => {
  const id = useId();
  return (
    <div className="scheda-riga scheda-riga-si">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-[15px]">{label}</span>
        {aiuto && <span className="field-help block">{aiuto}</span>}
      </label>
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="interruttore" />
    </div>
  );
};

export const Iniziali: React.FC<{ testo: string; colore?: string }> = ({ testo, colore }) => (
  <span className="scheda-immagine" style={colore ? { background: colore, color: '#fff' } : undefined} aria-hidden>
    {testo.toUpperCase() || '?'}
  </span>
);

export const IconaScheda: React.FC<{ icon: React.ElementType }> = ({ icon: Icon }) => (
  <span className="scheda-immagine" aria-hidden><Icon size={22} strokeWidth={1.75} /></span>
);

export type VoceMenu = { label: string; icon?: React.ElementType; onClick: () => void; pericolosa?: boolean };

// Menu ⋯ della scheda: le azioni meno frequenti, quelle che distruggono in fondo e in rosso
export function MenuAzioni({ voci }: { voci: VoceMenu[] }) {
  const [aperto, setAperto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aperto) return;
    const fuori = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAperto(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAperto(false);
    document.addEventListener('mousedown', fuori);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fuori);
      document.removeEventListener('keydown', esc);
    };
  }, [aperto]);

  if (voci.length === 0) return null;
  return (
    <div ref={ref} className="relative">
      <button type="button" className="icon-button" aria-label="Altre azioni" aria-haspopup="menu" aria-expanded={aperto} onClick={() => setAperto((v) => !v)}>
        <MoreHorizontal size={18} />
      </button>
      {aperto && (
        <div role="menu" className="glass absolute right-0 top-full mt-2 z-50 w-56 rounded-xl p-1 animate-glass-in" style={{ transformOrigin: 'top right' }}>
          {voci.map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.label}
                type="button"
                role="menuitem"
                className="menu-item"
                style={v.pericolosa ? { color: 'var(--color-danger)' } : undefined}
                onClick={() => { setAperto(false); v.onClick(); }}
              >
                {Icon && <Icon size={16} aria-hidden />}
                {v.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const dataEstesa = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
export const euro = (n: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n);
export const emailValida = (s: string) => !s.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
