// =============================================================================
// EVAL: créditos do Consultor (lib/consultor-creditos.ts e quem decide plano/add-on).
//
//   §1 pacotes e preços: só o que está na tabela se vende;
//   §2 quantos créditos uma fatura paga dá;
//   §3 ⚠️ a assinatura de créditos NUNCA define nem derruba o plano;
//   §4 só no site e textos.
//
// Rodar: npm run eval:consultor-creditos
// =============================================================================
import fs from 'node:fs';
import {
  PACOTES_CREDITOS, pacoteDeCreditos, pacoteDoPriceCreditos, ehAssinaturaDeCreditos, creditosDaFatura, mensagensDoPacote,
} from './consultor-creditos.ts';
import { assinaturaDoPlano } from './assinatura-vitalicio.ts';

const falhas = []; let casos = 0;
const eq = (a, b, m) => { casos++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}\n     esperado ${JSON.stringify(b)}\n     veio     ${JSON.stringify(a)}`); };
const ok = (c, m) => eq(!!c, true, m);
const ler = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

// ── §1 pacotes
eq(PACOTES_CREDITOS.map((p) => [p.creditos, p.preco]), [[30, 6], [60, 10.9], [100, 16.9]], '§1 os valores combinados com o dono (R$ 6 a R$ 17)');
eq(new Set(PACOTES_CREDITOS.map((p) => p.priceId)).size, 3, '§1 três preços diferentes');
ok(PACOTES_CREDITOS.every((p) => /^price_[A-Za-z0-9]+$/.test(p.priceId)), '§1 ids de preço do Stripe');
for (const p of PACOTES_CREDITOS) {
  eq(pacoteDeCreditos(p.creditos)?.priceId, p.priceId, `§1 ${p.creditos} créditos`);
  eq(pacoteDeCreditos(String(p.creditos))?.priceId, p.priceId, `§1 ${p.creditos} vindo como texto`);
  eq(pacoteDoPriceCreditos(p.priceId)?.creditos, p.creditos, `§1 volta do price: ${p.creditos}`);
  // Margem: 1 crédito cobre até R$ 0,10 de custo real; o pacote cobra mais que isso por crédito.
  ok(p.preco / p.creditos > 0.10 * 1.5, `§1 ${p.creditos} créditos: preço por crédito acima de 1,5× o custo máximo`);
}
ok(PACOTES_CREDITOS[2].preco / 100 < PACOTES_CREDITOS[0].preco / 30, '§1 o pacote maior sai mais barato por crédito');
eq([pacoteDeCreditos(1000), pacoteDeCreditos(0), pacoteDeCreditos(null), pacoteDeCreditos('x'), pacoteDeCreditos(-30)], [null, null, null, null, null], '⚠️ §1 pacote inventado não existe');
eq([pacoteDoPriceCreditos(null), pacoteDoPriceCreditos('price_do_premium')], [null, null], '§1 price de outra coisa não é de créditos');

// ── §2 fatura paga → créditos
const [P30, P60, P100] = PACOTES_CREDITOS;
eq(creditosDaFatura([{ priceId: P60.priceId, valor: 1090, quantidade: 1 }]), 60, '§2 compra do pacote de 60');
eq(creditosDaFatura([{ priceId: P100.priceId, valor: 1690 }]), 100, '§2 sem quantidade = 1');
eq(creditosDaFatura([{ priceId: P30.priceId, valor: 1200, quantidade: 2 }]), 60, '§2 quantidade 2 = o dobro');
eq(creditosDaFatura([{ priceId: P60.priceId, valor: 0 }]), 0, '⚠️ §2 cupom de 100% (valor zero) não dá crédito');
eq(creditosDaFatura([{ priceId: P60.priceId, valor: -500 }]), 0, '§2 linha de crédito devolvido não dá crédito');
eq(creditosDaFatura([{ priceId: P60.priceId, valor: 300, proracao: true }]), 0, '⚠️ §2 acerto proporcional não dá crédito');
eq(creditosDaFatura([{ priceId: 'price_do_premium', valor: 2990 }]), 0, '⚠️ §2 fatura do plano não dá crédito');
eq(creditosDaFatura([{ priceId: 'price_do_premium', valor: 2990 }, { priceId: P30.priceId, valor: 600 }]), 30, '§2 só a linha do pacote conta');
eq(creditosDaFatura([]), 0, '§2 fatura vazia');
eq(creditosDaFatura(undefined), 0, '§2 sem linhas');

// ── §3 nunca define plano
const subCred = { metadata: {}, items: { data: [{ price: { id: P30.priceId } }] } };
const subMeta = { metadata: { tipo: 'consultor_creditos' }, items: { data: [{ price: { id: 'price_x' } }] } };
const subPlano = { metadata: { plano: 'premium' }, items: { data: [{ price: { id: 'price_premium' } }] } };
ok(ehAssinaturaDeCreditos(subCred), '§3 reconhece pelo preço');
ok(ehAssinaturaDeCreditos(subMeta), '§3 reconhece pelo metadata');
ok(!ehAssinaturaDeCreditos(subPlano), '§3 assinatura de plano não é de créditos');
const resumo = (id, criadaEm, addon, plano) => ({ id, status: 'active', criadaEm, addon, cancelaNoFim: false, plano });
eq(assinaturaDoPlano([resumo('plano', 100, false, 'premium'), resumo('cred', 200, true, null)])?.id, 'plano', '⚠️ §3 o pacote de créditos (mais novo) não vira "a assinatura do plano"');
eq(assinaturaDoPlano([resumo('cred', 200, true, null)]), null, '⚠️ §3 só o pacote: nenhuma assinatura de plano (vitalício segue vitalício)');

const fonte = {
  webhook: ler('../app/api/stripe/webhook/route.ts'),
  resumo: ler('./assinatura-vitalicio-stripe.ts'),
  mrr: ler('./mrr-stripe.ts'),
  pendente: ler('../app/api/stripe/cobranca-pendente/route.ts'),
  rota: ler('../app/api/stripe/consultor-creditos/route.ts'),
  tela: ler('../app/(app)/consultor/ConsultorClient.tsx'),
};
ok(/addon:[^\n]*ehAssinaturaDeCreditos\(sub\)/.test(fonte.resumo), '⚠️ §3 resumoDaAssinatura marca o pacote como add-on (sync e vitalício)');
ok(/ehAssinaturaDeCreditos\(s\) \? 'creditos'/.test(fonte.mrr), '§3 MRR separa o pacote do plano');
ok(/!ehAssinaturaDeCreditos\(s\)/.test(fonte.pendente), '§3 cobrança pendente do PLANO ignora o pacote');
const corpo = (nome) => fonte.webhook.slice(fonte.webhook.indexOf(`async function ${nome}`), fonte.webhook.indexOf('\n}\n', fonte.webhook.indexOf(`async function ${nome}`)));
for (const h of ['handleSubscriptionUpdated', 'handleSubscriptionDeleted']) {
  const c = corpo(h);
  const i = c.indexOf('ehAssinaturaDeCreditos(sub)');
  ok(i > -1 && i < c.indexOf('ehAssinaturaDoDrive(sub)'), `⚠️ §3 ${h}: pergunta "é de créditos?" antes da regra de plano`);
}
ok(/ehAssinaturaDeCreditos\(sub\)\) return;/.test(corpo('handleRenovacaoRecusada')), '§3 renovação recusada do pacote não mexe no plano');
ok(/tipo === 'consultor_creditos'\) return;/.test(corpo('handleCheckoutCompleted')), '⚠️ §3 checkout do pacote não ativa plano');
ok(/case 'invoice\.payment_succeeded':[\s\S]{0,200}creditarFaturaPaga/.test(fonte.webhook), '§2 fatura paga soma os créditos');

// ── §4 só no site, textos
ok(/uaEhAppIos/.test(fonte.rota), '⚠️ §4 a rota recusa o app de iPhone');
ok(/useEhAppIos\(\)[\s\S]{0,80}useEhAppNativo\(\)/.test(fonte.tela) && /!ios && !android/.test(fonte.tela), '⚠️ §4 a tela não vende nos apps');
ok(/liberado\(q\.token\)/.test(fonte.rota), '§4 só vende pra quem tem o Consultor liberado');
ok(/consultor_uso'\)\.select\('ref'\)/.test(fonte.rota), '§4 sem a 238 não vende');
eq(mensagensDoPacote(60, 1), 60, '§4 média 1: 60 mensagens');
eq(mensagensDoPacote(100, 1.5), 66, '§4 média 1,5: 66 mensagens');
eq(mensagensDoPacote(30, 0), 30, '§4 sem média: 1 por mensagem');

if (falhas.length) { console.error(`✗ eval:consultor-creditos — ${falhas.length} de ${casos} falharam:\n`); for (const f of falhas) console.error('  • ' + f); process.exit(1); }
console.log(`✓ eval:consultor-creditos: ${casos} casos`);
