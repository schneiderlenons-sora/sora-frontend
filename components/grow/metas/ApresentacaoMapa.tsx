'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import type { FotoMapa } from '@/lib/mapa-sonhos';

// Modo apresentação: tela cheia, uma foto por vez, zoom lento e troca suave.
// Abre com a palavra do ano (se houver). Quem pediu menos movimento no aparelho
// vê as fotos paradas, só com a troca.
const TEMPO_MS = 6500;

type Slide = { tipo: 'palavra' } | { tipo: 'foto'; foto: FotoMapa };

export default function ApresentacaoMapa({ fotos, palavra, ano, onClose }: {
  fotos: FotoMapa[]; palavra: string | null; ano: number; onClose: () => void;
}) {
  const slides: Slide[] = [...(palavra ? [{ tipo: 'palavra' } as const] : []), ...fotos.map((foto) => ({ tipo: 'foto' as const, foto }))];
  const total = slides.length;
  const [i, setI] = useState(0);
  const [tocando, setTocando] = useState(true);
  const raiz = useRef<HTMLDivElement>(null);

  const ir = useCallback((d: number) => setI((x) => (x + d + total) % total), [total]);

  useEffect(() => {
    document.body.dataset.rodapeAberto = '1';
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      delete document.body.dataset.rodapeAberto;
      document.body.style.overflow = antes;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  useEffect(() => {
    // Tela cheia de verdade onde o navegador deixa (no iPhone não: fica a sobreposição).
    raiz.current?.requestFullscreen?.().catch(() => {});
    raiz.current?.focus();
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') ir(1);
      else if (e.key === 'ArrowLeft') ir(-1);
      else if (e.key === ' ') { e.preventDefault(); setTocando((t) => !t); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [ir, onClose]);

  useEffect(() => {
    if (!tocando || total < 2) return;
    const t = setTimeout(() => ir(1), TEMPO_MS);
    return () => clearTimeout(t);
  }, [i, tocando, total, ir]);

  // Só abre depois de um toque: nunca roda no servidor, então o document existe.
  if (!total) return null;
  // Só a atual, a anterior e a próxima ficam montadas (o mapa pode ter centenas).
  const perto = (k: number) => k === i || k === (i + 1) % total || k === (i - 1 + total) % total;
  const atual = slides[i];

  return createPortal(
    <div ref={raiz} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Mapa dos sonhos em tela cheia"
      className="fixed inset-0 z-[80] select-none overflow-hidden bg-black text-white outline-none">
      <style>{`
        @keyframes mapa-zoom-a { from { transform: scale(1) } to { transform: scale(1.09) translate(-1%, -1%) } }
        @keyframes mapa-zoom-b { from { transform: scale(1.09) translate(1%, 0) } to { transform: scale(1) } }
        @media (prefers-reduced-motion: reduce) { .mapa-zoom { animation: none !important } }
      `}</style>

      {slides.map((s, k) => {
        if (!perto(k)) return null;
        const on = k === i;
        return (
          <div key={s.tipo === 'foto' ? s.foto.id : 'palavra'} aria-hidden={!on}
            className="absolute inset-0 transition-opacity duration-1000 ease-out" style={{ opacity: on ? 1 : 0 }}>
            {s.tipo === 'palavra' ? (
              <div className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center">
                {fotos[0]?.url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fotos[0].url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
                )}
                <p className="relative text-base font-semibold text-white/80 sm:text-lg">Minha palavra para {ano}</p>
                <p className="relative mt-2 break-words text-5xl font-extrabold tracking-tight sm:text-7xl lg:text-8xl">{palavra}</p>
              </div>
            ) : (
              <>
                {/* Fundo: a própria foto desfocada, para a foto em pé não ficar com faixas pretas. */}
                {s.foto.url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.foto.url_mini || s.foto.url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
                )}
                {s.foto.url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.foto.url} alt={s.foto.frase || 'Foto do mapa dos sonhos'}
                    className="mapa-zoom absolute inset-0 h-full w-full object-contain"
                    style={on ? { animation: `${k % 2 ? 'mapa-zoom-b' : 'mapa-zoom-a'} ${TEMPO_MS + 1200}ms ease-out both` } : undefined} />
                )}
                {(s.foto.frase || s.foto.meta) && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-24 sm:px-12">
                    <div className="mx-auto max-w-3xl">
                      {s.foto.frase && <p className="text-2xl font-bold leading-tight sm:text-4xl">{s.foto.frase}</p>}
                      {s.foto.meta && (
                        s.foto.meta.concluida ? (
                          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-bold">
                            <Check size={14} strokeWidth={3} aria-hidden /> Conquistado: {s.foto.meta.titulo}
                          </p>
                        ) : (
                          <div className="mt-3 max-w-md">
                            <p className="text-sm text-white/85">{s.foto.meta.titulo}</p>
                            <div className="mt-1.5 flex items-center gap-3">
                              <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/25">
                                <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(3, s.foto.meta.pct)}%` }} />
                              </span>
                              <span className="text-sm font-bold tabular-nums">{s.foto.meta.pct}%</span>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}

      {/* Toque na metade esquerda volta, na direita avança. */}
      {total > 1 && (
        <>
          <button type="button" aria-label="Foto anterior" onClick={() => ir(-1)} className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize focus:outline-none" />
          <button type="button" aria-label="Próxima foto" onClick={() => ir(1)} className="absolute inset-y-0 right-0 w-1/3 cursor-e-resize focus:outline-none" />
        </>
      )}

      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-black/50 to-transparent px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))]">
        <span className="text-sm font-semibold tabular-nums text-white/85" aria-live="polite">
          {atual.tipo === 'palavra' ? 'Mapa dos sonhos' : `${i + 1 - (palavra ? 1 : 0)} de ${fotos.length}`}
        </span>
        <div className="flex items-center gap-2">
          {total > 1 && (
            <>
              <button type="button" onClick={() => ir(-1)} aria-label="Foto anterior" className="hidden h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white/25 sm:grid"><ChevronLeft size={20} /></button>
              <button type="button" onClick={() => setTocando((t) => !t)} aria-label={tocando ? 'Pausar' : 'Continuar'} className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white/25">
                {tocando ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <button type="button" onClick={() => ir(1)} aria-label="Próxima foto" className="hidden h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white/25 sm:grid"><ChevronRight size={20} /></button>
            </>
          )}
          <button type="button" onClick={onClose} aria-label="Sair da apresentação" className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white/25"><X size={20} /></button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
