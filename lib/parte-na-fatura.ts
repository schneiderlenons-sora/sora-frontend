// =============================================================================
// "SÓ A MINHA PARTE" da fatura nos Previstos (sugestão do Arisson, dez/2026).
//
// Espelho de sora-backend/src/services/parteNaFatura.js: `npm run
// eval:ainda-vem-mes-back` compara os dois caso a caso.
//
// ⚠️ DESCONTA O QUE FALTA RECEBER, nunca a parte toda: quem já pagou mandou o
// dinheiro pra conta, e ele já está no saldo.
// ⚠️ TODA soma de fatura em PREVISÃO passa por `valorNoPrevisto`. Fatura,
// pagamento, relatórios e "Contas do mês" seguem com `restante` (o do banco).
// =============================================================================

export type AReceber = { pessoa: string; valor: number };
type FaturaComParte = {
  restante?: number | string | null;
  /** Quem dividiu compras desta fatura e ainda deve. Ausente = ninguém. */
  a_receber?: AReceber[] | null;
  /** Escolha do cartão (migration 233). Ausente = fatura inteira. */
  previstos_minha_parte?: boolean | null;
};

const cent = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;

/** Quanto os outros ainda vão pagar desta fatura. */
export const faltaReceber = (f: FaturaComParte | null | undefined): number =>
  cent((f?.a_receber || []).reduce((s, p) => s + (Number(p.valor) || 0), 0));

/** A parte da pessoa nesta fatura, escolhida ou não. Nunca negativa. */
export const minhaParte = (f: FaturaComParte | null | undefined): number =>
  Math.max(0, cent((Number(f?.restante) || 0) - faltaReceber(f)));

/** O previsto desta fatura está usando só a parte da pessoa? */
export const usaMinhaParte = (f: FaturaComParte | null | undefined): boolean =>
  f?.previstos_minha_parte === true && faltaReceber(f) > 0.009;

/** Quanto esta fatura pesa nos previstos. */
export const valorNoPrevisto = (f: FaturaComParte | null | undefined): number =>
  (usaMinhaParte(f) ? minhaParte(f) : Number(f?.restante) || 0);
