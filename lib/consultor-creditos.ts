// =============================================================================
// Créditos do Consultor com IA: pacotes mensais e as regras puras (migration 238).
//
// O pacote é uma assinatura SEPARADA do plano, como o espaço do Drive. Cada
// fatura PAGA soma os créditos do pacote (na compra e em cada renovação); os
// comprados não vencem. Quem fala com o Stripe é app/api/stripe/consultor-
// creditos e o webhook (invoice.payment_succeeded → `consultor_creditar`, que
// soma uma vez só por fatura).
//
// ⚠️ SÓ NO SITE: no app de iPhone nada se vende e no Android a venda é só pela Play.
// ⚠️ Os números de crédito espelham sora-backend/src/services/consultorCreditos.js.
//
// Eval: npm run eval:consultor-creditos
// =============================================================================

export type PacoteCreditos = { creditos: number; preco: number; priceId: string };

/** Preços em real (a Sora cobra em real). IDs cravados, como os do Drive. */
export const PACOTES_CREDITOS: readonly PacoteCreditos[] = [
  { creditos: 30,  preco: 6.00,  priceId: 'price_1Up9wlQlbb8xkB6to4Q1CYRQ' },
  { creditos: 60,  preco: 10.90, priceId: 'price_1Up9wlQlbb8xkB6tKeSSj6C2' },
  { creditos: 100, preco: 16.90, priceId: 'price_1Up9wmQlbb8xkB6tWnyZfsrx' },
];

/** O pacote pedido, só se existir na tabela (o preço nunca vem do navegador). */
export function pacoteDeCreditos(creditos: unknown): PacoteCreditos | null {
  return PACOTES_CREDITOS.find((p) => p.creditos === Number(creditos)) ?? null;
}

/** Price do Stripe → pacote. `null` = não é pacote de créditos. */
export function pacoteDoPriceCreditos(priceId?: string | null): PacoteCreditos | null {
  if (!priceId) return null;
  return PACOTES_CREDITOS.find((p) => p.priceId === priceId) ?? null;
}

type SubComItens = { metadata?: Record<string, string> | null; items: { data: { price?: { id?: string } | null }[] } };

/**
 * A assinatura é de créditos do Consultor?
 *
 * ⚠️ PERGUNTAR ISTO ANTES DE QUALQUER REGRA DE PLANO (igual ao Drive): o price
 * do pacote não mapeia pra plano nenhum, e sem esta pergunta o webhook leria a
 * assinatura de R$ 6 e deixaria o cliente `inativo`.
 */
export function ehAssinaturaDeCreditos(sub: SubComItens): boolean {
  return sub.metadata?.tipo === 'consultor_creditos' || sub.items.data.some((i) => !!pacoteDoPriceCreditos(i.price?.id));
}

/** Uma linha de fatura, já lida do Stripe. */
export type LinhaFatura = { priceId?: string | null; valor: number; quantidade?: number | null; proracao?: boolean };

/**
 * Quantos créditos uma fatura PAGA dá. Conta só a linha cheia do pacote com
 * valor depois do desconto acima de zero: cortesia (cupom de 100%), crédito
 * devolvido e acerto proporcional não dão créditos.
 */
export function creditosDaFatura(linhas: LinhaFatura[]): number {
  let total = 0;
  for (const l of linhas || []) {
    const p = pacoteDoPriceCreditos(l.priceId);
    if (!p || l.proracao || !(l.valor > 0)) continue;
    total += p.creditos * Math.max(1, Math.floor(Number(l.quantidade) || 1));
  }
  return total;
}

/** "≈ 30 mensagens" na média da pessoa (mesma conta do backend). */
export function mensagensDoPacote(creditos: number, media: number): number {
  const m = Number(media) > 0 ? Number(media) : 1;
  return Math.max(0, Math.floor((Number(creditos) || 0) / m + 1e-9));
}
