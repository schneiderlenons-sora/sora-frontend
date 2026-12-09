'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Bot, CalendarClock, CalendarDays, CreditCard, FlaskConical, FolderOpen, HeartPulse, Landmark, LineChart, ListTodo, Sparkles } from 'lucide-react';

// O ícone vai pelo NOME: a página é do servidor e não pode passar componente
// (função) pra um componente do navegador.
const ICONES = { Bot, CalendarClock, CalendarDays, CreditCard, FlaskConical, FolderOpen, HeartPulse, Landmark, LineChart, ListTodo, Sparkles };

// Junta várias seções da landing num bloco com abas: o visitante vê UMA por
// vez em vez de rolar por todas. As seções continuam as mesmas da landing
// principal (nenhuma cópia de markup); aqui só se tira a borda e o respiro de
// cima delas, porque o cabeçalho do bloco já separa.
//
// Todas ficam montadas (as escondidas com `hidden`): trocar de aba é instantâneo
// e o texto continua na página pra busca. As animações por IntersectionObserver
// só disparam quando a aba aparece, que é o que se quer.

export type Aba = { rotulo: string; icone: keyof typeof ICONES; conteudo: ReactNode };

export default function BlocoAbas({ id, titulo, sub, abas }: { id: string; titulo: string; sub: string; abas: Aba[] }) {
  const [ativa, setAtiva] = useState(0);
  const base = useId();
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  const teclas = (e: KeyboardEvent) => {
    const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const nova = (ativa + passo + abas.length) % abas.length;
    setAtiva(nova);
    botoes.current[nova]?.focus();
  };

  return (
    <section id={id} className="relative scroll-mt-20 pt-20 lg:pt-28 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 text-center lg:text-left">
        <h2 className="max-w-2xl mx-auto lg:mx-0 text-4xl sm:text-5xl font-bold leading-[1.05] tracking-[-0.03em] text-zinc-900 dark:text-white">{titulo}</h2>
        <p className="mt-5 max-w-2xl mx-auto lg:mx-0 text-lg leading-relaxed text-zinc-600 dark:text-white/60">{sub}</p>
      </div>

      {/* Abas: grudam embaixo do menu enquanto a seção da aba passa */}
      <div className="sticky top-[64px] z-20 mt-8 py-3 bg-white/85 backdrop-blur-xl dark:bg-[#0a0a0a]/85">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 text-center lg:text-left">
          {/* No celular a pessoa passava direto sem notar as outras abas: diz onde está */}
          <p className="mb-2 text-[13px] font-medium text-zinc-500 dark:text-white/50" aria-hidden>
            {ativa + 1} de {abas.length} · toque pra ver os outros
          </p>
          <div role="tablist" aria-label={titulo} onKeyDown={teclas}
               className="grid gap-1 p-1 rounded-2xl bg-zinc-100 dark:bg-white/[0.06] sm:inline-grid"
               style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }}>
            {abas.map(({ rotulo, icone }, i) => {
              const on = i === ativa;
              const Icone = ICONES[icone];
              return (
                <button key={rotulo} ref={(el) => { botoes.current[i] = el; }} type="button" role="tab"
                        id={`${base}-aba-${i}`} aria-selected={on} aria-controls={`${base}-painel-${i}`} tabIndex={on ? 0 : -1}
                        onClick={() => setAtiva(i)}
                        className={`min-h-[48px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 sm:px-4 rounded-xl text-[12px] sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61ce70] ${on
                          ? 'bg-white text-zinc-900 shadow-sm dark:bg-white/[0.12] dark:text-white'
                          : 'text-zinc-500 hover:text-zinc-800 dark:text-white/55 dark:hover:text-white'}`}>
                  <Icone size={17} aria-hidden className={on ? 'text-[#1F7A45] dark:text-[#7FE09A]' : ''} />
                  <span className="leading-tight text-center">{rotulo}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {abas.map(({ conteudo }, i) => (
        <div key={i} role="tabpanel" id={`${base}-painel-${i}`} aria-labelledby={`${base}-aba-${i}`} hidden={i !== ativa}
             className="[&>section]:border-t-0! [&>section]:pt-8! lg:[&>section]:pt-12!">
          {conteudo}
        </div>
      ))}
    </section>
  );
}
