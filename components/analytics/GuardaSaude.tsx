'use client';

// A Saúde e o Bem-estar nunca dividem a página com pixel de anúncio (ver lib/pixels.ts).
// Clique num link pra lá com pixel carregado vira carregamento completo, ANTES
// de o Next trocar a URL (o pixel ouviria a troca). Navegação por código cai no
// recarregamento de baixo.

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { rotaSemPixel } from '@/lib/pixels';

const temPixel = () => !!(window as unknown as { __soraPixel?: number }).__soraPixel;

export default function GuardaSaude() {
  const rota = usePathname();
  useEffect(() => {
    if (rotaSemPixel(rota) && temPixel()) window.location.reload();
  }, [rota]);
  useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !temPixel()) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || a.target === '_blank' || a.origin !== window.location.origin || !rotaSemPixel(a.pathname)) return;
      e.preventDefault();
      // Sem os parâmetros de rastreio (a Utmify enfia `utm_*`, `src`, `sck`, `xcod` em todo
      // link da página), mas com os do painel: jogar a busca inteira fora perdia `?aba=mapa`.
      const u = new URL(a.href);
      for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|src|sck|xcod|fbclid|gclid)$/i.test(k)) u.searchParams.delete(k);
      window.location.assign(u.pathname + u.search + u.hash);
    };
    window.addEventListener('click', aoClicar, true);
    return () => window.removeEventListener('click', aoClicar, true);
  }, []);
  return null;
}
