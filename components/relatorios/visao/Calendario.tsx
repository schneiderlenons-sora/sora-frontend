'use client';

import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { CardBloco, VERDE, VERMELHO } from '@/components/dashboard/painel/pecas';
import { nomeCategoria } from '@/lib/categorias';
import { semMarca, type DiaRel } from '@/lib/relatorio-mes';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/**
 * Os gastos no calendário: a força da cor é o tamanho do dia.
 * ⚠️ A escala é a RAIZ do valor: o aluguel sozinho deixaria todos os outros dias
 *    na mesma cor quase branca.
 */
export default function Calendario({ dias, mes, hoje, fmt, curto }: {
  dias: DiaRel[]; mes: string; hoje: string; fmt: (v: number) => string;
  /** Valor sem centavos, pra caber na célula. */
  curto: (v: number) => string;
}) {
  const [aberto, setAberto] = useState<number | null>(null);
  const [a, m] = mes.split('-').map(Number);
  const vazios = new Date(a, m - 1, 1).getDay();
  const maximo = Math.max(...dias.map((d) => d.gastos), 0);
  const passados = dias.filter((d) => `${mes}-${String(d.dia).padStart(2, '0')}` <= hoje);
  const semGasto = passados.filter((d) => d.gastos === 0).length;
  const pior = dias.reduce<DiaRel | null>((p, d) => (d.gastos > (p?.gastos ?? 0) ? d : p), null);
  const sel = aberto ? dias[aberto - 1] : null;

  return (
    <CardBloco titulo="Calendário de gastos" icon={CalendarDays}>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {SEMANA.map((s, i) => <span key={i} className="text-center text-[11px] font-medium text-muted-foreground pb-1" aria-hidden>{s}</span>)}
        {Array.from({ length: vazios }, (_, i) => <span key={`v${i}`} aria-hidden />)}
        {dias.map((d) => {
          const iso = `${mes}-${String(d.dia).padStart(2, '0')}`;
          const forca = maximo > 0 && d.gastos > 0 ? 0.1 + Math.sqrt(d.gastos / maximo) * 0.75 : 0;
          const escuro = forca > 0.6;
          const on = aberto === d.dia;
          return (
            <button key={d.dia} type="button" disabled={!d.txs.length} onClick={() => setAberto(on ? null : d.dia)}
              aria-pressed={on}
              aria-label={`Dia ${d.dia}, ${DIAS[(vazios + d.dia - 1) % 7]}: ${d.gastos ? `${fmt(d.gastos)} em gastos` : 'sem gastos'}${d.receitas ? `, ${fmt(d.receitas)} em receitas` : ''}`}
              className={`relative aspect-square sm:aspect-auto sm:h-[58px] rounded-xl flex flex-col items-center justify-center min-w-0 transition-transform enabled:hover:scale-[1.04] enabled:active:scale-95 ${
                on ? 'ring-2 ring-primary ring-offset-2 ring-offset-[hsl(var(--bg-card))]' : iso === hoje ? 'ring-1 ring-foreground/40' : ''}`}
              style={{ background: forca ? `color-mix(in srgb, ${VERMELHO} ${Math.round(forca * 100)}%, hsl(var(--bg-card)))` : 'hsl(var(--bg-muted) / .45)' }}>
              <span className={`text-[13px] font-semibold tabular leading-none ${escuro ? 'text-white' : iso > hoje ? 'text-muted-foreground/60' : 'text-foreground'}`}>{d.dia}</span>
              {d.gastos > 0 && (
                <span className={`hidden sm:block text-[10px] tabular mt-1 leading-none truncate max-w-full px-1 ${escuro ? 'text-white/90' : 'text-muted-foreground'}`}>{curto(d.gastos)}</span>
              )}
              {d.receitas > 0 && <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full" style={{ background: escuro ? '#fff' : VERDE }} aria-hidden />}
            </button>
          );
        })}
      </div>

      {sel ? (
        <div key={sel.dia} className="painel-detalhe mt-4">
          <div className="rounded-2xl bg-muted/40 px-4 py-3">
            <div className="flex items-baseline justify-between gap-3 mb-1">
              <p className="text-sm font-semibold text-foreground first-letter:uppercase">{DIAS[(vazios + sel.dia - 1) % 7]}, dia {sel.dia}</p>
              <p className="text-sm font-semibold tabular text-foreground">{fmt(sel.gastos)}</p>
            </div>
            <ul className="divide-y divide-border/50">
              {sel.txs.slice(0, 8).map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2">
                  <span className="text-sm text-foreground truncate flex-1">{semMarca(t.observacao) || nomeCategoria(t.categoria || '')}</span>
                  <span className={`text-sm tabular whitespace-nowrap ${t.tipo === 'Gasto' ? 'text-foreground' : 'text-green-700 dark:text-green-400'}`}>{t.tipo === 'Gasto' ? '' : '+'}{fmt(t.valor)}</span>
                </li>
              ))}
            </ul>
            {sel.txs.length > 8 && <p className="text-xs text-muted-foreground pt-1">E mais {sel.txs.length - 8}.</p>}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground mt-4">
          {pior
            ? <>Dia {pior.dia} foi o mais caro, com <span className="font-semibold text-foreground tabular">{fmt(pior.gastos)}</span>. {semGasto > 0 && <>{semGasto} {semGasto === 1 ? 'dia ficou' : 'dias ficaram'} sem gasto nenhum.</>}</>
            : 'Nenhum gasto neste mês ainda.'}
        </p>
      )}
    </CardBloco>
  );
}
