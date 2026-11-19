import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { Segmented } from '../ui/Segmented';
import { PaginaModulo, SezioneModulo, RigaRiepilogo, PaginaFatto } from '../ui/PaginaModulo';
import { magazzinoService } from '../../services/magazzino';
import { CategoriaProdotto, CreateProdottoInput, Prodotto, UNITA_MISURA_OPTIONS } from '../../types/magazzino';

type Uso = 'interno' | 'vendita' | 'entrambi';
const USI: { value: Uso; label: string }[] = [
  { value: 'interno', label: 'In cabina' },
  { value: 'vendita', label: 'In vendita' },
  { value: 'entrambi', label: 'Tutti e due' },
];

const vuoto = {
  nome: '', categoria_id: '', marca: '', linea: '', barcode: '', descrizione: '',
  uso: 'interno' as Uso, unita_misura: 'pz', capacita: '', scorta_minima: '', scorta_riordino: '',
  prezzo_vendita: '', data_scadenza: '', note: '',
};

const testo = (v: string) => (v.trim() ? v.trim() : undefined);
const numero = (v: string) => (v.trim() === '' ? undefined : Number(v));
const euro = (v: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(v);

// Pagina "Nuovo prodotto": la giacenza parte da zero e si alimenta con un carico
export function NuovoProdotto({ categorie, onAnnulla, onCreato, onCarica }: {
  categorie: CategoriaProdotto[];
  onAnnulla: () => void;
  onCreato: () => void;
  onCarica: (p: Prodotto) => void;
}) {
  const [f, setF] = useState(vuoto);
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const [creato, setCreato] = useState<Prodotto | null>(null);
  const set = <K extends keyof typeof vuoto>(k: K, v: (typeof vuoto)[K]) => setF((x) => ({ ...x, [k]: v }));

  const unita = UNITA_MISURA_OPTIONS.find((u) => u.value === f.unita_misura)?.label.toLowerCase() ?? f.unita_misura;
  const inVendita = f.uso !== 'interno';
  const prezzo = numero(f.prezzo_vendita);

  const salva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.nome.trim()) { setErrore('Manca il nome del prodotto.'); return; }
    setSalvando(true);
    setErrore('');
    try {
      const input: CreateProdottoInput = {
        nome: f.nome.trim(),
        categoria_id: testo(f.categoria_id),
        marca: testo(f.marca),
        linea: testo(f.linea),
        barcode: testo(f.barcode),
        descrizione: testo(f.descrizione),
        uso: f.uso,
        unita_misura: f.unita_misura,
        capacita: numero(f.capacita),
        giacenza: 0,
        scorta_minima: numero(f.scorta_minima) ?? 0,
        scorta_riordino: numero(f.scorta_riordino) ?? 0,
        prezzo_vendita: inVendita ? prezzo : undefined,
        data_scadenza: testo(f.data_scadenza),
        note: testo(f.note),
      };
      setCreato(await magazzinoService.createProdotto(input));
      onCreato();
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || 'Il prodotto non è stato salvato.');
    } finally {
      setSalvando(false);
    }
  };

  if (creato) {
    return (
      <PaginaFatto
        titolo={`${creato.nome} è in magazzino`}
        azioni={
          <>
            <Button onClick={() => onCarica(creato)}>Carica le prime unità</Button>
            <Button variant="ghost" onClick={onAnnulla}>Fatto</Button>
          </>
        }
      >
        La giacenza parte da zero: con un carico registri quante unità sono arrivate, da chi e a che prezzo.
      </PaginaFatto>
    );
  }

  return (
    <PaginaModulo
      indietro={{ testo: 'Magazzino', onClick: onAnnulla }}
      titolo="Nuovo prodotto"
      sotto="Basta il nome. La giacenza parte da zero e la alimenti con i carichi."
      onSubmit={salva}
      riepilogo={
        <>
          <div>
            <p className="text-[17px] font-semibold truncate">{f.nome.trim() || 'Nome del prodotto'}</p>
            {(f.marca.trim() || f.linea.trim()) && (
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>{[f.marca.trim(), f.linea.trim()].filter(Boolean).join(' · ')}</p>
            )}
          </div>
          <div className="flex flex-col gap-2 pt-3" style={{ borderTop: '1px solid var(--glass-border)' }}>
            <RigaRiepilogo label="Categoria">{categorie.find((c) => c.id === f.categoria_id)?.nome ?? '–'}</RigaRiepilogo>
            <RigaRiepilogo label="Uso">{USI.find((u) => u.value === f.uso)?.label}</RigaRiepilogo>
            <RigaRiepilogo label="Confezione">{f.capacita ? `${f.capacita} ${f.unita_misura}` : unita}</RigaRiepilogo>
            <RigaRiepilogo label="Avviso sotto">{f.scorta_minima ? `${f.scorta_minima} ${f.unita_misura}` : '–'}</RigaRiepilogo>
            {inVendita && <RigaRiepilogo label="Prezzo al pubblico" forte>{prezzo ? euro(prezzo) : '–'}</RigaRiepilogo>}
          </div>
        </>
      }
      azioni={
        <>
          {errore && (
            <p role="alert" className="flex items-start gap-2 text-sm font-medium" style={{ color: 'var(--color-danger)' }}>
              <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden /> {errore}
            </p>
          )}
          <Button type="submit" size="lg" loading={salvando} className="w-full">Aggiungi al magazzino</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={onAnnulla}>Annulla</Button>
        </>
      }
    >
      <SezioneModulo titolo="Il prodotto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input label="Nome" value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus required />
          <Select label="Categoria" value={f.categoria_id} onChange={(e) => set('categoria_id', e.target.value)}>
            <option value="">Nessuna</option>
            {categorie.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Select>
          <Input label="Marca" value={f.marca} onChange={(e) => set('marca', e.target.value)} />
          <Input label="Linea" value={f.linea} onChange={(e) => set('linea', e.target.value)} />
        </div>
        <div>
          <p className="field-label">Dove lo usi</p>
          <Segmented label="Dove lo usi" value={f.uso} onChange={(v) => set('uso', v)} options={USI} />
        </div>
        {inVendita && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="Prezzo al pubblico (€)" type="number" min={0} step={0.01} value={f.prezzo_vendita} onChange={(e) => set('prezzo_vendita', e.target.value)} helperText="Proposto quando lo vendi in cassa o dall'appuntamento" />
          </div>
        )}
      </SezioneModulo>

      <SezioneModulo titolo="Confezione e scorte" aiuto="Sotto la scorta minima il prodotto finisce tra quelli da riordinare.">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Select label="Si conta in" value={f.unita_misura} onChange={(e) => set('unita_misura', e.target.value)}>
            {UNITA_MISURA_OPTIONS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
          </Select>
          <Input label="Capacità" type="number" min={0} step={0.01} value={f.capacita} onChange={(e) => set('capacita', e.target.value)} placeholder="Es. 50" />
          <Input label="Scorta minima" type="number" min={0} step={1} value={f.scorta_minima} onChange={(e) => set('scorta_minima', e.target.value)} placeholder="0" />
          <Input label="Quanti riordinare" type="number" min={0} step={1} value={f.scorta_riordino} onChange={(e) => set('scorta_riordino', e.target.value)} placeholder="0" />
        </div>
      </SezioneModulo>

      <SezioneModulo titolo="Altri dettagli" aiuto="Facoltativi.">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input label="Codice a barre" value={f.barcode} onChange={(e) => set('barcode', e.target.value)} placeholder="Scansiona o scrivi" />
          <Input label="Scadenza" type="date" value={f.data_scadenza} onChange={(e) => set('data_scadenza', e.target.value)} />
        </div>
        <Textarea label="Descrizione" rows={2} value={f.descrizione} onChange={(e) => set('descrizione', e.target.value)} />
        <Textarea label="Note" rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
      </SezioneModulo>
    </PaginaModulo>
  );
}
