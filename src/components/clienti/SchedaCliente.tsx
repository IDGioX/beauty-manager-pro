import React, { useEffect, useState } from 'react';
import { Pencil, Phone, MessageCircle, Mail, CalendarPlus } from 'lucide-react';
import { Scheda, Gruppo, Riga, Campo, CampoSi, Iniziali, MenuAzioni, VoceMenu, dataEstesa, emailValida } from '../ui/Scheda';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { Segmented } from '../ui/Segmented';
import { clientiService } from '../../services/clienti';
import type { Cliente } from '../../types/cliente';

const TIPI_PELLE = ['Normale', 'Secca', 'Grassa', 'Mista', 'Sensibile', 'Disidratata', 'Matura'];

const vuota = {
  nome: '', cognome: '', data_nascita: '', cellulare: '', email: '', indirizzo: '',
  consenso_whatsapp: true, consenso_email: false, consenso_marketing: false,
  tipo_pelle: '', allergie: '', patologie: '', note_estetiche: '', fonte_acquisizione: '', note: '',
};
type Modulo = typeof vuota;

const daCliente = (c: Cliente): Modulo => ({
  nome: c.nome, cognome: c.cognome, data_nascita: c.data_nascita?.slice(0, 10) ?? '',
  cellulare: c.cellulare ?? '', email: c.email ?? '', indirizzo: c.indirizzo ?? '',
  consenso_whatsapp: Boolean(c.consenso_whatsapp), consenso_email: Boolean(c.consenso_email), consenso_marketing: Boolean(c.consenso_marketing),
  tipo_pelle: c.tipo_pelle ?? '', allergie: c.allergie ?? '', patologie: c.patologie ?? '',
  note_estetiche: c.note_estetiche ?? '', fonte_acquisizione: c.fonte_acquisizione ?? '', note: c.note ?? '',
});

// Testo vuoto alla creazione = non fornito (una data vuota non è una data); in modifica "" svuota il campo
const oNiente = (v: string) => (v.trim() ? v.trim() : undefined);

const eta = (d: string | null) => {
  if (!d) return null;
  const n = new Date(d), oggi = new Date();
  let anni = oggi.getFullYear() - n.getFullYear();
  if (oggi.getMonth() < n.getMonth() || (oggi.getMonth() === n.getMonth() && oggi.getDate() < n.getDate())) anni--;
  return anni;
};

const giorniAlCompleanno = (d: string | null) => {
  if (!d) return null;
  const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
  const n = new Date(d);
  const prossimo = new Date(oggi.getFullYear(), n.getMonth(), n.getDate());
  if (prossimo < oggi) prossimo.setFullYear(prossimo.getFullYear() + 1);
  return Math.round((prossimo.getTime() - oggi.getTime()) / 86400000);
};

const siNo = (v: boolean) => (v ? 'Sì' : 'No');

export function SchedaCliente({ cliente, inModifica, onModifica, onAnnulla, onSalvata, menu, onPrenota, panoramica }: {
  cliente: Cliente | null; // null = nuova cliente
  inModifica: boolean;
  onModifica: () => void;
  onAnnulla: () => void;
  onSalvata: (c: Cliente, nuova: boolean) => void;
  menu: VoceMenu[];
  onPrenota?: (c: Cliente) => void;
  panoramica?: React.ReactNode;
}) {
  const [f, setF] = useState<Modulo>(vuota);
  const [vista, setVista] = useState<'panoramica' | 'scheda'>('panoramica');
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const [toccati, setToccati] = useState<Record<string, boolean>>({});
  const set = <K extends keyof Modulo>(k: K, v: Modulo[K]) => setF((x) => ({ ...x, [k]: v }));
  const tocca = (k: string) => () => setToccati((t) => ({ ...t, [k]: true }));

  // Ogni volta che si entra in modifica si riparte dai dati salvati
  useEffect(() => {
    if (!inModifica) return;
    setF(cliente ? daCliente(cliente) : vuota);
    setErrore('');
    setToccati({});
  }, [inModifica, cliente?.id]);
  useEffect(() => setVista('panoramica'), [cliente?.id]);

  const mailOk = emailValida(f.email);
  const mancano = [
    !f.nome.trim() && 'il nome',
    !f.cognome.trim() && 'il cognome',
    !f.cellulare.trim() && !f.email.trim() && 'un contatto (cellulare o email)',
    !mailOk && "un'email valida",
  ].filter(Boolean) as string[];

  const salva = async () => {
    setSalvando(true);
    setErrore('');
    const profilo = {
      indirizzo: f.indirizzo.trim(), tipo_pelle: f.tipo_pelle, allergie: f.allergie.trim(), patologie: f.patologie.trim(),
      note_estetiche: f.note_estetiche.trim(), fonte_acquisizione: f.fonte_acquisizione.trim(),
    };
    try {
      let c: Cliente;
      if (cliente) {
        c = await clientiService.updateCliente(cliente.id, {
          nome: f.nome.trim(), cognome: f.cognome.trim(), data_nascita: f.data_nascita,
          cellulare: f.cellulare.trim(), email: f.email.trim(), note: f.note.trim(),
          consenso_whatsapp: f.consenso_whatsapp, consenso_email: f.consenso_email, consenso_marketing: f.consenso_marketing,
          ...profilo,
        });
      } else {
        c = await clientiService.createCliente({
          nome: f.nome.trim(), cognome: f.cognome.trim(), data_nascita: oNiente(f.data_nascita),
          cellulare: oNiente(f.cellulare), email: oNiente(f.email), note: oNiente(f.note),
          consenso_whatsapp: f.consenso_whatsapp, consenso_email: f.consenso_email, consenso_marketing: f.consenso_marketing, consenso_sms: false,
        });
        // Indirizzo e profilo estetico non sono nella creazione del backend: li aggiungo subito dopo
        if (Object.values(profilo).some(Boolean)) {
          c = await clientiService.updateCliente(c.id, Object.fromEntries(Object.entries(profilo).map(([k, v]) => [k, oNiente(v)])));
        }
      }
      onSalvata(c, !cliente);
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || 'La cliente non è stata salvata.');
    } finally {
      setSalvando(false);
    }
  };

  // ─── Modifica e creazione: le stesse sezioni della lettura, i valori diventano campi ───
  if (inModifica) {
    const nome = `${f.nome.trim()} ${f.cognome.trim()}`.trim();
    return (
      <Scheda
        inModifica
        immagine={<Iniziali testo={(f.nome.charAt(0) + f.cognome.charAt(0)).trim()} />}
        titolo={nome || (cliente ? 'Senza nome' : 'Nuova cliente')}
        sotto={cliente ? 'Modifica la scheda' : 'Bastano nome, cognome e un contatto; il resto si può aggiungere dopo.'}
        mancano={mancano}
        salvando={salvando}
        errore={errore}
        onSalva={salva}
        onAnnulla={onAnnulla}
      >
        <Gruppo titolo="Anagrafica">
          <Campo label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus /></Campo>
          <Campo label="Cognome"><Input value={f.cognome} onChange={(e) => set('cognome', e.target.value)} /></Campo>
          <Campo label="Data di nascita" aiuto="Per gli auguri"><Input type="date" value={f.data_nascita} onChange={(e) => set('data_nascita', e.target.value)} /></Campo>
        </Gruppo>
        <Gruppo titolo="Contatti" aiuto="Almeno uno tra cellulare ed email.">
          <Campo label="Cellulare"><Input type="tel" value={f.cellulare} onChange={(e) => set('cellulare', e.target.value)} placeholder="333 123 4567" /></Campo>
          <Campo label="Email" errore={toccati.email && !mailOk ? 'Controlla l’indirizzo: manca la @ o il dominio' : undefined}>
            <Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} onBlur={tocca('email')} placeholder="nome@esempio.it" />
          </Campo>
          <Campo label="Indirizzo"><Input value={f.indirizzo} onChange={(e) => set('indirizzo', e.target.value)} placeholder="Via, numero civico, città" /></Campo>
        </Gruppo>
        <Gruppo titolo="Consensi" aiuto="Messaggi e promozioni partono solo con il suo consenso.">
          <CampoSi label="Promemoria e messaggi su WhatsApp" checked={f.consenso_whatsapp} onChange={(v) => set('consenso_whatsapp', v)} />
          <CampoSi label="Messaggi via email" checked={f.consenso_email} onChange={(v) => set('consenso_email', v)} />
          <CampoSi label="Promozioni e auguri" checked={f.consenso_marketing} onChange={(v) => set('consenso_marketing', v)} />
        </Gruppo>
        <Gruppo titolo="Profilo estetico" aiuto="Allergie e patologie compaiono in evidenza a ogni prenotazione.">
          <Campo label="Tipo di pelle">
            <Select value={f.tipo_pelle} onChange={(e) => set('tipo_pelle', e.target.value)}>
              <option value="">Non indicato</option>
              {TIPI_PELLE.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Campo>
          <Campo label="Allergie"><Textarea rows={2} value={f.allergie} onChange={(e) => set('allergie', e.target.value)} placeholder="Nichel, profumi…" /></Campo>
          <Campo label="Patologie"><Textarea rows={2} value={f.patologie} onChange={(e) => set('patologie', e.target.value)} /></Campo>
          <Campo label="Note estetiche"><Textarea rows={2} value={f.note_estetiche} onChange={(e) => set('note_estetiche', e.target.value)} /></Campo>
        </Gruppo>
        <Gruppo titolo="Altro">
          <Campo label="Come ci ha conosciuto"><Input value={f.fonte_acquisizione} onChange={(e) => set('fonte_acquisizione', e.target.value)} placeholder="Passaparola, Instagram…" /></Campo>
          <Campo label="Note"><Textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} /></Campo>
        </Gruppo>
      </Scheda>
    );
  }

  if (!cliente) return null;

  // ─── Lettura ───
  const anni = eta(cliente.data_nascita);
  const compleanno = giorniAlCompleanno(cliente.data_nascita);
  const sotto = [
    !cliente.attivo && 'Disattivata',
    anni !== null && `${anni} anni`,
    compleanno === 0 ? 'Compie gli anni oggi' : compleanno !== null && compleanno <= 14 ? `Compie gli anni tra ${compleanno} giorni` : null,
  ].filter(Boolean).join(' · ');
  const whatsapp = cliente.cellulare && cliente.consenso_whatsapp ? `https://wa.me/${cliente.cellulare.replace(/\D/g, '').replace(/^0/, '39')}` : null;

  return (
    <Scheda
      immagine={<Iniziali testo={cliente.nome.charAt(0) + cliente.cognome.charAt(0)} />}
      titolo={`${cliente.nome} ${cliente.cognome}`}
      sotto={sotto || undefined}
      azioni={
        <>
          <Button variant="secondary" size="sm" onClick={onModifica}><Pencil size={14} aria-hidden />Modifica</Button>
          <MenuAzioni voci={menu} />
        </>
      }
      barra={
        <>
          {onPrenota && cliente.attivo && <Button size="sm" onClick={() => onPrenota(cliente)}><CalendarPlus size={14} aria-hidden />Prenota</Button>}
          {cliente.cellulare && <a href={`tel:${cliente.cellulare}`} className="btn btn-secondary btn-sm"><Phone size={14} aria-hidden />Chiama</a>}
          {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm"><MessageCircle size={14} aria-hidden />WhatsApp</a>}
          {cliente.email && cliente.consenso_email && <a href={`mailto:${cliente.email}`} className="btn btn-secondary btn-sm"><Mail size={14} aria-hidden />Email</a>}
          {panoramica && (
            <Segmented
              size="sm"
              label="Cosa mostrare"
              className="ml-auto"
              value={vista}
              onChange={setVista}
              options={[{ value: 'panoramica', label: 'Panoramica' }, { value: 'scheda', label: 'Scheda' }]}
            />
          )}
        </>
      }
    >
      {cliente.allergie && <p className="scheda-avviso">Allergie: {cliente.allergie}</p>}

      {panoramica && vista === 'panoramica' ? panoramica : (
        <>
          <Gruppo titolo="Anagrafica">
            {cliente.data_nascita && <Riga label="Data di nascita">{dataEstesa(cliente.data_nascita)}</Riga>}
          </Gruppo>
          <Gruppo titolo="Contatti">
            {cliente.cellulare && <Riga label="Cellulare">{cliente.cellulare}</Riga>}
            {cliente.email && <Riga label="Email">{cliente.email}</Riga>}
            {cliente.indirizzo && <Riga label="Indirizzo">{cliente.indirizzo}</Riga>}
          </Gruppo>
          <Gruppo titolo="Consensi">
            <Riga label="WhatsApp">{siNo(cliente.consenso_whatsapp)}</Riga>
            <Riga label="Email">{siNo(cliente.consenso_email)}</Riga>
            <Riga label="Promozioni e auguri">{siNo(cliente.consenso_marketing)}</Riga>
          </Gruppo>
          <Gruppo titolo="Profilo estetico">
            {cliente.tipo_pelle && <Riga label="Tipo di pelle">{cliente.tipo_pelle}</Riga>}
            {cliente.allergie && <Riga label="Allergie">{cliente.allergie}</Riga>}
            {cliente.patologie && <Riga label="Patologie">{cliente.patologie}</Riga>}
            {cliente.note_estetiche && <Riga label="Note estetiche">{cliente.note_estetiche}</Riga>}
          </Gruppo>
          <Gruppo titolo="Altro">
            {cliente.fonte_acquisizione && <Riga label="Come ci ha conosciuto">{cliente.fonte_acquisizione}</Riga>}
            {cliente.note && <Riga label="Note">{cliente.note}</Riga>}
          </Gruppo>
          <p className="text-[13px] px-0.5" style={{ color: 'var(--color-text-muted)' }}>
            Aggiunta il {dataEstesa(cliente.created_at)} · ultima modifica il {dataEstesa(cliente.updated_at)}
          </p>
        </>
      )}
    </Scheda>
  );
}
