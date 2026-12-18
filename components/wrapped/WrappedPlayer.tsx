'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Player do Wrapped (dez/2026).
//
// • Celular: tela cheia, como os Stories. Computador: card 9:16 no centro.
// • Tocar à direita avança, à esquerda volta; SEGURAR pausa (e soltar continua).
//   O slide novo entra num círculo que abre a partir do ponto tocado.
// • A barra de progresso É o relógio: quando a animação dela termina, avança.
//   Pausar = pausar a animação (sem timer paralelo pra dessincronizar).
// • Som: trilha gerada + efeitos (lib/wrapped/som.ts), com botão de mudo.
// • Compartilhar: o slide é desenhado de novo, fora da tela, em 1080×1920 e
//   no estado final (sem animação pela metade), com margem pra interface do
//   Instagram. Vai pela folha de compartilhar do celular; sem ela, baixa.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { X, ChevronLeft, ChevronRight, Share2, Loader2, Check, Volume2, VolumeX, Download } from 'lucide-react';
import type { WrappedDeck } from '@/lib/wrapped/themes';
import { som } from '@/lib/wrapped/som';
import { SlideView } from './slides';
import './wrapped.css';

const DURACAO_PADRAO = 6500;
const SEGURAR_MS = 220;

export default function WrappedPlayer({ deck, voltarHref = '/dashboard', onClose }: { deck: WrappedDeck; voltarHref?: string; onClose?: () => void }) {
  const router = useRouter();
  const [idx, setIdx] = useState(0);
  const [anterior, setAnterior] = useState<number | null>(null);
  const [origem, setOrigem] = useState({ x: '50%', y: '50%' });
  const [segurando, setSegurando] = useState(false);
  const [escondido, setEscondido] = useState(false);
  // O player só abre depois de um toque (nunca no HTML do servidor), então dá
  // pra ler a preferência salva direto na criação do estado.
  const [somLigado, setSomLigado] = useState(() => (typeof window === 'undefined' ? true : som().ligado));
  const [share, setShare] = useState<'idle' | 'working' | 'done'>('idle');
  const [exportar, setExportar] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const toque = useRef<{ t: number; timer: ReturnType<typeof setTimeout> | null; segurou: boolean }>({ t: 0, timer: null, segurou: false });
  const limparAnterior = useRef<ReturnType<typeof setTimeout> | null>(null);

  const n = deck.slides.length;
  const last = idx === n - 1;
  const slide = deck.slides[idx];
  const pausado = segurando || escondido || share === 'working';

  // ── som ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    som().iniciarMusica(deck.produto);
    return () => som().encerrar();
  }, [deck.produto]);
  useEffect(() => { som().intensidade(n > 1 ? idx / (n - 1) : 1); }, [idx, n]);

  function alternarSom() {
    const v = !somLigado;
    setSomLigado(v);
    som().setLigado(v);
    if (v) som().iniciarMusica(deck.produto);
  }

  // ── navegação ─────────────────────────────────────────────────────────────
  const idxRef = useRef(0);
  const go = useCallback((d: number, de?: { x: string; y: string }) => {
    const atual = idxRef.current;
    const novo = Math.max(0, Math.min(n - 1, atual + d));
    if (novo === atual) return;
    idxRef.current = novo;
    setAnterior(atual);
    setOrigem(de || { x: novo > atual ? '85%' : '15%', y: '50%' });
    setIdx(novo);
    som().whoosh();
    if (limparAnterior.current) clearTimeout(limparAnterior.current);
    limparAnterior.current = setTimeout(() => setAnterior(null), 760);
  }, [n]);

  const fechar = useCallback(() => {
    som().encerrar();
    if (onClose) onClose(); else router.push(voltarHref);
  }, [router, voltarHref, onClose]);

  useEffect(() => () => { if (limparAnterior.current) clearTimeout(limparAnterior.current); }, []);

  // teclado
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') fechar();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, fechar]);

  // aba em segundo plano pausa a história
  useEffect(() => {
    const f = () => setEscondido(document.hidden);
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);

  // ── toque: tocar navega, segurar pausa ───────────────────────────────────
  function aoApertar(e: React.PointerEvent) {
    som().desbloquear();
    const tq = toque.current;
    tq.t = Date.now();
    tq.segurou = false;
    if (tq.timer) clearTimeout(tq.timer);
    tq.timer = setTimeout(() => { tq.segurou = true; setSegurando(true); }, SEGURAR_MS);
    (e.target as Element).setPointerCapture?.(e.pointerId);
  }
  function aoSoltar(e: React.PointerEvent) {
    const tq = toque.current;
    if (tq.timer) { clearTimeout(tq.timer); tq.timer = null; }
    if (tq.segurou) { tq.segurou = false; setSegurando(false); return; }
    const r = cardRef.current?.getBoundingClientRect();
    if (!r) return;
    const px = (e.clientX - r.left) / r.width;
    const de = { x: `${(px * 100).toFixed(1)}%`, y: `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%` };
    if (px < 0.3) go(-1, de); else go(1, de);
  }
  function aoCancelar() {
    const tq = toque.current;
    if (tq.timer) { clearTimeout(tq.timer); tq.timer = null; }
    tq.segurou = false;
    setSegurando(false);
  }

  // ── compartilhar ─────────────────────────────────────────────────────────
  async function compartilhar() {
    if (share === 'working') return;
    setShare('working');
    setExportar(idx);
    try {
      // espera o palco fora da tela montar, as fontes e as imagens
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await document.fonts?.ready;
      const no = exportRef.current;
      if (!no) throw new Error('sem palco');
      await Promise.all(Array.from(no.querySelectorAll('img')).map((img) =>
        img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; })));

      const { toBlob } = await import('html-to-image');
      const opcoes = { width: 1080, height: 1920, pixelRatio: 1, cacheBust: false, backgroundColor: deck.slides[idx].theme.bg };
      // Safari às vezes desenha sem as imagens na 1ª passada: uma de aquecimento.
      if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) await toBlob(no, opcoes).catch(() => null);
      const blob = await toBlob(no, opcoes);
      if (!blob) throw new Error('sem imagem');

      const nome = `sora-wrapped-${deck.produto}-${deck.periodoLabel.toLowerCase().replace(/\s+/g, '-')}-${idx + 1}.png`;
      const file = new File([blob], nome, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); }
        catch (err) { if ((err as Error)?.name !== 'AbortError') throw err; }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      setShare('done');
      setTimeout(() => setShare('idle'), 1800);
    } catch (err) {
      console.warn('[wrapped] compartilhar falhou:', err);
      setShare('idle');
    } finally {
      setExportar(null);
    }
  }

  const topoPlayer = 'calc(env(safe-area-inset-top, 0px) + 12px)';

  return (
    <div className={`fixed inset-0 z-[100] overflow-hidden select-none ${pausado ? 'wr-pausado' : ''}`}
      style={{ background: '#040605', touchAction: 'manipulation', WebkitTouchCallout: 'none' } as CSSProperties}>
      {/* luz ambiente atrás do card (só aparece no computador) */}
      <div aria-hidden className="absolute inset-0 hidden sm:block transition-colors duration-700"
        style={{ background: `radial-gradient(60% 60% at 50% 50%, ${slide.theme.bg}88 0%, transparent 70%)` }} />

      <div className="absolute inset-0 sm:flex sm:items-center sm:justify-center">
        <div ref={cardRef}
          className="relative w-full h-full sm:w-auto sm:h-[min(94dvh,940px)] sm:aspect-[9/16] sm:rounded-[28px] overflow-hidden sm:shadow-[0_30px_90px_rgba(0,0,0,0.55)]">
          {anterior != null && (
            <div className="absolute inset-0" aria-hidden>
              <SlideView slide={deck.slides[anterior]} deck={deck} ativo={false} congelado noPlayer />
            </div>
          )}
          <div key={idx} className={`absolute inset-0 ${anterior != null ? 'wr-wipe' : ''}`}
            style={{ '--x': origem.x, '--y': origem.y } as CSSProperties}
            aria-live="polite">
            <SlideView slide={slide} deck={deck} noPlayer />
          </div>

          {/* camada de toque */}
          <div className="absolute inset-0 z-10" onPointerDown={aoApertar} onPointerUp={aoSoltar} onPointerCancel={aoCancelar}
            onContextMenu={(e) => e.preventDefault()} />
          <button className="sr-only" onClick={() => go(-1)}>Slide anterior</button>
          <button className="sr-only" onClick={() => go(1)}>Próximo slide</button>

          {/* barras de progresso */}
          <div className="absolute left-0 right-0 z-20 flex gap-1 px-3 pointer-events-none" style={{ top: topoPlayer }}>
            {deck.slides.map((s, i) => (
              <div key={i} className="flex-1 h-[3px] rounded-full overflow-hidden" style={{ background: `${slide.theme.ink}38` }}>
                {i < idx && <div className="h-full w-full" style={{ background: slide.theme.ink }} />}
                {i === idx && (
                  <div key={`p${idx}`} className="h-full w-full wr-progresso"
                    style={{ background: slide.theme.ink, '--dur': `${s.duracao || DURACAO_PADRAO}ms` } as CSSProperties}
                    onAnimationEnd={() => { if (!last) go(1); }} />
                )}
              </div>
            ))}
          </div>

          {/* som + fechar (na linha da marca do slide) */}
          <div className="absolute right-2 z-20 flex items-center gap-1" style={{ top: `calc(env(safe-area-inset-top, 0px) + 22px)` }}>
            <button onClick={alternarSom} aria-label={somLigado ? 'Desligar som' : 'Ligar som'} aria-pressed={!somLigado}
              className="w-11 h-11 rounded-full flex items-center justify-center transition-transform active:scale-90"
              style={{ color: slide.theme.ink }}>
              {somLigado ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
            <button onClick={fechar} aria-label="Fechar"
              className="w-11 h-11 rounded-full flex items-center justify-center transition-transform active:scale-90"
              style={{ color: slide.theme.ink }}>
              <X size={22} />
            </button>
          </div>

          {/* compartilhar */}
          <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center pointer-events-none"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)' }}>
            {last ? (
              <button onClick={compartilhar} disabled={share === 'working'}
                className="pointer-events-auto inline-flex items-center gap-2 px-6 h-[52px] rounded-full text-[15px] font-bold shadow-xl transition-transform active:scale-95 disabled:opacity-80"
                style={{ background: slide.theme.ink, color: slide.theme.bg }}>
                {share === 'working' ? <><Loader2 size={17} className="animate-spin" /> Gerando imagem…</>
                  : share === 'done' ? <><Check size={17} /> Pronto!</>
                  : <><Share2 size={17} /> Compartilhar no story</>}
              </button>
            ) : (
              <button onClick={compartilhar} disabled={share === 'working'} aria-label="Compartilhar este slide"
                className="pointer-events-auto ml-auto mr-4 w-11 h-11 rounded-full flex items-center justify-center transition-transform active:scale-90"
                style={{ background: `${slide.theme.ink}1f`, color: slide.theme.ink }}>
                {share === 'working' ? <Loader2 size={18} className="animate-spin" /> : share === 'done' ? <Check size={18} /> : <Download size={18} />}
              </button>
            )}
          </div>

          {segurando && (
            <div aria-hidden className="absolute inset-x-0 z-20 flex justify-center pointer-events-none" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 74px)' }}>
              <span className="px-3 py-1 rounded-full text-[12px] font-bold" style={{ background: `${slide.theme.ink}26`, color: slide.theme.ink }}>pausado</span>
            </div>
          )}
        </div>
      </div>

      {/* setas (computador) */}
      <button onClick={() => go(-1)} disabled={idx === 0} aria-label="Anterior"
        className="hidden sm:flex absolute left-6 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-all disabled:opacity-20">
        <ChevronLeft size={20} />
      </button>
      <button onClick={() => go(1)} disabled={last} aria-label="Próximo"
        className="hidden sm:flex absolute right-6 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-all disabled:opacity-20">
        <ChevronRight size={20} />
      </button>

      {/* palco da imagem do story: fora da tela, 1080×1920, estado final */}
      {exportar != null && (
        <div aria-hidden style={{ position: 'fixed', left: -12000, top: 0, width: 1080, height: 1920, pointerEvents: 'none' }}>
          <div ref={exportRef} style={{ width: 1080, height: 1920 }}>
            <SlideView slide={deck.slides[exportar]} deck={deck} congelado ativo={false} exportar />
          </div>
        </div>
      )}
    </div>
  );
}
