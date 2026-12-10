'use client';

import { useEffect, useRef, useState } from 'react';
import { Car, Popcorn, ShoppingCart, UtensilsCrossed, TriangleAlert } from 'lucide-react';
import { BolhaSora, BolhaUsuario, Digitando } from '@/components/landing/chatbits';

// Limites por categoria + o aviso no WhatsApp (forsora.com, 09/12/2026). Entra
// no lugar do vídeo das categorias, na "Clareza total".
// Fiel ao produto: o aviso sai quando o gasto da categoria chega a 80% do teto
// do mês (services/limites.js, `percentual_alerta`), com este texto.
// Roteiro, uma vez: as barras enchem → "gastei 64 no ifood" → a Sora anota →
// Restaurantes passa de 80% e fica âmbar → chega o aviso.

const CATS = [
  { nome: 'Mercado', Icone: ShoppingCart, gasto: 620, teto: 1000 },
  { nome: 'Restaurantes', Icone: UtensilsCrossed, gasto: 452, teto: 600, depois: 516 },
  { nome: 'Transporte', Icone: Car, gasto: 270, teto: 600 },
  { nome: 'Lazer', Icone: Popcorn, gasto: 90, teto: 300 },
];
const ALERTA = 80;
const reais = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const reais2 = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// tempo (ms depois de aparecer) de cada passo
const PASSOS = [0, 1300, 2100, 3000, 4000, 4800];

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

  const anotado = fase >= 3;

  return (
    <div ref={ref} className="mt-8 mx-auto grid max-w-3xl gap-4 text-left sm:grid-cols-2">
      {/* ── Limites do mês ── */}
      <div role="img" aria-label="Limites de dezembro: Mercado R$ 620 de R$ 1.000, Restaurantes R$ 516 de R$ 600 (86%, passou do aviso de 80%), Transporte R$ 270 de R$ 600, Lazer R$ 90 de R$ 300."
           className="rounded-[28px] p-4 sm:p-5 bg-zinc-50 ring-1 ring-zinc-200 shadow-[0_30px_70px_-40px_rgba(15,23,42,0.35)] dark:bg-zinc-900 dark:ring-white/10">
        <div className="flex items-center justify-between px-1">
          <p className="text-[13px] font-bold text-zinc-900 dark:text-white">Limites de dezembro</p>
          <p className="text-[11px] font-medium text-zinc-500 dark:text-white/45">aviso em {ALERTA}%</p>
        </div>
        <ul className="mt-3 space-y-2">
          {CATS.map(({ nome, Icone, gasto, teto, depois }) => {
            const valor = depois && anotado ? depois : gasto;
            const pct = Math.round((valor / teto) * 100);
            const quente = pct >= ALERTA;
            return (
              <li key={nome} className={`rounded-2xl bg-white p-3 ring-1 transition-colors duration-500 dark:bg-white/[0.03] ${quente ? 'ring-amber-300 dark:ring-amber-400/40' : 'ring-zinc-200/70 dark:ring-white/[0.06]'}`}>
                <div className="flex items-center gap-2.5">
                  <span className={`grid place-items-center w-8 h-8 shrink-0 rounded-xl transition-colors duration-500 ${quente ? 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300' : 'bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-white/70'}`}>
                    <Icone size={16} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center justify-between text-[13.5px] font-semibold text-zinc-900 dark:text-white">
                      {nome}
                      {quente
                        ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"><TriangleAlert size={11} aria-hidden />{pct}%</span>
                        : <span className="text-[12px] font-semibold tabular-nums text-zinc-500 dark:text-white/50">{pct}%</span>}
                    </p>
                    <p className="text-[11.5px] tabular-nums text-zinc-500 dark:text-white/45">{reais(valor)} de {reais(teto)}</p>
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

      {/* ── O aviso no WhatsApp ── */}
      <div aria-live="polite"
           className="rounded-[28px] p-4 sm:p-5 bg-[#f4f2ee] dark:bg-[#111418] border border-zinc-200/60 dark:border-white/[0.06] shadow-[0_30px_70px_-40px_rgba(0,0,0,0.45)]">
        <div className="flex h-[360px] sm:h-full sm:min-h-[360px] flex-col justify-end gap-2.5 overflow-hidden">
          {fase >= 1 && <p className="text-center text-[11px] text-zinc-400 dark:text-white/40 mb-1">12:37</p>}
          {fase >= 1 && <BolhaUsuario>gastei 64 no ifood</BolhaUsuario>}
          {fase === 2 && <Digitando />}
          {fase >= 3 && (
            <BolhaSora>Anotado ✅ iFood · {reais2(64)} em <b>Restaurantes</b>.</BolhaSora>
          )}
          {fase === 4 && <Digitando />}
          {fase >= 5 && (
            <BolhaSora>
              <span className="block">⚠️ <b>Limite de Restaurantes</b>: os gastos chegaram a <b>86%</b> do teto do mês.</span>
              <span className="mt-1 block tabular-nums">Teto: {reais2(600)} | Gasto atual: {reais2(516)}</span>
            </BolhaSora>
          )}
        </div>
      </div>
    </div>
  );
}
