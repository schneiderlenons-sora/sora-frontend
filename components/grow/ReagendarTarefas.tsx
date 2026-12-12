'use client';

// =============================================================================
// Reagendar várias tarefas de uma vez (sugestão da Tatiane, dez/2026).
// A seleção e o envio moram na página; aqui ficam as três peças visuais:
//   BotaoMarcar — o quadradinho do card, no lugar do "concluir"
//   Rodape      — a barra "3 selecionadas" e o aviso com "Desfazer"
//   FolhaData   — escolher o dia e conferir a lista antes de mudar
// =============================================================================

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CalendarClock, Check, Loader2, Undo2, X } from 'lucide-react';
import { dataAceita, dataCurta, datasSugeridas, nTarefas, type TarefaLote } from '@/lib/tarefasLote';

export function BotaoMarcar({ marcada, titulo }: { marcada: boolean; titulo: string }) {
  // Sem onClick: quem alterna é o cartão inteiro, e o clique daqui sobe até ele.
  return (
    <button type="button" role="checkbox" aria-checked={marcada} aria-label={`Selecionar ${titulo}`}
            className="w-11 h-11 flex items-center justify-center flex-shrink-0 rounded-xl">
      <Caixa marcada={marcada} />
    </button>
  );
}

// ⚠️ Quadrada de propósito (`rounded-sm`): o raio `md` do tema é 10px e deixava a
// caixinha redonda, igual ao "concluir" — marcada parecia concluída.
function Caixa({ marcada }: { marcada: boolean }) {
  return (
    <span aria-hidden className={`w-5 h-5 rounded-sm flex items-center justify-center flex-shrink-0 transition-colors ${marcada ? 'bg-primary' : 'border-2 border-muted-foreground/50'}`}>
      {marcada && <Check size={13} className="text-white" strokeWidth={3} />}
    </span>
  );
}

export type Aviso = { texto: string; erro?: boolean; acao?: { rotulo: string; fazer: () => void }; ocupado?: boolean };

/** Fica acima da barra do celular. O aviso e a barra convivem empilhados. */
export function Rodape({ aviso, onFecharAviso, selecao }: {
  aviso: Aviso | null; onFecharAviso: () => void;
  selecao: { total: number; onReagendar: () => void; onSair: () => void } | null;
}) {
  // O "+" flutuante do celular ocupa o mesmo lugar: some enquanto isto está na tela.
  useEffect(() => {
    document.body.dataset.rodapeAberto = '1';
    return () => { delete document.body.dataset.rodapeAberto; };
  }, []);
  return createPortal(
    <div className="fixed left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-md flex flex-col gap-2 pointer-events-none
                    bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] md:bottom-6">
      {/* A região existe sempre: leitor de tela só anuncia o que muda dentro dela. */}
      <div role="status" aria-live="polite">
        {aviso && (
          <div className="pointer-events-auto flex items-center gap-1 rounded-2xl bg-card border border-border shadow-2xl pl-4 pr-1 py-1 animate-fade-in">
            {aviso.erro && <AlertCircle size={16} aria-hidden className="flex-shrink-0 text-red-600 dark:text-red-400" />}
            <p className="flex-1 min-w-0 py-2 text-sm leading-snug text-foreground">{aviso.texto}</p>
            {aviso.acao && (
              <button type="button" onClick={aviso.acao.fazer} disabled={aviso.ocupado}
                      className="min-h-11 px-3 inline-flex items-center gap-1.5 rounded-xl text-sm font-bold text-primary hover:bg-primary/10 disabled:opacity-60 flex-shrink-0">
                {aviso.ocupado ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Undo2 size={14} aria-hidden />} {aviso.acao.rotulo}
              </button>
            )}
            <button type="button" onClick={onFecharAviso} aria-label="Fechar aviso"
                    className="w-11 h-11 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted flex-shrink-0"><X size={16} aria-hidden /></button>
          </div>
        )}
      </div>
      {selecao && (
        <div role="region" aria-label="Tarefas selecionadas"
             className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-card border border-primary/40 shadow-2xl p-1.5 animate-fade-in">
          <button type="button" onClick={selecao.onSair} aria-label="Sair da seleção"
                  className="w-11 h-11 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted flex-shrink-0"><X size={18} aria-hidden /></button>
          <p aria-live="polite" className="flex-1 min-w-0 text-sm font-semibold text-foreground tabular">
            {selecao.total === 0 ? 'Toque nas tarefas' : `${selecao.total} ${selecao.total === 1 ? 'selecionada' : 'selecionadas'}`}
          </p>
          <button type="button" onClick={selecao.onReagendar} disabled={!selecao.total}
                  className="min-h-11 px-4 inline-flex items-center gap-2 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0">
            <CalendarClock size={15} aria-hidden /> Reagendar
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

type Props = {
  /** As que estavam marcadas ao abrir: desmarcar aqui não some com a linha. */
  itens: TarefaLote[];
  marcadas: ReadonlySet<string>;
  hoje: string;
  prazoDe: (t: TarefaLote) => { txt: string; cor: string } | null;
  /** Alguma marcada tem subtarefa com data própria, que não muda junto. */
  temSubtarefaComData: boolean;
  onAlternar: (t: TarefaLote) => void;
  onConfirmar: (data: string) => Promise<void>;
  onFechar: () => void;
};

export function FolhaData({ itens, marcadas, hoje, prazoDe, temSubtarefaComData, onAlternar, onConfirmar, onFechar }: Props) {
  const [data, setData] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const trava = useRef(false); // dois toques antes do re-render
  const caixa = useRef<HTMLDivElement>(null);
  const fechar = useRef(onFechar);
  useEffect(() => { fechar.current = () => { if (!trava.current) onFechar(); }; }, [onFechar]);

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); fechar.current(); } };
    window.addEventListener('keydown', tecla, true);
    return () => { window.removeEventListener('keydown', tecla, true); antes?.focus?.(); };
  }, []);

  const escolhidas = itens.filter((t) => marcadas.has(t.id));
  const n = escolhidas.length;
  const dataOk = dataAceita(data, hoje);

  async function confirmar() {
    if (trava.current || !n || !dataOk) return;
    trava.current = true; setEnviando(true); setErro('');
    try { await onConfirmar(data); }
    catch (e) { setErro((e as Error).message || 'Não consegui reagendar agora. Tente de novo.'); }
    finally { trava.current = false; setEnviando(false); }
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => fechar.current()}>
      <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Reagendar tarefas" onClick={(e) => e.stopPropagation()}
           className="w-full sm:max-w-md max-h-[90dvh] flex flex-col bg-card rounded-t-3xl sm:rounded-3xl border border-border shadow-2xl outline-none">
        <div className="flex items-center justify-between pl-5 pr-3 py-3 border-b border-border flex-shrink-0">
          <h2 className="text-base font-bold text-foreground">Reagendar tarefas</h2>
          <button type="button" onClick={() => fechar.current()} aria-label="Fechar" className="w-11 h-11 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted"><X size={18} aria-hidden /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5">
          <fieldset disabled={enviando}>
            <legend className="text-sm font-semibold text-foreground mb-2">Para quando?</legend>
            <div className="grid grid-cols-2 gap-2">
              {datasSugeridas(hoje).map((s) => (
                <button key={s.rotulo} type="button" aria-pressed={data === s.data} onClick={() => setData(s.data)}
                        className={`min-h-12 px-3 py-1.5 rounded-xl border text-left transition-colors ${data === s.data ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/50'}`}>
                  <span className={`block text-sm font-semibold ${data === s.data ? 'text-primary' : 'text-foreground'}`}>{s.rotulo}</span>
                  <span className="block text-xs text-muted-foreground">{dataCurta(s.data)}</span>
                </button>
              ))}
            </div>
            <label className="block mt-3">
              <span className="block text-xs text-muted-foreground mb-1.5">Ou escolha outra data</span>
              <input type="date" value={data} min={hoje} onChange={(e) => { setData(e.target.value); setErro(''); }}
                     className="input w-full text-base sm:text-sm" style={{ minHeight: 44 }} />
            </label>
            {data && !dataOk && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">Escolha uma data de hoje em diante.</p>}
          </fieldset>

          <fieldset disabled={enviando}>
            <legend className="text-sm font-semibold text-foreground mb-1">{n === itens.length ? nTarefas(n) : `${n} de ${nTarefas(itens.length)}`}</legend>
            <ul className="-mx-2">
              {itens.map((t) => {
                const on = marcadas.has(t.id); const p = prazoDe(t);
                return (
                  <li key={t.id}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => onAlternar(t)}
                            className="w-full min-h-11 px-2 py-1.5 flex items-center gap-3 rounded-xl text-left hover:bg-muted/50">
                      <Caixa marcada={on} />
                      <span className="flex-1 min-w-0">
                        <span className={`block text-sm leading-snug break-words ${on ? 'text-foreground' : 'text-muted-foreground'}`}>{t.titulo}</span>
                        <span className="block text-xs" style={{ color: p?.cor || 'hsl(var(--muted-foreground))' }}>{p?.txt || 'sem prazo'}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <p className="text-xs text-muted-foreground leading-relaxed">
            Só o dia muda{escolhidas.some((t) => t.hora) ? '. Quem tem horário continua com o mesmo' : ''}.
            {temSubtarefaComData && ' As subtarefas ficam com as datas delas.'}
          </p>
        </div>

        <div className="px-5 pt-3 border-t border-border flex-shrink-0" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
          {erro && <p role="alert" className="mb-2 text-sm text-red-600 dark:text-red-400">{erro}</p>}
          <button type="button" onClick={() => void confirmar()} disabled={enviando || !n || !dataOk}
                  className="w-full min-h-12 px-4 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary text-white text-sm font-bold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed">
            {enviando && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {!n ? 'Marque pelo menos uma tarefa' : !dataOk ? 'Escolha a data' : `Reagendar ${nTarefas(n)}`}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
