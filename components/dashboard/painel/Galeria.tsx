'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, X } from 'lucide-react';
import { disponivel, IDS, info, type GrupoCard, type IdCard, type Recursos } from '@/lib/painel-layout';
import Miniatura from './Miniatura';

const GRUPOS: { id: GrupoCard; nome: string; cor: string }[] = [
  { id: 'dinheiro', nome: 'Seu dinheiro', cor: 'hsl(var(--primary))' },
  { id: 'planejar', nome: 'Planejar', cor: '#2563eb' },
  { id: 'rotina', nome: 'Sua rotina', cor: '#7c3aed' },
];

/** Todos os cards que existem. Tocar põe no painel, tocar de novo tira. */
export default function Galeria({ noPainel, recursos, onAlternar, onFechar }: {
  noPainel: Set<IdCard>; recursos: Recursos; onAlternar: (id: IdCard) => void; onFechar: () => void;
}) {
  const fecharRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    fecharRef.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onFechar(); } };
    window.addEventListener('keydown', tecla, true);
    return () => { window.removeEventListener('keydown', tecla, true); anterior?.focus?.({ preventScroll: true }); };
  }, [onFechar]);

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end lg:items-center justify-center lg:p-8">
      <div className="absolute inset-0 bg-black/45 painel-veu" onClick={onFechar} aria-hidden />
      <div role="dialog" aria-modal="true" aria-labelledby="galeria-titulo"
        className="painel-folha relative w-full lg:max-w-4xl max-h-[86dvh] flex flex-col rounded-t-[28px] lg:rounded-[28px] border border-border/60 overflow-hidden"
        style={{ background: 'hsl(var(--bg-card))' }}>
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 pt-5 pb-4 flex-shrink-0">
          <div>
            <h2 id="galeria-titulo" className="text-lg font-bold tracking-tight text-foreground">Cards do painel</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Toque para colocar ou tirar.</p>
          </div>
          <button ref={fecharRef} type="button" onClick={onFechar} aria-label="Fechar"
            className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 sm:px-7 pb-[calc(env(safe-area-inset-bottom,0px)+1.75rem)] space-y-7">
          {GRUPOS.map((g) => {
            const ids = IDS.filter((id) => info(id).grupo === g.id && disponivel(id, recursos));
            if (!ids.length) return null;
            return (
              <section key={g.id} aria-label={g.nome}>
                <h3 className="text-[15px] font-semibold text-foreground mb-3">{g.nome}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {ids.map((id) => {
                    const on = noPainel.has(id);
                    return (
                      <button key={id} type="button" aria-pressed={on} onClick={() => onAlternar(id)}
                        className={`flex flex-col text-left rounded-2xl border p-2 pb-3 transition-[border-color,background-color,transform] duration-200 active:scale-[0.97] ${
                          on ? 'border-primary/60 bg-primary/5' : 'border-border hover:border-primary/40'}`}>
                        <span className="block rounded-xl bg-muted/50 px-1"><Miniatura forma={info(id).forma} cor={g.cor} /></span>
                        <span className="flex items-start gap-2 px-1.5 mt-2.5">
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-foreground leading-tight">{info(id).nome}</span>
                          <span className="block mt-1 text-xs text-muted-foreground leading-snug">{info(id).descricao}</span>
                        </span>
                        <span aria-hidden className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                          on ? 'bg-[#16a34a] text-white' : 'bg-card text-muted-foreground border border-border'}`}>
                          {on ? <Check size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={2.5} />}
                        </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
