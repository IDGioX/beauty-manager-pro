import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  UserCog,
  Scissors,
  Package,
  PackageCheck,
  MessageSquare,
  BarChart3,
  Lightbulb,
  Settings,
  LogOut,
  PanelLeft,
} from 'lucide-react';
import { motion, MotionConfig } from 'framer-motion';
import { useThemeStore } from '../../stores/themeStore';
import { useAuthStore } from '../../stores/authStore';
import { aziendaService } from '../../services/azienda';
import { dashboardService, type DashboardCompleto, type FatturatoGiorno } from '../../services/dashboard';
import { SchedaIncasso } from '../dashboard/SchedaIncasso';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onHide: () => void;
  compact: boolean; // solo icone: il pulsante per riaprire sta nella barra in alto
}

type MenuItem = { id: string; label: string; icon: React.ElementType };
type MenuSection = { section: string; items: MenuItem[] };

const menuSections: MenuSection[] = [
  {
    section: 'Giornata',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'agenda', label: 'Agenda', icon: CalendarDays },
    ],
  },
  {
    section: 'Persone',
    items: [
      { id: 'clienti', label: 'Clienti', icon: Users },
      { id: 'operatrici', label: 'Operatori', icon: UserCog },
    ],
  },
  {
    section: 'Servizi',
    items: [
      { id: 'trattamenti', label: 'Trattamenti', icon: Scissors },
      { id: 'pacchetti', label: 'Pacchetti', icon: PackageCheck },
    ],
  },
  {
    section: 'Gestione',
    items: [
      { id: 'magazzino', label: 'Magazzino', icon: Package },
      { id: 'comunicazioni', label: 'Comunicazioni', icon: MessageSquare },
    ],
  },
  {
    section: 'Analisi',
    items: [
      { id: 'report', label: 'Report', icon: BarChart3 },
      { id: 'insights', label: 'Insights', icon: Lightbulb },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = { admin: 'Amministratore', operatrice: 'Operatrice', reception: 'Reception' };
const SCIVOLA = { type: 'spring', bounce: 0.18, duration: 0.38 } as const;


export const Sidebar: React.FC<SidebarProps> = ({ currentPage, onNavigate, onHide, compact }) => {
  const { config } = useThemeStore();
  const { user, logout } = useAuthStore();
  const [nomeCentro, setNomeCentro] = useState('');
  // La pillola di passaggio scivola da una voce all'altra: il solo :hover non sa da dove arriva
  const [sopra, setSopra] = useState<string | null>(null);
  const [numeri, setNumeri] = useState<DashboardCompleto | null>(null);
  const [scheda, setScheda] = useState<{ top: number; left: number; giorni: FatturatoGiorno[] } | null>(null);
  const chiusura = useRef<number>(undefined);

  useEffect(() => {
    aziendaService.getAzienda().then(a => setNomeCentro(a.nome_centro || '')).catch(() => {});
  }, []);

  // I numeri accanto alle voci si aggiornano a ogni cambio di pagina; se mancano, il menu resta com'è
  useEffect(() => {
    dashboardService.getDashboardCompleto().then(setNumeri).catch(() => {});
  }, [currentPage]);

  const meta: Record<string, string | undefined> = numeri ? {
    agenda: numeri.appuntamenti_oggi.totale > 0 ? `${numeri.appuntamenti_oggi.totale} oggi` : undefined,
    clienti: numeri.clienti_churn_count > 0 ? `${numeri.clienti_churn_count} da sentire` : undefined,
    magazzino: numeri.alert_prodotti_sotto_scorta + numeri.alert_prodotti_in_scadenza > 0
      ? `${numeri.alert_prodotti_sotto_scorta + numeri.alert_prodotti_in_scadenza} avvisi` : undefined,
  } : {};

  // Scheda dell'incasso accanto a Report; resta aperta mentre il puntatore ci passa sopra
  const voluta = useRef(false); // i dati arrivano dopo: se il puntatore è già andato via, non aprire
  const apriScheda = (el: HTMLElement) => {
    voluta.current = true;
    window.clearTimeout(chiusura.current);
    const r = el.getBoundingClientRect();
    dashboardService.getChartData()
      .then(d => voluta.current && setScheda({ top: Math.min(r.top + r.height / 2, window.innerHeight - 150), left: r.right + 14, giorni: d.fatturato_giornaliero }))
      .catch(() => {});
  };
  const chiudiScheda = () => {
    chiusura.current = window.setTimeout(() => { voluta.current = false; setScheda(null); }, 160);
  };
  useEffect(() => () => window.clearTimeout(chiusura.current), []);


  const navItem = (item: MenuItem, azione?: () => void) => {
    const Icon = item.icon;
    const isActive = currentPage === item.id;
    const conScheda = item.id === 'report';
    return (
      <button
        key={item.id}
        onClick={() => (azione ? azione() : onNavigate(item.id))}
        onPointerEnter={(e) => { setSopra(item.id); if (conScheda) apriScheda(e.currentTarget); }}
        {...(conScheda ? { onPointerLeave: chiudiScheda, onFocus: (e: React.FocusEvent<HTMLButtonElement>) => apriScheda(e.currentTarget), onBlur: chiudiScheda } : {})}
        aria-current={isActive ? 'page' : undefined}
        aria-label={compact ? item.label : undefined}
        title={compact ? item.label : undefined}
        className={`sidebar-item ${isActive ? 'is-active' : ''} ${compact ? 'justify-center !px-0 !h-10' : ''}`}
      >
        {/* Stesso layoutId su tutte le voci: la pillola passa da una all'altra invece di riapparire */}
        {isActive && <motion.span layoutId="menu-attivo" className="sidebar-pill is-active" transition={SCIVOLA} />}
        {sopra === item.id && !isActive && (
          <motion.span layoutId="menu-sopra" className="sidebar-pill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={SCIVOLA} />
        )}
        <span className="sidebar-icon">
          <Icon size={compact ? 18 : 16} strokeWidth={isActive ? 2.25 : 1.9} />
        </span>
        {!compact && <span className="sidebar-label truncate">{item.label}</span>}
        {!compact && meta[item.id] && <span className="sidebar-label sidebar-meta tabular">{meta[item.id]}</span>}
      </button>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
    <nav
      aria-label="Menu principale"
      className={`glass sidebar relative z-30 flex flex-col h-full shrink-0 ${compact ? 'is-compact w-[60px]' : 'w-[236px]'}`}
    >
      {/* Riga in alto: da aperto ospita i semafori di macOS; da compresso la levetta sta sopra le icone */}
      <div data-tauri-drag-region className={`sidebar-titlebar flex items-center px-2.5 ${compact ? 'justify-center' : 'justify-end'}`}>
        <button
          onClick={onHide}
          className="icon-button"
          aria-label={compact ? 'Espandi il menu' : 'Comprimi il menu'}
          title={`${compact ? 'Espandi' : 'Comprimi'} il menu (⌃⌘S)`}
        >
          <PanelLeft size={18} />
        </button>
      </div>

      {/* In cima chi sei, come l'account in Impostazioni del Mac: il centro e chi sta usando il programma */}
      {!compact && (
        <div className="sidebar-label px-5 pt-1 pb-5">
          {config.customLogo
            ? <img src={config.customLogo} alt={nomeCentro || 'Logo del centro'} className="h-10 w-auto max-w-full object-contain mb-1.5" style={{ outline: 'none' }} />
            : <p className="sidebar-brand-nome">{nomeCentro || 'Il tuo centro'}</p>}
          {user && <p className="sidebar-brand-sotto">{user.nome} · {ROLE_LABEL[user.role] ?? user.role}</p>}
        </div>
      )}

      <div className={`sidebar-nav flex-1 overflow-y-auto pb-3 ${compact ? 'px-2' : 'px-3'}`} onPointerLeave={() => setSopra(null)}>
        {menuSections.map((section, sIdx) => (
          <div
            key={section.section}
            className={sIdx > 0 ? (compact ? 'mt-2.5 pt-2.5' : 'mt-4') : ''}
            style={{ '--i': sIdx, ...(compact && sIdx > 0 ? { boxShadow: 'inset 0 0.5px 0 var(--glass-border)' } : {}) } as React.CSSProperties}
          >
            {!compact && (
              <p className="sidebar-label px-3 mb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>
                {section.section}
              </p>
            )}
            <div className="space-y-0.5">{section.items.map((it) => navItem(it))}</div>
          </div>
        ))}
      </div>

      <div className={`sidebar-nav pb-3 pt-2 space-y-0.5 ${compact ? 'px-2' : 'px-3'}`} style={{ boxShadow: 'inset 0 0.5px 0 var(--glass-border)' }} onPointerLeave={() => setSopra(null)}>
        {navItem({ id: 'settings', label: 'Impostazioni', icon: Settings })}
        {navItem({ id: 'esci', label: 'Esci', icon: LogOut }, logout)}
      </div>

      {/* Fuori dal menu: il vetro e lo scorrimento la taglierebbero */}
      {scheda && createPortal(
        <div
          className="fixed z-50"
          style={{ top: scheda.top, left: scheda.left, translate: '0 -50%' }}
          onPointerEnter={() => window.clearTimeout(chiusura.current)}
          onPointerLeave={chiudiScheda}
        >
          <SchedaIncasso giorni={scheda.giorni} className="w-[300px] animate-glass-in" />
        </div>,
        document.body,
      )}
    </nav>
    </MotionConfig>
  );
};
