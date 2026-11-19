import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { magazzinoService } from '../../services/magazzino';
import { MovimentoMagazzino, Prodotto } from '../../types/magazzino';

// Ricerca del prodotto per carico e scarico: per nome o codice, oppure con il lettore di codici a barre (Invio)
export function SceltaProdotto({ value, onChange, onNonTrovato }: {
  value: Prodotto | null;
  onChange: (p: Prodotto | null) => void;
  onNonTrovato: (msg: string) => void;
}) {
  const [cerca, setCerca] = useState('');
  const [risultati, setRisultati] = useState<Prodotto[]>([]);
  const [aperto, setAperto] = useState(false);

  useEffect(() => {
    if (value) return;
    const t = setTimeout(() => {
      magazzinoService.getProdotti({ search: cerca }).then(setRisultati).catch(() => setRisultati([]));
    }, 150);
    return () => clearTimeout(t);
  }, [cerca, value]);

  const scegli = (p: Prodotto) => { onChange(p); setCerca(''); setAperto(false); };

  const invio = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const codice = cerca.trim();
    if (!codice) return;
    const p = await magazzinoService.getProdottoByBarcode(codice);
    if (p) scegli(p);
    else if (risultati.length === 1) scegli(risultati[0]);
    else onNonTrovato(`Nessun prodotto con il codice ${codice}`);
  };

  if (value) {
    return (
      <div>
        <p className="field-label">Prodotto</p>
        <div className="field flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{value.nome}</p>
            <p className="text-[13px] truncate" style={{ color: 'var(--color-text-muted)' }}>
              {[value.codice, value.marca].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>Cambia</button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <label htmlFor="scelta-prodotto" className="field-label">Prodotto</label>
      <div className="relative">
        <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--color-text-muted)' }} />
        <input
          id="scelta-prodotto"
          className="field pl-9"
          placeholder="Nome, codice o lettore di codici a barre"
          autoComplete="off"
          value={cerca}
          onChange={(e) => { setCerca(e.target.value); setAperto(true); }}
          onKeyDown={invio}
          onFocus={() => setAperto(true)}
          onBlur={() => setTimeout(() => setAperto(false), 150)}
        />
      </div>
      {aperto && risultati.length > 0 && (
        <div role="listbox" className="glass absolute left-0 right-0 top-full mt-1 z-50 max-h-72 overflow-y-auto rounded-xl p-1">
          {risultati.slice(0, 20).map((p) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={false}
              onMouseDown={() => scegli(p)}
              className="w-full flex items-baseline justify-between gap-3 text-left px-3 py-2 rounded-lg transition-colors hover:bg-[var(--fill-1)]"
            >
              <span className="text-sm truncate">{p.nome}</span>
              <span className="text-[13px] tabular shrink-0" style={{ color: 'var(--color-text-muted)' }}>{p.giacenza} {p.unita_misura}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const quando = (d: string) => new Date(d).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Elenco degli ultimi movimenti sotto il modulo: prodotto, chi o da dove, quantità con segno
export function UltimiMovimenti({ movimenti, segno, dettaglio, vuoto }: {
  movimenti: MovimentoMagazzino[];
  segno: '+' | '−';
  dettaglio: (m: MovimentoMagazzino) => (string | null | undefined)[];
  vuoto: string;
}) {
  if (!movimenti.length) return <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{vuoto}</p>;
  return (
    <ul className="flex flex-col">
      {movimenti.map((m) => (
        <li key={m.id} className="flex items-baseline justify-between gap-4 py-2.5 border-t first:border-t-0" style={{ borderColor: 'var(--glass-border)' }}>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{m.prodotto_nome}</p>
            <p className="text-[13px] truncate" style={{ color: 'var(--color-text-muted)' }}>
              {[quando(m.created_at), ...dettaglio(m)].filter(Boolean).join(' · ')}
            </p>
          </div>
          <span className="text-sm font-semibold tabular shrink-0" style={{ color: segno === '+' ? 'var(--color-success)' : 'var(--color-text-primary)' }}>
            {segno}{m.quantita}
          </span>
        </li>
      ))}
    </ul>
  );
}
