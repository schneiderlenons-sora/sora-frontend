'use client';

// Peças de movimento do Wrapped (dez/2026). As classes estão em wrapped.css.
import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { som } from '@/lib/wrapped/som';

// ─── Contexto do slide ─────────────────────────────────────────────────────
// `congelado`: render pra imagem do story (tudo no estado final, sem som).
// `ativo`: é o slide da frente (o de trás, durante a transição, não toca som).
export const SlideCtx = createContext<{ congelado: boolean; ativo: boolean }>({ congelado: false, ativo: true });
export const useSlide = () => useContext(SlideCtx);

const atraso = (d?: number): CSSProperties | undefined => (d ? ({ '--d': `${d}ms` } as CSSProperties) : undefined);

/** Sobe e aparece. */
export function Sobe({ d, className = '', children, style }: { d?: number; className?: string; children: ReactNode; style?: CSSProperties }) {
  return <div className={`wr-sobe ${className}`} style={{ ...atraso(d), ...style }}>{children}</div>;
}

/** Linha que sobe por trás de uma máscara (título de cartaz). */
export function Linha({ d, className = '', children, style }: { d?: number; className?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <span className={`wr-linha ${className}`} style={style}>
      <span style={atraso(d)}>{children}</span>
    </span>
  );
}

/** Palavra quebrada em letras, cada uma entrando com um atraso. */
export function Letras({ texto, d = 0, passo = 45, className = '' }: { texto: string; d?: number; passo?: number; className?: string }) {
  return (
    <span className={className} aria-label={texto}>
      {Array.from(texto).map((ch, i) => (
        <span key={i} aria-hidden className="wr-letra" style={atraso(d + i * passo)}>
          {ch === ' ' ? ' ' : ch}
        </span>
      ))}
    </span>
  );
}

export function Pop({ d, className = '', children, style }: { d?: number; className?: string; children: ReactNode; style?: CSSProperties }) {
  return <div className={`wr-pop ${className}`} style={{ ...atraso(d), ...style }}>{children}</div>;
}

/** Grão de papel estático (não anima: textura sem custo por quadro). */
const RUIDO = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>',
)}")`;
export function Grao({ opacidade = 0.22 }: { opacidade?: number }) {
  return <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: RUIDO, backgroundSize: '180px 180px', opacity: opacidade }} />;
}

/**
 * Número que conta até o valor (ease-out), com tique de som subindo e um sino
 * quando chega. Congelado (imagem do story) mostra direto o valor final.
 */
export function Contador({ valor, formatar, d = 0, ms = 1500 }: { valor: number; formatar: (n: number) => string; d?: number; ms?: number }) {
  const { congelado, ativo } = useSlide();
  const [v, setV] = useState(0);
  const raf = useRef(0);
  // `ativo` por ref: quando o slide vai pra camada de trás, o número não pode
  // recomeçar a contar (só para de fazer som).
  const ativoRef = useRef(ativo);
  useEffect(() => { ativoRef.current = ativo; }, [ativo]);
  useEffect(() => {
    if (congelado) return;
    const reduzido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let inicio = 0;
    const timer = setTimeout(() => {
      const passo = (t: number) => {
        if (!inicio) inicio = t;
        const p = reduzido ? 1 : Math.min(1, (t - inicio) / ms);
        const e = 1 - Math.pow(1 - p, 4);
        setV(valor * e);
        if (ativoRef.current) som().tick(e);
        if (p < 1) raf.current = requestAnimationFrame(passo);
        else if (ativoRef.current) som().revelar();
      };
      raf.current = requestAnimationFrame(passo);
    }, d);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf.current); };
  }, [valor, ms, d, congelado]);
  return <>{formatar(congelado ? valor : v)}</>;
}

/** Texto correndo em círculo (o selo que gira na capa). */
export function TextoCircular({ texto, cor, className = '' }: { texto: string; cor: string; className?: string }) {
  const id = `wr-c-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <defs><path id={id} d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0" /></defs>
      <text fill={cor} style={{ fontSize: 15.5, fontWeight: 700, letterSpacing: '0.18em', fontFamily: 'var(--wr-display)' }}>
        <textPath href={`#${id}`}>{texto}</textPath>
      </text>
    </svg>
  );
}

/** Som de item entrando (ranking, lista), no tempo da animação dele. */
export function useSonsEmSequencia(n: number, inicio: number, passo: number) {
  const { congelado, ativo } = useSlide();
  useEffect(() => {
    if (congelado || !ativo) return;
    const ts = Array.from({ length: n }, (_, i) => setTimeout(() => som().pop(n - 1 - i), inicio + i * passo));
    return () => ts.forEach(clearTimeout);
  }, [n, inicio, passo, congelado, ativo]);
}

/** Dispara um efeito único quando o slide entra (ex.: brilho do final). */
export function useSomAoEntrar(fn: () => void, d = 0) {
  const { congelado, ativo } = useSlide();
  useEffect(() => {
    if (congelado || !ativo) return;
    const t = setTimeout(fn, d);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [congelado, ativo, d]);
}
