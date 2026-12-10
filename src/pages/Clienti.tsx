import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Trash2, UserX, UserCheck, Users, ArrowLeft, Scissors, Cake, AlertTriangle, Sparkles, Loader2, Package } from 'lucide-react';
import { Toast } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useConfirm } from '../hooks/useConfirm';
import { Cliente } from '../types/cliente';
import { toast as avviso } from '../stores/toastStore';
import { clientiService } from '../services/clienti';
import { analyticsService, ClienteCompleteProfile } from '../services/analytics';
import { magazzinoService } from '../services/magazzino';
import type { MovimentoMagazzino } from '../types/magazzino';
import { format, parseISO } from 'date-fns';
import { it } from 'date-fns/locale';
import { BarChart, Bar, XAxis, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import { usePageAction, sendToPage } from '../utils/pageAction';
import { SchedaCliente } from '../components/clienti/SchedaCliente';
import { EmptyDetail } from '../components/ui/EmptyDetail';
import { Segmented } from '../components/ui/Segmented';
import { TestataElenco, RigaElenco, ImmagineElenco, ElencoVuoto } from '../components/ui/Elenco';

interface ToastState { message: string; type: 'success' | 'error'; }
interface ClientiProps { openClienteId?: string | null; onClienteOpened?: () => void; onGoBack?: () => void; }

type Segment = 'tutti' | 'attivi' | 'nuovi' | 'compleanno' | 'inattivi';

// Helpers

const isBirthdayWithin = (dataNascita: string | null, days: number): boolean => {
  if (!dataNascita) return false;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const bd = new Date(dataNascita);
  const thisYear = new Date(today.getFullYear(), bd.getMonth(), bd.getDate());
  if (thisYear < today) thisYear.setFullYear(thisYear.getFullYear() + 1);
  const diff = (thisYear.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
  return diff <= days;
};

const daysUntilBirthday = (dataNascita: string | null): number | null => {
  if (!dataNascita) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const bd = new Date(dataNascita);
  const thisYear = new Date(today.getFullYear(), bd.getMonth(), bd.getDate());
  if (thisYear < today) thisYear.setFullYear(thisYear.getFullYear() + 1);
  return Math.ceil((thisYear.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

const isNewClient = (createdAt: string): boolean => {
  const created = new Date(createdAt);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  return created >= thirtyDaysAgo;
};

export const Clienti: React.FC<ClientiProps> = ({ openClienteId, onClienteOpened, onGoBack }) => {
  const [allClienti, setAllClienti] = useState<Cliente[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [segment, setSegment] = useState<Segment>('tutti');
  const [creando, setCreando] = useState(false); // scheda vuota "Nuova cliente" nel pannello destro
  const [toast, setToast] = useState<ToastState | null>(null);
  // Detail panel
  const [selectedCliente, setSelectedCliente] = useState<Cliente | null>(null);
  const [profile, setProfile] = useState<ClienteCompleteProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  // Overflow menu
  const [overflowClienteId, setOverflowClienteId] = useState<string | null>(null);

  const { confirm: showConfirm, confirmState, handleCancel } = useConfirm();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

  // Load all clients
  useEffect(() => {
    loadClienti();
  }, []);

  usePageAction<{ clienteId: string }>('navigateToCliente', ({ clienteId }) => selectClienteById(clienteId));
  usePageAction<string>('clientiAction', (action) => action === 'nuovo' && openCreateModal());

  useEffect(() => { if (openClienteId) { selectClienteById(openClienteId).then(() => onClienteOpened?.()); } }, [openClienteId]);


  // Load profile when selecting a client
  useEffect(() => {
    if (selectedCliente) {
      setProfileLoading(true);
      analyticsService.getClienteCompleteProfile(selectedCliente.id, 20)
        .then(setProfile)
        .catch(e => { console.error('Errore caricamento profilo cliente:', e); setProfile(null); })
        .finally(() => setProfileLoading(false));
    } else {
      setProfile(null);
    }
  }, [selectedCliente?.id]);

  // Close overflow on click outside
  useEffect(() => {
    if (overflowClienteId) {
      const close = () => setOverflowClienteId(null);
      window.addEventListener('click', close);
      return () => window.removeEventListener('click', close);
    }
  }, [overflowClienteId]);

  const selectClienteById = async (id: string) => {
    try {
      const cliente = await clientiService.getCliente(id);
      setSelectedCliente(cliente);
      setCreando(false);
      setIsEditing(false);
    } catch { showToast('Cliente non trovato', 'error'); }
  };

  const loadClienti = async () => {
    setLoading(true);
    try { setAllClienti(await clientiService.getClienti(undefined, undefined, 0, true)); }
    catch { showToast('Errore caricamento clienti', 'error'); }
    finally { setLoading(false); }
  };

  // Debounced search
  const handleSearchChange = useCallback((value: string) => {
    setSearchTerm(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    // No need to reload - filtering is client-side
  }, []);

  // Client-side filtering
  const filteredClienti = useMemo(() => {
    let list = allClienti;

    // Segment filter
    switch (segment) {
      case 'attivi': list = list.filter(c => c.attivo); break;
      case 'inattivi': list = list.filter(c => !c.attivo); break;
      case 'nuovi': list = list.filter(c => c.attivo && isNewClient(c.created_at)); break;
      case 'compleanno': list = list.filter(c => c.attivo && isBirthdayWithin(c.data_nascita, 14)); break;
      default: list = list.filter(c => c.attivo); break; // "tutti" shows active
    }

    // Search filter
    if (searchTerm.trim()) {
      const s = searchTerm.toLowerCase();
      list = list.filter(c =>
        c.nome.toLowerCase().includes(s) ||
        c.cognome.toLowerCase().includes(s) ||
        (c.cellulare && c.cellulare.includes(s)) ||
        (c.email && c.email.toLowerCase().includes(s))
      );
    }

    // Sort: cognome asc
    return list.sort((a, b) => a.cognome.localeCompare(b.cognome));
  }, [allClienti, segment, searchTerm]);

  // Stats
  const stats = useMemo(() => ({
    totale: allClienti.filter(c => c.attivo).length,
    nuovi: allClienti.filter(c => c.attivo && isNewClient(c.created_at)).length,
    compleanni: allClienti.filter(c => c.attivo && isBirthdayWithin(c.data_nascita, 14)).length,
    inattivi: allClienti.filter(c => !c.attivo).length,
  }), [allClienti]);

  const prenota = (c: Cliente) => {
    sendToPage('agendaNuovoPerCliente', c.id);
    window.dispatchEvent(new CustomEvent('navigateToPage', { detail: { page: 'agenda' } }));
  };

  // Stessa scheda per creare e modificare: dopo il salvataggio si torna a leggerla
  const handleSalvata = (c: Cliente, nuova: boolean) => {
    setCreando(false);
    setIsEditing(false);
    setSelectedCliente(c);
    loadClienti();
    if (nuova) avviso.custom({ type: 'success', title: `${c.nome} ${c.cognome} è tra le tue clienti`, action: { label: 'Prenota', onClick: () => prenota(c) } });
    else avviso.success('Scheda aggiornata');
  };

  const handleDeactivate = async (id: string) => {
    if (!await showConfirm({ title: 'Disattiva Cliente', message: 'Sei sicuro di voler disattivare questo cliente?', confirmText: 'Disattiva', cancelText: 'Annulla', variant: 'warning' })) return;
    setLoading(true);
    try { await clientiService.deactivateCliente(id); showToast('Cliente disattivato!', 'success'); if (selectedCliente?.id === id) setSelectedCliente(null); loadClienti(); }
    catch { showToast('Errore durante la disattivazione', 'error'); } finally { setLoading(false); }
  };

  const handleReactivate = async (id: string) => {
    if (!await showConfirm({ title: 'Riattiva Cliente', message: 'Sei sicuro di voler riattivare questo cliente?', confirmText: 'Riattiva', cancelText: 'Annulla', variant: 'info' })) return;
    setLoading(true);
    try { await clientiService.reactivateCliente(id); showToast('Cliente riattivato!', 'success'); loadClienti(); }
    catch { showToast('Errore durante la riattivazione', 'error'); } finally { setLoading(false); }
  };

  const handleDelete = async (id: string) => {
    if (!await showConfirm({ title: 'Elimina Cliente', message: 'Eliminare definitivamente questo cliente? Azione irreversibile.', confirmText: 'Elimina', cancelText: 'Annulla', variant: 'danger' })) return;
    setLoading(true);
    try { await clientiService.deleteCliente(id); showToast('Cliente eliminato!', 'success'); if (selectedCliente?.id === id) setSelectedCliente(null); loadClienti(); }
    catch { showToast('Errore durante l\'eliminazione', 'error'); } finally { setLoading(false); }
  };

  const openCreateModal = () => { setCreando(true); setIsEditing(false); };

  // Segment definitions
  const segments: { key: Segment; label: string; count: number; icon?: React.ReactNode }[] = [
    { key: 'tutti', label: 'Attivi', count: stats.totale },
    { key: 'nuovi', label: 'Nuovi', count: stats.nuovi, icon: <Sparkles size={12} /> },
    { key: 'compleanno', label: 'Compleanni', count: stats.compleanni, icon: <Cake size={12} /> },
    { key: 'inattivi', label: 'Inattivi', count: stats.inattivi },
  ];

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="surface overflow-hidden flex flex-1 min-h-0">
        {/* ═══════════════ LEFT: CLIENT LIST ═══════════════ */}
        <div className="flex flex-col min-w-0 master-panel w-[320px] shrink-0">
          <TestataElenco
            conteggio={`${filteredClienti.length} client${filteredClienti.length === 1 ? 'e' : 'i'}`}
            testoNuovo="Nuova"
            onNuovo={openCreateModal}
            cerca={searchTerm}
            onCerca={handleSearchChange}
            etichettaCerca="Cerca tra i clienti"
            indietro={onGoBack && (
              <button onClick={onGoBack} className="glass back-capsule" title="Torna all'appuntamento">
                <ArrowLeft size={14} /><span>Appuntamento</span>
              </button>
            )}
          >
            <Segmented
              size="sm"
              label="Filtra i clienti"
              className="w-full [&>*]:flex-1 [&>*]:justify-center"
              value={segment}
              onChange={setSegment}
              options={segments.map(seg => ({ value: seg.key, label: seg.label, title: `${seg.label}: ${seg.count}` }))}
            />
          </TestataElenco>

          <div className="flex-1 overflow-y-auto px-3 pb-4">
            {loading && allClienti.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5, 6].map(i => (
                  <div key={i} className="flex gap-3 items-center p-2">
                    <div className="w-9 h-9 rounded-full shimmer shrink-0" />
                    <div className="flex-1 space-y-2"><div className="h-4 w-32 rounded shimmer" /><div className="h-3 w-20 rounded shimmer" /></div>
                  </div>
                ))}
              </div>
            ) : filteredClienti.length === 0 ? (
              <ElencoVuoto titolo="Nessuna cliente trovata" testo={searchTerm ? 'Prova con altre parole.' : 'Aggiungi la prima con Nuova.'} />
            ) : (
              filteredClienti.map((cliente, i) => {
                const bdDays = daysUntilBirthday(cliente.data_nascita);
                const lettera = (cliente.cognome || cliente.nome).charAt(0).toUpperCase();
                const nuovaLettera = i === 0 || lettera !== (filteredClienti[i - 1].cognome || filteredClienti[i - 1].nome).charAt(0).toUpperCase();
                return (
                  <React.Fragment key={cliente.id}>
                    {nuovaLettera && (
                      <p className="sticky top-0 z-[1] px-3 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)', background: 'var(--card-bg)' }}>{lettera}</p>
                    )}
                    <RigaElenco
                      selezionata={!creando && selectedCliente?.id === cliente.id}
                      spenta={!cliente.attivo}
                      onClick={() => { setSelectedCliente(cliente); setCreando(false); setIsEditing(false); }}
                      immagine={<ImmagineElenco testo={cliente.nome.charAt(0) + cliente.cognome.charAt(0)} />}
                      titolo={`${cliente.cognome} ${cliente.nome}`}
                      sotto={cliente.cellulare || cliente.email || 'Nessun contatto'}
                      dopo={bdDays !== null && bdDays <= 7 && (
                        <span title={bdDays === 0 ? 'Compie gli anni oggi' : `Compie gli anni tra ${bdDays} giorni`} style={{ color: 'var(--color-text-muted)' }}>
                          <Cake size={15} aria-label={bdDays === 0 ? 'Compie gli anni oggi' : `Compie gli anni tra ${bdDays} giorni`} />
                        </span>
                      )}
                    />
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>

        {!selectedCliente && !creando && <EmptyDetail icon={Users} title="Scegli una cliente" text="Qui compaiono la scheda, lo storico degli appuntamenti e i pacchetti." />}

        {/* ═══════════════ RIGHT: SCHEDA (lettura, modifica e nuova nello stesso posto) ═══════════════ */}
        {(selectedCliente || creando) && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col border-l overflow-hidden" style={{ borderColor: 'var(--glass-border)', background: 'var(--card-bg)' }}>
            <SchedaCliente
              cliente={creando ? null : selectedCliente}
              inModifica={creando || isEditing}
              onModifica={() => setIsEditing(true)}
              onAnnulla={() => { setCreando(false); setIsEditing(false); }}
              onSalvata={handleSalvata}
              onPrenota={prenota}
              menu={selectedCliente ? (selectedCliente.attivo
                ? [{ label: 'Disattiva', icon: UserX, onClick: () => handleDeactivate(selectedCliente.id) }]
                : [
                    { label: 'Riattiva', icon: UserCheck, onClick: () => handleReactivate(selectedCliente.id) },
                    { label: 'Elimina', icon: Trash2, onClick: () => handleDelete(selectedCliente.id), pericolosa: true },
                  ]) : []}
              panoramica={selectedCliente && <PanoramicaTab profile={profile} loading={profileLoading} clienteId={selectedCliente.id} />}
            />
          </div>
        )}

      </div>

      <ConfirmDialog isOpen={confirmState.isOpen} title={confirmState.title} message={confirmState.message} confirmText={confirmState.confirmText} cancelText={confirmState.cancelText} variant={confirmState.variant} onConfirm={confirmState.onConfirm} onCancel={handleCancel} />
    </>
  );
};

// ═══════════════════════════════════════════════════
// TAB: PANORAMICA
// ═══════════════════════════════════════════════════

const MESI_BREVI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

const PanoramicaTab: React.FC<{ profile: ClienteCompleteProfile | null; loading: boolean; clienteId: string }> = ({ profile, loading, clienteId }) => {
  const [showAllApps, setShowAllApps] = useState(false);
  const [showAllTratt, setShowAllTratt] = useState(false);
  const [showAllProd, setShowAllProd] = useState(false);
  const [movimenti, setMovimenti] = useState<MovimentoMagazzino[]>([]);
  const [movLoading, setMovLoading] = useState(true);

  useEffect(() => {
    setMovLoading(true);
    magazzinoService.getMovimenti({ tipo: 'scarico_vendita', cliente_id: clienteId }, 200, 0)
      .then(setMovimenti).catch(() => {}).finally(() => setMovLoading(false));
  }, [clienteId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--color-primary)' }} />
      </div>
    );
  }

  if (!profile) {
    return <div className="text-center py-8 text-sm" style={{ color: 'var(--color-text-muted)' }}>Impossibile caricare i dati</div>;
  }

  const { statistiche: s } = profile;

  // "Cliente da" calculation
  const clienteDa = (() => {
    if (!s.primo_appuntamento) return null;
    const first = new Date(s.primo_appuntamento);
    const now = new Date();
    const diffMonths = (now.getFullYear() - first.getFullYear()) * 12 + (now.getMonth() - first.getMonth());
    if (diffMonths < 1) return 'Questo mese';
    if (diffMonths < 12) return `${diffMonths} mesi`;
    const years = Math.floor(diffMonths / 12);
    const rem = diffMonths % 12;
    return rem > 0 ? `${years}a ${rem}m` : `${years} ann${years === 1 ? 'o' : 'i'}`;
  })();


  // Articoli acquistati aggregation
  const perProdotto = movimenti.reduce<Record<string, { nome: string; quantita: number; totale: number; ultimo: string }>>((acc, m) => {
    const key = m.prodotto_id;
    if (!acc[key]) acc[key] = { nome: m.prodotto_nome || 'Prodotto', quantita: 0, totale: 0, ultimo: m.created_at };
    acc[key].quantita += m.quantita;
    acc[key].totale += (m.prezzo_unitario || 0) * m.quantita;
    if (m.created_at > acc[key].ultimo) acc[key].ultimo = m.created_at;
    return acc;
  }, {});
  const prodotti = Object.entries(perProdotto).sort((a, b) => b[1].ultimo.localeCompare(a[1].ultimo));

  const maxTrattCount = profile.trattamenti_frequenti.length > 0 ? profile.trattamenti_frequenti[0].count : 1;
  const appsToShow = showAllApps ? profile.appuntamenti : profile.appuntamenti.slice(0, 3);

  return (
    <div className="space-y-4">
      {/* ── KPI Grid ── */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Visite', value: String(s.totale_appuntamenti), color: 'var(--color-primary)' },
          { label: 'Speso totale', value: `€${s.spesa_totale.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`, color: '#10b981' },
          { label: 'Media/visita', value: s.spesa_media > 0 ? `€${s.spesa_media.toLocaleString('it-IT', { maximumFractionDigits: 0 })}` : '—', color: '#f59e0b' },
          { label: 'Cliente da', value: clienteDa || '—', color: 'var(--color-text-secondary)' },
        ].map((kpi, i) => (
          <div key={i} className="p-2.5 rounded-xl" style={{ background: 'var(--glass-border)' }}>
            <p className="text-xs font-medium mb-1" style={{ color: 'var(--color-text-muted)' }}>{kpi.label}</p>
            <p className="text-base font-bold" style={{ color: kpi.color }}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Warning no-show / annullati */}
      {(s.appuntamenti_no_show > 0 || s.appuntamenti_annullati > 0) && (
      <div className="flex items-center gap-3 flex-wrap text-xs">
        {s.appuntamenti_no_show > 0 && (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-md" style={{ background: 'rgba(245,158,11,0.1)', color: '#d97706' }}>
            <AlertTriangle size={11} />{s.appuntamenti_no_show} no-show
          </span>
        )}
        {s.appuntamenti_annullati > 0 && (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-md" style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>
            {s.appuntamenti_annullati} annullat{s.appuntamenti_annullati === 1 ? 'o' : 'i'}
          </span>
        )}
      </div>
      )}

      {/* ── Trend Spesa (mini bar chart) ── */}
      {profile.spesa_per_mese.length > 1 && (
        <div>
          <h4 className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>Trend Spesa</h4>
          <div className="rounded-xl p-3" style={{ background: 'var(--glass-border)' }}>
            <ResponsiveContainer width="100%" height={110}>
              <BarChart data={profile.spesa_per_mese.map(m => ({ mese: MESI_BREVI[m.mese - 1], spesa: m.spesa, app: m.appuntamenti }))}>
                <XAxis dataKey="mese" tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} />
                <RechartsTooltip
                  contentStyle={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '8px', fontSize: 12 }}
                  formatter={(value: any) => [`€${Number(value || 0).toFixed(0)}`, 'Spesa']}
                />
                <Bar dataKey="spesa" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── Trattamenti Preferiti (top 5) ── */}
      {profile.trattamenti_frequenti.length > 0 && (
        <div>
          <h4 className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>Trattamenti Preferiti</h4>
          <div className="space-y-1.5">
            {(showAllTratt ? profile.trattamenti_frequenti : profile.trattamenti_frequenti.slice(0, 3)).map((t, i) => (
              <div key={i} className="p-2.5 rounded-lg" style={{ background: 'var(--glass-border)' }}>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <Scissors size={12} style={{ color: 'var(--color-primary)' }} />
                    <span className="text-sm font-medium truncate" style={{ color: 'var(--color-text-primary)' }}>{t.trattamento_nome}</span>
                    {t.categoria_nome && (
                      <span className="text-xs px-1.5 py-0.5 rounded font-medium shrink-0" style={{ background: 'color-mix(in srgb, var(--color-primary) 8%, transparent)', color: 'var(--color-text-muted)' }}>
                        {t.categoria_nome}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold" style={{ color: 'var(--color-primary)' }}>{t.count}x</span>
                    <span className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>€{t.spesa_totale.toLocaleString('it-IT', { maximumFractionDigits: 0 })}</span>
                  </div>
                </div>
                <div className="h-1 rounded-full overflow-hidden" style={{ background: 'color-mix(in srgb, var(--color-primary) 10%, transparent)' }}>
                  <div className="h-full rounded-full" style={{ width: `${(t.count / maxTrattCount) * 100}%`, background: 'var(--color-primary)', opacity: 1 - (i * 0.15) }} />
                </div>
              </div>
            ))}
          </div>
          {profile.trattamenti_frequenti.length > 3 && (
            <button type="button" onClick={() => setShowAllTratt(!showAllTratt)}
              className="w-full mt-1.5 py-2 text-xs font-medium rounded-lg transition-colors"
              style={{ color: 'var(--color-primary)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-primary) 8%, transparent)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
              {showAllTratt ? 'Mostra meno' : `Mostra altro (${profile.trattamenti_frequenti.length})`}
            </button>
          )}
        </div>
      )}

      {/* ── Storico Appuntamenti ── */}
      <div>
        <h4 className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>
          Storico Appuntamenti {profile.appuntamenti.length > 0 && <span style={{ color: 'var(--color-primary)' }}>({profile.appuntamenti.length})</span>}
        </h4>
        {profile.appuntamenti.length === 0 ? (
          <div className="text-center py-6 rounded-lg text-xs" style={{ background: 'var(--glass-border)', color: 'var(--color-text-muted)' }}>
            Nessun appuntamento registrato
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              {appsToShow.map((app: any, i: number) => {
                const statoMap: Record<string, { stripe: string; bg: string; color: string; label: string; icon: string }> = {
                  completato:  { stripe: '#10b981', bg: 'rgba(16,185,129,0.10)',  color: '#10b981', label: 'Concluso', icon: '✓' },
                  annullato:   { stripe: '#ef4444', bg: 'rgba(239,68,68,0.08)',   color: '#ef4444', label: 'Annullato',  icon: '✕' },
                  no_show:     { stripe: '#d97706', bg: 'rgba(245,158,11,0.08)',  color: '#d97706', label: 'Non presentata', icon: '!' },
                  prenotato:   { stripe: 'var(--color-primary)', bg: 'color-mix(in srgb, var(--color-primary) 6%, transparent)',  color: 'var(--color-primary)', label: 'Da confermare', icon: '◦' },
                  confermato:  { stripe: '#8E8E93', bg: 'rgba(142,142,147,0.10)', color: 'var(--color-text-secondary)', label: 'Confermato', icon: '●' },
                  in_corso:    { stripe: '#3b82f6', bg: 'rgba(59,130,246,0.08)',  color: '#3b82f6', label: 'In corso',   icon: '▸' },
                  programmato: { stripe: '#64748b', bg: 'rgba(100,116,139,0.06)', color: '#64748b', label: 'Programmato', icon: '○' },
                };
                const sc = statoMap[app.stato] || statoMap.prenotato;
                const isCancelled = app.stato === 'annullato' || app.stato === 'no_show';

                return (
                  <div
                    key={app.id || i}
                    className="rounded-lg overflow-hidden transition-colors"
                    style={{ background: sc.bg, borderLeft: `3px solid ${sc.stripe}` }}
                  >
                    <div className="p-2.5">
                      {/* Row 1: Status + Date + Price */}
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-xs px-1.5 py-0.5 rounded font-semibold" style={{ background: sc.stripe, color: 'white' }}>
                          {sc.label}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                          {format(parseISO(app.data_ora_inizio), 'd MMM yyyy', { locale: it })} · {format(parseISO(app.data_ora_inizio), 'HH:mm')}
                        </span>
                        {app.omaggio && (
                          <span className="text-xs px-1 py-0.5 rounded font-bold" style={{ background: 'color-mix(in srgb, var(--color-success) 15%, transparent)', color: 'var(--color-success)' }}>Omaggio</span>
                        )}
                        <span className="ml-auto text-sm font-bold shrink-0" style={{ color: isCancelled ? 'var(--color-text-muted)' : 'var(--color-text-primary)', textDecoration: isCancelled ? 'line-through' : undefined }}>
                          {app.omaggio ? '—' : `€${(app.prezzo_applicato || 0).toLocaleString('it-IT', { maximumFractionDigits: 0 })}`}
                        </span>
                      </div>

                      {/* Row 2: Treatment + Operator */}
                      <div className="flex items-center gap-2">
                        <Scissors size={12} style={{ color: sc.stripe, flexShrink: 0, opacity: 0.7 }} />
                        <p className="text-sm font-medium truncate" style={{ color: 'var(--color-text-primary)', textDecoration: isCancelled ? 'line-through' : undefined, opacity: isCancelled ? 0.6 : 1 }}>
                          {app.trattamento_nome}
                        </p>
                        {app.operatrice_nome && (
                          <span className="text-xs shrink-0 ml-auto" style={{ color: 'var(--color-text-muted)' }}>
                            {app.operatrice_nome} {app.operatrice_cognome || ''}
                          </span>
                        )}
                      </div>

                      {/* Row 3: Note (if any) */}
                      {app.note_prenotazione && (
                        <p className="mt-1.5 text-xs truncate" style={{ color: 'var(--color-text-muted)' }} title={app.note_prenotazione}>
                          {app.note_prenotazione}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {profile.appuntamenti.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllApps(!showAllApps)}
                className="w-full mt-1.5 py-2 text-xs font-medium rounded-lg transition-colors"
                style={{ color: 'var(--color-primary)' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-primary) 8%, transparent)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                {showAllApps ? 'Mostra meno' : `Mostra tutti (${profile.appuntamenti.length})`}
              </button>
            )}
          </>
        )}
      </div>

      {/* ── Articoli Acquistati ── */}
      {!movLoading && prodotti.length > 0 && (
        <div>
          <h4 className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>
            Prodotti Acquistati <span style={{ color: 'var(--color-primary)' }}>({prodotti.length})</span>
          </h4>
          <div className="space-y-1.5">
            {(showAllProd ? prodotti : prodotti.slice(0, 3)).map(([id, p]) => (
              <div key={id} className="flex items-center gap-3 p-2.5 rounded-lg" style={{ background: 'var(--glass-border)' }}>
                <Package size={13} style={{ color: 'var(--color-primary)' }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate" style={{ color: 'var(--color-text-primary)' }}>{p.nome}</p>
                  <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    x{p.quantita} · {format(parseISO(p.ultimo), 'dd MMM yyyy', { locale: it })}
                  </p>
                </div>
                <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--color-text-primary)' }}>€{p.totale.toFixed(2)}</span>
              </div>
            ))}
          </div>
          {prodotti.length > 3 && (
            <button type="button" onClick={() => setShowAllProd(!showAllProd)}
              className="w-full mt-1.5 py-2 text-xs font-medium rounded-lg transition-colors"
              style={{ color: 'var(--color-primary)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-primary) 8%, transparent)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
              {showAllProd ? 'Mostra meno' : `Mostra altro (${prodotti.length})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
