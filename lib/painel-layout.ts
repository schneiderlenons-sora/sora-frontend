// =============================================================================
// PAINEL PERSONALIZADO: quais cards, em que ordem e de que tamanho.
//
// Pedido do dono (19/12/2026): montar o dashboard como se montam os widgets do
// celular. Computador e celular têm arrumações SEPARADAS: o que cabe lado a
// lado numa tela não cabe na outra, e arrumar uma não pode bagunçar a outra.
//
// ⚠️ NÃO EXISTE BURACO. Em vez de posição livre (que no celular vira vão e card
//    em cima de card), a pessoa dá a ORDEM e o TAMANHO, e `empacotar` monta as
//    linhas: o que sobra de uma linha é repartido entre os cards dela.
// ⚠️ O card de boas-vindas não está na lista: ele é fixo, abre a primeira linha
//    e traz o olho, o "Nova transação" e o "Personalizar". No computador ele
//    conta `VAO_HERO` colunas e cresce com a sobra.
// ⚠️ Um id desconhecido (card aposentado, ou versão mais nova em outro aparelho)
//    é ignorado na leitura. Card NOVO não entra sozinho no painel de quem já
//    personalizou: aparece na galeria.
//
// Puro: `npm run eval:painel`. Forma gravada: `users.dash_layout` (migration 232).
// =============================================================================

export type Tela = 'pc' | 'cel';
export type Tamanho = 'p' | 'm' | 'g';
export type ItemPainel = { id: IdCard; t: Tamanho };
export type LayoutPainel = { v: 1; pc?: ItemPainel[]; cel?: ItemPainel[] };
export type GrupoCard = 'dinheiro' | 'planejar' | 'rotina';

export const COLUNAS: Record<Tela, number> = { pc: 12, cel: 2 };
export const VAO_HERO = 6;

type Vaos = Partial<Record<Tamanho, number>>;
export type CardInfo = {
  nome: string;
  descricao: string;
  grupo: GrupoCard;
  /** Desenho da miniatura na galeria. */
  forma: 'numero' | 'barra' | 'lista' | 'grafico' | 'anel' | 'quadro';
  /** Colunas por tamanho. Só os tamanhos listados existem pra este card. */
  pc: Vaos;
  cel: Vaos;
  /** Só aparece pra quem tem o recurso. */
  precisa?: 'grow' | 'investimentos';
};

const NUMERO = { pc: { p: 3, m: 4, g: 6 }, cel: { p: 1, g: 2 } };
const BLOCO = { pc: { p: 4, m: 6, g: 12 }, cel: { g: 2 } };
const CURTO = { pc: { p: 3, m: 6 }, cel: { p: 1, g: 2 } };

export const CARDS = {
  saldo:       { nome: 'Saldo em contas',     descricao: 'Quanto você tem em todas as contas', grupo: 'dinheiro', forma: 'barra', ...NUMERO },
  receitas:    { nome: 'Receitas',            descricao: 'O que entrou no mês', grupo: 'dinheiro', forma: 'numero', ...NUMERO },
  despesas:    { nome: 'Despesas sem cartão', descricao: 'O que saiu direto das contas', grupo: 'dinheiro', forma: 'numero', ...NUMERO },
  cartao:      { nome: 'Gasto no cartão',     descricao: 'As compras do mês no crédito', grupo: 'dinheiro', forma: 'barra', ...NUMERO },
  // Fora do padrão de propósito (dez/2026): quem quer, adiciona pela galeria.
  prox_faturas: { nome: 'Próximas faturas',   descricao: 'A soma das faturas a pagar', grupo: 'dinheiro', forma: 'barra', ...NUMERO },
  gastos:      { nome: 'Gastos do mês',       descricao: 'Contas e cartão somados', grupo: 'dinheiro', forma: 'grafico', ...NUMERO },
  sobra:       { nome: 'Sobra do mês',        descricao: 'Receitas menos gastos', grupo: 'dinheiro', forma: 'numero', ...NUMERO },
  comparacao:  { nome: 'Mês anterior',        descricao: 'Quanto mudou de um mês para o outro', grupo: 'dinheiro', forma: 'numero', ...NUMERO },
  maior:       { nome: 'Maior gasto',         descricao: 'A categoria que mais pesou', grupo: 'dinheiro', forma: 'numero', ...NUMERO },
  fluxo:       { nome: 'Gastos por dia',      descricao: 'O gráfico do mês, dia a dia', grupo: 'dinheiro', forma: 'grafico', pc: { p: 6, m: 8, g: 12 }, cel: { g: 2 } },
  categorias:  { nome: 'Principais gastos',   descricao: 'As categorias com mais peso', grupo: 'dinheiro', forma: 'lista', ...BLOCO },
  recentes:    { nome: 'Transações recentes', descricao: 'Os últimos lançamentos', grupo: 'dinheiro', forma: 'lista', pc: { m: 6, g: 12 }, cel: { g: 2 } },
  livre:       { nome: 'Ainda posso gastar',  descricao: 'O que resta do seu limite do mês', grupo: 'planejar', forma: 'anel', ...CURTO },
  a_pagar:     { nome: 'Contas a pagar',      descricao: 'O que ainda vence neste mês', grupo: 'planejar', forma: 'lista', ...BLOCO },
  faturas:     { nome: 'Faturas',             descricao: 'A fatura atual de cada cartão', grupo: 'planejar', forma: 'lista', ...BLOCO },
  limites:     { nome: 'Limites',             descricao: 'As categorias mais perto do teto', grupo: 'planejar', forma: 'barra', ...BLOCO },
  metas:       { nome: 'Metas',               descricao: 'Quanto falta para cada objetivo', grupo: 'planejar', forma: 'barra', ...BLOCO },
  dividas:     { nome: 'Dívidas',             descricao: 'Quanto falta e a próxima parcela', grupo: 'planejar', forma: 'numero', ...CURTO },
  patrimonio:  { nome: 'Patrimônio',          descricao: 'Contas, caixinhas e investimentos', grupo: 'planejar', forma: 'barra', precisa: 'investimentos', ...CURTO },
  habitos:     { nome: 'Hábitos de hoje',     descricao: 'Marque sem sair do painel', grupo: 'rotina', forma: 'lista', precisa: 'grow', pc: { p: 4, m: 5, g: 6 }, cel: { g: 2 } },
  eventos:     { nome: 'Próximos eventos',    descricao: 'O que vem na sua agenda', grupo: 'rotina', forma: 'lista', precisa: 'grow', ...BLOCO },
  tarefas:     { nome: 'Tarefas',             descricao: 'Quantas ainda faltam', grupo: 'rotina', forma: 'numero', precisa: 'grow', ...CURTO },
  bem_estar:   { nome: 'Bem-estar',           descricao: 'Como você está hoje', grupo: 'rotina', forma: 'numero', precisa: 'grow', ...CURTO },
  // Opcional (pedido do dono, 31/12): o quadro EM PÉ da aba Metas de vida, do jeito que foi montado. É alto (9:16).
  mapa:        { nome: 'Quadro dos sonhos',   descricao: 'O seu quadro em pé, como você montou', grupo: 'rotina', forma: 'quadro', precisa: 'grow', pc: { p: 3, m: 4 }, cel: { g: 2 } },
} satisfies Record<string, CardInfo>;

export type IdCard = keyof typeof CARDS;
export const IDS = Object.keys(CARDS) as IdCard[];
export const info = (id: IdCard): CardInfo => CARDS[id];

const i = (id: IdCard, t: Tamanho): ItemPainel => ({ id, t });

/** O painel de quem nunca personalizou. */
export const PADRAO: Record<Tela, ItemPainel[]> = {
  pc: [
    i('habitos', 'm'),
    i('saldo', 'p'), i('receitas', 'p'), i('despesas', 'p'), i('cartao', 'p'),
    i('fluxo', 'm'), i('eventos', 'p'),
    i('tarefas', 'm'), i('bem_estar', 'm'),
    i('categorias', 'g'),
    i('recentes', 'g'),
  ],
  cel: [
    i('saldo', 'p'), i('gastos', 'p'),
    i('comparacao', 'p'), i('maior', 'p'),
    i('habitos', 'g'),
    i('receitas', 'g'),
    i('despesas', 'p'), i('cartao', 'p'),
    i('fluxo', 'g'),
    i('eventos', 'g'),
    i('tarefas', 'p'), i('bem_estar', 'p'),
    i('categorias', 'g'),
    i('recentes', 'g'),
  ],
};
/** Sem o Grow não há hábitos ao lado das boas-vindas: o gráfico sobe. */
const PADRAO_PC_SEM_GROW: ItemPainel[] = [
  i('fluxo', 'p'),
  i('saldo', 'p'), i('receitas', 'p'), i('despesas', 'p'), i('cartao', 'p'),
  i('categorias', 'g'),
  i('recentes', 'g'),
];

export type Recursos = { grow: boolean; investimentos: boolean };
export const disponivel = (id: IdCard, r: Recursos) => {
  const p = info(id).precisa;
  return !p || r[p];
};

/** Tamanhos que o card aceita naquela tela, do menor pro maior. */
export function tamanhosDe(id: IdCard, tela: Tela): Tamanho[] {
  return (['p', 'm', 'g'] as Tamanho[]).filter((t) => info(id)[tela][t]);
}
/** O tamanho pedido, ou o mais próximo que existe. */
function ajustarTamanho(id: IdCard, tela: Tela, t: unknown): Tamanho {
  const ts = tamanhosDe(id, tela);
  if (ts.includes(t as Tamanho)) return t as Tamanho;
  return t === 'p' ? ts[0] : ts[ts.length - 1];
}
export function proximoTamanho(item: ItemPainel, tela: Tela): Tamanho {
  const ts = tamanhosDe(item.id, tela);
  return ts[(ts.indexOf(ajustarTamanho(item.id, tela, item.t)) + 1) % ts.length];
}

export function padraoDe(tela: Tela, r: Recursos): ItemPainel[] {
  const base = tela === 'pc' && !r.grow ? PADRAO_PC_SEM_GROW : PADRAO[tela];
  return base.filter((x) => disponivel(x.id, r));
}

/** O que a tela desenha: a lista gravada, sem o que não existe ou não pode. */
export function itensDe(layout: LayoutPainel | null | undefined, tela: Tela, r: Recursos): ItemPainel[] {
  const gravada = layout?.[tela];
  if (!Array.isArray(gravada)) return padraoDe(tela, r);
  const vistos = new Set<string>();
  const out: ItemPainel[] = [];
  for (const x of gravada) {
    if (!x || !(x.id in CARDS) || vistos.has(x.id) || !disponivel(x.id, r)) continue;
    vistos.add(x.id);
    out.push({ id: x.id, t: ajustarTamanho(x.id, tela, x.t) });
  }
  return out;
}

export type Encaixe = { vao: number; linha: number };
/**
 * Monta as linhas. Devolve o vão de cada item (e o do hero) já esticado, de modo
 * que toda linha soma exatamente as colunas da tela.
 */
export function empacotar(itens: ItemPainel[], tela: Tela): { hero: number; itens: Encaixe[]; linhas: number } {
  const cols = COLUNAS[tela];
  // No celular as boas-vindas ocupam a largura inteira, sempre.
  const todos = [tela === 'pc' ? VAO_HERO : cols, ...itens.map((x) => info(x.id)[tela][ajustarTamanho(x.id, tela, x.t)] || cols)];
  const vaos: Encaixe[] = [];
  let linha = 0;
  let ini = 0;
  let soma = 0;
  const fechar = (fim: number) => {
    let sobra = cols - soma;
    // Um a um, do primeiro ao último: 3+3+3 vira 4+4+4, 6+5 vira 7+5.
    for (let k = 0; sobra > 0; k += 1, sobra -= 1) vaos[ini + (k % (fim - ini))].vao += 1;
  };
  todos.forEach((v, n) => {
    if (soma + v > cols) { fechar(n); linha += 1; ini = n; soma = 0; }
    vaos.push({ vao: v, linha });
    soma += v;
  });
  fechar(todos.length);
  return { hero: vaos[0].vao, itens: vaos.slice(1), linhas: linha + 1 };
}

/** Tira de onde está e põe no índice pedido. */
export function mover<T>(lista: T[], de: number, para: number): T[] {
  if (de === para || de < 0 || de >= lista.length) return lista;
  const l = [...lista];
  const [x] = l.splice(de, 1);
  l.splice(Math.max(0, Math.min(para, l.length)), 0, x);
  return l;
}

export const iguais = (a: ItemPainel[], b: ItemPainel[]) =>
  a.length === b.length && a.every((x, n) => x.id === b[n].id && x.t === b[n].t);
