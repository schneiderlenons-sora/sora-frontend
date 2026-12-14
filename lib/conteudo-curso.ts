// =============================================================================
// CONTEÚDO DO CURSO: módulos e aulas (eval:conteudo-curso).
//
// `resumir` e `ordenar` são espelho de sora-backend/src/services/conteudoCurso.js.
// `lerLista` entende a lista que a pessoa cola da plataforma, do edital ou do
// bloco de notas. Tudo puro.
// =============================================================================
import { somaDias } from './hoje';

export type Aula = {
  id: string; curso_id: string | null; disciplina_id: string | null; titulo: string; duracao_min: number | null;
  ordem: number; concluida_em: string | null; sessao_id?: string | null; created_at?: string;
};
export type Modulo = { id: string; nome: string; ordem?: number | null; prioridade?: number | null; cor?: string | null; icone?: string | null; created_at?: string };
export type Resumo = { aulas: number; feitas: number; min: number; min_feitos: number; sem_duracao: number; por_tempo: boolean; pct: number };
export type AulaNova = { titulo: string; duracao_min: number | null };
export type ModuloNovo = { id?: string; nome?: string | null; aulas: AulaNova[] };
export type Grupo = { modulo: Modulo | null; aulas: Aula[] };

/** Nestes o módulo só existe dentro do curso (excluir o curso leva junto). */
export const TIPOS_COM_MODULO = ['online', 'idioma', 'outro'];
export const LIMITES = { titulo: 200, modulo: 120, minutos: 1440, modulos: 100, aulas: 1000 };

// ── Palavras de cada tipo de curso ───────────────────────────────────────────
type Palavras = { modulo: string; modulos: string; aula: string; aulas: string; novoModulo: string; feita: string; feitas: string; todas: string; nenhuma: string };
const AULA = { aula: 'aula', aulas: 'aulas', feita: 'concluída', feitas: 'concluídas', todas: 'todas as aulas', nenhuma: 'Nenhuma aula' };
export function palavras(tipo?: string | null): Palavras {
  const disciplina = { modulo: 'disciplina', modulos: 'disciplinas', novoModulo: 'Nova disciplina' };
  if (tipo === 'concurso') return { ...disciplina, aula: 'tópico', aulas: 'tópicos', feita: 'concluído', feitas: 'concluídos', todas: 'todos os tópicos', nenhuma: 'Nenhum tópico' };
  if (tipo === 'faculdade') return { ...disciplina, ...AULA };
  return { modulo: 'módulo', modulos: 'módulos', novoModulo: 'Novo módulo', ...AULA };
}
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const contar = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

// ── Progresso ────────────────────────────────────────────────────────────────
type ParaResumo = Pick<Aula, 'duracao_min' | 'concluida_em'>;
export function resumir(aulas: ParaResumo[] | null | undefined): Resumo {
  const l = aulas || [], feitas = l.filter((a) => a.concluida_em);
  const soma = (x: ParaResumo[]) => x.reduce((s, a) => s + (a.duracao_min || 0), 0);
  const total = soma(l), feito = soma(feitas);
  const porTempo = l.length > 0 && l.every((a) => (a.duracao_min || 0) > 0);
  let pct = !l.length ? 0 : Math.floor((porTempo ? feito / total : feitas.length / l.length) * 100);
  if (feitas.length && feitas.length < l.length) pct = Math.min(99, Math.max(1, pct));
  return { aulas: l.length, feitas: feitas.length, min: total, min_feitos: feito, sem_duracao: l.filter((a) => !a.duracao_min).length, por_tempo: porTempo, pct };
}

type Ordenavel = { id: string; ordem?: number | null; prioridade?: number | null; created_at?: string };
const ordemDe = (x: Ordenavel) => (x.ordem == null ? Infinity : x.ordem);
export function ordenar<T extends Ordenavel>(l: T[] | null | undefined): T[] {
  return [...(l || [])].sort((a, b) => (ordemDe(a) === ordemDe(b) ? 0 : ordemDe(a) - ordemDe(b))
    || (b.prioridade || 0) - (a.prioridade || 0)
    || String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)));
}

/** Os módulos na ordem; as aulas sem módulo vêm primeiro, se houver. */
export function agrupar(modulos: Modulo[], aulas: Aula[]): Grupo[] {
  const por = new Map<string | null, Aula[]>();
  for (const a of ordenar(aulas)) { const k = a.disciplina_id || null; por.set(k, [...(por.get(k) || []), a]); }
  const soltas = por.get(null) || [];
  return [...(soltas.length ? [{ modulo: null, aulas: soltas }] : []), ...ordenar(modulos).map((m) => ({ modulo: m, aulas: por.get(m.id) || [] }))];
}
export function proximaAula(grupos: Grupo[]): { aula: Aula; modulo: Modulo | null } | null {
  for (const g of grupos) { const aula = g.aulas.find((a) => !a.concluida_em); if (aula) return { aula, modulo: g.modulo }; }
  return null;
}

/** 45 → "45 min", 60 → "1h", 90 → "1h30". */
export function fmtMin(min: number): string {
  const m = Math.max(0, Math.round(min || 0)), h = Math.floor(m / 60), r = m % 60;
  return !h ? `${r} min` : r ? `${h.toLocaleString('pt-BR')}h${String(r).padStart(2, '0')}` : `${h.toLocaleString('pt-BR')}h`;
}

/** Quanto estudar por dia pra terminar até `fim`. Null sem prazo, prazo passado ou nada a fazer. */
export function ritmo(r: Resumo, fim: string | null | undefined, hoje: string): { tipo: 'min_dia' | 'aulas_dia' | 'aulas_semana'; n: number; dias: number } | null {
  const faltam = r.aulas - r.feitas;
  if (!fim || !faltam || fim < hoje) return null;
  let dias = 1;
  const [a, b] = [hoje, fim].map((d) => Date.parse(`${d.slice(0, 10)}T12:00:00Z`));
  dias += Math.round((b - a) / 86400000);
  if (r.por_tempo) { const n = (r.min - r.min_feitos) / dias; return { tipo: 'min_dia', n: n <= 5 ? Math.max(1, Math.ceil(n)) : Math.ceil(n / 5) * 5, dias }; }
  return faltam >= dias ? { tipo: 'aulas_dia', n: Math.ceil(faltam / dias), dias } : { tipo: 'aulas_semana', n: Math.min(faltam, Math.ceil((faltam * 7) / dias)), dias };
}

/** Os últimos `n` dias, do mais antigo até hoje (São Paulo). */
export const ultimosDias = (hoje: string, n: number): string[] => Array.from({ length: n }, (_, i) => somaDias(hoje, i - n + 1));

// ── Duração digitada ou colada ───────────────────────────────────────────────
// 1:02:35 · 12:35 (min:seg, como as plataformas mostram) · 1,5h · 1h30 · 45min · 30m
const DUR = String.raw`(?:(\d{1,2}):(\d{2}):(\d{2})|(\d{1,3}):(\d{2})|(\d{1,2})[.,](\d{1,2})\s*h(?:oras?|rs?)?|(\d{1,2})\s*h(?:oras?|rs?)?(?:\s*(?:e\s*)?(\d{1,2})\s*(?:m(?:in(?:utos?|s)?)?)?(?:\s*\d{1,2}\s*s(?:eg)?)?)?|(\d{1,4})\s*(?:m(?:in(?:utos?|s)?)?|['’′])(?:\s*(?:e\s*)?(\d{1,2})\s*s(?:eg(?:undos?)?)?)?)`;
const SO_DUR = new RegExp(`^[\\s(\\[]*${DUR}[\\s)\\].]*$`, 'i');
const FIM_DUR = new RegExp(`(?:^|[\\s(\\[\\-–—|·•,;])${DUR}[\\s)\\].]*$`, 'i');
function minutosDe(m: RegExpMatchArray): number | null {
  const n = (i: number) => Number(m[i] || 0);
  let t: number;
  if (m[1] !== undefined) t = n(1) * 60 + n(2) + n(3) / 60;
  else if (m[4] !== undefined) t = n(4) + n(5) / 60;
  else if (m[6] !== undefined) t = Number(`${m[6]}.${m[7]}`) * 60;
  else if (m[8] !== undefined) t = n(8) * 60 + n(9);
  else t = n(10) + n(11) / 60;
  const r = t > 0 ? Math.max(1, Math.round(t)) : 0;
  return r >= 1 && r <= LIMITES.minutos ? r : null;
}
/** O campo de duração: "30" são minutos. `undefined` = não entendi; `null` = vazio. */
export function lerDuracao(texto: string): number | null | undefined {
  const t = texto.trim();
  if (!t) return null;
  if (/^\d{1,4}$/.test(t)) { const n = Number(t); return n >= 1 && n <= LIMITES.minutos ? n : undefined; }
  const m = t.match(SO_DUR);
  return m ? minutosDe(m) ?? undefined : undefined;
}

// ── Lista colada ─────────────────────────────────────────────────────────────
const MARCA = /^\s*(?:[-–—•*▪◦·○●□☐✓✔►▶>]+\s+|[•▪◦·○●□☐✓✔►▶])/;
const NOME_DE_MODULO = /^(?:m[oó]dulo|se[cç][aã]o|unidade|disciplina|cap[ií]tulo|parte|bloco|mat[eé]ria|semana)\s*(?:n?[ºo°.]?\s*)?(?:\d+|[ivx]+\b)/i;
// "0 / 3 | 12min", "3 aulas • 45min": contagem que a plataforma mostra, não é aula.
const CONTAGEM = /^(?:\d+\s*(?:\/|de)\s*\d+\b|\d+\s*(?:aulas?|v[ií]deos?|li[cç][oõ]es|li[cç][aã]o|t[oó]picos?|itens)\b(?:\s*[-–—|·•,(]|\s*$))/i;
const limpo = (s: string, max: number) => s.replace(/\s+/g, ' ').replace(/^[\s\-–—|·•,;]+|[\s\-–—|·•,;(\[]+$/g, '').slice(0, max).trim();

/**
 * Uma aula por linha. É módulo a linha que termina em ":", começa com "#", se
 * chama "Módulo 2", "Seção 3"… ou vem sem marcador logo antes de linhas com
 * marcador. "Português: crase; pontuação" vira o módulo com as aulas.
 * `padrao` = duração pras aulas sem duração escrita.
 */
export function lerLista(texto: string, padrao: number | null = null): ModuloNovo[] {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim());
  const marcada = (l?: string) => !!l && (MARCA.test(l) || /^(?:\t| {2,})/.test(l));
  // Texto todo recuado (colado assim) não quer dizer nada.
  const usaMarca = linhas.some((l) => !marcada(l));
  const saida: ModuloNovo[] = [];
  let atual: ModuloNovo | null = null;
  const grupo = () => { if (!atual) { atual = { nome: null, aulas: [] }; saida.push(atual); } return atual; };
  const abrir = (nome: string) => { atual = { nome: limpo(nome, LIMITES.modulo) || 'Sem nome', aulas: [] }; saida.push(atual); };

  linhas.forEach((bruta, i) => {
    const l = bruta.replace(MARCA, '').trim();
    if (!l || CONTAGEM.test(l)) return;
    const soDur = l.match(SO_DUR);
    if (soDur) {
      const alvo = atual as ModuloNovo | null, ultima = alvo?.aulas[alvo.aulas.length - 1];
      if (ultima && ultima.duracao_min === null) ultima.duracao_min = minutosDe(soDur);
      return;
    }
    const varias = l.match(/^([^:;]{2,120}):\s*(.+;.+)$/);
    if (varias && !/\d$/.test(varias[1])) {
      abrir(varias[1]);
      for (const p of varias[2].split(';')) incluir(p);
      return;
    }
    const dur = l.match(FIM_DUR), semDur = dur ? l.slice(0, dur.index) : l;
    const ehModulo = /^#/.test(l) || /:$/.test(semDur.trim())
      || NOME_DE_MODULO.test(l)
      || (usaMarca && !marcada(bruta) && !dur && marcada(linhas[i + 1]));
    if (ehModulo) abrir(semDur.replace(/^#+\s*/, '').replace(/\(?\s*\d+\s*(?:aulas?|v[ií]deos?|t[oó]picos?)\s*\)?\s*$/i, '').trim().replace(/:$/, ''));
    else incluir(l);
  });
  function incluir(l: string) {
    const dur = l.match(FIM_DUR);
    const titulo = limpo(dur ? l.slice(0, dur.index) : l, LIMITES.titulo);
    if (titulo) grupo().aulas.push({ titulo: titulo.replace(/\.$/, '') || titulo, duracao_min: dur ? minutosDe(dur) : null });
  }
  if (padrao) for (const m of saida) for (const a of m.aulas) a.duracao_min ??= padrao;
  return saida.filter((m) => m.nome || m.aulas.length);
}

/** "3 módulos com 6 aulas de 30 min". 0 módulos = aulas direto no curso. */
export function montarIguais({ modulos, aulas, min, tipo, jaModulos = 0 }: { modulos: number; aulas: number; min: number | null; tipo?: string | null; jaModulos?: number }): ModuloNovo[] {
  const p = palavras(tipo);
  const lista = (inicio = 0) => Array.from({ length: aulas }, (_, i) => ({ titulo: `${maiuscula(p.aula)} ${inicio + i + 1}`, duracao_min: min }));
  if (!modulos) return aulas ? [{ nome: null, aulas: lista() }] : [];
  return Array.from({ length: modulos }, (_, i) => ({ nome: `${maiuscula(p.modulo)} ${jaModulos + i + 1}`, aulas: lista() }));
}

export function totalDe(novos: ModuloNovo[]) {
  const aulas = novos.flatMap((m) => m.aulas);
  return { modulos: novos.filter((m) => m.nome && !m.id).length, aulas: aulas.length, min: aulas.reduce((s, a) => s + (a.duracao_min || 0), 0), sem_duracao: aulas.filter((a) => !a.duracao_min).length };
}
/** O que impede de salvar, em texto de cliente; null = pode. */
export function problemaDe(novos: ModuloNovo[], tipo?: string | null, ja = { modulos: 0, aulas: 0 }): string | null {
  const t = totalDe(novos), p = palavras(tipo);
  if (t.modulos + ja.modulos > LIMITES.modulos) return `Dá pra ter até ${LIMITES.modulos} ${p.modulos} em cada curso.`;
  if (t.aulas + ja.aulas > LIMITES.aulas) return `Dá pra ter até ${LIMITES.aulas.toLocaleString('pt-BR')} ${p.aulas} em cada curso.`;
  return null;
}
