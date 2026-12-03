// Compara o porte TS com a régua canônica do backend.
// Rodar: npm run eval:limite-heranca
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { limitesDoMes, INICIO_HERANCA } from './limite-heranca';

const require = createRequire(import.meta.url);
// `limites.js` abre o Supabase no topo; aqui só interessa a função pura.
const dbPath = require.resolve('../../sora-backend/src/db/supabase.js');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {} };
const back = require('../../sora-backend/src/services/limites.js');

assert.equal(INICIO_HERANCA, back.INICIO_HERANCA);

const cats = ['Lazer', 'lazer', '🍔 Lanches', 'Lanches', 'Saúde', '99'];
const refs = ['2026', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02'];
let semente = 7;
const sorteia = (n) => (semente = (semente * 16807) % 2147483647) % n;

let casos = 0;
for (let i = 0; i < 3000; i++) {
  const linhas = Array.from({ length: sorteia(8) }, (_, id) => ({
    id: String(id),
    categoria: cats[sorteia(cats.length)],
    mes_referencia: refs[sorteia(refs.length)],
    limite_mensal: [0, 100, 250][sorteia(3)],
    ativo: sorteia(4) !== 0,
    alerta_enviado: sorteia(2) === 0,
  }));
  for (const mes of refs.slice(1)) {
    assert.deepEqual(limitesDoMes(linhas, mes), back.limitesDoMes(linhas, mes));
    casos++;
  }
}
console.log(`✅ limite-heranca: ${casos} casos iguais ao backend.`);
