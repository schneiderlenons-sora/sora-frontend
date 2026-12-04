// =============================================================================
// Movimentações do dia na Agenda: o que entra em Gastos, Receitas e no total.
//
// Chamado de 01/12/2026 (Renato): "comprei 100 no crédito, depois registrei
// 'paguei a fatura', e a agenda mostra débito de 200". O dia somava a COMPRA no
// cartão E o PAGAMENTO da fatura, que é transferência (a compra já foi contada).
// Transações e Relatórios mostravam o certo.
//
// ⚠️ QUEM DECIDE O QUE É NEUTRO É O BACKEND (`neutra`, calculado com o mesmo
// `ehTransferencia` do resumo do mês). Aqui só se respeita a marca: uma segunda
// regra na tela divergiria da do resumo na primeira categoria nova.
//
// A linha neutra CONTINUA na lista (a pessoa lançou, precisa achar), só não
// entra em nenhuma soma.
// =============================================================================

export type EventoTransacao = {
  id: string;
  data: string;            // YYYY-MM-DD
  tipo: 'gasto' | 'receita' | string;
  valor?: number | null;
  neutra?: boolean;        // pagamento de fatura, transferência, "não considerar"…
  [k: string]: unknown;
};

export type MovimentacoesDia = {
  gasto: number;
  receita: number;
  net: number;
  itens: EventoTransacao[];
};

const cent = (v: number) => Math.round(v * 100) / 100;

/** Agrupa os eventos de transação por dia, sem somar os neutros. */
export function movimentacoesPorDia(eventos: EventoTransacao[]): Record<string, MovimentacoesDia> {
  const por: Record<string, MovimentacoesDia> = {};
  for (const e of eventos || []) {
    const d = (por[e.data] = por[e.data] || { gasto: 0, receita: 0, net: 0, itens: [] });
    d.itens.push(e);
    if (e.neutra) continue;
    const v = Number(e.valor) || 0;
    if (e.tipo === 'gasto') d.gasto += v; else d.receita += v;
  }
  for (const d of Object.values(por)) {
    d.gasto = cent(d.gasto);
    d.receita = cent(d.receita);
    d.net = cent(d.receita - d.gasto);
    // Neutras por último: primeiro o que forma o total, maior valor antes.
    d.itens.sort((a, b) => (Number(!!a.neutra) - Number(!!b.neutra)) || ((Number(b.valor) || 0) - (Number(a.valor) || 0)));
  }
  return por;
}
