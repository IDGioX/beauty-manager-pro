import { useEffect, useId, useState } from 'react';
import { Pencil, Package, UserPlus, Check } from 'lucide-react';
import { Scheda, Gruppo, Riga, Campo, IconaScheda, MenuAzioni, VoceMenu, dataEstesa, euro } from '../ui/Scheda';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Segmented } from '../ui/Segmented';
import { pacchettiService, PacchettoConTrattamenti } from '../../services/pacchetti';
import type { Trattamento } from '../../types/trattamento';

export type TipoPagamento = 'anticipo' | 'dilazionato' | 'per_seduta';
export const TIPI_PAGAMENTO: { value: TipoPagamento; label: string }[] = [
  { value: 'anticipo', label: 'Anticipo' },
  { value: 'dilazionato', label: 'Dilazionato' },
  { value: 'per_seduta', label: 'Per seduta' },
];
export const nomeTipoPagamento = (t: string) => TIPI_PAGAMENTO.find((x) => x.value === t)?.label ?? t;

// Un trattamento per seduta = percorso (somma dei prezzi); altrimenti abbonamento: sedute × il più economico
const valoreListino = (prezzi: number[], sedute: number) =>
  !prezzi.length ? 0 : prezzi.length === sedute ? prezzi.reduce((s, p) => s + p, 0) : sedute * Math.min(...prezzi);

const confronto = (listino: number, prezzo: number) => {
  if (!(listino > 0 && prezzo > 0)) return '';
  const d = listino - prezzo;
  return d > 0 ? `La cliente risparmia ${euro(d)} (${Math.round((d / listino) * 100)}%) sul listino di ${euro(listino)}.`
    : d === 0 ? `Stesso prezzo del listino (${euro(listino)}).`
    : `Costa ${euro(-d)} più che a listino (${euro(listino)}).`;
};

const daPacchetto = (p: PacchettoConTrattamenti | null) => ({
  nome: p?.nome ?? '', descrizione: p?.descrizione ?? '',
  sedute: String(p?.num_sedute ?? 1), prezzo: p ? String(p.prezzo_totale) : '',
  tipo_pagamento: (p?.tipo_pagamento ?? 'anticipo') as TipoPagamento,
  trattamenti: p?.trattamenti_inclusi.map((t) => t.trattamento_id) ?? [],
});
type Modulo = ReturnType<typeof daPacchetto>;

export function SchedaPacchetto({ pacchetto, trattamenti, inModifica, onModifica, onAnnulla, onSalvato, onAssegna, menu }: {
  pacchetto: PacchettoConTrattamenti | null; // null = nuovo
  trattamenti: Trattamento[];
  inModifica: boolean;
  onModifica: () => void;
  onAnnulla: () => void;
  onSalvato: (p: PacchettoConTrattamenti, nuovo: boolean) => void;
  onAssegna: (p: PacchettoConTrattamenti) => void;
  menu: VoceMenu[];
}) {
  const [f, setF] = useState<Modulo>(() => daPacchetto(null));
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const idPagamento = useId();
  const set = <K extends keyof Modulo>(k: K, v: Modulo[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!inModifica) return;
    setF(daPacchetto(pacchetto));
    setErrore('');
  }, [inModifica, pacchetto?.id]);

  const sedute = parseInt(f.sedute, 10);
  const prezzo = Number(f.prezzo.replace(',', '.'));
  const mancano = [
    !f.nome.trim() && 'il nome',
    !(sedute >= 1) && 'il numero di sedute',
    !(prezzo > 0) && 'il prezzo',
  ].filter(Boolean) as string[];

  const salva = async () => {
    setSalvando(true);
    setErrore('');
    const dati = {
      nome: f.nome.trim(), descrizione: f.descrizione.trim(), prezzo_totale: prezzo, num_sedute: sedute,
      tipo_pagamento: f.tipo_pagamento, trattamenti: f.trattamenti.map((id, i) => ({ trattamento_id: id, ordine: i + 1 })),
    };
    try {
      const p = pacchetto
        ? await pacchettiService.updatePacchetto(pacchetto.id, dati)
        : await pacchettiService.createPacchetto({ ...dati, descrizione: dati.descrizione || undefined });
      onSalvato(p, !pacchetto);
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || 'Il pacchetto non è stato salvato.');
    } finally {
      setSalvando(false);
    }
  };

  if (inModifica) {
    const scelti = f.trattamenti.map((id) => trattamenti.find((t) => t.id === id)).filter(Boolean) as Trattamento[];
    const listino = valoreListino(scelti.map((t) => t.prezzo_listino ?? 0), sedute || 1);
    const riepilogo = [prezzo > 0 && sedute >= 1 && `${euro(prezzo / sedute)} a seduta.`, confronto(listino, prezzo)].filter(Boolean).join(' ');
    // I trattamenti scelti in cima, poi gli altri in ordine alfabetico
    const elenco = [...trattamenti].sort((a, b) => Number(!f.trattamenti.includes(a.id)) - Number(!f.trattamenti.includes(b.id)) || a.nome.localeCompare(b.nome));
    return (
      <Scheda
        inModifica
        immagine={<IconaScheda icon={Package} />}
        titolo={f.nome.trim() || (pacchetto ? 'Senza nome' : 'Nuovo pacchetto')}
        sotto={pacchetto ? 'Modifica la scheda' : 'Trattamenti, sedute e prezzo: valore a listino e risparmio si calcolano da soli.'}
        mancano={mancano}
        salvando={salvando}
        errore={errore}
        onSalva={salva}
        onAnnulla={onAnnulla}
      >
        <Gruppo titolo="Il pacchetto">
          <Campo label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Percorso laser 10 sedute" autoFocus /></Campo>
          <Campo label="Descrizione"><Textarea rows={2} value={f.descrizione} onChange={(e) => set('descrizione', e.target.value)} /></Campo>
        </Gruppo>
        <Gruppo titolo={`Cosa comprende${f.trattamenti.length ? ` · ${f.trattamenti.length}` : ''}`} aiuto="Un solo trattamento per un abbonamento (10 epilazioni), uno per seduta per un percorso.">
          <div className="max-h-72 overflow-y-auto rounded-[inherit]">
            {elenco.length === 0 && <p className="scheda-riga text-sm" style={{ color: 'var(--color-text-muted)' }}>Nessun trattamento nel listino.</p>}
            {elenco.map((t) => {
              const scelto = f.trattamenti.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  role="checkbox"
                  aria-checked={scelto}
                  onClick={() => set('trattamenti', scelto ? f.trattamenti.filter((x) => x !== t.id) : [...f.trattamenti, t.id])}
                  className="scheda-riga scheda-riga-si w-full text-left hover:bg-[var(--fill-2)]"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-[18px] h-[18px] rounded-[5px] grid place-items-center shrink-0" style={scelto ? { background: 'var(--color-primary)', color: 'var(--color-on-primary)' } : { boxShadow: 'inset 0 0 0 1.5px var(--glass-border)' }}>
                      {scelto && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span className="text-[15px] truncate">{t.nome}</span>
                  </span>
                  <span className="text-sm tabular" style={{ color: 'var(--color-text-muted)' }}>{t.prezzo_listino != null ? euro(t.prezzo_listino) : ''}</span>
                </button>
              );
            })}
          </div>
        </Gruppo>
        <Gruppo titolo="Sedute e prezzo" aiuto={riepilogo || undefined}>
          <Campo label="Sedute"><Input type="number" min={1} step={1} value={f.sedute} onChange={(e) => set('sedute', e.target.value)} /></Campo>
          <Campo label="Prezzo del pacchetto" aiuto="In euro"><Input type="number" min={0} step={0.5} value={f.prezzo} onChange={(e) => set('prezzo', e.target.value)} /></Campo>
          <div className="scheda-riga" style={{ alignItems: 'center' }}>
            <span id={idPagamento} className="scheda-etichetta">Come si paga</span>
            <Segmented label="Come si paga" value={f.tipo_pagamento} onChange={(v) => set('tipo_pagamento', v)} options={TIPI_PAGAMENTO} />
          </div>
        </Gruppo>
      </Scheda>
    );
  }

  if (!pacchetto) return null;
  const inclusi = pacchetto.trattamenti_inclusi;
  const prezziInclusi = inclusi.map((i) => trattamenti.find((t) => t.id === i.trattamento_id)?.prezzo_listino ?? 0);
  const listino = valoreListino(prezziInclusi, pacchetto.num_sedute);

  return (
    <Scheda
      immagine={<IconaScheda icon={Package} />}
      titolo={pacchetto.nome}
      sotto={[`${pacchetto.num_sedute} sedut${pacchetto.num_sedute === 1 ? 'a' : 'e'} · ${euro(pacchetto.prezzo_totale)}`, !pacchetto.attivo && 'Disattivato'].filter(Boolean).join(' · ')}
      azioni={
        <>
          <Button variant="secondary" size="sm" onClick={onModifica}><Pencil size={14} aria-hidden />Modifica</Button>
          <MenuAzioni voci={menu} />
        </>
      }
      barra={pacchetto.attivo ? <Button size="sm" onClick={() => onAssegna(pacchetto)}><UserPlus size={14} aria-hidden />Assegna a una cliente</Button> : undefined}
    >
      <Gruppo titolo="Il pacchetto">
        {pacchetto.descrizione && <Riga label="Descrizione">{pacchetto.descrizione}</Riga>}
      </Gruppo>
      <Gruppo titolo="Cosa comprende">
        {inclusi.map((t, i) => (
          <Riga key={t.id} label={inclusi.length > 1 ? `${i + 1}.` : 'Trattamento'}>
            {t.trattamento_nome}
            {prezziInclusi[i] > 0 && <span style={{ color: 'var(--color-text-muted)' }}> · {euro(prezziInclusi[i])} a listino</span>}
          </Riga>
        ))}
      </Gruppo>
      <Gruppo titolo="Sedute e prezzo" aiuto={confronto(listino, pacchetto.prezzo_totale) || undefined}>
        <Riga label="Sedute">{pacchetto.num_sedute}</Riga>
        <Riga label="Prezzo">{euro(pacchetto.prezzo_totale)}</Riga>
        <Riga label="A seduta">{euro(pacchetto.prezzo_totale / Math.max(1, pacchetto.num_sedute))}</Riga>
        <Riga label="Come si paga">{nomeTipoPagamento(pacchetto.tipo_pagamento)}</Riga>
      </Gruppo>
      {pacchetto.created_at && (
        <p className="text-[13px] px-0.5" style={{ color: 'var(--color-text-muted)' }}>
          Aggiunto il {dataEstesa(pacchetto.created_at)}{pacchetto.updated_at ? ` · ultima modifica il ${dataEstesa(pacchetto.updated_at)}` : ''}
        </p>
      )}
    </Scheda>
  );
}
