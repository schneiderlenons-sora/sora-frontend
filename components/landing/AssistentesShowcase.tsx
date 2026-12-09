'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Eye } from 'lucide-react';

// A Sora no ChatGPT e no Claude (aba /conectar-ia). Só leitura.
//
// ⚠️ A janela é desenho NOSSO: não imitar a tela de nenhum dos dois. Os logos só
// dizem onde funciona; nunca "parceria" nem "integração oficial".
// ⚠️ `nota` diz quem tem: Premium e Platinum, ou o vitalício da Completa (que é
// Premium). O Kit e o Básico não têm.

type Resposta = { pergunta: string; texto: string; linhas: { nome: string; valor: string; parte: number }[] };
const IAS = [{ nome: 'ChatGPT', logo: '/landing/chatgpt.png' }, { nome: 'Claude', logo: '/brands/claude.png' }];
const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8560]';

// paragrafoKey: a / usa outra frase (pedido do dono, 09/12); /es e /copia seguem com a de sempre.
export default function AssistentesShowcase({ nota = 'planos', paragrafoKey = 'paragrafo' }: { nota?: 'planos' | 'vitalicio' | 'completa'; paragrafoKey?: 'paragrafo' | 'paragrafoEspecializada' }) {
  const t = useTranslations('assistentes');
  const [ia, setIa] = useState(0);
  const [qual, setQual] = useState(0);
  const respostas = t.raw('respostas') as Resposta[];
  const r = respostas[qual];

  return (
    <section id="chatgpt-claude" className="relative py-20 lg:py-28 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[0.82fr_1fr] gap-10 lg:gap-16 items-center">
        <div className="text-center lg:text-left">
          <h2 className="text-[34px] sm:text-5xl font-bold leading-[1.05] tracking-[-0.035em] text-balance text-zinc-900 dark:text-white">{t('titulo')}</h2>
          <p className="mt-5 text-lg leading-relaxed text-zinc-600 dark:text-white/65 max-w-[32rem] mx-auto lg:mx-0">{t(paragrafoKey)}</p>

          <p id="ia-perguntas" className="mt-8 text-[15px] font-semibold text-zinc-900 dark:text-white">{t('experimente')}</p>
          <div role="group" aria-labelledby="ia-perguntas" className="mt-3 flex flex-col border-y border-zinc-200 dark:border-white/10 divide-y divide-zinc-200 dark:divide-white/10">
            {respostas.map((x, i) => (
              <button key={x.pergunta} type="button" aria-pressed={qual === i} onClick={() => setQual(i)}
                className={`min-h-[54px] flex items-center justify-center lg:justify-start gap-3 text-center lg:text-left text-[16px] transition-colors ${FOCO} ${qual === i
                  ? 'font-semibold text-zinc-900 dark:text-white' : 'text-zinc-500 dark:text-white/55 hover:text-zinc-900 dark:hover:text-white'}`}>
                <span aria-hidden className={`w-[3px] h-6 rounded-full transition-colors ${qual === i ? 'bg-[#61ce70]' : 'bg-transparent'}`} />{x.pergunta}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-[28px] bg-zinc-100 dark:bg-[#17181a] dark:ring-1 dark:ring-white/[0.07] p-4 sm:p-7">
          <div role="group" aria-label={t('escolha')} className="flex gap-1 p-1 w-fit rounded-full bg-zinc-200/80 dark:bg-white/[0.07]">
            {IAS.map((x, i) => (
              <button key={x.nome} type="button" aria-pressed={ia === i} onClick={() => setIa(i)}
                className={`inline-flex items-center gap-2 min-h-[44px] pl-2.5 pr-4 rounded-full text-[15px] font-semibold transition-colors ${FOCO} ${ia === i
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-white/[0.14] dark:text-white' : 'text-zinc-600 dark:text-white/60'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.logo} alt="" width={26} height={26} loading="lazy" className="rounded-full bg-white" />{x.nome}
              </button>
            ))}
          </div>

          {/* Altura reservada: trocar a pergunta não empurra a página. */}
          <div className="mt-6 min-h-[430px] sm:min-h-[368px] flex flex-col" aria-live="polite">
            <p className="self-end max-w-[85%] rounded-[20px] rounded-br-[6px] bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 px-4 py-3 text-[16px] leading-snug">{r.pergunta}</p>

            <div key={qual} className="mt-6 flex gap-3 motion-safe:animate-[fade-in_350ms_ease-out]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={IAS[ia].logo} alt={IAS[ia].nome} width={32} height={32} loading="lazy" className="hidden sm:block w-8 h-8 rounded-full bg-white flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[17px] leading-relaxed text-zinc-900 dark:text-white">{r.texto}</p>

                <div className="mt-4 rounded-[18px] bg-white dark:bg-[#222427] px-4 sm:px-5 py-4">
                  <p className="flex items-center gap-2 text-[13px] font-medium text-zinc-600 dark:text-white/65">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/sora-icon-192.png" alt="" width={20} height={20} loading="lazy" className="rounded-[6px]" />{t('fonte')}
                  </p>
                  <ul className="mt-3 space-y-3">
                    {r.linhas.map((l, i) => (
                      <li key={l.nome}>
                        <span className="flex justify-between gap-3 text-[15px] text-zinc-900 dark:text-white"><span>{l.nome}</span><span className="font-semibold tabular-nums whitespace-nowrap">{l.valor}</span></span>
                        <span aria-hidden className="block mt-1.5 h-1.5 rounded-full bg-zinc-100 dark:bg-white/[0.08]">
                          <span className="block h-full rounded-full origin-left motion-safe:animate-[barra-cresce_600ms_cubic-bezier(.2,.8,.2,1)_both]"
                            style={{ width: `${l.parte}%`, background: i === 0 ? '#61ce70' : '#a9dcb5', animationDelay: `${120 + i * 70}ms` }} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 flex items-start gap-2.5 text-[15px] leading-snug text-zinc-700 dark:text-white/75">
            <Eye size={18} className="mt-px flex-shrink-0 text-[#1f8560] dark:text-[#61ce70]" aria-hidden />{t('soLeitura')}
          </p>
        </div>
      </div>
      <p className="mt-10 px-5 mx-auto max-w-3xl text-balance text-center text-[13px] leading-relaxed text-zinc-500 dark:text-white/50">{t(`nota_${nota}`)} {t('marcas')}</p>
    </section>
  );
}
