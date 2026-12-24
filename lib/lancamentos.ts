// =============================================================================
// Catálogo do LIVRO CAIXA do negócio (fase 2).
//
// No banco `categoria` é texto livre — este catálogo vive aqui de propósito:
// criar/renomear categoria não exige migration. Ícones são nomes do Lucide
// (resolvidos na tela), nunca emoji como ícone estrutural.
// =============================================================================

export type TipoLancamento = 'entrada' | 'saida';
export type StatusLancamento = 'pago' | 'pendente';

export interface Lancamento {
  id:              string;
  empresa_id:      string;
  tipo:            TipoLancamento;
  categoria?:      string | null;
  descricao:       string;
  valor:           number;          // CENTAVOS
  data:            string;          // YYYY-MM-DD
  status:          StatusLancamento;
  vencimento?:     string | null;
  pago_em?:        string | null;
  forma_pagamento?: string | null;
  contraparte?:    string | null;
  conta_id?:       string | null;   // conta do negócio (caixa) — migration 095
  recorrente?:     boolean;
  recorrencia?:    string | null;
  /** Conta que se repete (migration 192): ocorrências da mesma série. */
  serie_id?:       string | null;
  serie_ate?:      string | null;   // YYYY-MM-DD — até quando repete (null = sem fim)
  centro_custo_id?: string | null;
  observacao?:     string | null;
  created_at?:     string;
  /** Quem lançou (Fase 5 multiusuário). Vem resolvido do backend; ausente em
   *  lançamento antigo ou quando a busca de nomes falha. */
  criado_por_nome?: string | null;
  /** Veio da conta do banco vinculada (migration 189) ou foi juntado a ela:
   *  valor, data e sentido são do BANCO e ficam travados na tela. */
  origem?:         'manual' | 'banco';
  transacao_id?:   string | null;
}

/** Como cada repetição aparece na tela. */
export const REPETICOES = [
  { v: 'semanal', label: 'Toda semana', curto: 'semanal' },
  { v: 'mensal',  label: 'Todo mês',    curto: 'mensal' },
  { v: 'anual',   label: 'Todo ano',    curto: 'anual' },
] as const;
export type Repeticao = typeof REPETICOES[number]['v'];
export const rotuloRepeticao = (r?: string | null) => REPETICOES.find((x) => x.v === r)?.label.toLowerCase() || null;

/** Máximo de vezes que o formulário aceita: cabe no teto de 5 anos do servidor
 *  (TETO_COM_FIM_DIAS em serieNegocio.js). */
export const MAX_VEZES_SERIE: Record<Repeticao, number> = { semanal: 260, mensal: 60, anual: 5 };

/**
 * A n-ésima ocorrência a partir da âncora (n = 0 é a própria âncora).
 * ⚠️ PORTE FIEL de `ocorrencia` em sora-backend/src/services/serieNegocio.js
 * (eval: lib/serie-negocio.eval.mjs compara os dois). O dia do mês é o da
 * âncora: 31/jan → 28/fev → 31/mar.
 */
export function ocorrenciaSerie(ancora: string, rec: Repeticao, n: number): string {
  if (rec === 'semanal') {
    const d = new Date(`${ancora}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7 * n);
    return d.toISOString().slice(0, 10);
  }
  const [Y, M, D] = ancora.split('-').map(Number);
  const base = new Date(Date.UTC(Y, M - 1 + (rec === 'anual' ? 12 * n : n), 1));
  const y = base.getUTCFullYear(); const m = base.getUTCMonth();
  const d = Math.min(D, new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Venda (ou compra) com ENTRADA + PARCELAS (pedido do Jackson, 24/12/2026):
 * "vendi por 3.000, 500 de entrada e o resto em 10x". Tudo em centavos.
 *
 * As parcelas viram UMA série mensal, e a série copia o mesmo valor em todas.
 * Então elas são iguais, e os centavos que não dividem (sempre menos que
 * `parcelas`) vão para a ENTRADA. Assim entrada + parcelas = total, sempre.
 */
export function planoComEntrada(
  totalCent: number, entradaCent: number, parcelas: number,
): { entrada: number; parcela: number; sobra: number } | { erro: string } {
  if (!(totalCent > 0)) return { erro: 'Informe o valor total.' };
  if (!(entradaCent > 0)) return { erro: 'Informe o valor da entrada.' };
  if (entradaCent >= totalCent) return { erro: 'A entrada precisa ser menor que o valor total.' };
  if (!Number.isInteger(parcelas) || parcelas < 1) return { erro: 'Em quantas parcelas fica o restante?' };
  if (parcelas > MAX_VEZES_SERIE.mensal) return { erro: `Até ${MAX_VEZES_SERIE.mensal} parcelas.` };
  const resto = totalCent - entradaCent;
  const parcela = Math.floor(resto / parcelas);
  if (parcela < 1) return { erro: 'O restante é pequeno demais para tantas parcelas.' };
  const sobra = resto - parcela * parcelas;
  return { entrada: entradaCent + sobra, parcela, sobra };
}

/** Data da última de `vezes` ocorrências (contando a primeira). */
export const fimPorVezes = (ancora: string, rec: Repeticao, vezes: number) =>
  ocorrenciaSerie(ancora, rec, Math.max(1, Math.floor(vezes)) - 1);

/** Quantas ocorrências cabem da âncora até `ate` (inclusive) e a data da última. */
export function vezesAte(ancora: string, rec: Repeticao, ate: string): { vezes: number; ultima: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ancora || '') || !/^\d{4}-\d{2}-\d{2}$/.test(ate || '') || ate < ancora) return null;
  let n = 0;
  while (n < 2000 && ocorrenciaSerie(ancora, rec, n + 1) <= ate) n++;
  return { vezes: n + 1, ultima: ocorrenciaSerie(ancora, rec, n) };
}

/** O lançamento está ligado a uma transação do banco (veio de lá ou foi juntado). */
export const doBanco = (l: Pick<Lancamento, 'transacao_id' | 'origem'>) =>
  !!l.transacao_id || l.origem === 'banco';

// Conta do negócio (caixa nomeada) — migration 095.
export type TipoContaNegocio = 'dinheiro' | 'banco' | 'cartao' | 'outro';
export interface ContaNegocio {
  id:            string;
  empresa_id:    string;
  nome:          string;
  tipo:          TipoContaNegocio;
  saldo_inicial: number;            // CENTAVOS
  cor?:          string | null;
  ativa?:        boolean;
  /** Carteira do banco (Open Finance) que alimenta esta conta — migration 189. */
  wallet_id?:      string | null;
  importar_desde?: string | null;   // YYYY-MM-DD
  /** Vêm do backend quando a conta é ligada ao banco. */
  wallet_nome?:    string | null;
  saldo_banco?:    number | null;   // CENTAVOS — o saldo de verdade
  /** Migration 192: as movimentações da conta ficam fora das finanças PESSOAIS. */
  fora_do_pessoal?: boolean;
  /** Reservas (caixinhas) da conta do banco — FORA do saldo dela. CENTAVOS. */
  reservas?: { total: number; itens: ReservaConta[] } | null;
  /** Migration 193: mostrar essas reservas também na aba Investimentos pessoal. */
  reservas_no_pessoal?: boolean;
}

/** Caixinha/reserva de uma conta do banco (Open Finance). 'saldo' em CENTAVOS. */
export interface ReservaConta {
  id: string;
  nome: string;
  saldo: number;
  indexador?: string | null;
  indexador_pct?: number | null;
  taxa_pre?: number | null;
  periodicidade?: string | null;
}

/** Conta do banco (Open Finance) que pode alimentar uma conta da empresa. */
export interface ContaBancoDisponivel {
  id:          string;
  nome:        string;
  tipo:        string;
  saldo:       number;              // REAIS (é a carteira das finanças)
  motivo:      string | null;       // por que não pode ser ligada (null = pode)
  vinculada_a: string | null;       // id da conta da empresa que já a usa
}

// ── Operação: clientes, produtos e vendas (migration 106) ──────────────────
// ⚠️ Dinheiro sempre em CENTAVOS, como no resto do painel.

export interface ClienteNegocio {
  id:         string;
  empresa_id: string;
  nome:       string;
  telefone?:  string | null;   // só dígitos — é por aqui que a Sora cobra
  email?:     string | null;
  documento?: string | null;
  endereco?:  string | null;
  observacao?: string | null;
  ativo?:     boolean;
}

/** Ficha do cliente: cadastro + quanto ele já rendeu. */
export interface ClienteFicha extends ClienteNegocio {
  resumo: {
    compras:      number;
    total_gasto:  number;
    lucro_gerado: number;
    ticket_medio: number;
    ultima_compra: string | null;
    em_aberto:    number;
  };
  vendas: { id: string; data: string; total: number; custo_total: number; status: string; forma_pagamento?: string | null }[];
}

export interface ProdutoNegocio {
  id:            string;
  empresa_id:    string;
  nome:          string;
  sku?:          string | null;
  codigo_barras?: string | null;
  categoria?:    string | null;
  preco:         number;        // CENTAVOS
  custo:         number;        // CENTAVOS
  unidade?:      string | null; // un, kg, h…
  eh_servico?:   boolean;       // serviço não tem estoque
  estoque_min?:  number | null;
  foto_url?:     string | null;
  ativo?:        boolean;
}

export interface ItemVenda {
  id?:         string;
  produto_id?: string | null;
  nome:        string;          // CONGELADO no momento da venda
  quantidade:  number;
  preco_unit:  number;          // CENTAVOS, congelado
  custo_unit:  number;          // CENTAVOS, congelado
  subtotal:    number;          // CENTAVOS
}

export interface VendaNegocio {
  id:           string;
  empresa_id:   string;
  cliente_id?:  string | null;
  cliente_nome?: string | null;
  data:         string;         // YYYY-MM-DD
  total:        number;
  desconto:     number;
  custo_total:  number;
  forma_pagamento?: string | null;
  status:       'pago' | 'pendente' | 'cancelada';
  vencimento?:  string | null;
  observacao?:  string | null;
  vendedor_id?: string | null;
  conta_id?:    string | null;
  lancamento_id?: string | null;
  itens?:       ItemVenda[];
  cliente?:     { id: string; nome: string; telefone?: string | null } | null;
  /** Quem registrou a venda (Fase 5) — resolvido do lançamento ligado. */
  criado_por_nome?: string | null;
}

// ── Estoque e compras (migration 107) ─────────────────────────────────────

/** Produto na visão de estoque: saldo + o que ele significa. */
export interface ItemEstoque extends ProdutoNegocio {
  estoque_atual:  number;
  valor_estoque:  number;        // CENTAVOS parados neste item
  /** 'zerado' e 'baixo' pedem ações diferentes: repor hoje × entrar no pedido. */
  status:         'ok' | 'baixo' | 'zerado';
  ultima_entrada: string | null;
  ultima_saida:   string | null;
  vendido_90d:    number;
  parado:         boolean;       // tem saldo e não vendeu nos últimos 90 dias
}

export interface ResumoEstoque {
  itens:        number;
  valor_total:  number;
  zerados:      number;
  baixos:       number;
  parados:      number;
  valor_parado: number;          // dinheiro preso no que não gira
  sem_controle: number;          // produtos que ainda não ligaram o controle
}

export interface FornecedorNegocio {
  id:         string;
  empresa_id: string;
  nome:       string;
  telefone?:  string | null;
  email?:     string | null;
  documento?: string | null;
  observacao?: string | null;
  ativo?:     boolean;
}

export interface ItemCompra {
  id?:         string;
  produto_id?: string | null;
  nome:        string;
  quantidade:  number;
  custo_unit:  number;   // CENTAVOS
  subtotal:    number;
}

export interface CompraNegocio {
  id:              string;
  empresa_id:      string;
  fornecedor_id?:  string | null;
  fornecedor_nome?: string | null;
  data:            string;
  total:           number;
  status:          'pedida' | 'recebida' | 'cancelada';
  recebida_em?:    string | null;
  vencimento?:     string | null;
  observacao?:     string | null;
  lancamento_id?:  string | null;
  itens?:          ItemCompra[];
  fornecedor?:     { id: string; nome: string } | null;
}

/** Margem do produto em % (0 quando não dá pra calcular). */
export function margemProduto(p: Pick<ProdutoNegocio, 'preco' | 'custo'>): number {
  if (!p.preco) return 0;
  return Math.round(((p.preco - p.custo) / p.preco) * 1000) / 10;
}

/** Lucro da venda = total (já com desconto) − custo congelado dos itens. */
export function lucroVenda(v: Pick<VendaNegocio, 'total' | 'custo_total'>): number {
  return (v.total || 0) - (v.custo_total || 0);
}

/** Centro de custo (migration 105) — "qual parte do negócio consumiu isto". */
export interface CentroCusto {
  id:         string;
  empresa_id: string;
  nome:       string;
  cor?:       string | null;
  ativo?:     boolean;
}

/**
 * Painel da loja física — resposta de `GET /negocios/indicadores`.
 * ⚠️ Todo valor em CENTAVOS; percentual já vem em base 100 (12.5 = 12,5%).
 */
export interface IndicadoresNegocio {
  mes:              string;         // YYYY-MM
  receita:          number;
  despesa:          number;
  lucro:            number;
  margem:           number;         // %
  ticket_medio:     number;
  vendas_qtd:       number;
  lancamentos_qtd:  number;
  comparativo: {
    receita: number; despesa: number; lucro: number;   // variação % vs mês anterior
    anterior: { receita: number; despesa: number; lucro: number; margem: number };
  };
  a_receber:    PendenteNegocio;
  a_pagar:      PendenteNegocio;
  saldo_contas: number;
  /** Reservas (caixinhas) das contas do banco, FORA do saldo. CENTAVOS. */
  reservas_contas?: number;
  contas:       { id: string; nome: string; tipo: string; saldo: number; reservas?: number }[];
  evolucao:     { mes: string; receita: number; despesa: number; lucro: number }[];
  por_dia:      { dia: string; entrada: number; saida: number }[];
  por_categoria:{ categoria: string; valor: number }[];
  por_forma:    { forma: string; valor: number }[];
}

export interface PendenteNegocio {
  total:       number;
  qtd:         number;
  vencido:     number;
  vencido_qtd: number;
  proximos:    { descricao: string; valor: number; vencimento: string; vencido: boolean }[];
}

export const CATEGORIAS_ENTRADA = [
  { v: 'vendas',    label: 'Vendas',          icone: 'ShoppingBag' },
  { v: 'servicos',  label: 'Serviços',        icone: 'Wrench' },
  { v: 'outros',    label: 'Outras receitas', icone: 'Plus' },
  { v: 'movimentacao', label: 'Movimentação entre contas', icone: 'ArrowLeftRight' },
];

export const CATEGORIAS_SAIDA = [
  { v: 'fornecedor', label: 'Fornecedor',   icone: 'Truck' },
  { v: 'aluguel',    label: 'Aluguel',      icone: 'Home' },
  { v: 'energia',    label: 'Luz / Água',   icone: 'Zap' },
  { v: 'internet',   label: 'Internet',     icone: 'Wifi' },
  { v: 'folha',      label: 'Funcionários', icone: 'Users' },
  { v: 'impostos',   label: 'Impostos',     icone: 'Landmark' },
  { v: 'manutencao', label: 'Manutenção',   icone: 'Wrench' },
  { v: 'marketing',  label: 'Marketing',    icone: 'Megaphone' },
  { v: 'transporte', label: 'Transporte',   icone: 'Car' },
  { v: 'outros',     label: 'Outros',       icone: 'Package' },
  { v: 'movimentacao', label: 'Movimentação entre contas', icone: 'ArrowLeftRight' },
  { v: 'uso_pessoal',  label: 'Uso pessoal / retirada do sócio', icone: 'UserRound' },
];

// ⚠️ Categorias que vêm da CONTA DO BANCO vinculada (migration 189):
//   · 'a_classificar' — o banco não sabe se o Pix foi venda ou fornecedor; a
//     pessoa classifica (não é oferecida pra lançamento digitado).
//   · 'movimentacao' — transferência entre contas, aplicação, pró-labore: mexe
//     no SALDO mas NÃO é receita nem despesa (fora do DRE e dos totais). Mesma
//     regra de services/espelhoContaEmpresa.js no backend.
export const CAT_A_CLASSIFICAR = 'a_classificar';
export const CAT_MOVIMENTACAO = 'movimentacao';
//   · 'uso_pessoal' — gasto da PESSOA pago pela conta da empresa (retirada do
//     sócio): fora do resultado como a movimentação, e, se veio do banco, a
//     transação VOLTA pras finanças pessoais como gasto (o backend cuida —
//     services/espelhoContaEmpresa.js, ajustarPessoalDaConta).
export const CAT_USO_PESSOAL = 'uso_pessoal';
/** Fora do resultado (receita/despesa/DRE), mas mexe no saldo. Espelho do backend. */
export const ehMovimentacao = (l: Pick<Lancamento, 'categoria'>) =>
  l.categoria === CAT_MOVIMENTACAO || l.categoria === CAT_USO_PESSOAL;

export const FORMAS_PAGAMENTO = [
  { v: 'dinheiro',      label: 'Dinheiro' },
  { v: 'pix',           label: 'Pix' },
  { v: 'debito',        label: 'Débito' },
  { v: 'credito',       label: 'Crédito' },
  { v: 'boleto',        label: 'Boleto' },
  { v: 'transferencia', label: 'Transferência' },
];

export const categoriasDe = (tipo: TipoLancamento) =>
  tipo === 'entrada' ? CATEGORIAS_ENTRADA : CATEGORIAS_SAIDA;

export function labelCategoria(tipo: TipoLancamento, v?: string | null): string {
  if (!v) return 'Sem categoria';
  if (v === CAT_A_CLASSIFICAR) return 'A classificar';
  return categoriasDe(tipo).find(c => c.v === v)?.label || v;
}

// ⚠️ Aplicar/resgatar na RESERVA (caixinha) é uma Movimentação — mexe no saldo
// da conta, não é receita nem despesa. O banco já manda as duas linhas
// sozinho ("Dinheiro reservado / Dinheiro retirado Reserva X"); o genérico
// "Movimentação entre contas" só não dizia o que aconteceu. O SENTIDO vem do
// tipo (saída = guardou, entrada = tirou), não das palavras: é o que o banco
// não erra. Só rótulo — categoria, totais e DRE não mudam.
const RE_RESERVA = /reserva|caixinha|cofrinho|porquinho|aplica[cç]|resgate/i;

/** Rótulo da categoria de UM lançamento (reconhece aplicação/resgate da reserva). */
export function labelDoLancamento(l: Pick<Lancamento, 'tipo' | 'categoria' | 'descricao'>): string {
  if (l.categoria === CAT_MOVIMENTACAO && RE_RESERVA.test(l.descricao || '')) {
    return l.tipo === 'saida' ? 'Guardou na reserva' : 'Tirou da reserva';
  }
  return labelCategoria(l.tipo, l.categoria);
}

export function labelForma(v?: string | null): string {
  if (!v) return '';
  return FORMAS_PAGAMENTO.find(f => f.v === v)?.label || v;
}

/** Centavos → "R$ 1.234,56" (a UI usa tabular-nums pra não pular). */
export const fmtCent = (c: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((c || 0) / 100);

/** Totais de um conjunto de lançamentos. Pendentes NÃO entram no caixa
 *  realizado — só contam quando pagos (senão o saldo do dia mente).
 *  ⚠️ Movimentação (transferência/aplicação) fica FORA de entradas e saídas:
 *  é dinheiro mudando de lugar, não resultado. Ela continua no saldo de cada
 *  conta (`saldoPorConta`). */
export function totais(lancs: Lancamento[]) {
  let entradas = 0, saidas = 0, aPagar = 0;
  for (const l of lancs) {
    if (ehMovimentacao(l)) continue;
    if (l.status === 'pendente') {
      if (l.tipo === 'saida') aPagar += l.valor;
      continue;
    }
    if (l.tipo === 'entrada') entradas += l.valor;
    else saidas += l.valor;
  }
  return { entradas, saidas, saldo: entradas - saidas, aPagar };
}

/** Saldo realizado por conta do negócio: saldo_inicial + entradas pagas −
 *  saídas pagas (pendente NÃO conta, igual ao caixa). Retorna, por conta, o
 *  saldo e os totais; inclui uma linha virtual "sem conta" pros lançamentos
 *  antigos/sem conta_id que tenham movimento. */
export function saldoPorConta(lancs: Lancamento[], contas: ContaNegocio[]) {
  const acc = new Map<string, { entradas: number; saidas: number }>();
  const bump = (id: string, l: Lancamento) => {
    const a = acc.get(id) || { entradas: 0, saidas: 0 };
    if (l.tipo === 'entrada') a.entradas += l.valor; else a.saidas += l.valor;
    acc.set(id, a);
  };
  for (const l of lancs) {
    if (l.status !== 'pago') continue;          // só realizado
    bump(l.conta_id || '__sem__', l);
  }
  const linhas = contas.map(c => {
    const a = acc.get(c.id) || { entradas: 0, saidas: 0 };
    // ⚠️ Conta LIGADA ao banco mostra o saldo do banco: o caixa só tem as
    // movimentações desde o vínculo, a soma local não chega no saldo real.
    const saldo = c.wallet_id && c.saldo_banco != null
      ? c.saldo_banco
      : (c.saldo_inicial || 0) + a.entradas - a.saidas;
    return { conta: c, saldo, ...a };
  });
  // "Sem conta" só aparece se houver movimento órfão (não polui quem já organizou).
  const orfao = acc.get('__sem__');
  if (orfao && (orfao.entradas || orfao.saidas)) {
    linhas.push({ conta: null as unknown as ContaNegocio, saldo: orfao.entradas - orfao.saidas, ...orfao });
  }
  return linhas;
}

/** Agrupa por dia (YYYY-MM-DD) preservando a ordem recebida. */
export function porDia(lancs: Lancamento[]): { dia: string; itens: Lancamento[] }[] {
  const mapa = new Map<string, Lancamento[]>();
  for (const l of lancs) {
    if (!mapa.has(l.data)) mapa.set(l.data, []);
    mapa.get(l.data)!.push(l);
  }
  return Array.from(mapa, ([dia, itens]) => ({ dia, itens }));
}
