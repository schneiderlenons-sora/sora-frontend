// Busca o que `lib/mrr.ts` precisa pra conta do MRR (Stripe, Play e Apple).
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { planoDaAssinatura } from '@/lib/assinatura-vitalicio-stripe';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { ehAddonConexao } from '@/lib/conexao-of-stripe';
import { ehAssinaturaDoDrive } from '@/lib/espaco-drive';
import { ehAssinaturaDeCreditos } from '@/lib/consultor-creditos';
import { estaCancelando } from '@/lib/cancelamento-stripe';
import { linhaComDireito } from '@/lib/play-billing';
import { linhaComDireitoApple } from '@/lib/apple-billing';
import type { LinhaLoja, SubViva } from '@/lib/mrr';

export function lerSubViva(s: Stripe.Subscription): SubViva {
  const item = s.items.data[0];
  const preco = item?.price;
  const quantidade = item?.quantity ?? 1;
  return {
    id: s.id,
    customer: typeof s.customer === 'string' ? s.customer : s.customer?.id ?? null,
    userId: s.metadata?.supabase_user_id || null,
    status: s.status,
    cancelando: estaCancelando(s),
    tipo: ehAddonConexao(s) ? 'conexao' : ehAssinaturaDoDrive(s) ? 'drive' : ehAssinaturaDeCreditos(s) ? 'creditos' : 'plano',
    plano: planoDaAssinatura(s),
    intervalo: preco?.recurring?.interval === 'year' ? 'anual' : 'mensal',
    valor: ((preco?.unit_amount ?? 0) / 100) * quantidade,
    quantidade,
  };
}

/** Assinaturas não encerradas. `null` = o Stripe não respondeu (nunca lista vazia). */
export async function subsVivas(): Promise<SubViva[] | null> {
  try {
    // Sem `status`, o Stripe devolve tudo menos as canceladas.
    const todas = await stripe.subscriptions.list({ limit: 100 }).autoPagingToArray({ limit: 5000 });
    return todas.map(lerSubViva);
  } catch (e) {
    console.error('[admin/mrr] Stripe não respondeu, usando as marcas do banco:', e instanceof Error ? e.message : e);
    return null;
  }
}

let guardada: { em: number; subs: Promise<SubViva[] | null> } | null = null;

/** Como `subsVivas`, reaproveitando a última leitura por 1 minuto (a lista recarrega a cada busca). */
export async function subsVivasRecentes(): Promise<SubViva[] | null> {
  if (!guardada || Date.now() - guardada.em > 60_000) guardada = { em: Date.now(), subs: subsVivas() };
  const subs = await guardada.subs;
  if (!subs) guardada = null;   // falha não se guarda
  return subs;
}

/** Assinaturas da Play e da Apple que valem agora (sem compras de teste). */
export async function linhasDasLojas(agoraMs: number): Promise<{ play: LinhaLoja[]; apple: LinhaLoja[] }> {
  const [p, a] = await Promise.all([
    supabaseAdmin.from('play_assinaturas').select('user_id, plano, intervalo, estado, expira_em, auto_renova, teste'),
    supabaseAdmin.from('apple_assinaturas').select('user_id, plano, intervalo, estado, expira_em, auto_renova, ambiente'),
  ]);
  if (p.error) console.error('[admin/mrr] play_assinaturas:', p.error.message);
  if (a.error) console.error('[admin/mrr] apple_assinaturas:', a.error.message);
  const ler = (l: { user_id: string; plano: string | null; intervalo: string | null; auto_renova: boolean | null }): LinhaLoja =>
    ({ user_id: l.user_id, plano: l.plano, intervalo: l.intervalo, renova: !!l.auto_renova });
  return {
    play: (p.data || []).filter((l) => !l.teste && linhaComDireito(l, agoraMs)).map(ler),
    apple: (a.data || []).filter((l) => l.ambiente !== 'Sandbox' && linhaComDireitoApple(l, agoraMs)).map(ler),
  };
}
