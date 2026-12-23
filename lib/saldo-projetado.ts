// =============================================================================
// SALDO PROJETADO — "com o que ainda vai entrar e sair, como eu termino o mês?"
//
// Pedido de cliente: "saldo + créditos previstos − débitos previstos?". A
// fórmula dele está certa; o cuidado todo está em NÃO CONTAR DUAS VEZES.
//
// ── O que já está no saldo e o que não está ─────────────────────────────────
// Medido no código do cron (`jobs/index.js`) — os 3 modos de conta fixa:
//
//   'lancar'     → no dia do vencimento cria a transação JÁ PAGA e desconta a
//                  carteira. Depois do dia, ela ESTÁ dentro do saldo atual.
//   'prever'     → cria um "[Previsto]" com `pago: false`. ⚠️ Esse insert NÃO
//                  mexe na carteira, então NÃO está no saldo.
//   'nao_lancar' → não cria transação nenhuma. Quem usa esse modo tem Open
//                  Finance, e a cobrança real chega pelo banco.
//
// Por isso a regra é o DIA: item cujo vencimento já passou é tratado como
// resolvido (ou a Sora lançou, ou o banco trouxe); item cujo vencimento ainda
// vem é o que entra na projeção. É a mesma separação "ainda vem × já passou"
// que a listagem de recorrências usa no WhatsApp.
//
// ⚠️ LIMITE CONHECIDO, assumido de propósito: no modo 'prever', uma conta que
// venceu e ainda não foi confirmada fica de fora da projeção, mesmo não estando
// no saldo. Tratar o contrário exigiria casar cada "[Previsto]" com a sua
// recorrência — e não existe `recorrencia_id` em `transacoes` (conferido no
// schema), então o casamento seria por descrição, que é justamente o tipo de
// palpite que já causou bug nesta base. Preferimos subestimar a saída a inventar
// um vínculo.
//
// ⚠️ CARTÃO DE CRÉDITO FICA FORA do saldo de hoje. O saldo de uma carteira de
// crédito representa a FATURA (negativo por definição no Open Finance), não
// dinheiro disponível — somá-lo ao caixa misturaria duas coisas diferentes.
// =============================================================================

export type ItemPrevisto = {
  tipo:            'Gasto' | 'Recebimento';
  valor:           number;
  dia_vencimento:  number;
  // Migration 157. Ausentes = mensal e pra sempre — o caminho de sempre.
  frequencia?:     'semanal' | 'mensal' | 'anual' | 'dias' | null;
  intervalo_dias?: number | null;
  dia_semana?:     number | null;
  mes_vencimento?: number | null;
  data_inicio?:    string | null;
  data_fim?:       string | null;
  /**
   * Vencimento COMPLETO ('YYYY-MM-DD'), quando existe. Vence o dia solto.
   *
   * ⚠️ Recorrência é mensal e o dia basta: "dia 20" é sempre 20 DESTE mês. A
   * fatura do cartão não — o ciclo cruza meses, então ela pode vencer no mês
   * que vem. Reduzida ao dia, uma fatura que vence 13/09 virava "13" e, com
   * hoje = 19, era lida como JÁ VENCIDA: sumia do "ainda sai" e da projeção,
   * mesmo estando a 25 dias de ser paga (caso real relatado).
   */
  venc?:           string;
  valor_variavel?: boolean;
};

export type CarteiraSaldo = {
  /** Ausente em carteira antiga; só 'Crédito' muda o comportamento. */
  tipo?:  string;
  /** A rota devolve `select('*')`, mas o campo é opcional por segurança. */
  saldo?: number;
};

export type SaldoProjetado = {
  /** Soma das carteiras que são dinheiro disponível (crédito fora). */
  saldoHoje:    number;
  /** Receitas que ainda não caíram neste mês. */
  aReceber:     number;
  /** Despesas que ainda não saíram neste mês (fixas + variáveis + dívidas). */
  aPagar:       number;
  /** saldoHoje + aReceber − aPagar */
  projetado:    number;
  /** Há item de valor variável na conta? Então o número é aproximado. */
  aproximado:   boolean;
  /** Quantos itens entraram na projeção (0 = nada a projetar). */
  itens:        number;
};

import { ocorrenciasRestantes } from '@/lib/frequencia-recorrencia';

const cent = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Dia de hoje no fuso de São Paulo — nunca `getDate()` local nem UTC. */
export function diaHojeSP(agora: Date = new Date()): number {
  // `en-CA` dá YYYY-MM-DD, que é fatiável sem ambiguidade de ordem.
  const iso = agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  return parseInt(iso.slice(8, 10), 10);
}

/**
 * O item AINDA VAI ACONTECER neste mês? (ou seja: não venceu ainda)
 *
 * Estava fechado dentro de `calcularSaldoProjetado`. Foi exportado porque a
 * aba Relatórios precisa da MESMA regra pra listar o que ainda vence — e
 * reescrevê-la lá daria duas respostas diferentes pra mesma pergunta em duas
 * telas do mesmo app, que é exatamente o defeito que essa aba tinha.
 *
 * Sem `dia_vencimento` conta como "ainda vem": é o lado conservador pra
 * despesa (assume que ainda vai sair).
 *
 * ⚠️ Com `venc` (data inteira) a comparação é por DATA, não por dia do mês.
 * É o que separa "vence dia 13 deste mês, já passou" de "vence 13 do mês que
 * vem, ainda vem" — sem isso a fatura do mês seguinte sumia da projeção.
 */
export function aindaVemNoMes(i: ItemPrevisto, agora: Date = new Date()): boolean {
  const hojeISO = agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  if (i.venc) return String(i.venc).slice(0, 10) >= hojeISO;
  return !i.dia_vencimento || i.dia_vencimento >= diaHojeSP(agora);
}

/**
 * @param carteiras  wallets do grupo (crédito é ignorado)
 * @param previstos  recorrências ativas do mês
 * @param parcelas   parcela do mês de cada dívida que conta nos previstos
 */
/**
 * Recorrência do banco → `ItemPrevisto`.
 *
 * ⚠️ EXISTE PORQUE AS TELAS ESCOLHIAM CAMPO A CAMPO (`{ tipo, valor,
 * dia_vencimento }`) e, com a migration 157, isso passou a DESCARTAR em
 * silêncio a frequência e a duração: a conta anual entrava em todo mês e a
 * semanal contava uma vez só. Um objeto montado à mão não avisa quando o
 * schema cresce — este mapper avisa, porque só existe um lugar pra corrigir.
 */
export function itemPrevistoDe(r: {
  tipo: 'Gasto' | 'Recebimento'; valor: number; dia_vencimento?: number | null;
  valor_variavel?: boolean | null;
  frequencia?: string | null; dia_semana?: number | null; mes_vencimento?: number | null;
  intervalo_dias?: number | null;
  data_inicio?: string | null; data_fim?: string | null;
}): ItemPrevisto {
  return {
    tipo:           r.tipo,
    valor:          Number(r.valor) || 0,
    dia_vencimento: Number(r.dia_vencimento) || 0,
    valor_variavel: r.valor_variavel ?? undefined,
    frequencia:     (r.frequencia as ItemPrevisto['frequencia']) ?? undefined,
    dia_semana:     r.dia_semana ?? undefined,
    intervalo_dias: r.intervalo_dias ?? undefined,
    mes_vencimento: r.mes_vencimento ?? undefined,
    data_inicio:    r.data_inicio ?? undefined,
    data_fim:       r.data_fim ?? undefined,
  };
}

/**
 * Quantas vezes esta recorrência AINDA cai neste mês (0 = já passou).
 * Mensal continua sendo o sim/não de sempre — ver a nota em
 * `calcularSaldoProjetado`.
 */
export function vezesQueAindaVem(i: ItemPrevisto, agora: Date = new Date()): number {
  if (i.frequencia && i.frequencia !== 'mensal') {
    return ocorrenciasRestantes(i, agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));
  }
  return aindaVemNoMes(i, agora) ? 1 : 0;
}

export function calcularSaldoProjetado(
  carteiras: CarteiraSaldo[],
  previstos: ItemPrevisto[],
  parcelas: ItemPrevisto[] = [],
  agora: Date = new Date(),
): SaldoProjetado {

  const saldoHoje = cent((carteiras || [])
    .filter((c) => c.tipo !== 'Crédito')
    .reduce((s, c) => s + (Number(c.saldo) || 0), 0));

  // A regra de "ainda vem" é a mesma que a aba Relatórios usa pra listar o
  // que ainda vence — por isso mora fora, em `aindaVemNoMes`.
  //
  // ⚠️ Migration 157: quem tem frequência DIFERENTE de mensal não cabe num
  // sim/não. Uma conta semanal cai várias vezes até o fim do mês e uma anual
  // pode não cair nenhuma — a resposta ali é uma CONTAGEM, não um filtro.
  //
  // ⚠️ Mensal (e tudo que não é recorrência — parcela, fatura) continua no
  // caminho ANTIGO, byte a byte: é ele que sabe tratar `venc` (a data
  // inteira), que é como a fatura do cartão entra aqui. Mandar todo mundo
  // pela contagem regrediria a fatura que vence no mês seguinte.
  const todos = [...(previstos || []), ...(parcelas || [])]
    .map((i) => ({ item: i, n: vezesQueAindaVem(i, agora) }))
    .filter((x) => x.n > 0);

  const soma = (tipo: 'Gasto' | 'Recebimento') => cent(todos
    .filter((x) => x.item.tipo === tipo)
    .reduce((s, x) => s + ((Number(x.item.valor) || 0) * x.n), 0));

  const aReceber = soma('Recebimento');
  const aPagar   = soma('Gasto');

  return {
    saldoHoje,
    aReceber,
    aPagar,
    projetado:  cent(saldoHoje + aReceber - aPagar),
    // Variável sem valor definido entra como 0 — o total é estimativa, e a tela
    // precisa dizer isso em vez de fingir precisão.
    aproximado: todos.some((x) => x.item.valor_variavel),
    itens:      todos.length,
  };
}
