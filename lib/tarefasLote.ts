// =============================================================================
// Reagendar várias tarefas de uma vez: datas sugeridas, textos e o efeito na
// lista. Puro — eval:tarefas-lote. Quem decide o que muda é o servidor
// (sora-backend/src/services/tarefasLote.js).
// =============================================================================

export type TarefaLote = { id: string; titulo?: string | null; concluida?: boolean | null; data_vencimento?: string | null; hora?: string | null };
/** `sub` = tarefa de um compromisso (outra tabela no servidor). */
export type Mudada = { id: string; de: string | null; sub?: boolean };
export type ResultadoLote = { data: string; mudadas: Mudada[]; iguais: number; ignoradas: number; faltaram: number };
export type ResultadoDesfazer = { voltaram: string[]; mantidas: number };

const meioDia = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const diaDe = (t: { data_vencimento?: string | null }) => String(t.data_vencimento || '').slice(0, 10);

export function somaDias(iso: string, n: number): string {
  const d = meioDia(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "segunda, 14 de dezembro" — com o ano só quando não é o deste ano. */
export function dataPorExtenso(iso: string, hoje: string): string {
  const semana = meioDia(iso).toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' }).replace('-feira', '');
  const dia = meioDia(iso).toLocaleDateString('pt-BR', {
    day: 'numeric', month: 'long', timeZone: 'UTC', ...(iso.slice(0, 4) !== hoje.slice(0, 4) ? { year: 'numeric' as const } : {}),
  });
  return `${semana}, ${dia}`;
}

/** "dom., 13 de dez." — cabe em meia tela de celular. */
export const dataCurta = (iso: string) =>
  meioDia(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Hoje, amanhã, a próxima segunda e daqui a 7 dias; sem dois botões do mesmo dia. */
export function datasSugeridas(hoje: string): { rotulo: string; data: string }[] {
  const ateSegunda = ((8 - meioDia(hoje).getUTCDay()) % 7) || 7;
  const todas = [
    { rotulo: 'Hoje', data: hoje },
    { rotulo: 'Amanhã', data: somaDias(hoje, 1) },
    { rotulo: 'Segunda', data: somaDias(hoje, ateSegunda) },
    { rotulo: 'Em 7 dias', data: somaDias(hoje, 7) },
  ];
  return todas.filter((x, i) => todas.findIndex((y) => y.data === x.data) === i);
}

/** Aceita a data digitada? (o campo entrega "0202-12-20" com o ano pela metade) */
export const dataAceita = (data: string, hoje: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(data) && data >= hoje && data <= somaDias(hoje, 3650);

export const ehAtrasada = (t: TarefaLote, hoje: string) => !t.concluida && !!t.data_vencimento && diaDe(t) < hoje;

/** Marca todas; se já estavam todas marcadas, desmarca. Não mexe nas de fora. */
export function alternarTodas(marcadas: ReadonlySet<string>, ids: string[]): Set<string> {
  const r = new Set(marcadas);
  const tira = ids.length > 0 && ids.every((id) => r.has(id));
  for (const id of ids) { if (tira) r.delete(id); else r.add(id); }
  return r;
}

export const nTarefas = (n: number) => `${n} ${n === 1 ? 'tarefa' : 'tarefas'}`;

/** O que aconteceu, contando o que NÃO mudou e por quê. */
export function textoDoResultado(r: ResultadoLote, hoje: string): string {
  const n = r.mudadas.length;
  const quando = r.data === hoje ? 'hoje' : r.data === somaDias(hoje, 1) ? 'amanhã' : dataPorExtenso(r.data, hoje);
  const partes: string[] = [];
  if (n) partes.push(`${nTarefas(n)} ${n === 1 ? 'reagendada' : 'reagendadas'} para ${quando}.`);
  if (r.iguais) partes.push(n ? `${r.iguais} já ${r.iguais === 1 ? 'estava' : 'estavam'} nesse dia.` : r.iguais === 1 ? 'A tarefa já estava nesse dia.' : 'As tarefas já estavam nesse dia.');
  if (r.ignoradas) partes.push(`${nTarefas(r.ignoradas)} já ${r.ignoradas === 1 ? 'tinha sido concluída ou excluída' : 'tinham sido concluídas ou excluídas'}.`);
  return partes.join(' ');
}

export function textoDoDesfazer(r: ResultadoDesfazer): string {
  const n = r.voltaram.length;
  if (!r.mantidas) return n === 1 ? 'A tarefa voltou para a data anterior.' : `${nTarefas(n)} voltaram para as datas anteriores.`;
  const ficou = r.mantidas === 1 ? '1 mudou depois e ficou como está.' : `${r.mantidas} mudaram depois e ficaram como estão.`;
  return n ? `${nTarefas(n)} ${n === 1 ? 'voltou' : 'voltaram'}. ${ficou}` : `Nada voltou: ${ficou}`;
}

/** A lista da tela depois do lote. O banco guarda o dia à meia-noite UTC. */
export function aplicarLote<T extends TarefaLote>(lista: T[], r: ResultadoLote): T[] {
  const ids = new Set(r.mudadas.map((m) => m.id));
  return lista.map((t) => (ids.has(t.id) ? { ...t, data_vencimento: `${r.data}T00:00:00+00:00` } : t));
}

export function aplicarDesfazer<T extends TarefaLote>(lista: T[], mudadas: Mudada[], r: ResultadoDesfazer): T[] {
  const voltou = new Set(r.voltaram);
  const de = new Map(mudadas.filter((m) => voltou.has(m.id)).map((m) => [m.id, m.de]));
  return lista.map((t) => (de.has(t.id) ? { ...t, data_vencimento: de.get(t.id) ?? null, ...(de.get(t.id) ? {} : { hora: null }) } : t));
}
