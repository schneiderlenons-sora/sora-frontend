// =============================================================================
// HÁBITO "A CADA X DIAS" — porte fiel de sora-backend/src/services/habitoIntervalo.js
// (lá está a regra explicada). Mudou um lado, muda o outro:
// `npm run eval:habito-intervalo` compara os dois.
// =============================================================================
import { somaDias } from './hoje';

export const MIN_INTERVALO = 2;
export const MAX_INTERVALO = 365;
const TODOS_OS_DIAS = [1, 2, 3, 4, 5, 6, 7];

const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const diaDaSemana = (dia: string) => new Date(`${dia}T00:00:00Z`).getUTCDay() || 7;

export const intervaloValido = (n: any): boolean => Number.isInteger(n) && n >= MIN_INTERVALO && n <= MAX_INTERVALO;
export const porIntervalo = (h: any): boolean => intervaloValido(h?.intervalo_dias);

/** Dias em que o hábito foi feito, em ordem: os registros da tela + os antigos. */
export function feitosDe(h: any, registros: any[]): string[] {
  const s = new Set<string>(h.feitos_antes || []);
  for (const r of registros || []) if (r.habito_id === h.id && r.concluido) s.add(r.data);
  return [...s].sort();
}

/** Próxima data, olhando só o que foi feito ANTES de `antesDe`. */
export function proximaData(h: any, feitos: string[], antesDe: string): string {
  const desde = h.intervalo_desde || '';
  const validos = feitos.filter(d => d < antesDe && d >= desde);
  if (validos.length) return somaDias(validos[validos.length - 1], h.intervalo_dias);
  return h.intervalo_inicio || String(h.created_at || '2000-01-01').slice(0, 10);
}

/** O hábito está na lista de `dia`? */
export function ehDoDia(h: any, feitos: string[], dia: string): boolean {
  if (!porIntervalo(h)) return (h.dias_semana || TODOS_OS_DIAS).includes(diaDaSemana(dia));
  return feitos.includes(dia) || proximaData(h, feitos, dia) <= dia;
}

/** O hábito entra na conta (feitos/total) de `dia`? */
export function contaNoDia(h: any, feitos: string[], dia: string, hoje: string): boolean {
  if (!porIntervalo(h) || dia === hoje) return ehDoDia(h, feitos, dia);
  return feitos.includes(dia);
}

/** Vezes seguidas, e o recorde. Marcar em dias colados não infla a conta. */
export function sequencia(h: any, feitos: string[], hoje: string): { atual: number; maior: number } {
  const limite = h.intervalo_dias + Math.max(1, Math.round(h.intervalo_dias * 0.2));
  const minimo = Math.ceil(h.intervalo_dias / 2);
  let atual = 0, maior = 0;
  let anterior: string | null = null;
  for (const d of feitos) {
    if (d > hoje) break;
    const salto: number | null = anterior ? diasEntre(anterior, d) : null;
    if (salto === null || salto > limite) atual = 1;
    else if (salto >= minimo) atual += 1;
    maior = Math.max(maior, atual);
    anterior = d;
  }
  if (anterior && diasEntre(anterior, hoje) > limite) atual = 0;
  return { atual, maior };
}

/** "hoje", "amanhã", "em 5 dias", "atrasado há 3 dias". */
export function quandoTexto(proxima: string, hoje: string): string {
  const d = diasEntre(hoje, proxima);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d > 1) return `em ${d} dias`;
  return d === -1 ? 'atrasado há 1 dia' : `atrasado há ${-d} dias`;
}
