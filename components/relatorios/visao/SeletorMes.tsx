'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

const CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Setas pra andar um mês; tocar no nome abre os doze meses e o ano. */
export default function SeletorMes({ ano, mes, onMudar }: { ano: number; mes: number; onMudar: (ano: number, mes: number) => void }) {
  const [aberto, setAberto] = useState(false);
  const [anoVisto, setAnoVisto] = useState(ano);
  const ref = useRef<HTMLDivElement>(null);
  const hoje = new Date();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); };
  }, [aberto]);

  const andar = (n: number) => { const d = new Date(ano, mes + n, 1); onMudar(d.getFullYear(), d.getMonth()); };
  const seta = 'w-11 h-11 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex-shrink-0';

  return (
    <div ref={ref} className="relative flex-1 sm:flex-none">
      <div className="card rounded-2xl sm:py-[3px] flex items-center justify-between">
        <button type="button" onClick={() => andar(-1)} aria-label="Mês anterior" className={seta}><ChevronLeft size={18} /></button>
        <button type="button" onClick={() => { setAnoVisto(ano); setAberto((a) => !a); }} aria-expanded={aberto}
          className="h-11 px-2 sm:min-w-[176px] inline-flex items-center justify-center gap-1.5 text-[15px] font-semibold text-foreground rounded-xl hover:bg-muted/60 transition-colors">
          {LONGOS[mes]} {ano !== hoje.getFullYear() && <span className="tabular">{ano}</span>}
          <ChevronDown size={14} aria-hidden className={`text-muted-foreground transition-transform duration-200 ${aberto ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" onClick={() => andar(1)} aria-label="Próximo mês" className={seta}><ChevronRight size={18} /></button>
      </div>
      {aberto && (
        <div className="painel-detalhe absolute left-0 right-0 sm:right-auto sm:w-[300px] top-full mt-2 z-30">
          <div className="rounded-2xl border border-border p-3 shadow-xl" style={{ background: 'hsl(var(--bg-card))' }}>
            <div className="flex items-center justify-between mb-1">
              <button type="button" onClick={() => setAnoVisto((a) => a - 1)} aria-label="Ano anterior" className={seta}><ChevronLeft size={16} /></button>
              <span className="text-sm font-semibold tabular">{anoVisto}</span>
              <button type="button" onClick={() => setAnoVisto((a) => a + 1)} aria-label="Próximo ano" className={seta}><ChevronRight size={16} /></button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {CURTOS.map((m, i) => {
                const on = i === mes && anoVisto === ano;
                const atual = i === hoje.getMonth() && anoVisto === hoje.getFullYear();
                return (
                  <button key={m} type="button" aria-label={`${LONGOS[i]} de ${anoVisto}`} aria-current={on || undefined}
                    onClick={() => { onMudar(anoVisto, i); setAberto(false); }}
                    className={`h-11 rounded-xl text-sm font-medium transition-colors ${on ? 'bg-foreground text-[hsl(var(--bg-card))]' : atual ? 'text-green-700 dark:text-primary bg-primary/10' : 'text-foreground hover:bg-muted'}`}>
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
