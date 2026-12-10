import React, { useState, useEffect, useMemo } from 'react';
import { Package, Users, ArrowLeft, EyeOff, Eye } from 'lucide-react';
import { Segmented } from '../components/ui/Segmented';
import { Toast } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useConfirm } from '../hooks/useConfirm';
import { invoke } from '@tauri-apps/api/core';
import { pacchettiService, PacchettoConTrattamenti, PacchettoCliente, PacchettoSeduta } from '../services/pacchetti';
import { clientiService } from '../services/clienti';
import type { Cliente } from '../types/cliente';
import type { Trattamento } from '../types/trattamento';
import { usePageAction } from '../utils/pageAction';
import { EmptyDetail } from '../components/ui/EmptyDetail';
import { TestataElenco, RigaElenco, ImmagineElenco, ElencoVuoto } from '../components/ui/Elenco';
import { euro } from '../components/ui/Scheda';
import { SchedaPacchetto } from '../components/pacchetti/SchedaPacchetto';
import { SchedaAssegnazione } from '../components/pacchetti/SchedaAssegnazione';
import { SchedaPacchettiCliente } from '../components/pacchetti/SchedaPacchettiCliente';

interface ToastState { message: string; type: 'success' | 'error'; }
type ViewMode = 'catalogo' | 'per_cliente';
type FiltroCatalogo = 'attivi' | 'inattivi' | 'tutti';

// Tutti i pacchetti assegnati in una sola chiamata, raggruppati per cliente
async function caricaPacchettiPerCliente(): Promise<Map<string, PacchettoCliente[]>> {
  const map = new Map<string, PacchettoCliente[]>();
  for (const pc of await pacchettiService.getPacchettiCliente(null)) {
    map.set(pc.cliente_id, [...(map.get(pc.cliente_id) ?? []), pc]);
  }
  return map;
}

async function caricaSedute(pks: PacchettoCliente[]): Promise<Map<string, PacchettoSeduta[]>> {
  const r = await Promise.all(pks.map((pc) => pacchettiService.getSedutePacchetto(pc.id).then((s) => [pc.id, s] as const).catch(() => [pc.id, [] as PacchettoSeduta[]] as const)));
  return new Map(r);
}

export const Pacchetti: React.FC<{
  openClienteId?: string | null;
  onClienteOpened?: () => void;
  onGoBack?: () => void;
}> = ({ openClienteId, onClienteOpened, onGoBack }) => {
  const [viewMode, setViewMode] = useState<ViewMode>('catalogo');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Catalogo
  const [pacchetti, setPacchetti] = useState<PacchettoConTrattamenti[]>([]);
  const [trattamenti, setTrattamenti] = useState<Trattamento[]>([]);
  const [searchCatalogo, setSearchCatalogo] = useState('');
  const [filtroCatalogo, setFiltroCatalogo] = useState<FiltroCatalogo>('attivi');
  const [selectedPacchetto, setSelectedPacchetto] = useState<PacchettoConTrattamenti | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [creando, setCreando] = useState(false); // scheda vuota "Nuovo pacchetto" nel pannello destro

  // Per cliente
  const [searchClienti, setSearchClienti] = useState('');
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [clientiPacchetti, setClientiPacchetti] = useState<Map<string, PacchettoCliente[]>>(new Map());
  const [selectedCliente, setSelectedCliente] = useState<Cliente | null>(null);
  const [seduteMap, setSeduteMap] = useState<Map<string, PacchettoSeduta[]>>(new Map());

  // Assegnazione: anche lei nel pannello destro, dal catalogo o dalla cliente
  const [assegnazione, setAssegnazione] = useState<{ clienteId?: string; pacchettoId?: string } | null>(null);

  const { confirm: showConfirm, confirmState, handleCancel } = useConfirm();
  const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

  // ============================================
  // CARICAMENTO
  // ============================================

  useEffect(() => { loadCatalogo(); }, []);

  const loadCatalogo = async () => {
    setLoading(true);
    try {
      const [pList, trList] = await Promise.all([
        pacchettiService.getPacchetti(false),
        invoke<Trattamento[]>('get_trattamenti', { categoriaId: null, attivoOnly: true }),
      ]);
      setPacchetti(pList);
      setTrattamenti(trList);
    } catch { showToast('Errore nel caricamento', 'error'); }
    finally { setLoading(false); }
  };

  const loadClientiPacchetti = async (search: string) => {
    try {
      const [cls, map] = await Promise.all([clientiService.getClienti(search || undefined), caricaPacchettiPerCliente()]);
      setClienti(cls);
      setClientiPacchetti(map);
      return map;
    } catch { showToast('Errore nel caricamento', 'error'); return clientiPacchetti; }
  };

  useEffect(() => {
    if (viewMode !== 'per_cliente') return;
    const t = setTimeout(() => loadClientiPacchetti(searchClienti), 300);
    return () => clearTimeout(t);
  }, [viewMode, searchClienti]);

  const selectCliente = async (cliente: Cliente, map = clientiPacchetti) => {
    setSelectedCliente(cliente);
    setAssegnazione(null);
    setSeduteMap(await caricaSedute(map.get(cliente.id) ?? []));
  };

  // Dopo ogni cambiamento: elenco, pacchetti e sedute della cliente aperta
  const aggiornaCliente = async () => {
    const map = await loadClientiPacchetti(searchClienti);
    if (selectedCliente) setSeduteMap(await caricaSedute(map.get(selectedCliente.id) ?? []));
  };

  // Da un appuntamento: vista Per cliente con la cliente aperta, o l'assegnazione se non ha pacchetti
  useEffect(() => {
    if (!openClienteId) return;
    setViewMode('per_cliente');
    (async () => {
      const [cls, map] = await Promise.all([clientiService.getClienti(), caricaPacchettiPerCliente()]);
      setClienti(cls);
      setClientiPacchetti(map);
      const target = cls.find((c) => c.id === openClienteId);
      if (target) {
        if (map.has(target.id)) await selectCliente(target, map);
        else setAssegnazione({ clienteId: target.id });
      }
      onClienteOpened?.();
    })();
  }, [openClienteId]);

  // Dalla ricerca ⌘K: si apre appena il catalogo è caricato
  const [daAprire, setDaAprire] = useState<string | null>(null);
  usePageAction<{ pacchettoId: string }>('navigateToPacchetto', ({ pacchettoId }) => setDaAprire(pacchettoId));
  useEffect(() => {
    const p = daAprire && pacchetti.find((x) => x.id === daAprire);
    if (p) { switchView('catalogo'); selectPacchetto(p); setDaAprire(null); }
  }, [daAprire, pacchetti]);

  // ============================================
  // ELENCHI
  // ============================================

  const filtered = useMemo(() => {
    let list = pacchetti;
    if (filtroCatalogo === 'attivi') list = list.filter((p) => p.attivo);
    if (filtroCatalogo === 'inattivi') list = list.filter((p) => !p.attivo);
    const s = searchCatalogo.trim().toLowerCase();
    return s ? list.filter((p) => p.nome.toLowerCase().includes(s) || p.descrizione?.toLowerCase().includes(s)) : list;
  }, [pacchetti, searchCatalogo, filtroCatalogo]);

  const countAttivi = pacchetti.filter((p) => p.attivo).length;
  const countInattivi = pacchetti.length - countAttivi;
  const clientiConPacchetti = useMemo(() => clienti.filter((c) => clientiPacchetti.has(c.id)), [clienti, clientiPacchetti]);

  const switchView = (mode: ViewMode) => {
    setViewMode(mode);
    setSelectedPacchetto(null);
    setSelectedCliente(null);
    setIsEditing(false);
    setCreando(false);
    setAssegnazione(null);
    setSeduteMap(new Map());
  };

  // ============================================
  // CATALOGO
  // ============================================

  const selectPacchetto = (p: PacchettoConTrattamenti) => {
    setSelectedPacchetto(p);
    setIsEditing(false);
    setCreando(false);
    setAssegnazione(null);
  };

  const handleSalvatoPacchetto = (p: PacchettoConTrattamenti, nuovo: boolean) => {
    setCreando(false);
    setIsEditing(false);
    setSelectedPacchetto(p);
    loadCatalogo();
    showToast(nuovo ? `${p.nome} è nel catalogo` : 'Scheda aggiornata', 'success');
  };

  const handleToggleAttivo = async (p: PacchettoConTrattamenti) => {
    if (p.attivo && !await showConfirm({
      title: 'Disattivare il pacchetto?',
      message: `"${p.nome}" non si potrà più assegnare. Chi ce l'ha già continua a usarlo e lo storico resta.`,
      confirmText: 'Disattiva',
      cancelText: 'Annulla',
      variant: 'warning',
    })) return;
    try {
      const updated = await pacchettiService.updatePacchetto(p.id, { attivo: !p.attivo });
      showToast(p.attivo ? 'Pacchetto disattivato' : 'Pacchetto riattivato', 'success');
      setSelectedPacchetto(updated);
      loadCatalogo();
    } catch { showToast('Operazione non riuscita', 'error'); }
  };

  // ============================================
  // PER CLIENTE
  // ============================================

  const handleAssegnato = async (pc: PacchettoCliente) => {
    showToast(`${pc.pacchetto_nome} assegnato`, 'success');
    setAssegnazione(null);
    // Si apre la cliente: il pacchetto appena assegnato è lì con le sue sedute
    setViewMode('per_cliente');
    setSelectedPacchetto(null);
    setIsEditing(false);
    setCreando(false);
    const map = await loadClientiPacchetti(searchClienti);
    try { await selectCliente(await clientiService.getCliente(pc.cliente_id), map); } catch { /* resta l'elenco */ }
  };

  const handleSalvaAssegnazione = async (pcId: string, importo: number, note: string) => {
    try {
      await pacchettiService.updatePacchettoCliente(pcId, importo, note);
      showToast('Pacchetto aggiornato', 'success');
      await aggiornaCliente();
    } catch { showToast('Modifica non salvata', 'error'); throw new Error('non salvato'); }
  };

  const handlePagaSeduta = async (sedutaId: string, importo: number) => {
    try {
      await pacchettiService.registraPagamentoSeduta(sedutaId, importo);
      showToast('Pagamento registrato', 'success');
      await aggiornaCliente();
    } catch { showToast('Pagamento non registrato', 'error'); throw new Error('non registrato'); }
  };

  const handleAnnulla = async (pc: PacchettoCliente) => {
    if (!await showConfirm({
      title: 'Annullare il pacchetto?',
      message: `"${pc.pacchetto_nome}" smette di contare sedute e pagamenti. Si può riattivare dopo.`,
      confirmText: 'Annulla il pacchetto',
      cancelText: 'Indietro',
      variant: 'warning',
    })) return;
    try {
      await pacchettiService.annullaPacchettoCliente(pc.id);
      showToast('Pacchetto annullato', 'success');
      await aggiornaCliente();
    } catch { showToast('Annullamento non riuscito', 'error'); }
  };

  const handleRiattiva = async (pc: PacchettoCliente) => {
    try {
      await pacchettiService.updatePacchettoCliente(pc.id, undefined, undefined, 'attivo');
      showToast('Pacchetto riattivato', 'success');
      await aggiornaCliente();
    } catch { showToast('Riattivazione non riuscita', 'error'); }
  };

  const handleElimina = async (pc: PacchettoCliente) => {
    if (!await showConfirm({
      title: 'Eliminare il pacchetto?',
      message: `"${pc.pacchetto_nome}" sparisce con tutte le sue sedute e i pagamenti. Non si può tornare indietro.`,
      confirmText: 'Elimina',
      cancelText: 'Annulla',
      variant: 'danger',
    })) return;
    try {
      await pacchettiService.eliminaPacchettoCliente(pc.id);
      showToast('Pacchetto eliminato', 'success');
      await aggiornaCliente();
    } catch { showToast('Eliminazione non riuscita', 'error'); }
  };

  // ============================================
  // RENDER
  // ============================================

  const catalogo = viewMode === 'catalogo';
  const destra = assegnazione ? 'assegna'
    : catalogo ? (creando || selectedPacchetto ? 'pacchetto' : null)
    : selectedCliente ? 'cliente' : null;

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <ConfirmDialog {...confirmState} onCancel={handleCancel} />

      <div className="flex flex-col flex-1 min-h-0">
        <div className="pb-6 shrink-0">
          <Segmented
            label="Vista"
            value={viewMode}
            onChange={switchView}
            options={[
              { value: 'catalogo', label: <><Package size={15} aria-hidden />Catalogo</> },
              { value: 'per_cliente', label: <><Users size={15} aria-hidden />Per cliente</> },
            ]}
          />
        </div>

        <div className="surface overflow-hidden flex flex-1 min-h-0">
          {/* ═══════════════ ELENCO ═══════════════ */}
          <div className="flex flex-col min-w-0 master-panel w-[320px] shrink-0">
            <TestataElenco
              conteggio={catalogo
                ? `${filtered.length} pacchett${filtered.length === 1 ? 'o' : 'i'}`
                : `${clientiConPacchetti.length} client${clientiConPacchetti.length === 1 ? 'e' : 'i'} con pacchetti`}
              testoNuovo={catalogo ? 'Nuovo' : 'Assegna'}
              onNuovo={() => catalogo
                ? (setCreando(true), setIsEditing(false), setAssegnazione(null))
                : setAssegnazione(selectedCliente ? { clienteId: selectedCliente.id } : {})}
              cerca={catalogo ? searchCatalogo : searchClienti}
              onCerca={catalogo ? setSearchCatalogo : setSearchClienti}
              etichettaCerca={catalogo ? 'Cerca tra i pacchetti' : 'Cerca tra le clienti con pacchetti'}
              indietro={onGoBack && (
                <button onClick={onGoBack} className="glass back-capsule" title="Torna all'appuntamento">
                  <ArrowLeft size={14} /><span>Appuntamento</span>
                </button>
              )}
            >
              {catalogo && (
                <Segmented
                  size="sm"
                  label="Filtra i pacchetti"
                  className="w-full [&>*]:flex-1 [&>*]:justify-center"
                  value={filtroCatalogo}
                  onChange={setFiltroCatalogo}
                  options={[
                    { value: 'attivi', label: `Attivi ${countAttivi}` },
                    ...(countInattivi > 0 ? [{ value: 'inattivi' as const, label: `Disattivati ${countInattivi}` }] : []),
                    { value: 'tutti', label: `Tutti ${pacchetti.length}` },
                  ]}
                />
              )}
            </TestataElenco>

            <div className="flex-1 overflow-y-auto px-3 pb-4">
              {catalogo ? (
                loading && pacchetti.length === 0 ? (
                  <div className="p-4 space-y-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="flex gap-3 items-center p-2">
                        <div className="w-9 h-9 rounded-full shimmer shrink-0" />
                        <div className="flex-1 space-y-2"><div className="h-4 w-32 rounded shimmer" /><div className="h-3 w-24 rounded shimmer" /></div>
                      </div>
                    ))}
                  </div>
                ) : filtered.length === 0 ? (
                  <ElencoVuoto titolo="Nessun pacchetto" testo={searchCatalogo ? 'Prova con altre parole.' : 'Crea il primo con Nuovo.'} />
                ) : filtered.map((p) => (
                  <RigaElenco
                    key={p.id}
                    selezionata={!creando && !assegnazione && selectedPacchetto?.id === p.id}
                    spenta={!p.attivo}
                    onClick={() => selectPacchetto(p)}
                    immagine={<ImmagineElenco icon={Package} />}
                    titolo={p.nome}
                    sotto={`${p.num_sedute} sedut${p.num_sedute === 1 ? 'a' : 'e'} · ${euro(p.prezzo_totale)}`}
                  />
                ))
              ) : clientiConPacchetti.length === 0 ? (
                <ElencoVuoto titolo="Nessun pacchetto assegnato" testo={searchClienti ? 'Prova con altre parole.' : 'Assegnane uno con Assegna.'} />
              ) : clientiConPacchetti.map((c) => {
                const pks = clientiPacchetti.get(c.id) ?? [];
                const inCorso = pks.filter((p) => p.stato === 'attivo').length;
                return (
                  <RigaElenco
                    key={c.id}
                    selezionata={!assegnazione && selectedCliente?.id === c.id}
                    spenta={inCorso === 0}
                    onClick={() => selectCliente(c)}
                    immagine={<ImmagineElenco testo={c.nome.charAt(0) + c.cognome.charAt(0)} />}
                    titolo={`${c.cognome} ${c.nome}`}
                    sotto={inCorso ? `${inCorso} in corso${pks.length > inCorso ? ` · ${pks.length - inCorso} chius${pks.length - inCorso === 1 ? 'o' : 'i'}` : ''}` : `${pks.length} chius${pks.length === 1 ? 'o' : 'i'}`}
                  />
                );
              })}
            </div>
          </div>

          {/* ═══════════════ SCHEDA ═══════════════ */}
          {!destra && (
            <EmptyDetail
              icon={catalogo ? Package : Users}
              title={catalogo ? 'Scegli un pacchetto' : 'Scegli una cliente'}
              text={catalogo ? 'Qui compaiono trattamenti inclusi, sedute e prezzo.' : 'Qui compaiono i suoi pacchetti, le sedute e i pagamenti.'}
            />
          )}
          {destra && (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col border-l overflow-hidden" style={{ borderColor: 'var(--glass-border)', background: 'var(--card-bg)' }}>
              {destra === 'assegna' && assegnazione && (
                <SchedaAssegnazione
                  key={`${assegnazione.clienteId ?? ''}-${assegnazione.pacchettoId ?? ''}`}
                  pacchetti={pacchetti}
                  clienteIniziale={assegnazione.clienteId}
                  pacchettoIniziale={assegnazione.pacchettoId}
                  giaAssegnati={(id) => clientiPacchetti.get(id) ?? []}
                  onAnnulla={() => setAssegnazione(null)}
                  onAssegnato={handleAssegnato}
                />
              )}
              {destra === 'pacchetto' && (
                <SchedaPacchetto
                  pacchetto={creando ? null : selectedPacchetto}
                  trattamenti={trattamenti}
                  inModifica={creando || isEditing}
                  onModifica={() => setIsEditing(true)}
                  onAnnulla={() => { setCreando(false); setIsEditing(false); }}
                  onSalvato={handleSalvatoPacchetto}
                  onAssegna={(p) => setAssegnazione({ pacchettoId: p.id })}
                  menu={selectedPacchetto ? [selectedPacchetto.attivo
                    ? { label: 'Disattiva', icon: EyeOff, onClick: () => handleToggleAttivo(selectedPacchetto) }
                    : { label: 'Riattiva', icon: Eye, onClick: () => handleToggleAttivo(selectedPacchetto) }] : []}
                />
              )}
              {destra === 'cliente' && selectedCliente && (
                <SchedaPacchettiCliente
                  cliente={selectedCliente}
                  pacchetti={clientiPacchetti.get(selectedCliente.id) ?? []}
                  seduteMap={seduteMap}
                  onAssegna={() => setAssegnazione({ clienteId: selectedCliente.id })}
                  onAggiorna={aggiornaCliente}
                  onSalvaAssegnazione={handleSalvaAssegnazione}
                  onAnnullaAssegnazione={handleAnnulla}
                  onRiattiva={handleRiattiva}
                  onElimina={handleElimina}
                  onPagaSeduta={handlePagaSeduta}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
