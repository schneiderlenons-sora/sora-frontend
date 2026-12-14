// =============================================================================
// EVAL: espaço extra do Drive (lib/espaco-drive.ts e quem decide plano/add-on).
//
//   §1 pacotes e preços: só o que está na tabela se vende;
//   §2 o que a conta tem, olhando todas as assinaturas do Drive;
//   §3 ⚠️ a assinatura do Drive NUNCA define nem derruba o plano;
//   §4 textos.
//
// Rodar: npm run eval:espaco-drive
// =============================================================================
import fs from 'node:fs';
import { PACOTES_DRIVE, precoDoPacote, pacoteDoPrice, ehAssinaturaDoDrive, gbPagoEmVigor, estadoDoDrive, fmtEspaco } from './espaco-drive.ts';
import { assinaturaDoPlano, assinaturasAEncerrarNoVitalicio } from './assinatura-vitalicio.ts';

const falhas = []; let casos = 0;
const eq = (a, b, m) => { casos++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}\n     esperado ${JSON.stringify(b)}\n     veio     ${JSON.stringify(a)}`); };
const ok = (c, m) => eq(!!c, true, m);
const DIA = 864e5, AGORA = Date.parse('2026-12-13T12:00:00Z');
const iso = (ms) => new Date(ms).toISOString();

// ── §1
eq(PACOTES_DRIVE.map((p) => [p.gb, p.mensal, p.anual]), [[5, 5.9, 59], [20, 9.9, 99], [50, 19.9, 199]], '§1 os valores combinados com o dono');
const ids = PACOTES_DRIVE.flatMap((p) => [p.precos.mensal, p.precos.anual]);
eq(new Set(ids).size, 6, '§1 seis preços diferentes');
for (const p of PACOTES_DRIVE) for (const i of ['mensal', 'anual']) {
  eq(precoDoPacote(p.gb, i), { gb: p.gb, intervalo: i, priceId: p.precos[i] }, `§1 ${p.gb} GB ${i}`);
  eq(pacoteDoPrice(p.precos[i]), { gb: p.gb, intervalo: i }, `§1 volta do price: ${p.gb} GB ${i}`);
}
eq([precoDoPacote(500, 'mensal'), precoDoPacote(5, 'diario'), precoDoPacote(null, 'mensal'), precoDoPacote('x', 'anual'), precoDoPacote(5, undefined)], [null, null, null, null, null], '⚠️ §1 pacote inventado não existe');
eq([pacoteDoPrice(null), pacoteDoPrice('price_do_premium')], [null, null], '§1 price de outra coisa não é do Drive');

// ── §2
const P = (gb, i = 'mensal') => precoDoPacote(gb, i).priceId;
const sub = (id, status, gb, extra = {}) => ({ id, status, criadaEm: 1000, gb, intervalo: 'mensal', cancelaNoFim: false, fimMs: AGORA + 10 * DIA, ...extra });
const paga = (gb, fimMs, valor = 590) => [{ valor, priceId: P(gb), fimMs }];
const NADA = { gb: 0, ate: null, assinaturaId: null, intervalo: null };

eq(estadoDoDrive([], AGORA), NADA, '§2 sem assinatura: nada');
eq(estadoDoDrive([sub('a', 'active', 20)], AGORA), { gb: 20, assinaturaId: 'a', intervalo: 'mensal', ate: null }, '§2 em dia: sem prazo');
eq(estadoDoDrive([sub('a', 'active', 20, { cancelaNoFim: true })], AGORA), { gb: 20, assinaturaId: 'a', intervalo: 'mensal', ate: iso(AGORA + 10 * DIA) }, '§2 cancelada: vale até o fim do período');
eq(estadoDoDrive([sub('a', 'incomplete', 20), sub('b', 'incomplete_expired', 5)], AGORA), NADA, '⚠️ §2 1º pagamento não passou: não ganha espaço');
eq(estadoDoDrive([sub('velha', 'canceled', 50, { criadaEm: 1, faturas: [paga(50, AGORA - DIA)] }), sub('nova', 'active', 5, { criadaEm: 2 })], AGORA).gb, 5,
  '⚠️ §2 a antiga acabou e a nova está em dia: fica a nova (a ordem dos avisos não importa)');
eq(estadoDoDrive([sub('a', 'past_due', 20, { faturas: [paga(20, AGORA + 3 * DIA)] })], AGORA), { gb: 20, ate: iso(AGORA + 3 * DIA), assinaturaId: 'a', intervalo: 'mensal' },
  '§2 pagamento atrasado: o que já foi pago vale até o fim, e a assinatura segue ligada');
eq(estadoDoDrive([sub('a', 'past_due', 20, { faturas: [paga(20, AGORA - DIA)] })], AGORA), { gb: 0, ate: null, assinaturaId: 'a', intervalo: 'mensal' }, '§2 atrasada e o período pago já passou: 500 MB');
eq(estadoDoDrive([sub('a', 'canceled', 5, { intervalo: 'anual', faturas: [[{ valor: 5900, priceId: P(5, 'anual'), fimMs: AGORA + 200 * DIA }]] })], AGORA),
  { gb: 5, ate: iso(AGORA + 200 * DIA), assinaturaId: null, intervalo: 'anual' }, '⚠️ §2 anual encerrado no meio: o ano pago continua valendo');
eq(estadoDoDrive([sub('a', 'canceled', 5, { faturas: [paga(5, AGORA - 1)] })], AGORA), NADA, '§2 mensal que chegou ao fim: nada');
eq(estadoDoDrive([sub('a', 'canceled', 5)], AGORA), NADA, '§2 sem fatura lida: lado seguro');
// troca de 5 pra 20 paga: a última fatura tem o crédito do 5 e a cobrança do 20
eq(gbPagoEmVigor([[{ valor: -300, priceId: P(5), fimMs: AGORA + DIA }, { valor: 700, priceId: P(20), fimMs: AGORA + DIA }], paga(5, AGORA + DIA)], AGORA).gb, 20, '§2 troca paga: vale o pacote novo, o crédito não conta');
eq(gbPagoEmVigor([[{ valor: -900, priceId: P(20), fimMs: AGORA + DIA }, { valor: 400, priceId: P(5), fimMs: AGORA + DIA }], paga(20, AGORA + DIA)], AGORA).gb, 5, '⚠️ §2 desceu de 20 pra 5: vale o 5, não o maior já pago');
eq(gbPagoEmVigor([[{ valor: 2990, priceId: 'price_do_premium', fimMs: AGORA + DIA }]], AGORA).gb, 0, '§2 fatura do plano não dá espaço');
eq(gbPagoEmVigor([paga(20, AGORA + DIA, 0)], AGORA).gb, 0, '§2 fatura zerada por cupom não é período pago');
eq(gbPagoEmVigor(undefined, AGORA), { gb: 0, ateMs: null }, '§2 sem faturas');

// ── §3
const S = (price, metadata = {}) => ({ metadata, items: { data: [{ price: { id: price } }] } });
ok(ehAssinaturaDoDrive(S(P(5))), '§3 reconhece pelo price');
ok(ehAssinaturaDoDrive(S('price_futuro', { tipo: 'espaco_drive' })), '§3 reconhece pelo metadata (price novo)');
ok(!ehAssinaturaDoDrive(S('price_do_premium', { plano: 'premium' })) && !ehAssinaturaDoDrive(S('price_of', { tipo: 'conexao_of' })), '§3 plano e conexão de banco não são Drive');
const r = (id, addon) => ({ id, status: 'active', criadaEm: 1, addon, cancelaNoFim: false });
eq(assinaturaDoPlano([r('drive', true), r('premium', false)])?.id, 'premium', '⚠️ §3 a do Drive é a mais nova, mas quem define o plano é a do plano');
eq(assinaturaDoPlano([r('drive', true)]), null, '§3 só o Drive: não define plano');
eq(assinaturasAEncerrarNoVitalicio([r('drive', true), r('premium', false)]), [{ id: 'premium', como: 'no_fim' }], '⚠️ §3 virou vitalício: encerra o plano, NÃO o espaço do Drive');

// O webhook pergunta "é do Drive?" antes de qualquer regra de plano, nos três eventos.
const web = fs.readFileSync(new URL('../app/api/stripe/webhook/route.ts', import.meta.url), 'utf8');
const corpo = (nome) => web.slice(web.indexOf(`async function ${nome}(`)).split('\n}')[0];
const antes = (fn, a, b) => { const c = corpo(fn); return c.indexOf(a) > 0 && c.indexOf(a) < c.indexOf(b); };
ok(antes('handleCheckoutCompleted', "'espaco_drive'", 'atribuirPeloCupomDaSessao'), '⚠️ §3 checkout: Drive antes do plano');
ok(antes('handleSubscriptionUpdated', 'ehAssinaturaDoDrive', 'updateUserFromSub'), '⚠️ §3 atualização: Drive antes do plano');
ok(corpo('handleSubscriptionUpdated').split('ehAssinaturaDoDrive').length === 3, '§3 atualização: nos dois caminhos (metadata e cliente)');
ok(antes('handleSubscriptionDeleted', 'ehAssinaturaDoDrive', "'inativo'"), '⚠️ §3 encerramento: Drive antes do plano');
ok(/ehAssinaturaDoDrive\(sub\)/.test(fs.readFileSync(new URL('./assinatura-vitalicio-stripe.ts', import.meta.url), 'utf8')), '§3 a sincronização do plano trata o Drive como add-on');

// ── §4
const MB = 1024 * 1024;
eq([0, 1000, 1.8 * MB, 500 * MB, 5620 * MB, 20980 * MB, 51700 * MB].map(fmtEspaco), ['0 MB', '0,1 MB', '1,8 MB', '500 MB', '5,5 GB', '20,5 GB', '50,5 GB'], '§4 tamanhos por extenso');

console.log(`${casos} verificações · ${falhas.length ? `${falhas.length} FALHAS` : 'todas ok'}`);
if (falhas.length) { for (const f of falhas) console.log('  ✘ ' + f); process.exit(1); }
