// =============================================================================
// Espaço extra do Drive: a ponte com o Stripe (regras em lib/espaco-drive.ts).
// =============================================================================
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { estaCancelando } from '@/lib/cancelamento-stripe';
import { ehAssinaturaDoDrive, estadoDoDrive, pacoteDoPrice, type EstadoDrive, type LinhaPaga, type SubDrive } from '@/lib/espaco-drive';

const EM_DIA = new Set(['active', 'trialing']);

/** Assinaturas do Drive destes clientes do Stripe (qualquer status). */
export async function assinaturasDoDrive(customerIds: (string | null | undefined)[]): Promise<Stripe.Subscription[]> {
  const fora: Stripe.Subscription[] = [];
  for (const customer of new Set(customerIds.filter(Boolean) as string[])) {
    const subs = await stripe.subscriptions.list({ customer, status: 'all', limit: 100 });
    fora.push(...subs.data.filter(ehAssinaturaDoDrive));
  }
  return fora;
}

async function resumir(sub: Stripe.Subscription): Promise<SubDrive> {
  const item = sub.items.data[0];
  const pacote = pacoteDoPrice(item?.price?.id);
  let faturas: LinhaPaga[][] | undefined;
  // Só quem não está em dia precisa das faturas (o que já foi pago continua valendo).
  if (!EM_DIA.has(sub.status) && !sub.status.startsWith('incomplete')) {
    const invs = await stripe.invoices.list({ subscription: sub.id, status: 'paid', limit: 12 });
    faturas = invs.data.map((inv) => (inv.lines?.data || []).map((l) => {
      const preco = l.pricing?.price_details?.price;
      // Já sem o desconto: cupom de 100% não é período pago.
      const desconto = (l.discount_amounts || []).reduce((s, d) => s + d.amount, 0);
      return { valor: l.amount - desconto, priceId: typeof preco === 'string' ? preco : preco?.id, fimMs: (l.period?.end ?? 0) * 1000 };
    }));
  }
  return {
    id: sub.id, status: sub.status, criadaEm: sub.created,
    gb: pacote?.gb ?? 0, intervalo: pacote?.intervalo ?? 'mensal',
    cancelaNoFim: estaCancelando(sub),
    fimMs: item?.current_period_end ? item.current_period_end * 1000 : null,
    faturas,
  };
}

/**
 * Lê o Stripe e grava na conta o que ela tem. Pode rodar quantas vezes for: o
 * resultado depende do estado no Stripe, não do evento que chamou.
 * ⚠️ Erro do banco SOBE (o webhook responde 500 e o Stripe tenta de novo): o
 * cliente pagou, engolir o erro seria deixá-lo sem o espaço.
 */
export async function sincronizarEspacoDrive(userId: string, customerDoEvento?: string | null): Promise<EstadoDrive & { subs: Stripe.Subscription[] }> {
  const { data: u, error } = await supabaseAdmin.from('users').select('stripe_customer_id').eq('id', userId).maybeSingle();
  if (error) throw new Error(`drive: ${error.message}`);
  const subs = await assinaturasDoDrive([u?.stripe_customer_id as string | null, customerDoEvento]);
  const estado = estadoDoDrive(await Promise.all(subs.map(resumir)), Date.now());
  if (subs.filter((s) => EM_DIA.has(s.status)).length > 1) console.error(`[drive] conta ${userId} com MAIS DE UMA assinatura de espaço em dia`);
  const { error: eGravar } = await supabaseAdmin.from('users').update({
    drive_gb_extra: estado.gb,
    drive_extra_ate: estado.ate,
    drive_assinatura_id: estado.assinaturaId,
    drive_assinatura_intervalo: estado.intervalo,
  }).eq('id', userId);
  if (eGravar) throw new Error(`drive (migration 225?): ${eGravar.message}`);
  return { ...estado, subs };
}

/**
 * O plano acabou: sem plano o Drive não abre, então o espaço extra para de
 * cobrar no fim do período já pago. Quem voltar pode manter o pacote pela tela.
 * Best-effort: nunca derruba o encerramento do plano.
 */
export async function encerrarDriveSemPlano(customerId: string | null | undefined): Promise<void> {
  if (!customerId) return;
  try {
    const { data } = await stripe.subscriptions.list({ customer: customerId, status: 'active', limit: 100 });
    for (const s of data.filter((x) => ehAssinaturaDoDrive(x) && !estaCancelando(x))) {
      await stripe.subscriptions.update(s.id, { cancel_at_period_end: true, metadata: { encerrada_por: 'fim_do_plano' } });
    }
  } catch (e) {
    console.error('[drive] não consegui encerrar o espaço extra de quem ficou sem plano:', e instanceof Error ? e.message : e);
  }
}
