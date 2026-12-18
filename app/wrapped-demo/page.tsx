'use client';

// Vitrine do Wrapped com dados de EXEMPLO (lib/wrapped/mock.ts), pra conferir o
// design sem login. Só existe fora da produção.
//
//   /wrapped-demo?d=fin|ano|grow          o player
//   /wrapped-demo?d=fin&s=3               abre no 4º slide
//   /wrapped-demo?d=fin&s=3&export=1      a imagem do story (1080×1920, reduzida)
import { notFound, useSearchParams } from 'next/navigation';
import { Suspense, useMemo } from 'react';
import WrappedPlayer from '@/components/wrapped/WrappedPlayer';
import { SlideView } from '@/components/wrapped/slides';
import { construirDeckFinance, construirDeckGrow } from '@/lib/wrapped/build';
import { financasAno, financasMes, growMes } from '@/lib/wrapped/mock';
import { classeFontes } from '@/components/wrapped/fontes';
import '@/components/wrapped/wrapped.css';

function Demo() {
  const q = useSearchParams();
  const d = q.get('d') || 'fin';
  const s = Number(q.get('s') || 0);
  const deck = useMemo(() => (d === 'grow' ? construirDeckGrow(growMes) : construirDeckFinance(d === 'ano' ? financasAno : financasMes)), [d]);
  if (q.get('export')) {
    return (
      <div className={classeFontes} style={{ width: 1080 * 0.36, height: 1920 * 0.36, overflow: 'hidden' }}>
        <div style={{ width: 1080, height: 1920, transform: 'scale(0.36)', transformOrigin: '0 0' }}>
          <SlideView slide={deck.slides[Math.min(s, deck.slides.length - 1)]} deck={deck} congelado ativo={false} exportar />
        </div>
      </div>
    );
  }
  return <div className={classeFontes}><WrappedPlayer key={`${d}-${s}`} deck={{ ...deck, slides: deck.slides.slice(s) }} voltarHref="/wrapped-demo" /></div>;
}

export default function WrappedDemo() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Suspense><Demo /></Suspense>;
}
