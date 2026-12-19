import { getCategoriaTheme, nomeCategoria } from './categorias';

// =============================================================================
// QUANTO DE CADA LIMITE JÁ FOI USADO. Saiu dos Relatórios (dez/2026) pra o card
// "Limites" do painel ler a mesma conta.
//
// ⚠️ O GASTO DE UMA CATEGORIA-PAI INCLUI AS FILHAS. Limite em "Encomendas" tem de
// contar o que foi gasto em "Shein" e "Aliexpress": foi a queixa que originou
// isto ("tenho 215,19 numa subcategoria e o limite do pai não conta").
// =============================================================================
export type UsoDoLimite = { nome: string; limite: number; gasto: number; filhas: number; pct: number; theme: any };

export function usoDosLimites(limitesData: any, porCategoria: any[] | undefined, categorias: any[]): UsoDoLimite[] {
  const limites: any[] = Array.isArray(limitesData) ? limitesData : (limitesData?.categorias ?? []);
  const gastos: Record<string, number> = {};
  for (const c of porCategoria || []) gastos[nomeCategoria(c.categoria || '').toLowerCase()] = c.total || 0;
  return limites
    .filter((l) => (l.limite_mensal || 0) > 0 && l.ativo !== false)
    .map((l) => {
      const nome = nomeCategoria(l.categoria || '');
      const chave = nome.toLowerCase();
      const pai = categorias.find((c: any) => nomeCategoria(c.nome).toLowerCase() === chave);
      const filhas = pai ? categorias.filter((c: any) => c.parent_id === pai.id) : [];
      const gasto = (gastos[chave] || 0)
        + filhas.reduce((s: number, f: any) => s + (gastos[nomeCategoria(f.nome).toLowerCase()] || 0), 0);
      const limite = l.limite_mensal || 0;
      return { nome, limite, gasto, filhas: filhas.length, pct: (gasto / limite) * 100, theme: getCategoriaTheme(l.categoria || '', categorias) };
    })
    .sort((a, b) => b.pct - a.pct);   // o que está pior primeiro: é o que exige ação
}
