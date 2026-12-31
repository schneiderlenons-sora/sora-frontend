'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type KeyboardEvent as KEvent, type PointerEvent as PEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownToLine, ArrowUpToLine, Check, ChevronDown, ChevronUp, Crop, ImageMinus, ImageUp, Minus, Pencil, Plus, RotateCcw, Shuffle, Trash2, Type } from 'lucide-react';
import { useConfirmar } from '@/contexts/ConfirmContext';
import {
  CORES_TEXTO, MAX_TEXTO, MAX_TEXTOS, POLAROID, TAMANHO_MAX, aspectoDoQuadro, corteDaFoto, espalhar, limitarPosicao,
  foraDoQuadro, fotoNoFormato, limitarPosicaoTexto, posicoesDoQuadro, proporcaoDoCorte, razaoDaPeca, reescalarAltura,
  type Corte, type FormatoQuadro, type FotoMapa, type FundoTexto, type Moldura, type MudancaNoFormato, type PosicaoQuadro, type TextoQuadro,
} from '@/lib/mapa-sonhos';
import { FONTES_MAPA, fonteDa } from './fontesMapa';
import CortarFotoMapa from './CortarFotoMapa';

// =============================================================================
// Quadro livre do Mapa dos sonhos (migrations 256 e 257, pedidos do dono em
// 31/12/2026). Fotos e frases soltas, sobrepostas, como num quadro de cortiça.
// A pessoa arrasta, gira, muda o tamanho, põe moldura, corta a foto, escreve
// frases com fontes diferentes e deixa o quadro mais comprido.
//
// ⚠️ ROLAGEM NO CELULAR: só o item ESCOLHIDO bloqueia o toque (touch-action
//    none). O resto do quadro deixa a página rolar; um toque escolhe e só então
//    o item se arrasta (ou gira/aumenta com dois dedos). Com o mouse, arrastar
//    já funciona de primeira.
// ⚠️ Durante o gesto só ESTE componente re-renderiza (estado `vivo`). O mapa
//    inteiro só muda quando o dedo solta (onMudar/onTextos → cache → salvar).
// ⚠️ O tamanho da letra da frase é em `cqw` do QUADRO (que é @container); o
//    das legendas das fotos é em `cqw` da FOTO (cada foto é @container).
// =============================================================================

export type MudancaQuadro = { id: string } & MudancaNoFormato;

const MOLDURAS: Array<{ id: Moldura; nome: string }> = [
  { id: 'simples', nome: 'Simples' }, { id: 'polaroid', nome: 'Polaroid' }, { id: 'fita', nome: 'Fita' },
];
const FUNDOS: Array<{ id: FundoTexto; nome: string }> = [
  { id: 'nenhum', nome: 'Nenhum' }, { id: 'papel', nome: 'Etiqueta' }, { id: 'escuro', nome: 'Faixa' },
];
const FITA_RECORTE = 'polygon(0 10%, 5% 0, 30% 6%, 60% 0, 95% 5%, 100% 0, 97% 50%, 100% 100%, 70% 94%, 35% 100%, 4% 95%, 0 100%, 3% 50%)';
const SOMBRA = '0 1px 2px rgba(0,0,0,0.18), 0 8px 22px -6px rgba(0,0,0,0.35)';
const ESCURA = '#1f2937';

type Ponto = { x: number; y: number };
interface Gesto {
  id: string;
  texto: boolean;
  tipo: 'mover' | 'alca' | 'pinca';
  pos0: PosicaoQuadro;
  ptrs: Map<number, Ponto>;
  ini: Map<number, Ponto>;
  moveu: boolean;
  rect: DOMRect;
}
interface Vivo { id: string; pos: PosicaoQuadro }

/** Ângulo perto de reto vira reto (ajuda a "endireitar" com o dedo). */
const imaReto = (p: PosicaoQuadro) => (Math.abs(p.r) < 2 ? { ...p, r: 0 } : p);

function nomeDa(f: FotoMapa) {
  const m = f.meta;
  return [f.frase, m && `${m.titulo}: ${m.concluida ? 'conquistada' : `${m.pct}%`}`].filter(Boolean).join('. ') || 'Foto do mapa dos sonhos';
}

const clara = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
};

function estiloDoFundo(t: TextoQuadro): CSSProperties {
  if (t.fundo === 'papel') return { background: '#fffdf6', padding: '0.12em 0.42em', borderRadius: 2, boxShadow: SOMBRA };
  if (t.fundo === 'escuro') return { background: 'rgba(17,24,39,0.9)', padding: '0.12em 0.42em', borderRadius: 2, boxShadow: SOMBRA };
  return { textShadow: clara(t.cor) ? '0 1px 3px rgba(0,0,0,0.5)' : '0 1px 0 rgba(255,255,255,0.4)' };
}

// ── Uma foto do quadro, com a moldura e o corte ─────────────────────────────
const Peca = memo(function Peca({ foto, grande }: { foto: FotoMapa; grande: boolean }) {
  const [carregou, setCarregou] = useState(false);
  const c = corteDaFoto(foto);
  const p = proporcaoDoCorte(foto.largura, foto.altura, c);
  const moldura = foto.moldura || 'simples';
  const meta = foto.meta;
  const conquistada = !!meta?.concluida;
  const src = (grande && foto.url) || foto.url_mini || foto.url;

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
        boxShadow: moldura === 'polaroid' ? undefined : SOMBRA,
      }}>
      {src && (
        // O pedaço cortado ocupa a moldura inteira: a foto fica maior que ela e desloca.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} decoding="async" loading="lazy" onLoad={() => setCarregou(true)}
          className={`pointer-events-none absolute max-w-none select-none transition-opacity duration-500 motion-reduce:transition-none ${carregou ? 'opacity-100' : 'opacity-0'}`}
          style={{ width: `${100 / c.w}%`, height: `${100 / c.h}%`, left: `${(-c.x / c.w) * 100}%`, top: `${(-c.y / c.h) * 100}%` }} />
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
      <div className="rounded-[2px]" style={{ background: '#fbfaf6', padding: `${POLAROID.lado * 100}% ${POLAROID.lado * 100}% 0`, boxShadow: SOMBRA }}>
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

// ── Peças da barra de ferramentas ───────────────────────────────────────────
const chip = (on: boolean) => `inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors ${
  on ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'}`;
const acao = 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted transition-colors';
const faixa = 'mt-2 h-2 w-full cursor-pointer accent-primary';

function Faixa({ rotulo, valor, min, max, step = 1, mostrar, onChange }: {
  rotulo: string; valor: number; min: number; max: number; step?: number; mostrar: string; onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm font-semibold text-foreground">{rotulo} <span className="font-normal tabular-nums text-muted-foreground">{mostrar}</span></span>
      <input type="range" min={min} max={max} step={step} value={valor} className={faixa} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function TamanhoAngulo({ pos, onPos, texto }: { pos: PosicaoQuadro; onPos: (p: PosicaoQuadro) => void; texto: boolean }) {
  return (
    <div className="space-y-3">
      {texto
        ? <Faixa rotulo="Tamanho da letra" valor={Math.round(pos.l * 1000)} min={12} max={400} mostrar={`${Math.round(pos.l * 1000)}`} onChange={(v) => onPos({ ...pos, l: v / 1000 })} />
        : <Faixa rotulo="Tamanho" valor={Math.round(pos.l * 100)} min={5} max={100} mostrar={`${Math.round(pos.l * 100)}%`} onChange={(v) => onPos({ ...pos, l: v / 100 })} />}
      <div>
        <Faixa rotulo="Ângulo" valor={Math.round(pos.r)} min={-180} max={180} mostrar={`${Math.round(pos.r)}°`} onChange={(v) => onPos({ ...pos, r: v })} />
        {pos.r !== 0 && (
          <button type="button" onClick={() => onPos({ ...pos, r: 0 })} className="mt-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-primary hover:underline underline-offset-4">
            <RotateCcw size={14} aria-hidden /> Endireitar
          </button>
        )}
      </div>
    </div>
  );
}

function Abas<T extends string>({ abas, aba, onAba }: { abas: ReadonlyArray<readonly [T, string]>; aba: T; onAba: (a: T) => void }) {
  return (
    <div role="tablist" aria-label="Ajustes" className="grid gap-1 rounded-xl bg-muted/60 p-1" style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }}>
      {abas.map(([id, nome]) => (
        <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => onAba(id)}
          className={`min-h-[36px] rounded-lg px-1 text-xs font-semibold transition-colors ${aba === id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}>
          {nome}
        </button>
      ))}
    </div>
  );
}

/** No celular, só ícones numa linha; no card do computador, duas linhas com nome. */
function Acoes({ onFrente, onTras, extra, onFechar, compacto }: { onFrente: () => void; onTras: () => void; extra: React.ReactNode; onFechar: () => void; compacto: boolean }) {
  return (
    <div className={compacto ? 'flex gap-2 *:min-w-0 *:flex-1' : 'grid grid-cols-2 gap-2'}>
      <button type="button" onClick={onFrente} className={acao} aria-label="Trazer para frente" title="Trazer para frente"><ArrowUpToLine size={16} aria-hidden />{!compacto && <span>Para frente</span>}</button>
      <button type="button" onClick={onTras} className={acao} aria-label="Mandar para trás" title="Mandar para trás"><ArrowDownToLine size={16} aria-hidden />{!compacto && <span>Para trás</span>}</button>
      {extra}
      <button type="button" onClick={onFechar} style={compacto ? { flex: '1.6 1 0%' } : undefined}
        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-bold text-white hover:opacity-90 [&:nth-child(5)]:col-span-2">
        <Check size={16} aria-hidden /> Pronto
      </button>
    </div>
  );
}

function FerramentasFoto({ foto, pos, compacto, onPos, onMoldura, onCortar, onTirarCorte, onFrente, onTras, onEditar, onTirar, onFechar }: {
  foto: FotoMapa; pos: PosicaoQuadro; compacto: boolean;
  onPos: (p: PosicaoQuadro) => void; onMoldura: (m: Moldura) => void; onCortar: () => void; onTirarCorte: () => void;
  onFrente: () => void; onTras: () => void; onEditar: () => void; onTirar: () => void; onFechar: () => void;
}) {
  const [aba, setAba] = useState<'ajuste' | 'corte' | 'moldura'>('ajuste');
  const moldura = foto.moldura || 'simples';
  const cortada = !!foto.recorte;
  const molduras = (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">Moldura</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {MOLDURAS.map((m) => <button key={m.id} type="button" aria-pressed={moldura === m.id} onClick={() => onMoldura(m.id)} className={chip(moldura === m.id)}>{m.nome}</button>)}
      </div>
    </fieldset>
  );
  const corte = (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-foreground">Corte</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCortar} className={chip(false)}><Crop size={15} aria-hidden /> Cortar foto</button>
        <button type="button" onClick={onTirarCorte} disabled={!cortada} className={`${chip(false)} disabled:opacity-50`}>Foto inteira</button>
      </div>
    </div>
  );
  const acoes = <Acoes compacto={compacto} onFrente={onFrente} onTras={onTras} onFechar={onFechar}
    extra={<>
      <button type="button" onClick={onEditar} className={acao} aria-label="Frase e meta" title="Frase e meta"><Pencil size={15} aria-hidden />{!compacto && <span>Frase e meta</span>}</button>
      <button type="button" onClick={onTirar} className={acao} aria-label="Tirar deste quadro (a foto continua no mapa)" title="Tirar deste quadro (a foto continua no mapa)">
        <ImageMinus size={15} aria-hidden />{!compacto && <span>Tirar daqui</span>}
      </button>
    </>} />;
  if (!compacto) return <div className="space-y-5">{molduras}{corte}<TamanhoAngulo pos={pos} onPos={onPos} texto={false} />{acoes}</div>;
  return (
    <div className="space-y-3">
      <Abas abas={[['ajuste', 'Tamanho e ângulo'], ['corte', 'Cortar'], ['moldura', 'Moldura']] as const} aba={aba} onAba={setAba} />
      <div role="tabpanel">{aba === 'ajuste' ? <TamanhoAngulo pos={pos} onPos={onPos} texto={false} /> : aba === 'corte' ? corte : molduras}</div>
      {acoes}
    </div>
  );
}

function FerramentasTexto({ texto, pos, compacto, novo, onPos, onTexto, onFrente, onTras, onApagar, onFechar }: {
  texto: TextoQuadro; pos: PosicaoQuadro; compacto: boolean; novo: boolean;
  onPos: (p: PosicaoQuadro) => void; onTexto: (t: TextoQuadro) => void;
  onFrente: () => void; onTras: () => void; onApagar: () => void; onFechar: () => void;
}) {
  const [aba, setAba] = useState<'texto' | 'estilo' | 'ajuste'>('texto');
  const campo = (
    <label className="block">
      <span className="flex justify-between text-sm font-semibold text-foreground">
        Frase <span className="text-xs font-normal tabular-nums text-muted-foreground">{texto.texto.length}/{MAX_TEXTO}</span>
      </span>
      <textarea value={texto.texto} rows={2} maxLength={MAX_TEXTO} autoFocus={novo} onFocus={(e) => { if (novo) e.currentTarget.select(); }}
        onChange={(e) => onTexto({ ...texto, texto: e.target.value.split('\n').slice(0, 3).join('\n').slice(0, MAX_TEXTO) })}
        placeholder="Ex.: Eu vou conseguir"
        className="mt-1.5 w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
    </label>
  );
  const fontes = (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">Fonte</legend>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3">
        {FONTES_MAPA.map((f) => (
          <button key={f.id} type="button" aria-pressed={texto.fonte === f.id} onClick={() => onTexto({ ...texto, fonte: f.id })}
            className={`${chip(texto.fonte === f.id)} px-2`} style={{ ...f.estilo, fontSize: f.id === 'manuscrita' ? 20 : f.id === 'impacto' || f.id === 'elegante' ? 18 : 14 }}>
            {f.nome}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const cores = (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">Cor</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {CORES_TEXTO.map((c) => (
          <button key={c} type="button" aria-pressed={texto.cor === c} aria-label={`Cor ${c}`} onClick={() => onTexto({ ...texto, cor: c })}
            className={`grid h-10 w-10 place-items-center rounded-full border-2 transition-transform ${texto.cor === c ? 'scale-110 border-primary' : 'border-border'}`}>
            <span className="h-7 w-7 rounded-full" style={{ background: c, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.15)' }} />
          </button>
        ))}
      </div>
    </fieldset>
  );
  const fundos = (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">Fundo</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {FUNDOS.map((f) => (
          <button key={f.id} type="button" aria-pressed={texto.fundo === f.id} className={`${chip(texto.fundo === f.id)} px-2`}
            onClick={() => onTexto({
              ...texto, fundo: f.id,
              // Letra que sumiria no fundo novo troca sozinha.
              cor: f.id === 'escuro' && !clara(texto.cor) ? '#ffffff' : f.id === 'papel' && clara(texto.cor) ? ESCURA : texto.cor,
            })}>
            {f.nome}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const acoes = <Acoes compacto={compacto} onFrente={onFrente} onTras={onTras} onFechar={onFechar}
    extra={<button type="button" onClick={onApagar} className={`${acao} text-red-600 dark:text-red-400`} aria-label="Apagar frase" title="Apagar frase"><Trash2 size={15} aria-hidden />{!compacto && <span>Apagar</span>}</button>} />;
  if (!compacto) return <div className="space-y-5">{campo}{fontes}{cores}{fundos}<TamanhoAngulo pos={pos} onPos={onPos} texto />{acoes}</div>;
  return (
    <div className="space-y-3">
      <Abas abas={[['texto', 'Frase'], ['estilo', 'Fonte e cor'], ['ajuste', 'Tamanho e ângulo']] as const} aba={aba} onAba={setAba} />
      <div role="tabpanel">
        {aba === 'texto' ? campo : aba === 'estilo' ? <div className="max-h-[38dvh] space-y-4 overflow-y-auto pr-1">{fontes}{cores}{fundos}</div> : <TamanhoAngulo pos={pos} onPos={onPos} texto />}
      </div>
      {acoes}
    </div>
  );
}

// ── O quadro ────────────────────────────────────────────────────────────────
export default function QuadroMapa({ fotos: fotosTodas, textos: textosTodos, apagadas, formato, tamanho, cabecalho, filtros, onMudar, onTextos, onTamanho, onEditar }: {
  fotos: FotoMapa[];
  textos: TextoQuadro[];
  /** Fotos fora do filtro de área: ficam apagadas, sem sair do lugar. */
  apagadas: Set<string>;
  formato: FormatoQuadro;
  /** Quanto o quadro é mais comprido que o normal (1 = normal). */
  tamanho: number;
  onMudar: (itens: MudancaQuadro[]) => void;
  onTextos: (lista: TextoQuadro[]) => void;
  onTamanho: (k: number) => void;
  onEditar: (f: FotoMapa) => void;
  /** Quadro | Mosaico e Deitado | Em pé: entram na barra do topo, junto dos controles do quadro. */
  cabecalho?: ReactNode;
  /** Filtro por área, logo abaixo da barra. */
  filtros?: ReactNode;
}) {
  const confirmar = useConfirmar();
  // Deitado e em pé são quadros à parte: cada um tem as suas fotos (com moldura e corte dele) e as suas frases.
  const fotos = useMemo(() => fotosTodas.filter((f) => !foraDoQuadro(f, formato)).map((f) => fotoNoFormato(f, formato)), [fotosTodas, formato]);
  const deFora = useMemo(() => fotosTodas.filter((f) => foraDoQuadro(f, formato)), [fotosTodas, formato]);
  const textos = useMemo(() => textosTodos.filter((t) => !!t.quadro?.[formato]), [textosTodos, formato]);
  const [verFora, setVerFora] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState({ w: 0, dpr: 1, esq: 0, dir: 0, folgaEsq: 0, vw: 0 });
  const [minimizado, setMinimizado] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [novo, setNovo] = useState<string | null>(null);
  const [vivo, setVivo] = useState<Vivo | null>(null);
  const [cortando, setCortando] = useState<FotoMapa | null>(null);
  const gesto = useRef<Gesto | null>(null);
  const vivoRef = useRef<Vivo | null>(null);
  const raf = useRef(0);
  const k = Math.max(1, Math.min(TAMANHO_MAX[formato], tamanho || 1));
  const aspecto = aspectoDoQuadro(formato, k);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const pai = el.parentElement?.getBoundingClientRect();
      setMedida({ w: Math.floor(r.width), dpr: window.devicePixelRatio || 1, esq: r.left, dir: window.innerWidth - r.right, folgaEsq: pai ? r.left - pai.left : 0, vw: window.innerWidth });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    window.addEventListener('resize', medir);
    return () => { ro.disconnect(); window.removeEventListener('resize', medir); };
  }, [formato]);

  const pecas = useMemo(() => fotos.map((f) => ({
    id: f.id, razao: razaoDaPeca(f.largura, f.altura, f.moldura, corteDaFoto(f)), pos: f.quadro?.[formato] || null,
  })), [fotos, formato]);
  const { pos: base, pendentes } = useMemo(() => posicoesDoQuadro(pecas, formato, aspecto), [pecas, formato, aspecto]);
  // Frase sem lugar neste formato (foi escrita no outro): no meio, por cima das fotos.
  const posTextos = useMemo(() => {
    const topo = fotos.reduce((m, f) => Math.max(m, base.get(f.id)!.z), 0);
    return new Map(textos.map((t, i) => [t.id, t.quadro[formato] || { x: 0.5, y: 0.5, l: formato === 'deitado' ? 0.06 : 0.09, r: 0, z: topo + 1 + i }]));
  }, [textos, fotos, base, formato]);

  const todas = useMemo(() => [...fotos.map((f) => ({ id: f.id, z: base.get(f.id)!.z })), ...textos.map((t) => ({ id: t.id, z: posTextos.get(t.id)!.z }))], [fotos, textos, base, posTextos]);
  const camadas = useMemo(() => new Map([...todas].sort((a, b) => a.z - b.z).map((x, i) => [x.id, i + 1])), [todas]);
  const zMax = todas.reduce((m, x) => Math.max(m, x.z), 0), zMin = todas.reduce((m, x) => Math.min(m, x.z), 0);

  const ehTexto = (id: string) => posTextos.has(id);
  const posBase = (id: string) => (ehTexto(id) ? posTextos.get(id)! : base.get(id)!);
  const posDe = (id: string) => (vivo && vivo.id === id ? vivo.pos : posBase(id));
  const limitar = (id: string, p: PosicaoQuadro) => (ehTexto(id) ? limitarPosicaoTexto(p) : limitarPosicao(p));

  const fotoSel = sel ? fotos.find((f) => f.id === sel) || null : null;
  const textoSel = sel ? textos.find((t) => t.id === sel) || null : null;
  const aberto = (!!fotoSel && !apagadas.has(fotoSel.id)) || !!textoSel;

  /** Junta ao que mudou o lugar das fotos que ainda não tinham lugar salvo (o quadro não pula depois). */
  function mudar(itens: MudancaQuadro[]) {
    const pend = new Set(pendentes);
    const lista = itens.map((i) => (!i.pos && pend.has(i.id) ? { ...i, pos: base.get(i.id) } : i));
    for (const id of pend) if (!lista.some((i) => i.id === id)) lista.push({ id, pos: base.get(id)! });
    onMudar(lista);
  }
  /** Frase que também está no outro formato vira duas: mudar aqui não mexe na de lá. */
  const trocarTexto = (t: TextoQuadro) => onTextos(textosTodos.flatMap((x) => {
    if (x.id !== t.id) return [x];
    const outros = { ...x.quadro }; delete outros[formato];
    const aqui = { ...t, quadro: { [formato]: t.quadro[formato] } };
    return Object.keys(outros).length ? [aqui, { ...x, id: crypto.randomUUID(), quadro: outros }] : [aqui];
  }));
  /** Tira a frase só deste formato; some de vez quando não está em nenhum. */
  const semTexto = (id: string) => textosTodos.flatMap((x) => {
    if (x.id !== id) return [x];
    const resto = { ...x.quadro }; delete resto[formato];
    return Object.keys(resto).length ? [{ ...x, quadro: resto }] : [];
  });
  function porPosicao(id: string, p: PosicaoQuadro) {
    const q = limitar(id, p);
    if (ehTexto(id)) { const t = textos.find((x) => x.id === id); if (t) trocarTexto({ ...t, quadro: { ...t.quadro, [formato]: q } }); }
    else mudar([{ id, pos: q }]);
  }

  function fechar() {
    // Frase que ficou vazia some.
    if (textoSel && !textoSel.texto.trim()) onTextos(semTexto(textoSel.id));
    setSel(null); setNovo(null);
  }
  const fecharRef = useRef(fechar);
  useEffect(() => { fecharRef.current = fechar; });

  useEffect(() => {
    if (!aberto) return;
    document.body.dataset.rodapeAberto = '1';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) fecharRef.current(); };
    window.addEventListener('keydown', esc);
    return () => { delete document.body.dataset.rodapeAberto; window.removeEventListener('keydown', esc); };
  }, [aberto]);

  function agendar(v: Vivo) {
    vivoRef.current = v;
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setVivo(vivoRef.current); });
  }

  function rebase(g: Gesto, tipo: Gesto['tipo']) {
    const v = vivoRef.current;
    g.tipo = tipo;
    if (v && v.id === g.id) g.pos0 = v.pos;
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
    if (!alvo) { if (sel) fechar(); return; }
    const id = alvo.dataset.peca!;
    if (apagadas.has(id)) return;
    // No toque, o item precisa estar escolhido para arrastar (senão a página não rola).
    if (e.pointerType !== 'mouse' && sel !== id) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!ref.current) return;
    e.preventDefault();
    ref.current.setPointerCapture(e.pointerId);
    const alca = !!(e.target as HTMLElement).closest('[data-alca]');
    gesto.current = {
      id, texto: ehTexto(id), tipo: alca ? 'alca' : 'mover', pos0: posDe(id),
      ptrs: new Map([[e.pointerId, pt]]), ini: new Map([[e.pointerId, pt]]), moveu: false, rect: ref.current.getBoundingClientRect(),
    };
    if (sel !== id) { if (sel) fechar(); setSel(id); setMinimizado(false); }
  }

  function aoMover(e: PEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || !g.ptrs.has(e.pointerId)) return;
    g.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const W = g.rect.width, H = g.rect.height;
    let pos = g.pos0;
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
      else {
        const c = { x: g.rect.left + g.pos0.x * W, y: g.rect.top + g.pos0.y * H };
        const v0 = { x: p0.x - c.x, y: p0.y - c.y }, v = { x: p.x - c.x, y: p.y - c.y };
        const f = Math.hypot(v.x, v.y) / (Math.hypot(v0.x, v0.y) || 1);
        pos = imaReto({ ...g.pos0, l: g.pos0.l * f, r: g.pos0.r + (Math.atan2(v.y, v.x) - Math.atan2(v0.y, v0.x)) * 180 / Math.PI });
      }
    }
    agendar({ id: g.id, pos: g.texto ? limitarPosicaoTexto(pos) : limitarPosicao(pos) });
  }

  function aoSoltar(e: PEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || !g.ptrs.has(e.pointerId)) return;
    g.ptrs.delete(e.pointerId);
    if (g.ptrs.size >= 1) { rebase(g, 'mover'); return; }
    gesto.current = null;
    const v = vivoRef.current;
    if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; }
    if (g.moveu && v && v.id === g.id) porPosicao(g.id, v.pos);
    vivoRef.current = null;
    setVivo(null);
  }

  function teclado(e: KEvent<HTMLDivElement>, id: string) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (sel === id) fechar(); else setSel(id); return; }
    if (sel !== id) return;
    const p = posBase(id), d = e.shiftKey ? 0.05 : 0.01;
    const n: PosicaoQuadro | null =
      e.key === 'ArrowLeft' ? { ...p, x: p.x - d } : e.key === 'ArrowRight' ? { ...p, x: p.x + d }
        : e.key === 'ArrowUp' ? { ...p, y: p.y - d } : e.key === 'ArrowDown' ? { ...p, y: p.y + d }
          : e.key === '+' || e.key === '=' ? { ...p, l: p.l * 1.05 } : e.key === '-' ? { ...p, l: p.l / 1.05 }
            : e.key === '[' ? { ...p, r: p.r - 3 } : e.key === ']' ? { ...p, r: p.r + 3 } : null;
    if (n) { e.preventDefault(); porPosicao(id, n); }
  }

  async function rearrumar() {
    if (!(await confirmar({ titulo: 'Rearrumar as fotos?', mensagem: 'As fotos vão para lugares novos, com outros tamanhos e ângulos. As frases, as molduras e os cortes ficam como estão.', confirmar: 'Rearrumar' }))) return;
    setSel(null);
    const m = espalhar(pecas, formato, 1 + Math.floor(Math.random() * 1e6), aspecto);
    onMudar([...m].map(([id, pos]) => ({ id, pos })));
  }

  function novaFrase() {
    if (textosTodos.length >= MAX_TEXTOS) return;
    const id = crypto.randomUUID();
    const t: TextoQuadro = {
      id, texto: 'Minha frase', fonte: 'manuscrita', cor: ESCURA, fundo: 'papel',
      quadro: { [formato]: { x: 0.5, y: Math.min(0.5, 0.45 / k), l: formato === 'deitado' ? 0.06 : 0.09, r: -3, z: zMax + 1 } },
    };
    onTextos([...textosTodos, t]);
    setSel(id); setNovo(id); setMinimizado(false);
  }

  /** Mais ou menos espaço: o quadro cresce/encolhe embaixo e tudo fica onde estava. */
  function mudarTamanho(k1: number) {
    if (k1 === k) return;
    onMudar(fotos.map((f) => ({ id: f.id, pos: reescalarAltura(base.get(f.id)!, k, k1) })));
    onTextos(textosTodos.map((t) => (t.quadro?.[formato] ? { ...t, quadro: { ...t.quadro, [formato]: reescalarAltura(posTextos.get(t.id)!, k, k1) } } : t)));
    onTamanho(k1);
  }

  const emPe = formato === 'em_pe';
  const ferramentas = (compacto: boolean) => {
    if (textoSel) {
      const pos = posDe(textoSel.id);
      return (
        <FerramentasTexto key={textoSel.id} texto={textoSel} pos={pos} compacto={compacto} novo={novo === textoSel.id}
          onPos={(p) => porPosicao(textoSel.id, p)} onTexto={trocarTexto}
          onFrente={() => porPosicao(textoSel.id, { ...pos, z: zMax + 1 })} onTras={() => porPosicao(textoSel.id, { ...pos, z: zMin - 1 })}
          onApagar={() => { onTextos(semTexto(textoSel.id)); setSel(null); setNovo(null); }}
          onFechar={fechar} />
      );
    }
    if (fotoSel && aberto) {
      const pos = posDe(fotoSel.id);
      return (
        <FerramentasFoto key={fotoSel.id} foto={fotoSel} pos={pos} compacto={compacto}
          onPos={(p) => porPosicao(fotoSel.id, p)}
          onMoldura={(m) => mudar([{ id: fotoSel.id, moldura: m }])}
          onCortar={() => setCortando(fotoSel)}
          onTirarCorte={() => mudar([{ id: fotoSel.id, recorte: null }])}
          onFrente={() => porPosicao(fotoSel.id, { ...pos, z: zMax + 1 })}
          onTras={() => porPosicao(fotoSel.id, { ...pos, z: zMin - 1 })}
          onEditar={() => onEditar(fotoSel)}
          onTirar={() => { mudar([{ id: fotoSel.id, fora: true }]); setSel(null); }}
          onFechar={fechar} />
      );
    }
    return null;
  };

  const barra = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {cabecalho}
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <button type="button" onClick={novaFrase} disabled={textosTodos.length >= MAX_TEXTOS}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:opacity-90 disabled:opacity-50">
            <Type size={15} aria-hidden /> Adicionar frase
          </button>
          <button type="button" onClick={rearrumar} disabled={!fotos.length} title="Rearrumar as fotos"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50 transition-colors">
            <Shuffle size={15} aria-hidden /> Rearrumar
          </button>
          {deFora.length > 0 && (
            <button type="button" onClick={() => setVerFora(!verFora)} aria-expanded={verFora} aria-controls="mapa-fora"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted transition-colors">
              <ImageUp size={15} aria-hidden /> Fora do quadro <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums">{deFora.length}</span>
            </button>
          )}
          <div className="inline-flex items-center gap-1 rounded-xl border border-border p-1" role="group" aria-label="Tamanho do quadro">
            <button type="button" onClick={() => mudarTamanho(k - 0.5)} disabled={k <= 1} aria-label="Menos espaço no quadro" title="Menos espaço"
              className="grid h-9 w-9 place-items-center rounded-lg text-foreground hover:bg-muted disabled:opacity-40"><Minus size={15} /></button>
            <span className="min-w-[6.5rem] text-center text-sm font-semibold tabular-nums text-foreground" aria-live="polite">
              Quadro {k === 1 ? 'normal' : `${String(k).replace('.', ',')}×`}
            </span>
            <button type="button" onClick={() => mudarTamanho(k + 0.5)} disabled={k >= TAMANHO_MAX[formato]} aria-label="Mais espaço no quadro" title="Mais espaço"
              className="grid h-9 w-9 place-items-center rounded-lg text-foreground hover:bg-muted disabled:opacity-40"><Plus size={15} /></button>
          </div>
        </div>
      </div>
      {verFora && deFora.length > 0 && (
        <div id="mapa-fora" className="space-y-3 rounded-2xl border border-border/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Fotos que estão no mapa mas não neste quadro {emPe ? 'em pé' : 'deitado'}. Toque numa para pôr de volta.
            </p>
            <button type="button" onClick={() => { mudar(deFora.map((f) => ({ id: f.id, fora: false }))); setVerFora(false); }}
              className="inline-flex min-h-[40px] items-center rounded-xl px-3 text-sm font-semibold text-primary hover:bg-muted">Pôr todas</button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {deFora.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => mudar([{ id: f.id, fora: false }])} title="Pôr neste quadro"
                  aria-label={`Pôr neste quadro: ${nomeDa(f)}`}
                  className="block h-20 w-20 overflow-hidden rounded-xl border border-border bg-muted hover:ring-2 hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {/* eslint-disable-next-line @next/next/no-img-element -- link assinado do Supabase, já é a miniatura */}
                  {(f.url_mini || f.url) && <img src={f.url_mini || f.url || ''} alt="" className="h-full w-full object-cover" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {filtros}
      <p className="text-xs text-muted-foreground">
        <span className="hidden sm:inline">Arraste as fotos e as frases para montar o quadro. Clique numa delas para editar (ou puxe a bolinha do canto para girar e mudar o tamanho).</span>
        <span className="sm:hidden">Toque numa foto ou frase para escolher. Depois arraste, ou use dois dedos para girar e mudar o tamanho.</span>
      </p>
    </div>
  );

  // Computador: o card de edição fica AO LADO do quadro quando sobra espaço (o em pé é estreito);
  // se não sobra, flutua por cima, no lado oposto ao do item (para não cobrir o que se mexe).
  const posSel = sel && aberto ? posBase(sel) : null;
  const ladoEsquerdo = !!posSel && posSel.x > 0.5;
  const tituloCard = textoSel ? 'Editar frase' : 'Editar foto';
  const CARD = 340, MARGEM = 16;
  const cabeDir = medida.dir >= CARD + 2 * MARGEM, cabeEsq = medida.folgaEsq >= CARD + MARGEM;
  const lado: CSSProperties = cabeDir && (!ladoEsquerdo || !cabeEsq) ? { left: medida.vw - medida.dir + MARGEM }
    : cabeEsq ? { left: medida.esq - CARD - MARGEM }
    : ladoEsquerdo ? { left: medida.esq + MARGEM } : { right: medida.dir + MARGEM };

  return (
    <div className="space-y-4">
      {barra}
      <div ref={ref} role="group" aria-label={`Quadro dos sonhos ${emPe ? 'em pé' : 'deitado'}`}
        className={`@container relative w-full select-none overflow-hidden rounded-3xl border border-border/60 ${emPe ? 'mx-auto max-w-[440px]' : ''}`}
        style={{
          aspectRatio: String(aspecto),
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
          return (
            <div key={f.id} data-peca={f.id} role="button" tabIndex={fora ? -1 : 0} aria-pressed={escolhida} aria-hidden={fora || undefined}
              aria-label={`${nomeDa(f)}. ${escolhida ? 'Escolhida: use as setas para mover, + e - para o tamanho, [ e ] para girar.' : 'Escolher'}`}
              onClick={() => { if (!fora && sel !== f.id) { if (sel) fechar(); setSel(f.id); setMinimizado(false); } }}
              onKeyDown={(e) => teclado(e, f.id)}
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
              <Peca foto={f} grande={p.l * medida.w * medida.dpr > 700} />
              {escolhida && <Alca />}
            </div>
          );
        })}
        {textos.map((t) => {
          const p = posDe(t.id);
          const escolhida = sel === t.id;
          return (
            <div key={t.id} data-peca={t.id} role="button" tabIndex={0} aria-pressed={escolhida}
              aria-label={`Frase: ${t.texto || 'vazia'}. ${escolhida ? 'Escolhida: use as setas para mover, + e - para o tamanho, [ e ] para girar.' : 'Escolher'}`}
              onClick={() => { if (sel !== t.id) { if (sel) fechar(); setSel(t.id); setMinimizado(false); } }}
              onKeyDown={(e) => teclado(e, t.id)}
              className={`absolute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${escolhida ? 'cursor-move' : 'cursor-grab'}`}
              style={{
                left: `${p.x * 100}%`, top: `${p.y * 100}%`,
                transform: `translate(-50%, -50%) rotate(${p.r}deg)`,
                zIndex: vivo?.id === t.id ? 10000 : camadas.get(t.id),
                touchAction: escolhida ? 'none' : 'pan-y',
                outline: escolhida ? '2px solid hsl(var(--primary))' : undefined,
                outlineOffset: 4,
              }}>
              <span className="block whitespace-pre text-center"
                style={{ ...fonteDa(t.fonte).estilo, fontSize: `${p.l * 100}cqw`, lineHeight: t.fonte === 'manuscrita' ? 1 : 1.08, color: t.cor, ...estiloDoFundo(t) }}>
                {t.texto || ' '}
              </span>
              {escolhida && <Alca />}
            </div>
          );
        })}
      </div>

      {aberto && createPortal(
        <div role="dialog" aria-label={tituloCard}
          className="fixed top-24 z-[55] hidden w-[340px] flex-col overflow-hidden rounded-3xl border border-border bg-card/95 shadow-2xl backdrop-blur lg:flex animate-fade-in"
          style={{ ...lado, maxHeight: 'calc(100dvh - 8rem)' }}>
          <div className="flex items-center justify-between gap-2 border-b border-border/60 py-2 pl-5 pr-2">
            <span className="text-sm font-bold text-foreground">{tituloCard}</span>
            <button type="button" onClick={() => setMinimizado(!minimizado)} aria-expanded={!minimizado}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
              {minimizado ? <><ChevronDown size={16} aria-hidden /> Abrir</> : <><ChevronUp size={16} aria-hidden /> Minimizar</>}
            </button>
          </div>
          {!minimizado && <div className="overflow-y-auto p-5">{ferramentas(false)}</div>}
        </div>,
        document.body,
      )}

      {/* Celular e tablet: barra fixa embaixo, sem cobrir a página inteira. */}
      {aberto && createPortal(
        <div className="fixed inset-x-0 bottom-0 z-[55] border-t border-border bg-card/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(0,0,0,0.18)] backdrop-blur lg:hidden animate-fade-in">
          <div className="mx-auto max-w-lg">{ferramentas(true)}</div>
        </div>,
        document.body,
      )}

      {cortando && (
        <CortarFotoMapa foto={cortando} onClose={() => setCortando(null)}
          onSalvar={(c: Corte | null) => { mudar([{ id: cortando.id, recorte: c }]); setCortando(null); }} />
      )}
    </div>
  );
}

/** Bolinha do canto: puxar gira e muda o tamanho. */
function Alca() {
  return (
    <span data-alca aria-hidden className="absolute -bottom-6 -right-6 grid h-12 w-12 cursor-nwse-resize place-items-center" style={{ touchAction: 'none' }}>
      <span className="h-5 w-5 rounded-full border-2 border-white bg-primary shadow-md" />
    </span>
  );
}
