import React, { useState, useEffect } from 'react';
import { aziendaService } from '../../services/azienda';

// Avvio: il nome del centro e un indicatore, solo per il tempo dei controlli iniziali
export const SplashScreen: React.FC = () => {
  const [nomeCentro, setNomeCentro] = useState('');

  useEffect(() => {
    aziendaService.getAzienda()
      .then(data => {
        if (data.nome_centro && data.nome_centro !== 'Il Mio Centro Estetico') setNomeCentro(data.nome_centro);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="app-shell fixed inset-0 flex flex-col items-center justify-center text-center px-8" data-tauri-drag-region>
      <div className="animate-glass-in">
        <p className="text-[34px] font-bold" style={{ letterSpacing: '-0.025em' }}>{nomeCentro || 'Beauty Manager Pro'}</p>
        {nomeCentro && <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>Beauty Manager Pro</p>}
      </div>
      <div
        role="progressbar"
        aria-label="Avvio in corso"
        className="mt-10 w-40 h-1 rounded-full overflow-hidden"
        style={{ background: 'var(--fill-1)' }}
      >
        <div className="h-full w-1/3 rounded-full splash-bar" style={{ background: 'var(--color-primary)' }} />
      </div>
    </div>
  );
};
