// EVAL: lib/por-categoria.ts = sora-backend/src/services/porCategoria.js
// Rodar: npm run eval:por-categoria
import { createRequire } from 'module';
import assert from 'assert';
const F = await import('./por-categoria.ts');
const B = createRequire(import.meta.url)('../../sora-backend/src/services/porCategoria.js');
let n = 0; const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };
const nomes = ['Compras', '🛍️ Compras', 'compras ', '99', '↩️ Reembolso', 'Reembolso', '📦', 'Farmacia', '💊 Farmácia', null, '🏋️ Academia', 'Minhas  Compras', '13º salário'];
for (const c of nomes) { eq(F.chaveCategoria(c), B.chaveCategoria(c), String(c)); eq(F.nomeLimpo(c), B.nomeLimpo(c)); }
let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 2000; i++) {
  const ls = Array.from({ length: Math.floor(r() * 15) }, () => ({ categoria: nomes[Math.floor(r() * nomes.length)], valor: Math.round(r() * 1e5) / 100 }));
  eq(F.somarPorCategoria(ls), B.somarPorCategoria(ls), 'painel = servidor');
  eq(F.somarPorCategoria(ls, { padrao: 'Outros' }), B.somarPorCategoria(ls, { padrao: 'Outros' }));
}
eq(F.opcoesDeCategoria([{ categoria: '🛍️ Compras' }, { categoria: 'Compras' }, { categoria: 'Água' }, { categoria: null }]),
  [{ chave: 'água', nome: 'Água' }, { chave: 'compras', nome: 'Compras' }], 'o filtro mostra Compras uma vez');
console.log(`por-categoria: ${n} verificações ok`);
