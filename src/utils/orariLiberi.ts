// Orari liberi di un'operatrice in un giorno: le fasce di apertura del centro meno i suoi appuntamenti.
// Tutto in minuti dalla mezzanotte. Verifica: node scripts/verifica-orari.ts

export interface Fascia { da: number; a: number }

export interface OrarioDelGiorno {
  attivo: boolean;
  mattina_inizio: string | null;
  mattina_fine: string | null;
  pomeriggio_inizio: string | null;
  pomeriggio_fine: string | null;
}

const minuti = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
export const orario = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// Mattina e pomeriggio; senza pausa una fascia sola (come la percentuale "pieno" dell'agenda)
export function fasceApertura(o: OrarioDelGiorno | null): Fascia[] {
  if (!o?.attivo || !o.mattina_inizio) return [];
  if (o.mattina_fine && o.pomeriggio_inizio && o.pomeriggio_fine) {
    return [{ da: minuti(o.mattina_inizio), a: minuti(o.mattina_fine) }, { da: minuti(o.pomeriggio_inizio), a: minuti(o.pomeriggio_fine) }];
  }
  const fine = o.pomeriggio_fine ?? o.mattina_fine;
  return fine ? [{ da: minuti(o.mattina_inizio), a: minuti(fine) }] : [];
}

// Toglie gli occupati dalle fasce a partire da "dal" (per oggi: adesso) e tiene i buchi di almeno "minimo" minuti
export function buchiLiberi(aperture: Fascia[], occupati: Fascia[], dal = 0, minimo = 30): Fascia[] {
  const ordinati = [...occupati].sort((x, y) => x.da - y.da);
  const buchi: Fascia[] = [];
  for (const f of aperture) {
    let inizio = Math.max(f.da, dal);
    for (const o of ordinati) {
      if (o.a <= inizio || o.da >= f.a) continue;
      if (o.da > inizio) buchi.push({ da: inizio, a: o.da });
      inizio = Math.max(inizio, o.a);
    }
    if (inizio < f.a) buchi.push({ da: inizio, a: f.a });
  }
  return buchi.filter((b) => b.a - b.da >= minimo);
}
