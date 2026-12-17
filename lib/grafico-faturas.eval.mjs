// EVAL: o gráfico "Faturas" = os valores dos cards. Rodar: npm run eval:grafico-faturas
import assert from 'assert';
const { barrasDasFaturas, rotuloCurto, rotuloLongo, valorNaTela, mesPorExtenso, competenciaNoPasso } = await import('./grafico-faturas.ts');
const { competenciaAtual, competenciaVizinha } = await import('./ciclo-fatura.ts');
let n = 0; const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

const A = { id: 'a', nome: 'PicPay', tipo: 'Crédito', dia_fechamento: 5, dia_vencimento: 10 };
const B = { id: 'b', nome: 'Nubank', tipo: 'Crédito', dia_fechamento: 5, dia_vencimento: 10 };
const atual = competenciaAtual(A), antes = competenciaVizinha(A, atual, -1);
const mapa = (o) => (id, comp) => o[`${id}|${comp}`];
const cheio = (f, r, banco = false) => ({ fatura: f, restante: r, do_banco: banco });
const tudo = (v) => () => v;

// ── O relato: a barra da fatura em curso é a soma dos cards.
const V = { [`a|${atual}`]: cheio(1166.51, 1166.51), [`b|${atual}`]: cheio(262.01, 262.01), [`a|${antes}`]: cheio(852.43, null, true), [`b|${antes}`]: cheio(0, null, true) };
let bs = barrasDasFaturas({ cartoes: [A, B], mesIndex: 0, pula: {}, valor: mapa(V) });
eq(bs.length, 6); eq(bs[5].exibida, true); eq(bs[5].total, 1428.52, 'em curso = soma dos cards');
eq(bs[4].total, 852.43, 'fechada em zero pelo banco conta zero'); eq(bs[4].itens.map((i) => i.fechadaPeloBanco), [true, true]);
eq(bs[0].total, null, 'falta valor: não mostra soma parcial');
// ── Pagou uma parte: a barra acompanha o que falta (o card e o topo).
bs = barrasDasFaturas({ cartoes: [A], mesIndex: 0, pula: {}, valor: tudo(cheio(500, 300)) });
eq(bs[5].total, 300); eq(bs[4].total, 500, 'a passada entra pelo total');
eq(valorNaTela(cheio(500, 0), 0), 0, 'quitada: falta zero'); eq(valorNaTela(cheio(500, 0), -1), 500);
// ── Fatura atual paga: a tela pula pra seguinte, e o gráfico junto.
bs = barrasDasFaturas({ cartoes: [A, B], mesIndex: 0, pula: { a: true }, valor: tudo(cheio(1, 1)) });
eq(bs[5].itens[0].competencia, competenciaVizinha(A, atual, 1)); eq(bs[5].itens[1].competencia, atual);
eq(bs[5].rotulo, rotuloCurto([atual, competenciaVizinha(A, atual, 1)]), 'meses diferentes: os dois no rótulo');
for (const k of [-3, -1, 0, 2, 12]) for (const pu of [true, false])
  eq(barrasDasFaturas({ cartoes: [A], mesIndex: k, pula: { a: pu }, valor: tudo(cheio(1, 1)) })[5].itens[0].competencia, competenciaNoPasso(A, k, pu));
// ── Outra moeda sem câmbio: fica de fora da soma, sem virar zero calado.
bs = barrasDasFaturas({ cartoes: [A, { ...B, moeda: 'USD' }], mesIndex: 0, moedaBase: 'BRL', pula: {}, valor: tudo(cheio(10, 10)) });
eq(bs[5].total, 10); eq(bs[5].itens[1].valor, null);
// ── Rótulos.
eq(rotuloCurto(['2026-12', '2027-01', '2026-12']), 'Dez/Jan'); eq(rotuloCurto(['2026-12']), 'Dez'); eq(rotuloCurto([]), '');
eq(rotuloLongo(['2027-01'], mesPorExtenso), 'Janeiro de 2027'); eq(rotuloLongo(['2026-12', '2027-01'], mesPorExtenso), 'Dez de 2026 e Jan de 2027');
eq(rotuloLongo(['2026-11', '2026-12'], mesPorExtenso), 'Nov e Dez de 2026');
console.log(`grafico-faturas: ${n} verificações ok`);
