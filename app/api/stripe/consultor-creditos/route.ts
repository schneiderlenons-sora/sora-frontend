import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { createSupabaseServer } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { uaEhAppIos } from '@/lib/app-ios';
import { estaCancelando, paramsDesfazerCancelamento } from '@/lib/cancelamento-stripe';
import { pacoteDeCreditos, pacoteDoPriceCreditos } from '@/lib/consultor-creditos';
import { assinaturasDeCreditos } from '@/lib/consultor-creditos-stripe';

// =============================================================================
// Créditos do Consultor com IA (migration 238): 30, 60 ou 100 por mês.
//
// GET    → o pacote que a pessoa assina (direto do Stripe)
// POST   → assina (checkout) ou troca de pacote. A troca cobra o pacote novo
//          INTEIRO hoje e os créditos dele entram na hora; a renovação passa a
//          ser neste dia. (Os créditos do pacote antigo já foram entregues.)
//          `simular: true` devolve quanto cai no cartão, sem trocar nada.
// DELETE → cancela: para de renovar. Os créditos comprados ficam.
// Os créditos entram pela fatura paga, no webhook (lib/consultor-creditos-stripe).
// =============================================================================

export const dynamic = 'force-dynamic';

const COBRA = new Set(['active', 'trialing', 'past_due', 'unpaid']);
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const PENDENTE = 'O último pagamento do seu pacote de créditos não passou no cartão. Toque em "Cobrança e cartão" para atualizar o cartão e depois tente de novo.';

async function quem() {
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: { session } } = await supabase.auth.getSession();
  const { data: perfil, error } = await supabaseAdmin.from('users')
    .select('name, stripe_customer_id').eq('id', user.id).maybeSingle();
  return { user, perfil, error, token: session?.access_token ?? null };
}

/** O Consultor está aberto pra esta pessoa? Quem decide é o backend (fase de teste). */
async function liberado(token: string | null): Promise<boolean> {
  if (!token) return false;
  try {
    const r = await fetch(`${API}/api/consultor/estado`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
    const d = await r.json().catch(() => null);
    return r.ok && d?.liberado === true;
  } catch { return false; }
}

const falha = (e: unknown, onde: string) => {
  console.error(`[stripe/consultor-creditos] ${onde}:`, e instanceof Error ? e.message : e);
  return NextResponse.json({ erro: 'Não consegui falar com o pagamento agora. Tente de novo em instantes.' }, { status: 500 });
};

function situacao(subs: Stripe.Subscription[]) {
  const viva = subs.find((s) => COBRA.has(s.status));
  const pacote = pacoteDoPriceCreditos(viva?.items.data[0]?.price?.id);
  const fim = viva?.items.data[0]?.current_period_end;
  return {
    pacote: pacote ? {
      creditos: pacote.creditos, preco: pacote.preco,
      cancelada: estaCancelando(viva), pendente: viva!.status === 'past_due' || viva!.status === 'unpaid',
    } : null,
    renova: fim ? new Date(fim * 1000).toISOString() : null,
  };
}

export async function GET() {
  try {
    const q = await quem();
    if (!q) return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    if (q.error || !q.perfil?.stripe_customer_id) return NextResponse.json({ pacote: null, renova: null });
    return NextResponse.json(situacao(await assinaturasDeCreditos(q.perfil.stripe_customer_id)));
  } catch (e) { return falha(e, 'GET'); }
}

export async function POST(req: NextRequest) {
  try {
    // App de iPhone: nada se vende lá (a tela já não mostra; aqui é a garantia).
    if (uaEhAppIos(req.headers.get('user-agent'))) return NextResponse.json({ erro: 'Indisponível no app.' }, { status: 403 });

    const body = (await req.json().catch(() => ({}))) as { creditos?: number; simular?: boolean };
    const alvo = pacoteDeCreditos(body.creditos);
    if (!alvo) return NextResponse.json({ erro: 'Escolha um dos pacotes.' }, { status: 400 });

    const q = await quem();
    if (!q) return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    if (q.error || !q.perfil) return NextResponse.json({ erro: 'Não consegui abrir a compra agora. Tente de novo.' }, { status: 503 });
    if (!(await liberado(q.token))) return NextResponse.json({ erro: 'O Consultor ainda não está disponível na sua conta.' }, { status: 403 });
    // Sem a migration 238 o webhook não teria onde somar os créditos pagos: não vende.
    const { error: sem238 } = await supabaseAdmin.from('consultor_uso').select('ref').limit(1);
    if (sem238) return NextResponse.json({ erro: 'A compra de créditos ainda não está disponível. Tente de novo mais tarde.' }, { status: 503 });

    // ── Já assina: troca na MESMA assinatura (a pergunta vai pro Stripe: um
    // segundo checkout cobraria a pessoa duas vezes) ─────────────────────────
    const viva = (await assinaturasDeCreditos(q.perfil.stripe_customer_id)).find((s) => COBRA.has(s.status));
    if (viva) {
      if (viva.status === 'past_due' || viva.status === 'unpaid') return NextResponse.json({ erro: PENDENTE, pendente: true }, { status: 409 });
      const item = viva.items.data[0];
      const mesmo = item.price.id === alvo.priceId;
      if (body.simular) return NextResponse.json({ ok: true, hoje: mesmo ? 0 : alvo.preco });

      if (mesmo) {
        if (estaCancelando(viva)) await stripe.subscriptions.update(viva.id, paramsDesfazerCancelamento(viva));
      } else {
        // ⚠️ `error_if_incomplete`: cartão recusado = NADA muda (nem o pacote antigo).
        try {
          await stripe.subscriptions.update(viva.id, {
            items: [{ id: item.id, price: alvo.priceId }],
            proration_behavior: 'none',
            billing_cycle_anchor: 'now',
            payment_behavior: 'error_if_incomplete',
            metadata: { ...viva.metadata, creditos: String(alvo.creditos) },
            ...paramsDesfazerCancelamento(viva),
          });
        } catch (e) {
          const { type: tipo, statusCode: http, message: msg = '' } = e as { type?: string; statusCode?: number; message?: string };
          if (/no attached payment source|default payment method/i.test(msg)) {
            return NextResponse.json({ erro: 'Não há cartão cadastrado para esta cobrança, e seu pacote continua como estava. Toque em "Cobrança e cartão" para incluir um e tente de novo.' }, { status: 402 });
          }
          if (tipo === 'StripeCardError' || http === 402) {
            return NextResponse.json({ erro: 'O cartão não aprovou a cobrança, e seu pacote continua como estava. Toque em "Cobrança e cartão" para trocar o cartão e tente de novo.' }, { status: 402 });
          }
          throw e;
        }
      }
      return NextResponse.json({ ok: true, ...situacao(await assinaturasDeCreditos(q.perfil.stripe_customer_id)) });
    }

    if (body.simular) return NextResponse.json({ ok: true, checkout: true });

    // ── Primeira compra: página de pagamento do Stripe ──────────────────────
    let customerId = q.perfil.stripe_customer_id as string | null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: q.user.email, name: q.perfil.name ?? undefined, metadata: { supabase_user_id: q.user.id },
      });
      customerId = customer.id;
      const { error } = await supabaseAdmin.from('users').update({ stripe_customer_id: customerId }).eq('id', q.user.id);
      if (error) throw new Error(error.message);
    }

    // Uma página de pagamento por vez: a que ficou aberta noutra aba deixa de valer.
    const abertas = await stripe.checkout.sessions.list({ customer: customerId, status: 'open', limit: 20 });
    for (const s of abertas.data) if (s.metadata?.tipo === 'consultor_creditos') await stripe.checkout.sessions.expire(s.id).catch(() => {});

    const origin = (req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'https://www.forsora.com')
      .replace('://forsora.com', '://www.forsora.com');
    // ⚠️ metadata na SESSÃO e na ASSINATURA: o webhook reconhece o pacote nos dois.
    const meta = { supabase_user_id: q.user.id, tipo: 'consultor_creditos', creditos: String(alvo.creditos) };
    const session = await stripe.checkout.sessions.create({
      customer: customerId, mode: 'subscription', locale: 'pt-BR',
      line_items: [{ price: alvo.priceId, quantity: 1 }],
      success_url: `${origin}/consultor?creditos=ok`,
      cancel_url: `${origin}/consultor`,
      metadata: meta,
      subscription_data: { metadata: meta },
    });
    return NextResponse.json({ url: session.url });
  } catch (e) { return falha(e, 'POST'); }
}

export async function DELETE() {
  try {
    const q = await quem();
    if (!q) return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    if (q.error || !q.perfil) return NextResponse.json({ erro: 'Não consegui cancelar agora. Tente de novo.' }, { status: 503 });
    const vivas = (await assinaturasDeCreditos(q.perfil.stripe_customer_id)).filter((s) => COBRA.has(s.status));
    for (const s of vivas) await stripe.subscriptions.update(s.id, { cancel_at_period_end: true });
    return NextResponse.json({ ok: true, ...situacao(await assinaturasDeCreditos(q.perfil.stripe_customer_id)) });
  } catch (e) { return falha(e, 'DELETE'); }
}
