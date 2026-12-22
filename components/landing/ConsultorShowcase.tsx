'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Lightbulb, MessagesSquare, RotateCcw, ShieldCheck, Sparkles, Target, Undo2 } from 'lucide-react';

// Consultor com IA na forsora.com (22/12/2026). Espelha a aba de verdade
// (app/(app)/consultor): pergunta → resposta com os números da conta → a IA
// PROPÕE uma mudança e a pessoa confirma (com Desfazer). A conversa roda uma
// vez quando a seção aparece; "Ver de novo" repete. Movimento reduzido: tudo
// já no estado final, sem digitação.

const VERDE = '#61ce70';

const PERGUNTA_1 = 'Onde eu consigo economizar?';
const RESPOSTA_1 = 'Em novembro, delivery foi o que mais pesou: R$ 612, uns 38% acima da sua média. Cortando pela metade, sobram cerca de R$ 300 por mês.';
const BARRAS = [
  { nome: 'Delivery', valor: 612 },
  { nome: 'Restaurantes', valor: 418 },
  { nome: 'Assinaturas', valor: 139 },
];
const PERGUNTA_2 = 'Então cria uma meta pra eu guardar esses R$ 300.';
const RESPOSTA_2 = 'Boa! Preparei a meta. Confere e confirma:';

const fmt = (n: number) => 'R$ ' + n.toLocaleString('pt-BR');

// Passos da conversa (o que já apareceu).
// 0 nada · 1 pergunta · 2 digitando · 3 resposta · 4 pergunta 2 · 5 digitando · 6 proposta · 7 confirmada
const TEMPOS = [500, 1200, 2300, 6200, 6900, 7900, 10200];
const FINAL = 7;

function semMovimento() {
  return typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Texto que aparece palavra por palavra quando `ligado`. */
function Escrevendo({ texto, ligado, instantaneo }: { texto: string; ligado: boolean; instantaneo: boolean }) {
  const palavras = texto.split(' ');
  const [n, setN] = useState(instantaneo ? palavras.length : 0);
  useEffect(() => {
    if (!ligado) return;
    if (instantaneo) { const r = requestAnimationFrame(() => setN(palavras.length)); return () => cancelAnimationFrame(r); }
    let i = 0;
    const id = setInterval(() => { i += 1; setN(i); if (i >= palavras.length) clearInterval(id); }, 55);
    return () => clearInterval(id);
  }, [ligado, instantaneo, palavras.length]);
  return (
    <>
      <span>{palavras.slice(0, n).join(' ')}</span>
      {/* O resto ocupa o espaço desde já: a bolha não cresce enquanto escreve. */}
      <span className="invisible" aria-hidden>{n < palavras.length ? ' ' + palavras.slice(n).join(' ') : ''}</span>
    </>
  );
}

/** As barras crescem logo depois de aparecer (montam vazias, enchem no quadro seguinte). */
function Barras({ instantaneo }: { instantaneo: boolean }) {
  const [on, setOn] = useState(instantaneo);
  useEffect(() => { const r = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(r); }, []);
  const max = Math.max(...BARRAS.map((b) => b.valor));
  return (
    <ul className="mt-3 space-y-2">
      {BARRAS.map((b, i) => (
        <li key={b.nome} className="text-[12px]">
          <div className="flex justify-between gap-3 text-zinc-600 dark:text-white/60">
            <span>{b.nome}</span><span className="font-semibold tabular-nums text-zinc-800 dark:text-white/80">{fmt(b.valor)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-white dark:bg-white/10 overflow-hidden">
            <div className="h-full rounded-full origin-left transition-transform duration-[900ms] ease-out"
                 style={{ background: i === 0 ? VERDE : `${VERDE}80`, transform: `scaleX(${on ? b.valor / max : 0})`, transitionDelay: `${instantaneo ? 0 : 1500 + i * 150}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Digitando() {
  return (
    <div className="flex items-center gap-1 px-4 py-3 w-fit rounded-2xl rounded-bl-md bg-zinc-100 dark:bg-white/[0.06] animate-[fade-in_250ms_ease-out_both]" aria-label="Sora está escrevendo">
      {[0, 1, 2].map((i) => (
        <span key={i} className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-white/40 animate-bounce" style={{ animationDelay: `${i * 140}ms`, animationDuration: '900ms' }} />
      ))}
    </div>
  );
}

function BolhaPessoa({ texto }: { texto: string }) {
  return (
    <div className="flex justify-end animate-[fade-in_300ms_ease-out_both]">
      <p className="max-w-[85%] px-4 py-2.5 rounded-2xl rounded-br-md text-[14px] leading-snug font-medium text-white" style={{ background: '#1F7A45' }}>
        {texto}
      </p>
    </div>
  );
}

function Avatar() {
  return (
    <span className="grid place-items-center shrink-0 w-7 h-7 rounded-full" style={{ background: `${VERDE}26` }} aria-hidden>
      <Sparkles size={14} className="text-[#1F7A45] dark:text-[#7FE09A]" />
    </span>
  );
}

export default function ConsultorShowcase() {
  const ref = useRef<HTMLDivElement>(null);
  const [passo, setPasso] = useState(0);
  const [instantaneo, setInstantaneo] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const rodar = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (semMovimento()) { setInstantaneo(true); setPasso(FINAL); return; }
    setInstantaneo(false);
    setPasso(0);
    TEMPOS.forEach((ms, i) => { timers.current.push(setTimeout(() => setPasso(i + 1), ms)); });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { const r = requestAnimationFrame(() => { setInstantaneo(true); setPasso(FINAL); }); return () => cancelAnimationFrame(r); }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      rodar();
    }, { rootMargin: '0px 0px -25% 0px' });
    io.observe(el);
    const lista = timers.current;
    return () => { io.disconnect(); lista.forEach(clearTimeout); };
  }, [rodar]);

  const pontos = [
    { Icone: Lightbulb, t: 'Responde com os seus números', d: 'Como foi o mês, onde dá pra economizar, quanto falta pra quitar uma dívida. Nada de dica genérica.' },
    { Icone: ShieldCheck, t: 'Nada muda sem o seu ok', d: 'Quando sugere lançar, corrigir um gasto ou criar uma meta, você confirma antes. E pode desfazer em até 24 horas.' },
    { Icone: MessagesSquare, t: 'No painel e no WhatsApp', d: 'Pergunte onde for mais fácil. Os planos mensais já vêm com créditos todo mês.' },
  ];

  return (
    <section id="consultor" className="relative py-24 lg:py-32 border-t border-zinc-200/50 dark:border-white/[0.04] overflow-hidden">
      {/* brilho suave atrás do chat */}
      <div aria-hidden className="pointer-events-none absolute left-[8%] top-1/3 w-[420px] h-[420px] rounded-full blur-3xl opacity-40 dark:opacity-25"
           style={{ background: `radial-gradient(circle, ${VERDE}55 0%, transparent 70%)` }} />
      <div className="relative max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[minmax(0,480px)_1fr] gap-12 lg:gap-16 items-center">
        <div className="text-center lg:text-left lg:order-2">
          <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-zinc-500 dark:text-white/40 mb-4">Consultor com IA</p>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-[-0.03em] text-zinc-900 dark:text-white text-balance">
            Pergunte qualquer coisa sobre o seu dinheiro.
          </h2>
          <p className="mt-5 text-base lg:text-lg leading-relaxed text-zinc-600 dark:text-white/60 max-w-xl mx-auto lg:mx-0">
            A Sora lê a sua conta e responde como um consultor que conhece cada gasto seu, a qualquer hora.
          </p>
          <ul className="mt-8 space-y-6 lg:space-y-5 max-w-md mx-auto lg:mx-0">
            {pontos.map(({ Icone, t, d }) => (
              <li key={t} className="flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:gap-4">
                <span className="grid place-items-center shrink-0 w-10 h-10 rounded-2xl bg-[#61ce70]/15">
                  <Icone size={18} className="text-[#1F7A45] dark:text-[#7FE09A]" aria-hidden />
                </span>
                <div>
                  <p className="text-[15px] font-bold text-zinc-900 dark:text-white">{t}</p>
                  <p className="mt-0.5 text-[14px] leading-relaxed text-zinc-600 dark:text-white/55">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* ── A conversa ── */}
        <div ref={ref} className="lg:order-1 rounded-[28px] p-3 sm:p-4 bg-zinc-50 ring-1 ring-zinc-200 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] dark:bg-zinc-900 dark:ring-white/10">
          <div className="rounded-3xl bg-white ring-1 ring-zinc-200/70 dark:bg-white/[0.03] dark:ring-white/[0.06] overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-100 dark:border-white/[0.06]">
              <Avatar />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-zinc-900 dark:text-white leading-tight">Consultor</p>
                <p className="text-[11px] text-zinc-500 dark:text-white/45 leading-tight">lendo a sua conta</p>
              </div>
              <button type="button" onClick={rodar}
                      className={`inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full text-[12px] font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-white/60 dark:hover:bg-white/[0.06] transition-opacity duration-300 ${passo >= FINAL ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                      tabIndex={passo >= FINAL ? 0 : -1} aria-hidden={passo < FINAL}>
                <RotateCcw size={13} aria-hidden /> Ver de novo
              </button>
            </div>

            {/* Altura fixa e conversa presa embaixo, como num chat: nada empurra a página. */}
            <div className="h-[520px] sm:h-[480px] flex flex-col justify-end gap-3 px-3.5 sm:px-4 py-4 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_56px)]" aria-live="polite">
              {passo === 0 && (
                <div className="flex flex-wrap justify-center gap-2 pb-2 animate-[fade-in_300ms_ease-out_both]">
                  {['Como foi meu mês?', PERGUNTA_1, 'Quanto falta pra quitar?'].map((s) => (
                    <span key={s} className="px-3 py-1.5 rounded-full text-[12px] font-medium text-zinc-600 bg-zinc-100 dark:text-white/60 dark:bg-white/[0.06]">{s}</span>
                  ))}
                </div>
              )}

              {passo >= 1 && <BolhaPessoa texto={PERGUNTA_1} />}
              {passo === 2 && <div className="flex items-end gap-2"><Avatar /><Digitando /></div>}
              {passo >= 3 && (
                <div className="flex items-start gap-2 animate-[fade-in_300ms_ease-out_both]">
                  <Avatar />
                  <div className="min-w-0 flex-1 px-4 py-3 rounded-2xl rounded-tl-md bg-zinc-100 dark:bg-white/[0.06]">
                    <p className="text-[14px] leading-relaxed text-zinc-800 dark:text-white/85">
                      <Escrevendo texto={RESPOSTA_1} ligado={passo >= 3} instantaneo={instantaneo} />
                    </p>
                    <Barras instantaneo={instantaneo} />
                  </div>
                </div>
              )}

              {passo >= 4 && <BolhaPessoa texto={PERGUNTA_2} />}
              {passo === 5 && <div className="flex items-end gap-2"><Avatar /><Digitando /></div>}
              {passo >= 6 && (
                <div className="flex items-start gap-2 animate-[fade-in_300ms_ease-out_both]">
                  <Avatar />
                  <div className="min-w-0 flex-1">
                    <p className="px-4 py-2.5 w-fit rounded-2xl rounded-tl-md bg-zinc-100 dark:bg-white/[0.06] text-[14px] leading-snug text-zinc-800 dark:text-white/85">{RESPOSTA_2}</p>
                    {/* O cartão da proposta, igual ao da aba */}
                    <div className={`mt-2 rounded-2xl p-3.5 transition-colors duration-500 ${passo >= 7 ? 'bg-zinc-50 dark:bg-white/[0.03]' : 'bg-white dark:bg-white/[0.05] shadow-sm'}`}
                         style={{ border: `1px solid ${passo >= 7 ? 'rgba(161,161,170,0.25)' : `${VERDE}66`}` }}>
                      <div className="flex items-start gap-3">
                        <span className="grid place-items-center shrink-0 w-8 h-8 rounded-full" style={{ background: `${VERDE}22` }} aria-hidden>
                          <Target size={15} className="text-[#1F7A45] dark:text-[#7FE09A]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-zinc-900 dark:text-white leading-snug">Criar a meta “Reserva extra”: guardar R$ 300 por mês</p>
                          {passo < 7
                            ? <p className="mt-0.5 text-[12px] text-zinc-500 dark:text-white/45">Nada foi feito ainda. Confira e confirme.</p>
                            : <p className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold text-[#1F7A45] dark:text-[#7FE09A] animate-[fade-in_300ms_ease-out_both]"><Check size={13} strokeWidth={3} aria-hidden /> Meta criada</p>}
                        </div>
                      </div>
                      <div className="mt-3 pl-11 flex flex-wrap gap-2" aria-hidden>
                        {passo < 7 ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-full text-[13px] font-semibold text-white" style={{ background: '#1F7A45' }}>
                              <Check size={14} aria-hidden /> Confirmar
                            </span>
                            <span className="inline-flex items-center min-h-9 px-3 rounded-full text-[13px] font-medium text-zinc-500 dark:text-white/50">Cancelar</span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full text-[13px] font-medium text-zinc-600 dark:text-white/60 animate-[fade-in_300ms_ease-out_both]"
                                style={{ border: '1px solid rgba(161,161,170,0.35)' }}>
                            <Undo2 size={14} aria-hidden /> Desfazer
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="mt-3 text-center text-[11.5px] text-zinc-500 dark:text-white/40">Exemplo com números fictícios.</p>
        </div>
      </div>
    </section>
  );
}
