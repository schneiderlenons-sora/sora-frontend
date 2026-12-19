import { porDia, maioresGastos, nomeDaLoja, porLoja, assinaturasDoMes, manchete, porque, mediaDosOutros } from './relatorio-mes.ts';
import { CATEGORIA_FATURA } from './categorizar.ts';
let ok = 0, falha = 0;
const eq = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { falha++; console.log('FALHA', n, JSON.stringify(a), '≠', JSON.stringify(b)); } };
const t = (data, valor, observacao, x = {}) => ({ id: data + observacao, data, valor, tipo: 'Gasto', categoria: 'Mercado', observacao, ...x });
const txs = [
  t('2026-12-05', 100, 'Extra'), t('2026-12-05', 50, 'EXTRA'), t('2026-12-31', 10, 'Café'),
  t('2026-12-06', 39.9, '[Recorrente] Netflix', { categoria: 'Assinaturas' }), t('2026-12-07', 39.9, 'Netflix', { categoria: 'Assinaturas' }),
  t('2026-12-08', 900, 'Pix', { transferencia: true }), t('2026-12-08', 800, 'Fatura', { categoria: CATEGORIA_FATURA }),
  t('2026-12-08', 700, 'Fora', { ignorar_em: '2026-12-09' }), t('2026-12-01', 5000, 'Salário', { tipo: 'Recebimento', categoria: 'Salário' }),
  t('2026-11-30', 77, 'Outro mês'),
];
const d = porDia(txs, '2026-12');
eq('31 dias', d.length, 31);
eq('fevereiro', porDia([], '2028-02').length, 29);
eq('soma do dia 5', d[4].gastos, 150);
eq('maior primeiro no dia', d[4].txs.map((x) => x.valor), [100, 50]);
eq('transferência, fatura e ignorada fora', d[7].gastos, 0);
eq('receita no dia 1', [d[0].receitas, d[0].gastos], [5000, 0]);
eq('calendário fecha com os gastos válidos do mês', d.reduce((s, x) => s + x.gastos, 0).toFixed(2), '239.80');
eq('maiores', maioresGastos(txs, 2).map((x) => x.valor), [100, 77]);
for (const [a, b] of [['[Recorrente] Netflix', 'Netflix'], ['[Previsto] [Fixa] Luz', 'Luz'], ['Tok&Stok 3/10', 'Tok&Stok'], ['Sofá (2/12)', 'Sofá'], ['Geladeira - parcela 2 de 5', 'Geladeira'], ['Posto 24', 'Posto 24'], [null, '']]) eq(`loja ${a}`, nomeDaLoja(a), b);
eq('lojas juntam caixa e acento', porLoja([t('2026-12-01', 1, 'Pão de Açúcar'), t('2026-12-02', 2, 'PAO DE ACUCAR')]).map((l) => [l.total, l.vezes]), [[3, 2]]);
eq('sem descrição não é loja', porLoja([t('2026-12-01', 1, ''), t('2026-12-01', 1, null)]), []);
eq('assinaturas', assinaturasDoMes(txs, new Set(['assinaturas']), (c) => c).map((l) => [l.nome, l.vezes, l.total]), [['Netflix', 2, 79.8]]);
const f = (v) => `R$${v}`; const id = (c) => c;
const A = (c, cats = []) => ({ mes: '2026-12', mes_anterior: '2026-11', comparacao: { ate_dia: 19, ...c }, categorias: cats, meses: [] });
const frase = (a) => porque(a, 'novembro', f, id).map((p) => p.t).join('');
eq('menos, com a culpada', frase(A({ gastos: 500, gastos_ant: 1000 }, [{ categoria: 'Lazer', diferenca: 600 }, { categoria: 'Mercado', diferenca: -400 }])), 'Até o dia 19, você gastou R$500 a menos que no mesmo período de novembro. O que mais pesou foi Mercado, com R$400 a menos.');
eq('culpada fraca não entra', frase(A({ gastos: 2000, gastos_ant: 1000, ate_dia: null }, [{ categoria: 'Lazer', diferenca: 200 }])), 'Você gastou R$1000 a mais que em novembro.');
eq('igual', frase(A({ gastos: 1010, gastos_ant: 1000 })), 'Até o dia 19, você gastou praticamente o mesmo que no mesmo período de novembro.');
eq('sem mês anterior', frase(A({ gastos: 10, gastos_ant: 0, ate_dia: null })), 'Não há gastos em novembro para comparar.');
eq('mês vazio', frase(A({ gastos: 0, gastos_ant: 0 })), '');
eq('sobra', manchete({ receitas: 100, gastos: 40, emCurso: false, mesNome: 'maio' }), { rotulo: 'Sobraram em maio', valor: 60, bom: true });
eq('falta', manchete({ receitas: 10, gastos: 40, emCurso: true, mesNome: 'maio' }).valor, 30);
eq('sem receita', manchete({ receitas: 0, gastos: 40, emCurso: true, mesNome: 'maio' }).rotulo, 'Você gastou em maio');
eq('nada', manchete({ receitas: 0, gastos: 0, emCurso: true, mesNome: 'maio' }).valor, null);
eq('média sem o próprio mês nem zerados', mediaDosOutros({ mes: 'c', meses: [{ mes: 'a', gastos: 0 }, { mes: 'b', gastos: 100 }, { mes: 'c', gastos: 900 }, { mes: 'd', gastos: 300 }] }), { media: 200, meses: 2 });
console.log(`relatorio-mes: ${ok} ok, ${falha} falha(s)`); process.exit(falha ? 1 : 0);
