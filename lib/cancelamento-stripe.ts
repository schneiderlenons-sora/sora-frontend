// =============================================================================
// "ESTA ASSINATURA DO STRIPE FOI CANCELADA E SÓ ESTÁ TERMINANDO O PERÍODO?"
//
// ⚠️ SÃO DOIS CAMPOS, E O PORTAL DO STRIPE USA O SEGUNDO. Nas assinaturas novas
// (billing_mode `flexible`), cancelar pelo portal grava `cancel_at` (a data) e
// deixa `cancel_at_period_end = false`. Olhando só o campo antigo, quem cancelou
// seguia contando no MRR até o acesso acabar (medido em 15/12/2026: 9 clientes,
// R$ 259,10 de R$ 687,70) e o aviso "sua conexão termina em 3 dias" não saía.
//
// Todo lugar que pergunta "cancelou?" usa isto, nunca o campo cru.
// Testes: `npm run eval:mrr`.
// =============================================================================

type SubCancelavel = {
  cancel_at_period_end?: boolean | null;
  cancel_at?: number | null;
  /** Antes de 2025 o período morava no topo; na API atual, no item. */
  current_period_end?: number | null;
  items?: { data?: { current_period_end?: number | null }[] } | null;
};

export function estaCancelando(sub: SubCancelavel | null | undefined): boolean {
  return !!(sub && (sub.cancel_at_period_end || sub.cancel_at));
}

/** Quando o período já pago termina (cancelada ou não), em ISO. */
export function fimDoPeriodo(sub: SubCancelavel | null | undefined): string | null {
  const s = sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end;
  return s ? new Date(s * 1000).toISOString() : null;
}

/** Quando ela acaba de vez. `null` = não está cancelada. */
export function fimDoCancelamento(sub: SubCancelavel | null | undefined): string | null {
  if (!estaCancelando(sub)) return null;
  return sub!.cancel_at ? new Date(sub!.cancel_at * 1000).toISOString() : fimDoPeriodo(sub);
}

/**
 * O que mandar ao Stripe pra DESFAZER o cancelamento. Os dois campos não podem
 * ir juntos, e `cancel_at_period_end: false` não limpa um `cancel_at` que o
 * portal gravou: aí é preciso apagar a data.
 */
export function paramsDesfazerCancelamento(sub: SubCancelavel | null | undefined): { cancel_at_period_end: false } | { cancel_at: '' } {
  return sub?.cancel_at && !sub.cancel_at_period_end ? { cancel_at: '' } : { cancel_at_period_end: false };
}
