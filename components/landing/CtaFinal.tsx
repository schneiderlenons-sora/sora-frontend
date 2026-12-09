'use client';

import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/contexts/AuthContext';

const BRAND = '#61ce70';

/** `claro`: o quadro segue o tema (verde-claro no tema claro). Sem ele, é
 *  escuro em qualquer tema, como na landing principal. */
export default function CtaFinal({ claro = false }: { claro?: boolean }) {
  const { user } = useAuth();
  const t = useTranslations('ctaFinal');
  const k = (escuro: string, luz: string) => (claro ? luz : escuro);

  return (
    <section className="relative py-24 lg:py-36 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="max-w-5xl mx-auto px-5 sm:px-8">

        <div className={`relative rounded-[2.5rem] overflow-hidden border p-12 sm:p-16 lg:p-24 text-center ${k('border-zinc-200 dark:border-white/[0.08]', 'border-[#61ce70]/25 bg-gradient-to-br from-[#f3fbf5] to-[#e0f3e6] dark:border-white/[0.08] dark:from-[#0a0a0a] dark:to-[#1a1a1e]')}`}
             style={claro ? undefined : { background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1a1e 100%)' }}>

          {/* Decorative bg */}
          <div aria-hidden className="absolute inset-0 pointer-events-none">
            {/* Mesh radial gradient */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] opacity-50"
                 style={{ background: `radial-gradient(ellipse, ${BRAND}30 0%, transparent 60%)` }} />
            {/* Grid pattern */}
            <div className="absolute inset-0 opacity-[0.04]"
                 style={{
                   backgroundImage: `linear-gradient(to right, ${claro ? '#14532d' : 'white'} 1px, transparent 1px), linear-gradient(to bottom, ${claro ? '#14532d' : 'white'} 1px, transparent 1px)`,
                   backgroundSize: '60px 60px',
                   maskImage: 'radial-gradient(ellipse at center, black 0%, transparent 70%)',
                   WebkitMaskImage: 'radial-gradient(ellipse at center, black 0%, transparent 70%)',
                 }} />
            {/* Noise */}
            <div className="absolute inset-0 opacity-[0.03] mix-blend-overlay"
                 style={{
                   backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
                 }} />
            {/* Floating dots */}
            <div className="absolute top-12 left-12 w-2 h-2 rounded-full opacity-60" style={{ background: BRAND }} />
            <div className="absolute top-20 right-16 w-1.5 h-1.5 rounded-full opacity-40" style={{ background: BRAND }} />
            <div className="absolute bottom-16 left-20 w-1.5 h-1.5 rounded-full opacity-40" style={{ background: BRAND }} />
            <div className="absolute bottom-24 right-12 w-2 h-2 rounded-full opacity-60" style={{ background: BRAND }} />
          </div>

          <div className={`relative ${k('text-white', 'text-zinc-900 dark:text-white')}`}>
            {/* Badge */}
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-6 border backdrop-blur-sm ${k('border-white/15 bg-white/5', 'border-zinc-900/10 bg-white/70 dark:border-white/15 dark:bg-white/5')}`}>
              <Sparkles size={11} style={{ color: BRAND }} />
              <span className="text-[11px] font-bold tracking-widest uppercase">{t('badge')}</span>
            </div>

            <h2 className="text-4xl sm:text-5xl lg:text-7xl font-bold leading-[1.02] tracking-[-0.03em] mb-6">
              {t('titulo1')}<br />
              <span className="text-transparent bg-clip-text" style={{ backgroundImage: `linear-gradient(135deg, ${BRAND} 0%, #4DAE61 100%)` }}>
                {t('titulo2')}
              </span>
            </h2>

            <p className={`text-lg lg:text-xl max-w-2xl mx-auto leading-relaxed mb-10 ${k('text-white/65', 'text-zinc-600 dark:text-white/65')}`}>
              {t('subtitulo')}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link href={user ? '/dashboard' : '#pricing'}
                    className="group inline-flex items-center gap-2 px-6 py-4 text-base font-bold text-white rounded-2xl shadow-[0_15px_50px_-10px_rgba(97,206,112,0.6)] hover:-translate-y-0.5 transition-all"
                    style={{ background: `linear-gradient(135deg, ${BRAND} 0%, #4DAE61 100%)` }}>
                {user ? t('botaoPainel') : t('botaoPlano')}
                <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
              </Link>

              <a href="#pricing"
                 className={`inline-flex items-center gap-2 px-6 py-4 text-base font-bold rounded-2xl border backdrop-blur-sm transition-all ${k('border-white/15 bg-white/[0.03] text-white/90 hover:bg-white/[0.08]', 'border-zinc-900/10 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-white/15 dark:bg-white/[0.03] dark:text-white/90 dark:hover:bg-white/[0.08]')}`}>
                {t('verPlanos')}
              </a>
            </div>

            <p className={`text-xs mt-8 ${k('text-white/40', 'text-zinc-500 dark:text-white/40')}`}>
              {t('rodape')}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
