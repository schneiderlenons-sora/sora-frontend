// =============================================================================
// MRR DO PAINEL ADMIN — a conta, sem rede (`npm run eval:mrr`).
//
// Quem renova é decidido pela LOJA, não por uma marca no banco: assinaturas
// vivas do Stripe + linhas da Play e da Apple. A marca `assinatura_cancelada`
// é só o plano B, quando o Stripe não responde.
//
// O que NÃO entra: vitalício, conta do dono, cortesia (`mrr_excluir`), quem
// cancelou (mesmo com acesso até o fim do período), pagamento atrasado e plano
// sem cobrança nenhuma por trás.
//
// MENSAL × TOTAL: `mrr` é só o que entra todo mês. `anuaisPorMes` é o anual
// dividido por 12, que o Stripe soma no MRR dele. Os dois ficam separados pra
// ninguém confundir dinheiro do mês com dinheiro que já entrou.
// =============================================================================

export const PRECO_PLANO: Record<string, { mensal: number; anual: number }> = {
  basico: { mensal: 19.9, anual: 146.9 },
  premium: { mensal: 29.9, anual: 287.04 },
  platinum: { mensal: 49.9, anual: 479 },
};
export const PRECO_CONEXAO = { mensal: 6, anual: 60 } as const;
const ORDEM: Record<string, number> = { basico: 1, premium: 2, platinum: 3 };

export type SubViva = {
  id: string;
  customer: string | null;
  userId: string | null;
  status: string;
  cancelando: boolean;
  tipo: 'plano' | 'conexao' | 'drive' | 'creditos';
  plano: string | null;
  intervalo: 'mensal' | 'anual';
  /** Preço cobrado a cada ciclo (já × quantidade). */
  valor: number;
  quantidade: number;
};

/** Assinatura de loja já filtrada: vale agora e não é compra de teste. */
export type LinhaLoja = { user_id: string; plano: string | null; intervalo: string | null; renova: boolean };

export type UsuarioMrr = {
  id: string;
  email?: string | null;
  plano: string | null;
  plano_intervalo?: string | null;
  plano_fonte?: string | null;
  vitalicio?: boolean | null;
  mrr_excluir?: boolean | null;
  assinatura_cancelada?: boolean | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  of_conexoes_pagas?: number | null;
  of_assinatura_id?: string | null;
  of_assinatura_intervalo?: string | null;
  of_assinatura_fim?: string | null;
};

export type Origem = 'site' | 'play' | 'apple';

const EM_DIA = new Set(['active', 'trialing']);
const centavos = (v: number) => Math.round(v * 100) / 100;

function subsDoUsuario(u: UsuarioMrr, subs: SubViva[]): SubViva[] {
  return subs.filter((s) => s.id === u.stripe_subscription_id
    || (!!s.customer && s.customer === u.stripe_customer_id)
    || (!!s.userId && s.userId === u.id));
}

export type ResultadoMrr = {
  mrr: number;
  mensais: number;
  porOrigem: Record<Origem, number>;
  anuais: number;
  anuaisPorOrigem: Record<Origem, number>;
  anuaisPorMes: number;
  /** Ainda têm acesso, mas não renovam (mensais + anuais). */
  cancelados: number;
  /** Plano pago no banco sem assinatura viva em loja nenhuma. */
  semCobranca: number;
  /** Vitalício, dono e cortesia. */
  excluidos: number;
};

export type Situacao = { origem: Origem; intervalo: 'mensal' | 'anual'; valor: number; renova: boolean };

/**
 * A assinatura de quem tem plano pago: de que loja veio, quanto paga e se
 * renova. `null` = não há cobrança viva por trás do plano. Usada também pela
 * lista de clientes, pra ela não discordar do cartão do MRR.
 */
export function situacaoDaAssinatura(u: UsuarioMrr, subs: SubViva[] | null, play: LinhaLoja[], apple: LinhaLoja[]): Situacao | null {
  const tabela = u.plano ? PRECO_PLANO[u.plano] : undefined;
  if (!tabela) return null;
  const origem: Origem = u.plano_fonte === 'play' ? 'play' : u.plano_fonte === 'apple' ? 'apple' : 'site';

  const daLoja = origem === 'site' ? [] : (origem === 'play' ? play : apple).filter((l) => l.user_id === u.id);
  if (daLoja.length) {
    const l = melhor(daLoja.filter((x) => x.renova)) ?? melhor(daLoja)!;
    const intervalo = l.intervalo === 'anual' ? 'anual' : 'mensal';
    return { origem, intervalo, valor: (PRECO_PLANO[l.plano || ''] ?? tabela)[intervalo], renova: l.renova };
  }
  if (subs) {
    const doStripe = subsDoUsuario(u, subs).filter((s) => s.tipo === 'plano' && EM_DIA.has(s.status));
    if (!doStripe.length) return null;
    const s = melhor(doStripe.filter((x) => !x.cancelando)) ?? melhor(doStripe)!;
    // 'site' mesmo com marca de loja: ela sobrou de uma assinatura antiga.
    return { origem: 'site', intervalo: s.intervalo, valor: s.valor, renova: !s.cancelando };
  }
  const intervalo = u.plano_intervalo === 'anual' ? 'anual' : 'mensal';
  return { origem, intervalo, valor: tabela[intervalo], renova: !u.assinatura_cancelada };
}

/** @param subs `null` = o Stripe não respondeu (usa a marca do banco e o preço de tabela) */
export function calcularMrr(
  { usuarios, subs, play, apple, admins }:
  { usuarios: UsuarioMrr[]; subs: SubViva[] | null; play: LinhaLoja[]; apple: LinhaLoja[]; admins: string[] },
): ResultadoMrr {
  const r: ResultadoMrr = {
    mrr: 0, mensais: 0, porOrigem: { site: 0, play: 0, apple: 0 },
    anuais: 0, anuaisPorOrigem: { site: 0, play: 0, apple: 0 }, anuaisPorMes: 0,
    cancelados: 0, semCobranca: 0, excluidos: 0,
  };
  for (const u of usuarios) {
    if (!u.plano || !PRECO_PLANO[u.plano]) continue;
    if (u.vitalicio === true || u.mrr_excluir === true || (u.email && admins.includes(u.email.toLowerCase()))) { r.excluidos++; continue; }
    const a = situacaoDaAssinatura(u, subs, play, apple);
    if (!a) { r.semCobranca++; continue; }
    if (!a.renova) { r.cancelados++; continue; }
    if (a.intervalo === 'anual') {
      r.anuais++; r.anuaisPorOrigem[a.origem]++; r.anuaisPorMes += a.valor / 12;
    } else {
      r.mensais++; r.porOrigem[a.origem]++; r.mrr += a.valor;
    }
  }
  r.mrr = centavos(r.mrr);
  r.anuaisPorMes = centavos(r.anuaisPorMes);
  return r;
}

function melhor<T extends { plano: string | null }>(xs: T[]): T | null {
  return xs.slice().sort((a, b) => (ORDEM[b.plano || ''] || 0) - (ORDEM[a.plano || ''] || 0))[0] ?? null;
}

export type ResultadoConexoes = {
  /** Conexões pagas que valem hoje, renovando ou não. */
  pagas: number;
  clientes: number;
  mrr: number;
  mensais: number;
  anuais: number;
  anuaisPorMes: number;
  receitaAnual: number;
  /** Valem até o fim do período e não renovam. */
  encerrando: number;
  /** Pagamento recusado, o Stripe ainda tenta. */
  atrasadas: number;
};

/** Conexões avulsas de banco (R$ 6/mês ou R$ 60/ano cada). Só o site vende. */
export function calcularConexoes(usuarios: UsuarioMrr[], subs: SubViva[] | null): ResultadoConexoes {
  const r: ResultadoConexoes = { pagas: 0, clientes: 0, mrr: 0, mensais: 0, anuais: 0, anuaisPorMes: 0, receitaAnual: 0, encerrando: 0, atrasadas: 0 };
  for (const u of usuarios) {
    const qtd = Number(u.of_conexoes_pagas) || 0;
    if (qtd <= 0) continue;
    r.pagas += qtd;
    r.clientes++;
    let anual = u.of_assinatura_intervalo === 'anual';
    let valor = qtd * PRECO_CONEXAO[anual ? 'anual' : 'mensal'];
    let n = qtd;
    if (subs) {
      const s = subs.find((x) => x.tipo === 'conexao' && x.id === u.of_assinatura_id);
      if (!s || (EM_DIA.has(s.status) && s.cancelando)) { r.encerrando += qtd; continue; }
      if (!EM_DIA.has(s.status)) { r.atrasadas += qtd; continue; }
      anual = s.intervalo === 'anual'; valor = s.valor; n = s.quantidade;
    } else if (!u.of_assinatura_id || u.of_assinatura_fim) { r.encerrando += qtd; continue; }
    if (anual) { r.anuais += n; r.receitaAnual += valor; r.anuaisPorMes += valor / 12; } else { r.mensais += n; r.mrr += valor; }
  }
  r.mrr = centavos(r.mrr); r.anuaisPorMes = centavos(r.anuaisPorMes); r.receitaAnual = centavos(r.receitaAnual);
  return r;
}
