'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, Footprints, Loader2, Plane, Scale, Scissors, Smartphone, TriangleAlert, WandSparkles } from 'lucide-react';

// "Vale a pena?" na forsora.com (22/12/2026). Demonstração da aba de verdade
// (app/(app)/vale-a-pena): a pessoa diz o que quer comprar, quanto custa e como
// paga, e a Sora responde com um dos três vereditos da aba (lib/vale-a-pena.ts
// → TITULO) e o porquê. Três compras de exemplo num mês fictício; as contas
// (parcela com juros de 3% ao mês, % da sobra) são as mesmas da aba.
// Quando a seção aparece, os exemplos se revezam sozinhos; um toque da pessoa
// para o revezamento. Movimento reduzido: sem revezar e sem "analisando".

const ROXO = '#a855f7';
const SOBRA = 1150;     // sobra do mês do exemplo
const GUARDADO = 2300;  // dinheiro já guardado

type Veredito = 'pode' | 'cuidado' | 'nao';
const TITULO: Record<Veredito, string> = { pode: 'Pode comprar.', cuidado: 'Cabe, mas aperta.', nao: 'Eu não compraria agora.' };
const COR: Record<Veredito, { texto: string; fundo: string; barra: string }> = {
  pode:    { texto: 'text-emerald-600 dark:text-emerald-400', fundo: 'bg-emerald-500/10', barra: '#10b981' },
  cuidado: { texto: 'text-amber-600 dark:text-amber-400',     fundo: 'bg-amber-500/10',   barra: '#f59e0b' },
  nao:     { texto: 'text-rose-600 dark:text-rose-400',       fundo: 'bg-rose-500/10',    barra: '#f43f5e' },
};

const brl = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Exemplo = {
  id: string; Icone: typeof Plane; nome: string; preco: number; forma: string;
  veredito: Veredito; frase: string;
  medidor: { rotulo: string; usado: number; total: number };
  juros?: number;
  extra: { Icone: typeof Plane; titulo: string; texto: string; itens?: { nome: string; valor: string }[] };
};

const EXEMPLOS: Exemplo[] = [
  {
    id: 'tenis', Icone: Footprints, nome: 'Tênis de corrida', preco: 459, forma: 'À vista, no Pix',
    veredito: 'pode',
    frase: 'Você já tem esse dinheiro guardado, e a sobra do mês continua inteira.',
    medidor: { rotulo: 'do que você tem guardado', usado: 459, total: GUARDADO },
    extra: { Icone: Scale, titulo: 'Ainda sobra', texto: `Depois da compra, ficam ${brl(GUARDADO - 459)} guardados e ${brl(SOBRA)} livres no mês.` },
  },
  {
    id: 'celular', Icone: Smartphone, nome: 'Celular novo', preco: 3499, forma: '10x de R$ 349,90, sem juros',
    veredito: 'cuidado',
    frase: 'A parcela leva 30% da sua sobra por 10 meses. Dá, mas sobra menos pra imprevistos.',
    medidor: { rotulo: 'da sua sobra do mês', usado: 349.9, total: SOBRA },
    extra: {
      Icone: Scissors, titulo: 'Onde cortar',
      texto: 'Gastando R$ 150 a menos por mês nisto, a parcela cabe com folga:',
      itens: [{ nome: 'Delivery', valor: '−R$ 90,00' }, { nome: 'Lazer', valor: '−R$ 60,00' }],
    },
  },
  {
    id: 'viagem', Icone: Plane, nome: 'Viagem de férias', preco: 4800, forma: '12x de R$ 482,22, com juros',
    veredito: 'nao',
    frase: 'A parcela leva 42% da sua sobra por um ano, e quase mil reais vão só para os juros.',
    medidor: { rotulo: 'da sua sobra do mês', usado: 482.22, total: SOBRA },
    juros: 986.64,
    extra: { Icone: WandSparkles, titulo: 'O caminho', texto: 'Guardando R$ 480 por mês, em 10 meses você paga à vista e fica com os R$ 986,64 dos juros.' },
  },
];

function semMovimento() {
  return typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function ValeAPenaDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(1);
  const [visivel, setVisivel] = useState(false);
  const [mexeu, setMexeu] = useState(false);   // a pessoa escolheu: para de revezar
  const [pausa, setPausa] = useState(false);   // mouse/foco em cima
  const [analisando, setAnalisando] = useState(false);
  const [medidorOn, setMedidorOn] = useState(false);

  // Aparecer na tela liga a demonstração.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { const r = requestAnimationFrame(() => { setVisivel(true); setMedidorOn(true); }); return () => cancelAnimationFrame(r); }
    const io = new IntersectionObserver(([e]) => setVisivel(e.isIntersecting), { rootMargin: '0px 0px -20% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Trocar de exemplo: "analisando" curto, depois o medidor enche do zero.
  function escolher(i: number, daPessoa: boolean) {
    if (daPessoa) setMexeu(true);
    if (i === idx) return;
    setIdx(i);
    if (semMovimento()) { setMedidorOn(true); return; }
    setMedidorOn(false);
    setAnalisando(true);
  }
  useEffect(() => {
    if (!analisando) return;
    const t = setTimeout(() => { setAnalisando(false); requestAnimationFrame(() => setMedidorOn(true)); }, 650);
    return () => clearTimeout(t);
  }, [analisando]);
  // 1ª vez na tela: o medidor enche.
  useEffect(() => {
    if (!visivel || medidorOn || analisando) return;
    const r = requestAnimationFrame(() => setMedidorOn(true));
    return () => cancelAnimationFrame(r);
  }, [visivel, medidorOn, analisando]);

  // Revezamento automático enquanto visível, sem interação e sem pausa.
  useEffect(() => {
    if (!visivel || mexeu || pausa || analisando || semMovimento()) return;
    const t = setTimeout(() => escolher((idx + 1) % EXEMPLOS.length, false), 5200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visivel, mexeu, pausa, analisando, idx]);

  const ex = EXEMPLOS[idx];
  const cor = COR[ex.veredito];
  const pct = ex.medidor.usado / ex.medidor.total;

  const pontos = [
    { Icone: Scale, t: 'Um veredito claro', d: '“Pode comprar”, “Cabe, mas aperta” ou “Eu não compraria agora”, sempre com o porquê.' },
    { Icone: TriangleAlert, t: 'O custo que não aparece', d: 'Quanto vai de juros no parcelado e quanto da sua sobra a parcela leva todo mês.' },
    { Icone: Bell, t: 'E o caminho', d: 'Onde cortar, até quanto cabe hoje e quanto tempo leva pra juntar. Na dúvida, a Sora te lembra amanhã no WhatsApp.' },
  ];

  return (
    <section id="vale-a-pena" className="relative py-24 lg:py-32 border-t border-zinc-200/50 dark:border-white/[0.04] overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute right-[6%] top-1/4 w-[460px] h-[460px] rounded-full blur-3xl opacity-30 dark:opacity-20"
           style={{ background: `radial-gradient(circle, ${ROXO}55 0%, transparent 70%)` }} />
      <div className="relative max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1fr_minmax(0,500px)] gap-12 lg:gap-16 items-center">
        <div className="text-center lg:text-left">
          <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-zinc-500 dark:text-white/40 mb-4">Vale a pena?</p>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-[-0.03em] text-zinc-900 dark:text-white text-balance">
            Antes de comprar, pergunte pra Sora.
          </h2>
          <p className="mt-5 text-base lg:text-lg leading-relaxed text-zinc-600 dark:text-white/60 max-w-xl mx-auto lg:mx-0">
            Diga o que é, quanto custa e como vai pagar. A Sora olha o seu mês de verdade e responde se cabe.
          </p>
          <ul className="mt-8 space-y-6 lg:space-y-5 max-w-md mx-auto lg:mx-0">
            {pontos.map(({ Icone, t, d }) => (
              <li key={t} className="flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:gap-4">
                <span className="grid place-items-center shrink-0 w-10 h-10 rounded-2xl" style={{ background: `${ROXO}1f` }}>
                  <Icone size={18} className="text-purple-700 dark:text-purple-300" aria-hidden />
                </span>
                <div>
                  <p className="text-[15px] font-bold text-zinc-900 dark:text-white">{t}</p>
                  <p className="mt-0.5 text-[14px] leading-relaxed text-zinc-600 dark:text-white/55">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* ── A demonstração ── */}
        <div ref={ref}
             onMouseEnter={() => setPausa(true)} onMouseLeave={() => setPausa(false)}
             onFocus={() => setPausa(true)} onBlur={() => setPausa(false)}
             className="rounded-[28px] p-3 sm:p-4 bg-zinc-50 ring-1 ring-zinc-200 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] dark:bg-zinc-900 dark:ring-white/10">
          <div className="rounded-3xl bg-white p-4 sm:p-5 ring-1 ring-zinc-200/70 dark:bg-white/[0.03] dark:ring-white/[0.06]">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/agentes/oraculo-thumb.jpg" alt="" width={40} height={40} loading="lazy"
                   className="h-10 w-10 rounded-xl object-cover" style={{ boxShadow: `0 0 0 3px ${ROXO}33` }} />
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-zinc-900 dark:text-white leading-tight">Vale a pena?</p>
                <p className="text-[12px] text-zinc-500 dark:text-white/45 leading-tight">Toque numa compra pra ver o veredito</p>
              </div>
            </div>

            {/* As compras de exemplo */}
            <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Compras de exemplo">
              {EXEMPLOS.map((e, i) => {
                const sel = i === idx;
                return (
                  <button key={e.id} type="button" onClick={() => escolher(i, true)} aria-pressed={sel}
                          className={`flex flex-col items-center gap-1.5 min-h-[72px] px-2 py-2.5 rounded-2xl text-center transition-all duration-200 active:scale-[0.97] ${sel ? 'bg-purple-500/10 text-zinc-900 dark:text-white' : 'bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:bg-white/[0.04] dark:text-white/60 dark:hover:bg-white/[0.07]'}`}
                          style={{ border: `1px solid ${sel ? `${ROXO}80` : 'transparent'}` }}>
                    <e.Icone size={18} aria-hidden className={sel ? 'text-purple-600 dark:text-purple-300' : ''} />
                    <span className="text-[12px] font-semibold leading-tight">{e.nome}</span>
                  </button>
                );
              })}
            </div>

            {/* O que a pessoa contou */}
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
              <dt className="text-zinc-500 dark:text-white/45">Quanto</dt>
              <dd className="text-right font-semibold tabular-nums text-zinc-900 dark:text-white">{brl(ex.preco)}</dd>
              <dt className="text-zinc-500 dark:text-white/45">Como paga</dt>
              <dd className="text-right font-medium text-zinc-800 dark:text-white/80">{ex.forma}</dd>
            </dl>

            {/* O veredito (altura mínima: trocar de exemplo não empurra a página) */}
            <div className="mt-4 min-h-[300px] sm:min-h-[290px]" aria-live="polite">
              {analisando ? (
                <div className="h-[300px] sm:h-[290px] grid place-items-center rounded-3xl bg-zinc-50 dark:bg-white/[0.03]">
                  <p className="inline-flex items-center gap-2 text-[13px] font-medium text-zinc-500 dark:text-white/50">
                    <Loader2 size={15} className="animate-spin" style={{ color: ROXO }} aria-hidden /> Olhando o seu mês…
                  </p>
                </div>
              ) : (
                <div key={ex.id} className="animate-[fade-in_400ms_ease-out_both]">
                  <div className={`rounded-3xl p-5 ${cor.fundo}`}>
                    <p className={`text-[28px] sm:text-[32px] font-bold leading-[1.05] tracking-tight ${cor.texto}`}>{TITULO[ex.veredito]}</p>
                    <p className="mt-2 text-[14px] leading-relaxed text-zinc-800 dark:text-white/80">{ex.frase}</p>
                    <div className="mt-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[12px]">
                        <span className="whitespace-nowrap text-zinc-600 dark:text-white/55">{Math.round(pct * 100)}% {ex.medidor.rotulo}</span>
                        <span className="whitespace-nowrap tabular-nums text-zinc-500 dark:text-white/45">{brl(ex.medidor.usado)} de {brl(ex.medidor.total)}</span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-white/80 dark:bg-white/10 overflow-hidden" aria-hidden>
                        <div className="h-full rounded-full origin-left transition-transform duration-[900ms] ease-out"
                             style={{ background: cor.barra, transform: `scaleX(${medidorOn ? Math.min(1, pct) : 0})` }} />
                      </div>
                    </div>
                    {ex.juros && (
                      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-white/[0.08] px-3 py-1.5 text-[12px] font-medium text-zinc-800 dark:text-white/80">
                        <TriangleAlert size={13} className="text-amber-500" aria-hidden />
                        {brl(ex.juros)} de juros (contando 3% ao mês)
                      </span>
                    )}
                  </div>

                  <div className="mt-3 rounded-2xl p-4 ring-1 ring-zinc-200/70 dark:ring-white/[0.06] animate-[fade-in_400ms_ease-out_both]" style={{ animationDelay: '180ms' }}>
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-white/45">
                      <ex.extra.Icone size={12} aria-hidden /> {ex.extra.titulo}
                    </p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-700 dark:text-white/70">{ex.extra.texto}</p>
                    {ex.extra.itens && (
                      <ul className="mt-2 space-y-1">
                        {ex.extra.itens.map((it) => (
                          <li key={it.nome} className="flex justify-between text-[13px]">
                            <span className="text-zinc-700 dark:text-white/70">{it.nome}</span>
                            <span className="font-semibold tabular-nums text-zinc-900 dark:text-white">{it.valor}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Indicador do revezamento */}
            <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
              {EXEMPLOS.map((e, i) => (
                <span key={e.id} className={`h-1.5 rounded-full transition-all duration-300 ${i === idx ? 'w-5' : 'w-1.5 bg-zinc-300 dark:bg-white/20'}`}
                      style={i === idx ? { background: ROXO } : undefined} />
              ))}
            </div>
          </div>
          <p className="mt-3 text-center text-[11.5px] text-zinc-500 dark:text-white/40">Exemplo num mês com {brl(SOBRA)} de sobra. Na Sora, a conta usa os seus números.</p>
        </div>
      </div>
    </section>
  );
}
