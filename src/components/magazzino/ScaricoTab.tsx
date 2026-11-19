import { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Select } from '../ui/Select';
import { Segmented } from '../ui/Segmented';
import { SearchableSelect } from '../ui/SearchableSelect';
import { Toast } from '../ui/Toast';
import { PaginaModulo, SezioneModulo, RigaRiepilogo } from '../ui/PaginaModulo';
import { SceltaProdotto, UltimiMovimenti } from './SceltaProdotto';
import { magazzinoService } from '../../services/magazzino';
import { operatriciService } from '../../services/operatrici';
import { clientiService } from '../../services/clienti';
import { Prodotto, MovimentoMagazzino } from '../../types/magazzino';
import { Operatrice } from '../../types/agenda';
import { Cliente } from '../../types/cliente';

interface ToastState { message: string; type: 'success' | 'error' }
type TipoScarico = 'scarico_uso' | 'scarico_vendita' | 'scarto';

const TIPI: { value: TipoScarico; label: string }[] = [
  { value: 'scarico_uso', label: 'Usato in cabina' },
  { value: 'scarico_vendita', label: 'Venduto' },
  { value: 'scarto', label: 'Buttato' },
];
const NOME_TIPO: Record<string, string> = { scarico_uso: 'in cabina', scarico_vendita: 'venduto', scarto: 'buttato' };

const vuoto = { quantita: '1', prezzo: '', operatrice_id: '', cliente_id: '', note: '' };
const euro = (v: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(v);

export function ScaricoTab({ onRefresh }: { onRefresh: () => void }) {
  const [tipo, setTipo] = useState<TipoScarico>('scarico_uso');
  const [prodotto, setProdotto] = useState<Prodotto | null>(null);
  const [f, setF] = useState(vuoto);
  const [operatrici, setOperatrici] = useState<Operatrice[]>([]);
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [ultimi, setUltimi] = useState<MovimentoMagazzino[]>([]);
  const set = (k: keyof typeof vuoto, v: string) => setF((x) => ({ ...x, [k]: v }));

  const caricaUltimi = () =>
    magazzinoService.getMovimenti({}, 30)
      .then((m) => setUltimi(m.filter((x) => x.tipo in NOME_TIPO).slice(0, 10)))
      .catch(() => {});

  useEffect(() => {
    caricaUltimi();
    operatriciService.getOperatrici().then((o) => setOperatrici(o.filter((x) => x.attiva))).catch(() => {});
    clientiService.getClienti().then(setClienti).catch(() => {});
  }, []);

  const vendita = tipo === 'scarico_vendita';
  const quantita = parseInt(f.quantita) || 0;
  // In vendita vale il prezzo al pubblico del prodotto, se non ne scrivi un altro
  const prezzo = f.prezzo ? parseFloat(f.prezzo) : prodotto?.prezzo_vendita ?? undefined;
  const nonBasta = !!prodotto && quantita > prodotto.giacenza;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodotto) { setToast({ message: 'Scegli il prodotto', type: 'error' }); return; }
    if (quantita <= 0) { setToast({ message: 'La quantità deve essere almeno 1', type: 'error' }); return; }
    if (nonBasta) { setToast({ message: `In magazzino ce ne sono solo ${prodotto.giacenza}`, type: 'error' }); return; }
    try {
      setLoading(true);
      await magazzinoService.registraScarico({
        prodotto_id: prodotto.id,
        quantita,
        tipo,
        prezzo_unitario: vendita ? prezzo : undefined,
        operatrice_id: f.operatrice_id || undefined,
        cliente_id: vendita ? f.cliente_id || undefined : undefined,
        note: f.note.trim() || undefined,
      });
      setToast({ message: `${prodotto.nome}: ${quantita} ${prodotto.unita_misura} ${NOME_TIPO[tipo]}`, type: 'success' });
      setProdotto(null);
      setF(vuoto);
      caricaUltimi();
      onRefresh();
    } catch (error) {
      setToast({ message: (error as { message?: string })?.message || String(error) || 'Lo scarico non è stato registrato', type: 'error' });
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
              <RigaRiepilogo label={TIPI.find((t) => t.value === tipo)!.label}>−{quantita}</RigaRiepilogo>
              {vendita && prezzo != null && <RigaRiepilogo label="Incasso">{euro(prezzo * quantita)}</RigaRiepilogo>}
            </div>
            <div className="pt-3" style={{ borderTop: '1px solid var(--glass-border)' }}>
              <RigaRiepilogo label="Dopo lo scarico" forte>
                <span style={{ color: nonBasta ? 'var(--color-danger)' : undefined }}>{prodotto.giacenza - quantita} {prodotto.unita_misura}</span>
              </RigaRiepilogo>
            </div>
            {nonBasta && (
              <p role="alert" className="flex items-start gap-2 text-sm" style={{ color: 'var(--color-danger)' }}>
                <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden /> Ne restano solo {prodotto.giacenza}: registra prima il carico.
              </p>
            )}
            {!nonBasta && prodotto.scorta_minima > 0 && prodotto.giacenza - quantita <= prodotto.scorta_minima && (
              <p className="text-sm" style={{ color: 'var(--color-warning)' }}>Scende sotto la scorta minima ({prodotto.scorta_minima}): finirà tra i prodotti da riordinare.</p>
            )}
          </>
        ) : (
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Scegli il prodotto: qui vedi la giacenza prima e dopo lo scarico.</p>
        )}
        azioni={<Button type="submit" size="lg" className="w-full" loading={loading} disabled={!prodotto || nonBasta}>Registra lo scarico</Button>}
      >
        <SezioneModulo titolo="Cosa esce">
          <div>
            <p className="field-label">Perché esce</p>
            <Segmented label="Perché esce" value={tipo} onChange={(v) => { setTipo(v); if (v !== 'scarico_vendita') set('cliente_id', ''); }} options={TIPI} />
          </div>
          <SceltaProdotto value={prodotto} onChange={setProdotto} onNonTrovato={(m) => setToast({ message: m, type: 'error' })} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="Quantità" type="number" min={1} step={1} value={f.quantita} onChange={(e) => set('quantita', e.target.value)} required />
            {vendita && (
              <Input label="Prezzo a pezzo (€)" type="number" min={0} step={0.01} value={f.prezzo} onChange={(e) => set('prezzo', e.target.value)}
                placeholder={prodotto?.prezzo_vendita != null ? String(prodotto.prezzo_vendita) : ''} helperText="Vuoto: il prezzo al pubblico del prodotto" />
            )}
          </div>
        </SezioneModulo>

        <SezioneModulo titolo="Chi" aiuto="Facoltativo, per sapere chi consuma cosa e a chi è stato venduto.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Select label="Operatore" value={f.operatrice_id} onChange={(e) => set('operatrice_id', e.target.value)}>
              <option value="">Nessuno</option>
              {operatrici.map((o) => <option key={o.id} value={o.id}>{o.nome} {o.cognome}</option>)}
            </Select>
            {vendita && (
              <SearchableSelect label="Cliente" value={f.cliente_id} onChange={(v) => set('cliente_id', v)} placeholder="Nessuna"
                options={clienti.map((c) => ({ value: c.id, label: `${c.cognome} ${c.nome}`, subtitle: c.cellulare ?? undefined }))} />
            )}
          </div>
          <Textarea label="Note" rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
        </SezioneModulo>

        <SezioneModulo titolo="Ultimi scarichi">
          <UltimiMovimenti movimenti={ultimi} segno="−" vuoto="Nessuno scarico registrato."
            dettaglio={(m) => [NOME_TIPO[m.tipo], m.operatrice_nome, m.cliente_nome]} />
        </SezioneModulo>
      </PaginaModulo>
    </>
  );
}
