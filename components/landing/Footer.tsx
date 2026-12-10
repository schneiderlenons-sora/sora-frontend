'use client';

import { useEffect, useRef, useState } from 'react';
import SelosLojas from './SelosLojas';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Mail, MessageCircle } from 'lucide-react';
import { EMAIL_CONTATO, LINK_WHATSAPP, WHATSAPP_EXIBIDO, LINK_INSTAGRAM } from '@/lib/contato';

// Rodapé em português (10/12/2026). No celular as colunas ficam em pares:
// Produto | Empresa e Suporte | Legal, tudo centralizado. WhatsApp e Contato
// abrem um cartãozinho em cima do link. /es e /copia usam o FooterAntigo.

type Cartao = 'whatsapp' | 'contato';
type Item = { label: string; href?: string; acao?: 'topo' | 'planos'; cartao?: Cartao };

const COLUNAS: { titulo: string; links: Item[] }[] = [
  { titulo: 'Produto', links: [
    { label: 'Recursos', href: '#', acao: 'topo' },
    { label: 'Planos', href: '/#pricing', acao: 'planos' },
  ] },
  { titulo: 'Empresa', links: [
    { label: 'Sobre nós', href: '/sobre' },
    { label: 'Blog', href: '/blog' },
    { label: 'Imprensa', href: '/imprensa' },
  ] },
  { titulo: 'Suporte', links: [
    { label: 'Central de ajuda', href: '/centraldeajuda' },
    { label: 'WhatsApp', cartao: 'whatsapp' },
    { label: 'Status do sistema', href: '/status' },
    { label: 'Contato', cartao: 'contato' },
  ] },
  { titulo: 'Legal', links: [
    { label: 'Termos de uso', href: '/termos' },
    { label: 'Privacidade', href: '/privacidade' },
    { label: 'LGPD', href: '/privacidade#lgpd' },
    { label: 'Excluir conta', href: '/excluir-conta' },
  ] },
];

const LINK = 'inline-block py-1.5 text-sm text-zinc-700 dark:text-white/65 hover:text-zinc-950 dark:hover:text-white transition-colors';

export default function Footer() {
  const t = useTranslations('footer');
  const [aberto, setAberto] = useState<Cartao | null>(null);
  const refAberto = useRef<HTMLLIElement>(null);

  // Fecha o cartãozinho ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!refAberto.current?.contains(e.target as Node)) setAberto(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(null); };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  const clicar = (e: React.MouseEvent, acao?: Item['acao']) => {
    if (acao === 'topo') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (acao === 'planos') {
      const el = document.getElementById('pricing');
      if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth' }); }
    }
  };

  return (
    <footer className="relative border-t border-zinc-200/50 dark:border-white/[0.04] pt-20 pb-10">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">

        {/* Linha principal */}
        <div className="grid grid-cols-2 md:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] gap-x-4 gap-y-10 md:gap-10 mb-16 text-center md:text-left">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1 flex flex-col items-center md:items-start">
            <Link href="/" className="inline-flex items-center gap-2.5 mb-4">
              <img src="/sora-icon.png" alt="Sora" width={32} height={32} className="w-8 h-8 rounded-lg shadow-sm" />
              <span className="font-bold text-lg tracking-tight">Sora</span>
            </Link>
            <p className="text-sm text-zinc-600 dark:text-white/60 leading-relaxed max-w-sm">
              {t('tagline')}
            </p>
            <div className="flex items-center gap-3 mt-6">
              <a href={LINK_INSTAGRAM} target="_blank" rel="noopener noreferrer" aria-label="Instagram da Sora"
                 className={`${SOCIAL} hover:text-zinc-950 dark:hover:text-white hover:border-zinc-300 dark:hover:border-white/[0.18] transition-all`}>
                <InstaSvg />
              </a>
              {/* Sem perfil ainda: ficam só como ícones */}
              <span aria-hidden className={SOCIAL}><XSvg /></span>
              <span aria-hidden className={SOCIAL}><LinkedInSvg /></span>
              <span aria-hidden className={SOCIAL}><YouTubeSvg /></span>
            </div>
            <SelosLojas pequeno className="mt-5 justify-center md:justify-start" />
          </div>

          {/* Colunas */}
          {COLUNAS.map(c => (
            <div key={c.titulo}>
              <h4 className="text-[11px] font-bold tracking-widest uppercase text-zinc-500 dark:text-white/40 mb-3">{c.titulo}</h4>
              <ul className="space-y-0.5">
                {c.links.map(l => {
                  const meu = l.cartao && aberto === l.cartao;
                  return (
                    <li key={l.label} ref={meu ? refAberto : undefined} className="relative">
                      {l.cartao ? (
                        <>
                          <button type="button" aria-expanded={!!meu} onClick={() => setAberto(meu ? null : l.cartao!)} className={`${LINK} cursor-pointer`}>
                            {l.label}
                          </button>
                          {meu && <CartaoContato tipo={l.cartao} />}
                        </>
                      ) : (
                        <a href={l.href} onClick={e => clicar(e, l.acao)} className={LINK}>{l.label}</a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Selo compliance + Status */}
        <div className="flex flex-wrap items-center justify-center md:justify-between gap-4 py-6 border-t border-zinc-200 dark:border-white/[0.06]">
          <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-white/40">
            <Link href="/status" className="flex items-center gap-2 hover:text-zinc-800 dark:hover:text-white/70">
              <span className="relative flex w-1.5 h-1.5">
                <span className="absolute inset-0 rounded-full animate-ping bg-green-500 opacity-50" />
                <span className="relative rounded-full w-1.5 h-1.5 bg-green-500" />
              </span>
              {t('sistemasOk')}
            </Link>
            <span className="hidden sm:inline w-px h-3 bg-zinc-300 dark:bg-white/15" />
            <span className="hidden sm:inline">{t('compliance')}</span>
          </div>

          <p className="text-xs text-zinc-500 dark:text-white/40">
            © {new Date().getFullYear()} Sora · {t('feitoNoBrasil')}
          </p>
        </div>
      </div>
    </footer>
  );
}

// Cartãozinho que abre em cima do link
function CartaoContato({ tipo }: { tipo: Cartao }) {
  return (
    <div role="dialog" aria-label={tipo === 'whatsapp' ? 'WhatsApp da Sora' : 'Contato da Sora'}
         className="absolute bottom-full left-1/2 -translate-x-1/2 md:left-0 md:translate-x-0 z-20 mb-2 w-[200px] rounded-2xl bg-white p-3.5 text-center ring-1 ring-zinc-200 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.35)] dark:bg-zinc-900 dark:ring-white/10">
      {tipo === 'contato' && (
        <div className="mb-3 border-b border-zinc-100 pb-3 dark:border-white/10">
          <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-white/50"><Mail size={13} aria-hidden />E-mail</p>
          <a href={`mailto:${EMAIL_CONTATO}`} className="mt-0.5 block text-[13px] font-bold text-zinc-900 dark:text-white break-all">{EMAIL_CONTATO}</a>
        </div>
      )}
      <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-white/50"><MessageCircle size={13} aria-hidden />WhatsApp</p>
      <p className="mt-0.5 text-[14px] font-bold tabular-nums text-zinc-900 dark:text-white">{WHATSAPP_EXIBIDO}</p>
      <a href={LINK_WHATSAPP} target="_blank" rel="noopener noreferrer"
         className="mt-2.5 flex h-10 items-center justify-center rounded-xl bg-[#1F9D55] text-[13px] font-bold text-white hover:bg-[#188046]">
        Chamar no WhatsApp
      </a>
    </div>
  );
}

const SOCIAL = 'w-9 h-9 rounded-xl flex items-center justify-center border border-zinc-200 dark:border-white/[0.08] bg-white/40 dark:bg-white/[0.02] text-zinc-600 dark:text-white/70';

const InstaSvg = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2" width="20" height="20" rx="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);
const XSvg = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);
const LinkedInSvg = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect x="2" y="9" width="4" height="12" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);
const YouTubeSvg = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
    <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
  </svg>
);
