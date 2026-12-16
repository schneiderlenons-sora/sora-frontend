// =============================================================================
// UMA CATEGORIA, UMA LINHA. Espelho de sora-backend/src/services/porCategoria.js
// (o porquê e a medição estão lá). Relato do Cleiton, dez/2026: o "Nova
// transação" gravava "🛍️ Compras" e o WhatsApp "Compras"; quem agrupava pelo
// texto cru mostrava duas categorias com o mesmo nome.
//
// ⚠️ Tela que AGRUPA, FILTRA ou PROCURA por categoria usa `chaveCategoria`,
// nunca `t.categoria` direto. Rodar: npm run eval:por-categoria
// =============================================================================

/** Nome sem emoji. `Extended_Pictographic`, nunca `Emoji` (que inclui dígitos: "99"). */
export function nomeLimpo(categoria: string | null | undefined): string {
  return String(categoria || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '').replace(/\s+/g, ' ').trim();
}

/** Chave de comparação. Categoria só de emoji continua sendo ela mesma. */
export function chaveCategoria(categoria: string | null | undefined): string {
  return (nomeLimpo(categoria) || String(categoria)).toLowerCase();
}

/**
 * Soma por categoria, da maior pra menor. O rótulo é a grafia que mais somou:
 * com uma grafia só, a saída é idêntica à de quem somava pelo texto.
 */
export function somarPorCategoria<T extends { categoria?: string | null }>(
  linhas: T[],
  opcoes: { padrao?: string; valor?: (l: T) => number } = {},
): { categoria: string; total: number }[] {
  const { padrao, valor = (l: T) => Number((l as any).valor) || 0 } = opcoes;
  const mapa = new Map<string, { total: number; grafias: Record<string, number> }>();
  for (const l of linhas || []) {
    const cat = padrao !== undefined ? (l.categoria || padrao) : String(l.categoria);
    const k = chaveCategoria(cat);
    let a = mapa.get(k);
    if (!a) { a = { total: 0, grafias: {} }; mapa.set(k, a); }
    const v = valor(l);
    a.total += v;
    a.grafias[cat] = (a.grafias[cat] || 0) + v;
  }
  return [...mapa.values()]
    .map(({ total, grafias }) => ({ categoria: Object.entries(grafias).sort((x, y) => y[1] - x[1])[0][0], total }))
    .sort((a, b) => b.total - a.total);
}

/** Opções do filtro de categoria: uma por categoria, em ordem alfabética. */
export function opcoesDeCategoria(linhas: { categoria?: string | null }[]): { chave: string; nome: string }[] {
  const mapa = new Map<string, string>();
  for (const l of linhas || []) {
    if (!l.categoria) continue;
    const k = chaveCategoria(l.categoria);
    if (!mapa.has(k)) mapa.set(k, nomeLimpo(l.categoria) || l.categoria);
  }
  return [...mapa].map(([chave, nome]) => ({ chave, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
