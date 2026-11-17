import React, { useState, useRef, useEffect } from 'react';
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
import { useThemeStore } from '../../stores/themeStore';
import { useAuthStore } from '../../stores/authStore';
import { aziendaService } from '../../services/azienda';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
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

export const Sidebar: React.FC<SidebarProps> = ({ currentPage, onNavigate }) => {
  const { config } = useThemeStore();
  const { user, logout } = useAuthStore();
  const [nomeCentro, setNomeCentro] = useState('');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('bmp_sidebar_collapsed') === 'true'; } catch { return false; }
  });

  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem('bmp_sidebar_collapsed', String(next)); } catch {}
    // FullCalendar ricalcola le colonne solo su resize
    setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
  };

  useEffect(() => {
    aziendaService.getAzienda().then(a => setNomeCentro(a.nome_centro || '')).catch(() => {});
  }, []);

  useEffect(() => {
    if (!showUserMenu) return;
    const close = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setShowUserMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setShowUserMenu(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [showUserMenu]);

  const navItem = (item: MenuItem) => {
    const Icon = item.icon;
    const isActive = currentPage === item.id;
    return (
      <button
        key={item.id}
        onClick={() => onNavigate(item.id)}
        aria-current={isActive ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined}
        title={collapsed ? item.label : undefined}
        className={`sidebar-item ${isActive ? 'is-active' : ''} ${collapsed ? 'justify-center' : ''}`}
      >
        <Icon size={18} strokeWidth={isActive ? 2.25 : 1.9} className="shrink-0" style={{ color: 'var(--color-primary)' }} />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  return (
    <nav
      aria-label="Menu principale"
      className={`glass-bar sidebar relative z-30 flex flex-col h-screen shrink-0 ${collapsed ? 'is-collapsed w-[76px]' : 'w-[244px]'}`}
    >
      {/* Riga dei controlli finestra: su macOS ospita i semafori */}
      <div data-tauri-drag-region className={`sidebar-titlebar flex items-center ${collapsed ? 'justify-center' : 'justify-end'} px-3`}>
        <button
          onClick={toggleCollapse}
          className="icon-button"
          aria-label={collapsed ? 'Espandi il menu' : 'Comprimi il menu'}
          title={collapsed ? 'Espandi il menu' : 'Comprimi il menu'}
        >
          <PanelLeft size={18} />
        </button>
      </div>

      {/* Marchio del centro */}
      {!collapsed && (
        <div className="px-5 pt-1 pb-4">
          {config.customLogo ? (
            <img src={config.customLogo} alt={nomeCentro || 'Logo del centro'} className="h-10 w-auto max-w-full object-contain" style={{ outline: 'none' }} />
          ) : (
            <div className="min-w-0">
              <p className="text-[17px] font-semibold leading-tight truncate" style={{ letterSpacing: '-0.015em' }}>
                {nomeCentro || 'Il tuo centro'}
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Beauty Manager Pro</p>
            </div>
          )}
        </div>
      )}

      <div className={`flex-1 overflow-y-auto ${collapsed ? 'px-3' : 'px-3'} pb-3`}>
        {menuSections.map((section, sIdx) => (
          <div key={section.section} className={sIdx > 0 ? 'mt-4' : ''}>
            {collapsed ? (
              sIdx > 0 && <div className="mx-3 mb-3 h-px" style={{ background: 'var(--glass-border)' }} />
            ) : (
              <p className="px-3 mb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>
                {section.section}
              </p>
            )}
            <div className="space-y-0.5">{section.items.map(navItem)}</div>
          </div>
        ))}
      </div>

      <div className="px-3 pb-3 pt-2 space-y-0.5" style={{ boxShadow: 'inset 0 0.5px 0 var(--glass-border)' }}>
        {navItem({ id: 'settings', label: 'Impostazioni', icon: Settings })}

        {user && (
          <div className="relative" ref={userMenuRef}>
            <button
              onClick={() => setShowUserMenu(v => !v)}
              aria-haspopup="menu"
              aria-expanded={showUserMenu}
              aria-label={collapsed ? `${user.nome} ${user.cognome}` : undefined}
              title={collapsed ? `${user.nome} ${user.cognome}` : undefined}
              className={`sidebar-item h-auto py-1.5 ${collapsed ? 'justify-center' : ''}`}
            >
              <span
                className="w-7 h-7 rounded-full grid place-items-center text-xs font-semibold shrink-0 overflow-hidden"
                style={{ background: 'var(--fill-1)', color: 'var(--color-text-secondary)' }}
              >
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  user.nome?.charAt(0).toUpperCase()
                )}
              </span>
              {!collapsed && (
                <span className="flex-1 min-w-0 text-left">
                  <span className="block text-sm font-medium truncate">{user.nome} {user.cognome}</span>
                  <span className="block text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
                    {ROLE_LABEL[user.role] ?? user.role}
                  </span>
                </span>
              )}
            </button>

            {showUserMenu && (
              <div
                role="menu"
                className={`glass absolute bottom-full mb-2 rounded-xl p-1 animate-glass-in ${collapsed ? 'left-0 w-52' : 'left-0 right-0'}`}
                style={{ transformOrigin: 'bottom left' }}
              >
                <button
                  role="menuitem"
                  onClick={() => { setShowUserMenu(false); logout(); }}
                  className="menu-item"
                  style={{ color: 'var(--color-danger)' }}
                >
                  <LogOut size={16} />
                  Esci
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </nav>
  );
};
