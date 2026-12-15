// =============================================================================
// EVAL: lib/mrr.ts + lib/cancelamento-stripe.ts — o MRR do admin.
// Rodar: npm run eval:mrr
// =============================================================================
const { calcularMrr, calcularConexoes, situacaoDaAssinatura } = await import('./mrr.ts');
const { estaCancelando, fimDoCancelamento, fimDoPeriodo, paramsDesfazerCancelamento } = await import('./cancelamento-stripe.ts');

const falhas = []; let casos = 0;
const eq = (a, b, m) => { casos++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}\n     esperado ${JSON.stringify(b)}\n     veio     ${JSON.stringify(a)}`); };
const seg = (iso) => Math.floor(Date.parse(iso) / 1000);

// ── 1. Cancelou? O portal grava `cancel_at` e deixa o campo antigo em false.
const FIM = seg('2026-12-28T10:00:00Z'), FIM_ISO = '2026-12-28T10:00:00.000Z';
const item = { data: [{ current_period_end: FIM }] };
const portal = { cancel_at_period_end: false, cancel_at: FIM, items: item };
const api = { cancel_at_period_end: true, cancel_at: FIM, items: item };
const viva = { cancel_at_period_end: false, cancel_at: null, items: item };
eq([estaCancelando(portal), estaCancelando(api), estaCancelando({ cancel_at_period_end: true }), estaCancelando(viva), estaCancelando(null)], [true, true, true, false, false], '1. os dois jeitos de cancelar');
eq([fimDoCancelamento(portal), fimDoCancelamento(api), fimDoCancelamento(viva)], [FIM_ISO, FIM_ISO, null], '1. quando acaba');
eq(fimDoCancelamento({ cancel_at_period_end: true, items: item }), FIM_ISO, '1. sem cancel_at usa o fim do período');
eq([fimDoPeriodo(viva), fimDoPeriodo({ current_period_end: FIM }), fimDoPeriodo({})], [FIM_ISO, FIM_ISO, null], '1. fim do período no item ou no topo');
eq(paramsDesfazerCancelamento(portal), { cancel_at: '' }, '1. desfazer o do portal apaga a data');
eq(paramsDesfazerCancelamento(api), { cancel_at_period_end: false }, '1. desfazer o da API');
eq(paramsDesfazerCancelamento(viva), { cancel_at_period_end: false }, '1. nada a desfazer');

// ── Montagem
const U = (id, plano, x = {}) => ({ id, email: `${id}@x.com`, plano, plano_intervalo: 'mensal', plano_fonte: null, vitalicio: false, mrr_excluir: false, assinatura_cancelada: false, stripe_customer_id: `cus_${id}`, stripe_subscription_id: `sub_${id}`, ...x });
const VALOR = { basico: [19.9, 146.9], premium: [29.9, 287.04], platinum: [49.9, 479] };
const S = (id, plano, x = {}) => ({ id: `sub_${id}`, customer: `cus_${id}`, userId: null, status: 'active', cancelando: false, tipo: 'plano', plano, intervalo: 'mensal', valor: VALOR[plano]?.[x.intervalo === 'anual' ? 1 : 0] ?? 0, quantidade: 1, ...x });
const L = (id, plano, x = {}) => ({ user_id: id, plano, intervalo: 'mensal', renova: true, ...x });
const calc = (usuarios, subs, x = {}) => calcularMrr({ usuarios, subs, play: [], apple: [], admins: ['dono@x.com'], ...x });
const resumo = (r) => [r.mrr, r.mensais, r.anuais, r.cancelados, r.semCobranca, r.excluidos];

// ── 2. O pedido do dono: cancelou hoje, sai hoje (mesmo com acesso até o dia 28).
eq(resumo(calc([U('a', 'premium')], [S('a', 'premium')])), [29.9, 1, 0, 0, 0, 0], '2. renova: conta');
eq(resumo(calc([U('a', 'premium')], [S('a', 'premium', { cancelando: true })])), [0, 0, 0, 1, 0, 0], '2. cancelou: sai no dia, mesmo sem a marca no banco');
eq(resumo(calc([U('a', 'premium', { assinatura_cancelada: true })], [S('a', 'premium')])), [29.9, 1, 0, 0, 0, 0], '2. reativou: volta, mesmo com a marca velha');

// ── 3. Quem nunca conta.
eq(resumo(calc([U('v', 'premium', { vitalicio: true }), U('dono', 'platinum'), U('c', 'premium', { mrr_excluir: true })], [S('v', 'premium'), S('dono', 'platinum'), S('c', 'premium')])), [0, 0, 0, 0, 0, 3], '3. vitalício, dono e cortesia');
eq(resumo(calc([U('k', 'kit'), U('g', 'gratis'), U('i', 'inativo')], [S('i', 'premium')])), [0, 0, 0, 0, 0, 0], '3. kit, grátis e inativo não são assinatura');
eq(resumo(calc([U('p', 'premium')], [S('p', 'premium', { status: 'past_due' })])), [0, 0, 0, 0, 1, 0], '3. pagamento atrasado não conta');
eq(resumo(calc([U('p', 'premium')], [])), [0, 0, 0, 0, 1, 0], '3. plano dado à mão, sem cobrança');
eq(resumo(calc([U('p', 'premium')], [S('p', null, { tipo: 'conexao', valor: 6 })])), [0, 0, 0, 0, 1, 0], '3. a conexão de R$ 6 não é plano');

// ── 4. Anual fora do mensal, ÷ 12 no total, pelo preço que a pessoa paga.
{
  const r = calc([U('a', 'basico', { plano_intervalo: 'anual' }), U('b', 'premium')], [S('a', 'basico', { intervalo: 'anual', valor: 210.12 }), S('b', 'premium')]);
  eq([r.mrr, r.mensais, r.anuais, r.anuaisPorMes], [29.9, 1, 1, 17.51], '4. preço antigo do anual vem do Stripe');
}

// ── 5. Duas assinaturas: a antiga cancelada não tira quem renova a nova.
{
  const u = U('a', 'premium', { stripe_subscription_id: 'sub_velha' });
  const velha = S('a', 'basico', { id: 'sub_velha', cancelando: true }), nova = S('a', 'premium', { id: 'sub_nova' });
  eq(resumo(calc([u], [velha, nova])), [29.9, 1, 0, 0, 0, 0], '5. trocou de plano');
  eq(resumo(calc([u], [{ ...velha, plano: 'platinum', valor: 49.9 }, nova])), [29.9, 1, 0, 0, 0, 0], '5. rebaixou: vale o preço da que renova');
}
eq(calc([U('a', 'premium', { stripe_customer_id: null, stripe_subscription_id: null })], [S('z', 'premium', { userId: 'a' })]).mensais, 1, '5. acha pelo id da conta gravado na assinatura');

// ── 6. Play e Apple.
{
  const p = U('p', 'premium', { plano_fonte: 'play', stripe_customer_id: null, stripe_subscription_id: null });
  const r = calc([p, U('s', 'premium')], [S('s', 'premium')], { play: [L('p', 'premium')] });
  eq([r.mrr, r.mensais, r.porOrigem], [59.8, 2, { site: 1, play: 1, apple: 0 }], '6. quantos são da Play');
  eq(resumo(calc([p], [], { play: [L('p', 'premium', { renova: false })] })), [0, 0, 0, 1, 0, 0], '6. cancelou na Play: sai no dia');
  eq(resumo(calc([p], [], { play: [] })), [0, 0, 0, 0, 1, 0], '6. Play vencida ou de teste não conta');
  const anual = calc([p], [], { play: [L('p', 'premium', { intervalo: 'anual' })] });
  eq([anual.anuais, anual.anuaisPorOrigem.play, anual.anuaisPorMes], [1, 1, 23.92], '6. anual da Play');
  eq(calc([p], [], { play: [L('p', 'basico', { renova: false }), L('p', 'premium')] }).mrr, 29.9, '6. troca de plano na Play');
  eq(calc([{ ...p, stripe_customer_id: 'cus_p' }], [S('p', 'premium')]).porOrigem, { site: 1, play: 0, apple: 0 }, '6. saiu da Play e assinou no site');
  eq(calc([{ ...p, plano_fonte: 'apple' }], [], { apple: [L('p', 'platinum')] }).porOrigem, { site: 0, play: 0, apple: 1 }, '6. Apple');
}

// ── 7. Stripe fora do ar: marca do banco + preço de tabela, nunca R$ 0.
eq(resumo(calc([U('a', 'premium'), U('b', 'basico', { assinatura_cancelada: true }), U('c', 'platinum', { plano_intervalo: 'anual' })], null)), [29.9, 1, 1, 1, 0, 0], '7. plano B');

// ── 7b. A lista de clientes usa a mesma situação.
eq(situacaoDaAssinatura(U('a', 'premium'), [S('a', 'premium', { cancelando: true })], [], []), { origem: 'site', intervalo: 'mensal', valor: 29.9, renova: false }, '7b. cancelado');
eq(situacaoDaAssinatura(U('a', 'kit'), [], [], []), null, '7b. kit não tem assinatura');

// ── 8. Conexões avulsas.
const O = (id, n, x = {}) => U(id, 'premium', { vitalicio: true, of_conexoes_pagas: n, of_assinatura_id: `of_${id}`, of_assinatura_intervalo: 'mensal', of_assinatura_fim: null, ...x });
const C = (id, n, x = {}) => S(id, null, { id: `of_${id}`, tipo: 'conexao', quantidade: n, valor: n * 6, ...x });
{
  const us = [O('a', 2), O('b', 3), O('c', 1, { of_assinatura_id: null }), O('d', 2), O('e', 1, { of_assinatura_intervalo: 'anual' }), O('f', 0)];
  const r = calcularConexoes(us, [C('a', 2), C('b', 3, { cancelando: true }), C('d', 2, { status: 'past_due' }), C('e', 1, { intervalo: 'anual', valor: 60 })]);
  eq([r.mrr, r.mensais, r.anuais, r.receitaAnual, r.anuaisPorMes, r.encerrando, r.atrasadas, r.pagas, r.clientes], [12, 2, 1, 60, 5, 4, 2, 9, 5], '8. renova × encerrando × atrasada × anual');
  eq(r.mensais + r.anuais + r.encerrando + r.atrasadas, r.pagas, '8. as partes somam o todo');
  const b = calcularConexoes([O('a', 2), O('b', 1, { of_assinatura_fim: FIM_ISO })], null);
  eq([b.mrr, b.encerrando], [12, 1], '8. Stripe fora do ar');
}

// ── 9. Cada pagante cai em UMA caixa só (sorteio).
let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
for (let t = 0; t < 2000; t++) {
  const us = [], subs = [], play = [];
  for (let i = 0; i < 6; i++) {
    const plano = ['basico', 'premium', 'platinum'][rnd(3)], id = `u${i}`;
    us.push(U(id, plano, { vitalicio: !rnd(6), mrr_excluir: !rnd(8), plano_fonte: rnd(3) ? null : 'play' }));
    for (let k = rnd(3); k > 0; k--) subs.push(S(id, plano, { id: `sub_${id}_${k}`, cancelando: !rnd(2), status: rnd(4) ? 'active' : 'past_due', intervalo: rnd(3) ? 'mensal' : 'anual' }));
    if (!rnd(3)) play.push(L(id, plano, { renova: !!rnd(2) }));
  }
  const r = calc(us, rnd(10) ? subs : null, { play });
  const soma = r.mensais + r.anuais + r.cancelados + r.semCobranca + r.excluidos;
  const orig = r.porOrigem.site + r.porOrigem.play + r.porOrigem.apple;
  if (soma !== us.length || orig !== r.mensais || (r.mensais === 0) !== (r.mrr === 0)) { falhas.push(`9. sorteio ${t}: ${JSON.stringify(r)}`); break; }
  casos++;
}

if (falhas.length) { console.error(`❌ ${falhas.length} falha(s) em ${casos} casos\n` + falhas.join('\n')); process.exit(1); }
console.log(`✅ mrr: ${casos} casos OK`);
