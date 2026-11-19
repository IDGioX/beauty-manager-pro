import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ArrowLeft, X, ChevronRight, MoreHorizontal, Phone, Mail, Edit2, Trash2, UserX, UserCheck, Plus, Search, Users } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PaginaModulo, SezioneModulo } from '../components/ui/PaginaModulo';
import { Textarea } from '../components/ui/Textarea';
import { Toast } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useConfirm } from '../hooks/useConfirm';
import type { Operatrice } from '../types/agenda';
import { operatriciService, CreateOperatriceInput, UpdateOperatriceInput } from '../services/operatrici';
import { usePageAction } from '../utils/pageAction';
import { EmptyDetail } from '../components/ui/EmptyDetail';

const SPEC_COLORS = [
  { bg: 'rgba(162, 132, 94, 0.14)', text: '#8a6b45' },
  { bg: 'rgba(59, 130, 246, 0.1)', text: '#3b82f6' },
  { bg: 'rgba(16, 185, 129, 0.1)', text: '#10b981' },
  { bg: 'rgba(245, 158, 11, 0.1)', text: '#f59e0b' },
  { bg: 'rgba(236, 72, 153, 0.1)', text: '#ec4899' },
  { bg: 'rgba(6, 182, 212, 0.1)', text: '#06b6d4' },
  { bg: 'rgba(239, 68, 68, 0.1)', text: '#ef4444' },
  { bg: 'color-mix(in srgb, var(--color-primary) 10%, transparent)', text: 'var(--color-primary)' },
];
const getSpecColor = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = s.charCodeAt(i) + ((h << 5) - h);
  return SPEC_COLORS[Math.abs(h) % SPEC_COLORS.length];
};
const parseSpecs = (raw: string | null | undefined): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(s => String(s).trim()).filter(Boolean);
  } catch {}
  return raw.split(',').map(s => s.trim()).filter(Boolean);
};
// Converte qualsiasi formato (JSON array o stringa) in stringa leggibile per il form
const specsToFormString = (raw: string | null | undefined): string => {
  return parseSpecs(raw).join(', ');
};
const SpecBadge: React.FC<{ spec: string; size?: 'sm' | 'md' }> = ({ spec, size = 'sm' }) => {
  const c = getSpecColor(spec);
  return (
    <span
      className={`inline-flex items-center font-medium ${size === 'sm' ? 'px-1.5 py-0.5 rounded text-xs' : 'px-2 py-0.5 rounded-md text-xs'}`}
      style={{ background: c.bg, color: c.text }}
    >
      {spec}
    </span>
  );
};

interface ToastState { message: string; type: 'success' | 'error'; }

// Colori tra cui scegliere quello dell'operatrice in agenda (il viola è un'opzione, non un default)
const defaultColors = ['#EC4899', '#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#06B6D4', '#F97316']; // unslop-ignore

type Segment = 'attivi' | 'inattivi';

interface OperatriciProps { onGoBack?: () => void; }

export const Operatrici: React.FC<OperatriciProps> = ({ onGoBack }) => {
  const [allOperatrici, setAllOperatrici] = useState<Operatrice[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [segment, setSegment] = useState<Segment>('attivi');
  const [isModalOpen, setIsModalOpen] = useState(false);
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

  // Form data for both create modal and edit panel
  const [formData, setFormData] = useState<CreateOperatriceInput & { note?: string }>({
    codice: '', nome: '', cognome: '', telefono: '', email: '', colore_agenda: defaultColors[0], specializzazioni: '', note: '',
  });

  const { confirm: showConfirm, confirmState, handleCancel } = useConfirm();
  const searchRef = useRef<HTMLInputElement>(null);

  const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

  // Generate unique codice for new operators
  const generateCodice = useCallback(async (): Promise<string> => {
    try {
      const existingCodes = new Set(allOperatrici.map(op => op.codice));
      let num = allOperatrici.length + 1;
      let code = `OP${String(num).padStart(3, '0')}`;
      while (existingCodes.has(code)) {
        num++;
        code = `OP${String(num).padStart(3, '0')}`;
      }
      return code;
    } catch { return `OP${Date.now().toString().slice(-6)}`; }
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

  // Create (modal only)
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nome.trim() || !formData.cognome.trim()) { showToast('Nome e cognome sono obbligatori', 'error'); return; }
    setLoading(true);
    try {
      const autoCodice = await generateCodice();
      await operatriciService.createOperatrice({
        codice: autoCodice, nome: formData.nome, cognome: formData.cognome,
        telefono: formData.telefono || undefined, email: formData.email || undefined,
        colore_agenda: formData.colore_agenda, specializzazioni: formData.specializzazioni || undefined,
      });
      showToast('Operatore creato con successo!', 'success');
      setIsModalOpen(false);
      resetForm();
      loadOperatrici();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Errore durante il salvataggio';
      showToast(msg, 'error');
    } finally { setLoading(false); }
  };

  // Update (panel inline edit)
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOperatrice) return;
    if (!formData.nome.trim() || !formData.cognome.trim()) { showToast('Nome e cognome sono obbligatori', 'error'); return; }
    setLoading(true);
    try {
      const updated = await operatriciService.updateOperatrice(selectedOperatrice.id, {
        codice: selectedOperatrice.codice,
        nome: formData.nome,
        cognome: formData.cognome,
        telefono: formData.telefono || undefined,
        email: formData.email || undefined,
        colore_agenda: formData.colore_agenda,
        specializzazioni: formData.specializzazioni || undefined,
        note: formData.note || undefined,
      } as UpdateOperatriceInput);
      showToast('Operatore modificato con successo!', 'success');
      setSelectedOperatrice(updated);
      setIsEditing(false);
      loadOperatrici();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Errore durante il salvataggio';
      showToast(msg, 'error');
    } finally { setLoading(false); }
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

  const startEditInPanel = () => {
    if (!selectedOperatrice) return;
    setFormData({
      codice: selectedOperatrice.codice,
      nome: selectedOperatrice.nome,
      cognome: selectedOperatrice.cognome,
      telefono: selectedOperatrice.telefono || '',
      email: selectedOperatrice.email || '',
      colore_agenda: selectedOperatrice.colore_agenda,
      specializzazioni: specsToFormString(selectedOperatrice.specializzazioni),
      note: selectedOperatrice.note || '',
    });
    setIsEditing(true);
  };

  const openCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const resetForm = () => setFormData({
    codice: '', nome: '', cognome: '', telefono: '', email: '',
    colore_agenda: defaultColors[0], specializzazioni: '', note: '',
  });

  // Segment definitions
  const segments: { key: Segment; label: string; count: number }[] = [
    { key: 'attivi', label: 'Attivi', count: stats.attivi },
    { key: 'inattivi', label: 'Inattivi', count: stats.inattivi },
  ];

  // Nuovo operatore: pagina intera con l'anteprima in agenda (dal mockup)
  if (isModalOpen) {
    const f = formData;
    const set = (patch: Partial<typeof formData>) => setFormData({ ...f, ...patch });
    const chiudi = () => { setIsModalOpen(false); resetForm(); };
    const nome = `${f.nome.trim()} ${f.cognome.trim()}`.trim();
    return (
      <PaginaModulo
        indietro={{ testo: 'Operatori', onClick: chiudi }}
        titolo="Nuovo operatore"
        sotto="Compare subito come colonna in agenda."
        onSubmit={handleCreate}
        riepilogo={
          <>
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full grid place-items-center text-white text-sm font-semibold shrink-0" style={{ background: f.colore_agenda }}>
                {(f.nome.charAt(0) + f.cognome.charAt(0)).toUpperCase() || '?'}
              </span>
              <p className="text-[17px] font-semibold truncate">{nome || 'Nome e cognome'}</p>
            </div>
            <p className="text-[13px] pt-1" style={{ color: 'var(--color-text-muted)' }}>Così appare un suo appuntamento in agenda</p>
            <div
              className="rounded-md px-2.5 py-1.5"
              style={{ background: `color-mix(in srgb, ${f.colore_agenda} 20%, var(--card-bg))`, boxShadow: `inset 3px 0 0 ${f.colore_agenda}`, color: `color-mix(in srgb, ${f.colore_agenda} 50%, var(--color-text-primary))` }}
            >
              <p className="text-xs tabular opacity-85">10:00 - 11:00</p>
              <p className="text-[13px] font-semibold">Anna Rossi</p>
              <p className="text-xs opacity-85">{f.specializzazioni?.split(',')[0]?.trim() || 'Pulizia viso'}</p>
            </div>
          </>
        }
        azioni={
          <>
            <Button type="submit" size="lg" loading={loading} className="w-full">Aggiungi l'operatore</Button>
            <Button type="button" variant="ghost" className="w-full" onClick={chiudi}>Annulla</Button>
          </>
        }
      >
        <SezioneModulo titolo="Chi è">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Nome" value={f.nome} onChange={(e) => set({ nome: e.target.value })} autoFocus required />
            <Input label="Cognome" value={f.cognome} onChange={(e) => set({ cognome: e.target.value })} required />
          </div>
        </SezioneModulo>
        <SezioneModulo titolo="Colore in agenda" aiuto="Distingue i suoi appuntamenti a colpo d'occhio.">
          <div role="radiogroup" aria-label="Colore in agenda" className="flex gap-2.5 flex-wrap">
            {defaultColors.map((color) => (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={f.colore_agenda === color}
                aria-label={color}
                onClick={() => set({ colore_agenda: color })}
                className="w-9 h-9 rounded-full"
                style={{ background: color, boxShadow: f.colore_agenda === color ? `0 0 0 2px var(--card-bg), 0 0 0 4px ${color}` : 'none' }}
              />
            ))}
          </div>
        </SezioneModulo>
        <SezioneModulo titolo="Contatti e specializzazioni">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Telefono" type="tel" value={f.telefono ?? ''} onChange={(e) => set({ telefono: e.target.value })} />
            <Input label="Email" type="email" value={f.email ?? ''} onChange={(e) => set({ email: e.target.value })} />
          </div>
          <Input label="Specializzazioni" value={f.specializzazioni ?? ''} onChange={(e) => set({ specializzazioni: e.target.value })} placeholder="Massaggi, viso, epilazione" helperText="Separate da una virgola" />
          <Textarea label="Note" rows={2} value={f.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
        </SezioneModulo>
      </PaginaModulo>
    );
  }

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="surface overflow-hidden flex flex-1 min-h-0">
        {/* ═══════════════ LEFT: OPERATOR LIST ═══════════════ */}
        <div className={`flex flex-col min-w-0 master-panel w-[320px] shrink-0`}>
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {onGoBack && (
                <button onClick={onGoBack} className="glass back-capsule" title="Torna all'appuntamento">
                  <ArrowLeft size={14} /><span>Appuntamento</span>
                </button>
              )}
              
            </div>
            <Button onClick={openCreateModal} variant="primary" size="sm" className="shrink-0 whitespace-nowrap">
              <Plus size={15} aria-hidden />Nuovo
            </Button>
          </div>

          {/* Search + Segments inline */}
          <div className="px-4 pb-2 flex flex-col gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2" size={14} aria-hidden style={{ color: 'var(--color-text-muted)' }} />
              <input
                ref={searchRef}
                type="text"
                placeholder="Cerca"
                value={searchTerm}
                onChange={e => handleSearchChange(e.target.value)}
                className="w-full h-8 pl-8 pr-7 rounded-[9px] text-sm"
                style={{ background: 'var(--fill-2)', border: 'none', color: 'var(--color-text-primary)', outline: 'none' }}
              />
              {searchTerm && (
                <button onClick={() => { setSearchTerm(''); searchRef.current?.focus(); }} className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-md" style={{ color: 'var(--color-text-muted)' }}>
                  <X size={12} />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {segments.map(seg => (
                <button
                  key={seg.key}
                  onClick={() => setSegment(seg.key)}
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-ui"
                  style={{
                    background: segment === seg.key ? 'color-mix(in srgb, var(--color-primary) 12%, transparent)' : 'transparent',
                    color: segment === seg.key ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  }}
                >
                  {seg.label} {seg.count}
                </button>
              ))}
            </div>
          </div>

          {/* Operator List */}
          <div className="flex-1 overflow-y-auto px-3">
            {loading && allOperatrici.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5, 6].map(i => (
                  <div key={i} className="flex gap-3 items-center p-3 rounded-xl">
                    <div className="w-11 h-11 rounded-full shimmer shrink-0" />
                    <div className="flex-1 space-y-2"><div className="h-4 w-32 rounded shimmer" /><div className="h-3 w-20 rounded shimmer" /></div>
                  </div>
                ))}
              </div>
            ) : filteredOperatrici.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-3" style={{ background: 'color-mix(in srgb, var(--color-primary) 8%, transparent)' }}>
                  <Users size={24} style={{ color: 'var(--color-text-muted)' }} />
                </div>
                <p className="text-sm font-medium" style={{ color: 'var(--color-text-primary)' }}>Nessun operatore trovato</p>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                  {searchTerm ? 'Prova con altri termini di ricerca' : 'Inizia aggiungendo il primo operatore'}
                </p>
              </div>
            ) : (
              <div className="space-y-0.5 pb-4">
                {filteredOperatrici.map(op => {
                  const isSelected = selectedOperatrice?.id === op.id;
                  const specs = parseSpecs(op.specializzazioni);

                  return (
                    <button
                      key={op.id}
                      onClick={() => { setSelectedOperatrice(op); setIsEditing(false); }}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl text-left group list-card ${isSelected ? 'list-card-selected' : ''}`}
                      style={{ opacity: op.attiva ? 1 : 0.5 }}
                    >
                      {/* Avatar */}
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold text-white" style={{ background: op.colore_agenda }}>
                          {op.nome.charAt(0)}{op.cognome.charAt(0)}
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate" style={{ color: 'var(--color-text-primary)' }}>
                          {op.cognome} {op.nome}
                        </p>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          {specs.length > 0 ? (
                            <>
                              {specs.slice(0, 3).map((s, i) => <SpecBadge key={i} spec={s} size="sm" />)}
                              {specs.length > 3 && (
                                <span className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>+{specs.length - 3}</span>
                              )}
                            </>
                          ) : op.telefono ? (
                            <span className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>{op.telefono}</span>
                          ) : null}
                        </div>
                      </div>

                      {/* Chevron */}
                      <div className="flex items-center shrink-0">
                        <ChevronRight size={14} className="opacity-0 group-hover:opacity-50 transition-opacity" style={{ color: 'var(--color-text-muted)' }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {/* Footer count */}
            {filteredOperatrici.length > 0 && (
              <div className="px-3 py-2 text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>
                {filteredOperatrici.length} operator{filteredOperatrici.length === 1 ? 'e' : 'i'}
              </div>
            )}
          </div>
        </div>

        {!selectedOperatrice && <EmptyDetail icon={Users} title="Scegli un operatore" text="Qui compaiono contatti, colore in agenda e specializzazioni." />}

        {/* ═══════════════ RIGHT: DETAIL PANEL ═══════════════ */}
        {selectedOperatrice && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col border-l overflow-hidden" style={{ borderColor: 'var(--glass-border)', background: 'var(--card-bg)' }}>
            <OperatriceDetailPanel
              operatrice={selectedOperatrice}
              isEditing={isEditing}
              formData={formData}
              setFormData={setFormData}
              onStartEdit={startEditInPanel}
              onSave={handleUpdate}
              onCancelEdit={() => setIsEditing(false)}
              onClose={() => { setSelectedOperatrice(null); setIsEditing(false); }}
              onDeactivate={() => handleDeactivate(selectedOperatrice.id)}
              onReactivate={() => handleReactivate(selectedOperatrice.id)}
              onDelete={() => handleDelete(selectedOperatrice.id)}
              loading={loading}
            />
          </div>
        )}

      </div>


      <ConfirmDialog isOpen={confirmState.isOpen} title={confirmState.title} message={confirmState.message} confirmText={confirmState.confirmText} cancelText={confirmState.cancelText} variant={confirmState.variant} onConfirm={confirmState.onConfirm} onCancel={handleCancel} />
    </>
  );
};

// ═══════════════════════════════════════════════════
// DETAIL PANEL COMPONENT
// ═══════════════════════════════════════════════════

interface DetailPanelProps {
  operatrice: Operatrice;
  isEditing: boolean;
  formData: CreateOperatriceInput & { note?: string };
  setFormData: (data: CreateOperatriceInput & { note?: string }) => void;
  onStartEdit: () => void;
  onSave: (e: React.FormEvent) => void;
  onCancelEdit: () => void;
  onClose: () => void;
  onDeactivate: () => void;
  onReactivate: () => void;
  onDelete: () => void;
  loading: boolean;
}

const OperatriceDetailPanel: React.FC<DetailPanelProps> = ({
  operatrice, isEditing, formData, setFormData,
  onStartEdit, onSave, onCancelEdit, onClose, onDeactivate, onReactivate, onDelete, loading,
}) => {
  const [showActions, setShowActions] = useState(false);
  const specs = parseSpecs(operatrice.specializzazioni);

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
              <button onClick={(e) => { e.stopPropagation(); setShowActions(!showActions); }} className="p-1.5 rounded-lg transition-colors" style={{ color: 'var(--color-text-muted)' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                <MoreHorizontal size={18} />
              </button>
              {showActions && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowActions(false)} />
                  <div className="absolute right-0 top-full mt-1 w-48 rounded-xl shadow-lg py-1 z-50" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
                    {operatrice.attiva ? (
                      <button onClick={() => { setShowActions(false); onDeactivate(); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors" style={{ color: '#f59e0b' }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                        <UserX size={14} />Disattiva
                      </button>
                    ) : (
                      <>
                        <button onClick={() => { setShowActions(false); onReactivate(); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors" style={{ color: '#10b981' }}
                          onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                          <UserCheck size={14} />Riattiva
                        </button>
                        <button onClick={() => { setShowActions(false); onDelete(); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors" style={{ color: '#ef4444' }}
                          onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                          <Trash2 size={14} />Elimina
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Avatar + Name Block */}
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-bold text-white" style={{ background: operatrice.colore_agenda }}>
              {operatrice.nome.charAt(0)}{operatrice.cognome.charAt(0)}
            </div>
            {!operatrice.attiva && (
              <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center" style={{ background: '#9ca3af', border: '2px solid var(--card-bg, white)' }}>
                <UserX size={10} style={{ color: 'white' }} />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-bold truncate" style={{ color: 'var(--color-text-primary)' }}>
              {operatrice.nome} {operatrice.cognome}
            </h2>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold font-mono" style={{ background: 'var(--glass-border)', color: 'var(--color-text-muted)' }}>
                {operatrice.codice}
              </span>
              {specs.map((s, i) => <SpecBadge key={i} spec={s} size="md" />)}
            </div>
          </div>
        </div>

        {/* Quick Actions Row */}
        <div className="flex items-center gap-2 mt-4">
          {operatrice.telefono && (
            <a href={`tel:${operatrice.telefono}`} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors" style={{ background: 'var(--glass-border)', color: 'var(--color-text-secondary)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-primary) 12%, transparent)'; e.currentTarget.style.color = 'var(--color-primary)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--glass-border)'; e.currentTarget.style.color = 'var(--color-text-secondary)'; }}>
              <Phone size={13} />Chiama
            </a>
          )}
          {operatrice.email && (
            <a href={`mailto:${operatrice.email}`} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6' }}>
              <Mail size={13} />Email
            </a>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5" style={{ borderTop: '1px solid var(--glass-border)' }}>
        <div>
          <AnagraficaTab
            operatrice={operatrice}
            isEditing={isEditing}
            formData={formData}
            setFormData={setFormData}
            onSave={onSave}
            onCancel={onCancelEdit}
            loading={loading}
          />
        </div>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════
// TAB: ANAGRAFICA (view + inline edit)
// ═══════════════════════════════════════════════════

const AnagraficaTab: React.FC<{
  operatrice: Operatrice;
  isEditing: boolean;
  formData: CreateOperatriceInput & { note?: string };
  setFormData: (data: CreateOperatriceInput & { note?: string }) => void;
  onSave: (e: React.FormEvent) => void;
  onCancel: () => void;
  loading: boolean;
}> = ({ operatrice, isEditing, formData, setFormData, onSave, onCancel, loading }) => {
  const specs = parseSpecs(operatrice.specializzazioni);

  if (!isEditing) {
    // View mode
    const Field = ({ label, value }: { label: string; value: string | number | null | undefined }) => (
      <div>
        <label className="text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>{label}</label>
        <p className="text-sm mt-0.5" style={{ color: value ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{value || '—'}</p>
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
        {/* Anagrafica */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nome" value={operatrice.nome} />
          <Field label="Cognome" value={operatrice.cognome} />
          <Field label="Codice" value={operatrice.codice} />
        </div>

        <Section title="Contatti">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Telefono" value={operatrice.telefono} />
            <Field label="Email" value={operatrice.email} />
          </div>
        </Section>

        <Section title="Professionale">
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>Specializzazioni</label>
              {specs.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {specs.map((s, i) => <SpecBadge key={i} spec={s} size="md" />)}
                </div>
              ) : (
                <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-muted)' }}>—</p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>Colore Agenda</label>
              <div className="flex items-center gap-2 mt-1.5">
                <div className="w-6 h-6 rounded-lg" style={{ background: operatrice.colore_agenda, border: '1px solid rgba(0,0,0,0.1)' }} />
              </div>
            </div>
            <Field label="Note" value={operatrice.note} />
          </div>
        </Section>

        {/* Meta */}
        <div className="pt-4 flex items-center gap-4 text-xs" style={{ borderTop: '1px solid var(--glass-border)', color: 'var(--color-text-muted)' }}>
          <span>Creato {new Date(operatrice.created_at).toLocaleDateString('it-IT')}</span>
          <span>Aggiornato {new Date(operatrice.updated_at).toLocaleDateString('it-IT')}</span>
        </div>
      </div>
    );
  }

  // Edit mode
  return (
    <form onSubmit={onSave} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Input label="Nome *" value={formData.nome} onChange={e => setFormData({ ...formData, nome: e.target.value })} required disabled={loading} />
        <Input label="Cognome *" value={formData.cognome} onChange={e => setFormData({ ...formData, cognome: e.target.value })} required disabled={loading} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Telefono" type="tel" value={formData.telefono} onChange={e => setFormData({ ...formData, telefono: e.target.value })} disabled={loading} />
        <Input label="Email" type="email" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} disabled={loading} />
      </div>
      <Input label="Specializzazioni" value={formData.specializzazioni} onChange={e => setFormData({ ...formData, specializzazioni: e.target.value })} placeholder="es: Massaggi, Trattamenti viso..." disabled={loading} />
      <Textarea label="Note" value={formData.note} onChange={e => setFormData({ ...formData, note: e.target.value })} rows={2} disabled={loading} />

      <div>
        <label className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>Colore Agenda</label>
        <div className="flex gap-2 flex-wrap mt-1.5">
          {defaultColors.map(color => (
            <button key={color} type="button" onClick={() => setFormData({ ...formData, colore_agenda: color })}
              className={`w-8 h-8 rounded-lg border-2 transition-ui ${formData.colore_agenda === color ? 'scale-110 shadow-md' : 'border-transparent'}`}
              style={{ backgroundColor: color, borderColor: formData.colore_agenda === color ? 'var(--color-text-primary)' : 'transparent' }} />
          ))}
        </div>
      </div>

      <div className="flex gap-2 pt-3" style={{ borderTop: '1px solid var(--glass-border)' }}>
        <Button type="button" variant="secondary" onClick={onCancel} size="sm">Annulla</Button>
        <Button type="submit" variant="primary" loading={loading} size="sm">Salva Modifiche</Button>
      </div>
    </form>
  );
};
