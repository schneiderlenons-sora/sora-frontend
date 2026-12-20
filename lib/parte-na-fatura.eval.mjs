// EVAL — "Só a minha parte" da fatura nos Previstos (migration 233).
// Rodar: npm run eval:parte-na-fatura
import * as P from './parte-na-fatura.ts';
import { previstosRestantesDoMes } from './ainda-vem-mes.ts';
import { projetarMeses, linhasDoMes } from './previstos.ts';
import { montarExtrato } from './extrato-futuro.ts';
const B = (await import('node:module')).createRequire(import.meta.url)('../../sora-backend/src/services/parteNaFatura.js');
let ok = 0; const falhas = [];
const eq = (a, b, m) => (JSON.stringify(a) === JSON.stringify(b) ? ok++ : falhas.push(`${m}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`));

// O caso do cliente.
const caso = { cartao_id: 'c', nome: 'Itaú', restante: 7700, venc: '2027-01-01', nos_previstos: true,
  a_receber: [{ pessoa: 'Esposa', valor: 2460 }, { pessoa: 'Mãe', valor: 532 }] };
const meu = { ...caso, previstos_minha_parte: true };
eq(P.valorNoPrevisto(caso), 7700, 'padrão é a fatura inteira');
eq(P.valorNoPrevisto(meu), 4708, 'só a minha parte');
eq(P.valorNoPrevisto({ ...meu, a_receber: [{ pessoa: 'Esposa', valor: 2460 }] }), 5240, 'a mãe já pagou: o dinheiro dela está no saldo');
eq(P.valorNoPrevisto({ ...meu, a_receber: undefined }), 7700, 'todos pagaram: volta à inteira');
eq(P.valorNoPrevisto({ ...meu, restante: 2000 }), 0, 'nunca negativo');
eq(P.usaMinhaParte({ ...meu, a_receber: [] }), false, 'sem ninguém devendo não é "sua parte"');

// As três contas da tela usam o mesmo valor.
const agora = new Date('2026-12-20T15:00:00Z');
const r = previstosRestantesDoMes({ recorrencias: [], dividas: [], faturas: [meu], agora });
eq([r[0].titulo, r[0].valor], ['Fatura Itaú (sua parte)', 4708], 'ainda sai');
eq(linhasDoMes({ ym: '2027-01', k: 1, recorrencias: [], dividas: [], faturas: [meu] })[0].valor, 4708, 'linha do mês');
const proj = projetarMeses({ inicio: '2026-12', quantidade: 2, saldoInicial: 10000, recorrencias: [], dividas: [], faturas: [meu] });
eq(proj[1].eventos.find((e) => e.tipo === 'fatura')?.efeito, -4708, 'evento da projeção');
const ext = montarExtrato({ de: '2026-12-20', ate: '2027-01-31', hoje: '2026-12-20', saldoInicial: 10000, transacoes: [], recorrencias: [], dividas: [], faturas: [meu], quitacoes: [], ajustes: [] });
const linhaExt = JSON.stringify(ext);
eq(linhaExt.includes('Fatura Itaú (sua parte)') && linhaExt.includes('4708') && !linhaExt.includes('7700'), true, 'extrato futuro');

// Painel = servidor.
for (let i = 0; i < 4000; i++) {
  const n = (m) => Math.round(Math.random() * m * 100) / 100;
  const f = { restante: n(9000), previstos_minha_parte: [true, false, undefined][i % 3],
    a_receber: i % 5 ? Array.from({ length: i % 4 }, (_, k) => ({ pessoa: `P${k}`, valor: n(4000) })) : undefined };
  if (P.valorNoPrevisto(f) !== B.valorNoPrevisto(f) || P.usaMinhaParte(f) !== B.usaMinhaParte(f)) falhas.push('painel ≠ servidor ' + JSON.stringify(f));
  else ok++;
}
console.log(`parte-na-fatura: ${ok} ok, ${falhas.length} falha(s)`);
falhas.slice(0, 8).forEach((f) => console.log(' ✗', f));
process.exit(falhas.length ? 1 : 0);
