'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Repeat, SlidersHorizontal, TrendingDown, TrendingUp } from 'lucide-react';

// Previstos do mês na forsora.com (09/12/2026, no lugar do vídeo + "Contas").
// Espelha a aba de verdade (app/(app)/previstos): manchete "Fecha o mês em",
// a conta escrita embaixo, e os grupos Receitas/Gastos fixos e variáveis.
// A animação conta a história da aba em 3 tempos: as linhas entram, o total
// sobe, e a conta de luz (variável) troca o valor previsto pelo confirmado,
// mexendo no resultado, que é o que a aba faz quando a conta chega.
// Movimento reduzido: tudo já no estado final.

const VERDE = '#61ce70';
const fmt = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Linha = { nome: string; valor: number; dia: string; confirmado?: number };
const SALDO_HOJE = 1250;
const RECEITAS_FIXAS: Linha[] = [{ nome: 'Salário', valor: 5200, dia: 'dia 5' }];
const RECEITAS_VARIAVEIS: Linha[] = [{ nome: 'Freelas', valor: 800, dia: 'dia 20' }];
const GASTOS_FIXOS: Linha[] = [
  { nome: 'Aluguel', valor: 1200, dia: 'dia 10' },
  { nome: 'Academia', valor: 129.9, dia: 'dia 12' },
  { nome: 'Internet', valor: 99.9, dia: 'dia 15' },
  { nome: 'Streaming', valor: 55.9, dia: 'dia 18' },
];
// A luz começa PREVISTA (média dos últimos meses) e vira o valor da conta.
const GASTOS_VARIAVEIS: Linha[] = [
  { nome: 'Luz', valor: 180, dia: 'dia 22', confirmado: 187.4 },
  { nome: 'Água', valor: 92.7, dia: 'dia 25' },
];

const soma = (l: Linha[], conf: boolean) => l.reduce((s, x) => s + (conf && x.confirmado ? x.confirmado : x.valor), 0);

function useEntrada() {
  const ref = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState(0); // 0 fora · 1 linhas · 2 luz confirmada
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') { const r = requestAnimationFrame(() => setFase(2)); return () => cancelAnimationFrame(r); }
    let t: ReturnType<typeof setTimeout>;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setFase(1);
      t = setTimeout(() => setFase(2), 2600);
    }, { rootMargin: '0px 0px -20% 0px' });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(t); };
  }, []);
  return { ref, fase };
}

/** Número que desliza até o valor novo (rAF curto, sem biblioteca). Começa
 *  em zero e sobe quando a seção aparece; com movimento reduzido, vai direto. */
function useNumero(alvo: number, ligado: boolean) {
  const [v, setV] = useState(0);
  const de = useRef(0);
  useEffect(() => {
    if (!ligado) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { de.current = alvo; const id = requestAnimationFrame(() => setV(alvo)); return () => cancelAnimationFrame(id); }
    const ini = de.current, t0 = performance.now(), dur = 900;
    let id = 0;
    const passo = (now: number) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      setV(ini + (alvo - ini) * e);
      if (p < 1) id = requestAnimationFrame(passo); else de.current = alvo;
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo, ligado]);
  return v;
}

function Grupo({ titulo, dica, linhas, entrada, ligado, atraso, confirmou, Icone }: {
  titulo: string; dica?: string; linhas: Linha[]; entrada: boolean; ligado: boolean; atraso: number; confirmou: boolean; Icone: typeof Repeat;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-white/45">
          <Icone size={12} aria-hidden /> {titulo}
        </p>
        <p className="text-[12px] font-semibold tabular-nums text-zinc-600 dark:text-white/60">{fmt(soma(linhas, confirmou))}</p>
      </div>
      {dica && <p className="px-1 text-[11px] text-zinc-400 dark:text-white/35">{dica}</p>}
      <ul className="mt-2 divide-y divide-zinc-100 dark:divide-white/[0.06] rounded-2xl bg-white ring-1 ring-zinc-200/70 dark:bg-white/[0.03] dark:ring-white/[0.06]">
        {linhas.map((l, i) => {
          const conf = confirmou && l.confirmado !== undefined;
          const previsto = l.confirmado !== undefined && !confirmou;
          return (
            <li key={l.nome} className={`flex items-center gap-3 px-3.5 py-2.5 transition-all duration-500 ease-out ${ligado ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
                style={{ transitionDelay: `${atraso + i * 90}ms` }}>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold text-zinc-900 dark:text-white truncate">{l.nome}</p>
                <p className="text-[11.5px] text-zinc-500 dark:text-white/45">{l.dia}</p>
              </div>
              {previsto && (
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-500 dark:bg-white/[0.06] dark:text-white/55">previsto</span>
              )}
              {conf && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#61ce70]/15 text-[#1F7A45] dark:text-[#7FE09A] animate-[slide-up_400ms_ease-out_both]">
                  <Check size={11} strokeWidth={3} aria-hidden /> confirmado
                </span>
              )}
              <span className={`text-[14px] font-bold tabular-nums ${entrada ? 'text-[#1F7A45] dark:text-[#7FE09A]' : 'text-zinc-900 dark:text-white'}`}>
                {previsto && '≈ '}{entrada ? '+' : '−'}{fmt(conf ? l.confirmado! : l.valor)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function PrevistosAnimado() {
  const { ref, fase } = useEntrada();
  const ligado = fase >= 1;
  const confirmou = fase >= 2;
  const entra = soma(RECEITAS_FIXAS, confirmou) + soma(RECEITAS_VARIAVEIS, confirmou);
  const sai = soma(GASTOS_FIXOS, confirmou) + soma(GASTOS_VARIAVEIS, confirmou);
  const fecha = useNumero(SALDO_HOJE + entra - sai, ligado);

  const pontos = [
    { Icone: Repeat, t: 'Fixos entram sozinhos', d: 'Aluguel, salário, academia: cadastre uma vez e eles aparecem todo mês.' },
    { Icone: SlidersHorizontal, t: 'Variáveis você confirma', d: 'Luz e água chegam com uma previsão. Quando a conta vem, você confirma o valor e o mês se ajusta.' },
    { Icone: TrendingUp, t: 'O resultado já vem somado', d: 'O que tem hoje, mais o que vai entrar, menos o que vai sair. Sem planilha.' },
  ];

  return (
    <section className="relative py-24 lg:py-32 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="relative max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1fr_minmax(0,500px)] gap-12 lg:gap-16 items-center">
        <div className="text-center lg:text-left">
          <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-zinc-500 dark:text-white/40 mb-4">Previstos do mês</p>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-[-0.03em] text-zinc-900 dark:text-white text-balance">
            Saiba hoje quanto vai sobrar no fim do mês.
          </h2>
          <p className="mt-5 text-base lg:text-lg leading-relaxed text-zinc-600 dark:text-white/60 max-w-xl mx-auto lg:mx-0">
            Gastos e receitas, fixos ou variáveis, num lugar só. A Sora soma tudo e mostra o resultado antes de o mês acabar.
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

        {/* ── O "aplicativo": como a aba aparece na Sora ── */}
        <div ref={ref} role="img" aria-label="Exemplo da aba Previstos: fecha o mês em R$ 5.484,20, com salário e freelas a entrar e aluguel, academia, internet, streaming, luz e água a sair."
             className="rounded-[28px] p-4 sm:p-5 bg-zinc-50 ring-1 ring-zinc-200 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] dark:bg-zinc-900 dark:ring-white/10">
          <div className="rounded-3xl bg-white p-5 ring-1 ring-zinc-200/70 dark:bg-white/[0.03] dark:ring-white/[0.06]">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-white/45">Fecha o mês em</p>
              <p className="text-[12px] font-semibold text-zinc-500 dark:text-white/45">Dezembro</p>
            </div>
            <p className="mt-1 text-[34px] sm:text-[40px] leading-none font-bold tabular-nums tracking-tight text-zinc-900 dark:text-white">{fmt(fecha)}</p>
            <p className="mt-2 text-[12px] text-zinc-500 dark:text-white/45 tabular-nums">
              {fmt(SALDO_HOJE)} hoje + {fmt(entra)} a entrar − {fmt(sai)} a sair
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-zinc-50 p-3 dark:bg-white/[0.04]">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-[#1F7A45] dark:text-[#7FE09A]"><TrendingUp size={11} aria-hidden /> Vai entrar</p>
                <p className="mt-1 text-[17px] font-bold tabular-nums text-zinc-900 dark:text-white">{fmt(entra)}</p>
              </div>
              <div className="rounded-2xl bg-zinc-50 p-3 dark:bg-white/[0.04]">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-[#C8323A] dark:text-[#FF8F93]"><TrendingDown size={11} aria-hidden /> Vai sair</p>
                <p className="mt-1 text-[17px] font-bold tabular-nums text-zinc-900 dark:text-white">{fmt(sai)}</p>
              </div>
            </div>
            {/* barra: quanto do que entra já está comprometido */}
            <div className="mt-3 h-1.5 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden" aria-hidden>
              <div className="h-full rounded-full origin-left transition-transform duration-[1100ms] ease-out"
                   style={{ background: VERDE, transform: `scaleX(${ligado ? Math.min(1, sai / entra) : 0})` }} />
            </div>
          </div>

          <div className="mt-4 space-y-4">
            <Grupo titulo="Receitas fixas" linhas={RECEITAS_FIXAS} entrada ligado={ligado} atraso={150} confirmou={confirmou} Icone={Repeat} />
            <Grupo titulo="Receitas variáveis" dica="você confirma o valor" linhas={RECEITAS_VARIAVEIS} entrada ligado={ligado} atraso={250} confirmou={confirmou} Icone={SlidersHorizontal} />
            <Grupo titulo="Gastos fixos" linhas={GASTOS_FIXOS} entrada={false} ligado={ligado} atraso={350} confirmou={confirmou} Icone={Repeat} />
            <Grupo titulo="Gastos variáveis" dica="você confirma o valor" linhas={GASTOS_VARIAVEIS} entrada={false} ligado={ligado} atraso={700} confirmou={confirmou} Icone={SlidersHorizontal} />
          </div>
        </div>
      </div>
    </section>
  );
}
