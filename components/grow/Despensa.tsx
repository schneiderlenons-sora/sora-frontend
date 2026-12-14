'use client';

// =============================================================================
// Aba Despensa (Grow › Casa) — com quantidade (sugestão do Heraldo, dez/2026).
//
// Cada item contado tem − e +. Quando sobra "pouca quantidade" (a pessoa
// escolhe quanto) ou acaba, ele entra sozinho na lista de compras pedindo o que
// falta; marcar como comprado devolve a quantidade pra cá.
//
// ⚠️ Os toques em − e + somam na tela na hora e vão JUNTOS pro servidor meio
// segundo depois (`useAjustes`). O servidor recebe a DIFERENÇA, nunca o total:
// duas pessoas da casa dando baixa ao mesmo tempo contam as duas.
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle, AlertTriangle, ArrowRight, Boxes, Check, ChevronRight, Loader2, Package,
  PackageCheck, PackageX, Plus, Search, ShoppingCart, X, type LucideIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import DespensaEditor, { CAMPO, Passos, SEM_CATEGORIA } from '@/components/grow/DespensaEditor';
import {
  arred, chave, comAjuste, contado, fmtNumero, fmtQtd, minimoPadrao, passoDe, quantoComprar,
  type ItemDespensa, type StatusDespensa,
} from '@/lib/despensa';

// Cor + ícone + rótulo: nunca a cor sozinha. `texto` é legível nos dois temas.
const STATUS: Record<StatusDespensa, { label: string; cor: string; texto: string; icon: LucideIcon }> = {
  tem:      { label: 'Tem',      cor: '#10b981', texto: 'text-emerald-700 dark:text-emerald-400', icon: PackageCheck },
  acabando: { label: 'Acabando', cor: '#f59e0b', texto: 'text-amber-700 dark:text-amber-400',     icon: AlertTriangle },
  acabou:   { label: 'Acabou',   cor: '#ef4444', texto: 'text-red-600 dark:text-red-400',         icon: PackageX },
};
const FUNDO = 'hsl(var(--bg-card) / 0.5)';
const BORDA = '1px solid hsl(var(--border) / 0.6)';
// [colunas que a categoria ocupa, colunas dentro dela], por número de itens.
const LARGURA: Record<number, [string, string]> = {
  1: ['', ''],
  2: ['lg:col-span-2', 'lg:grid-cols-2'],
  3: ['lg:col-span-2 xl:col-span-3', 'lg:grid-cols-2 xl:grid-cols-3'],
};
const FALHA = 'Não consegui salvar agora. Tente de novo.';

type Atualizar = (f: (antes: ItemDespensa[]) => ItemDespensa[]) => void;

/** Junta os toques em − e + de cada item e manda a soma. */
function useAjustes(phone: string, atualizar: Atualizar, aoGravar: () => void, aoFalhar: (m: string) => void) {
  const [pendentes, setPendentes] = useState<Record<string, number>>({});
  const soma = useRef<Record<string, number>>({});
  const relogios = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const emVoo = useRef(new Set<string>());
  const fns = useRef({ atualizar, aoGravar, aoFalhar });
  useEffect(() => { fns.current = { atualizar, aoGravar, aoFalhar }; });

  const enviar = useCallback(async (id: string) => {
    clearTimeout(relogios.current[id]);
    // Já indo: o laço abaixo pega o que chegar depois.
    if (!soma.current[id] || emVoo.current.has(id)) return;
    emVoo.current.add(id);
    try {
      while (soma.current[id]) {
        const delta = soma.current[id];
        const salvo = await api.grow.despensa.ajustar(id, { phone, delta });
        // As duas trocas no mesmo render: o número não pisca.
        soma.current[id] = arred(soma.current[id] - delta);
        fns.current.atualizar((l) => l.map((d) => (d.id === id ? { ...d, ...salvo } : d)));
        setPendentes({ ...soma.current });
      }
    } catch (e) {
      fns.current.aoFalhar((e as Error).message || FALHA);
    } finally {
      emVoo.current.delete(id);
      delete soma.current[id]; // na falha, a tela volta pro que está gravado
      setPendentes({ ...soma.current });
      fns.current.aoGravar();
    }
  }, [phone]);

  const mudar = useCallback((id: string, delta: number) => {
    soma.current[id] = arred((soma.current[id] || 0) + delta);
    setPendentes({ ...soma.current });
    clearTimeout(relogios.current[id]);
    relogios.current[id] = setTimeout(() => enviar(id), 500);
  }, [enviar]);

  // Trocou de aba, de página ou minimizou o app: manda já o que falta.
  useEffect(() => {
    const tudo = () => Object.keys(soma.current).forEach((id) => { if (soma.current[id]) enviar(id); });
    const aoEsconder = () => { if (document.visibilityState === 'hidden') tudo(); };
    document.addEventListener('visibilitychange', aoEsconder);
    return () => { document.removeEventListener('visibilitychange', aoEsconder); tudo(); };
  }, [enviar]);

  return { pendentes, mudar };
}

export default function Despensa({ phone, itens, atualizar, compras, contagem, categorias, aoMudar, onVerCompras }: {
  phone: string;
  itens: ItemDespensa[];
  atualizar: Atualizar;
  /** A lista de compras, pra dizer o que já está nela. */
  compras: { despensa_item_id?: string | null; comprado?: boolean }[];
  /** A contagem está liberada no servidor (migration 227)? */
  contagem: boolean;
  categorias: string[];
  /** Rebusca despensa e lista de compras, em silêncio. */
  aoMudar: () => void;
  onVerCompras: () => void;
}) {
  const [erro, setErro] = useState('');
  const [editando, setEditando] = useState<{ id: string; contar: boolean } | null>(null);
  const [busca, setBusca] = useState('');
  // ⚠️ O filtro guarda QUEM estava no estado quando a pessoa tocou: repor um
  // item não pode fazer o cartão sumir debaixo do dedo.
  const [filtro, setFiltro] = useState<{ status: StatusDespensa; ids: Set<string> } | null>(null);
  const { pendentes, mudar } = useAjustes(phone, atualizar, aoMudar, setErro);

  const lista = useMemo(() => itens.map((i) => comAjuste(i, pendentes[i.id])), [itens, pendentes]);
  const nAcabando = lista.filter((d) => d.status === 'acabando').length;
  const nAcabou = lista.filter((d) => d.status === 'acabou').length;
  const naLista = useMemo(() => new Set(compras.filter((c) => !c.comprado && c.despensa_item_id).map((c) => c.despensa_item_id)), [compras]);
  const listados = lista.filter((d) => d.status !== 'tem' && naLista.has(d.id)).length;

  const grupos = useMemo(() => {
    const b = chave(busca);
    const m = new Map<string, ItemDespensa[]>();
    for (const i of lista) {
      if ((filtro && !filtro.ids.has(i.id)) || (b && !chave(i.nome).includes(b))) continue;
      const c = i.categoria || SEM_CATEGORIA;
      m.set(c, [...(m.get(c) || []), i]);
    }
    // Ordem alfabética, e não por situação: o cartão não troca de lugar no toque.
    const ordem = (c: string) => { const i = categorias.indexOf(c); return i < 0 ? 99 : i; };
    return [...m].sort((x, y) => ordem(x[0]) - ordem(y[0]))
      .map(([c, l]) => [c, l.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'))] as const);
  }, [lista, filtro, busca, categorias]);

  const filtrar = (status: StatusDespensa | null) => setFiltro(!status || filtro?.status === status ? null
    : { status, ids: new Set(lista.filter((d) => d.status === status).map((d) => d.id)) });

  async function mudarStatus(item: ItemDespensa, status: StatusDespensa) {
    if (item.status === status) return;
    const trocar = (s: StatusDespensa) => atualizar((l) => l.map((d) => (d.id === item.id ? { ...d, status: s } : d)));
    setErro('');
    trocar(status);
    try { await api.grow.despensa.atualizar(item.id, { phone, status }); }
    catch (e) { trocar(item.status); setErro((e as Error).message || FALHA); }
    aoMudar();
  }

  const aberto = editando ? lista.find((i) => i.id === editando.id) : undefined;

  return (
    <div className="space-y-4">
      {erro && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl bg-red-50 dark:bg-red-950/30 pl-4 pr-1 py-1" style={{ border: '1px solid color-mix(in srgb, #ef4444 35%, transparent)' }}>
          <AlertCircle size={16} aria-hidden className="text-red-600 dark:text-red-400 flex-shrink-0" />
          <p className="flex-1 min-w-0 py-2 text-sm text-red-700 dark:text-red-300">{erro}</p>
          <button type="button" onClick={() => setErro('')} aria-label="Fechar aviso" className="w-11 h-11 grid place-items-center rounded-xl text-red-600 dark:text-red-400 flex-shrink-0"><X size={16} aria-hidden /></button>
        </div>
      )}

      {lista.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3" role="group" aria-label="Filtrar a despensa">
          <Filtro icon={Boxes} label="Todos" valor={lista.length} cor="hsl(var(--primary))" ativo={!filtro} onClick={() => filtrar(null)} />
          <Filtro icon={AlertTriangle} label="Acabando" valor={nAcabando} cor={STATUS.acabando.cor} ativo={filtro?.status === 'acabando'} onClick={() => filtrar('acabando')} />
          <Filtro icon={PackageX} label="Acabou" valor={nAcabou} cor={STATUS.acabou.cor} ativo={filtro?.status === 'acabou'} onClick={() => filtrar('acabou')} />
        </div>
      )}

      <Adicionar phone={phone} contagem={contagem} categorias={categorias} lista={lista}
        onCriado={(novo) => { atualizar((l) => [novo, ...l]); setFiltro(null); setBusca(''); setErro(''); aoMudar(); }}
        onSomar={(i, q) => mudar(i.id, q)} onAbrir={(i) => setEditando({ id: i.id, contar: false })} />

      {listados > 0 && (
        <button type="button" onClick={onVerCompras}
          className="w-full flex items-center gap-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 p-3 text-left transition-transform active:scale-[0.99]"
          style={{ border: '1px solid color-mix(in srgb, #f59e0b 35%, transparent)' }}>
          <span className="w-10 h-10 rounded-xl grid place-items-center flex-shrink-0 bg-amber-500/20"><ShoppingCart size={17} aria-hidden className="text-amber-700 dark:text-amber-400" /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold text-foreground">{listados === 1 ? '1 item está' : `${listados} itens estão`} na lista de compras</span>
            <span className="block text-xs text-muted-foreground mt-0.5">Ao marcar como comprado, volta pra despensa.</span>
          </span>
          <ArrowRight size={16} aria-hidden className="text-amber-700 dark:text-amber-400 flex-shrink-0" />
        </button>
      )}

      {lista.length === 0 ? (
        <div className="rounded-3xl py-12 flex flex-col items-center text-center px-6 bg-muted/10" style={{ border: '1px dashed hsl(var(--border))' }}>
          <span className="w-16 h-16 rounded-2xl grid place-items-center mb-4 bg-primary/10"><Package size={26} aria-hidden className="text-primary" /></span>
          <p className="text-base font-bold text-foreground">Despensa vazia</p>
          <p className="text-sm text-muted-foreground mt-1.5 max-w-md leading-relaxed">
            {contagem
              ? 'Cadastre o que tem em casa e quantos, como 5 pastas de dente. Pegou uma? Toque no −. Quando sobrar pouco, o item vai sozinho pra lista de compras.'
              : 'Cadastre o que você sempre tem em casa. Quando acabar, marque "Acabou" e o item vai pra lista de compras.'}
          </p>
        </div>
      ) : (
        <>
          {lista.length > 8 && (
            <div className="relative">
              <Search size={16} aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar na despensa" placeholder="Buscar na despensa"
                className={CAMPO} style={{ paddingLeft: 40 }} />
            </div>
          )}
          {grupos.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {busca ? `Nada com "${busca}" na despensa.` : filtro?.status === 'acabou' ? 'Nada acabou por aqui.' : 'Nada acabando por aqui.'}
            </p>
          )}
          {/* Categoria de 1 ou 2 itens divide a linha com a vizinha na tela larga. */}
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-x-2.5 gap-y-5">
            {grupos.map(([cat, l]) => (
              <section key={cat} aria-label={cat} className={`min-w-0 ${LARGURA[Math.min(l.length, 3)][0]}`}>
                <h3 className="text-xs font-bold text-muted-foreground mb-2 px-1">{cat}</h3>
                <ul className={`grid grid-cols-1 gap-2.5 ${LARGURA[Math.min(l.length, 3)][1]}`}>
                  {l.map((item) => (
                    <li key={item.id} className="min-w-0">
                      <Cartao item={item} naLista={naLista.has(item.id)} podeContar={contagem}
                        onMudar={(d) => { setErro(''); mudar(item.id, d); }} onStatus={(s) => mudarStatus(item, s)}
                        onAbrir={(contar) => setEditando({ id: item.id, contar })} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      {aberto && (
        <DespensaEditor key={aberto.id} phone={phone} item={aberto} iniciarContando={!!editando?.contar} contagem={contagem} categorias={categorias}
          onFechar={() => setEditando(null)}
          onSalvo={(novo) => { atualizar((l) => l.map((d) => (d.id === novo.id ? { ...d, ...novo } : d))); setEditando(null); aoMudar(); }}
          onExcluido={(id) => { atualizar((l) => l.filter((d) => d.id !== id)); setEditando(null); aoMudar(); }} />
      )}
    </div>
  );
}

/** O resumo também filtra. */
function Filtro({ icon: Icon, label, valor, cor, ativo, onClick }: { icon: LucideIcon; label: string; valor: number; cor: string; ativo: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo}
      className="min-w-0 rounded-2xl backdrop-blur-xl px-2.5 py-2.5 sm:px-4 sm:py-3 text-left transition-colors"
      style={{ background: FUNDO, border: ativo ? `1px solid ${cor}` : BORDA }}>
      <span className="flex items-center gap-1 sm:gap-1.5 text-xs font-semibold text-muted-foreground"><Icon size={13} aria-hidden style={{ color: cor }} className="flex-shrink-0" /> <span className="truncate">{label}</span></span>
      <span className="block text-2xl font-bold tabular tracking-tight text-foreground leading-tight mt-0.5">{valor}</span>
    </button>
  );
}

function Cartao({ item, naLista, podeContar, onMudar, onStatus, onAbrir }: {
  item: ItemDespensa; naLista: boolean; podeContar: boolean;
  onMudar: (d: number) => void; onStatus: (s: StatusDespensa) => void; onAbrir: (contar: boolean) => void;
}) {
  const st = STATUS[item.status] || STATUS.tem;
  const temConta = contado(item);
  const q = Number(item.quantidade) || 0;
  const falta = item.status !== 'tem';
  const passo = passoDe(item.unidade);
  // A barra enche até o que a pessoa quer ter em casa.
  const cheio = Math.max(Number(item.ideal) || 0, q, (Number(item.minimo) || 0) + passo);
  const compra = falta && naLista ? (temConta ? `${fmtQtd(quantoComprar(item), item.unidade)} na lista` : 'Na lista') : '';

  return (
    <article className="h-full flex flex-col rounded-2xl backdrop-blur-xl transition-colors"
      style={{ background: FUNDO, border: falta ? `1px solid color-mix(in srgb, ${st.cor} 40%, transparent)` : BORDA }}>
      <div className="flex items-center gap-2 p-2.5 pl-3.5">
        <button type="button" onClick={() => onAbrir(false)} aria-label={`Editar ${item.nome}`} className="group flex-1 min-w-0 min-h-11 text-left rounded-lg">
          <span className="flex items-center gap-1">
            <span className="text-sm font-bold text-foreground leading-snug line-clamp-2 break-words min-w-0">{item.nome}</span>
            <ChevronRight size={14} aria-hidden className="text-muted-foreground/60 flex-shrink-0 transition-transform group-hover:translate-x-0.5" />
          </span>
          {(temConta || falta) && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mt-0.5 text-muted-foreground">
              {falta ? <span className={`inline-flex items-center gap-1 font-semibold ${st.texto}`}><st.icon size={12} aria-hidden /> {st.label}</span>
                : Number(item.minimo) > 0 ? `Avisa quando sobrar ${fmtNumero(Number(item.minimo))}` : 'Avisa quando acabar'}
              {compra && <span className="inline-flex items-center gap-1"><ShoppingCart size={11} aria-hidden /> {compra}</span>}
            </span>
          )}
        </button>
        {temConta && (
          <Passos valor={q} unidade={item.unidade} nome={`Quantidade de ${item.nome}`} onMudar={onMudar}
            menos={`Usei ${fmtQtd(passo, item.unidade)} de ${item.nome}`} mais={`Somar ${fmtQtd(passo, item.unidade)} de ${item.nome}`} />
        )}
      </div>

      {temConta ? (
        <div aria-hidden className="mt-auto mx-3.5 mb-3 h-1 rounded-full overflow-hidden bg-muted">
          <div className="h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${Math.min(100, (q / cheio) * 100)}%`, background: st.cor }} />
        </div>
      ) : (
        <div className="px-2.5 pb-2">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/50" role="group" aria-label={`Situação de ${item.nome}`}>
            {(Object.keys(STATUS) as StatusDespensa[]).map((s) => {
              const Icon = STATUS[s].icon, ativo = item.status === s;
              return (
                <button key={s} type="button" onClick={() => onStatus(s)} aria-pressed={ativo}
                  className={`min-h-11 flex items-center justify-center gap-1 rounded-lg text-xs font-bold transition-colors ${ativo ? `bg-card shadow-sm ${STATUS[s].texto}` : 'text-muted-foreground hover:text-foreground'}`}>
                  <Icon size={13} aria-hidden className="flex-shrink-0" /> {STATUS[s].label}
                </button>
              );
            })}
          </div>
          {podeContar && (
            <button type="button" onClick={() => onAbrir(true)} className="mt-1 min-h-11 w-full rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors">
              Contar a quantidade
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/** Cadastro rápido: nome, quantos, Enter. O resto se ajusta tocando no item. */
function Adicionar({ phone, contagem, categorias, lista, onCriado, onSomar, onAbrir }: {
  phone: string; contagem: boolean; categorias: string[]; lista: ItemDespensa[];
  onCriado: (i: ItemDespensa) => void; onSomar: (i: ItemDespensa, q: number) => void; onAbrir: (i: ItemDespensa) => void;
}) {
  const [nome, setNome] = useState('');
  const [qtd, setQtd] = useState(1);
  const [categoria, setCategoria] = useState(SEM_CATEGORIA);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [feito, setFeito] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const trava = useRef(false);

  const limpo = nome.replace(/\s+/g, ' ').trim();
  // "Café" já está lá: oferecer somar, em vez de criar um segundo café.
  const repetido = limpo ? lista.find((i) => chave(i.nome) === chave(limpo)) : undefined;
  const soma = repetido && contado(repetido) ? repetido : undefined;

  useEffect(() => {
    if (!feito) return;
    const t = setTimeout(() => setFeito(''), 3000);
    return () => clearTimeout(t);
  }, [feito]);

  function pronto(msg: string) { setFeito(msg); setNome(''); setQtd(1); campo.current?.focus(); }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!limpo || trava.current) return;
    if (soma) { if (qtd > 0) { onSomar(soma, qtd); pronto(`Somei ${fmtQtd(qtd, soma.unidade)} em ${soma.nome}.`); } return; }
    if (repetido) { onAbrir(repetido); return; }
    trava.current = true; setEnviando(true); setErro('');
    try {
      onCriado(await api.grow.despensa.adicionar({
        phone, nome: limpo, categoria, ...(contagem ? { quantidade: qtd, minimo: minimoPadrao(qtd), unidade: 'un' } : {}),
      }));
      pronto(`${limpo} está na despensa.`);
    } catch (x) { setErro((x as Error).message || 'Não consegui adicionar agora. Tente de novo.'); }
    finally { trava.current = false; setEnviando(false); }
  }

  // No celular, o resto do cadastro só aparece quando a pessoa começa a digitar:
  // no dia a dia, o que ela quer ver primeiro é a lista.
  const recolhido = !limpo && lista.length > 0 ? 'max-lg:hidden' : '';
  const aviso = repetido ? `${repetido.nome} já está na despensa${soma ? `, com ${fmtQtd(Number(soma.quantidade), soma.unidade)}` : ''}.` : '';

  return (
    <form onSubmit={salvar} className="rounded-2xl backdrop-blur-xl p-3 sm:p-4" style={{ background: FUNDO, border: BORDA }}>
      <div className={`grid gap-2.5 items-center ${contagem ? 'grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_200px_auto_auto]' : 'grid-cols-1 lg:grid-cols-[minmax(0,1fr)_200px_auto]'}`}>
        <div className={`relative ${contagem ? 'col-span-2 lg:col-span-1' : ''}`}>
          <Plus size={16} aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary pointer-events-none" />
          <input ref={campo} value={nome} onChange={(e) => { setNome(e.target.value); setErro(''); }} maxLength={80} autoComplete="off" enterKeyHint="done"
            aria-label="Nome do item" placeholder="Adicionar na despensa" className={CAMPO} style={{ paddingLeft: 40 }} />
        </div>
        <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria" className={`${CAMPO} min-w-0 ${recolhido}`}>
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {contagem && (
          <div className={recolhido}>
            <Passos valor={qtd} unidade={soma ? soma.unidade : 'un'} nome="Quantos tem em casa" menos="Um a menos" mais="Um a mais"
              onMudar={(d) => setQtd((v) => arred(Math.max(0, v + d)))} />
          </div>
        )}
        <button type="submit" disabled={!limpo || enviando || (!!soma && qtd <= 0)}
          className={`min-h-11 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90 disabled:opacity-50 transition-opacity ${contagem ? 'col-span-2 lg:col-span-1' : ''} ${recolhido}`}>
          {enviando ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Plus size={15} aria-hidden />}
          {soma ? `Somar ${fmtNumero(qtd)}` : repetido ? 'Abrir item' : 'Adicionar'}
        </button>
      </div>
      <p aria-live="polite" className={`text-xs leading-snug ${erro || aviso || feito ? 'mt-2.5' : ''} ${erro ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
        {erro || aviso || (feito && <span className="inline-flex items-center gap-1.5"><Check size={13} aria-hidden className="text-emerald-600 dark:text-emerald-400" /> {feito}</span>)}
      </p>
    </form>
  );
}
