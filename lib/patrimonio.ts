// =============================================================================
// Patrimônio total: contas + caixinhas + investimentos. A conta é do servidor
// (services/patrimonio.js); aqui só a leitura pra tela.
// =============================================================================
export type PartesPatrimonio = { em_conta: number; caixinhas: number; reserva: number; investido: number; total: number };
export type PontoPatrimonio = {
  data: string; em_conta: number | null; caixinhas: number | null; reserva: number | null; investido: number | null; total: number | null;
  /** Dia antes do cadastro de algum investimento: valor reconstruído pela data de compra (backend: services/rentabilidadeMedia.js). */
  estimado?: boolean;
};
export type Patrimonio = { hoje: PartesPatrimonio; historico: PontoPatrimonio[]; dia: string };
export type Visao = 'total' | 'investido';
export type Periodo = '7' | '30' | '90' | '365' | 'all';

/** Fatias que somam o total. A reserva sai de dentro dos investimentos. */
export function fatias(p: PartesPatrimonio) {
  const c = (v: number) => Math.round(v * 100) / 100;
  return { conta: c(p.em_conta), caixinhas: c(p.caixinhas), reserva: c(p.reserva), investimentos: c(p.investido - p.reserva) };
}

const menosDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

/**
 * Os pontos do gráfico. O último é sempre o valor de AGORA (o mesmo número
 * grande da tela). Dia sem a parte pedida é descartado: zero seria mentira.
 */
export function serie(p: Patrimonio | undefined, visao: Visao, periodo: Periodo): (PontoPatrimonio & { valor: number })[] {
  if (!p?.hoje) return [];
  const desde = periodo === 'all' ? '' : menosDias(p.dia, Number(periodo));
  const agora: PontoPatrimonio = { data: p.dia, ...p.hoje };
  return [...(p.historico || []).filter((h) => h.data < p.dia && h.data >= desde), agora]
    .filter((h) => h[visao] !== null && h[visao] !== undefined)
    .map((h) => ({ ...h, valor: h[visao] as number }));
}

/** Quanto mudou do 1º ao último ponto. `pct` null quando a base é zero ou negativa. */
export function variacao(s: { data: string; valor: number }[]): { valor: number; pct: number | null; desde: string } | null {
  if (s.length < 2) return null;
  const a = s[0], b = s[s.length - 1];
  const valor = Math.round((b.valor - a.valor) * 100) / 100;
  return { valor, pct: a.valor > 0 ? (valor / a.valor) * 100 : null, desde: a.data };
}
