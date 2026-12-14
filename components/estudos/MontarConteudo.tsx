'use client';

// =============================================================================
// Monta módulos e aulas de uma vez: em quantidades iguais ("3 módulos, 6 aulas
// de 30 min") ou por uma lista colada. Só devolve o que seria criado (`onMudar`);
// quem usa é que grava. Vive no cadastro do curso e na tela dele.
// =============================================================================

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Layers, ListPlus } from 'lucide-react';
import { contar, fmtMin, lerDuracao, lerLista, maiuscula, montarIguais, palavras, totalDe, type ModuloNovo } from '@/lib/conteudo-curso';

// 16px no celular: abaixo disso o iPhone dá zoom sozinho ao focar.
export const CAMPO = 'input min-h-11 text-base sm:text-sm';
export const Rotulo = ({ children }: { children: ReactNode }) => <span className="block text-xs font-semibold text-muted-foreground mb-1.5">{children}</span>;

export function textoTotal(novos: ModuloNovo[], tipo?: string | null): string {
  const t = totalDe(novos), p = palavras(tipo);
  return [t.modulos ? contar(t.modulos, p.modulo, p.modulos) : '', t.aulas ? contar(t.aulas, p.aula, p.aulas) : '', t.min ? fmtMin(t.min) : ''].filter(Boolean).join(', ');
}

const EXEMPLO = {
  curso: 'Módulo 1: Introdução\nBoas-vindas 5 min\nPrimeiros passos 30 min\n\nMódulo 2: Prática\nExercícios 1h20',
  disciplina: 'Português:\nInterpretação de texto\nCrase 45 min\n\nMatemática:\nPorcentagem 1h',
  aulas: 'Boas-vindas 5 min\nPrimeiros passos 30 min',
};

/** `modulo`: acrescentar só aulas, nele. `jaTem`: pra continuar a numeração. */
export default function MontarConteudo({ tipo, modulo, jaTem = { modulos: 0, aulas: 0 }, onMudar }: {
  tipo?: string | null; modulo?: { id: string | null; nome: string }; jaTem?: { modulos: number; aulas: number }; onMudar: (novos: ModuloNovo[]) => void;
}) {
  const p = palavras(tipo), id = useId(), soAulas = modulo !== undefined, uma = p.aula === 'aula' ? 'uma' : 'um';
  const [modo, setModo] = useState<'iguais' | 'lista'>(tipo === 'concurso' ? 'lista' : 'iguais');
  const [nMod, setNMod] = useState(''), [nAulas, setNAulas] = useState('');
  const [dur, setDur] = useState(''), [texto, setTexto] = useState('');
  const min = lerDuracao(dur), destino = modulo?.id, { modulos: jaModulos, aulas: jaAulas } = jaTem;

  const novos = useMemo<ModuloNovo[]>(() => {
    if (min === undefined) return [];
    if (!soAulas) return modo === 'lista' ? lerLista(texto, min) : montarIguais({ modulos: Number(nMod) || 0, aulas: Number(nAulas) || 0, min, tipo, jaModulos });
    const aulas = modo === 'lista'
      ? lerLista(texto, min).flatMap((m) => m.aulas)
      : Array.from({ length: Number(nAulas) || 0 }, (_, i) => ({ titulo: `${maiuscula(palavras(tipo).aula)} ${jaAulas + i + 1}`, duracao_min: min }));
    return aulas.length ? [{ id: destino || undefined, nome: null, aulas }] : [];
  }, [modo, texto, min, nMod, nAulas, tipo, soAulas, destino, jaModulos, jaAulas]);
  useEffect(() => { onMudar(novos); }, [novos]); // eslint-disable-line react-hooks/exhaustive-deps

  const numero = (v: string, set: (s: string) => void, max: number) => ({
    value: v, inputMode: 'numeric' as const, className: `${CAMPO} tabular text-center`,
    onChange: (e: { target: { value: string } }) => { const d = e.target.value.replace(/\D/g, '').slice(0, 4); set(d && Number(d) > max ? String(max) : d); },
  });
  const duracao = { value: dur, onChange: (e: { target: { value: string } }) => setDur(e.target.value.slice(0, 12)), placeholder: '30', 'aria-invalid': min === undefined, 'aria-describedby': `${id}-total` };
  const t = totalDe(novos);

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Como adicionar" className="grid grid-cols-2 gap-1 rounded-2xl bg-muted/60 p-1">
        {([['iguais', 'Em quantidade', Layers], ['lista', 'Colar uma lista', ListPlus]] as const).map(([v, l, Icon]) => (
          <button key={v} type="button" role="radio" aria-checked={modo === v} onClick={() => setModo(v)}
                  className={`min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold transition-colors ${modo === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
            <Icon size={15} aria-hidden /> {l}
          </button>
        ))}
      </div>

      {modo === 'iguais' ? (
        <div className={`grid gap-3 ${soAulas ? 'grid-cols-2' : 'grid-cols-3'} items-end`}>
          {!soAulas && <label className="block min-w-0"><Rotulo>{maiuscula(p.modulos)}</Rotulo><input placeholder="3" {...numero(nMod, setNMod, 100)} /></label>}
          <label className="block min-w-0"><Rotulo>{maiuscula(p.aulas)}{!soAulas && ' em cada'}</Rotulo><input placeholder="6" {...numero(nAulas, setNAulas, 500)} /></label>
          <label className="block min-w-0"><Rotulo>Minutos cada</Rotulo><input {...duracao} className={`${CAMPO} tabular text-center`} /></label>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block"><Rotulo>{soAulas ? `${maiuscula(uma)} ${p.aula} por linha` : `Cole ou digite, ${uma} ${p.aula} por linha`}</Rotulo>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value.slice(0, 60000))} rows={7} spellCheck={false}
                      placeholder={soAulas ? EXEMPLO.aulas : p.modulo === 'disciplina' ? EXEMPLO.disciplina : EXEMPLO.curso} className={`${CAMPO} resize-y leading-relaxed`} /></label>
          {!soAulas && <p className="text-xs text-muted-foreground leading-relaxed">Termine o nome {p.modulo === 'módulo' ? 'do' : 'da'} {p.modulo} com dois-pontos (:). A duração no fim da linha é opcional.</p>}
          <label className="flex items-center gap-3"><span className="flex-1 text-xs font-semibold text-muted-foreground leading-snug">Minutos pra {uma === 'uma' ? 'as' : 'os'} que estão sem duração</span>
            <input {...duracao} className={`${CAMPO} tabular text-center !w-24 flex-shrink-0`} /></label>
        </div>
      )}

      <div id={`${id}-total`} aria-live="polite">
        {min === undefined ? <p className="text-sm text-red-600 dark:text-red-400">Não entendi a duração. Escreva os minutos, como 30, ou 1h20.</p>
          : t.aulas + t.modulos > 0 && (
            <div className="rounded-2xl bg-violet-500/10 px-4 py-3">
              <p className="text-sm font-bold text-foreground tabular">{textoTotal(novos, tipo)}</p>
              {modo === 'lista' && (
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {novos.slice(0, 40).map((m, i) => (
                    <li key={i} className="leading-relaxed break-words"><span className="font-semibold text-foreground">{soAulas ? modulo.nome : m.nome || `Sem ${p.modulo}`}</span>: {m.aulas.length
                      ? m.aulas.slice(0, 4).map((a) => a.titulo + (a.duracao_min ? ` (${fmtMin(a.duracao_min)})` : '')).join(', ') + (m.aulas.length > 4 ? ` e mais ${m.aulas.length - 4}` : '')
                      : `nenh${uma} ${p.aula} ainda`}</li>
                  ))}
                  {novos.length > 40 && <li>e mais {novos.length - 40}</li>}
                </ul>
              )}
            </div>
          )}
      </div>
    </div>
  );
}
