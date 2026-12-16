'use client';

import { useNatal } from '@/components/landing/Natal';

// Letras altas (a haste sobe acima das outras): o gorro precisa subir junto.
// Maiúscula e letra com acento também contam como altas.
const ALTA = /[bdfhkltij\p{Lu}áéíóúâêôãõà0-9]$/u;

/**
 * Gorrinho de Natal na saudação do painel. Some sozinho depois de 25/12
 * (`lib/natal.ts`). O pai precisa ser `relative`; é `absolute`, então não muda
 * nada de lugar.
 * - Celular ("Bom dia, Fulano"): na ÚLTIMA letra. Passar `texto`, e o pai com a
 *   largura do texto (`w-fit`). ⚠️ Fora do <h1>: o `truncate` cortaria o gorro.
 * - Computador/iPad (`inicio`): na PRIMEIRA letra, virado pra esquerda. A frase
 *   de lá quebra em duas linhas, e no fim dela o gorro encostava no nome.
 */
export default function GorroSaudacao({ texto = '', inicio = false }: { texto?: string; inicio?: boolean }) {
  if (!useNatal()) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/natal/gorro-mini.webp" alt="" aria-hidden width={132} height={89}
         className={`absolute h-auto max-w-none pointer-events-none select-none
                    drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)] animate-[fade-in_400ms_ease-out_both]
                    ${inicio ? 'w-[32px] left-[-10px] -scale-x-100 -rotate-[14deg]' : 'w-[30px] right-[-11px] rotate-[14deg]'}`}
         style={{ top: inicio ? -11 : ALTA.test(texto) ? -13 : -8 }} />
  );
}
