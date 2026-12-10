'use client';

import { useEffect, useRef, useState } from 'react';

// Gestão compartilhada, versão curta (forsora.com, 09/12/2026). Substitui a
// imagem grande + o bloco "Veja quem está gastando o que" por: 3 passos e um
// quadro que mostra o resultado (quem lançou, quanto cada um gastou e o que
// cada pessoa pode fazer). Promete só o que a seção antiga prometia.
// Animação: os lançamentos entram um a um e as barras crescem, uma vez.
// Foto do casal (recortada da imagem antiga, sem o celular colado) com um card
// pequeno no canto de baixo: fica logo abaixo do texto no celular e ao lado
// dele no computador; os passos e o quadro vêm depois.

const PESSOAS = [
  { nome: 'Ana', papel: 'Administradora', cor: '#1F9D55', gasto: 1457.96 },
  { nome: 'João', papel: 'Lança e vê saldos', cor: '#3B82F6', gasto: 1307.1 },
  { nome: 'Theo', papel: 'Filho, sem acesso', cor: '#F59E0B', gasto: 890 },
];
const LANCAMENTOS = [
  { desc: 'Mercado', valor: 230, quem: 0, via: 'pelo WhatsApp' },
  { desc: 'Gasolina', valor: 180, quem: 1, via: 'pelo WhatsApp' },
  { desc: 'Escola', valor: 890, quem: 2, via: 'lançado pela Ana' },
];
const MAIOR = Math.max(...PESSOAS.map((p) => p.gasto));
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

function useVisto() {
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
  return [ref, on] as const;
}

export default function CompartilhadaResumo() {
  const [ref, on] = useVisto();
  const [refFoto, fotoOn] = useVisto();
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
      <div className="max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1fr_minmax(0,480px)] gap-10 lg:gap-x-16 lg:gap-y-20 items-center">
        <div className="text-center lg:text-left lg:self-end">
          <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-zinc-500 dark:text-white/40 mb-4">Em conjunto</p>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-[-0.03em] text-zinc-900 dark:text-white text-balance">
            Casal ou família, todo mundo na mesma conta.
          </h2>
          <p className="mt-5 text-base lg:text-lg leading-relaxed text-zinc-600 dark:text-white/60 max-w-xl mx-auto lg:mx-0">
            Sem planilha dividida e sem “quem pagou isso?”. A casa inteira num lugar só.
          </p>
        </div>

        {/* Foto logo abaixo do texto no celular; ao lado dele no computador */}
        <div ref={refFoto} className="relative sm:mb-8 lg:mb-0">
          <div className="overflow-hidden rounded-[28px] ring-1 ring-black/5 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.45)] dark:ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/landing/gestao-compartilhada/casal-sofa.webp" width={985} height={795} loading="lazy"
                 alt="Casal no sofá olhando juntos as contas da casa na Sora, no notebook"
                 className="block w-full h-auto" />
          </div>
          {/* Card pequeno: no celular encosta embaixo da foto; do sm pra cima sai do canto de baixo à esquerda (poltrona), longe do rosto dela e da tela do notebook */}
          <div role="img" aria-label={`Exemplo: em dezembro a casa gastou ${fmt(TOTAL)}: Ana ${fmt(PESSOAS[0].gasto)}, João ${fmt(PESSOAS[1].gasto)} e Theo ${fmt(PESSOAS[2].gasto)}.`}
               className={`relative -mt-10 mx-auto w-[244px] max-w-[calc(100%-24px)] sm:mx-0 sm:mt-0 sm:absolute sm:-left-4 lg:-left-12 sm:-bottom-12 sm:w-[236px] rounded-[20px] p-3 text-left bg-white/95 ring-1 ring-zinc-200 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.45)] backdrop-blur-xl dark:bg-zinc-900/95 dark:ring-white/10 transition-all duration-700 ease-out ${fotoOn ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold text-zinc-500 dark:text-white/50">Casa da Ana e do João</p>
              <div className="flex -space-x-1.5">
                {PESSOAS.map((_, i) => <span key={i} className="rounded-full ring-2 ring-white dark:ring-zinc-900"><Avatar i={i} tam={18} /></span>)}
              </div>
            </div>
            <p className="mt-1 text-[19px] font-bold leading-tight tracking-tight tabular-nums text-zinc-900 dark:text-white">{fmt(TOTAL)}</p>
            <p className="text-[11px] text-zinc-500 dark:text-white/50">gasto em dezembro</p>
            <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-zinc-200/70 dark:bg-white/10">
              {PESSOAS.map((p, i) => (
                <span key={p.nome} className="h-full rounded-full origin-left transition-transform duration-[900ms] ease-out"
                      style={{ width: `${(p.gasto / TOTAL) * 100}%`, background: p.cor, transform: `scaleX(${fotoOn ? 1 : 0})`, transitionDelay: `${500 + i * 250}ms` }} />
              ))}
            </div>
            <ul className="mt-2 space-y-1">
              {PESSOAS.map((p, i) => (
                <li key={p.nome} className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-white/85"><Avatar i={i} tam={15} />{p.nome}</span>
                  <span className="font-semibold tabular-nums text-zinc-700 dark:text-white/75">{fmt(p.gasto)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="lg:self-start">
          <ol className="space-y-6 lg:space-y-5 max-w-md mx-auto lg:mx-0 text-center lg:text-left">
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

        <div ref={ref} role="img" aria-label="Exemplo: Ana, João e Theo na mesma conta. Mercado e gasolina lançados pelo WhatsApp, escola lançada pela Ana em nome do Theo, e quanto cada um gastou no mês."
             className="rounded-[28px] p-4 sm:p-5 bg-zinc-50 ring-1 ring-zinc-200 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] dark:bg-zinc-900 dark:ring-white/10">
          <div className="flex items-center justify-between px-1">
            <p className="text-[13px] font-bold text-zinc-900 dark:text-white">Casa da Ana e do João</p>
            <div className="flex -space-x-2">
              {PESSOAS.map((_, i) => <span key={i} className="rounded-full ring-2 ring-zinc-50 dark:ring-zinc-900"><Avatar i={i} tam={26} /></span>)}
            </div>
          </div>

          {/* lançamentos chegando */}
          <ul className="mt-3 rounded-2xl bg-white ring-1 ring-zinc-200/70 divide-y divide-zinc-100 dark:bg-white/[0.03] dark:ring-white/[0.06] dark:divide-white/[0.06]">
            {LANCAMENTOS.map((l, i) => (
              <li key={l.desc} {...entra(150 + i * 260)} className={`${entra(0).className} flex items-center gap-3 px-3.5 py-2.5`}>
                <Avatar i={l.quem} />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-zinc-900 dark:text-white">{l.desc}</p>
                  <p className="text-[11.5px] text-zinc-500 dark:text-white/45">{PESSOAS[l.quem].nome} · {l.via}</p>
                </div>
                <span className="text-[14px] font-bold tabular-nums text-zinc-900 dark:text-white">−{fmt(l.valor)}</span>
              </li>
            ))}
          </ul>

          {/* quanto cada um gastou */}
          <div className="mt-3 rounded-2xl bg-white p-4 ring-1 ring-zinc-200/70 dark:bg-white/[0.03] dark:ring-white/[0.06]">
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-white/45">Quanto cada um gastou no mês</p>
            <ul className="mt-3 space-y-3">
              {PESSOAS.map((p, i) => (
                <li key={p.nome}>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-2 font-semibold text-zinc-800 dark:text-white/85"><Avatar i={i} tam={20} />{p.nome}</span>
                    <span className="font-semibold tabular-nums text-zinc-700 dark:text-white/75">{fmt(p.gasto)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full origin-left transition-transform duration-[900ms] ease-out"
                         style={{ background: p.cor, transform: `scaleX(${on ? p.gasto / MAIOR : 0})`, transitionDelay: `${900 + i * 120}ms` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* o que cada um pode fazer */}
          <div {...entra(1400)} className={`${entra(0).className} mt-3 flex flex-wrap gap-1.5`}>
            {PESSOAS.map((p, i) => (
              <span key={p.nome} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-medium text-zinc-700 ring-1 ring-zinc-200 dark:bg-white/[0.04] dark:text-white/75 dark:ring-white/10">
                <Avatar i={i} tam={16} />{p.nome}: {p.papel}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
