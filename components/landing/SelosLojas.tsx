'use client';

import { useLocale } from 'next-intl';
import { LINK_PLAY_STORE } from '@/lib/play-store';

// Selos OFICIAIS das lojas (public/landing/lojas), sem alteração de cor ou forma.
// Do arquivo do Google saiu só a margem transparente, pra alinhar os dois.
// ⚠️ Só em página pública: nunca dentro do app.
const LINK_APP_STORE = 'https://apps.apple.com/br/app/id6827597771';

export default function SelosLojas({ className = '' }: { className?: string }) {
  const es = useLocale() === 'es';
  const foco = 'rounded-[8px] transition-transform active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#61ce70]';
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <a href={LINK_PLAY_STORE} target="_blank" rel="noopener noreferrer" className={`block ${foco}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/landing/lojas/play-${es ? 'es' : 'pt'}.png`} alt={es ? 'Disponible en Google Play' : 'Disponível no Google Play'} width={148} height={44} loading="lazy" className="h-[44px] w-auto" />
      </a>
      <a href={LINK_APP_STORE} target="_blank" rel="noopener noreferrer" className={`block ${foco}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/landing/lojas/apple-${es ? 'es-mx' : 'pt-br'}.svg`} alt={es ? 'Descárgalo en el App Store' : 'Baixar na App Store'} width={132} height={44} loading="lazy" className="h-[44px] w-auto" />
      </a>
    </div>
  );
}
