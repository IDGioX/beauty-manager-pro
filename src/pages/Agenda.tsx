import React, { useEffect, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import resourceTimeGridPlugin from '@fullcalendar/resource-timegrid';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin, { EventResizeDoneArg } from '@fullcalendar/interaction';
import itLocale from '@fullcalendar/core/locales/it';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Filter, X, FileDown, AlertTriangle, Check, XCircle, UserX, Plus, Ticket, Timer, AlertCircle } from 'lucide-react';
import { Segmented } from '../components/ui/Segmented';
import { useAgendaStore } from '../stores/agendaStore';
import { AppuntamentoModal } from '../components/agenda/AppuntamentoModal';
import { ExportModal } from '../components/agenda/ExportModal';
import { WeekViewCalendar } from '../components/agenda/WeekViewCalendar';
import { Button } from '../components/ui/Button';
import { pacchettiService, type SedutaConPacchetto } from '../services/pacchetti';
import { aziendaService, type OrarioCentro } from '../services/azienda';
import { toast } from '../stores/toastStore';
import type { AppuntamentoWithDetails } from '../types/agenda';
import type { EventClickArg, DateSelectArg, EventDropArg } from '@fullcalendar/core';
import { usePageAction } from '../utils/pageAction';

interface AgendaProps {
  openAppuntamentoId?: string | null;
  onAppuntamentoOpened?: () => void;
}

export const Agenda: React.FC<AgendaProps> = ({ openAppuntamentoId, onAppuntamentoOpened }) => {
  const calendarRef = useRef<FullCalendar>(null);

  const {
    operatrici,
    appuntamenti,
    selectedDate,
    selectedOperatriciIds,
    viewMode,
    isLoading,
    loadOperatrici,
    loadAppuntamenti,
    aggiornaStatiAutomatici,
    setSelectedDate,
    setSelectedOperatrici,
    setViewMode,
    openCreateModal,
    openEditModal,
    openEditModalById,
    updateAppuntamento,
    isModalOpen,
  } = useAgendaStore();

  // Il pannello dell'appuntamento stringe la griglia: FullCalendar ricalcola le colonne solo se glielo si dice
  useEffect(() => {
    const id = requestAnimationFrame(() => calendarRef.current?.getApi().updateSize());
    return () => cancelAnimationFrame(id);
  }, [isModalOpen]);

  const [showExportModal, setShowExportModal] = useState(false);
  const [showOperatriciFilter, setShowOperatriciFilter] = useState(false);
  const [showInattive, setShowInattive] = useState(false);
  const [pendingAppuntamenti, setPendingAppuntamenti] = useState<AppuntamentoWithDetails[]>([]);
  const [showPendingPopup, setShowPendingPopup] = useState(false);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  // Tiene traccia dei giorni già controllati per non riaprire il popup navigando via e tornando
  const checkedDaysRef = useRef<Set<string>>(new Set());

  // Carica operatrici all'avvio e quando si cambia vista
  useEffect(() => {
    loadOperatrici();
  }, [viewMode, loadOperatrici]);

  // Ridimensiona FullCalendar quando la sidebar cambia (window resize)
  useEffect(() => {
    const handleResize = () => {
      calendarRef.current?.getApi()?.updateSize();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Orari centro
  const [orariCentro, setOrariCentro] = useState<OrarioCentro[]>([]);
  // Durata dello slot dalle Impostazioni › Azienda (prima era fissa a 15 minuti)
  const [slotMinuti, setSlotMinuti] = useState(15);
  useEffect(() => {
    aziendaService.getOrariCentro().then(setOrariCentro).catch(e => console.error('Errore orari centro:', e));
    aziendaService.getAzienda().then(a => setSlotMinuti(a.slot_durata_minuti)).catch(() => {});
  }, []);

  // Calcola orari per il giorno selezionato
  const dayOrario = (() => {
    try {
      if (orariCentro.length === 0) return null;
      const jsDay = selectedDate.getDay();
      const giorno = jsDay === 0 ? 6 : jsDay - 1;
      return orariCentro.find(o => o.giorno === giorno) || null;
    } catch { return null; }
  })();
  const isCentroClosed = dayOrario ? !dayOrario.attivo : false;

  // Minuti di apertura del giorno, tolta la pausa: base della percentuale "pieno" di ogni operatore
  const minuti = (t: string | null) => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const minutiApertura = dayOrario?.attivo && dayOrario.mattina_inizio
    ? Math.max(0, minuti(dayOrario.pomeriggio_fine ?? dayOrario.mattina_fine) - minuti(dayOrario.mattina_inizio)
        - (dayOrario.mattina_fine && dayOrario.pomeriggio_inizio ? minuti(dayOrario.pomeriggio_inizio) - minuti(dayOrario.mattina_fine) : 0))
    : 0;

  const slotMinTime = (() => {
    try {
      if (dayOrario?.attivo && dayOrario.mattina_inizio) {
        const [h, m] = dayOrario.mattina_inizio.split(':').map(Number);
        return `${String(Math.max(0, h - 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
      }
    } catch {}
    return '08:00:00';
  })();

  const slotMaxTime = (() => {
    try {
      if (dayOrario?.attivo) {
        const t = dayOrario.pomeriggio_fine || dayOrario.mattina_fine;
        if (t) {
          const [h, m] = t.split(':').map(Number);
          return `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
        }
      }
    } catch {}
    return '20:00:00';
  })();

  // Background events per pausa pranzo
  const pausaEvents: any[] = (() => {
    try {
      if (dayOrario?.attivo && dayOrario.mattina_fine && dayOrario.pomeriggio_inizio) {
        const dateStr = selectedDate.toISOString().slice(0, 10);
        return [{
          start: `${dateStr}T${dayOrario.mattina_fine}:00`,
          end: `${dateStr}T${dayOrario.pomeriggio_inizio}:00`,
          display: 'background',
          title: 'Pausa',
          classNames: ['fc-pausa'],
        }];
      }
    } catch {}
    return [];
  })();

  // Pulisce i filtri operatrici non più validi (es. operatore disattivato)
  useEffect(() => {
    if (operatrici.length > 0 && selectedOperatriciIds.length > 0) {
      const validOperatriciIds = operatrici.map(op => op.id);
      const cleanedSelection = selectedOperatriciIds.filter(id => validOperatriciIds.includes(id));

      // Se alcuni ID non sono più validi, aggiorna la selezione
      if (cleanedSelection.length !== selectedOperatriciIds.length) {
        setSelectedOperatrici(cleanedSelection.length === validOperatriciIds.length ? [] : cleanedSelection);
      }
    }
  }, [operatrici, selectedOperatriciIds, setSelectedOperatrici]);

  // Apri appuntamento specifico se richiesto
  useEffect(() => {
    if (openAppuntamentoId) {
      openEditModalById(openAppuntamentoId)
        .then(() => {
          onAppuntamentoOpened?.();
        })
        .catch((error) => {
          console.error('Errore apertura appuntamento:', error);
          onAppuntamentoOpened?.();
        });
    }
  }, [openAppuntamentoId, openEditModalById, onAppuntamentoOpened]);

  usePageAction<string>('agendaAction', (action) => action === 'nuovo' && openNuovo());
  usePageAction<string>('agendaNuovoPerCliente', (clienteId) => openNuovo(clienteId));

  // Carica appuntamenti quando cambia la data o la vista
  useEffect(() => {
    const loadData = async () => {
      await aggiornaStatiAutomatici();

      if (viewMode === 'day') {
        const startOfDay = new Date(selectedDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(selectedDate);
        endOfDay.setHours(23, 59, 59, 999);
        await loadAppuntamenti(startOfDay, endOfDay);
      } else if (viewMode === 'month') {
        // Vista mese: FullCalendar dayGridMonth mostra una griglia di ~6 settimane
        // che include giorni del mese precedente e successivo. Allineamo il range
        // al lunedì precedente e alla domenica successiva per coprire TUTTA la griglia.
        const firstOfMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        const lastOfMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0);
        const startDay = firstOfMonth.getDay(); // 0=dom, 1=lun, ... 6=sab
        const offsetStart = (startDay === 0 ? -6 : 1 - startDay);
        const rangeStart = new Date(firstOfMonth);
        rangeStart.setDate(firstOfMonth.getDate() + offsetStart);
        rangeStart.setHours(0, 0, 0, 0);
        const endDay = lastOfMonth.getDay();
        const offsetEnd = (endDay === 0 ? 0 : 7 - endDay);
        const rangeEnd = new Date(lastOfMonth);
        rangeEnd.setDate(lastOfMonth.getDate() + offsetEnd);
        rangeEnd.setHours(23, 59, 59, 999);
        await loadAppuntamenti(rangeStart, rangeEnd);
      } else {
        // Vista settimana: carica l'intero mese
        const startOfMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        startOfMonth.setHours(0, 0, 0, 0);
        const endOfMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0);
        endOfMonth.setHours(23, 59, 59, 999);
        await loadAppuntamenti(startOfMonth, endOfMonth);
      }
    };

    loadData();
  }, [selectedDate, viewMode]);

  // Cambia vista quando viewMode cambia
  useEffect(() => {
    const calendarApi = calendarRef.current?.getApi();
    if (calendarApi && viewMode !== 'week') {
      if (viewMode === 'day') {
        calendarApi.changeView('resourceTimeGridDay');
      } else if (viewMode === 'month') {
        calendarApi.changeView('dayGridMonth');
      }
    }
  }, [viewMode]);

  // Controlla appuntamenti non risolti (recap fine giornata)
  const wasLoadingRef = useRef(false);
  const [recapPrezzi, setRecapPrezzi] = useState<Map<string, string>>(new Map());
  const [recapSedute, setRecapSedute] = useState<Map<string, SedutaConPacchetto>>(new Map());
  const [showCompletati, setShowCompletati] = useState(false);

  useEffect(() => {
    if (isLoading) { wasLoadingRef.current = true; return; }
    if (!wasLoadingRef.current) return;
    wasLoadingRef.current = false;

    const now = new Date();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const selDay = new Date(selectedDate); selDay.setHours(0, 0, 0, 0);
    const dayKey = selDay.toISOString().slice(0, 10);

    if (checkedDaysRef.current.has(dayKey) || viewMode !== 'day') return;

    // Solo per OGGI — non per giorni passati o futuri
    const isToday = selDay.getTime() === today.getTime();
    if (!isToday) return;

    // Controlla se siamo dopo l'orario di chiusura o dopo l'ultimo appuntamento
    const chiusura = dayOrario?.pomeriggio_fine || dayOrario?.mattina_fine || '19:00';
    const [ch, cm] = chiusura.split(':').map(Number);
    const isAfterClosing = now.getHours() > ch || (now.getHours() === ch && now.getMinutes() >= cm);
    if (!isAfterClosing) return;

    const nonRisolti = appuntamenti.filter(a => a.stato === 'prenotato' || a.stato === 'in_corso');
    checkedDaysRef.current.add(dayKey);

    if (nonRisolti.length > 0) {
      setPendingAppuntamenti(nonRisolti);
      setShowPendingPopup(true);
      // Pre-compila i prezzi
      const prezziMap = new Map<string, string>();
      nonRisolti.forEach(a => { prezziMap.set(a.id, a.prezzo_applicato?.toString() || ''); });
      setRecapPrezzi(prezziMap);
      // Carica info pacchetto per ogni appuntamento
      const seduteMap = new Map<string, SedutaConPacchetto>();
      Promise.all(nonRisolti.map(a =>
        pacchettiService.getSedutaByAppuntamento(a.id).then(s => { if (s) seduteMap.set(a.id, s); }).catch(e => console.error('Errore caricamento seduta pacchetto:', e))
      )).then(() => setRecapSedute(new Map(seduteMap)));
    }
  }, [appuntamenti, selectedDate, viewMode, isLoading]);

  const handleResolvePending = async (appId: string, nuovoStato: 'completato' | 'annullato' | 'no_show') => {
    setUpdatingAppId(appId);
    try {
      // Aggiorna prezzo se modificato
      const prezzoStr = recapPrezzi.get(appId);
      const prezzo = prezzoStr ? parseFloat(prezzoStr) : undefined;
      await updateAppuntamento(appId, { stato: nuovoStato, prezzo_applicato: prezzo });
      // Completa seduta pacchetto se collegata e stato = completato
      if (nuovoStato === 'completato') {
        const seduta = recapSedute.get(appId);
        if (seduta && seduta.stato_seduta === 'pianificata') {
          await pacchettiService.completaSedutaById(seduta.seduta_id, appId);
        }
      }
      // Scollega seduta pacchetto se annullato/no_show
      if (nuovoStato === 'annullato' || nuovoStato === 'no_show') {
        try { await pacchettiService.scollegaSedutaAppuntamento(appId); } catch { /* ignora */ }
      }
      setPendingAppuntamenti(prev => {
        const remaining = prev.filter(a => a.id !== appId);
        if (remaining.length === 0) setShowPendingPopup(false);
        return remaining;
      });
    } catch (err) {
      toast.fromError('Stato non aggiornato', err);
    } finally {
      setUpdatingAppId(null);
    }
  };

  const handleResolveAllPending = async () => {
    setUpdatingAppId('bulk');
    try {
      for (const app of pendingAppuntamenti) {
        const prezzoStr = recapPrezzi.get(app.id);
        const prezzo = prezzoStr ? parseFloat(prezzoStr) : undefined;
        await updateAppuntamento(app.id, { stato: 'completato', prezzo_applicato: prezzo });
        const seduta = recapSedute.get(app.id);
        if (seduta && seduta.stato_seduta === 'pianificata') {
          await pacchettiService.completaSedutaById(seduta.seduta_id, app.id);
        }
      }
      setPendingAppuntamenti([]);
      setShowPendingPopup(false);
    } catch (err) {
      toast.fromError('Non tutti gli appuntamenti sono stati chiusi', err);
    } finally {
      setUpdatingAppId(null);
    }
  };

  const closeRecapPopup = () => {
    setShowPendingPopup(false);
    // Se ci sono ancora appuntamenti non risolti, rimuovi il giorno dal cache
    // cosi' il popup si rimostra quando l'utente torna
    if (pendingAppuntamenti.length > 0) {
      const dayKey = new Date(selectedDate).toISOString().slice(0, 10);
      checkedDaysRef.current.delete(dayKey);
    }
  };

  // Separa operatrici attive e inattive
  const operatriciAttive = operatrici.filter(op => op.attiva);
  const operatriciInattive = operatrici.filter(op => !op.attiva);

  // Operatrici da mostrare (attive + inattive se showInattive è true)
  const operatriciVisibili = showInattive
    ? [...operatriciAttive, ...operatriciInattive]
    : operatriciAttive;

  // Prepara le risorse (operatrici) per FullCalendar
  const resources = operatriciVisibili
    .filter(op => selectedOperatriciIds.length === 0 || selectedOperatriciIds.includes(op.id))
    .map((op) => {
      const suoi = appuntamenti.filter(a => a.operatrice_id === op.id && a.stato !== 'annullato' && a.stato !== 'no_show');
      const occupati = suoi.reduce((s, a) => s + (new Date(a.data_ora_fine).getTime() - new Date(a.data_ora_inizio).getTime()) / 60000, 0);
      return {
        id: op.id,
        title: op.attiva ? `${op.nome} ${op.cognome}` : `${op.nome} ${op.cognome} (inattiva)`,
        eventColor: op.attiva ? op.colore_agenda : '#9CA3AF', // Grigio per inattive
        // Intestazione di colonna come nel mockup: iniziali, appuntamenti del giorno e quanto è piena
        extendedProps: {
          colore: op.attiva ? op.colore_agenda : '#9CA3AF',
          iniziali: `${op.nome?.[0] ?? ''}${op.cognome?.[0] ?? ''}`.toUpperCase(),
          n: suoi.length,
          pieno: minutiApertura ? Math.min(100, Math.round((occupati / minutiApertura) * 100)) : null,
        },
      };
    });

  // Colonne strette (pannello aperto o tanti operatori): intestazioni in forma breve
  const colonneStrette = isModalOpen || resources.length > 4;

  // Toggle singola operatrice
  const toggleOperatrice = (id: string) => {
    if (selectedOperatriciIds.length === 0) {
      // Modalità "tutte" -> seleziona solo questa
      setSelectedOperatrici([id]);
    } else if (selectedOperatriciIds.includes(id)) {
      // È selezionata -> deseleziona
      const newSelection = selectedOperatriciIds.filter(opId => opId !== id);
      setSelectedOperatrici(newSelection.length === 0 ? [] : newSelection);
    } else {
      // Non è selezionata -> aggiungi
      const newSelection = [...selectedOperatriciIds, id];
      // Se tutte le visibili sono selezionate, torna a "mostra tutte"
      setSelectedOperatrici(newSelection.length === operatriciVisibili.length ? [] : newSelection);
    }
  };

  const selectAllOperatrici = () => {
    setSelectedOperatrici([]);
  };

  // Prepara gli eventi per FullCalendar (filtrati per operatore selezionato e visibilità inattive)
  const operatriciVisibiliIds = operatriciVisibili.map(op => op.id);
  const filteredAppuntamenti = appuntamenti
    .filter(app => operatriciVisibiliIds.includes(app.operatrice_id)) // Filtra per operatrici visibili
    .filter(app => selectedOperatriciIds.length === 0 || selectedOperatriciIds.includes(app.operatrice_id));

  const events = filteredAppuntamenti.map((app) => {
    const isAnnullato = app.stato === 'annullato';
    const isNoShow = app.stato === 'no_show';
    const isCancelled = isAnnullato || isNoShow;
    // Colore della categoria del trattamento (dal mockup); fatti e annullati diventano neutri: resta in vista ciò che manca
    const colore = app.categoria_colore || app.operatrice_colore;
    const neutro = isCancelled || app.stato === 'completato';
    return {
      id: app.id,
      resourceId: app.operatrice_id,
      title: `${isCancelled ? '✕ ' : ''}${app.cliente_nome} ${app.cliente_cognome} - ${app.trattamento_nome}`,
      classNames: [
        ...(app.omaggio ? ['fc-event-omaggio'] : []),
        ...(isAnnullato ? ['fc-event-annullato'] : []),
        ...(isNoShow ? ['fc-event-noshow'] : []),
        ...(app.stato === 'in_corso' ? ['fc-event-incorso'] : []),
      ],
      start: new Date(app.data_ora_inizio),
      end: new Date(app.data_ora_fine),
      // Come Calendario di Apple: tinta chiara, barretta piena, testo scurito nella stessa tinta
      backgroundColor: neutro ? 'var(--fill-2)' : `color-mix(in srgb, ${colore} 20%, var(--card-bg))`,
      borderColor: neutro ? 'var(--color-text-muted)' : colore,
      textColor: neutro ? 'var(--color-text-secondary)' : `color-mix(in srgb, ${colore} 50%, var(--color-text-primary))`,
      extendedProps: { appuntamento: app },
    };
  });

  const handleEventClick = async (info: EventClickArg) => {
    // Usa openEditModalById che carica i dati freschi dal backend
    // per evitare problemi di sincronizzazione dopo resize/drop
    const eventId = info.event.id;
    if (eventId) {
      await openEditModalById(eventId);
    }
  };

  const handleDateSelect = (selectInfo: DateSelectArg) => {
    let resourceId = selectInfo.resource?.id;
    if (!resourceId && resources.length > 0) {
      resourceId = resources[0].id;
    }
    if (resourceId) {
      // Un clic seleziona una sola tacca: solo un trascinamento vero decide anche la fine
      const trascinato = selectInfo.end.getTime() - selectInfo.start.getTime() > Math.max(5, slotMinuti || 15) * 60_000;
      openCreateModal(selectInfo.start, resourceId, undefined, trascinato ? selectInfo.end : undefined);
      selectInfo.view.calendar.unselect();
    }
  };

  const handleEventDrop = async (info: EventDropArg) => {
    const appuntamento = info.event.extendedProps.appuntamento;
    const newResourceId = info.event.getResources()[0]?.id;

    if (!appuntamento) return;

    try {
      await updateAppuntamento(appuntamento.id, {
        data_ora_inizio: info.event.start?.toISOString(),
        data_ora_fine: info.event.end?.toISOString(),
        operatrice_id: newResourceId || appuntamento.operatrice_id,
      });
    } catch (err) {
      info.revert();
      toast.fromError('Appuntamento non spostato', err);
    }
  };

  const handleEventResize = async (info: EventResizeDoneArg) => {
    const appuntamento = info.event.extendedProps.appuntamento;

    if (!appuntamento) return;

    try {
      await updateAppuntamento(appuntamento.id, {
        data_ora_inizio: info.event.start?.toISOString(),
        data_ora_fine: info.event.end?.toISOString(),
      });
    } catch (err) {
      info.revert();
      toast.fromError('Durata non modificata', err);
    }
  };

  const openNuovo = (clienteId?: string) => {
    const start = new Date(selectedDate);
    const now = new Date();
    if (start.toDateString() === now.toDateString()) {
      start.setHours(now.getHours(), Math.ceil((now.getMinutes() + 1) / 15) * 15, 0, 0);
    } else {
      start.setHours(9, 0, 0, 0);
    }
    openCreateModal(start, resources[0]?.id ?? '', clienteId);
  };

  const goToPrevDay = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() - 1);
    setSelectedDate(newDate);
    calendarRef.current?.getApi().gotoDate(newDate);
  };

  const goToNextDay = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + 1);
    setSelectedDate(newDate);
    calendarRef.current?.getApi().gotoDate(newDate);
  };

  const goToPrevWeek = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() - 7);
    setSelectedDate(newDate);
  };

  const goToNextWeek = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + 7);
    setSelectedDate(newDate);
  };

  const goToPrevMonth = () => {
    const newDate = new Date(selectedDate);
    newDate.setMonth(newDate.getMonth() - 1);
    setSelectedDate(newDate);
    calendarRef.current?.getApi().gotoDate(newDate);
  };

  const goToNextMonth = () => {
    const newDate = new Date(selectedDate);
    newDate.setMonth(newDate.getMonth() + 1);
    setSelectedDate(newDate);
    calendarRef.current?.getApi().gotoDate(newDate);
  };

  const goToToday = () => {
    const today = new Date();
    setSelectedDate(today);
    calendarRef.current?.getApi().gotoDate(today);
  };

  const formatDate = (date: Date) => {
    if (viewMode === 'month') {
      // Per la vista mese, mostra solo mese e anno
      return new Intl.DateTimeFormat('it-IT', {
        year: 'numeric',
        month: 'long',
      }).format(date);
    }
    if (viewMode === 'week') {
      // Per la vista settimana, mostra il range
      const weekStart = new Date(date);
      const dayOfWeek = weekStart.getDay();
      const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      weekStart.setDate(weekStart.getDate() + diff);

      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);

      const startDay = weekStart.getDate();
      const endDay = weekEnd.getDate();
      const month = weekStart.toLocaleDateString('it-IT', { month: 'long' });
      const year = weekStart.getFullYear();

      return `${startDay} - ${endDay} ${month} ${year}`;
    }
    return new Intl.DateTimeFormat('it-IT', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  };

  const handleWeekAppuntamentoClick = (app: AppuntamentoWithDetails) => {
    openEditModal(app);
  };

  const handleWeekDateClick = (date: Date) => {
    setSelectedDate(date);
    setViewMode('day');
  };

  // Conta operatrici visibili (solo quelle effettivamente mostrate)
  const visibleOperatriciCount = selectedOperatriciIds.length === 0
    ? operatriciVisibili.length
    : selectedOperatriciIds.filter(id => operatriciVisibili.some(op => op.id === id)).length;

  return (
    <>

      {/* Recap fine giornata */}
      {showPendingPopup && pendingAppuntamenti.length > 0 && (() => {
        const completati = appuntamenti.filter(a => a.stato === 'completato');
        const annullati = appuntamenti.filter(a => a.stato === 'annullato' || a.stato === 'no_show');
        const totalGiornata = appuntamenti.length;
        const isBulkUpdating = updatingAppId === 'bulk';

        return (
          <>
            <div className="glass-backdrop fixed inset-0 z-[100]" onClick={closeRecapPopup} />
            <div className="fixed inset-0 z-[101] overflow-y-auto pointer-events-none">
              <div className="min-h-full flex items-start justify-center p-4 pt-[6vh]">
                <div className="pointer-events-auto relative w-full max-w-xl rounded-sheet glass-thick animate-glass-in" onClick={e => e.stopPropagation()}>

                  {/* Header */}
                  <div className="flex items-center gap-3 px-6 py-4 rounded-t-2xl" style={{ background: 'color-mix(in srgb, var(--color-warning) 12%, var(--card-bg))', borderBottom: '1px solid var(--glass-border)' }}>
                    <CalendarIcon size={20} style={{ color: 'var(--color-primary)' }} />
                    <div className="flex-1">
                      <h3 className="text-[15px] font-semibold" style={{ color: 'var(--color-text-primary)' }}>
                        Recap Giornata
                      </h3>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
                        {new Date(selectedDate).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} — {totalGiornata} appuntament{totalGiornata === 1 ? 'o' : 'i'} · {completati.length} completat{completati.length === 1 ? 'o' : 'i'} · <span style={{ color: 'var(--color-warning)' }}>{pendingAppuntamenti.length} da risolvere</span>
                      </p>
                    </div>
                    <button onClick={closeRecapPopup} className="p-1.5 rounded-lg transition-colors" style={{ color: 'var(--color-text-muted)' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-border)'; }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                      <X size={16} />
                    </button>
                  </div>

                  <div className="max-h-[60vh] overflow-y-auto">
                    {/* Da risolvere */}
                    <div className="px-6 py-4">
                      <p className="text-xs font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--color-warning)' }}>
                        <AlertTriangle size={12} /> Da risolvere ({pendingAppuntamenti.length})
                      </p>
                      <div className="space-y-3">
                        {pendingAppuntamenti.map(app => {
                          const ora = new Date(app.data_ora_inizio).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
                          const isUpdating = updatingAppId === app.id || isBulkUpdating;
                          const sedutaInfo = recapSedute.get(app.id);
                          const prezzoVal = recapPrezzi.get(app.id) || '';

                          return (
                            <div key={app.id} className="rounded-xl p-3 space-y-2.5" style={{ background: 'color-mix(in srgb, var(--glass-border) 50%, transparent)', border: '1px solid var(--glass-border)' }}>
                              {/* Info appuntamento */}
                              <div className="flex items-start justify-between">
                                <div>
                                  <p className="text-sm font-medium" style={{ color: 'var(--color-text-primary)' }}>
                                    {app.omaggio && <span className="text-xs font-bold px-1.5 py-0.5 rounded mr-1.5" style={{ background: 'color-mix(in srgb, var(--color-success) 15%, transparent)', color: 'var(--color-success)' }}>OMG</span>}
                                    {app.cliente_nome} {app.cliente_cognome}
                                  </p>
                                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
                                    {ora} · {app.trattamento_nome} · {app.operatrice_nome} {app.operatrice_cognome}
                                  </p>
                                </div>
                                <span className="text-xs px-1.5 py-0.5 rounded font-medium shrink-0" style={{ background: 'color-mix(in srgb, var(--color-warning) 15%, transparent)', color: 'var(--color-warning)' }}>
                                  {app.stato}
                                </span>
                              </div>

                              {/* Badge pacchetto */}
                              {sedutaInfo && (
                                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg" style={{ background: 'color-mix(in srgb, var(--color-primary) 6%, transparent)' }}>
                                  <span className="text-xs font-semibold" style={{ color: 'var(--color-primary)' }}>📦</span>
                                  <span className="text-xs" style={{ color: 'var(--color-text-primary)' }}>
                                    Seduta {sedutaInfo.numero_seduta}/{sedutaInfo.sedute_totali} — {sedutaInfo.pacchetto_nome}
                                  </span>
                                </div>
                              )}

                              {/* Prezzo */}
                              <div className="flex items-center gap-2">
                                <span className="text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>Prezzo €</span>
                                {sedutaInfo ? (
                                  <span className="text-xs font-medium" style={{ color: 'var(--color-success)' }}>€0 — pacchetto</span>
                                ) : (
                                  <>
                                    <input type="number" step="0.01" min="0" value={prezzoVal}
                                      onChange={e => setRecapPrezzi(prev => { const m = new Map(prev); m.set(app.id, e.target.value); return m; })}
                                      className="flex-1 px-2.5 py-1 rounded-lg text-xs"
                                      style={{ background: 'var(--input-bg, var(--card-bg))', border: prezzoVal ? '1px solid var(--glass-border)' : '1px solid color-mix(in srgb, var(--color-warning) 40%, transparent)', color: 'var(--color-text-primary)', outline: 'none', maxWidth: 120 }}
                                      placeholder="Da inserire" />
                                    {!prezzoVal && (
                                      <span className="text-xs font-medium" style={{ color: 'var(--color-warning)' }}>mancante</span>
                                    )}
                                  </>
                                )}
                              </div>

                              {/* Bottoni azione */}
                              <div className="flex gap-2">
                                <button onClick={() => handleResolvePending(app.id, 'completato')} disabled={isUpdating}
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors"
                                  style={{ background: 'color-mix(in srgb, var(--color-success) 15%, transparent)', color: 'var(--color-success)' }}
                                  onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-success) 25%, transparent)'; }}
                                  onMouseLeave={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-success) 15%, transparent)'; }}>
                                  <Check size={14} />Completato
                                </button>
                                <button onClick={() => handleResolvePending(app.id, 'annullato')} disabled={isUpdating}
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors"
                                  style={{ background: 'color-mix(in srgb, var(--color-danger) 15%, transparent)', color: 'var(--color-danger)' }}
                                  onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-danger) 25%, transparent)'; }}
                                  onMouseLeave={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-danger) 15%, transparent)'; }}>
                                  <XCircle size={14} />Annullato
                                </button>
                                <button onClick={() => handleResolvePending(app.id, 'no_show')} disabled={isUpdating}
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors"
                                  style={{ background: 'var(--glass-border)', color: 'var(--color-text-secondary)' }}
                                  onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-text-muted) 20%, transparent)'; }}
                                  onMouseLeave={e => { e.currentTarget.style.background = 'var(--glass-border)'; }}>
                                  <UserX size={14} />No Show
                                </button>
                                {(updatingAppId === app.id) && (
                                  <div className="flex items-center ml-2">
                                    <div className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: 'var(--glass-border)', borderTopColor: 'var(--color-primary)' }} />
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Completati (collassabile) */}
                    {completati.length > 0 && (
                      <div className="px-6 pb-4">
                        <button onClick={() => setShowCompletati(!showCompletati)}
                          className="w-full flex items-center justify-between py-2 text-left" style={{ borderTop: '1px solid var(--glass-border)' }}>
                          <span className="text-xs font-semibold flex items-center gap-2 pt-2" style={{ color: 'var(--color-success)' }}>
                            <Check size={12} /> Completati ({completati.length})
                          </span>
                          <span className="text-xs pt-2" style={{ color: 'var(--color-text-muted)' }}>{showCompletati ? 'nascondi' : 'mostra'}</span>
                        </button>
                        {showCompletati && (
                          <div className="space-y-1 mt-2">
                            {completati.map(app => {
                              const ora = new Date(app.data_ora_inizio).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
                              return (
                                <div key={app.id} className="flex items-center gap-3 px-3 py-1.5 rounded-lg text-xs" style={{ background: 'color-mix(in srgb, var(--color-success) 4%, transparent)' }}>
                                  <span style={{ color: 'var(--color-text-muted)' }}>{ora}</span>
                                  <span className="font-medium flex-1" style={{ color: 'var(--color-text-primary)' }}>{app.cliente_nome} {app.cliente_cognome}</span>
                                  <span style={{ color: 'var(--color-text-secondary)' }}>{app.trattamento_nome}</span>
                                  {app.prezzo_applicato != null && <span style={{ color: 'var(--color-text-muted)' }}>€{app.prezzo_applicato.toFixed(2)}</span>}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Annullati/No Show */}
                    {annullati.length > 0 && (
                      <div className="px-6 pb-4">
                        <p className="text-xs font-semibold mb-2 flex items-center gap-2" style={{ color: 'var(--color-text-muted)' }}>
                          <XCircle size={12} /> Annullati / No Show ({annullati.length})
                        </p>
                        <div className="space-y-1">
                          {annullati.map(app => {
                            const ora = new Date(app.data_ora_inizio).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
                            return (
                              <div key={app.id} className="flex items-center gap-3 px-3 py-1.5 rounded-lg text-xs" style={{ opacity: 0.6 }}>
                                <span style={{ color: 'var(--color-text-muted)' }}>{ora}</span>
                                <span className="font-medium flex-1" style={{ color: 'var(--color-text-primary)' }}>{app.cliente_nome} {app.cliente_cognome}</span>
                                <span className="text-xs px-1.5 py-0.5 rounded font-medium" style={{ background: 'color-mix(in srgb, var(--color-danger) 15%, transparent)', color: 'var(--color-danger)' }}>{app.stato}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="px-6 py-3 flex items-center justify-between rounded-b-2xl" style={{ borderTop: '1px solid var(--glass-border)' }}>
                    {pendingAppuntamenti.length > 1 && (
                      <button onClick={handleResolveAllPending} disabled={isBulkUpdating}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors"
                        style={{ background: 'color-mix(in srgb, var(--color-success) 12%, transparent)', color: 'var(--color-success)' }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-success) 22%, transparent)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--color-success) 12%, transparent)'; }}>
                        <Check size={14} />Completa tutti
                        {isBulkUpdating && <div className="w-3 h-3 border-2 rounded-full animate-spin ml-1" style={{ borderColor: 'transparent', borderTopColor: 'var(--color-success)' }} />}
                      </button>
                    )}
                    <Button variant="secondary" size="sm" onClick={closeRecapPopup}>Chiudi</Button>
                  </div>
                </div>
              </div>
            </div>
          </>
        );
      })()}

      {showExportModal && (
        <ExportModal
          onClose={() => setShowExportModal(false)}
          selectedDate={selectedDate}
          selectedOperatriciIds={selectedOperatriciIds}
          operatrici={operatrici}
        />
      )}

      <div className="flex-1 flex flex-col min-h-0 min-w-0">
        {/* Intestazione: data, vista, filtri, navigazione */}
        <div className="mb-4 flex items-end justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h2 className="text-[22px] font-bold first-letter:uppercase" style={{ letterSpacing: '-0.02em' }}>
              {formatDate(selectedDate)}
            </h2>
            <p className="text-sm mt-0.5 tabular" style={{ color: 'var(--color-text-muted)' }}>
              {visibleOperatriciCount} operator{visibleOperatriciCount === 1 ? 'e' : 'i'} · {filteredAppuntamenti.length} appuntament{filteredAppuntamenti.length === 1 ? 'o' : 'i'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Segmented
              label="Vista dell'agenda"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'day', label: 'Giorno' },
                { value: 'week', label: 'Settimana' },
                { value: 'month', label: 'Mese' },
              ]}
            />

            <div className="control-group" role="group" aria-label="Cambia data">
              <button
                onClick={viewMode === 'day' ? goToPrevDay : viewMode === 'week' ? goToPrevWeek : goToPrevMonth}
                aria-label={viewMode === 'day' ? 'Giorno precedente' : viewMode === 'week' ? 'Settimana precedente' : 'Mese precedente'}
              >
                <ChevronLeft size={17} />
              </button>
              <button onClick={goToToday}>Oggi</button>
              <button
                onClick={viewMode === 'day' ? goToNextDay : viewMode === 'week' ? goToNextWeek : goToNextMonth}
                aria-label={viewMode === 'day' ? 'Giorno successivo' : viewMode === 'week' ? 'Settimana successiva' : 'Mese successivo'}
              >
                <ChevronRight size={17} />
              </button>
            </div>

            {/* Filtro operatori */}
            <div className="relative">
              <button
                onClick={() => setShowOperatriciFilter(!showOperatriciFilter)}
                className="btn btn-secondary btn-sm"
                aria-expanded={showOperatriciFilter}
                aria-haspopup="dialog"
              >
                <Filter size={14} aria-hidden />
                Operatori
                {selectedOperatriciIds.length > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 grid place-items-center text-xs rounded-full tabular" style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
                    {selectedOperatriciIds.length}
                  </span>
                )}
              </button>

              {showOperatriciFilter && (
                <div role="dialog" aria-label="Filtra gli operatori" className="glass absolute right-0 mt-2 w-72 rounded-2xl p-1.5 z-50 animate-glass-in" style={{ transformOrigin: 'top right' }}>
                  <button onClick={selectAllOperatrici} className="menu-item justify-between" data-active={selectedOperatriciIds.length === 0}>
                    <span>Tutti gli operatori</span>
                    <span className="flex items-center gap-2 tabular" style={{ color: 'var(--color-text-muted)' }}>
                      {operatriciVisibili.length}
                      {selectedOperatriciIds.length === 0 && <Check size={15} style={{ color: 'var(--color-primary)' }} />}
                    </span>
                  </button>
                  <div className="my-1 mx-2 h-px" style={{ background: 'var(--glass-border)' }} />
                  <div className="max-h-64 overflow-y-auto">
                    {operatriciVisibili.map((op) => {
                      const isSelected = selectedOperatriciIds.length === 0 || selectedOperatriciIds.includes(op.id);
                      return (
                        <button
                          key={op.id}
                          role="menuitemcheckbox"
                          aria-checked={isSelected}
                          onClick={() => toggleOperatrice(op.id)}
                          className="menu-item"
                        >
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: op.attiva ? op.colore_agenda : 'var(--color-text-muted)' }} aria-hidden />
                          <span className="flex-1 truncate" style={{ color: isSelected ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>
                            {op.nome} {op.cognome}
                            {!op.attiva && <span className="ml-1.5 text-xs" style={{ color: 'var(--color-text-muted)' }}>inattiva</span>}
                          </span>
                          {isSelected && <Check size={15} style={{ color: 'var(--color-primary)' }} aria-hidden />}
                        </button>
                      );
                    })}
                  </div>
                  {operatriciInattive.length > 0 && (
                    <>
                      <div className="my-1 mx-2 h-px" style={{ background: 'var(--glass-border)' }} />
                      <button onClick={() => setShowInattive(!showInattive)} className="menu-item" style={{ color: 'var(--color-text-secondary)' }}>
                        {showInattive ? 'Nascondi' : 'Mostra'} le inattive ({operatriciInattive.length})
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <button onClick={() => setShowExportModal(true)} className="icon-button" aria-label="Esporta l'agenda in Excel o PDF" title="Esporta in Excel o PDF">
              <FileDown size={17} />
            </button>

            <button onClick={() => openNuovo()} className="btn btn-primary btn-sm">
              <Plus size={15} aria-hidden />
              Nuovo appuntamento
            </button>
          </div>
        </div>

        <div className="flex-1 flex gap-4 min-h-0 min-w-0">
        {/* Calendario */}
        <div className="surface flex-1 overflow-hidden flex flex-col min-w-0">
          {/* Avviso centro chiuso */}
          {isCentroClosed && viewMode === 'day' && (
            <div role="status" className="px-4 py-2.5 flex items-center gap-2 text-sm font-medium" style={{ background: 'color-mix(in srgb, var(--color-warning) 12%, var(--card-bg))', color: 'var(--color-warning)' }}>
              <AlertTriangle size={15} aria-hidden />
              Il centro è chiuso in questa giornata
            </div>
          )}
          {isLoading ? (
            <div className="h-full flex items-center justify-center">
              <div className="text-center">
                <div
                  className="w-12 h-12 rounded-full animate-spin mx-auto mb-4"
                  style={{
                    border: '4px solid color-mix(in srgb, var(--color-primary) 30%, transparent)',
                    borderTopColor: 'var(--color-primary)',
                  }}
                />
                <p style={{ color: 'var(--color-text-secondary)' }}>Caricamento...</p>
              </div>
            </div>
          ) : viewMode === 'week' ? (
            <WeekViewCalendar
              selectedDate={selectedDate}
              appuntamenti={filteredAppuntamenti}
              operatrici={operatriciVisibili}
              selectedOperatriciIds={selectedOperatriciIds}
              onDateClick={handleWeekDateClick}
              onAppuntamentoClick={handleWeekAppuntamentoClick}
            />
          ) : viewMode === 'month' ? (
            <FullCalendar
              key={`month-view-${selectedDate.getFullYear()}-${selectedDate.getMonth()}`}
              ref={calendarRef}
              plugins={[dayGridPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              initialDate={selectedDate}
              locale={itLocale}
              height="100%"
              headerToolbar={false}
              events={events}
              editable={false}
              selectable={false}
              dayMaxEvents={3}
              eventClick={handleEventClick}
              dateClick={(info) => {
                setSelectedDate(info.date);
                setViewMode('day');
              }}
              eventTimeFormat={{
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }}
            />
          ) : resources.length > 0 ? (
            <FullCalendar
              key={`day-${resources.length}-${slotMinTime}-${slotMaxTime}`}
              ref={calendarRef}
              plugins={[resourceTimeGridPlugin, dayGridPlugin, interactionPlugin]}
              schedulerLicenseKey="GPL-My-Project-Is-Open-Source"
              initialView="resourceTimeGridDay"
              initialDate={selectedDate}
              locale={itLocale}
              height="100%"
              headerToolbar={false}
              slotMinTime={slotMinTime}
              slotMaxTime={slotMaxTime}
              slotDuration={{ minutes: Math.max(5, slotMinuti || 15) }}
              snapDuration="00:05:00"
              slotLabelInterval="01:00"
              slotLabelFormat={{
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }}
              allDaySlot={false}
              resources={resources}
              events={[...events, ...pausaEvents]}
              editable={true}
              selectable={true}
              selectMirror={true}
              dayMaxEvents={true}
              eventClick={handleEventClick}
              select={handleDateSelect}
              eventDrop={handleEventDrop}
              eventResize={handleEventResize}
              resourceAreaHeaderContent="Operatori"
              resourceAreaWidth="160px"
              slotMinWidth={180}
              eventTimeFormat={{
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }}
              slotEventOverlap={false}
              nowIndicator
              nowIndicatorContent={(arg) => arg.isAxis
                ? <span className="agenda-ora">{arg.date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</span>
                : null}
              resourceLabelContent={(arg) => {
                const r = arg.resource.extendedProps as { colore: string; iniziali: string; n: number; pieno: number | null };
                return (
                  <div className="agenda-risorsa">
                    <span aria-hidden className="agenda-iniziali" style={{ background: `color-mix(in srgb, ${r.colore} 18%, var(--card-bg))`, color: `color-mix(in srgb, ${r.colore} 55%, var(--color-text-primary))` }}>
                      {r.iniziali}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold" style={{ color: 'var(--color-text-primary)' }}>{arg.resource.title}</span>
                      <span className="block truncate text-xs font-normal tabular" style={{ color: 'var(--color-text-muted)' }}>
                        {colonneStrette
                          ? `${r.n} app.${r.pieno != null ? `, ${r.pieno}%` : ''}`
                          : `${r.n === 1 ? '1 appuntamento' : `${r.n} appuntamenti`}${r.pieno != null ? `, ${r.pieno}% pieno` : ''}`}
                      </span>
                    </span>
                  </div>
                );
              }}
              eventContent={(arg) => {
                if (arg.event.display === 'background') return <span className="fc-pausa-label">{arg.event.title}</span>;
                const app = arg.event.extendedProps.appuntamento as AppuntamentoWithDetails | undefined;
                const icone = app && !(app.stato === 'annullato' || app.stato === 'no_show') ? [
                  app.in_pacchetto && <Ticket key="p" size={13} aria-label="Seduta di un pacchetto" />,
                  app.stato === 'in_corso' && <Timer key="t" size={13} aria-label="In corso" style={{ color: 'var(--color-primary)' }} />,
                  app.stato === 'completato' && <Check key="c" size={13} aria-label="Completato" />,
                  app.cliente_allergie && <AlertCircle key="a" size={13} aria-label={`Allergia: ${app.cliente_allergie}`} style={{ color: 'var(--color-danger)' }} />,
                ].filter(Boolean) : [];
                const isOmaggio = app?.omaggio;
                const isCancelled = app?.stato === 'annullato' || app?.stato === 'no_show';
                const clienteName = app ? `${app.cliente_nome} ${app.cliente_cognome}` : '';
                const trattamentiStr: string = app?.trattamento_nome || '';
                const trattamentiList = trattamentiStr.split(', ').filter(Boolean);

                return (
                  <div className="fc-event-main-frame" style={{ overflow: 'hidden', height: '100%', padding: '3px 6px', paddingRight: icone.length ? 8 + icone.length * 16 : 6, position: 'relative' }}>
                    {icone.length > 0 && <span className="agenda-icone">{icone}</span>}
                    <div className="fc-event-time tabular" style={{ fontSize: 12, fontWeight: 500, opacity: 0.85 }}>
                      {arg.timeText}
                      {isOmaggio && <span style={{ marginLeft: 6, fontWeight: 600 }}>· Omaggio</span>}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25, textDecoration: isCancelled ? 'line-through' : undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {clienteName}
                    </div>
                    {trattamentiList.length > 0 && (
                      <div style={{ fontSize: 12, lineHeight: 1.3, opacity: 0.85, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {isCancelled ? (app?.stato === 'no_show' ? 'Non presentata · ' : 'Annullato · ') : ''}{trattamentiList.join(', ')}
                      </div>
                    )}
                  </div>
                );
              }}
            />
          ) : (
            <div className="h-full flex items-center justify-center">
              <div className="text-center">
                <p style={{ color: 'var(--color-text-secondary)' }}>Nessun operatore disponibile</p>
                <p className="text-sm mt-2" style={{ color: 'var(--color-text-muted)' }}>
                  Aggiungi operatori dalla sezione "Operatori"
                </p>
              </div>
            </div>
          )}
        </div>
        <AppuntamentoModal />
        </div>
      </div>
    </>
  );
};
