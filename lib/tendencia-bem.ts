// =============================================================================
// Tendência do Bem-estar: humor, energia e sono no MESMO calendário
// (eval:tendencia-bem). Pedido da Tatiane (15/12/2026): o gráfico antigo
// juntava duas linhas sem legenda e pulava os dias sem registro.
//
// ⚠️ O eixo é o CALENDÁRIO, não a lista de registros: dia sem registro vira um
// espaço vazio (valor null), nunca zero nem um dia colado no outro.
// =============================================================================
import { somarDias, rotuloDia } from './humor';

export type Metrica = 'humor' | 'energia' | 'sono';
export const METRICAS: Metrica[] = ['humor', 'energia', 'sono'];
/** 91 = 13 semanas cheias ("3 meses"): vira um ponto por semana. */
export type Periodo = 7 | 30 | 91;
/** O que a tela precisa ter carregado: o maior período e o anterior a ele. */
export const DIAS_TENDENCIA = 182;

export const HUMOR_EMOJI = ['', '😔', '😕', '😐', '🙂', '😄'];
export const HUMOR_LABEL = ['', 'Péssimo', 'Mal', 'Normal', 'Bem', 'Ótimo'];
export const ENERGIA_LABEL = ['', 'Muito baixa', 'Baixa', 'Normal', 'Alta', 'Muito alta'];

export interface RegistroBem {
  id?: string; data: string; humor: number | null; energia?: number | null;
  sono_horas?: number | string | null; nota?: string | null; emocoes?: string[] | null;
}
export interface Ponto {
  inicio: string; fim: string; n: number;
  humor: number | null; energia: number | null; sono: number | null;
  /** Só quando o ponto é um dia com registro. */
  registro: RegistroBem | null;
}

/** O valor do registro, ou null se a pessoa não respondeu aquilo. */
export function valorDe(r: RegistroBem, m: Metrica): number | null {
  const bruto = m === 'sono' ? r.sono_horas : r[m];
  if (bruto == null || bruto === '') return null;
  const v = Number(bruto);
  if (!Number.isFinite(v)) return null;
  return m !== 'sono' && v < 1 ? null : v;
}

const media = (vs: number[]) => (vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : null);
const valores = (rs: RegistroBem[], m: Metrica) => rs.map(r => valorDe(r, m)).filter((v): v is number => v != null);
const entre = (rs: RegistroBem[], de: string, ate: string) => rs.filter(r => r.data >= de && r.data <= ate);
export const doPeriodo = (rs: RegistroBem[], hoje: string, p: Periodo) => entre(rs, somarDias(hoje, 1 - p), hoje);

/** Um ponto por dia; em 3 meses, um por semana (a última termina hoje). */
export function pontos(rs: RegistroBem[], hoje: string, p: Periodo): Ponto[] {
  const passo = p === 91 ? 7 : 1;
  const saida: Ponto[] = [];
  for (let inicio = somarDias(hoje, 1 - p); inicio <= hoje; inicio = somarDias(inicio, passo)) {
    const fim = somarDias(inicio, passo - 1);
    const dele = entre(rs, inicio, fim);
    saida.push({
      inicio, fim, n: dele.length,
      humor: media(valores(dele, 'humor')), energia: media(valores(dele, 'energia')), sono: media(valores(dele, 'sono')),
      registro: passo === 1 ? dele[0] ?? null : null,
    });
  }
  return saida;
}

/** Registros recentes mandam no período deles (cobre o toque que ainda não voltou do servidor). */
export function juntar(recentes: RegistroBem[], antigos: RegistroBem[], corte: string): RegistroBem[] {
  return [...antigos.filter(r => r.data < corte), ...recentes];
}

const MINIMO: Record<Periodo, number> = { 7: 4, 30: 8, 91: 20 };
/** Menos que isto é "parecido": 1/4 de ponto ou 15 minutos. */
const IGUAL = 0.25;

export interface Resumo { n: number; media: number | null; diferenca: number | null }
/** Média do período e quanto mudou do anterior (null sem registros suficientes nos dois). */
export function resumo(rs: RegistroBem[], m: Metrica, hoje: string, p: Periodo): Resumo {
  const agora = valores(doPeriodo(rs, hoje, p), m);
  const antes = valores(entre(rs, somarDias(hoje, 1 - 2 * p), somarDias(hoje, -p)), m);
  const a = media(agora), b = media(antes);
  const da = a != null && b != null && agora.length >= MINIMO[p] && antes.length >= MINIMO[p];
  return { n: agora.length, media: a, diferenca: da ? a! - b! : null };
}

/** 7.5 → "7h30" · 8 → "8h" */
export function horas(v: number): string {
  const min = Math.round(v * 60);
  const h = Math.floor(min / 60), r = min % 60;
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`;
}
const nota1 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
/** ⚠️ Arredonda a partir do número QUE APARECE: 3,46 e 3,52 são "3,5" na tela e têm de ter a mesma palavra. */
const nivel = (v: number) => Math.min(5, Math.max(1, Math.round(Math.round(v * 10) / 10)));

/** "Bem" · "Alta" · "7h30" (o valor em palavras, sem número pra decifrar). */
export function emPalavras(v: number, m: Metrica): string {
  if (m === 'sono') return horas(v);
  return (m === 'humor' ? HUMOR_LABEL : ENERGIA_LABEL)[nivel(v)];
}
/** "3,4 de 5" (no sono as horas já dizem tudo). */
export const emNumero = (v: number, m: Metrica) => (m === 'sono' ? null : `${nota1(v)} de 5`);
export const emojiDe = (v: number) => HUMOR_EMOJI[nivel(v)];

const ANTES: Record<Periodo, string> = { 7: 'os 7 dias anteriores', 30: 'os 30 dias anteriores', 91: 'os 3 meses anteriores' };
export type Rumo = 'sobe' | 'desce' | 'igual';
export function rumo(d: number): Rumo { return Math.abs(d) < IGUAL ? 'igual' : d > 0 ? 'sobe' : 'desce'; }
/** "0,4 ponto a mais que nos 30 dias anteriores" */
export function fraseMudanca(d: number, m: Metrica, p: Periodo): string {
  if (rumo(d) === 'igual') return `Parecido com ${ANTES[p]}`;
  const abs = Math.abs(d), sinal = d > 0 ? 'a mais' : 'a menos';
  const min = Math.round(abs * 60);
  const quanto = m !== 'sono' ? `${nota1(abs)} ${abs < 1.95 ? 'ponto' : 'pontos'}` : min < 60 ? `${min} min` : horas(abs);
  return `${quanto} ${sinal} que n${ANTES[p]}`;
}

export interface Faixa { rotulo: string; emoji?: string; dias: number }
/** Quantos dias em cada nível, do melhor pro pior (no sono, da faixa maior pra menor). */
export function distribuicao(rs: RegistroBem[], m: Metrica): Faixa[] {
  const vs = valores(rs, m);
  if (m === 'sono') {
    const c = (f: (v: number) => boolean) => vs.filter(f).length;
    return [
      { rotulo: 'Mais de 9h', dias: c(v => v > 9) },
      { rotulo: 'De 7h a 9h', dias: c(v => v >= 7 && v <= 9) },
      { rotulo: 'De 6h a 7h', dias: c(v => v >= 6 && v < 7) },
      { rotulo: 'Menos de 6h', dias: c(v => v < 6) },
    ];
  }
  return [5, 4, 3, 2, 1].map(k => ({
    rotulo: (m === 'humor' ? HUMOR_LABEL : ENERGIA_LABEL)[k],
    ...(m === 'humor' ? { emoji: HUMOR_EMOJI[k] } : {}),
    dias: vs.filter(v => nivel(v) === k).length,
  }));
}

/** Média por dia da semana (dom = 0). Com menos de 2 registros naquele dia, null. */
export function porDiaDaSemana(rs: RegistroBem[], m: Metrica): (number | null)[] {
  const g: number[][] = Array.from({ length: 7 }, () => []);
  for (const r of rs) {
    const v = valorDe(r, m);
    if (v != null) g[new Date(`${r.data}T12:00:00Z`).getUTCDay()].push(v);
  }
  return g.map(vs => (vs.length >= 2 ? media(vs) : null));
}

export const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** "Hoje" · "qua, 10/12" · "9/12 a 15/12" */
export const rotuloPonto = (p: Ponto, hoje: string) => (p.inicio === p.fim ? rotuloDia(p.inicio, hoje) : `${ddmm(p.inicio)} a ${ddmm(p.fim)}`);
/** Em 7 dias, o nome do dia ("qua"); nos outros, a data. */
export const rotuloEixo = (p: Ponto, periodo: Periodo) => (periodo === 7 ? DIAS_SEMANA[new Date(`${p.inicio}T12:00:00Z`).getUTCDay()] : ddmm(p.inicio));

/** Índices que ganham data no eixo: de trás pra frente, sem encostar um no outro. */
export function marcasDoEixo(n: number, larguraPasso: number, minimo = 46): number[] {
  if (n <= 0 || larguraPasso <= 0) return [];
  const pulo = Math.max(1, Math.ceil(minimo / larguraPasso));
  const saida: number[] = [];
  for (let i = n - 1; i >= 0; i -= pulo) saida.push(i);
  return saida.reverse();
}

export interface Trecho { de: [number, number]; ate: [number, number]; falha: boolean }
/** Liga os pontos com valor; `falha` = havia dia sem registro no meio (a tela traceja). */
export function trechos(valoresY: (number | null)[], x: (i: number) => number): Trecho[] {
  const saida: Trecho[] = [];
  let ult = -1;
  valoresY.forEach((y, i) => {
    if (y == null) return;
    if (ult >= 0) saida.push({ de: [x(ult), valoresY[ult]!], ate: [x(i), y], falha: i - ult > 1 });
    ult = i;
  });
  return saida;
}

/** Sequências sem buraco, pra pintar o fundo de uma vez só (por trecho, dava degrau na cor). */
export function sequencias(ts: Trecho[]): Trecho[][] {
  const saida: Trecho[][] = [];
  ts.forEach((t, i) => {
    if (t.falha) return;
    if (i > 0 && !ts[i - 1].falha) saida[saida.length - 1].push(t); else saida.push([t]);
  });
  return saida;
}

/** Leitor de tela: a frase inteira do ponto. */
export function frasePonto(p: Ponto, ms: Metrica[], hoje: string): string {
  const partes = ms.filter(m => p[m] != null).map(m => {
    const nome = m === 'humor' ? 'humor' : m === 'energia' ? 'energia' : 'sono';
    const num = emNumero(p[m]!, m);
    return `${nome} ${emPalavras(p[m]!, m).toLowerCase()}${num ? ` (${num})` : ''}`;
  });
  return `${rotuloPonto(p, hoje)}: ${partes.length ? partes.join(', ') : 'sem registro'}`;
}
