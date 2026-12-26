// =============================================================================
// SITUAÇÃO DE UMA TRANSAÇÃO NA LISTA — pago, pendente ou "na fatura de X".
//
// Relato de cliente (nov/2026): "lancei uma compra de R$ 1.000 em 5x no cartão;
// a 1ª aparece como PAGA e as outras como PENDENTE". Ele lia "pendente" como
// conta em aberto — e o quadro "Pendentes · a pagar" somava as parcelas.
//
// ⚠️ PARCELA DE CARTÃO NÃO É CONTA A PAGAR. Ela já está no limite do cartão e
// será cobrada DENTRO de uma fatura; quem se paga é a fatura (que tem a própria
// conta: "vai sobrar", Previstos, Pagar fatura). Contá-la como pendente também
// somava em dobro com a fatura pra quem olhasse os dois números.
//
// ⚠️ O `pago` DA PARCELA NÃO MUDA — e isso é decisão. Nas parcelas de cartão,
// `pago = false` com data futura quer dizer "ainda não cobrada nem antecipada":
// é dele que dependem o comando "parcelas" do WhatsApp, o "Antecipar" (painel e
// zap) e a sincronização do banco (`patchReconciliacaoParcela` só anda de false
// pra true). `pago = true` com data futura quer dizer ANTECIPADA. Marcar tudo
// como pago na criação apagaria essa distinção. Por isso a correção é de
// LEITURA: esta função decide o que a tela mostra e o que entra nas somas de
// pendentes, sem tocar no dado.
//
// DEZ/2026 (relato do Cleiton): a regra de novembro cobria só a PARCELA futura.
// A compra comum e a 1ª parcela nascem com `pago = true` (é como o painel, o
// WhatsApp e a importação gravam) e apareciam como "Pago" com a fatura ainda
// aberta. Ele passou a marcar uma por uma como "Pendente", e aí o quadro "a
// pagar" somava as compras ao lado da fatura. Medido: ~14.600 compras de cartão
// como "Pago" e 444 de 38 grupos como "Pendente" desde set/2026.
//
// A regra, pra COMPRA NO CARTÃO (carteira Crédito, Gasto, não transferência):
//   · parcela paga com data futura  → 'pago' (ANTECIPADA: saiu da conta)
//   · previsão que ainda espera     → 'pendente' (conta fixa no cartão ou
//     confirmação                     lançamento avulso marcado pro futuro)
//   · todo o resto                  → 'na_fatura', com a competência da fatura
//                                     em que cai (o mesmo ciclo da visão "Por
//                                     fatura"; 12.881 de 12.881 iguais na base)
// Fora do cartão segue como sempre: `pago` → 'pago', senão 'pendente'.
// ⚠️ 'na_fatura' não afirma que a fatura foi paga: quem diz isso é a fatura.
//
// Rodar: npm run eval:situacao-transacao
// =============================================================================
import { cicloPorFechamento, competenciaDoDiaComHistorico, dataDaFatura, diaNaProximaDe } from './ciclo-fatura';
import { diaDe } from './data-br';

export type Situacao =
  | { tipo: 'pago' }
  | { tipo: 'pendente' }
  /** competencia '' = cartão sem dia de fechamento: não dá pra dizer qual. */
  | { tipo: 'na_fatura'; competencia: string };

type CartaoCiclo = {
  dia_fechamento?: number | null; dia_vencimento?: number | null;
  fechamento_dia_proxima?: boolean | null; of_conta_id?: string | null;
} | null | undefined;

type TxSituacao = {
  pago?: boolean | null;
  tipo?: string | null;
  transferencia?: boolean | null;
  parcela_total?: number | null;
  parcela_num?: number | null;
  data?: string | null;
  of_bill_post_date?: string | null;
  recorrente?: boolean | null;
  recorrencia_id?: string | null;
  observacao?: string | null;
};

/**
 * Em que fatura (competência 'YYYY-MM' do vencimento) cai um dia, neste cartão.
 * É o ciclo que CONTÉM o dia — a mesma conta de `dentroDoCiclo` +
 * `cicloPorCompetencia`. Cartão sem fechamento: mês-calendário (o legado).
 */
export function competenciaDaData(cartao: CartaoCiclo, dia: string): string {
  if (!cartao?.dia_fechamento) return dia.slice(0, 7);
  // Cartão que trocou os dias (migration 250): a fatura do dia pelo histórico.
  const comHist = competenciaDoDiaComHistorico(cartao, dia);
  if (comHist !== undefined) return comHist;
  const [Y, M] = dia.split('-').map(Number);
  // ⚠️ `fimExcl`, não `fim`: com a opção "dia do fechamento vai pra próxima"
  // (migration 200) o próprio dia do fechamento já é da fatura seguinte.
  const op = { diaNaProxima: diaNaProximaDe(cartao) };
  const desteMes = cicloPorFechamento(Y, M - 1, cartao.dia_fechamento, cartao.dia_vencimento, op);
  if (dia < desteMes.fimExcl) return desteMes.competencia;
  return cicloPorFechamento(Y, M, cartao.dia_fechamento, cartao.dia_vencimento, op).competencia;
}

/**
 * A situação que a lista mostra. `cartao` = a carteira de crédito da transação
 * (ou null quando ela é de conta). `hoje` = 'YYYY-MM-DD' em São Paulo.
 */
export function situacaoDaTransacao(t: TxSituacao | null | undefined, cartao: CartaoCiclo | false, hoje: string): Situacao {
  const antigo: Situacao = { tipo: t?.pago ? 'pago' : 'pendente' };
  if (!cartao || t?.tipo !== 'Gasto' || t?.transferencia) return antigo;
  const dia = diaDe(t?.data);
  if (!dia) return antigo;
  const futura = dia > hoje;
  const ehParcela = Number(t?.parcela_total) > 1;
  if (t?.pago) {
    if (futura && ehParcela) return { tipo: 'pago' };        // antecipada
  } else if (!ehParcela && (futura || t?.recorrente || t?.recorrencia_id || /^\[Previsto\]/.test(t?.observacao || ''))) {
    return { tipo: 'pendente' };                             // espera confirmação
  }
  // Parcela futura em cartão sem fechamento: o mês dela, como sempre foi.
  if (!cartao.dia_fechamento && !(futura && ehParcela)) return { tipo: 'na_fatura', competencia: '' };
  return { tipo: 'na_fatura', competencia: competenciaDaData(cartao, dataDaFatura(t) || dia) };
}

/**
 * Dá pra ANTECIPAR (pagar agora, debitando de uma conta)? Só parcela que ainda
 * não foi cobrada — espelho de `parcelaJaCobrada` (backend), a regra do
 * WhatsApp. O botão do painel contava qualquer linha com `pago = false`,
 * inclusive compra comum marcada à mão: debitaria a conta por algo que a fatura
 * também cobra.
 */
export function parcelaAntecipavel(t: TxSituacao | null | undefined, hoje: string): boolean {
  const dia = diaDe(t?.data);
  return t?.pago === false && t?.tipo === 'Gasto' && !!dia && dia > hoje
    && (Number(t?.parcela_total) > 1 || /\(\d+\/\d+\)\s*$/.test(t?.observacao || ''));
}

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "Fatura de dez" (mesmo ano de hoje) · "Fatura de jan/27" (outro ano) · "Na fatura" (sem ciclo). */
export function rotuloNaFatura(competencia: string, hoje: string): string {
  if (!competencia) return 'Na fatura';
  const [Y, M] = competencia.split('-').map(Number);
  const mes = MESES_CURTOS[(M - 1) % 12] || competencia;
  const ano = String(hoje).slice(0, 4) === String(Y) ? '' : `/${String(Y).slice(-2)}`;
  return `Fatura de ${mes}${ano}`;
}

/** Busca a carteira de crédito da transação pelo nome (sem caixa/espaço). */
export function mapaDeCartoes<W extends { tipo?: string | null; nome?: string | null }>(wallets: W[] | null | undefined): Map<string, W> {
  const m = new Map<string, W>();
  for (const w of wallets || []) {
    if (w?.tipo === 'Crédito') m.set(String(w.nome || '').trim().toLowerCase(), w);
  }
  return m;
}

export function cartaoDaTransacao<W>(mapa: Map<string, W>, t: { carteira_nome?: string | null; wallet_nome?: string | null } | null | undefined): W | null {
  return mapa.get(String(t?.carteira_nome || t?.wallet_nome || '').trim().toLowerCase()) || null;
}
