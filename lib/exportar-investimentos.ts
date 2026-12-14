// =============================================================================
// Planilha de investimentos (pedido de cliente, dez/2026): carteira, aportes /
// resgates / rendimentos e a evolução do patrimônio, uma aba pra cada.
// Dados de GET /api/investimentos/:phone/exportar.
// =============================================================================
import type { Aba } from './xlsx-escrever';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type DadosExportacao = {
  investimentos: any[]; movimentos: any[]; aportes: any[]; caixinhas: any[];
  historico: { data: string; em_conta: number | null; caixinhas: number | null; reserva: number | null; investido: number | null; total: number | null }[];
};

const num = (v: any) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const br = (v: any) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 4 });

/** "100% do CDI", "IPCA + 5,5%", "12% a.a." */
export function textoRendimento(i: any): string {
  if (i.indexador && num(i.percentual_indexador)) return `${br(i.percentual_indexador)}% do ${i.indexador}`;
  if (i.indexador && num(i.taxa_anual)) return `${i.indexador} + ${br(i.taxa_anual)}%`;
  if (i.indexador) return String(i.indexador);
  return num(i.taxa_anual) ? `${br(i.taxa_anual)}% a.a.` : '';
}

const CLASSE: Record<string, string> = {
  aporte: 'Aporte', resgate: 'Resgate', provento: 'Rendimento', imposto: 'Imposto', neutro: 'Transferência de custódia',
};
const frase = (s: any) => { const t = String(s || '').replace(/_/g, ' ').toLowerCase(); return t === 'outros' ? '' : t.charAt(0).toUpperCase() + t.slice(1); };
const dia = (v: any) => String(v || '').slice(0, 10);

export function abasDeInvestimentos(d: DadosExportacao): Aba[] {
  const vivo = (i: any) => (num(i.valor_atual) || 0) > 0.005;
  const carteira = [...d.investimentos]
    .sort((a, b) => Number(vivo(b)) - Number(vivo(a)) || (num(b.valor_atual) || 0) - (num(a.valor_atual) || 0))
    .map((i) => {
      const aportado = num(i.valor_aportado), atual = num(i.valor_atual);
      // Papel resgatado vale zero: "atual − aportado" diria prejuízo de 100%.
      const lucro = vivo(i) && aportado && atual !== null ? Math.round((atual - aportado) * 100) / 100 : null;
      return [i.nome, i.ticker, i.tipo, i.instituicao, vivo(i) ? 'Ativo' : 'Resgatado', i.is_reserva_emergencia ? 'Sim' : '',
        textoRendimento(i), num(i.quantidade), aportado, atual, lucro, lucro !== null && aportado ? lucro / aportado : null,
        dia(i.data_compra), dia(i.data_vencimento), dia(i.ultima_atualizacao)];
    });
  const caixinhas = d.caixinhas.map((c) => [c.nome || 'Caixinha', '', 'Caixinha', '', (num(c.saldo) || 0) > 0.005 ? 'Ativo' : 'Resgatado', '',
    c.indexador && num(c.indexador_pct) ? `${br(c.indexador_pct)}% do ${c.indexador}` : (c.indexador || ''), null, null, num(c.saldo), null, null, '', '', dia(c.atualizado_em)]);

  const movimentos = [
    ...d.movimentos.map((m) => [dia(m.data), m.investimentos?.ticker || m.investimentos?.nome, m.investimentos?.tipo, CLASSE[m.classe] || frase(m.classe),
      frase(m.operacao), num(m.valor), num(m.ir), num(m.iof), num(m.quantidade), 'Banco']),
    ...d.aportes.map((a) => [dia(a.data), a.investimentos?.nome, '', a.tipo === 'resgate' ? 'Resgate' : 'Aporte',
      a.descricao || '', num(a.valor), null, null, num(a.quantidade), 'Lançado na Sora']),
  ].sort((a, b) => String(b[0]).localeCompare(String(a[0])));

  return [
    {
      nome: 'Carteira',
      colunas: [
        { titulo: 'Investimento', largura: 34 }, { titulo: 'Código', largura: 11 }, { titulo: 'Tipo', largura: 16 }, { titulo: 'Instituição', largura: 20 },
        { titulo: 'Situação', largura: 12 }, { titulo: 'Reserva de emergência', largura: 22 }, { titulo: 'Rendimento', largura: 18 },
        { titulo: 'Quantidade', tipo: 'numero', largura: 14 }, { titulo: 'Valor aportado', tipo: 'dinheiro', largura: 16 }, { titulo: 'Valor atual', tipo: 'dinheiro', largura: 16 },
        { titulo: 'Resultado', tipo: 'dinheiro', largura: 14 }, { titulo: 'Resultado %', tipo: 'percentual', largura: 13 },
        { titulo: 'Data da compra', tipo: 'data', largura: 16 }, { titulo: 'Vencimento', tipo: 'data', largura: 13 }, { titulo: 'Atualizado em', tipo: 'data', largura: 15 },
      ],
      linhas: [...carteira, ...caixinhas],
    },
    {
      nome: 'Aportes e rendimentos',
      colunas: [
        { titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Investimento', largura: 34 }, { titulo: 'Tipo do investimento', largura: 20 }, { titulo: 'Movimentação', largura: 24 },
        { titulo: 'Detalhe', largura: 28 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 14 }, { titulo: 'IR', tipo: 'dinheiro', largura: 11 }, { titulo: 'IOF', tipo: 'dinheiro', largura: 11 },
        { titulo: 'Quantidade', tipo: 'numero', largura: 14 }, { titulo: 'Origem', largura: 17 },
      ],
      linhas: movimentos,
    },
    {
      nome: 'Evolução do patrimônio',
      colunas: [
        { titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Em conta', tipo: 'dinheiro', largura: 16 }, { titulo: 'Caixinhas', tipo: 'dinheiro', largura: 14 },
        { titulo: 'Investimentos (com a reserva)', tipo: 'dinheiro', largura: 29 }, { titulo: 'Sendo reserva de emergência', tipo: 'dinheiro', largura: 29 }, { titulo: 'Patrimônio total', tipo: 'dinheiro', largura: 18 },
      ],
      // Dia sem registro de uma parte fica em branco, nunca zero.
      linhas: d.historico.map((h) => [h.data, h.em_conta, h.caixinhas, h.investido, h.reserva, h.total]),
    },
  ];
}
