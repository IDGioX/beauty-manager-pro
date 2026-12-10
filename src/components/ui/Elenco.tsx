import React, { useRef } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { Button } from './Button';

// Colonna dell'elenco nella vista divisa: stessa testata e stesse righe in Clienti, Operatori, Trattamenti e Articoli

export function TestataElenco({ conteggio, testoNuovo, onNuovo, cerca, onCerca, etichettaCerca, indietro, children }: {
  conteggio: string; // "12 clienti"
  testoNuovo: string; // "Nuova", "Nuovo"
  onNuovo: () => void;
  cerca: string;
  onCerca: (v: string) => void;
  etichettaCerca: string; // nome accessibile del campo di ricerca
  indietro?: React.ReactNode; // al posto del conteggio, quando si arriva da un appuntamento
  children?: React.ReactNode; // filtri sotto la ricerca
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="px-4 pt-3 pb-2 flex flex-col gap-2.5 shrink-0">
      <div className="flex items-center justify-between gap-2 min-h-8">
        {indietro ?? <span className="text-sm tabular" style={{ color: 'var(--color-text-muted)' }}>{conteggio}</span>}
        <Button onClick={onNuovo} size="sm" className="shrink-0"><Plus size={15} aria-hidden />{testoNuovo}</Button>
      </div>
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2" size={14} style={{ color: 'var(--color-text-muted)' }} aria-hidden />
        <input
          ref={ref}
          type="search"
          aria-label={etichettaCerca}
          placeholder="Cerca"
          value={cerca}
          onChange={(e) => onCerca(e.target.value)}
          className="w-full h-8 pl-8 pr-7 rounded-[9px] text-sm"
          style={{ background: 'var(--fill-2)', border: 'none', color: 'var(--color-text-primary)', outline: 'none' }}
        />
        {cerca && (
          <button type="button" onClick={() => { onCerca(''); ref.current?.focus(); }} className="icon-button absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6" aria-label="Svuota la ricerca">
            <X size={12} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export function RigaElenco({ selezionata, spenta, onClick, immagine, titolo, sotto, dopo }: {
  selezionata: boolean;
  spenta?: boolean; // disattivato: resta in elenco, più chiaro
  onClick: () => void;
  immagine?: React.ReactNode;
  titolo: React.ReactNode;
  sotto?: React.ReactNode;
  dopo?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selezionata || undefined}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-[10px] text-left list-card ${selezionata ? 'list-card-selected' : ''}`}
      style={spenta ? { opacity: 0.55 } : undefined}
    >
      {immagine}
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold truncate">{titolo}</span>
        {sotto && <span className="block text-[13px] truncate" style={{ color: 'var(--color-text-muted)' }}>{sotto}</span>}
      </span>
      {dopo}
    </button>
  );
}

export const ImmagineElenco: React.FC<{ testo?: string; icon?: React.ElementType; colore?: string }> = ({ testo, icon: Icon, colore }) => (
  <span className="elenco-immagine" style={colore ? { background: colore, color: '#fff' } : undefined} aria-hidden>
    {Icon ? <Icon size={16} strokeWidth={1.9} /> : (testo || '?').toUpperCase()}
  </span>
);

export const ElencoVuoto: React.FC<{ titolo: string; testo?: string }> = ({ titolo, testo }) => (
  <div className="px-6 py-12 text-center">
    <p className="text-sm font-medium">{titolo}</p>
    {testo && <p className="text-[13px] mt-1" style={{ color: 'var(--color-text-muted)' }}>{testo}</p>}
  </div>
);
