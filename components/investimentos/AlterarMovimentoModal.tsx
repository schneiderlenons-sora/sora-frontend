'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, ArrowDownCircle, ArrowUpCircle, Check, Trash2, Info } from 'lucide-react';
import { api } from '@/lib/api';
import { useDinheiro } from '@/lib/moeda-base';
import { parseNumeroDigitado } from '@/lib/formato-br';
import { hojeSP } from '@/lib/ciclo-fatura';

// =============================================================================
// Alterar ou excluir um aporte/resgate lançado à mão (Cesar, 25/12/2026):
// "Na parte dos aportes, não é possível editar ou apagar os mesmos."
//
// O que a linha permite vem PRONTO do backend (`pode`, mesma regra das rotas
// em services/editarAporteInvestimento.js). Quando não pode, a tela explica o
// motivo em vez de esconder o botão.
// ⚠️ VIA PORTAL (cards com backdrop-blur prenderiam o `fixed`).
// =============================================================================

const BRAND = 'hsl(var(--primary))';
const COR_RESGATE = '#f97316';

export type MovimentoManual = {
  id: string;
  tipo?: string | null;
  valor: number;
  data: string;
  descricao?: string | null;
  conta_tx_id?: string | null;
  /** Cotas que a linha guardou (null = não guardou). */
  cotas?: number | null;
  investimentos?: { nome?: string | null; ticker?: string | null; quantidade?: number | null } | null;
  nomeInv?: string | null;
  pode?: { editar: boolean; excluir: boolean; motivo: string | null };
};

const semInscricao = () => () => {};
const useMontado = () => useSyncExternalStore(semInscricao, () => true, () => false);

const paraCampo = (n: number) => String(n).replace('.', ',');
const diaSP = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export default function AlterarMovimentoModal({ mov, onClose, onSuccess }: {
  mov: MovimentoManual;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const ehResgate = mov.tipo === 'resgate';
  const cor = ehResgate ? COR_RESGATE : BRAND;
  const palavra = ehResgate ? 'resgate' : 'aporte';
  const nomeInv = mov.nomeInv || mov.investimentos?.nome || 'investimento';
  const pode = mov.pode || { editar: false, excluir: false, motivo: null };
  const temCotas = mov.cotas !== null && mov.cotas !== undefined;

  const hoje = hojeSP();
  const montado = useMontado();
  const [valor, setValor] = useState(paraCampo(Number(mov.valor) || 0));
  const [qtd, setQtd]     = useState(temCotas ? paraCampo(Number(mov.cotas)) : '');
  const [dia, setDia]     = useState(diaSP(mov.data));
  const [obs, setObs]     = useState(mov.descricao || '');
  const [confirmando, setConfirmando] = useState(false);
  const [loading, setLoading] = useState<'' | 'salvar' | 'excluir'>('');
  const [erro, setErro]   = useState('');
  // Depois de salvar/excluir: aviso que a pessoa precisa ler antes de fechar.
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  const v = parseNumeroDigitado(valor);
  const q = parseNumeroDigitado(qtd, { dinheiro: false });

  async function salvar() {
    setErro('');
    if (!Number.isFinite(v) || v <= 0) { setErro('Informe um valor maior que zero.'); return; }
    if (temCotas && qtd.trim() && !(Number.isFinite(q) && q > 0)) { setErro('A quantidade de cotas precisa ser maior que zero.'); return; }
    if (!dia || dia > hoje) { setErro('Escolha hoje ou uma data que já passou.'); return; }
    setLoading('salvar');
    try {
      const r = await api.investimentos.aportes.editar(mov.id, {
        valor: v, data: dia, descricao: obs.trim(),
        ...(temCotas ? { quantidade: qtd.trim() ? q : null } : {}),
      });
      onSuccess();
      if (r?.conta?.aviso) setAviso(r.conta.aviso);
      else onClose();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
    } finally { setLoading(''); }
  }

  async function excluir() {
    setErro('');
    setLoading('excluir');
    try {
      const r = await api.investimentos.aportes.excluir(mov.id);
      onSuccess();
      const avisos = [
        r?.conta?.aviso,
        r?.aviso_cotas ? `Confira a quantidade de cotas de ${nomeInv} em Editar: este aporte não guardou quantas cotas somou.` : null,
      ].filter(Boolean);
      if (avisos.length) setAviso(avisos.join(' '));
      else onClose();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui excluir.');
      setConfirmando(false);
    } finally { setLoading(''); }
  }

  if (!montado) return null;

  const campo = 'w-full px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary';
  const rotulo = 'text-[11px] font-bold uppercase tracking-widest text-muted-foreground';

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center sm:justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fade-in_200ms_ease-out]"
           onClick={onClose} aria-hidden="true" />

      <div role="dialog" aria-modal="true" aria-labelledby="alt-mov-titulo"
           className="relative w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border/60 shadow-2xl animate-[slide-up_280ms_ease-out]"
           style={{ background: 'hsl(var(--bg-card))' }}>

        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                 style={{ background: `color-mix(in srgb, ${cor} 13%, transparent)` }}>
              {ehResgate ? <ArrowDownCircle size={21} style={{ color: cor }} />
                         : <ArrowUpCircle size={21} style={{ color: cor }} />}
            </div>
            <div className="min-w-0">
              <h2 id="alt-mov-titulo" className="text-lg font-bold text-foreground leading-tight">
                {pode.editar ? 'Alterar aporte' : ehResgate ? 'Resgate' : 'Aporte'}
              </h2>
              <p className="text-[12px] text-muted-foreground truncate">
                {nomeInv} · {fmt(Number(mov.valor) || 0)}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar"
                  className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 pt-2 space-y-4">
          {aviso ? (
            <>
              <div className="rounded-2xl border border-border/60 p-4 flex gap-2.5" style={{ background: 'hsl(var(--bg-subtle))' }}>
                <Info size={16} className="text-muted-foreground flex-shrink-0 mt-0.5" />
                <p className="text-[13px] leading-relaxed text-foreground">{aviso}</p>
              </div>
              <button type="button" onClick={onClose}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl font-bold text-white"
                      style={{ background: BRAND, minHeight: 48 }}>
                Entendi
              </button>
            </>
          ) : (
          <>
          {pode.motivo && (
            <div className="rounded-2xl border border-border/60 p-4 flex gap-2.5" style={{ background: 'hsl(var(--bg-subtle))' }}>
              <Info size={16} className="text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">{pode.motivo}</p>
            </div>
          )}

          {pode.editar && !confirmando && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="alt-valor" className={rotulo}>Valor do aporte</label>
                <input id="alt-valor" inputMode="decimal" value={valor}
                       onChange={(e) => { setValor(e.target.value); setErro(''); }}
                       className={`${campo} tabular-nums`} style={{ minHeight: 48 }} />
              </div>

              {/* Só quando a linha guardou as cotas: num aporte antigo a Sora não
                  sabe quantas cotas ele somou, e trocar aqui contaria em dobro. */}
              {temCotas && (
                <div className="space-y-1.5">
                  <label htmlFor="alt-qtd" className={rotulo}>
                    Quantidade de cotas <span className="font-medium normal-case tracking-normal text-muted-foreground/70">· opcional</span>
                  </label>
                  <input id="alt-qtd" inputMode="decimal" value={qtd}
                         onChange={(e) => { setQtd(e.target.value); setErro(''); }}
                         className={`${campo} tabular-nums`} style={{ minHeight: 48 }} />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="alt-data" className={rotulo}>Data do aporte</label>
                <input id="alt-data" type="date" value={dia} max={hoje} onChange={(e) => setDia(e.target.value)}
                       className={campo} style={{ minHeight: 48 }} />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="alt-obs" className={rotulo}>
                  Observação <span className="font-medium normal-case tracking-normal text-muted-foreground/70">· opcional</span>
                </label>
                <input id="alt-obs" value={obs} onChange={(e) => setObs(e.target.value)}
                       className={campo} style={{ minHeight: 48 }} />
              </div>

              <p className="text-[11.5px] leading-snug text-muted-foreground">
                {mov.conta_tx_id
                  ? `O valor de ${nomeInv} e o lançamento na conta mudam junto.`
                  : `O valor de ${nomeInv} muda junto. Se você descontou de uma conta, ajuste o lançamento em Transações.`}
              </p>
            </>
          )}

          {confirmando && (
            <div className="rounded-2xl border p-4 space-y-2" style={{ borderColor: 'color-mix(in srgb, #ef4444 35%, transparent)' }}>
              <p className="text-sm font-bold text-foreground">Excluir este {palavra}?</p>
              <ul className="text-[12.5px] leading-relaxed text-muted-foreground list-disc pl-4 space-y-1">
                <li>
                  {ehResgate
                    ? <>{fmt(Number(mov.valor) || 0)} volta para <strong className="text-foreground">{nomeInv}</strong>.</>
                    : <>{fmt(Number(mov.valor) || 0)} sai de <strong className="text-foreground">{nomeInv}</strong>{temCotas ? `, com as ${paraCampo(Number(mov.cotas))} cotas` : ''}.</>}
                </li>
                <li>
                  {mov.conta_tx_id
                    ? 'O lançamento na conta também é apagado e o saldo volta como era.'
                    : 'Se você escolheu uma conta ao lançar, o lançamento continua em Transações. Apague lá se quiser.'}
                </li>
              </ul>
            </div>
          )}

          {erro && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{erro}</p>}

          {pode.editar && !confirmando && (
            <button type="button" onClick={salvar} disabled={!!loading || !valor}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl font-bold text-white transition active:scale-[0.99] disabled:opacity-50"
                    style={{ background: cor, minHeight: 48 }}>
              {loading === 'salvar' ? <><Loader2 size={17} className="animate-spin" /> Salvando…</>
                                    : <><Check size={17} /> Salvar alterações</>}
            </button>
          )}

          {pode.excluir && (confirmando ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmando(false)} disabled={!!loading}
                      className="flex-1 rounded-xl text-sm font-bold border border-border text-foreground hover:bg-muted/60 transition-colors"
                      style={{ minHeight: 48 }}>
                Voltar
              </button>
              <button type="button" onClick={excluir} disabled={!!loading}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50"
                      style={{ minHeight: 48 }}>
                {loading === 'excluir' ? <><Loader2 size={16} className="animate-spin" /> Excluindo…</>
                                       : <><Trash2 size={16} /> Excluir {palavra}</>}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => { setConfirmando(true); setErro(''); }} disabled={!!loading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                    style={{ minHeight: 44, border: '1px solid color-mix(in srgb, #ef4444 35%, transparent)' }}>
              <Trash2 size={15} /> Excluir {palavra}
            </button>
          ))}
          </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
