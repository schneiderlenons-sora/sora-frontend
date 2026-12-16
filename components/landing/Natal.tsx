'use client';

import { useEffect, useState } from 'react';
import { ehNatal } from '@/lib/natal';

// Decoração de Natal da landing. Só aparece depois de montar (a página pode ter
// sido gerada antes do dia 25) e é toda `absolute`: não empurra nada de lugar.

/** true só durante a promoção, e só no navegador. */
export function useNatal() {
  const [natal, setNatal] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setNatal(ehNatal()); }, []);
  return natal;
}

/** Gorro no canto do celular. O pai precisa ser `relative` (a moldura do iPhone). */
export function GorroNatal() {
  if (!useNatal()) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/landing/natal/gorro.webp" alt="" aria-hidden width={484} height={327}
         className="absolute z-30 w-[58%] h-auto left-[-19%] top-[-10.5%] -rotate-[15deg] pointer-events-none select-none
                    drop-shadow-[0_8px_8px_rgba(0,0,0,0.35)] animate-[fade-in_500ms_ease-out_both]" />
  );
}

const FLOCOS = Array.from({ length: 18 }, (_, i) => ({
  x: (i * 37 + 11) % 100, t: 3 + ((i * 7) % 5), dur: 11 + ((i * 5) % 9), ini: -((i * 13) % 19), o: 0.35 + ((i * 3) % 5) / 10,
}));

/** Festão no alto do hero + neve leve. Vai logo depois do fundo da seção. */
export function EnfeiteNatal() {
  if (!useNatal()) return null;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none animate-[fade-in_700ms_ease-out_both]">
      <style>{`
        @keyframes neve-natal { from { transform: translate3d(0,-20px,0) } 50% { transform: translate3d(16px,410px,0) } to { transform: translate3d(-8px,840px,0) } }
        @media (prefers-reduced-motion: reduce) { .neve-natal { display: none } }
      `}</style>
      <div className="absolute top-0 inset-x-0 h-[40px] lg:h-[68px] bg-repeat-x bg-top"
           style={{ backgroundImage: 'url(/landing/natal/festao.webp)', backgroundSize: 'auto 100%' }} />
      {FLOCOS.map((f, i) => (
        <span key={i} className="neve-natal absolute top-0 rounded-full bg-sky-300/70 dark:bg-white"
              style={{ left: `${f.x}%`, width: f.t, height: f.t, opacity: f.o, animation: `neve-natal ${f.dur}s linear ${f.ini}s infinite` }} />
      ))}
    </div>
  );
}
