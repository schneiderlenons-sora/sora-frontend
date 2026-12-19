'use client';

import { useState } from 'react';

// Quanto já tinha saído em cada dia: este mês (linha cheia), o mês passado (cinza)
// e o caminho até a previsão (tracejado). Passar o dedo ou o mouse lê o dia.
//
// ⚠️ O SVG estica (`preserveAspectRatio="none"`): por isso o traço é
//    `non-scaling-stroke` e as bolinhas são HTML, senão virariam elipses.

const VERMELHO = '#ef4444';
const CINZA = 'hsl(var(--fg-muted) / .55)';

export default function Acumulado({ mes, atual, anterior, previsto, mesNome, mesAntNome, fmt }: {
  mes: string; atual: number[]; anterior: number[]; previsto?: number; mesNome: string; mesAntNome: string; fmt: (v: number) => string;
}) {
  const [lido, setLido] = useState<number | null>(null);
  const hoje = atual.length;
  const [a, m] = mes.split('-').map(Number);
  const dias = Math.max(new Date(a, m, 0).getDate(), anterior.length);
  const topo = Math.max(previsto || 0, atual[hoje - 1] || 0, anterior[anterior.length - 1] || 0);
  if (!hoje || topo <= 0) return null;

  const x = (d: number) => ((d - 1) / (dias - 1)) * 100;
  const y = (v: number) => 100 - (v / topo) * 94;   // 6% de folga pro traço do topo
  const linha = (l: number[]) => l.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(2)} ${y(v).toFixed(2)}`).join(' ');
  const ultimo = atual[hoje - 1];

  const dia = lido ?? hoje;
  const ler = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const d = Math.round(((e.clientX - r.left) / r.width) * (dias - 1)) + 1;
    setLido(Math.min(dias, Math.max(1, d)));
  };
  const bola = (d: number, v: number, cor: string, oca = false) => (
    <span className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full pointer-events-none" aria-hidden
      style={{ left: `${x(d)}%`, top: `${y(v)}%`, background: oca ? 'hsl(var(--bg-card))' : cor, border: `2px solid ${oca ? cor : 'hsl(var(--bg-card))'}` }} />
  );
  const leitura = (nome: string, v: number | undefined, cor: string) => (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="w-3 h-[3px] rounded-full" style={{ background: cor }} aria-hidden />
      <span className="text-muted-foreground first-letter:uppercase">{nome}</span>
      <span className="font-semibold text-foreground tabular">{v === undefined ? 'sem dados' : fmt(v)}</span>
    </span>
  );

  return (
    <div className="mt-5 flex-1 flex flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs mb-2.5">
        <span className="font-medium text-foreground tabular w-full @md:w-auto">Até o dia {dia}</span>
        {dia <= hoje && leitura(mesNome, atual[dia - 1], VERMELHO)}
        {leitura(mesAntNome, anterior[Math.min(dia, anterior.length) - 1], CINZA)}
      </div>
      <div className="relative flex-1 min-h-[120px] touch-pan-y cursor-crosshair" role="img"
        aria-label={`Gasto acumulado até o dia ${hoje}: ${fmt(ultimo)} em ${mesNome}, ${fmt(anterior[Math.min(hoje, anterior.length) - 1] || 0)} em ${mesAntNome}`}
        onPointerDown={ler} onPointerMove={ler} onPointerLeave={() => setLido(null)} onPointerCancel={() => setLido(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden>
          <line x1="0" x2="100" y1="100" y2="100" stroke="hsl(var(--border))" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={`${linha(atual)} L${x(hoje).toFixed(2)} 100 L0 100 Z`} fill={VERMELHO} opacity=".08" />
          <path d={linha(anterior)} fill="none" stroke={CINZA} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {!!previsto && hoje < dias && (
            <path d={`M${x(hoje).toFixed(2)} ${y(ultimo).toFixed(2)} L100 ${y(previsto).toFixed(2)}`} fill="none" stroke={VERMELHO} strokeWidth="2"
              strokeDasharray="1 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          )}
          <path d={linha(atual)} fill="none" stroke={VERMELHO} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {lido !== null && <line x1={x(lido)} x2={x(lido)} y1="0" y2="100" stroke="hsl(var(--fg-muted) / .5)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {!!previsto && hoje < dias && bola(dias, previsto, VERMELHO, true)}
        {dia <= hoje && bola(dia, atual[dia - 1], VERMELHO)}
        {lido !== null && lido <= anterior.length && bola(lido, anterior[lido - 1], 'hsl(var(--fg-muted))')}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground tabular mt-1.5" aria-hidden>
        <span>1</span><span>{Math.round((dias + 1) / 2)}</span><span>{dias}</span>
      </div>
    </div>
  );
}
