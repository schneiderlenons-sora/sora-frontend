import Link from 'next/link';
import { EMAIL_CONTATO, LINK_WHATSAPP, WHATSAPP_EXIBIDO } from '@/lib/contato';

// Molde das páginas do rodapé (sobre, blog, imprensa, central de ajuda,
// status). Leve de propósito: sem preço nem plano (também abrem no app de
// iPhone). Centralizado no celular, alinhado à esquerda no computador.

export const H2 = 'text-xl font-bold tracking-tight text-zinc-900 dark:text-white mb-2';
export const CARTAO = 'rounded-2xl p-5 bg-zinc-50 ring-1 ring-zinc-200/80 dark:bg-white/[0.03] dark:ring-white/[0.08]';
export const BOTAO = 'inline-flex h-11 items-center justify-center rounded-xl bg-[#1F9D55] px-5 text-sm font-bold text-white hover:bg-[#188046]';
export const BOTAO_SEC = 'inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-bold text-zinc-800 ring-1 ring-zinc-300 hover:bg-zinc-100 dark:text-white/85 dark:ring-white/15 dark:hover:bg-white/[0.06]';

const PAGINAS = [
  ['/sobre', 'Sobre nós'], ['/blog', 'Blog'], ['/imprensa', 'Imprensa'],
  ['/centraldeajuda', 'Central de ajuda'], ['/status', 'Status'],
  ['/privacidade', 'Privacidade'], ['/termos', 'Termos'],
];

export default function PaginaSimples({ titulo, sub, children }: { titulo: string; sub: string; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-white dark:bg-[#0a0a0a] text-zinc-900 dark:text-white">
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-10 sm:py-14 text-center lg:text-left">
        <Link href="/" className="inline-flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sora-icon.png" alt="" width={32} height={32} className="w-8 h-8 rounded-lg shadow-sm" />
          <span className="font-bold text-lg tracking-tight">Sora</span>
        </Link>
        <h1 className="mt-10 text-3xl sm:text-4xl font-bold leading-tight tracking-[-0.03em] text-balance">{titulo}</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-zinc-600 dark:text-white/65">{sub}</p>

        <div className="mt-10 space-y-10 text-[15px] leading-relaxed text-zinc-700 dark:text-white/75">{children}</div>

        <footer className="mt-14 border-t border-zinc-200 dark:border-white/10 pt-6 text-sm text-zinc-500 dark:text-white/50">
          <nav className="flex flex-wrap justify-center lg:justify-start gap-x-4">
            {PAGINAS.map(([href, nome]) => (
              <Link key={href} href={href} className="py-1.5 hover:text-zinc-900 dark:hover:text-white">{nome}</Link>
            ))}
          </nav>
          <p className="mt-3">
            <a href={`mailto:${EMAIL_CONTATO}`} className="font-semibold">{EMAIL_CONTATO}</a>
            {' · '}
            <a href={LINK_WHATSAPP} target="_blank" rel="noopener noreferrer" className="font-semibold">{WHATSAPP_EXIBIDO}</a>
          </p>
        </footer>
      </div>
    </main>
  );
}
