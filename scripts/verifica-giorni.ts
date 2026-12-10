// Verifica di src/utils/giorni.ts: node scripts/verifica-giorni.ts (Node 23.6+ esegue TypeScript da solo)
import assert from 'node:assert/strict';
import { capisciGiorno, testoGiorno } from '../src/utils/giorni.ts';

const oggi = new Date(2026, 11, 9, 15, 30); // mercoledì 9 dicembre 2026, pomeriggio
const giorno = (t: string) => {
  const p = capisciGiorno(t, oggi);
  return p ? `${p.da.getFullYear()}-${p.da.getMonth() + 1}-${p.da.getDate()}+${p.giorni}` : null;
};

assert.equal(giorno('oggi'), '2026-12-9+1');
assert.equal(giorno('  Domani '), '2026-12-10+1');
assert.equal(giorno('dopodomani'), '2026-12-11+1');
assert.equal(giorno('ieri'), '2026-12-8+1');
assert.equal(giorno("l'altro ieri"), '2026-12-7+1');
assert.equal(giorno('venerdì'), '2026-12-11+1');
assert.equal(giorno('Venerdi'), '2026-12-11+1');
assert.equal(giorno('mercoledì'), '2026-12-9+1'); // oggi è mercoledì
assert.equal(giorno('mercoledì prossimo'), '2026-12-16+1');
assert.equal(giorno('lunedì'), '2026-12-14+1');
assert.equal(giorno('settimana'), '2026-12-7+7');
assert.equal(giorno('settimana prossima'), '2026-12-14+7');
assert.equal(giorno('12/12'), '2026-12-12+1');
assert.equal(giorno('24-12-2026'), '2026-12-24+1');
assert.equal(giorno('5/1'), '2027-1-5+1'); // a dicembre, gennaio è dell'anno prossimo
assert.equal(giorno('12 dicembre'), '2026-12-12+1');
assert.equal(giorno('3 gen'), '2027-1-3+1');
assert.equal(giorno('12 dic 2025'), '2025-12-12+1');
assert.equal(giorno('31/02'), null);
assert.equal(giorno('maria'), null);
assert.equal(giorno('mar'), null);
assert.equal(giorno('og'), null);
assert.equal(capisciGiorno('domani', oggi)?.etichetta, 'Domani, giovedì 10 dicembre');
assert.equal(capisciGiorno('ieri', oggi)?.etichetta, 'Ieri, martedì 8 dicembre');

// Spostarsi di un giorno e rileggere il testo riporta allo stesso giorno
assert.equal(testoGiorno(new Date(2026, 11, 10), oggi), 'domani');
assert.equal(testoGiorno(new Date(2026, 11, 7), oggi), 'altroieri');
assert.equal(testoGiorno(new Date(2026, 11, 14), oggi), '14/12/2026');
for (let i = -40; i <= 400; i += 7) {
  const d = new Date(2026, 11, 9 + i);
  assert.equal(capisciGiorno(testoGiorno(d, oggi), oggi)?.da.getTime(), d.getTime(), `giorno ${i}`);
}

console.log('giorni: tutto a posto');
