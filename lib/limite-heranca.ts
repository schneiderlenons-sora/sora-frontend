// =============================================================================
// Quais limites MENSAIS valem num mês.
//
// ⚠️ PORTE FIEL de `limitesDoMes` em sora-backend/src/services/limites.js (o
// backend é canônico). Mexeu num, mexa no outro e rode
// `npm run eval:limite-heranca` aqui e `npm run eval:limites` lá.
//
// Cada linha vale do mês dela em diante, até outra da mesma categoria. Teto 0 é
// o marcador de APAGADO. A herança começa em 2026-11; o teto anual não entra.
// =============================================================================
import { chaveCategoria } from './limite-categoria';

export const INICIO_HERANCA = '2026-11';

export type LinhaLimite = {
  categoria: string;
  mes_referencia?: string | null;
  limite_mensal?: number | null;
  alerta_enviado?: boolean | null;
  [campo: string]: unknown;
};

export function limitesDoMes(linhas: LinhaLimite[] | null | undefined, mes: string): LinhaLimite[] {
  const piso = mes < INICIO_HERANCA ? mes : INICIO_HERANCA;
  const porCategoria = new Map<string, { ref: string; linhas: LinhaLimite[] }>();
  for (const l of linhas || []) {
    const ref = String(l.mes_referencia || '');
    if (ref.trim().length === 4 || ref < piso || ref > mes) continue;
    const chave = chaveCategoria(l.categoria);
    const atual = porCategoria.get(chave);
    if (!atual || ref > atual.ref) porCategoria.set(chave, { ref, linhas: [l] });
    else if (ref === atual.ref) atual.linhas.push(l);
  }
  return [...porCategoria.values()]
    .flatMap((g) => g.linhas)
    .filter((l) => Number(l.limite_mensal) > 0)
    .map((l) => (l.mes_referencia === mes
      ? l
      : { ...l, mes_referencia: mes, alerta_enviado: false, herdado_de: l.mes_referencia }));
}
