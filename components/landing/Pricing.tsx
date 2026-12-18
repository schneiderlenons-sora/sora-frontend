'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Sparkles, ShieldCheck, Zap, Crown, Flame } from 'lucide-react';
import { PLANOS_DISPLAY } from '@/lib/planos-display';
import { precosDoLocale, partesPreco, precoCheio, type PlanoLandingId } from '@/lib/landing-precos';

// Ícone exibido junto ao nome do plano destacado. Mantido aqui pra não
// vazar dependência de lucide-react no lib/planos-display.
const ICONES = { premium: Sparkles, platinum: Crown } as const;

// `vitalicio` controla o 3º card (Premium Vitalício). A landing principal
// (forsora.com) passa `false`; /financas e afins seguem mostrando.
// `esperaLista` (usado no /es): o checkout MXN ainda não existe → o CTA vira
// captura de interesse ("Próximamente") em vez de mandar pro /signup em BRL.
/** `resumo`: mostra só os N primeiros recursos de cada plano, com "Ver todos"
 *  (abre os três juntos, pra comparar). Sem ele, a lista vem inteira. */
export default function Pricing({ vitalicio = true, esperaLista = false, resumo }: { vitalicio?: boolean; esperaLista?: boolean; resumo?: number }) {
  const [verTudo, setVerTudo] = useState(false);
  const [anual, setAnual] = useState(false); // mensal por padrão
  // `?ciclo=anual` no link (anúncio de recorrência, dez/2026) abre no anual: o
  // mensal perde 62% na 1ª mensalidade e o anual paga o anúncio de uma vez.
  // Lido depois de montar (e não no useState) pra o HTML do servidor, que não
  // vê a URL, não divergir do cliente; useSearchParams obrigaria um Suspense
  // em cada landing estática.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (new URLSearchParams(window.location.search).get('ciclo') === 'anual') setAnual(true);
  }, []);
  const locale = useLocale();
  const t = useTranslations('pricing');
  const precos = precosDoLocale(locale);

  return (
    <section id="pricing" className="relative scroll-mt-24 py-24 lg:py-36 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div aria-hidden className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[900px] h-[600px] opacity-30 dark:opacity-15"
             style={{ background: 'radial-gradient(ellipse, rgba(97,206,112,0.18) 0%, transparent 60%)' }} />
      </div>

      <div className="relative max-w-6xl mx-auto px-5 sm:px-8">

        {/* Header */}
        <div className="text-center mb-12">
          <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-zinc-500 dark:text-white/40 mb-4">
            {t('label')}
          </p>
          <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.05] tracking-[-0.03em] max-w-3xl mx-auto">
            {t('tituloL1')}<br />
            <span className="text-zinc-400 dark:text-white/30">{t('tituloL2')}</span>
          </h2>
        </div>

        {/* Toggle mensal/anual */}
        <div className="flex justify-center mb-12">
          <div className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-zinc-100/80 dark:bg-white/[0.04] border border-zinc-200/60 dark:border-white/[0.06]">
            <button
              onClick={() => setAnual(false)}
              className={`px-5 py-2.5 text-sm font-bold rounded-xl transition-all ${
                !anual ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-sm' : 'text-zinc-600 dark:text-white/60'
              }`}
            >
              {t('mensal')}
            </button>
            <button
              onClick={() => setAnual(true)}
              className={`relative px-5 py-2.5 text-sm font-bold rounded-xl transition-all ${
                anual ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-sm' : 'text-zinc-600 dark:text-white/60'
              }`}
            >
              {t('anual')}
              {!anual && (
                <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full text-[9px] font-bold text-white"
                      style={{ background: '#61ce70' }}>
                  {t('descontoBadge', { pct: Math.max(...Object.values(precos.planos).map((x) => x.descAnual)) })}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Cards de planos */}
        {/* ⚠️ 3 PLANOS AGORA (Básico · Premium · Platinum). Antes eram 2 e a
            grade alternava 2/3 colunas conforme o card do vitalício. Com o
            Platinum, o padrão é 3 e o vitalício leva a 4 — em telas médias
            elas viram 2×2 pra não sobrar um card órfão na última linha. */}
        <div className={`grid grid-cols-1 gap-5 mx-auto ${vitalicio ? 'md:grid-cols-2 xl:grid-cols-4 max-w-6xl' : 'md:grid-cols-2 lg:grid-cols-3 max-w-5xl'}`}>
          {PLANOS_DISPLAY.map((p) => {
            const info = precos.planos[p.id as PlanoLandingId];
            const precoExibido = anual ? info.anual : info.mensal;
            const { inteiro, decimal } = partesPreco(precoExibido, precos.separadorDecimal);
            const txt = t.raw('planos') as Record<string, { nome: string; subtitulo: string; badge: string; features: string[] }>;
            const pt = txt[p.id];
            const Icon = ICONES[p.id as keyof typeof ICONES];

            return (
              <div
                key={p.id}
                className={`relative rounded-3xl p-7 transition-all hover:-translate-y-1 duration-300 ${
                  p.destaque
                    ? 'border-2 shadow-[0_20px_60px_-20px_rgba(97,206,112,0.4)] bg-white dark:bg-zinc-950'
                    : 'border border-zinc-200 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/[0.14] shadow-sm bg-white/40 dark:bg-white/[0.02]'
                }`}
                style={p.destaque ? { borderColor: p.cor } : {}}
              >
                {/* Tinted overlay no destaque, em ambos os temas */}
                {p.destaque && (
                  <div aria-hidden className="absolute inset-0 rounded-3xl pointer-events-none"
                       style={{ background: 'linear-gradient(180deg, rgba(97,206,112,0.06), transparent 60%)' }} />
                )}

                <div className="relative">
                  {/* Badge no topo */}
                  {pt.badge && (
                    <div className="absolute -top-9 -right-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest text-white shadow-md whitespace-nowrap"
                         style={{ background: `linear-gradient(135deg, ${p.cor} 0%, ${escurecer(p.cor)} 100%)` }}>
                      {p.destaque && <Sparkles size={9} />}
                      {p.id === 'platinum' && <Crown size={9} />}
                      {pt.badge}
                    </div>
                  )}

                  {/* Header */}
                  <div className="flex items-center gap-2 mb-2">
                    {Icon && (
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                           style={{ background: `${p.cor}18` }}>
                        <Icon size={13} style={{ color: p.cor }} />
                      </div>
                    )}
                    <h3 className="text-xl font-bold tracking-tight">{pt.nome}</h3>
                  </div>
                  <p className="text-sm text-zinc-500 dark:text-white/50 mb-6">{pt.subtitulo}</p>

                  {/* Preço */}
                  <div className="mb-6">
                    <div className="flex flex-wrap items-baseline gap-1">
                      <span className="text-sm font-bold">{precos.simbolo}</span>
                      <span className="text-5xl font-bold tabular-nums tracking-tight">
                        {inteiro}
                        {decimal && <span className="text-2xl">{decimal}</span>}
                      </span>
                      {/* Total do ano, pequeno ao lado do valor mensal — é o
                          que quem assina o anual paga de uma vez. */}
                      {anual && (
                        <span className="ml-1.5 text-xs font-medium tabular-nums text-zinc-500 dark:text-white/50 whitespace-nowrap">
                          {t('totalAno', { valor: precoCheio(info.totalAnual, precos) })}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-white/50 mt-1">
                      {t('porMes')}{anual && <> · {t('pagoAnualmente')} · <span style={{ color: p.cor }} className="font-bold">{t('descOff', { pct: info.descAnual })}</span></>}
                    </p>
                  </div>

                  {/* CTA */}
                  {esperaLista ? (
                    <a
                      href={`mailto:contato@forsora.com?subject=${encodeURIComponent('Lista de espera Sora México')}&body=${encodeURIComponent('Hola, me interesa el plan ' + pt.nome + '. Avísenme cuando Sora esté disponible en México.')}`}
                      className={`block w-full text-center px-4 py-3 text-sm font-bold rounded-xl mb-7 transition-all hover:-translate-y-0.5 ${
                        p.destaque
                          ? 'text-white shadow-md hover:shadow-lg'
                          : 'text-zinc-950 dark:text-white border border-zinc-300 dark:border-white/[0.14] hover:bg-zinc-100 dark:hover:bg-white/[0.04]'
                      }`}
                      style={p.destaque ? { background: `linear-gradient(135deg, ${p.cor} 0%, ${escurecer(p.cor)} 100%)` } : {}}
                    >
                      {t('ctaEspera')}
                    </a>
                  ) : (
                    <Link
                      href={`/signup?plano=${p.id}${anual ? '&ciclo=anual' : ''}`}
                      className={`block w-full text-center px-4 py-3 text-sm font-bold rounded-xl mb-7 transition-all hover:-translate-y-0.5 ${
                        p.destaque
                          ? 'text-white shadow-md hover:shadow-lg'
                          : 'text-zinc-950 dark:text-white border border-zinc-300 dark:border-white/[0.14] hover:bg-zinc-100 dark:hover:bg-white/[0.04]'
                      }`}
                      style={p.destaque ? { background: `linear-gradient(135deg, ${p.cor} 0%, ${escurecer(p.cor)} 100%)` } : {}}
                    >
                      {t('ctaComecar')}
                    </Link>
                  )}

                  {/* Features list */}
                  <ul className="space-y-2.5">
                    {(resumo && !verTudo ? pt.features.slice(0, resumo) : pt.features).map(f => (
                      <li key={f} className="flex items-start gap-2 text-[13px] text-zinc-700 dark:text-white/75 leading-snug">
                        <span className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center"
                              style={{ background: `${p.cor}22` }}>
                          <Check size={9} style={{ color: p.cor }} strokeWidth={3} />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                  {resumo && pt.features.length > resumo && (
                    <button type="button" onClick={() => setVerTudo((v) => !v)} aria-expanded={verTudo}
                            className="mt-4 min-h-[44px] w-full rounded-xl text-[13px] font-semibold text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 dark:text-white/60 dark:hover:text-white dark:hover:bg-white/[0.04] transition-colors">
                      {verTudo ? 'Mostrar menos' : `Ver todos os recursos (+${pt.features.length - resumo})`}
                    </button>
                  )}

                </div>
              </div>
            );
          })}

          {/* Terceiro card: Premium Vitalício (pagamento único, fora do Stripe).
              Oculto na landing principal (forsora.com) — só onde vitalicio=true. */}
          {vitalicio && <CardVitalicio />}
        </div>

        {/* Garantia de 7 dias — reversão de risco bem destacada */}
        <div className="mt-12 max-w-2xl mx-auto">
          <div className="relative flex items-center gap-4 sm:gap-5 rounded-3xl p-5 sm:p-6 border-2 bg-white dark:bg-zinc-950 shadow-[0_20px_60px_-24px_rgba(97,206,112,0.5)]"
               style={{ borderColor: '#61ce70' }}>
            <div aria-hidden className="absolute inset-0 rounded-3xl pointer-events-none"
                 style={{ background: 'linear-gradient(135deg, rgba(97,206,112,0.08), transparent 60%)' }} />
            <div className="relative flex-shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shadow-lg"
                 style={{ background: 'linear-gradient(135deg, #61ce70 0%, #4DAE61 100%)' }}>
              <ShieldCheck size={30} className="text-white" />
            </div>
            <div className="relative">
              <p className="text-lg sm:text-xl font-bold tracking-tight">{t('garantiaTitulo')}</p>
              <p className="text-sm text-zinc-600 dark:text-white/65 mt-0.5 leading-relaxed">
                {t('garantiaInicio')} <span className="font-bold text-zinc-900 dark:text-white">{t('garantiaDestaque')}</span> {t('garantiaFim')}
              </p>
            </div>
          </div>
          <p className="text-center mt-5 text-sm text-zinc-500 dark:text-white/50">
            {t('cancele')}{' '}
            <span className="text-zinc-900 dark:text-white font-semibold">{t('semLetras')}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

// Card do Premium Vitalício — pagamento ÚNICO (fora do Stripe → checkout Mercado
// Pago via /checkout-vitalicio?tier=completa). Mesmas features do Premium, sem
// mensalidade. Visual escuro premium pra destacar como a "melhor escolha".
function CardVitalicio() {
  const LIME = '#61ce70';
  const premium = PLANOS_DISPLAY.find((p) => p.id === 'premium');
  // Mesmas features do Premium (tiro só o "Tudo do Básico" — já coberto pelo
  // título "todas as features do Premium").
  const features = (premium?.features ?? []).filter((f) => f !== 'Tudo do Básico');

  return (
    <div className="relative rounded-3xl p-7 text-white shadow-[0_24px_70px_-24px_rgba(15,76,46,0.75)]"
         style={{ background: 'linear-gradient(160deg, #0f4c2e 0%, #0a3d24 55%, #16231b 100%)' }}>
      {/* glow (clipado ao card; overflow-hidden só aqui pra não cortar o badge) */}
      <div aria-hidden className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
        <div className="absolute -top-16 -right-12 w-56 h-56 rounded-full opacity-30"
             style={{ background: 'radial-gradient(circle, #61ce70 0%, transparent 60%)' }} />
      </div>

      {/* Badge */}
      <div className="absolute -top-9 -right-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest text-black shadow-md whitespace-nowrap"
           style={{ background: 'linear-gradient(135deg, #61ce70, #b6f54f)' }}>
        <Zap size={9} /> Melhor escolha
      </div>

      <div className="relative">
        {/* Header */}
        <div className="flex items-center gap-2 mb-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(97,206,112,0.2)' }}>
            <Crown size={13} style={{ color: LIME }} />
          </div>
          <h3 className="text-xl font-bold tracking-tight">Premium Vitalício</h3>
        </div>
        <p className="text-sm text-white/60 mb-6">Pague uma vez. Use pra sempre.</p>

        {/* Preço — 12x em destaque, à vista menor */}
        <div className="mb-1 flex items-baseline gap-1.5">
          <span className="text-sm font-bold text-white/70">12x de</span>
          <span className="text-sm font-bold">R$</span>
          <span className="text-5xl font-bold tabular-nums tracking-tight">9<span className="text-2xl">,87</span></span>
        </div>
        <p className="text-xs text-white/60 mb-5">
          ou <b className="text-white font-bold">R$ 97</b> à vista · <span className="line-through text-white/40">R$ 358,80/ano</span>
        </p>

        {/* Escassez — vagas de fundador */}
        <div className="mb-6 rounded-2xl border border-white/10 bg-black/20 p-3.5">
          <div className="flex items-center justify-between mb-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-white">
              <Flame size={13} style={{ color: '#fbbf24' }} /> Vagas de fundador
            </span>
            <span className="font-bold tabular-nums" style={{ color: LIME }}>
              Restam 2<span className="text-white/50 font-medium"> de 300</span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: '99.3%', background: 'linear-gradient(90deg, #61ce70, #b6f54f)' }} />
          </div>
          <p className="mt-2 text-[11px] text-white/60">
            As vagas nesse preço estão <b className="text-white">quase esgotando</b>.
          </p>
        </div>

        {/* CTA */}
        <Link
          href="/checkout-vitalicio?tier=completa"
          className="block w-full text-center px-4 py-3 text-sm font-bold rounded-xl mb-7 text-black shadow-md hover:-translate-y-0.5 transition-all"
          style={{ background: 'linear-gradient(135deg, #61ce70, #b6f54f)' }}
        >
          Garantir acesso vitalício →
        </Link>

        {/* Features (mesmas do Premium) */}
        <ul className="space-y-2.5">
          <li className="flex items-start gap-2 text-[13px] text-white font-semibold leading-snug">
            <span className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: 'rgba(97,206,112,0.28)' }}>
              <Check size={9} style={{ color: LIME }} strokeWidth={3} />
            </span>
            Todas as features do Premium — pra sempre (widgets não inclusos)
          </li>
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-[13px] text-white/75 leading-snug">
              <span className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: 'rgba(97,206,112,0.18)' }}>
                <Check size={9} style={{ color: LIME }} strokeWidth={3} />
              </span>
              {f}
            </li>
          ))}
          <li className="flex items-start gap-2 text-[13px] text-white font-semibold leading-snug">
            <span className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: 'rgba(97,206,112,0.28)' }}>
              <Check size={9} style={{ color: LIME }} strokeWidth={3} />
            </span>
            Sem mensalidade — nunca mais paga de novo
          </li>
        </ul>
      </div>
    </div>
  );
}

function escurecer(hex: string, amt = 0.18): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 0xff) - Math.round(255 * amt));
  const g = Math.max(0, ((n >> 8)  & 0xff) - Math.round(255 * amt));
  const b = Math.max(0,  (n        & 0xff) - Math.round(255 * amt));
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}
