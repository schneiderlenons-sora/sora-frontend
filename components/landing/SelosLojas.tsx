'use client';

import { useLocale } from 'next-intl';
import { LINK_PLAY_STORE } from '@/lib/play-store';

// Selos OFICIAIS das lojas (public/landing/lojas), sem alteração de cor ou forma.
// Do arquivo do Google saiu só a margem transparente, pra alinhar os dois.
// O selo do Google é mais comprido que o da Apple: com a mesma altura parecia
// maior. As alturas abaixo dão a mesma ÁREA aos dois.
// `pequeno` = topo e rodapé (o link mantém 44 px de toque); `topo` = sem adiar a carga.
// ⚠️ Só em página pública: some no app de iPhone (`oculto-no-app-ios`).
const LINK_APP_STORE = 'https://apps.apple.com/br/app/id6827597771';

export default function SelosLojas({ className = '', topo = false, pequeno = topo }: { className?: string; topo?: boolean; pequeno?: boolean }) {
  const es = useLocale() === 'es';
  const [altPlay, altApple] = pequeno ? ['h-[32px]', 'h-[34px]'] : ['h-[42px]', 'h-[44px]'];
  const carga = topo ? 'eager' : 'lazy';
  const foco = 'flex items-center min-h-[44px] rounded-[8px] transition-transform active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#61ce70]';
  return (
    <div className={`oculto-no-app-ios flex flex-wrap items-center ${pequeno ? 'gap-x-2.5' : 'gap-3'} ${className}`}>
      <a href={LINK_PLAY_STORE} target="_blank" rel="noopener noreferrer" className={foco}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/landing/lojas/play-${es ? 'es' : 'pt'}.png`} alt={es ? 'Disponible en Google Play' : 'Disponível no Google Play'} width={148} height={44} loading={carga} className={`${altPlay} w-auto`} />
      </a>
      <a href={LINK_APP_STORE} target="_blank" rel="noopener noreferrer" className={foco}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/landing/lojas/apple-${es ? 'es-mx' : 'pt-br'}.svg`} alt={es ? 'Descárgalo en el App Store' : 'Baixar na App Store'} width={132} height={44} loading={carga} className={`${altApple} w-auto`} />
      </a>
    </div>
  );
}
