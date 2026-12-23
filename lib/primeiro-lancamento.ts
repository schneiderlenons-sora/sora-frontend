// =============================================================================
// "QUANDO A SORA LANÇA A PRIMEIRA VEZ SOZINHA?" — regra pura (eval:primeiro-lancamento).
//
// Relato (Tatiane, 30/11/2026): "os lançamentos recorrentes não estão sendo
// gerados automaticamente". O cron NÃO estava parado (lança de 8 a 47 por dia na
// base inteira). O que ela viveu: criou as contas fixas NO DIA do vencimento, de
// tarde, e esperou o lançamento daquele dia. Só que o cron age uma vez por dia,
// de manhã (JOB 1A: roda às hh:00 e só trabalha de 8h a 10h de São Paulo), e uma
// recorrência nunca dispara "retroativo" (`data_inicio` = o dia em que foi
// criada). A de hoje ficava de fora, a próxima só no mês seguinte — e NENHUMA
// tela dizia isso. Medido: 47 das 775 recorrências ativas (6%) nasceram assim.
//
// Esta regra diz QUANDO é a primeira vez, pra tela contar antes de salvar. Ela
// espelha `venceHoje` do backend (comparada contra ele, caso a caso, no eval).
// =============================================================================
import { primeiraOcorrencia, type Frequencia } from '@/lib/frequencia-recorrencia';

/** O JOB 1A roda às hh:00 e só age nas horas 8, 9 e 10 (fuso de São Paulo). */
export const ULTIMA_HORA_DO_CRON = 10;

/** Hora cheia (0–23) em São Paulo. */
export function horaSP(agora: Date = new Date()): number {
  const h = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora);
  return Number(h) % 24;
}

/** Soma dias a um 'YYYY-MM-DD' (só calendário, sem fuso). */
function somaDias(dia: string, n: number): string {
  const [Y, M, D] = dia.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(Y, M - 1, D + n)).toISOString().slice(0, 10);
}

export type PrimeiroLancamento = {
  /** O dia da 1ª vez em que a Sora age sozinha. */
  data: string;
  /** A ocorrência de HOJE existe, mas o cron já passou: ela não será lançada sozinha. */
  hojeFicouDeFora: boolean;
};

/**
 * @param hoje 'YYYY-MM-DD' em São Paulo (o `data_inicio` que o servidor grava)
 * @param hora hora cheia (0–23) de São Paulo no momento de salvar
 */
export function primeiroLancamentoAutomatico(p: {
  frequencia?: Frequencia;
  diaVencimento?: number | null;
  diaSemana?: number | null;
  mesVencimento?: number | null;
  /** "A cada X dias": a próxima vez escolhida na tela e o intervalo. */
  inicio?: string | null;
  intervaloDias?: number | null;
  hoje: string;
  hora: number;
}): PrimeiroLancamento | null {
  if (p.frequencia === 'dias') {
    const n = Number(p.intervaloDias);
    if (!(n >= 2)) return null;
    const ancora = String(p.inicio || p.hoje).slice(0, 10);
    const primeira = ancora < p.hoje ? p.hoje : ancora;
    if (primeira === p.hoje && p.hora >= ULTIMA_HORA_DO_CRON) return { data: somaDias(p.hoje, n), hojeFicouDeFora: true };
    return { data: primeira, hojeFicouDeFora: false };
  }
  const args = { frequencia: p.frequencia, diaVencimento: p.diaVencimento, diaSemana: p.diaSemana, mesVencimento: p.mesVencimento };
  const primeira = primeiraOcorrencia({ ...args, dataInicio: p.hoje });
  if (!primeira) return null;
  // Hoje é o dia, mas as 8h–10h já passaram: pula pra a ocorrência seguinte.
  if (primeira === p.hoje && p.hora >= ULTIMA_HORA_DO_CRON) {
    const seguinte = primeiraOcorrencia({ ...args, dataInicio: somaDias(p.hoje, 1) });
    return seguinte ? { data: seguinte, hojeFicouDeFora: true } : null;
  }
  return { data: primeira, hojeFicouDeFora: false };
}

const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Frases prontas pra tela (a regra mora acima; aqui só o texto). */
export function frasesDoPrimeiroLancamento(r: PrimeiroLancamento): { primeira: string; hoje: string | null } {
  return {
    primeira: `Primeira vez que lanço sozinha: ${dataBR(r.data)}.`,
    hoje: r.hojeFicouDeFora
      ? 'A de hoje já passou da hora do meu lançamento (de manhã): ela fica em Previstos → Contas pra você marcar como paga.'
      : null,
  };
}
