// =============================================================================
// As tarefas criadas dentro de um COMPROMISSO, na lista geral de Tarefas
// (sugestão da Tatiane, dez/2026). Puro, eval:tarefas-evento.
//
// Elas continuam sendo subtarefas do compromisso: aqui só viram uma linha no
// formato que a lista já sabe agrupar, ordenar, buscar e reagendar. Nada é
// copiado, então marcar num lugar vale no outro.
//
// Em que dia entram:
//   · com data própria: na data dela (e pode atrasar, como qualquer tarefa);
//   · sem data: no dia do evento, até ele passar. NUNCA conta como atrasada,
//     porque a pessoa não deu prazo a ela; depois do evento fica em "Sem prazo".
// =============================================================================
import { diasEntre, MIN_INTERVALO, somarDias } from './agenda-periodo';
import type { Subtarefa } from './subtarefas';

export type EventoSub = {
  id: string; titulo: string; cor?: string | null; hora?: string | null;
  data: string; data_fim?: string | null; intervalo_dias?: number | null;
};
export type ItemEvento = {
  id: string; titulo: string; descricao: string | null; tags: string[]; concluida: boolean;
  data_vencimento: string | null; hora: string | null; prioridade: 'media'; status_kanban: 'a_fazer' | 'concluida';
  evento: EventoSub; sub: Subtarefa;
  /** O dia é o do evento, não dela. */
  diaDoEvento: boolean;
};

const dia = (v?: string | null) => String(v || '').slice(0, 10);

/** O evento hoje ou a próxima vez dele; null se já passou. Vários dias: enquanto dura, é hoje. */
export function proximoDia(e: Pick<EventoSub, 'data' | 'data_fim' | 'intervalo_dias'>, hoje: string): string | null {
  const ini = dia(e.data), fim = dia(e.data_fim);
  if (!ini) return null;
  if (hoje <= ini) return ini;
  if (!fim || fim <= ini) return null;
  const x = Number(e.intervalo_dias);
  if (Number.isInteger(x) && x >= MIN_INTERVALO) {
    const d = somarDias(ini, Math.ceil(diasEntre(ini, hoje) / x) * x);
    return d <= fim ? d : null;
  }
  return hoje <= fim ? hoje : null;
}

/** As subtarefas cujo compromisso veio junto. Sem Agenda no plano, `eventos` vem vazio. */
export function itensDeEvento(subs: Subtarefa[], eventos: Record<string, EventoSub>, hoje: string): ItemEvento[] {
  return subs.flatMap((s) => {
    const evento = s.compromisso_id ? eventos[s.compromisso_id] : undefined;
    if (!evento) return [];
    const diaDoEvento = !s.data;
    return [{
      id: s.id, titulo: s.titulo, descricao: s.observacao, tags: [evento.titulo], concluida: !!s.concluida,
      data_vencimento: s.data || proximoDia(evento, hoje), hora: s.data ? s.hora : null,
      prioridade: 'media', status_kanban: s.concluida ? 'concluida' : 'a_fazer',
      evento, sub: s, diaDoEvento,
    }];
  });
}

export const ehDeEvento = (t: unknown): t is ItemEvento => !!(t as ItemEvento | null)?.evento;

/** Os ids marcados, separados como o servidor espera. */
export function separarIds(itens: { id: string }[]): { ids: string[]; subtarefas: string[] } {
  return { ids: itens.filter((t) => !ehDeEvento(t)).map((t) => t.id), subtarefas: itens.filter(ehDeEvento).map((t) => t.id) };
}

/** "hoje", "amanhã", "em 5 dias", "20/12"; com o ano se não for este. Evento que já passou: a última data. */
export function quandoEvento(e: EventoSub, hoje: string): string {
  const prox = proximoDia(e, hoje);
  const d = prox || dia(e.data_fim) || dia(e.data);
  const n = diasEntre(hoje, d);
  if (prox && n === 0) return 'hoje';
  if (prox && n === 1) return 'amanhã';
  if (prox && n <= 7) return `em ${n} dias`;
  const [a, m, dd] = d.split('-');
  return a === hoje.slice(0, 4) ? `${dd}/${m}` : `${dd}/${m}/${a}`;
}
