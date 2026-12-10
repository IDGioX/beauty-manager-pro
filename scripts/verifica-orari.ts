// Verifica di src/utils/orariLiberi.ts: node scripts/verifica-orari.ts
import assert from 'node:assert/strict';
import { fasceApertura, buchiLiberi, orario } from '../src/utils/orariLiberi.ts';

const giorno = { attivo: true, mattina_inizio: '09:00', mattina_fine: '13:00', pomeriggio_inizio: '14:00', pomeriggio_fine: '19:00' };
const aperture = fasceApertura(giorno);
assert.deepEqual(aperture, [{ da: 540, a: 780 }, { da: 840, a: 1140 }]);
assert.deepEqual(fasceApertura({ ...giorno, mattina_fine: null, pomeriggio_inizio: null }), [{ da: 540, a: 1140 }]); // orario continuato
assert.deepEqual(fasceApertura({ ...giorno, attivo: false }), []); // centro chiuso

const leggi = (b: { da: number; a: number }[]) => b.map((x) => `${orario(x.da)}-${orario(x.a)}`).join(' ');
const occupati = [{ da: 600, a: 660 }, { da: 690, a: 720 }, { da: 900, a: 1020 }]; // 10-11, 11:30-12, 15-17

assert.equal(leggi(buchiLiberi(aperture, occupati)), '09:00-10:00 11:00-11:30 12:00-13:00 14:00-15:00 17:00-19:00');
// Oggi alle 11:40: la mattina riparte da mezzogiorno
assert.equal(leggi(buchiLiberi(aperture, occupati, 700)), '12:00-13:00 14:00-15:00 17:00-19:00');
// Un appuntamento a cavallo della pausa toglie la fine della mattina e l'inizio del pomeriggio
assert.equal(leggi(buchiLiberi(aperture, [{ da: 760, a: 860 }])), '09:00-12:40 14:20-19:00');
// I buchi sotto la mezz'ora non contano, gli appuntamenti fuori orario non sfondano le fasce
assert.equal(leggi(buchiLiberi(aperture, [{ da: 560, a: 760 }, { da: 840, a: 1130 }, { da: 1200, a: 1260 }])), '');
// Appuntamenti sovrapposti (due trattamenti insieme) non creano buchi finti
assert.equal(leggi(buchiLiberi(aperture, [{ da: 540, a: 700 }, { da: 600, a: 640 }])), '11:40-13:00 14:00-19:00');
// Senza appuntamenti la giornata è tutta libera; a centro chiuso niente
assert.equal(leggi(buchiLiberi(aperture, [])), '09:00-13:00 14:00-19:00');
assert.equal(leggi(buchiLiberi([], occupati)), '');

console.log('orari liberi: tutto a posto');
