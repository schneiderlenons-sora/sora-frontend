'use client';

// Módulos e aulas de UM curso. Marcar aparece na hora e volta atrás se o
// servidor recusar; as listas de cursos recebem o progresso novo junto.

import { useCallback, useMemo, useRef, useState } from 'react';
import { useSWRConfig } from 'swr';
import { api, type ConteudoDoCurso } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { resumir, type Aula } from '@/lib/conteudo-curso';

const LISTAS = /^(cursos:all|conc:cursos|fac:cursos):/;

export function useConteudoCurso(cursoId: string | null | undefined, opcoes: { portao?: boolean } = {}) {
  const { data, error, mutate } = useApi<ConteudoDoCurso>(cursoId ? `est:conteudo:${cursoId}` : null, () => api.estudos.conteudo.ler(cursoId!), opcoes);
  const { mutate: outras } = useSWRConfig();
  const emVoo = useRef(new Set<string>());
  const [ocupadas, setOcupadas] = useState<ReadonlySet<string>>(new Set());

  const espalhar = useCallback((d: ConteudoDoCurso) => {
    const r = resumir(d.aulas);
    void outras((k) => typeof k === 'string' && LISTAS.test(k), (l: any) => (Array.isArray(l)
      ? l.map((c) => (c.id === d.curso.id ? { ...c, ...(r.aulas ? { progresso_pct: r.pct, conteudo: r } : { conteudo: null }) } : c)) : l), { revalidate: false });
  }, [outras]);

  /** Resposta de quem escreve: é o curso inteiro, já atualizado. */
  const trocar = useCallback(async (p: Promise<ConteudoDoCurso>) => {
    const d = await p;
    await mutate(d, { revalidate: false });
    espalhar(d);
    return d;
  }, [mutate, espalhar]);

  const local = useCallback(async (id: string, patch: Partial<Aula>) => {
    const d = await mutate((a) => (a ? { ...a, aulas: a.aulas.map((x) => (x.id === id ? { ...x, ...patch } : x)) } : a), { revalidate: false });
    if (d) espalhar(d);
  }, [mutate, espalhar]);

  /** Marca ou desmarca. Enquanto uma aula grava, outro toque nela é ignorado. */
  const concluir = useCallback(async (a: Aula, concluida: boolean, hoje: string, registrar = true) => {
    if (emVoo.current.has(a.id)) return null;
    emVoo.current.add(a.id); setOcupadas(new Set(emVoo.current));
    try {
      await local(a.id, { concluida_em: concluida ? hoje : null });
      const r = await api.estudos.conteudo.concluirAula(a.id, concluida, registrar);
      await local(a.id, r.aula);
      return r;
    } catch (e) {
      await local(a.id, { concluida_em: a.concluida_em });
      throw e;
    } finally { emVoo.current.delete(a.id); setOcupadas(new Set(emVoo.current)); }
  }, [local]);

  return useMemo(() => ({ dados: data, erro: error, ocupadas, trocar, concluir, recarregar: () => mutate() }), [data, error, ocupadas, trocar, concluir, mutate]);
}
export type LojaConteudo = ReturnType<typeof useConteudoCurso>;
