// =============================================================================
// EVAL do porte TS do ciclo da fatura — compara a saída do frontend
// (lib/ciclo-fatura.ts) com a do backend CANÔNICO
// (sora-backend/src/services/cicloFatura.js), campo a campo.
//
// Se os dois divergirem, o painel e o WhatsApp mostram valores diferentes pra
// mesma fatura (bug real: "fatura zerada no zap × R$ 146,89 no painel").
//
// Rodar:   npx tsx lib/ciclo-fatura.eval.mjs
//   (ou:   npm run eval:ciclo)
// Sai com código != 0 se algo divergir.
// =============================================================================

import {
  cicloPorFechamento, cicloPorCompetencia, competenciaAtual, competenciaVizinha,
  cicloMesCalendario, dentroDoCiclo, pertenceAFatura, criterioDaFatura, AGRUPA_POR_BANCO,
} from './ciclo-fatura.ts';

const req = (await import('node:module')).createRequire(import.meta.url);
const B = req('../../sora-backend/src/services/cicloFatura.js');

const falhas = [];
const CAMPOS = ['ini', 'fim', 'fimExcl', 'ultimo', 'venc', 'competencia', 'label', 'porCiclo'];

function comparaCiclo(rotulo, ts, js) {
  for (const k of CAMPOS) {
    if (ts[k] !== js[k]) falhas.push(`${rotulo} · campo ${k}: TS "${ts[k]}" ≠ JS "${js[k]}"`);
  }
}

// ── 1. cicloPorFechamento em toda combinação, 24 meses ──────────────────────
let n = 0;
for (const fech of [1, 3, 5, 17, 24, 28, 29, 30, 31]) {
  for (const venc of [5, 10, 15, 20, 28]) {
    for (let m = 0; m < 24; m++) {
      comparaCiclo(`cicloPorFechamento(2026,${m},${fech},${venc})`,
        cicloPorFechamento(2026, m, fech, venc),
        B.cicloPorFechamento(2026, m, fech, venc));
      n++;
    }
  }
}
console.log(`  cicloPorFechamento: ${n} ciclos comparados`);

// ── 2. Anos de borda (bissexto, virada) ─────────────────────────────────────
n = 0;
for (const Y of [2024, 2027, 2028]) {
  for (const fech of [28, 29, 30, 31]) {
    for (let m = 0; m < 12; m++) {
      comparaCiclo(`cicloPorFechamento(${Y},${m},${fech},10)`,
        cicloPorFechamento(Y, m, fech, 10),
        B.cicloPorFechamento(Y, m, fech, 10));
      n++;
    }
  }
}
console.log(`  bordas (bissexto/virada): ${n} ciclos comparados`);

// ── 3. cicloPorCompetencia (inclui cartão SEM fechamento) ───────────────────
n = 0;
for (const cartao of [
  { dia_fechamento: 5,  dia_vencimento: 15 },
  { dia_fechamento: 24, dia_vencimento: 5 },
  { dia_fechamento: 31, dia_vencimento: 10 },
  { dia_vencimento: 10 },   // sem fechamento → mês-calendário
  {},                       // sem nada
]) {
  for (const comp of ['2026-01', '2026-02', '2026-07', '2026-12', '2027-01']) {
    comparaCiclo(`cicloPorCompetencia(${JSON.stringify(cartao)},${comp})`,
      cicloPorCompetencia(cartao, comp),
      B.cicloPorCompetencia(cartao, comp));
    n++;
  }
}
console.log(`  cicloPorCompetencia: ${n} casos comparados`);

// ── 4. competenciaAtual em datas sensíveis ──────────────────────────────────
n = 0;
for (const cartao of [
  { dia_fechamento: 21, dia_vencimento: 28 },
  { dia_fechamento: 24, dia_vencimento: 5 },
  { dia_fechamento: 31, dia_vencimento: 1 },
  { dia_vencimento: 10 },
]) {
  for (const hoje of ['2026-01-01', '2026-02-28', '2026-07-26', '2026-07-28',
                      '2026-07-29', '2026-12-31', '2028-02-29']) {
    const ts = competenciaAtual(cartao, hoje);
    const js = B.competenciaAtual(cartao, hoje);
    if (ts !== js) falhas.push(`competenciaAtual(${JSON.stringify(cartao)},${hoje}): TS "${ts}" ≠ JS "${js}"`);
    n++;
  }
}
console.log(`  competenciaAtual: ${n} casos comparados`);

// ── 5. competenciaVizinha (navegação, ida e volta) ──────────────────────────
n = 0;
for (const cartao of [{ dia_fechamento: 24, dia_vencimento: 5 }, { dia_fechamento: 5, dia_vencimento: 15 }, {}]) {
  for (const comp of ['2026-01', '2026-07', '2026-12']) {
    for (const delta of [-2, -1, 1, 2]) {
      const ts = competenciaVizinha(cartao, comp, delta);
      const js = B.competenciaVizinha(cartao, comp, delta);
      if (ts !== js) falhas.push(`competenciaVizinha(${JSON.stringify(cartao)},${comp},${delta}): TS "${ts}" ≠ JS "${js}"`);
      n++;
    }
  }
}
console.log(`  competenciaVizinha: ${n} casos comparados`);

// ── 6. Sanidade local do TS (helpers que só existem no front) ──────────────
const cc = cicloPorCompetencia({ dia_fechamento: 5, dia_vencimento: 15 }, '2026-08');
if (!(dentroDoCiclo('2026-07-30', cc) && dentroDoCiclo('2026-08-01T12:00:00.000Z', cc)))
  falhas.push('dentroDoCiclo: caso do cliente (30/07 + 01/08 na mesma fatura) falhou');
if (dentroDoCiclo('2026-08-06', cc)) falhas.push('dentroDoCiclo: 06/08 NÃO deveria estar no ciclo 06/07–05/08');
if (dentroDoCiclo(null, cc)) falhas.push('dentroDoCiclo(null) deveria ser false');
if (cicloMesCalendario('2026-02').fim !== '2026-02-28') falhas.push('cicloMesCalendario fev errado');
console.log('  helpers locais do TS: ok');

// ── 7. pertenceAFatura: parcelamento do Open Finance ──────────────────────
// Caso real (Mercado Pago, jul/2026): compra de 20/06 em 3×. O banco manda as
// TRÊS parcelas com a data da COMPRA — por data, as 3 caíam na fatura de junho;
// no cartão real elas se espalham por julho, agosto e setembro. Quem desempata
// é o `of_bill_id` do emissor (migration 101).
{
  const cartao = { dia_fechamento: 12, dia_vencimento: 17, of_bill_atual: 'bill-ago' };
  const ago = cicloPorCompetencia(cartao, '2026-08');
  const jul = cicloPorCompetencia(cartao, '2026-07');
  const parcela = (bill, v) => ({ data: '2026-06-20', valor: v, of_bill_id: bill, tipo: 'Gasto' });

  // Todas as parcelas vieram vinculadas → o critério da fatura é o vínculo.
  const txsVinculadas = [parcela('bill-jul', 56.66), parcela('bill-ago', 56.66), parcela('bill-set', 56.67)];
  const cBill = criterioDaFatura(txsVinculadas, cartao, true);
  const casos = [
    [cBill === 'bill', 'com tudo vinculado, o critério é o vínculo do emissor'],
    [!pertenceAFatura(parcela('bill-jul', 56.66), cartao, ago, true, cBill), 'parcela 1/3 (julho) não pode entrar na fatura de agosto'],
    [pertenceAFatura(parcela('bill-ago', 56.66), cartao, ago, true, cBill), 'parcela 2/3 tem de entrar, mesmo com data de 20/06'],
    [!pertenceAFatura(parcela('bill-set', 56.67), cartao, ago, true, cBill), 'parcela 3/3 (setembro) não pode entrar'],
    [pertenceAFatura(parcela('bill-jul', 56.66), cartao, jul, false, criterioDaFatura(txsVinculadas, cartao, false)),
      'fatura anterior (sem vínculo conhecido) volta pro ciclo'],
    [criterioDaFatura(txsVinculadas, { dia_fechamento: 12, dia_vencimento: 17 }, true) === 'ciclo',
      'cartão MANUAL ignora of_bill_id e usa só o ciclo'],
  ];

  // ⚠️ REGRESSÃO DO BUG REAL (Nubank, ago/2026): parte das transações vinculada
  // à fatura ANTERIOR e parte do ciclo novo ainda SEM vínculo. Decidindo por
  // transação, a fatura somava as duas coisas: R$ 3.143,75 (julho, já pago) +
  // R$ 1.870,24 (agosto) = R$ 5.013,99, onde o banco mostrava R$ 3.423,57.
  {
    const cartaoReal = { dia_fechamento: 7, dia_vencimento: 14, of_bill_atual: null };
    const cicloAgo = cicloPorCompetencia(cartaoReal, '2026-08');
    const misturadas = [
      { data: '2026-06-14', valor: 3143.75, of_bill_id: 'bill-jul', tipo: 'Gasto' }, // fatura fechada
      { data: '2026-07-29', valor: 1870.24, tipo: 'Gasto' },                          // ciclo aberto
    ];
    const crit = criterioDaFatura(misturadas, cartaoReal, true);
    const soma = misturadas
      .filter((t) => pertenceAFatura(t, cartaoReal, cicloAgo, true, crit))
      .reduce((s, t) => s + t.valor, 0);
    casos.push(
      [crit === 'ciclo', 'sem fatura aberta publicada, o critério é o ciclo'],
      [Math.abs(soma - 1870.24) < 0.01, `fatura não pode somar as duas (deu ${soma.toFixed(2)}, esperado 1870.24)`],
      [Math.abs(soma - 5013.99) > 0.01, 'nunca mais pode dar 5.013,99'],
    );
  }

  // E quando o emissor publica a fatura aberta e vincula tudo, o vínculo manda
  // e as compras soltas do ciclo NÃO entram junto.
  {
    const cartaoPub = { dia_fechamento: 7, dia_vencimento: 14, of_bill_atual: 'bill-ago' };
    const cicloAgo = cicloPorCompetencia(cartaoPub, '2026-08');
    const txs = [
      { data: '2026-06-14', valor: 100, of_bill_id: 'bill-ago', tipo: 'Gasto' },
      { data: '2026-06-14', valor: 999, of_bill_id: 'bill-jul', tipo: 'Gasto' },
      { data: '2026-07-29', valor: 50, tipo: 'Gasto' },
    ];
    const crit = criterioDaFatura(txs, cartaoPub, true);
    const soma = txs.filter((t) => pertenceAFatura(t, cartaoPub, cicloAgo, true, crit))
      .reduce((s, t) => s + t.valor, 0);
    casos.push(
      [crit === 'bill', 'com a fatura publicada e vinculada, o critério é o vínculo'],
      [Math.abs(soma - 100) < 0.01, `só a parcela vinculada entra (deu ${soma})`],
    );
  }

  for (const [ok, msg] of casos) if (!ok) falhas.push(`pertenceAFatura: ${msg}`);
  console.log(`  pertenceAFatura (parcelamento OF + regressão do 5.013,99): ${casos.length} casos`);
}

// ── 7B. HÍBRIDO: banco onde ele opinou, ciclo onde ele calou ──────────────
//
// O modo `bill` é tudo-ou-nada e por isso quase nunca podia ser usado: só
// ~14% das linhas chegam com `of_bill_id` (o emissor só vincula depois do
// fechamento). O híbrido deixa as duas fontes conviverem sem se misturar — a
// linha COM vínculo obedece ao banco, a SEM vínculo obedece ao ciclo. Não há
// sobreposição: ou a linha tem `of_bill_id`, ou não tem.
//
// Medido em 24 faturas com histórico completo antes de ligar: 9 aproximam do
// total do banco, 12 ficam iguais, 3 pioram (as 3 num cartão que não fecha em
// configuração nenhuma — nem hoje, nem híbrido, nem ciclo deslocado).
{
  const casos = [];
  const cartao = { dia_fechamento: 12, dia_vencimento: 17 };
  const ago = cicloPorCompetencia(cartao, '2026-08');
  const BILL = 'bill-ago';
  const tx = (bill, data) => ({ of_bill_id: bill, data });

  casos.push([pertenceAFatura(tx(BILL, '2026-06-20'), cartao, ago, true, 'hibrido', BILL),
    'linha vinculada a esta fatura entra, mesmo datada FORA do ciclo']);
  casos.push([!pertenceAFatura(tx('bill-set', '2026-08-01'), cartao, ago, true, 'hibrido', BILL),
    'linha vinculada a OUTRA fatura não entra, mesmo DENTRO do ciclo']);
  casos.push([pertenceAFatura(tx(null, '2026-08-01'), cartao, ago, true, 'hibrido', BILL),
    'linha SEM vínculo dentro do ciclo entra (é a fatura ainda aberta)']);
  casos.push([!pertenceAFatura(tx(null, '2026-06-20'), cartao, ago, true, 'hibrido', BILL),
    'linha SEM vínculo fora do ciclo não entra']);
  // ⚠️ Sem saber a fatura do emissor o híbrido NÃO pode virar peneira: cai no
  // ciclo, que é o comportamento de sempre.
  casos.push([pertenceAFatura(tx('bill-x', '2026-08-01'), cartao, ago, true, 'hibrido', null),
    'sem billId o híbrido cai no ciclo e não descarta nada']);
  casos.push([criterioDaFatura([], cartao, true, ago, 'bill-ago') === 'hibrido',
    'sabendo a fatura do emissor, o critério é o híbrido']);
  casos.push([criterioDaFatura([], cartao, true, ago, null) === 'ciclo',
    'sem a fatura do emissor, segue no ciclo']);
  // Chave de rollback: NEXT_PUBLIC_FATURA_AGRUPA_BANCO=0 volta tudo ao antigo.
  casos.push([AGRUPA_POR_BANCO === true, 'ligado por padrão']);

  // A soma com as duas fontes juntas, sem contar nada duas vezes.
  {
    const cartaoR = { dia_fechamento: 7, dia_vencimento: 14 };
    const cicloAgo = cicloPorCompetencia(cartaoR, '2026-08');
    const txs = [
      { data: '2026-06-14', valor: 100, of_bill_id: 'bill-ago' },  // banco: é desta
      { data: '2026-06-14', valor: 999, of_bill_id: 'bill-jul' },  // banco: é de outra
      { data: '2026-07-29', valor: 50 },                           // sem vínculo, no ciclo
      { data: '2026-06-20', valor: 77 },                           // sem vínculo, fora
    ];
    const crit = criterioDaFatura(txs, cartaoR, true, cicloAgo, 'bill-ago');
    const soma = txs.filter((t) => pertenceAFatura(t, cartaoR, cicloAgo, true, crit, 'bill-ago'))
      .reduce((s, t) => s + t.valor, 0);
    casos.push([crit === 'hibrido', 'critério é híbrido']);
    casos.push([Math.abs(soma - 150) < 0.01,
      `soma = vinculada (100) + sem vínculo no ciclo (50) = 150, deu ${soma}`]);
  }

  for (const [ok, msg] of casos) if (!ok) falhas.push(`híbrido: ${msg}`);
  console.log(`  pertenceAFatura híbrido (agrupamento do emissor): ${casos.length} casos`);
}

// ── 9. Opção "compra no dia do fechamento vai pra PRÓXIMA" (migration 200) ───
// Mesma comparação campo a campo, agora com a opção ligada — e pelo cartão
// (`fechamento_dia_proxima` + `of_conta_id`), que é como as telas chamam.
{
  let n9 = 0;
  for (const Y of [2025, 2026, 2027, 2028]) for (let m = 0; m < 12; m++) for (let fech = 1; fech <= 31; fech++) {
    comparaCiclo(`cicloPorFechamento(${Y},${m},${fech},10,naProxima)`,
      cicloPorFechamento(Y, m, fech, 10, { diaNaProxima: true }),
      B.cicloPorFechamento(Y, m, fech, 10, { diaNaProxima: true }));
    n9++;
  }
  const CARTOES = [
    { dia_fechamento: 24, dia_vencimento: 1, fechamento_dia_proxima: true },
    { dia_fechamento: 24, dia_vencimento: 1, fechamento_dia_proxima: true, of_conta_id: null },
    { dia_fechamento: 24, dia_vencimento: 1, fechamento_dia_proxima: true, of_conta_id: 'acc1' },   // OF ignora
    { dia_fechamento: 31, dia_vencimento: 10, fechamento_dia_proxima: true },
    { dia_fechamento: 1, dia_vencimento: 8, fechamento_dia_proxima: true },
    { dia_fechamento: 5, dia_vencimento: 15, fechamento_dia_proxima: false },
  ];
  for (const cartao of CARTOES) {
    for (const comp of ['2026-01', '2026-02', '2026-03', '2026-07', '2026-12', '2027-01']) {
      comparaCiclo(`cicloPorCompetencia(${JSON.stringify(cartao)},${comp})`, cicloPorCompetencia(cartao, comp), B.cicloPorCompetencia(cartao, comp));
      for (const d of [-1, 1]) {
        if (competenciaVizinha(cartao, comp, d) !== B.competenciaVizinha(cartao, comp, d)) falhas.push(`competenciaVizinha ${JSON.stringify(cartao)} ${comp} ${d}`);
      }
      n9++;
    }
    for (const hoje of ['2026-02-27', '2026-02-28', '2026-03-01', '2026-11-23', '2026-11-24', '2026-11-25', '2026-12-31']) {
      if (competenciaAtual(cartao, hoje) !== B.competenciaAtual(cartao, hoje)) falhas.push(`competenciaAtual ${JSON.stringify(cartao)} ${hoje}`);
    }
  }
  console.log(`  opção "dia do fechamento na próxima": ${n9} ciclos comparados`);
}

// ── 10. Troca de dias com histórico (migration 250, Arisson) ─────────────────
// O TS tem de chegar ao MESMO histórico e às mesmas faturas que o backend.
{
  const { competenciaDoDiaComHistorico } = await import('./ciclo-fatura.ts');
  const { competenciaDaData } = await import('./situacao-transacao.ts');
  let s = 2026, n10 = 0;
  const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
  const p2 = (x) => String(x).padStart(2, '0');
  for (let i = 0; i < 600; i++) {
    const antes = { dia_fechamento: 1 + rnd(31), dia_vencimento: 1 + rnd(31), fechamento_dia_proxima: rnd(3) === 0 };
    const kT = 2026 * 12 + 3 + rnd(18);
    const hoje = `${Math.floor(kT / 12)}-${p2(kT % 12 + 1)}-${p2(1 + rnd(28))}`;
    const hist = B.historicoAoTrocar(antes, { dia_fechamento: 1 + rnd(31), dia_vencimento: 1 + rnd(31) }, hoje);
    if (!hist) continue;
    // Às vezes uma 2ª troca por cima (histórico com dois regimes).
    let cartao = { ...antes, dia_fechamento: 1 + rnd(31), dia_vencimento: 1 + rnd(31), ciclos_anteriores: hist };
    if (rnd(3) === 0) {
      const k2 = kT + 2 + rnd(5);
      const hoje2 = `${Math.floor(k2 / 12)}-${p2(k2 % 12 + 1)}-${p2(1 + rnd(28))}`;
      const h2 = B.historicoAoTrocar(cartao, { dia_fechamento: 1 + rnd(31) }, hoje2);
      if (h2) cartao = { ...cartao, ciclos_anteriores: rnd(2) ? h2 : JSON.stringify(h2) };
    }
    for (let k = kT - 8; k <= kT + 8; k++) {
      const comp = `${Math.floor(k / 12)}-${p2(k % 12 + 1)}`;
      comparaCiclo(`histórico ${JSON.stringify(cartao)} ${comp}`, cicloPorCompetencia(cartao, comp), B.cicloPorCompetencia(cartao, comp));
      for (const d of [-1, 1, 2]) {
        if (competenciaVizinha(cartao, comp, d) !== B.competenciaVizinha(cartao, comp, d)) falhas.push(`histórico vizinha ${JSON.stringify(cartao)} ${comp} ${d}`);
      }
      for (const dd of [1, 15, 28, 31]) {
        const dia = `${comp}-${p2(dd)}`;
        if (dd === 31 && new Date(dia + 'T12:00:00Z').getUTCDate() !== 31) continue;
        if (competenciaAtual(cartao, dia) !== B.competenciaAtual(cartao, dia)) falhas.push(`histórico atual ${JSON.stringify(cartao)} ${dia}`);
        const ts = competenciaDoDiaComHistorico(cartao, dia), js = B.competenciaDoDiaComHistorico(cartao, dia);
        if (ts !== js) falhas.push(`histórico dia ${JSON.stringify(cartao)} ${dia}: TS ${ts} ≠ JS ${js}`);
        if (competenciaDaData(cartao, dia) !== js) falhas.push(`competenciaDaData ignora o histórico ${dia}`);
      }
      n10++;
    }
  }
  console.log(`  troca de dias com histórico: ${n10} faturas comparadas`);
}

console.log(`\n${falhas.length ? `${falhas.length} DIVERGÊNCIA(S) TS × JS ❌` : 'TS e JS idênticos ✅'}`);
if (falhas.length) {
  console.log('\n── Divergências ──');
  falhas.slice(0, 40).forEach((f) => console.log(`  ${f}`));
  if (falhas.length > 40) console.log(`  … e mais ${falhas.length - 40}`);
  process.exit(1);
}
