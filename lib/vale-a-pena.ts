// =============================================================================
// Aba "Vale a pena?" — tipos, prévia da parcela e as frases do veredito.
//
// ⚠️ A CONTA DE VERDADE É DO BACKEND (sora-backend/src/services/valeAPena.js,
// com o veredito do Oráculo em saudeCompra.js). Aqui só:
//   · `parcelaPrevia` — a prévia que aparece enquanto a pessoa escolhe as
//     parcelas. É PORTE FIEL do `parcelaPrice`/`TAXA_SUPOSTA` de lá, travado
//     pelos mesmos números no eval (lib/vale-a-pena.eval.mjs). O resultado
//     final vem sempre do servidor;
//   · as frases da tela, montadas a partir do que o servidor devolveu.
// Tudo em CENTAVOS.
// =============================================================================

export type FormaVA = 'vista' | 'parcelado' | 'decidir';
export type JurosVA = 'nao' | 'sim' | 'nao_sei';
export type MotivoVA = 'preciso' | 'quero' | 'impulso';
export type Veredito = 'pode' | 'cuidado' | 'nao';

export type CompraVA = {
  forma: 'vista' | 'parcelado';
  preco: number; parcelas: number; parcela: number; totalPago: number;
  juros: number; taxa: number; taxaSuposta: boolean;
};

export type NumerosVA = {
  parcela: number; total: number; parcelas: number; caixa: number;
  renda: number | null; saida: number; folga: number | null;
  limiteDisponivel: number | null; ocupacao: number | null; reservaAlvo: number;
};

export type MetaAtrasada = { id: string | null; titulo: string; icone: string | null; antes: string | null; depois: string | null; meses: number };

export type AnaliseVA = {
  compra: CompraVA;
  tier: 'veredito' | 'parcial' | 'nao_sei';
  veredito: Veredito | null;
  regras: Partial<Record<'ocupacao' | 'todoMesPositivo' | 'reserva' | 'cartao' | 'faturasEmDia' | 'temODinheiro' | 'mesFechaPositivo', boolean>> | null;
  faltando: string[];
  numeros: NumerosVA;
  noCartao: boolean;
  comprometimento: { antes: number; depois: number } | null;
  caixaDepois: number | null;
  mesesDeSobra: number | null;
  metas: MetaAtrasada[];
  /** `jaTem`: o que está nas contas acima da reserva, que já conta pra compra. */
  guardar: { porMes: number; meses: number; quando: string; longe: boolean; jaTem: number } | null;
  ateQuanto: number | null;
  /** Parcelado que não passa, mas o dinheiro já está nas contas acima da reserva. */
  vistaHoje: { economia: number; sobraAcimaDaReserva: number } | null;
  /** Onde cortar pra parcela caber na sobra (services/valeAPena.ondeCortar). Centavos. */
  cortes: { falta: number; total: number; cortes: { nome: string; media: number; corte: number }[] } | null;
};

/** "Me lembra amanhã": vira compromisso de amanhã às 10h na Agenda. Valores em REAIS. */
export type PedidoLembreteVA = { item: string; preco: number; parcelas: number; parcela: number; veredito: Veredito };

export type ResultadoVA = {
  ok: true;
  principal: AnaliseVA;
  alternativa: AnaliseVA | null;
  decidiu: boolean;
  hojeYM: string;
  fontes: { renda: 'fixa' | 'historico' | 'informada' | null; rendaVariacao: number | null; saida: 'historico' | 'compromissos'; cartao: string | null };
};

export type ContextoVA = {
  rendaConhecida: boolean;
  cartoes: { id: string; nome: string; limite: number; livre: number }[];
};

export type PedidoVA = {
  preco: number;               // em REAIS (a rota converte)
  forma: FormaVA;
  parcelas?: number;
  juros?: JurosVA;
  parcelaInformada?: number;   // reais
  cartaoId?: string;           // id, ou 'nenhum' (carnê/financiamento)
  rendaInformada?: number;     // reais
};

// ── Prévia da parcela (porte de valeAPena.js) ───────────────────────────────
export const TAXA_SUPOSTA = 0.03;
export const MAX_PARCELAS = 48;

/** ⚠️ Porte fiel de `parcelaPrice` (valeAPena.js). Sem juros, pra cima. */
export function parcelaPrevia(preco: number, n: number, i: number): number {
  if (n <= 1) return Math.round(preco);
  if (!(i > 0)) return Math.ceil(preco / n);
  return Math.round((preco * i) / (1 - Math.pow(1 + i, -n)));
}

/** A linha que aparece embaixo da escolha das parcelas. */
export function previaParcelamento(precoCent: number, n: number, juros: JurosVA, parcelaInformadaCent: number) {
  if (!(precoCent > 0) || !(n >= 2)) return null;
  if (juros === 'nao') return { parcela: parcelaPrevia(precoCent, n, 0), total: precoCent, suposta: false };
  if (juros === 'sim' && parcelaInformadaCent > 0) {
    return { parcela: parcelaInformadaCent, total: Math.max(precoCent, parcelaInformadaCent * n), suposta: false };
  }
  const p = parcelaPrevia(precoCent, n, TAXA_SUPOSTA);
  return { parcela: p, total: Math.max(precoCent, p * n), suposta: true };
}

// ── Datas ───────────────────────────────────────────────────────────────────
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** '2028-01' → 'jan/2028'. */
export function mesCurto(ym: string | null | undefined): string {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  return `${MESES[m - 1]}/${y}`;
}

/** '2028-01' → 'janeiro de 2028'. */
export function mesLongo(ym: string | null | undefined): string {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  return `${MESES_LONGOS[m - 1]} de ${y}`;
}

/** Último dia do mês ('2028-01' → '2028-01-31'): a data-alvo da meta criada. */
export function ultimoDiaDoMes(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(d).padStart(2, '0')}`;
}

export const pct = (f: number | null | undefined) => `${Math.round((Number(f) || 0) * 100)}%`;

/** 4.5 → "4 meses e meio"; 0.4 → "menos de 1 mês". */
export function duracaoEmMeses(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m)) return '';
  if (m < 0.75) return 'menos de 1 mês';
  const inteiro = Math.floor(m);
  const resto = m - inteiro;
  if (resto >= 0.75) return `${inteiro + 1} meses`.replace(/^1 meses$/, '1 mês');
  const base = inteiro === 1 ? '1 mês' : `${inteiro} meses`;
  return resto >= 0.25 ? `${base} e meio` : base;
}

// ── Frases do veredito ─────────────────────────────────────────────────────
export const TITULO: Record<Veredito, string> = {
  pode: 'Pode comprar.',
  cuidado: 'Cabe, mas aperta.',
  nao: 'Eu não compraria agora.',
};

/**
 * O porquê, em frases curtas. A primeira é a que manda (vai logo abaixo do
 * título); as outras completam. Montadas só com o que o servidor MEDIU.
 */
export function porques(a: AnaliseVA, fmt: (reais: number) => string): string[] {
  const f = (c: number | null | undefined) => fmt((Number(c) || 0) / 100);
  const n = a.numeros;
  const r = a.regras || {};
  const vista = a.compra.forma === 'vista';
  const out: string[] = [];

  if (a.tier !== 'veredito') return out;

  if (a.veredito === 'nao') {
    if (r.temODinheiro === false) out.push(`Hoje você tem ${f(n.caixa)} nas contas, menos que os ${f(a.compra.preco)} da compra.`);
    if (r.cartao === false) out.push(`No cartão, parcelado ocupa ${f(a.compra.totalPago)} do limite de uma vez, e o livre é ${f(n.limiteDisponivel)}.`);
    if (r.todoMesPositivo === false) {
      out.push((n.folga ?? 0) <= 0
        ? `Hoje o que sai por mês (${f(n.saida)}) já passa do que entra (${f(n.renda)}).`
        : `A parcela de ${f(a.compra.parcela)} é maior do que sobra por mês (${f(n.folga)}).`);
    }
  }

  if (a.veredito === 'cuidado' || a.veredito === 'nao') {
    if (r.ocupacao === false && n.ocupacao != null && r.todoMesPositivo !== false) {
      out.push(`A parcela come ${pct(n.ocupacao)} do que sobra por mês. O seguro é até 30%.`);
    }
    if (r.reserva === false) {
      out.push(vista
        ? `Depois dela ficam ${f(a.caixaDepois)} nas contas, menos que 1 mês dos seus gastos (${f(n.reservaAlvo)}).`
        : `Seu dinheiro guardado (${f(n.caixa)}) está abaixo de 1 mês dos seus gastos (${f(n.reservaAlvo)}).`);
    }
    if (r.mesFechaPositivo === false) out.push('Seu mês já fecha no negativo: a compra sairia do dinheiro guardado.');
    if (r.faturasEmDia === false) out.push('Você tem uma fatura vencida em aberto. Quitar ela sai mais barato que qualquer parcela.');
  }

  if (a.veredito === 'pode') {
    out.push(vista
      ? `Depois dela ainda ficam ${f(a.caixaDepois)} nas contas, mais que 1 mês dos seus gastos.`
      : `A parcela usa ${pct(n.ocupacao)} do que sobra por mês e todo mês continua fechando positivo.`);
  }
  return out;
}

/** "fixa" → como a renda foi apurada, dito pra quem lê. */
export function textoFonteRenda(fonte: ResultadoVA['fontes']['renda'], variacao: number | null): string {
  if (fonte === 'fixa') return 'receitas fixas cadastradas';
  if (fonte === 'informada') return 'o valor que você informou agora';
  if (fonte === 'historico') {
    return variacao != null && variacao > 0.2 ? 'o mês mais fraco dos 3 últimos (sua renda varia)' : 'média dos 3 últimos meses';
  }
  return '';
}

export function textoFonteSaida(fonte: ResultadoVA['fontes']['saida']): string {
  return fonte === 'historico' ? 'o que saiu nos 3 últimos meses' : 'contas fixas e parcelas de dívidas';
}
