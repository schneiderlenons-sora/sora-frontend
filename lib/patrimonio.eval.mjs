// npm run eval:patrimonio — gráfico do patrimônio total e planilha de investimentos.
import { fatias, serie, variacao } from './patrimonio.ts';
import { abasDeInvestimentos, textoRendimento } from './exportar-investimentos.ts';
import { montarXlsx, letraDaColuna, serialDaData } from './xlsx-escrever.ts';
import { inflateRawSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
let n = 0, f = 0;
const eq = (a, b, m) => { n++; const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { f++; console.log(`✗ ${m}\n   esperado ${y}\n   veio     ${x}`); } };

const hoje = { em_conta: 100, caixinhas: 20, reserva: 30, investido: 200, total: 320 };
const h = (data, em_conta, investido) => ({ data, em_conta, caixinhas: null, reserva: null, investido, total: em_conta === null ? null : em_conta + investido });
const P = { hoje, dia: '2026-12-14', historico: [h('2026-10-01', 10, 90), h('2026-11-14', null, 150), h('2026-12-01', 50, 190), h('2026-12-14', 1, 1)] };
{ const s = fatias(hoje); eq(s, { conta: 100, caixinhas: 20, reserva: 30, investimentos: 170 }, '§1 a reserva sai de dentro dos investimentos'); eq(s.conta + s.caixinhas + s.reserva + s.investimentos, hoje.total, '§1 as fatias somam o total'); }
eq(serie(P, 'total', 'all').map((x) => [x.data, x.valor]), [['2026-10-01', 100], ['2026-12-01', 240], ['2026-12-14', 320]], '§2 dia sem total não vira zero; hoje é o valor de agora');
eq(serie(P, 'investido', 'all').map((x) => x.valor), [90, 150, 190, 200], '§2 investimentos aproveita todos os dias');
eq(serie(P, 'investido', '30').map((x) => x.data), ['2026-11-14', '2026-12-01', '2026-12-14'], '§2 30 dias');
eq([serie(undefined, 'total', '30'), serie({ ...P, historico: [] }, 'total', '30').length], [[], 1], '§2 sem dados / só hoje');
eq(variacao(serie(P, 'total', 'all')), { valor: 220, pct: 220.00000000000003, desde: '2026-10-01' }, '§3 variação');
eq([variacao([{ data: 'a', valor: 1 }]), variacao([{ data: 'a', valor: -50 }, { data: 'b', valor: 50 }])], [null, { valor: 100, pct: null, desde: 'a' }], '§3 um ponto / base negativa sem %');

const dados = {
  investimentos: [
    { nome: 'RDB velho', tipo: 'RDB', valor_atual: 0, valor_aportado: 500 },
    { nome: '=HYPERLINK("x")', tipo: 'CDB', instituicao: 'Banco & Cia <Inter>', valor_atual: 1100.55, valor_aportado: 1000, indexador: 'CDI', percentual_indexador: 100, quantidade: 1.5, data_compra: '2026-01-31T00:00:00+00:00', is_reserva_emergencia: true },
  ],
  movimentos: [{ data: '2026-11-01', classe: 'provento', operacao: 'PAGAMENTO_DIVIDENDOS', valor: 12.3, ir: 1.2, investimentos: { nome: 'Ação', ticker: 'ABCD3', tipo: 'Ações' } }],
  aportes: [{ data: '2026-12-01', tipo: 'aporte', valor: 1000, descricao: 'mensal 😀', investimentos: { nome: 'CDB' } }],
  caixinhas: [{ nome: 'Viagem', saldo: 300, indexador: 'CDI', indexador_pct: 100 }],
  historico: [h('2026-11-14', null, 150), h('2026-12-01', 50, 190)],
};
const abas = abasDeInvestimentos(dados);
eq(abas.map((a) => [a.nome, a.linhas.length]), [['Carteira', 3], ['Aportes e rendimentos', 2], ['Evolução do patrimônio', 2]], '§4 três abas');
eq(abas.every((a) => a.linhas.every((l) => l.length === a.colunas.length)), true, '§4 toda linha tem todas as colunas');
const col = (i, t) => abas[i].colunas.findIndex((c) => c.titulo === t);
eq([abas[0].linhas[0][col(0, 'Resultado')], abas[0].linhas[0][col(0, 'Rendimento')], abas[0].linhas[1][col(0, 'Situação')], abas[0].linhas[1][col(0, 'Resultado')]], [100.55, '100% do CDI', 'Resgatado', null], '§4 resultado; resgatado não vira prejuízo de 100%');
eq(abas[1].linhas.map((l) => [l[0], l[3], l[4], l[9]]), [['2026-12-01', 'Aporte', 'mensal 😀', 'Lançado na Sora'], ['2026-11-01', 'Rendimento', 'Pagamento dividendos', 'Banco']], '§4 movimentações, da mais nova');
eq(abas[2].linhas[0], ['2026-11-14', null, null, 150, null, null], '§4 sem registro fica em branco');
eq([textoRendimento({ indexador: 'IPCA', taxa_anual: 5.5 }), textoRendimento({ taxa_anual: 12 }), textoRendimento({})], ['IPCA + 5,5%', '12% a.a.', ''], '§4 rendimento por extenso');
eq([letraDaColuna(0), letraDaColuna(25), letraDaColuna(26), letraDaColuna(701), letraDaColuna(702)], ['A', 'Z', 'AA', 'ZZ', 'AAA'], '§5 colunas');
eq([serialDaData('2026-12-14'), serialDaData('1900-03-01'), serialDaData('x')], [46370, 61, null], '§5 datas do Excel');

// Lê o zip de volta pelo diretório central.
const buf = Buffer.from(montarXlsx(abas)); const arqs = {};
{ const fim = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); let p = buf.readUInt32LE(fim + 16); for (let i = 0; i < buf.readUInt16LE(fim + 10); i++) { const met = buf.readUInt16LE(p + 10), tam = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42); const nome = buf.toString('utf8', p + 46, p + 46 + nl); const ini = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28); const d = buf.subarray(ini, ini + tam); arqs[nome] = (met ? inflateRawSync(d) : d).toString('utf8'); p += 46 + nl; } }
eq(Object.keys(arqs).length, 8, '§6 zip com todos os arquivos');
const s1 = arqs['xl/worksheets/sheet1.xml'];
eq([s1.includes('<f>'), s1.includes('Banco &amp; Cia &lt;Inter&gt;'), s1.includes('<v>1100.55</v>'), s1.includes('=HYPERLINK(&quot;x&quot;)')], [false, true, true, true], '§6 texto escapado e nunca fórmula; valor como número');
eq(arqs['xl/worksheets/sheet2.xml'].includes('mensal 😀'), true, '§6 emoji preservado');
if (process.argv[2]) writeFileSync(process.argv[2], buf);
console.log(`${n} verificações · ${f ? `${f} FALHAS` : 'todas ok'}`); process.exit(f ? 1 : 0);
