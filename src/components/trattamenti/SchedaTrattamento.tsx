import { useEffect, useState } from 'react';
import { Pencil, Scissors } from 'lucide-react';
import { Scheda, Gruppo, Riga, Campo, CampoSi, IconaScheda, MenuAzioni, VoceMenu, dataEstesa, euro } from '../ui/Scheda';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { trattamentiService } from '../../services/trattamenti';
import type { Trattamento, CategoriaTrattamento } from '../../types/trattamento';

const daTrattamento = (t: Trattamento | null, categoriaIniziale: string) => ({
  nome: t?.nome ?? '',
  categoria_id: t?.categoria_id ?? categoriaIniziale,
  descrizione: t?.descrizione ?? '',
  durata: String(t?.durata_minuti ?? 30),
  prezzo: t?.prezzo_listino != null ? String(t.prezzo_listino) : '',
  attivo: t?.attivo ?? true,
  note_operative: t?.note_operative ?? '',
  controindicazioni: t?.controindicazioni ?? '',
  attrezzature: t?.attrezzature_richieste ?? '',
});
type Modulo = ReturnType<typeof daTrattamento>;

export function SchedaTrattamento({ trattamento, categorie, inModifica, onModifica, onAnnulla, onSalvato, menu }: {
  trattamento: Trattamento | null; // null = nuovo
  categorie: CategoriaTrattamento[];
  inModifica: boolean;
  onModifica: () => void;
  onAnnulla: () => void;
  onSalvato: (t: Trattamento, nuovo: boolean) => void;
  menu: VoceMenu[];
}) {
  const [f, setF] = useState<Modulo>(() => daTrattamento(null, ''));
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const set = <K extends keyof Modulo>(k: K, v: Modulo[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!inModifica) return;
    setF(daTrattamento(trattamento, categorie[0]?.id ?? ''));
    setErrore('');
  }, [inModifica, trattamento?.id]);

  const durata = parseInt(f.durata, 10);
  const prezzo = f.prezzo.trim() === '' ? 0 : Number(f.prezzo.replace(',', '.'));
  const mancano = [
    !f.nome.trim() && 'il nome',
    !f.categoria_id && 'la categoria',
    !(durata > 0) && 'la durata',
    !(prezzo >= 0) && 'un prezzo valido',
  ].filter(Boolean) as string[];

  const salva = async () => {
    setSalvando(true);
    setErrore('');
    const dati = {
      nome: f.nome.trim(), categoria_id: f.categoria_id, descrizione: f.descrizione.trim(),
      durata_minuti: durata, prezzo_listino: prezzo, attivo: f.attivo,
      note_operative: f.note_operative.trim(), controindicazioni: f.controindicazioni.trim(), attrezzature_richieste: f.attrezzature.trim(),
    };
    try {
      const t = trattamento
        ? await trattamentiService.updateTrattamento(trattamento.id, dati)
        : await trattamentiService.createTrattamento(dati);
      onSalvato(t, !trattamento);
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || 'Il trattamento non è stato salvato.');
    } finally {
      setSalvando(false);
    }
  };

  if (inModifica) {
    const allOra = durata > 0 && prezzo > 0 ? (prezzo / durata) * 60 : 0;
    return (
      <Scheda
        inModifica
        immagine={<IconaScheda icon={Scissors} />}
        titolo={f.nome.trim() || (trattamento ? 'Senza nome' : 'Nuovo trattamento')}
        sotto={trattamento ? 'Modifica la scheda' : 'Entra nel listino e si può prenotare subito.'}
        mancano={mancano}
        salvando={salvando}
        errore={errore}
        onSalva={salva}
        onAnnulla={onAnnulla}
      >
        <Gruppo titolo="Il trattamento">
          <Campo label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Pulizia viso profonda" autoFocus /></Campo>
          <Campo label="Categoria">
            <Select value={f.categoria_id} onChange={(e) => set('categoria_id', e.target.value)}>
              <option value="">Scegli…</option>
              {categorie.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Select>
          </Campo>
          <Campo label="Descrizione"><Textarea rows={2} value={f.descrizione} onChange={(e) => set('descrizione', e.target.value)} /></Campo>
        </Gruppo>
        <Gruppo titolo="Durata e prezzo" aiuto={allOra > 0 ? `Rende circa ${euro(allOra)} all'ora.` : undefined}>
          <Campo label="Durata in minuti"><Input type="number" min={1} step={5} value={f.durata} onChange={(e) => set('durata', e.target.value)} /></Campo>
          <Campo label="Prezzo in euro"><Input type="number" min={0} step={0.5} value={f.prezzo} onChange={(e) => set('prezzo', e.target.value)} placeholder="0" /></Campo>
          <CampoSi label="Prenotabile" aiuto="Spento, resta in archivio ma non si può prenotare." checked={f.attivo} onChange={(v) => set('attivo', v)} />
        </Gruppo>
        <Gruppo titolo="Per chi lo esegue" aiuto="Le controindicazioni compaiono quando lo prenoti.">
          <Campo label="Note operative"><Textarea rows={2} value={f.note_operative} onChange={(e) => set('note_operative', e.target.value)} /></Campo>
          <Campo label="Controindicazioni"><Textarea rows={2} value={f.controindicazioni} onChange={(e) => set('controindicazioni', e.target.value)} /></Campo>
          <Campo label="Attrezzature"><Textarea rows={2} value={f.attrezzature} onChange={(e) => set('attrezzature', e.target.value)} /></Campo>
        </Gruppo>
      </Scheda>
    );
  }

  if (!trattamento) return null;
  const categoria = categorie.find((c) => c.id === trattamento.categoria_id)?.nome ?? trattamento.categoria_nome;
  const allOra = trattamento.prezzo_listino && trattamento.durata_minuti ? (trattamento.prezzo_listino / trattamento.durata_minuti) * 60 : 0;

  return (
    <Scheda
      immagine={<IconaScheda icon={Scissors} />}
      titolo={trattamento.nome}
      sotto={[categoria || 'Senza categoria', !trattamento.attivo && 'Non prenotabile'].filter(Boolean).join(' · ')}
      azioni={
        <>
          <Button variant="secondary" size="sm" onClick={onModifica}><Pencil size={14} aria-hidden />Modifica</Button>
          <MenuAzioni voci={menu} />
        </>
      }
    >
      {trattamento.controindicazioni && <p className="scheda-avviso">Controindicazioni: {trattamento.controindicazioni}</p>}
      <Gruppo titolo="Il trattamento">
        {trattamento.descrizione && <Riga label="Descrizione">{trattamento.descrizione}</Riga>}
      </Gruppo>
      <Gruppo titolo="Durata e prezzo">
        <Riga label="Durata">{trattamento.durata_minuti} minuti</Riga>
        <Riga label="Prezzo">{trattamento.prezzo_listino ? euro(trattamento.prezzo_listino) : 'Non indicato'}</Riga>
        {allOra > 0 && <Riga label="Rende all'ora">{euro(allOra)}</Riga>}
        <Riga label="Prenotabile">{trattamento.attivo ? 'Sì' : 'No'}</Riga>
      </Gruppo>
      <Gruppo titolo="Per chi lo esegue">
        {trattamento.note_operative && <Riga label="Note operative">{trattamento.note_operative}</Riga>}
        {trattamento.controindicazioni && <Riga label="Controindicazioni">{trattamento.controindicazioni}</Riga>}
        {trattamento.attrezzature_richieste && <Riga label="Attrezzature">{trattamento.attrezzature_richieste}</Riga>}
      </Gruppo>
      <p className="text-[13px] px-0.5" style={{ color: 'var(--color-text-muted)' }}>
        Codice {trattamento.codice} · aggiunto il {dataEstesa(trattamento.created_at)} · ultima modifica il {dataEstesa(trattamento.updated_at)}
      </p>
    </Scheda>
  );
}
