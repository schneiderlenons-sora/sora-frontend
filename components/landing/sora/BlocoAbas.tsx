'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRight, CalendarClock, CalendarDays, CreditCard, FolderOpen, HeartPulse, Landmark, LineChart, ListTodo } from 'lucide-react';

// O ícone vai pelo NOME: a página é do servidor e não pode passar componente
// (função) pra um componente do navegador.
const ICONES = { CalendarClock, CalendarDays, CreditCard, FolderOpen, HeartPulse, Landmark, LineChart, ListTodo };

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
  const topo = useRef<HTMLDivElement>(null);

  // Troca pela navegação de BAIXO: volta pro começo da aba nova (logo abaixo
  // do menu fixo), senão a pessoa cairia no meio dela.
  const irPara = (i: number) => {
    setAtiva(i);
    const el = topo.current;
    if (el) {
      const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: reduz ? 'auto' : 'smooth' });
    }
  };
  const proxima = (ativa + 1) % abas.length;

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
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <h2 className="max-w-2xl text-4xl sm:text-5xl font-bold leading-[1.05] tracking-[-0.03em] text-zinc-900 dark:text-white">{titulo}</h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-white/60">{sub}</p>
      </div>

      {/* Abas: grudam embaixo do menu enquanto a seção da aba passa */}
      <div ref={topo} className="sticky top-[64px] z-20 mt-8 py-3 bg-white/85 backdrop-blur-xl dark:bg-[#0a0a0a]/85">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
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
             className="[&>section]:border-t-0! [&>section]:pt-8! lg:[&>section]:pt-12! [&>section]:pb-10! lg:[&>section]:pb-14!">
          {conteudo}
        </div>
      ))}

      {/* As mesmas opções no FIM da aba: quem rolou até aqui vê que tem mais */}
      <nav aria-label={`Outras partes: ${titulo}`} className="max-w-6xl mx-auto px-5 sm:px-8 pb-20 lg:pb-28">
        <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-4 sm:p-5 dark:border-white/[0.08] dark:bg-white/[0.02]">
          <p className="px-1 text-[14px] font-semibold text-zinc-900 dark:text-white">Veja também</p>
          <div className={`mt-3 grid gap-2 ${['', '', 'sm:grid-cols-2', 'sm:grid-cols-3', 'sm:grid-cols-4'][Math.min(4, abas.length - 1)]}`}>
            {[proxima, ...abas.map((_, i) => i).filter((i) => i !== ativa && i !== proxima)].map((i) => {
              const Icone = ICONES[abas[i].icone];
              const destaque = i === proxima;
              return (
                <button key={i} type="button" onClick={() => irPara(i)}
                        className={`min-h-[52px] flex items-center gap-3 px-4 rounded-2xl text-left text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61ce70] ${destaque
                          ? 'bg-[#61ce70] text-[#0B3D21] hover:bg-[#56c065]'
                          : 'bg-white text-zinc-800 border border-zinc-200 hover:bg-zinc-100 dark:bg-white/[0.04] dark:text-white/85 dark:border-white/10 dark:hover:bg-white/[0.08]'}`}>
                  <Icone size={18} aria-hidden className={destaque ? '' : 'text-[#1F7A45] dark:text-[#7FE09A]'} />
                  <span className="flex-1">{destaque ? `Próximo: ${abas[i].rotulo}` : abas[i].rotulo}</span>
                  {destaque && <ArrowRight size={17} aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </section>
  );
}
