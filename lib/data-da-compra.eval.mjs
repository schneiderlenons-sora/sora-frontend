// npm run eval:data-da-compra — parcela mostra a data da COMPRA (Arisson, dez/2026)
// e o porte do painel (SSR) bate com o do servidor.
import { createRequire } from 'node:module';
import { voltarMeses, marcarDataDaCompra, gruposSemPrimeira, textoDataDaCompra } from './data-da-compra.ts';
const req = createRequire(import.meta.url);
const BE = req('../../sora-backend/src/services/dataDaCompra.js');
let n = 0, f = 0;
const eq = (a, b, m) => { n++; const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { f++; console.log(`✗ ${m}\n   esperado ${y}\n   veio     ${x}`); } };

// Celular 10x de R$ 200 em 20/12 (o exemplo dele): datas como o servidor grava (meio-dia SP).
const cel = Array.from({ length: 10 }, (_, i) => {
  const d = new Date(2026, 11 + i, 20, 12); return { id: `c${i + 1}`, data: new Date(d.getTime() + 3 * 3600e3).toISOString(), parcela_num: i + 1, parcela_total: 10, parcela_grupo: 'PCEL' };
});
const comTodas = marcarDataDaCompra(cel, gruposSemPrimeira(cel).primeiras);
eq(comTodas[4].data_compra, '2026-12-20', 'parcela 5/10 (maio) mostra 20/12');
eq(comTodas[0].data_compra, undefined, 'a parcela 1 não ganha nada (a data dela já é a da compra)');
eq(comTodas.map((t) => t.data), cel.map((t) => t.data), 'a data da cobrança NÃO muda (é ela que decide a fatura)');

// Sem a parcela 1 na lista: vem do mapa (o que o banco devolve) ou da conta de meses.
const so5 = [cel[4]];
eq(gruposSemPrimeira(so5).faltam, ['PCEL'], 'pede ao banco só o grupo que faltou');
eq(marcarDataDaCompra(so5, new Map([['PCEL', cel[0].data]]))[0].data_compra, '2026-12-20', 'parcela 1 lida do banco');
eq(marcarDataDaCompra(so5)[0].data_compra, '2026-12-20', 'sem a parcela 1: volta 4 meses (dia 20 ≤ 28)');

// Dia 29–31: o mês pode ter transbordado → sem parcela 1, não inventa.
eq(voltarMeses('2026-03-03', 1), '2026-02-03', 'conta de meses');
eq(voltarMeses('2027-01-15', 2), '2026-11-15', 'vira o ano');
eq(voltarMeses('2026-03-31', 1), null, 'dia 31 não se adivinha');
eq(marcarDataDaCompra([{ data: '2026-03-03T15:00:00Z', parcela_num: 2, parcela_total: 3, parcela_grupo: 'X' }], new Map([['X', '2026-01-31T15:00:00Z']]))[0].data_compra,
  '2026-01-31', '31/01 que transbordou pra 03/03: a parcela 1 diz a verdade');
eq(marcarDataDaCompra([{ data: '2026-03-30T15:00:00Z', parcela_num: 2, parcela_total: 3 }])[0].data_compra, undefined, 'dia 30 sem parcela 1: nada');

// Dado quebrado e não-parcela.
eq(marcarDataDaCompra([{ data: '2026-03-10T15:00:00Z', parcela_num: 2, parcela_total: 3, parcela_grupo: 'Y' }], new Map([['Y', '2026-05-01T15:00:00Z']]))[0].data_compra, undefined, 'compra depois da cobrança: não mostra');
eq(marcarDataDaCompra([{ data: '2026-03-10T15:00:00Z' }, { data: '2026-03-10T15:00:00Z', parcela_num: 2, parcela_total: 1 }]).map((t) => t.data_compra), [undefined, undefined], 'sem parcela, nada');

// Texto.
const t1 = textoDataDaCompra('2026-12-20', '2027-05-20T15:00:00Z'), t2 = textoDataDaCompra('2026-08-20', '2026-12-20T15:00:00Z');
eq([/20/.test(t1), /dez/.test(t1), /2026/.test(t1)], [true, true, true], `outro ano: com o ano (${t1})`);
eq([/20/.test(t2), /ago/.test(t2), /2026/.test(t2), /\./.test(t2)], [true, true, false, false], `mesmo ano: sem ano e sem ponto (${t2})`);

// Porte fiel: painel × servidor em 600 casos.
let iguais = 0;
for (let k = 0; k < 600; k++) {
  const dia = 1 + (k % 31), mes = k % 12, num = 2 + (k % 11), comUm = k % 3 !== 0;
  const cob = new Date(Date.UTC(2026, mes, Math.min(dia, 28), 15)).toISOString();
  const lista = [{ id: 'a', data: cob, parcela_num: num, parcela_total: 12, parcela_grupo: 'G' + (k % 7) }];
  const mapa = comUm ? new Map([['G' + (k % 7), new Date(Date.UTC(2025, mes, dia, 15)).toISOString()]]) : new Map();
  if (JSON.stringify(marcarDataDaCompra(lista, mapa)) === JSON.stringify(BE.marcarDataDaCompra(lista, mapa))) iguais++;
}
eq(iguais, 600, 'painel e servidor dão o mesmo resultado nos 600 casos');

const rota = req('node:fs').readFileSync(new URL('../../sora-backend/src/routes/transacoes.js', import.meta.url), 'utf8');
eq(/comDataDaCompra\(supabase, grupoId,/.test(rota), true, 'a rota GET /transacoes marca a data da compra');
const ssr = req('node:fs').readFileSync(new URL('./ssr-data.ts', import.meta.url), 'utf8');
eq(/marcarDataDaCompra\(lista, primeiras\)/.test(ssr), true, 'o SSR também');

console.log(`${n - f}/${n} verificações${f ? ' — HÁ FALHAS' : ' · todas ok'}`);
if (f) process.exit(1);
