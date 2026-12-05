// =============================================================================
// O que gravar quando a assinatura de CONEXÃO de Open Finance deixa de estar
// ativa (cancelada, past_due, unpaid).
//
// ⚠️ BUG QUE ORIGINOU (gilbertojun 09/2026, davidson 10/2026): o cliente pagou
// uma conexão ANUAL (R$60/conexão/ano, pré-pago por 12 meses), depois tentou
// subir a quantidade, a proration da diferença FALHOU, e o Stripe cancelou a
// assinatura inteira por "payment_failed" — levando `of_conexoes_pagas` a 0 pelo
// webhook. Resultado: a pessoa perdia a conexão que JÁ TINHA PAGO e caía no
// corte do JOB 1R. A migration 180 remendou UM cliente à mão; esta regra conserta
// a RAIZ, pra não precisar de remendo a cada caso.
//
// A regra:
//   · MENSAL cancelado → zera. Não há período futuro pago; a conexão é custo
//     nosso no agregador, manter ligado sem pagamento é prejuízo.
//   · ANUAL cancelado → MANTÉM a quantidade PAGA até o fim do período pago
//     (`of_conexoes_pagas_ate`, migration 180). Depois do prazo, `acessoOpenFinance`
//     expira sozinho — ninguém ganha conexão grátis pra sempre.
//
// ⚠️ A quantidade e o prazo vêm das invoices PAGAS de `subscription_create`/
// `subscription_cycle` (quem resolve isso é o webhook) — NUNCA da quantidade
// atual do item nem de proration de `subscription_update`: era justamente a
// mudança de quantidade cuja cobrança falhou. Creditar só o que foi pago de fato
// erra pro lado seguro (nunca dá conexão de graça).
//
// Função PURA: o webhook faz o IO (ler as invoices) e chama isto. Eval:
// npm run eval:conexao-encerramento
// =============================================================================

export function decidirEncerramentoConexao({ intervalo, pagoAteMs, quantidadePaga, agoraMs }: {
  intervalo?: string | null;
  pagoAteMs?: number | null;
  quantidadePaga?: number | null;
  agoraMs: number;
}): { of_conexoes_pagas: number; of_conexoes_pagas_ate: string | null } {
  const qtd = Number(quantidadePaga);
  const ate = Number(pagoAteMs);
  const agora = Number(agoraMs);

  // Só o ANUAL pré-pago, com quantidade paga de verdade e período ainda no
  // futuro, sobrevive ao cancelamento. Qualquer dúvida (dado faltando, prazo no
  // passado, mensal) cai no lado seguro: zera.
  if (
    intervalo === 'anual'
    && Number.isFinite(qtd) && qtd > 0
    && Number.isFinite(ate) && ate > agora
  ) {
    return { of_conexoes_pagas: Math.floor(qtd), of_conexoes_pagas_ate: new Date(ate).toISOString() };
  }
  return { of_conexoes_pagas: 0, of_conexoes_pagas_ate: null };
}

// =============================================================================
// PAGAMENTO ATRASADO (`past_due`) DE UM AUMENTO: o que já estava pago continua.
//
// RELATO (Tatiane, 04/12/2026, vitalícia, MENSAL): pagava 2 conexões. Pediu a
// 3ª; a cobrança proporcional (R$ 4,12) foi RECUSADA pelo cartão, a assinatura
// foi a `past_due` e o webhook ZEROU `of_conexoes_pagas` (a regra acima: mensal
// não ativo → 0). A tela passou a dizer "você paga 0", ela tocou em contratar,
// a rota mandou quantidade 1 (0 + 1) e a assinatura DESCEU de 3 pra 1. Daí o
// aviso "Uma conexão não está mais coberta". Mesma família do caso anual
// (gilberto/davidson): o aumento que falhou levava junto o que já estava pago.
//
// A regra: a quantidade da ÚLTIMA fatura PAGA cujo período ainda não acabou —
// qualquer motivo (criação, ciclo ou aumento proporcional já pago). Só conta
// linha de cobrança (valor ≥ 0); o crédito de "Unused time" (negativo) não.
// Não dá conexão de graça: tudo o que entra foi pago, e só até o fim do
// período pago (`of_conexoes_pagas_ate`, que `acessoOpenFinance` respeita).
// =============================================================================
export type FaturaPaga = {
  created: number;   // segundos (Stripe)
  lines: { amount: number; quantity?: number | null; period?: { end?: number | null } | null }[];
};

export function quantidadePagaEmVigor(faturas: FaturaPaga[], agoraMs: number): { quantidade: number; ateMs: number | null } {
  const ordenadas = (faturas || []).slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  for (const f of ordenadas) {
    let qtd = 0, ate = 0;
    for (const ln of f.lines || []) {
      const fim = (Number(ln.period?.end) || 0) * 1000;
      if (Number(ln.amount) < 0 || !(fim > agoraMs)) continue;
      const q = Math.floor(Number(ln.quantity) || 0);
      if (q > qtd) { qtd = q; ate = fim; }
    }
    if (qtd > 0) return { quantidade: qtd, ateMs: ate };
  }
  return { quantidade: 0, ateMs: null };
}
