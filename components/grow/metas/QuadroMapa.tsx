'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PEvent, type KeyboardEvent as KEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownToLine, ArrowUpToLine, Check, Move, Pencil, RotateCcw, Shuffle } from 'lucide-react';
import { useConfirmar } from '@/contexts/ConfirmContext';
import {
  POLAROID, espalhar, limitarPosicao, limitarRecorte, posicoesDoQuadro, proporcao, razaoDaPeca,
  type FormatoQuadro, type FotoMapa, type Moldura, type PosicaoQuadro, type Recorte,
} from '@/lib/mapa-sonhos';

// =============================================================================
// Quadro livre do Mapa dos sonhos (migration 256, pedido do dono em 31/12/2026).
// Fotos soltas e sobrepostas, como num quadro de cortiça. A pessoa arrasta,
// gira, muda o tamanho, põe moldura e dá zoom dentro da moldura.
//
// ⚠️ ROLAGEM NO CELULAR: só a foto SELECIONADA bloqueia o toque (touch-action
//    none). O resto do quadro deixa a página rolar; um toque escolhe a foto e
//    só então ela se arrasta (ou gira/aumenta com dois dedos). Com o mouse,
//    arrastar já funciona de primeira.
// ⚠️ Durante o gesto, só ESTE componente re-renderiza (estado `vivo`). O mapa
//    inteiro só muda quando o dedo solta (onMudar → cache → fila de salvar).
// =============================================================================

export interface MudancaQuadro { id: string; pos?: PosicaoQuadro; moldura?: Moldura | null; recorte?: Recorte | null }

const SEM_RECORTE: Recorte = { z: 1, x: 0.5, y: 0.5 };
const MOLDURAS: Array<{ id: Moldura; nome: string }> = [
  { id: 'simples', nome: 'Simples' }, { id: 'polaroid', nome: 'Polaroid' }, { id: 'fita', nome: 'Fita' },
];
const FITA_RECORTE = 'polygon(0 10%, 5% 0, 30% 6%, 60% 0, 95% 5%, 100% 0, 97% 50%, 100% 100%, 70% 94%, 35% 100%, 4% 95%, 0 100%, 3% 50%)';

type Ponto = { x: number; y: number };
interface Gesto {
  id: string;
  tipo: 'mover' | 'alca' | 'pinca' | 'enquadrar';
  pos0: PosicaoQuadro;
  rec0: Recorte;
  propFoto: number;
  ptrs: Map<number, Ponto>;
  ini: Map<number, Ponto>;
  moveu: boolean;
  rect: DOMRect;
}
interface Vivo { id: string; pos: PosicaoQuadro; recorte: Recorte }

/** Ângulo perto de reto vira reto (ajuda a "endireitar" com o dedo). */
const imaReto = (p: PosicaoQuadro) => (Math.abs(p.r) < 2 ? { ...p, r: 0 } : p);

function nomeDa(f: FotoMapa) {
  const m = f.meta;
  return [f.frase, m && `${m.titulo}: ${m.concluida ? 'conquistada' : `${m.pct}%`}`].filter(Boolean).join('. ') || 'Foto do mapa dos sonhos';
}

// ── Uma foto do quadro, com a moldura ───────────────────────────────────────
const Peca = memo(function Peca({ foto, recorte, grande }: { foto: FotoMapa; recorte: Recorte; grande: boolean }) {
  const [carregou, setCarregou] = useState(false);
  const p = proporcao(foto.largura, foto.altura);
  const moldura = foto.moldura || 'simples';
  const meta = foto.meta;
  const conquistada = !!meta?.concluida;
  const src = (grande && foto.url) || foto.url_mini || foto.url;
  const sombra = '0 1px 2px rgba(0,0,0,0.18), 0 8px 22px -6px rgba(0,0,0,0.35)';

  const barra = meta && !conquistada && (
    <span className="flex items-center gap-[0.5em]">
      <span className="h-[0.4em] min-h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
        <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(3, meta.pct)}%` }} />
      </span>
      <span className="font-bold tabular-nums text-white">{meta.pct}%</span>
    </span>
  );

  const imagem = (
    <div className="relative overflow-hidden"
      style={{
        aspectRatio: String(p),
        background: foto.cor || 'hsl(var(--bg-muted))',
        borderRadius: moldura === 'simples' ? 'max(6px, 4.5cqw)' : moldura === 'fita' ? 3 : 1,
        boxShadow: moldura === 'polaroid' ? undefined : sombra,
      }}>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} decoding="async" loading="lazy" onLoad={() => setCarregou(true)}
          className={`pointer-events-none absolute inset-0 h-full w-full select-none object-cover transition-opacity duration-500 motion-reduce:transition-none ${carregou ? 'opacity-100' : 'opacity-0'}`}
          style={recorte.z > 1 ? { transform: `scale(${recorte.z})`, transformOrigin: `${recorte.x * 100}% ${recorte.y * 100}%` } : undefined} />
      )}
      {conquistada && (
        <span className="absolute left-[5%] top-[5%] inline-flex items-center gap-[0.3em] rounded-full bg-primary px-[0.6em] py-[0.35em] font-bold text-white shadow-md"
          style={{ fontSize: 'clamp(8px, 5cqw, 12px)' }}>
          <Check className="h-[1.1em] w-[1.1em]" strokeWidth={3} aria-hidden />
          <span className="@max-[150px]:hidden">Conquistado</span>
        </span>
      )}
      {moldura !== 'polaroid' && (foto.frase || barra) && (
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-[0.45em] bg-gradient-to-t from-black/70 via-black/35 to-transparent px-[7%] pb-[6%] pt-[18%] text-left"
          style={{ fontSize: 'clamp(9px, 6cqw, 15px)' }}>
          {foto.frase && <span className="line-clamp-2 font-semibold leading-snug text-white drop-shadow-sm">{foto.frase}</span>}
          {barra && <span style={{ fontSize: '0.8em' }}>{barra}</span>}
        </span>
      )}
      {moldura === 'polaroid' && barra && (
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-[6%] pb-[5%] pt-[14%]" style={{ fontSize: 'clamp(8px, 4.8cqw, 12px)' }}>
          {barra}
        </span>
      )}
    </div>
  );

  if (moldura === 'polaroid') {
    return (
      <div className="rounded-[2px]" style={{ background: '#fbfaf6', padding: `${POLAROID.lado * 100}% ${POLAROID.lado * 100}% 0`, boxShadow: sombra }}>
        {imagem}
        <div className="flex items-center justify-center overflow-hidden px-[3%] text-center"
          style={{ aspectRatio: String((1 - 2 * POLAROID.lado) / POLAROID.base) }}>
          {foto.frase && (
            <span className="line-clamp-2 font-semibold italic leading-tight text-[#3b3a36]" style={{ fontSize: 'clamp(7px, 6.4cqw, 22px)' }}>{foto.frase}</span>
          )}
        </div>
      </div>
    );
  }
  return (
    <>
      {imagem}
      {moldura === 'fita' && (
        <span aria-hidden className="pointer-events-none absolute left-1/2 top-0 w-[38%] -translate-x-1/2 -translate-y-1/2 -rotate-3"
          style={{ aspectRatio: '4 / 1', background: 'rgba(236, 226, 196, 0.86)', boxShadow: '0 1px 2px rgba(0,0,0,0.18)', clipPath: FITA_RECORTE }} />
      )}
    </>
  );
});

// ── Barra de ferramentas da foto escolhida ──────────────────────────────────
function Ferramentas({ foto, pos, recorte, compacto, enquadrar, onEnquadrar, onPos, onMoldura, onRecorte, onFrente, onTras, onEditar, onFechar }: {
  foto: FotoMapa; pos: PosicaoQuadro; recorte: Recorte; compacto: boolean; enquadrar: boolean;
  onEnquadrar: (v: boolean) => void; onPos: (p: PosicaoQuadro) => void; onMoldura: (m: Moldura) => void; onRecorte: (r: Recorte) => void;
  onFrente: () => void; onTras: () => void; onEditar: () => void; onFechar: () => void;
}) {
  const [aba, setAba] = useState<'ajuste' | 'zoom' | 'moldura'>('ajuste');
  const moldura = foto.moldura || 'simples';
  const chip = (on: boolean) => `inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors ${
    on ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'}`;
  const acao = 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted transition-colors';
  const faixa = 'h-2 w-full cursor-pointer accent-primary';

  const ajuste = (
    <div className="space-y-3">
      <label className="block">
        <span className="flex justify-between text-sm font-semibold text-foreground">Tamanho <span className="font-normal tabular-nums text-muted-foreground">{Math.round(pos.l * 100)}%</span></span>
        <input type="range" min={5} max={100} step={1} value={Math.round(pos.l * 100)} className={`mt-2 ${faixa}`}
          onChange={(e) => onPos({ ...pos, l: Number(e.target.value) / 100 })} />
      </label>
      <div>
        <label className="block">
          <span className="flex justify-between text-sm font-semibold text-foreground">Ângulo <span className="font-normal tabular-nums text-muted-foreground">{Math.round(pos.r)}°</span></span>
          <input type="range" min={-180} max={180} step={1} value={Math.round(pos.r)} className={`mt-2 ${faixa}`}
            onChange={(e) => onPos({ ...pos, r: Number(e.target.value) })} />
        </label>
        {pos.r !== 0 && (
          <button type="button" onClick={() => onPos({ ...pos, r: 0 })} className="mt-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-primary hover:underline underline-offset-4">
            <RotateCcw size={14} aria-hidden /> Endireitar
          </button>
        )}
      </div>
    </div>
  );
  const zoom = (
    <div className="space-y-3">
      <label className="block">
        <span className="flex justify-between text-sm font-semibold text-foreground">Zoom na foto <span className="font-normal tabular-nums text-muted-foreground">{Math.round(recorte.z * 100)}%</span></span>
        <input type="range" min={100} max={400} step={5} value={Math.round(recorte.z * 100)} className={`mt-2 ${faixa}`}
          onChange={(e) => { const z = Number(e.target.value) / 100; onRecorte({ ...recorte, z }); if (z <= 1) onEnquadrar(false); }} />
      </label>
      <button type="button" aria-pressed={enquadrar} disabled={recorte.z <= 1} onClick={() => onEnquadrar(!enquadrar)}
        className={`${chip(enquadrar)} w-full disabled:opacity-50`}>
        <Move size={15} aria-hidden /> {enquadrar ? 'Arraste a foto dentro da moldura' : 'Mover a foto dentro da moldura'}
      </button>
    </div>
  );
  const molduras = (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">Moldura</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {MOLDURAS.map((m) => (
          <button key={m.id} type="button" aria-pressed={moldura === m.id} onClick={() => onMoldura(m.id)} className={chip(moldura === m.id)}>{m.nome}</button>
        ))}
      </div>
    </fieldset>
  );
  const acoes = (
    <div className="grid grid-cols-4 gap-2">
      <button type="button" onClick={onFrente} className={acao} aria-label="Trazer para frente" title="Trazer para frente"><ArrowUpToLine size={16} aria-hidden /><span className="hidden xl:inline">Frente</span></button>
      <button type="button" onClick={onTras} className={acao} aria-label="Mandar para trás" title="Mandar para trás"><ArrowDownToLine size={16} aria-hidden /><span className="hidden xl:inline">Trás</span></button>
      <button type="button" onClick={onEditar} className={acao} aria-label="Frase e meta" title="Frase e meta"><Pencil size={15} aria-hidden /><span className="hidden xl:inline">Frase</span></button>
      <button type="button" onClick={onFechar} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-bold text-white hover:opacity-90">
        <Check size={16} aria-hidden /> Pronto
      </button>
    </div>
  );

  if (!compacto) {
    return (
      <div className="space-y-5">
        {molduras}
        {ajuste}
        {zoom}
        {acoes}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Ajustes da foto" className="grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1">
        {([['ajuste', 'Tamanho e ângulo'], ['zoom', 'Zoom'], ['moldura', 'Moldura']] as const).map(([id, nome]) => (
          <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}
            className={`min-h-[36px] rounded-lg px-1 text-xs font-semibold transition-colors ${aba === id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}>
            {nome}
          </button>
        ))}
      </div>
      <div role="tabpanel">{aba === 'ajuste' ? ajuste : aba === 'zoom' ? zoom : molduras}</div>
      {acoes}
    </div>
  );
}

// ── O quadro ────────────────────────────────────────────────────────────────
export default function QuadroMapa({ fotos, apagadas, formato, onMudar, onEditar }: {
  fotos: FotoMapa[];
  /** Fotos fora do filtro de área: ficam apagadas, sem sair do lugar. */
  apagadas: Set<string>;
  formato: FormatoQuadro;
  onMudar: (itens: MudancaQuadro[]) => void;
  onEditar: (f: FotoMapa) => void;
}) {
  const confirmar = useConfirmar();
  const ref = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState({ w: 0, dpr: 1 });
  const [sel, setSel] = useState<string | null>(null);
  const [vivo, setVivo] = useState<Vivo | null>(null);
  const [enquadrar, setEnquadrar] = useState(false);
  const gesto = useRef<Gesto | null>(null);
  const vivoRef = useRef<Vivo | null>(null);
  const raf = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setMedida({ w: Math.floor(el.getBoundingClientRect().width), dpr: window.devicePixelRatio || 1 });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [formato]);

  const pecas = useMemo(() => fotos.map((f) => ({ id: f.id, razao: razaoDaPeca(f.largura, f.altura, f.moldura), pos: f.quadro?.[formato] || null })), [fotos, formato]);
  const { pos: base, pendentes } = useMemo(() => posicoesDoQuadro(pecas, formato), [pecas, formato]);
  const camadas = useMemo(() => {
    const ids = fotos.map((f) => f.id).sort((a, b) => base.get(a)!.z - base.get(b)!.z);
    return new Map(ids.map((id, i) => [id, i + 1]));
  }, [fotos, base]);

  const fotoSel = sel ? fotos.find((f) => f.id === sel) || null : null;
  const posDe = (id: string) => (vivo && vivo.id === id ? vivo.pos : base.get(id)!);
  const recorteDe = (f: FotoMapa) => (vivo && vivo.id === f.id ? vivo.recorte : f.recorte || SEM_RECORTE);

  // Foto apagada (ou de outro filtro) sai da seleção.
  const selValida = !!fotoSel && !apagadas.has(fotoSel.id);
  useEffect(() => {
    if (!selValida) return;
    document.body.dataset.rodapeAberto = '1';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); setEnquadrar(false); } };
    window.addEventListener('keydown', esc);
    return () => { delete document.body.dataset.rodapeAberto; window.removeEventListener('keydown', esc); };
  }, [selValida]);

  /** Junta ao que mudou o lugar das fotos que ainda não tinham lugar salvo (o quadro não pula depois). */
  function mudar(itens: MudancaQuadro[]) {
    const pend = new Set(pendentes);
    const lista = itens.map((i) => (!i.pos && pend.has(i.id) ? { ...i, pos: base.get(i.id) } : i));
    for (const id of pend) if (!lista.some((i) => i.id === id)) lista.push({ id, pos: base.get(id)! });
    onMudar(lista);
  }

  function agendar(v: Vivo) {
    vivoRef.current = v;
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setVivo(vivoRef.current); });
  }

  function rebase(g: Gesto, tipo: Gesto['tipo']) {
    const v = vivoRef.current;
    g.tipo = tipo;
    if (v && v.id === g.id) { g.pos0 = v.pos; g.rec0 = v.recorte; }
    g.ini = new Map(g.ptrs);
  }

  function aoTocar(e: PEvent<HTMLDivElement>) {
    const g = gesto.current;
    const pt = { x: e.clientX, y: e.clientY };
    if (g) {
      // Segundo dedo: vira pinça (gira e muda o tamanho).
      if (e.pointerType === 'mouse' || g.ptrs.size >= 2) return;
      ref.current?.setPointerCapture(e.pointerId);
      g.ptrs.set(e.pointerId, pt);
      rebase(g, 'pinca');
      g.moveu = true;
      return;
    }
    const alvo = (e.target as HTMLElement).closest<HTMLElement>('[data-peca]');
    if (!alvo) { if (sel) { setSel(null); setEnquadrar(false); } return; }
    const id = alvo.dataset.peca!;
    if (apagadas.has(id)) return;
    // No toque, a foto precisa estar escolhida para arrastar (senão a página não rola).
    if (e.pointerType !== 'mouse' && sel !== id) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const f = fotos.find((x) => x.id === id);
    if (!f || !ref.current) return;
    e.preventDefault();
    ref.current.setPointerCapture(e.pointerId);
    const alca = !!(e.target as HTMLElement).closest('[data-alca]');
    const rec = recorteDe(f);
    gesto.current = {
      id, tipo: alca ? 'alca' : enquadrar && sel === id && rec.z > 1 ? 'enquadrar' : 'mover',
      pos0: posDe(id), rec0: rec, propFoto: proporcao(f.largura, f.altura),
      ptrs: new Map([[e.pointerId, pt]]), ini: new Map([[e.pointerId, pt]]), moveu: false, rect: ref.current.getBoundingClientRect(),
    };
    if (sel !== id) { setSel(id); setEnquadrar(false); }
  }

  function aoMover(e: PEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || !g.ptrs.has(e.pointerId)) return;
    g.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const W = g.rect.width, H = g.rect.height;
    let pos = g.pos0, rec = g.rec0;
    const ks = [...g.ini.keys()];
    if (g.tipo === 'pinca' && ks.length >= 2 && g.ptrs.has(ks[0]) && g.ptrs.has(ks[1])) {
      const a0 = g.ini.get(ks[0])!, b0 = g.ini.get(ks[1])!, a = g.ptrs.get(ks[0])!, b = g.ptrs.get(ks[1])!;
      const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d = Math.hypot(b.x - a.x, b.y - a.y);
      const giro = (Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)) * 180 / Math.PI;
      pos = imaReto({ ...g.pos0, l: g.pos0.l * (d / d0), r: g.pos0.r + giro,
        x: g.pos0.x + ((a.x + b.x) / 2 - (a0.x + b0.x) / 2) / W, y: g.pos0.y + ((a.y + b.y) / 2 - (a0.y + b0.y) / 2) / H });
    } else {
      const p0 = g.ini.get(ks[0])!, p = g.ptrs.get(ks[0]);
      if (!p) return;
      const dx = p.x - p0.x, dy = p.y - p0.y;
      if (!g.moveu && Math.hypot(dx, dy) < 3) return;
      g.moveu = true;
      if (g.tipo === 'mover') pos = { ...g.pos0, x: g.pos0.x + dx / W, y: g.pos0.y + dy / H };
      else if (g.tipo === 'alca') {
        const c = { x: g.rect.left + g.pos0.x * W, y: g.rect.top + g.pos0.y * H };
        const v0 = { x: p0.x - c.x, y: p0.y - c.y }, v = { x: p.x - c.x, y: p.y - c.y };
        const k = Math.hypot(v.x, v.y) / (Math.hypot(v0.x, v0.y) || 1);
        pos = imaReto({ ...g.pos0, l: g.pos0.l * k, r: g.pos0.r + (Math.atan2(v.y, v.x) - Math.atan2(v0.y, v0.x)) * 180 / Math.PI });
      } else {
        // Enquadrar: o arraste vale no sentido da foto (que pode estar girada).
        const rad = (-g.pos0.r * Math.PI) / 180;
        const lx = dx * Math.cos(rad) - dy * Math.sin(rad), ly = dx * Math.sin(rad) + dy * Math.cos(rad);
        const wpx = g.pos0.l * W, hpx = wpx / g.propFoto, f = Math.max(0.05, g.rec0.z - 1);
        rec = limitarRecorte({ ...g.rec0, x: g.rec0.x - lx / (wpx * f), y: g.rec0.y - ly / (hpx * f) });
      }
    }
    agendar({ id: g.id, pos: limitarPosicao(pos), recorte: rec });
  }

  function aoSoltar(e: PEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || !g.ptrs.has(e.pointerId)) return;
    g.ptrs.delete(e.pointerId);
    if (g.ptrs.size >= 1) { rebase(g, 'mover'); return; }
    gesto.current = null;
    const v = vivoRef.current;
    if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; }
    if (g.moveu && v && v.id === g.id) {
      mudar([g.tipo === 'enquadrar' ? { id: g.id, recorte: v.recorte.z > 1 ? v.recorte : null } : { id: g.id, pos: v.pos }]);
    }
    vivoRef.current = null;
    setVivo(null);
  }

  function teclado(e: KEvent<HTMLDivElement>, f: FotoMapa) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(sel === f.id ? null : f.id); setEnquadrar(false); return; }
    if (sel !== f.id) return;
    const p = base.get(f.id)!, d = e.shiftKey ? 0.05 : 0.01;
    const n: PosicaoQuadro | null =
      e.key === 'ArrowLeft' ? { ...p, x: p.x - d } : e.key === 'ArrowRight' ? { ...p, x: p.x + d }
        : e.key === 'ArrowUp' ? { ...p, y: p.y - d } : e.key === 'ArrowDown' ? { ...p, y: p.y + d }
          : e.key === '+' || e.key === '=' ? { ...p, l: p.l * 1.05 } : e.key === '-' ? { ...p, l: p.l / 1.05 }
            : e.key === '[' ? { ...p, r: p.r - 3 } : e.key === ']' ? { ...p, r: p.r + 3 } : null;
    if (n) { e.preventDefault(); mudar([{ id: f.id, pos: limitarPosicao(n) }]); }
  }

  const zs = fotos.map((f) => base.get(f.id)!.z);
  const zMax = zs.length ? Math.max(...zs) : 0, zMin = zs.length ? Math.min(...zs) : 0;

  async function rearrumar() {
    if (!(await confirmar({ titulo: 'Rearrumar o quadro?', mensagem: 'As fotos vão para lugares novos, com outros tamanhos e ângulos. As molduras e o zoom ficam como estão.', confirmar: 'Rearrumar' }))) return;
    setSel(null);
    const m = espalhar(pecas, formato, 1 + Math.floor(Math.random() * 1e6));
    onMudar([...m].map(([id, pos]) => ({ id, pos })));
  }

  const emPe = formato === 'em_pe';
  const ferramentas = (compacto: boolean) => fotoSel && selValida && (
    <Ferramentas key={fotoSel.id} foto={fotoSel} pos={posDe(fotoSel.id)} recorte={recorteDe(fotoSel)} compacto={compacto}
      enquadrar={enquadrar} onEnquadrar={setEnquadrar}
      onPos={(p) => mudar([{ id: fotoSel.id, pos: limitarPosicao(p) }])}
      onMoldura={(m) => mudar([{ id: fotoSel.id, moldura: m }])}
      onRecorte={(r) => { const c = limitarRecorte(r); mudar([{ id: fotoSel.id, recorte: c.z > 1 ? c : null }]); }}
      onFrente={() => mudar([{ id: fotoSel.id, pos: { ...posDe(fotoSel.id), z: zMax + 1 } }])}
      onTras={() => mudar([{ id: fotoSel.id, pos: { ...posDe(fotoSel.id), z: zMin - 1 } }])}
      onEditar={() => onEditar(fotoSel)}
      onFechar={() => { setSel(null); setEnquadrar(false); }} />
  );

  const dica = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">
        <span className="hidden sm:inline">Arraste as fotos para montar o quadro. Clique numa foto para mudar o tamanho, o ângulo e a moldura (ou use a bolinha do canto).</span>
        <span className="sm:hidden">Toque numa foto para escolher. Depois arraste, ou use dois dedos para girar e mudar o tamanho.</span>
      </p>
      <button type="button" onClick={rearrumar} className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted transition-colors">
        <Shuffle size={15} aria-hidden /> Rearrumar
      </button>
    </div>
  );

  return (
    <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6 lg:space-y-0">
      <div ref={ref} role="group" aria-label={`Quadro dos sonhos ${emPe ? 'em pé' : 'deitado'}`}
        className={`relative w-full select-none overflow-hidden rounded-3xl border border-border/60 ${emPe ? 'mx-auto max-w-[440px]' : ''}`}
        style={{
          aspectRatio: emPe ? '9 / 16' : '4 / 3',
          touchAction: 'pan-y',
          background: 'hsl(var(--bg-card) / 0.55)',
          backgroundImage: 'radial-gradient(hsl(var(--fg) / 0.08) 1px, transparent 1.2px)',
          backgroundSize: '18px 18px',
        }}
        onPointerDown={aoTocar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar}>
        {fotos.map((f) => {
          const p = posDe(f.id);
          const escolhida = sel === f.id;
          const fora = apagadas.has(f.id);
          const grande = p.l * medida.w * medida.dpr > 700;
          return (
            <div key={f.id} data-peca={f.id} role="button" tabIndex={fora ? -1 : 0} aria-pressed={escolhida} aria-hidden={fora || undefined}
              aria-label={`${nomeDa(f)}. ${escolhida ? 'Escolhida: use as setas para mover, + e - para o tamanho, [ e ] para girar.' : 'Escolher'}`}
              onClick={() => { if (!fora && sel !== f.id) { setSel(f.id); setEnquadrar(false); } }}
              onKeyDown={(e) => teclado(e, f)}
              className={`@container absolute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${fora ? 'pointer-events-none' : escolhida ? 'cursor-move' : 'cursor-grab'}`}
              style={{
                left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${p.l * 100}%`,
                transform: `translate(-50%, -50%) rotate(${p.r}deg)`,
                zIndex: vivo?.id === f.id ? 10000 : camadas.get(f.id),
                touchAction: escolhida ? 'none' : 'pan-y',
                opacity: fora ? 0.18 : 1,
                outline: escolhida ? '2px solid hsl(var(--primary))' : undefined,
                outlineOffset: 4,
                transition: vivo?.id === f.id ? undefined : 'opacity 200ms',
              }}>
              <Peca foto={f} recorte={recorteDe(f)} grande={grande} />
              {escolhida && (
                <span data-alca aria-hidden className="absolute -bottom-6 -right-6 grid h-12 w-12 cursor-nwse-resize place-items-center" style={{ touchAction: 'none' }}>
                  <span className="h-5 w-5 rounded-full border-2 border-white bg-primary shadow-md" />
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Computador: painel ao lado do quadro (embaixo ficaria fora da tela). */}
      <div className="hidden lg:sticky lg:top-24 lg:block">
        <div className="rounded-3xl border border-border/60 p-5" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
          {fotoSel && selValida ? ferramentas(false) : dica}
        </div>
      </div>
      <div className="lg:hidden">{dica}</div>

      {/* Celular e tablet: barra fixa embaixo, sem cobrir a página inteira. */}
      {fotoSel && selValida && createPortal(
        <div className="fixed inset-x-0 bottom-0 z-[55] border-t border-border bg-card/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(0,0,0,0.18)] backdrop-blur lg:hidden animate-fade-in">
          <div className="mx-auto max-w-lg">{ferramentas(true)}</div>
        </div>,
        document.body,
      )}
    </div>
  );
}
