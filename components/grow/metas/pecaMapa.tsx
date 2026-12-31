'use client';

// O desenho de uma foto e de uma frase do quadro, sem nada de edição.
// Fica à parte para o card do dashboard (QuadroMapaVer) não carregar o editor inteiro.
import { memo, useState, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import { POLAROID, corteDaFoto, proporcaoDoCorte, type FotoMapa, type TextoQuadro } from '@/lib/mapa-sonhos';

export const FITA_RECORTE = 'polygon(0 10%, 5% 0, 30% 6%, 60% 0, 95% 5%, 100% 0, 97% 50%, 100% 100%, 70% 94%, 35% 100%, 4% 95%, 0 100%, 3% 50%)';
export const SOMBRA = '0 1px 2px rgba(0,0,0,0.18), 0 8px 22px -6px rgba(0,0,0,0.35)';
export const ESCURA = '#1f2937';

export function nomeDa(f: FotoMapa) {
  const m = f.meta;
  return [f.frase, m && `${m.titulo}: ${m.concluida ? 'conquistada' : `${m.pct}%`}`].filter(Boolean).join('. ') || 'Foto do mapa dos sonhos';
}

export const clara = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
};

export function estiloDoFundo(t: TextoQuadro): CSSProperties {
  if (t.fundo === 'papel') return { background: '#fffdf6', padding: '0.12em 0.42em', borderRadius: 2, boxShadow: SOMBRA };
  if (t.fundo === 'escuro') return { background: 'rgba(17,24,39,0.9)', padding: '0.12em 0.42em', borderRadius: 2, boxShadow: SOMBRA };
  return { textShadow: clara(t.cor) ? '0 1px 3px rgba(0,0,0,0.5)' : '0 1px 0 rgba(255,255,255,0.4)' };
}

// ── Uma foto do quadro, com a moldura e o corte ─────────────────────────────
export const Peca = memo(function Peca({ foto, grande }: { foto: FotoMapa; grande: boolean }) {
  const [carregou, setCarregou] = useState(false);
  const c = corteDaFoto(foto);
  const p = proporcaoDoCorte(foto.largura, foto.altura, c);
  const moldura = foto.moldura || 'simples';
  const meta = foto.meta;
  const conquistada = !!meta?.concluida;
  const src = (grande && foto.url) || foto.url_mini || foto.url;

  const barra = meta && !conquistada && (
    <span className="flex items-center gap-[0.5em]">
      <span className="h-[0.4em] min-h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
        <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(3, meta.pct)}%` }} />
      </span>
      <span className="font-bold tabular-nums text-white">{meta.pct}%</span>
    </span>
  );

  const imagem = (
    <div className="relative overflow-hidden"
      style={{
        aspectRatio: String(p),
        background: foto.cor || 'hsl(var(--bg-muted))',
        borderRadius: moldura === 'simples' ? 'max(6px, 4.5cqw)' : moldura === 'fita' ? 3 : 1,
        boxShadow: moldura === 'polaroid' ? undefined : SOMBRA,
      }}>
      {src && (
        // O pedaço cortado ocupa a moldura inteira: a foto fica maior que ela e desloca.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} decoding="async" loading="lazy" onLoad={() => setCarregou(true)}
          className={`pointer-events-none absolute max-w-none select-none transition-opacity duration-500 motion-reduce:transition-none ${carregou ? 'opacity-100' : 'opacity-0'}`}
          style={{ width: `${100 / c.w}%`, height: `${100 / c.h}%`, left: `${(-c.x / c.w) * 100}%`, top: `${(-c.y / c.h) * 100}%` }} />
      )}
      {conquistada && (
        <span className="absolute left-[5%] top-[5%] inline-flex items-center gap-[0.3em] rounded-full bg-primary px-[0.6em] py-[0.35em] font-bold text-white shadow-md"
          style={{ fontSize: 'clamp(8px, 5cqw, 12px)' }}>
          <Check className="h-[1.1em] w-[1.1em]" strokeWidth={3} aria-hidden />
          <span className="@max-[150px]:hidden">Conquistado</span>
        </span>
      )}
      {moldura !== 'polaroid' && (foto.frase || barra) && (
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-[0.45em] bg-gradient-to-t from-black/70 via-black/35 to-transparent px-[7%] pb-[6%] pt-[18%] text-left"
          style={{ fontSize: 'clamp(9px, 6cqw, 15px)' }}>
          {foto.frase && <span className="line-clamp-2 font-semibold leading-snug text-white drop-shadow-sm">{foto.frase}</span>}
          {barra && <span style={{ fontSize: '0.8em' }}>{barra}</span>}
        </span>
      )}
      {moldura === 'polaroid' && barra && (
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-[6%] pb-[5%] pt-[14%]" style={{ fontSize: 'clamp(8px, 4.8cqw, 12px)' }}>
          {barra}
        </span>
      )}
    </div>
  );

  if (moldura === 'polaroid') {
    return (
      <div className="rounded-[2px]" style={{ background: '#fbfaf6', padding: `${POLAROID.lado * 100}% ${POLAROID.lado * 100}% 0`, boxShadow: SOMBRA }}>
        {imagem}
        <div className="flex items-center justify-center overflow-hidden px-[3%] text-center"
          style={{ aspectRatio: String((1 - 2 * POLAROID.lado) / POLAROID.base) }}>
          {foto.frase && (
            <span className="line-clamp-2 font-semibold italic leading-tight text-[#3b3a36]" style={{ fontSize: 'clamp(7px, 6.4cqw, 22px)' }}>{foto.frase}</span>
          )}
        </div>
      </div>
    );
  }
  return (
    <>
      {imagem}
      {moldura === 'fita' && (
        <span aria-hidden className="pointer-events-none absolute left-1/2 top-0 w-[38%] -translate-x-1/2 -translate-y-1/2 -rotate-3"
          style={{ aspectRatio: '4 / 1', background: 'rgba(236, 226, 196, 0.86)', boxShadow: '0 1px 2px rgba(0,0,0,0.18)', clipPath: FITA_RECORTE }} />
      )}
    </>
  );
});
