// ─────────────────────────────────────────────────────────────────────────────
// AS CHAVES DO SWR — nomeiam o DADO, nunca a PÁGINA.
//
// ⚠️ ESTE ARQUIVO EXISTE POR CAUSA DE UM PROBLEMA MEDIDO. Cada aba batizava a
// própria chave com o prefixo dela (`tx:`, `rel:`, `cat:`, `lim:`, `prev:`,
// `cart:`, `contas:`), então a MESMA requisição tinha um nome diferente em cada
// tela. O SWR deduplica por chave — logo, ele não tinha como saber que eram a
// mesma coisa:
//
//   api.wallets.listar(phone)          → 5 chaves diferentes
//   api.transacoes.resumo(phone, mes)  → 6 chaves diferentes
//   api.categorias.listar(phone)       → 3 chaves diferentes
//   api.limites.listar(phone, mes)     → 3 chaves diferentes
//   api.wallets.faturas(phone, 0)      → 4 chaves diferentes
//
// Duas consequências, as duas medidas num celular emulado (CPU 4×):
//
//   1. Abrir o dashboard fazia 14 chamadas ao Render das quais **9 eram
//      duplicatas exatas** (64%) — `resumo?mes` saía 3×, `transacoes?limit=500`
//      saía 2×, `wallets` 2×, `categorias` 2×. Só o aquecimento das "3 abas
//      mais usadas" já disparava a mesma URL três vezes com nomes diferentes.
//
//   2. Nenhuma aba reaproveitava o cache da outra. Ir de /transacoes pra
//      /categorias refazia o resumo do mês que acabara de chegar. Era esta a
//      causa do relato "toda vez que clico em outra aba tem que carregar".
//
// A REGRA: a chave é formada pelo que muda a RESPOSTA (telefone, mês, filtro,
// limite) e por nada mais. Duas telas que pedem o mesmo dado passam a compartilhar
// a mesma linha do cache — a segunda abre instantânea, sem rede.
//
// ⚠️ AO CRIAR UM useApi NOVO, USE DAQUI. Inventar uma chave com o prefixo da
// página traz o problema de volta, e ele é invisível: tudo funciona, só fica
// lento. Se o dado ainda não tem entrada aqui, adicione uma.
//
// ⚠️ PARÂMETRO QUE MUDA A RESPOSTA TEM DE ENTRAR NA CHAVE. O contrário deste
// bug é igualmente ruim: duas telas compartilharem uma chave enquanto pedem
// dados diferentes faz uma exibir o dado da outra. Por isso `mes`, `criadoPor`,
// `limit`, `arquivadas` e `offset` são explícitos nas assinaturas.
// ─────────────────────────────────────────────────────────────────────────────

const T = 'todos';

export const chave = {
  /** `api.wallets.listar(phone)` */
  wallets: (p: string) => `d:wallets:${p}`,

  /** `api.categorias.listar(phone)` */
  categorias: (p: string) => `d:cats:${p}`,

  /** `api.recorrencias.listar(phone)` */
  recorrencias: (p: string) => `d:rec:${p}`,

  /** `api.dividas.listar(phone)` */
  dividas: (p: string) => `d:div:${p}`,

  /** `api.grupos.membros(grupoId)` — por GRUPO, não por telefone. */
  membros: (grupoId: string) => `d:membros:${grupoId}`,

  /** `api.wallets.faturas(phone, offset)` — offset navega FATURAS, não meses. */
  faturas: (p: string, offset = 0) => `d:faturas:${p}:${offset}`,
  /** `api.wallets.faturasHistorico(phone, de, ate)` — o gráfico da aba Cartões. */
  faturasHistorico: (p: string, de: number, ate: number) => `d:faturas:hist:${p}:${de}:${ate}`,

  /** `api.divisoes.lista()` — Transações → Divididos (todas as pessoas). */
  divididos: (p: string) => `d:divididos:${p}`,

  /** `api.limites.listar(phone, mes)` */
  limites: (p: string, mes: string) => `d:limites:${p}:${mes}`,

  /** `api.limites.ano(phone, ano)` — os 12 meses do orçamento anual. */
  limitesAno: (p: string, ano: string) => `d:limites-ano:${p}:${ano}`,
  /** `api.limites.renda(phone)` — a divisão da renda do mês corrente. */
  limitesRenda: (p: string) => `d:limites-renda:${p}`,
  /** `api.consultor.estado()` — saldo de créditos e a conversa (da pessoa, não do grupo). */
  consultor: () => 'd:consultor',

  /** `api.transacoes.resumo(phone, mes, { criado_por })` */
  resumo: (p: string, mes: string, criadoPor?: string) =>
    `d:resumo:${p}:${mes}:${criadoPor || T}`,

  /** `api.transacoes.analise(phone, mes, { criado_por })` */
  analise: (p: string, mes: string, criadoPor?: string) =>
    `d:analise:${p}:${mes}:${criadoPor || T}`,
  /** `api.transacoes.comprometido(phone, mes)` */
  comprometido: (p: string, mes: string) => `d:comprometido:${p}:${mes}`,
  /** `api.transacoes.anual(phone, ano, { criado_por })` */
  anual: (p: string, ano: number | string, criadoPor?: string) =>
    `d:anual:${p}:${ano}:${criadoPor || T}`,

  /**
   * `api.previstos.ocorrencias(phone, ymHoje, somarMeses(ymHoje, 3))`.
   * ⚠️ A janela de competências é FIXA (mês corrente + 3) justamente pra a
   * chave só depender do mês: quem usar esta chave tem de pedir a mesma janela.
   */
  ocorrencias: (p: string, ymHoje: string) => `d:ocorrencias:${p}:${ymHoje}`,

  /** `api.transacoes.conciliaveis(phone)` — previsto manual × cobrança igual do banco. */
  conciliaveis: (p: string) => `d:conciliaveis:${p}`,

  /** `api.transacoes.transferenciasSugeridas(phone)` — par saída × entrada entre contas. */
  transferenciasSugeridas: (p: string) => `d:transf-sugeridas:${p}`,

  /** `api.transacoes.pagamentosFaturaSugeridos(phone)` — saída de conta × fatura em aberto. */
  pagamentosFaturaSugeridos: (p: string) => `d:pagfat-sugeridos:${p}`,

  /** `api.transacoes.listar(phone, { mes, limit, criado_por, arquivadas })` */
  transacoes: (
    p: string,
    o: { mes?: string; limit: number; criadoPor?: string; arquivadas?: boolean },
  ) => `d:tx:${p}:${o.mes || 'tudo'}:${o.limit}:${o.criadoPor || T}:${o.arquivadas ? 'arq' : 'nrm'}`,
};
