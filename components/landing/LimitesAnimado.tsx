'use client';

import { useEffect, useRef, useState } from 'react';
import { Car, Popcorn, ShoppingCart, TriangleAlert, Lock } from 'lucide-react';

// Limites por categoria + o aviso no WhatsApp (forsora.com, 09/12/2026). Entra
// no lugar do vídeo das categorias, na "Clareza total".
// Fiel ao produto: o aviso sai quando o gasto da categoria chega a 80% do teto
// do mês (services/limites.js, `percentual_alerta`), com este texto. iFood é
// subcategoria com logo (IconeMarca) e pode ter limite próprio.
// Roteiro, uma vez: as barras enchem → chega um pedido de R$ 64 no iFood, que
// passa de 80% e fica âmbar → a notificação do WhatsApp desce na tela bloqueada.

type Cat = { nome: string; gasto: number; teto: number; depois?: number; Icone?: typeof Car; logo?: string };
const CATS: Cat[] = [
  { nome: 'iFood', logo: '/brands/ifood.png', gasto: 280, teto: 400, depois: 344 },
  { nome: 'Mercado', Icone: ShoppingCart, gasto: 620, teto: 1000 },
  { nome: 'Transporte', Icone: Car, gasto: 270, teto: 600 },
  { nome: 'Lazer', Icone: Popcorn, gasto: 90, teto: 300 },
];
const ALERTA = 80;
const reais = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const reais2 = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// tempo (ms depois de aparecer) de cada passo: barras, pedido no iFood, notificação
const PASSOS = [0, 1500, 2600];

// Ícone do app (balão com telefone), no verde do WhatsApp
function IconeWhatsapp() {
  return (
    <span className="grid place-items-center w-9 h-9 shrink-0 rounded-[10px] bg-[#25D366] shadow-sm" aria-hidden>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
        <path d="M12 3.2a8.8 8.8 0 0 0-7.6 13.2L3.3 20.7l4.4-1.1A8.8 8.8 0 1 0 12 3.2Z" stroke="white" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M9.1 7.9c.2-.4.5-.4.7-.4h.5c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .4-.1.6l-.5.6c-.1.1-.2.3 0 .5.3.6.8 1.2 1.3 1.6.5.5 1.1.8 1.6 1.1.2.1.4.1.5-.1l.6-.7c.2-.2.3-.2.6-.1l1.6.8c.2.1.4.2.4.4 0 .3 0 1-.4 1.4-.4.5-1.2.9-2 .8-.9-.1-2.4-.6-3.9-2-1.3-1.2-2.1-2.6-2.4-3.5-.3-1 .1-2 .3-2.3Z" fill="white" />
      </svg>
    </span>
  );
}

export default function LimitesAnimado() {
  const ref = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState(-1);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') {
      const id = requestAnimationFrame(() => setFase(PASSOS.length - 1));
      return () => cancelAnimationFrame(id);
    }
    const ts: ReturnType<typeof setTimeout>[] = [];
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      PASSOS.forEach((ms, i) => ts.push(setTimeout(() => setFase(i), ms)));
    }, { rootMargin: '0px 0px -25% 0px' });
    io.observe(el);
    return () => { io.disconnect(); ts.forEach(clearTimeout); };
  }, []);

  const pedido = fase >= 1;
  const avisou = fase >= 2;

  return (
    <div ref={ref} className="mt-8 mx-auto grid max-w-3xl gap-4 text-left sm:grid-cols-2">
      {/* ── Limites do mês ── */}
      <div role="img" aria-label="Limites de dezembro: iFood R$ 344 de R$ 400 (86%, passou do aviso de 80%), Mercado R$ 620 de R$ 1.000, Transporte R$ 270 de R$ 600, Lazer R$ 90 de R$ 300."
           className="rounded-[28px] p-4 sm:p-5 bg-zinc-50 ring-1 ring-zinc-200 shadow-[0_30px_70px_-40px_rgba(15,23,42,0.35)] dark:bg-zinc-900 dark:ring-white/10">
        <div className="flex items-center justify-between px-1">
          <p className="text-[13px] font-bold text-zinc-900 dark:text-white">Limites de dezembro</p>
          <p className="text-[11px] font-medium text-zinc-500 dark:text-white/45">aviso em {ALERTA}%</p>
        </div>
        <ul className="mt-3 space-y-2">
          {CATS.map(({ nome, Icone, logo, gasto, teto, depois }) => {
            const valor = depois && pedido ? depois : gasto;
            const pct = Math.round((valor / teto) * 100);
            const quente = pct >= ALERTA;
            return (
              <li key={nome} className={`rounded-2xl bg-white p-3 ring-1 transition-colors duration-500 dark:bg-white/[0.03] ${quente ? 'ring-amber-300 dark:ring-amber-400/40' : 'ring-zinc-200/70 dark:ring-white/[0.06]'}`}>
                <div className="flex items-center gap-2.5">
                  {logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logo} alt="" width={32} height={32} className="w-8 h-8 shrink-0 rounded-full" />
                  ) : Icone && (
                    <span className="grid place-items-center w-8 h-8 shrink-0 rounded-xl bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-white/70">
                      <Icone size={16} aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center justify-between text-[13.5px] font-semibold text-zinc-900 dark:text-white">
                      {nome}
                      {quente
                        ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"><TriangleAlert size={11} aria-hidden />{pct}%</span>
                        : <span className="text-[12px] font-semibold tabular-nums text-zinc-500 dark:text-white/50">{pct}%</span>}
                    </p>
                    <p className="text-[11.5px] tabular-nums text-zinc-500 dark:text-white/45">
                      {reais(valor)} de {reais(teto)}
                      {depois !== undefined && (
                        <span className={`ml-1.5 inline-block font-semibold text-amber-700 dark:text-amber-300 transition-all duration-500 ${pedido ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'}`}>
                          +{reais2(depois - gasto)}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/10">
                  <div className={`h-full rounded-full origin-left transition-[transform,background-color] duration-700 ease-out ${quente ? 'bg-amber-500' : 'bg-[#61ce70]'}`}
                       style={{ transform: `scaleX(${fase >= 0 ? Math.min(pct, 100) / 100 : 0})` }} />
                  {/* marca dos 80% */}
                  <span aria-hidden className="absolute inset-y-0 w-px bg-zinc-400/70 dark:bg-white/40" style={{ left: `${ALERTA}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* ── A notificação do WhatsApp na tela bloqueada ── */}
      <div className="relative overflow-hidden rounded-[28px] min-h-[340px] p-4 sm:p-5 text-white shadow-[0_30px_70px_-40px_rgba(0,0,0,0.55)] ring-1 ring-black/5 dark:ring-white/10"
           style={{ background: 'radial-gradient(120% 80% at 20% 0%, #2f8f5b 0%, transparent 60%), radial-gradient(120% 90% at 100% 100%, #1d4ed8 0%, transparent 55%), linear-gradient(160deg, #0f3b2c 0%, #0b1324 100%)' }}>
        <div className="flex flex-col items-center pt-3 text-center" aria-hidden>
          <Lock size={14} className="opacity-80" />
          <p className="mt-1.5 text-[13px] font-medium text-white/85">quarta-feira, 9 de dezembro</p>
          <p className="text-[64px] font-semibold leading-none tracking-tight tabular-nums">12:37</p>
        </div>

        <div aria-live="polite" className="mt-6">
          {avisou && (
            <div role="status"
                 className="animate-[slide-up_500ms_cubic-bezier(0.22,1,0.36,1)_both] rounded-[22px] bg-white/80 p-3 text-zinc-900 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.5)] backdrop-blur-xl dark:bg-zinc-800/85 dark:text-white">
              <div className="flex items-start gap-2.5">
                <IconeWhatsapp />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[13.5px] font-bold">Sora</p>
                    <p className="text-[11px] text-zinc-500 dark:text-white/50">agora</p>
                  </div>
                  <p className="mt-0.5 text-[13px] leading-snug">
                    ⚠️ <b>Limite de iFood</b>: os gastos chegaram a <b>86%</b> do teto do mês.
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-snug tabular-nums text-zinc-600 dark:text-white/70">
                    Teto: {reais2(400)} | Gasto atual: {reais2(344)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
        <span aria-hidden className="absolute bottom-2.5 left-1/2 h-1 w-28 -translate-x-1/2 rounded-full bg-white/60" />
      </div>
    </div>
  );
}
