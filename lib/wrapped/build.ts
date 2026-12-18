// Monta os decks do Wrapped a partir dos dados agregados pelo backend
// (sora-backend/src/routes/wrapped.js + services/wrappedExtras.js).
//
// O dinheiro sai na MOEDA BASE do grupo: o Wrapped vive fora do layout do
// painel (sem MoedaBaseProvider), então a página passa a moeda aqui.
import { formatarDinheiro, simboloMoeda } from '@/lib/moeda';
import { THEMES, type Slide, type WrappedDeck } from './themes';

type Cat = { categoria: string; total: number; pct: number };

/** O que GET /api/wrapped/financas devolve. */
export type DadosFinancas = {
  periodo_label: string; anual: boolean; inicio?: string; fim?: string;
  movimentado: number; receitas: number; gastos: number; economia: number;
  n_lancamentos: number; dias_registrando: number; delta_movimentado_pct: number | null;
  top_categorias?: Cat[]; vilao?: Cat | null;
  maior_gasto?: { valor: number; categoria: string; data?: string } | null;
  ritmo?: { rotulo: string; total: number }[];
  dia_mais_caro?: { rotulo: string; total: number; data?: string } | null;
  dia_semana?: { dia: string; pct: number } | null;
  favorito?: { categoria: string; vezes: number; total: number } | null;
  dias_ativos?: string[]; maior_sequencia?: number;
};

/** O que GET /api/wrapped/grow devolve. */
export type DadosGrow = {
  periodo_label: string; anual: boolean; inicio?: string; fim?: string;
  habitos_concluidos: number; maior_streak: number; tarefas_concluidas: number; humor_medio: number | null;
  top_habitos?: { nome: string; icone?: string; total: number; pct: number }[];
  dias_ativos?: string[];
  estudo?: { minutos: number; sessoes: number; aulas: number } | null;
  treino?: { vezes: number; minutos: number; favorito: string | null } | null;
  metas_concluidas?: { titulo: string; icone?: string }[];
  emocao_top?: { nome: string; vezes: number } | null;
};

export type Fmt = { dinheiro: (n: number) => string; compacto: (n: number) => string };

export function formatadores(moeda?: string | null): Fmt {
  const simbolo = simboloMoeda(moeda);
  return {
    dinheiro: (n) => formatarDinheiro(Math.round(n || 0), moeda, { maximoCasas: 0 }),
    // "R$ 14,8k" / "R$ 980"
    compacto: (n) => {
      n = Math.round(n || 0);
      if (Math.abs(n) >= 1000) {
        const mil = n / 1000;
        const s = Math.abs(mil) >= 100 ? Math.round(mil).toString() : mil.toFixed(1).replace('.', ',').replace(',0', '');
        return `${simbolo} ${s}k`;
      }
      return formatarDinheiro(n, moeda, { maximoCasas: 0 });
    },
  };
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function capa(label: string, anual: boolean) {
  return anual ? { titulo: label, quando: 'seu ano' } : { titulo: label.split(' ')[0], quando: 'seu mês' };
}

/** "05/12" a partir de "2026-12-05". */
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function horas(min: number): { valor: number; sufixo: string } {
  if (min < 90) return { valor: Math.round(min), sufixo: 'min' };
  return { valor: Math.round(min / 6) / 10, sufixo: 'h' };
}

// ─── FINANÇAS ─────────────────────────────────────────────────────────────
export function construirDeckFinance(d: DadosFinancas, moeda?: string | null): WrappedDeck {
  const fmt = formatadores(moeda);
  const c = capa(d.periodo_label, d.anual);
  const slides: Slide[] = [];
  const noPeriodo = d.anual ? 'no ano' : 'no mês';

  slides.push({ tipo: 'cover', theme: THEMES.jade, duracao: 5200, kicker: `${c.quando} com a Sora`, titulo: c.titulo, sub: 'em números', selo: 'Wrapped de Finanças' });

  slides.push({ tipo: 'numero', theme: THEMES.lima, label: 'passaram pelas suas mãos', valor: d.movimentado, dinheiro: true,
    sub: `em ${plural(d.n_lancamentos, 'lançamento', 'lançamentos')} ${noPeriodo}, entre o que entrou e o que saiu.`,
    delta: d.anual ? null : d.delta_movimentado_pct });

  const ritmo: { rotulo: string; total: number }[] = d.ritmo || [];
  if (ritmo.filter((r) => r.total > 0).length >= 3) {
    const pico = d.dia_mais_caro;
    const picoIndice = pico ? ritmo.findIndex((r) => r.rotulo === pico.rotulo) : null;
    slides.push({ tipo: 'ritmo', theme: THEMES.eletrico, label: d.anual ? 'o seu ano, mês a mês' : 'o seu mês, dia a dia', serie: ritmo,
      picoIndice: picoIndice != null && picoIndice >= 0 ? picoIndice : null,
      picoTexto: pico ? (d.anual ? `${MESES[picoIndice ?? 0]} pesou mais: ${fmt.dinheiro(pico.total)}` : `dia ${pico.data ? diaMes(pico.data) : pico.rotulo}: ${fmt.dinheiro(pico.total)}`) : undefined,
      sub: pico ? (d.anual ? 'foi o mês em que mais saiu dinheiro.' : 'foi o seu dia mais caro.') : undefined,
      duracao: 7200 });
  }

  if (d.top_categorias?.length) {
    slides.push({ tipo: 'ranking', theme: THEMES.ameixa, label: 'pra onde o dinheiro foi',
      itens: d.top_categorias.map((x) => ({ nome: x.categoria, valorTexto: fmt.compacto(x.total), pct: x.pct })), duracao: 7500 });
  }

  if (d.favorito) {
    const mesmoQueVilao = d.vilao && d.vilao.categoria === d.favorito.categoria;
    slides.push({ tipo: 'frase', theme: THEMES.tangerina, antes: 'você voltou', destaque: `${d.favorito.vezes} vezes`, depois: `em ${d.favorito.categoria}`,
      sub: mesmoQueVilao
        ? `${fmt.dinheiro(d.favorito.total)} no total. Campeã em frequência e em valor.`
        : `${fmt.dinheiro(d.favorito.total)} no total. Fidelidade é isso.` });
  } else if (d.vilao) {
    slides.push({ tipo: 'frase', theme: THEMES.tangerina, antes: 'a campeã de gastos foi', destaque: d.vilao.categoria,
      sub: `${fmt.dinheiro(d.vilao.total)} ${noPeriodo}, ${d.vilao.pct}% de tudo que saiu.` });
  }

  if (d.dia_semana) {
    slides.push({ tipo: 'frase', theme: THEMES.chiclete, antes: 'o seu dia de gastar é', destaque: d.dia_semana.dia,
      sub: `${d.dia_semana.pct}% dos seus gastos caíram nesse dia da semana.` });
  }

  if (d.maior_gasto) {
    slides.push({ tipo: 'numero', theme: THEMES.noite, label: 'o seu maior gasto de uma vez', valor: d.maior_gasto.valor, dinheiro: true,
      sub: `em ${d.maior_gasto.categoria}${d.maior_gasto.data ? `, no dia ${diaMes(String(d.maior_gasto.data).slice(0, 10))}` : ''}.` });
  }

  if (d.economia > 0) {
    slides.push({ tipo: 'numero', theme: THEMES.lima, label: 'e no fim, sobrou', valor: d.economia, dinheiro: true,
      sub: 'foi o que entrou a mais do que saiu. Isso é controle.' });
  }

  const ativos: string[] = d.dias_ativos || [];
  if (ativos.length > 1 && d.inicio && d.fim) {
    slides.push({ tipo: 'calendario', theme: THEMES.jade, label: 'dias com registro', valor: ativos.length, sufixo: ativos.length === 1 ? 'dia' : 'dias',
      sub: (d.maior_sequencia || 0) > 2 ? `A maior sequência foi de ${d.maior_sequencia} dias seguidos.` : 'Cada bolinha acesa é um dia em que você anotou.',
      inicio: d.inicio, fim: d.fim, ativos, anual: !!d.anual, duracao: 7000 });
  }

  // persona
  const ratio = d.receitas > 0 ? d.economia / d.receitas : 0;
  const persona = ratio >= 0.3
    ? { emoji: '🦅', nome: 'Águia econômica', sub: 'Guardou mais de 30% do que entrou. Voa alto e leve.', tracos: ['guarda muito', 'pensa no futuro', 'não se aperta'] }
    : d.economia > 0
      ? { emoji: '🐜', nome: 'Formiguinha', sub: 'Sobrou no fim. Constância é o seu superpoder.', tracos: ['constante', 'atento', 'no azul'] }
      : { emoji: '🚀', nome: 'Espírito livre', sub: 'Foi intenso. A Sora está aqui pra ajudar a virar o jogo.', tracos: ['vive o agora', 'intenso', 'em virada'] };
  slides.push({ tipo: 'persona', theme: THEMES.ameixa, label: 'o seu perfil', ...persona, duracao: 7000 });

  slides.push({ tipo: 'final', theme: THEMES.lima, titulo: c.titulo, duracao: 12000,
    sub: d.anual ? 'O meu ano em números, com a Sora.' : 'O meu mês em números, com a Sora.',
    persona: { emoji: persona.emoji, nome: persona.nome },
    resumo: [
      { label: 'Movimentado', valor: fmt.compacto(d.movimentado) },
      d.economia > 0 ? { label: 'Sobrou', valor: fmt.compacto(d.economia) } : { label: 'Lançamentos', valor: String(d.n_lancamentos) },
      ...(d.vilao ? [{ label: 'Top categoria', valor: d.vilao.categoria }] : []),
      { label: 'Dias com registro', valor: String(ativos.length || d.dias_registrando || 0) },
    ].slice(0, 4),
  });

  return { marca: 'Finanças', produto: 'financas', periodoLabel: d.periodo_label, moeda, slides };
}

// ─── GROW ───────────────────────────────────────────────────────────────────
export function construirDeckGrow(d: DadosGrow): WrappedDeck {
  const c = capa(d.periodo_label, d.anual);
  const slides: Slide[] = [];

  slides.push({ tipo: 'cover', theme: THEMES.violeta, duracao: 5200, kicker: `${c.quando} de evolução`, titulo: c.titulo, sub: 'você cresceu', selo: 'Wrapped do Grow' });

  if (d.habitos_concluidos > 0) {
    slides.push({ tipo: 'numero', theme: THEMES.lavanda, label: 'hábitos cumpridos', valor: d.habitos_concluidos,
      sub: 'Cada um deles te deixou um pouco melhor que ontem.' });
  }

  const ativos: string[] = d.dias_ativos || [];
  if (ativos.length > 1 && d.inicio && d.fim) {
    slides.push({ tipo: 'calendario', theme: THEMES.meianoite, label: 'dias em que você apareceu', valor: ativos.length, sufixo: ativos.length === 1 ? 'dia' : 'dias',
      sub: d.maior_streak > 2 ? `A maior sequência foi de ${d.maior_streak} dias seguidos.` : 'Cada bolinha acesa é um dia com hábito feito.',
      inicio: d.inicio, fim: d.fim, ativos, anual: !!d.anual, duracao: 7000 });
  }

  if (d.top_habitos?.length) {
    slides.push({ tipo: 'ranking', theme: THEMES.menta, label: 'os seus hábitos campeões',
      itens: d.top_habitos.map((h) => ({ nome: h.nome, valorTexto: `${h.total}x`, pct: h.pct, emoji: h.icone })), duracao: 7500 });
  }

  if (d.estudo && d.estudo.minutos > 0) {
    const h = horas(d.estudo.minutos);
    slides.push({ tipo: 'numero', theme: THEMES.coral, label: 'de estudo', valor: h.valor, sufixo: h.sufixo,
      sub: [plural(d.estudo.sessoes, 'sessão', 'sessões'), d.estudo.aulas ? `${plural(d.estudo.aulas, 'aula concluída', 'aulas concluídas')}` : null].filter(Boolean).join(' e ') + '.' });
  }

  if (d.treino && d.treino.vezes > 0) {
    const h = horas(d.treino.minutos || 0);
    slides.push({ tipo: 'numero', theme: THEMES.violeta, label: 'treinos feitos', valor: d.treino.vezes,
      sub: [d.treino.minutos ? `${String(h.valor).replace('.', ',')} ${h.sufixo} de suor` : null, d.treino.favorito ? `o preferido foi ${d.treino.favorito}` : null].filter(Boolean).join(', e ') + '.' });
  }

  if (d.metas_concluidas?.length) {
    slides.push({ tipo: 'lista', theme: THEMES.lavanda, label: 'metas de vida', titulo: d.metas_concluidas.length === 1 ? 'Uma meta cumprida' : `${d.metas_concluidas.length} metas cumpridas`,
      itens: d.metas_concluidas.slice(0, 4).map((m) => ({ emoji: m.icone || '🎯', texto: m.titulo })),
      sub: d.metas_concluidas.length > 4 ? `e mais ${d.metas_concluidas.length - 4}.` : 'Do sonho pro feito.' });
  }

  if (d.tarefas_concluidas >= 5) { // "2 tarefas" num slide inteiro fica fraco
    slides.push({ tipo: 'numero', theme: THEMES.menta, label: 'tarefas riscadas da lista', valor: d.tarefas_concluidas,
      sub: 'Coisas que saíram da cabeça e viraram feito.' });
  }

  if (d.humor_medio != null) {
    const nota = String(d.humor_medio).replace('.', ',');
    slides.push({ tipo: 'frase', theme: THEMES.coral, antes: 'o seu humor médio foi', destaque: `${nota} de 5`,
      depois: d.emocao_top ? `e o que mais sentiu: ${String(d.emocao_top.nome).toLowerCase()}` : undefined,
      sub: d.humor_medio >= 4 ? 'Um período bom. Que venham mais.' : 'Cuidar de si também é progresso.' });
  }

  const persona = d.maior_streak >= 21
    ? { emoji: '🧱', nome: 'Construtor de hábitos', sub: 'Consistência é o seu superpoder. Aparece todo santo dia.', tracos: ['constante', 'disciplinado', 'imparável'] }
    : d.maior_streak >= 7
      ? { emoji: '🌱', nome: 'Em plena evolução', sub: 'Criando raízes fortes. Continua firme.', tracos: ['em crescimento', 'focado', 'persistente'] }
      : { emoji: '✨', nome: 'Começando forte', sub: 'Cada passo pequeno conta. O importante é não parar.', tracos: ['curioso', 'corajoso', 'no começo'] };
  slides.push({ tipo: 'persona', theme: THEMES.meianoite, label: 'o seu perfil', ...persona, duracao: 7000 });

  slides.push({ tipo: 'final', theme: THEMES.lavanda, titulo: c.titulo, duracao: 12000,
    sub: d.anual ? 'O meu ano de evolução, com a Sora.' : 'O meu mês de evolução, com a Sora.',
    persona: { emoji: persona.emoji, nome: persona.nome },
    resumo: [
      { label: 'Hábitos', valor: String(d.habitos_concluidos) },
      ...(d.maior_streak > 1 ? [{ label: 'Maior sequência', valor: `${d.maior_streak} dias` }] : []),
      ...(d.estudo?.minutos ? [{ label: 'Estudo', valor: `${String(horas(d.estudo.minutos).valor).replace('.', ',')} ${horas(d.estudo.minutos).sufixo}` }] : []),
      ...(d.treino?.vezes ? [{ label: 'Treinos', valor: String(d.treino.vezes) }] : []),
      ...(d.tarefas_concluidas > 0 ? [{ label: 'Tarefas', valor: String(d.tarefas_concluidas) }] : []),
      ...(d.humor_medio != null ? [{ label: 'Humor', valor: `${String(d.humor_medio).replace('.', ',')}/5` }] : []),
    ].slice(0, 4),
  });

  return { marca: 'Grow', produto: 'grow', periodoLabel: d.periodo_label, slides };
}
