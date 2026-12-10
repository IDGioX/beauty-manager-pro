import React from 'react';
import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import type { FatturatoGiorno } from '../../services/dashboard';
import { useAnimatedCounter } from '../../hooks/useAnimatedCounter';
import { InfoTooltip } from '../ui/InfoTooltip';

const euro = (n: number) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(n);

// Scheda scura: incasso di oggi (ultimo giorno) e i 7 giorni in barre. Nella Dashboard e al passaggio su Report
export const SchedaIncasso: React.FC<{ giorni: FatturatoGiorno[]; className?: string }> = ({ giorni, className = '' }) => {
  const oggi = giorni[giorni.length - 1]?.importo ?? 0;
  const ieri = giorni[giorni.length - 2]?.importo ?? 0;
  const animato = useAnimatedCounter(Math.round(oggi), { duration: 900 });
  const max = Math.max(1, ...giorni.map((g) => g.importo));
  const media = giorni.reduce((s, g) => s + g.importo, 0) / (giorni.length || 1);
  const delta = ieri > 0 ? Math.round(((oggi - ieri) / ieri) * 100) : null;

  return (
    <div className={`scheda-scura ${className}`}>
      <div className="flex items-start gap-3">
        <span className="scheda-scura-icona" aria-hidden><Wallet size={16} /></span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold flex items-center gap-1">
            Incasso di oggi
            <InfoTooltip text="Appuntamenti conclusi e in corso più i pagamenti dei pacchetti. Gli omaggi non contano. Le barre sono gli ultimi 7 giorni, la linea tratteggiata è la loro media." size={13} />
          </p>
          <span className="scheda-scura-chip tabular">
            {delta === null ? 'Ieri nessun incasso' : (
              <>
                {delta >= 0 ? <TrendingUp size={12} aria-hidden /> : <TrendingDown size={12} aria-hidden />}
                {delta >= 0 ? '+' : '−'}{Math.abs(delta)}% su ieri
              </>
            )}
          </span>
        </div>
      </div>

      <p className="mt-5 flex items-baseline gap-1.5 tabular">
        <span className="text-[56px] font-light leading-none" style={{ letterSpacing: '-0.04em' }}>{euro(animato)}</span>
        <span className="text-lg">€</span>
      </p>

      <div className="scheda-scura-grafico mt-6" role="img" aria-label={`Incasso degli ultimi 7 giorni: ${giorni.map((g) => `${g.giorno} ${euro(g.importo)} euro`).join(', ')}`}>
        {media > 0 ? (
          <span className="scheda-scura-media" style={{ bottom: `${(media / max) * 100}%` }} aria-hidden />
        ) : (
          <span className="absolute inset-x-0 top-1/3 text-center text-[13px]" style={{ color: 'rgb(255 255 255 / 0.5)' }}>Nessun incasso negli ultimi 7 giorni</span>
        )}
        {giorni.map((g, i) => {
          const h = Math.max(4, (g.importo / max) * 100);
          return (
            <div key={g.data} className="scheda-scura-colonna">
              <span className="scheda-scura-valore tabular" style={{ bottom: `calc(${h}% + 6px)` }}>{g.giorno} · {euro(g.importo)} €</span>
              <span
                className={`scheda-scura-barra ${i === giorni.length - 1 ? 'is-oggi' : ''}`}
                style={{ height: `${h}%`, animationDelay: `${i * 45}ms` }}
              />
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-7 gap-1.5 mt-2 text-center text-xs" style={{ color: 'rgb(255 255 255 / 0.5)' }} aria-hidden>
        {giorni.map((g, i) => <span key={g.data} style={i === giorni.length - 1 ? { color: '#fff' } : undefined}>{g.giorno}</span>)}
      </div>
    </div>
  );
};
