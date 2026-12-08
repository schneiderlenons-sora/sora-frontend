'use client';

// Isola o recharts do chunk da rota (ver saude/corpo/GraficoEvolucao).
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COR_FERTIL, COR_MENST, ddmm, plural } from '@/lib/saude-diario';
import type { porDia } from '@/lib/pressao';

type Ponto = ReturnType<typeof porDia>[number];
const diaDe = (t: number) => ddmm(new Date(t).toISOString().slice(0, 10));
const eixo = { fontSize: 12, fill: 'currentColor' };

function Balao({ active, payload }: { active?: boolean; payload?: readonly { payload?: Ponto }[] }) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 shadow-lg text-[13px] text-muted-foreground">
      <p className="text-base font-bold tabular-nums text-foreground">{p.maxima}/{p.minima}</p>
      <p>{ddmm(p.dia)}{p.medidas > 1 && `, média de ${plural(p.medidas, 'medida', 'medidas')}`}</p>
    </div>
  );
}

export default function GraficoPressao({ pontos }: { pontos: Ponto[] }) {
  const ponto = (cor: string) => (pontos.length <= 40 ? { r: 4, fill: cor, stroke: 'var(--card)', strokeWidth: 2 } : false);
  const linha = { type: 'linear' as const, strokeWidth: 2, isAnimationActive: false };
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={pontos} margin={{ top: 8, right: 10, bottom: 0, left: -14 }}>
        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
        <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={[...new Set([0, 1 / 3, 2 / 3, 1].map((f) => pontos[Math.round((pontos.length - 1) * f)].t))]} tickFormatter={diaDe} tick={eixo} tickLine={false} axisLine={false} minTickGap={16} padding={{ left: 10, right: 14 }} />
        <YAxis domain={[(m: number) => Math.min(60, Math.floor(m / 20) * 20), (m: number) => Math.max(140, Math.ceil(m / 20) * 20)]} tick={eixo} tickLine={false} axisLine={false} width={48} />
        <ReferenceLine y={130} stroke={COR_MENST} strokeDasharray="4 4" strokeOpacity={0.7} />
        <ReferenceLine y={80} stroke={COR_FERTIL} strokeDasharray="4 4" strokeOpacity={0.7} />
        <Tooltip content={<Balao />} cursor={{ stroke: 'currentColor', strokeOpacity: 0.3 }} />
        <Line {...linha} dataKey="maxima" stroke={COR_MENST} dot={ponto(COR_MENST)} activeDot={{ r: 5 }} />
        <Line {...linha} dataKey="minima" stroke={COR_FERTIL} dot={ponto(COR_FERTIL)} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
