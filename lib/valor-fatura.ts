// =====================================================================
// Quanto uma transação soma NA FATURA do cartão — PORTE FIEL de
// `sora-backend/src/services/valorFatura.js` (que é o CANÔNICO).
//
// Mexeu num, mexa no outro e rode `npm run eval:valor-fatura` nos dois repos.
//
// BUG QUE ISTO CORRIGE (relatado por cliente Nubank, ago/2026): a fatura só
// sabia SOMAR. Todo crédito — estorno, cashback, "Crédito de parcelamento de
// compra" — era DESCARTADO do cálculo, nunca subtraído. Um estorno de R$ 40
// deixava a fatura da Sora R$ 40 maior que a do banco, e o limite comprometido
// nunca voltava.
//
// ⚠️ A REGRA É DELIBERADAMENTE ESTREITA. Só abate quando a linha é
// `Recebimento` **E** `transferencia = true` **E** não é pagamento de fatura.
// Medido na base inteira antes de subir: ZERO linhas existentes mudam de valor.
// Fica de fora de propósito o `Recebimento` com `transferencia = false` em
// carteira de crédito (medidos: 1 "Salário" lançado errado e 8 "📦 Importado"
// de OFX, um deles com cara de pagamento de fatura — abatê-lo contaria em
// dobro com `pagamentos_fatura`).
// =====================================================================

export type TxFatura = {
  tipo?: string | null;
  valor?: number | null;
  /** Valor ORIGINAL quando a carteira não está na moeda base (migration 168). */
  valor_moeda?: number | null;
  categoria?: string | null;
  transferencia?: boolean | null;
  /** "Nao considerar" do usuario (migration 146). 'tudo' sai tambem da fatura. */
  ignorar_em?: string | null;
  /** Descrição do banco: reconhece o pagamento gravado com outra categoria. */
  observacao?: string | null;
  /** A linha veio do Open Finance (só nela a descrição decide o pagamento). */
  of_tx_id?: string | null;
};

const cent = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

/**
 * É a categoria do PAGAMENTO da fatura?
 *
 * Compara sem emoji e sem acento: `'💳 Fatura'` precisa casar igual a
 * `'Fatura'`. Um falso negativo aqui é caro — a linha viraria abatimento e a
 * fatura cairia indevidamente.
 */
export function ehPagamentoFaturaCat(categoria?: string | null): boolean {
  const limpo = String(categoria || '')
    .normalize('NFD').replace(/\p{Diacritic}/gu, '')       // tira acento
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')                     // tira emoji e pontuação
    .toLowerCase().replace(/\s+/g, ' ').trim();
  return limpo === 'fatura' || limpo === 'fatura cartao';
}

// Pagamento da fatura reconhecido pela DESCRIÇÃO do banco, quando a linha foi
// gravada com outra categoria (regra do cliente, "Outros"). RELATO (Breno,
// 14/12/2026): o pagamento com a categoria "Pagamento Cartão de Credito" era
// contado como estorno e a soma da fatura saía R$ 0,00. ESPELHA valorFatura.js.
// ⚠️ FRASES INTEIRAS: "PAGAMENTO CASHBACK TAG" é cashback e continua abatendo.
const RE_PAGAMENTO = /pagamento\s+(da\s+|de\s+)?fatura|pagamento\s+recebido|obrigado\s+pelo\s+pagamento|pagamento\s+(com\s+saldo|on\s*-?\s*line|debito\s+automatico)|\bpagto\b|\bpgto\b/i;

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036F]/g, '');

/** É pagamento da fatura pela DESCRIÇÃO (sem olhar a categoria)? */
export function ehPagamentoPelaDescricao(t?: TxFatura | null): boolean {
  return !!t && t.tipo === 'Recebimento' && RE_PAGAMENTO.test(semAcento(String(t.observacao || '')));
}

/** É pagamento da fatura, pela categoria OU pela descrição? */
export function ehPagamentoDeFatura(t?: TxFatura | null): boolean {
  if (!t || t.tipo !== 'Recebimento') return false;
  return ehPagamentoFaturaCat(t.categoria) || ehPagamentoPelaDescricao(t);
}

/**
 * Quanto esta linha soma na fatura do ciclo.
 *
 *   compra (Gasto)               → +valor
 *   "Fatura anterior" (rollover) → +valor   (é Gasto com transferencia=true)
 *   pagamento da fatura          →  0       (abate via `pagamentos_fatura`,
 *                                            contar aqui seria em dobro)
 *   estorno / cashback / crédito → −valor
 *   qualquer outro Recebimento   →  0       (ver o aviso do topo)
 */
export function valorNaFatura(t?: TxFatura | null): number {
  if (!t) return 0;

  // ⚠️ "Nao considerar EM TUDO" (migration 146) sai TAMBEM da fatura — e o que
  // a tela promete. O escopo 'fluxo' NAO entra aqui: ele tira a linha de
  // receita/despesa e a MANTEM na fatura. ESPELHA services/valorFatura.js.
  if (t.ignorar_em === 'tudo') return 0;

  // ⚠️ NA MOEDA DO CARTÃO, não na do grupo (migration 168). Num grupo em dólar
  //    o cartão em real guarda `valor` em dólar e o original em `valor_moeda`,
  //    e tudo que a fatura compara (total do banco, limite, pagamentos) está em
  //    real. Sem `valor_moeda` (cartão na moeda do grupo) é o `valor`.
  const v = Math.abs(Number(t.valor_moeda ?? t.valor) || 0);

  if (t.tipo === 'Gasto') return v;
  if (t.tipo !== 'Recebimento') return 0;

  // Só crédito RECONHECIDO pelo sync abate. `transferencia` é a flag que o
  // normalize marca em pagamento de fatura E em crédito/estorno; sem ela a
  // linha é um recebimento comum que alguém lançou na carteira do cartão.
  if (t.transferencia !== true) return 0;

  if (ehPagamentoFaturaCat(t.categoria)) return 0;
  // ⚠️ Pela DESCRIÇÃO só na linha que veio do banco: é a mesma que o sync
  // registra como pago. Em cartão manual ela sumiria da conta sem entrar como
  // pagamento (ver valorFatura.js).
  if (t.of_tx_id && ehPagamentoPelaDescricao(t)) return 0;
  return -v;
}

/** Soma a fatura de uma lista já filtrada pelo ciclo. Nunca devolve negativo. */
export function somarFatura(transacoes: (TxFatura | null | undefined)[]): number {
  const total = (transacoes || []).reduce((s, t) => s + valorNaFatura(t), 0);
  return Math.max(0, cent(total));
}

export type PartesDaFatura = {
  /** O que soma (compras e saldo de fatura anterior) e o que desconta. */
  compras: number; qtdCompras: number;
  creditos: number; qtdCreditos: number;
  /** Pagamento da fatura e linhas fora dela: aparecem na lista e não somam. */
  outros: number;
};

/**
 * As linhas da fatura abertas em "compras" e "estornos e créditos", com a MESMA
 * régua da soma: `compras − creditos` é o que as linhas dão na fatura. Em moeda
 * base (`valor`), que é o que cada linha da lista mostra.
 */
export function partesDaFatura(transacoes: (TxFatura | null | undefined)[]): PartesDaFatura {
  const p: PartesDaFatura = { compras: 0, qtdCompras: 0, creditos: 0, qtdCreditos: 0, outros: 0 };
  for (const t of transacoes || []) {
    if (!t) continue;
    const v = valorNaFatura({ ...t, valor_moeda: null });
    if (v > 0) { p.compras += v; p.qtdCompras++; }
    else if (v < 0) { p.creditos -= v; p.qtdCreditos++; }
    else p.outros += Math.abs(Number(t.valor) || 0);
  }
  p.compras = cent(p.compras); p.creditos = cent(p.creditos); p.outros = cent(p.outros);
  return p;
}
