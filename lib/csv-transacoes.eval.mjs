// EVAL: CSV das transações abre no Excel brasileiro e volta igual na importação.
// Rodar: npm run eval:csv-transacoes
import { csvTransacoes } from './csv-transacoes.ts';
import { analisarCSV } from './importar-tabela.ts';
const falhas = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}: ${JSON.stringify(a)}`); };
const base = { tipo: 'Gasto', categoria: '🛒 Mercado, feira', carteira_nome: 'C6; conta', pago: true };
const csv = csvTransacoes([
  { ...base, data: '2026-12-04T00:00:00+00:00', valor: 9.1, observacao: 'Pão, leite; "café"\nda tarde' },
  { ...base, data: '2026-12-05T00:00:00+00:00', valor: 1234.56, observacao: '=SOMA(A1)', pago: false },
  { ...base, data: '2026-12-06T00:00:00+00:00', valor: 0.1 + 0.2, observacao: null, tipo: 'Recebimento' },
]);
const linhas = csv.replace('\uFEFF', '').split('\r\n');
eq(linhas.length, 4, 'quebra de linha na descrição não cria linha');
const colunas = (l) => l.match(/("([^"]|"")*"|[^;]*)(;|$)/g).filter(Boolean).map((c) => c.replace(/;$/, ''));
eq(linhas.map((l) => colunas(l).length), [7, 7, 7, 7], 'sempre 7 colunas');
eq(linhas.slice(1).map((l) => colunas(l)[4]), ['9,10', '1234,56', '0,30'], 'centavos com vírgula');
eq(colunas(linhas[1])[0], '04/12/2026', 'data com ano');
eq(colunas(linhas[2])[3], '"\'=SOMA(A1)"', 'texto não vira fórmula');
eq(csv[0], '\uFEFF', 'acentos no Excel');
eq(analisarCSV(csv.replace('\uFEFF', ''), {}).txs.map((t) => [t.data, t.tipo, t.valor]),
  [['2026-12-04', 'Gasto', 9.1], ['2026-12-05', 'Gasto', 1234.56], ['2026-12-06', 'Recebimento', 0.3]], 'importar de volta');
if (falhas.length) { console.error(falhas.join('\n')); process.exit(1); }
console.log('OK csv-transacoes');
