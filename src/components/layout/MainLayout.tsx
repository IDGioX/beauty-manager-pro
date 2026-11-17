import React, { ReactNode, useEffect } from 'react';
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

  return (
    <div className="app-shell flex h-screen overflow-hidden">
      <Sidebar currentPage={currentPage} onNavigate={onNavigate} />

      <div className="flex-1 min-w-0 relative">
        <Header title={pageTitle} onNavigate={onNavigate} onGoBack={previousPage ? onGoBack : undefined} />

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
