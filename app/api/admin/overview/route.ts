import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { checkAdmin } from '@/lib/admin-server';
import { adminEmails } from '@/lib/admin';
import { PACOTES_DRIVE } from '@/lib/espaco-drive';
import { calcularMrr, calcularConexoes, type UsuarioMrr } from '@/lib/mrr';
import { subsVivas, linhasDasLojas } from '@/lib/mrr-stripe';

export const dynamic = 'force-dynamic';

async function contar(build: (q: any) => any): Promise<number> {
  const { count } = await build(
    supabaseAdmin.from('users').select('*', { count: 'exact', head: true }),
  );
  return count || 0;
}

export async function GET() {
  const gate = await checkAdmin();
  if ('error' in gate) return gate.error;

  // Stripe, Play e Apple, em paralelo com o resto da página.
  const lendoMrr = Promise.all([
    subsVivas(),
    linhasDasLojas(Date.now()),
    supabaseAdmin.from('users')
      .select('id, email, plano, plano_intervalo, plano_fonte, vitalicio, mrr_excluir, assinatura_cancelada, stripe_customer_id, stripe_subscription_id, of_conexoes_pagas, of_assinatura_id, of_assinatura_intervalo, of_assinatura_fim')
      .or('plano.in.(basico,premium,platinum),of_conexoes_pagas.gt.0'),
  ]);

  const d7  = new Date(Date.now() - 7  * 864e5).toISOString();
  const d30 = new Date(Date.now() - 30 * 864e5).toISOString();

  const [total, inativo, basico, premium, platinum, kit, novos7, novos30, pagouInativo] = await Promise.all([
    contar((q) => q),
    contar((q) => q.eq('plano', 'inativo')),
    contar((q) => q.eq('plano', 'basico')),
    contar((q) => q.eq('plano', 'premium')),
    contar((q) => q.eq('plano', 'platinum')),
    contar((q) => q.eq('plano', 'kit')),
    contar((q) => q.gte('created_at', d7)),
    contar((q) => q.gte('created_at', d30)),
    contar((q) => q.eq('plano', 'inativo').not('stripe_customer_id', 'is', null)),
  ]);

  // ── Vitalícios (pagamento único) — NÃO entram no MRR (não recorrem).
  // Tolerante à migration 060 (coluna vitalicio) e 065 (vitalicio_valor):
  // sem vitalicio_valor, cai no preço do tier (kit R$47 / premium R$97).
  const VITAL_PRECO: Record<string, number> = { kit: 47, premium: 97 };
  let vitalicios = 0, premiumVitalicio = 0, kitVitalicio = 0, receitaVitalicio = 0;
  {
    let rows: any[] = [];
    const rv = await supabaseAdmin.from('users').select('plano, vitalicio_valor').eq('vitalicio', true);
    if (rv.error) {
      const rp = await supabaseAdmin.from('users').select('plano').eq('vitalicio', true); // 065 pendente
      rows = rp.data || [];
    } else {
      rows = rv.data || [];
    }
    for (const r of rows) {
      vitalicios++;
      if (r.plano === 'premium') premiumVitalicio++;
      if (r.plano === 'kit') kitVitalicio++;
      const v = r.vitalicio_valor;
      receitaVitalicio += typeof v === 'number' ? v : (VITAL_PRECO[r.plano] ?? 97);
    }
  }

  // Bugs abertos = problemas + dúvidas (as duas na aba Bugs; tolerante a pré-053).
  let bugsAbertos = 0;
  try {
    const abertos = () => supabaseAdmin.from('bug_reports').select('*', { count: 'exact', head: true }).neq('status', 'resolvido');
    let { count, error } = await abertos().in('tipo', ['problema', 'duvida']);
    if (error) ({ count } = await abertos());
    bugsAbertos = count || 0;
  } catch { /* tabela pode não existir ainda */ }

  // Melhorias abertas (sugestões não resolvidas).
  let melhoriasAbertas = 0;
  try {
    const { count } = await supabaseAdmin
      .from('bug_reports').select('*', { count: 'exact', head: true })
      .eq('tipo', 'melhoria').neq('status', 'resolvido');
    melhoriasAbertas = count || 0;
  } catch { /* coluna tipo pode não existir ainda */ }

  // Inativos separados: quem CANCELOU (teve assinatura → plano_intervalo setado
  // num checkout concluído) vs quem NÃO CONCLUIU o pagamento (nunca assinou).
  const [cancelados, naoConcluido] = await Promise.all([
    contar((q) => q.eq('plano', 'inativo').not('plano_intervalo', 'is', null)),
    contar((q) => q.eq('plano', 'inativo').is('plano_intervalo', null)),
  ]);

  // Recuperados = paga HOJE e em algum momento passou por recuperação (abandono
  // de cadastro OU pagamento que falhou).
  let recuperados = 0;
  try {
    recuperados = await contar((q) => q.neq('plano', 'inativo')
      .or('recuperacao_signup_em.not.is.null,recuperacao_enviada_em.not.is.null'));
  } catch { recuperados = 0; }

  // Recuperação de cadastros sem pagamento (abandono no paywall).
  // semPagamento = pool elegível; recEnviadas = já cutucados; recRecuperados =
  // cutucados que viraram pagantes (proxy de conversão da recuperação).
  let semPagamento = 0, recEnviadas = 0, recEnviadas2 = 0, recRecuperados = 0;
  try {
    semPagamento  = await contar((q) => q.eq('plano', 'inativo').is('plano_intervalo', null).not('phone', 'is', null));
    recEnviadas   = await contar((q) => q.not('recuperacao_signup_em', 'is', null));
    recRecuperados = await contar((q) => q.not('recuperacao_signup_em', 'is', null).neq('plano', 'inativo'));
  } catch { /* coluna recuperacao_signup_em pode não existir ainda */ }
  try {
    recEnviadas2 = await contar((q) => q.not('recuperacao_signup2_em', 'is', null));
  } catch { /* migration 057 pode não ter rodado */ }

  // ── MRR: SÓ receita que RECORRE (regra em lib/mrr, `eval:mrr`) ──────────
  // Quem cancelou sai NO DIA em que cancela, mesmo com acesso até o fim do
  // período. O anual fica à parte, dividido por 12 só no total.
  const [subs, lojas, rMrr] = await lendoMrr;
  // Sem os usuários não há conta: erro na tela, nunca um MRR de R$ 0.
  if (rMrr.error) return NextResponse.json({ erro: `MRR: ${rMrr.error.message}` }, { status: 500 });
  const usuariosMrr = (rMrr.data || []) as UsuarioMrr[];
  const m = calcularMrr({ usuarios: usuariosMrr, subs, ...lojas, admins: adminEmails() });
  const premiumRecorrente = Math.max(0, premium - premiumVitalicio);

  // ── COBRANÇA EM DUPLICIDADE: vitalício COM assinatura ativa ──────────────
  //
  // ⚠️ ISTO É DINHEIRO QUE PROVAVELMENTE VAI SER DEVOLVIDO, não receita.
  // O vitalício paga UMA vez; se ele também tem assinatura mensal correndo,
  // está sendo cobrado duas vezes pelo mesmo produto — e quando percebe, o
  // caminho normal é chargeback.
  //
  // Medido em ago/2026: 3 clientes nessa situação, R$ 79,70/mês. Um deles
  // assinou e comprou o vitalício com 17 MINUTOS de diferença — ou seja, dá
  // pra acontecer sem ninguém notar, e ficava invisível porque o MRR
  // simplesmente descarta `vitalicio === true`.
  //
  // Fora do MRR de propósito (decisão do dono): contar aqui seria inflar a
  // receita com cobrança indevida. O número existe pra ser RESOLVIDO — cancele
  // a assinatura ou estorne, e ele volta a zero sozinho.
  //
  // `stripe_subscription_id` é confiável como sinal: o webhook o zera em
  // `customer.subscription.deleted`.
  let vitalicioComAssinatura = 0;
  let vitalicioComAssinaturaEmails: string[] = [];
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('email')
      .eq('vitalicio', true)
      .not('stripe_subscription_id', 'is', null);
    if (error) throw error;
    vitalicioComAssinatura = (data || []).length;
    vitalicioComAssinaturaEmails = (data || []).map((u) => String(u.email || '')).filter(Boolean);
  } catch { /* colunas podem não existir */ }

  // ── OPEN FINANCE ────────────────────────────────────────────────────────
  //
  // Duas coisas DIFERENTES, e misturá-las esconde problema:
  //   · CONTRATADAS (`of_conexoes_pagas`) → é a receita.
  //   · CONECTADAS  (tabela `of_conexoes`) → é o uso real.
  // Alguém pode pagar 3 e ter conectado 1 (ou ter uma conexão expirada). Quando
  // os dois números divergem, é sinal de cliente pagando por algo que não está
  // usando — vale ligar pra ele antes de virar pedido de reembolso.
  //
  // Mesma convenção do MRR do plano: anual fica à parte, e quem cancelou sai da
  // receita no dia (a conexão segue valendo até o fim do período).
  const of = calcularConexoes(usuariosMrr, subs);

  // ── ESPAÇO EXTRA DO DRIVE (migration 225) ───────────────────────────────
  // Mesma convenção: anual fica fora do MRR. `drive_assinatura_id` preenchido =
  // ainda cobra; quem cancelou (com prazo em `drive_extra_ate`) não é mais MRR.
  let driveClientes = 0, driveMrr = 0, driveAnuais = 0, driveReceitaAnual = 0;
  try {
    const { data, error } = await supabaseAdmin.from('users')
      .select('drive_gb_extra, drive_assinatura_intervalo').gt('drive_gb_extra', 0).not('drive_assinatura_id', 'is', null).is('drive_extra_ate', null);
    if (error) throw error;
    for (const u of data || []) {
      const p = PACOTES_DRIVE.find((x) => x.gb === Number(u.drive_gb_extra));
      if (!p) continue;
      driveClientes++;
      if (u.drive_assinatura_intervalo === 'anual') { driveAnuais++; driveReceitaAnual += p.anual; } else driveMrr += p.mensal;
    }
  } catch { /* migration 225 pendente */ }

  // Uso real: bancos conectados hoje. `status` vem do agregador — só 'updated'
  // é conexão saudável; expirada/recusada precisa o cliente reconectar, e é aí
  // que ele acha que "a Sora parou de atualizar".
  let ofConectados = 0, ofGrupos = 0, ofComProblema = 0;
  let ofGruposFranquia = 0, ofGruposPagando = 0, ofPagandoSemUsar = 0;
  try {
    const { data, error } = await supabaseAdmin.from('of_conexoes').select('user_id, status');
    if (error) throw error;
    // ⚠️ POR CLIENTE (dono da conexão), não por grupo. Contando grupos o card
    // dizia "42 contas" pra 41 clientes, e o "pagando sem usar" casava pelo
    // grupo ATIVO (9) enquanto a aba Open Finance casava pelo dono (6) — os
    // dois números da mesma pergunta na mesma tela. A franquia é do plano da
    // PESSOA, então a unidade é ela. (Os nomes `ofGrupos*` ficaram por
    // compatibilidade com a tela; o conteúdo agora é clientes.)
    const clientes = new Set<string>();
    for (const c of data || []) {
      ofConectados++;
      if (c.user_id) clientes.add(String(c.user_id));
      if (c.status !== 'updated') ofComProblema++;
    }
    ofGrupos = clientes.size;

    // ⚠️ QUEM CONECTA NÃO É SÓ QUEM PAGA. A assinatura recorrente tem franquia
    // (Básico 1, Premium 3) e conecta de graça. E o cruzamento revela o caso
    // caro: quem PAGA e NÃO conectou nada.
    const { data: pagantes } = await supabaseAdmin
      .from('users').select('id').gt('of_conexoes_pagas', 0);
    const idsPagantes = new Set((pagantes || []).map((u) => String(u.id)));
    for (const id of clientes) {
      if (idsPagantes.has(id)) ofGruposPagando++;
      else ofGruposFranquia++;
    }
    for (const id of idsPagantes) if (!clientes.has(id)) ofPagandoSemUsar++;
  } catch { /* tabela of_conexoes pode não existir */ }

  // ── DISPOSITIVO (Android × Apple) ──────────────────────────────────────
  //
  // Migration 161. Tolerante: sem ela, os quatro ficam em 0 e o card some
  // sozinho no painel (ele só renderiza quando a soma é > 0).
  let android = 0, ios = 0, desktop = 0, semDado = 0;
  try {
    const { data, error } = await supabaseAdmin.from('users').select('plataforma');
    if (error) throw error;
    for (const u of data || []) {
      const p = u.plataforma as string | null;
      if (p === 'android_app' || p === 'android_web') android++;
      else if (p === 'ios_pwa' || p === 'ios_web') ios++;
      else if (p === 'desktop' || p === 'outro') desktop++;
      else semDado++;
    }
  } catch { /* migration 161 pode não ter rodado */ }

  return NextResponse.json({
    android, ios, desktop, semDado,
    mrrExcluidos: m.excluidos + m.semCobranca, cancelados, naoConcluido, recuperados,
    total, inativo, basico, premium, platinum, kit,
    ativos: total - inativo,
    premiumRecorrente, vitalicios, kitVitalicio, premiumVitalicio,
    receitaVitalicio: Math.round(receitaVitalicio * 100) / 100,
    vitalicioComAssinatura, vitalicioComAssinaturaEmails,
    novos7, novos30, pagouInativo, bugsAbertos, melhoriasAbertas,
    semPagamento, recEnviadas, recEnviadas2, recRecuperados,
    anuais: m.anuais, recorrentesMensais: m.mensais,
    mrr: m.mrr,
    mrrPorOrigem: m.porOrigem, anuaisPorOrigem: m.anuaisPorOrigem,
    mrrCancelados: m.cancelados,
    // Com os anuais ÷ 12: é o número que se compara com o do Stripe.
    mrrTotal: Math.round((m.mrr + m.anuaisPorMes + of.mrr + of.anuaisPorMes + driveMrr + driveReceitaAnual / 12) * 100) / 100,
    mrrEstimado: subs === null,
    // Open Finance avulso: receita (contratadas) + uso (conectadas).
    ofUsuarios: of.clientes, ofConexoesPagas: of.pagas, ofMensais: of.mensais, ofAnuais: of.anuais,
    ofMrr: of.mrr, ofReceitaAnual: of.receitaAnual,
    ofEncerrando: of.encerrando, ofAtrasadas: of.atrasadas,
    driveClientes, driveAnuais,
    driveMrr: Math.round(driveMrr * 100) / 100,
    driveReceitaAnual: Math.round(driveReceitaAnual * 100) / 100,
    ofConectados, ofGrupos, ofComProblema,
    ofGruposFranquia, ofGruposPagando, ofPagandoSemUsar,
  });
}
