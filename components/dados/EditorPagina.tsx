'use client';

// Editor de uma PÁGINA do Drive (migration 222): um documento em blocos, um por
// linha (texto, título, checklist, lista, destaque, divisória), que pode ter
// outras páginas dentro. As contas são puras, em lib/paginas.ts (eval:paginas).
//
// ⚠️ Cada linha é um <textarea>, não um contentEditable: no teclado do Android o
//    contentEditable perde e duplica texto. Enter e atalhos são lidos do TEXTO
//    que ficou (`digitar`), porque lá o `keydown` não diz qual tecla foi.
// ⚠️ Salva sozinho, em FILA (nunca duas gravações juntas), como o EditorNota. A
//    gravação leva a `versao`: se a página mudou em outro aparelho, o servidor
//    responde 409 e a pessoa escolhe com qual ficar. Nada é trocado calado.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, CloudOff, Copy, CornerUpRight, FilePlus2, Heading1, Heading2,
  List, ListChecks, ListOrdered, Loader2, Minus, MoreHorizontal, Pin, Quote, SmilePlus, Trash2, Type,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useConfirmar } from '@/contexts/ConfirmContext';
import {
  type Bloco, type Foco, type Pagina, type PaginaItem, type TipoBloco, ICONES, bloco, caminho, colar, descendentes, destinos,
  digitar, emTexto, filhas, mover, nomeDe, numeracao, progresso, remover, semConteudo, trocarTipo, voltar,
} from '@/lib/paginas';
import LinhaPagina, { CampoQueCresce, type AcoesLinha } from './LinhaPagina';

type Status = 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito';
type Valores = { titulo: string; icone: string | null; blocos: Bloco[] };
const ESPERA_MS = 800;
const RECUO = 'sm:ml-[3.25rem]'; // alinha com o título, que vem depois do ícone

const FERRAMENTAS: { t: TipoBloco; nome: string; Icon: typeof Type }[] = [
  { t: 'p', nome: 'Texto', Icon: Type }, { t: 'h1', nome: 'Título', Icon: Heading1 }, { t: 'h2', nome: 'Subtítulo', Icon: Heading2 },
  { t: 'todo', nome: 'Checklist', Icon: ListChecks }, { t: 'li', nome: 'Lista', Icon: List }, { t: 'ol', nome: 'Numerada', Icon: ListOrdered },
  { t: 'quote', nome: 'Destaque', Icon: Quote }, { t: 'hr', nome: 'Divisória', Icon: Minus },
];

type Eventos = {
  onMudou: (p: Pagina) => void;
  onApagada: (id: string) => void;
  onNovaDentro: (paiId: string) => Promise<void>;
  onAbrir: (id: string) => void;
  onFechar: () => void;
};

export default function EditorPagina({ id, inicial, todas, ...eventos }: Eventos & {
  id: string;
  /** A página recém-criada já vem inteira; as outras o editor busca. */
  inicial: Pagina | null;
  todas: PaginaItem[];
}) {
  const [pagina, setPagina] = useState<Pagina | null>(inicial);
  const [falha, setFalha] = useState('');
  const [vez, setVez] = useState(0);
  useEffect(() => {
    if (inicial) return;
    let vivo = true;
    api.dados.paginas.abrir(id).then(
      (p) => { if (vivo) { setPagina(p); setFalha(''); } },
      (e) => { if (vivo) setFalha(e?.status === 404 ? 'Esta página não existe mais.' : 'Não consegui abrir esta página agora. Ela continua salva.'); },
    );
    return () => { vivo = false; };
  }, [id, inicial, vez]);

  // Com o teclado do celular aberto, o painel ocupa só o que sobra da tela: a
  // barra de formatos fica logo acima dele, e não escondida atrás.
  const [area, setArea] = useState<{ h: number; topo: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const medir = () => setArea(window.innerWidth < 640 && vv.height < window.innerHeight - 80 ? { h: vv.height, topo: vv.offsetTop } : null);
    vv.addEventListener('resize', medir);
    vv.addEventListener('scroll', medir);
    return () => { vv.removeEventListener('resize', medir); vv.removeEventListener('scroll', medir); };
  }, []);
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = antes; };
  }, []);

  return createPortal(
    // z-[70]: acima do menu do painel (z-60) e abaixo da confirmação (z-80), que abre por cima.
    <div className="fixed inset-0 z-[70] flex sm:items-center sm:justify-center sm:p-6 bg-black/50 backdrop-blur-sm animate-fade-in">
      <div role="dialog" aria-modal="true" aria-label="Página"
           className="relative flex flex-col w-full h-[100dvh] sm:h-[90vh] sm:max-w-3xl bg-card sm:rounded-3xl sm:border border-border shadow-2xl overflow-hidden"
           style={area ? { height: area.h, marginTop: area.topo } : { paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {pagina ? <Corpo key={pagina.id} pagina={pagina} todas={todas} {...eventos} /> : (
          <>
            <div className="flex items-center px-2 h-14 border-b border-border/60">
              <button onClick={eventos.onFechar} className="h-11 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:bg-muted">
                <ArrowLeft size={18} aria-hidden /> Páginas
              </button>
            </div>
            {falha ? (
              <div className="p-8 text-center" role="alert">
                <p className="text-sm text-foreground">{falha}</p>
                <button onClick={() => { setFalha(''); setVez((v) => v + 1); }} className="mt-4 h-11 px-4 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">Tentar de novo</button>
              </div>
            ) : (
              <div className="p-6 sm:px-12 space-y-4" aria-busy="true" aria-label="Abrindo a página">
                <div className="h-9 w-2/3 rounded-lg bg-muted/60 animate-pulse" />
                {[80, 95, 60].map((w) => <div key={w} className="h-5 rounded bg-muted/40 animate-pulse" style={{ width: `${w}%` }} />)}
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Corpo({ pagina, todas, onMudou, onApagada, onNovaDentro, onAbrir, onFechar }: Eventos & { pagina: Pagina; todas: PaginaItem[] }) {
  const confirmar = useConfirmar();
  const id = pagina.id;
  const trilha = caminho(todas, id);
  const mae = trilha.at(-1) || null;
  const [v, setV] = useState<Valores>(() => ({ titulo: pagina.titulo, icone: pagina.icone, blocos: pagina.blocos.length ? pagina.blocos : [bloco()] }));
  const [fixada, setFixada] = useState(pagina.fixada);
  const [status, setStatus] = useState<Status>('salvo');
  const [erro, setErro] = useState('');
  const [deLa, setDeLa] = useState<Pagina | null>(null);
  const [painel, setPainel] = useState<'' | 'menu' | 'icone' | 'mover'>('');
  const [destino, setDestino] = useState('');
  const [saindo, setSaindo] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [ativo, setAtivo] = useState<string | null>(null);
  const [apagado, setApagado] = useState<{ b: Bloco; i: number } | null>(null);

  const valores = useRef(v);
  const ultimo = useRef(JSON.stringify(v));
  const versao = useRef(pagina.versao);
  const fila = useRef<Promise<boolean>>(Promise.resolve(true));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const foco = useRef<Foco | null>(null);
  const campos = useRef(new Map<string, HTMLElement>());
  const mudouRef = useRef(onMudou);
  useEffect(() => { mudouRef.current = onMudou; }, [onMudou]);

  // ── Gravação ─────────────────────────────────────────────────────────────
  const pararTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const salvar = useCallback((): Promise<boolean> => {
    pararTimer();
    fila.current = fila.current.then(async () => {
      const snap = JSON.stringify(valores.current);
      if (snap === ultimo.current) { setStatus((s) => (s === 'conflito' ? s : 'salvo')); return true; }
      setStatus('salvando');
      try {
        const r = await api.dados.paginas.editar(id, { ...valores.current, versao: versao.current });
        versao.current = r.versao;
        ultimo.current = snap;
        mudouRef.current(r);
        setErro(''); setDeLa(null);
        setStatus(JSON.stringify(valores.current) === snap ? 'salvo' : 'pendente');
        return true;
      } catch (e) {
        const x = e as Error & { status?: number; body?: { atual?: Pagina } };
        if (x.status === 409 && x.body?.atual) { setDeLa(x.body.atual); setStatus('conflito'); return false; }
        setStatus('erro');
        setErro(x.status === 404 ? 'Esta página foi apagada em outro aparelho. Copie o texto antes de sair.' : x.message || 'Não consegui salvar agora.');
        return false;
      }
    });
    return fila.current;
  }, [id]);

  const mudar = useCallback((p: Partial<Valores>, f?: Foco) => {
    valores.current = { ...valores.current, ...p };
    if (f) foco.current = f;
    setV(valores.current);
    setStatus((s) => (s === 'conflito' ? s : 'pendente'));
    pararTimer();
    timer.current = setTimeout(() => void salvar(), ESPERA_MS);
  }, [salvar]);

  /** Fixar e mover: pela fila, pra não cruzar com uma gravação do texto. */
  const mudarLugar = (p: { fixada?: boolean; pai_id?: string | null }) => {
    const antes = fixada;
    if (p.fixada !== undefined) setFixada(p.fixada);
    fila.current = fila.current.then(async (ok) => {
      try { const r = await api.dados.paginas.editar(id, p); mudouRef.current(r); setErro(''); }
      catch (e) { setFixada(antes); setErro((e as Error).message || 'Não consegui agora. Tente de novo.'); }
      return ok;
    });
  };

  function ficarCom(qual: 'minha' | 'de_la') {
    if (!deLa) return;
    versao.current = deLa.versao;
    setDeLa(null);
    if (qual === 'minha') { setStatus('pendente'); void salvar(); return; }
    const x = { titulo: deLa.titulo, icone: deLa.icone, blocos: deLa.blocos.length ? deLa.blocos : [bloco()] };
    pararTimer();
    valores.current = x;
    ultimo.current = JSON.stringify(x);
    setV(x); setStatus('salvo');
    mudouRef.current(deLa);
  }

  // ── Linhas ───────────────────────────────────────────────────────────────
  // O cursor vai pra onde a edição mandou, depois de a linha existir na tela.
  useLayoutEffect(() => {
    const f = foco.current;
    if (!f) return;
    foco.current = null;
    const el = campos.current.get(f.id);
    el?.focus();
    if (el instanceof HTMLTextAreaElement) el.setSelectionRange(f.pos, f.pos);
  }, [v.blocos]);

  const acoes = useMemo<AcoesLinha>(() => {
    const l = () => valores.current.blocos;
    return {
      ref: (bid, el) => { if (el) campos.current.set(bid, el); else campos.current.delete(bid); },
      foco: (bid) => { setAtivo(bid); setPainel(''); },
      digitou: (bid, x) => { const r = digitar(l(), bid, x); mudar({ blocos: r.blocos }, r.foco); },
      marcou: (bid) => mudar({ blocos: l().map((b) => (b.id === bid ? { ...b, f: !b.f } : b)) }),
      colou: (bid, ini, fim, t) => { const r = colar(l(), bid, ini, fim, t); mudar({ blocos: r.blocos }, r.foco); },
      voltou: (bid) => { const r = voltar(l(), bid); if (r) mudar({ blocos: r.blocos }, r.foco); return !!r; },
      vizinho: (bid, passo) => {
        const alvo = l()[l().findIndex((b) => b.id === bid) + passo];
        const el = alvo && campos.current.get(alvo.id);
        if (!el) return false;
        el.focus();
        if (el instanceof HTMLTextAreaElement) { const p = passo < 0 ? el.value.length : 0; el.setSelectionRange(p, p); }
        return true;
      },
      apagou: (bid) => {
        const i = l().findIndex((b) => b.id === bid), b = l()[i];
        if (!b) return;
        const r = remover(l(), bid);
        mudar({ blocos: r.blocos }, r.foco);
        if (b.t === 'hr' || b.x.trim()) setApagado({ b, i });
      },
    };
  }, [mudar]);

  useEffect(() => {
    if (!apagado) return;
    const t = setTimeout(() => setApagado(null), 7000);
    return () => clearTimeout(t);
  }, [apagado]);
  function desfazer() {
    if (!apagado) return;
    const n = [...valores.current.blocos];
    n.splice(apagado.i, 0, apagado.b);
    mudar({ blocos: n }, { id: apagado.b.id, pos: apagado.b.x.length });
    setApagado(null);
  }

  /** A linha em que a barra mexe: a que tem o cursor, ou a última. */
  const alvo = v.blocos.find((b) => b.id === ativo) || v.blocos[v.blocos.length - 1];
  const cursor = () => { const el = campos.current.get(alvo.id); return el instanceof HTMLTextAreaElement ? el.selectionStart : 0; };
  const aplicarTipo = (t: TipoBloco) => { const r = trocarTipo(v.blocos, alvo.id, t, cursor()); mudar({ blocos: r.blocos }, r.foco); };
  const moverLinha = (passo: -1 | 1) => { const n = mover(v.blocos, alvo.id, passo); if (n !== v.blocos) mudar({ blocos: n }, { id: alvo.id, pos: cursor() }); };
  function escreverNoFim() {
    const u = v.blocos[v.blocos.length - 1];
    if (u.t === 'p' && !u.x) { campos.current.get(u.id)?.focus(); return; }
    const n = bloco();
    mudar({ blocos: [...v.blocos, n] }, { id: n.id, pos: 0 });
  }

  // ── Sair ─────────────────────────────────────────────────────────────────
  /** Salva e sai. Se não salvou, fica e diz o porquê; `forcar` sai assim mesmo. */
  const sair = async (para: () => void, forcar = false) => {
    if (saindo) return;
    setSaindo(true);
    const ok = await salvar();
    if (!ok && !forcar) { setSaindo(false); return; }
    para();
  };

  const subir = (forcar = false) => sair(() => {
    const x = valores.current;
    // Página que ficou sem nada não vira entulho na lista.
    if (!forcar && semConteudo(x.titulo, x.blocos) && !filhas(todas, id).length) {
      api.dados.paginas.deletar(id).then(() => onApagada(id), () => { /* fica vazia; dá pra apagar depois */ });
    }
    if (mae) onAbrir(mae.id); else onFechar();
  }, forcar);
  const subirRef = useRef(subir);
  useEffect(() => { subirRef.current = subir; });

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="alertdialog"]')) return;
      if (e.key === 'Escape') { e.preventDefault(); if (painel) setPainel(''); else void subirRef.current(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void salvar(); }
    };
    // Trocou de app no celular: grava já, o navegador pode encerrar a aba.
    const escondeu = () => { if (document.visibilityState === 'hidden') void salvar(); };
    const fechandoAba = (e: BeforeUnloadEvent) => { if (JSON.stringify(valores.current) !== ultimo.current) e.preventDefault(); };
    window.addEventListener('keydown', tecla);
    document.addEventListener('visibilitychange', escondeu);
    window.addEventListener('beforeunload', fechandoAba);
    return () => {
      window.removeEventListener('keydown', tecla);
      document.removeEventListener('visibilitychange', escondeu);
      window.removeEventListener('beforeunload', fechandoAba);
    };
  }, [painel, salvar]);

  async function apagar() {
    setPainel('');
    const n = descendentes(todas, id).length;
    const dentroDela = n === 0 ? '' : n === 1 ? 'A página que está dentro dela também será apagada. ' : `As ${n} páginas que estão dentro dela também serão apagadas. `;
    if (!(await confirmar({ titulo: 'Apagar esta página?', mensagem: `${dentroDela}Não dá para desfazer.`, confirmar: 'Apagar', perigo: true }))) return;
    pararTimer();
    await fila.current;
    try { await api.dados.paginas.deletar(id); onApagada(id); if (mae) onAbrir(mae.id); else onFechar(); }
    catch (e) { setErro((e as Error).message || 'Não consegui apagar agora.'); }
  }
  async function copiar() {
    setPainel('');
    try { await navigator.clipboard.writeText(emTexto(v.titulo, v.blocos)); setCopiado(true); setTimeout(() => setCopiado(false), 1800); }
    catch { setErro('O navegador não deixou copiar.'); }
  }
  function novaDentro() {
    void sair(() => { onNovaDentro(id).catch((e) => { setErro(e?.message || 'Não consegui criar agora.'); setSaindo(false); }); });
  }

  const nums = useMemo(() => numeracao(v.blocos), [v.blocos]);
  const prog = progresso(v.blocos);
  const dentro = filhas(todas, id);
  const botaoTopo = 'w-11 h-11 rounded-xl grid place-items-center text-muted-foreground hover:bg-muted hover:text-foreground';
  const itemMenu = 'w-full min-h-11 px-3 rounded-lg flex items-center gap-2.5 text-sm font-medium text-left hover:bg-muted';
  const botaoLinha = 'w-11 h-14 grid place-items-center text-muted-foreground hover:text-foreground disabled:opacity-30';
  // Tocar na barra não pode tirar o cursor da linha (nem fechar o teclado).
  const segura = { onPointerDown: (e: React.PointerEvent) => e.preventDefault(), onMouseDown: (e: React.MouseEvent) => e.preventDefault() };

  return (
    <>
      {/* ── Topo ── */}
      <div className="relative flex items-center gap-1 px-2 sm:px-3 h-14 border-b border-border/60 flex-shrink-0">
        <button onClick={() => void subir()} disabled={saindo}
                className="h-11 px-2.5 min-w-0 max-w-[45%] rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60">
          <ArrowLeft size={18} className="flex-shrink-0" aria-hidden /> <span className="truncate">{mae ? nomeDe(mae) : 'Páginas'}</span>
        </button>
        <span className="ml-1 text-xs inline-flex items-center gap-1.5 text-muted-foreground whitespace-nowrap" aria-live="polite">
          {copiado ? <><Check size={13} className="text-primary" aria-hidden /> Copiado</>
            : status === 'salvando' || saindo ? <><Loader2 size={12} className="animate-spin" aria-hidden /> Salvando…</>
              : status === 'pendente' ? 'Editando…'
                : status === 'salvo' ? <><Check size={13} className="text-primary" aria-hidden /> Salvo</>
                  : <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400"><CloudOff size={13} aria-hidden /> Não salvou</span>}
        </span>
        <div className="ml-auto flex items-center">
          <button onClick={() => mudarLugar({ fixada: !fixada })} aria-pressed={fixada} title={fixada ? 'Desafixar' : 'Fixar no topo'}
                  aria-label={fixada ? 'Desafixar página' : 'Fixar página no topo'} className={botaoTopo}>
            <Pin size={17} fill={fixada ? 'currentColor' : 'none'} style={fixada ? { color: 'hsl(var(--primary))' } : undefined} aria-hidden />
          </button>
          <button onClick={() => setPainel((p) => (p === 'menu' ? '' : 'menu'))} aria-expanded={painel === 'menu'} aria-label="Mais opções" className={botaoTopo}>
            <MoreHorizontal size={19} aria-hidden />
          </button>
        </div>
        {painel === 'menu' && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setPainel('')} aria-hidden />
            <div className="absolute right-2 top-[3.25rem] z-20 w-64 rounded-xl border border-border bg-card shadow-xl p-1.5">
              <button className={`${itemMenu} text-foreground`} onClick={() => void copiar()}><Copy size={16} aria-hidden /> Copiar o texto</button>
              <button className={`${itemMenu} text-foreground`} onClick={() => { setDestino(mae?.id || ''); setPainel('mover'); }}><CornerUpRight size={16} aria-hidden /> Mover para outra página</button>
              <button className={`${itemMenu} text-red-600 dark:text-red-400`} onClick={() => void apagar()}><Trash2 size={16} aria-hidden /> Apagar página</button>
            </div>
          </>
        )}
      </div>

      {/* ── Avisos e o "mover" ── */}
      {painel === 'mover' && (
        <div className="px-4 sm:px-12 py-4 border-b border-border/60 bg-muted/30">
          <label htmlFor="pag-destino" className="block text-sm font-semibold text-foreground mb-1.5">Colocar esta página dentro de</label>
          <select id="pag-destino" value={destino} onChange={(e) => setDestino(e.target.value)} className="input w-full">
            <option value="">Nenhuma (fica na lista de páginas)</option>
            {destinos(todas, id).map(({ pagina: p, nivel }) => (
              <option key={p.id} value={p.id}>{'   '.repeat(nivel)}{p.icone ? `${p.icone} ` : ''}{nomeDe(p)}</option>
            ))}
          </select>
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => setPainel('')} className="h-11 px-4 rounded-xl text-sm font-semibold text-foreground hover:bg-muted">Cancelar</button>
            <button disabled={destino === (mae?.id || '')} onClick={() => { setPainel(''); mudarLugar({ pai_id: destino || null }); }}
                    className="h-11 px-5 rounded-xl text-sm font-bold text-white bg-primary disabled:opacity-50">Mover</button>
          </div>
        </div>
      )}
      {status === 'conflito' && deLa && (
        <div className="px-4 sm:px-12 py-3 bg-amber-500/10 border-b border-amber-500/30" role="alert">
          <p className="text-sm text-foreground"><b>Esta página foi mudada em outro aparelho.</b> Escolha com qual versão ficar. A outra será substituída.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button onClick={() => ficarCom('minha')} className="h-11 px-4 rounded-xl text-sm font-bold border border-border bg-card text-foreground hover:bg-muted">Ficar com a desta tela</button>
            <button onClick={() => ficarCom('de_la')} className="h-11 px-4 rounded-xl text-sm font-bold border border-border bg-card text-foreground hover:bg-muted">Usar a do outro aparelho</button>
          </div>
        </div>
      )}
      {status === 'erro' && (
        <div className="flex flex-wrap items-center gap-2 px-4 sm:px-12 py-2.5 bg-red-500/10 border-b border-red-500/20" role="alert">
          <p className="text-sm text-foreground flex-1 min-w-[12rem]">{erro} O texto continua aqui.</p>
          <button onClick={() => void salvar()} className="h-11 px-3 rounded-lg text-sm font-bold text-foreground border border-border hover:bg-muted">Tentar de novo</button>
          <button onClick={() => void subir(true)} className="h-11 px-3 rounded-lg text-sm font-semibold text-muted-foreground hover:text-foreground">Sair sem salvar</button>
        </div>
      )}
      {status !== 'erro' && erro && <p className="px-4 sm:px-12 py-2 text-sm text-red-600 dark:text-red-400 border-b border-border/60" role="alert">{erro}</p>}

      {/* ── A página ── */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-12 pt-4 sm:pt-8 pb-10">
        {trilha.length > 1 && (
          <nav aria-label="Onde esta página está" className="mb-3 flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
            {trilha.map((p, i) => (
              <span key={p.id} className="inline-flex items-center gap-1">
                {i > 0 && <ChevronRight size={12} aria-hidden />}
                <button onClick={() => void sair(() => onAbrir(p.id))} className="min-h-9 hover:text-foreground hover:underline">{nomeDe(p)}</button>
              </span>
            ))}
          </nav>
        )}
        <div className="relative flex items-start gap-2">
          <button onClick={() => setPainel((p) => (p === 'icone' ? '' : 'icone'))} aria-expanded={painel === 'icone'}
                  aria-label={v.icone ? 'Trocar o ícone da página' : 'Pôr um ícone na página'}
                  className={`w-11 h-11 flex-shrink-0 rounded-xl grid place-items-center hover:bg-muted ${v.icone ? 'text-3xl' : 'text-muted-foreground'}`}>
            {v.icone ? <span aria-hidden>{v.icone}</span> : <SmilePlus size={20} aria-hidden />}
          </button>
          <CampoQueCresce value={v.titulo} maxLength={200} autoFocus={!pagina.titulo} aria-label="Título da página" placeholder="Sem título"
            onChange={(e) => mudar({ titulo: e.target.value.replace(/\n/g, ' ') })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); campos.current.get(v.blocos[0].id)?.focus(); } }}
            className="pt-0.5 text-3xl leading-10 font-bold tracking-tight" />
          {painel === 'icone' && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setPainel('')} aria-hidden />
              <div className="absolute left-0 top-12 z-20 rounded-xl border border-border bg-card shadow-xl p-2">
                <div className="grid grid-cols-6 gap-0.5">
                  {ICONES.map((i) => (
                    <button key={i} onClick={() => { mudar({ icone: i }); setPainel(''); }} aria-label={`Ícone ${i}`} aria-pressed={v.icone === i}
                            className={`w-11 h-11 rounded-lg text-xl hover:bg-muted ${v.icone === i ? 'bg-primary/15' : ''}`}>{i}</button>
                  ))}
                </div>
                {v.icone && <button onClick={() => { mudar({ icone: null }); setPainel(''); }} className="mt-1 w-full min-h-11 rounded-lg text-sm font-semibold text-muted-foreground hover:bg-muted">Tirar o ícone</button>}
              </div>
            </>
          )}
        </div>
        {prog.itens > 0 && (
          <div className={`mt-3 ${RECUO} flex items-center gap-3 text-xs text-muted-foreground`}>
            <div className="h-1.5 flex-1 max-w-48 rounded-full bg-muted overflow-hidden" aria-hidden>
              <div className="h-full w-full bg-emerald-500 origin-left transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${prog.feitos / prog.itens})` }} />
            </div>
            <span className="tabular-nums">{prog.feitos} de {prog.itens}</span>
          </div>
        )}

        <div className={`mt-4 ${RECUO}`}>
          {v.blocos.map((b) => <LinhaPagina key={b.id} b={b} numero={nums.get(b.id)} so={v.blocos.length === 1} a={acoes} ativo={b.t === 'hr' && b.id === ativo} />)}
        </div>
        {/* Tocar no vazio embaixo do texto continua a escrever. */}
        <div className="h-16 cursor-text" onClick={escreverNoFim} />

        <section aria-label="Páginas aqui dentro" className={`${RECUO} pt-4 border-t border-border/60`}>
          {dentro.length > 0 && <h3 className="mb-1 text-sm font-semibold text-muted-foreground">Páginas aqui dentro</h3>}
          <ul>
            {dentro.map((p) => (
              <li key={p.id}>
                <button onClick={() => void sair(() => onAbrir(p.id))} className="w-full min-h-12 rounded-lg flex items-center gap-2.5 text-left hover:bg-muted/60">
                  <span className="w-7 text-center text-lg flex-shrink-0" aria-hidden>{p.icone || '📄'}</span>
                  <span className="flex-1 min-w-0 truncate text-base font-medium text-foreground">{nomeDe(p)}</span>
                  {p.itens > 0 && <span className="text-xs text-muted-foreground tabular-nums">{p.feitos} de {p.itens}</span>}
                  <ChevronRight size={16} className="mr-1 flex-shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <button disabled={saindo} onClick={novaDentro} className="mt-1 min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50">
            <FilePlus2 size={16} aria-hidden /> Nova página aqui dentro
          </button>
        </section>
      </div>

      {apagado && (
        <div role="status" className="absolute left-1/2 -translate-x-1/2 bottom-20 z-20 flex items-center gap-2 rounded-xl bg-foreground text-background pl-4 pr-1.5 shadow-xl text-sm whitespace-nowrap">
          Linha apagada
          <button onClick={desfazer} className="h-11 px-3 font-bold underline underline-offset-2">Desfazer</button>
        </div>
      )}

      {/* ── Barra: formato e lugar da linha do cursor ── */}
      <div role="toolbar" aria-label="Formato da linha" className="flex-shrink-0 flex items-center border-t border-border/60 bg-card">
        <div className="flex-1 min-w-0 flex overflow-x-auto px-1.5 [&::-webkit-scrollbar]:hidden">
          {FERRAMENTAS.map(({ t, nome, Icon }) => {
            const on = alvo.t === t && t !== 'hr';
            return (
              <button key={t} type="button" {...segura} onClick={() => aplicarTipo(t)} aria-pressed={t === 'hr' ? undefined : on}
                      className={`flex-shrink-0 min-w-[3.9rem] h-14 px-1.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${on ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
                <Icon size={18} aria-hidden /> {nome}
              </button>
            );
          })}
        </div>
        <div className="flex border-l border-border/60 px-0.5">
          <button type="button" {...segura} onClick={() => moverLinha(-1)} disabled={v.blocos[0].id === alvo.id} aria-label="Subir a linha" title="Subir a linha" className={botaoLinha}><ArrowUp size={18} aria-hidden /></button>
          <button type="button" {...segura} onClick={() => moverLinha(1)} disabled={v.blocos[v.blocos.length - 1].id === alvo.id} aria-label="Descer a linha" title="Descer a linha" className={botaoLinha}><ArrowDown size={18} aria-hidden /></button>
          <button type="button" {...segura} onClick={() => acoes.apagou(alvo.id)} aria-label="Apagar a linha" title="Apagar a linha" className={botaoLinha}><Trash2 size={17} aria-hidden /></button>
        </div>
      </div>
    </>
  );
}
