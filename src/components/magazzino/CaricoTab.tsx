import { useState, useEffect } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Toast } from '../ui/Toast';
import { PaginaModulo, SezioneModulo, RigaRiepilogo } from '../ui/PaginaModulo';
import { SceltaProdotto, UltimiMovimenti } from './SceltaProdotto';
import { magazzinoService } from '../../services/magazzino';
import { Prodotto, MovimentoMagazzino } from '../../types/magazzino';

interface ToastState { message: string; type: 'success' | 'error' }

const vuoto = { quantita: '1', prezzo_unitario: '', fornitore: '', documento_riferimento: '', lotto: '', data_scadenza: '', note: '' };
const euro = (v: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(v);

export function CaricoTab({ onRefresh, prodottoIniziale = null }: { onRefresh: () => void; prodottoIniziale?: Prodotto | null }) {
  const [prodotto, setProdotto] = useState<Prodotto | null>(prodottoIniziale);
  const [f, setF] = useState(vuoto);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [ultimi, setUltimi] = useState<MovimentoMagazzino[]>([]);
  const set = (k: keyof typeof vuoto, v: string) => setF((x) => ({ ...x, [k]: v }));

  const caricaUltimi = () => magazzinoService.getMovimenti({ tipo: 'carico' }, 10).then(setUltimi).catch(() => {});
  useEffect(() => { caricaUltimi(); }, []);

  const quantita = parseInt(f.quantita) || 0;
  const prezzo = f.prezzo_unitario ? parseFloat(f.prezzo_unitario) : undefined;
  const testo = (v: string) => v.trim() || undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodotto) { setToast({ message: 'Scegli il prodotto', type: 'error' }); return; }
    if (quantita <= 0) { setToast({ message: 'La quantità deve essere almeno 1', type: 'error' }); return; }
    try {
      setLoading(true);
      await magazzinoService.registraCarico({
        prodotto_id: prodotto.id,
        quantita,
        prezzo_unitario: prezzo,
        fornitore: testo(f.fornitore),
        documento_riferimento: testo(f.documento_riferimento),
        lotto: testo(f.lotto),
        data_scadenza: testo(f.data_scadenza),
        note: testo(f.note),
      });
      setToast({ message: `Caricati ${quantita} ${prodotto.unita_misura} di ${prodotto.nome}`, type: 'success' });
      setProdotto(null);
      setF(vuoto);
      caricaUltimi();
      onRefresh();
    } catch (error) {
      setToast({ message: (error as { message?: string })?.message || String(error) || 'Il carico non è stato registrato', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <PaginaModulo
        onSubmit={handleSubmit}
        riepilogo={prodotto ? (
          <>
            <p className="text-[17px] font-semibold truncate">{prodotto.nome}</p>
            <div className="flex flex-col gap-2 pt-3" style={{ borderTop: '1px solid var(--glass-border)' }}>
              <RigaRiepilogo label="In magazzino ora">{prodotto.giacenza} {prodotto.unita_misura}</RigaRiepilogo>
              <RigaRiepilogo label="Arrivano">+{quantita}</RigaRiepilogo>
              {prezzo != null && <RigaRiepilogo label="Costo">{euro(prezzo * quantita)}</RigaRiepilogo>}
              {f.fornitore.trim() && <RigaRiepilogo label="Da">{f.fornitore.trim()}</RigaRiepilogo>}
            </div>
            <div className="pt-3" style={{ borderTop: '1px solid var(--glass-border)' }}>
              <RigaRiepilogo label="Dopo il carico" forte>{prodotto.giacenza + quantita} {prodotto.unita_misura}</RigaRiepilogo>
            </div>
          </>
        ) : (
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Scegli il prodotto: qui vedi la giacenza prima e dopo il carico.</p>
        )}
        azioni={<Button type="submit" size="lg" className="w-full" loading={loading} disabled={!prodotto}>Registra il carico</Button>}
      >
        <SezioneModulo titolo="Cosa è arrivato">
          <SceltaProdotto value={prodotto} onChange={setProdotto} onNonTrovato={(m) => setToast({ message: m, type: 'error' })} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="Quantità" type="number" min={1} step={1} value={f.quantita} onChange={(e) => set('quantita', e.target.value)} required />
            <Input label="Prezzo d'acquisto a pezzo (€)" type="number" min={0} step={0.01} value={f.prezzo_unitario} onChange={(e) => set('prezzo_unitario', e.target.value)} />
          </div>
        </SezioneModulo>

        <SezioneModulo titolo="Da chi e con che documento" aiuto="Facoltativo, utile per ritrovare il lotto in caso di reclamo.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="Fornitore" value={f.fornitore} onChange={(e) => set('fornitore', e.target.value)} />
            <Input label="Bolla o fattura" value={f.documento_riferimento} onChange={(e) => set('documento_riferimento', e.target.value)} />
            <Input label="Lotto" value={f.lotto} onChange={(e) => set('lotto', e.target.value)} />
            <Input label="Scadenza" type="date" value={f.data_scadenza} onChange={(e) => set('data_scadenza', e.target.value)} />
          </div>
          <Textarea label="Note" rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
        </SezioneModulo>

        <SezioneModulo titolo="Ultimi carichi">
          <UltimiMovimenti movimenti={ultimi} segno="+" vuoto="Nessun carico registrato." dettaglio={(m) => [m.fornitore, m.documento_riferimento && `doc. ${m.documento_riferimento}`]} />
        </SezioneModulo>
      </PaginaModulo>
    </>
  );
}
