'use client';

// Folha que sobe no celular e vira janela no computador: foco preso nela, Esc
// fecha, a página de trás não rola.

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function Folha({ titulo, ocupado, onFechar, rodape, children }: {
  titulo: string; ocupado?: boolean; onFechar: () => void; rodape?: ReactNode; children: ReactNode;
}) {
  const id = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const fechar = useRef(() => {});
  useEffect(() => { fechar.current = () => { if (!ocupado) onFechar(); }; });

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null, rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    caixa.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      // Com a confirmação aberta por cima, as teclas são dela.
      if (!caixa.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      if (e.key === 'Escape') { e.stopPropagation(); fechar.current(); return; }
      if (e.key !== 'Tab') return;
      const l = [...caixa.current!.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]')].filter((x) => !x.hasAttribute('disabled') && x.offsetParent);
      const [p, u] = [l[0], l[l.length - 1]];
      if (e.shiftKey && (document.activeElement === p || document.activeElement === caixa.current)) { e.preventDefault(); u?.focus(); }
      else if (!e.shiftKey && document.activeElement === u) { e.preventDefault(); p?.focus(); }
    };
    window.addEventListener('keydown', tecla, true);
    return () => { window.removeEventListener('keydown', tecla, true); document.body.style.overflow = rolagem; antes?.focus?.(); };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in sm:p-4" onClick={() => fechar.current()}>
      <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} onClick={(e) => e.stopPropagation()}
           className="w-full sm:max-w-lg bg-card rounded-t-3xl sm:rounded-3xl border border-border/60 shadow-2xl max-h-[92dvh] flex flex-col outline-none">
        <div className="flex items-center gap-2 pl-5 pr-2 pt-3 pb-1 flex-shrink-0">
          <h2 id={id} className="flex-1 min-w-0 text-base font-bold text-foreground truncate">{titulo}</h2>
          <button type="button" onClick={() => fechar.current()} aria-label="Fechar" className="w-11 h-11 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted"><X size={18} aria-hidden /></button>
        </div>
        <div className="px-5 pb-5 overflow-y-auto overscroll-contain min-h-0">{children}</div>
        {rodape && <div className="px-5 pt-3 flex gap-2 flex-shrink-0" style={{ borderTop: '1px solid hsl(var(--border) / 0.6)', paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>{rodape}</div>}
      </div>
    </div>,
    document.body,
  );
}
