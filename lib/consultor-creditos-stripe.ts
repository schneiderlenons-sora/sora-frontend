// =============================================================================
// Créditos do Consultor: a ponte com o Stripe (regras em lib/consultor-creditos.ts).
// =============================================================================
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { creditosDaFatura, ehAssinaturaDeCreditos, type LinhaFatura } from '@/lib/consultor-creditos';

/** Assinaturas de créditos deste cliente do Stripe (qualquer status). */
export async function assinaturasDeCreditos(customerId: string | null | undefined): Promise<Stripe.Subscription[]> {
  if (!customerId) return [];
  const subs = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
  return subs.data.filter(ehAssinaturaDeCreditos);
}

export function linhasDaFatura(inv: Stripe.Invoice): LinhaFatura[] {
  return (inv.lines?.data || []).map((l) => {
    const preco = l.pricing?.price_details?.price;
    const desconto = (l.discount_amounts || []).reduce((s, d) => s + d.amount, 0);
    return {
      priceId: typeof preco === 'string' ? preco : preco?.id,
      valor: l.amount - desconto,
      quantidade: l.quantity,
      proracao: !!l.parent?.subscription_item_details?.proration,
    };
  });
}

/**
 * Fatura paga (invoice.payment_succeeded): se for de um pacote de créditos, soma
 * os créditos na conta. Pode chegar repetida: `consultor_creditar` usa o id da
 * fatura e soma uma vez só.
 * ⚠️ Erro do banco SOBE (o webhook responde 500 e o Stripe tenta de novo): a
 * pessoa pagou, engolir o erro seria deixá-la sem os créditos.
 * → quantos créditos somou (0 = não era fatura de créditos ou já tinha somado)
 */
export async function creditarFaturaPaga(inv: Stripe.Invoice): Promise<number> {
  const qtd = creditosDaFatura(linhasDaFatura(inv));
  if (!qtd || !inv.id) return 0;

  let userId = inv.parent?.subscription_details?.metadata?.supabase_user_id || null;
  if (!userId && inv.customer) {
    const { data, error } = await supabaseAdmin.from('users').select('id')
      .eq('stripe_customer_id', typeof inv.customer === 'string' ? inv.customer : inv.customer.id).maybeSingle();
    if (error) throw new Error(`créditos: ${error.message}`);
    userId = data?.id ?? null;
  }
  if (!userId) {
    console.error(`[consultor] fatura ${inv.id} de créditos sem pessoa ligada`);
    return 0;
  }

  const { data, error } = await supabaseAdmin.rpc('consultor_creditar', {
    p_user: userId, p_qtd: qtd, p_ref: inv.id, p_motivo: 'compra',
  });
  if (error) throw new Error(`créditos (migration 238?): ${error.message}`);
  return data === -1 ? 0 : qtd;
}
