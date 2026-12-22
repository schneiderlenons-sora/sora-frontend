import { ehAjusteSaldo, ehPagamentoFatura, ehPagamentoFaturaLegado } from './categorizar';

// =============================================================================
// RELATÓRIO DO MÊS: o que sai da lista de transações já carregada (calendário,
// maiores gastos, lojas, assinaturas) e a frase que abre a tela. A comparação com
// o mês passado e a previsão vêm do backend (services/analiseMes.js).
//
// ⚠️ `contaComoGasto` é a mesma régua do resumo do mês: sem ela a soma do
//    calendário não fecharia com o total do topo.
// Puro: `npm run eval:relatorio-mes`.
// =============================================================================

export type TxRel = {
  id: string; data: string; valor: number; tipo: string; categoria?: string | null; observacao?: string | null;
  carteira_nome?: string | null; transferencia?: boolean | null; ignorar_em?: unknown;
};

const foraDoMes = (t: TxRel) => !!t.ignorar_em || t.transferencia === true || t.categoria === 'Transferências'
  || ehAjusteSaldo(t.categoria || '') || ehPagamentoFatura(t.categoria || '') || ehPagamentoFaturaLegado(t.categoria || '');
export const contaComoGasto = (t: TxRel) => t.tipo === 'Gasto' && !foraDoMes(t);
export const contaComoReceita = (t: TxRel) => t.tipo === 'Recebimento' && !foraDoMes(t);

const valor = (t: TxRel) => Number(t.valor) || 0;
const diaDe = (t: TxRel) => Number(String(t.data).slice(8, 10)) || 1;
const cent = (n: number) => Math.round(n * 100) / 100;

export type DiaRel = { dia: number; gastos: number; receitas: number; txs: TxRel[] };
/** Todos os dias do mês, com ou sem movimento. `mes` = 'YYYY-MM'. */
export function porDia(txs: TxRel[], mes: string): DiaRel[] {
  const [a, m] = mes.split('-').map(Number);
  const dias: DiaRel[] = Array.from({ length: new Date(a, m, 0).getDate() }, (_, i) => ({ dia: i + 1, gastos: 0, receitas: 0, txs: [] }));
  for (const t of txs) {
    const d = dias[diaDe(t) - 1];
    if (!d || String(t.data).slice(0, 7) !== mes) continue;
    if (contaComoGasto(t)) d.gastos += valor(t);
    else if (contaComoReceita(t)) d.receitas += valor(t);
    else continue;
    d.txs.push(t);
  }
  for (const d of dias) {
    d.gastos = cent(d.gastos); d.receitas = cent(d.receitas);
    d.txs.sort((x, y) => valor(y) - valor(x));
  }
  return dias;
}

export const maioresGastos = (txs: TxRel[], n = 5) =>
  txs.filter(contaComoGasto).sort((a, b) => valor(b) - valor(a)).slice(0, n);

/** Tira a marca interna ("[Recorrente] Aluguel" → "Aluguel"); a parcela 3/12 fica. */
export const semMarca = (obs: string | null | undefined) => String(obs || '').replace(/^\s*(\[[^\]]*\]\s*)+/, '').trim();

/** "[Recorrente] Netflix", "NETFLIX 3/12" e "Netflix" são a mesma loja. */
export function nomeDaLoja(obs: string | null | undefined): string {
  return semMarca(obs)
    .replace(/\s*[-–(]?\s*(parcela\s*)?\d{1,2}\s*(\/|de)\s*\d{1,2}\)?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const chaveLoja = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export type LojaRel = { nome: string; total: number; vezes: number; categoria: string };
export function porLoja(txs: TxRel[]): LojaRel[] {
  const mapa = new Map<string, LojaRel>();
  for (const t of txs) {
    if (!contaComoGasto(t)) continue;
    const nome = nomeDaLoja(t.observacao);
    const k = chaveLoja(nome);
    if (!k) continue;   // sem descrição não há loja
    const l = mapa.get(k) || { nome, total: 0, vezes: 0, categoria: t.categoria || '' };
    l.total = cent(l.total + valor(t));
    l.vezes += 1;
    mapa.set(k, l);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

/** `nomes` = categoria Assinaturas e as filhas dela, em minúsculas. */
export const assinaturasDoMes = (txs: TxRel[], nomes: Set<string>, limpar: (c: string) => string) =>
  porLoja(txs.filter((t) => nomes.has(limpar(t.categoria || '').toLowerCase())));

// ── A frase ──────────────────────────────────────────────────────────────────
export type AnaliseMes = {
  mes: string; mes_anterior: string; em_curso: boolean;
  comparacao: { ate_dia: number | null; gastos: number; gastos_ant: number; receitas: number; receitas_ant: number };
  categorias: { categoria: string; atual: number; anterior: number; diferenca: number }[];
  /** Gasto somado dia a dia. Opcional: resposta guardada de antes de 19/12/2026 não tem. */
  acumulado?: { atual: number[]; anterior: number[] };
  composicao: { fixas: number; parcelas: number; dia_a_dia: number };
  meses: { mes: string; gastos: number; receitas: number; saldo: number }[];
  projecao: null | { total: number; lancado: number; em_aberto: number; em_aberto_qtd: number; dia_a_dia: number; ritmo: number; dias_faltam: number; base: 'historico' | 'mes'; meses_base: number };
};
export type Pedaco = { t: string; forte?: boolean };

const IGUAL = 0.03;   // menos de 3% de diferença é o mesmo mês

export function manchete({ receitas, gastos, emCurso, mesNome }: { receitas: number; gastos: number; emCurso: boolean; mesNome: string }) {
  const saldo = cent(receitas - gastos);
  if (!receitas && !gastos) return { rotulo: `Nada lançado em ${mesNome}`, valor: null as number | null, bom: true };
  if (!receitas) return { rotulo: `Você gastou em ${mesNome}`, valor: gastos, bom: true };
  if (saldo < 0) return { rotulo: emCurso ? 'Os gastos já passaram das receitas em' : `Faltaram em ${mesNome}`, valor: -saldo, bom: false };
  return { rotulo: emCurso ? `Sobram até agora em ${mesNome}` : `Sobraram em ${mesNome}`, valor: saldo, bom: true };
}

/** O que mudou e por quê, contra o MESMO período do mês anterior. */
export function porque(a: AnaliseMes, mesAntNome: string, fmt: (v: number) => string, limpar: (c: string) => string): Pedaco[] {
  const { gastos, gastos_ant, ate_dia } = a.comparacao;
  if (!gastos && !gastos_ant) return [];
  const periodo = ate_dia ? `no mesmo período de ${mesAntNome}` : `em ${mesAntNome}`;
  if (!gastos_ant) return [{ t: `Não há gastos ${periodo} para comparar.` }];
  const dif = cent(gastos - gastos_ant);
  const inicio = ate_dia ? `Até o dia ${ate_dia}, você gastou ` : 'Você gastou ';
  if (Math.abs(dif) < gastos_ant * IGUAL) return [{ t: `${inicio}praticamente o mesmo que ${periodo}.` }];
  const lado = dif > 0 ? 'a mais' : 'a menos';
  const out: Pedaco[] = [{ t: inicio }, { t: `${fmt(Math.abs(dif))} ${lado}`, forte: true }, { t: ` que ${periodo}.` }];
  const culpada = a.categorias.find((c) => Math.sign(c.diferenca) === Math.sign(dif));
  // Só aponta a categoria quando ela explica uma parte de verdade da diferença.
  if (culpada && Math.abs(culpada.diferenca) >= Math.abs(dif) * 0.25) {
    out.push({ t: ' O que mais pesou foi ' }, { t: limpar(culpada.categoria), forte: true }, { t: `, com ${fmt(Math.abs(culpada.diferenca))} ${lado}.` });
  }
  return out;
}

/** O que já sai da conta no mês que vem (backend: services/comprometidoMes.js). */
export type ItemComprometido = {
  data: string; descricao: string; origem: 'fatura' | 'fixa' | 'divida' | 'agendado';
  /** Na moeda do grupo; null = sem valor definido ou sem câmbio. */
  valor: number | null;
  moeda?: string; valor_moeda?: number | null;
  variavel?: boolean; detalhe?: string | null;
  /** Fatura com o ciclo ainda aberto: recebe compras até `fecha`. */
  aberta?: boolean; fecha?: string | null;
};
export type ComprometidoMes = {
  mes: string; total: number;
  por_origem: { fatura: number; fixa: number; divida: number; agendado: number };
  itens: ItemComprometido[]; sem_valor: number; sem_cambio: number; faturas_abertas: number;
};

/** Média dos outros meses com movimento (o mês aberto não entra na própria média). */
export function mediaDosOutros(a: AnaliseMes): { media: number; meses: number } {
  const l = a.meses.filter((m) => m.mes !== a.mes && m.gastos > 0);
  return { media: l.length ? cent(l.reduce((s, m) => s + m.gastos, 0) / l.length) : 0, meses: l.length };
}
