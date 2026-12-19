'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, LayoutGrid, Maximize2, Minus, Plus, RotateCcw, Undo2 } from 'lucide-react';
import {
  empacotar, info, iguais, mover, padraoDe, proximoTamanho, tamanhosDe,
  type IdCard, type ItemPainel, type Recursos, type Tamanho, type Tela,
} from '@/lib/painel-layout';
import { usePainel } from './contexto';
import { COMPONENTES, DETALHES } from './registro';
import { useArrastar } from './useArrastar';
import { useTela } from './useLayoutPainel';
import Galeria from './Galeria';

// =============================================================================
// A GRADE DO PAINEL, e o modo de edição.
//
// ⚠️ CELULAR E COMPUTADOR SAEM DO MESMO HTML. O servidor não sabe o tamanho da
//    tela, então cada card leva a ordem e o vão das DUAS em variáveis CSS
//    (`--oc/--vc` e `--op/--vp`) e o globals.css escolhe. Decidir por JS faria o
//    painel inteiro pular depois de pintado.
// ⚠️ Depois de hidratar, o DOM é reordenado pra bater com o que se vê: leitor de
//    tela e Tab seguem o DOM, não o `order`. Na edição ele fica PARADO (ver
//    useArrastar).
// =============================================================================

const NOME_TAMANHO: Record<Tamanho, string> = { p: 'Pequeno', m: 'Médio', g: 'Grande' };
const PASSO = 10;   // espaço entre um card e outro no `order`, pro detalhe caber

export type Extra = { id: string; no: React.ReactNode; /** Depois de que linha. */ linha: Record<Tela, number> };

type Montada = { itens: ItemPainel[]; hero: number; vao: Map<string, number>; linha: Map<string, number>; pos: Map<string, number>; fimDaLinha: (l: number) => number };
function montar(itens: ItemPainel[], tela: Tela): Montada {
  const e = empacotar(itens, tela);
  const ultima = new Map<number, number>([[0, 0]]);
  e.itens.forEach((x, n) => ultima.set(x.linha, n + 1));
  return {
    itens, hero: e.hero,
    vao: new Map(itens.map((x, n) => [x.id, e.itens[n].vao])),
    linha: new Map(itens.map((x, n) => [x.id, e.itens[n].linha])),
    pos: new Map(itens.map((x, n) => [x.id, n + 1])),
    fimDaLinha: (l) => (ultima.get(Math.min(l, e.linhas - 1)) ?? itens.length) * PASSO,
  };
}

export default function Grade({ hero, extras, itensDe, recursos, editando, onEditar, onMudar, falhou }: {
  hero: React.ReactNode; extras: Extra[];
  itensDe: (t: Tela) => ItemPainel[]; recursos: Recursos;
  editando: boolean; onEditar: (v: boolean) => void;
  onMudar: (t: Tela, itens: ItemPainel[]) => void; falhou: boolean;
}) {
  const { aberto } = usePainel();
  const telaReal = useTela();
  const tela: Tela = telaReal ?? 'pc';
  const pcItens = itensDe('pc');
  const celItens = itensDe('cel');
  const itens = tela === 'pc' ? pcItens : celItens;
  const m = { pc: montar(pcItens, 'pc'), cel: montar(celItens, 'cel') };

  const grade = useRef<HTMLDivElement>(null);
  const [galeria, setGaleria] = useState(false);
  const [aviso, setAviso] = useState('');
  const [passado, setPassado] = useState<ItemPainel[][]>([]);
  const antesDeArrastar = useRef<ItemPainel[] | null>(null);

  // ── Mudanças ───────────────────────────────────────────────────────────────
  const guardar = (l: ItemPainel[]) => setPassado((p) => [...p.slice(-19), l]);
  const aplicar = (novos: ItemPainel[], comHistorico = true) => {
    if (iguais(novos, itens)) return;
    fotografar();
    if (comHistorico) guardar(itens);
    onMudar(tela, novos);
  };
  const { arrastando, iniciar, fotografar } = useArrastar({
    grade,
    itens: itens.map((x) => x.id),
    onMover: (id, alvo) => {
      antesDeArrastar.current ??= itens;
      aplicar(mover(itens, itens.findIndex((x) => x.id === id), itens.findIndex((x) => x.id === alvo)), false);
    },
    onSoltar: () => {
      if (antesDeArrastar.current) guardar(antesDeArrastar.current);
      antesDeArrastar.current = null;
    },
  });
  const tirar = (id: IdCard) => { aplicar(itens.filter((x) => x.id !== id)); setAviso(`${info(id).nome} saiu do painel`); };
  const crescer = (item: ItemPainel) => {
    const t = proximoTamanho(item, tela);
    aplicar(itens.map((x) => (x.id === item.id ? { ...x, t } : x)));
    setAviso(`${info(item.id).nome}: tamanho ${NOME_TAMANHO[t].toLowerCase()}`);
  };
  const alternar = (id: IdCard) => {
    if (itens.some((x) => x.id === id)) { tirar(id); return; }
    aplicar([...itens, { id, t: tamanhosDe(id, tela)[0] }]);
    setAviso(`${info(id).nome} entrou no painel`);
    ultimoPosto.current = id;
    setParada((p) => (p.includes(id) ? p : [...p, id]));
  };
  const ultimoPosto = useRef<IdCard | null>(null);
  const fecharGaleria = useCallback(() => {
    setGaleria(false);
    const id = ultimoPosto.current;
    ultimoPosto.current = null;
    if (id) requestAnimationFrame(() => grade.current?.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }, []);
  const desfazer = () => {
    const l = passado[passado.length - 1];
    if (!l) return;
    fotografar();
    setPassado((p) => p.slice(0, -1));
    onMudar(tela, l);
    setAviso('Última mudança desfeita');
  };
  const teclar = (e: React.KeyboardEvent, item: ItemPainel, n: number) => {
    const passo = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
    if (passo) {
      e.preventDefault();
      const para = n + passo;
      if (para < 0 || para >= itens.length) return;
      aplicar(mover(itens, n, para));
      setAviso(`${info(item.id).nome}, posição ${para + 1} de ${itens.length}`);
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); crescer(item); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); tirar(item.id); }
  };

  useEffect(() => {
    if (!editando) return;
    document.body.dataset.painelEdicao = '1';   // a barra de edição toma o lugar do menu
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onEditar(false); };
    window.addEventListener('keydown', tecla);
    return () => { delete document.body.dataset.painelEdicao; window.removeEventListener('keydown', tecla); };
  }, [editando, onEditar]);

  // ── Ordem do DOM ───────────────────────────────────────────────────────────
  const ids = itens.map((x) => x.id);
  const uniao = telaReal ? ids : [...ids, ...celItens.map((x) => x.id).filter((id) => !ids.includes(id))];
  // Começou (ou terminou) uma edição, ou virou a tela no meio dela: o histórico
  // e a ordem parada são daquela arrumação.
  const [sessao, setSessao] = useState('');
  const [parada, setParada] = useState<IdCard[]>([]);
  const agora = editando ? tela : '';
  if (sessao !== agora) {
    setSessao(agora);
    setParada(uniao);
    setPassado([]);
    setAviso('');
    setGaleria(false);
  }
  const ordem = editando
    ? [...parada.filter((id) => uniao.includes(id)), ...uniao.filter((id) => !parada.includes(id))]
    : uniao;

  const vars = (id: string): React.CSSProperties => ({
    '--vp': m.pc.vao.get(id) ?? 12, '--op': (m.pc.pos.get(id) ?? 0) * PASSO,
    '--vc': m.cel.vao.get(id) ?? 2, '--oc': (m.cel.pos.get(id) ?? 0) * PASSO,
  } as React.CSSProperties);
  const inteira = (pc: number, cel: number): React.CSSProperties => ({ '--vp': 12, '--vc': 2, '--op': pc, '--oc': cel } as React.CSSProperties);

  const Detalhe = !editando && aberto ? DETALHES[aberto] : undefined;
  const noPainel = new Set(itens.map((x) => x.id));
  const ehPadrao = iguais(itens, padraoDe(tela, recursos));

  return (
    <>
      <div ref={grade} className="painel-grade" data-editando={editando || undefined}>
        <div className="painel-item" data-card="hero"
             style={{ '--vp': m.pc.hero, '--vc': 2, '--op': 0, '--oc': 0 } as React.CSSProperties}>
          {editando ? (
            <div className="h-full flex flex-col justify-center rounded-3xl border border-dashed border-border p-5 sm:p-7 md:min-h-[200px]"
                 style={{ background: 'hsl(var(--bg-card) / .8)' }}>
              <h2 className="text-xl font-bold tracking-tight text-foreground">Arrume do seu jeito</h2>
              <p className="text-sm text-muted-foreground mt-1.5 max-w-[46ch] leading-relaxed">
                {tela === 'pc'
                  ? 'Arraste os cards para mudar de lugar. No celular, o painel tem uma arrumação própria.'
                  : 'Segure um card e arraste. No computador, o painel tem uma arrumação própria.'}
              </p>
              <button type="button" disabled={ehPadrao}
                onClick={() => { aplicar(padraoDe(tela, recursos)); setAviso('Painel padrão restaurado'); }}
                className="mt-3 -ml-2 px-2 min-h-[44px] w-fit inline-flex items-center gap-2 text-sm font-semibold text-primary disabled:text-muted-foreground disabled:opacity-60">
                <RotateCcw size={15} aria-hidden /> Restaurar padrão
              </button>
            </div>
          ) : hero}
        </div>

        {ordem.map((id) => {
          const Card = COMPONENTES[id];
          const n = itens.findIndex((x) => x.id === id);
          const item = itens[n];
          const nome = info(id).nome;
          return (
            <div key={id} data-card={id} className="painel-item" style={vars(id)}
                 data-pc={m.pc.pos.has(id) ? undefined : 'fora'} data-cel={m.cel.pos.has(id) ? undefined : 'fora'}
                 data-arrastando={arrastando === id || undefined}>
              <div data-miolo className="h-full" inert={editando}><Card /></div>
              {editando && item && (
                <>
                  <div role="button" tabIndex={0} className="painel-alca"
                    aria-label={`${nome}, posição ${n + 1} de ${itens.length}, tamanho ${NOME_TAMANHO[item.t].toLowerCase()}`}
                    aria-describedby="painel-teclas"
                    onPointerDown={(e) => iniciar(id, e)} onKeyDown={(e) => teclar(e, item, n)}
                    onContextMenu={(e) => e.preventDefault()} />
                  <button type="button" onClick={() => tirar(id)} aria-label={`Tirar ${nome} do painel`} className="painel-tirar">
                    <span><Minus size={15} strokeWidth={3} aria-hidden /></span>
                  </button>
                  {tamanhosDe(id, tela).length > 1 && (
                    <button type="button" onClick={() => crescer(item)} className="painel-tamanho"
                      aria-label={`${nome}: tamanho ${NOME_TAMANHO[item.t].toLowerCase()}. Mudar tamanho`}>
                      <span><Maximize2 size={12} strokeWidth={2.5} aria-hidden /> {NOME_TAMANHO[item.t]}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}

        {Detalhe && aberto && m[tela].pos.has(aberto) && (
          <div key={`d-${aberto}`} className="painel-item painel-detalhe"
               style={inteira(m.pc.fimDaLinha(m.pc.linha.get(aberto) ?? 0) + 3, m.cel.fimDaLinha(m.cel.linha.get(aberto) ?? 0) + 3)}>
            <div className="card rounded-2xl p-5 sm:p-6"><Detalhe /></div>
          </div>
        )}
        {!editando && extras.map((x) => (
          <div key={x.id} className="painel-item"
               style={inteira(m.pc.fimDaLinha(x.linha.pc) + 5, m.cel.fimDaLinha(x.linha.cel) + 5)}>{x.no}</div>
        ))}
      </div>

      {!editando && (
        <div className="flex flex-col items-center gap-3 pt-3 relative">
          {!itens.length && <p className="text-sm text-muted-foreground">Seu painel está sem cards.</p>}
          <button type="button" onClick={() => { onEditar(true); grade.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full text-sm font-semibold text-foreground border border-border hover:border-primary/50 hover:text-primary transition-colors"
            style={{ background: 'hsl(var(--bg-card) / .6)' }}>
            <LayoutGrid size={16} aria-hidden /> Personalizar painel
          </button>
        </div>
      )}

      {editando && createPortal(
        <div className="painel-barra" role="toolbar" aria-label="Editar painel">
          <button type="button" onClick={desfazer} disabled={!passado.length} aria-label="Desfazer" title="Desfazer"
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-foreground hover:bg-muted disabled:opacity-30 transition-colors flex-shrink-0">
            <Undo2 size={19} aria-hidden />
          </button>
          <button type="button" onClick={() => setGaleria(true)}
            className="flex-1 lg:flex-none lg:px-6 h-12 rounded-2xl inline-flex items-center justify-center gap-2 text-sm font-semibold text-foreground bg-muted hover:bg-muted/70 transition-colors">
            <Plus size={17} aria-hidden /> Adicionar cards
          </button>
          <button type="button" onClick={() => onEditar(false)}
            className="flex-1 lg:flex-none lg:px-8 h-12 rounded-2xl inline-flex items-center justify-center gap-2 text-sm font-semibold text-white active:scale-[0.98] transition-transform"
            style={{ background: 'linear-gradient(135deg, #15803d, #16a34a)' }}>
            <Check size={17} strokeWidth={2.6} aria-hidden /> Concluir
          </button>
          {falhou && <p role="alert" className="absolute inset-x-0 -top-7 text-center text-xs text-muted-foreground">Sem conexão. Ficou salvo neste aparelho.</p>}
        </div>,
        document.body,
      )}
      {editando && <p id="painel-teclas" className="sr-only">Setas movem, Enter muda o tamanho, Delete tira do painel.</p>}
      <p className="sr-only" aria-live="polite">{aviso}</p>
      {editando && galeria && <Galeria noPainel={noPainel} recursos={recursos} onAlternar={alternar} onFechar={fecharGaleria} />}
    </>
  );
}
