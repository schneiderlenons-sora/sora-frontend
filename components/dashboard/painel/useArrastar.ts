'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { IdCard } from '@/lib/painel-layout';

// =============================================================================
// ARRASTAR CARD, sem biblioteca: um "fantasma" segue o dedo e a grade se rearruma
// embaixo dele.
//
// ⚠️ No TOQUE o card só se solta depois de segurar (SEGURAR_MS): antes disso o
//    gesto é rolagem, e a pessoa precisa conseguir rolar o painel em edição.
//    Quem impede a rolagem depois é o `touchmove` NÃO passivo, que tem de estar
//    registrado desde o pointerdown (registrado depois, o Safari ignora).
// ⚠️ Durante a edição o DOM NÃO muda de ordem, só o `order` do CSS: mover o nó
//    que recebeu o toque cancela o gesto no meio.
// ⚠️ Alvo repetido é ignorado até o dedo sair dele: um card pequeno jogado sobre
//    um grande continua embaixo do dedo depois da troca, e sem isto os dois
//    ficariam trocando de lugar sem parar.
// =============================================================================

const SEGURAR_MS = 190;
const FOLGA_TOQUE = 10;
const FOLGA_MOUSE = 4;
const BORDA_ROLAGEM = 96;

const semMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useArrastar({ grade, itens, onMover, onSoltar }: {
  grade: React.RefObject<HTMLDivElement | null>;
  itens: IdCard[];
  onMover: (id: IdCard, alvo: IdCard) => void;
  onSoltar: () => void;
}) {
  const [arrastando, setArrastando] = useState<IdCard | null>(null);
  const ref = useRef({ itens, onMover, onSoltar });
  useLayoutEffect(() => { ref.current = { itens, onMover, onSoltar }; });
  const encerrar = useRef<(() => void) | null>(null);

  // ── A grade desliza pro lugar novo (FLIP) ──────────────────────────────────
  const antes = useRef<Map<string, DOMRect> | null>(null);
  const nos = useCallback(
    () => Array.from(grade.current?.querySelectorAll<HTMLElement>('[data-card]') || []).filter((n) => n.offsetParent),
    [grade],
  );
  /** Chamar ANTES de mudar a ordem, o tamanho ou a lista. */
  const fotografar = useCallback(() => {
    antes.current = new Map(nos().map((n) => [n.dataset.card!, n.getBoundingClientRect()]));
  }, [nos]);
  useLayoutEffect(() => {
    const a = antes.current;
    if (!a) return;
    antes.current = null;
    if (semMovimento()) return;
    for (const n of nos()) {
      n.getAnimations().forEach((x) => x.cancel());
      const de = a.get(n.dataset.card!);
      const para = n.getBoundingClientRect();
      if (!de) {
        n.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
        continue;
      }
      const dx = de.left - para.left;
      const dy = de.top - para.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: 320, easing: 'cubic-bezier(.2,.85,.25,1)' });
    }
  });

  const iniciar = useCallback((id: IdCard, e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || encerrar.current) return;
    const no = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-card]');
    const rolagem = no?.closest<HTMLElement>('main');
    if (!no || !rolagem) return;
    const pid = e.pointerId;
    const toque = e.pointerType !== 'mouse';
    const x0 = e.clientX;
    const y0 = e.clientY;
    let x = x0;
    let y = y0;
    let fantasma: HTMLElement | null = null;
    let quadro = 0;
    let ultimoAlvo: string | null = null;
    let folga = { x: 0, y: 0 };
    let espera: ReturnType<typeof setTimeout> | null = null;

    const pintar = () => {
      if (fantasma) fantasma.style.transform = `translate3d(${x - folga.x}px, ${y - folga.y}px, 0) scale(1.03)`;
    };
    const procurar = () => {
      const g = grade.current;
      if (!g || !fantasma) return;
      // offsetLeft/Top ignoram a animação em curso: é a posição FINAL do card.
      const base = g.getBoundingClientRect();
      const px = x - base.left;
      const py = y - base.top;
      const lista = nos().filter((n) => n.dataset.card !== 'hero');
      let alvo = lista.find((n) => px >= n.offsetLeft && px <= n.offsetLeft + n.offsetWidth
        && py >= n.offsetTop && py <= n.offsetTop + n.offsetHeight)?.dataset.card ?? null;
      // Abaixo do último card: vai pro fim.
      if (!alvo && py > Math.max(0, ...lista.map((n) => n.offsetTop + n.offsetHeight))) {
        alvo = ref.current.itens[ref.current.itens.length - 1] ?? null;
      }
      if (!alvo || alvo === id) { ultimoAlvo = null; return; }
      if (alvo === ultimoAlvo) return;
      ultimoAlvo = alvo;
      ref.current.onMover(id, alvo as IdCard);
    };
    const laco = () => {
      const r = rolagem.getBoundingClientRect();
      const cima = y - r.top;
      const baixo = r.bottom - 56 - y;   // a barra de edição cobre o pé
      const v = cima < BORDA_ROLAGEM ? -(1 - Math.max(cima, 0) / BORDA_ROLAGEM)
        : baixo < BORDA_ROLAGEM ? 1 - Math.max(baixo, 0) / BORDA_ROLAGEM : 0;
      if (v) { rolagem.scrollTop += v * 15; procurar(); }
      quadro = requestAnimationFrame(laco);
    };
    const pegar = () => {
      espera = null;
      const r = no.getBoundingClientRect();
      folga = { x: x0 - r.left, y: y0 - r.top };
      fantasma = document.createElement('div');
      fantasma.className = 'painel-fantasma';
      fantasma.setAttribute('aria-hidden', 'true');
      fantasma.style.width = `${r.width}px`;
      fantasma.style.height = `${r.height}px`;
      const miolo = no.querySelector('[data-miolo]');
      if (miolo) fantasma.appendChild(miolo.cloneNode(true));
      document.body.appendChild(fantasma);
      pintar();
      setArrastando(id);
      navigator.vibrate?.(12);
      quadro = requestAnimationFrame(laco);
    };
    const limpar = () => {
      if (espera) clearTimeout(espera);
      cancelAnimationFrame(quadro);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      window.removeEventListener('touchmove', segurar);
      window.removeEventListener('keydown', tecla, true);
      encerrar.current = null;
    };
    const soltar = () => {
      limpar();
      const f = fantasma;
      fantasma = null;
      if (!f) return;
      const r = no.getBoundingClientRect();
      const fim = () => { f.remove(); setArrastando(null); };
      if (semMovimento()) fim();
      else {
        f.style.transition = 'transform 220ms cubic-bezier(.2,.8,.2,1)';
        f.style.transform = `translate3d(${r.left}px, ${r.top}px, 0) scale(1)`;
        setTimeout(fim, 220);
      }
      ref.current.onSoltar();
    };
    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      x = ev.clientX; y = ev.clientY;
      if (fantasma) { pintar(); procurar(); return; }
      const d = Math.hypot(x - x0, y - y0);
      if (toque) { if (d > FOLGA_TOQUE) limpar(); }   // era rolagem
      else if (d > FOLGA_MOUSE) pegar();
    };
    const segurar = (ev: TouchEvent) => { if (fantasma && ev.cancelable) ev.preventDefault(); };
    const tecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && fantasma) { ev.stopPropagation(); soltar(); } };

    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    window.addEventListener('touchmove', segurar, { passive: false });
    window.addEventListener('keydown', tecla, true);
    encerrar.current = () => { limpar(); fantasma?.remove(); };
    if (toque) espera = setTimeout(pegar, SEGURAR_MS);
  }, [grade, nos]);

  useEffect(() => () => encerrar.current?.(), []);

  return { arrastando, iniciar, fotografar };
}
