import { useEffect, useId, useState } from 'react';
import { Pencil, Phone, Mail } from 'lucide-react';
import { Scheda, Gruppo, Riga, Campo, Iniziali, MenuAzioni, VoceMenu, dataEstesa, emailValida } from '../ui/Scheda';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { operatriciService } from '../../services/operatrici';
import type { Operatrice } from '../../types/agenda';

// Colori tra cui scegliere quello in agenda (il viola è un'opzione, non un default)
export const COLORI_AGENDA = ['#EC4899', '#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#06B6D4', '#F97316']; // unslop-ignore

// Le specializzazioni arrivano come elenco JSON o come testo separato da virgole
export const parseSpecs = (raw: string | null | undefined): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((s) => String(s).trim()).filter(Boolean);
  } catch { /* testo semplice */ }
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
};

const vuoto = { nome: '', cognome: '', telefono: '', email: '', colore_agenda: COLORI_AGENDA[0], specializzazioni: '', note: '' };
type Modulo = typeof vuoto;

const daOperatore = (o: Operatrice): Modulo => ({
  nome: o.nome, cognome: o.cognome, telefono: o.telefono ?? '', email: o.email ?? '',
  colore_agenda: o.colore_agenda, specializzazioni: parseSpecs(o.specializzazioni).join(', '), note: o.note ?? '',
});

// Come compare un suo appuntamento in agenda
const Anteprima = ({ colore, spec }: { colore: string; spec?: string }) => (
  <div
    className="rounded-md px-2.5 py-1.5 max-w-[240px]"
    style={{ background: `color-mix(in srgb, ${colore} 20%, var(--card-bg))`, boxShadow: `inset 3px 0 0 ${colore}`, color: `color-mix(in srgb, ${colore} 50%, var(--color-text-primary))` }}
  >
    <p className="text-xs tabular opacity-85">10:00 – 11:00</p>
    <p className="text-[13px] font-semibold">Anna Rossi</p>
    <p className="text-xs opacity-85">{spec || 'Pulizia viso'}</p>
  </div>
);

export function SchedaOperatore({ operatore, codiceNuovo, inModifica, onModifica, onAnnulla, onSalvato, menu }: {
  operatore: Operatrice | null; // null = nuovo
  codiceNuovo: string;
  inModifica: boolean;
  onModifica: () => void;
  onAnnulla: () => void;
  onSalvato: (o: Operatrice, nuovo: boolean) => void;
  menu: VoceMenu[];
}) {
  const [f, setF] = useState<Modulo>(vuoto);
  const [salvando, setSalvando] = useState(false);
  const [errore, setErrore] = useState('');
  const [emailToccata, setEmailToccata] = useState(false);
  const idColore = useId();
  const set = <K extends keyof Modulo>(k: K, v: Modulo[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!inModifica) return;
    setF(operatore ? daOperatore(operatore) : vuoto);
    setErrore('');
    setEmailToccata(false);
  }, [inModifica, operatore?.id]);

  const mailOk = emailValida(f.email);
  const mancano = [!f.nome.trim() && 'il nome', !f.cognome.trim() && 'il cognome', !mailOk && "un'email valida"].filter(Boolean) as string[];

  const salva = async () => {
    setSalvando(true);
    setErrore('');
    const dati = {
      nome: f.nome.trim(), cognome: f.cognome.trim(), telefono: f.telefono.trim(), email: f.email.trim(),
      colore_agenda: f.colore_agenda, specializzazioni: f.specializzazioni.trim(),
    };
    try {
      let o: Operatrice;
      if (operatore) {
        o = await operatriciService.updateOperatrice(operatore.id, { ...dati, codice: operatore.codice, note: f.note.trim() });
      } else {
        o = await operatriciService.createOperatrice({
          ...dati, codice: codiceNuovo,
          telefono: dati.telefono || undefined, email: dati.email || undefined, specializzazioni: dati.specializzazioni || undefined,
        });
        // Le note non sono nella creazione del backend
        if (f.note.trim()) o = await operatriciService.updateOperatrice(o.id, { note: f.note.trim() });
      }
      onSalvato(o, !operatore);
    } catch (err) {
      setErrore(typeof err === 'string' ? err : (err as { message?: string })?.message || "L'operatore non è stato salvato.");
    } finally {
      setSalvando(false);
    }
  };

  if (inModifica) {
    const nome = `${f.nome.trim()} ${f.cognome.trim()}`.trim();
    const primaSpec = f.specializzazioni.split(',')[0]?.trim();
    return (
      <Scheda
        inModifica
        immagine={<Iniziali testo={(f.nome.charAt(0) + f.cognome.charAt(0)).trim()} colore={f.colore_agenda} />}
        titolo={nome || (operatore ? 'Senza nome' : 'Nuovo operatore')}
        sotto={operatore ? 'Modifica la scheda' : 'Compare subito come colonna in agenda.'}
        mancano={mancano}
        salvando={salvando}
        errore={errore}
        onSalva={salva}
        onAnnulla={onAnnulla}
      >
        <Gruppo titolo="Chi è">
          <Campo label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus /></Campo>
          <Campo label="Cognome"><Input value={f.cognome} onChange={(e) => set('cognome', e.target.value)} /></Campo>
        </Gruppo>
        <Gruppo titolo="Colore in agenda" aiuto="Distingue i suoi appuntamenti a colpo d'occhio.">
          <div className="scheda-riga" style={{ alignItems: 'center' }}>
            <span id={idColore} className="scheda-etichetta">Colore</span>
            <div role="radiogroup" aria-labelledby={idColore} className="flex gap-2.5 flex-wrap">
              {COLORI_AGENDA.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={f.colore_agenda === c}
                  aria-label={c}
                  onClick={() => set('colore_agenda', c)}
                  className="w-8 h-8 rounded-full"
                  style={{ background: c, boxShadow: f.colore_agenda === c ? `0 0 0 2px var(--bg-base), 0 0 0 4px ${c}` : 'none' }}
                />
              ))}
            </div>
          </div>
          <div className="scheda-riga" style={{ alignItems: 'center' }}>
            <span className="scheda-etichetta">In agenda</span>
            <Anteprima colore={f.colore_agenda} spec={primaSpec} />
          </div>
        </Gruppo>
        <Gruppo titolo="Contatti">
          <Campo label="Telefono"><Input type="tel" value={f.telefono} onChange={(e) => set('telefono', e.target.value)} /></Campo>
          <Campo label="Email" errore={emailToccata && !mailOk ? 'Controlla l’indirizzo: manca la @ o il dominio' : undefined}>
            <Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} onBlur={() => setEmailToccata(true)} />
          </Campo>
        </Gruppo>
        <Gruppo titolo="Lavoro">
          <Campo label="Specializzazioni" aiuto="Separate da una virgola">
            <Input value={f.specializzazioni} onChange={(e) => set('specializzazioni', e.target.value)} placeholder="Massaggi, viso, epilazione" />
          </Campo>
          <Campo label="Note"><Textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} /></Campo>
        </Gruppo>
      </Scheda>
    );
  }

  if (!operatore) return null;
  const specs = parseSpecs(operatore.specializzazioni);

  return (
    <Scheda
      immagine={<Iniziali testo={operatore.nome.charAt(0) + operatore.cognome.charAt(0)} colore={operatore.colore_agenda} />}
      titolo={`${operatore.nome} ${operatore.cognome}`}
      sotto={[operatore.attiva ? null : 'Disattivato', `Codice ${operatore.codice}`].filter(Boolean).join(' · ')}
      azioni={
        <>
          <Button variant="secondary" size="sm" onClick={onModifica}><Pencil size={14} aria-hidden />Modifica</Button>
          <MenuAzioni voci={menu} />
        </>
      }
      barra={(operatore.telefono || operatore.email) && (
        <>
          {operatore.telefono && <a href={`tel:${operatore.telefono}`} className="btn btn-secondary btn-sm"><Phone size={14} aria-hidden />Chiama</a>}
          {operatore.email && <a href={`mailto:${operatore.email}`} className="btn btn-secondary btn-sm"><Mail size={14} aria-hidden />Email</a>}
        </>
      )}
    >
      <Gruppo titolo="Colore in agenda">
        <div className="scheda-riga" style={{ alignItems: 'center' }}>
          <span className="scheda-etichetta">In agenda</span>
          <Anteprima colore={operatore.colore_agenda} spec={specs[0]} />
        </div>
      </Gruppo>
      <Gruppo titolo="Contatti">
        {operatore.telefono && <Riga label="Telefono">{operatore.telefono}</Riga>}
        {operatore.email && <Riga label="Email">{operatore.email}</Riga>}
      </Gruppo>
      <Gruppo titolo="Lavoro">
        {specs.length > 0 && <Riga label="Specializzazioni">{specs.join(', ')}</Riga>}
        {operatore.note && <Riga label="Note">{operatore.note}</Riga>}
      </Gruppo>
      <p className="text-[13px] px-0.5" style={{ color: 'var(--color-text-muted)' }}>
        Aggiunto il {dataEstesa(operatore.created_at)} · ultima modifica il {dataEstesa(operatore.updated_at)}
      </p>
    </Scheda>
  );
}
