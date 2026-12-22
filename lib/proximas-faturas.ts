// =============================================================================
// "PRÓXIMAS FATURAS" — a soma das faturas a pagar, card do dashboard.
//
// Pedido do Breno (dez/2026): "no Dashboard pode aparecer o somatório das
// próximas faturas?". Soma a MESMA fatura que o card Faturas mostra de cada
// cartão (useFaturas: fonte única do servidor, valor local até ela chegar).
//
// ⚠️ Soma NA MOEDA DO GRUPO (`faturaBase`). Cartão em outra moeda sem câmbio
//    (`faturaBase` null) fica FORA e a tela avisa: nunca somar moedas diferentes.
// ⚠️ Fatura zerada ou com crédito (negativa) não conta como "a pagar" nem puxa
//    o vencimento mais próximo.
// ⚠️ Não confundir com "Gasto no cartão" (compras do MÊS): fatura segue o ciclo.
//
// Puro: `npm run eval:proximas-faturas`.
// =============================================================================

export type FaturaParaSomar = {
  fatura: number | null; faturaBase: number | null; limite: number; venc: string | null;
  moeda?: string | null;
};

export type SomaDasFaturas = {
  /** Soma das faturas a pagar, na moeda do grupo. */
  total: number;
  /** Quantas faturas têm valor a pagar. */
  qtd: number;
  /** O vencimento mais próximo entre elas ('YYYY-MM-DD'), ou null. */
  venc: string | null;
  /** Faturas ainda sem valor (carregando) ou sem câmbio: ficaram fora do total. */
  fora: number;
  /** % do limite somado dos cartões que essas faturas usam, ou null sem limite. */
  usoLimite: number | null;
};

const cent = (v: number) => Math.round(v * 100) / 100;

export function somarProximasFaturas(cartoes: FaturaParaSomar[]): SomaDasFaturas {
  let total = 0;
  let qtd = 0;
  let fora = 0;
  let venc: string | null = null;
  let limite = 0;
  let usado = 0;
  for (const c of cartoes || []) {
    if (c.fatura === null || c.faturaBase === null || !Number.isFinite(c.faturaBase)) { fora += 1; continue; }
    const v = c.faturaBase;
    // O limite só entra quando está na mesma moeda da soma (cartão na base).
    const naBase = c.fatura === c.faturaBase;
    if (c.limite > 0 && naBase) { limite += c.limite; usado += Math.max(v, 0); }
    if (v <= 0.009) continue;
    total += v;
    qtd += 1;
    if (c.venc && (!venc || c.venc < venc)) venc = c.venc;
  }
  return {
    total: cent(total), qtd, venc, fora,
    usoLimite: limite > 0 ? Math.min(100, Math.round((usado / limite) * 100)) : null,
  };
}

/** A linha abaixo do número: curta, porque o card pequeno do celular tem ~20 letras. */
export function linhaDasFaturas(s: SomaDasFaturas, temCartao: boolean, data: (iso: string) => string): string {
  if (!temCartao) return 'Nenhum cartão';
  if (!s.qtd) return s.fora ? 'Calculando as faturas' : 'Nenhuma fatura a pagar';
  if (!s.venc) return s.qtd === 1 ? '1 fatura a pagar' : `${s.qtd} faturas a pagar`;
  return s.qtd === 1 ? `Vence ${data(s.venc)}` : `${s.qtd} faturas, 1ª em ${data(s.venc)}`;
}
