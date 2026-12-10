import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Toast } from '../components/ui/Toast';
import { backupService, BackupInfo, type BackupConfig } from '../services/backup';
import { Segmented } from '../components/ui/Segmented';
import { aziendaService, Azienda, UpdateAziendaInput, OrarioCentro, UpdateOrarioCentroInput, GIORNI_SETTIMANA } from '../services/azienda';
import * as comunicazioniService from '../services/comunicazioni';
import { updaterService, UpdateInfo, UpdateProgress, UpdateStatus } from '../services/updater';
import type { ConfigSmtp, SaveSmtpConfigInput } from '../types/comunicazione';
import { useAuthStore } from '../stores/authStore';
import { useThemeStore } from '../stores/themeStore';
import { Database, Download, Upload, Trash2, Calendar, HardDrive, FolderOpen, Info, Building2, Key, UserCircle, Save, Mail, CheckCircle, AlertCircle, Loader2, Palette, Check, RefreshCw, Rocket, Users } from 'lucide-react';
import { LicenseInfo } from '../components/license/LicenseInfo';
import { UserManagement } from '../components/settings/UserManagement';
import { usePageAction } from '../utils/pageAction';

interface ToastState {
  message: string;
  type: 'success' | 'error';
}

type SettingsTab = 'account' | 'aspetto' | 'backup' | 'azienda' | 'license' | 'smtp' | 'updates' | 'users';

export function Settings() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('azienda');
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [description, setDescription] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  // Account state
  const { user, updateSettings } = useAuthStore();

  // Theme state
  const { config: themeConfig, appliedMode, setTheme, getAvailablePalettes } = useThemeStore();
  const palettes = getAvailablePalettes();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [editingPassword, setEditingPassword] = useState(false);
  const [editingKeyword, setEditingKeyword] = useState(false);
  const [newKeyword, setNewKeyword] = useState('');

  // Azienda state
  const [_azienda, setAzienda] = useState<Azienda | null>(null);
  const [aziendaForm, setAziendaForm] = useState<UpdateAziendaInput>({
    nome_centro: '',
    indirizzo: '',
    citta: '',
    cap: '',
    provincia: '',
    telefono: '',
    email: '',
    piva: '',
    orario_apertura: '09:00',
    orario_chiusura: '19:00',
    slot_durata_minuti: 15,
    giorni_lavorativi: '[1,2,3,4,5,6]',
  });

  // SMTP state
  const [_smtpConfig, setSmtpConfig] = useState<ConfigSmtp | null>(null);
  const [smtpForm, setSmtpForm] = useState<SaveSmtpConfigInput>({
    host: '',
    port: 587,
    username: '',
    password: '',
    from_email: '',
    from_name: '',
    encryption: 'tls',
    enabled: false,
  });
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Orari centro state
  const [_orariCentro, setOrariCentro] = useState<OrarioCentro[]>([]);
  const [orariForm, setOrariForm] = useState<UpdateOrarioCentroInput[]>([]);
  const [savingOrari, setSavingOrari] = useState(false);

  // Backup automatico
  const [backupConfig, setBackupConfig] = useState<BackupConfig | null>(null);
  const saveBackupConfig = async (patch: Partial<BackupConfig>) => {
    if (!backupConfig) return;
    const next = { ...backupConfig, ...patch };
    setBackupConfig(next);
    try { setBackupConfig(await backupService.updateBackupConfig(next)); }
    catch { showToast('Impostazione del backup automatico non salvata', 'error'); setBackupConfig(backupConfig); }
  };
  // Backup fuori dal PC (cloud, chiavetta): se il computer si rompe restano
  const cambiaCartellaBackup = async (cartella: string | null) => {
    await saveBackupConfig({ cartella });
    loadBackups();
  };
  const scegliCartellaBackup = async () => {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const scelta = await open({ directory: true, title: 'Cartella per i backup' });
      if (typeof scelta === 'string') await cambiaCartellaBackup(scelta);
    } catch {
      showToast('Impossibile scegliere la cartella', 'error');
    }
  };

  // Updates state
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
  };

  // Funzione per salvare la palette sia in localStorage che nel database
  const handlePaletteChange = (paletteId: string) => {
    // Aggiorna immediatamente l'UI (localStorage)
    setTheme({ paletteId });

    // Salva nel database per persistenza tra sessioni (in background)
    updateSettings({ palette_id: paletteId }).catch((error) => {
      console.error('Errore salvataggio palette nel database:', error);
    });
  };

  // Funzione per salvare la modalità tema (light/dark/auto)
  const handleThemeModeChange = (mode: 'light' | 'dark' | 'auto') => {
    setTheme({ mode });
    updateSettings({ theme_mode: mode }).catch((error) => {
      console.error('Errore salvataggio modalità tema:', error);
    });
  };

  useEffect(() => {
    loadBackups();
    backupService.getBackupConfig().then(setBackupConfig).catch(() => {});
    loadAzienda();
    loadSmtpConfig();
    loadOrariCentro();
    updaterService.getCurrentVersion().then(version => {
      setUpdateInfo({ available: false, currentVersion: version });
    });

  }, []);

  usePageAction<SettingsTab>('settingsTabChange', (tab) => tab && setActiveTab(tab));

  const loadSmtpConfig = async () => {
    try {
      const config = await comunicazioniService.getSmtpConfig();
      if (config) {
        setSmtpConfig(config);
        setSmtpForm({
          host: config.host,
          port: config.port,
          username: config.username,
          password: config.password,
          from_email: config.from_email,
          from_name: config.from_name || '',
          encryption: config.encryption,
          enabled: config.enabled,
        });
      }
    } catch (error) {
      console.error('Errore caricamento config SMTP:', error);
    }
  };

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      await comunicazioniService.saveSmtpConfig(smtpForm);
      showToast('Configurazione SMTP salvata con successo!', 'success');
      loadSmtpConfig();
    } catch (error) {
      console.error('Errore salvataggio SMTP:', error);
      showToast('Errore durante il salvataggio della configurazione SMTP', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setSmtpTestResult(null);
    try {
      const result = await comunicazioniService.testSmtpConnection(
        smtpForm.host,
        smtpForm.port,
        smtpForm.username,
        smtpForm.password,
        smtpForm.encryption
      );
      setSmtpTestResult({ success: true, message: result });
    } catch (error: any) {
      setSmtpTestResult({ success: false, message: error?.message || 'Connessione fallita' });
    } finally {
      setTestingSmtp(false);
    }
  };

  const loadBackups = async () => {
    try {
      setLoading(true);
      const data = await backupService.listBackups();
      setBackups(data);
    } catch (error) {
      console.error('Errore caricamento backup:', error);
      showToast('Impossibile caricare la lista dei backup', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBackup = async () => {
    try {
      setCreating(true);
      await backupService.createBackup(description || undefined);
      setDescription('');
      showToast('Backup creato con successo!', 'success');
      loadBackups();
    } catch (error) {
      console.error('Errore creazione backup:', error);
      showToast('Errore durante la creazione del backup', 'error');
    } finally {
      setCreating(false);
    }
  };

  const [confirmAction, setConfirmAction] = useState<{ type: string; path: string } | null>(null);
  const [restoreModal, setRestoreModal] = useState<{ path: string; mode: 'smart' | 'full' } | null>(null);
  const [restoreLogModal, setRestoreLogModal] = useState<string | null>(null);

  const openRestoreModal = (path: string) => {
    setRestoreModal({ path, mode: 'smart' });
    setConfirmAction(null);
  };

  const handleConfirmRestore = async () => {
    if (!restoreModal) return;
    const { path, mode } = restoreModal;
    setRestoreModal(null);
    try {
      setLoading(true);
      const result = await backupService.restoreBackupSmart(path, mode);
      if (mode === 'full') {
        showToast(`Ripristino completo eseguito! (${result.tables_restored.length} tabelle) L'app si riavvierà.`, 'success');
        setTimeout(async () => {
          try { const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch(); } catch { window.location.reload(); }
        }, 2000);
      } else {
        showToast(`Dati ripristinati con successo! (${result.tables_restored.length} tabelle) L'app si riavvierà.`, 'success');
        setTimeout(async () => {
          try { const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch(); } catch { window.location.reload(); }
        }, 2000);
      }
    } catch (error: any) {
      console.error('Errore ripristino backup:', error);
      const msg = typeof error === 'string' ? error : error?.message || 'Errore durante il ripristino';
      showToast(msg, 'error');
      setLoading(false);
      // Carica il log di diagnostica e offri all'utente di vederlo
      try {
        const log = await backupService.readRestoreLog();
        if (log && log.trim().length > 0) {
          setRestoreLogModal(log);
        }
      } catch { /* log non disponibile */ }
    }
  };

  const handleDeleteBackup = async (backupPath: string) => {
    try {
      await backupService.deleteBackup(backupPath);
      showToast('Backup eliminato con successo!', 'success');
      loadBackups();
    } catch (error) {
      console.error('Errore eliminazione backup:', error);
      showToast('Errore durante l\'eliminazione del backup', 'error');
    }
  };

  const handleImportBackup = async () => {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        title: 'Seleziona file di backup',
        // Il ripristino legge solo lo zip .bmbackup: gli altri tipi fallivano sempre
        filters: [{ name: 'Backup Beauty Manager', extensions: ['bmbackup'] }],
        multiple: false,
      });
      if (!selected) return;
      const filePath = typeof selected === 'string' ? selected : (selected as any).path || String(selected);
      if (!filePath) return;
      // Apri modal scelta modalità
      openRestoreModal(filePath);
    } catch (error) {
      console.error('Errore importazione backup:', error);
      showToast('Errore durante l\'importazione del backup', 'error');
    }
  };

  const handleOpenBackupFolder = async () => {
    try {
      await backupService.openBackupFolder();
      showToast('Cartella backup aperta', 'success');
    } catch (error) {
      console.error('Errore apertura cartella backup:', error);
      showToast('Errore durante l\'apertura della cartella backup', 'error');
    }
  };

  const loadAzienda = async () => {
    try {
      const data = await aziendaService.getAzienda();
      setAzienda(data);
      setAziendaForm({
        nome_centro: data.nome_centro,
        indirizzo: data.indirizzo || '',
        citta: data.citta || '',
        cap: data.cap || '',
        provincia: data.provincia || '',
        telefono: data.telefono || '',
        email: data.email || '',
        piva: data.piva || '',
        orario_apertura: data.orario_apertura,
        orario_chiusura: data.orario_chiusura,
        slot_durata_minuti: data.slot_durata_minuti,
        giorni_lavorativi: data.giorni_lavorativi,
      });
    } catch (error) {
      console.error('Errore caricamento dati azienda:', error);
      showToast('Errore durante il caricamento dei dati azienda', 'error');
    }
  };

  const loadOrariCentro = async () => {
    try {
      const orari = await aziendaService.getOrariCentro();
      setOrariCentro(orari);
      setOrariForm(orari.map(o => ({
        giorno: o.giorno,
        attivo: o.attivo,
        mattina_inizio: o.mattina_inizio,
        mattina_fine: o.mattina_fine,
        pomeriggio_inizio: o.pomeriggio_inizio,
        pomeriggio_fine: o.pomeriggio_fine,
      })));
    } catch (e) {
      console.error('Errore caricamento orari centro:', e);
    }
  };

  const handleSaveOrari = async () => {
    setSavingOrari(true);
    try {
      await aziendaService.updateOrariCentro(orariForm);
      showToast('Orari salvati con successo', 'success');
      loadOrariCentro();
    } catch (e) {
      console.error('Errore salvataggio orari:', e);
      showToast('Errore durante il salvataggio degli orari', 'error');
    } finally {
      setSavingOrari(false);
    }
  };

  const updateOrarioField = (giorno: number, field: keyof UpdateOrarioCentroInput, value: any) => {
    setOrariForm(prev => prev.map(o => o.giorno === giorno ? { ...o, [field]: value } : o));
  };

  const handleUpdateAzienda = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      await aziendaService.updateAzienda(aziendaForm);
      showToast('Dati azienda aggiornati con successo!', 'success');
      loadAzienda();
    } catch (error) {
      console.error('Errore aggiornamento dati azienda:', error);
      showToast('Errore durante l\'aggiornamento dei dati azienda', 'error');
    } finally {
      setLoading(false);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleString('it-IT', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleChangePassword = async () => {
    if (!currentPassword) {
      showToast('Scrivi la password attuale', 'error');
      return;
    }
    if (newPassword.length < 4) {
      showToast('La nuova password deve avere almeno 4 caratteri', 'error');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showToast('Le due password nuove non coincidono', 'error');
      return;
    }
    if (!user) return;
    try {
      await invoke('change_password', { userId: user.id, oldPassword: currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setEditingPassword(false);
      showToast('Password cambiata', 'success');
    } catch (error: any) {
      showToast(typeof error === 'string' ? error : error?.message || 'La password non è stata cambiata', 'error');
    }
  };

  const handleChangeKeyword = async () => {
    try {
      await invoke('set_recovery_keyword', { sessionToken: useAuthStore.getState().sessionToken, keyword: newKeyword });
      setNewKeyword('');
      setEditingKeyword(false);
      showToast('Parola di recupero salvata', 'success');
    } catch (error: any) {
      showToast(typeof error === 'string' ? error : error?.message || 'La parola di recupero non è stata salvata', 'error');
    }
  };

  const tabGroups = [
    { label: 'Personale', tabs: [
      { id: 'account' as SettingsTab, label: 'Account', icon: UserCircle },
      { id: 'aspetto' as SettingsTab, label: 'Aspetto', icon: Palette },
    ]},
    { label: 'Amministrazione', tabs: [
      { id: 'azienda' as SettingsTab, label: 'Azienda', icon: Building2 },
      { id: 'smtp' as SettingsTab, label: 'SMTP', icon: Mail },
      { id: 'users' as SettingsTab, label: 'Utenti', icon: Users },
      { id: 'license' as SettingsTab, label: 'Licenza', icon: Key },
    ]},
    { label: 'Sistema', tabs: [
      { id: 'backup' as SettingsTab, label: 'Backup', icon: Database },
      { id: 'updates' as SettingsTab, label: 'Aggiornamenti', icon: RefreshCw },
    ]},
  ];

  // Funzioni per gli aggiornamenti
  const checkForUpdates = async () => {
    setUpdateStatus('checking');
    setUpdateError(null);
    try {
      const info = await updaterService.checkForUpdates();
      setUpdateInfo(info);
      setUpdateStatus('idle');
      if (info.available) {
        showToast(`Nuovo aggiornamento disponibile: v${info.newVersion}`, 'success');
      } else {
        showToast('Nessun aggiornamento disponibile. Sei già all\'ultima versione!', 'success');
      }
    } catch (error: any) {
      setUpdateError(error?.message || 'Errore durante il controllo degli aggiornamenti');
      setUpdateStatus('error');
      showToast('Errore durante il controllo degli aggiornamenti', 'error');
    }
  };

  const downloadUpdate = async () => {
    setUpdateStatus('downloading');
    setUpdateProgress(null);
    setUpdateError(null);
    try {
      await updaterService.downloadAndInstall((progress) => {
        setUpdateProgress(progress);
      });
      setUpdateStatus('ready');
      showToast('Aggiornamento scaricato! Riavvia per completare l\'installazione.', 'success');
    } catch (error: any) {
      setUpdateError(error?.message || 'Errore durante il download');
      setUpdateStatus('error');
      showToast('Errore durante il download dell\'aggiornamento', 'error');
    }
  };

  const restartToUpdate = async () => {
    try {
      await updaterService.restartApp();
    } catch (error: any) {
      showToast('Errore durante il riavvio. Riavvia manualmente l\'applicazione.', 'error');
    }
  };

  return (
    <>
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* Modal scelta modalità restore */}
      {restoreModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center">
          <div className="glass-backdrop absolute inset-0" onClick={() => setRestoreModal(null)} />
          <div className="relative w-full max-w-md mx-4 rounded-sheet overflow-hidden glass-thick animate-glass-in">
            <div className="px-6 py-4">
              <h3 className="font-semibold text-[17px]">Modalita di Ripristino</h3>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">Scegli cosa ripristinare dal backup</p>
            </div>
            <div className="px-6 py-4 space-y-3">
              <label
                className="flex items-start gap-3 p-3 rounded-xl cursor-pointer transition-colors"
                style={{
                  background: restoreModal.mode === 'smart' ? 'color-mix(in srgb, var(--color-primary) 8%, transparent)' : 'transparent',
                  border: `1.5px solid ${restoreModal.mode === 'smart' ? 'var(--color-primary)' : 'var(--glass-border)'}`,
                }}
              >
                <input type="radio" name="restoreMode" checked={restoreModal.mode === 'smart'} onChange={() => setRestoreModal({ ...restoreModal, mode: 'smart' })} className="mt-1" />
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--color-text-primary)' }}>Ripristina solo i dati</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Clienti, appuntamenti, trattamenti, pacchetti, magazzino. Mantiene le tue credenziali, SMTP e impostazioni.</p>
                </div>
              </label>
              <label
                className="flex items-start gap-3 p-3 rounded-xl cursor-pointer transition-colors"
                style={{
                  background: restoreModal.mode === 'full' ? 'color-mix(in srgb, var(--color-warning) 8%, transparent)' : 'transparent',
                  border: `1.5px solid ${restoreModal.mode === 'full' ? 'var(--color-warning)' : 'var(--glass-border)'}`,
                }}
              >
                <input type="radio" name="restoreMode" checked={restoreModal.mode === 'full'} onChange={() => setRestoreModal({ ...restoreModal, mode: 'full' })} className="mt-1" />
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--color-text-primary)' }}>Ripristino completo</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Sovrascrive tutto, incluse credenziali e configurazioni. Dovrai accedere con le credenziali del backup. L'app si riavvierà.</p>
                </div>
              </label>
            </div>
            <div className="px-6 py-4 flex justify-end gap-2" style={{ borderTop: '1px solid var(--glass-border)' }}>
              <button onClick={() => setRestoreModal(null)} className="px-4 py-2 rounded-lg text-xs font-medium" style={{ color: 'var(--color-text-secondary)' }}>Annulla</button>
              <button onClick={handleConfirmRestore} className="px-5 py-2 rounded-lg text-xs font-medium text-white" style={{ background: 'var(--color-primary)' }}>Ripristina</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal log diagnostica restore (mostrato quando il restore fallisce) */}
      {restoreLogModal !== null && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center">
          <div className="glass-backdrop absolute inset-0" onClick={() => setRestoreLogModal(null)} />
          <div className="relative w-full max-w-3xl mx-4 rounded-sheet overflow-hidden glass-thick animate-glass-in">
            <div className="px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-[17px]">Log Diagnostica Ripristino</h3>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">Dettagli del tentativo di ripristino per supporto tecnico</p>
              </div>
              <button
                onClick={() => { navigator.clipboard.writeText(restoreLogModal).then(() => showToast('Log copiato', 'success')); }}
                className="btn btn-secondary btn-sm"
              >
                Copia
              </button>
            </div>
            <div className="px-6 py-4 max-h-[60vh] overflow-y-auto">
              <pre className="text-xs font-mono whitespace-pre-wrap" style={{ color: 'var(--color-text-primary)', background: 'var(--glass-border)', padding: 12, borderRadius: 8 }}>
                {restoreLogModal}
              </pre>
            </div>
            <div className="px-6 py-4 flex justify-end" style={{ borderTop: '1px solid var(--glass-border)' }}>
              <button onClick={() => setRestoreLogModal(null)} className="px-5 py-2 rounded-lg text-xs font-medium text-white" style={{ background: 'var(--color-primary)' }}>Chiudi</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-6 flex-1 min-h-0">
        {/* Menu laterale sinistro */}
        <div className="w-52 shrink-0">
          <nav className="space-y-1">
            {tabGroups.map((group, gi) => (
              <div key={group.label} className={gi > 0 ? 'mt-4' : ''}>
                <p className="text-xs font-semibold px-3 mb-1" style={{ color: 'var(--color-text-muted)' }}>{group.label}</p>
                {group.tabs.map(tab => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-ui text-left"
                      style={{
                        background: isActive ? 'color-mix(in srgb, var(--color-primary) 12%, transparent)' : 'transparent',
                        color: isActive ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                      }}
                    >
                      <Icon className="w-4 h-4 shrink-0" style={{ color: isActive ? 'var(--color-primary)' : 'var(--color-text-muted)' }} />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Contenuto tab — scrollabile */}
        <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
          <div className="">
          {activeTab === 'account' && (
            <div className="space-y-8 max-w-3xl">
              <section aria-labelledby="account-utente">
                <h2 id="account-utente" className="text-[15px] font-semibold mb-2 px-1">Il mio account</h2>
                <div className="surface divide-y" style={{ borderColor: 'var(--glass-border)' }}>
                  <div className="flex items-center justify-between px-5 py-3.5">
                    <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Nome utente</span>
                    <span className="text-sm font-medium">{user?.username || '–'}</span>
                  </div>

                  <div className="px-5 py-3.5" style={{ borderColor: 'var(--glass-border)' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Password</span>
                      {!editingPassword && (
                        <button onClick={() => setEditingPassword(true)} className="btn btn-secondary btn-sm">Cambia password</button>
                      )}
                    </div>
                    {editingPassword && (
                      <form
                        className="mt-3 space-y-3"
                        onSubmit={(e) => { e.preventDefault(); handleChangePassword(); }}
                      >
                        <Input type="password" label="Password attuale" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoFocus />
                        <div className="grid grid-cols-2 gap-3">
                          <Input type="password" label="Nuova password" autoComplete="new-password" helperText="Almeno 4 caratteri" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                          <Input type="password" label="Ripeti la nuova password" autoComplete="new-password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} />
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button type="button" variant="secondary" size="sm" onClick={() => { setEditingPassword(false); setCurrentPassword(''); setNewPassword(''); setConfirmNewPassword(''); }}>Annulla</Button>
                          <Button type="submit" size="sm">Salva la password</Button>
                        </div>
                      </form>
                    )}
                  </div>

                  <div className="px-5 py-3.5" style={{ borderColor: 'var(--glass-border)' }}>
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Parola di recupero</span>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                          Serve a impostare una nuova password dalla schermata di accesso, se la dimentichi. Non viene mai mostrata.
                        </p>
                      </div>
                      {!editingKeyword && (
                        <button onClick={() => setEditingKeyword(true)} className="btn btn-secondary btn-sm shrink-0">Imposta</button>
                      )}
                    </div>
                    {editingKeyword && (
                      <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); handleChangeKeyword(); }}>
                        <div className="flex-1">
                          <Input type="text" label="Nuova parola di recupero" helperText="Almeno 3 caratteri; maiuscole e spazi non contano" value={newKeyword} onChange={(e) => setNewKeyword(e.target.value)} autoFocus />
                        </div>
                        <div className="flex gap-2 pb-5">
                          <Button type="button" variant="secondary" size="sm" onClick={() => { setEditingKeyword(false); setNewKeyword(''); }}>Annulla</Button>
                          <Button type="submit" size="sm">Salva</Button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'aspetto' && (
            <div className="space-y-8 max-w-3xl">
              <section aria-labelledby="aspetto-colore">
                <div className="flex items-baseline justify-between mb-2 px-1">
                  <h2 id="aspetto-colore" className="text-[15px] font-semibold">Colore del centro</h2>
                  <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                    {palettes.find(p => p.id === themeConfig.paletteId)?.name}
                  </span>
                </div>
                <div className="surface p-5">
                  <div role="radiogroup" aria-label="Colore del centro" className="flex flex-wrap gap-3">
                    {palettes.map((palette) => {
                      const isSelected = themeConfig.paletteId === palette.id;
                      const accent = appliedMode === 'dark' ? palette.dark : palette.light;
                      return (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={palette.name}
                          title={palette.name}
                          key={palette.id}
                          onClick={() => handlePaletteChange(palette.id)}
                          className="w-10 h-10 rounded-full grid place-items-center"
                          style={{
                            // L'atmosfera intera: l'aura sorge dall'angolo, la spunta resta sull'accento
                            background: `radial-gradient(circle at 78% 82%, ${palette.aura}, transparent 62%), ${accent}`,
                            boxShadow: isSelected
                              ? `0 0 0 2px var(--card-bg), 0 0 0 4px ${accent}`
                              : 'inset 0 0 0 0.5px rgb(0 0 0 / 0.15)',
                          }}
                        >
                          {isSelected && <Check className="w-4 h-4 text-white" strokeWidth={3} />}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-sm mt-4" style={{ color: 'var(--color-text-muted)' }}>
                    Dà il tono a tutta l'app: il fondo della finestra e il vetro del menu, i pulsanti principali e ciò che è in corso.
                  </p>
                </div>
              </section>

              <section aria-labelledby="aspetto-tema">
                <h2 id="aspetto-tema" className="text-[15px] font-semibold mb-2 px-1">Aspetto</h2>
                <div className="surface p-5">
                  <div role="radiogroup" aria-label="Aspetto" className="grid grid-cols-3 gap-4">
                    {[
                      { id: 'light' as const, label: 'Chiaro' },
                      { id: 'dark' as const, label: 'Scuro' },
                      { id: 'auto' as const, label: 'Automatico' },
                    ].map((mode) => {
                      const isSelected = themeConfig.mode === mode.id;
                      const pane = (dark: boolean) => (
                        <div className="flex-1 flex" style={{ background: dark ? '#1C1C1E' : '#F2F2F7' }}>
                          <div className="w-[30%] m-1 rounded" style={{ background: dark ? 'rgb(60 60 64 / 0.9)' : 'rgb(255 255 255 / 0.8)' }} />
                          <div className="flex-1 my-1 mr-1 rounded p-1.5 space-y-1" style={{ background: dark ? '#2C2C2E' : '#FFFFFF' }}>
                            <div className="h-1.5 w-2/3 rounded-full" style={{ background: 'var(--color-primary)' }} />
                            <div className="h-1.5 w-full rounded-full" style={{ background: dark ? '#48484A' : '#E5E5EA' }} />
                            <div className="h-1.5 w-4/5 rounded-full" style={{ background: dark ? '#48484A' : '#E5E5EA' }} />
                          </div>
                        </div>
                      );
                      return (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          key={mode.id}
                          onClick={() => handleThemeModeChange(mode.id)}
                          className="flex flex-col items-center gap-2 rounded-xl"
                        >
                          <div
                            className="w-full aspect-[16/10] rounded-xl overflow-hidden flex"
                            style={{
                              boxShadow: isSelected
                                ? '0 0 0 3px var(--color-primary)'
                                : '0 0 0 0.5px var(--glass-border), 0 1px 3px rgb(0 0 0 / 0.08)',
                            }}
                          >
                            {mode.id === 'auto' ? <>{pane(false)}{pane(true)}</> : pane(mode.id === 'dark')}
                          </div>
                          <span className={`text-sm ${isSelected ? 'font-semibold' : ''}`}>{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section aria-labelledby="aspetto-vetro">
                <h2 id="aspetto-vetro" className="text-[15px] font-semibold mb-2 px-1">Vetro</h2>
                <div className="surface p-5">
                  <div className="flex items-center gap-5">
                    {/* Anteprima dal vivo: una capsula di vetro sopra un po' di contenuto */}
                    <div
                      aria-hidden
                      className="relative w-40 h-20 rounded-xl overflow-hidden shrink-0"
                      style={{ background: 'var(--bg-base)' }}
                    >
                      <div className="absolute inset-0 p-2 space-y-1.5">
                        <div className="h-3 w-24 rounded-full" style={{ background: 'var(--color-primary)' }} />
                        <div className="h-3 w-32 rounded-full" style={{ background: 'var(--color-text-muted)', opacity: 0.5 }} />
                        <div className="h-3 w-20 rounded-full" style={{ background: 'var(--color-success)' }} />
                        <div className="h-3 w-28 rounded-full" style={{ background: 'var(--color-text-muted)', opacity: 0.5 }} />
                      </div>
                      <div className="glass absolute left-6 right-3 top-5 h-9 rounded-full grid place-items-center text-xs font-semibold">
                        Vetro
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <label htmlFor="glass-clarity" className="block text-sm font-medium mb-2">Trasparenza</label>
                      <input
                        id="glass-clarity"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={themeConfig.glassClarity}
                        onChange={(e) => setTheme({ glassClarity: Number(e.target.value) })}
                        aria-valuetext={themeConfig.glassClarity === 0 ? 'Opaco' : `${Math.round(themeConfig.glassClarity * 100)}%`}
                        className="w-full"
                      />
                      <div className="flex justify-between text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                        <span>Opaco</span>
                        <span>Trasparente</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-sm mt-4" style={{ color: 'var(--color-text-muted)' }}>
                    {window.matchMedia('(prefers-reduced-transparency: reduce)').matches
                      ? 'Il sistema chiede di ridurre la trasparenza: il vetro resta opaco.'
                      : 'Vale per menu, barre e finestre. Su un computer lento, più opaco è anche più veloce.'}
                  </p>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'azienda' && (
            <div className="space-y-6">
              <div
                className="rounded-2xl p-6"
                style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div
                    className="p-2 rounded-xl"
                    style={{
                      background: 'color-mix(in srgb, var(--color-accent) 15%, transparent)',
                    }}
                  >
                    <Building2 className="w-6 h-6" style={{ color: 'var(--color-accent)' }} />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text-primary)' }}>Informazioni Azienda</h2>
                    <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Gestisci i dati del tuo centro estetico</p>
                  </div>
                </div>

                <form onSubmit={handleUpdateAzienda} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="md:col-span-2">
                      <Input
                        label="Nome Centro *"
                        value={aziendaForm.nome_centro}
                        onChange={(e) => setAziendaForm({ ...aziendaForm, nome_centro: e.target.value })}
                        required
                      />
                    </div>

                    <Input
                      label="Indirizzo"
                      value={aziendaForm.indirizzo}
                      onChange={(e) => setAziendaForm({ ...aziendaForm, indirizzo: e.target.value })}
                    />

                    <div className="grid grid-cols-2 gap-4">
                      <Input
                        label="Citta"
                        value={aziendaForm.citta}
                        onChange={(e) => setAziendaForm({ ...aziendaForm, citta: e.target.value })}
                      />
                      <Input
                        label="CAP"
                        value={aziendaForm.cap}
                        onChange={(e) => setAziendaForm({ ...aziendaForm, cap: e.target.value })}
                      />
                    </div>

                    <Input
                      label="Provincia"
                      value={aziendaForm.provincia}
                      onChange={(e) => setAziendaForm({ ...aziendaForm, provincia: e.target.value })}
                      maxLength={2}
                    />

                    <Input
                      label="Telefono"
                      type="tel"
                      value={aziendaForm.telefono}
                      onChange={(e) => setAziendaForm({ ...aziendaForm, telefono: e.target.value })}
                    />

                    <Input
                      label="Email"
                      type="email"
                      value={aziendaForm.email}
                      onChange={(e) => setAziendaForm({ ...aziendaForm, email: e.target.value })}
                    />

                    <Input
                      label="Partita IVA"
                      value={aziendaForm.piva}
                      onChange={(e) => setAziendaForm({ ...aziendaForm, piva: e.target.value })}
                    />

                  </div>

                  <div className="flex justify-end pt-4" style={{ borderTop: '1px solid var(--glass-border)' }}>
                    <Button type="submit" variant="primary" loading={loading}>
                      Salva Dati Azienda
                    </Button>
                  </div>
                </form>

                {/* Orari settimanali */}
                <div className="mt-6 pt-6" style={{ borderTop: '1px solid var(--glass-border)' }}>
                  <h3 className="text-base font-semibold mb-4" style={{ color: 'var(--color-text-primary)' }}>Orari Settimanali</h3>
                  <div className="space-y-2">
                    {orariForm.map(o => (
                      <div
                        key={o.giorno}
                        className="flex items-center gap-3 p-3 rounded-xl transition-colors"
                        style={{
                          background: o.attivo ? 'color-mix(in srgb, var(--color-primary) 4%, transparent)' : 'color-mix(in srgb, var(--color-text-muted) 5%, transparent)',
                          border: '1px solid var(--glass-border)',
                          opacity: o.attivo ? 1 : 0.6,
                        }}
                      >
                        {/* Toggle + Nome giorno */}
                        <label className="flex items-center gap-2 w-24 shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={o.attivo}
                            onChange={e => updateOrarioField(o.giorno, 'attivo', e.target.checked)}
                            className="rounded"
                          />
                          <span className="text-xs font-semibold" style={{ color: 'var(--color-text-primary)' }}>
                            {GIORNI_SETTIMANA[o.giorno]}
                          </span>
                        </label>

                        {o.attivo && (
                          <div className="flex items-center gap-2 flex-1 flex-wrap">
                            {/* Mattina */}
                            <span className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>Matt.</span>
                            <input type="time" value={o.mattina_inizio || ''} onChange={e => updateOrarioField(o.giorno, 'mattina_inizio', e.target.value || null)}
                              className="px-2 py-1 rounded-lg text-xs w-[90px]" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)', color: 'var(--color-text-primary)' }} />
                            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>-</span>
                            <input type="time" value={o.mattina_fine || ''} onChange={e => updateOrarioField(o.giorno, 'mattina_fine', e.target.value || null)}
                              className="px-2 py-1 rounded-lg text-xs w-[90px]" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)', color: 'var(--color-text-primary)' }} />

                            {/* Separatore */}
                            <div className="w-px h-4 mx-1" style={{ background: 'var(--glass-border)' }} />

                            {/* Pomeriggio */}
                            <span className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>Pom.</span>
                            <input type="time" value={o.pomeriggio_inizio || ''} onChange={e => updateOrarioField(o.giorno, 'pomeriggio_inizio', e.target.value || null)}
                              className="px-2 py-1 rounded-lg text-xs w-[90px]" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)', color: 'var(--color-text-primary)' }} />
                            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>-</span>
                            <input type="time" value={o.pomeriggio_fine || ''} onChange={e => updateOrarioField(o.giorno, 'pomeriggio_fine', e.target.value || null)}
                              className="px-2 py-1 rounded-lg text-xs w-[90px]" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)', color: 'var(--color-text-primary)' }} />
                          </div>
                        )}
                        {!o.attivo && (
                          <span className="text-xs italic" style={{ color: 'var(--color-text-muted)' }}>Chiuso</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end mt-4">
                    <Button onClick={handleSaveOrari} variant="primary" loading={savingOrari}>
                      Salva Orari
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'license' && (
            <div className="space-y-6">
              <div
                className="rounded-2xl p-6"
                style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div
                    className="p-2 rounded-xl"
                    style={{
                      background: 'color-mix(in srgb, var(--color-primary) 15%, transparent)',
                    }}
                  >
                    <Key className="w-6 h-6" style={{ color: 'var(--color-primary)' }} />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text-primary)' }}>Gestione Licenza</h2>
                    <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Visualizza e gestisci la tua licenza</p>
                  </div>
                </div>

                <LicenseInfo />
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-6">
              <div
                className="rounded-2xl p-6"
                style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div
                    className="p-2 rounded-xl"
                    style={{
                      background: 'color-mix(in srgb, var(--color-primary) 15%, transparent)',
                    }}
                  >
                    <Users className="w-6 h-6" style={{ color: 'var(--color-primary)' }} />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text-primary)' }}>Gestione Utenti</h2>
                    <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Crea e gestisci gli utenti del sistema</p>
                  </div>
                </div>

                <UserManagement />
              </div>
            </div>
          )}

          {activeTab === 'smtp' && (
            <div className="space-y-6">
              <div
                className="rounded-2xl p-6"
                style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div
                    className="p-2 rounded-xl"
                    style={{
                      background: 'color-mix(in srgb, var(--color-secondary) 15%, transparent)',
                    }}
                  >
                    <Mail className="w-6 h-6" style={{ color: 'var(--color-secondary)' }} />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text-primary)' }}>Configurazione Email SMTP</h2>
                    <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Configura il server SMTP per l'invio automatico di email</p>
                  </div>
                </div>

                <form onSubmit={handleSaveSmtp} className="space-y-6">
                  {/* Abilitazione */}
                  <div
                    className="flex items-center justify-between p-4 rounded-xl"
                    style={{
                      background: 'var(--card-hover)',
                      border: '1px solid var(--glass-border)',
                    }}
                  >
                    <div>
                      <label className="font-medium" style={{ color: 'var(--color-text-primary)' }}>Abilita invio Email SMTP</label>
                      <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Attiva per inviare email automatiche via SMTP</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={smtpForm.enabled}
                        onChange={(e) => setSmtpForm({ ...smtpForm, enabled: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div
                        className="w-11 h-6 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-ui"
                        style={{
                          background: smtpForm.enabled ? 'var(--color-primary)' : 'var(--color-text-muted)',
                        }}
                      ></div>
                    </label>
                  </div>

                  {/* Server Settings */}
                  <div className="space-y-4">
                    <h3 className="font-medium" style={{ color: 'var(--color-text-primary)' }}>Impostazioni Server</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Input
                        label="Host SMTP *"
                        value={smtpForm.host}
                        onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
                        placeholder="smtp.gmail.com"
                        required
                      />
                      <Input
                        label="Porta *"
                        type="number"
                        value={smtpForm.port.toString()}
                        onChange={(e) => setSmtpForm({ ...smtpForm, port: parseInt(e.target.value) || 587 })}
                        placeholder="587"
                        required
                      />
                      <Input
                        label="Username *"
                        value={smtpForm.username}
                        onChange={(e) => setSmtpForm({ ...smtpForm, username: e.target.value })}
                        placeholder="tuaemail@gmail.com"
                        required
                      />
                      <Input
                        label="Password *"
                        type="password"
                        value={smtpForm.password}
                        onChange={(e) => setSmtpForm({ ...smtpForm, password: e.target.value })}
                        placeholder="App password"
                        required
                      />
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text-secondary)' }}>Crittografia</label>
                        <select
                          value={smtpForm.encryption}
                          onChange={(e) => setSmtpForm({ ...smtpForm, encryption: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl focus:outline-none focus:ring-2"
                          style={{
                            background: 'var(--card-hover)',
                            border: '1px solid var(--glass-border)',
                            color: 'var(--color-text-primary)',
                          }}
                        >
                          <option value="tls">TLS (porta 587)</option>
                          <option value="ssl">SSL (porta 465)</option>
                          <option value="none">Nessuna</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Sender Settings */}
                  <div className="space-y-4">
                    <h3 className="font-medium" style={{ color: 'var(--color-text-primary)' }}>Mittente</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Input
                        label="Email Mittente *"
                        type="email"
                        value={smtpForm.from_email}
                        onChange={(e) => setSmtpForm({ ...smtpForm, from_email: e.target.value })}
                        placeholder="noreply@tuocentro.it"
                        required
                      />
                      <Input
                        label="Nome Mittente"
                        value={smtpForm.from_name}
                        onChange={(e) => setSmtpForm({ ...smtpForm, from_name: e.target.value })}
                        placeholder="Centro Estetico XYZ"
                      />
                    </div>
                  </div>

                  {/* Test Result */}
                  {smtpTestResult && (
                    <div
                      className="p-4 rounded-xl"
                      style={{
                        background: smtpTestResult.success
                          ? 'color-mix(in srgb, var(--color-success) 15%, transparent)'
                          : 'color-mix(in srgb, var(--color-danger) 15%, transparent)',
                        border: `1px solid ${smtpTestResult.success ? 'var(--color-success)' : 'var(--color-danger)'}`,
                      }}
                    >
                      <div className="flex items-center gap-2">
                        {smtpTestResult.success ? (
                          <CheckCircle className="w-5 h-5" style={{ color: 'var(--color-success)' }} />
                        ) : (
                          <AlertCircle className="w-5 h-5" style={{ color: 'var(--color-danger)' }} />
                        )}
                        <span style={{ color: smtpTestResult.success ? 'var(--color-success)' : 'var(--color-danger)' }}>
                          {smtpTestResult.message}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Info Box */}
                  <div
                    className="rounded-xl p-4"
                    style={{
                      background: 'color-mix(in srgb, var(--color-accent) 10%, transparent)',
                      border: '1px solid color-mix(in srgb, var(--color-accent) 30%, transparent)',
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <Info className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: 'var(--color-accent)' }} />
                      <div className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
                        <p className="font-medium mb-1" style={{ color: 'var(--color-text-primary)' }}>Configurazione Gmail</p>
                        <p>Per Gmail, usa la porta 587 con TLS. Devi creare una "App Password" nelle impostazioni di sicurezza del tuo account Google (richiede 2FA attivo).</p>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex justify-between pt-4" style={{ borderTop: '1px solid var(--glass-border)' }}>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleTestSmtp}
                      disabled={testingSmtp || !smtpForm.host || !smtpForm.username || !smtpForm.password}
                    >
                      {testingSmtp ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Test in corso...
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4 mr-2" />
                          Testa Connessione
                        </>
                      )}
                    </Button>
                    <Button type="submit" variant="primary" loading={loading}>
                      <Save className="w-4 h-4 mr-2" />
                      Salva Configurazione
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {activeTab === 'backup' && (
            <div className="space-y-6">
              {backupConfig && (
                <section aria-labelledby="backup-auto" className="max-w-3xl">
                  <h2 id="backup-auto" className="text-[15px] font-semibold mb-2 px-1">Backup automatico</h2>
                  <div className="surface divide-y" style={{ borderColor: 'var(--glass-border)' }}>
                    <label className="flex items-center justify-between gap-4 px-5 py-3.5 cursor-pointer">
                      <span>
                        <span className="block text-sm font-medium">Fai il backup da solo</span>
                        <span className="block text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                          {backupConfig.last_backup
                            ? `Ultimo: ${new Date(backupConfig.last_backup).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`
                            : 'Nessun backup automatico ancora: il primo parte entro un’ora'}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        className="w-5 h-5"
                        checked={backupConfig.enabled}
                        onChange={(e) => saveBackupConfig({ enabled: e.target.checked })}
                      />
                    </label>
                    {backupConfig.enabled && (
                      <>
                        <div className="flex items-center justify-between gap-4 px-5 py-3.5" style={{ borderColor: 'var(--glass-border)' }}>
                          <span className="text-sm">Ogni quanto</span>
                          <Segmented
                            size="sm"
                            label="Frequenza del backup automatico"
                            value={backupConfig.frequency}
                            onChange={(frequency) => saveBackupConfig({ frequency })}
                            options={[
                              { value: 'daily', label: 'Ogni giorno' },
                              { value: 'weekly', label: 'Ogni settimana' },
                              { value: 'monthly', label: 'Ogni mese' },
                            ]}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-4 px-5 py-3.5" style={{ borderColor: 'var(--glass-border)' }}>
                          <span>
                            <span className="block text-sm">Quanti tenerne</span>
                            <span className="block text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>I più vecchi si cancellano da soli; quelli fatti a mano restano.</span>
                          </span>
                          <select
                            aria-label="Quanti backup automatici tenere"
                            className="field w-auto"
                            value={backupConfig.max_backups}
                            onChange={(e) => saveBackupConfig({ max_backups: Number(e.target.value) })}
                          >
                            {[5, 10, 20, 30].map(n => <option key={n} value={n}>Gli ultimi {n}</option>)}
                          </select>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between gap-4 px-5 py-3.5" style={{ borderColor: 'var(--glass-border)' }}>
                      <span className="min-w-0">
                        <span className="block text-sm">Dove salvarli</span>
                        <span className="block text-xs mt-0.5" style={{ color: 'var(--color-text-muted)', overflowWrap: 'anywhere' }}>
                          {backupConfig.cartella
                            ?? 'Su questo computer. Meglio una cartella di OneDrive, Google Drive o una chiavetta: se il PC si rompe, i backup restano.'}
                        </span>
                      </span>
                      <span className="flex gap-2 shrink-0">
                        {backupConfig.cartella && (
                          <Button variant="secondary" size="sm" onClick={() => cambiaCartellaBackup(null)}>Usa questo PC</Button>
                        )}
                        <Button variant="secondary" size="sm" onClick={scegliCartellaBackup}>Scegli cartella</Button>
                      </span>
                    </div>
                  </div>
                </section>
              )}

              {/* Sezione Backup & Ripristino */}
              <div
                className="rounded-2xl p-6"
                style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div
                    className="p-2 rounded-xl"
                    style={{
                      background: 'color-mix(in srgb, var(--color-accent) 15%, transparent)',
                    }}
                  >
                    <Database className="w-6 h-6" style={{ color: 'var(--color-accent)' }} />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text-primary)' }}>Backup & Ripristino</h2>
                    <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Proteggi i tuoi dati con backup regolari</p>
                  </div>
                </div>

                {/* Crea nuovo backup */}
                <div
                  className="rounded-xl p-4 mb-6"
                  style={{
                    background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 10%, transparent) 0%, color-mix(in srgb, var(--color-secondary) 10%, transparent) 100%)',
                    border: '1px solid var(--glass-border)',
                  }}
                >
                  <h3 className="font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--color-text-primary)' }}>
                    <Download className="w-5 h-5" />
                    Crea Nuovo Backup
                  </h3>
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Descrizione backup (opzionale)"
                      className="w-full px-4 py-2 rounded-xl focus:outline-none focus:ring-2"
                      style={{
                        background: 'var(--card-hover)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--color-text-primary)',
                      }}
                    />
                    <Button
                      onClick={handleCreateBackup}
                      loading={creating}
                      variant="primary"
                      className="w-full"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Crea Backup Adesso
                    </Button>
                  </div>
                </div>

                {/* Lista backup */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold" style={{ color: 'var(--color-text-primary)' }}>Backup Salvati</h3>
                    <div className="flex gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleImportBackup}
                        loading={loading}
                      >
                        Importa da file
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleOpenBackupFolder}
                      >
                        <FolderOpen className="w-4 h-4 mr-1" />
                        Apri Cartella
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={loadBackups}
                        loading={loading}
                      >
                        Aggiorna
                      </Button>
                    </div>
                  </div>

                  {loading && backups.length === 0 ? (
                    <div className="text-center py-8" style={{ color: 'var(--color-text-muted)' }}>
                      Caricamento backup...
                    </div>
                  ) : backups.length === 0 ? (
                    <div
                      className="text-center py-8 rounded-xl border-2 border-dashed"
                      style={{
                        background: 'var(--card-hover)',
                        borderColor: 'var(--glass-border)',
                      }}
                    >
                      <Database className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--color-text-muted)' }} />
                      <p className="font-medium mb-1" style={{ color: 'var(--color-text-secondary)' }}>Nessun backup disponibile</p>
                      <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Crea il tuo primo backup per proteggere i dati</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {backups.map((backup) => (
                        <div
                          key={backup.file_path}
                          className="rounded-xl p-4 transition-shadow"
                          style={{
                            background: 'var(--card-hover)',
                            border: '1px solid var(--glass-border)',
                          }}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <HardDrive className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--color-text-muted)' }} />
                                <h4 className="font-medium truncate" style={{ color: 'var(--color-text-primary)' }}>
                                  {backup.file_name}
                                </h4>
                              </div>

                              {backup.metadata.description && (
                                <p className="text-sm mb-2" style={{ color: 'var(--color-text-secondary)' }}>{backup.metadata.description}</p>
                              )}

                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {formatDate(backup.created_at)}
                                </span>
                                <span>Dimensione: {formatFileSize(backup.size)}</span>
                                <span>v{backup.metadata.app_version}</span>
                              </div>
                            </div>

                            <div className="flex gap-2 flex-shrink-0 items-center">
                              {confirmAction?.path === backup.file_path ? (
                                <div className="flex items-center gap-2 text-xs font-medium">
                                  <span style={{ color: 'var(--color-text-secondary)' }}>
                                    {confirmAction.type === 'restore' ? 'Ripristinare?' : 'Eliminare?'}
                                  </span>
                                  <button
                                    onClick={() => {
                                      if (confirmAction.type === 'restore') openRestoreModal(backup.file_path);
                                      else handleDeleteBackup(backup.file_path);
                                      setConfirmAction(null);
                                    }}
                                    className="px-2 py-1 rounded text-white"
                                    style={{ background: confirmAction.type === 'restore' ? 'var(--color-success)' : 'var(--color-danger)' }}
                                  >
                                    Sì
                                  </button>
                                  <button
                                    onClick={() => setConfirmAction(null)}
                                    className="px-2 py-1 rounded"
                                    style={{ background: 'var(--glass-border)', color: 'var(--color-text-secondary)' }}
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button
                                    onClick={() => setConfirmAction({ type: 'restore', path: backup.file_path })}
                                    className="p-2 rounded-lg transition-colors"
                                    style={{
                                      background: 'color-mix(in srgb, var(--color-success) 15%, transparent)',
                                      color: 'var(--color-success)',
                                    }}
                                  >
                                    <Upload className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setConfirmAction({ type: 'delete', path: backup.file_path })}
                                    className="p-2 rounded-lg transition-colors"
                                    style={{
                                      background: 'color-mix(in srgb, var(--color-danger) 15%, transparent)',
                                      color: 'var(--color-danger)',
                                    }}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB AGGIORNAMENTI */}
          {activeTab === 'updates' && (
            <div className="space-y-6">
              <div
                className="rounded-2xl p-6"
                style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div
                    className="p-2 rounded-xl"
                    style={{
                      background: 'color-mix(in srgb, var(--color-primary) 15%, transparent)',
                    }}
                  >
                    <Rocket className="w-6 h-6" style={{ color: 'var(--color-primary)' }} />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text-primary)' }}>Aggiornamenti</h2>
                    <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Mantieni l'applicazione sempre aggiornata</p>
                  </div>
                </div>

                {/* Versione corrente */}
                <div
                  className="rounded-xl p-4 mb-6"
                  style={{
                    background: 'color-mix(in srgb, var(--color-accent) 10%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--color-accent) 30%, transparent)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Versione installata</p>
                      <p className="text-2xl font-bold" style={{ color: 'var(--color-text-primary)' }}>
                        v{updateInfo?.currentVersion || '0.1.0'}
                      </p>
                    </div>
                    {updateInfo?.available && (
                      <div className="text-right">
                        <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Nuova versione disponibile</p>
                        <p className="text-2xl font-bold" style={{ color: 'var(--color-success)' }}>
                          v{updateInfo.newVersion}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Stato e azioni */}
                <div className="space-y-4">
                  {/* Errore */}
                  {updateError && (
                    <div
                      className="rounded-xl p-4 flex items-center gap-3"
                      style={{
                        background: 'color-mix(in srgb, var(--color-danger) 10%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--color-danger) 30%, transparent)',
                      }}
                    >
                      <AlertCircle className="w-5 h-5" style={{ color: 'var(--color-danger)' }} />
                      <p style={{ color: 'var(--color-danger)' }}>{updateError}</p>
                    </div>
                  )}

                  {/* Progress bar download */}
                  {updateStatus === 'downloading' && updateProgress && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm" style={{ color: 'var(--color-text-secondary)' }}>
                        <span>Download in corso...</span>
                        <span>{updateProgress.percentage}%</span>
                      </div>
                      <div
                        className="h-3 rounded-full overflow-hidden"
                        style={{ background: 'var(--glass-border)' }}
                      >
                        <div
                          className="h-full rounded-full transition-ui duration-300"
                          style={{
                            width: `${updateProgress.percentage}%`,
                            background: 'var(--color-primary)',
                          }}
                        />
                      </div>
                      <p className="text-xs text-center" style={{ color: 'var(--color-text-muted)' }}>
                        {(updateProgress.downloaded / 1024 / 1024).toFixed(1)} MB / {(updateProgress.total / 1024 / 1024).toFixed(1)} MB
                      </p>
                    </div>
                  )}

                  {/* Aggiornamento pronto */}
                  {updateStatus === 'ready' && (
                    <div
                      className="rounded-xl p-4 flex items-center gap-3"
                      style={{
                        background: 'color-mix(in srgb, var(--color-success) 10%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--color-success) 30%, transparent)',
                      }}
                    >
                      <CheckCircle className="w-5 h-5" style={{ color: 'var(--color-success)' }} />
                      <p style={{ color: 'var(--color-success)' }}>
                        Aggiornamento scaricato! Riavvia l'applicazione per completare l'installazione.
                      </p>
                    </div>
                  )}

                  {/* Release notes */}
                  {updateInfo?.releaseNotes && updateInfo.available && (
                    <div
                      className="rounded-xl p-4"
                      style={{
                        background: 'var(--card-hover)',
                        border: '1px solid var(--glass-border)',
                      }}
                    >
                      <h3 className="font-semibold mb-2" style={{ color: 'var(--color-text-primary)' }}>
                        Novità nella versione {updateInfo.newVersion}
                      </h3>
                      <p className="text-sm whitespace-pre-wrap" style={{ color: 'var(--color-text-secondary)' }}>
                        {updateInfo.releaseNotes}
                      </p>
                    </div>
                  )}

                  {/* Pulsanti azione */}
                  <div className="flex gap-3 pt-4">
                    {updateStatus === 'ready' ? (
                      <Button onClick={restartToUpdate} className="flex items-center gap-2">
                        <RefreshCw size={18} />
                        Riavvia e Aggiorna
                      </Button>
                    ) : updateInfo?.available && updateStatus !== 'downloading' ? (
                      <Button onClick={downloadUpdate} className="flex items-center gap-2">
                        <Download size={18} />
                        Scarica Aggiornamento
                      </Button>
                    ) : (
                      <Button
                        onClick={checkForUpdates}
                        disabled={updateStatus === 'checking' || updateStatus === 'downloading'}
                        className="flex items-center gap-2"
                      >
                        {updateStatus === 'checking' ? (
                          <>
                            <Loader2 size={18} className="animate-spin" />
                            Controllo in corso...
                          </>
                        ) : (
                          <>
                            <RefreshCw size={18} />
                            Controlla Aggiornamenti
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Info aggiuntive */}
              <div
                className="rounded-xl p-4"
                style={{
                  background: 'color-mix(in srgb, var(--color-secondary) 10%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--color-secondary) 30%, transparent)',
                }}
              >
                <div className="flex items-start gap-3">
                  <Info className="w-5 h-5 mt-0.5" style={{ color: 'var(--color-secondary)' }} />
                  <div className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
                    <p className="mb-2">
                      Gli aggiornamenti vengono scaricati in background e applicati al riavvio dell'applicazione.
                    </p>
                    <p>
                      Si consiglia di effettuare un backup prima di aggiornare per maggiore sicurezza.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          </div>
        </div>
      </div>
    </>
  );
}
