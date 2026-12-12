'use client';

// Uma linha (bloco) da página do Drive. Memoizada: digitar numa linha não
// redesenha as outras. Ver components/dados/EditorPagina.tsx.

import { memo, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import type { Bloco, TipoBloco } from '@/lib/paginas';

export type AcoesLinha = {
  ref: (id: string, el: HTMLElement | null) => void;
  foco: (id: string) => void;
  digitou: (id: string, x: string) => void;
  marcou: (id: string) => void;
  colou: (id: string, ini: number, fim: number, t: string) => void;
  voltou: (id: string) => boolean;
  vizinho: (id: string, passo: -1 | 1) => boolean;
  apagou: (id: string) => void;
};

const DICA: Record<TipoBloco, string> = { p: 'Escreva aqui', h1: 'Título', h2: 'Subtítulo', todo: 'Item', li: 'Item', ol: 'Item', quote: 'Destaque', hr: '' };
const ESTILO: Record<TipoBloco, string> = {
  p: 'text-base leading-7', h1: 'text-2xl leading-9 font-bold tracking-tight', h2: 'text-lg leading-7 font-bold',
  todo: 'text-base leading-7', li: 'text-base leading-7', ol: 'text-base leading-7', quote: 'text-base leading-7', hr: '',
};

const LinhaPagina = memo(function LinhaPagina({ b, numero, so, a, ativo }: {
  b: Bloco; numero?: number; /** É a única linha da página. */ so: boolean; a: AcoesLinha; ativo: boolean;
}) {
  const registrar = useCallback((el: HTMLElement | null) => a.ref(b.id, el), [a, b.id]);

  if (b.t === 'hr') {
    return (
      <div ref={registrar} tabIndex={0} role="separator" aria-label="Divisória"
           onFocus={() => a.foco(b.id)} onClick={(e) => e.currentTarget.focus()}
           onKeyDown={(e) => {
             if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); a.apagou(b.id); }
             else if (e.key === 'ArrowUp' && a.vizinho(b.id, -1)) e.preventDefault();
             else if (e.key === 'ArrowDown' && a.vizinho(b.id, 1)) e.preventDefault();
           }}
           className={`py-4 rounded-lg outline-none ${ativo ? 'bg-primary/10' : ''}`}>
        <div className="h-px bg-border" />
      </div>
    );
  }

  const topo = b.t === 'h1' ? 'pt-5' : b.t === 'h2' ? 'pt-3' : 'py-0.5';
  return (
    <div className={`flex items-start ${b.t === 'quote' ? 'my-1.5 rounded-lg bg-primary/[0.08] px-3.5 py-2' : topo}`}>
      {b.t === 'todo' && (
        <button type="button" role="checkbox" aria-checked={!!b.f} aria-label={b.x ? `Marcar ${b.x}` : 'Marcar item'}
                onClick={() => a.marcou(b.id)} className="-ml-2.5 -my-2 w-11 h-11 flex-shrink-0 grid place-items-center">
          <span className={`w-5 h-5 rounded-md grid place-items-center transition-colors ${b.f ? 'bg-emerald-500' : 'border-2 border-muted-foreground/50'}`}>
            {b.f && <Check size={13} className="text-white" strokeWidth={3} aria-hidden />}
          </span>
        </button>
      )}
      {b.t === 'li' && <span className="w-6 flex-shrink-0 text-center leading-7 text-muted-foreground" aria-hidden>•</span>}
      {b.t === 'ol' && <span className="min-w-6 pr-1.5 flex-shrink-0 leading-7 text-muted-foreground tabular-nums" aria-hidden>{numero}.</span>}
      <CampoQueCresce
        refDe={registrar} value={b.x} maxLength={10000}
        placeholder={b.t === 'p' && !so ? '' : DICA[b.t]} aria-label={b.t === 'p' ? 'Texto' : DICA[b.t]}
        onFocus={() => a.foco(b.id)}
        onChange={(e) => a.digitou(b.id, e.target.value)}
        onPaste={(e) => {
          const t = e.clipboardData.getData('text/plain');
          if (!t.trim().includes('\n')) return; // uma linha só: o navegador cola, e o desfazer dele funciona
          e.preventDefault();
          a.colou(b.id, e.currentTarget.selectionStart, e.currentTarget.selectionEnd, t);
        }}
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if (el.selectionStart !== el.selectionEnd || e.nativeEvent.isComposing) return;
          if (e.key === 'Backspace' && el.selectionStart === 0 && a.voltou(b.id)) e.preventDefault();
          else if (e.key === 'ArrowUp' && el.selectionStart === 0 && a.vizinho(b.id, -1)) e.preventDefault();
          else if (e.key === 'ArrowDown' && el.selectionEnd === el.value.length && a.vizinho(b.id, 1)) e.preventDefault();
        }}
        className={`${ESTILO[b.t]} ${b.t === 'todo' && b.f ? 'line-through !text-muted-foreground' : ''}`}
      />
    </div>
  );
});
export default LinhaPagina;

/** Campo de texto sem borda que cresce com o conteúdo. */
export function CampoQueCresce({ refDe, className = '', ...p }: React.ComponentProps<'textarea'> & { refDe?: (el: HTMLTextAreaElement | null) => void }) {
  const el = useRef<HTMLTextAreaElement | null>(null);
  const ajustar = useCallback(() => {
    const t = el.current;
    if (!t) return;
    t.style.height = '0px';
    t.style.height = `${t.scrollHeight}px`;
  }, []);
  useLayoutEffect(ajustar, [ajustar, p.value, className]);
  // Girou o celular ou mudou a janela: as quebras de linha são outras.
  useEffect(() => {
    const t = el.current;
    if (!t) return;
    let largura = t.clientWidth;
    const ro = new ResizeObserver(() => { if (t.clientWidth !== largura) { largura = t.clientWidth; ajustar(); } });
    ro.observe(t);
    return () => ro.disconnect();
  }, [ajustar]);
  const ligar = useCallback((t: HTMLTextAreaElement | null) => { el.current = t; refDe?.(t); }, [refDe]);
  return <textarea ref={ligar} rows={1} {...p} className={`block flex-1 min-w-0 w-full resize-none overflow-hidden bg-transparent outline-none text-foreground placeholder:text-muted-foreground/60 ${className}`} />;
}
