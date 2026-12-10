// Capisce i giorni scritti a parole nella ricerca: "oggi", "domani", "venerdì", "venerdì prossimo",
// "12/12", "12 dicembre", "settimana", "settimana prossima". Fuori da questi casi risponde null.
// Verifica: node scripts/verifica-giorni.ts

export interface Periodo {
  da: Date; // mezzanotte del primo giorno
  a: Date; // mezzanotte del giorno dopo l'ultimo (escluso)
  giorni: number; // 1 = un giorno, 7 = una settimana
  etichetta: string; // "Domani, giovedì 10 dicembre"
}

const GIORNI = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const RELATIVI: Record<string, number> = { oggi: 0, domani: 1, dopodomani: 2, ieri: -1, altroieri: -2, 'l altro ieri': -2 };

// Minuscolo, senza accenti né apostrofi: "Venerdì" = "venerdi", "l'altro ieri" = "l altro ieri"
const piano = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
const mezzanotte = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
// Con il costruttore e non sommando millisecondi: il cambio dell'ora legale non sposta il giorno
export const piuGiorni = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function nomeGiorno(d: Date, oggi = new Date()): string {
  const diff = Math.round((mezzanotte(d).getTime() - mezzanotte(oggi).getTime()) / 86400000);
  const data = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== oggi.getFullYear() ? { year: 'numeric' } : {}) });
  if (diff === 0) return `Oggi, ${data}`;
  if (diff === 1) return `Domani, ${data}`;
  if (diff === -1) return `Ieri, ${data}`;
  return data.charAt(0).toUpperCase() + data.slice(1);
}

// Il contrario di capisciGiorno, per spostarsi di un giorno nella ricerca: "oggi", "domani", "ieri" o "12/12/2026"
export function testoGiorno(d: Date, adesso = new Date()): string {
  const diff = Math.round((mezzanotte(d).getTime() - mezzanotte(adesso).getTime()) / 86400000);
  const parola = Object.entries(RELATIVI).find(([p, n]) => n === diff && !p.includes(' '))?.[0];
  return parola ?? `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export function capisciGiorno(testo: string, adesso = new Date()): Periodo | null {
  const t = piano(testo);
  if (!t) return null;
  const oggi = mezzanotte(adesso);
  const giorno = (d: Date): Periodo => ({ da: d, a: piuGiorni(d, 1), giorni: 1, etichetta: nomeGiorno(d, adesso) });

  if (t in RELATIVI) return giorno(piuGiorni(oggi, RELATIVI[t]));

  // "venerdì" è il prossimo venerdì (oggi, se è venerdì); con "prossimo" mai oggi
  const g = t.match(/^(?:(prossim[oa]) )?(domenica|lunedi|martedi|mercoledi|giovedi|venerdi|sabato)(?: (prossim[oa]))?$/);
  if (g) {
    let diff = (GIORNI.indexOf(g[2]) - oggi.getDay() + 7) % 7;
    if ((g[1] || g[3]) && diff === 0) diff = 7;
    return giorno(piuGiorni(oggi, diff));
  }

  // Settimane da lunedì a domenica
  const lunedi = piuGiorni(oggi, -((oggi.getDay() + 6) % 7));
  if (/^(questa )?settimana$/.test(t)) return { da: lunedi, a: piuGiorni(lunedi, 7), giorni: 7, etichetta: 'Questa settimana' };
  if (/^(la )?(settimana prossima|prossima settimana)$/.test(t)) {
    const l = piuGiorni(lunedi, 7);
    return { da: l, a: piuGiorni(l, 7), giorni: 7, etichetta: 'La settimana prossima' };
  }

  // "12/12", "12-12-2026", "12.12.26" oppure "12 dicembre", "12 dic 2026"
  let gg: number, mm: number, aa: number | undefined;
  const numeri = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
  const parole = t.match(/^(\d{1,2}) ([a-z]{3,})(?: (\d{4}))?$/);
  if (numeri) {
    gg = +numeri[1]; mm = +numeri[2] - 1;
    aa = numeri[3] ? +(numeri[3].length === 2 ? `20${numeri[3]}` : numeri[3]) : undefined;
  } else if (parole) {
    mm = MESI.findIndex((m) => m.startsWith(parole[2]));
    if (mm < 0) return null;
    gg = +parole[1];
    aa = parole[3] ? +parole[3] : undefined;
  } else {
    return null;
  }
  let d = new Date(aa ?? oggi.getFullYear(), mm, gg);
  if (d.getMonth() !== mm || d.getDate() !== gg) return null; // 31/02 non esiste
  // Senza anno, una data passata da più di sei mesi è quella dell'anno prossimo (a dicembre "5/1" è gennaio)
  if (aa === undefined && d < piuGiorni(oggi, -183)) d = new Date(d.getFullYear() + 1, mm, gg);
  return giorno(d);
}
