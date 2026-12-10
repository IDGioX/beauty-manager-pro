import { useState, useEffect } from 'react';
import { Package, TrendingUp, TrendingDown, History, Trash2, Eye, EyeOff, FolderOpen } from 'lucide-react';
import { Select } from '../components/ui/Select';
import { Segmented } from '../components/ui/Segmented';
import { Toast } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useConfirm } from '../hooks/useConfirm';
import { magazzinoService } from '../services/magazzino';
import { Prodotto, CategoriaProdotto, AlertCount } from '../types/magazzino';
import { SchedaProdotto, statoProdotto } from '../components/magazzino/SchedaProdotto';
import { TestataElenco, RigaElenco, ImmagineElenco, ElencoVuoto } from '../components/ui/Elenco';
import { toast as avviso } from '../stores/toastStore';
import { CategorieModal } from '../components/magazzino/CategorieModal';
import { CaricoTab } from '../components/magazzino/CaricoTab';
import { ScaricoTab } from '../components/magazzino/ScaricoTab';
import { MovimentiTab } from '../components/magazzino/MovimentiTab';
import { usePageAction } from '../utils/pageAction';
import { EmptyDetail } from '../components/ui/EmptyDetail';

type TabType = 'articoli' | 'carico' | 'scarico' | 'movimenti';
type Filtro = 'attivi' | 'sotto' | 'scadenza' | 'tutti';
interface ToastState { message: string; type: 'success' | 'error'; }
interface MagazzinoProps { onNavigateToAgenda?: (appuntamentoId: string) => void; }

const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: 'articoli', label: 'Articoli', icon: <Package size={15} /> },
  { id: 'carico', label: 'Carico', icon: <TrendingUp size={15} /> },
  { id: 'scarico', label: 'Scarichi', icon: <TrendingDown size={15} /> },
  { id: 'movimenti', label: 'Movimenti', icon: <History size={15} /> },
];

// ═══════════════ MAIN MAGAZZINO COMPONENT ═══════════════
export function Magazzino({ onNavigateToAgenda }: MagazzinoProps) {
  const [activeTab, setActiveTab] = useState<TabType>('articoli');
  const [alertCount, setAlertCount] = useState<AlertCount | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  usePageAction<TabType>('magazzinoTabChange', (tab) => tab && setActiveTab(tab));

  // Articoli state
  const [prodotti, setProdotti] = useState<Prodotto[]>([]);
  const [categorie, setCategorie] = useState<CategoriaProdotto[]>([]);
  const [loadingProdotti, setLoadingProdotti] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('');
  const [filtro, setFiltro] = useState<Filtro>('attivi');
  const showInattivi = filtro === 'tutti', filterSottoScorta = filtro === 'sotto', filterInScadenza = filtro === 'scadenza';
  const [selectedProdotto, setSelectedProdotto] = useState<Prodotto | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [creando, setCreando] = useState(false); // scheda vuota "Nuovo prodotto" nel pannello destro
  const [caricoDi, setCaricoDi] = useState<Prodotto | null>(null); // prodotto già scelto nel carico
  const [isCategorieModalOpen, setIsCategorieModalOpen] = useState(false);
  const { confirm: showConfirm, confirmState, handleCancel } = useConfirm();

  const showToast = (msg: string, type: 'success' | 'error') => setToast({ message: msg, type });

  const loadAlerts = async () => {
    try {
      const count = await magazzinoService.getAlertCount();
      setAlertCount(count);
    } catch (error) {
      console.error('Errore caricamento alert:', error);
    }
  };

  const loadProdotti = async (params?: { search?: string; cat?: string; inattivi?: boolean; sottoScorta?: boolean; inScadenza?: boolean }) => {
    try {
      setLoadingProdotti(true);
      const [p, c] = await Promise.all([
        magazzinoService.getProdotti({
          search: (params?.search ?? searchTerm) || undefined,
          categoriaId: (params?.cat ?? selectedCategoria) || undefined,
          attivoOnly: !(params?.inattivi ?? showInattivi),
          soloSottoScorta: params?.sottoScorta ?? filterSottoScorta,
          soloInScadenza: params?.inScadenza ?? filterInScadenza,
        }),
        magazzinoService.getCategorie(),
      ]);
      setProdotti(p);
      setCategorie(c);
    } catch { showToast('Errore nel caricamento dei prodotti', 'error'); }
    finally { setLoadingProdotti(false); }
  };

  useEffect(() => { loadAlerts(); }, [refreshKey]);
  useEffect(() => {
    loadProdotti({ search: searchTerm, cat: selectedCategoria, inattivi: showInattivi, sottoScorta: filterSottoScorta, inScadenza: filterInScadenza });
  }, [searchTerm, selectedCategoria, showInattivi, filterSottoScorta, filterInScadenza, refreshKey]);

  const handleRefresh = () => setRefreshKey(k => k + 1);

  const handleToggleAttivo = async (prodotto: Prodotto) => {
    try {
      if (prodotto.attivo) { await magazzinoService.deactivateProdotto(prodotto.id); showToast('Prodotto disattivato', 'success'); }
      else { await magazzinoService.reactivateProdotto(prodotto.id); showToast('Prodotto riattivato', 'success'); }
      if (selectedProdotto?.id === prodotto.id) setSelectedProdotto(null);
      handleRefresh();
    } catch { showToast('Errore durante l\'operazione', 'error'); }
  };

  const handleDelete = async (prodotto: Prodotto) => {
    if (!await showConfirm({ title: 'Elimina Prodotto', message: `Sei sicuro di voler eliminare "${prodotto.nome}"? Questa azione non può essere annullata.`, confirmText: 'Elimina', variant: 'danger' })) return;
    try {
      await magazzinoService.deleteProdotto(prodotto.id);
      showToast('Prodotto eliminato', 'success');
      if (selectedProdotto?.id === prodotto.id) setSelectedProdotto(null);
      handleRefresh();
    } catch (error: any) { showToast(error.message || 'Errore durante l\'eliminazione', 'error'); }
  };

  const totalAlerts = alertCount ? alertCount.sotto_scorta + alertCount.in_scadenza + alertCount.scaduti : 0;
  const carica = (p: Prodotto) => { setCaricoDi(p); setActiveTab('carico'); };

  // Stessa scheda per creare e modificare: dopo il salvataggio si torna a leggerla
  const handleSalvato = (p: Prodotto, nuovo: boolean) => {
    setCreando(false);
    setIsEditing(false);
    setSelectedProdotto(p);
    handleRefresh();
    if (nuovo) avviso.custom({ type: 'success', title: `${p.nome} è in magazzino`, message: 'La giacenza parte da zero.', action: { label: 'Fai un carico', onClick: () => carica(p) } });
    else avviso.success('Scheda aggiornata');
  };

  // Raggruppa per categoria, come le lettere in Contatti
  const gruppi = Array.from(prodotti.reduce((m, p) => {
    const k = p.categoria_id || '_none';
    if (!m.has(k)) m.set(k, { nome: p.categoria_nome || 'Senza categoria', prodotti: [] as Prodotto[] });
    m.get(k)!.prodotti.push(p);
    return m;
  }, new Map<string, { nome: string; prodotti: Prodotto[] }>()));

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* ═══════════════ HEADER ═══════════════ */}
      <div className="pb-6 shrink-0">

        {/* Tab bar */}
        <div role="radiogroup" className="segmented self-start">
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className="segmented-item" role="radio" aria-checked={activeTab === tab.id}>
              {tab.icon}
              {tab.label}
              {tab.id === 'articoli' && totalAlerts > 0 && (
                <span className="text-xs px-1.5 py-0.5 rounded-full font-bold" style={{ background: 'color-mix(in srgb, var(--color-warning) 15%, transparent)', color: 'var(--color-warning)' }}>{totalAlerts}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ═══════════════ TAB CONTENT ═══════════════ */}
      <div className="flex-1 min-h-0">
        {activeTab === 'articoli' && (
          <div className="surface overflow-hidden flex h-full">
            {/* ═══════════════ LEFT: PRODUCT LIST ═══════════════ */}
            <div className="flex flex-col min-w-0 master-panel w-[320px] shrink-0">
              <TestataElenco
                conteggio={`${prodotti.length} prodott${prodotti.length === 1 ? 'o' : 'i'}`}
                testoNuovo="Nuovo"
                onNuovo={() => { setCreando(true); setIsEditing(false); }}
                cerca={searchTerm}
                onCerca={setSearchTerm}
                etichettaCerca="Cerca tra gli articoli"
              >
                <Segmented
                  size="sm"
                  label="Filtra gli articoli"
                  className="w-full [&>*]:flex-1 [&>*]:justify-center"
                  value={filtro}
                  onChange={setFiltro}
                  options={[
                    { value: 'attivi', label: 'Attivi' },
                    { value: 'sotto', label: `Sotto scorta${alertCount?.sotto_scorta ? ` ${alertCount.sotto_scorta}` : ''}` },
                    { value: 'scadenza', label: `In scadenza${alertCount?.in_scadenza ? ` ${alertCount.in_scadenza}` : ''}` },
                    { value: 'tutti', label: 'Tutti', title: 'Anche i disattivati' },
                  ]}
                />
                <div className="flex items-center gap-2">
                  <Select aria-label="Categoria" value={selectedCategoria} onChange={(e) => setSelectedCategoria(e.target.value)} className="!min-h-8 !py-1 text-sm">
                    <option value="">Tutte le categorie</option>
                    {categorie.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </Select>
                  <button onClick={() => setIsCategorieModalOpen(true)} className="icon-button shrink-0" aria-label="Gestisci le categorie" title="Gestisci le categorie">
                    <FolderOpen size={16} />
                  </button>
                </div>
              </TestataElenco>

              <div className="flex-1 overflow-y-auto px-3 pb-4">
                {loadingProdotti && prodotti.length === 0 ? (
                  <div className="p-4 space-y-3">
                    {[1, 2, 3, 4, 5].map(i => (
                      <div key={i} className="flex gap-3 items-center p-2">
                        <div className="w-9 h-9 rounded-full shimmer shrink-0" />
                        <div className="flex-1 space-y-2"><div className="h-4 w-32 rounded shimmer" /><div className="h-3 w-20 rounded shimmer" /></div>
                      </div>
                    ))}
                  </div>
                ) : prodotti.length === 0 ? (
                  <ElencoVuoto
                    titolo="Nessun articolo trovato"
                    testo={searchTerm || selectedCategoria || filtro !== 'attivi' ? 'Prova a cambiare ricerca o filtro.' : 'Aggiungi il primo con Nuovo.'}
                  />
                ) : gruppi.map(([catId, gruppo]) => (
                  <div key={catId}>
                    {gruppi.length > 1 && (
                      <p className="sticky top-0 z-[1] flex items-center px-3 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)', background: 'var(--card-bg)' }}>
                        <span className="flex-1">{gruppo.nome}</span>
                        <span className="tabular">{gruppo.prodotti.length}</span>
                      </p>
                    )}
                    {gruppo.prodotti.map(p => {
                      const stato = statoProdotto(p);
                      return (
                        <RigaElenco
                          key={p.id}
                          selezionata={!creando && selectedProdotto?.id === p.id}
                          spenta={!p.attivo}
                          onClick={() => { setSelectedProdotto(p); setCreando(false); setIsEditing(false); }}
                          immagine={<ImmagineElenco icon={Package} />}
                          titolo={p.nome}
                          sotto={stato ? stato.testo : [p.marca, p.linea].filter(Boolean).join(' · ') || undefined}
                          dopo={
                            <span className="text-sm tabular shrink-0" style={{ color: stato?.urgente ? 'var(--color-danger)' : 'var(--color-text-secondary)' }}>
                              {p.giacenza} {p.unita_misura}
                            </span>
                          }
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {!selectedProdotto && !creando && <EmptyDetail icon={Package} title="Scegli un articolo" text="Qui compaiono giacenza, scorta minima, prezzi e movimenti." />}

            {/* ═══════════════ RIGHT: SCHEDA (lettura, modifica e nuovo nello stesso posto) ═══════════════ */}
            {(selectedProdotto || creando) && (
              <div className="flex-1 min-w-0 min-h-0 flex flex-col border-l overflow-hidden" style={{ borderColor: 'var(--glass-border)', background: 'var(--card-bg)' }}>
                <SchedaProdotto
                  prodotto={creando ? null : selectedProdotto}
                  categorie={categorie}
                  inModifica={creando || isEditing}
                  onModifica={() => setIsEditing(true)}
                  onAnnulla={() => { setCreando(false); setIsEditing(false); }}
                  onSalvato={handleSalvato}
                  onCarica={carica}
                  menu={selectedProdotto ? [
                    selectedProdotto.attivo
                      ? { label: 'Disattiva', icon: EyeOff, onClick: () => handleToggleAttivo(selectedProdotto) }
                      : { label: 'Riattiva', icon: Eye, onClick: () => handleToggleAttivo(selectedProdotto) },
                    { label: 'Elimina', icon: Trash2, onClick: () => handleDelete(selectedProdotto), pericolosa: true },
                  ] : []}
                />
              </div>
            )}
          </div>
        )}


        {activeTab === 'carico' && (
          <div className="flex-1 min-h-0">
            <CaricoTab key={caricoDi?.id} prodottoIniziale={caricoDi} onRefresh={handleRefresh} />
          </div>
        )}
        {activeTab === 'scarico' && (
          <div className="flex-1 min-h-0">
            <ScaricoTab onRefresh={handleRefresh} />
          </div>
        )}
        {activeTab === 'movimenti' && (
          <div className="flex-1 min-h-0">
            <MovimentiTab
              onOpenCarico={() => setActiveTab('carico')}
              onOpenScarico={() => setActiveTab('scarico')}
              onOpenAppuntamento={(appId) => { if (onNavigateToAgenda) onNavigateToAgenda(appId); }}
            />
          </div>
        )}
      </div>

      {/* Modals */}
      <CategorieModal isOpen={isCategorieModalOpen} onClose={() => setIsCategorieModalOpen(false)} onSave={() => handleRefresh()} />
      <ConfirmDialog isOpen={confirmState.isOpen} title={confirmState.title} message={confirmState.message} confirmText={confirmState.confirmText} variant={confirmState.variant} onConfirm={confirmState.onConfirm} onCancel={handleCancel} />
    </div>
  );
}
