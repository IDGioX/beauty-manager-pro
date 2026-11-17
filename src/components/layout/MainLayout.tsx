import React, { ReactNode, useEffect, useState } from 'react';
import { useAgendaStore } from '../../stores/agendaStore';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

interface MainLayoutProps {
  children: ReactNode;
  currentPage: string;
  pageTitle: string;
  previousPage?: string | null;
  onNavigate: (page: string) => void;
  onGoBack?: () => void;
}

export const MainLayout: React.FC<MainLayoutProps> = ({
  children,
  currentPage,
  pageTitle,
  previousPage,
  onNavigate,
  onGoBack,
}) => {
  // Gli stati automatici (in corso, completato) devono avanzare con qualunque pagina aperta
  useEffect(() => {
    const aggiorna = () => useAgendaStore.getState().aggiornaStatiAutomatici();
    aggiorna();
    const id = setInterval(aggiorna, 60_000);
    return () => clearInterval(id);
  }, []);

  // Menu nascosto come in Mail e Note: sparisce del tutto, il pulsante passa nella barra in alto
  const [menuNascosto, setMenuNascosto] = useState(() => {
    try { return localStorage.getItem('bmp_sidebar_collapsed') === 'true'; } catch { return false; }
  });
  const toggleMenu = () => {
    setMenuNascosto((v) => {
      try { localStorage.setItem('bmp_sidebar_collapsed', String(!v)); } catch {}
      return !v;
    });
    // FullCalendar ricalcola le colonne solo su resize
    setTimeout(() => window.dispatchEvent(new Event('resize')), 300);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.metaKey && e.key.toLowerCase() === 's') { e.preventDefault(); toggleMenu(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`app-shell flex h-screen overflow-hidden ${menuNascosto ? 'menu-nascosto' : ''}`}>
      <div className="sidebar-slot shrink-0 overflow-hidden" style={{ width: menuNascosto ? 0 : 244 }} inert={menuNascosto || undefined}>
        <Sidebar currentPage={currentPage} onNavigate={onNavigate} onHide={toggleMenu} />
      </div>

      <div className="flex-1 min-w-0 relative">
        <Header
          title={pageTitle}
          onNavigate={onNavigate}
          onGoBack={previousPage ? onGoBack : undefined}
          onShowMenu={menuNascosto ? toggleMenu : undefined}
        />

        {/* Il contenuto scorre sotto la barra di vetro */}
        <main className="absolute inset-0 overflow-y-auto flex flex-col" style={{ overscrollBehavior: 'contain' }}>
          <div key={currentPage} className="animate-in flex-1 flex flex-col min-h-0 min-w-0 pt-[68px] px-6 pb-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
