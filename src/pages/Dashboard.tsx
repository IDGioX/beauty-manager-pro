import React, { useState, useEffect, useRef } from 'react';
import {
  TrendingUp, TrendingDown, ChevronRight, Cake, UserX, PackageX, CalendarX2,
  RefreshCw, SlidersHorizontal, RotateCcw, GripVertical, Clock,
} from 'lucide-react';
import { Reorder, useDragControls } from 'framer-motion';
import { dashboardService, DashboardCompleto } from '../services/dashboard';
import { useAuthStore } from '../stores/authStore';
import { useAnimatedCounter } from '../hooks/useAnimatedCounter';
import { DashboardCharts } from '../components/dashboard/DashboardCharts';
import { useDashboardStore, DashboardSection, DashboardSectionId } from '../stores/dashboardStore';
import { InfoTooltip } from '../components/ui/InfoTooltip';

// ============================================
// HELPERS
// ============================================

function getGreeting(): string {
  const ora = new Date().getHours();
  if (ora >= 5 && ora < 12) return 'Buongiorno';
  if (ora >= 12 && ora < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatEuroDecimal(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function calcTrendPercent(oggi: number, confronto: number): { value: number; positive: boolean } | null {
  if (confronto === 0 && oggi === 0) return null;
  if (confronto === 0) return { value: 100, positive: true };
  const pct = ((oggi - confronto) / confronto) * 100;
  return { value: Math.abs(Math.round(pct)), positive: pct >= 0 };
}

function formatAttesa(minuti: number): string {
  if (minuti >= 1440) {
    const giorni = Math.floor(minuti / 1440);
    const ore = Math.floor((minuti % 1440) / 60);
    return `tra ${giorni} g${ore > 0 ? ` ${ore} h` : ''}`;
  }
  if (minuti >= 60) {
    const ore = Math.floor(minuti / 60);
    const min = minuti % 60;
    return `tra ${ore} h${min > 0 ? ` ${min} min` : ''}`;
  }
  return minuti <= 0 ? 'adesso' : `tra ${minuti} min`;
}

// I titoli vivono qui, non nello store: quelli salvati sul PC restano dei nomi vecchi
const SECTION_TITLES: Record<DashboardSectionId, string> = {
  oggi: 'Oggi',
  prossimi_appuntamenti: 'Prossimi appuntamenti',
  azioni: 'Da fare',
  andamento: 'Il mese',
  grafici: 'Ultimi 7 giorni',
  trattamenti_top: 'Trattamenti di oggi',
};

// ============================================
// PEZZI DI BASE
// ============================================

const AnimatedNumber: React.FC<{ value: number }> = ({ value }) => {
  const animated = useAnimatedCounter(value, { duration: 700, easing: 'easeOut' });
  return <>{animated}</>;
};

const AnimatedEuro: React.FC<{ value: number }> = ({ value }) => {
  const animated = useAnimatedCounter(Math.round(value), { duration: 700, easing: 'easeOut' });
  return <>{formatEuro(animated)}</>;
};

const Section: React.FC<{ title: string; action?: React.ReactNode; children: React.ReactNode }> = ({ title, action, children }) => (
  <section aria-label={title}>
    <div className="flex items-center justify-between mb-2.5 px-1">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

const Muted: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <span className={className} style={{ color: 'var(--color-text-muted)' }}>{children}</span>
);

const Trend: React.FC<{ trend: { value: number; positive: boolean } | null; label: string }> = ({ trend, label }) =>
  trend ? (
    <span className="inline-flex items-center gap-1 tabular" style={{ color: trend.positive ? 'var(--color-success)' : 'var(--color-danger)' }}>
      {trend.positive ? <TrendingUp size={13} aria-hidden /> : <TrendingDown size={13} aria-hidden />}
      {trend.positive ? '+' : '−'}{trend.value}% {label}
    </span>
  ) : null;

// Barra di avanzamento: il colore si accende solo quando segnala qualcosa
const Meter: React.FC<{ value: number; tone?: string; label: string }> = ({ value, tone = 'var(--color-primary)', label }) => (
  <div
    role="meter"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(value)}
    className="h-1.5 rounded-full overflow-hidden"
    style={{ background: 'var(--fill-1)' }}
  >
    <div className="h-full rounded-full transition-ui duration-700" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: tone }} />
  </div>
);

const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => <div className={`rounded-lg shimmer ${className}`} />;

// ============================================
// PROPS
// ============================================

interface DashboardProps {
  onNavigate?: (page: string) => void;
  onOpenAppuntamento?: (appuntamentoId: string) => void;
  onOpenCliente?: (clienteId: string) => void;
}

// ============================================
// PERSONALIZZA (riordino e visibilità delle sezioni)
// ============================================

const Switch: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className="relative w-[38px] h-[22px] rounded-full shrink-0"
    style={{ background: checked ? 'var(--color-success)' : 'var(--fill-1)' }}
  >
    <span
      className="absolute top-[2px] w-[18px] h-[18px] rounded-full bg-white transition-[left] duration-200"
      style={{ left: checked ? 18 : 2, boxShadow: '0 1px 3px rgb(0 0 0 / 0.25)' }}
    />
  </button>
);

const CustomizePanelItem: React.FC<{ section: DashboardSection; onToggle: () => void }> = ({ section, onToggle }) => {
  const controls = useDragControls();
  const title = SECTION_TITLES[section.id] ?? section.label;
  return (
    <Reorder.Item
      value={section}
      dragControls={controls}
      dragListener={false}
      className="flex items-center gap-2 px-2 py-1.5 rounded-lg"
    >
      <button
        onPointerDown={(e) => controls.start(e)}
        className="icon-button w-7 h-7 cursor-grab active:cursor-grabbing touch-none"
        aria-label={`Trascina per spostare ${title}`}
      >
        <GripVertical size={15} />
      </button>
      <span className="flex-1 text-sm truncate" style={{ color: section.visible ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>
        {title}
      </span>
      <Switch checked={section.visible} onChange={onToggle} label={`Mostra ${title}`} />
    </Reorder.Item>
  );
};

const CustomizePanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { sections, toggleSection, reorderSections, resetSections } = useDashboardStore();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', esc);
    };
  }, [onClose]);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Personalizza la dashboard"
      className="glass absolute right-0 top-full mt-2 z-50 w-[300px] rounded-2xl p-2 animate-glass-in"
      style={{ transformOrigin: 'top right' }}
    >
      <p className="px-2 pt-1 pb-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
        Trascina per cambiare l'ordine, spegni ciò che non ti serve.
      </p>
      <Reorder.Group axis="y" values={sections} onReorder={reorderSections} className="space-y-0.5">
        {sections.map((section) => (
          <CustomizePanelItem key={section.id} section={section} onToggle={() => toggleSection(section.id)} />
        ))}
      </Reorder.Group>
      <button onClick={resetSections} className="menu-item mt-1 justify-center text-[13px]" style={{ color: 'var(--color-text-secondary)' }}>
        <RotateCcw size={13} />
        Ripristina l'ordine iniziale
      </button>
    </div>
  );
};

// ============================================
// DASHBOARD
// ============================================

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate, onOpenAppuntamento, onOpenCliente }) => {
  const user = useAuthStore((state) => state.user);
  const [data, setData] = useState<DashboardCompleto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { sections, isCustomizing, setCustomizing } = useDashboardStore();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setData(await dashboardService.getDashboardCompleto());
    } catch (error) {
      console.error('Errore caricamento dashboard:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const dataFormattata = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const trendVsIeri = data ? calcTrendPercent(data.fatturato_oggi, data.fatturato_ieri) : null;
  const trendVsSettimanaScorsa = data ? calcTrendPercent(data.fatturato_oggi, data.fatturato_stesso_giorno_settimana_scorsa) : null;

  // ============================================
  // OGGI: il prossimo cliente guida, i numeri della giornata accanto
  // ============================================

  const renderOggi = () => {
    const app = data?.appuntamenti_oggi;
    const prossimo = data?.prossimo_appuntamento;
    const sat = data?.saturazione_oggi_percentuale ?? 0;
    const statiOggi = app
      ? [
          { n: app.in_corso, label: 'in corso', color: 'var(--color-primary)' },
          { n: app.in_ritardo, label: 'in ritardo', color: 'var(--color-danger)' },
          { n: app.in_attesa, label: 'da confermare', color: 'var(--color-warning)' },
          { n: app.confermati, label: 'confermati', color: 'var(--color-text-muted)' },
          { n: app.completati, label: 'conclusi', color: 'var(--color-text-muted)' },
        ].filter((s) => s.n > 0)
      : [];

    return (
      <div className="surface grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] overflow-hidden">
        {/* Prossimo cliente */}
        <button
          type="button"
          disabled={!prossimo}
          onClick={() => prossimo && onOpenAppuntamento?.(prossimo.id)}
          className="text-left p-6 flex flex-col justify-between gap-6 disabled:cursor-default enabled:hover:bg-[var(--card-hover)] transition-colors"
        >
          <div className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--color-text-secondary)' }}>
            <Clock size={15} aria-hidden style={{ color: 'var(--color-primary)' }} />
            Prossimo cliente
            <InfoTooltip text="Il prossimo appuntamento da adesso in poi, con il tempo che manca, il trattamento e l'operatrice." />
          </div>
          {loading ? (
            <div className="space-y-2"><Skeleton className="h-8 w-56" /><Skeleton className="h-4 w-40" /></div>
          ) : prossimo ? (
            <div className="min-w-0">
              <p className="text-[13px] font-semibold tabular" style={{ color: 'var(--color-primary)' }}>
                {new Date(prossimo.data_ora_inizio).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · {formatAttesa(prossimo.minuti_mancanti)}
              </p>
              <p className="text-[26px] font-bold leading-tight truncate mt-0.5" style={{ letterSpacing: '-0.02em' }}>
                {prossimo.cliente_nome} {prossimo.cliente_cognome}
              </p>
              <p className="text-sm truncate mt-1" style={{ color: 'var(--color-text-secondary)' }}>
                {prossimo.trattamento_nome} · con {prossimo.operatrice_nome}
              </p>
            </div>
          ) : (
            <div>
              <p className="text-[22px] font-semibold" style={{ color: 'var(--color-text-secondary)' }}>
                {app?.totale ? 'Nessun altro appuntamento' : 'Nessun appuntamento oggi'}
              </p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>
                {app?.totale ? 'Gli appuntamenti di oggi sono finiti.' : "L'agenda di oggi è libera."}
              </p>
            </div>
          )}
        </button>

        {/* Numeri della giornata */}
        <div className="divide-y lg:border-l" style={{ borderColor: 'var(--glass-border)' }}>
          <button type="button" onClick={() => onNavigate?.('agenda')} className="w-full text-left px-6 py-4 hover:bg-[var(--card-hover)] transition-colors flex items-start gap-4" style={{ borderColor: 'var(--glass-border)' }}>
            <div className="flex-1 min-w-0">
              <p className="text-sm flex items-center gap-1" style={{ color: 'var(--color-text-secondary)' }}>
                Appuntamenti
                <InfoTooltip text="Appuntamenti di oggi, esclusi gli annullati, divisi per stato." />
              </p>
              <div className="mt-1 text-[13px] flex flex-wrap gap-x-3 gap-y-0.5">
                {loading ? <Skeleton className="h-4 w-40" /> : statiOggi.length > 0 ? statiOggi.map((s) => (
                  <span key={s.label} className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.color }} aria-hidden />
                    <span className="tabular">{s.n}</span> {s.label}
                  </span>
                )) : <Muted>Nessuno oggi</Muted>}
              </div>
            </div>
            <span className="text-[28px] font-bold tabular leading-none mt-1">
              {loading ? '–' : <AnimatedNumber value={app?.totale ?? 0} />}
            </span>
          </button>

          <div className="px-6 py-4 flex items-start gap-4" style={{ borderColor: 'var(--glass-border)' }}>
            <div className="flex-1 min-w-0">
              <p className="text-sm flex items-center gap-1" style={{ color: 'var(--color-text-secondary)' }}>
                Incasso
                <InfoTooltip text="Appuntamenti conclusi e in corso di oggi, più i pagamenti dei pacchetti incassati oggi. Gli omaggi non contano. Il confronto è con ieri e con lo stesso giorno della settimana scorsa." />
              </p>
              <div className="mt-1 text-[13px] flex flex-wrap gap-x-3 gap-y-0.5">
                {loading ? <Skeleton className="h-4 w-40" /> : (trendVsIeri || trendVsSettimanaScorsa) ? (
                  <>
                    <Trend trend={trendVsIeri} label="su ieri" />
                    <Trend trend={trendVsSettimanaScorsa} label="sulla settimana scorsa" />
                  </>
                ) : <Muted>Ancora nessun incasso</Muted>}
              </div>
            </div>
            <span className="text-[28px] font-bold tabular leading-none mt-1">
              {loading ? '–' : <AnimatedEuro value={data?.fatturato_oggi ?? 0} />}
            </span>
          </div>

          <button type="button" onClick={() => onNavigate?.('agenda')} className="w-full text-left px-6 py-4 hover:bg-[var(--card-hover)] transition-colors" style={{ borderColor: 'var(--glass-border)' }}>
            <div className="flex items-start gap-4">
              <p className="flex-1 text-sm flex items-center gap-1" style={{ color: 'var(--color-text-secondary)' }}>
                Agenda occupata
                <InfoTooltip text="Quanto è piena l'agenda di oggi rispetto agli orari del centro e alle operatrici attive." />
              </p>
              <div className="text-[28px] font-bold tabular leading-none">{loading ? '–' : `${Math.round(sat)}%`}</div>
            </div>
            <div className="mt-3"><Meter value={sat} label="Agenda occupata oggi" /></div>
          </button>
        </div>
      </div>
    );
  };

  // ============================================
  // DA FARE: elenco, in risalto solo ciò che chiede un intervento
  // ============================================

  const renderAzioni = () => {
    const alertProdotti = (data?.alert_prodotti_sotto_scorta ?? 0) + (data?.alert_prodotti_in_scadenza ?? 0);
    const compleanni = data?.compleanni_oggi ?? [];
    const righe: { key: string; icon: React.ElementType; tone: string; count: number; title: string; detail: React.ReactNode; info: string; onClick?: () => void }[] = [
      {
        key: 'churn', icon: UserX, tone: 'var(--color-warning)', count: data?.clienti_churn_count ?? 0,
        title: 'Clienti da ricontattare', detail: 'Non vengono da oltre 90 giorni',
        info: 'Clienti attivi senza appuntamenti da oltre 90 giorni: rischiano di non tornare.',
        onClick: () => onNavigate?.('clienti'),
      },
      {
        key: 'compleanni', icon: Cake, tone: 'var(--color-primary)', count: compleanni.length,
        title: 'Compleanni di oggi',
        detail: compleanni.length > 0 ? compleanni.map((c, i) => (
          <React.Fragment key={c.id}>
            <span
              role="link"
              tabIndex={0}
              className="underline-offset-2 hover:underline cursor-pointer"
              onClick={(e) => { e.stopPropagation(); onOpenCliente?.(c.id); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onOpenCliente?.(c.id); } }}
            >
              {c.nome} {c.cognome}
            </span>
            {i < compleanni.length - 1 ? ', ' : ''}
          </React.Fragment>
        )) : 'Nessuno oggi',
        info: 'Clienti attivi che compiono gli anni oggi. Tocca un nome per aprire la scheda e mandare gli auguri.',
      },
      {
        key: 'noshow', icon: CalendarX2, tone: 'var(--color-danger)', count: data?.no_show_recenti ?? 0,
        title: 'Non presentate', detail: 'Ultimi 30 giorni, da riprogrammare',
        info: 'Appuntamenti degli ultimi 30 giorni in cui la cliente non si è presentata.',
        onClick: () => onNavigate?.('clienti'),
      },
      {
        key: 'prodotti', icon: PackageX, tone: 'var(--color-danger)', count: alertProdotti,
        title: 'Prodotti da controllare',
        detail: `${data?.alert_prodotti_sotto_scorta ?? 0} sotto scorta · ${data?.alert_prodotti_in_scadenza ?? 0} in scadenza`,
        info: 'Prodotti sotto la scorta minima e prodotti che scadono entro 30 giorni.',
        onClick: () => onNavigate?.('magazzino'),
      },
    ];
    // Prima ciò che chiede un intervento
    const ordinate = [...righe].sort((a, b) => Number(b.count > 0) - Number(a.count > 0));

    return (
      <div className="surface divide-y overflow-hidden" style={{ borderColor: 'var(--glass-border)' }}>
        {ordinate.map((r) => {
          const Icon = r.icon;
          const attiva = r.count > 0;
          const Tag = r.onClick ? 'button' : 'div';
          return (
            <Tag
              key={r.key}
              {...(r.onClick ? { type: 'button' as const, onClick: r.onClick } : {})}
              className={`w-full text-left flex items-center gap-3.5 px-4 py-3 ${r.onClick ? 'hover:bg-[var(--card-hover)] transition-colors' : ''}`}
              style={{ borderColor: 'var(--glass-border)' }}
            >
              <span
                className="w-8 h-8 rounded-[9px] grid place-items-center shrink-0"
                style={{
                  background: attiva ? r.tone : 'var(--fill-2)',
                  color: attiva ? '#fff' : 'var(--color-text-muted)',
                }}
                aria-hidden
              >
                <Icon size={16} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1 text-[15px] font-medium" style={{ color: attiva ? 'var(--color-text-primary)' : 'var(--color-text-secondary)' }}>
                  {r.title}
                  <InfoTooltip text={r.info} size={13} />
                </span>
                <span className="block text-[13px] truncate" style={{ color: 'var(--color-text-muted)' }}>
                  {loading ? '…' : r.detail}
                </span>
              </span>
              <span className="text-[17px] font-semibold tabular" style={{ color: attiva ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>
                {loading ? '' : r.count}
              </span>
              {r.onClick && <ChevronRight size={16} aria-hidden style={{ color: 'var(--color-text-muted)' }} />}
            </Tag>
          );
        })}
      </div>
    );
  };

  // ============================================
  // IL MESE: un pannello, quattro misure
  // ============================================

  const renderAndamento = () => {
    const now = new Date();
    const giorniMese = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const pctMese = (now.getDate() / giorniMese) * 100;
    const satSett = data?.saturazione_settimana_percentuale ?? 0;
    const cell = 'px-5 py-4 min-w-0';
    return (
      <div className="surface grid grid-cols-2 xl:grid-cols-4 overflow-hidden divide-x divide-y xl:divide-y-0" style={{ borderColor: 'var(--glass-border)' }}>
        <div className={cell} style={{ borderColor: 'var(--glass-border)' }}>
          <p className="text-sm flex items-center gap-1" style={{ color: 'var(--color-text-secondary)' }}>
            Incasso del mese
            <InfoTooltip text="Incassato nel mese: appuntamenti conclusi e in corso più i pagamenti dei pacchetti. La previsione aggiunge gli appuntamenti in programma, le rate del mese e i residui dei pacchetti attivi." />
          </p>
          <p className="text-[22px] font-bold tabular mt-1">{loading ? '–' : <AnimatedEuro value={data?.fatturato_mese ?? 0} />}</p>
          <div className="mt-2.5"><Meter value={pctMese} tone="var(--color-text-muted)" label="Giorni del mese trascorsi" /></div>
          <p className="text-xs mt-1.5 tabular" style={{ color: 'var(--color-text-muted)' }}>
            {Math.round(pctMese)}% del mese trascorso
            {(data?.fatturato_previsione ?? 0) > 0 && <> · previsti {formatEuro(data!.fatturato_previsione)}</>}
          </p>
        </div>
        <div className={cell} style={{ borderColor: 'var(--glass-border)' }}>
          <p className="text-sm flex items-center gap-1" style={{ color: 'var(--color-text-secondary)' }}>
            Nuovi clienti
            <InfoTooltip text="Clienti registrati per la prima volta questo mese. Attivi: con almeno un appuntamento nel mese." />
          </p>
          <p className="text-[22px] font-bold tabular mt-1">{loading ? '–' : <AnimatedNumber value={data?.nuovi_clienti_mese ?? 0} />}</p>
          <p className="text-xs mt-1 tabular" style={{ color: 'var(--color-text-muted)' }}>{data?.clienti_attivi_mese ?? 0} clienti attivi nel mese</p>
        </div>
        <div className={cell} style={{ borderColor: 'var(--glass-border)' }}>
          <p className="text-sm flex items-center gap-1" style={{ color: 'var(--color-text-secondary)' }}>
            Scontrino medio
            <InfoTooltip text="Incasso diviso per il numero di appuntamenti conclusi: oggi e come media del mese." />
          </p>
          <p className="text-[22px] font-bold tabular mt-1">{formatEuroDecimal(data?.scontrino_medio_mese ?? 0)}</p>
          <p className="text-xs mt-1 tabular" style={{ color: 'var(--color-text-muted)' }}>oggi {formatEuroDecimal(data?.scontrino_medio_oggi ?? 0)}</p>
        </div>
        <div className={cell} style={{ borderColor: 'var(--glass-border)' }}>
          <p className="text-sm flex items-center gap-1" style={{ color: 'var(--color-text-secondary)' }}>
            Agenda della settimana
            <InfoTooltip text="Quanto è piena l'agenda della settimana rispetto agli orari del centro. Sotto il 50% ci sono molti orari da riempire." />
          </p>
          <p className="text-[22px] font-bold tabular mt-1">{Math.round(satSett)}%</p>
          <div className="mt-2.5"><Meter value={satSett} tone={satSett < 50 ? 'var(--color-warning)' : 'var(--color-primary)'} label="Agenda occupata questa settimana" /></div>
        </div>
      </div>
    );
  };

  // ============================================
  // TRATTAMENTI DI OGGI
  // ============================================

  const renderTrattamentiTop = () => (
    <div className="surface p-5">
      {loading ? (
        <div className="space-y-3"><Skeleton className="h-9" /><Skeleton className="h-9" /><Skeleton className="h-9" /></div>
      ) : data && data.trattamenti_top_oggi.length > 0 ? (
        <ul className="space-y-3.5">
          {data.trattamenti_top_oggi.map((t) => {
            const max = data.trattamenti_top_oggi[0]?.count || 1;
            return (
              <li key={t.nome}>
                <div className="flex items-baseline justify-between gap-3 mb-1.5">
                  <span className="text-sm font-medium truncate">{t.nome}</span>
                  <span className="text-sm tabular shrink-0" style={{ color: 'var(--color-text-secondary)' }}>
                    {t.count} × · <span style={{ color: 'var(--color-text-primary)', fontWeight: 600 }}>{formatEuro(t.ricavo)}</span>
                  </span>
                </div>
                <Meter value={(t.count / max) * 100} label={`${t.nome}: ${t.count} oggi`} />
              </li>
            );
          })}
          {data.vendita_prodotti_oggi > 0 && (
            <li className="flex justify-between pt-3 text-sm" style={{ boxShadow: 'inset 0 0.5px 0 var(--glass-border)' }}>
              <span style={{ color: 'var(--color-text-secondary)' }}>Prodotti venduti oggi</span>
              <span className="font-semibold tabular">{formatEuro(data.vendita_prodotti_oggi)}</span>
            </li>
          )}
        </ul>
      ) : (
        <p className="text-sm py-6 text-center" style={{ color: 'var(--color-text-muted)' }}>Nessun trattamento concluso oggi.</p>
      )}
    </div>
  );

  // ============================================
  // PROSSIMI APPUNTAMENTI
  // ============================================

  const renderProssimiAppuntamenti = () => (
    <div className="surface overflow-hidden">
      {loading ? (
        <div className="p-4 space-y-3"><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>
      ) : data && data.prossimi_appuntamenti.length > 0 ? (
        <ul className="divide-y" style={{ borderColor: 'var(--glass-border)' }}>
          {data.prossimi_appuntamenti.map((app) => {
            const inizio = new Date(app.data_ora_inizio);
            const isOggi = inizio.toDateString() === new Date().toDateString();
            return (
              <li key={app.id} style={{ borderColor: 'var(--glass-border)' }}>
                <button
                  type="button"
                  onClick={() => onOpenAppuntamento?.(app.id)}
                  className="w-full text-left flex items-center gap-4 px-4 py-3 hover:bg-[var(--card-hover)] transition-colors"
                >
                  <span className="w-14 shrink-0">
                    <span className="block text-[15px] font-semibold tabular">
                      {inizio.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
                      {isOggi ? 'oggi' : inizio.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}
                    </span>
                  </span>
                  <span className="w-1 self-stretch rounded-full shrink-0" style={{ background: app.operatrice_colore || 'var(--color-primary)' }} aria-hidden />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-medium truncate">{app.cliente_nome} {app.cliente_cognome}</span>
                    <span className="block text-[13px] truncate" style={{ color: 'var(--color-text-secondary)' }}>
                      {app.trattamento_nome || 'Nessun trattamento'} · {app.operatrice_nome}
                    </span>
                  </span>
                  <span className="text-[13px] tabular shrink-0" style={{ color: 'var(--color-text-muted)' }}>{app.trattamento_durata} min</span>
                  <ChevronRight size={16} aria-hidden style={{ color: 'var(--color-text-muted)' }} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm py-8 text-center" style={{ color: 'var(--color-text-muted)' }}>Nessun appuntamento in programma.</p>
      )}
    </div>
  );

  const vediAgenda = (
    <button onClick={() => onNavigate?.('agenda')} className="text-sm font-medium flex items-center gap-0.5" style={{ color: 'var(--color-primary)' }}>
      Agenda <ChevronRight size={15} aria-hidden />
    </button>
  );

  const sectionRenderers: Record<DashboardSectionId, { render: () => React.ReactNode; action?: React.ReactNode }> = {
    oggi: { render: renderOggi },
    prossimi_appuntamenti: { render: renderProssimiAppuntamenti, action: vediAgenda },
    azioni: { render: renderAzioni },
    andamento: { render: renderAndamento },
    grafici: { render: () => <DashboardCharts dashboardData={data} /> },
    trattamenti_top: { render: renderTrattamentiTop },
  };

  return (
    <div className="space-y-8 w-full">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[15px]" style={{ color: 'var(--color-text-secondary)' }}>
          <span className="font-semibold" style={{ color: 'var(--color-text-primary)' }}>{getGreeting()}, {user?.nome || 'benvenuta'}.</span>{' '}
          <span className="first-letter:uppercase inline-block">{dataFormattata}</span>
        </p>
        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              onClick={() => setCustomizing(!isCustomizing)}
              className="btn btn-secondary btn-sm"
              aria-expanded={isCustomizing}
            >
              <SlidersHorizontal size={14} aria-hidden />
              Personalizza
            </button>
            {isCustomizing && <CustomizePanel onClose={() => setCustomizing(false)} />}
          </div>
          <button onClick={loadData} className="icon-button" aria-label="Aggiorna i dati" title="Aggiorna i dati">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="surface px-5 py-4 flex items-center justify-between gap-4">
          <p className="text-sm">I dati della dashboard non si sono caricati.</p>
          <button onClick={loadData} className="btn btn-secondary btn-sm">Riprova</button>
        </div>
      )}

      {/* Sugli schermi larghi gli elenchi stanno affiancati; i pannelli larghi occupano tutta la riga */}
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-x-6 gap-y-8 items-start">
        {sections.filter((s) => s.visible).map((section) => {
          const entry = sectionRenderers[section.id];
          if (!entry) return null;
          const largo = section.id === 'oggi' || section.id === 'andamento' || section.id === 'grafici';
          return (
            <div key={section.id} className={largo ? '2xl:col-span-2' : ''}>
              <Section title={SECTION_TITLES[section.id]} action={entry.action}>
                {entry.render()}
              </Section>
            </div>
          );
        })}
      </div>
    </div>
  );
};
