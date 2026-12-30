'use client';

// Peças comuns da aba Treinos (migration 254). ⚠️ Modal sempre por portal.
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, Minus, Plus } from 'lucide-react';

/** ⚠️ Verde da Sora (o mesmo `--primary` das outras abas). Nunca uma cor própria da aba. */
export const COR = 'hsl(var(--primary))';
export const COR_VIVA = '#3dd68c';

const semInscricao = () => () => {};
export const useMontado = () => useSyncExternalStore(semInscricao, () => true, () => false);

export function Bloco({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-border/50 backdrop-blur-xl ${className}`} style={{ background: 'hsl(var(--bg-card) / 0.6)' }}>
      {children}
    </div>
  );
}

/** Folha: sobe de baixo no celular, centralizada no computador. */
export function Folha({ titulo, subtitulo, onClose, children, rodape, ocupado, largo }: {
  titulo: string; subtitulo?: string; onClose: () => void; children: ReactNode; rodape?: ReactNode; ocupado?: boolean; largo?: boolean;
}) {
  const montado = useMontado();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !ocupado) onClose(); };
    document.addEventListener('keydown', onKey);
    const ov = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ov; };
  }, [onClose, ocupado]);
  if (!montado) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center sm:justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fade-in_200ms_ease-out]" onClick={() => { if (!ocupado) onClose(); }} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={titulo}
        className={`relative w-full ${largo ? 'sm:max-w-2xl' : 'sm:max-w-lg'} max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-border/60 shadow-2xl animate-[slide-up_280ms_ease-out]`}
        style={{ background: 'hsl(var(--bg-card))' }}>
        <div className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-border" aria-hidden />
        <div className="flex items-start justify-between gap-3 px-5 pt-3 sm:pt-4 pb-3 border-b border-border/50 flex-shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-foreground truncate">{titulo}</h2>
            {subtitulo && <p className="text-xs text-muted-foreground mt-0.5">{subtitulo}</p>}
          </div>
          <button onClick={onClose} disabled={ocupado} aria-label="Fechar"
            className="grid h-11 w-11 -mr-2 flex-shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground"><X size={18} /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>
        {rodape && (
          <div className="px-5 pt-3 border-t border-border/50 flex-shrink-0" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}>
            {rodape}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** − valor + : números pequenos (séries, descanso) sem teclado. */
export function Passo({ valor, onChange, min, max, passo = 1, rotulo, formatar }: {
  valor: number; onChange: (n: number) => void; min: number; max: number; passo?: number; rotulo: string; formatar?: (n: number) => string;
}) {
  const b = 'grid h-11 w-11 place-items-center rounded-xl text-foreground hover:bg-muted/70 disabled:opacity-30 transition active:scale-95';
  return (
    <div className="inline-flex items-center rounded-xl bg-muted/40 border border-border/60" role="group" aria-label={rotulo}>
      <button type="button" className={b} onClick={() => onChange(Math.max(min, valor - passo))} disabled={valor <= min} aria-label={`Menos ${rotulo}`}><Minus size={15} /></button>
      <span className="min-w-12 text-center text-sm font-bold tabular-nums text-foreground" aria-live="polite">{formatar ? formatar(valor) : valor}</span>
      <button type="button" className={b} onClick={() => onChange(Math.min(max, valor + passo))} disabled={valor >= max} aria-label={`Mais ${rotulo}`}><Plus size={15} /></button>
    </div>
  );
}

export const campo = 'w-full px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';
export const rotulo = 'text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5 block';

export function BotaoPrincipal({ children, onClick, disabled, className = '', type = 'button' }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string; type?: 'button' | 'submit';
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-lg shadow-primary/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 ${className}`}
      style={{ background: COR, minHeight: 48 }}>
      {children}
    </button>
  );
}
