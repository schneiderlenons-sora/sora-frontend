'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { deslocaMes, mesDe } from '@/lib/hoje';
import { COR_FERTIL, COR_MENST, diaMes, gradeDoMes, nomeMes, tipoDoDia, type AnaliseCiclo, type DiaCiclo } from '@/lib/saude-diario';
import { Cartao } from './ui';

const SEM = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export default function CalendarioCiclo({ a, dias, onDia }: { a: AnaliseCiclo; dias: DiaCiclo[]; onDia: (d: string) => void }) {
  const [desloc, setDesloc] = useState(0);
  const mes = deslocaMes(mesDe(a.hoje), desloc);
  const anotado = new Set(dias.map((d) => d.data.slice(0, 10)));
  const temFertil = [...a.ciclos, ...a.previsoes].some((x) => x.fertil);
  const seta = 'w-11 h-11 grid place-items-center rounded-full text-foreground hover:bg-muted/60 disabled:opacity-30';
  const bola = 'w-3.5 h-3.5 rounded-full flex-shrink-0';
  return (
    <Cartao>
      <div className="flex items-center justify-between mb-2">
        <button type="button" className={seta} aria-label="Mês anterior" disabled={desloc <= -24} onClick={() => setDesloc(desloc - 1)}><ChevronLeft size={20} /></button>
        <div className="text-center min-h-11 flex flex-col justify-center">
          <h2 className="text-base font-bold text-foreground first-letter:uppercase" aria-live="polite">{nomeMes(mes)}</h2>
          {desloc !== 0 && <button type="button" onClick={() => setDesloc(0)} className="text-[13px] text-foreground underline underline-offset-4">Voltar para hoje</button>}
        </div>
        <button type="button" className={seta} aria-label="Próximo mês" disabled={desloc >= 6} onClick={() => setDesloc(desloc + 1)}><ChevronRight size={20} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-muted-foreground mb-1" aria-hidden>{SEM.map((s, i) => <span key={i} className="py-1">{s}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1">
        {gradeDoMes(mes).map((d, i) => {
          if (!d) return <span key={`v${i}`} />;
          const t = tipoDoDia(d, a), hoje = d === a.hoje, futuro = d > a.hoje;
          const cheia = t.menst === 'real' || t.menst === 'estimada';
          const estilo: React.CSSProperties = cheia ? { background: COR_MENST, color: '#fff' }
            : t.menst ? { border: `2px dashed ${COR_MENST}` }
            : t.ovulacao ? { background: `${COR_FERTIL}55`, border: `2px solid ${COR_FERTIL}` }
            : t.fertil ? { background: `${COR_FERTIL}45` } : {};
          const nome = [diaMes(d), hoje && 'hoje', t.menst === 'prevista' ? 'menstruação prevista' : t.menst && 'menstruação',
            t.ovulacao ? 'ovulação estimada' : t.fertil && 'janela fértil estimada', anotado.has(d) && 'com anotações'].filter(Boolean).join(', ');
          return (
            <button key={d} type="button" disabled={futuro} onClick={() => onDia(d)} aria-label={nome} aria-current={hoje ? 'date' : undefined}
                    className="h-12 grid place-items-center rounded-xl enabled:hover:bg-muted/50">
              <span className={`relative w-10 h-10 grid place-items-center rounded-full text-sm tabular-nums ${hoje || cheia ? 'font-bold' : ''} ${futuro && !cheia ? 'text-muted-foreground' : 'text-foreground'} ${hoje ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''}`} style={estilo}>
                {Number(d.slice(8, 10))}
                {anotado.has(d) && <span className={`absolute bottom-[5px] w-1 h-1 rounded-full ${cheia ? 'bg-white' : 'bg-foreground'}`} />}
              </span>
            </button>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-2 mt-4 text-[13px] text-muted-foreground">
        <li className="flex items-center gap-1.5"><i className={bola} style={{ background: COR_MENST }} />Menstruação</li>
        {a.previsoes.length > 0 && <li className="flex items-center gap-1.5"><i className={bola} style={{ border: `2px dashed ${COR_MENST}` }} />Prevista</li>}
        {temFertil && <li className="flex items-center gap-1.5"><i className={bola} style={{ background: `${COR_FERTIL}45` }} />Janela fértil</li>}
        {temFertil && <li className="flex items-center gap-1.5"><i className={bola} style={{ background: `${COR_FERTIL}55`, border: `2px solid ${COR_FERTIL}` }} />Ovulação estimada</li>}
      </ul>
    </Cartao>
  );
}
