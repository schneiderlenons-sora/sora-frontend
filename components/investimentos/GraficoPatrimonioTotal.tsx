'use client';

// A linha do patrimônio. Arquivo próprio: o recharts só baixa quando o gráfico
// aparece (next/dynamic em PatrimonioTotal.tsx).
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDinheiro, useSimboloMoeda } from '@/lib/moeda-base';
import type { PontoPatrimonio } from '@/lib/patrimonio';

const VERDE = 'hsl(var(--primary))';
type Ponto = PontoPatrimonio & { valor: number };
type PontoDesenho = Ponto & { real: number | null; est: number | null };

/**
 * Duas linhas na mesma série: a das fotos (cheia) e a estimada de antes do
 * cadastro (tracejada, services/rentabilidadeMedia.js). O 1º ponto real depois
 * de um trecho estimado entra nas duas, senão a linha teria um buraco.
 */
function emDuasLinhas(data: Ponto[]): PontoDesenho[] {
  return data.map((p, i) => {
    const antesEstimado = i > 0 && !!data[i - 1].estimado;
    return { ...p, real: p.estimado ? null : p.valor, est: p.estimado || antesEstimado ? p.valor : null };
  });
}
const dataDe = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', o).replace('.', '');

function Leitura({ active, payload, nome }: { active?: boolean; payload?: { payload: Ponto }[]; nome: string }) {
  const fmt = useDinheiro({ entrada: 'finitoOuZero' });
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  const partes = nome === 'Investimentos' ? [] : [
    ['Em conta', p.em_conta], ['Caixinhas', p.caixinhas || null], ['Investimentos', p.investido],
  ].filter((x): x is [string, number] => x[1] !== null);
  return (
    <div className="rounded-xl bg-card shadow-lg px-3 py-2.5 text-xs" style={{ border: '1px solid hsl(var(--border))' }}>
      <p className="text-muted-foreground">{dataDe(p.data, { day: '2-digit', month: 'long', year: 'numeric' })}{p.estimado ? ' · estimativa' : ''}</p>
      <p className="text-sm font-bold text-foreground tabular mt-0.5">{fmt(p.valor)}</p>
      {partes.map(([l, v]) => (
        <p key={l} className="flex justify-between gap-4 mt-1 text-muted-foreground"><span>{l}</span><span className="tabular text-foreground">{fmt(v)}</span></p>
      ))}
    </div>
  );
}

export default function GraficoPatrimonioTotal({ data, nome }: { data: Ponto[]; nome: string }) {
  const simbolo = useSimboloMoeda();
  // "R$ 68,2 mil": em "68k" não dava pra ver a diferença entre um dia e outro.
  // Faixa estreita (poucos dias) ganha mais uma casa, senão o eixo repete o número.
  // Espaço inseparável: com espaço comum o recharts quebra o rótulo em duas linhas.
  const desenho = emDuasLinhas(data);
  const temEstimado = desenho.some((p) => p.est !== null);
  const valores = data.map((p) => p.valor);
  const maior = Math.max(...valores.map(Math.abs));
  const casas = maior >= 1000 && (Math.max(...valores) - Math.min(...valores)) / (maior >= 1e6 ? 1e6 : 1e3) < 0.6 ? 2 : 1;
  const curto = (v: number) => `${v < 0 ? '-' : ''}${simbolo} ${Math.abs(v).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: casas })}`.replace(/\s/g, '\u00A0');
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={desenho} margin={{ left: 0, right: 8, top: 8, bottom: 0 }} accessibilityLayer>
        <defs>
          <linearGradient id="gPatTotal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={VERDE} stopOpacity={0.28} /><stop offset="100%" stopColor={VERDE} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.6} vertical={false} />
        <XAxis dataKey="data" tick={{ fontSize: 11, fill: 'hsl(var(--fg-muted))' }} axisLine={false} tickLine={false} minTickGap={36}
          tickFormatter={(v) => dataDe(String(v), { day: '2-digit', month: 'short' })} />
        <YAxis width={80} tick={{ fontSize: 11, fill: 'hsl(var(--fg-muted))' }} axisLine={false} tickLine={false} tickCount={4}
          domain={['auto', 'auto']} tickFormatter={curto} />
        <Tooltip content={<Leitura nome={nome} />} cursor={{ stroke: 'hsl(var(--fg-muted))', strokeDasharray: '3 3' }} />
        {temEstimado && (
          <Area type="monotone" dataKey="est" name={`${nome} (estimativa)`} stroke={VERDE} strokeWidth={2} strokeDasharray="5 4" strokeOpacity={0.75}
            fill="url(#gPatTotal)" fillOpacity={0.45} baseValue="dataMin" dot={false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--bg-card))' }} animationDuration={300} isAnimationActive={false} />
        )}
        <Area type="monotone" dataKey="real" name={nome} stroke={VERDE} strokeWidth={2} fill="url(#gPatTotal)" baseValue="dataMin"
          dot={data.length <= 10 ? { r: 3, fill: VERDE, strokeWidth: 0 } : false} activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--bg-card))' }} animationDuration={300} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
