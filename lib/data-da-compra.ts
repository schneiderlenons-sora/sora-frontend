// =============================================================================
// A data da COMPRA de uma parcela (Arisson, dez/2026) — porte fiel da parte
// pura de sora-backend/src/services/dataDaCompra.js, usado pela leitura direta
// do SSR (lib/ssr-data.ts). A rota da API já devolve `data_compra`; o eval
// `eval:data-da-compra` compara as duas.
//
// A `data` da parcela é a da COBRANÇA e decide a fatura — não muda. A tela
// mostra `data_compra` ao lado.
// =============================================================================

import { fmtDataBR } from './data-br';

type TxParcela = { data?: string | null; parcela_num?: number | null; parcela_total?: number | null; parcela_grupo?: string | null; data_compra?: string };

const diaSP = (d: string) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const ehParcelaSeguinte = (t: TxParcela) => Number(t?.parcela_num) > 1 && Number(t?.parcela_total) > 1;

/** 'AAAA-MM-DD' menos `n` meses, só com dia até 28 (29–31 pode ter transbordado). */
export function voltarMeses(dia: string, n: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia || '');
  if (!m || Number(m[3]) > 28) return null;
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-${m[3]}`;
}

/** As transações com `data_compra` nas parcelas 2+. `primeiras` = parcela_grupo → data da parcela 1. */
export function marcarDataDaCompra<T extends TxParcela>(txs: T[], primeiras: Map<string, string> = new Map()): T[] {
  return (txs || []).map((t) => {
    if (!ehParcelaSeguinte(t) || !t.data) return t;
    const compra = t.parcela_grupo && primeiras.has(t.parcela_grupo)
      ? diaSP(primeiras.get(t.parcela_grupo)!)
      : voltarMeses(diaSP(t.data), Number(t.parcela_num) - 1);
    if (!compra || compra > diaSP(t.data)) return t;
    return { ...t, data_compra: compra };
  });
}

/** Os grupos cuja parcela 1 não veio na lista (o SSR busca só esses). */
export function gruposSemPrimeira(txs: TxParcela[]): { primeiras: Map<string, string>; faltam: string[] } {
  const primeiras = new Map<string, string>();
  for (const t of txs || []) if (Number(t.parcela_num) === 1 && t.parcela_grupo && t.data) primeiras.set(t.parcela_grupo, t.data);
  const faltam = [...new Set((txs || []).filter((t) => ehParcelaSeguinte(t) && t.parcela_grupo && !primeiras.has(t.parcela_grupo!)).map((t) => t.parcela_grupo!))];
  return { primeiras, faltam };
}

/** "20 dez" / "20 dez 2025" — o ano só quando não é o da cobrança. */
export function textoDataDaCompra(compra: string, cobranca?: string | null): string {
  // O mesmo formatador do resto da tela (lib/data-br.ts), pra parcela não
  // destoar das linhas vizinhas.
  const outroAno = !!cobranca && diaSP(cobranca).slice(0, 4) !== compra.slice(0, 4);
  return fmtDataBR(compra, { day: '2-digit', month: 'short', ...(outroAno ? { year: 'numeric' as const } : {}) }).replace('.', '');
}
