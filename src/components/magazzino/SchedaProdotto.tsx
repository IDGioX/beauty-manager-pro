import { useEffect, useId, useState } from 'react';
import { Pencil, Package, PackagePlus } from 'lucide-react';
import { Scheda, Gruppo, Riga, Campo, IconaScheda, MenuAzioni, VoceMenu, dataEstesa, euro } from '../ui/Scheda';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { Segmented } from '../ui/Segmented';
import { magazzinoService } from '../../services/magazzino';
import { CategoriaProdotto, Prodotto, UNITA_MISURA_OPTIONS } from '../../types/magazzino';

type Uso = 'interno' | 'vendita' | 'entrambi';
const USI: { value: Uso; label: string }[] = [
  { value: 'interno', label: 'In cabina' },
  { value: 'vendita', label: 'In vendita' },
  { value: 'entrambi', label: 'Tutti e due' },
];

const daProdotto = (p: Prodotto | null) => ({
  nome: p?.nome ?? '', categoria_id: p?.categoria_id ?? '', marca: p?.marca ?? '', linea: p?.linea ?? '',
  uso: (p?.uso ?? 'interno') as Uso, prezzo_vendita: p?.prezzo_vendita != null ? String(p.prezzo_vendita) : '',
  unita_misura: p?.unita_misura ?? 'pz', capacita: p?.capacita != null ? String(p.capacita) : '',
  scorta_minima: p?.scorta_minima ? String(p.scorta_minima) : '', scorta_riordino: p?.scorta_riordino ? String(p.scorta_riordino) : '',
  barcode: p?.barcode ?? '', data_scadenza: p?.data_scadenza?.slice(0, 10) ?? '', descrizione: p?.descrizione ?? '', note: p?.note ?? '',
});
type Modulo = ReturnType<typeof daProdotto>;

const numero = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));
const nomeUnita = (u: string) => UNITA_MISURA_OPTIONS.find((o) => o.value === u)?.label.toLowerCase() ?? u;

// Stato della giacenza in parole: è quello che serve sapere aprendo la scheda
export const statoProdotto = (p: Prodotto) => {
  const oggi = Date.now();
  const scad = p.data_scadenza ? new Date(p.data_scadenza).getTime() : null;
  if (scad !== null && scad < oggi) return { testo: 'Scaduto', urgente: true };
  if (p.scorta_minima > 0 && p.giacenza <= p.scorta_minima) return { testo: 'Sotto scorta', urgente: true };
  if (scad !== null && scad <= oggi + 30 * 86400000) return { testo: 'In scadenza', urgente: false };
  return null;
};

export function SchedaProdotto({ prodotto, categorie, inModifica, onModifica, onAnnulla, onSalvato, onCarica, menu }: {
  prodotto: Prodotto | null; // null = nuovo
  categorie: CategoriaProdotto[];
  inModifica: boolean;
  onModifica: () => void;
  onAnnulla: () => void;
  onSalvato: (p: Prodotto, nuovo: boolean) => void;
  onCarica: (p: Prodotto) => void;
  menu: VoceMenu[];
}) {
  const [f, setF] = useState<Modulo>(() => daProdotto(null));
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const idUso = useId();
  const set = <K extends keyof Modulo>(k: K, v: Modulo[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!inModifica) return;
    setF(daProdotto(prodotto));
    setErrore('');
  }, [inModifica, prodotto?.id]);

  const inVendita = f.uso !== 'interno';
  const numeriOk = [f.prezzo_vendita, f.capacita, f.scorta_minima, f.scorta_riordino].every((v) => v.trim() === '' || Number(v.replace(',', '.')) >= 0);
  const mancano = [!f.nome.trim() && 'il nome', !numeriOk && 'numeri validi (non negativi)'].filter(Boolean) as string[];

  const salva = async () => {
    setSalvando(true);
    setErrore('');
    const dati = {
      nome: f.nome.trim(), categoria_id: f.categoria_id || undefined, marca: f.marca.trim(), linea: f.linea.trim(),
      uso: f.uso, prezzo_vendita: inVendita ? numero(f.prezzo_vendita) : undefined,
      unita_misura: f.unita_misura, capacita: numero(f.capacita),
      scorta_minima: numero(f.scorta_minima) ?? 0, scorta_riordino: numero(f.scorta_riordino) ?? 0,
      barcode: f.barcode.trim(), data_scadenza: f.data_scadenza || undefined, descrizione: f.descrizione.trim(), note: f.note.trim(),
    };
    try {
      const p = prodotto
        ? await magazzinoService.updateProdotto(prodotto.id, dati)
        : await magazzinoService.createProdotto({
            ...dati, giacenza: 0,
            marca: dati.marca || undefined, linea: dati.linea || undefined, barcode: dati.barcode || undefined,
            descrizione: dati.descrizione || undefined, note: dati.note || undefined,
          });
      onSalvato(p, !prodotto);
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || 'Il prodotto non è stato salvato.');
    } finally {
      setSalvando(false);
    }
  };

  if (inModifica) {
    const sotto = [f.marca.trim(), f.linea.trim()].filter(Boolean).join(' · ');
    return (
      <Scheda
        inModifica
        immagine={<IconaScheda icon={Package} />}
        titolo={f.nome.trim() || (prodotto ? 'Senza nome' : 'Nuovo prodotto')}
        sotto={sotto || (prodotto ? 'Modifica la scheda' : 'Basta il nome. La giacenza parte da zero e la alimenti con i carichi.')}
        mancano={mancano}
        salvando={salvando}
        errore={errore}
        onSalva={salva}
        onAnnulla={onAnnulla}
      >
        <Gruppo titolo="Il prodotto">
          <Campo label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus /></Campo>
          <Campo label="Categoria">
            <Select value={f.categoria_id} onChange={(e) => set('categoria_id', e.target.value)}>
              <option value="">Nessuna</option>
              {categorie.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Select>
          </Campo>
          <Campo label="Marca"><Input value={f.marca} onChange={(e) => set('marca', e.target.value)} /></Campo>
          <Campo label="Linea"><Input value={f.linea} onChange={(e) => set('linea', e.target.value)} /></Campo>
          <div className="scheda-riga" style={{ alignItems: 'center' }}>
            <span id={idUso} className="scheda-etichetta">Dove lo usi</span>
            <Segmented label="Dove lo usi" value={f.uso} onChange={(v) => set('uso', v)} options={USI} />
          </div>
          {inVendita && (
            <Campo label="Prezzo al pubblico" aiuto="In euro. Proposto quando lo vendi in cassa o dall'appuntamento.">
              <Input type="number" min={0} step={0.01} value={f.prezzo_vendita} onChange={(e) => set('prezzo_vendita', e.target.value)} />
            </Campo>
          )}
        </Gruppo>
        <Gruppo titolo="Confezione e scorte" aiuto="Sotto la scorta minima il prodotto finisce tra quelli da riordinare.">
          <Campo label="Si conta in">
            <Select value={f.unita_misura} onChange={(e) => set('unita_misura', e.target.value)}>
              {UNITA_MISURA_OPTIONS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
            </Select>
          </Campo>
          <Campo label="Capacità"><Input type="number" min={0} step={0.01} value={f.capacita} onChange={(e) => set('capacita', e.target.value)} placeholder="Es. 50" /></Campo>
          <Campo label="Scorta minima"><Input type="number" min={0} step={1} value={f.scorta_minima} onChange={(e) => set('scorta_minima', e.target.value)} placeholder="0" /></Campo>
          <Campo label="Quanti riordinare"><Input type="number" min={0} step={1} value={f.scorta_riordino} onChange={(e) => set('scorta_riordino', e.target.value)} placeholder="0" /></Campo>
        </Gruppo>
        <Gruppo titolo="Altri dettagli">
          <Campo label="Codice a barre"><Input value={f.barcode} onChange={(e) => set('barcode', e.target.value)} placeholder="Scansiona o scrivi" /></Campo>
          <Campo label="Scadenza"><Input type="date" value={f.data_scadenza} onChange={(e) => set('data_scadenza', e.target.value)} /></Campo>
          <Campo label="Descrizione"><Textarea rows={2} value={f.descrizione} onChange={(e) => set('descrizione', e.target.value)} /></Campo>
          <Campo label="Note"><Textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} /></Campo>
        </Gruppo>
      </Scheda>
    );
  }

  if (!prodotto) return null;
  const stato = statoProdotto(prodotto);
  const categoria = categorie.find((c) => c.id === prodotto.categoria_id)?.nome ?? prodotto.categoria_nome;
  const unita = nomeUnita(prodotto.unita_misura);

  return (
    <Scheda
      immagine={<IconaScheda icon={Package} />}
      titolo={prodotto.nome}
      sotto={[[prodotto.marca, prodotto.linea].filter(Boolean).join(' · '), categoria, !prodotto.attivo && 'Disattivato'].filter(Boolean).join(' · ') || undefined}
      azioni={
        <>
          <Button variant="secondary" size="sm" onClick={onModifica}><Pencil size={14} aria-hidden />Modifica</Button>
          <MenuAzioni voci={menu} />
        </>
      }
      barra={prodotto.attivo && <Button size="sm" onClick={() => onCarica(prodotto)}><PackagePlus size={14} aria-hidden />Fai un carico</Button>}
    >
      {stato?.urgente && <p className="scheda-avviso">{stato.testo}: {prodotto.giacenza} {prodotto.unita_misura} in magazzino{prodotto.scorta_minima > 0 ? `, scorta minima ${prodotto.scorta_minima}` : ''}.</p>}
      <Gruppo titolo="In magazzino">
        <Riga label="Giacenza">{prodotto.giacenza} {unita}{stato && !stato.urgente ? ` · ${stato.testo.toLowerCase()}` : ''}</Riga>
        {prodotto.data_scadenza && <Riga label="Scadenza">{dataEstesa(prodotto.data_scadenza)}</Riga>}
      </Gruppo>
      <Gruppo titolo="Il prodotto">
        <Riga label="Dove lo usi">{USI.find((u) => u.value === (prodotto.uso ?? 'interno'))?.label}</Riga>
        {prodotto.prezzo_vendita != null && prodotto.uso !== 'interno' && <Riga label="Prezzo al pubblico">{euro(prodotto.prezzo_vendita)}</Riga>}
        {prodotto.prezzo_acquisto != null && <Riga label="Ultimo prezzo d'acquisto">{euro(prodotto.prezzo_acquisto)}</Riga>}
      </Gruppo>
      <Gruppo titolo="Confezione e scorte">
        <Riga label="Si conta in">{unita}</Riga>
        {prodotto.capacita != null && <Riga label="Capacità">{prodotto.capacita} {prodotto.unita_misura}</Riga>}
        <Riga label="Scorta minima">{prodotto.scorta_minima > 0 ? `${prodotto.scorta_minima} ${prodotto.unita_misura}` : 'Nessun avviso'}</Riga>
        {prodotto.scorta_riordino > 0 && <Riga label="Quanti riordinare">{prodotto.scorta_riordino} {prodotto.unita_misura}</Riga>}
      </Gruppo>
      <Gruppo titolo="Altri dettagli">
        {prodotto.barcode && <Riga label="Codice a barre">{prodotto.barcode}</Riga>}
        {prodotto.descrizione && <Riga label="Descrizione">{prodotto.descrizione}</Riga>}
        {prodotto.note && <Riga label="Note">{prodotto.note}</Riga>}
      </Gruppo>
      <p className="text-[13px] px-0.5" style={{ color: 'var(--color-text-muted)' }}>
        Codice {prodotto.codice} · aggiunto il {dataEstesa(prodotto.created_at)} · ultima modifica il {dataEstesa(prodotto.updated_at)}
      </p>
    </Scheda>
  );
}
