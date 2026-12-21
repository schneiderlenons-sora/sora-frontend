// =============================================================================
// Divisão da renda em potes — o que a tela usa (aba Limites → "Pela renda").
//
// ⚠️ O CÁLCULO É DO BACKEND (sora-backend/src/services/divisaoRenda.js, com
// eval). Aqui só tem o que a tela precisa ANTES de salvar: os modelos prontos,
// as cores e a soma pra dizer "faltam 5%". Quem decide se o plano vale é o
// `limparPlano` de lá — a tela só evita mandar o que ele vai recusar.
// =============================================================================
import { createElement } from 'react';
import {
  ShoppingCart, Home, Plane, TrendingUp, PiggyBank, Umbrella, Heart,
  GraduationCap, Car, Gift, Sparkles, Shield, type LucideIcon, type LucideProps,
} from 'lucide-react';

export type TipoPote = 'gasto' | 'guardar';

export interface Pote {
  id: string;
  nome: string;
  tipo: TipoPote;
  /** Porcentagem (modo 'pct') ou dinheiro (modo 'valor'). */
  valor: number;
  categorias: string[];
  /** Recebe os gastos que não estão em nenhum outro pote. */
  resto?: boolean;
  cor?: string | null;
  icone?: string | null;
}

export interface PoteDoMes extends Pote {
  planejado: number;
  pct_renda: number;
  usado: number;
  pct_usado: number;
  restante: number;
  detalhe: { categoria: string; total: number }[];
}

export interface DivisaoDoMes {
  modo: 'pct' | 'valor';
  base: 'automatica' | 'fixa';
  renda_fixa: number | null;
  alerta_ativo: boolean;
  renda: { valor: number; receitas: number; a_receber: number; aproximado: boolean };
  potes: PoteDoMes[];
  distribuido: number;
  sem_pote: number;
  fora: { total: number; categorias: { categoria: string; total: number }[] };
}

export interface PlanoParaSalvar {
  modo: 'pct' | 'valor';
  base: 'automatica' | 'fixa';
  renda_fixa: number | null;
  alerta_ativo: boolean;
  potes: Pote[];
}

// Ordem FIXA (validada no verificador de paleta, claro e escuro): o pote N
// sempre nasce com a cor N. Nenhuma é verde/vermelho de status — estourar é
// dito por ícone + texto, nunca só pela cor.
export const CORES_POTE = ['#3B82F6', '#0D9488', '#D97706', '#8B5CF6', '#EC4899', '#65A30D', '#0EA5E9', '#EA580C'];
/** Nome de cada cor, na mesma ordem (o leitor de tela fala o nome, não o código). */
export const NOMES_COR = ['Azul', 'Verde-azulado', 'Âmbar', 'Violeta', 'Rosa', 'Verde', 'Celeste', 'Laranja'];

export const ICONES_POTE: Record<string, { Icone: LucideIcon; rotulo: string }> = {
  carrinho: { Icone: ShoppingCart, rotulo: 'Compras' },
  casa: { Icone: Home, rotulo: 'Casa' },
  aviao: { Icone: Plane, rotulo: 'Viagem' },
  grafico: { Icone: TrendingUp, rotulo: 'Investimento' },
  cofrinho: { Icone: PiggyBank, rotulo: 'Poupança' },
  'guarda-chuva': { Icone: Umbrella, rotulo: 'Imprevistos' },
  coracao: { Icone: Heart, rotulo: 'Cuidado' },
  estudo: { Icone: GraduationCap, rotulo: 'Estudo' },
  carro: { Icone: Car, rotulo: 'Carro' },
  presente: { Icone: Gift, rotulo: 'Presentes' },
  brilho: { Icone: Sparkles, rotulo: 'Desejos' },
  escudo: { Icone: Shield, rotulo: 'Proteção' },
};

/** O ícone do pote (cai no carrinho se o nome não existir). */
export function IconePote({ icone, ...props }: { icone?: string | null } & LucideProps) {
  return createElement((ICONES_POTE[icone || ''] || ICONES_POTE.carrinho).Icone, props);
}
export const corDoPote = (p: Pick<Pote, 'cor'>, i: number) => p.cor || CORES_POTE[i % CORES_POTE.length];

/** Categorias que a Sora grava nos aportes (investimento e meta). */
export const CATEGORIAS_APORTE = ['Investimentos', 'Metas'];

export const MAX_POTES = 12;

export const novoId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Mesma normalização do backend (`limpaCat`): sem emoji, acento e caixa. */
export function limpaCat(s: string | null | undefined) {
  return (s || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

/** "12,5%" — vírgula, sem zeros sobrando. */
export function fmtPct(n: number) {
  const r = Math.round((Number(n) || 0) * 100) / 100;
  return `${String(r).replace('.', ',')}%`;
}

// ── Modelos prontos ─────────────────────────────────────────────────────────

export type IdModelo = 'cinco' | '503020' | 'livre';

export const MODELOS: { id: IdModelo; titulo: string; texto: string; fatias: { nome: string; pct: number }[] }[] = [
  {
    id: 'cinco',
    titulo: 'Cinco potes',
    texto: 'Gastos do mês, investimentos, viagem, poupança e imprevistos.',
    fatias: [
      { nome: 'Gastos do mês', pct: 50 }, { nome: 'Investimentos', pct: 20 }, { nome: 'Viagem', pct: 15 },
      { nome: 'Poupança', pct: 10 }, { nome: 'Imprevistos', pct: 5 },
    ],
  },
  {
    id: '503020',
    titulo: '50 · 30 · 20',
    texto: 'Metade no essencial, 30% no que você gosta e 20% guardado.',
    fatias: [{ nome: 'Essencial', pct: 50 }, { nome: 'Estilo de vida', pct: 30 }, { nome: 'Guardar', pct: 20 }],
  },
  {
    id: 'livre',
    titulo: 'Do meu jeito',
    texto: 'Comece com dois potes e monte a divisão que fizer sentido pra você.',
    fatias: [{ nome: 'Gastos do mês', pct: 80 }, { nome: 'Guardar', pct: 20 }],
  },
];

const ESSENCIAIS = ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação', 'Família', 'Financeiro'];

/**
 * Monta os potes de um modelo com as categorias que EXISTEM no grupo (nome
 * como está gravado lá, com emoji e tudo). Categoria que não existe fica de
 * fora: o pote não promete medir o que a conta não tem.
 */
export function potesDoModelo(id: IdModelo, cats: { nome: string; parent_id?: string | null }[]): Pote[] {
  const porNome = new Map(cats.map((c) => [limpaCat(c.nome), c.nome]));
  const existentes = (nomes: string[]) => nomes.map((n) => porNome.get(limpaCat(n))).filter(Boolean) as string[];
  const p = (nome: string, valor: number, i: number, o: Partial<Pote> = {}): Pote => ({
    id: novoId() + i, nome, valor, tipo: 'gasto', categorias: [], cor: CORES_POTE[i], ...o,
  });
  if (id === 'cinco') {
    return [
      p('Gastos do mês', 50, 0, { icone: 'carrinho', resto: true }),
      p('Investimentos', 20, 1, { icone: 'grafico', tipo: 'guardar', categorias: ['Investimentos'] }),
      p('Viagem', 15, 2, { icone: 'aviao', categorias: existentes(['Viagem']) }),
      p('Poupança', 10, 3, { icone: 'cofrinho', tipo: 'guardar', categorias: ['Metas'] }),
      p('Imprevistos', 5, 4, { icone: 'guarda-chuva', categorias: existentes(['Outros']) }),
    ];
  }
  if (id === '503020') {
    return [
      p('Essencial', 50, 0, { icone: 'casa', categorias: existentes(ESSENCIAIS) }),
      p('Estilo de vida', 30, 1, { icone: 'brilho', resto: true }),
      p('Guardar', 20, 2, { icone: 'cofrinho', tipo: 'guardar', categorias: [...CATEGORIAS_APORTE] }),
    ];
  }
  return [
    p('Gastos do mês', 80, 0, { icone: 'carrinho', resto: true }),
    p('Guardar', 20, 1, { icone: 'cofrinho', tipo: 'guardar', categorias: [...CATEGORIAS_APORTE] }),
  ];
}

/** O plano salvo de volta em potes editáveis. */
export function potesDoPlano(d: DivisaoDoMes): Pote[] {
  return d.potes.map(({ id, nome, tipo, valor, categorias, resto, cor, icone }) => ({
    id, nome, tipo, valor, categorias: [...(categorias || [])], resto: !!resto, cor, icone,
  }));
}

/** O que impede salvar (espelho das recusas do backend), ou null. */
export function motivoParaNaoSalvar(p: PlanoParaSalvar): string | null {
  if (!p.potes.length) return 'Crie pelo menos um pote.';
  const semNome = p.potes.findIndex((x) => !x.nome.trim());
  if (semNome >= 0) return `Dê um nome ao pote ${semNome + 1}.`;
  if (p.potes.some((x) => !Number.isFinite(x.valor) || x.valor < 0)) return 'Confira o valor dos potes.';
  if (p.base === 'fixa' && !(Number(p.renda_fixa) > 0)) return 'Digite a renda do mês.';
  const soma = p.potes.reduce((s, x) => s + (Number(x.valor) || 0), 0);
  if (p.modo === 'pct') {
    const dif = Math.round((100 - soma) * 100) / 100;
    if (dif > 0) return `Faltam ${fmtPct(dif)} para fechar 100%.`;
    if (dif < 0) return `A soma passou ${fmtPct(-dif)} de 100%.`;
  } else if (soma <= 0) return 'Coloque um valor em pelo menos um pote.';
  return null;
}
