'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { alvoPara, montarLinhas, proporcao, raioPara, type FotoMapa } from '@/lib/mapa-sonhos';

// Mosaico em linhas justificadas (lib/mapa-sonhos.ts): as fotos se encaixam
// pelo formato de cada uma e as bordas da direita e da esquerda alinham.
const GAP = 8;

function Quadro({ foto, w, h, onAbrir }: { foto: FotoMapa; w: number; h: number; onAbrir: () => void }) {
  const [carregou, setCarregou] = useState(false);
  const raio = raioPara(w, h);
  const meta = foto.meta;
  const conquistada = !!meta?.concluida;
  const temRodape = !!foto.frase || (!!meta && !conquistada);
  const nome = [foto.frase, meta && `${meta.titulo}: ${conquistada ? 'conquistada' : `${meta.pct}%`}`].filter(Boolean).join('. ') || 'Foto do mapa dos sonhos';
  return (
    <button type="button" onClick={onAbrir} aria-label={`${nome}. Editar`}
      className="group relative shrink-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      style={{ width: w, height: h, borderRadius: raio, background: foto.cor || 'hsl(var(--bg-muted))' }}>
      {foto.url_mini && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto.url_mini} alt="" loading="lazy" decoding="async" draggable={false} onLoad={() => setCarregou(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${carregou ? 'opacity-100' : 'opacity-0'}`} />
      )}
      {conquistada && (w < 150 ? (
        <span className="absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-white shadow-md">
          <Check size={13} strokeWidth={3} aria-hidden />
        </span>
      ) : (
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-1 text-[11px] font-bold text-white shadow-md">
          <Check size={12} strokeWidth={3} aria-hidden /> Conquistado
        </span>
      ))}
      {temRodape && (
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-gradient-to-t from-black/70 via-black/35 to-transparent px-3 pb-2.5 pt-8 text-left">
          {foto.frase && <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-white drop-shadow-sm">{foto.frase}</span>}
          {meta && !conquistada && (
            <span className="flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/30">
                <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(3, meta.pct)}%` }} />
              </span>
              <span className="text-[11px] font-bold tabular-nums text-white">{meta.pct}%</span>
            </span>
          )}
        </span>
      )}
    </button>
  );
}

export default function MosaicoMapa({ fotos, onAbrir, escala = 1 }: { fotos: FotoMapa[]; onAbrir: (f: FotoMapa) => void; escala?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setLargura(Math.floor(el.getBoundingClientRect().width));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const linhas = useMemo(
    () => // Menor só no computador: no celular a foto já é pequena.
    montarLinhas(fotos.map((f) => proporcao(f.largura, f.altura)), largura, Math.round(alvoPara(largura) * (largura >= 640 ? escala : 1)), GAP),
    [fotos, largura, escala],
  );

  return (
    <div ref={ref} className="w-full space-y-2" style={{ minHeight: largura ? undefined : 160 }}>
      {linhas.map((l) => (
        <div key={fotos[l.inicio].id} className="flex" style={{ gap: GAP }}>
          {l.larguras.map((w, i) => {
            const f = fotos[l.inicio + i];
            return <Quadro key={f.id} foto={f} w={w} h={l.altura} onAbrir={() => onAbrir(f)} />;
          })}
        </div>
      ))}
    </div>
  );
}
