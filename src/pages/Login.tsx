import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { useAuthStore } from '../stores/authStore';
import { aziendaService } from '../services/azienda';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';

type LoginView = 'login' | 'recover';

const messaggio = (err: unknown, fallback: string) =>
  typeof err === 'string' ? err : (err as { message?: string })?.message || fallback;

// Schermata fuori dal guscio: un pannello di vetro sul fondo dell'app
export const AuthScreen: React.FC<{ children: React.ReactNode; footer?: React.ReactNode }> = ({ children, footer }) => (
  <div className="app-shell min-h-screen flex flex-col items-center justify-center p-6" data-tauri-drag-region>
    <div className="glass-thick w-full max-w-[400px] rounded-sheet p-8 animate-glass-in">{children}</div>
    {footer && <div className="mt-6 text-xs" style={{ color: 'var(--color-text-muted)' }}>{footer}</div>}
  </div>
);

export const Login: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [appVersion, setAppVersion] = useState('');
  const [nomeCentro, setNomeCentro] = useState('');

  const [view, setView] = useState<LoginView>('login');
  const [keyword, setKeyword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const login = useAuthStore((state) => state.login);

  useEffect(() => {
    getVersion().then(setAppVersion).catch(() => {});
    aziendaService.getAzienda().then(a => setNomeCentro(a.nome_centro || '')).catch(() => {});
    // Con "Ricordami" si ricorda il nome utente; la password non viene mai salvata
    const savedUsername = localStorage.getItem('bmp_saved_username');
    if (savedUsername) setUsername(savedUsername);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);
    try {
      await login(username, password, rememberMe);
      if (rememberMe) localStorage.setItem('bmp_saved_username', username);
      else localStorage.removeItem('bmp_saved_username');
    } catch (err) {
      setError(messaggio(err, 'Nome utente o password non corretti'));
      setIsLoading(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 4) {
      setError('La nuova password deve avere almeno 4 caratteri');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Le due password nuove non coincidono');
      return;
    }
    setIsLoading(true);
    try {
      await invoke('reset_password_with_keyword', { username, keyword, newPassword });
      setSuccess('Password cambiata. Ora puoi entrare con quella nuova.');
      setPassword('');
      backToLogin(false);
    } catch (err) {
      setError(messaggio(err, 'La password non è stata cambiata'));
    } finally {
      setIsLoading(false);
    }
  };

  const backToLogin = (clearMessages = true) => {
    setView('login');
    setKeyword('');
    setNewPassword('');
    setConfirmNewPassword('');
    if (clearMessages) { setError(''); setSuccess(''); }
  };

  return (
    <AuthScreen footer={`Beauty Manager Pro${appVersion ? ` ${appVersion}` : ''}`}>
      <div className="text-center mb-7">
        <h1 className="text-[26px] font-bold" style={{ letterSpacing: '-0.02em' }}>
          {view === 'login' ? (nomeCentro || 'Beauty Manager Pro') : 'Nuova password'}
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
          {view === 'login' ? 'Accedi per iniziare la giornata' : 'Usa la parola di recupero che hai scelto'}
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 px-3.5 py-2.5 mb-5 rounded-xl text-sm font-medium" style={{ background: 'color-mix(in srgb, var(--color-danger) 12%, var(--card-bg))', color: 'var(--color-danger)' }}>
          <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden />
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="flex items-start gap-2 px-3.5 py-2.5 mb-5 rounded-xl text-sm font-medium" style={{ background: 'color-mix(in srgb, var(--color-success) 12%, var(--card-bg))', color: 'var(--color-success)' }}>
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" aria-hidden />
          {success}
        </div>
      )}

      {view === 'login' ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Nome utente"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            disabled={isLoading}
            autoFocus={!username}
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={isLoading}
            autoFocus={!!username}
          />
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer select-none text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="w-4 h-4" />
              Resta collegato
            </label>
            <button
              type="button"
              onClick={() => { setView('recover'); setError(''); setSuccess(''); }}
              className="text-sm font-medium"
              style={{ color: 'var(--color-primary)' }}
            >
              Password dimenticata?
            </button>
          </div>
          <Button type="submit" size="lg" loading={isLoading} className="w-full !mt-6">
            {isLoading ? 'Accesso…' : 'Accedi'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleRecover} className="space-y-4">
          <Input label="Nome utente" type="text" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required disabled={isLoading} autoFocus={!username} />
          <Input label="Parola di recupero" type="text" autoComplete="off" value={keyword} onChange={(e) => setKeyword(e.target.value)} required disabled={isLoading} autoFocus={!!username} />
          <Input label="Nuova password" type="password" autoComplete="new-password" helperText="Almeno 4 caratteri" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required disabled={isLoading} />
          <Input label="Ripeti la nuova password" type="password" autoComplete="new-password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} required disabled={isLoading} />
          <div className="grid grid-cols-2 gap-2 !mt-6">
            <Button type="button" variant="secondary" size="lg" onClick={() => backToLogin()} disabled={isLoading}>Indietro</Button>
            <Button type="submit" size="lg" loading={isLoading}>Cambia</Button>
          </div>
        </form>
      )}
    </AuthScreen>
  );
};
