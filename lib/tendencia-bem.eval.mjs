// =============================================================================
// EVAL: tendência do Bem-estar (lib/tendencia-bem.ts).
// Rodar:  npm run eval:tendencia-bem
// =============================================================================
import {
  pontos, resumo, valorDe, juntar, horas, emPalavras, emNumero, fraseMudanca, rumo, distribuicao,
  porDiaDaSemana, rotuloPonto, marcasDoEixo, trechos, sequencias, rotuloEixo, frasePonto, doPeriodo, DIAS_TENDENCIA,
} from './tendencia-bem.ts';
import { somarDias } from './humor.ts';

const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}\n     esperado ${JSON.stringify(b)}\n     veio     ${JSON.stringify(a)}`); };
const hoje = '2026-12-15';
const r = (data, humor, energia = null, sono_horas = null) => ({ id: data, data, humor, energia, sono_horas });

// 1. o eixo é o calendário
const rs = [r('2026-12-15', 4, 5, '7.5'), r('2026-12-13', 2), r('2026-12-09', 3, 3, 6), r('2026-12-08', 1)];
const p7 = pontos(rs, hoje, 7);
eq(p7.length, 7, '7 dias = 7 pontos, com ou sem registro');
eq([p7[0].inicio, p7[6].inicio], ['2026-12-09', hoje], 'começa 6 dias atrás e termina hoje');
eq(p7.map(p => p.humor), [3, null, null, null, 2, null, 4], '⚠️ dia sem registro é vazio, não some nem vira zero');
eq(p7.map(p => p.sono), [6, null, null, null, null, null, 7.5], 'sono em texto do banco vira número; sem resposta é vazio');
eq(pontos(rs, hoje, 30).length, 30, '30 dias = 30 pontos');
const sem = pontos(rs, hoje, 91);
eq([sem.length, sem[12].fim, sem[0].inicio], [13, hoje, '2026-09-16'], '3 meses = 13 semanas, a última termina hoje');
eq([sem[12].humor, sem[12].n, sem[12].registro], [3, 3, null], 'a semana é a média dos registros dela');
eq(pontos([], hoje, 30).every(p => p.humor === null && p.n === 0), true, 'sem registro nenhum não quebra');
for (const h of ['2026-03-01', '2028-03-01', '2027-01-01', '2026-11-30']) for (const p of [7, 30, 91]) {
  const x = pontos([], h, p), passo = p === 91 ? 7 : 1;
  eq([x.length, x.at(-1).fim, x.every((q, i) => !i || q.inicio === somarDias(x[i - 1].inicio, passo))], [p / passo, h, true], `calendário seguido em ${h}/${p}`);
}

// 2. valores
eq([valorDe(r('x', 3, 0), 'energia'), valorDe(r('x', 3, null), 'energia'), valorDe(r('x', 3, 2, 0), 'sono'), valorDe(r('x', 3, 2, ''), 'sono'), valorDe(r('x', 3, 2, 'abc'), 'sono')], [null, null, 0, null, null], 'energia 0/nula = não respondeu; sono 0h é resposta; texto inválido não vira número');

// 3. resumo e comparação
const serie = (ate, n, humor) => Array.from({ length: n }, (_, i) => r(somarDias(ate, -i), humor));
const dois = [...serie(hoje, 30, 4), ...serie('2026-11-15', 30, 3)];
eq(resumo(dois, 'humor', hoje, 30), { n: 30, media: 4, diferenca: 1 }, '30 dias contra os 30 anteriores, sem vazar dia');
eq(doPeriodo(dois, hoje, 30).length, 30, '30 dias são 30, não 31');
eq(resumo([...serie(hoje, 30, 4), ...serie('2026-11-15', 7, 3)], 'humor', hoje, 30).diferenca, null, '⚠️ poucos registros antes: não compara');
eq(resumo([], 'sono', hoje, 7), { n: 0, media: null, diferenca: null }, 'vazio');
eq(resumo([...serie(hoje, 91, 4), ...serie('2026-09-15', 91, 2)], 'humor', hoje, 91), { n: 91, media: 4, diferenca: 2 }, '3 meses contra os 3 anteriores');
eq(somarDias(hoje, 1 - 2 * 91) >= somarDias(hoje, -DIAS_TENDENCIA), true, 'o que é carregado cobre o período anterior inteiro');

// 4. textos
eq([7.5, 8, 6.25, 7.999, 0].map(horas), ['7h30', '8h', '6h15', '8h', '0h'], 'horas sem "7.5h" nem "7h60"');
eq([emPalavras(3.6, 'humor'), emPalavras(2.4, 'energia'), emPalavras(7.5, 'sono')], ['Bem', 'Baixa', '7h30'], 'valor em palavras');
eq([3.44, 3.46, 3.52].map(v => [emNumero(v, 'humor'), emPalavras(v, 'humor')]), [['3,4 de 5', 'Normal'], ['3,5 de 5', 'Bem'], ['3,5 de 5', 'Bem']], '⚠️ o mesmo número tem sempre a mesma palavra');
eq([emNumero(3.44, 'humor'), emNumero(4, 'energia'), emNumero(7, 'sono')], ['3,4 de 5', '4 de 5', null], 'número com vírgula');
eq([rumo(0.2), rumo(-0.3), rumo(0.25)], ['igual', 'desce', 'sobe'], 'mudança pequena é "parecido"');
eq(fraseMudanca(0.4, 'humor', 30), '0,4 ponto a mais que nos 30 dias anteriores', 'frase do humor');
eq(fraseMudanca(-0.5, 'sono', 7), '30 min a menos que nos 7 dias anteriores', 'frase do sono em minutos');
eq(fraseMudanca(1.5, 'sono', 91), '1h30 a mais que nos 3 meses anteriores', 'frase do sono em horas');
eq(fraseMudanca(0.1, 'energia', 7), 'Parecido com os 7 dias anteriores', 'frase parecido');
eq([rotuloPonto(p7[6], hoje), rotuloPonto(p7[5], hoje), rotuloPonto(sem[12], hoje)], ['Hoje', 'Ontem', '09/12 a 15/12'], 'rótulos');
eq(frasePonto(p7[6], ['humor', 'energia', 'sono'], hoje), 'Hoje: humor bem (4 de 5), energia muito alta (5 de 5), sono 7h30', 'leitor de tela');
eq(frasePonto(p7[5], ['humor'], hoje), 'Ontem: sem registro', 'leitor de tela, dia vazio');

// 5. distribuição e dia da semana: nada se perde
eq(distribuicao(rs, 'humor').map(f => f.dias), [0, 1, 1, 1, 1], 'humor do melhor pro pior');
const sonos = [5.9, 6, 6.9, 7, 9, 9.1].map((s, i) => r(somarDias(hoje, -i), 3, null, s));
eq(distribuicao(sonos, 'sono').map(f => f.dias), [1, 2, 2, 1], 'bordas das faixas de sono');
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (let k = 0; k < 300; k++) {
  const lista = Array.from({ length: 90 }, (_, i) => r(somarDias(hoje, -i), 1 + Math.floor(rnd() * 5), rnd() < .3 ? null : 1 + Math.floor(rnd() * 5), rnd() < .4 ? null : Math.round(rnd() * 24) / 2)).filter(() => rnd() < .7);
  for (const m of ['humor', 'energia', 'sono']) {
    const n = lista.filter(x => valorDe(x, m) != null).length;
    if (distribuicao(lista, m).reduce((a, f) => a + f.dias, 0) !== n) { eq(0, 1, `distribuição de ${m} perdeu dia`); break; }
    const pt = pontos(lista, hoje, 30), esp = doPeriodo(lista, hoje, 30).filter(x => valorDe(x, m) != null).length;
    if (pt.filter(p => p[m] != null).length !== esp) { eq(0, 1, `pontos de ${m} perdeu dia`); break; }
  }
}
eq(porDiaDaSemana([r('2026-12-15', 4), r('2026-12-08', 2), r('2026-12-14', 5)], 'humor'), [null, null, 3, null, null, null, null], 'terça com 2 registros aparece; segunda com 1, não');

// 6. desenho
eq(trechos([1, null, 3, 4], i => i * 10), [{ de: [0, 1], ate: [20, 3], falha: true }, { de: [20, 3], ate: [30, 4], falha: false }], 'buraco vira trecho tracejado');
eq(trechos([null, 2, null], i => i), [], 'um ponto só não vira linha');
eq(sequencias(trechos([1, 2, 3, null, 4, null, 5, 5], i => i)).map(q => q.map(t => t.de[0])), [[0, 1], [6]], 'fundo contínuo só onde não há buraco');
eq([rotuloEixo(p7[6], 7), rotuloEixo(p7[6], 30)], ['ter', '15/12'], 'em 7 dias, o nome do dia');
eq(marcasDoEixo(30, 10), [4, 9, 14, 19, 24, 29], 'no celular, uma data a cada 5 dias, sempre com a última');
eq(marcasDoEixo(7, 60), [0, 1, 2, 3, 4, 5, 6], '7 dias mostram todas');
eq(marcasDoEixo(30, 0), [], 'sem largura ainda');
eq(juntar([r(hoje, 5)], [r(hoje, 1), r('2026-11-01', 2)], '2026-11-15').map(x => x.humor), [2, 5], '⚠️ o recém tocado vence o que veio do servidor antes');

console.log(falhas.length ? `✗ ${falhas.length} de ${total} falharam\n - ${falhas.join('\n - ')}` : `✓ ${total} casos`);
process.exit(falhas.length ? 1 : 0);
