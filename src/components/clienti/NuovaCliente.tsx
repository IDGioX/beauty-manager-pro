import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { PaginaModulo, SezioneModulo, RigaRiepilogo, PaginaFatto } from '../ui/PaginaModulo';
import { clientiService } from '../../services/clienti';
import type { Cliente } from '../../types/cliente';

export const TIPI_PELLE = ['Normale', 'Secca', 'Grassa', 'Mista', 'Sensibile', 'Disidratata', 'Matura'];

const vuota = {
  nome: '', cognome: '', data_nascita: '', cellulare: '', email: '', indirizzo: '', note: '',
  consenso_whatsapp: true, consenso_email: false, consenso_marketing: false,
  tipo_pelle: '', allergie: '', patologie: '', fonte_acquisizione: '',
};

// Testo vuoto = non fornito: il backend lo tratterebbe come un valore (e una data vuota non è una data)
const oNiente = (v: string) => (v.trim() ? v.trim() : undefined);

export const NuovaCliente: React.FC<{
  onAnnulla: () => void;
  onApri: (c: Cliente) => void;
  onPrenota: (c: Cliente) => void;
}> = ({ onAnnulla, onApri, onPrenota }) => {
  const [f, setF] = useState(vuota);
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const [creata, setCreata] = useState<Cliente | null>(null);
  const set = <K extends keyof typeof vuota>(k: K, v: (typeof vuota)[K]) => setF((x) => ({ ...x, [k]: v }));

  const nomeCompleto = `${f.nome.trim()} ${f.cognome.trim()}`.trim();
  const mancano = [
    !f.nome.trim() && 'il nome',
    !f.cognome.trim() && 'il cognome',
    !f.cellulare.trim() && !f.email.trim() && 'un contatto (cellulare o email)',
  ].filter(Boolean) as string[];
  const elenco = (v: string[]) => (v.length > 1 ? `${v.slice(0, -1).join(', ')} e ${v[v.length - 1]}` : v[0]);

  const salva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mancano.length) { setErrore(`Manca ${elenco(mancano)}.`); return; }
    setSalvando(true);
    setErrore('');
    try {
      let c = await clientiService.createCliente({
        nome: f.nome.trim(),
        cognome: f.cognome.trim(),
        data_nascita: oNiente(f.data_nascita),
        cellulare: oNiente(f.cellulare),
        email: oNiente(f.email),
        note: oNiente(f.note),
        consenso_whatsapp: f.consenso_whatsapp,
        consenso_email: f.consenso_email,
        consenso_marketing: f.consenso_marketing,
        consenso_sms: false,
      });
      // Indirizzo e profilo estetico non sono nella creazione del backend: li aggiungo subito dopo
      if (f.indirizzo.trim() || f.tipo_pelle || f.allergie.trim() || f.patologie.trim() || f.fonte_acquisizione.trim()) {
        c = await clientiService.updateCliente(c.id, {
          indirizzo: oNiente(f.indirizzo),
          tipo_pelle: f.tipo_pelle || undefined,
          allergie: oNiente(f.allergie),
          patologie: oNiente(f.patologie),
          fonte_acquisizione: oNiente(f.fonte_acquisizione),
        });
      }
      setCreata(c);
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || 'La cliente non è stata salvata.');
    } finally {
      setSalvando(false);
    }
  };

  if (creata) {
    return (
      <PaginaFatto
        titolo={`${creata.nome} ${creata.cognome} è tra le tue clienti`}
        azioni={
          <>
            <Button onClick={() => onPrenota(creata)}>Prenota il primo appuntamento</Button>
            <Button variant="secondary" onClick={() => onApri(creata)}>Apri la scheda</Button>
            <Button variant="ghost" onClick={onAnnulla}>Fatto</Button>
          </>
        }
      >
        {creata.allergie
          ? <>Le allergie ({creata.allergie}) compariranno in evidenza ogni volta che la prenoti.</>
          : <>Quando la prenoti, ritrovi qui contatti e consensi per mandarle il promemoria.</>}
      </PaginaFatto>
    );
  }

  return (
    <PaginaModulo
      indietro={{ testo: 'Clienti', onClick: onAnnulla }}
      titolo="Nuova cliente"
      sotto="Bastano nome, cognome e un contatto; il resto si può completare dopo."
      onSubmit={salva}
      riepilogo={
        <>
          <p className="text-[17px] font-semibold truncate">{nomeCompleto || 'Nome e cognome'}</p>
          <div className="flex flex-col gap-2 pt-1">
            <RigaRiepilogo label="Cellulare">{f.cellulare || '–'}</RigaRiepilogo>
            <RigaRiepilogo label="Email">{f.email || '–'}</RigaRiepilogo>
            <RigaRiepilogo label="WhatsApp">{f.consenso_whatsapp ? 'Sì' : 'No'}</RigaRiepilogo>
            <RigaRiepilogo label="Promozioni">{f.consenso_marketing ? 'Sì' : 'No'}</RigaRiepilogo>
          </div>
          {f.allergie.trim() && (
            <p className="text-[13px] font-medium px-2.5 py-1.5 rounded-lg" style={{ background: 'color-mix(in srgb, var(--color-danger) 12%, var(--card-bg))', color: 'var(--color-danger)' }}>
              Allergia: {f.allergie.trim()}
            </p>
          )}
          {mancano.length > 0 && (
            <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>Manca {elenco(mancano)}.</p>
          )}
        </>
      }
      azioni={
        <>
          {errore && (
            <p role="alert" className="flex items-start gap-2 text-sm font-medium" style={{ color: 'var(--color-danger)' }}>
              <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden /> {errore}
            </p>
          )}
          <Button type="submit" size="lg" loading={salvando} className="w-full">Salva la cliente</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={onAnnulla}>Annulla</Button>
        </>
      }
    >
      <SezioneModulo titolo="Anagrafica">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input label="Nome" value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus required />
          <Input label="Cognome" value={f.cognome} onChange={(e) => set('cognome', e.target.value)} required />
          <Input label="Data di nascita" type="date" value={f.data_nascita} onChange={(e) => set('data_nascita', e.target.value)} helperText="Per gli auguri" />
        </div>
      </SezioneModulo>

      <SezioneModulo titolo="Contatti" aiuto="Almeno uno tra cellulare ed email.">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input label="Cellulare" type="tel" value={f.cellulare} onChange={(e) => set('cellulare', e.target.value)} placeholder="333 123 4567" />
          <Input label="Email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
        </div>
        <Input label="Indirizzo" value={f.indirizzo} onChange={(e) => set('indirizzo', e.target.value)} placeholder="Via, numero civico, città" />
      </SezioneModulo>

      <SezioneModulo titolo="Consensi" aiuto="Messaggi e promozioni partono solo con il suo consenso.">
        <div className="flex flex-col gap-2.5">
          {([
            ['consenso_whatsapp', 'Promemoria e messaggi su WhatsApp'],
            ['consenso_email', 'Messaggi via email'],
            ['consenso_marketing', 'Promozioni e auguri'],
          ] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input type="checkbox" className="w-4 h-4" checked={f[k]} onChange={(e) => set(k, e.target.checked)} />
              {label}
            </label>
          ))}
        </div>
      </SezioneModulo>

      <SezioneModulo titolo="Profilo estetico" aiuto="Facoltativo. Allergie e patologie compaiono in evidenza a ogni prenotazione.">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Select label="Tipo di pelle" value={f.tipo_pelle} onChange={(e) => set('tipo_pelle', e.target.value)}>
            <option value="">Non indicato</option>
            {TIPI_PELLE.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Input label="Come ci ha conosciuto" value={f.fonte_acquisizione} onChange={(e) => set('fonte_acquisizione', e.target.value)} placeholder="Passaparola, Instagram…" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Textarea label="Allergie" rows={2} value={f.allergie} onChange={(e) => set('allergie', e.target.value)} placeholder="Nichel, profumi…" />
          <Textarea label="Patologie" rows={2} value={f.patologie} onChange={(e) => set('patologie', e.target.value)} />
        </div>
        <Textarea label="Note" rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
      </SezioneModulo>
    </PaginaModulo>
  );
};
