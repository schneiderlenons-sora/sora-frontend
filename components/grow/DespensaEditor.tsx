'use client';

// =============================================================================
// Peças da Despensa: o "− 5 +" e a folha de editar o item. A aba em si está em
// components/grow/Despensa.tsx.
// =============================================================================

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Minus, Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import Switch from '@/components/ui/Switch';
import {
  arred, contado, fmtNumero, fmtQtd, fmtUnidade, lerNumero, minimoPadrao, passoDe, quantoComprar, statusDe, unidadeDe, UNIDADES,
  type ItemDespensa,
} from '@/lib/despensa';

export const SEM_CATEGORIA = '📦 Outros';
// 16px no celular: abaixo disso o iPhone dá zoom sozinho ao focar.
export const CAMPO = 'input min-h-11 text-base sm:text-sm';

/** − 5 + , com área de toque de 44px. `children` troca o número por um campo. */
export function Passos({ valor, unidade, nome, onMudar, menos, mais, children }: {
  valor: number; unidade?: string | null; nome: string; onMudar: (d: number) => void; menos: string; mais: string; children?: ReactNode;
}) {
  const passo = passoDe(unidade);
  const botao = 'w-11 h-11 grid place-items-center rounded-xl flex-shrink-0 text-foreground hover:bg-card transition-[background-color,transform] active:scale-90 disabled:opacity-30 disabled:active:scale-100 disabled:hover:bg-transparent touch-manipulation';
  return (
    <div role="group" aria-label={nome} className="inline-flex items-center rounded-2xl bg-muted/60 p-0.5 flex-shrink-0">
      <button type="button" onClick={() => onMudar(-Math.min(passo, valor))} disabled={valor <= 0} aria-label={menos} className={botao}><Minus size={17} aria-hidden /></button>
      {children ?? (
        <span aria-live="polite" className="min-w-[2.75rem] px-0.5 text-center select-none">
          <span className="block text-base font-bold tabular text-foreground leading-none">{fmtNumero(valor)}</span>
          <span className="block text-[11px] text-muted-foreground leading-none mt-1">{fmtUnidade(valor, unidade)}</span>
        </span>
      )}
      <button type="button" onClick={() => onMudar(passo)} aria-label={mais} className={botao}><Plus size={17} aria-hidden /></button>
    </div>
  );
}

/** Dá pra digitar ou usar − e +. */
function CampoNumero({ rotulo, valor, onValor, unidade, vazio }: { rotulo: string; valor: string; onValor: (v: string) => void; unidade: string; vazio?: string }) {
  const n = lerNumero(valor);
  const ruim = Number.isNaN(n);
  const atual = n === null || ruim ? 0 : n;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-foreground min-w-0">{rotulo}</span>
      <Passos valor={atual} unidade={unidade} nome={rotulo} menos={`${rotulo}: diminuir`} mais={`${rotulo}: aumentar`}
        onMudar={(d) => { const v = arred(Math.max(0, atual + d)); onValor(v === 0 && vazio ? '' : fmtNumero(v)); }}>
        <input value={valor} onChange={(e) => onValor(e.target.value)} onFocus={(e) => e.target.select()} inputMode="decimal" maxLength={7}
          aria-label={rotulo} aria-invalid={ruim} placeholder={vazio || '0'}
          className={`w-14 h-11 bg-transparent text-center text-base font-bold tabular outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-primary/50 placeholder:text-sm placeholder:font-medium placeholder:text-muted-foreground ${ruim ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`} />
      </Passos>
    </div>
  );
}

const Rotulo = ({ children }: { children: ReactNode }) => <span className="block text-xs font-semibold text-muted-foreground mb-1.5">{children}</span>;

export default function DespensaEditor({ phone, item, iniciarContando, contagem, categorias, onFechar, onSalvo, onExcluido }: {
  phone: string; item: ItemDespensa; iniciarContando: boolean; contagem: boolean; categorias: string[];
  onFechar: () => void; onSalvo: (i: ItemDespensa) => void; onExcluido: (id: string) => void;
}) {
  // ⚠️ A foto de quando abriu: só vai pro servidor o que a pessoa MUDOU aqui
  // (senão salvar o nome desfaria a baixa que outra pessoa deu nesse meio-tempo).
  const [inicial] = useState(item);
  const contava = contado(inicial);
  const [nome, setNome] = useState(inicial.nome);
  const [categoria, setCategoria] = useState(inicial.categoria || SEM_CATEGORIA);
  const [contar, setContar] = useState(contava || iniciarContando);
  const [unidade, setUnidade] = useState(unidadeDe(inicial.unidade));
  const [qtd, setQtd] = useState(fmtNumero(contava ? Number(inicial.quantidade) : inicial.status === 'acabou' ? 0 : 1));
  // null = a pessoa ainda não escolheu: acompanha a quantidade digitada.
  const [minimoEsc, setMinimo] = useState<string | null>(contava ? fmtNumero(Number(inicial.minimo) || 0) : null);
  const [idealEsc, setIdeal] = useState<string | null>(contava ? (inicial.ideal ? fmtNumero(Number(inicial.ideal)) : '') : null);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState(false);
  const [erro, setErro] = useState('');
  const trava = useRef(false);
  const caixa = useRef<HTMLDivElement>(null);
  const titulo = useId();
  const fechar = useRef(onFechar);
  useEffect(() => { fechar.current = () => { if (!trava.current) onFechar(); }; }, [onFechar]);

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    caixa.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); fechar.current(); } };
    window.addEventListener('keydown', tecla, true);
    return () => { window.removeEventListener('keydown', tecla, true); document.body.style.overflow = rolagem; antes?.focus?.(); };
  }, []);

  const nQtd = lerNumero(qtd);
  const minimo = minimoEsc ?? fmtNumero(minimoPadrao(nQtd || 0, unidade));
  const nMin = lerNumero(minimo) ?? 0;
  const ideal = idealEsc ?? ((nQtd || 0) > nMin ? qtd : '');
  const nIdeal = lerNumero(ideal);
  const numerosOk = nQtd !== null && !Number.isNaN(nQtd) && !Number.isNaN(nMin) && !Number.isNaN(nIdeal);
  const uma = (n: number) => fmtQtd(n, unidade);
  // O que a lista vai pedir no momento em que o item entrar nela.
  const pedido = numerosOk ? quantoComprar({ quantidade: Math.min(nQtd, nMin), minimo: nMin, ideal: nIdeal, unidade }) : 0;

  async function enviar(fazer: () => Promise<void>, falha: string) {
    if (trava.current) return;
    trava.current = true; setSalvando(true); setErro('');
    try { await fazer(); } catch (e) { setErro((e as Error).message || falha); }
    finally { trava.current = false; setSalvando(false); }
  }

  function salvar(e: FormEvent) {
    e.preventDefault();
    const limpo = nome.replace(/\s+/g, ' ').trim();
    if (!limpo) { setErro('Digite o nome do item.'); return; }
    if (contar && !numerosOk) { setErro('Confira as quantidades: use só número, como 2 ou 1,5.'); return; }
    if (contar && nIdeal && nIdeal <= nMin) { setErro(`"Quero ter em casa" precisa ser mais que ${uma(nMin)}, a quantidade do aviso.`); return; }
    const body: Record<string, string | number | null> = {};
    if (limpo !== inicial.nome) body.nome = limpo;
    if (categoria !== (inicial.categoria || SEM_CATEGORIA)) body.categoria = categoria;
    if (contar) {
      if (!contava || nQtd !== Number(inicial.quantidade)) body.quantidade = nQtd;
      if (!contava || nMin !== (Number(inicial.minimo) || 0)) body.minimo = nMin;
      if (!contava || (nIdeal || null) !== (Number(inicial.ideal) || null)) body.ideal = nIdeal || null;
      if (!contava || unidade !== unidadeDe(inicial.unidade)) body.unidade = unidade;
    } else if (contava) body.quantidade = null;
    if (!Object.keys(body).length) { onFechar(); return; }
    enviar(async () => onSalvo(await api.grow.despensa.atualizar(item.id, { phone, ...body })), 'Não consegui salvar agora. Tente de novo.');
  }

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in sm:p-4" onClick={() => fechar.current()}>
      <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titulo} onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl border border-border/60 shadow-2xl max-h-[92dvh] flex flex-col outline-none">
        <div className="flex items-center gap-2 pl-5 pr-2 pt-3 pb-1 flex-shrink-0">
          <h3 id={titulo} className="flex-1 min-w-0 text-base font-bold text-foreground truncate">Editar item</h3>
          <button type="button" onClick={() => fechar.current()} aria-label="Fechar" className="w-11 h-11 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted"><X size={18} aria-hidden /></button>
        </div>

        <form onSubmit={salvar} className="flex flex-col min-h-0">
          <div className="px-5 pb-4 space-y-4 overflow-y-auto overscroll-contain">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0"><Rotulo>Nome</Rotulo>
                <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} className={CAMPO} /></label>
              <label className="block min-w-0"><Rotulo>Categoria</Rotulo>
                <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={CAMPO}>
                  {!categorias.includes(categoria) && <option value={categoria}>{categoria}</option>}
                  {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
                </select></label>
            </div>

            {contagem && (
              <div className="rounded-2xl p-3.5" style={{ border: '1px solid hsl(var(--border) / 0.7)' }}>
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-foreground">Contar a quantidade</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{contar ? 'A situação muda sozinha conforme você usa.' : 'Você marca Tem, Acabando ou Acabou.'}</p>
                  </div>
                  <Switch on={contar} onToggle={() => setContar((v) => !v)} label="Contar a quantidade deste item" />
                </div>
                {contar && (
                  <div className="mt-3.5 pt-3.5 border-t border-border/60 space-y-3">
                    <label className="flex items-center justify-between gap-3">
                      <span className="text-sm text-foreground">Medida</span>
                      <select value={unidade} onChange={(e) => setUnidade(e.target.value)} className={CAMPO} style={{ width: 148 }}>
                        {Object.entries(UNIDADES).map(([k, u]) => <option key={k} value={k}>{u.nome}</option>)}
                      </select>
                    </label>
                    <CampoNumero rotulo="Tenho agora" valor={qtd} onValor={setQtd} unidade={unidade} />
                    <CampoNumero rotulo="Avisar quando sobrar" valor={minimo} onValor={setMinimo} unidade={unidade} />
                    <CampoNumero rotulo="Quero ter em casa" valor={ideal} onValor={setIdeal} unidade={unidade} vazio="Livre" />
                    {numerosOk && (
                      <p className="text-xs text-muted-foreground leading-relaxed rounded-xl bg-muted/50 px-3 py-2.5">
                        {nMin > 0 ? `Com ${uma(nMin)} ou menos, entra na lista de compras` : 'Só entra na lista de compras quando acabar'}, pedindo {uma(pedido)}.
                        {statusDe(nQtd, nMin) !== 'tem' && ' Ao salvar, já entra.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            {erro && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{erro}</p>}
          </div>

          <div className="flex items-center gap-2 px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] border-t border-border/60 flex-shrink-0">
            {excluir ? (
              <>
                <button type="button" onClick={() => setExcluir(false)} disabled={salvando} className="flex-1 min-h-11 rounded-xl text-sm font-semibold text-foreground bg-muted hover:opacity-80">Voltar</button>
                <button type="button" disabled={salvando} className="flex-1 min-h-11 rounded-xl text-sm font-bold text-white bg-red-600 hover:opacity-90 disabled:opacity-60"
                  onClick={() => enviar(async () => { await api.grow.despensa.deletar(item.id, phone); onExcluido(item.id); }, 'Não consegui excluir agora. Tente de novo.')}>
                  {salvando ? 'Excluindo…' : 'Excluir item'}
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setExcluir(true)} aria-label={`Excluir ${inicial.nome}`} className="w-11 h-11 grid place-items-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex-shrink-0"><Trash2 size={17} aria-hidden /></button>
                <button type="submit" disabled={salvando} className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90 disabled:opacity-60">
                  {salvando && <Loader2 size={15} className="animate-spin" aria-hidden />} Salvar
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
