'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, CheckCheck } from 'lucide-react';

// Sora + Google Agenda (migration 214), logo depois da seção da Agenda.
//
// A cena mostra a função como ela é: a mensagem no WhatsApp, o evento no
// calendário "Sora" (verde) ao lado dos eventos que a pessoa já tinha (azul),
// e o aviso do Google uma hora antes.
//
// ⚠️ Marca do Google: ícone oficial sem alteração (public/landing/google-agenda.svg)
// e sempre "funciona com", nunca "parceira" nem "integração oficial".
// ⚠️ Mão única: nada aqui pode prometer que editar no Google muda a Sora.

const VERDE = '#61ce70';
const AZUL = '#4285f4';
const ICONE = '/landing/google-agenda.svg';

// [hora (vazia = dia todo), chave do texto, é da Sora?]
const EVENTOS = [
  ['', 'evConta', true],
  ['08:00', 'evAcademia', false],
  ['10:00', 'evDentista', true],
  ['14:00', 'evReuniao', false],
  ['16:30', 'evTarefa', true],
] as const;
const DIAS = [9, 10, 11, 12, 13, 14, 15];
const HOJE = 11;

/**
 * 'parado' = tudo visível (servidor, sem JS, movimento reduzido);
 * 'espera' = fora da tela, peças escondidas; 'toca' = entram uma vez só.
 */
function useCena() {
  const ref = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState<'parado' | 'espera' | 'toca'>('parado');
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setFase((f) => (f === 'espera' ? 'toca' : f)); obs.disconnect(); } else setFase('espera');
    }, { rootMargin: '0px 0px -25% 0px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  /** Entrada de uma peça: só opacidade e transform, com atraso em ms. */
  const peca = (atraso: number, de: string) => ({
    opacity: fase === 'espera' ? 0 : 1,
    transform: fase === 'espera' ? de : 'none',
    transition: fase === 'toca'
      ? `opacity 400ms ease-out ${atraso}ms, transform 520ms cubic-bezier(.2,.9,.3,1.15) ${atraso}ms` : 'none',
  });
  return { ref, peca };
}

function Cena() {
  const t = useTranslations('googleAgenda');
  const semana = t.raw('dias') as string[];
  const { ref, peca } = useCena();
  return (
    <div ref={ref} role="img" aria-label={t('descricaoCena')} className="relative mx-auto w-full max-w-[440px] select-none">
      <div aria-hidden>
        {/* Luz atrás do aparelho: o verde da Sora encontra o azul do Google */}
        <div className="absolute inset-0 blur-3xl opacity-50 dark:opacity-30 pointer-events-none"
             style={{ background: `radial-gradient(circle at 25% 35%, ${VERDE}66 0%, transparent 50%), radial-gradient(circle at 78% 65%, ${AZUL}55 0%, transparent 50%)` }} />

        <div className="relative mx-auto w-[292px] sm:w-[312px]">
          {/* 1. A mensagem no WhatsApp, na véspera */}
          <div className="relative z-10 w-fit ml-auto -mr-2 sm:-mr-14 mb-4" style={peca(80, 'translateY(14px)')}>
            <div className="rounded-[20px] rounded-br-[6px] pl-4 pr-3.5 py-2.5 bg-[#d7f8cf] text-zinc-800 dark:bg-[#075c46] dark:text-white shadow-[0_16px_34px_-16px_rgba(0,0,0,0.45)]">
              <p className="text-[15px] leading-snug whitespace-nowrap">{t('mensagem')}</p>
              <span className="flex items-center justify-end gap-1 mt-0.5 text-[11px] text-zinc-600 dark:text-white/70">
                {t('ontem')}, 20:14 <CheckCheck size={14} className="text-[#3b9eff]" />
              </span>
            </div>
          </div>

          {/* O aparelho (raio em px: o IPhoneFrame usa %, e a tela branca mostrava cantos ovais) */}
          <div className="relative rounded-[50px] p-[9px] bg-[#0d0d0f] ring-1 ring-zinc-400/60 dark:ring-white/20 shadow-[0_44px_80px_-34px_rgba(0,0,0,0.6)]">
            <span className="absolute -left-[3px] top-[118px] w-[3px] h-11 rounded-l bg-zinc-700" />
            <span className="absolute -left-[3px] top-[172px] w-[3px] h-11 rounded-l bg-zinc-700" />
            <span className="absolute -right-[3px] top-[142px] w-[3px] h-16 rounded-r bg-zinc-700" />
            <div className="relative rounded-[41px] bg-white text-zinc-900 pb-3">
              <div className="flex items-center justify-between h-[46px] px-7 text-[13px] font-semibold tabular-nums">
                09:00
                <span className="absolute left-1/2 -translate-x-1/2 top-[11px] w-[84px] h-[24px] rounded-full bg-[#0d0d0f]" />
                <span className="w-[22px] h-[11px] rounded-[3.5px] border border-zinc-500 p-[1.5px]"><span className="block h-full w-3/4 rounded-[1.5px] bg-zinc-900" /></span>
              </div>

              {/* 2. O aviso do Google, uma hora antes: mais largo que o aparelho, sem cobrir nada */}
              <div className="relative z-10 mt-1.5 -mx-5 sm:-mx-9" style={peca(1150, 'translateY(-14px) scale(.97)')}>
                <div className="flex items-center gap-3 rounded-[22px] px-4 py-3 bg-white dark:bg-[#23272e] border border-zinc-200 dark:border-white/10 shadow-[0_20px_40px_-18px_rgba(0,0,0,0.5)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ICONE} alt="" width={38} height={38} loading="lazy" className="flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline justify-between gap-2 text-[12px] text-zinc-500 dark:text-white/60">
                      <span>{t('nomeGoogle')}</span><span>{t('agora')}</span>
                    </p>
                    <p className="text-[15px] font-semibold leading-tight text-zinc-900 dark:text-white">{t('evDentista')}</p>
                    <p className="text-[13px] leading-snug text-zinc-600 dark:text-white/70 tabular-nums">10:00 – 11:00</p>
                  </div>
                </div>
              </div>

              {/* O calendário */}
              <p className="px-5 pt-5 pb-2.5 text-[19px] font-medium tracking-tight leading-none">{t('mes')}</p>
              <div className="grid grid-cols-7 px-3 pb-3 text-center border-b border-zinc-200">
                {DIAS.map((d, n) => (
                  <div key={d} className="flex flex-col items-center gap-1">
                    <span className="text-[11px] font-medium text-zinc-500">{semana[n]}</span>
                    <span className={`w-[30px] h-[30px] rounded-full grid place-items-center text-[13px] tabular-nums ${d === HOJE ? 'bg-[#1a73e8] text-white font-semibold' : 'text-zinc-700'}`}>{d}</span>
                  </div>
                ))}
              </div>
              <div className="px-3.5 pt-3 space-y-1.5">
                {EVENTOS.map(([hora, k, sora], n) => (
                  <div key={k} className="flex items-center gap-2.5" style={sora ? peca(450 + n * 110, 'translateY(10px) scale(.97)') : undefined}>
                    <span className="w-[34px] flex-shrink-0 text-right text-[11px] tabular-nums text-zinc-500">{hora}</span>
                    <span className="flex-1 rounded-[9px] px-3 py-[9px] text-[13px] font-semibold leading-tight"
                          style={sora ? { background: VERDE, color: '#0b3d16' } : { background: '#dfeafd', color: '#174ea6' }}>
                      {t(k)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Os calendários da pessoa: o dela e o da Sora (as cores são a legenda) */}
              <div className="mt-3.5 mx-3.5 rounded-[16px] bg-zinc-100 px-4 py-2.5 flex items-center justify-center gap-6">
                {([['pessoal', '#4285f4'], ['sora', '#2f9e44']] as const).map(([k, cor]) => (
                  <span key={k} className="inline-flex items-center gap-2 text-[13px] font-medium text-zinc-800">
                    <span className="w-4 h-4 rounded-[4px] grid place-items-center" style={{ background: cor }}>
                      <Check size={11} strokeWidth={4} className="text-white" />
                    </span>
                    {k === 'sora' ? 'Sora' : t('pessoal')}
                  </span>
                ))}
              </div>
              <span className="block mx-auto mt-4 w-28 h-[5px] rounded-full bg-zinc-900" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GoogleAgendaShowcase() {
  const t = useTranslations('googleAgenda');
  return (
    <section id="google-agenda" className="relative py-20 lg:py-28 border-t border-zinc-200/50 dark:border-white/[0.04] overflow-hidden">
      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-2 gap-14 lg:gap-16 items-center">
        <div className="text-center lg:text-left lg:order-2">
          <span className="inline-flex items-center gap-2 pl-2.5 pr-4 py-1.5 rounded-full text-[13px] font-bold bg-white text-zinc-800 border border-zinc-200 shadow-sm dark:bg-white/[0.06] dark:text-white dark:border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ICONE} alt="" width={22} height={22} loading="lazy" /> {t('badge')}
          </span>
          <h2 className="mt-6 text-[31px] sm:text-5xl font-bold leading-[1.08] sm:leading-[1.05] tracking-[-0.03em] text-zinc-900 dark:text-white">
            {t('tituloL1')}<br /> {t('tituloL2')}
          </h2>
          <p className="mt-5 text-lg text-zinc-600 dark:text-white/60 leading-relaxed max-w-md mx-auto lg:mx-0">{t('paragrafo')}</p>
          <ul className="mt-8 space-y-3.5 w-fit mx-auto lg:mx-0 text-left">
            {(t.raw('itens') as string[]).map((item) => (
              <li key={item} className="flex items-start gap-3 max-w-md">
                <span className="mt-0.5 w-6 h-6 rounded-full grid place-items-center flex-shrink-0" style={{ background: `linear-gradient(135deg, ${VERDE} 0%, #4DAE61 100%)` }}>
                  <Check size={14} className="text-white" strokeWidth={3} aria-hidden />
                </span>
                <span className="text-[15px] font-medium leading-relaxed text-zinc-800 dark:text-zinc-200">{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:order-1"><Cena /></div>
      </div>
      <p className="relative mt-14 px-5 text-center text-xs text-zinc-500 dark:text-white/50">{t('marca')}</p>
    </section>
  );
}
