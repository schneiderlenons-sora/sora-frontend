// /copia: a landing principal como estava em 09/12/2026, guardada antes das
// mudanças aos poucos na /. Fora da busca: é o mesmo conteúdo da /.
import type { Metadata } from 'next';
import LandingPageCopia from '@/components/landing/LandingPageCopia';

export const revalidate = 0;

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return <LandingPageCopia />;
}
