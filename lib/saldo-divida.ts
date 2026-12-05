// =============================================================================
// Saldo da dívida manual contando o VALOR pago — porte fiel de
// sora-backend/src/services/saldoDivida.js (a fonte canônica; o eval
// `eval:saldo-divida` daqui compara os dois).
//
// Relato (Tatiane, dez/2026): 2× de R$ 193,50, pagou R$ 200 na 1ª e o card
// seguia "R$ 193,50" de saldo; o certo é R$ 187.
//
//   saldo = parcelas que faltam × parcela − Σ (valor pago − parcela)
//
// ⚠️ Só PARCELAMENTO manual. Dívida do Open Finance (`of_id`) ou com
// `saldo_devedor` (o saldo do BANCO) nunca entra; empréstimo/financiamento
// manual também não (a diferença ali é juros/IOF). O ajuste chega pronto da
// API em `ajuste_pagamentos` (0 quando a regra não vale).
// =============================================================================

type DividaSaldo = {
  tipo?: string | null;
  of_id?: string | null;
  saldo_devedor?: number | string | null;
  valor_total?: number | string | null;
  valor_parcela?: number | string | null;
  parcelas_total?: number | string | null;
  parcelas_pagas?: number | string | null;
  ajuste_pagamentos?: number | string | null;
};

const cent = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

/** A regra do valor pago vale para esta dívida? */
export function usaValorPago(d: DividaSaldo | null | undefined): boolean {
  return !!d && !d.of_id && d.saldo_devedor == null && d.tipo === 'parcelamento'
    && Number(d.valor_parcela) > 0 && Number(d.parcelas_total) > 0;
}

/** Quanto falta pagar. Sem ajuste, é exatamente a conta de antes. */
export function saldoDaDivida(d: DividaSaldo, ajuste: unknown = d?.ajuste_pagamentos): number {
  if (d.saldo_devedor != null) return Number(d.saldo_devedor);
  const restantes = Math.max(0, (Number(d.parcelas_total) || 0) - (Number(d.parcelas_pagas) || 0));
  const porParcelas = restantes * (Number(d.valor_parcela) || 0);
  if (!porParcelas) return Number(d.valor_total) || 0;
  if (!usaValorPago(d) || !Number(ajuste)) return porParcelas;
  return Math.max(0, cent(porParcelas - Number(ajuste)));
}

/** Valor da próxima parcela: a parcela, ou o que sobrou se for menos. */
export function proximaParcela(d: DividaSaldo, ajuste: unknown = d?.ajuste_pagamentos): number {
  const parcela = Number(d?.valor_parcela) || 0;
  if (!usaValorPago(d) || !Number(ajuste)) return parcela;
  return cent(Math.min(parcela, saldoDaDivida(d, ajuste)));
}
