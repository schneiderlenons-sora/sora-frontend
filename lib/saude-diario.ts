// =============================================================================
// Saúde: ciclo menstrual, diário de sintomas e cuidados (migration 216).
//
// ⚠️ A CONTA DO CICLO É DO BACKEND (`services/ciclo.js`). Aqui só se desenha o
// que ele devolve; as contas daqui são as do diário de sintomas.
// ⚠️ As chaves SWR começam com `CHAVE_INTIMA`: o cache em disco as ignora
// (lib/swr-cache.ts). Dado de saúde não fica gravado no aparelho.
// Travado em `eval:saude-diario`.
// =============================================================================
import { somaDias, deslocaMes, mesDe } from './hoje';

export const CHAVE_INTIMA = 'saude:intimo:';
export const COR_MENST = '#e0447c';
export const COR_FERTIL = '#3f82d6';

export type ModoCiclo = 'acompanhar' | 'engravidar' | 'hormonal' | 'pausado';
export interface Fertil { inicio: string; fim: string; ovulacao: string }
export interface Ciclo {
  id: string; inicio: string; fim: string; fim_informado: boolean; duracao: number | null;
  na_media: boolean; menstruacao_dias: number | null; fertil: Fertil | null;
}
export interface Previsao { inicio: string; fim: string; de: string; ate: string; fertil: Fertil | null }
export interface AnaliseCiclo {
  hoje: string; modo: ModoCiclo;
  estatisticas: {
    ciclos: number; media: number; menstruacao: number; margem: number; variacao: number | null; regular: boolean | null;
    menor: number | null; maior: number | null; base: 'informado' | 'poucos' | 'historico';
  };
  ciclos: Ciclo[];
  atual: null | {
    inicio: string; periodo_id: string; dia: number; menstruando: boolean; perguntar_fim: boolean;
    fase: 'menstrual' | 'folicular' | 'fertil' | 'lutea' | null; previsto: string | null; previsto_de: string | null;
    previsto_ate: string | null; faltam: number | null; atraso: number; sem_registro: boolean;
  };
  previsoes: Previsao[];
  alertas: { id: string; titulo: string; texto: string }[];
  padroes: { nome: string; fase: 'menstruacao' | 'antes' | 'fertil'; ciclos: number; total: number }[];
}
export interface DiaCiclo {
  data: string; fluxo: string | null; dor: number | null; sintomas: string[]; humor: string[];
  muco: string | null; relacao: string | null; observacao: string | null;
}
export interface ConfigCiclo {
  modo: ModoCiclo; duracao_ciclo: number; duracao_menstruacao: number;
  lembrete_ativo: boolean; lembrete_dias: number; lembrete_discreto: boolean;
}
export type EstadoCiclo = { ativo: false } | { ativo: true; config: ConfigCiclo; dias: DiaCiclo[]; analise: AnaliseCiclo };

export interface Sintoma {
  id: string; data: string; hora: string | null; nome: string; intensidade: number | null;
  duracao_min: number | null; em_curso: boolean; tags: string[] | null; remedio: string | null; observacao: string | null;
}
export interface RegistroCuidado { id: string; data: string; observacao: string | null; arquivo_path: string | null; arquivo_nome: string | null }
export interface Cuidado {
  id: string; nome: string; tipo: string; intervalo: number | null; unidade: string | null; proxima_data: string | null;
  lembrete_ativo: boolean; avisar_dias: number; observacao: string | null; registros: RegistroCuidado[];
}

// ── Datas ───────────────────────────────────────────────────────────
export const diasEntre = (a: string, b: string) =>
  Math.round((Date.parse(`${b.slice(0, 10)}T12:00:00Z`) - Date.parse(`${a.slice(0, 10)}T12:00:00Z`)) / 86400000);
export const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const ddmmaa = (d: string) => `${ddmm(d)}/${d.slice(0, 4)}`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const semanaDe = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).getUTCDay();
export const diaMes = (d: string) => `${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1]}`;
export const diaSemanaMes = (d: string) => `${SEMANA[semanaDe(d)]}, ${diaMes(d)}`;
export const nomeMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
export const mesCurto = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1].slice(0, 3);
export const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`;

/** Grade do mês: dias com nulls até o primeiro cair no dia da semana certo (domingo = 0). */
export function gradeDoMes(mes: string): (string | null)[] {
  const ultimo = Number(somaDias(`${deslocaMes(mes, 1)}-01`, -1).slice(8, 10));
  return [...Array<null>(semanaDe(`${mes}-01`)).fill(null), ...Array.from({ length: ultimo }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)];
}

export type TipoDia = { menst?: 'real' | 'estimada' | 'prevista'; fertil?: boolean; ovulacao?: boolean };

/** O que pintar num dia do calendário. Menstruação vence a janela fértil. */
export function tipoDoDia(d: string, a: AnaliseCiclo): TipoDia {
  for (const c of a.ciclos) {
    if (d >= c.inicio && d <= c.fim) {
      const certo = c.fim_informado || d === c.inicio;
      return { menst: certo ? 'real' : d > a.hoje ? 'prevista' : 'estimada' };
    }
  }
  for (const p of a.previsoes) if (d >= p.inicio && d <= p.fim) return { menst: 'prevista' };
  for (const x of [...a.ciclos, ...a.previsoes]) {
    if (x.fertil && d >= x.fertil.inicio && d <= x.fertil.fim) return { fertil: true, ovulacao: d === x.fertil.ovulacao };
  }
  return {};
}

// ── Sintomas ────────────────────────────────────────────────────────
export const INTENSIDADES = ['', 'Muito leve', 'Leve', 'Moderada', 'Forte', 'Muito forte'];

export function duracaoTexto(min: number | null): string {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  if (min < 1440) {
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
  }
  return plural(Math.round(min / 1440), 'dia', 'dias');
}

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b), m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Nomes registrados, do mais frequente pro menos. */
export function nomesDe(rs: Sintoma[]): { nome: string; vezes: number }[] {
  const m = new Map<string, { nome: string; vezes: number }>();
  for (const r of rs) {
    const k = r.nome.trim().toLowerCase();
    const x = m.get(k);
    if (x) x.vezes++; else m.set(k, { nome: r.nome, vezes: 1 });
  }
  return [...m.values()].sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome));
}

export interface ResumoSintoma {
  vezes: number; porMes: { mes: string; vezes: number; intensidade: number | null }[];
  intensidade: number | null; duracao: number | null; intervalo: number | null;
  gatilhos: { nome: string; vezes: number }[]; remedios: { nome: string; vezes: number }[];
  horario: string | null; tendencia: string | null;
}

/** Resumo de um sintoma nos últimos `meses` (o mês de hoje incluído). */
export function resumoDoSintoma(todos: Sintoma[], nome: string, meses: number, hoje: string): ResumoSintoma {
  const mesAtual = mesDe(hoje), primeiro = deslocaMes(mesAtual, 1 - meses);
  const rs = todos.filter((r) => igual(r.nome, nome) && mesDe(r.data) >= primeiro && r.data.slice(0, 10) <= hoje)
    .sort((a, b) => a.data.localeCompare(b.data));
  const ints = (l: Sintoma[]) => l.filter((r) => r.intensidade).map((r) => r.intensidade as number);
  const porMes = Array.from({ length: meses }, (_, i) => {
    const mes = deslocaMes(primeiro, i), l = rs.filter((r) => mesDe(r.data) === mes);
    return { mes, vezes: l.length, intensidade: media(ints(l)) };
  });
  const dias = [...new Set(rs.map((r) => r.data.slice(0, 10)))];
  const contar = (xs: string[]) => {
    const m = new Map<string, number>();
    xs.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
    return [...m].map(([n, vezes]) => ({ nome: n, vezes })).sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome)).slice(0, 5);
  };
  // Horário: só com 4 registros com hora e metade deles no mesmo turno.
  const turnos = rs.filter((r) => r.hora).map((r) => { const h = Number((r.hora as string).slice(0, 2)); return h < 6 ? 'de madrugada' : h < 12 ? 'de manhã' : h < 18 ? 'à tarde' : 'à noite'; });
  const t = contar(turnos)[0];
  // Tendência: últimos 60 dias × os 60 anteriores. Pouco dado não vira conclusão,
  // e quem começou a anotar há menos de 4 meses não tem "antes" pra comparar.
  let tendencia: string | null = null;
  const c60 = somaDias(hoje, -59), c120 = somaDias(hoje, -119);
  const desse = todos.filter((r) => igual(r.nome, nome));
  const primeiroRegistro = todos.reduce((m, r) => (r.data < m ? r.data : m), '9999');
  const agora = desse.filter((r) => r.data >= c60), antes = desse.filter((r) => r.data >= c120 && r.data < c60);
  if (primeiroRegistro.slice(0, 10) <= somaDias(c120, 14) && agora.length + antes.length >= 5) {
    const ia = media(ints(agora)), ib = media(ints(antes));
    if (agora.length >= antes.length * 1.5 && agora.length - antes.length >= 2) tendencia = `Mais frequente: ${agora.length} nos últimos 60 dias, contra ${antes.length} nos 60 anteriores.`;
    else if (antes.length >= agora.length * 1.5 && antes.length - agora.length >= 2) tendencia = `Menos frequente: ${agora.length} nos últimos 60 dias, contra ${antes.length} nos 60 anteriores.`;
    else if (ia && ib && agora.length >= 2 && antes.length >= 2 && Math.abs(ia - ib) >= 0.8) tendencia = `A intensidade ${ia > ib ? 'aumentou' : 'diminuiu'} nos últimos 60 dias.`;
  }
  return {
    vezes: rs.length, porMes, intensidade: media(ints(rs)),
    duracao: mediana(rs.filter((r) => r.duracao_min).map((r) => r.duracao_min as number)),
    intervalo: dias.length >= 3 ? Math.round(diasEntre(dias[0], dias[dias.length - 1]) / (dias.length - 1)) : null,
    gatilhos: contar(rs.flatMap((r) => r.tags || [])), remedios: contar(rs.flatMap((r) => (r.remedio ? [r.remedio] : []))),
    horario: turnos.length >= 4 && t.vezes / turnos.length > 0.5 ? t.nome : null, tendencia,
  };
}

/** "a cada 6 meses", "uma vez só". */
export function repeticaoTexto(n: number | null, u: string | null): string {
  if (!n || !u) return 'Uma vez só';
  const um: Record<string, string> = { dias: 'Todo dia', semanas: 'Toda semana', meses: 'Todo mês', anos: 'Todo ano' };
  return n === 1 ? um[u] : `A cada ${n} ${u}`;
}

/** "hoje", "amanhã", "em 12 dias", "em 5 meses", "há 3 dias". */
export function quandoTexto(d: string, hoje: string): string {
  const n = diasEntre(hoje, d);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  const abs = Math.abs(n), t = abs < 60 ? plural(abs, 'dia', 'dias') : plural(Math.round(abs / 30.4), 'mês', 'meses');
  return n > 0 ? `em ${t}` : `há ${t}`;
}
