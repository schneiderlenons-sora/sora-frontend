'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Gráfico de gastos do dashboard (área por dia / barra por categoria).
//
// Vive num arquivo SEPARADO de propósito: é o único ponto do dashboard que
// importa recharts, e a página o carrega com next/dynamic + ssr:false. Assim o
// recharts (~288 KB) sai do bundle inicial e vira um chunk sob demanda.
// ⚠️ Não importar recharts direto na página de novo — o custo volta.
//
// Recebe os dados PRONTOS: quem sabe formatar categoria/mês é a página.
// ─────────────────────────────────────────────────────────────────────────────

import {
  AreaChart, Area, BarChart, Bar, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { useFmt } from '@/lib/valores-ocultos';
import { useDinheiro, useComSimbolo } from '@/lib/moeda-base';

const BRAND  = 'hsl(var(--primary))';
const BRAND2 = '#3dd68c';

const fmtShortCru = (v: number, simbolo: string) =>
  // Uma casa no "mil": sem ela, 1.350 e 900 viravam "1k" e "900", e duas
  // marcas seguidas do eixo repetiam o mesmo rótulo.
  v >= 1000 ? `${simbolo}${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k` : v > 0 ? `${simbolo}${Math.round(v)}` : `${simbolo}0`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ChartTooltip({ active, payload, label }: any) {
  const fmtCru = useDinheiro();
  // ⚠️ O hook vem ANTES do early return — Regras dos Hooks.
  const fmt = useFmt(fmtCru);
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl p-3 shadow-xl text-sm min-w-[150px] border border-border/60"
         style={{ background: 'hsl(var(--bg-card))' }}>
      <p className="font-semibold text-foreground mb-1.5 text-xs">{label}</p>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.color }} className="text-xs flex items-center justify-between gap-3">
          <span>{p.name}</span>
          <span className="font-bold tabular">{fmt(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export type BarraGasto = { name: string; gastos: number; color: string };
export type PontoDiario = { dia: string; valor: number };

interface Props {
  modo:   'area' | 'bar';
  barras: BarraGasto[];
  area:   PontoDiario[];
}

export default function GraficoGastos({ modo, barras, area }: Props) {
  // ⚠️ Eixo com máscara VAZIA, não com pontos: cinco "••••" empilhados viram
  // ruído, e o gráfico continua legível pela FORMA — que é o que o banco faz.
  const fmtShortBase = useComSimbolo(fmtShortCru);
  const fmtShort = useFmt(fmtShortBase, '');
  return (
    <ResponsiveContainer width="100%" height={220}>
      {modo === 'bar' ? (
        <BarChart data={barras} barSize={28}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--fg-muted))' }} axisLine={false} tickLine={false} />
          <YAxis width={50} tick={{ fontSize: 11, fill: 'hsl(var(--fg-muted))' }} axisLine={false} tickLine={false} tickFormatter={fmtShort} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'hsl(var(--bg-muted))' }} />
          <Bar dataKey="gastos" name="Gastos" radius={[6, 6, 0, 0]}>
            {barras.map((b, i) => <Cell key={i} fill={b.color} />)}
          </Bar>
        </BarChart>
      ) : (
        <AreaChart data={area} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="gFluxoArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor={BRAND}  stopOpacity={0.55} />
              <stop offset="60%"  stopColor={BRAND2} stopOpacity={0.18} />
              <stop offset="100%" stopColor={BRAND}  stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          <XAxis dataKey="dia" tick={{ fontSize: 10, fill: 'hsl(var(--fg-muted))' }} axisLine={false} tickLine={false}
                 tickFormatter={v => Number(v) % 5 === 0 ? v : ''} />
          <YAxis width={50} tick={{ fontSize: 10, fill: 'hsl(var(--fg-muted))' }} axisLine={false} tickLine={false} tickFormatter={fmtShort} />
          <Tooltip content={<ChartTooltip />} />
          <Area
            type="monotone"
            dataKey="valor"
            name="Gasto no dia"
            stroke={BRAND}
            fill="url(#gFluxoArea)"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 5, fill: BRAND, stroke: 'white', strokeWidth: 2 }}
          />
        </AreaChart>
      )}
    </ResponsiveContainer>
  );
}
