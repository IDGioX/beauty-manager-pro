import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Trash2, FolderOpen, EyeOff, Eye, Scissors } from 'lucide-react';
import { Toast } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useConfirm } from '../hooks/useConfirm';
import { CategorieTrattamentiModal } from '../components/trattamenti/CategorieTrattamentiModal';
import { SchedaTrattamento } from '../components/trattamenti/SchedaTrattamento';
import { TestataElenco, RigaElenco, ImmagineElenco, ElencoVuoto } from '../components/ui/Elenco';
import { euro } from '../components/ui/Scheda';
import { trattamentiService } from '../services/trattamenti';
import { Trattamento, CategoriaTrattamento } from '../types/trattamento';
import { usePageAction } from '../utils/pageAction';
import { EmptyDetail } from '../components/ui/EmptyDetail';

interface ToastState { message: string; type: 'success' | 'error'; }
interface TrattamentiProps { onGoBack?: () => void; }


export const Trattamenti: React.FC<TrattamentiProps> = ({ onGoBack }) => {
  const [trattamenti, setTrattamenti] = useState<Trattamento[]>([]);
  const [categorie, setCategorie] = useState<CategoriaTrattamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  const [creando, setCreando] = useState(false); // scheda vuota "Nuovo trattamento" nel pannello destro

  // Detail panel
  const [selectedTrattamento, setSelectedTrattamento] = useState<Trattamento | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // Categorie modal
  const [isCategorieModalOpen, setIsCategorieModalOpen] = useState(false);

  const { confirm: showConfirm, confirmState, handleCancel } = useConfirm();

  const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [t, c] = await Promise.all([trattamentiService.getTrattamenti(undefined, true), trattamentiService.getCategorie()]);
      setTrattamenti(t); setCategorie(c);
    } catch { showToast('Errore nel caricamento dei dati', 'error'); }
    finally { setLoading(false); }
  };

  // Client-side filtering
  const filtered = useMemo(() => {
    return trattamenti.filter(t => {
      return t.nome.toLowerCase().includes(searchTerm.toLowerCase()) || (t.descrizione && t.descrizione.toLowerCase().includes(searchTerm.toLowerCase()));
    });
  }, [trattamenti, searchTerm]);

  const openCreateModal = () => { setCreando(true); setIsEditing(false); };

  // Stessa scheda per creare e modificare: dopo il salvataggio si torna a leggerla
  const handleSalvato = (t: Trattamento, nuovo: boolean) => {
    setCreando(false);
    setIsEditing(false);
    setSelectedTrattamento(t);
    loadData();
    showToast(nuovo ? `${t.nome} è nel listino` : 'Scheda aggiornata', 'success');
  };

  // Detail panel: select treatment
  const selectTrattamento = (t: Trattamento) => {
    setSelectedTrattamento(t);
    setCreando(false);
    setIsEditing(false);
  };

  // Dalla ricerca ⌘K: si apre appena l'elenco è caricato
  const [daAprire, setDaAprire] = useState<string | null>(null);
  usePageAction<{ trattamentoId: string }>('navigateToTrattamento', ({ trattamentoId }) => setDaAprire(trattamentoId));
  useEffect(() => {
    const t = daAprire && trattamenti.find(x => x.id === daAprire);
    if (t) { selectTrattamento(t); setDaAprire(null); }
  }, [daAprire, trattamenti]);

  const handleToggleAttivo = async (id: string) => {
    const t = trattamenti.find(tr => tr.id === id);
    if (!t) return;
    try {
      await trattamentiService.updateTrattamento(id, { attivo: !t.attivo });
      showToast(t.attivo ? 'Trattamento disattivato' : 'Trattamento riattivato', 'success');
      if (selectedTrattamento?.id === id) {
        setSelectedTrattamento({ ...t, attivo: !t.attivo });
      }
      loadData();
    } catch { showToast('Errore durante l\'operazione', 'error'); }
  };

  const handleDelete = async (id: string) => {
    const t = trattamenti.find(tr => tr.id === id);
    if (!t) return;
    if (!await showConfirm({ title: 'Elimina Trattamento', message: `Sei sicuro di voler eliminare il trattamento "${t.nome}"? Questa azione è irreversibile.`, confirmText: 'Elimina', cancelText: 'Annulla', variant: 'danger' })) return;
    try {
      await trattamentiService.deleteTrattamento(id);
      showToast('Trattamento eliminato', 'success');
      if (selectedTrattamento?.id === id) setSelectedTrattamento(null);
      loadData();
    } catch { showToast('Errore nell\'eliminazione', 'error'); }
  };

  // Raggruppa trattamenti filtrati per categoria
  const groupedFiltered = useMemo(() => {
    const groups: { categoria: CategoriaTrattamento | null; trattamenti: Trattamento[] }[] = [];
    const catMap = new Map<string, Trattamento[]>();
    const senzaCat: Trattamento[] = [];

    filtered.forEach(t => {
      if (t.categoria_id) {
        const arr = catMap.get(t.categoria_id) || [];
        arr.push(t);
        catMap.set(t.categoria_id, arr);
      } else {
        senzaCat.push(t);
      }
    });

    // Mantieni ordine delle categorie
    categorie.forEach(c => {
      const items = catMap.get(c.id);
      if (items && items.length > 0) {
        groups.push({ categoria: c, trattamenti: items });
      }
    });
    if (senzaCat.length > 0) {
      groups.push({ categoria: null, trattamenti: senzaCat });
    }
    return groups;
  }, [filtered, categorie]);

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="surface overflow-hidden flex flex-1 min-h-0">
        {/* ═══════════════ LEFT: TREATMENT LIST ═══════════════ */}
        <div className="flex flex-col min-w-0 master-panel w-[320px] shrink-0">
          <TestataElenco
            conteggio={`${filtered.length} trattament${filtered.length === 1 ? 'o' : 'i'}`}
            testoNuovo="Nuovo"
            onNuovo={openCreateModal}
            cerca={searchTerm}
            onCerca={setSearchTerm}
            etichettaCerca="Cerca tra i trattamenti"
            indietro={onGoBack && (
              <button onClick={onGoBack} className="glass back-capsule" title="Torna all'appuntamento">
                <ArrowLeft size={14} /><span>Appuntamento</span>
              </button>
            )}
          >
            <button onClick={() => setIsCategorieModalOpen(true)} className="btn btn-ghost btn-sm self-start -ml-2">
              <FolderOpen size={14} aria-hidden /> Gestisci le categorie
            </button>
          </TestataElenco>

          <div className="flex-1 overflow-y-auto px-3 pb-4">
            {loading && trattamenti.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="flex gap-3 items-center p-2">
                    <div className="w-9 h-9 rounded-full shimmer shrink-0" />
                    <div className="flex-1 space-y-2"><div className="h-4 w-32 rounded shimmer" /><div className="h-3 w-20 rounded shimmer" /></div>
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <ElencoVuoto titolo="Nessun trattamento trovato" testo={searchTerm ? 'Prova con altre parole.' : 'Aggiungi il primo con Nuovo.'} />
            ) : (
              groupedFiltered.map(group => (
                <div key={group.categoria?.id || '_none'}>
                  {/* Intestazione di sezione, come le lettere in Contatti */}
                  <p className="sticky top-0 z-[1] flex items-center px-3 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)', background: 'var(--card-bg)' }}>
                    <span className="flex-1">{group.categoria?.nome || 'Senza categoria'}</span>
                    <span className="tabular">{group.trattamenti.length}</span>
                  </p>
                  {group.trattamenti.map(t => (
                    <RigaElenco
                      key={t.id}
                      selezionata={!creando && selectedTrattamento?.id === t.id}
                      spenta={!t.attivo}
                      onClick={() => selectTrattamento(t)}
                      immagine={<ImmagineElenco icon={Scissors} />}
                      titolo={t.nome}
                      sotto={`${t.durata_minuti} min${t.prezzo_listino ? ` · ${euro(t.prezzo_listino)}` : ''}${t.attivo ? '' : ' · non prenotabile'}`}
                    />
                  ))}
                </div>
              ))
            )}
          </div>
        </div>

        {!selectedTrattamento && !creando && <EmptyDetail icon={Scissors} title="Scegli un trattamento" text="Qui compaiono durata, prezzo, note operative e controindicazioni." />}

        {/* ═══════════════ RIGHT: SCHEDA (lettura, modifica e nuovo nello stesso posto) ═══════════════ */}
        {(selectedTrattamento || creando) && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col border-l overflow-hidden" style={{ borderColor: 'var(--glass-border)', background: 'var(--card-bg)' }}>
            <SchedaTrattamento
              trattamento={creando ? null : selectedTrattamento}
              categorie={categorie}
              inModifica={creando || isEditing}
              onModifica={() => setIsEditing(true)}
              onAnnulla={() => { setCreando(false); setIsEditing(false); }}
              onSalvato={handleSalvato}
              menu={selectedTrattamento ? [
                selectedTrattamento.attivo
                  ? { label: 'Rendi non prenotabile', icon: EyeOff, onClick: () => handleToggleAttivo(selectedTrattamento.id) }
                  : { label: 'Rendi prenotabile', icon: Eye, onClick: () => handleToggleAttivo(selectedTrattamento.id) },
                { label: 'Elimina', icon: Trash2, onClick: () => handleDelete(selectedTrattamento.id), pericolosa: true },
              ] : []}
            />
          </div>
        )}

      </div>


      <CategorieTrattamentiModal isOpen={isCategorieModalOpen} onClose={() => setIsCategorieModalOpen(false)} onSave={loadData} />
      <ConfirmDialog isOpen={confirmState.isOpen} title={confirmState.title} message={confirmState.message} confirmText={confirmState.confirmText} cancelText={confirmState.cancelText} variant={confirmState.variant} onConfirm={confirmState.onConfirm} onCancel={handleCancel} />
    </>
  );
};
