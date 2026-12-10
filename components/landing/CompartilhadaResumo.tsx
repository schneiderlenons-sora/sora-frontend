'use client';

import { useEffect, useRef, useState } from 'react';

// Gestão compartilhada, versão curta (forsora.com, 09/12/2026). Substitui a
// imagem grande + o bloco "Veja quem está gastando o que" por: 3 passos e a
// foto do casal no sofá (recortada da imagem antiga, sem o celular colado) com
// uma tela por cima: quanto cada um gastou e quem lançou o quê.
// Animação: a tela sobe, a barra dos dois cresce e os lançamentos entram, uma vez.

const PESSOAS = [
  { nome: 'Ana', cor: '#1F9D55', gasto: 1457.96 },
  { nome: 'João', cor: '#3B82F6', gasto: 1307.1 },
];
const LANCAMENTOS = [
  { desc: 'Mercado', valor: 230, quem: 0, via: 'pelo WhatsApp' },
  { desc: 'Gasolina', valor: 180, quem: 1, via: 'pelo WhatsApp' },
];
const TOTAL = PESSOAS.reduce((s, p) => s + p.gasto, 0);
const fmt = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Avatar({ i, tam = 32 }: { i: number; tam?: number }) {
  const p = PESSOAS[i];
  return (
    <span className="grid place-items-center shrink-0 rounded-full text-white font-bold"
          style={{ width: tam, height: tam, fontSize: tam * 0.4, background: p.cor }} aria-hidden>
      {p.nome[0]}
    </span>
  );
}

export default function CompartilhadaResumo() {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduz || typeof IntersectionObserver === 'undefined') { const id = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(id); }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { rootMargin: '0px 0px -20% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const entra = (ms: number) => ({
    className: `transition-all duration-500 ease-out ${on ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`,
    style: { transitionDelay: `${ms}ms` },
  });

  const passos = [
    { t: 'Convide quem divide as contas', d: 'Cada pessoa entra na mesma conta com o próprio acesso.' },
    { t: 'Cada um lança do seu jeito', d: 'Pelo WhatsApp ou pelo painel. O gasto fica com o nome de quem gastou, até dos filhos.' },
    { t: 'Você acompanha tudo', d: 'Veja quanto cada um gastou no mês e escolha quem pode lançar, ver saldos ou só ler.' },
  ];

  return (
    <section className="relative py-24 lg:py-32 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1fr_minmax(0,560px)] gap-12 lg:gap-16 items-center">
        <div className="text-center lg:text-left">
          <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-zinc-500 dark:text-white/40 mb-4">Em conjunto</p>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-[-0.03em] text-zinc-900 dark:text-white text-balance">
            Casal ou família, todo mundo na mesma conta.
          </h2>
          <p className="mt-5 text-base lg:text-lg leading-relaxed text-zinc-600 dark:text-white/60 max-w-xl mx-auto lg:mx-0">
            Sem planilha dividida e sem “quem pagou isso?”. A casa inteira num lugar só.
          </p>
          <ol className="mt-8 space-y-6 lg:space-y-5 max-w-md mx-auto lg:mx-0">
            {passos.map((p, i) => (
              <li key={p.t} className="flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:gap-4">
                <span className="grid place-items-center shrink-0 w-9 h-9 rounded-full bg-[#61ce70]/15 text-[14px] font-bold text-[#1F7A45] dark:text-[#7FE09A]">{i + 1}</span>
                <div>
                  <p className="text-[15px] font-bold text-zinc-900 dark:text-white">{p.t}</p>
                  <p className="mt-0.5 text-[14px] leading-relaxed text-zinc-600 dark:text-white/55">{p.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* A tela fica no canto de baixo da foto (poltrona): o notebook com a Sora e o casal continuam à vista */}
        <div ref={ref} className="relative sm:mb-[200px]">
          <div className="relative overflow-hidden rounded-[28px] ring-1 ring-black/5 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.45)] dark:ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/landing/gestao-compartilhada/casal-sofa.webp" width={985} height={795} loading="lazy"
                 alt="Casal no sofá olhando juntos as contas da casa na Sora, no notebook"
                 className="block w-full h-auto" />
          </div>

          {/* No celular encosta embaixo da foto; do sm pra cima desce do canto inferior esquerdo */}
          <div role="img" aria-label={`Exemplo: em dezembro a casa gastou ${fmt(TOTAL)}. Ana gastou ${fmt(PESSOAS[0].gasto)} e João ${fmt(PESSOAS[1].gasto)}. Mercado e gasolina lançados pelo WhatsApp.`}
               className={`relative -mt-16 mx-3 sm:mx-0 sm:mt-0 sm:absolute sm:-left-6 sm:top-[74%] sm:w-[288px] rounded-[24px] p-3.5 text-left bg-white/95 ring-1 ring-zinc-200 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.45)] backdrop-blur-xl dark:bg-zinc-900/95 dark:ring-white/10 transition-all duration-700 ease-out ${on ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
            <div className="rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200/70 dark:bg-white/[0.04] dark:ring-white/[0.06]">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-semibold text-zinc-500 dark:text-white/50">Casa da Ana e do João</p>
                <div className="flex -space-x-1.5">
                  {PESSOAS.map((_, i) => <span key={i} className="rounded-full ring-2 ring-zinc-50 dark:ring-zinc-900"><Avatar i={i} tam={22} /></span>)}
                </div>
              </div>
              <p className="mt-2 text-[24px] font-bold tracking-tight tabular-nums text-zinc-900 dark:text-white">{fmt(TOTAL)}</p>
              <p className="text-[12px] text-zinc-500 dark:text-white/50">gasto em dezembro</p>

              {/* Uma barra só, dividida entre os dois */}
              <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-zinc-200/70 dark:bg-white/10">
                {PESSOAS.map((p, i) => (
                  <span key={p.nome} className="h-full rounded-full origin-left transition-transform duration-[900ms] ease-out"
                        style={{ width: `${(p.gasto / TOTAL) * 100}%`, background: p.cor, transform: `scaleX(${on ? 1 : 0})`, transitionDelay: `${500 + i * 350}ms` }} />
                ))}
              </div>
              <ul className="mt-3 space-y-1.5">
                {PESSOAS.map((p, i) => (
                  <li key={p.nome} className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-2 font-semibold text-zinc-800 dark:text-white/85"><Avatar i={i} tam={18} />{p.nome}</span>
                    <span className="font-semibold tabular-nums text-zinc-700 dark:text-white/75">{fmt(p.gasto)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-3 px-1 text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-white/45">Últimos lançamentos</p>
            <ul className="mt-1.5">
              {LANCAMENTOS.map((l, i) => (
                <li key={l.desc} {...entra(1100 + i * 220)} className={`${entra(0).className} flex items-center gap-2.5 px-1 py-1.5`}>
                  <Avatar i={l.quem} tam={26} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold leading-tight text-zinc-900 dark:text-white">{l.desc}</p>
                    <p className="text-[11px] text-zinc-500 dark:text-white/45">{PESSOAS[l.quem].nome} · {l.via}</p>
                  </div>
                  <span className="text-[13px] font-bold tabular-nums text-zinc-900 dark:text-white">−{fmt(l.valor)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
