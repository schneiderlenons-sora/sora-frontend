'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import {
  CalendarDays, Camera, Check, CircleCheck, CreditCard, Eye, EyeOff, House, ListChecks, Mic, Minus, Plus, Stethoscope, Wifi, Zap,
} from 'lucide-react';

// Widgets do celular na landing. A cena é a MARÉ do widget "Livre hoje": os que
// já existem estão no ar (a fileira de baixo, na linha d'água); os próximos estão
// submersos ("Em breve").
//
// ⚠️ SÓ em página que vende plano MENSAL (/, /es, /financas). Vitalício e Kit não
// têm widgets: nunca pôr na /oferta nem no /kit, nem na lista de recursos do
// Premium (o card vitalício copia essa lista).
// ⚠️ `disponivel` (messages) diz que no iPhone chega na próxima atualização:
// trocar quando a Apple aprovar a 1.2.0.
// ⚠️ O desenho dos 6 de cima espelha ios-app/ios/App/SoraWidgets (Hoje e Hábitos:
// WidgetsDia.swift). Medidas em
// `em`: o widget pequeno tem 15,8em (158 pt no iPhone) e a linha define a escala.

const VERDE = '#61D17B';
const ONDA = 'M0 20 C 60 4 140 4 200 20 S 340 36 400 20 S 540 4 600 20 S 740 36 800 20 V 41 H 0 Z';

/** 'parado' = tudo visível (servidor, sem JS, movimento reduzido); 'espera' = fora da tela; 'toca' = entra uma vez. */
function useCena() {
  const ref = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState<'parado' | 'espera' | 'toca'>('parado');
  const [naTela, setNaTela] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const obs = new IntersectionObserver(([e]) => {
      setNaTela(e.isIntersecting);
      setFase((f) => (f === 'toca' ? f : e.isIntersecting ? (f === 'espera' ? 'toca' : f) : 'espera'));
    }, { rootMargin: '0px 0px -15% 0px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return { ref, fase, naTela };
}

/** Faixa de onda que desliza sem emenda (o desenho tem 2 períodos; anda metade). */
function Onda({ cor, dur, anda, altura, atras }: { cor: string; dur: number; anda: boolean; altura: string; atras?: boolean }) {
  return (
    <svg viewBox="0 0 800 40" preserveAspectRatio="none" aria-hidden
      className="absolute left-0 bottom-full w-[200%] max-w-none motion-reduce:!animate-none"
      style={{
        height: altura, marginBottom: -1, color: cor,
        animation: `wave-slide ${dur}s linear infinite ${atras ? 'reverse' : 'normal'}`, animationPlayState: anda ? 'running' : 'paused',
      }}>
      <path d={ONDA} fill="currentColor" />
    </svg>
  );
}

function Marca() {
  return (
    <svg viewBox="0 0 16 16" style={{ width: '1.6em', height: '1.6em' }} aria-hidden>
      <circle cx="8" cy="8" r="8" fill={VERDE} />
      <path d="M3.4 9.3C4.55 7.95 5.7 7.95 6.85 9.3S9.15 10.65 10.3 9.3c.6-.7 1.15-1.05 1.75-1.05" fill="none" stroke="#0B3D21" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Texto com tamanho relativo à escala da linha (n = pontos no iPhone). */
const pt = (n: number, peso = 500, extra: CSSProperties = {}): CSSProperties => ({ fontSize: `${n / 10}em`, fontWeight: peso, lineHeight: 1.2, ...extra });
const SUAVE = 'text-zinc-500 dark:text-zinc-400';
const VIOLETA = 'text-[#6D28D9] dark:text-[#C4B5FD] bg-[#6D28D9]/[0.14] dark:bg-[#C4B5FD]/[0.14]';
const AZUL = 'text-[#0A64CF] dark:text-[#7DB8FF] bg-[#0A64CF]/[0.12] dark:bg-[#7DB8FF]/[0.14]';
const AMARELO = 'text-[#9A6200] dark:text-[#FFD24D] bg-[#9A6200]/[0.13] dark:bg-[#FFD24D]/[0.14]';
const CINZA = 'text-zinc-600 dark:text-zinc-300 bg-zinc-500/[0.14]';
const CORAL = 'text-[#C8323A] dark:text-[#FF8F93] bg-[#E5484D]/[0.09] dark:bg-[#FF6B70]/[0.15]';
const FOLHA = 'text-[#1F7A45] dark:text-[#7FE09A] bg-[#61D17B]/[0.15]';
const TEAL = 'text-[#0F8A82] dark:text-[#3DD6C8] bg-[#0F8A82]/[0.12] dark:bg-[#3DD6C8]/[0.18]';
const LARANJA = 'text-[#9A5B00] dark:text-[#FFC266] bg-[#F5A623]/[0.13] dark:bg-[#FFB347]/[0.15]';

/** O quadro do widget, com o nome embaixo, como na tela inicial. */
function Widget({ nome, medio, className = '', nomeCls, vidro, children }: {
  nome: string; medio?: boolean; className?: string; nomeCls: string; vidro?: boolean; children: ReactNode;
}) {
  return (
    <figure className={`${medio ? 'col-span-2' : ''} ${className}`}>
      <div className={`relative overflow-hidden ${vidro
        ? 'text-white bg-white/[0.13] ring-1 ring-white/20'
        : 'bg-white text-zinc-900 dark:bg-[#1C1C1E] dark:text-white shadow-[0_22px_40px_-22px_rgba(3,40,27,0.7)] dark:ring-1 dark:ring-white/[0.07]'}`}
        style={{ height: '15.8em', borderRadius: '2.4em' }}>
        {children}
      </div>
      <figcaption className={`text-center ${nomeCls}`} style={{ ...pt(12.5, 600), paddingTop: '0.6em' }}>{nome}</figcaption>
    </figure>
  );
}

function Anel({ parte, tam, traco, cor, children }: { parte: number; tam: number; traco: number; cor: string; children?: ReactNode }) {
  return (
    <span className="relative grid place-items-center flex-shrink-0" style={{ width: `${tam}em`, height: `${tam}em` }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth={traco} />
        <circle cx="50" cy="50" r="43" fill="none" stroke={cor} strokeWidth={traco} strokeLinecap="round" pathLength={100}
          strokeDasharray="100 100" strokeDashoffset={100 - parte} style={{ transition: 'stroke-dashoffset 350ms ease-out' }} />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

/** Gotas que caem da cauda: [x, y, tamanho] em em. */
const GOTAS = [[-0.9, 20.2, 0.8], [1.1, 21.6, 0.5], [3.2, 21, 1], [-2.2, 18.2, 0.45]];
/** Os 3 hábitos do widget pequeno: os que faltam primeiro, como no celular. */
const HABITOS = [{ emoji: '🏋️', cor: '#F97316', nome: 1 }, { emoji: '📖', cor: '#8B5CF6', nome: 2 }, { emoji: '💧', cor: '#3B82F6', nome: 0 }];
/** Ícone e cor de cada linha do "Hoje", pelo tipo (simboloDoTipo/corDoTipo no iPhone). */
const HOJE_TIPOS = [{ Icone: Stethoscope, cls: TEAL }, { Icone: ListChecks, cls: AZUL }, { Icone: CalendarDays, cls: VIOLETA }];

// todosDisponiveis: só a / (pedido do dono, 09/12/2026). Some o "Em breve" e os
// três ficam na água como continuação dos outros. A /es e a /copia seguem com o
// "Em breve". Meta, Mês e Tela bloqueada: código pronto em 10/12/2026 (fase 4),
// chegam aos clientes com o build 1.3.0 do iPhone e o próximo pacote do Android.
// ⚠️ Mudou o desenho de um widget? Mude o quadro dele aqui também.
export default function WidgetsShowcase({ comVitalicio = false, todosDisponiveis = false }: { comVitalicio?: boolean; todosDisponiveis?: boolean }) {
  const t = useTranslations('widgets');
  const { ref, fase, naTela } = useCena();
  const [oculto, setOculto] = useState(false);
  const [feitos, setFeitos] = useState([false, false, true]);
  const $ = (chave: string) => (oculto ? `${t('simbolo')} ••••` : t(chave));
  const nomesHabitos = t.raw('habitos') as string[];
  const contas = t.raw('contas') as { titulo: string; sub: string; valor: string }[];
  const hoje = t.raw('hojeItens') as { hora: string; titulo: string }[];
  const nFeitos = feitos.filter(Boolean).length;
  // Legenda no ar (fundo claro) ou na água (verde escuro). A fileira de baixo
  // fica na água no computador; no celular só o último widget.
  const ar = 'text-zinc-700 dark:text-white/80';
  const arMolha = 'text-zinc-700 dark:text-white/80 lg:text-white';
  const agua = 'text-white/90';

  return (
    <section id="widgets" ref={ref}
      className="relative overflow-hidden border-t border-zinc-200/50 dark:border-white/[0.04] bg-[linear-gradient(#ffffff,#d3eee6_46%)] dark:bg-[linear-gradient(#0a0a0a,#12332a_46%)]">

      {/* ── No ar: o que já existe ── */}
      <div className="relative z-10 pt-20 lg:pt-28">
        <div className="px-5 mx-auto sm:px-0 sm:w-[427px] lg:w-[931px] xl:w-[1088px] text-center lg:text-left">
          <h2 className="max-w-[17ch] mx-auto lg:mx-0 text-balance text-[34px] sm:text-5xl lg:text-6xl font-bold leading-[1.04] tracking-[-0.035em] text-zinc-900 dark:text-white">{t('titulo')}</h2>
          <p className="mt-5 max-w-[34rem] mx-auto lg:mx-0 text-lg leading-relaxed text-zinc-700 dark:text-white/70">{t('paragrafo')}</p>
          <button type="button" onClick={() => setOculto((v) => !v)}
            className="mt-6 inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full text-[15px] font-semibold bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 active:scale-[0.97] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8560]">
            {oculto ? <Eye size={17} aria-hidden /> : <EyeOff size={17} aria-hidden />} {oculto ? t('mostrar') : t('esconder')}
          </button>
        </div>

        <div className="relative mt-10 lg:mt-14 mx-auto w-fit grid grid-cols-2 lg:grid-cols-5 gap-x-[1.2em] lg:gap-x-[2em] gap-y-[1.4em] text-[length:min(13px,calc((100vw_-_40px)/32.8))] lg:text-[10.7px] xl:text-[12.5px] [&>*]:w-[15.8em] [&>.col-span-2]:w-auto">
          {/* A orca da logo. No celular ocupa o quadro vazio da grade; no computador salta por cima dos widgets. */}
          <span aria-hidden className="relative order-last col-span-2 lg:col-span-1 self-center justify-self-center !w-[12.5em] lg:absolute lg:-z-10 lg:right-[5em] lg:bottom-[calc(100%+3.4em)] lg:!w-[21em] motion-reduce:!animate-none"
            style={{ opacity: fase === 'espera' ? 0 : 1, animation: fase === 'toca' ? 'orca-salto 1500ms cubic-bezier(.3,.6,.35,1) 250ms both' : 'none' }}>
            <span className="block aspect-[324/318] [mask:url(/landing/orca.webp)_center/contain_no-repeat] bg-[linear-gradient(160deg,#ffffff,#a9dcc6)] lg:bg-[linear-gradient(160deg,#38b184,#14694b)] lg:dark:bg-[linear-gradient(160deg,#ffffff,#a9dcc6)]" />
            {GOTAS.map(([x, y, d]) => (
              <span key={x} className="hidden lg:block absolute rounded-full bg-[#2b9b72] dark:bg-[#a9dcc6]" style={{ left: `${x}em`, top: `${y}em`, width: `${d}em`, height: `${d}em` }} />
            ))}
          </span>

          <Widget nome={t('nomeLivre')} nomeCls={ar}>
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-[40%]"
              style={{ transform: fase === 'espera' ? 'translateY(115%)' : 'none', transition: fase === 'toca' ? 'transform 1800ms cubic-bezier(.2,.8,.2,1) 300ms' : 'none' }}>
              <Onda cor="rgba(97,209,123,0.22)" dur={11} anda={naTela} altura="0.9em" />
              <div className="absolute inset-0 bg-[rgba(97,209,123,0.22)]" />
              <div className="absolute inset-x-0 bottom-0 top-[0.9em]">
                <Onda cor="rgba(97,209,123,0.18)" dur={8} anda={naTela} altura="0.9em" atras />
                <div className="absolute inset-0 bg-[rgba(97,209,123,0.18)]" />
              </div>
            </div>
            <div aria-hidden className="absolute inset-x-0 bottom-[36.7%] border-t border-dashed border-black/40 dark:border-white/40" />
            <div className="relative h-full flex flex-col" style={{ padding: '1.6em' }}>
              <div className="flex justify-between"><span className={SUAVE} style={pt(13, 600)}>{t('livreHoje')}</span><Marca /></div>
              <p className="flex items-baseline whitespace-nowrap tabular-nums" style={{ gap: '0.3em', marginTop: '0.5em' }}>
                <span style={pt(17, 600)}>{t('simbolo')}</span>
                <span style={pt(oculto ? 34 : 44, 700, { letterSpacing: '-0.03em', height: oculto ? '1.553em' : undefined })}>{oculto ? '•••' : '47'}</span>
                <span className={SUAVE} style={pt(13, 600)}>{t('porDia')}</span>
              </p>
              <p className="mt-auto flex items-center text-[#1F7A45] dark:text-[#86E3A0]" style={pt(12, 600, { gap: '0.4em' })}>
                <CircleCheck size="1.1em" strokeWidth={2.6} aria-hidden />{t('noRitmo')}
              </p>
              <p className="text-[#145C33] dark:text-[#B7F0C6] tabular-nums whitespace-nowrap" style={pt(12, 500, { marginTop: '0.25em' })}>{oculto ? t('restoOculto') : t('resto')}</p>
            </div>
          </Widget>

          <Widget nome={t('nomeContas')} medio nomeCls={ar} className="order-2 lg:order-none">
            <div className="h-full flex" style={{ padding: '1.6em', gap: '1.2em' }}>
              <div className="flex flex-col flex-shrink-0" style={{ width: '10.4em' }}>
                <span className={SUAVE} style={pt(12.5, 600)}>{t('proximos7')}</span>
                <p className="flex items-baseline" style={{ gap: '0.5em', marginTop: '0.3em' }}><span style={pt(38, 700)}>3</span><span style={pt(15, 600)}>{t('contasRotulo')}</span></p>
                <span className="tabular-nums whitespace-nowrap" style={pt(13, 600)}>{$('contasTotal')}</span>
                <div className="mt-auto flex justify-between" aria-hidden>
                  {(t.raw('dias') as string[]).map((d, i) => (
                    <span key={i} className="flex flex-col items-center" style={{ gap: '0.35em' }}>
                      <span className={`grid place-items-center ${i === 0 ? 'bg-[#61D17B]/25 text-[#145C33] dark:text-[#B7F0C6]' : SUAVE}`} style={pt(10.5, i === 0 ? 800 : 600, { width: '1.25em', height: '1.6em', borderRadius: '0.45em' })}>{d}</span>
                      <span className={`rounded-full ${[1, 3, 5].includes(i) ? 'bg-[#F2A900] dark:bg-[#FFD24D]' : ''}`} style={{ width: '0.5em', height: '0.5em' }} />
                    </span>
                  ))}
                </div>
              </div>
              <span className="w-px bg-black/10 dark:bg-white/15" aria-hidden />
              <div className="flex-1 min-w-0 flex flex-col justify-between">
                {contas.map((c, i) => {
                  const [Icone, cor] = ([[Wifi, AZUL], [Zap, AMARELO], [House, CINZA]] as const)[i];
                  return (
                    <div key={c.titulo} className="flex items-center" style={{ gap: '0.8em' }}>
                      <span className={`grid place-items-center flex-shrink-0 ${cor}`} style={{ width: '3em', height: '3em', borderRadius: '0.9em' }}><Icone size="1.5em" aria-hidden /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between whitespace-nowrap" style={pt(13, 600, { gap: '0.4em' })}><span>{c.titulo}</span><span className="tabular-nums">{oculto ? '••••' : c.valor}</span></span>
                        <span className={`block ${SUAVE}`} style={pt(11.5)}>{c.sub}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Widget>

          <Widget nome={t('nomeCartao')} nomeCls={ar} className="order-3 lg:order-none">
            <div className="h-full flex flex-col" style={{ padding: '1.6em' }}>
              <span className="flex items-center" style={{ gap: '0.7em' }}>
                <span className={`grid place-items-center ${VIOLETA}`} style={{ width: '2.6em', height: '2.6em', borderRadius: '0.8em' }}><CreditCard size="1.4em" aria-hidden /></span>
                <span style={pt(13, 600)}>{t('cartaoNome')}</span>
              </span>
              <span className={`mt-auto ${SUAVE}`} style={pt(12)}>{t('faturaAtual')}</span>
              <span className="tabular-nums whitespace-nowrap" style={pt(25, 700, { letterSpacing: '-0.02em' })}>{$('cartaoValor')}</span>
              <span className={SUAVE} style={pt(12, 500, { marginTop: '0.2em' })}>{t('cartaoSub')}</span>
            </div>
          </Widget>

          <Widget nome={t('nomeLancar')} nomeCls={ar} className="order-1 lg:order-none">
            <div className="h-full grid grid-cols-2 grid-rows-2" style={{ padding: '1.3em', gap: '0.8em' }}>
              {([[Minus, 'gasto', CORAL], [Plus, 'receita', FOLHA], [Mic, 'audio', AZUL], [Camera, 'foto', LARANJA]] as const).map(([Icone, k, cor]) => (
                <span key={k} className={`flex flex-col items-center justify-center ${cor}`} style={{ borderRadius: '1.5em', gap: '0.5em' }}>
                  <Icone size="2.2em" strokeWidth={2.4} aria-hidden /><span className="text-zinc-900 dark:text-white" style={pt(12, 600)}>{t(k)}</span>
                </span>
              ))}
            </div>
          </Widget>

          <Widget nome={t('nomeHabitos')} nomeCls={arMolha} className="order-3 lg:order-none lg:col-start-2">
            <div className="h-full flex flex-col" style={{ padding: '1.4em' }}>
              <span className="flex items-center justify-between">
                <span className={SUAVE} style={pt(13, 600)}>{t('nomeHabitos')}</span>
                <span className={`tabular-nums ${nFeitos === HABITOS.length ? 'text-[#1F7A45] dark:text-[#7FE09A]' : ''}`} style={pt(13, 700)}>{nFeitos}/{HABITOS.length}</span>
              </span>
              <div className="mt-auto flex flex-col" style={{ gap: '0.4em' }}>
                {HABITOS.map((h, i) => (
                  <button key={h.emoji} type="button" aria-pressed={feitos[i]} aria-label={nomesHabitos[h.nome]}
                    onClick={() => setFeitos((f) => f.map((x, n) => (n === i ? !x : x)))}
                    className="flex items-center text-left rounded-[0.8em] active:scale-[0.97] transition-transform focus-visible:outline-2 focus-visible:outline-[#1f8560]"
                    style={{ gap: '0.8em', minHeight: '2.6em' }}>
                    <span className="grid place-items-center rounded-full flex-shrink-0 text-white transition-colors"
                      style={{ width: '2.2em', height: '2.2em', background: feitos[i] ? h.cor : 'transparent', boxShadow: feitos[i] ? 'none' : 'inset 0 0 0 0.18em rgba(120,120,128,0.45)' }}>
                      {feitos[i] && <Check size="1.2em" strokeWidth={3.4} aria-hidden />}
                    </span>
                    <span aria-hidden style={pt(14)}>{h.emoji}</span>
                    <span className={`whitespace-nowrap ${feitos[i] ? SUAVE : ''}`} style={pt(13, 600)}>{nomesHabitos[h.nome]}</span>
                  </button>
                ))}
              </div>
            </div>
          </Widget>

          <Widget nome={t('nomeHoje')} medio nomeCls="text-white" className="order-4 lg:order-none">
            <div className="h-full flex flex-col" style={{ padding: '1.6em' }}>
              <span className="flex items-center justify-between"><span style={pt(15, 700)}>{t('hojeDia')}</span><Marca /></span>
              <div className="flex flex-col" style={{ gap: '0.7em', marginTop: '1em' }}>
                {hoje.map((h, i) => {
                  const { Icone, cls } = HOJE_TIPOS[i];
                  return (
                    <div key={h.titulo} className="flex items-center" style={{ gap: '0.9em' }}>
                      <span className={`grid place-items-center flex-shrink-0 ${cls}`} style={{ width: '2.4em', height: '2.4em', borderRadius: '0.7em' }}>
                        <Icone size="1.25em" strokeWidth={2.4} aria-hidden />
                      </span>
                      <span className="flex-1 min-w-0 truncate" style={pt(13.5, 600)}>{h.titulo}</span>
                      <span className="tabular-nums" style={pt(12.5, 700)}>{h.hora}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Widget>
        </div>
      </div>

      {/* ── Na água: o que vem aí ── */}
      <div className="relative text-[length:min(13px,calc((100vw_-_40px)/32.8))] lg:text-base -mt-[17.2em] lg:-mt-[96px] pt-[21em] lg:pt-[150px] pb-20 lg:pb-28 text-white bg-[linear-gradient(#1f8560,#0c5139_38%,#05291d)] dark:bg-[linear-gradient(#0e5a41,#07382a_38%,#0a0a0a)]">
        <Onda cor="rgba(31,133,96,0.35)" dur={34} anda={naTela} altura="46px" atras />
        <div className="absolute inset-x-0 top-0 text-[#1f8560] dark:text-[#0e5a41]"><Onda cor="currentColor" dur={24} anda={naTela} altura="30px" /></div>

        {!todosDisponiveis && <div className="relative px-5 mx-auto sm:px-0 sm:w-[427px] lg:w-[931px] xl:w-[1088px] lg:flex lg:items-end lg:justify-between lg:gap-16">
          <h3 className="text-[30px] sm:text-4xl font-bold tracking-[-0.03em] leading-tight">{t('emBreve')}</h3>
          <p className="mt-3 lg:mt-0 max-w-[32rem] text-[17px] leading-relaxed text-white/85">{t('emBreveTexto')}</p>
        </div>}

        <div className={`relative ${todosDisponiveis ? "" : "mt-9"} mx-auto w-fit grid grid-cols-2 lg:grid-cols-3 gap-x-[1.2em] lg:gap-x-[2em] gap-y-[1.4em] text-[length:min(13px,calc((100vw_-_40px)/32.8))] lg:text-[10.7px] xl:text-[12.5px] [&>*]:w-[15.8em] [&>.col-span-2]:w-auto`}>
          <Widget nome={t('nomeMeta')} nomeCls={agua}>
            <div className="h-full flex flex-col items-center justify-between text-center" style={{ padding: '1.4em' }}>
              <Anel parte={68} tam={8.6} traco={10} cor={VERDE}><span className="tabular-nums" style={pt(20, 700)}>68%</span></Anel>
              <span><span className="block" style={pt(13, 600)}>{t('metaNome')}</span><span className={`block tabular-nums whitespace-nowrap ${SUAVE}`} style={pt(11.5)}>{oculto ? t('metaOculta') : t('metaValor')}</span></span>
            </div>
          </Widget>

          <Widget nome={t('nomeMes')} nomeCls={agua}>
            <div className="h-full flex flex-col" style={{ padding: '1.6em' }}>
              <span className={SUAVE} style={pt(12)}>{t('sobrou')}</span>
              <span className="tabular-nums whitespace-nowrap" style={pt(23, 700, { letterSpacing: '-0.02em' })}>{$('sobrouValor')}</span>
              <div className="mt-auto flex flex-col" style={{ gap: '0.9em' }}>
                {([['entrou', 100, VERDE], ['saiu', 61, '#F08A8E']] as const).map(([k, w, cor]) => (
                  <span key={k}>
                    <span className="flex justify-between whitespace-nowrap" style={pt(11.5, 600)}><span className={SUAVE}>{t(k)}</span><span className="tabular-nums">{oculto ? '••••' : t(`${k}Valor`)}</span></span>
                    <span className="block rounded-full" style={{ width: `${w}%`, height: '0.7em', marginTop: '0.35em', background: cor }} />
                  </span>
                ))}
              </div>
            </div>
          </Widget>

          <Widget nome={t('nomeBloqueada')} vidro nomeCls={agua} className="col-span-2 justify-self-center !w-[15.8em] lg:col-span-1">
            <div className="h-full flex flex-col items-center justify-between text-center" style={{ padding: '1.5em 1.2em' }}>
              <span><span className="block text-white/85" style={pt(11.5, 600)}>{t('bloqueadaData')}</span><span className="block tabular-nums" style={pt(40, 600, { lineHeight: 1.05, letterSpacing: '-0.03em' })}>9:41</span></span>
              <span className="flex items-center text-left" style={{ gap: '0.8em' }}>
                <Anel parte={41} tam={4.8} traco={9} cor="#fff"><span className="tabular-nums" style={pt(16, 700)}>{oculto ? '••' : '47'}</span></Anel>
                <span><span className="block" style={pt(12, 700)}>{contas[0].titulo}</span><span className="block text-white/85" style={pt(11.5)}>{contas[0].sub}</span></span>
              </span>
            </div>
          </Widget>
        </div>

        <p className="relative mt-12 px-5 mx-auto max-w-[44rem] text-balance text-center text-[15px] leading-relaxed text-white/85">
          {t('disponivel')}{comVitalicio && ` ${t('semVitalicio')}`}
        </p>
      </div>
    </section>
  );
}
