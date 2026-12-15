import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { createSupabaseServer } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { podeUsar, type Plano } from '@/lib/plans';
import { uaEhAppIos } from '@/lib/app-ios';
import { estaCancelando, paramsDesfazerCancelamento } from '@/lib/cancelamento-stripe';
import { pacoteDoPrice, precoDoPacote } from '@/lib/espaco-drive';
import { assinaturasDoDrive, sincronizarEspacoDrive } from '@/lib/espaco-drive-stripe';

// =============================================================================
// Espaço extra do Drive (add-on): 5, 20 ou 50 GB, mensal ou anual.
//
// GET    → o pacote atual (confere com o Stripe quando a pessoa já comprou)
// POST   → contrata (checkout) ou troca de pacote na mesma assinatura.
//          `simular: true` devolve quanto seria cobrado agora, sem trocar nada.
// DELETE → cancela: o espaço vale até o fim do período já pago
// =============================================================================

export const dynamic = 'force-dynamic';

const COBRA = new Set(['active', 'trialing', 'past_due', 'unpaid']);
const PENDENTE = 'O último pagamento do seu espaço extra não passou no cartão. Toque em "Cobrança e cartão" para atualizar o cartão e depois tente de novo.';

async function quem() {
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: perfil, error } = await supabaseAdmin.from('users')
    .select('name, plano, stripe_customer_id, drive_gb_extra, drive_assinatura_id').eq('id', user.id).maybeSingle();
  return { user, perfil, error };
}

const falha = (e: unknown, onde: string) => {
  console.error(`[stripe/espaco-drive] ${onde}:`, e instanceof Error ? e.message : e);
  return NextResponse.json({ erro: 'Não consegui falar com o pagamento agora. Tente de novo em instantes.' }, { status: 500 });
};

function situacao(subs: Stripe.Subscription[], estado: { gb: number; ate: string | null }) {
  const viva = subs.find((s) => COBRA.has(s.status));
  const pacote = pacoteDoPrice(viva?.items.data[0]?.price?.id);
  const fim = viva?.items.data[0]?.current_period_end;
  return {
    gb: estado.gb,
    // O pacote da assinatura viva (mesmo com pagamento atrasado). null = nunca contratou ou já acabou.
    pacote: pacote ? { ...pacote, cancelada: estaCancelando(viva), pendente: viva!.status === 'past_due' || viva!.status === 'unpaid' } : null,
    ate: estado.ate,
    renova: fim ? new Date(fim * 1000).toISOString() : null,
  };
}

export async function GET() {
  try {
    const q = await quem();
    if (!q) return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    if (q.error) return NextResponse.json({ disponivel: false });
    if (!q.perfil?.stripe_customer_id) return NextResponse.json({ disponivel: true, gb: 0, pacote: null, ate: null, renova: null });
    const r = await sincronizarEspacoDrive(q.user.id);
    return NextResponse.json({ disponivel: true, ...situacao(r.subs, r) });
  } catch (e) { return falha(e, 'GET'); }
}

export async function POST(req: NextRequest) {
  try {
    // App de iPhone: nada se vende lá (a tela já não mostra; aqui é a garantia).
    if (uaEhAppIos(req.headers.get('user-agent'))) return NextResponse.json({ erro: 'Indisponível no app.' }, { status: 403 });

    const body = (await req.json().catch(() => ({}))) as { gb?: number; intervalo?: string; simular?: boolean };
    const alvo = precoDoPacote(body.gb, body.intervalo);
    if (!alvo) return NextResponse.json({ erro: 'Escolha um dos pacotes.' }, { status: 400 });

    const q = await quem();
    if (!q) return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    // Sem a migration 225 não há onde gravar o que foi pago: não vende.
    if (q.error || !q.perfil) return NextResponse.json({ erro: 'O espaço extra ainda não está disponível. Tente de novo mais tarde.' }, { status: 503 });
    if (!podeUsar(q.perfil.plano as Plano, 'sora_grow')) {
      return NextResponse.json({ erro: 'O Drive faz parte dos planos da Sora. Assine um plano para usar o espaço extra.' }, { status: 403 });
    }

    // ── Já assina: troca o pacote na MESMA assinatura ───────────────────────
    // A pergunta vai pro Stripe, não pro nosso banco: o aviso pode ainda não ter
    // chegado, e um segundo checkout cobraria a pessoa duas vezes.
    const viva = (await assinaturasDoDrive([q.perfil.stripe_customer_id])).find((s) => COBRA.has(s.status));
    if (viva) {
      if (viva.status === 'past_due' || viva.status === 'unpaid') return NextResponse.json({ erro: PENDENTE, pendente: true }, { status: 409 });
      const item = viva.items.data[0];
      const mesmo = item.price.id === alvo.priceId;

      if (body.simular) {
        if (mesmo) return NextResponse.json({ ok: true, hoje: 0 });
        const previa = await stripe.invoices.createPreview({
          customer: viva.customer as string, subscription: viva.id,
          subscription_details: { items: [{ id: item.id, price: alvo.priceId }], proration_behavior: 'always_invoice' },
        });
        return NextResponse.json({ ok: true, hoje: Math.max(0, previa.amount_due) / 100, credito: Math.max(0, -previa.total) / 100 });
      }

      if (mesmo) {
        if (estaCancelando(viva)) await stripe.subscriptions.update(viva.id, paramsDesfazerCancelamento(viva));
      } else {
        // ⚠️ `error_if_incomplete`: cartão recusado = NADA muda. Sem isto a
        // assinatura iria a `past_due` e levaria junto o pacote que já estava
        // pago (foi o caso da conexão extra, dez/2026).
        try {
          await stripe.subscriptions.update(viva.id, {
            items: [{ id: item.id, price: alvo.priceId }],
            proration_behavior: 'always_invoice',
            payment_behavior: 'error_if_incomplete',
            ...paramsDesfazerCancelamento(viva),
          });
        } catch (e) {
          const { type: tipo, statusCode: http, message: msg = '' } = e as { type?: string; statusCode?: number; message?: string };
          // Sem cartão nenhum (a pessoa tirou no portal) o Stripe responde 400, não 402.
          if (/no attached payment source|default payment method/i.test(msg)) {
            return NextResponse.json({ erro: 'Não há cartão cadastrado para esta cobrança, e seu pacote continua como estava. Toque em "Cobrança e cartão" para incluir um e tente de novo.' }, { status: 402 });
          }
          if (tipo === 'StripeCardError' || http === 402) {
            return NextResponse.json({ erro: 'O cartão não aprovou a cobrança, e seu pacote continua como estava. Toque em "Cobrança e cartão" para trocar o cartão e tente de novo.' }, { status: 402 });
          }
          throw e;
        }
      }
      const r = await sincronizarEspacoDrive(q.user.id);
      return NextResponse.json({ ok: true, ...situacao(r.subs, r) });
    }

    if (body.simular) return NextResponse.json({ ok: true, checkout: true });

    // ── Primeira contratação: página de pagamento do Stripe ─────────────────
    let customerId = q.perfil.stripe_customer_id as string | null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: q.user.email, name: q.perfil.name ?? undefined, metadata: { supabase_user_id: q.user.id },
      });
      customerId = customer.id;
      const { error } = await supabaseAdmin.from('users').update({ stripe_customer_id: customerId }).eq('id', q.user.id);
      if (error) throw new Error(error.message);
    }

    // Uma página de pagamento por vez: a que ficou aberta noutra aba deixa de
    // valer, senão dava pra pagar as duas.
    const abertas = await stripe.checkout.sessions.list({ customer: customerId, status: 'open', limit: 20 });
    for (const s of abertas.data) if (s.metadata?.tipo === 'espaco_drive') await stripe.checkout.sessions.expire(s.id).catch(() => {});

    const origin = (req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'https://www.forsora.com')
      .replace('://forsora.com', '://www.forsora.com');
    // ⚠️ metadata na SESSÃO e na ASSINATURA: o webhook reconhece o add-on nos dois eventos.
    const meta = { supabase_user_id: q.user.id, tipo: 'espaco_drive', gb: String(alvo.gb), intervalo: alvo.intervalo };
    const session = await stripe.checkout.sessions.create({
      customer: customerId, mode: 'subscription', locale: 'pt-BR',
      line_items: [{ price: alvo.priceId, quantity: 1 }],
      success_url: `${origin}/grow/dados?espaco=ok`,
      cancel_url: `${origin}/grow/dados`,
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
    const vivas = (await assinaturasDoDrive([q.perfil.stripe_customer_id])).filter((s) => COBRA.has(s.status));
    for (const s of vivas) await stripe.subscriptions.update(s.id, { cancel_at_period_end: true });
    const r = await sincronizarEspacoDrive(q.user.id);
    return NextResponse.json({ ok: true, ...situacao(r.subs, r) });
  } catch (e) { return falha(e, 'DELETE'); }
}
