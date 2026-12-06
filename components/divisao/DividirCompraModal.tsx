'use client';

// =============================================================================
// Dividir uma compra que já existe (menu da linha em Transações).
// Com parcelas, "aplicar nas outras parcelas" vem ligado: dividir a geladeira
// é dividir as 10 parcelas. O servidor confere tudo de novo (routes/divisoes.js).
//
// GASTO DE CONTA (boleto, luz, água — migration 211, pedido do Arisson): não
// tem fatura, então o "fulano já pagou" mora AQUI, preso ao próprio gasto:
// quanto falta, cobrar pelo WhatsApp, registrar o pagamento (o reembolso entra
// na conta, fora das receitas) e desfazer.
// =============================================================================

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import useSWR from 'swr';
import { X, Loader2, Check, Users, MessageCircle, HandCoins } from 'lucide-react';
import { api } from '@/lib/api';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { unidadesDoValor } from '@/lib/moeda';
import { divisaoDaLinha, parteDoOutro, pedidoDoFormulario, faltaDoGasto, mensagemCobrancaGasto, linkWhatsApp, type AcertoDivisao } from '@/lib/divisao';
import { useConfirmar, useAvisar } from '@/contexts/ConfirmContext';
import CamposDivisao, { valorDoEstado, type EstadoDivisao } from './CamposDivisao';
import { RegistrarAcerto, abrirWhatsApp, FORMA } from './DivisoesDaFatura';

export default function DividirCompraModal({ tx, ehCartao = true, contas = [], onClose, onSalvo, onMudou }: {
  tx: any;
  /** Compra no cartão (acerto pela fatura) ou gasto de conta (acerto aqui). */
  ehCartao?: boolean;
  /** Contas (não cartão) pra "mandou o dinheiro pra mim". */
  contas?: { id: string; nome: string; tipo?: string; of_conta_id?: string | null }[];
  onClose: () => void;
  onSalvo: (msg: string) => void;
  /** Um pagamento foi registrado/desfeito (saldo e lista mudam). */
  onMudou?: () => void;
}) {
  const fmt = useDinheiro();
  const moeda = useMoedaBase();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const atual = divisaoDaLinha(tx);
  const [estado, setEstado] = useState<EstadoDivisao>(() => ({
    ativo: true,
    com: atual?.com ?? '',
    modo: atual?.modo ?? 'metade',
    valorRaw: atual?.modo === 'valor' && atual.valor ? String(unidadesDoValor(atual.valor, moeda)) : '',
  }));
  const temParcelas = Number(tx.parcela_total) > 1 && !!tx.parcela_grupo;
  const [aplicarParcelas, setAplicarParcelas] = useState(temParcelas);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const valorLinha = Number(tx.valor) || 0;
  const nome = (tx.observacao || tx.categoria || 'Compra').trim();

  // ── Gasto de conta JÁ dividido: os pagamentos da outra pessoa ─────────────
  const mostraAcertos = !ehCartao && !!atual && !tx._otimista;
  const { data: acData, error: acErro, mutate: mAc } = useSWR(
    mostraAcertos ? ['divisao-acertos-gasto', tx.id] : null,
    () => api.divisoes.acertosDoGasto(tx.id),
    { revalidateOnFocus: false },
  );
  const acertos: AcertoDivisao[] = acData?.acertos ?? [];
  const parteGravada = Number(tx.parte_outro) || 0;
  const { recebido, aReceber } = faltaDoGasto(parteGravada, acertos);
  const [registrando, setRegistrando] = useState(false);
  const confirmar = useConfirmar();
  const avisar = useAvisar();

  async function desfazer(a: AcertoDivisao) {
    const quem = atual?.com || a.pessoa;
    const ok = await confirmar({
      titulo: `Desfazer o pagamento de ${quem}?`,
      mensagem: a.forma === 'conta'
        ? `A entrada de ${fmt(a.valor)} que a Sora lançou na sua conta sai, e o saldo volta.`
        : a.forma === 'vincular'
          ? 'O Pix volta a contar como receita, e a parte volta a constar como a receber.'
          : `A parte de ${quem} volta a constar como a receber.`,
      confirmar: 'Desfazer', perigo: true,
    });
    if (!ok) return;
    try {
      await api.divisoes.desfazerAcerto(a.id);
      await mAc();
      onMudou?.();
    } catch (e) {
      void avisar({ titulo: 'Não deu pra desfazer', mensagem: (e instanceof Error && e.message) || 'Tente de novo.' });
    }
  }

  async function salvar(tirar = false) {
    setErro('');
    let divisao = null;
    if (!tirar) {
      const p = pedidoDoFormulario({ ...estado, valor: valorDoEstado(estado, moeda) });
      if (!p.ok) { setErro(p.erro); return; }
      divisao = p.divisao;
      if (divisao && parteDoOutro(valorLinha, divisao) == null) { setErro('A parte da outra pessoa não pode ser maior que a compra.'); return; }
    }
    setSalvando(true);
    try {
      const r = await api.divisoes.dividir(tx.id, { divisao, aplicar_parcelas: temParcelas && aplicarParcelas });
      const qtd = r.atualizadas;
      onSalvo(divisao
        ? `✓ Dividida com ${divisao.com}${qtd > 1 ? ` (${qtd} parcelas)` : ''}.`
        : `✓ Divisão tirada${qtd > 1 ? ` (${qtd} parcelas)` : ''}.`);
      onClose();
    } catch (e: any) {
      setErro(e?.message || 'Não consegui salvar agora. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  if (!mounted) return null;
  // O "Já pagou" fica FORA deste portal: evento de portal sobe pela árvore do
  // React, e o clique nele chegaria ao fundo deste modal (que fecha).
  return (<>{createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div role="dialog" aria-modal="true" aria-label="Dividir compra"
           className="relative w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border max-h-[90dvh] flex flex-col animate-fade-in"
           onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2"><Users size={18} className="text-primary" aria-hidden /> Dividir compra</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-10 h-10 -mr-2 rounded-xl flex items-center justify-center hover:bg-muted"><X size={18} /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div className="rounded-xl bg-muted/40 px-3.5 py-3">
            <p className="text-sm font-semibold text-foreground truncate">{nome}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {fmt(valorLinha)}{temParcelas ? ` · parcela ${tx.parcela_num}/${tx.parcela_total}` : ''}{tx.carteira_nome ? ` · ${tx.carteira_nome}` : ''}
            </p>
          </div>

          {mostraAcertos && acData?.liberado !== false && (
            <section aria-label={`Pagamento de ${atual!.com}`} className="rounded-xl border border-border p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">Parte de {atual!.com}: {fmt(parteGravada)}</p>
                  {recebido > 0.009 && <p className="text-[11px] text-muted-foreground">Já pagou {fmt(recebido)}</p>}
                </div>
                {!acData ? null : aReceber <= 0.009 ? (
                  <span className="text-[11px] font-semibold text-green-700 dark:text-green-400 inline-flex items-center gap-1 flex-shrink-0"><Check size={12} aria-hidden /> Acertado</span>
                ) : (
                  <span className="text-right flex-shrink-0">
                    <span className="block text-[10px] text-muted-foreground">Falta</span>
                    <span className="block text-sm font-bold tabular-nums text-amber-600 dark:text-amber-400">{fmt(aReceber)}</span>
                  </span>
                )}
              </div>

              {acErro ? (
                <p className="text-xs text-red-600" role="alert">Não consegui ler os pagamentos agora.</p>
              ) : !acData ? (
                <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" aria-hidden /> Carregando os pagamentos…</p>
              ) : (
                <>
                  {acertos.length > 0 && (
                    <ul className="space-y-1">
                      {acertos.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-green-700 dark:text-green-400 inline-flex items-center gap-1 min-w-0">
                            <Check size={11} aria-hidden /> <span className="truncate">{fmt(a.valor)} · {FORMA[a.forma] || 'pago'}</span>
                          </span>
                          <button type="button" onClick={() => desfazer(a)} className="text-[11px] font-semibold text-muted-foreground hover:text-foreground underline underline-offset-2 min-h-9 flex-shrink-0">
                            Desfazer
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {aReceber > 0.009 && (
                    <div className="grid grid-cols-2 gap-2">
                      {/* Botão, não <a href>: ver o aviso da UTMify em DivisoesDaFatura. */}
                      <button type="button"
                        onClick={() => abrirWhatsApp(linkWhatsApp(mensagemCobrancaGasto({ nome: atual!.com, descricao: nome, parte: parteGravada, aReceber, recebido, fmt })))}
                        className="h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-border bg-card hover:border-primary/50">
                        <MessageCircle size={14} aria-hidden /> Cobrar no WhatsApp
                      </button>
                      <button type="button" onClick={() => setRegistrando(true)}
                        className="h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 text-white bg-primary">
                        <HandCoins size={14} aria-hidden /> Já pagou
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          <CamposDivisao
            estado={estado}
            onChange={(patch) => setEstado((e) => ({ ...e, ...patch }))}
            valorLinha={valorLinha}
            moeda={moeda}
            parcelado={temParcelas && aplicarParcelas}
            permitirDesligar={false}
          />

          {temParcelas && (
            <label className="flex items-start gap-3 cursor-pointer min-h-11">
              <input type="checkbox" checked={aplicarParcelas} onChange={(e) => setAplicarParcelas(e.target.checked)} className="mt-1 w-4 h-4 accent-[hsl(var(--primary))]" />
              <span className="text-sm text-foreground">
                Aplicar nas outras parcelas desta compra
                <span className="block text-xs text-muted-foreground">As {tx.parcela_total} parcelas ficam divididas do mesmo jeito.</span>
              </span>
            </label>
          )}

          <p className="text-xs text-muted-foreground leading-relaxed">
            {ehCartao
              ? 'A compra continua inteira na fatura. A parte da outra pessoa aparece no detalhe da fatura, com o botão de cobrar pelo WhatsApp.'
              : 'O gasto continua inteiro. A parte da outra pessoa fica a receber aqui; quando ela pagar, toque em "Já pagou" e o dinheiro entra na sua conta sem contar como receita.'}
          </p>
          {erro && <p className="text-xs text-red-600" role="alert">{erro}</p>}
        </div>
        <div className="px-5 py-4 border-t border-border flex items-center justify-between gap-2">
          {atual ? (
            <button type="button" onClick={() => salvar(true)} disabled={salvando}
              className="h-11 px-3 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50">
              Tirar a divisão
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="h-11 px-4 rounded-xl text-sm font-semibold text-foreground hover:bg-muted">Cancelar</button>
            <button type="button" onClick={() => salvar(false)} disabled={salvando}
              className="h-11 px-4 rounded-xl text-sm font-bold text-white bg-primary inline-flex items-center gap-1.5 disabled:opacity-60">
              {salvando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Salvar
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )}
  {registrando && atual && (
    <RegistrarAcerto
      pessoa={{ nome: atual.com, aReceber }}
      alvo={{ gasto_id: tx.id }}
      contas={contas}
      onClose={() => setRegistrando(false)}
      onFeito={async () => { setRegistrando(false); await mAc(); onMudou?.(); }}
    />
  )}
  </>);
}
