import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { checkAdmin } from '@/lib/admin-server';
import { situacaoDaAssinatura } from '@/lib/mrr';
import { linhasDasLojas, subsVivasRecentes } from '@/lib/mrr-stripe';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const gate = await checkAdmin();
  if ('error' in gate) return gate.error;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').replace(/[,()*%]/g, '').trim(); // sanitiza p/ o .or
  const filter = searchParams.get('filter') || 'todos';

  // `recuperacao_pendente_em` + `vitalicio_intent` estavam de fora: a marcação de
  // pagamento recusado existia no banco desde a 047, mas nunca chegava na tela —
  // não dava pra ver (nem filtrar) quem tentou comprar e falhou.
  const BASE = 'id,name,email,phone,grupo_ativo,plano,plano_intervalo,plano_valido_ate,vitalicio,vitalicio_em,stripe_customer_id,onboarding_completed,welcomed_at,created_at,recuperacao_signup_em,recuperacao_enviada_em,recuperacao_pendente_em,vitalicio_intent';
  // Colunas da migration 074 (exclusão do MRR) — só somam se já existirem.
  const COM_MRR = `${BASE},mrr_excluir,assinatura_cancelada,plano_fonte,stripe_subscription_id`;
  // Motivo da recusa é a migration 102 — pedido só quando ela já rodou.
  const COM_MOTIVO = `${COM_MRR},recuperacao_motivo`;
  // Conexão de banco avulsa (Open Finance): quantas ele paga e em que intervalo.
  const COM_OF = `${COM_MOTIVO},of_conexoes_pagas,of_assinatura_intervalo`;
  // Dispositivo (migration 161) — Android × Apple. Última camada da
  // degradação — se não existir, o resto continua igual a antes.
  const COM_PLATAFORMA = `${COM_OF},plataforma`;

  // `temMrr` = as colunas da 074 (mrr_excluir/assinatura_cancelada) existem.
  // O filtro "recorrentes" depende delas; sem a migration, cai numa versão
  // aproximada (só plano + não-vitalício).
  const build = (cols: string, temMrr: boolean) => {
    let query = supabaseAdmin.from('users').select(cols)
      .order('created_at', { ascending: false }).limit(300);
    if (filter === 'ativos')        query = query.neq('plano', 'inativo');
    else if (filter === 'inativos') query = query.eq('plano', 'inativo');
    else if (filter === 'pagou_inativo') query = query.eq('plano', 'inativo').not('stripe_customer_id', 'is', null);
    // Novos: cancelou (teve assinatura) x não concluiu (nunca assinou) x recuperados.
    else if (filter === 'cancelados')    query = query.eq('plano', 'inativo').not('plano_intervalo', 'is', null);
    else if (filter === 'nao_concluido') query = query.eq('plano', 'inativo').is('plano_intervalo', null);
    else if (filter === 'recuperados')   query = query.neq('plano', 'inativo')
      .or('recuperacao_signup_em.not.is.null,recuperacao_enviada_em.not.is.null');
    // Venda do vitalício que não fechou. Duas fontes, porque a marcação de
    // recusa (`recuperacao_pendente_em`) só passou a ser confiável agora:
    //   · recuperacao_pendente_em → o gateway recusou (temos o motivo);
    //   · vitalicio_intent        → chegou a montar o pagamento e não concluiu
    //     (recusa antiga não registrada, Pix não pago ou desistência).
    // Quem já virou vitalício sai: comprou depois, venda recuperada.
    else if (filter === 'pagamento_falhou') {
      query = query.not('vitalicio', 'is', true)
        .or('recuperacao_pendente_em.not.is.null,vitalicio_intent.not.is.null');
    }
    // Vitalícios: pagamento único (não recorrem).
    else if (filter === 'vitalicios')    query = query.eq('vitalicio', true);
    // Open Finance: contratou conexão de banco avulsa (R$ 6/mês por banco).
    // Não é o mesmo que "usa Open Finance" — o Básico/Premium tem franquia e
    // não aparece aqui. Este filtro é a RECEITA extra.
    else if (filter === 'open_finance') query = query.gt('of_conexoes_pagas', 0);
    // Dispositivo: Android (app OU navegador) × Apple (PWA OU navegador).
    else if (filter === 'android') query = query.in('plataforma', ['android_app', 'android_web']);
    else if (filter === 'ios')     query = query.in('plataforma', ['ios_pwa', 'ios_web']);
    // 'of_conectado': filtra pelos DONOS de conexão (lidos antes, abaixo) —
    // ⚠️ antes era aplicado DEPOIS do limite de 300, e com 362 usuários cinco
    // clientes conectados sumiam da lista (medido em 10/11/2026).
    else if (filter === 'of_conectado') query = query.in('id', donosOf.length ? donosOf : ['00000000-0000-0000-0000-000000000000']);
    // Anuais: assinatura anual ATIVA (pré-paga, fora do MRR mensal).
    else if (filter === 'anuais')        query = query.eq('plano_intervalo', 'anual').neq('plano', 'inativo');
    // Recorrentes: pagante ATIVO que não é vitalício e não cancelou — quem
    // sustenta o MRR. `not(..., is, true)` casa false E null.
    else if (filter === 'recorrentes') {
      query = query.in('plano', ['basico', 'premium', 'platinum']).not('vitalicio', 'is', true);
      if (temMrr) query = query.not('assinatura_cancelada', 'is', true).not('mrr_excluir', 'is', true);
    }
    if (q) query = query.or(`name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
    return query;
  };

  // Donos de conexão: só lidos quando o filtro precisa (é uma consulta a mais).
  let donosOf: string[] = [];
  if (filter === 'of_conectado') {
    const { data: cx } = await supabaseAdmin.from('of_conexoes').select('user_id');
    donosOf = [...new Set((cx || []).map((c) => c.user_id).filter(Boolean))] as string[];
  }

  const lendoAssinaturas = Promise.all([subsVivasRecentes(), linhasDasLojas(Date.now())]);

  // Degrada por migration: plataforma (161) → OF → 102 (motivo) → 074 (MRR) → base.
  let { data, error } = await build(COM_PLATAFORMA, true);
  if (error) ({ data, error } = await build(COM_OF, true));
  if (error) ({ data, error } = await build(COM_MOTIVO, true));
  if (error) ({ data, error } = await build(COM_MRR, true));
  if (error) ({ data, error } = await build(BASE, false));
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });

  // ── RENOVA OU CANCELOU? Pela loja, com a MESMA regra do cartão do MRR ──
  // A marca do banco só é acertada quando chega um aviso novo do Stripe; sem
  // isto a lista mostrava "Recorrente" em quem já tinha cancelado.
  {
    const [subs, lojas] = await lendoAssinaturas;
    data = ((data || []) as any[]).map((u) => {
      const a = u.vitalicio ? null : situacaoDaAssinatura(u, subs, lojas.play, lojas.apple);
      return a ? { ...u, assinatura_cancelada: !a.renova, assinatura_loja: a.origem } : u;
    }) as any;
    if (filter === 'recorrentes') data = ((data || []) as any[]).filter((u) => !u.assinatura_cancelada) as any;
  }

  // ── BANCOS CONECTADOS, por usuário ──────────────────────────────────────
  //
  // ⚠️ CONECTAR ≠ PAGAR. Quem tem assinatura recorrente conecta pela FRANQUIA
  // do plano (Básico 1, Premium 3) e não aparece em `of_conexoes_pagas` —
  // então, olhando só a receita, metade de quem usa Open Finance ficava
  // invisível no admin (medido: 9 dos 17 grupos conectados são de franquia).
  //
  // ⚠️ O casamento é pelo DONO (`user_id`), não mais por `grupo_ativo`. Por
  // grupo, quem trocou de grupo ativo aparecia sem banco (4 clientes) e o
  // membro convidado aparecia com os bancos do dono (2) — e a franquia, que é
  // o que importa pra custo, é da PESSOA (CLAUDE.md, "conexão de outro membro
  // não conta"). Mesma unidade da aba Open Finance e do resumo do topo.
  let lista = (data || []) as any[];
  try {
    const ids = lista.map((u) => u.id).filter(Boolean);
    if (ids.length) {
      const { data: conexoes } = await supabaseAdmin
        .from('of_conexoes').select('user_id, status, instituicao').in('user_id', ids);
      const porUser: Record<string, { total: number; ok: number; bancos: string[] }> = {};
      for (const c of conexoes || []) {
        const g = String(c.user_id);
        porUser[g] ||= { total: 0, ok: 0, bancos: [] };
        porUser[g].total++;
        if (c.status === 'updated') porUser[g].ok++;
        if (c.instituicao) porUser[g].bancos.push(String(c.instituicao));
      }
      lista = lista.map((u) => {
        const c = porUser[String(u.id)] || null;
        return {
          ...u,
          of_conectadas: c?.total || 0,
          // Fora de 'updated' = o banco parou de atualizar e o cliente precisa
          // reconectar. Ele sente como "a Sora travou" e não sabe o motivo.
          of_conectadas_ok: c?.ok || 0,
          of_bancos: c?.bancos || [],
        };
      });
    }
  } catch { /* tabela of_conexoes pode não existir — a lista segue sem o dado */ }


  return NextResponse.json({ users: lista });
}
