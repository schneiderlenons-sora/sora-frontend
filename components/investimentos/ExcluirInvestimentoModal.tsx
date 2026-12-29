'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Trash2, Undo2, Info, ArrowDownRight } from 'lucide-react';
import { api } from '@/lib/api';
import { useDinheiro } from '@/lib/moeda-base';

// =============================================================================
// Excluir investimento perguntando se o dinheiro volta à conta (Antonio,
// 29/12/2026): "fui excluir pra voltar o saldo, mas não voltou, apenas sumiu o
// valor. Talvez ao excluir deveria perguntar se desejo retornar o saldo."
//
// O backend diz o que o investimento tirou/pôs em cada conta
// (GET /investimentos/:id/exclusao, regra em services/excluirInvestimento.js).
// Nada saiu de conta nenhuma → só confirma, como antes.
// ⚠️ VIA PORTAL (cards com backdrop-blur prenderiam o `fixed`).
// =============================================================================

type ContaDevolucao = { conta: string; delta: number; banco: boolean; existe: boolean };

const semInscricao = () => () => {};
const useMontado = () => useSyncExternalStore(semInscricao, () => true, () => false);

export default function ExcluirInvestimentoModal({ inv, podeResgatar, onResgatar, onClose, onExcluido }: {
  inv: { id: string; nome: string };
  /** Investimento manual com valor: oferece "Resgatar" pra tirar só uma parte. */
  podeResgatar: boolean;
  onResgatar: () => void;
  onClose: () => void;
  /** Chamado depois de excluir, com a frase do que aconteceu nas contas. */
  onExcluido: (mensagem: string) => void;
}) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const montado = useMontado();
  const [contas, setContas] = useState<ContaDevolucao[] | null>(null);
  const [falhaPrevia, setFalhaPrevia] = useState(false);
  const [loading, setLoading] = useState<'' | 'devolver' | 'so'>('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !loading) onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose, loading]);

  useEffect(() => {
    let vivo = true;
    api.investimentos.exclusao(inv.id)
      .then((r) => { if (vivo) setContas(r?.contas || []); })
      // Sem a prévia a exclusão simples continua possível (como era antes).
      .catch(() => { if (vivo) { setContas([]); setFalhaPrevia(true); } });
    return () => { vivo = false; };
  }, [inv.id]);

  const carregando = contas === null;
  const temDevolucao = !!contas && contas.length > 0;

  async function excluir(devolver: boolean) {
    setErro('');
    setLoading(devolver ? 'devolver' : 'so');
    try {
      const r = await api.investimentos.deletar(inv.id, { devolver });
      const partes: string[] = [`${inv.nome} excluído.`];
      for (const d of r?.devolvido || []) {
        if (!d.delta) continue;
        if (!d.saldo_voltou) partes.push(`O lançamento em ${d.conta} saiu; o saldo dessa conta vem do banco.`);
        else if (d.delta > 0) partes.push(`${fmt(d.delta)} voltaram para ${d.conta}.`);
        else partes.push(`${fmt(-d.delta)} saíram de ${d.conta} (o resgate foi desfeito).`);
      }
      for (const a of r?.avisos || []) partes.push(a);
      onExcluido(partes.join(' '));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui excluir.');
    } finally { setLoading(''); }
  }

  if (!montado) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center sm:justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fade-in_200ms_ease-out]"
           onClick={() => { if (!loading) onClose(); }} aria-hidden="true" />

      <div role="dialog" aria-modal="true" aria-labelledby="exc-inv-titulo"
           className="relative w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border/60 shadow-2xl animate-[slide-up_280ms_ease-out]"
           style={{ background: 'hsl(var(--bg-card))' }}>

        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 bg-red-500/10">
              <Trash2 size={20} className="text-red-500" />
            </div>
            <div className="min-w-0">
              <h2 id="exc-inv-titulo" className="text-lg font-bold text-foreground leading-tight">Excluir investimento</h2>
              <p className="text-[12px] text-muted-foreground truncate">{inv.nome}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={!!loading} aria-label="Fechar"
                  className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 pt-2 space-y-4">
          {carregando ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground" aria-live="polite">
              <Loader2 size={16} className="animate-spin" /> Conferindo as contas…
            </div>
          ) : temDevolucao ? (
            <>
              <p className="text-[13.5px] leading-relaxed text-foreground">
                Este investimento mexeu no saldo de {contas!.length === 1 ? 'uma conta' : 'algumas contas'}. Quer desfazer isso ao excluir?
              </p>
              <ul className="rounded-2xl border border-border/60 divide-y divide-border/50" style={{ background: 'hsl(var(--bg-subtle))' }}>
                {contas!.map((c) => (
                  <li key={c.conta} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{c.conta}</p>
                      {c.banco && (
                        <p className="text-[11px] text-muted-foreground">Conta conectada: o saldo vem do banco, só o lançamento sai.</p>
                      )}
                    </div>
                    {!c.banco && c.delta !== 0 && (
                      <span className={`text-sm font-bold tabular-nums flex-shrink-0 ${c.delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {c.delta > 0 ? '+' : '−'} {fmt(Math.abs(c.delta))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-[12px] leading-snug text-muted-foreground">
                Desfazer apaga de Transações os lançamentos que este investimento fez, e o saldo fica como era antes dele.
              </p>
            </>
          ) : (
            <p className="text-[13.5px] leading-relaxed text-foreground">
              {falhaPrevia
                ? 'Não consegui conferir as contas agora. Se o dinheiro saiu de uma conta, o lançamento continua em Transações: apague lá para o saldo voltar.'
                : 'Nenhuma conta muda: este investimento não tirou dinheiro de conta nenhuma na Sora.'}
            </p>
          )}

          {podeResgatar && !carregando && (
            <div className="rounded-2xl border border-border/60 p-3.5 flex gap-2.5" style={{ background: 'hsl(var(--bg-subtle))' }}>
              <Info size={15} className="text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                Quer tirar só uma parte e levar para a conta?{' '}
                <button type="button" onClick={onResgatar} disabled={!!loading}
                        className="font-bold text-foreground underline underline-offset-2 hover:text-primary inline-flex items-center gap-0.5">
                  Resgatar <ArrowDownRight size={12} />
                </button>
              </p>
            </div>
          )}

          {erro && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{erro}</p>}

          {!carregando && (temDevolucao ? (
            <div className="space-y-2">
              <button type="button" onClick={() => excluir(true)} disabled={!!loading}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50"
                      style={{ minHeight: 48 }}>
                {loading === 'devolver' ? <><Loader2 size={16} className="animate-spin" /> Excluindo…</>
                                        : <><Undo2 size={16} /> Excluir e desfazer nas contas</>}
              </button>
              <button type="button" onClick={() => excluir(false)} disabled={!!loading}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold border border-border text-foreground hover:bg-muted/60 transition-colors disabled:opacity-50"
                      style={{ minHeight: 44 }}>
                {loading === 'so' ? <><Loader2 size={16} className="animate-spin" /> Excluindo…</>
                                  : 'Só excluir o investimento'}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={!!loading}
                      className="flex-1 rounded-xl text-sm font-bold border border-border text-foreground hover:bg-muted/60 transition-colors"
                      style={{ minHeight: 48 }}>
                Cancelar
              </button>
              <button type="button" onClick={() => excluir(false)} disabled={!!loading}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50"
                      style={{ minHeight: 48 }}>
                {loading ? <><Loader2 size={16} className="animate-spin" /> Excluindo…</>
                         : <><Trash2 size={16} /> Excluir</>}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
