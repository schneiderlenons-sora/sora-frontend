// =============================================================================
// "HOJE" e "ESTE MÊS" das telas de Negócios — regra única, pura (eval:hoje).
//
// Relato (Renato, 01/12/2026): "quando clico em salvar na empresa a saída não é
// registrada… hoje fui tentar colocar o débito, o valor não computa de forma
// alguma". Era a virada do mês: a tela do Caixa (e a do Painel) FIXAVAM o mês
// no instante em que abriam. Com o app aberto desde 30/11, o lançamento salvo em
// 01/12 entrava com a data de dezembro e a tela seguia em "Novembro", zerada.
// Reproduzido na produção (relógio em 30/11, avançado a 01/12 sem recarregar):
// POST 200, linha gravada, tela "Nenhum lançamento em novembro".
//
// Duas causas, as duas aqui resolvidas:
//  1. o mês era um `useState`/`useMemo` calculado UMA vez — agora ele é derivado
//     do dia de hoje, que o hook `useHoje` renova (meia-noite, volta à aba);
//  2. o "hoje" vinha de `toISOString()`, que é UTC: depois das 21h no Brasil já
//     era o dia (e às vezes o mês) seguinte, e o lançamento ia pro mês errado.
//     O backend e o resto do painel já usam o dia de São Paulo.
// =============================================================================

const TZ = 'America/Sao_Paulo';

/** Hoje em São Paulo, 'YYYY-MM-DD'. Nunca `toISOString()` (é UTC). */
export function hojeSP(agora: Date = new Date()): string {
  return agora.toLocaleDateString('en-CA', { timeZone: TZ });
}

/** 'YYYY-MM' de um dia 'YYYY-MM-DD' (ou de um timestamp ISO). */
export const mesDe = (dia: string): string => String(dia).slice(0, 7);

/** Soma `n` dias a um 'YYYY-MM-DD' (n pode ser negativo). Sem fuso: só calendário. */
export function somaDias(dia: string, n: number): string {
  const [Y, M, D] = String(dia).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(Y, M - 1, D + n)).toISOString().slice(0, 10);
}

export const diaAnterior = (dia: string): string => somaDias(dia, -1);

/** Desloca um 'YYYY-MM' em `n` meses (n pode ser negativo). */
export function deslocaMes(mes: string, n: number): string {
  const [Y, M] = String(mes).slice(0, 7).split('-').map(Number);
  const d = new Date(Date.UTC(Y, M - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Quantos meses de `de` até `ate` (positivo = `ate` é depois). */
export function mesesEntre(de: string, ate: string): number {
  const [y1, m1] = String(de).slice(0, 7).split('-').map(Number);
  const [y2, m2] = String(ate).slice(0, 7).split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export type PeriodoCaixa = 'hoje' | 'semana' | 'mes' | 'trimestre' | 'ano';

/**
 * A `data` do lançamento aparece na tela de caixa neste recorte? ESPELHO do
 * backend (`GET /lancamentos`): "mês" é o mês escolhido; os outros começam no
 * domingo / 1º do trimestre / 1º de janeiro e TERMINAM HOJE (data no futuro,
 * como uma conta a pagar, não entra).
 */
export function dataNoPeriodo(periodo: PeriodoCaixa, data: string, hoje: string, mesEscolhido: string): boolean {
  const d = String(data).slice(0, 10);
  if (periodo === 'mes') return mesDe(d) === mesEscolhido;
  if (d > hoje) return false;
  if (periodo === 'hoje') return d === hoje;
  const [Y, M, D] = hoje.split('-').map(Number);
  if (periodo === 'semana') {
    const dow = new Date(Date.UTC(Y, M - 1, D)).getUTCDay();   // domingo = 0
    return d >= somaDias(hoje, -dow);
  }
  if (periodo === 'trimestre') {
    const inicio = new Date(Date.UTC(Y, Math.floor((M - 1) / 3) * 3, 1)).toISOString().slice(0, 10);
    return d >= inicio;
  }
  return d >= `${Y}-01-01`;   // ano
}
