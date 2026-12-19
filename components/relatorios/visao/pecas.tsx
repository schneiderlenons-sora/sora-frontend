'use client';

/** Uma barra repartida e a legenda com os valores. Card estreito: uma linha por
 *  parte, nome à esquerda e valor à direita. Largo: lado a lado. */
export function BarraRepartida({ partes, fmt, altura = 12 }: {
  partes: { nome: string; valor: number; cor: string; dica?: string }[]; fmt: (v: number) => string; altura?: number;
}) {
  const vivas = partes.filter((p) => p.valor > 0);
  const total = vivas.reduce((s, p) => s + p.valor, 0);
  return (
    <div>
      <div className="flex gap-[3px] w-full" style={{ height: altura }} aria-hidden>
        {vivas.map((p) => (
          <span key={p.nome} className="h-full rounded-full min-w-[6px] transition-[width] duration-700 ease-out"
                style={{ width: `${(p.valor / total) * 100}%`, background: p.cor }} />
        ))}
        {!vivas.length && <span className="h-full w-full rounded-full bg-muted" />}
      </div>
      <dl className="grid grid-cols-1 @md:grid-cols-3 gap-x-5 gap-y-2.5 mt-4">
        {partes.map((p) => (
          <div key={p.nome} className="min-w-0 flex items-baseline justify-between gap-3 @md:block">
            <dt className="flex items-center gap-2 text-sm @md:text-xs text-muted-foreground min-w-0">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: p.cor }} aria-hidden />
              <span className="truncate">{p.nome}</span>
            </dt>
            <dd className="text-[15px] font-semibold tabular text-foreground mt-0.5 whitespace-nowrap">
              {fmt(p.valor)}
              {total > 0 && <span className="inline-block min-w-[34px] @md:min-w-0 text-right text-xs font-normal text-muted-foreground ml-1.5">{Math.round((p.valor / total) * 100)}%</span>}
            </dd>
            {p.dica && <dd className="hidden @md:block text-xs text-muted-foreground mt-0.5">{p.dica}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Título de seção dentro de card. */
export const Sub = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[13px] font-medium text-muted-foreground mb-3">{children}</p>
);
