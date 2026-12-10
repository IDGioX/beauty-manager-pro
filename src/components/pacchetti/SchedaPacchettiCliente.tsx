import { Fragment, useEffect, useState } from 'react';
import { UserPlus, Pencil, EyeOff, Eye, Trash2, ChevronRight } from 'lucide-react';
import { Scheda, Riga, Campo, Iniziali, MenuAzioni, dataEstesa, euro } from '../ui/Scheda';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Segmented } from '../ui/Segmented';
import { pacchettiService, PacchettoCliente, PacchettoSeduta, PacchettoPagamento } from '../../services/pacchetti';
import { toast } from '../../stores/toastStore';
import type { Cliente } from '../../types/cliente';
import { nomeTipoPagamento } from './SchedaPacchetto';

type Filtro = 'attivo' | 'completato' | 'annullato' | 'tutti';
const STATI: Record<string, string> = { attivo: 'In corso', completato: 'Completato', sospeso: 'Sospeso', annullato: 'Annullato' };
const STATI_APPUNTAMENTO: Record<string, string> = {
  prenotato: 'prenotata', confermato: 'confermata', in_corso: 'in corso', completato: 'fatta', annullato: 'appuntamento annullato', no_show: 'non si è presentata',
};
const giorno = (d: string) => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const numero = (v: string) => Number(v.replace(',', '.'));

// Pallini delle sedute: pieni le fatte, chiari le saltate; oltre 15 sedute una barra
function Avanzamento({ fatte, totali, sedute }: { fatte: number; totali: number; sedute: PacchettoSeduta[] }) {
  if (totali > 15) {
    return (
      <span className="inline-flex items-center gap-2 w-full max-w-[220px]">
        <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--fill-1)' }}>
          <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (fatte / totali) * 100)}%`, background: 'var(--color-success)' }} />
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      {Array.from({ length: totali }, (_, i) => {
        const s = sedute.find((x) => x.numero_seduta === i + 1)?.stato ?? (i < fatte ? 'completata' : 'pianificata');
        return <span key={i} className="w-2 h-2 rounded-full" style={{ background: s === 'completata' ? 'var(--color-success)' : s === 'saltata' ? 'var(--color-warning)' : 'var(--fill-1)' }} />;
      })}
    </span>
  );
}

export function SchedaPacchettiCliente({ cliente, pacchetti, seduteMap, onAssegna, onAggiorna, onSalvaAssegnazione, onAnnullaAssegnazione, onRiattiva, onElimina, onPagaSeduta }: {
  cliente: Cliente;
  pacchetti: PacchettoCliente[];
  seduteMap: Map<string, PacchettoSeduta[]>;
  onAssegna: () => void;
  onAggiorna: () => void;
  onSalvaAssegnazione: (pcId: string, importo: number, note: string) => Promise<void>;
  onAnnullaAssegnazione: (pc: PacchettoCliente) => void;
  onRiattiva: (pc: PacchettoCliente) => void;
  onElimina: (pc: PacchettoCliente) => void;
  onPagaSeduta: (sedutaId: string, importo: number) => Promise<void>;
}) {
  const conta = (s: string) => pacchetti.filter((p) => p.stato === s).length;
  const [filtro, setFiltro] = useState<Filtro>(conta('attivo') ? 'attivo' : 'tutti');
  const [pagamenti, setPagamenti] = useState<Map<string, PacchettoPagamento[]>>(new Map());
  const [modifica, setModifica] = useState<{ id: string; importo: string; note: string } | null>(null);
  const [paga, setPaga] = useState<{ id: string; importo: string } | null>(null); // id del pacchetto o della seduta
  const [occupato, setOccupato] = useState(false);

  useEffect(() => { setFiltro(conta('attivo') ? 'attivo' : 'tutti'); setModifica(null); setPaga(null); }, [cliente.id]);

  // Lo storico dei pagamenti serve solo a chi paga in anticipo o a rate
  useEffect(() => {
    pacchetti.filter((p) => p.tipo_pagamento !== 'per_seduta').forEach((p) => {
      pacchettiService.getPagamentiPacchetto(p.id).then((r) => setPagamenti((m) => new Map(m).set(p.id, r))).catch(() => {});
    });
  }, [pacchetti]);

  const visibili = filtro === 'tutti' ? pacchetti : pacchetti.filter((p) => p.stato === filtro);
  const sotto = [
    conta('attivo') && `${conta('attivo')} in corso`,
    conta('completato') && `${conta('completato')} complet${conta('completato') === 1 ? 'ato' : 'ati'}`,
    conta('annullato') && `${conta('annullato')} annullat${conta('annullato') === 1 ? 'o' : 'i'}`,
  ].filter(Boolean).join(' · ') || 'Nessun pacchetto';

  const registraPagamento = async (pc: PacchettoCliente, importo: number) => {
    setOccupato(true);
    try {
      const primo = pc.tipo_pagamento === 'anticipo' && !(pagamenti.get(pc.id) ?? []).some((x) => x.tipo === 'anticipo');
      await pacchettiService.aggiungiPagamentoPacchetto(pc.id, importo, primo ? 'anticipo' : 'pagamento');
      setPagamenti(new Map(pagamenti).set(pc.id, await pacchettiService.getPagamentiPacchetto(pc.id)));
      setPaga(null);
      onAggiorna();
    } catch (e) {
      toast.fromError('Pagamento non registrato', e);
    } finally {
      setOccupato(false);
    }
  };

  // Riga con un importo da scrivere e Registra: per i pagamenti del pacchetto e delle singole sedute.
  // Funzione e non componente: definita qui dentro, React la rimonterebbe a ogni tasto e il campo perderebbe il fuoco
  const rigaPagamento = (id: string, label: string, suggerito: number, onConferma: (n: number) => void) =>
    paga?.id === id ? (
      <form className="scheda-riga" style={{ alignItems: 'center' }} onSubmit={(e) => { e.preventDefault(); if (numero(paga.importo) > 0) onConferma(numero(paga.importo)); }}>
        <span className="scheda-etichetta">{label}</span>
        <span className="flex items-center gap-2">
          <span className="w-[140px] shrink-0"><Input type="number" min={0} step={0.5} aria-label="Importo in euro" value={paga.importo} onChange={(e) => setPaga({ id, importo: e.target.value })} autoFocus /></span>
          <Button type="submit" size="sm" loading={occupato} disabled={!(numero(paga.importo) > 0)}>Registra</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setPaga(null)}>Annulla</Button>
        </span>
      </form>
    ) : (
      <div className="scheda-riga" style={{ alignItems: 'center' }}>
        <span className="scheda-etichetta">{label}</span>
        <span><Button variant="secondary" size="sm" onClick={() => setPaga({ id, importo: suggerito > 0 ? String(Math.round(suggerito * 100) / 100) : '' })}>Registra un pagamento</Button></span>
      </div>
    );

  return (
    <Scheda
      immagine={<Iniziali testo={cliente.nome.charAt(0) + cliente.cognome.charAt(0)} />}
      titolo={`${cliente.nome} ${cliente.cognome}`}
      sotto={sotto}
      azioni={<Button size="sm" onClick={onAssegna}><UserPlus size={14} aria-hidden />Assegna pacchetto</Button>}
      barra={pacchetti.length > 0 && (
        <Segmented
          size="sm"
          label="Quali pacchetti"
          value={filtro}
          onChange={setFiltro}
          options={[
            { value: 'attivo', label: `In corso ${conta('attivo')}` },
            { value: 'completato', label: `Completati ${conta('completato')}` },
            { value: 'annullato', label: `Annullati ${conta('annullato')}` },
            { value: 'tutti', label: `Tutti ${pacchetti.length}` },
          ]}
        />
      )}
    >
      {visibili.length === 0 && (
        <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Nessun pacchetto {filtro === 'tutti' ? '' : STATI[filtro].toLowerCase()}.</p>
      )}

      {visibili.map((pc) => {
        const sedute = seduteMap.get(pc.id) ?? [];
        const storico = pagamenti.get(pc.id) ?? [];
        const attivo = pc.stato === 'attivo';
        const inModifica = modifica?.id === pc.id;
        const aSeduta = pc.sedute_totali > 0 ? pc.importo_totale / pc.sedute_totali : 0;
        const voci = [
          ...(attivo ? [{ label: 'Modifica prezzo e note', icon: Pencil, onClick: () => setModifica({ id: pc.id, importo: String(pc.importo_totale), note: pc.note ?? '' }) }] : []),
          ...(attivo || pc.stato === 'sospeso' ? [{ label: 'Annulla il pacchetto', icon: EyeOff, onClick: () => onAnnullaAssegnazione(pc) }] : []),
          ...(pc.stato === 'annullato' ? [{ label: 'Riattiva', icon: Eye, onClick: () => onRiattiva(pc) }] : []),
          { label: 'Elimina', icon: Trash2, onClick: () => onElimina(pc), pericolosa: true },
        ];

        return (
          <section key={pc.id} aria-label={pc.pacchetto_nome}>
            <div className="flex items-center gap-2 px-0.5 pb-1.5">
              <h3 className="flex-1 min-w-0 truncate text-[15px] font-semibold">{pc.pacchetto_nome}</h3>
              <span className="text-[13px]" style={{ color: attivo ? 'var(--color-text-secondary)' : 'var(--color-text-muted)' }}>{STATI[pc.stato] ?? pc.stato}</span>
              {!inModifica && <MenuAzioni voci={voci} />}
            </div>

            {inModifica ? (
              <form className="scheda-gruppo" onSubmit={async (e) => {
                e.preventDefault();
                setOccupato(true);
                try { await onSalvaAssegnazione(pc.id, numero(modifica.importo), modifica.note.trim()); setModifica(null); } finally { setOccupato(false); }
              }}>
                <Campo label="Prezzo concordato" aiuto="In euro">
                  <Input type="number" min={0} step={0.5} value={modifica.importo} onChange={(e) => setModifica({ ...modifica, importo: e.target.value })} autoFocus />
                </Campo>
                <Campo label="Note"><Textarea rows={2} value={modifica.note} onChange={(e) => setModifica({ ...modifica, note: e.target.value })} /></Campo>
                <div className="scheda-riga flex justify-end gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => setModifica(null)}>Annulla</Button>
                  <Button type="submit" size="sm" loading={occupato} disabled={!(numero(modifica.importo) >= 0 && modifica.importo.trim())}>Salva</Button>
                </div>
              </form>
            ) : (
              <div className="scheda-gruppo">
                <Riga label="Sedute">
                  <span className="inline-flex items-center gap-2.5 flex-wrap">
                    <Avanzamento fatte={pc.sedute_completate} totali={pc.sedute_totali} sedute={sedute} />
                    <span className="tabular">{pc.sedute_completate} di {pc.sedute_totali}</span>
                  </span>
                </Riga>
                <Riga label="Pagato">
                  <span className="tabular">{euro(pc.importo_pagato)} di {euro(pc.importo_totale)}</span>
                  <span style={{ color: pc.importo_rimanente <= 0 ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                    {pc.importo_totale > 0 && (pc.importo_rimanente <= 0 ? ' · saldato' : ` · mancano ${euro(pc.importo_rimanente)}`)}
                  </span>
                </Riga>
                <Riga label="Come si paga">{nomeTipoPagamento(pc.tipo_pagamento)}{pc.tipo_pagamento === 'per_seduta' && aSeduta > 0 ? ` · ${euro(aSeduta)} a seduta` : ''}</Riga>
                {pc.data_inizio && <Riga label="Dal">{dataEstesa(pc.data_inizio)}</Riga>}
                {pc.note && <Riga label="Note">{pc.note}</Riga>}
                {storico.map((x) => (
                  <Riga key={x.id} label={`${x.tipo === 'anticipo' ? 'Anticipo' : 'Pagamento'} del ${giorno(x.created_at)}`}><span className="tabular">{euro(x.importo)}</span></Riga>
                ))}
                {attivo && pc.tipo_pagamento !== 'per_seduta' && pc.importo_rimanente > 0 && (
                  rigaPagamento(pc.id, pc.tipo_pagamento === 'anticipo' && storico.length === 0 ? 'Anticipo' : 'Nuovo pagamento', pc.importo_rimanente, (n) => registraPagamento(pc, n))
                )}
              </div>
            )}

            {/* Le sedute: stato preso dall'appuntamento collegato, con il link per aprirlo */}
            {!inModifica && sedute.length > 0 && (
              <div className="scheda-gruppo mt-3">
                {sedute.map((s) => {
                  const quando = s.appuntamento_data ? giorno(s.appuntamento_data) : s.data_prevista ? `prevista il ${giorno(s.data_prevista)}` : '';
                  const stato = s.stato === 'completata' ? 'fatta' : s.stato === 'saltata' ? 'saltata'
                    : s.appuntamento_stato ? STATI_APPUNTAMENTO[s.appuntamento_stato] ?? s.appuntamento_stato : 'da prenotare';
                  const pagabile = attivo && pc.tipo_pagamento === 'per_seduta' && s.stato !== 'saltata' && !(s.importo_pagato > 0);
                  if (pagabile && paga?.id === s.id) {
                    return (
                      <Fragment key={s.id}>
                        {rigaPagamento(s.id, `Seduta ${s.numero_seduta}`, aSeduta, async (n) => { setOccupato(true); try { await onPagaSeduta(s.id, n); setPaga(null); } finally { setOccupato(false); } })}
                      </Fragment>
                    );
                  }
                  return (
                    <div key={s.id} className="scheda-riga" style={{ alignItems: 'center' }}>
                      <span className="scheda-etichetta">Seduta {s.numero_seduta}</span>
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="flex-1 min-w-0 truncate text-[15px]">
                          {[quando, stato].filter(Boolean).join(' · ')}
                          {s.importo_pagato > 0 && <span style={{ color: 'var(--color-text-muted)' }}> · pagata {euro(s.importo_pagato)}</span>}
                        </span>
                        {pagabile && <Button variant="secondary" size="sm" onClick={() => setPaga({ id: s.id, importo: aSeduta > 0 ? String(Math.round(aSeduta * 100) / 100) : '' })}>Registra</Button>}
                        {s.appuntamento_id && (
                          <button
                            type="button"
                            className="icon-button w-7 h-7"
                            aria-label={`Apri l'appuntamento della seduta ${s.numero_seduta}`}
                            title="Apri l'appuntamento"
                            onClick={() => window.dispatchEvent(new CustomEvent('navigateToPage', { detail: { appuntamentoId: s.appuntamento_id } }))}
                          >
                            <ChevronRight size={15} />
                          </button>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </Scheda>
  );
}
