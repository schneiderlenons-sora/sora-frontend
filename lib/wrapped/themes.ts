// ─────────────────────────────────────────────────────────────────────────
// Sora Wrapped — temas (dez/2026, redesenho).
//
// Cada slide é um CAMPO DE COR CHAPADO (duotone de cartaz) + uma forma
// geométrica grande que se mexe. Nada de degradê de três cores: a cor sólida
// lê melhor no story e cada slide fica com cara própria.
//
//   bg    fundo
//   ink   texto (sempre ≥ 4,5:1 sobre o bg)
//   dim   texto secundário (ink com transparência)
//   pop   a cor das formas e dos destaques
//   dark  fundo escuro? (decide grão e sombras)
// ─────────────────────────────────────────────────────────────────────────

export type WrappedTheme = {
  id: string;
  bg: string;
  ink: string;
  dim: string;
  pop: string;
  /** Segunda cor das formas (contorno, sombra de cor). */
  pop2: string;
  dark: boolean;
};

const t = (o: WrappedTheme) => o;

export const THEMES = {
  // ── Finanças (verde Sora + parceiros quentes) ──
  jade:      t({ id: 'jade',      bg: '#0B3B24', ink: '#F1FFF5', dim: 'rgba(241,255,245,0.66)', pop: '#61D17B', pop2: '#C8F560', dark: true }),
  lima:      t({ id: 'lima',      bg: '#C8F560', ink: '#0B2414', dim: 'rgba(11,36,20,0.66)',    pop: '#0B3B24', pop2: '#61D17B', dark: false }),
  ameixa:    t({ id: 'ameixa',    bg: '#2A0E3D', ink: '#F7EEFF', dim: 'rgba(247,238,255,0.64)', pop: '#C79BFF', pop2: '#FF8FC8', dark: true }),
  tangerina: t({ id: 'tangerina', bg: '#FF6B35', ink: '#1C0A02', dim: 'rgba(28,10,2,0.66)',     pop: '#FFE3D3', pop2: '#2A0E3D', dark: false }),
  eletrico:  t({ id: 'eletrico',  bg: '#1238FF', ink: '#F2F5FF', dim: 'rgba(242,245,255,0.68)', pop: '#9FF0FF', pop2: '#C8F560', dark: true }),
  chiclete:  t({ id: 'chiclete',  bg: '#FF8FC8', ink: '#2B0718', dim: 'rgba(43,7,24,0.66)',     pop: '#2B0718', pop2: '#FFE3D3', dark: false }),
  noite:     t({ id: 'noite',     bg: '#071A10', ink: '#F1FFF5', dim: 'rgba(241,255,245,0.6)',  pop: '#61D17B', pop2: '#C8F560', dark: true }),
  // ── Grow (violeta da casa + parceiros) ──
  violeta:   t({ id: 'violeta',   bg: '#3B0F8C', ink: '#F4EEFF', dim: 'rgba(244,238,255,0.66)', pop: '#D9C8FF', pop2: '#FF8FC8', dark: true }),
  lavanda:   t({ id: 'lavanda',   bg: '#D9C8FF', ink: '#250A5C', dim: 'rgba(37,10,92,0.66)',    pop: '#6D28D9', pop2: '#FF6B35', dark: false }),
  coral:     t({ id: 'coral',     bg: '#FF7A59', ink: '#2A0A00', dim: 'rgba(42,10,0,0.66)',     pop: '#FFE0D6', pop2: '#3B0F8C', dark: false }),
  menta:     t({ id: 'menta',     bg: '#9EF0C4', ink: '#062A17', dim: 'rgba(6,42,23,0.66)',     pop: '#0E7A45', pop2: '#3B0F8C', dark: false }),
  meianoite: t({ id: 'meianoite', bg: '#140733', ink: '#F4EEFF', dim: 'rgba(244,238,255,0.6)',  pop: '#B794FF', pop2: '#FF8FC8', dark: true }),
};

// ─── Modelo de slide ────────────────────────────────────────────────────
export type SlideBase = {
  theme: WrappedTheme;
  /** Quanto o slide fica na tela no autoplay (ms). Padrão: 6500. */
  duracao?: number;
};

export type ItemRanking = { nome: string; valorTexto: string; pct: number; emoji?: string };

export type Slide =
  | (SlideBase & { tipo: 'cover'; kicker: string; titulo: string; sub: string; selo: string })
  | (SlideBase & { tipo: 'numero'; label: string; valor: number; dinheiro?: boolean; sufixo?: string; sub?: string; delta?: number | null; emoji?: string })
  | (SlideBase & { tipo: 'frase'; antes?: string; destaque: string; depois?: string; sub?: string; emoji?: string })
  | (SlideBase & { tipo: 'ranking'; label: string; itens: ItemRanking[] })
  | (SlideBase & { tipo: 'ritmo'; label: string; serie: { rotulo: string; total: number }[]; picoIndice: number | null; picoTexto?: string; sub?: string })
  | (SlideBase & { tipo: 'calendario'; label: string; valor: number; sufixo: string; sub: string; inicio: string; fim: string; ativos: string[]; anual: boolean })
  | (SlideBase & { tipo: 'lista'; label: string; titulo: string; itens: { emoji: string; texto: string }[]; sub?: string })
  | (SlideBase & { tipo: 'persona'; label: string; nome: string; sub: string; emoji: string; tracos: string[] })
  | (SlideBase & { tipo: 'final'; titulo: string; sub: string; persona?: { emoji: string; nome: string }; resumo: { label: string; valor: string }[] });

export type WrappedDeck = {
  marca: string;        // "Finanças" | "Grow"
  produto: 'financas' | 'grow';
  periodoLabel: string; // "Novembro 2026" | "2026"
  /** Moeda base do grupo (Finanças). Ausente = real. */
  moeda?: string | null;
  slides: Slide[];
};
