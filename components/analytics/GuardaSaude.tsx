'use client';

// A Saúde nunca divide a página com pixel de anúncio (ver lib/pixels.ts).
// Clique num link pra lá com pixel carregado vira carregamento completo, ANTES
// de o Next trocar a URL (o pixel ouviria a troca). Navegação por código cai no
// recarregamento de baixo.

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { ROTA_SEM_PIXEL } from '@/lib/pixels';

const temPixel = () => !!(window as unknown as { __soraPixel?: number }).__soraPixel;

export default function GuardaSaude() {
  const rota = usePathname();
  useEffect(() => {
    if (rota?.startsWith(ROTA_SEM_PIXEL) && temPixel()) window.location.reload();
  }, [rota]);
  useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !temPixel()) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || a.target === '_blank' || a.origin !== window.location.origin || !a.pathname.startsWith(ROTA_SEM_PIXEL)) return;
      e.preventDefault();
      // Sem a busca: a Utmify enfia `utm_*` em todo link da página.
      window.location.assign(a.pathname);
    };
    window.addEventListener('click', aoClicar, true);
    return () => window.removeEventListener('click', aoClicar, true);
  }, []);
  return null;
}
