'use client';

import { useEffect, useRef, useState, type PointerEvent as PEvent } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  corteComFormato, corteDaFoto, limitarCorte, moverCorte, proporcaoDoCorte, puxarCanto,
  type CantoCorte, type Corte, type FotoMapa,
} from '@/lib/mapa-sonhos';

// Cortar a foto do quadro (migration 257). A foto aparece inteira; o
// retângulo de corte se arrasta pelo meio e se puxa pelos cantos. Os formatos
// prontos travam a proporção (Livre destrava). O corte salvo é só uma
// fração da foto: o arquivo não muda, dá para desfazer quando quiser.

const FORMATOS: Array<{ id: string; nome: string; t: (l: number, a: number) => number | null }> = [
  { id: 'livre', nome: 'Livre', t: () => null },
  { id: 'original', nome: 'Original', t: (l, a) => l / a },
  { id: '1:1', nome: 'Quadrado', t: () => 1 },
  { id: '4:5', nome: '4:5', t: () => 4 / 5 },
  { id: '3:4', nome: '3:4', t: () => 3 / 4 },
  { id: '16:9', nome: '16:9', t: () => 16 / 9 },
  { id: '9:16', nome: '9:16', t: () => 9 / 16 },
];
const CANTOS: CantoCorte[] = ['nw', 'ne', 'sw', 'se'];

export default function CortarFotoMapa({ foto, onClose, onSalvar }: {
  foto: FotoMapa;
  onClose: () => void;
  onSalvar: (c: Corte | null) => void;
}) {
  const L = Math.max(1, foto.largura), A = Math.max(1, foto.altura);
  const [corte, setCorte] = useState<Corte>(() => corteDaFoto(foto));
  const [formato, setFormato] = useState('livre');
  const area = useRef<HTMLDivElement>(null);
  const gesto = useRef<{ tipo: 'mover' | CantoCorte; p0: { x: number; y: number }; c0: Corte; id: number } | null>(null);
  const trava = FORMATOS.find((f) => f.id === formato)!.t(L, A);

  useEffect(() => {
    document.body.dataset.rodapeAberto = '1';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => { delete document.body.dataset.rodapeAberto; window.removeEventListener('keydown', esc); };
  }, [onClose]);

  const fracao = (e: { clientX: number; clientY: number }) => {
    const r = area.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  function tocar(e: PEvent<HTMLDivElement>) {
    if (gesto.current || !area.current) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-canto],[data-corte]');
    if (!el) return;
    e.preventDefault();
    area.current.setPointerCapture(e.pointerId);
    gesto.current = { tipo: (el.dataset.canto as CantoCorte) || 'mover', p0: fracao(e), c0: corte, id: e.pointerId };
  }
  function mover(e: PEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const p = fracao(e);
    setCorte(g.tipo === 'mover' ? moverCorte(g.c0, p.x - g.p0.x, p.y - g.p0.y) : puxarCanto(g.c0, g.tipo, p, trava, L, A));
  }
  function soltar(e: PEvent<HTMLDivElement>) { if (gesto.current?.id === e.pointerId) gesto.current = null; }

  function escolherFormato(id: string) {
    setFormato(id);
    const t = FORMATOS.find((f) => f.id === id)!.t(L, A);
    if (t) setCorte((c) => corteComFormato(c, t, L, A));
  }

  function aplicar() {
    const c = limitarCorte(corte);
    onSalvar(c.w >= 0.999 && c.h >= 0.999 ? null : c);
  }

  const src = foto.url || foto.url_mini;
  const pct = (v: number) => `${v * 100}%`;
  const ratio = proporcaoDoCorte(L, A, corte);

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="cortar-titulo" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[96dvh] w-full flex-col overflow-y-auto rounded-t-3xl border border-border bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="cortar-titulo" className="text-base font-bold text-foreground">Cortar foto</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground">
            <X size={18} />
          </button>
        </div>

        <div className="mt-3 grid place-items-center overflow-hidden rounded-2xl bg-black/80 p-4">
          {/* overflow aqui (não na foto): a sombra escurece fora do corte e os cantos não somem na borda */}
          <div ref={area} className="relative touch-none select-none" style={{ aspectRatio: `${L} / ${A}`, width: `min(100%, calc(55dvh * ${L / A}))` }}
            onPointerDown={tocar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
            {src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill" />
            )}
            <div data-corte className="absolute cursor-move" role="presentation"
              style={{ left: pct(corte.x), top: pct(corte.y), width: pct(corte.w), height: pct(corte.h), boxShadow: '0 0 0 9999px rgba(0,0,0,0.58)', outline: '2px solid #fff' }}>
              {/* terços, para ajudar a enquadrar */}
              <span aria-hidden className="pointer-events-none absolute inset-0"
                style={{ backgroundImage: 'linear-gradient(to right, transparent 33.1%, rgba(255,255,255,.45) 33.3%, transparent 33.6%, transparent 66.4%, rgba(255,255,255,.45) 66.6%, transparent 66.9%), linear-gradient(to bottom, transparent 33.1%, rgba(255,255,255,.45) 33.3%, transparent 33.6%, transparent 66.4%, rgba(255,255,255,.45) 66.6%, transparent 66.9%)' }} />
              {CANTOS.map((c) => (
                <span key={c} data-canto={c} aria-hidden
                  className={`absolute grid h-11 w-11 place-items-center ${c[0] === 'n' ? '-top-[22px]' : '-bottom-[22px]'} ${c[1] === 'w' ? '-left-[22px]' : '-right-[22px]'} ${c === 'nw' || c === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`}>
                  <span className="h-4 w-4 rounded-full border-2 border-white bg-primary shadow" />
                </span>
              ))}
            </div>
          </div>
        </div>

        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-foreground">Formato</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {FORMATOS.map((f) => {
              const on = formato === f.id;
              return (
                <button key={f.id} type="button" aria-pressed={on} onClick={() => escolherFormato(f.id)}
                  className={`inline-flex min-h-[40px] items-center rounded-xl border px-3 text-sm font-medium transition-colors ${
                    on ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                  {f.nome}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Arraste o retângulo para mudar o que aparece e puxe os cantos para o tamanho. {Math.abs(ratio - 1) < 0.03 ? 'Fica quadrada' : ratio > 1 ? 'Fica deitada' : 'Fica em pé'} no quadro.
          </p>
        </fieldset>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <button type="button" onClick={() => { setFormato('original'); setCorte({ x: 0, y: 0, w: 1, h: 1 }); }}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground sm:mr-auto">
            Foto inteira
          </button>
          <button type="button" onClick={onClose} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted">
            Cancelar
          </button>
          <button type="button" onClick={aplicar} className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:opacity-90">
            Aplicar corte
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
