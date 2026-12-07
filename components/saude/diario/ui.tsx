'use client';

// Peças comuns do Ciclo, dos Sintomas e dos Cuidados.

import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2, Minus, Plus, X } from 'lucide-react';

const semInscricao = () => () => {};
const useMontado = () => useSyncExternalStore(semInscricao, () => true, () => false);

/** Folha: sobe de baixo no celular, centralizada no computador. Portal sempre. */
export function Folha({ titulo, sub, ocupado, onClose, rodape, children }: {
  titulo: string; sub?: string; ocupado?: boolean; onClose: () => void; rodape?: React.ReactNode; children: React.ReactNode;
}) {
  const montado = useMontado(), id = useId();
  const fechar = useRef(() => {});
  useEffect(() => { fechar.current = () => { if (!ocupado) onClose(); }; });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="alertdialog"]')) fechar.current(); };
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', tecla);
    return () => { document.body.style.overflow = antes; window.removeEventListener('keydown', tecla); };
  }, []);
  if (!montado) return null;
  return createPortal((
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4" onClick={() => !ocupado && onClose()}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div role="dialog" aria-modal="true" aria-labelledby={id} onClick={(e) => e.stopPropagation()}
           className="relative w-full sm:max-w-md max-h-[92dvh] flex flex-col bg-card border border-border rounded-t-3xl sm:rounded-3xl shadow-2xl animate-fade-in">
        <div className="flex items-start justify-between gap-3 pl-5 pr-3 pt-4 pb-3">
          <div className="min-w-0">
            <h2 id={id} className="text-lg font-bold text-foreground first-letter:uppercase leading-tight">{titulo}</h2>
            {sub && <p className="text-sm text-muted-foreground mt-0.5">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} disabled={ocupado} aria-label="Fechar" className="w-11 h-11 -mt-1.5 flex-shrink-0 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted"><X size={18} /></button>
        </div>
        <div className="px-5 pb-5 space-y-5 overflow-y-auto overscroll-contain">{children}</div>
        {rodape && <div className="px-5 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] border-t border-border">{rodape}</div>}
      </div>
    </div>
  ), document.body);
}

export function Botao({ children, carregando, suave, perigo, className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { carregando?: boolean; suave?: boolean; perigo?: boolean }) {
  const cor = perigo ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10' : suave ? 'bg-muted/60 text-foreground hover:bg-muted' : 'bg-primary text-white hover:opacity-90';
  return (
    <button type="button" {...p} disabled={p.disabled || carregando}
            className={`inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl text-sm font-bold transition disabled:opacity-50 ${cor} ${className}`}>
      {carregando && <Loader2 size={15} className="animate-spin" />}{children}
    </button>
  );
}

/** Grupo de opções. `varios` = marca várias; senão, tocar de novo desmarca. */
export function Opcoes({ rotulo, opcoes, valor, onChange, varios }: {
  rotulo: string; opcoes: (string | [string | number, string])[]; valor: (string | number)[]; onChange: (v: (string | number)[]) => void; varios?: boolean;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground mb-2">{rotulo}</legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => {
          const [v, t] = Array.isArray(o) ? o : [o, o];
          const sim = valor.includes(v);
          return (
            <button key={v} type="button" aria-pressed={sim}
                    onClick={() => onChange(sim ? valor.filter((x) => x !== v) : varios ? [...valor, v] : [v])}
                    className={`min-h-11 px-3.5 rounded-full border text-sm transition-colors ${sim ? 'border-primary bg-primary/15 text-foreground font-semibold' : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
              {t}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Passo({ rotulo, valor, min, max, sufixo, onChange }: { rotulo: string; valor: number; min: number; max: number; sufixo: string; onChange: (n: number) => void }) {
  const b = 'w-11 h-11 grid place-items-center rounded-full border border-border text-foreground hover:bg-muted/60 disabled:opacity-40';
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-semibold text-foreground">{rotulo}</span>
      <span className="flex items-center gap-1.5 flex-shrink-0">
        <button type="button" className={b} disabled={valor <= min} aria-label={`Diminuir: ${rotulo}`} onClick={() => onChange(valor - 1)}><Minus size={16} /></button>
        <span className="w-[68px] text-center text-sm tabular-nums text-foreground" aria-live="polite"><b className="text-lg">{valor}</b> {sufixo}</span>
        <button type="button" className={b} disabled={valor >= max} aria-label={`Aumentar: ${rotulo}`} onClick={() => onChange(valor + 1)}><Plus size={16} /></button>
      </span>
    </div>
  );
}

export function Chave({ rotulo, ajuda, ligado, onChange }: { rotulo: string; ajuda?: string; ligado: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} onClick={() => onChange(!ligado)} className="w-full min-h-11 flex items-center justify-between gap-4 text-left">
      <span><span className="block text-sm font-semibold text-foreground">{rotulo}</span>{ajuda && <span className="block text-[13px] text-muted-foreground mt-0.5">{ajuda}</span>}</span>
      <span className={`relative w-11 h-6 rounded-full flex-shrink-0 transition-colors ${ligado ? 'bg-primary' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${ligado ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}

export function Erro({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm text-left bg-red-500/10 text-red-700 dark:text-red-300">
      <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />{children}
    </p>
  );
}

export function Cartao({ titulo, acao, children, className = '' }: { titulo?: string; acao?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-border/60 bg-card p-5 sm:p-6 ${className}`}>
      {(titulo || acao) && <div className="flex items-center justify-between gap-3 mb-4 min-h-8">{titulo && <h2 className="text-base font-bold text-foreground">{titulo}</h2>}{acao}</div>}
      {children}
    </section>
  );
}

/** A API falhou e não há nada em memória pra mostrar. */
export function SemDados({ erro, onTentar }: { erro: unknown; onTentar: () => void }) {
  return (
    <Cartao className="text-center !py-12">
      <p className="text-sm text-muted-foreground mb-4">{(erro as Error)?.message || 'Não consegui carregar agora.'}</p>
      <Botao suave onClick={onTentar}>Tentar de novo</Botao>
    </Cartao>
  );
}

export const msgErro = (e: unknown) => (e as Error)?.message || 'Não consegui salvar. Tente de novo.';
