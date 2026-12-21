// =============================================================================
// Ponte entre o Stripe e as regras puras de lib/assinatura-vitalicio.ts.
// (A regra mora lá, com eval; aqui só se busca e se aplica.)
// =============================================================================
import type Stripe from 'stripe';
import { stripe, priceIdToPlano } from '@/lib/stripe';
import { estaCancelando } from '@/lib/cancelamento-stripe';
import { normalizarPlano } from '@/lib/plans';
import { ehAddonConexao } from '@/lib/conexao-of-stripe';
import { ehAssinaturaDoDrive } from '@/lib/espaco-drive';
import { ehAssinaturaDeCreditos } from '@/lib/consultor-creditos';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { assinaturasAEncerrarNoVitalicio, type AssinaturaResumo, type Encerramento } from '@/lib/assinatura-vitalicio';

/** Pelo preço; preço desconhecido cai no que o checkout gravou na assinatura. */
export function planoDaAssinatura(sub: Stripe.Subscription): string | null {
  const priceId = sub.items.data[0]?.price?.id;
  if (priceId && priceIdToPlano(priceId)) return priceIdToPlano(priceId);
  // 'black' virou premium (migration 142); só vale o que é plano de assinatura.
  const gravado = normalizarPlano(sub.metadata?.plano);
  return ['basico', 'premium', 'platinum'].includes(gravado) ? gravado : null;
}

export function resumoDaAssinatura(sub: Stripe.Subscription): AssinaturaResumo & { sub: Stripe.Subscription } {
  return {
    id: sub.id,
    status: sub.status,
    criadaEm: sub.created,
    addon: ehAddonConexao(sub) || ehAssinaturaDoDrive(sub) || ehAssinaturaDeCreditos(sub),
    cancelaNoFim: estaCancelando(sub),
    plano: planoDaAssinatura(sub),
    sub,
  };
}

/** O último pagamento desta assinatura foi devolvido por inteiro? Na dúvida, não. */
async function ultimoPagamentoDevolvido(subId: string): Promise<boolean> {
  try {
    const fatura = (await stripe.invoices.list({ subscription: subId, status: 'paid', limit: 1 })).data[0];
    if (!fatura?.id) return false;
    const pgto = (await stripe.invoicePayments.list({ invoice: fatura.id, expand: ['data.payment.payment_intent.latest_charge'] })).data[0];
    const pi = pgto?.payment?.payment_intent;
    const cobranca = pi && typeof pi !== 'string' ? pi.latest_charge : null;
    return !!cobranca && typeof cobranca !== 'string' && cobranca.refunded;
  } catch (e) {
    console.warn(`[stripe] não consegui conferir se ${subId} foi devolvida:`, e instanceof Error ? e.message : e);
    return false;
  }
}

/**
 * Assinaturas do cliente no Stripe, já resumidas (mais nova primeiro).
 *
 * A devolução só é conferida (2 consultas por assinatura) quando há escolha a
 * fazer: duas de plano em vigor, ou uma que não é a do evento (`doEvento`).
 */
export async function assinaturasDoCliente(customerId: string, doEvento?: string) {
  const subs = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
  const resumos = subs.data.map(resumoDaAssinatura);
  const vivas = resumos.filter((s) => !s.addon && (s.status === 'active' || s.status === 'trialing'));
  if (vivas.length > 1 || (doEvento && vivas.some((s) => s.id !== doEvento))) {
    await Promise.all(vivas.map(async (s) => { s.devolvida = await ultimoPagamentoDevolvido(s.id); }));
  }
  return resumos;
}

/**
 * A conta virou vitalícia: para as assinaturas de PLANO que ainda cobram.
 * Best-effort — o vitalício já foi pago e ativado; falha aqui só é registrada
 * (e a próxima ativação, ex. o webhook do Mercado Pago, tenta de novo).
 */
export async function encerrarAssinaturasDoPlano(userId: string): Promise<{ encerradas: Encerramento[]; erro?: string }> {
  try {
    const { data: u } = await supabaseAdmin.from('users').select('stripe_customer_id').eq('id', userId).maybeSingle();
    const customerId = u?.stripe_customer_id as string | undefined;
    if (!customerId) return { encerradas: [] };
    const plano = assinaturasAEncerrarNoVitalicio(await assinaturasDoCliente(customerId));
    for (const e of plano) {
      if (e.como === 'agora') {
        await stripe.subscriptions.cancel(e.id);
      } else {
        await stripe.subscriptions.update(e.id, {
          cancel_at_period_end: true,
          metadata: { encerrada_por: 'vitalicio' },
        });
      }
      console.log(`[vitalicio] assinatura de plano ${e.id} encerrada (${e.como}) — conta ${userId} virou vitalícia`);
    }
    return { encerradas: plano };
  } catch (e: unknown) {
    const erro = e instanceof Error ? e.message : String(e);
    console.error(`[vitalicio] NÃO consegui encerrar a assinatura de plano da conta ${userId} — ela pode seguir cobrando:`, erro);
    return { encerradas: [], erro };
  }
}
