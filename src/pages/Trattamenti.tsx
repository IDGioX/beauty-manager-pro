import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ArrowLeft, X, ChevronRight, MoreHorizontal, Plus, Search, Edit2, Trash2, Clock, Euro, Sparkles, FolderOpen, EyeOff, Eye, Scissors } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PaginaModulo, SezioneModulo, RigaRiepilogo } from '../components/ui/PaginaModulo';
import { Textarea } from '../components/ui/Textarea';
import { Select } from '../components/ui/Select';
import { Toast } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useConfirm } from '../hooks/useConfirm';
import { CategorieTrattamentiModal } from '../components/trattamenti/CategorieTrattamentiModal';
import { trattamentiService } from '../services/trattamenti';
import { Trattamento, CategoriaTrattamento, CreateTrattamentoInput } from '../types/trattamento';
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

  // Create modal (new only)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [createFormData, setCreateFormData] = useState<CreateTrattamentoInput>({ categoria_id: '', nome: '', descrizione: '', durata_minuti: 30, prezzo_listino: 0, attivo: true, note_operative: '' });

  // Detail panel
  const [selectedTrattamento, setSelectedTrattamento] = useState<Trattamento | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<CreateTrattamentoInput>({ categoria_id: '', nome: '', descrizione: '', durata_minuti: 30, prezzo_listino: 0, attivo: true, note_operative: '' });

  // Overflow menu
  const [showOverflow, setShowOverflow] = useState(false);

  // Categorie modal
  const [isCategorieModalOpen, setIsCategorieModalOpen] = useState(false);

  const { confirm: showConfirm, confirmState, handleCancel } = useConfirm();
  const searchRef = useRef<HTMLInputElement>(null);

  const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

  useEffect(() => { loadData(); }, []);

  // Close overflow on click outside
  useEffect(() => {
    if (showOverflow) {
      const close = () => setShowOverflow(false);
      window.addEventListener('click', close);
      return () => window.removeEventListener('click', close);
    }
  }, [showOverflow]);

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

  // Create modal
  const openCreateModal = () => {
    setCreateFormData({ categoria_id: categorie[0]?.id ?? '', nome: '', descrizione: '', durata_minuti: 30, prezzo_listino: 0, attivo: true, note_operative: '' });
    setIsModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createFormData.nome.trim() || !createFormData.categoria_id) { showToast('Nome e categoria sono obbligatori', 'error'); return; }
    try {
      await trattamentiService.createTrattamento(createFormData);
      showToast('Trattamento creato con successo', 'success');
      setIsModalOpen(false);
      loadData();
    } catch { showToast('Errore nel salvataggio', 'error'); }
  };

  // Detail panel: select treatment
  const selectTrattamento = (t: Trattamento) => {
    setSelectedTrattamento(t);
    setIsEditing(false);
  };

  // Dalla ricerca ⌘K: si apre appena l'elenco è caricato
  const [daAprire, setDaAprire] = useState<string | null>(null);
  usePageAction<{ trattamentoId: string }>('navigateToTrattamento', ({ trattamentoId }) => setDaAprire(trattamentoId));
  useEffect(() => {
    const t = daAprire && trattamenti.find(x => x.id === daAprire);
    if (t) { selectTrattamento(t); setDaAprire(null); }
  }, [daAprire, trattamenti]);

  // Detail panel: start editing
  const startEdit = () => {
    if (!selectedTrattamento) return;
    setEditFormData({
      categoria_id: selectedTrattamento.categoria_id || '',
      nome: selectedTrattamento.nome,
      descrizione: selectedTrattamento.descrizione || '',
      durata_minuti: Number(selectedTrattamento.durata_minuti),
      prezzo_listino: selectedTrattamento.prezzo_listino || 0,
      attivo: selectedTrattamento.attivo,
      note_operative: selectedTrattamento.note_operative || '',
      controindicazioni: selectedTrattamento.controindicazioni || '',
      attrezzature_richieste: selectedTrattamento.attrezzature_richieste || '',
    });
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrattamento) return;
    if (!editFormData.nome.trim() || !editFormData.categoria_id) { showToast('Nome e categoria sono obbligatori', 'error'); return; }
    try {
      const updated = await trattamentiService.updateTrattamento(selectedTrattamento.id, {
        categoria_id: editFormData.categoria_id,
        nome: editFormData.nome,
        descrizione: editFormData.descrizione || undefined,
        durata_minuti: editFormData.durata_minuti,
        prezzo_listino: editFormData.prezzo_listino,
        attivo: editFormData.attivo,
        note_operative: editFormData.note_operative || undefined,
        controindicazioni: editFormData.controindicazioni || undefined,
        attrezzature_richieste: editFormData.attrezzature_richieste || undefined,
      });
      showToast('Trattamento aggiornato con successo', 'success');
      setSelectedTrattamento(updated);
      setIsEditing(false);
      loadData();
    } catch { showToast('Errore nel salvataggio', 'error'); }
  };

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

  // Nuovo trattamento: pagina intera con il riepilogo dal vivo (dal mockup)
  if (isModalOpen) {
    const f = createFormData;
    const set = (patch: Partial<CreateTrattamentoInput>) => setCreateFormData({ ...f, ...patch });
    const categoria = categorie.find((c) => c.id === f.categoria_id)?.nome;
    const allOra = f.durata_minuti > 0 && (f.prezzo_listino || 0) > 0 ? ((f.prezzo_listino || 0) / f.durata_minuti) * 60 : 0;
    return (
      <PaginaModulo
        indietro={{ testo: 'Trattamenti', onClick: () => setIsModalOpen(false) }}
        titolo="Nuovo trattamento"
        sotto="Entra nel listino e si può prenotare subito."
        onSubmit={handleCreate}
        riepilogo={
          <>
            <p className="text-[17px] font-semibold truncate">{f.nome.trim() || 'Nome del trattamento'}</p>
            <p className="text-sm -mt-2" style={{ color: 'var(--color-text-muted)' }}>{categoria || 'Senza categoria'}</p>
            <div className="flex flex-col gap-2 pt-1">
              <RigaRiepilogo label="Durata">{f.durata_minuti || 0} min</RigaRiepilogo>
              <RigaRiepilogo label="Prezzo" forte>{(f.prezzo_listino || 0).toFixed(2)} €</RigaRiepilogo>
              {allOra > 0 && <RigaRiepilogo label="Rende all'ora">{allOra.toFixed(0)} €</RigaRiepilogo>}
            </div>
            {f.controindicazioni?.trim() && (
              <p className="text-[13px]" style={{ color: 'var(--color-text-secondary)' }}>Le controindicazioni compaiono quando lo prenoti.</p>
            )}
          </>
        }
        azioni={
          <>
            <Button type="submit" size="lg" className="w-full">Aggiungi al listino</Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => setIsModalOpen(false)}>Annulla</Button>
          </>
        }
      >
        <SezioneModulo titolo="Il trattamento">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="Nome" value={f.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Pulizia viso profonda" autoFocus required />
            <Select label="Categoria" value={f.categoria_id} onChange={(e) => set({ categoria_id: e.target.value })} required>
              <option value="">Scegli…</option>
              {categorie.map((cat) => <option key={cat.id} value={cat.id}>{cat.nome}</option>)}
            </Select>
          </div>
          <Textarea label="Descrizione" rows={2} value={f.descrizione || ''} onChange={(e) => set({ descrizione: e.target.value })} />
        </SezioneModulo>
        <SezioneModulo titolo="Durata e prezzo">
          <div className="grid grid-cols-2 gap-3">
            <Input type="number" label="Durata in minuti" min="1" value={f.durata_minuti} onChange={(e) => set({ durata_minuti: parseInt(e.target.value) || 0 })} required />
            <Input type="number" label="Prezzo in euro" min="0" step="0.01" value={f.prezzo_listino || 0} onChange={(e) => set({ prezzo_listino: parseFloat(e.target.value) || 0 })} />
          </div>
        </SezioneModulo>
        <SezioneModulo titolo="Per chi lo esegue" aiuto="Facoltativo: note, controindicazioni e attrezzature.">
          <Textarea label="Note operative" rows={2} value={f.note_operative || ''} onChange={(e) => set({ note_operative: e.target.value })} />
          <Textarea label="Controindicazioni" rows={2} value={f.controindicazioni || ''} onChange={(e) => set({ controindicazioni: e.target.value })} />
          <Textarea label="Attrezzature" rows={2} value={f.attrezzature_richieste || ''} onChange={(e) => set({ attrezzature_richieste: e.target.value })} />
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" className="w-4 h-4" checked={f.attivo ?? true} onChange={(e) => set({ attivo: e.target.checked })} />
            Prenotabile da subito
          </label>
        </SezioneModulo>
      </PaginaModulo>
    );
  }

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="surface overflow-hidden flex flex-1 min-h-0">
        {/* ═══════════════ LEFT: TREATMENT LIST ═══════════════ */}
        <div className={`flex flex-col min-w-0 master-panel w-[320px] shrink-0`}>
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2.5">
            <div className="flex items-center gap-3 min-w-0">
              {onGoBack && (
                <button onClick={onGoBack} className="glass back-capsule" title="Torna all'appuntamento">
                  <ArrowLeft size={14} /><span>Appuntamento</span>
                </button>
              )}
              <div className="min-w-0">
                <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{trattamenti.length} trattament{trattamenti.length === 1 ? 'o' : 'i'}</p>
              </div>
            </div>
            <Button onClick={openCreateModal} variant="primary" size="sm" className="shrink-0 whitespace-nowrap">
              <Plus size={15} aria-hidden />Nuovo
            </Button>
          </div>

          {/* Search */}
          <div className="px-4 pb-2.5">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2" size={14} aria-hidden style={{ color: 'var(--color-text-muted)' }} />
              <input
                ref={searchRef}
                type="text"
                placeholder="Cerca"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full h-8 pl-8 pr-7 rounded-[9px] text-sm"
                style={{ background: 'var(--fill-2)', border: 'none', color: 'var(--color-text-primary)', outline: 'none' }}
              />
              {searchTerm && (
                <button onClick={() => { setSearchTerm(''); searchRef.current?.focus(); }} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md" style={{ color: 'var(--color-text-muted)' }}>
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="px-4 pb-2.5">
            <button onClick={() => setIsCategorieModalOpen(true)} className="btn btn-ghost btn-sm -ml-2">
              <FolderOpen size={13} aria-hidden /> Gestisci le categorie
            </button>
          </div>

          {/* Treatment List */}
          <div className="flex-1 overflow-y-auto px-3">
            {loading && trattamenti.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5, 6].map(i => (
                  <div key={i} className="flex gap-3 items-center p-3 rounded-xl">
                    <div className="w-3 h-3 rounded-full shimmer shrink-0" />
                    <div className="flex-1 space-y-2"><div className="h-4 w-32 rounded shimmer" /><div className="h-3 w-20 rounded shimmer" /></div>
                    <div className="h-4 w-16 rounded shimmer" />
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-3" style={{ background: 'color-mix(in srgb, var(--color-primary) 8%, transparent)' }}>
                  <Sparkles size={24} style={{ color: 'var(--color-text-muted)' }} />
                </div>
                <p className="text-sm font-medium" style={{ color: 'var(--color-text-primary)' }}>Nessun trattamento trovato</p>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                  {searchTerm ? 'Prova a modificare la ricerca' : 'Inizia creando il primo trattamento'}
                </p>
              </div>
            ) : (
              /* Lista raggruppata per categoria */
              <div className="space-y-4 pb-4">
                {groupedFiltered.map(group => {
                  const catId = group.categoria?.id || '_none';
                  const catName = group.categoria?.nome || 'Senza categoria';
                  return (
                    <div key={catId}>
                      {/* Intestazione di sezione, come le lettere in Contatti */}
                      <p className="sticky top-0 z-[1] flex items-center px-3 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)', background: 'var(--card-bg)' }}>
                        <span className="flex-1">{catName}</span>
                        <span className="tabular">{group.trattamenti.length}</span>
                      </p>

                      {/* Treatments in category */}
                      {(
                        <div className="mt-0.5 space-y-0.5">
                          {group.trattamenti.map(t => {
                            const isSelected = selectedTrattamento?.id === t.id;
                            return (
                              <button
                                key={t.id}
                                onClick={() => selectTrattamento(t)}
                                className={`w-full flex items-center gap-3 p-2.5 px-3 rounded-xl text-left group list-card ${isSelected ? 'list-card-selected' : ''}`}
                                style={{ opacity: t.attivo ? 1 : 0.5 }}
                              >
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-sm truncate" style={{ color: 'var(--color-text-primary)' }}>{t.nome}</p>
                                  <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{t.durata_minuti} min{t.prezzo_listino ? ` · \u20AC${t.prezzo_listino.toFixed(2)}` : ''}</span>
                                </div>
                                {!t.attivo && <span className="text-xs px-1.5 py-0.5 rounded font-medium" style={{ background: 'color-mix(in srgb, var(--color-text-muted) 15%, transparent)', color: 'var(--color-text-muted)' }}>Inattivo</span>}
                                <ChevronRight size={13} className="opacity-0 group-hover:opacity-50 transition-opacity shrink-0" style={{ color: 'var(--color-text-muted)' }} />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {/* Footer count */}
            {filtered.length > 0 && (
              <div className="px-3 py-2 text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>
                {filtered.length} trattament{filtered.length === 1 ? 'o' : 'i'} — {filtered.filter(t => t.attivo).length} attiv{filtered.filter(t => t.attivo).length === 1 ? 'o' : 'i'}
              </div>
            )}
          </div>
        </div>

        {!selectedTrattamento && <EmptyDetail icon={Scissors} title="Scegli un trattamento" text="Qui compaiono durata, prezzo, note operative e controindicazioni." />}

        {/* ═══════════════ RIGHT: DETAIL PANEL ═══════════════ */}
        {selectedTrattamento && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col border-l overflow-hidden" style={{ borderColor: 'var(--glass-border)', background: 'var(--card-bg)' }}>
            <TrattamentoDetailPanel
              trattamento={selectedTrattamento}
              categorie={categorie}
              isEditing={isEditing}
              formData={editFormData}
              setFormData={setEditFormData}
              onStartEdit={startEdit}
              onSave={handleEditSave}
              onCancelEdit={cancelEdit}
              onClose={() => { setSelectedTrattamento(null); setIsEditing(false); }}
              onDelete={() => handleDelete(selectedTrattamento.id)}
              onToggleAttivo={() => handleToggleAttivo(selectedTrattamento.id)}
              showOverflow={showOverflow}
              setShowOverflow={setShowOverflow}
            />
          </div>
        )}

      </div>


      <CategorieTrattamentiModal isOpen={isCategorieModalOpen} onClose={() => setIsCategorieModalOpen(false)} onSave={loadData} />
      <ConfirmDialog isOpen={confirmState.isOpen} title={confirmState.title} message={confirmState.message} confirmText={confirmState.confirmText} cancelText={confirmState.cancelText} variant={confirmState.variant} onConfirm={confirmState.onConfirm} onCancel={handleCancel} />
    </>
  );
};

// ═══════════════════════════════════════════════════
// DETAIL PANEL COMPONENT
// ═══════════════════════════════════════════════════

const TrattamentoDetailPanel: React.FC<{
  trattamento: Trattamento;
  categorie: CategoriaTrattamento[];
  isEditing: boolean;
  formData: CreateTrattamentoInput;
  setFormData: (d: CreateTrattamentoInput) => void;
  onStartEdit: () => void;
  onSave: (e: React.FormEvent) => void;
  onCancelEdit: () => void;
  onClose: () => void;
  onDelete: () => void;
  onToggleAttivo: () => void;
  showOverflow: boolean;
  setShowOverflow: (v: boolean) => void;
}> = ({ trattamento, categorie, isEditing, formData, setFormData, onStartEdit, onSave, onCancelEdit, onClose, onDelete, onToggleAttivo, showOverflow, setShowOverflow }) => {
  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Panel Header */}
      <div className="p-5 pb-3">
        <div className="flex items-start justify-between mb-4">
          <button onClick={onClose} className="p-1.5 rounded-lg transition-colors" style={{ color: 'var(--color-text-muted)' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
            <X size={18} />
          </button>
          <div className="flex items-center gap-1">
            {!isEditing && (
              <button onClick={onStartEdit} className="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors" style={{ color: 'var(--color-primary)', background: 'color-mix(in srgb, var(--color-primary) 8%, transparent)' }}>
                <Edit2 size={13} className="inline mr-1" />Modifica
              </button>
            )}
            <div className="relative">
              <button onClick={(e) => { e.stopPropagation(); setShowOverflow(!showOverflow); }} className="p-1.5 rounded-lg transition-colors" style={{ color: 'var(--color-text-muted)' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                <MoreHorizontal size={18} />
              </button>
              {showOverflow && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowOverflow(false)} />
                  <div className="absolute right-0 top-full mt-1 w-48 rounded-xl shadow-lg py-1 z-50" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
                    <button onClick={() => { setShowOverflow(false); onToggleAttivo(); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors" style={{ color: trattamento.attivo ? '#f59e0b' : '#10b981' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                      {trattamento.attivo ? <><EyeOff size={14} />Disattiva</> : <><Eye size={14} />Riattiva</>}
                    </button>
                    <button onClick={() => { setShowOverflow(false); onDelete(); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors" style={{ color: '#ef4444' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                      <Trash2 size={14} />Elimina
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Treatment Name + Badges */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'color-mix(in srgb, var(--color-primary) 12%, transparent)' }}>
            <Scissors size={20} style={{ color: 'var(--color-primary)' }} />
          </div>
          <div className="min-w-0">
          <h2 className="text-xl font-bold truncate" style={{ color: 'var(--color-text-primary)' }}>
            {trattamento.nome}
          </h2>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold" style={{ background: 'var(--glass-border)', color: 'var(--color-text-secondary)' }}>
              {trattamento.categoria_nome || 'N/A'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full" style={{
              background: trattamento.attivo ? 'rgba(16, 185, 129, 0.12)' : 'rgba(156, 163, 175, 0.15)',
              color: trattamento.attivo ? '#10b981' : '#9ca3af',
            }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: trattamento.attivo ? '#10b981' : '#9ca3af' }} />
              {trattamento.attivo ? 'Attivo' : 'Inattivo'}
            </span>
          </div>
          </div>
        </div>

        {/* Quick Info Pills */}
        <div className="flex items-center gap-2 mt-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: 'var(--glass-border)', color: 'var(--color-text-secondary)' }}>
            <Clock size={13} style={{ color: 'var(--color-text-muted)' }} />
            {trattamento.durata_minuti} min
          </span>
          {trattamento.prezzo_listino != null && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: 'var(--glass-border)', color: 'var(--color-text-secondary)' }}>
              <Euro size={13} style={{ color: 'var(--color-text-muted)' }} />
              {'\u20AC'}{trattamento.prezzo_listino.toFixed(2)}
            </span>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5" style={{ borderTop: '1px solid var(--glass-border)' }}>
        <div>
          <AnagraficaTrattamentoTab
            trattamento={trattamento}
            categorie={categorie}
            isEditing={isEditing}
            formData={formData}
            setFormData={setFormData}
            onSave={onSave}
            onCancel={onCancelEdit}
          />
        </div>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════
// TAB: ANAGRAFICA TRATTAMENTO (view + inline edit)
// ═══════════════════════════════════════════════════

const AnagraficaTrattamentoTab: React.FC<{
  trattamento: Trattamento;
  categorie: CategoriaTrattamento[];
  isEditing: boolean;
  formData: CreateTrattamentoInput;
  setFormData: (d: CreateTrattamentoInput) => void;
  onSave: (e: React.FormEvent) => void;
  onCancel: () => void;
}> = ({ trattamento, categorie, isEditing, formData, setFormData, onSave, onCancel }) => {
  if (!isEditing) {
    // View mode
    const catNome = categorie.find(c => c.id === trattamento.categoria_id)?.nome || trattamento.categoria_nome || 'N/A';

    const Field = ({ label, value }: { label: string; value: string | number | null | undefined }) => (
      <div>
        <label className="text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>{label}</label>
        <p className="text-sm mt-0.5 whitespace-pre-wrap" style={{ color: value ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{value || '—'}</p>
      </div>
    );
    const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
      <div className="mt-6 mb-3">
        <h4 className="text-xs font-semibold mb-3" style={{ color: 'var(--color-text-muted)' }}>{title}</h4>
        {children}
      </div>
    );

    return (
      <div className="space-y-4">
        {/* Info Base */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nome" value={trattamento.nome} />
          <Field label="Categoria" value={catNome} />
          <Field label="Durata" value={`${trattamento.durata_minuti} minuti`} />
          <Field label="Prezzo" value={trattamento.prezzo_listino != null ? `€ ${trattamento.prezzo_listino.toFixed(2)}` : null} />
        </div>
        <Field label="Descrizione" value={trattamento.descrizione} />

        <Section title="Dettagli Operativi">
          <div className="space-y-4">
            <Field label="Note Operative" value={trattamento.note_operative} />
            <Field label="Controindicazioni" value={trattamento.controindicazioni} />
            <Field label="Attrezzature Richieste" value={trattamento.attrezzature_richieste} />
          </div>
        </Section>

        {/* Meta */}
        <div className="pt-4 flex items-center gap-4 text-xs" style={{ borderTop: '1px solid var(--glass-border)', color: 'var(--color-text-muted)' }}>
          <span>Creato {new Date(trattamento.created_at).toLocaleDateString('it-IT')}</span>
          <span>Aggiornato {new Date(trattamento.updated_at).toLocaleDateString('it-IT')}</span>
        </div>
      </div>
    );
  }

  // Edit mode
  return (
    <form onSubmit={onSave} className="space-y-3">
      <Select label="Categoria *" value={formData.categoria_id} onChange={e => setFormData({ ...formData, categoria_id: e.target.value })} required>
        <option value="">Seleziona categoria</option>
        {categorie.map(cat => <option key={cat.id} value={cat.id}>{cat.nome}</option>)}
      </Select>
      <Input label="Nome Trattamento *" value={formData.nome} onChange={e => setFormData({ ...formData, nome: e.target.value })} required />
      <Textarea label="Descrizione" value={formData.descrizione || ''} onChange={e => setFormData({ ...formData, descrizione: e.target.value })} rows={3} placeholder="Descrizione del trattamento..." />
      <div className="grid grid-cols-2 gap-3">
        <Input type="number" label="Durata (minuti) *" value={formData.durata_minuti} onChange={e => setFormData({ ...formData, durata_minuti: parseInt(e.target.value) || 0 })} min="1" required />
        <Input type="number" label={`Prezzo (\u20AC)`} value={formData.prezzo_listino || 0} onChange={e => setFormData({ ...formData, prezzo_listino: parseFloat(e.target.value) || 0 })} step="0.01" min="0" />
      </div>
      <Textarea label="Note Operative" value={formData.note_operative || ''} onChange={e => setFormData({ ...formData, note_operative: e.target.value })} rows={2} placeholder="Note per gli operatori..." />
      <Textarea label="Controindicazioni" value={formData.controindicazioni || ''} onChange={e => setFormData({ ...formData, controindicazioni: e.target.value })} rows={2} placeholder="Eventuali controindicazioni..." />
      <Textarea label="Attrezzature Richieste" value={formData.attrezzature_richieste || ''} onChange={e => setFormData({ ...formData, attrezzature_richieste: e.target.value })} rows={2} placeholder="Attrezzature necessarie..." />
      <label className="flex items-center gap-2 p-2 rounded-lg cursor-pointer" style={{ border: '1px solid var(--glass-border)', background: formData.attivo ? 'rgba(16, 185, 129, 0.08)' : 'transparent' }}>
        <input type="checkbox" checked={formData.attivo} onChange={e => setFormData({ ...formData, attivo: e.target.checked })} className="rounded" />
        <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Trattamento attivo</span>
      </label>

      <div className="flex gap-2 pt-3" style={{ borderTop: '1px solid var(--glass-border)' }}>
        <Button type="button" variant="secondary" onClick={onCancel} size="sm">Annulla</Button>
        <Button type="submit" variant="primary" size="sm">Salva Modifiche</Button>
      </div>
    </form>
  );
};
