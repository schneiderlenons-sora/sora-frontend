// =============================================================================
// Aba Treinos — regras de TELA (migration 254). Puras e testadas:
// `npm run eval:treinos` (lib/treinos/regras.eval.mjs).
// Volume, recordes e "da última vez" são calculados no backend
// (services/treinoCalc.js); aqui só se monta a tela.
// Datas são 'YYYY-MM-DD' de São Paulo (useHoje), nunca toISOString().
// =============================================================================
import { exercicioDaBiblioteca } from './exercicios';

export interface ItemFicha {
  id?: string;
  exercicio_ref: string;
  exercicio_nome: string;
  musculo?: string | null;
  series: number;
  reps: string;
  carga?: number | null;
  descanso_s: number;
  observacao?: string | null;
}
export interface Ficha {
  id: string;
  nome: string;
  cor: string;
  dias: number[];
  ordem: number;
  observacao?: string | null;
  itens: ItemFicha[];
}
export interface Sessao {
  id: string;
  data: string;
  hora?: string | null;
  duracao_min?: number | null;
  treino_nome?: string | null;
  ficha_id?: string | null;
  volume_kg?: number | null;
  series_feitas?: number | null;
  recordes?: number | null;
  intensidade?: number | null;
  calorias_kcal?: number | null;
  observacao?: string | null;
  origem?: string | null;
  treinos?: { nome?: string; icone?: string; cor?: string; categoria?: string } | null;
}
export interface ExercicioProprio { id: string; nome: string; musculo: string; equipamento?: string | null }
export interface Ultima { data: string; series: { carga: number | null; reps: number | null }[] }
export interface Recorde { cargaMax: number; repsNaMax: number; e1rmMax: number }
export interface Painel {
  fichas: Ficha[];
  exercicios: ExercicioProprio[];
  ultimas: Record<string, Ultima>;
  recordes: Record<string, Recorde>;
  sessoes: Sessao[];
}

// ── Datas ────────────────────────────────────────────────────────────────────
const dt = (iso: string) => new Date(iso + 'T12:00:00Z');
export const somar = (iso: string, n: number) => { const d = dt(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** 0 = domingo … 6 = sábado. */
export const diaSemana = (iso: string) => dt(iso).getUTCDay();
/** Segunda-feira da semana de `iso`. */
export const segundaDe = (iso: string) => somar(iso, -((diaSemana(iso) + 6) % 7));

export const LETRAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** Ordem de exibição: segunda primeiro. */
export const ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];

export function textoDias(dias: number[]): string {
  const d = [...dias].sort((a, b) => ORDEM_SEMANA.indexOf(a) - ORDEM_SEMANA.indexOf(b));
  if (!d.length) return 'Sem dia fixo';
  if (d.length === 7) return 'Todo dia';
  return d.map((x) => DIAS_CURTOS[x]).join(', ');
}

// ── O treino de hoje ─────────────────────────────────────────────────────────
export interface Hoje {
  /** Fichas marcadas pra hoje (pode ser mais de uma). */
  agenda: Ficha[];
  /** A sugerida pro botão principal. */
  sugerida: Ficha | null;
  motivo: 'agenda' | 'rodizio' | 'livre' | 'vazio';
  /** Já treinou hoje (qualquer sessão). */
  feitoHoje: boolean;
  /** Próxima ficha com dia marcado depois de hoje (pra dia de descanso). */
  proxima: { ficha: Ficha; data: string } | null;
}

export function treinoDeHoje(fichas: Ficha[], sessoes: Sessao[], hoje: string): Hoje {
  const feitasHoje = new Set(sessoes.filter((s) => s.data === hoje).map((s) => s.ficha_id || ''));
  const feitoHoje = sessoes.some((s) => s.data === hoje);
  const dow = diaSemana(hoje);
  const agenda = fichas.filter((f) => f.dias.includes(dow));
  let proxima: Hoje['proxima'] = null;
  for (let i = 1; i <= 7 && !proxima; i++) {
    const d = somar(hoje, i);
    const f = fichas.find((x) => x.dias.includes(diaSemana(d)));
    if (f) proxima = { ficha: f, data: d };
  }
  if (!fichas.length) return { agenda, sugerida: null, motivo: 'vazio', feitoHoje, proxima };
  if (agenda.length) {
    const pendente = agenda.find((f) => !feitasHoje.has(f.id)) || agenda[0];
    return { agenda, sugerida: pendente, motivo: 'agenda', feitoHoje, proxima };
  }
  // Nenhuma ficha tem dia marcado: rodízio A → B → C a partir da última feita.
  if (fichas.every((f) => !f.dias.length)) {
    const ordenadas = [...fichas].sort((a, b) => a.ordem - b.ordem);
    const ultima = sessoes.find((s) => s.ficha_id && ordenadas.some((f) => f.id === s.ficha_id));
    if (!ultima) return { agenda, sugerida: ordenadas[0], motivo: 'rodizio', feitoHoje, proxima };
    const i = ordenadas.findIndex((f) => f.id === ultima.ficha_id);
    const sugerida = ultima.data === hoje ? ordenadas[i] : ordenadas[(i + 1) % ordenadas.length];
    return { agenda, sugerida, motivo: 'rodizio', feitoHoje, proxima };
  }
  return { agenda, sugerida: null, motivo: 'livre', feitoHoje, proxima };
}

// ── A semana (segunda a domingo) ─────────────────────────────────────────────
export interface DiaSemana { iso: string; letra: string; ehHoje: boolean; passado: boolean; planejadas: Ficha[]; feito: number }
export function semanaAtual(fichas: Ficha[], sessoes: Sessao[], hoje: string): DiaSemana[] {
  const seg = segundaDe(hoje);
  const porDia = new Map<string, number>();
  for (const s of sessoes) porDia.set(s.data, (porDia.get(s.data) || 0) + 1);
  return Array.from({ length: 7 }, (_, i) => {
    const iso = somar(seg, i);
    const dow = diaSemana(iso);
    return { iso, letra: LETRAS[dow], ehHoje: iso === hoje, passado: iso < hoje, planejadas: fichas.filter((f) => f.dias.includes(dow)), feito: porDia.get(iso) || 0 };
  });
}

/** Semanas seguidas (até a atual) com pelo menos um treino. A semana atual
 *  ainda sem treino não quebra a sequência: ela ainda está em aberto. */
export function semanasSeguidas(sessoes: Sessao[], hoje: string): number {
  const semanas = new Set(sessoes.map((s) => segundaDe(s.data)));
  let seg = segundaDe(hoje);
  let n = 0;
  if (!semanas.has(seg)) seg = somar(seg, -7);
  while (semanas.has(seg)) { n++; seg = somar(seg, -7); }
  return n;
}

// ── Calendário de calor ──────────────────────────────────────────────────────
export interface Celula { iso: string; n: number; min: number; nivel: 0 | 1 | 2 | 3; futuro: boolean }
/** `semanas` colunas (segunda em cima), terminando na semana de hoje. */
export function calendarioDeCalor(sessoes: Sessao[], hoje: string, semanas: number): Celula[][] {
  const porDia = new Map<string, { n: number; min: number }>();
  for (const s of sessoes) {
    const a = porDia.get(s.data) || { n: 0, min: 0 };
    a.n++; a.min += s.duracao_min || 0;
    porDia.set(s.data, a);
  }
  const inicio = somar(segundaDe(hoje), -7 * (semanas - 1));
  return Array.from({ length: semanas }, (_, c) => Array.from({ length: 7 }, (_, l) => {
    const iso = somar(inicio, c * 7 + l);
    const a = porDia.get(iso);
    const nivel: Celula['nivel'] = !a ? 0 : a.min >= 75 || a.n >= 2 ? 3 : a.min >= 40 ? 2 : 1;
    return { iso, n: a?.n || 0, min: a?.min || 0, nivel, futuro: iso > hoje };
  }));
}

// ── Modo treino ──────────────────────────────────────────────────────────────
export interface SerieViva { n: number; carga: string; reps: string; feita: boolean; antes?: { carga: number | null; reps: number | null } | null }
export interface ExercicioVivo {
  ref: string;
  nome: string;
  musculo?: string | null;
  semCarga: boolean;
  descanso_s: number;
  alvo: string;
  series: SerieViva[];
  ultimaData?: string | null;
}
export interface SessaoViva {
  versao: 1;
  ficha_id: string | null;
  nome: string;
  cor: string;
  iniciado_em: string;
  exercicios: ExercicioVivo[];
}

/** "8-12" → 8; "10" → 10. */
export const repsAlvo = (reps: string) => { const n = parseInt(String(reps), 10); return Number.isFinite(n) && n > 0 ? n : 10; };
const numTxt = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));

export function exercicioVivo(it: ItemFicha, ultima?: Ultima | null): ExercicioVivo {
  const lib = exercicioDaBiblioteca(it.exercicio_ref);
  const semCarga = !!lib?.semCarga;
  const series: SerieViva[] = Array.from({ length: Math.max(1, it.series) }, (_, i) => {
    const antes = ultima?.series[i] ?? ultima?.series[ultima.series.length - 1] ?? null;
    const carga = semCarga ? '' : numTxt(antes?.carga ?? it.carga ?? null);
    const reps = String(antes?.reps ?? repsAlvo(it.reps));
    return { n: i + 1, carga, reps, feita: false, antes };
  });
  return {
    ref: it.exercicio_ref, nome: it.exercicio_nome, musculo: it.musculo, semCarga,
    descanso_s: it.descanso_s, alvo: `${it.series} × ${it.reps}`, series, ultimaData: ultima?.data ?? null,
  };
}

export function sessaoDaFicha(f: Ficha | null, ultimas: Record<string, Ultima>, agoraIso: string): SessaoViva {
  return {
    versao: 1, ficha_id: f?.id ?? null, nome: f?.nome ?? 'Treino livre', cor: f?.cor ?? '#c2410c', iniciado_em: agoraIso,
    exercicios: (f?.itens || []).map((it) => exercicioVivo(it, ultimas[it.exercicio_ref])),
  };
}

/** "42,5" ou "42.5" → 42.5; vazio ou inválido → null. */
export function numeroDoCampo(s: string): number | null {
  const bruto = String(s || '').trim();
  // "42.5" (ponto decimal do teclado) vale 42,5; "1.042,5" é milhar BR.
  const t = !bruto.includes(',') && /^\d+\.\d{1,2}$/.test(bruto) ? bruto : bruto.replace(/\./g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Séries feitas, prontas pro POST /sessoes. */
export function seriesParaSalvar(s: SessaoViva) {
  const out: { exercicio_ref: string; exercicio_nome: string; musculo: string | null; ordem_exercicio: number; n: number; carga: number | null; reps: number }[] = [];
  s.exercicios.forEach((e, i) => {
    let n = 0;
    for (const x of e.series) {
      const reps = numeroDoCampo(x.reps);
      if (!x.feita || !reps) continue;
      n++;
      out.push({ exercicio_ref: e.ref, exercicio_nome: e.nome, musculo: e.musculo ?? null, ordem_exercicio: i, n, carga: e.semCarga ? null : numeroDoCampo(x.carga), reps: Math.trunc(reps) });
    }
  });
  return out;
}

export function progressoSessao(s: SessaoViva) {
  let total = 0, feitas = 0, volume = 0;
  for (const e of s.exercicios) for (const x of e.series) {
    total++;
    if (x.feita) { feitas++; volume += (numeroDoCampo(x.carga) || 0) * (numeroDoCampo(x.reps) || 0); }
  }
  return { total, feitas, volume: Math.round(volume * 10) / 10, pct: total ? feitas / total : 0 };
}

// ── Formatos ────────────────────────────────────────────────────────────────
export function fmtCronometro(seg: number): string {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(r).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
export const fmtKg = (n?: number | null) =>
  n == null ? '' : `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;
export const fmtVolume = (n?: number | null) => {
  const v = n || 0;
  return v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} t` : `${Math.round(v).toLocaleString('pt-BR')} kg`;
};
export const fmtMin = (m?: number | null) => {
  const v = m || 0;
  if (v < 60) return `${v} min`;
  return `${Math.floor(v / 60)} h${v % 60 ? ` ${v % 60} min` : ''}`;
};

/** Duração estimada da ficha: ~45 s por série + o descanso, arredondada a 5 min. */
export function minutosEstimados(f: Pick<Ficha, 'itens'>): number {
  const seg = f.itens.reduce((a, it) => a + it.series * (45 + (it.descanso_s || 0)), 0);
  return seg ? Math.max(5, Math.round(seg / 300) * 5) : 0;
}

/** Músculos da ficha, na ordem em que aparecem, sem repetir. */
export function musculosDaFicha(f: Pick<Ficha, 'itens'>): string[] {
  return [...new Set(f.itens.map((it) => it.musculo || 'outro'))];
}
