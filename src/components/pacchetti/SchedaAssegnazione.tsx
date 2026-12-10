import React, { useEffect, useId, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { Scheda, Gruppo, Campo, CampoSi, IconaScheda, euro } from '../ui/Scheda';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { Segmented } from '../ui/Segmented';
import { pacchettiService, PacchettoConTrattamenti, PacchettoCliente } from '../../services/pacchetti';
import { clientiService } from '../../services/clienti';
import type { Cliente } from '../../types/cliente';
import { TIPI_PAGAMENTO, TipoPagamento } from './SchedaPacchetto';

const oggiISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// "Assegna un pacchetto": nasce nel pannello destro come le altre schede, dal catalogo o dalla cliente
export function SchedaAssegnazione({ pacchetti, clienteIniziale, pacchettoIniziale, giaAssegnati, onAnnulla, onAssegnato }: {
  pacchetti: PacchettoConTrattamenti[];
  clienteIniziale?: string;
  pacchettoIniziale?: string;
  giaAssegnati: (clienteId: string) => PacchettoCliente[];
  onAnnulla: () => void;
  onAssegnato: (pc: PacchettoCliente) => void;
}) {
  const iniziale = pacchetti.find((p) => p.id === pacchettoIniziale);
  const [clienteId, setClienteId] = useState(clienteIniziale ?? '');
  const [pacchettoId, setPacchettoId] = useState(pacchettoIniziale ?? '');
  const [dataInizio, setDataInizio] = useState(oggiISO());
  const [personalizzato, setPersonalizzato] = useState(false);
  const [importo, setImporto] = useState(iniziale ? String(iniziale.prezzo_totale) : '');
  const [tipo, setTipo] = useState<TipoPagamento>(iniziale?.tipo_pagamento ?? 'anticipo');
  const [note, setNote] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const idPagamento = useId();

  const p = pacchetti.find((x) => x.id === pacchettoId);
  const totale = personalizzato ? Number(importo.replace(',', '.')) : p?.prezzo_totale ?? 0;
  const doppione = !!clienteId && !!pacchettoId && giaAssegnati(clienteId).some((x) => x.pacchetto_id === pacchettoId && x.stato === 'attivo');
  const mancano = [!clienteId && 'la cliente', !pacchettoId && 'il pacchetto', personalizzato && !(totale >= 0 && importo.trim()) && 'il prezzo concordato'].filter(Boolean) as string[];

  const scegliPacchetto = (id: string) => {
    const nuovo = pacchetti.find((x) => x.id === id);
    setPacchettoId(id);
    if (nuovo) { setTipo(nuovo.tipo_pagamento); setImporto(String(nuovo.prezzo_totale)); }
  };

  const salva = async () => {
    setSalvando(true);
    setErrore('');
    try {
      const pc = await pacchettiService.assegnaPacchetto({
        pacchetto_id: pacchettoId, cliente_id: clienteId, data_inizio: dataInizio || undefined,
        importo_totale: totale, tipo_pagamento: tipo, note: note.trim() || undefined,
      });
      onAssegnato(pc);
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || 'Il pacchetto non è stato assegnato.');
    } finally {
      setSalvando(false);
    }
  };

  const riepilogo = p
    ? [`${p.num_sedute} sedute`, tipo === 'per_seduta' && `${euro(totale / Math.max(1, p.num_sedute))} a seduta`, totale !== p.prezzo_totale && `a catalogo ${euro(p.prezzo_totale)}`].filter(Boolean).join(' · ')
    : '';

  return (
    <Scheda
      inModifica
      immagine={<IconaScheda icon={UserPlus} />}
      titolo={p ? `${p.nome} · ${euro(totale || 0)}` : 'Assegna un pacchetto'}
      sotto="Le sedute si collegano agli appuntamenti quando li prenoti."
      mancano={mancano}
      salvando={salvando}
      errore={errore}
      onSalva={salva}
      onAnnulla={onAnnulla}
      testoSalva="Assegna"
    >
      <Gruppo titolo="Cliente e pacchetto" aiuto={doppione ? 'Ha già questo pacchetto attivo: assegnandolo ne apri un secondo.' : riepilogo || undefined}>
        <Campo label="Cliente"><CercaCliente value={clienteId} onChange={setClienteId} /></Campo>
        <Campo label="Pacchetto">
          <Select value={pacchettoId} onChange={(e) => scegliPacchetto(e.target.value)}>
            <option value="">Scegli il pacchetto</option>
            {pacchetti.filter((x) => x.attivo).map((x) => (
              <option key={x.id} value={x.id}>{x.nome} · {euro(x.prezzo_totale)} · {x.num_sedute} sedute</option>
            ))}
          </Select>
        </Campo>
      </Gruppo>
      <Gruppo titolo="Prezzo e pagamento">
        <Campo label="Inizia il"><Input type="date" value={dataInizio} onChange={(e) => setDataInizio(e.target.value)} /></Campo>
        <CampoSi label="Prezzo diverso da quello a catalogo" checked={personalizzato} onChange={(v) => { setPersonalizzato(v); if (p) setImporto(String(p.prezzo_totale)); }} />
        {personalizzato && (
          <Campo label="Prezzo concordato" aiuto="In euro"><Input type="number" min={0} step={0.5} value={importo} onChange={(e) => setImporto(e.target.value)} /></Campo>
        )}
        <div className="scheda-riga" style={{ alignItems: 'center' }}>
          <span id={idPagamento} className="scheda-etichetta">Come si paga</span>
          <Segmented label="Come si paga" value={tipo} onChange={setTipo} options={TIPI_PAGAMENTO} />
        </div>
        <Campo label="Note"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Campo>
      </Gruppo>
    </Scheda>
  );
}

// Campo di ricerca della cliente: scrivi, scegli dall'elenco, la scelta resta come valore con la ✕ per cambiarla
function CercaCliente({ value, onChange, id, ...aria }: { value: string; onChange: (id: string) => void; id?: string } & React.AriaAttributes) {
  const [testo, setTesto] = useState('');
  const [risultati, setRisultati] = useState<Cliente[]>([]);
  const [scelta, setScelta] = useState<Cliente | null>(null);
  const [aperto, setAperto] = useState(false);

  useEffect(() => {
    if (!value) { setScelta(null); return; }
    if (scelta?.id !== value) clientiService.getCliente(value).then(setScelta).catch(() => {});
  }, [value]);

  useEffect(() => {
    if (!testo.trim()) { setRisultati([]); return; }
    const t = setTimeout(() => {
      clientiService.getClienti(testo, 10).then((r) => { setRisultati(r); setAperto(true); }).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [testo]);

  if (scelta) {
    return (
      <div className="field flex items-center gap-2">
        <span id={id} className="text-[15px] flex-1 truncate">{scelta.nome} {scelta.cognome}</span>
        <button type="button" className="icon-button w-6 h-6" aria-label="Cambia cliente" onClick={() => { setScelta(null); onChange(''); }}><X size={13} /></button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input
        id={id}
        {...aria}
        type="text"
        className="field"
        autoComplete="off"
        placeholder="Cerca per nome o cognome"
        value={testo}
        onChange={(e) => setTesto(e.target.value)}
        onFocus={() => risultati.length > 0 && setAperto(true)}
        onBlur={() => setTimeout(() => setAperto(false), 150)}
      />
      {aperto && risultati.length > 0 && (
        <div role="listbox" className="glass absolute z-50 left-0 right-0 mt-1 rounded-xl p-1 max-h-56 overflow-y-auto animate-glass-in">
          {risultati.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={false}
              className="menu-item"
              onMouseDown={() => { setScelta(c); onChange(c.id); setTesto(''); setAperto(false); }}
            >
              {c.cognome} {c.nome}
              {c.cellulare && <span className="ml-auto text-[13px]" style={{ color: 'var(--color-text-muted)' }}>{c.cellulare}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
