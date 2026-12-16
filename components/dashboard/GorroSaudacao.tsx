'use client';

import { useNatal } from '@/components/landing/Natal';

// Letras altas (a haste sobe acima das outras): o gorro precisa subir junto.
// Maiúscula, letra com acento e "!" também contam como altas.
const ALTA = /[bdfhkltij\p{Lu}áéíóúâêôãõà0-9!]$/u;

/**
 * Gorrinho de Natal na última letra da saudação (celular e desktop). Some sozinho depois
 * de 25/12 (`lib/natal.ts`). O pai precisa ser `relative` e ter a largura do
 * texto (`w-fit`); é `absolute`, então não muda nada de lugar.
 * ⚠️ Fica FORA do <h1>: lá dentro o `truncate` cortaria o gorro.
 */
export default function GorroSaudacao({ texto }: { texto: string }) {
  if (!useNatal()) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/natal/gorro-mini.webp" alt="" aria-hidden width={132} height={89}
         className="absolute w-[30px] h-auto max-w-none right-[-11px] rotate-[14deg] pointer-events-none select-none
                    drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)] animate-[fade-in_400ms_ease-out_both]"
         style={{ top: ALTA.test(texto) ? -13 : -8 }} />
  );
}
