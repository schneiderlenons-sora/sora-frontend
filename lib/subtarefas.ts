// =============================================================================
// Subtarefas (de tarefa e de compromisso): contas da tela. Puro, eval:subtarefas.
// As regras de gravação são do servidor (services/subtarefas.js).
// =============================================================================
export type Subtarefa = {
  id: string; tarefa_id: string | null; compromisso_id: string | null;
  titulo: string; observacao: string | null; data: string | null; hora: string | null;
  concluida: boolean; ordem: number; anexos?: number;
};
/** Ainda não salva: a tarefa está sendo criada agora. */
export type Rascunho = { titulo: string; data?: string | null; hora?: string | null; observacao?: string | null; concluida?: boolean };
export type DonoSub = { tarefa_id: string } | { compromisso_id: string };
export type Progresso = { total: number; feitas: number; atrasadas: number; tudo: boolean };

const ehDe = (s: Subtarefa, d: DonoSub) => ('tarefa_id' in d ? s.tarefa_id === d.tarefa_id : s.compromisso_id === d.compromisso_id);
export const subtarefasDe = (itens: Subtarefa[], d: DonoSub) => itens.filter((s) => ehDe(s, d));

export function progressoDe(l: Pick<Subtarefa, 'concluida' | 'data'>[], hoje: string): Progresso {
  const feitas = l.filter((s) => s.concluida).length;
  return { total: l.length, feitas, atrasadas: l.filter((s) => !s.concluida && s.data && s.data.slice(0, 10) < hoje).length, tudo: l.length > 0 && feitas === l.length };
}

/** "hoje às 10:00", "amanhã", "20/12", "atrasada, 10/12". */
export function quandoSub(data: string | null | undefined, hora: string | null | undefined, hoje: string, feita = false): string {
  if (!data) return '';
  const d = data.slice(0, 10);
  const dias = Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86400000);
  const [a, m, dd] = d.split('-');
  const dia = a === hoje.slice(0, 4) ? `${dd}/${m}` : `${dd}/${m}/${a}`;
  const rotulo = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : dias < 0 && !feita ? `atrasada, ${dia}` : dia;
  return hora ? `${rotulo} às ${hora}` : rotulo;
}

export const resumoDe = (p: Progresso) => `${p.feitas} de ${p.total} ${p.total === 1 ? 'subtarefa' : 'subtarefas'}`;
