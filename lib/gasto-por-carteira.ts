// =============================================================================
// CONTA × CARTÃO: em que carteira cada gasto do mês caiu.
//
// ⚠️ ESPELHO de sora-backend/src/services/gastoPorCarteira.js (o porquê está
//    lá). Conta + cartão = "Gastos do mês", sempre. A data é a da COMPRA, então
//    o número do cartão NÃO é a fatura: as telas dizem "compras no cartão".
// =============================================================================
const chave = (nome: unknown) => String(nome || '').trim().toLowerCase();

export type GastoDaCarteira = { nome: string; total: number; cartao: boolean };
export type Reparticao = { gastos_conta: number; gastos_cartao: number; por_carteira: GastoDaCarteira[] };

export function repartirPorCarteira(
  gastos: { valor?: unknown; carteira_nome?: string | null }[] | null | undefined,
  nomesDeCartao: (string | null | undefined)[] | null | undefined,
): Reparticao {
  const cartoes = new Set((nomesDeCartao || []).map(chave));
  const mapa = new Map<string, GastoDaCarteira>();
  let conta = 0;
  let cartao = 0;
  for (const g of gastos || []) {
    const v = Number(g.valor) || 0;
    const nome = String(g.carteira_nome || '').trim() || 'Sem conta';
    const k = chave(nome);
    const ehCartao = cartoes.has(k);
    if (ehCartao) cartao += v; else conta += v;
    const a = mapa.get(k) || { nome, total: 0, cartao: ehCartao };
    a.total += v;
    mapa.set(k, a);
  }
  return {
    gastos_conta: conta,
    gastos_cartao: cartao,
    por_carteira: [...mapa.values()].sort((a, b) => b.total - a.total),
  };
}

/**
 * A repartição do mês pronta pra tela. Payload antigo (cache, ou resumo que não
 * conseguiu ler os cartões) não traz os campos: devolve null e quem chama
 * mostra só o total. Nunca "tudo é conta".
 */
export function reparticaoDoResumo(resumo: any): Reparticao | null {
  if (typeof resumo?.gastos_conta !== 'number' || typeof resumo?.gastos_cartao !== 'number') return null;
  return {
    gastos_conta: resumo.gastos_conta,
    gastos_cartao: resumo.gastos_cartao,
    por_carteira: Array.isArray(resumo.por_carteira) ? resumo.por_carteira : [],
  };
}
