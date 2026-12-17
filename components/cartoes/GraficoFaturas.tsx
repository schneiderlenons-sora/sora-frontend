'use client';
// =============================================================================
// Gráfico "Faturas": seis faturas, com o valor de cada uma à vista e, embaixo,
// de que cartões vem a barra tocada. Os números são os dos cards
// (lib/grafico-faturas.ts) — nada é somado aqui.
// =============================================================================
import { useState, type ReactNode } from 'react';
import { BarChart3, RotateCw } from 'lucide-react';
import { useDinheiro } from '@/lib/moeda-base';
import { useFmt, useValores } from '@/lib/valores-ocultos';
import { mesPorExtenso, type Barra } from '@/lib/grafico-faturas';

export default function GraficoFaturas({ barras, navegacao, erro, onTentarDeNovo }: {
  barras: Barra[]; navegacao: ReactNode; erro: boolean; onTentarDeNovo: () => void;
}) {
  const fmt = useFmt(useDinheiro());
  const { ocultos } = useValores();
  const [tocada, setTocada] = useState<number | null>(null);

  const pronto = barras.every((b) => b.total !== null);
  const maior = Math.max(0.01, ...barras.map((b) => b.total ?? 0));
  // A que a pessoa tocou, enquanto ela está na tela; senão, a fatura exibida.
  const foco = barras.find((b) => b.passo === tocada) ?? barras.find((b) => b.exibida) ?? null;
  const misturada = !!foco && new Set(foco.itens.map((i) => i.competencia)).size > 1;

  return (
    <section className="card rounded-3xl p-5 sm:p-6 animate-fade-in" style={{ animationDelay: '180ms' }} aria-labelledby="gf-titulo">
      <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
            <BarChart3 size={16} className="text-foreground" aria-hidden="true" />
          </div>
          <h2 id="gf-titulo" className="text-base font-bold text-foreground">Faturas</h2>
        </div>
        {navegacao}
      </div>

      {!pronto && erro ? (
        <div className="py-8 text-center">
          <p className="text-sm text-muted-foreground">Não consegui carregar as faturas anteriores agora.</p>
          <button type="button" onClick={onTentarDeNovo}
            className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-primary min-h-[44px] px-3">
            <RotateCw size={14} aria-hidden="true" /> Tentar de novo
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-stretch gap-2 sm:gap-3 h-[200px]" role="group" aria-label="Valor de cada fatura" aria-busy={!pronto}>
            {barras.map((b) => {
              const ativa = b.passo === foco?.passo;
              const total = b.total ?? 0;
              // Por barra: ao trocar de fatura só a que falta fica carregando.
              const pronta = b.total !== null;
              return (
                <button key={b.passo} type="button" onClick={() => setTocada(b.passo)} disabled={!pronta}
                  aria-pressed={ativa}
                  aria-label={pronta ? `Faturas de ${b.titulo}: ${fmt(total)}` : `Faturas de ${b.titulo}, carregando`}
                  className="group flex-1 min-w-0 flex flex-col items-stretch justify-end gap-1.5 rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
                  {pronta && (
                    <span className={`text-center text-[10px] sm:text-xs tabular whitespace-nowrap ${ativa ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'}`}>
                      {/* No celular cabem 46 px por barra: sem símbolo nem centavos. */}
                      <span className="sm:hidden">{ocultos ? '•••' : Math.round(total).toLocaleString('pt-BR')}</span>
                      <span className="hidden sm:inline">{fmt(total)}</span>
                    </span>
                  )}
                  <span
                    className={`block w-full rounded-t-lg transition-[height,background-color] duration-300 motion-reduce:transition-none ${
                      !pronta ? 'bg-muted animate-pulse motion-reduce:animate-none' : ativa ? 'bg-primary' : 'bg-primary/35 group-hover:bg-primary/55'}`}
                    style={{ height: pronta ? Math.max(Math.round((total / maior) * 150), total > 0 ? 6 : 2) : 60 }}
                  />
                  <span className={`text-center text-[11px] whitespace-nowrap ${ativa ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'}`}>
                    {b.rotulo}
                  </span>
                </button>
              );
            })}
          </div>

          {foco && foco.total !== null && (
            <div className="mt-4 rounded-2xl border border-border bg-muted/20 px-4 py-3" aria-live="polite">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-semibold text-foreground">
                  {foco.passo === 0 ? 'Fatura atual' : misturada ? 'Faturas' : `Faturas de ${foco.titulo}`}
                  {(foco.passo === 0 || misturada) && <span className="font-normal text-xs text-muted-foreground"> ({foco.titulo})</span>}
                </p>
                <p className="text-sm font-bold text-foreground tabular whitespace-nowrap">{fmt(foco.total)}</p>
              </div>
              {foco.itens.length > 1 && (
                <ul className="mt-2 space-y-1.5">
                  {foco.itens.map((i) => (
                    <li key={i.id} className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                      <span className="min-w-0 truncate">{i.nome}{misturada && ` (${mesPorExtenso(i.competencia)})`}</span>
                      <span className="tabular whitespace-nowrap text-foreground">{i.valor === null ? 'sem câmbio hoje' : fmt(i.valor)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {foco.itens.some((i) => i.fechadaPeloBanco) && (
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Nos cartões conectados, este é o valor com que o banco fechou a fatura. O que você pagou antes do fechamento já vem descontado.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
