import { invoke } from '@tauri-apps/api/core';
import React, { useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { aziendaService } from '../services/azienda';
import { backupService } from '../services/backup';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { AlertCircle, Upload } from 'lucide-react';
import { AuthScreen } from './Login';

export const FirstUserRegistration: React.FC = () => {
  const { registerFirstUser, isLoading, error, clearError } = useAuthStore();
  const [formData, setFormData] = useState({
    nomeAzienda: '',
    username: '',
    password: '',
    confirmPassword: '',
    keyword: '',
  });
  const [formError, setFormError] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  const handleRestoreFromBackup = async () => {
    try {
      setIsRestoring(true);
      setRestoreError('');
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        title: 'Seleziona file di backup',
        filters: [{ name: 'Backup Beauty Manager', extensions: ['bmbackup'] }],
        multiple: false,
      });
      if (!selected) { setIsRestoring(false); return; }
      const filePath = typeof selected === 'string' ? selected : (selected as any).path || String(selected);
      if (!filePath) { setIsRestoring(false); return; }

      await backupService.restoreBackupFirstSetup(filePath);
      try { const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch(); } catch { window.location.reload(); }
    } catch (err: any) {
      setRestoreError(typeof err === 'string' ? err : err?.message || 'Errore durante il ripristino del backup');
      setIsRestoring(false);
    }
  };

  const handleNext = () => {
    setFormError('');
    if (!formData.nomeAzienda.trim()) {
      setFormError('Il nome dell\'azienda è obbligatorio');
      return;
    }
    if (!formData.username.trim()) {
      setFormError('Lo username è obbligatorio');
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    clearError();

    if (formData.password.length < 4) {
      setFormError('La password deve essere di almeno 4 caratteri');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setFormError('Le password non corrispondono');
      return;
    }
    if (!formData.keyword.trim()) {
      setFormError('La keyword di recupero è obbligatoria');
      return;
    }

    try {
      await registerFirstUser({
        username: formData.username,
        password: formData.password,
        role: 'admin',
        nome: formData.username,
        cognome: 'Admin',
      });

      // La parola di recupero va nel database come hash, non nel browser di questo PC
      await invoke('set_recovery_keyword', { sessionToken: useAuthStore.getState().sessionToken, keyword: formData.keyword }).catch(() => {});

      // Aggiorna il nome dell'azienda
      try {
        await aziendaService.updateAzienda({
          nome_centro: formData.nomeAzienda.trim(),
          orario_apertura: '09:00',
          orario_chiusura: '19:00',
          slot_durata_minuti: 15,
          giorni_lavorativi: '[1,2,3,4,5,6]',
        });
      } catch {
        // Non bloccare la registrazione se l'aggiornamento azienda fallisce
        console.error('Errore aggiornamento nome azienda');
      }

      // Ricarica l'app per far partire il controllo licenza
      try { const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch(); } catch { window.location.reload(); }
    } catch (err: any) {
      setFormError(typeof err === 'string' ? err : err?.message || 'Errore durante la registrazione');
    }
  };

  const errore = formError || error || restoreError;

  return (
    <AuthScreen footer={`Passo ${step} di 2`}>
      <div className="text-center mb-7">
        <h1 className="text-[26px] font-bold" style={{ letterSpacing: '-0.02em' }}>
          {step === 1 ? 'Benvenuta' : 'Proteggi l’accesso'}
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
          {step === 1 ? 'Due minuti per preparare Beauty Manager Pro per il tuo centro.' : 'Scegli la password e una parola per recuperarla.'}
        </p>
      </div>

      {errore && (
        <div role="alert" className="flex items-start gap-2 px-3.5 py-2.5 mb-5 rounded-xl text-sm font-medium" style={{ background: 'color-mix(in srgb, var(--color-danger) 12%, var(--card-bg))', color: 'var(--color-danger)' }}>
          <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden />
          {errore}
        </div>
      )}

      {step === 1 ? (
        <form onSubmit={(e) => { e.preventDefault(); handleNext(); }} className="space-y-4">
          <Input
            label="Nome del centro"
            value={formData.nomeAzienda}
            onChange={(e) => setFormData({ ...formData, nomeAzienda: e.target.value })}
            placeholder="Es. Amea Beauty"
            autoFocus
          />
          <Input
            label="Nome utente"
            autoComplete="username"
            value={formData.username}
            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
            helperText="Lo userai per entrare"
          />
          <Button type="submit" size="lg" className="w-full !mt-6">Avanti</Button>

          <div className="flex items-center gap-3 py-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
            <span className="flex-1 h-px" style={{ background: 'var(--glass-border)' }} />
            oppure
            <span className="flex-1 h-px" style={{ background: 'var(--glass-border)' }} />
          </div>
          <Button type="button" variant="secondary" size="lg" className="w-full" onClick={handleRestoreFromBackup} loading={isRestoring}>
            {!isRestoring && <Upload size={16} aria-hidden />}
            {isRestoring ? 'Ripristino in corso…' : 'Ripristina da un backup'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Password"
              type="password"
              autoComplete="new-password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              helperText="Almeno 4 caratteri"
              autoFocus
            />
            <Input
              label="Ripetila"
              type="password"
              autoComplete="new-password"
              value={formData.confirmPassword}
              onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
            />
          </div>
          <Input
            label="Parola di recupero"
            value={formData.keyword}
            onChange={(e) => setFormData({ ...formData, keyword: e.target.value })}
            helperText="Se dimentichi la password, con questa ne imposti una nuova."
          />
          <div className="grid grid-cols-2 gap-2 !mt-6">
            <Button type="button" variant="secondary" size="lg" onClick={() => setStep(1)} disabled={isLoading}>Indietro</Button>
            <Button type="submit" size="lg" loading={isLoading}>Crea l’account</Button>
          </div>
        </form>
      )}
    </AuthScreen>
  );
};
