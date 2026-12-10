// Verifica del passaggio da "Ricordami" della 0.7: node scripts/verifica-ricordami.ts
import assert from 'node:assert/strict';
import { entraConVecchioRicordami } from '../src/stores/authStore.ts';

const memoria = (dati: Record<string, string>) => ({
  dati,
  getItem: (k: string) => dati[k] ?? null,
  removeItem: (k: string) => { delete dati[k]; },
});

// Con "Ricordami" entra con utente e password salvati, e la password in chiaro sparisce
let usati: unknown[] = [];
let m = memoria({ bmp_saved_username: 'giulia', bmp_saved_password: 'segreta', bmp_user_password: 'segreta' });
assert.equal(await entraConVecchioRicordami(async (...a) => { usati = a; }, m), true);
assert.deepEqual(usati, ['giulia', 'segreta', true]); // true = sessione ricordata, la prossima volta entra da sola
assert.deepEqual(m.dati, { bmp_saved_username: 'giulia' });

// Password cambiata nel frattempo: non entra, e la vecchia sparisce lo stesso
m = memoria({ bmp_saved_username: 'giulia', bmp_saved_password: 'vecchia' });
assert.equal(await entraConVecchioRicordami(async () => { throw new Error('Credenziali non valide'); }, m), false);
assert.deepEqual(m.dati, { bmp_saved_username: 'giulia' });

// Senza "Ricordami" non prova nemmeno, ma la copia in chiaro della 0.7 si cancella
m = memoria({ bmp_user_password: 'segreta' });
assert.equal(await entraConVecchioRicordami(async () => assert.fail('non doveva provare'), m), false);
assert.deepEqual(m.dati, {});

console.log('ricordami: tutto a posto');
