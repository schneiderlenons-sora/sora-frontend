// =============================================================================
// EVAL do "quantas vezes" das contas que se repetem (Sora Negócios).
//
// A tela calcula a data final a partir do número de vezes; o servidor gera as
// ocorrências por essa data. Se as duas aritméticas divergirem, "11 vezes"
// vira 10 ou 12 parcelas. Relato do Jackson (24/12/2026).
//
// Rodar: npm run eval:serie-negocio
// =============================================================================
import { createRequire } from 'node:module';
import { ocorrenciaSerie, fimPorVezes, vezesAte, MAX_VEZES_SERIE, planoComEntrada } from './lancamentos.ts';

const require = createRequire(import.meta.url);
const back = require('../../sora-backend/src/services/serieNegocio.js');

const falhas = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`); };

// §1 a aritmética da tela é a do servidor, dia a dia.
const ancoras = ['2026-01-31', '2026-12-25', '2028-02-29', '2026-10-30', '2026-03-01', '2026-08-31'];
for (const a of ancoras) for (const r of ['semanal', 'mensal', 'anual']) for (let n = 0; n <= 60; n++) {
  eq(ocorrenciaSerie(a, r, n), back.ocorrencia(a, r, n), `ocorrencia(${a}, ${r}, ${n}) = backend`);
}

// §2 "11 vezes" a partir de 25/12/2026 → o servidor gera exatamente 11.
const fim = fimPorVezes('2026-12-25', 'mensal', 11);
eq(fim, '2027-10-25', '11 vezes mensais terminam em 25/10/2027');
const primeira = { id: 'a', serie_id: 's', recorrente: true, recorrencia: 'mensal', status: 'pendente',
  vencimento: '2026-12-25', data: '2026-12-25', serie_ate: fim, valor: 15200 };
eq(1 + back.planejarSerie([primeira], '2026-12-24').length, 11, 'servidor gera 11 no total');
for (const [r, v] of [['semanal', 30], ['mensal', 48], ['anual', 3], ['mensal', 2]]) {
  const p = { ...primeira, recorrencia: r, serie_ate: fimPorVezes('2026-12-25', r, v) };
  eq(1 + back.planejarSerie([p], '2026-12-24').length, v, `${v} vezes ${r}: servidor gera ${v}`);
}

// §2b o máximo do formulário cabe no teto do servidor: tudo é gerado (em
// passadas de até 60, como o job faz dia a dia).
for (const r of ['semanal', 'mensal', 'anual']) {
  const max = MAX_VEZES_SERIE[r];
  let linhas = [{ ...primeira, recorrencia: r, serie_ate: fimPorVezes('2026-12-24', r, max), vencimento: '2026-12-24', data: '2026-12-24' }];
  for (let passada = 0; passada < 10; passada++) {
    const novas = back.planejarSerie(linhas, '2026-12-24');
    if (!novas.length) break;
    linhas = [...linhas, ...novas];
  }
  eq(linhas.length, max, `${r}: o máximo do formulário (${max}) sai inteiro do servidor`);
}

// §3 a data digitada mostra quantas vezes dá.
eq(vezesAte('2026-12-25', 'mensal', '2027-12-25'), { vezes: 13, ultima: '2027-12-25' }, 'até 25/12/2027 são 13');
eq(vezesAte('2026-12-25', 'mensal', '2027-12-20'), { vezes: 12, ultima: '2027-11-25' }, 'fim no meio do mês conta só as que cabem');
eq(vezesAte('2026-01-31', 'mensal', '2026-04-30'), { vezes: 4, ultima: '2026-04-30' }, 'fim de mês');
eq(vezesAte('2026-12-25', 'mensal', '2026-12-25'), { vezes: 1, ultima: '2026-12-25' }, 'fim no próprio dia: 1 vez');
eq(vezesAte('2026-12-25', 'mensal', '2026-12-01'), null, 'fim antes da primeira: nada');
eq(vezesAte('', 'mensal', '2027-01-01'), null, 'sem âncora: nada');
eq(fimPorVezes('2026-12-25', 'mensal', 1), '2026-12-25', '1 vez: só esta');

// §4 ENTRADA + PARCELAS (Jackson, 24/12/2026): entrada + parcelas = total, sempre.
eq(planoComEntrada(300000, 50000, 10), { entrada: 50000, parcela: 25000, sobra: 0 }, '3.000 com 500 de entrada em 10x');
eq(planoComEntrada(300000, 50000, 3), { entrada: 50001, parcela: 83333, sobra: 1 }, 'resto que não divide: centavo vai pra entrada');
eq(planoComEntrada(100, 41, 59), { entrada: 41, parcela: 1, sobra: 0 }, 'parcela de 1 centavo');
eq('erro' in planoComEntrada(100, 1, 100), true, 'parcela abaixo de 1 centavo: erro');
eq('erro' in planoComEntrada(1000, 1000, 2), true, 'entrada igual ao total: erro');
eq('erro' in planoComEntrada(1000, 0, 2), true, 'sem entrada: erro');
eq('erro' in planoComEntrada(1000, 100, 0), true, 'sem parcelas: erro');
eq('erro' in planoComEntrada(1000, 100, 61), true, 'acima de 60 parcelas: erro');
eq('erro' in planoComEntrada(1000, 100, 2.5), true, 'parcelas não inteiras: erro');
for (let total = 2; total <= 5000; total += 37) for (const ent of [1, Math.floor(total / 3), total - 1]) for (const n of [1, 2, 3, 7, 10, 12, 60]) {
  const p = planoComEntrada(total, ent, n);
  if ('erro' in p) continue;
  eq(p.entrada + p.parcela * n, total, `soma fecha (${total}, ${ent}, ${n})`);
  eq(p.sobra < n && p.sobra >= 0 && p.parcela >= 1, true, `sobra menor que as parcelas (${total}, ${ent}, ${n})`);
}
// A série das parcelas (1ª um mês depois, N vezes) gera exatamente N no servidor.
for (const n of [2, 10, 12, 24]) {
  const pri = '2027-01-31';
  const linha = { id: 'p', serie_id: 's2', recorrente: true, recorrencia: 'mensal', status: 'pendente',
    vencimento: pri, data: pri, serie_ate: fimPorVezes(pri, 'mensal', n), valor: 25000 };
  eq(1 + back.planejarSerie([linha], '2026-12-31').length, n, `${n} parcelas a partir de 31/01 → servidor gera ${n}`);
}

if (falhas.length) {
  console.error(`✗ ${falhas.length} falha(s):`);
  falhas.slice(0, 20).forEach((f) => console.error('  ·', f));
  process.exit(1);
}
console.log('✓ quantas vezes da série: tela = servidor');
