// =============================================================================
// AS VEZES DE UMA CONTA FIXA NO MÊS — semanal e "a cada X dias" (dez/2026).
//
// Porte FIEL de `sora-backend/src/services/vezesDoMes.js` (a fonte; o cron
// decide o que lança por lá). Eval: lib/vezes-do-mes.eval.mjs compara os dois.
//
// Barbeiro de R$ 40 quinzenal = R$ 80 no mês. "Paguei" quita UMA vez (a mais
// antiga em aberto) → "R$ 40 de 80". Cada vez se resolve assim:
//   1. ajuste do DIA (`competencia = 'YYYY-MM-DD'`): pulado | pago | valor;
//   2. as transações do mês ocupam as vezes ainda abertas, da mais antiga pra
//      mais nova, na ordem em que foram criadas;
//   3. "pular este mês" (ajuste `pulado` com competência do MÊS) leva todas as
//      vezes que não tiverem pagamento.
// =============================================================================
import { venceEm, ultimoDiaDoMes, type RecorrenciaQuando } from './frequencia-recorrencia';

export type EstadoVez = 'aberta' | 'paga' | 'lancada' | 'pulada';
export type Vez = {
  data: string;
  estado: EstadoVez;
  /** null = o valor da regra. */
  valor: number | null;
  transacaoId: string | null;
  /** Conta conectada: paga sem lançamento (o banco traz a cobrança). */
  semLancamento: boolean;
};
/** Linha do banco (`id`) ou quitação da rota /ocorrencias (`transacaoId`). */
export type TxDaVez = { id?: string | number | null; transacaoId?: string | null; pago?: boolean | null; valor?: number | string | null; created_at?: string | null; criadoEm?: string | null };
/** Aceita o formato do banco (`novo_valor`) e o da rota /ocorrencias (`novoValor`). */
export type AjusteDaVez = { competencia?: string | null; status?: string | null; novo_valor?: number | string | null; novoValor?: number | string | null };

const pad = (n: number) => String(n).padStart(2, '0');
export const ehDia = (s: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

/** Datas ('YYYY-MM-DD') em que a conta cai no mês 'YYYY-MM' — pela regra do cron. */
export function datasDoMes(rec: RecorrenciaQuando, ym: string): string[] {
  const [ano, mes] = String(ym || '').slice(0, 7).split('-').map(Number);
  if (!ano || !mes) return [];
  const out: string[] = [];
  const ultimo = ultimoDiaDoMes(ano, mes);
  for (let d = 1; d <= ultimo; d += 1) {
    const dia = `${ano}-${pad(mes)}-${pad(d)}`;
    if (venceEm(rec, dia)) out.push(dia);
  }
  return out;
}

/** Ordem de criação, estável: created_at e depois id; sem os dois, a de entrada. */
function ordemDeCriacao<T extends TxDaVez>(txs: T[] | null | undefined): T[] {
  const criado = (t: TxDaVez) => String(t.created_at ?? t.criadoEm ?? '');
  return (txs || []).map((t, i) => ({ t, i })).sort((a, b) => {
    const ca = criado(a.t), cb = criado(b.t);
    if (ca !== cb) return ca < cb ? -1 : 1;
    const ia = String(a.t.id ?? a.t.transacaoId ?? ''), ib = String(b.t.id ?? b.t.transacaoId ?? '');
    if (ia !== ib) return ia < ib ? -1 : 1;
    return a.i - b.i;
  }).map((x) => x.t);
}

/**
 * Estado de cada vez da conta no mês.
 * `transacoes`: as DESTA conta NESTA competência. `ajustes`: desta conta (só
 * os do mês e dos dias do mês valem).
 */
export function estadoDasVezes(
  rec: RecorrenciaQuando, ym: string,
  dados: { transacoes?: TxDaVez[] | null; ajustes?: AjusteDaVez[] | null } = {},
): Vez[] {
  const comp = String(ym || '').slice(0, 7);
  const vezes: Vez[] = datasDoMes(rec, comp).map((data) => ({
    data, estado: 'aberta', valor: null, transacaoId: null, semLancamento: false,
  }));
  const porDia = new Map(vezes.map((v) => [v.data, v]));

  let mesPulado = false;
  for (const a of dados.ajustes || []) {
    const dia = String(a?.competencia || '');
    const novo = a?.novo_valor ?? a?.novoValor;
    if (dia === comp && a.status === 'pulado') { mesPulado = true; continue; }
    if (!ehDia(dia) || dia.slice(0, 7) !== comp) continue;
    const v = porDia.get(dia);
    if (!v) continue;
    if (a.status === 'pulado') { v.estado = 'pulada'; v.valor = null; }
    else if (a.status === 'pago') {
      v.estado = 'paga'; v.semLancamento = true;
      v.valor = Number(novo) > 0 ? Number(novo) : null;
    } else if (a.status === 'valor' && Number(novo) > 0 && v.estado === 'aberta') {
      v.valor = Number(novo);
    }
  }

  for (const t of ordemDeCriacao(dados.transacoes)) {
    const v = vezes.find((x) => x.estado === 'aberta');
    if (!v) break;
    v.estado = t.pago === false ? 'lancada' : 'paga';
    const tid = t.id ?? t.transacaoId;
    v.transacaoId = tid != null && tid !== '' ? String(tid) : null;
    if (t.valor != null && Number.isFinite(Number(t.valor))) v.valor = Number(t.valor);
  }
  if (mesPulado) for (const v of vezes) if (v.estado === 'aberta') { v.estado = 'pulada'; v.valor = null; }
  return vezes;
}

export type ResumoVezes = {
  total: number; pago: number; aberto: number;
  nPagas: number; nContam: number; nVezes: number;
  /** A próxima a quitar (aberta ou lançada pendente). */
  proxima: string | null;
};

/** Quanto o mês pesa, quanto já foi, o que falta. Pulada não pesa. */
export function resumoDasVezes(vezes: Vez[] | null | undefined, valorDaRegra: unknown): ResumoVezes {
  const regra = Number(valorDaRegra) || 0;
  const valorDe = (v: Vez) => (v.valor != null ? v.valor : regra);
  let total = 0, pago = 0, aberto = 0, nPagas = 0, nContam = 0;
  let proxima: string | null = null;
  for (const v of vezes || []) {
    if (v.estado === 'pulada') continue;
    nContam += 1;
    total += valorDe(v);
    if (v.estado === 'paga') { pago += valorDe(v); nPagas += 1; }
    else {
      aberto += valorDe(v);
      if (!proxima) proxima = v.data;
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { total: r2(total), pago: r2(pago), aberto: r2(aberto), nPagas, nContam, nVezes: (vezes || []).length, proxima };
}
