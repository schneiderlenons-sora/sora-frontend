// EVAL: lib/resumo-importacao.ts — o aviso de importação diz onde as linhas ficaram.
// Rodar: npm run eval:resumo-importacao
import assert from 'assert';
const { destinoDaImportacao, nomeDoMes } = await import('./resumo-importacao.ts');
let n = 0; const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };
const HOJE = '2026-12-16';
const XP = { tipo: 'Crédito', dia_fechamento: 14, dia_vencimento: 20, fechamento_dia_proxima: true };
const d = (...ds) => ds.map((data) => ({ data }));
eq(destinoDaImportacao(d('2026-11-16', '2026-11-26', '2026-12-02', '2026-11-06'), XP, HOJE),
  { por: 'fatura', partes: [{ ym: '2026-12', qtd: 3 }, { ym: '2026-11', qtd: 1 }], texto: '3 na fatura de dezembro e 1 na de novembro' }, 'o relato: compras de novembro na fatura de dezembro');
eq(destinoDaImportacao(d('2026-11-16', '2026-12-02', '2026-11-20'), { tipo: 'Corrente' }, HOJE).texto, '2 em novembro e 1 em dezembro', 'conta: pelo mês da data');
eq(destinoDaImportacao(d('2026-11-16'), { tipo: 'Crédito' }, HOJE).por, 'mes', 'cartão sem fechamento: não inventa fatura');
eq(destinoDaImportacao(d('2026-12-20'), XP, HOJE).texto, '1 na fatura de janeiro de 2027');
eq(destinoDaImportacao(d('2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'), null, HOJE).texto, '1 em dezembro, 1 em novembro, 1 em outubro e 2 em outros meses');
eq(destinoDaImportacao([], XP, HOJE), null); eq(destinoDaImportacao(d('lixo'), XP, HOJE), null);
eq(nomeDoMes('2027-03', HOJE), 'março de 2027');
console.log(`resumo-importacao: ${n} verificações ok`);
