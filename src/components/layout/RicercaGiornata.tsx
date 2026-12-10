import React, { useEffect, useState } from 'react';
import { CalendarDays, CalendarPlus, Cake, Clock, Sun, Sunrise, CalendarRange, MessageCircle, Mail, PackageCheck } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { clientiService } from '../../services/clienti';
import { dashboardService } from '../../services/dashboard';
import { operatriciService } from '../../services/operatrici';
import { aziendaService, OrarioCentro } from '../../services/azienda';
import type { Cliente } from '../../types/cliente';
import type { AppuntamentoWithDetails, Operatrice } from '../../types/agenda';
import { Periodo, piuGiorni } from '../../utils/giorni';
import { fasceApertura, buchiLiberi, orario, Fascia } from '../../utils/orariLiberi';

// Nella ricerca, un giorno scritto a parole ("oggi", "domani", "venerdì", "12/12") diventa la giornata:
// in testa il riepilogo, poi un gruppo per tema (appuntamenti, orari liberi, promemoria, sedute, compleanni).
// Ogni riga si apre con Invio e porta dove serve, già pronta.

export interface Voce {
  chiave: string;
  gruppo: string;
  titolo: string;
  sotto?: string;
  dopo?: string;
  icona: React.ReactNode;
  scorciatoia?: string;
  apri: () => void;
}

interface SedutaPrevista {
  seduta_id: string;
  numero_seduta: number;
  sedute_totali: number;
  pacchetto_nome: string;
  cliente_id: string;
  cliente_nome: string;
  cliente_cognome: string;
  data_prevista: string;
}

export interface Giornata {
  chiave: string;
  appuntamenti: AppuntamentoWithDetails[];
  compleanni: Cliente[];
  clienti: Map<string, Cliente>; // per sapere se una cliente vuole i promemoria e su quale canale
  operatori: Operatrice[];
  orario: OrarioCentro | null; // orari del centro per quel giorno della settimana
  sedute: SedutaPrevista[];
  incasso: number | null; // solo per i giorni passati degli ultimi 7, con le stesse regole della Dashboard
}

export interface Azioni {
  apriAgenda: () => void;
  nuovoAppuntamento: () => void;
  apriAppuntamento: (id: string) => void;
  apriCliente: (id: string) => void;
  prenotaAlle: (inizio: Date, operatriceId: string) => void;
  prenotaPerCliente: (giorno: Date, clienteId: string) => void;
  mandaPromemoria: (appuntamentoId: string, canale: 'whatsapp' | 'email') => void;
}

const STATI: Record<string, string> = {
  prenotato: 'da confermare', confermato: 'confermato', in_corso: 'in corso', completato: 'fatto', no_show: 'non si è presentata',
};
const ora = (iso: string) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const giornoCorto = (d: Date) => d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
const isoLocale = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const minutiDi = (d: Date) => d.getHours() * 60 + d.getMinutes();
const durata = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}` : `${min} min`);
const MOD = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl ';
const euro = (n: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const Pallino = ({ colore }: { colore: string }) => <span className="w-2.5 h-2.5 rounded-full" style={{ background: colore }} />;

// Il giorno del periodo in cui la cliente compie gli anni, se c'è
function compleannoNel(dataNascita: string, p: Periodo): Date | null {
  const n = new Date(dataNascita);
  for (let i = 0; i < p.giorni; i++) {
    const d = piuGiorni(p.da, i);
    if (d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) return d;
  }
  return null;
}

export function useGiornata(periodo: Periodo | null): { giornata: Giornata | null; ricarica: () => void } {
  const chiave = periodo ? `${periodo.da.getTime()}-${periodo.giorni}` : '';
  const [dati, setDati] = useState<Giornata | null>(null);
  const [giro, setGiro] = useState(0);

  useEffect(() => {
    if (!periodo) { setDati(null); return; }
    let vivo = true;
    const t = setTimeout(async () => {
      const passato = periodo.giorni === 1 && periodo.da <= new Date();
      const [apps, clienti, grafici, operatori, orari, sedute] = await Promise.all([
        // Stesso intervallo dell'agenda: dalla mezzanotte all'ultimo millisecondo del giorno
        invoke<AppuntamentoWithDetails[]>('get_appuntamenti_by_date_range', {
          dataInizio: periodo.da.toISOString(),
          dataFine: new Date(periodo.a.getTime() - 1).toISOString(),
        }).catch(() => [] as AppuntamentoWithDetails[]),
        clientiService.getClienti().catch(() => [] as Cliente[]),
        passato ? dashboardService.getChartData().catch(() => null) : Promise.resolve(null),
        operatriciService.getOperatrici(false).catch(() => [] as Operatrice[]),
        aziendaService.getOrariCentro().catch(() => [] as OrarioCentro[]),
        invoke<SedutaPrevista[]>('get_sedute_previste', { dataInizio: isoLocale(periodo.da), dataFine: isoLocale(periodo.a) })
          .catch(() => [] as SedutaPrevista[]),
      ]);
      if (!vivo) return;
      const dentro = (iso: string) => { const d = new Date(iso); return d >= periodo.da && d < periodo.a; };
      setDati({
        chiave,
        appuntamenti: apps.filter((a) => a.stato !== 'annullato' && dentro(a.data_ora_inizio))
          .sort((a, b) => a.data_ora_inizio.localeCompare(b.data_ora_inizio)),
        compleanni: clienti.filter((c) => c.attivo && c.data_nascita && compleannoNel(c.data_nascita, periodo)),
        clienti: new Map(clienti.map((c) => [c.id, c])),
        operatori,
        orario: orari.find((o) => o.giorno === (periodo.da.getDay() + 6) % 7) ?? null, // 0 = lunedì
        sedute,
        incasso: grafici?.fatturato_giornaliero.find((g) => g.data === isoLocale(periodo.da))?.importo ?? null,
      });
    }, 120);
    return () => { vivo = false; clearTimeout(t); };
  }, [chiave, giro]);

  return { giornata: dati?.chiave === chiave ? dati : null, ricarica: () => setGiro((n) => n + 1) };
}

// Buchi di almeno mezz'ora per ogni operatrice; per oggi a partire da adesso, per i giorni passati niente
function liberi(p: Periodo, g: Giornata): { op: Operatrice; buchi: Fascia[] }[] {
  if (p.giorni !== 1 || p.a <= new Date()) return [];
  const aperture = fasceApertura(g.orario);
  const adesso = new Date();
  const dal = p.da <= adesso ? Math.ceil(minutiDi(adesso) / 15) * 15 : 0;
  return g.operatori.map((op) => ({
    op,
    buchi: buchiLiberi(aperture, g.appuntamenti
      .filter((a) => a.operatrice_id === op.id && a.stato !== 'no_show')
      .map((a) => ({ da: minutiDi(new Date(a.data_ora_inizio)), a: minutiDi(new Date(a.data_ora_fine)) })), dal),
  }));
}

// Promemoria che si possono ancora mandare: appuntamenti futuri, non ancora avvisati, con un canale consentito
function daAvvisare(g: Giornata): { a: AppuntamentoWithDetails; canale: 'whatsapp' | 'email' }[] {
  const adesso = new Date();
  return g.appuntamenti.flatMap((a) => {
    if (a.reminder_inviato || (a.stato !== 'prenotato' && a.stato !== 'confermato') || new Date(a.data_ora_inizio) <= adesso) return [];
    const c = g.clienti.get(a.cliente_id);
    const canale = c?.consenso_whatsapp && (c.cellulare || a.cliente_cellulare) ? 'whatsapp' as const
      : c?.consenso_email && c.email ? 'email' as const : null;
    return canale ? [{ a, canale }] : [];
  });
}

// Riga di riepilogo sotto il titolo: quello che serve sapere della giornata a colpo d'occhio
export function riepilogo(p: Periodo, g: Giornata | null): string {
  if (!g) return 'Carico la giornata…';
  const n = g.appuntamenti.length;
  const daConfermare = g.appuntamenti.filter((a) => a.stato === 'prenotato' && new Date(a.data_ora_inizio) > new Date()).length;
  const operatori = new Set(g.appuntamenti.map((a) => a.operatrice_id)).size;
  const avvisi = daAvvisare(g).length;
  const chiuso = p.giorni === 1 && g.orario && !g.orario.attivo;
  return [
    chiuso && 'Centro chiuso',
    n ? `${n} appuntament${n === 1 ? 'o' : 'i'}` : 'Nessun appuntamento',
    daConfermare > 0 && `${daConfermare} da confermare`,
    operatori > 0 && p.giorni === 1 && `${operatori} operator${operatori === 1 ? 'e' : 'i'} al lavoro`,
    avvisi > 0 && `${avvisi} promemoria da mandare`,
    g.incasso != null && g.incasso > 0 && `incassati ${euro(g.incasso)}`,
    g.compleanni.length > 0 && `${g.compleanni.length} compleann${g.compleanni.length === 1 ? 'o' : 'i'}`,
  ].filter(Boolean).join(' · ');
}

export function vociGiornata(p: Periodo, g: Giornata | null, fa: Azioni): Voce[] {
  const settimana = p.giorni > 1;
  const futuro = p.a > new Date();
  const voci: Voce[] = [
    { chiave: 'agenda', gruppo: 'Azioni', titolo: settimana ? "Apri l'agenda della settimana" : "Apri l'agenda di questo giorno", icona: <CalendarDays size={16} />, scorciatoia: `${MOD}⏎`, apri: fa.apriAgenda },
  ];
  if (!settimana && futuro) voci.push({ chiave: 'nuovo', gruppo: 'Azioni', titolo: 'Nuovo appuntamento in questo giorno', icona: <CalendarPlus size={16} />, apri: fa.nuovoAppuntamento });
  if (!g) return voci;

  // Appuntamenti
  const MAX = 12;
  const gApp = `Appuntamenti · ${g.appuntamenti.length}`;
  g.appuntamenti.slice(0, MAX).forEach((a) => voci.push({
    chiave: `app-${a.id}`,
    gruppo: gApp,
    titolo: `${settimana ? `${giornoCorto(new Date(a.data_ora_inizio))} · ` : ''}${ora(a.data_ora_inizio)}  ${a.cliente_nome} ${a.cliente_cognome}`.trim(),
    sotto: [a.trattamento_nome, a.operatrice_nome].filter(Boolean).join(' · '),
    dopo: STATI[a.stato] ?? a.stato,
    icona: <Clock size={16} />,
    apri: () => fa.apriAppuntamento(a.id),
  }));
  if (g.appuntamenti.length > MAX) {
    voci.push({ chiave: 'altri', gruppo: gApp, titolo: `Gli altri ${g.appuntamenti.length - MAX} in agenda`, icona: <CalendarDays size={16} />, apri: fa.apriAgenda });
  }

  // Orari liberi: Invio prenota nel primo buco di quell'operatrice
  const conBuchi = liberi(p, g).filter((x) => x.buchi.length > 0);
  conBuchi.forEach(({ op, buchi }) => {
    const totale = buchi.reduce((s, b) => s + b.a - b.da, 0);
    const primo = buchi[0];
    voci.push({
      chiave: `lib-${op.id}`,
      gruppo: 'Orari liberi',
      titolo: `${op.nome} ${op.cognome}`.trim(),
      sotto: buchi.slice(0, 4).map((b) => `${orario(b.da)}–${orario(b.a)}`).join(' · ') + (buchi.length > 4 ? ` e altri ${buchi.length - 4}` : ''),
      dopo: durata(totale),
      icona: <Pallino colore={op.colore_agenda} />,
      apri: () => fa.prenotaAlle(new Date(p.da.getFullYear(), p.da.getMonth(), p.da.getDate(), Math.floor(primo.da / 60), primo.da % 60), op.id),
    });
  });

  // Promemoria da mandare: Invio apre WhatsApp o la mail già scritti e lo segna come mandato
  const avvisi = daAvvisare(g);
  avvisi.forEach(({ a, canale }) => voci.push({
    chiave: `pro-${a.id}`,
    gruppo: `Promemoria da mandare · ${avvisi.length}`,
    titolo: `${settimana ? `${giornoCorto(new Date(a.data_ora_inizio))} · ` : ''}${ora(a.data_ora_inizio)}  ${a.cliente_nome} ${a.cliente_cognome}`.trim(),
    sotto: `${canale === 'whatsapp' ? 'Su WhatsApp' : 'Per email'} · ${a.trattamento_nome}`,
    dopo: 'manda',
    icona: canale === 'whatsapp' ? <MessageCircle size={16} /> : <Mail size={16} />,
    apri: () => fa.mandaPromemoria(a.id, canale),
  }));

  // Sedute dei pacchetti previste e non ancora prenotate: Invio apre la prenotazione per quella cliente
  g.sedute.forEach((s) => voci.push({
    chiave: `sed-${s.seduta_id}`,
    gruppo: `Sedute da prenotare · ${g.sedute.length}`,
    titolo: `${s.cliente_nome} ${s.cliente_cognome}`.trim(),
    sotto: `${settimana ? `${giornoCorto(new Date(s.data_prevista))} · ` : ''}${s.pacchetto_nome} · seduta ${s.numero_seduta} di ${s.sedute_totali}`,
    dopo: 'prenota',
    icona: <PackageCheck size={16} />,
    apri: () => fa.prenotaPerCliente(settimana ? new Date(s.data_prevista) : p.da, s.cliente_id),
  }));

  // Compleanni
  g.compleanni.forEach((c) => {
    const quando = compleannoNel(c.data_nascita!, p)!;
    const anni = quando.getFullYear() - new Date(c.data_nascita!).getFullYear();
    voci.push({
      chiave: `cmp-${c.id}`,
      gruppo: `Compleanni · ${g.compleanni.length}`,
      titolo: `${c.nome} ${c.cognome}`,
      sotto: [settimana && giornoCorto(quando), anni > 0 && anni < 120 && `compie ${anni} anni`].filter(Boolean).join(' · ') || undefined,
      icona: <Cake size={16} />,
      apri: () => fa.apriCliente(c.id),
    });
  });
  return voci;
}

// A campo vuoto la ricerca suggerisce i giorni: così si scopre che si può scrivere "domani"
export function suggerimenti(scegli: (testo: string) => void): Voce[] {
  const gruppo = 'Prova a scrivere un giorno';
  return [
    { chiave: 's-oggi', gruppo, titolo: 'Oggi', icona: <Sun size={16} />, scorciatoia: `${MOD}T`, apri: () => scegli('oggi') },
    { chiave: 's-domani', gruppo, titolo: 'Domani', sotto: 'Appuntamenti, orari liberi, promemoria da mandare', icona: <Sunrise size={16} />, apri: () => scegli('domani') },
    { chiave: 's-sett', gruppo, titolo: 'Questa settimana', sotto: 'Anche "venerdì", "12/12", "settimana prossima"', icona: <CalendarRange size={16} />, apri: () => scegli('settimana') },
  ];
}

// Gruppi di voci con le stesse righe dei risultati della ricerca; la voce scelta con le frecce resta evidenziata
export function ElencoVoci({ voci, selezionata, onScegli }: { voci: Voce[]; selezionata: number; onScegli: (i: number) => void }) {
  return (
    <>
      {voci.map((v, i) => (
        <React.Fragment key={v.chiave}>
          {(i === 0 || voci[i - 1].gruppo !== v.gruppo) && (
            <div className="px-2.5 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>{v.gruppo}</div>
          )}
          <button
            type="button"
            role="option"
            aria-selected={selezionata === i}
            onClick={() => onScegli(i)}
            className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 ${selezionata === i ? 'bg-[var(--fill-1)]' : ''} hover:bg-[var(--fill-2)]`}
          >
            <span className="w-8 h-8 rounded-full grid place-items-center shrink-0" style={{ background: 'var(--fill-2)', color: 'var(--color-primary)' }} aria-hidden>{v.icona}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate tabular" style={{ whiteSpace: 'pre' }}>{v.titolo}</span>
              {v.sotto && <span className="block text-xs truncate tabular" style={{ color: 'var(--color-text-muted)' }}>{v.sotto}</span>}
            </span>
            {v.dopo && <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>{v.dopo}</span>}
            {v.scorciatoia && <kbd className="text-xs shrink-0 px-1.5 rounded-md" style={{ background: 'var(--fill-2)', color: 'var(--color-text-muted)', fontFamily: 'inherit' }}>{v.scorciatoia}</kbd>}
          </button>
        </React.Fragment>
      ))}
    </>
  );
}
