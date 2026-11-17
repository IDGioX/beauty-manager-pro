import React, { ReactNode, useEffect, useRef, useState } from 'react';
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

  // Menu compresso: resta la colonna di icone, il pulsante per riaprirlo passa nella barra in alto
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
  const navigaRef = useRef(onNavigate);
  navigaRef.current = onNavigate;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.metaKey && e.key.toLowerCase() === 's') { e.preventDefault(); toggleMenu(); }
      // ⌘, (Ctrl+, su Windows) apre le Impostazioni, come nelle app di sistema
      if ((e.metaKey || e.ctrlKey) && e.key === ',') { e.preventDefault(); navigaRef.current('settings'); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Come le barre di macOS: il vetro compare solo quando il contenuto ci scorre sotto
  const [scorrendo, setScorrendo] = useState(false);

  return (
    <div className={`app-shell flex h-screen overflow-hidden ${menuNascosto ? 'menu-nascosto' : ''} ${scorrendo ? 'is-scrolled' : ''}`}>
      {/* Pannello stondato che galleggia staccato dai bordi, come in macOS 27 */}
      <div className={`sidebar-slot shrink-0 ${menuNascosto ? 'is-compact' : ''}`} style={{ width: (menuNascosto ? 60 : 236) + 10 }}>
        <Sidebar currentPage={currentPage} onNavigate={onNavigate} onHide={toggleMenu} compact={menuNascosto} />
      </div>

      <div className="flex-1 min-w-0 relative">
        <Header
          title={pageTitle}
          onNavigate={onNavigate}
          onGoBack={previousPage ? onGoBack : undefined}
        />

        {/* Il contenuto scorre sotto la barra di vetro */}
        <main
          className="absolute inset-0 overflow-y-auto flex flex-col"
          style={{ overscrollBehavior: 'contain' }}
          onScroll={(e) => setScorrendo(e.currentTarget.scrollTop > 2)}
        >
          <div key={currentPage} className="animate-in flex-1 flex flex-col min-h-0 min-w-0 pt-[68px] px-6 pb-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
