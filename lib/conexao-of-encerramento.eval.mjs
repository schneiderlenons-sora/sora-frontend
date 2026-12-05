// =============================================================================
// EVAL: o que fica gravado quando a assinatura de conexão de OF é cancelada.
//
// ⚠️ BUG REAL (gilbertojun 09/2026, davidson 10/2026): pagou conexão ANUAL
// (pré-pago 12 meses), tentou subir a quantidade, a proration FALHOU, o Stripe
// cancelou a assinatura e o webhook ZEROU `of_conexoes_pagas` — levando junto a
// conexão que já tinha sido paga. Esta regra mantém o ANUAL pré-pago até o fim
// do período; o mensal cancelado zera (não há período futuro pago).
//
// Rodar:  npm run eval:conexao-encerramento
// =============================================================================
import { decidirEncerramentoConexao, quantidadePagaEmVigor } from './conexao-of-encerramento.ts';

const falhas = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`); };

const AGORA = Date.parse('2026-10-11T00:00:00Z');
const ANO_QUE_VEM = Date.parse('2027-09-19T00:00:00Z');
const ANO_PASSADO = Date.parse('2026-01-01T00:00:00Z');

// 1. O caso do Davidson: anual, 1 conexão paga até 2027-09-19 → MANTÉM.
eq(decidirEncerramentoConexao({ intervalo: 'anual', pagoAteMs: ANO_QUE_VEM, quantidadePaga: 1, agoraMs: AGORA }),
   { of_conexoes_pagas: 1, of_conexoes_pagas_ate: new Date(ANO_QUE_VEM).toISOString() },
   '1 anual pré-pago mantém a quantidade até o fim do período');

// 2. Anual com 2 pagas → mantém 2.
eq(decidirEncerramentoConexao({ intervalo: 'anual', pagoAteMs: ANO_QUE_VEM, quantidadePaga: 2, agoraMs: AGORA }),
   { of_conexoes_pagas: 2, of_conexoes_pagas_ate: new Date(ANO_QUE_VEM).toISOString() },
   '2 anual mantém quantidade 2');

// 3. ⚠️ MENSAL cancelado → ZERA (não tem período futuro pago).
eq(decidirEncerramentoConexao({ intervalo: 'mensal', pagoAteMs: ANO_QUE_VEM, quantidadePaga: 2, agoraMs: AGORA }),
   { of_conexoes_pagas: 0, of_conexoes_pagas_ate: null },
   '3 mensal cancelado zera mesmo com período no futuro');

// 4. ⚠️ Anual cujo período JÁ PASSOU → zera (não vira cortesia vitalícia).
eq(decidirEncerramentoConexao({ intervalo: 'anual', pagoAteMs: ANO_PASSADO, quantidadePaga: 1, agoraMs: AGORA }),
   { of_conexoes_pagas: 0, of_conexoes_pagas_ate: null },
   '4 anual com período no passado zera');

// 5. ⚠️ SEM DADO não se afirma nada → zera (lado seguro).
eq(decidirEncerramentoConexao({ intervalo: 'anual', pagoAteMs: null, quantidadePaga: 1, agoraMs: AGORA }),
   { of_conexoes_pagas: 0, of_conexoes_pagas_ate: null }, '5 sem prazo pago zera');
eq(decidirEncerramentoConexao({ intervalo: 'anual', pagoAteMs: ANO_QUE_VEM, quantidadePaga: 0, agoraMs: AGORA }),
   { of_conexoes_pagas: 0, of_conexoes_pagas_ate: null }, '5 quantidade paga 0 zera');
eq(decidirEncerramentoConexao({ intervalo: 'anual', pagoAteMs: NaN, quantidadePaga: 1, agoraMs: AGORA }),
   { of_conexoes_pagas: 0, of_conexoes_pagas_ate: null }, '5 prazo ilegível zera');

// 6. Intervalo ausente/estranho → zera.
eq(decidirEncerramentoConexao({ intervalo: null, pagoAteMs: ANO_QUE_VEM, quantidadePaga: 1, agoraMs: AGORA }),
   { of_conexoes_pagas: 0, of_conexoes_pagas_ate: null }, '6 intervalo null zera');

// 7. Quantidade fracionária (não deveria ocorrer) → floor, nunca arredonda pra cima.
eq(decidirEncerramentoConexao({ intervalo: 'anual', pagoAteMs: ANO_QUE_VEM, quantidadePaga: 1.9, agoraMs: AGORA }),
   { of_conexoes_pagas: 1, of_conexoes_pagas_ate: new Date(ANO_QUE_VEM).toISOString() }, '7 floor da quantidade');

// ── 8. past_due de um AUMENTO (Tatiane, 04/12/2026, mensal) ────────────────
// Faturas PAGAS reais dela até as 22:59 (quando o aumento 2→3 foi recusado).
// Período da assinatura termina em 25/12/2026.
{
  const s = (iso) => Math.floor(Date.parse(iso) / 1000);
  const FIM = s('2026-12-25T16:22:53Z');
  const criacao = { created: s('2026-11-25T16:22:53Z'), lines: [{ amount: 600, quantity: 1, period: { end: FIM } }] };
  const aumento2 = { created: s('2026-11-30T19:35:19Z'), lines: [
    { amount: -497, quantity: 1, period: { end: FIM } },   // Unused time on 1
    { amount: 995, quantity: 2, period: { end: FIM } },    // Remaining time on 2
  ] };
  const ANTES_DO_FIM = Date.parse('2026-12-05T02:00:00Z');
  eq(quantidadePagaEmVigor([criacao, aumento2], ANTES_DO_FIM), { quantidade: 2, ateMs: FIM * 1000 },
     '8a aumento recusado: continua com as 2 que JÁ pagou (não 0, não 3)');
  eq(quantidadePagaEmVigor([aumento2, criacao], ANTES_DO_FIM).quantidade, 2, '8b ordem das faturas não importa');
  eq(quantidadePagaEmVigor([criacao], ANTES_DO_FIM).quantidade, 1, '8c só a criação paga → 1');
  // Período pago já acabou (renovação recusada): nada em vigor → 0, como antes.
  eq(quantidadePagaEmVigor([criacao, aumento2], Date.parse('2026-12-26T00:00:00Z')), { quantidade: 0, ateMs: null },
     '8d renovação recusada depois do fim do período → 0 (nunca conexão de graça)');
  eq(quantidadePagaEmVigor([], ANTES_DO_FIM), { quantidade: 0, ateMs: null }, '8e sem fatura paga → 0');
  // Redução paga com crédito (fatura de valor 0 com linha positiva de 1×).
  const reducao = { created: s('2026-12-05T02:08:03Z'), lines: [
    { amount: -1236, quantity: 3, period: { end: FIM } }, { amount: 412, quantity: 1, period: { end: FIM } },
  ] };
  eq(quantidadePagaEmVigor([criacao, aumento2, reducao], Date.parse('2026-12-05T03:00:00Z')).quantidade, 1,
     '8f a fatura paga mais recente manda (redução → 1)');
}

console.log(`\n${falhas.length ? `${falhas.length} FALHA(S) ❌` : 'tudo passou ✅'}`);
if (falhas.length) { falhas.forEach((f) => console.log('  · ' + f)); process.exit(1); }
