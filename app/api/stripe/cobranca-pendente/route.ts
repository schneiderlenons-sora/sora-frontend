import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { createSupabaseServer } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { ehAddonConexao } from '@/lib/conexao-of-stripe';
import { ehAssinaturaDoDrive } from '@/lib/espaco-drive';
import { ehAssinaturaDeCreditos } from '@/lib/consultor-creditos';

// =====================================================================
// Renovação recusada: a fatura que o Stripe ainda está tentando cobrar.
//
// O plano vira `inativo` na 1ª recusa, mas a assinatura segue viva no Stripe
// (`past_due`) por 14 dias de tentativas. Quem chega na /planos nessa hora
// precisa PAGAR ESSA FATURA com outro cartão — a página da fatura do próprio
// Stripe faz isso, e o webhook devolve o plano quando ela é paga. Assinar de
// novo abriria uma segunda assinatura com a antiga ainda cobrando.
//
// Devolve `{ pendente: null }` quando não há nada a pagar.
// =====================================================================
export async function GET() {
  try {
    const supabase = await createSupabaseServer();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });

    const { data: perfil, error } = await supabaseAdmin
      .from('users').select('stripe_customer_id, vitalicio').eq('id', user.id).maybeSingle();
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    if (!perfil?.stripe_customer_id || perfil.vitalicio) return NextResponse.json({ pendente: null });

    const subs = await stripe.subscriptions.list({
      customer: perfil.stripe_customer_id, status: 'all', limit: 20, expand: ['data.latest_invoice'],
    });
    const sub = subs.data.find((s) =>
      (s.status === 'past_due' || s.status === 'unpaid') && !ehAddonConexao(s) && !ehAssinaturaDoDrive(s) && !ehAssinaturaDeCreditos(s));
    const fatura = sub?.latest_invoice as Stripe.Invoice | null | undefined;
    if (!sub || !fatura || fatura.status !== 'open' || !fatura.hosted_invoice_url) {
      return NextResponse.json({ pendente: null });
    }

    return NextResponse.json({
      pendente: {
        url: fatura.hosted_invoice_url,
        valor: fatura.amount_due / 100,
        moeda: (fatura.currency || 'brl').toUpperCase(),
        plano: sub.metadata?.plano || null,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno';
    return NextResponse.json({ erro: msg }, { status: 500 });
  }
}
