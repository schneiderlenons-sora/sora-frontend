import { apagarArquivosDaConta } from '@/lib/apagar-arquivos-conta';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { stripe, priceIdToPlano } from '@/lib/stripe';
import { assinaturaDoPlano, assinaturaDefineOPlano } from '@/lib/assinatura-vitalicio';
import { assinaturasDoCliente } from '@/lib/assinatura-vitalicio-stripe';
import { checkAdmin } from '@/lib/admin-server';
import { cancelarAssinatura, playConfigurado, ErroPlay } from '@/lib/google-play';

export const dynamic = 'force-dynamic';

// Tabelas do Grow escopadas por user_id (FKs sem cascade) — limpar antes de apagar o usuário.
const TABELAS_GROW = [
  'registros_habito', 'habitos', 'tarefas', 'projetos', 'compromissos',
  'itens_lista_compras', 'despensa_itens', 'receitas', 'manutencoes',
  'viagens', 'bucket_list', 'midia', 'leituras', 'grupo_membros',
];

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const gate = await checkAdmin();
  if ('error' in gate) return gate.error;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const action = body.action as string;

  // ── Trocar/ativar plano ──────────────────────────────────────────
  if (action === 'set_plano') {
    const plano = body.plano as string;
    // ⚠️ Lista à mão, e não `PLANOS` de lib/plans — o Record de lá é tipado
    // por `Plano`, e aqui chega uma string crua do corpo do request. Plano
    // novo TEM de ser adicionado aqui também, senão o admin não consegue
    // atribuí-lo e o 400 não diz por quê.
    if (!['basico', 'premium', 'platinum', 'kit', 'gratis', 'inativo'].includes(plano)) {
      return NextResponse.json({ erro: 'Plano inválido' }, { status: 400 });
    }
    const dias = Number(body.dias) > 0 ? Number(body.dias) : 30;
    // ⚠️ `gratis` ENTRA NO RAMO SEM VALIDADE, junto do `inativo`.
    //
    // O modo manual não vence — e `plano_valido_ate` preenchido nele seria
    // uma bomba-relógio: `exigirPlano` expira QUALQUER plano != inativo com
    // data vencida, então o usuário grátis viraria `inativo` sozinho e
    // apareceria no paywall sem nunca ter cancelado nada.
    const semValidade = plano === "inativo" || plano === "gratis";
    const patch: Record<string, unknown> = semValidade
      ? { plano, plano_valido_ate: null }
      : { plano, plano_valido_ate: new Date(Date.now() + dias * 864e5).toISOString() };
    const { error } = await supabaseAdmin.from('users').update(patch).eq('id', id);
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── Cancelar o VITALÍCIO (reembolso) e deixar no grátis ──────────
  //
  // Antes disso a única saída pra um vitalício reembolsado era APAGAR a conta:
  // o `PlanoEditor` troca `users.plano`, mas a flag `vitalicio` continuava de
  // pé — e ela não é enfeite, é lida em três lugares que passariam a mentir:
  //
  //   1. `lib/ofertas-plano.ts` → `if (p.vitalicio) return NADA`. A pessoa
  //      ficaria no grátis SEM NENHUMA oferta na tela, sem como voltar a
  //      comprar. É o pior dos efeitos: parece bloqueio, não cancelamento.
  //   2. `/admin` → badge "Vitalício", filtro de vitalícios e a contagem.
  //   3. `overview` → receita vitalícia, que somaria um dinheiro devolvido.
  //
  // ⚠️ `vitalicio_valor` SAI JUNTO. A ação existe pro caso de reembolso: o
  // valor voltou pro cliente, então mantê-lo inflaria a receita do painel com
  // venda que deixou de existir.
  // ⚠️ NÃO mexe em assinatura do Stripe — vitalício é pagamento único (Mercado
  // Pago). Quem tiver assinatura recorrente se resolve em `stripe_sync`.
  if (action === 'cancelar_vitalicio') {
    const limpeza = {
      plano: 'gratis',
      vitalicio: false,
      vitalicio_em: null,
      vitalicio_valor: null,
      plano_intervalo: null,
      plano_valido_ate: null,
    };
    const { error } = await supabaseAdmin.from('users').update(limpeza).eq('id', id);
    if (error) {
      // Fallback: `vitalicio_valor` vem da migration 065 e pode não existir.
      // Sem ele o cancelamento ainda vale — mesmo desenho do `ativarVitalicio`.
      const { vitalicio_valor: _ignorado, ...minimo } = limpeza;
      const { error: e2 } = await supabaseAdmin.from('users').update(minimo).eq('id', id);
      // ⚠️ O erro é LIDO e devolvido. Responder 200 aqui deixaria o painel
      // dizendo "feito" com o cliente ainda vitalício no banco — a família de
      // bug das migrations 121/147.
      if (e2) return NextResponse.json({ erro: e2.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, plano: 'gratis' });
  }

  // ── Excluir/incluir no MRR (cortesia, acesso grátis, conta do dono) ──
  if (action === 'set_mrr_excluir') {
    const excluir = !!body.excluir;
    const { error } = await supabaseAdmin.from('users').update({ mrr_excluir: excluir }).eq('id', id);
    if (error) return NextResponse.json({ erro: 'Rode a migration 074 (mrr_excluir).' }, { status: 500 });
    return NextResponse.json({ ok: true, mrr_excluir: excluir });
  }

  // ── Liberar o número (desvincula o WhatsApp) ─────────────────────
  if (action === 'liberar_numero') {
    const { error } = await supabaseAdmin.from('users').update({ phone: null, welcomed_at: null }).eq('id', id);
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── Definir um número manualmente ────────────────────────────────
  if (action === 'set_phone') {
    const phone = String(body.phone || '').replace(/\D/g, '');
    if (phone.length < 12) return NextResponse.json({ erro: 'Número inválido (E.164 sem +, ex.: 5532999167475).' }, { status: 400 });
    const { error } = await supabaseAdmin.from('users').update({ phone }).eq('id', id).select('id');
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        return NextResponse.json({ erro: 'Esse número já está em outra conta.' }, { status: 409 });
      }
      return NextResponse.json({ erro: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  // ── Reenviar boas-vindas na próxima carga (reseta welcomed_at) ────
  if (action === 'reset_welcome') {
    await supabaseAdmin.from('users').update({ welcomed_at: null }).eq('id', id);
    return NextResponse.json({ ok: true });
  }

  // ── Sincronizar plano direto do Stripe ───────────────────────────
  if (action === 'stripe_sync') {
    const { data: u } = await supabaseAdmin.from('users').select('stripe_customer_id, vitalicio, vitalicio_em').eq('id', id).maybeSingle();
    if (!u?.stripe_customer_id) return NextResponse.json({ ok: true, plano: null, motivo: 'sem_customer' });
    // Só assinatura de PLANO (a da conexão de Open Finance não define plano).
    const resumida = assinaturaDoPlano(await assinaturasDoCliente(u.stripe_customer_id as string));
    const sub = resumida?.sub;
    // ⚠️ VITALÍCIO NÃO DEPENDE DE ASSINATURA. Sem esta guarda, "Sincronizar"
    // num vitalício sem assinatura o deixava `inativo`, e com uma assinatura
    // de ANTES do vitalício regravava o plano com a validade dela (que vence e
    // deixa a conta inativa). Mesma regra do /api/stripe/sync.
    if (u.vitalicio && (!resumida || !assinaturaDefineOPlano(u, resumida))) {
      return NextResponse.json({ ok: true, plano: null, motivo: 'vitalicio' });
    }
    if (!sub) {
      await supabaseAdmin.from('users').update({ plano: 'inativo' }).eq('id', id);
      return NextResponse.json({ ok: true, plano: 'inativo', motivo: 'sem_assinatura_ativa' });
    }
    const priceId = sub.items.data[0]?.price.id;
    const plano = (priceId ? priceIdToPlano(priceId) : null) || (sub.metadata?.plano as string | undefined) || null;
    const periodEnd = (sub.items.data[0] as { current_period_end?: number })?.current_period_end;
    if (plano) {
      await supabaseAdmin.from('users').update({
        plano,
        plano_valido_ate: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
        stripe_subscription_id: sub.id,
        // Assinatura feita depois do vitalício = a troca deliberada (igual ao webhook).
        ...(u.vitalicio ? { vitalicio: false } : {}),
      }).eq('id', id);
    }
    return NextResponse.json({ ok: true, plano });
  }

  return NextResponse.json({ erro: 'Ação inválida' }, { status: 400 });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const gate = await checkAdmin();
  if ('error' in gate) return gate.error;
  const { id } = await ctx.params;

  if (id === gate.user.id) {
    return NextResponse.json({ erro: 'Você não pode apagar a própria conta admin.' }, { status: 400 });
  }

  // ── ANTES DE APAGAR: parar tudo que COBRA ───────────────────────────────
  //
  // ⚠️ Era isto que faltava pra a página pública /excluir-conta não prometer o
  // que o processo não cumpre. Apagar só as linhas deixava duas cobranças vivas:
  //   · a conexão de banco — `of_conexoes` sai em CASCATA com o usuário, sem
  //     avisar a Polp, que segue cobrando o consentimento todo mês;
  //   · a assinatura no Stripe — a do plano e a da conexão avulsa, que é OUTRA.
  // Qualquer falha aqui ABORTA a exclusão: conta apagada com cobrança viva é
  // pior que conta não apagada (essa dá pra tentar de novo).
  const base = process.env.NEXT_PUBLIC_API_URL;
  const secret = process.env.ADMIN_SECRET;
  if (!base || !secret) {
    return NextResponse.json({ erro: 'Falta NEXT_PUBLIC_API_URL ou ADMIN_SECRET na Vercel — sem eles não dá pra desligar os bancos antes de apagar.' }, { status: 503 });
  }
  try {
    const r = await fetch(`${base}/api/admin/revogar-conexoes-usuario`, {
      method: 'POST',
      headers: { 'x-admin-secret': secret, 'content-type': 'application/json' },
      body: JSON.stringify({ user_id: id }),
      cache: 'no-store',
    });
    const body = await r.json().catch(() => null) as { falhas?: { instituicao: string | null }[]; erro?: string } | null;
    if (!r.ok || !body) {
      return NextResponse.json({ erro: `Não consegui desligar os bancos (${body?.erro || r.status}). Nada foi apagado — tente de novo.` }, { status: 502 });
    }
    if (body.falhas?.length) {
      const bancos = body.falhas.map(f => f.instituicao || 'banco').join(', ');
      return NextResponse.json({ erro: `A Polp não confirmou a revogação de: ${bancos}. Nada foi apagado — tente de novo em alguns minutos.` }, { status: 502 });
    }
  } catch (e: unknown) {
    // Quase sempre o Render em cold start. Tentar de novo resolve.
    return NextResponse.json({ erro: `Backend não respondeu (${e instanceof Error ? e.message : 'erro'}). Nada foi apagado — tente de novo.` }, { status: 502 });
  }

  const { data: u } = await supabaseAdmin.from('users').select('stripe_customer_id').eq('id', id).maybeSingle();
  if (u?.stripe_customer_id) {
    try {
      const subs = await stripe.subscriptions.list({ customer: u.stripe_customer_id, status: 'all', limit: 100 });
      for (const s of subs.data) {
        if (s.status === 'canceled' || s.status === 'incomplete_expired') continue;
        await stripe.subscriptions.cancel(s.id);
      }
    } catch (e: unknown) {
      return NextResponse.json({ erro: `Não consegui cancelar a assinatura no Stripe (${e instanceof Error ? e.message : 'erro'}). Os bancos já foram desligados; a conta NÃO foi apagada — tente de novo.` }, { status: 502 });
    }
  }

  // ⚠️ E a assinatura da GOOGLE PLAY (compra no app). Ela não passa pelo Stripe,
  // e apagar só a linha deixaria o Google cobrando todo mês de alguém sem conta.
  // Tolerante à migration 187 ausente (sem tabela, não há assinatura Play).
  {
    const { data: play, error: ePlay } = await supabaseAdmin
      .from('play_assinaturas').select('purchase_token, product_id, estado').eq('user_id', id);
    const vivas = ePlay ? [] : (play || []).filter((p) =>
      p.product_id && !['SUBSCRIPTION_STATE_EXPIRED', 'SUBSCRIPTION_STATE_CANCELED', 'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED'].includes(p.estado));
    if (vivas.length && !playConfigurado()) {
      return NextResponse.json({ erro: 'A conta tem assinatura pela Google Play e GOOGLE_PLAY_SERVICE_ACCOUNT não está na Vercel. Nada foi apagado.' }, { status: 503 });
    }
    for (const p of vivas) {
      try {
        await cancelarAssinatura(p.product_id, p.purchase_token);
      } catch (e: unknown) {
        if (e instanceof ErroPlay && e.definitivo) continue;   // já não existe no Google
        return NextResponse.json({ erro: `Não consegui cancelar a assinatura da Google Play (${e instanceof Error ? e.message : 'erro'}). A conta NÃO foi apagada — tente de novo.` }, { status: 502 });
      }
    }
  }

  // Os arquivos não saem em cascata com o banco. Falhou: a conta fica, pra repetir.
  try {
    await apagarArquivosDaConta(supabaseAdmin, id);
  } catch (e: unknown) {
    return NextResponse.json({ erro: `Não consegui apagar os arquivos do cliente (${e instanceof Error ? e.message : 'erro'}). Bancos e assinaturas já foram desligados; a conta NÃO foi apagada. Tente de novo.` }, { status: 502 });
  }
  try { await supabaseAdmin.from('compromisso_anexos').delete().eq('user_id', id); } catch { /* noop */ }
  try { await supabaseAdmin.from('tarefa_anexos').delete().eq('user_id', id); } catch { /* noop */ }

  for (const t of TABELAS_GROW) {
    try { await supabaseAdmin.from(t).delete().eq('user_id', id); } catch { /* tabela pode não ter user_id */ }
  }
  try { await supabaseAdmin.from('grupos').delete().eq('dono_id', id); } catch { /* noop */ }
  try { await supabaseAdmin.from('bug_reports').update({ user_id: null }).eq('user_id', id); } catch { /* noop */ }

  const { error } = await supabaseAdmin.from('users').delete().eq('id', id);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });

  try { await supabaseAdmin.auth.admin.deleteUser(id); } catch { /* já pode ter ido */ }

  return NextResponse.json({ ok: true });
}
