import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search, Phone, Mail, Settings,
  LayoutDashboard, Calendar, Users, Scissors, Package, MessageSquare,
  BarChart3, TrendingUp, TrendingDown, History, UserPlus,
  CalendarPlus, FileText, Database, Palette, ChevronLeft
} from 'lucide-react';
import { clientiService } from '../../services/clienti';
import { sendToPage } from '../../utils/pageAction';
import { trattamentiService } from '../../services/trattamenti';
import { operatriciService } from '../../services/operatrici';
import { pacchettiService } from '../../services/pacchetti';
import { Cliente } from '../../types/cliente';
import type { Trattamento } from '../../types/trattamento';
import type { Operatrice } from '../../types/agenda';
import type { PacchettoConTrattamenti } from '../../services/pacchetti';
import { useAgendaStore } from '../../stores/agendaStore';
import { capisciGiorno, piuGiorni, testoGiorno, Periodo } from '../../utils/giorni';
import { useGiornata, vociGiornata, suggerimenti, riepilogo, ElencoVoci, Voce } from './RicercaGiornata';
import { sendReminder, openMessageLink } from '../../services/comunicazioni';
import { toast } from '../../stores/toastStore';

interface HeaderProps {
  title: string;
  onNavigate: (page: string) => void;
  onGoBack?: () => void;
}

interface SearchCommand {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  icon: React.ReactNode;
  type: 'page' | 'action';
  page?: string;
  action?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ title, onNavigate, onGoBack }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<Cliente[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Cache dati per ricerca locale
  const [allTrattamenti, setAllTrattamenti] = useState<Trattamento[]>([]);
  const [allOperatrici, setAllOperatrici] = useState<Operatrice[]>([]);
  const [allPacchetti, setAllPacchetti] = useState<PacchettoConTrattamenti[]>([]);

  // Carica dati per ricerca locale (una volta)
  useEffect(() => {
    const load = async () => {
      try {
        const [t, o, p] = await Promise.all([
          trattamentiService.getTrattamenti(),
          operatriciService.getOperatrici(false),
          pacchettiService.getPacchetti(),
        ]);
        setAllTrattamenti(t);
        setAllOperatrici(o);
        setAllPacchetti(p);
      } catch (e) { console.error('Errore precaricamento dati ricerca:', e); }
    };
    load();
  }, []);

  // Definizione comandi di ricerca globale
  const searchCommands: SearchCommand[] = useMemo(() => [
    // Pagine di navigazione
    {
      id: 'nav-dashboard',
      label: 'Dashboard',
      description: 'Vai alla dashboard principale',
      keywords: ['dashboard', 'home', 'principale', 'inizio', 'kpi', 'statistiche'],
      icon: <LayoutDashboard size={18} />,
      type: 'page',
      page: 'dashboard'
    },
    {
      id: 'nav-agenda',
      label: 'Agenda',
      description: 'Calendario appuntamenti',
      keywords: ['agenda', 'calendario', 'appuntamenti', 'prenotazioni', 'booking'],
      icon: <Calendar size={18} />,
      type: 'page',
      page: 'agenda'
    },
    {
      id: 'nav-clienti',
      label: 'Clienti',
      description: 'Gestione anagrafica clienti',
      keywords: ['clienti', 'anagrafica', 'rubrica', 'contatti', 'persone'],
      icon: <Users size={18} />,
      type: 'page',
      page: 'clienti'
    },
    {
      id: 'nav-operatrici',
      label: 'Operatrici',
      description: 'Gestione staff e operatrici',
      keywords: ['operatrici', 'operatori', 'staff', 'dipendenti', 'personale', 'team'],
      icon: <Users size={18} />,
      type: 'page',
      page: 'operatrici'
    },
    {
      id: 'nav-trattamenti',
      label: 'Trattamenti',
      description: 'Catalogo servizi e trattamenti',
      keywords: ['trattamenti', 'servizi', 'catalogo', 'listino', 'prezzi'],
      icon: <Scissors size={18} />,
      type: 'page',
      page: 'trattamenti'
    },
    {
      id: 'nav-pacchetti',
      label: 'Pacchetti',
      description: 'Abbonamenti a sedute e pacchetti venduti',
      keywords: ['pacchetti', 'abbonamenti', 'sedute', 'pacchetto'],
      icon: <Package size={18} />,
      type: 'page',
      page: 'pacchetti'
    },
    {
      id: 'nav-magazzino',
      label: 'Magazzino',
      description: 'Gestione prodotti e scorte',
      keywords: ['magazzino', 'prodotti', 'stock', 'giacenze', 'scorte'],
      icon: <Package size={18} />,
      type: 'page',
      page: 'magazzino'
    },
    {
      id: 'nav-comunicazioni',
      label: 'Comunicazioni',
      description: 'WhatsApp, Email e auguri clienti',
      keywords: ['comunicazioni', 'whatsapp', 'email', 'messaggi', 'template', 'auguri', 'compleanni'],
      icon: <MessageSquare size={18} />,
      type: 'page',
      page: 'comunicazioni'
    },
    {
      id: 'nav-report',
      label: 'Report',
      description: 'Statistiche e analytics',
      keywords: ['report', 'statistiche', 'analytics', 'grafici', 'ricavi', 'fatturato', 'incassi'],
      icon: <BarChart3 size={18} />,
      type: 'page',
      page: 'report'
    },
    {
      id: 'nav-insights',
      label: 'Insights',
      description: 'Segmenti di clienti, occupazione e margini',
      keywords: ['insights', 'analisi', 'segmenti', 'vip', 'margini', 'occupazione', 'previsioni'],
      icon: <TrendingUp size={18} />,
      type: 'page',
      page: 'insights'
    },
    {
      id: 'nav-settings',
      label: 'Impostazioni',
      description: 'Configurazione sistema',
      keywords: ['impostazioni', 'settings', 'configurazione', 'preferenze', 'opzioni'],
      icon: <Settings size={18} />,
      type: 'page',
      page: 'settings'
    },
    // Azioni rapide - Magazzino
    {
      id: 'action-carico',
      label: 'Carico Prodotti',
      description: 'Registra arrivo merce in magazzino',
      keywords: ['carico', 'arrivo', 'merce', 'entrata', 'rifornimento', 'acquisto'],
      icon: <TrendingUp size={18} />,
      type: 'action',
      page: 'magazzino',
      action: () => {
        sendToPage('magazzinoTabChange', 'carico');
      }
    },
    {
      id: 'action-scarico',
      label: 'Scarico Prodotti',
      description: 'Registra uscita prodotti dal magazzino',
      keywords: ['scarico', 'uscita', 'consumo', 'vendita', 'uso'],
      icon: <TrendingDown size={18} />,
      type: 'action',
      page: 'magazzino',
      action: () => {
        sendToPage('magazzinoTabChange', 'scarichi');
      }
    },
    {
      id: 'action-movimenti',
      label: 'Movimenti Magazzino',
      description: 'Storico movimenti di magazzino',
      keywords: ['movimenti', 'storico', 'log', 'cronologia', 'magazzino'],
      icon: <History size={18} />,
      type: 'action',
      page: 'magazzino',
      action: () => {
        sendToPage('magazzinoTabChange', 'movimenti');
      }
    },
    // Azioni rapide - Clienti
    {
      id: 'action-nuovo-cliente',
      label: 'Nuovo Cliente',
      description: 'Aggiungi un nuovo cliente',
      keywords: ['nuovo', 'cliente', 'aggiungi', 'crea', 'inserisci', 'registra'],
      icon: <UserPlus size={18} />,
      type: 'action',
      page: 'clienti',
      action: () => {
        sendToPage('clientiAction', 'nuovo');
      }
    },
    {
      id: 'action-storico-clienti',
      label: 'Storico Clienti',
      description: 'Visualizza storico visite clienti',
      keywords: ['storico', 'cronologia', 'visite', 'storia', 'passato', 'clienti'],
      icon: <History size={18} />,
      type: 'page',
      page: 'clienti'
    },
    // Azioni rapide - Agenda
    {
      id: 'action-nuovo-appuntamento',
      label: 'Nuovo Appuntamento',
      description: 'Prenota un nuovo appuntamento',
      keywords: ['nuovo', 'appuntamento', 'prenota', 'prenotazione', 'booking', 'agenda'],
      icon: <CalendarPlus size={18} />,
      type: 'action',
      page: 'agenda',
      action: () => {
        sendToPage('agendaAction', 'nuovo');
      }
    },
    // Azioni rapide - Settings
    {
      id: 'action-backup',
      label: 'Backup Database',
      description: 'Crea backup del database',
      keywords: ['backup', 'salva', 'esporta', 'database', 'sicurezza', 'copia'],
      icon: <Database size={18} />,
      type: 'action',
      page: 'settings',
      action: () => {
        sendToPage('settingsTabChange', 'backup');
      }
    },
    {
      id: 'action-tema',
      label: 'Cambia Tema',
      description: 'Personalizza aspetto dell\'app',
      keywords: ['tema', 'colore', 'colori', 'aspetto', 'dark', 'light', 'scuro', 'chiaro', 'personalizza'],
      icon: <Palette size={18} />,
      type: 'action',
      page: 'settings',
      action: () => {
        sendToPage('settingsTabChange', 'aspetto');
      }
    },
    // Comunicazioni
    {
      id: 'action-template',
      label: 'Template Messaggi',
      description: 'Gestisci testi WhatsApp/Email',
      keywords: ['template', 'modelli', 'messaggi', 'whatsapp', 'email', 'testi'],
      icon: <FileText size={18} />,
      type: 'action',
      page: 'comunicazioni',
      action: () => {
        sendToPage('comunicazioniTabChange', 'templates');
      }
    },
  ], []);

  // Un giorno scritto a parole ("oggi", "domani", "venerdì", "12/12") diventa la giornata
  const periodo = useMemo(() => capisciGiorno(searchTerm), [searchTerm]);
  const { giornata, ricarica } = useGiornata(periodo);

  const chiudiRicerca = () => { setShowResults(false); setSearchTerm(''); inputRef.current?.blur(); };
  const apriAgendaIl = (p: Periodo, nuovo = false) => {
    const agenda = useAgendaStore.getState();
    agenda.setSelectedDate(p.da);
    agenda.setViewMode(p.giorni > 1 ? 'week' : 'day');
    onNavigate('agenda');
    if (nuovo) sendToPage('agendaAction', 'nuovo'); // la nuova prenotazione parte dal giorno scelto
    chiudiRicerca();
  };

  const voci: Voce[] = useMemo(() => {
    if (!searchTerm.trim()) return suggerimenti((t) => { setSearchTerm(t); inputRef.current?.focus(); });
    if (!periodo) return [];
    return vociGiornata(periodo, giornata, {
      apriAgenda: () => apriAgendaIl(periodo),
      nuovoAppuntamento: () => apriAgendaIl(periodo, true),
      apriAppuntamento: (id) => { window.dispatchEvent(new CustomEvent('navigateToPage', { detail: { appuntamentoId: id } })); chiudiRicerca(); },
      apriCliente: (id) => { sendToPage('navigateToCliente', { clienteId: id }); onNavigate('clienti'); chiudiRicerca(); },
      // Orario libero: l'agenda si apre su quel giorno con la prenotazione già all'ora e con l'operatrice giuste
      prenotaAlle: (inizio, operatriceId) => {
        const agenda = useAgendaStore.getState();
        agenda.setSelectedDate(inizio);
        agenda.setViewMode('day');
        agenda.openCreateModal(inizio, operatriceId);
        onNavigate('agenda');
        chiudiRicerca();
      },
      prenotaPerCliente: (giorno, clienteId) => {
        const agenda = useAgendaStore.getState();
        agenda.setSelectedDate(giorno);
        agenda.setViewMode('day');
        onNavigate('agenda');
        sendToPage('agendaNuovoPerCliente', clienteId);
        chiudiRicerca();
      },
      // Il promemoria si apre già scritto e viene segnato come mandato; la ricerca resta aperta per il prossimo
      mandaPromemoria: async (id, canale) => {
        try {
          const link = await sendReminder(id, canale);
          await openMessageLink(link.link);
          toast.success('Promemoria pronto', canale === 'whatsapp' ? 'WhatsApp è aperto con il messaggio già scritto.' : 'La mail è aperta già scritta.');
          ricarica();
        } catch (e) {
          toast.fromError('Promemoria non mandato', e);
        }
      },
    });
  }, [searchTerm, periodo, giornata]);
  const base = voci.length; // le voci della giornata vengono prima degli altri risultati

  // Filtra comandi in base al termine di ricerca
  const filteredCommands = useMemo(() => {
    if (searchTerm.trim().length < 1) return [];

    const term = searchTerm.toLowerCase().trim();
    return searchCommands.filter(cmd =>
      cmd.label.toLowerCase().includes(term) ||
      cmd.description.toLowerCase().includes(term) ||
      cmd.keywords.some(kw => kw.includes(term))
    );
  }, [searchTerm, searchCommands]);

  // Raggruppa per tipo
  const groupedCommands = useMemo(() => {
    const pages = filteredCommands.filter(c => c.type === 'page');
    const actions = filteredCommands.filter(c => c.type === 'action');
    return { pages, actions };
  }, [filteredCommands]);

  // Ricerca locale su trattamenti, operatrici, pacchetti
  const filteredTrattamenti = useMemo(() => {
    if (searchTerm.trim().length < 2) return [];
    const term = searchTerm.toLowerCase();
    return allTrattamenti.filter(t => t.nome.toLowerCase().includes(term) || (t.categoria_nome && t.categoria_nome.toLowerCase().includes(term))).slice(0, 5);
  }, [searchTerm, allTrattamenti]);

  const filteredOperatrici = useMemo(() => {
    if (searchTerm.trim().length < 2) return [];
    const term = searchTerm.toLowerCase();
    return allOperatrici.filter(o => `${o.nome} ${o.cognome}`.toLowerCase().includes(term) || (o.specializzazioni && o.specializzazioni.toLowerCase().includes(term))).slice(0, 5);
  }, [searchTerm, allOperatrici]);

  const filteredPacchetti = useMemo(() => {
    if (searchTerm.trim().length < 2) return [];
    const term = searchTerm.toLowerCase();
    return allPacchetti.filter(p => p.nome.toLowerCase().includes(term) || (p.descrizione && p.descrizione.toLowerCase().includes(term))).slice(0, 5);
  }, [searchTerm, allPacchetti]);

  // Conta totale risultati per navigazione tastiera
  const totalResults = useMemo(() => {
    return base + groupedCommands.pages.length + groupedCommands.actions.length + searchResults.length + filteredTrattamenti.length + filteredOperatrici.length + filteredPacchetti.length;
  }, [base, groupedCommands, searchResults, filteredTrattamenti, filteredOperatrici, filteredPacchetti]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcut per aprire la ricerca (Cmd/Ctrl + K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setShowResults(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setSearchTerm('oggi');
        inputRef.current?.focus();
        setShowResults(true);
      }
      if (e.key === 'Escape') {
        setShowResults(false);
        inputRef.current?.blur();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Navigazione con tastiera nei risultati
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!showResults) return;

      if (periodo && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        apriAgendaIl(periodo);
        return;
      }
      if (periodo && periodo.giorni === 1 && (e.metaKey || e.ctrlKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        setSearchTerm(testoGiorno(piuGiorni(periodo.da, e.key === 'ArrowLeft' ? -1 : 1)));
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => Math.min(prev + 1, totalResults - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => Math.max(prev - 1, -1));
      } else if (e.key === 'Enter' && selectedIndex >= 0) {
        e.preventDefault();
        handleSelectByIndex(selectedIndex);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showResults, selectedIndex, totalResults, groupedCommands, searchResults, periodo, voci]);

  const handleSelectByIndex = (i: number) => {
    if (i < base) { voci[i].apri(); return; }
    const index = i - base;
    let offset = 0;
    const pagesCount = groupedCommands.pages.length;
    const actionsCount = groupedCommands.actions.length;

    if (index < pagesCount) {
      handleCommandClick(groupedCommands.pages[index]); return;
    }
    offset += pagesCount;
    if (index < offset + actionsCount) {
      handleCommandClick(groupedCommands.actions[index - offset]); return;
    }
    offset += actionsCount;
    if (index < offset + searchResults.length) {
      handleClienteClick(searchResults[index - offset]); return;
    }
    offset += searchResults.length;
    if (index < offset + filteredTrattamenti.length) {
      handleTrattamentoClick(filteredTrattamenti[index - offset]); return;
    }
    offset += filteredTrattamenti.length;
    if (index < offset + filteredOperatrici.length) {
      handleOperatriceClick(filteredOperatrici[index - offset]); return;
    }
    offset += filteredOperatrici.length;
    if (index < offset + filteredPacchetti.length) {
      handlePacchettoClick(filteredPacchetti[index - offset]); return;
    }
  };

  // Ricerca clienti (con debounce)
  useEffect(() => {
    const searchClienti = async () => {
      if (searchTerm.trim().length < 2) {
        setSearchResults([]);
        return;
      }

      setLoading(true);
      try {
        const results = await clientiService.getClienti(searchTerm, 5, 0);
        setSearchResults(results);
      } catch (error) {
        console.error('Errore ricerca:', error);
        setSearchResults([]);
      } finally {
        setLoading(false);
      }
    };

    const debounceTimer = setTimeout(searchClienti, 300);
    return () => clearTimeout(debounceTimer);
  }, [searchTerm]);

  // Mostra risultati quando si digita
  useEffect(() => {
    if (searchTerm.trim().length >= 1) {
      setShowResults(true);
      setSelectedIndex(capisciGiorno(searchTerm) ? 0 : -1);
    } else {
      // Campo svuotato restando dentro: tornano i suggerimenti
      setShowResults(document.activeElement === inputRef.current);
      setSelectedIndex(-1);
    }
  }, [searchTerm]);

  const handleCommandClick = (command: SearchCommand) => {
    if (command.page) {
      onNavigate(command.page);
    }
    if (command.action) {
      command.action();
    }
    setShowResults(false);
    setSearchTerm('');
  };

  const handleClienteClick = (cliente: Cliente) => {
    sendToPage('navigateToCliente', { clienteId: cliente.id });
    onNavigate('clienti');
    setShowResults(false);
    setSearchTerm('');
  };

  const handleTrattamentoClick = (t: Trattamento) => {
    sendToPage('navigateToTrattamento', { trattamentoId: t.id });
    onNavigate('trattamenti');
    setShowResults(false);
    setSearchTerm('');
  };

  const handleOperatriceClick = (o: Operatrice) => {
    sendToPage('navigateToOperatrice', { operatriceId: o.id });
    onNavigate('operatrici');
    setShowResults(false);
    setSearchTerm('');
  };

  const handlePacchettoClick = (p: PacchettoConTrattamenti) => {
    sendToPage('navigateToPacchetto', { pacchettoId: p.id });
    onNavigate('pacchetti');
    setShowResults(false);
    setSearchTerm('');
  };

  const allEntityResults = searchResults.length + filteredTrattamenti.length + filteredOperatrici.length + filteredPacchetti.length;
  const hasResults = base > 0 || filteredCommands.length > 0 || allEntityResults > 0 || loading;
  const showEmptyState = !periodo && searchTerm.trim().length >= 2 && !loading && filteredCommands.length === 0 && allEntityResults === 0;

  const isMac = navigator.userAgent.includes('Mac');

  return (
    <header className="app-header absolute inset-x-0 top-0 z-20" data-tauri-drag-region>
      {/* Il vetro sfuma verso il basso: il contenuto passa sotto senza una riga netta */}
      <div aria-hidden className="app-header-glass glass-bar absolute inset-0 pointer-events-none" />
      <div className="header-row relative flex items-center gap-3 h-[60px] px-6" data-tauri-drag-region>
        {onGoBack && (
          <button onClick={onGoBack} className="glass back-capsule" aria-label="Torna alla pagina precedente">
            <ChevronLeft size={18} />
            <span>Indietro</span>
          </button>
        )}
        <h1 className="flex-1 min-w-0 truncate text-[22px] font-bold" style={{ letterSpacing: '-0.02em' }} data-tauri-drag-region>
          {title}
        </h1>

        <div className="relative" ref={searchRef}>
          <div className="glass search-capsule w-72">
            <Search size={16} style={{ color: 'var(--color-text-muted)' }} aria-hidden />
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-expanded={showResults}
              aria-controls="ricerca-globale"
              aria-label="Cerca clienti, trattamenti, pagine e azioni, o scrivi un giorno come oggi o domani"
              placeholder="Cerca o scrivi un giorno"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onFocus={() => setShowResults(true)}
              className="flex-1 min-w-0 bg-transparent border-none outline-none text-sm"
              style={{ color: 'var(--color-text-primary)' }}
            />
            <kbd
              className="shrink-0 px-1.5 h-5 grid place-items-center rounded-md text-xs font-medium"
              style={{ background: 'var(--fill-2)', color: 'var(--color-text-muted)', fontFamily: 'inherit' }}
            >
              {isMac ? '⌘K' : 'Ctrl K'}
            </kbd>
          </div>

          {/* Risultati */}
          {showResults && (hasResults || showEmptyState) && (
            <div
              id="ricerca-globale"
              className="glass-thick absolute right-0 top-full mt-2 w-[420px] rounded-2xl max-h-[min(520px,70vh)] overflow-y-auto z-50 p-1.5 animate-glass-in"
              style={{ transformOrigin: 'top right' }}
            >
                {periodo && (
                  <div className="px-2.5 pt-2 pb-1">
                    <p className="text-[17px] font-semibold" style={{ letterSpacing: '-0.01em' }}>{periodo.etichetta}</p>
                    <p className="text-[13px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{riepilogo(periodo, giornata)}</p>
                  </div>
                )}
                {base > 0 && <ElencoVoci voci={voci} selezionata={selectedIndex} onScegli={(i) => voci[i].apri()} />}

                {/* Hint */}
                {searchTerm.trim().length < 2 && filteredCommands.length > 0 && (
                  <div className="px-2.5 py-1.5 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    Digita almeno 2 caratteri per cercare clienti
                  </div>
                )}

                {/* Pagine */}
                {groupedCommands.pages.length > 0 && (
                  <div>
                    <div
                      className="px-2.5 pt-2.5 pb-1 text-xs font-semibold"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      Pagine
                    </div>
                    {groupedCommands.pages.map((cmd, idx) => (
                      <button
                        key={cmd.id}
                        onClick={() => handleCommandClick(cmd)}
                        className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 ${
                          selectedIndex - base === idx ? 'bg-[var(--fill-1)]' : ''
                        } hover:bg-[var(--fill-2)]`}
                      >
                        <div
                          className="w-8 h-8 rounded-lg grid place-items-center"
                          style={{ background: 'var(--fill-2)', color: 'var(--color-primary)' }}
                        >
                          {cmd.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium" style={{ color: 'var(--color-text-primary)' }}>
                            {cmd.label}
                          </div>
                          <div className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
                            {cmd.description}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Azioni */}
                {groupedCommands.actions.length > 0 && (
                  <div>
                    <div
                      className="px-2.5 pt-2.5 pb-1 text-xs font-semibold"
                      style={{
                        color: 'var(--color-text-muted)'
                      }}
                    >
                      Azioni
                    </div>
                    {groupedCommands.actions.map((cmd, idx) => (
                      <button
                        key={cmd.id}
                        onClick={() => handleCommandClick(cmd)}
                        className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 ${
                          selectedIndex - base === groupedCommands.pages.length + idx
                            ? 'bg-[var(--fill-1)]'
                            : ''
                        } hover:bg-[var(--fill-2)]`}
                      >
                        <div
                          className="w-8 h-8 rounded-lg grid place-items-center"
                          style={{ background: 'var(--fill-2)', color: 'var(--color-primary)' }}
                        >
                          {cmd.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium" style={{ color: 'var(--color-text-primary)' }}>
                            {cmd.label}
                          </div>
                          <div className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
                            {cmd.description}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Clienti */}
                {(searchResults.length > 0 || (loading && searchTerm.trim().length >= 2)) && (
                  <div>
                    <div
                      className="px-2.5 pt-2.5 pb-1 text-xs font-semibold"
                      style={{
                        color: 'var(--color-text-muted)'
                      }}
                    >
                      Clienti
                    </div>
                    {loading ? (
                      <div className="px-4 py-3 text-sm" style={{ color: 'var(--color-text-muted)' }}>
                        Ricerca in corso...
                      </div>
                    ) : (
                      searchResults.map((cliente, idx) => (
                        <button
                          key={cliente.id}
                          onClick={() => handleClienteClick(cliente)}
                          className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 ${
                            selectedIndex - base === groupedCommands.pages.length + groupedCommands.actions.length + idx
                              ? 'bg-[var(--fill-1)]'
                              : ''
                          } hover:bg-[var(--fill-2)]`}
                        >
                          <div
                            className="w-8 h-8 rounded-full grid place-items-center text-xs font-semibold"
                            style={{ background: 'var(--fill-1)', color: 'var(--color-text-secondary)' }}
                          >
                            {cliente.nome?.charAt(0).toUpperCase()}{cliente.cognome?.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium" style={{ color: 'var(--color-text-primary)' }}>
                              {cliente.nome} {cliente.cognome}
                            </div>
                            <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                              {cliente.cellulare && (
                                <span className="flex items-center gap-1">
                                  <Phone size={12} />
                                  {cliente.cellulare}
                                </span>
                              )}
                              {cliente.email && (
                                <span className="flex items-center gap-1 truncate">
                                  <Mail size={12} />
                                  {cliente.email}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}

                {/* Trattamenti */}
                {filteredTrattamenti.length > 0 && (
                  <div>
                    <div className="px-2.5 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)', }}>
                      Trattamenti
                    </div>
                    {filteredTrattamenti.map((t, idx) => {
                      const globalIdx = groupedCommands.pages.length + groupedCommands.actions.length + searchResults.length + idx;
                      return (
                        <button key={t.id} onClick={() => handleTrattamentoClick(t)}
                          className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 ${selectedIndex - base === globalIdx ? 'bg-[var(--fill-1)]' : ''} hover:bg-[var(--fill-2)]`}>
                          <div className="w-8 h-8 rounded-lg grid place-items-center" style={{ background: 'var(--fill-2)' }}>
                            <Scissors size={16} style={{ color: 'var(--color-accent)' }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm" style={{ color: 'var(--color-text-primary)' }}>{t.nome}</div>
                            <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                              {t.categoria_nome || 'Senza categoria'} · {t.durata_minuti} min{t.prezzo_listino ? ` · €${t.prezzo_listino.toFixed(0)}` : ''}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Operatrici */}
                {filteredOperatrici.length > 0 && (
                  <div>
                    <div className="px-2.5 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)', }}>
                      Operatori
                    </div>
                    {filteredOperatrici.map((o, idx) => {
                      const globalIdx = groupedCommands.pages.length + groupedCommands.actions.length + searchResults.length + filteredTrattamenti.length + idx;
                      return (
                        <button key={o.id} onClick={() => handleOperatriceClick(o)}
                          className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 ${selectedIndex - base === globalIdx ? 'bg-[var(--fill-1)]' : ''} hover:bg-[var(--fill-2)]`}>
                          <div className="w-8 h-8 rounded-full grid place-items-center text-white text-xs font-semibold" style={{ background: o.colore_agenda || 'var(--color-primary)' }}>
                            {o.nome?.charAt(0)}{o.cognome?.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm" style={{ color: 'var(--color-text-primary)' }}>{o.nome} {o.cognome}</div>
                            {o.specializzazioni && <div className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>{o.specializzazioni}</div>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Pacchetti */}
                {filteredPacchetti.length > 0 && (
                  <div>
                    <div className="px-2.5 pt-2.5 pb-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)', }}>
                      Pacchetti
                    </div>
                    {filteredPacchetti.map((p, idx) => {
                      const globalIdx = groupedCommands.pages.length + groupedCommands.actions.length + searchResults.length + filteredTrattamenti.length + filteredOperatrici.length + idx;
                      return (
                        <button key={p.id} onClick={() => handlePacchettoClick(p)}
                          className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 ${selectedIndex - base === globalIdx ? 'bg-[var(--fill-1)]' : ''} hover:bg-[var(--fill-2)]`}>
                          <div className="w-8 h-8 rounded-lg grid place-items-center" style={{ background: 'var(--fill-2)' }}>
                            <Package size={16} style={{ color: 'var(--color-primary)' }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm" style={{ color: 'var(--color-text-primary)' }}>{p.nome}</div>
                            <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                              {p.num_sedute} sedute · €{p.prezzo_totale.toFixed(0)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Empty State */}
                {showEmptyState && (
                  <div className="p-6 text-center" style={{ color: 'var(--color-text-muted)' }}>
                    <Search size={32} className="mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Nessun risultato per "{searchTerm}"</p>
                  </div>
                )}

                {/* Keyboard hints */}
                <div
                  className="mt-1 px-2.5 pt-2 pb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs whitespace-nowrap"
                  style={{ boxShadow: 'inset 0 0.5px 0 var(--glass-border)', color: 'var(--color-text-muted)' }}
                >
                  <span className="flex items-center gap-1">
                    <kbd className="px-1 rounded" style={{ background: 'var(--fill-2)', fontFamily: 'inherit' }}>↑↓</kbd>
                    naviga
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1 rounded" style={{ background: 'var(--fill-2)', fontFamily: 'inherit' }}>⏎</kbd>
                    seleziona
                  </span>
                  {periodo?.giorni === 1 && (
                    <span className="flex items-center gap-1">
                      <kbd className="px-1 rounded" style={{ background: 'var(--fill-2)', fontFamily: 'inherit' }}>{isMac ? '⌘← ⌘→' : 'Ctrl ← →'}</kbd>
                      cambia giorno
                    </span>
                  )}
                  {periodo && (
                    <span className="flex items-center gap-1">
                      <kbd className="px-1 rounded" style={{ background: 'var(--fill-2)', fontFamily: 'inherit' }}>{isMac ? '⌘⏎' : 'Ctrl ⏎'}</kbd>
                      agenda
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <kbd className="px-1 rounded" style={{ background: 'var(--fill-2)', fontFamily: 'inherit' }}>esc</kbd>
                    chiudi
                  </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
