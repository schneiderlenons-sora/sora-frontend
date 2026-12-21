import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { stripe, priceIdToIntervalo } from '@/lib/stripe';
import { assinaturaDoPlano, planoCancelado } from '@/lib/assinatura-vitalicio';
import { assinaturasDoCliente, resumoDaAssinatura } from '@/lib/assinatura-vitalicio-stripe';
import { estaCancelando } from '@/lib/cancelamento-stripe';
import { planoDasAssinaturas } from '@/lib/play-billing';
import { planoDasAssinaturasApple } from '@/lib/apple-billing';
import { ehAddonConexao, gravarConexoesPagas, encerrarConexaoCancelada } from '@/lib/conexao-of-stripe';
import { ehAssinaturaDoDrive } from '@/lib/espaco-drive';
import { sincronizarEspacoDrive, encerrarDriveSemPlano } from '@/lib/espaco-drive-stripe';
import { ehAssinaturaDeCreditos } from '@/lib/consultor-creditos';
import { creditarFaturaPaga } from '@/lib/consultor-creditos-stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { sendCAPIEvent } from '@/lib/facebook-capi';
import { sendTikTokEvent } from '@/lib/tiktok-events-api';
import { slugify } from '@/lib/analytics';
import { atribuirPeloCupomDaSessao } from '@/lib/afiliados';

// Necessário para ler o raw body e verificar a assinatura Stripe
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const sig = req.headers.get('stripe-signature');
  if (!sig) {
    return NextResponse.json({ erro: 'Sem assinatura Stripe' }, { status: 400 });
  }

  let event: Stripe.Event;
  const body = await req.text();
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Assinatura inválida';
    console.error('[stripe/webhook] construção falhou:', msg);
    return NextResponse.json({ erro: msg }, { status: 400 });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === 'subscription') {
          await handleCheckoutCompleted(session);
        }
        break;
      }
      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription;
        await handleSubscriptionUpdated(sub);
        break;
      }
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        await handleSubscriptionDeleted(sub);
        break;
      }
      // Pagamento recusado (ex.: assinatura nova que falhou por falta de fundos).
      // Marca o lead pra recuperação (o cron do backend manda o WhatsApp).
      //
      // ⚠️ RENOVAÇÃO recusada de quem já assina é outro caso: o plano vira
      // `inativo` na 1ª recusa (ver updateUserFromSub) e o Stripe segue
      // tentando 9× em 14 dias. Ela ganha aviso próprio ("pague com outro
      // cartão"), nunca a recuperação de lead ("faça login e assine" + cupom),
      // que abriria uma SEGUNDA assinatura com a antiga ainda cobrando.
      // Fatura paga de pacote de créditos do Consultor (compra e cada renovação):
      // soma os créditos. Faturas de plano passam direto (não são de créditos).
      case 'invoice.payment_succeeded': {
        await creditarFaturaPaga(event.data.object as Stripe.Invoice);
        break;
      }
      case 'invoice.payment_failed': {
        const inv = event.data.object as Stripe.Invoice;
        if (inv.billing_reason === 'subscription_cycle') {
          await handleRenovacaoRecusada(inv);
          break;
        }
        await handlePagamentoFalhou(inv.customer as string | null, motivoDaFalha({}));
        break;
      }
      case 'payment_intent.payment_failed': {
        const obj = event.data.object as {
          customer?: string | null;
          last_payment_error?: { code?: string | null; decline_code?: string | null } | null;
          charges?: { data?: Array<{ outcome?: { type?: string; reason?: string | null } | null }> };
        };
        await handlePagamentoFalhou(obj.customer ?? null, motivoDaFalha(obj));
        break;
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro processando evento';
    console.error('[stripe/webhook] erro:', event.type, msg);
    return NextResponse.json({ erro: msg }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

// ─── Handlers ────────────────────────────────────────────────────────────────

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const userId  = session.metadata?.supabase_user_id;
  const plano   = session.metadata?.plano;
  const intervalo = session.metadata?.intervalo;

  // Add-on de conexão: não mexe em plano nenhum, só grava a quantidade.
  if (userId && session.metadata?.tipo === 'conexao_of') {
    try {
      const sub = typeof session.subscription === 'string'
        ? await stripe.subscriptions.retrieve(session.subscription)
        : (session.subscription as Stripe.Subscription | null);
      if (sub) await gravarConexoesPagas(userId, sub);
    } catch (e) {
      console.error('[stripe/webhook] add-on conexão:', e instanceof Error ? e.message : e);
    }
    return;
  }

  // Créditos do Consultor: quem soma é a fatura paga (invoice.payment_succeeded).
  if (session.metadata?.tipo === 'consultor_creditos') return;

  // Espaço extra do Drive: idem, não mexe em plano. Falhou → 500 e o Stripe repete.
  if (userId && session.metadata?.tipo === 'espaco_drive') {
    await sincronizarEspacoDrive(userId, session.customer as string | null);
    return;
  }

  if (!userId || !plano) return;

  // Código de afiliado digitado no checkout. ANTES de gravar o plano (é quando
  // ainda dá pra saber se a pessoa já era vitalícia) e sem nunca falhar.
  await atribuirPeloCupomDaSessao(session, userId);

  // 1) ATIVA O PLANO JÁ a partir do metadata — NÃO depende de buscar a
  //    assinatura. Antes, se o subscriptions.retrieve falhasse, o plano nunca
  //    era setado e o cliente ficava "inativo" mesmo tendo pago (e re-pagava).
  //
  // ⚠️ CONVERTE O VITALÍCIO. Quem era vitalício e assina um plano recorrente
  // DELIBERADAMENTE (passou pelo checkout) está trocando o vitalício pela
  // assinatura — por decisão do cliente (ex.: quer Open Finance incluso em vez
  // de pagar R$6/conexão). Sem zerar `vitalicio` aqui, o `acessoOpenFinance`
  // continuaria dando franquia 0 (vitalício vence o plano) e a migração não
  // resolveria nada. Só acontece neste caminho (compra deliberada de plano
  // recorrente); a BLINDAGEM contra rebaixar vitalício por evento solto segue
  // intacta em updateUserFromSub/handleSubscriptionDeleted.
  await supabaseAdmin.from('users').update({
    plano,
    plano_intervalo:    intervalo ?? null,
    stripe_customer_id: (session.customer as string) ?? null,
    vitalicio:          false,
  }).eq('id', userId);

  // Quem tinha cancelado e voltou a assinar deixa de aparecer como cancelado.
  await supabaseAdmin.from('users').update({ assinatura_cancelada: false }).eq('id', userId);

  // 2) Enriquece com validade + id da assinatura (best-effort — se falhar, o
  //    plano já está ativo; o /api/stripe/sync completa depois).
  try {
    const sub = typeof session.subscription === 'string'
      ? await stripe.subscriptions.retrieve(session.subscription)
      : (session.subscription as Stripe.Subscription | null);
    if (sub) {
      const periodEnd = sub.items.data[0]?.current_period_end;
      await supabaseAdmin.from('users').update({
        plano_valido_ate:       periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
        stripe_subscription_id: sub.id,
      }).eq('id', userId);
    }
  } catch (e) {
    console.error('[stripe/webhook] enrich pós-ativação falhou (plano já ativo):', e instanceof Error ? e.message : e);
  }

  // CAPI: Purchase server-side (mais confiável que o pixel client-side)
  //
  // ⚠️ `amount_total` pode vir 0 (cupom de 100%) ou nulo. Antes isso virava
  // `value: 0`, e o Meta trata zero como VALOR AUSENTE — foi o que fez ele
  // acusar 20% dos Purchase como de baixa qualidade e parar de calcular ROAS.
  // O plano é ativado do mesmo jeito; o que não acontece é o evento de venda,
  // porque venda de R$ 0 não gera receita pra atribuir. A guarda em
  // `sendCAPIEvent` barra de qualquer forma — aqui é só pra não montar o
  // evento à toa e pra o log dizer o motivo.
  const amount = session.amount_total ? session.amount_total / 100 : 0;
  if (amount <= 0) {
    console.warn(`[stripe/webhook] Purchase não enviado: amount_total=${session.amount_total} `
      + `(cupom de 100%?). Plano ativado normalmente. session=${session.id}`);
  }
  const nomePlano = `Plano ${plano} ${intervalo}`;
  // content_id — sem ele o TikTok acusa "Crítica: ID do conteúdo ausente" em
  // 100% dos eventos (a Sora vende plano, não SKU de catálogo; um slug
  // estável do nome do plano funciona igual a um SKU pros dois pixels).
  const contentId = slugify(nomePlano);
  const userDataCAPI = {
    em: session.customer_details?.email || undefined,
    // Cookies do navegador do comprador, guardados no metadata lá no
    // checkout — é o que liga a venda ao clique do anúncio. Só o e-mail
    // deixava a qualidade da correspondência baixa.
    fbp: session.metadata?.fbp || undefined,
    fbc: session.metadata?.fbc || undefined,
    client_ip_address: session.metadata?.fb_ip || undefined,
    client_user_agent: session.metadata?.fb_ua || undefined,
    external_id: session.metadata?.supabase_user_id || undefined,
  };
  const customDataCAPI = {
    value: amount,
    currency: session.currency?.toUpperCase() || 'BRL',
    content_name: nomePlano,
    content_ids: [contentId],
  };
  sendCAPIEvent({
    event_name: 'Purchase',
    // ⚠️ event_id DETERMINÍSTICO. Sem ele o Meta não tem como desduplicar:
    // se a Stripe reenviar o webhook (ela reenvia em falha), a mesma venda
    // conta duas vezes e o ROAS sai inflado. `session.id` é único por compra
    // e igual em toda retentativa — mesma ideia do `mp_${paymentId}` que o
    // webhook do Mercado Pago já usa.
    event_id: `stripe_${session.id}`,
    event_source_url: `https://forsora.com/planos?success=1`,
    user_data: userDataCAPI,
    custom_data: customDataCAPI,
  }).catch(() => {}); // non-blocking

  // Subscribe: SÓ assinatura passa por aqui (o vitalício é Mercado Pago, e o
  // checkout em modo `payment` nem chega neste handler). É o evento pelo qual
  // a campanha de recorrência otimiza: otimizando por Purchase, a Meta achava
  // comprador de vitalício (7 das 16 compras das campanhas de recorrência,
  // 18/11–16/12/2026). O Purchase continua, pra não perder o histórico.
  // Valor = o que foi cobrado (no anual, o ano inteiro).
  sendCAPIEvent({
    event_name: 'Subscribe',
    event_id: `stripe_sub_${session.id}`,
    event_source_url: `https://forsora.com/planos?success=1`,
    user_data: userDataCAPI,
    custom_data: customDataCAPI,
  }).catch(() => {}); // non-blocking

  // Events API do TikTok: mesmo Purchase server-side, espelhando o CAPI acima
  // (sem ttclid/_ttp aqui — o webhook não tem acesso ao cookie do navegador;
  // o match fica só por e-mail, igual o CAPI do Meta nesse mesmo ponto).
  sendTikTokEvent({
    event: 'CompletePayment',
    event_source_url: `https://forsora.com/planos?success=1`,
    user_data: {
      email: session.customer_details?.email || undefined,
    },
    custom_data: {
      value: amount,
      currency: session.currency?.toUpperCase() || 'BRL',
      content_name: nomePlano,
      content_id: contentId,
      content_type: 'product',
    },
  }).catch(() => {}); // non-blocking
}

// Vitalício não pode ser rebaixado por evento de assinatura antiga. Tolerante:
// se a coluna não existir (pré-migration 060), retorna false (não bloqueia).
async function ehVitalicio(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('users').select('vitalicio').eq('id', userId).maybeSingle();
    if (error) return false;
    return !!data?.vitalicio;
  } catch { return false; }
}

// Motivo curto da recusa, no formato que o painel já entende.
//
// ⚠️ QUEM RECUSOU MUDA A ABORDAGEM, e o Stripe separa isso em dois campos:
//   · `outcome.type = 'blocked'` → foi o RADAR (antifraude do Stripe), não o
//     banco. Pedir "tenta outro cartão" não resolve — o cartão pode estar
//     perfeito. Medido: 50 das 108 falhas da conta são bloqueio do Radar, em
//     apenas 5 pessoas, e TRÊS delas acabaram pagando depois.
//   · `last_payment_error.decline_code` → aí sim foi o emissor (sem limite,
//     cartão vencido, exige autorização…).
// Guardamos o mais específico dos dois, prefixado, pra não confundir os dois
// mundos na hora de escrever a mensagem de recuperação.
function motivoDaFalha(obj: {
  last_payment_error?: { code?: string | null; decline_code?: string | null } | null;
  charges?: { data?: Array<{ outcome?: { type?: string; reason?: string | null } | null }> };
}): string | null {
  const out = obj.charges?.data?.[0]?.outcome;
  if (out?.type === 'blocked') return `stripe_blocked:${out.reason || 'radar'}`;
  const e = obj.last_payment_error;
  const cod = e?.decline_code || e?.code;
  return cod ? `stripe:${cod}` : null;
}

// Renovação recusada (ver o case 'invoice.payment_failed'). Só MARCA: o cron do
// backend (`processarCobrancasRecusadas`) manda o WhatsApp e limpa a marca.
// Avisa na 1ª recusa e de novo na 5ª — o Stripe tenta 9× em 14 dias (medido
// em 18/12/2026), e a 5ª cai perto do fim da 1ª semana. As outras tentativas
// não avisam: seriam 9 mensagens sobre o mesmo cartão.
const TENTATIVAS_QUE_AVISAM = new Set([1, 5]);

async function handleRenovacaoRecusada(inv: Stripe.Invoice) {
  if (!TENTATIVAS_QUE_AVISAM.has(inv.attempt_count)) return;
  const ref = inv.parent?.subscription_details?.subscription;
  const subId = typeof ref === 'string' ? ref : ref?.id;
  if (!subId) return;

  const sub = await stripe.subscriptions.retrieve(subId);
  // Só o PLANO. Conexão avulsa e espaço do Drive têm regra própria e não
  // tiram o acesso à Sora.
  if (ehAddonConexao(sub) || ehAssinaturaDoDrive(sub) || ehAssinaturaDeCreditos(sub)) return;

  let userId = sub.metadata?.supabase_user_id || null;
  if (!userId) {
    const { data } = await supabaseAdmin.from('users').select('id')
      .eq('stripe_customer_id', sub.customer as string).maybeSingle();
    userId = data?.id ?? null;
  }
  if (!userId || await ehVitalicio(userId)) return;

  const agora = new Date().toISOString();
  const patch = inv.attempt_count === 1
    ? { cobranca_pendente_em: agora, cobranca_avisos: 0 }   // recusa nova: conta do zero
    : { cobranca_pendente_em: agora };
  const { error } = await supabaseAdmin.from('users').update(patch).eq('id', userId);
  // Só loga: devolver 500 faria o Stripe reenviar o evento por dias, e sem a
  // migration 231 o erro seria o mesmo em todas as tentativas.
  if (error) console.error('[stripe/webhook] renovação recusada (migration 231?):', error.message);
}

// Plano em dia de novo (pagou com outro cartão, ou o Stripe conseguiu numa
// das tentativas): some o aviso pendente e a contagem volta a zero, pra uma
// recusa futura avisar de novo. Tolerante: sem a migration 231 não faz nada.
async function limparCobrancaRecusada(userId: string) {
  const { error } = await supabaseAdmin.from('users')
    .update({ cobranca_pendente_em: null, cobranca_avisos: 0 })
    .eq('id', userId)
    .or('cobranca_pendente_em.not.is.null,cobranca_avisos.gt.0');
  if (error) console.error('[stripe/webhook] limpar cobrança recusada (migration 231?):', error.message);
}

// Pagamento recusado → marca o usuário pra recuperação (cron do backend envia
// o WhatsApp). Só age em conta ainda `inativo` que nunca recebeu recuperação.
// Tolerante: se a migration 047 não rodou, só loga (não derruba o webhook).
async function handlePagamentoFalhou(customerId: string | null, motivo: string | null = null) {
  if (!customerId) return;
  try {
    const { data: user } = await supabaseAdmin
      .from('users')
      .select('id, plano, phone, recuperacao_enviada_em')
      .eq('stripe_customer_id', customerId)
      .maybeSingle();

    // Recupera só lead que ainda não pagou, tem WhatsApp e nunca foi recuperado.
    if (!user || user.plano !== 'inativo' || !user.phone || user.recuperacao_enviada_em) return;

    // ⚠️ RENOVAÇÃO RECUSADA TAMBÉM CHEGA AQUI, pelo `payment_intent.payment_failed`
    // (o PaymentIntent não diz de qual fatura veio). O assinante já está
    // `inativo` nessa hora, e a recuperação de lead o mandaria assinar DE NOVO
    // com a assinatura antiga ainda sendo cobrada. Tem assinatura pendente no
    // Stripe = é renovação, e quem cuida é `handleRenovacaoRecusada`.
    const subs = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 20 });
    if (subs.data.some((s) => s.status === 'past_due' || s.status === 'unpaid')) return;

    // ⚠️ O MOTIVO SÓ ERA GRAVADO NO FLUXO DO MERCADO PAGO. Aqui ficava só a
    // data, e o painel admin exibia "motivo não registrado (tentativa anterior
    // à migration 102)" — culpando uma migration que está rodada há tempos.
    // Medido: 6 das 7 recusas da base estavam sem motivo, e todas eram Stripe.
    const patch: Record<string, unknown> = { recuperacao_pendente_em: new Date().toISOString() };
    if (motivo) patch.recuperacao_motivo = motivo.slice(0, 120);

    const { error } = await supabaseAdmin.from('users').update(patch).eq('id', user.id);
    // `recuperacao_motivo` é da migration 102: sem ela, grava ao menos a data.
    if (error && motivo) {
      await supabaseAdmin.from('users')
        .update({ recuperacao_pendente_em: new Date().toISOString() }).eq('id', user.id);
    }
  } catch (e) {
    console.error('[stripe/webhook] recuperação (migration 047?):', e instanceof Error ? e.message : e);
  }
}

async function handleSubscriptionUpdated(sub: Stripe.Subscription) {
  // Créditos: nada a sincronizar (somam na fatura paga) e nunca mexem no plano.
  if (ehAssinaturaDeCreditos(sub)) return;
  // Tenta pelo metadata da subscription (mais confiável)
  const userId = sub.metadata?.supabase_user_id;
  if (userId) {
    if (ehAssinaturaDoDrive(sub)) { await sincronizarEspacoDrive(userId, sub.customer as string); return; }
    if (ehAddonConexao(sub)) { await gravarConexoesPagas(userId, sub); return; }
    await updateUserFromSub(userId, sub);
    return;
  }
  // Fallback: busca por stripe_customer_id
  const { data } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('stripe_customer_id', sub.customer as string)
    .single();
  if (!data) return;
  if (ehAssinaturaDoDrive(sub)) { await sincronizarEspacoDrive(data.id, sub.customer as string); return; }
  if (ehAddonConexao(sub)) { await gravarConexoesPagas(data.id, sub); return; }
  await updateUserFromSub(data.id, sub);
}

async function handleSubscriptionDeleted(sub: Stripe.Subscription) {
  // Créditos: os já comprados ficam; o plano não é tocado.
  if (ehAssinaturaDeCreditos(sub)) return;
  // Resolve o usuário (metadata da sub ou customer).
  let targetId = sub.metadata?.supabase_user_id || null;
  if (!targetId) {
    const { data } = await supabaseAdmin
      .from('users').select('id').eq('stripe_customer_id', sub.customer as string).single();
    targetId = data?.id ?? null;
  }
  if (!targetId) return;

  // Add-on cancelado: NÃO toca no plano — cancelar a conexão de R$6 não pode
  // rebaixar quem paga Premium. E ⚠️ NÃO zera cegamente: o ANUAL pré-pago mantém
  // o que já foi pago até o fim do período (bug davidson/gilberto). Mensal zera.
  if (ehAddonConexao(sub)) { await encerrarConexaoCancelada(targetId, sub); return; }
  if (ehAssinaturaDoDrive(sub)) { await sincronizarEspacoDrive(targetId, sub.customer as string); return; }

  // BLINDAGEM: vitalício nunca é rebaixado — só desvincula a assinatura antiga.
  if (await ehVitalicio(targetId)) {
    await supabaseAdmin.from('users').update({ stripe_subscription_id: null }).eq('id', targetId);
    return;
  }

  // ⚠️ O FIM DE UMA ASSINATURA NÃO É O FIM DO PLANO: a pessoa pode ter outra.
  if (await outraAssinaturaSustenta(targetId, sub)) return;

  const { error } = await supabaseAdmin.from('users').update({
    plano: 'inativo' as const,
    stripe_subscription_id: null,
    plano_valido_ate: null,
  }).eq('id', targetId);
  if (error) throw new Error(`users: ${error.message}`);

  // Sem plano o Drive não abre: o espaço extra não pode seguir cobrando.
  await encerrarDriveSemPlano(sub.customer as string);
}

async function updateUserFromSub(userId: string, sub: Stripe.Subscription) {
  // BLINDAGEM: vitalício mantém o plano dele; só registra o id da assinatura.
  if (await ehVitalicio(userId)) {
    await supabaseAdmin.from('users').update({ stripe_subscription_id: sub.id }).eq('id', userId);
    return;
  }

  if (await outraAssinaturaSustenta(userId, sub)) return;

  // Nada em dia em lugar nenhum: pagamento pendente ou recusado.
  const item = sub.items.data[0];
  const { error } = await supabaseAdmin.from('users').update({
    plano:                  'inativo',
    plano_intervalo:        item?.price.id ? priceIdToIntervalo(item.price.id) : null,
    plano_valido_ate:       item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
    stripe_subscription_id: sub.id,
  }).eq('id', userId);
  if (error) throw new Error(`users: ${error.message}`);
  await marcarCancelada(userId, estaCancelando(sub));
}

/**
 * Cancelou, mas ainda tem acesso até o fim do período pago → sai do MRR. Update
 * SEPARADO e tolerante: não pode derrubar a ativação do plano. Reativou, volta
 * a `false` no evento seguinte.
 */
async function marcarCancelada(userId: string, cancelada: boolean) {
  const { error } = await supabaseAdmin.from('users').update({ assinatura_cancelada: cancelada }).eq('id', userId);
  if (error) console.error('[stripe/webhook] assinatura_cancelada:', error.message);
}

/**
 * Grava o plano que a pessoa TEM AGORA, olhando todas as assinaturas dela, e
 * devolve se alguma sustenta o plano.
 *
 * ⚠️ O EVENTO FALA DE UMA ASSINATURA, NÃO DA PESSOA. Quem troca de plano
 * assinando de novo fica com duas: o fim da antiga (ou um cartão recusado nela,
 * ou o próprio clique em cancelar) gravava o plano DELA por cima da que está em
 * dia. Caso real (set/2026): comprou dois anuais no mesmo dia, um foi
 * devolvido, e a conta ficou `inativo` com o outro pago até 2027.
 *
 * Falha ao ler o Stripe ou o banco SOBE: o webhook responde 500 e o Stripe
 * repete. Melhor atrasar do que rebaixar quem pagou.
 */
async function outraAssinaturaSustenta(userId: string, doEvento: Stripe.Subscription): Promise<boolean> {
  const { data: u, error } = await supabaseAdmin
    .from('users').select('stripe_customer_id, plano_fonte').eq('id', userId).maybeSingle();
  if (error) throw new Error(`users: ${error.message}`);
  if (!u) return false;

  const clientes = [...new Set([doEvento.customer as string, u.stripe_customer_id as string | null].filter(Boolean) as string[])];
  const subs = (await Promise.all(clientes.map((c) => assinaturasDoCliente(c, doEvento.id)))).flat();
  // O estado do Stripe AGORA vale mais que o do evento, que pode chegar atrasado.
  if (!subs.some((s) => s.id === doEvento.id)) subs.push(resumoDaAssinatura(doEvento));

  // A devolvida só vale se for a própria do evento (como sempre foi): ela não
  // entra no lugar de outra que acabou.
  const manda = assinaturaDoPlano(subs.filter((s) => !s.devolvida || s.id === doEvento.id));
  if (manda?.plano) {
    const item = manda.sub.items.data[0];
    const { error: e } = await supabaseAdmin.from('users').update({
      plano:                  manda.plano,
      plano_intervalo:        (item?.price.id ? priceIdToIntervalo(item.price.id) : null) || manda.sub.metadata?.intervalo || null,
      plano_valido_ate:       item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
      stripe_subscription_id: manda.id,
    }).eq('id', userId);
    if (e) throw new Error(`users: ${e.message}`);
    await marcarCancelada(userId, planoCancelado(subs));
    await limparCobrancaRecusada(userId);
    return true;
  }
  if (manda) console.error(`[stripe/webhook] assinatura ${manda.id} com preço que não é de plano nenhum`);

  // Assinou pela loja depois que o cartão do site falhou: o plano vem de lá.
  const loja = u.plano_fonte === 'play' || u.plano_fonte === 'apple' ? await planoDaLoja(userId, u.plano_fonte) : null;
  if (!loja) return false;
  const { error: e } = await supabaseAdmin.from('users').update({
    plano: loja.plano, plano_intervalo: loja.intervalo, plano_valido_ate: loja.validoAte, stripe_subscription_id: null,
  }).eq('id', userId);
  if (e) throw new Error(`users: ${e.message}`);
  return true;
}

async function planoDaLoja(userId: string, fonte: 'play' | 'apple') {
  const { data, error } = await supabaseAdmin
    .from(fonte === 'play' ? 'play_assinaturas' : 'apple_assinaturas')
    .select('plano, intervalo, estado, expira_em').eq('user_id', userId);
  if (error) throw new Error(`${fonte}_assinaturas: ${error.message}`);
  return fonte === 'play' ? planoDasAssinaturas(data || [], Date.now()) : planoDasAssinaturasApple(data || [], Date.now());
}
