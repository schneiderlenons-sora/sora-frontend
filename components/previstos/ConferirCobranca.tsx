'use client';

// ─────────────────────────────────────────────────────────────────────────────
// "FOI ESTA?" — antes de marcar uma conta fixa como paga, a Sora mostra a
// cobrança que o banco JÁ trouxe e que parece ser dela.
//
// Relato do dono (15/12/2026): marcar como paga criava um gasto novo ao lado da
// cobrança real (Claude 110 previsto × 113,85 cobrado) e a despesa contava em
// dobro. Quem decide se há o que perguntar é o SERVIDOR (409
// `cobranca_ja_chegou`, sem gravar nada); aqui só se pergunta e se repassa a
// resposta.
//
// ⚠️ TODA baixa SEM `transacao_id` deve passar por este hook, nunca direto por
// `api.previstos.quitar` — senão a duplicata volta por aquela tela.
// ─────────────────────────────────────────────────────────────────────────────
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Landmark, ChevronRight, X } from 'lucide-react';
import { api, type CobrancaProvavel } from '@/lib/api';
import { fmtDataBR } from '@/lib/data-br';
import { useDinheiro } from '@/lib/moeda-base';
import { useFmt } from '@/lib/valores-ocultos';

type CorpoBaixa = Parameters<typeof api.previstos.quitar>[0];
type Contexto = { titulo: string; valor: number; receita?: boolean };
/** id da cobrança · 'nenhuma' = registrar assim mesmo · null = desistiu. */
type Resposta = { id: string } | 'nenhuma' | null;
type Pergunta = Contexto & { candidatas: CobrancaProvavel[]; responder: (r: Resposta) => void };

/** Linha de uma cobrança do banco — a mesma aqui e no seletor. */
export function LinhaCobranca({ c, onClick, disabled, direita }: {
  c: CobrancaProvavel; onClick: () => void; disabled?: boolean; direita?: React.ReactNode;
}) {
  const fmt = useFmt(useDinheiro());
  return (
    <button type="button" onClick={onClick} disabled={disabled}
            className="w-full min-h-[60px] flex items-center gap-3 p-3 rounded-2xl text-left bg-primary/10 hover:bg-primary/15
                       active:scale-[0.99] transition-all disabled:opacity-50
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center flex-shrink-0" aria-hidden="true">
        <Landmark size={16} className="text-primary" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-foreground truncate">{c.observacao || c.categoria || 'Lançamento do banco'}</span>
        <span className="block text-xs text-muted-foreground truncate">{fmtDataBR(c.data)} · {c.carteira_nome || 'Conta do banco'}</span>
      </span>
      <span className="text-sm font-bold tabular-nums text-foreground flex-shrink-0">{fmt(Number(c.valor))}</span>
      {direita ?? <ChevronRight size={16} className="text-muted-foreground flex-shrink-0" aria-hidden="true" />}
    </button>
  );
}

export function useConferirCobranca() {
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const aberta = useRef<Pergunta | null>(null);
  aberta.current = pergunta;
  // Saiu da tela com a pergunta aberta: conta como desistência (nada gravado).
  useEffect(() => () => { aberta.current?.responder(null); }, []);

  /**
   * Dá baixa. Devolve `false` quando a pessoa fechou a pergunta sem responder —
   * ⚠️ nesse caso NADA foi gravado e a tela não pode mostrar "pago".
   */
  const quitar = useCallback(async (corpo: CorpoBaixa, ctx: Contexto): Promise<boolean> => {
    if (corpo.transacao_id) { await api.previstos.quitar(corpo); return true; }
    try {
      await api.previstos.quitar({ ...corpo, conferir: true });
      return true;
    } catch (e) {
      const corpoErro = (e as { body?: { codigo?: string; candidatas?: CobrancaProvavel[] } })?.body;
      if (corpoErro?.codigo !== 'cobranca_ja_chegou' || !corpoErro.candidatas?.length) throw e;
      const candidatas = corpoErro.candidatas;
      const r = await new Promise<Resposta>((responder) => setPergunta({ ...ctx, candidatas, responder }));
      setPergunta(null);
      if (r === null) return false;
      await api.previstos.quitar(r === 'nenhuma' ? corpo : {
        recorrencia_id: corpo.recorrencia_id, competencia: corpo.competencia, transacao_id: r.id,
      });
      return true;
    }
  }, []);

  return { quitar, dialogo: pergunta ? <Dialogo p={pergunta} /> : null };
}

function Dialogo({ p }: { p: Pergunta }) {
  const fmt = useFmt(useDinheiro());
  const primeira = useRef<HTMLDivElement>(null);
  const responder = useRef(p.responder);
  responder.current = p.responder;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') responder.current(null); };
    document.addEventListener('keydown', onKey);
    primeira.current?.querySelector('button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const uma = p.candidatas.length === 1;

  // ⚠️ `stopPropagation`: evento de portal sobe pela árvore do REACT, e o toque
  // aqui chegaria no card/seletor que abriu a pergunta.
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center" onClick={(e) => e.stopPropagation()}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => p.responder(null)} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="conferir-titulo" aria-describedby="conferir-desc"
           className="relative w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-card border border-border shadow-2xl
                      p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] sm:pb-5
                      animate-[slide-up_240ms_ease-out_both] motion-reduce:animate-none">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 id="conferir-titulo" className="text-lg font-bold text-foreground leading-tight">
              {uma ? (p.receita ? 'Foi este recebimento?' : 'Foi este pagamento?') : (p.receita ? 'Foi um destes recebimentos?' : 'Foi um destes pagamentos?')}
            </h2>
            <p id="conferir-desc" className="text-sm text-muted-foreground mt-1 leading-relaxed">
              Você está marcando <b className="text-foreground">{p.titulo}</b> ({fmt(p.valor)}), e o banco já trouxe{' '}
              {uma ? 'um lançamento parecido' : 'lançamentos parecidos'}. Se for o mesmo, toque nele para não contar duas vezes.
            </p>
          </div>
          <button type="button" onClick={() => p.responder(null)} aria-label="Fechar sem marcar"
                  className="w-11 h-11 -mr-2 -mt-2 flex items-center justify-center rounded-xl text-muted-foreground hover:bg-muted flex-shrink-0">
            <X size={18} />
          </button>
        </div>
        <div ref={primeira} className="mt-4 space-y-2">
          {p.candidatas.map((c) => <LinhaCobranca key={c.id} c={c} onClick={() => p.responder({ id: c.id })} />)}
        </div>
        <button type="button" onClick={() => p.responder('nenhuma')}
                className="mt-3 w-full min-h-[48px] rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted/40">
          {uma ? 'Não foi este, registrar mesmo assim' : 'Não foi nenhum destes, registrar mesmo assim'}
        </button>
      </div>
    </div>,
    document.body,
  );
}
