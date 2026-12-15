'use client';

// Subtarefas da pessoa (de tarefas e compromissos), numa leitura só. Marcar e
// editar aparece na hora e volta atrás se o servidor recusar. Sem a migration
// 223, `liberado` é false e as telas escondem a parte nova.

import { useCallback, useMemo, useState } from 'react';
import { useSWRConfig } from 'swr';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { DonoSub, Rascunho, Subtarefa } from '@/lib/subtarefas';
import type { EventoSub } from '@/lib/tarefasEvento';

type Dados = { liberado: boolean; itens: Subtarefa[]; anexos_tarefas: Record<string, number>; eventos?: Record<string, EventoSub> };

export function useSubtarefas(phone: string | null | undefined) {
  const { data, error, mutate } = useApi<Dados>(phone ? `grow:subtarefas:${phone}` : null, () => api.grow.subtarefas.listar(phone!), { portao: false });
  const { mutate: outras } = useSWRConfig();
  // Subtarefa com data aparece na Agenda.
  const agenda = useCallback(() => { void outras(`grow:feed:${phone}`); }, [outras, phone]);
  const local = useCallback((f: (l: Subtarefa[]) => Subtarefa[]) =>
    mutate((d) => (d ? { ...d, itens: f(d.itens) } : d), { revalidate: false }), [mutate]);

  const criar = useCallback(async (dono: DonoSub, itens: Rascunho[]) => {
    const novas = await api.grow.subtarefas.criar(dono, itens);
    await local((l) => [...l, ...novas]);
    agenda();
  }, [local, agenda]);

  const editar = useCallback(async (s: Subtarefa, patch: Partial<Rascunho>) => {
    await local((l) => l.map((x) => (x.id === s.id ? { ...x, ...patch } as Subtarefa : x)));
    try {
      const r = await api.grow.subtarefas.editar(s.id, patch);
      await local((l) => l.map((x) => (x.id === s.id ? { ...x, ...r } : x)));
      agenda();
    } catch (e) { void mutate(); throw e; }
  }, [local, mutate, agenda]);

  const apagar = useCallback(async (id: string) => {
    await api.grow.subtarefas.deletar(id);
    await local((l) => l.filter((x) => x.id !== id));
    agenda();
  }, [local, agenda]);

  /** Reagendar várias: o servidor já gravou, aqui só a lista acompanha. Sem dia não há horário. */
  const mudarDatas = useCallback(async (mudancas: { id: string; data: string | null }[]) => {
    if (!mudancas.length) return;
    const m = new Map(mudancas.map((x) => [x.id, x.data]));
    await local((l) => l.map((x) => (m.has(x.id) ? { ...x, data: m.get(x.id) ?? null, hora: m.get(x.id) ? x.hora : null } : x)));
    void mutate();
    agenda();
  }, [local, mutate, agenda]);

  const contarAnexos = useCallback((tipo: 'tarefa' | 'subtarefa', id: string, n: number) =>
    mutate((d) => (!d ? d : tipo === 'tarefa' ? { ...d, anexos_tarefas: { ...d.anexos_tarefas, [id]: n } }
      : { ...d, itens: d.itens.map((x) => (x.id === id ? { ...x, anexos: n } : x)) }), { revalidate: false }), [mutate]);

  return useMemo(() => ({
    liberado: !!data?.liberado, itens: data?.itens || [], anexosTarefas: data?.anexos_tarefas || {},
    /** Os compromissos que têm subtarefa, para a lista de Tarefas. */
    eventos: data?.eventos || {},
    /** Já respondeu (mesmo que com erro). */
    pronto: data !== undefined || !!error,
    criar, editar, apagar, mudarDatas, contarAnexos, recarregar: () => mutate(),
  }), [data, error, criar, editar, apagar, mudarDatas, contarAnexos, mutate]);
}
export type LojaSubtarefas = ReturnType<typeof useSubtarefas>;

/**
 * O que ainda não foi salvo no formulário: as subtarefas de uma tarefa nova e o
 * nome digitado no campo "Adicionar" sem apertar Enter. `gravar` roda depois que
 * a tarefa (ou o compromisso) existe, e só esvazia o que deu certo.
 */
export function useRascunhosSub(loja: LojaSubtarefas) {
  const [lista, setLista] = useState<Rascunho[]>([]);
  const [texto, setTexto] = useState('');
  async function gravar(dono: DonoSub) {
    const todos = [...lista.filter((r) => r.titulo.trim()), ...(texto.trim() ? [{ titulo: texto.trim() }] : [])];
    if (!todos.length) return;
    await loja.criar(dono, todos);
    setLista([]); setTexto('');
  }
  return { lista, setLista, texto, setTexto, gravar };
}
export type RascunhosSub = ReturnType<typeof useRascunhosSub>;
