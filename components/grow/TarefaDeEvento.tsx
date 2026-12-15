'use client';

// =============================================================================
// Tarefa criada dentro de um compromisso, vista pela lista geral de Tarefas
// (sugestão da Tatiane, dez/2026). O cartão é o mesmo das outras; aqui ficam a
// etiqueta que diz de qual compromisso ela é e a janela de editar sem sair da
// lista. Contas em lib/tarefasEvento.ts.
// =============================================================================

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ArrowRight, CalendarDays, X } from 'lucide-react';
import { EditarSub } from '@/components/grow/Subtarefas';
import { quandoEvento, type EventoSub, type ItemEvento } from '@/lib/tarefasEvento';
import type { LojaSubtarefas } from '@/lib/useSubtarefas';

/** "Aniversário da Ana · em 5 dias" */
export function EtiquetaEvento({ evento, hoje }: { evento: EventoSub; hoje: string }) {
  return (
    <span className="inline-flex items-center gap-1 min-w-0 max-w-full text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-muted text-foreground">
      <CalendarDays size={10} className="flex-shrink-0" aria-hidden />
      <span className="sr-only">Do compromisso </span>
      <span className="truncate">{evento.titulo}</span>
      <span className="flex-shrink-0 font-medium text-muted-foreground">· {quandoEvento(evento, hoje)}</span>
    </span>
  );
}

export function ModalTarefaDeEvento({ item, loja, hoje, onFechar }: { item: ItemEvento; loja: LojaSubtarefas; hoje: string; onFechar: () => void }) {
  const [erro, setErro] = useState('');
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.focus();
    return () => antes?.focus?.();
  }, []);
  const falhou = (e: unknown) => setErro((e instanceof Error && e.message) || 'Não consegui salvar agora. Tente de novo.');

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={onFechar}>
      {/* Esc aqui e não na janela: a confirmação de excluir abre por cima e tem o Esc dela. */}
      <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Tarefa do compromisso ${item.evento.titulo}`}
           onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onFechar(); }}
           className="w-full sm:max-w-md max-h-[90dvh] flex flex-col bg-card rounded-t-3xl sm:rounded-3xl border border-border shadow-2xl outline-none">
        <div className="flex items-center justify-between pl-5 pr-3 py-3 border-b border-border flex-shrink-0">
          <h2 className="text-base font-bold text-foreground">Editar tarefa</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="w-11 h-11 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted"><X size={18} aria-hidden /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-4 space-y-4">
          <Link href={`/grow/agenda?abrir=${item.evento.id}`}
                className="mx-3 min-h-14 px-3 py-2 flex items-center gap-3 rounded-xl border border-border hover:bg-muted/50 transition-colors">
            <span aria-hidden className="w-9 h-9 rounded-lg grid place-items-center flex-shrink-0"
                  style={{ background: `color-mix(in srgb, ${item.evento.cor || '#7c3aed'} 15%, transparent)`, color: item.evento.cor || '#7c3aed' }}><CalendarDays size={17} /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-foreground break-words leading-snug">{item.evento.titulo}</span>
              <span className="block text-xs text-muted-foreground">Compromisso, {quandoEvento(item.evento, hoje)}</span>
            </span>
            <span className="text-xs font-bold text-primary inline-flex items-center gap-1 flex-shrink-0">Abrir <ArrowRight size={13} aria-hidden /></span>
          </Link>

          <EditarSub key={item.id} s={item.sub} chamar="tarefa"
            onMudar={(p) => loja.editar(item.sub, p).then(() => { setErro(''); return true; }, (e) => { falhou(e); return false; })}
            onApagar={() => loja.apagar(item.id).catch(falhou)}
            onAnexos={(n) => loja.contarAnexos('subtarefa', item.id, n)} />
          {erro && <p role="alert" className="px-3 text-sm text-red-600 dark:text-red-400">{erro}</p>}
        </div>

        <div className="px-5 pt-3 border-t border-border flex-shrink-0" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
          <p className="mb-2.5 text-xs text-muted-foreground leading-relaxed">
            As mudanças salvam sozinhas e valem também no compromisso.
            {item.diaDoEvento && item.data_vencimento ? ' Sem data, a tarefa aparece no dia dele.' : ''}
          </p>
          <button type="button" onClick={onFechar} className="w-full min-h-12 rounded-2xl bg-primary text-white text-sm font-bold hover:opacity-90">Pronto</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
