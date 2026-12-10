'use client';

import { useState } from 'react';
import { ChevronDown, Store } from 'lucide-react';
import NegociosShowcase from '../NegociosShowcase';

// Negócios é outro público: na /sora vira uma faixa, e a seção completa só
// abre pra quem tocar. Não existe página pública do Sora Negócios (/negocios
// é o painel, pede login), por isso ela abre aqui mesmo.

export default function FaixaNegocios() {
  const [aberto, setAberto] = useState(false);
  return (
    <section className="relative py-12 lg:py-16 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <div className="flex flex-col items-center text-center gap-5 sm:flex-row sm:text-left rounded-3xl border border-zinc-200 bg-zinc-50 p-6 lg:p-8 dark:border-white/[0.08] dark:bg-white/[0.02]">
          <span className="grid place-items-center shrink-0 w-12 h-12 rounded-2xl bg-[#61ce70]/15">
            <Store size={22} className="text-[#1F7A45] dark:text-[#7FE09A]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl lg:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">Tem um negócio? A Sora cuida dele também.</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-600 dark:text-white/60">
              Caixa, vendas pelo WhatsApp, equipe e DRE, separados do seu dinheiro pessoal. No plano Platinum.
            </p>
          </div>
          <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} aria-controls="sora-negocios"
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-2xl text-[15px] font-semibold border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100 transition-colors dark:border-white/15 dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61ce70]">
            {aberto ? 'Fechar' : 'Ver como funciona'}
            <ChevronDown size={17} aria-hidden className={`transition-transform duration-200 ${aberto ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      <div id="sora-negocios" hidden={!aberto} className="[&>section]:border-t-0! [&>section]:pt-10! [&>section]:pb-4!">
        {aberto && <NegociosShowcase claro />}
      </div>
    </section>
  );
}
