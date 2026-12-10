import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ArrowLeft, Trash2, UserX, UserCheck, Users } from 'lucide-react';
import { Toast } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useConfirm } from '../hooks/useConfirm';
import type { Operatrice } from '../types/agenda';
import { operatriciService } from '../services/operatrici';
import { SchedaOperatore, parseSpecs } from '../components/operatrici/SchedaOperatore';
import { TestataElenco, RigaElenco, ImmagineElenco, ElencoVuoto } from '../components/ui/Elenco';
import { Segmented } from '../components/ui/Segmented';
import { usePageAction } from '../utils/pageAction';
import { EmptyDetail } from '../components/ui/EmptyDetail';

interface ToastState { message: string; type: 'success' | 'error'; }

type Segment = 'attivi' | 'inattivi';

interface OperatriciProps { onGoBack?: () => void; }

export const Operatrici: React.FC<OperatriciProps> = ({ onGoBack }) => {
  const [allOperatrici, setAllOperatrici] = useState<Operatrice[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [segment, setSegment] = useState<Segment>('attivi');
  const [creando, setCreando] = useState(false); // scheda vuota "Nuovo operatore" nel pannello destro
  const [toast, setToast] = useState<ToastState | null>(null);

  // Detail panel
  const [selectedOperatrice, setSelectedOperatrice] = useState<Operatrice | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // Dalla ricerca ⌘K: si apre appena l'elenco è caricato
  const [daAprire, setDaAprire] = useState<string | null>(null);
  usePageAction<{ operatriceId: string }>('navigateToOperatrice', ({ operatriceId }) => setDaAprire(operatriceId));
  useEffect(() => {
    const op = daAprire && allOperatrici.find(x => x.id === daAprire);
    if (op) { setSelectedOperatrice(op); setIsEditing(false); setDaAprire(null); }
  }, [daAprire, allOperatrici]);

  const { confirm: showConfirm, confirmState, handleCancel } = useConfirm();

  const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

  // Codice del prossimo operatore: OP001, OP002… saltando quelli già presi
  const codiceNuovo = useMemo(() => {
    const presi = new Set(allOperatrici.map(op => op.codice));
    let n = allOperatrici.length + 1;
    while (presi.has(`OP${String(n).padStart(3, '0')}`)) n++;
    return `OP${String(n).padStart(3, '0')}`;
  }, [allOperatrici]);

  // Load all operators (active + inactive) once
  useEffect(() => { loadOperatrici(); }, []);

  const loadOperatrici = async () => {
    setLoading(true);
    try {
      const data = await operatriciService.getOperatrici(true);
      setAllOperatrici(data);
    } catch { showToast('Errore nel caricamento degli operatori', 'error'); }
    finally { setLoading(false); }
  };

  // Client-side filtering
  const filteredOperatrici = useMemo(() => {
    let list = allOperatrici;

    // Segment filter
    if (segment === 'attivi') {
      list = list.filter(op => op.attiva);
    } else {
      list = list.filter(op => !op.attiva);
    }

    // Search filter
    if (searchTerm.trim()) {
      const s = searchTerm.toLowerCase();
      list = list.filter(op =>
        op.nome.toLowerCase().includes(s) ||
        op.cognome.toLowerCase().includes(s) ||
        op.codice.toLowerCase().includes(s) ||
        (op.telefono && op.telefono.includes(s)) ||
        (op.email && op.email.toLowerCase().includes(s))
      );
    }

    // Sort: cognome asc
    return list.sort((a, b) => a.cognome.localeCompare(b.cognome));
  }, [allOperatrici, segment, searchTerm]);

  // Stats
  const stats = useMemo(() => ({
    attivi: allOperatrici.filter(op => op.attiva).length,
    inattivi: allOperatrici.filter(op => !op.attiva).length,
  }), [allOperatrici]);

  // Search handler - filter as you type
  const handleSearchChange = useCallback((value: string) => {
    setSearchTerm(value);
  }, []);

  // Stessa scheda per creare e modificare: dopo il salvataggio si torna a leggerla
  const handleSalvato = (o: Operatrice, nuovo: boolean) => {
    setCreando(false);
    setIsEditing(false);
    setSelectedOperatrice(o);
    loadOperatrici();
    showToast(nuovo ? `${o.nome} ${o.cognome} è in agenda` : 'Scheda aggiornata', 'success');
  };

  const handleDeactivate = async (id: string) => {
    if (!await showConfirm({ title: 'Disattiva Operatore', message: 'Sei sicuro di voler disattivare questo operatore? Potrà essere riattivato in seguito.', confirmText: 'Disattiva', cancelText: 'Annulla', variant: 'warning' })) return;
    setLoading(true);
    try {
      await operatriciService.deactivateOperatrice(id);
      showToast('Operatore disattivato!', 'success');
      if (selectedOperatrice?.id === id) setSelectedOperatrice(null);
      loadOperatrici();
    } catch { showToast('Errore durante la disattivazione', 'error'); }
    finally { setLoading(false); }
  };

  const handleReactivate = async (id: string) => {
    if (!await showConfirm({ title: 'Riattiva Operatore', message: 'Sei sicuro di voler riattivare questo operatore?', confirmText: 'Riattiva', cancelText: 'Annulla', variant: 'info' })) return;
    setLoading(true);
    try {
      await operatriciService.reactivateOperatrice(id);
      showToast('Operatore riattivato!', 'success');
      loadOperatrici();
    } catch { showToast('Errore durante la riattivazione', 'error'); }
    finally { setLoading(false); }
  };

  const handleDelete = async (id: string) => {
    if (!await showConfirm({ title: 'Elimina Operatore', message: 'Eliminare definitivamente questo operatore? Azione irreversibile.', confirmText: 'Elimina', cancelText: 'Annulla', variant: 'danger' })) return;
    setLoading(true);
    try {
      await operatriciService.deleteOperatrice(id);
      showToast('Operatore eliminato!', 'success');
      if (selectedOperatrice?.id === id) setSelectedOperatrice(null);
      loadOperatrici();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Errore durante l\'eliminazione';
      showToast(msg, 'error');
    } finally { setLoading(false); }
  };

  const openCreateModal = () => { setCreando(true); setIsEditing(false); };

  // Segment definitions
  const segments: { key: Segment; label: string; count: number }[] = [
    { key: 'attivi', label: 'Attivi', count: stats.attivi },
    { key: 'inattivi', label: 'Inattivi', count: stats.inattivi },
  ];

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="surface overflow-hidden flex flex-1 min-h-0">
        {/* ═══════════════ LEFT: OPERATOR LIST ═══════════════ */}
        <div className="flex flex-col min-w-0 master-panel w-[320px] shrink-0">
          <TestataElenco
            conteggio={`${filteredOperatrici.length} operator${filteredOperatrici.length === 1 ? 'e' : 'i'}`}
            testoNuovo="Nuovo"
            onNuovo={openCreateModal}
            cerca={searchTerm}
            onCerca={handleSearchChange}
            etichettaCerca="Cerca tra gli operatori"
            indietro={onGoBack && (
              <button onClick={onGoBack} className="glass back-capsule" title="Torna all'appuntamento">
                <ArrowLeft size={14} /><span>Appuntamento</span>
              </button>
            )}
          >
            <Segmented
              size="sm"
              label="Filtra gli operatori"
              className="w-full [&>*]:flex-1 [&>*]:justify-center"
              value={segment}
              onChange={setSegment}
              options={segments.map(seg => ({ value: seg.key, label: `${seg.label} ${seg.count}` }))}
            />
          </TestataElenco>

          <div className="flex-1 overflow-y-auto px-3 pb-4">
            {loading && allOperatrici.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="flex gap-3 items-center p-2">
                    <div className="w-9 h-9 rounded-full shimmer shrink-0" />
                    <div className="flex-1 space-y-2"><div className="h-4 w-32 rounded shimmer" /><div className="h-3 w-20 rounded shimmer" /></div>
                  </div>
                ))}
              </div>
            ) : filteredOperatrici.length === 0 ? (
              <ElencoVuoto titolo="Nessun operatore trovato" testo={searchTerm ? 'Prova con altre parole.' : 'Aggiungi il primo con Nuovo.'} />
            ) : (
              filteredOperatrici.map(op => {
                const specs = parseSpecs(op.specializzazioni);
                return (
                  <RigaElenco
                    key={op.id}
                    selezionata={!creando && selectedOperatrice?.id === op.id}
                    spenta={!op.attiva}
                    onClick={() => { setSelectedOperatrice(op); setCreando(false); setIsEditing(false); }}
                    immagine={<ImmagineElenco testo={op.nome.charAt(0) + op.cognome.charAt(0)} colore={op.colore_agenda} />}
                    titolo={`${op.cognome} ${op.nome}`}
                    sotto={specs.length > 0 ? specs.join(', ') : op.telefono || 'Nessuna specializzazione'}
                  />
                );
              })
            )}
          </div>
        </div>

        {!selectedOperatrice && !creando && <EmptyDetail icon={Users} title="Scegli un operatore" text="Qui compaiono contatti, colore in agenda e specializzazioni." />}

        {/* ═══════════════ RIGHT: SCHEDA (lettura, modifica e nuovo nello stesso posto) ═══════════════ */}
        {(selectedOperatrice || creando) && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col border-l overflow-hidden" style={{ borderColor: 'var(--glass-border)', background: 'var(--card-bg)' }}>
            <SchedaOperatore
              operatore={creando ? null : selectedOperatrice}
              codiceNuovo={codiceNuovo}
              inModifica={creando || isEditing}
              onModifica={() => setIsEditing(true)}
              onAnnulla={() => { setCreando(false); setIsEditing(false); }}
              onSalvato={handleSalvato}
              menu={selectedOperatrice ? (selectedOperatrice.attiva
                ? [{ label: 'Disattiva', icon: UserX, onClick: () => handleDeactivate(selectedOperatrice.id) }]
                : [
                    { label: 'Riattiva', icon: UserCheck, onClick: () => handleReactivate(selectedOperatrice.id) },
                    { label: 'Elimina', icon: Trash2, onClick: () => handleDelete(selectedOperatrice.id), pericolosa: true },
                  ]) : []}
            />
          </div>
        )}

      </div>


      <ConfirmDialog isOpen={confirmState.isOpen} title={confirmState.title} message={confirmState.message} confirmText={confirmState.confirmText} cancelText={confirmState.cancelText} variant={confirmState.variant} onConfirm={confirmState.onConfirm} onCancel={handleCancel} />
    </>
  );
};
