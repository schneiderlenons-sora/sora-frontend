'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Sora Wrapped — os slides (redesenho de dez/2026).
//
// Linguagem: cartaz. Campo de cor chapado, UMA forma geométrica grande que se
// mexe, número gigante em grotesca e legenda em serifa itálica. Tudo em
// unidades do contêiner (cqw/cqh): o mesmo slide serve pra tela do celular, pro
// card do computador e pra imagem 1080×1920 do story.
// ─────────────────────────────────────────────────────────────────────────────

import type { CSSProperties } from 'react';
import type { Slide, WrappedDeck, WrappedTheme } from '@/lib/wrapped/themes';
import { formatadores } from '@/lib/wrapped/build';
import { som } from '@/lib/wrapped/som';
import { SlideCtx, Sobe, Linha, Letras, Pop, Grao, Contador, TextoCircular, useSonsEmSequencia, useSomAoEntrar } from './fx';

type S<T extends Slide['tipo']> = Extract<Slide, { tipo: T }>;

// O mesmo ícone nos dois: o app é um só (icon-soragrow.png é logotipo comprido, não ícone).
const LOGO = { financas: '/sora-icon-rounded.png', grow: '/sora-icon-rounded.png' } as const;

/** Tamanho (cqw) pra um texto caber numa largura, dado o "peso" médio da letra. */
function caber(texto: string, max: number, largura = 86, fator = 0.6): string {
  const n = Math.max(1, Array.from(texto).length);
  return `${Math.min(max, largura / (n * fator)).toFixed(2)}cqw`;
}

const fmtNumero = (valor: number) => (n: number) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: Number.isInteger(valor) ? 0 : 1, minimumFractionDigits: 0 });

// ─── Moldura ───────────────────────────────────────────────────────────────
/**
 * `noPlayer`: as barras de progresso e os botões ficam por cima, então a margem
 * vem em px com a área segura do celular e o período sai do canto direito.
 * `exportar`: a imagem do story, com margem pra interface do Instagram e rodapé.
 */
export function SlideView({ slide, deck, congelado = false, ativo = true, exportar = false, noPlayer = false }:
  { slide: Slide; deck: WrappedDeck; congelado?: boolean; ativo?: boolean; exportar?: boolean; noPlayer?: boolean }) {
  const th = slide.theme;
  return (
    <SlideCtx.Provider value={{ congelado, ativo }}>
      <div className={`wr-root relative w-full h-full overflow-hidden ${congelado ? 'wr-congelado' : ''}`}
        style={{ background: th.bg, color: th.ink }}>
        <Formas slide={slide} />
        <Grao opacidade={th.dark ? 0.16 : 0.24} />
        {/* Faixa na cor do fundo no topo: a forma grande passa por trás das
            barras, dos botões e da marca sem esconder nada (mesma cor = some). */}
        <div aria-hidden className="absolute inset-x-0 top-0 pointer-events-none"
          style={{ height: exportar ? '20cqh' : '17cqh', background: `linear-gradient(180deg, ${th.bg} 0%, ${th.bg}e6 45%, ${th.bg}00 100%)` }} />

        <div className="relative h-full flex flex-col"
          style={{ padding: exportar ? '12cqh 7.5cqw 10cqh'
            : noPlayer ? 'calc(env(safe-area-inset-top, 0px) + 30px) 7.5cqw calc(env(safe-area-inset-bottom, 0px) + 92px)'
            : '9cqh 7.5cqw 10.5cqh' }}>
          <Topo deck={deck} th={th} periodo={!noPlayer} />
          <div className="flex-1 min-h-0 flex flex-col justify-end">
            {slide.tipo === 'cover'      && <Capa s={slide} deck={deck} />}
            {slide.tipo === 'numero'     && <Numero s={slide} deck={deck} />}
            {slide.tipo === 'frase'      && <Frase s={slide} />}
            {slide.tipo === 'ranking'    && <Ranking s={slide} />}
            {slide.tipo === 'ritmo'      && <Ritmo s={slide} />}
            {slide.tipo === 'calendario' && <Calendario s={slide} />}
            {slide.tipo === 'lista'      && <Lista s={slide} />}
            {slide.tipo === 'persona'    && <Persona s={slide} />}
            {slide.tipo === 'final'      && <Final s={slide} deck={deck} />}
          </div>
          {exportar && slide.tipo !== 'final' && (
            <div className="flex items-center justify-between" style={{ marginTop: '5cqh', fontSize: '3.3cqw', fontWeight: 700, color: th.dim }}>
              <span>Wrapped de {deck.marca}</span>
              <span>forsora.com</span>
            </div>
          )}
        </div>
      </div>
    </SlideCtx.Provider>
  );
}

function Topo({ deck, th, periodo }: { deck: WrappedDeck; th: WrappedTheme; periodo: boolean }) {
  return (
    <div className="flex items-center justify-between" style={{ fontSize: '3.4cqw', fontWeight: 700, color: th.ink }}>
      <span className="inline-flex items-center" style={{ gap: '2cqw' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO[deck.produto]} alt="" width={64} height={64} style={{ width: '6.4cqw', height: '6.4cqw', borderRadius: '1.6cqw' }} />
        Sora
      </span>
      {periodo && <span style={{ color: th.dim }}>{deck.periodoLabel}</span>}
    </div>
  );
}

/** Legenda em serifa itálica (a "voz" do Wrapped). */
function Legenda({ children, d, cor, tamanho = 8 }: { children: React.ReactNode; d?: number; cor?: string; tamanho?: number }) {
  return (
    <Sobe d={d}>
      <p className="wr-serif" style={{ fontSize: `${tamanho}cqw`, lineHeight: 1.02, color: cor }}>{children}</p>
    </Sobe>
  );
}

function Sub({ children, d, th }: { children: React.ReactNode; d?: number; th: WrappedTheme }) {
  return (
    <Sobe d={d}>
      <p style={{ fontSize: '4.5cqw', lineHeight: 1.3, fontWeight: 500, color: th.dim, maxWidth: '78cqw', marginTop: '3.2cqh' }}>{children}</p>
    </Sobe>
  );
}

// ─── Formas de fundo (uma por tipo) ────────────────────────────────────────
function Formas({ slide }: { slide: Slide }) {
  const th = slide.theme;
  const abs: CSSProperties = { position: 'absolute', pointerEvents: 'none' };
  switch (slide.tipo) {
    case 'cover':
      return (
        <div aria-hidden>
          <div className="wr-cresce" style={{ ...abs, width: '96cqw', height: '96cqw', right: '-24cqw', top: '4cqh', borderRadius: '50%', background: th.pop, '--d': '80ms' } as CSSProperties} />
          <div className="wr-gira" style={{ ...abs, width: '118cqw', height: '118cqw', right: '-35cqw', top: 'calc(4cqh - 11cqw)' }}>
            <TextoCircular texto={`SORA WRAPPED ✦ ${slide.selo.toUpperCase()} ✦ `} cor={th.pop2} className="w-full h-full" />
          </div>
          <div className="wr-pop" style={{ ...abs, width: '30cqw', right: '9cqw', top: 'calc(4cqh + 33cqw)', '--d': '500ms' } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={LOGO[produtoDe(slide)]} alt="" width={256} height={256} className="wr-flutua w-full h-auto"
              style={{ borderRadius: '7cqw', boxShadow: '0 3cqw 8cqw rgba(0,0,0,0.28)' }} />
          </div>
        </div>
      );
    case 'numero':
      return (
        <div aria-hidden>
          <div className="wr-cresce" style={{ ...abs, width: '120cqw', height: '120cqw', right: '-52cqw', top: '-30cqw', borderRadius: '50%', background: th.pop }} />
          <div className="wr-gira-rev" style={{ ...abs, width: '86cqw', height: '86cqw', right: '-30cqw', top: '-8cqw', borderRadius: '50%', border: `0.5cqw solid ${th.pop2}` }}>
            <span style={{ position: 'absolute', width: '5cqw', height: '5cqw', left: 'calc(50% - 2.5cqw)', top: '-2.5cqw', borderRadius: '50%', background: th.pop2 }} />
          </div>
        </div>
      );
    case 'frase':
      return (
        <div aria-hidden>
          <div className="wr-desliza" style={{ ...abs, width: '70cqw', height: '70cqw', left: '-8cqw', top: '-35cqw', borderRadius: '50%', background: th.pop }} />
          <div className="wr-desliza" style={{ ...abs, width: '56cqw', height: '56cqw', right: '-10cqw', top: '-18cqw', borderRadius: '50%', border: `2.4cqw solid ${th.pop2}`, '--d': '140ms' } as CSSProperties} />
        </div>
      );
    case 'ranking':
      return (
        <div aria-hidden>
          {[th.pop, th.pop2, th.pop].map((c, i) => (
            <div key={i} className="wr-desliza" style={{ ...abs, height: '4.2cqh', left: `${18 + i * 14}cqw`, right: '-6cqw', top: `${15 + i * 6.2}cqh`, borderRadius: '99px 0 0 99px', background: c, opacity: i === 1 ? 1 : 0.9, '--d': `${i * 90}ms` } as CSSProperties} />
          ))}
        </div>
      );
    case 'ritmo':
    case 'calendario':
      return (
        <div aria-hidden>
          <div className="wr-cresce" style={{ ...abs, width: '44cqw', height: '44cqw', right: '-12cqw', top: '13cqh', borderRadius: '50%', background: th.pop2 }} />
        </div>
      );
    case 'lista':
      return (
        <div aria-hidden style={{ ...abs, right: '-8cqw', top: '12cqh', width: '62cqw', height: '62cqw' }}>
          <div className="wr-cresce w-full h-full">
            <svg viewBox="0 0 100 100" className="wr-gira w-full h-full"><path d={estrela(12, 50, 50, 50, 40)} fill={th.pop} /></svg>
          </div>
        </div>
      );
    case 'persona':
      return (
        <div aria-hidden className="wr-gira" style={{ ...abs, width: '220cqw', height: '220cqw', left: '-60cqw', top: 'calc(50% - 110cqw)', borderRadius: '50%',
          background: `repeating-conic-gradient(from 0deg, ${th.pop}22 0deg 7deg, transparent 7deg 18deg)` }} />
      );
    case 'final':
      return (
        <div aria-hidden>
          <div className="wr-cresce" style={{ ...abs, width: '84cqw', height: '84cqw', right: '-30cqw', top: '-14cqw', borderRadius: '50%', background: th.pop2 }} />
        </div>
      );
  }
}

/** A capa sabe de qual Wrapped é pelo selo (o deck não chega nas formas). */
function produtoDe(slide: Slide): 'financas' | 'grow' {
  return slide.tipo === 'cover' && /grow/i.test(slide.selo) ? 'grow' : 'financas';
}

function estrela(pontas: number, cx: number, cy: number, rFora: number, rDentro: number): string {
  const pts: string[] = [];
  for (let i = 0; i < pontas * 2; i++) {
    const r = i % 2 === 0 ? rFora : rDentro;
    const a = (Math.PI * i) / pontas - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}

// ─── CAPA ──────────────────────────────────────────────────────────────────
function Capa({ s, deck }: { s: S<'cover'>; deck: WrappedDeck }) {
  const th = s.theme;
  useSomAoEntrar(() => som().revelar(), 650);
  return (
    <div>
      <Legenda d={150} cor={th.dim}>{s.kicker}</Legenda>
      <h1 className="wr-num whitespace-nowrap" style={{ fontSize: caber(s.titulo, 30, 88, 0.7), fontWeight: 800, letterSpacing: '-0.055em', lineHeight: 0.86, marginTop: '1.5cqh' }}>
        <Letras texto={s.titulo} d={280} passo={55} />
      </h1>
      <Legenda d={820} cor={th.pop2} tamanho={11}>{s.sub}</Legenda>
      <Pop d={1100} className="inline-block" style={{ marginTop: '4cqh' }}>
        <span className="inline-flex items-center" style={{ gap: '2cqw', padding: '1.6cqw 3.6cqw', borderRadius: 99, fontSize: '3.6cqw', fontWeight: 700, background: th.ink, color: th.bg }}>
          {deck.produto === 'financas' ? '💸' : '🌱'} {s.selo}
        </span>
      </Pop>
    </div>
  );
}

// ─── NÚMERO GIGANTE ────────────────────────────────────────────────────────
function Numero({ s, deck }: { s: S<'numero'>; deck: WrappedDeck }) {
  const th = s.theme;
  const fmt = formatadores(deck.moeda);
  const formatar = s.dinheiro ? fmt.dinheiro : (n: number) => fmtNumero(s.valor)(n) + (s.sufixo ? ` ${s.sufixo}` : '');
  const final = formatar(s.valor);
  return (
    <div>
      <Legenda d={120}>{s.label}</Legenda>
      <Linha d={260} style={{ marginTop: '1.6cqh' }}>
        <span className="block wr-num whitespace-nowrap" style={{ fontSize: caber(final, 27, 88, 0.6), fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 0.9 }}>
          <Contador valor={s.valor} formatar={formatar} d={380} />
        </span>
      </Linha>
      {s.sub && <Sub d={900} th={th}>{s.sub}</Sub>}
      {s.delta != null && s.delta !== 0 && (
        <Pop d={1500} className="inline-block" style={{ marginTop: '3cqh' }}>
          <span className="inline-flex items-center" style={{ gap: '1.5cqw', padding: '1.4cqw 3.2cqw', borderRadius: 99, fontSize: '3.6cqw', fontWeight: 700, background: th.ink, color: th.bg }}>
            {s.delta > 0 ? '↑' : '↓'} {Math.abs(s.delta)}% que o mês anterior
          </span>
        </Pop>
      )}
    </div>
  );
}

// ─── FRASE ─────────────────────────────────────────────────────────────────
function Frase({ s }: { s: S<'frase'> }) {
  const th = s.theme;
  useSomAoEntrar(() => som().revelar(), 520);
  // Curto ("4,2 de 5", "quinta-feira") fica numa linha só; longo quebra uma
  // palavra por linha, que é o que dá cara de cartaz.
  const umaLinha = Array.from(s.destaque).length <= 12;
  const palavras = umaLinha ? [s.destaque] : s.destaque.split(' ');
  const maior = palavras.reduce((a, b) => (b.length > a.length ? b : a), '');
  return (
    <div>
      {s.antes && <Legenda d={120}>{s.antes}</Legenda>}
      <h2 style={{ fontSize: caber(maior, 24, 88, 0.66), fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 0.88, margin: '1.4cqh 0' }}>
        {palavras.map((p, i) => <Linha key={i} d={300 + i * 120} className="whitespace-nowrap">{p}</Linha>)}
      </h2>
      {s.depois && <Legenda d={700}>{s.depois}</Legenda>}
      {s.sub && <Sub d={950} th={th}>{s.sub}</Sub>}
    </div>
  );
}

// ─── RANKING ───────────────────────────────────────────────────────────────
function Ranking({ s }: { s: S<'ranking'> }) {
  const th = s.theme;
  const itens = s.itens.slice(0, 4);
  useSonsEmSequencia(itens.length, 420, 180);
  return (
    <div>
      <Legenda d={100}>{s.label}</Legenda>
      <ol style={{ marginTop: '3.4cqh', display: 'flex', flexDirection: 'column', gap: '2.6cqh' }}>
        {itens.map((it, i) => {
          const topo = i === 0;
          return (
            <li key={i}>
              <Sobe d={300 + i * 180} className="flex items-baseline" style={{ gap: '3cqw' }}>
                <span className="wr-num" style={{ fontSize: topo ? '13cqw' : '8cqw', fontWeight: 800, lineHeight: 0.8, color: topo ? th.pop : th.dim, width: '11cqw', flexShrink: 0 }}>{i + 1}</span>
                <span className="flex-1 min-w-0 truncate" style={{ fontSize: topo ? caber(`${it.emoji ? 'xx' : ''}${it.nome}`, 7.6, 56, 0.55) : '5.6cqw', fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {it.emoji ? `${it.emoji} ` : ''}{it.nome}
                </span>
                <span className="wr-num flex-shrink-0" style={{ fontSize: topo ? '4.6cqw' : '4cqw', fontWeight: 700, color: th.dim }}>{it.valorTexto}</span>
              </Sobe>
              <div style={{ marginLeft: '14cqw', marginTop: '1cqh', height: topo ? '1.4cqw' : '0.9cqw', borderRadius: 99, background: `${th.ink}1f`, overflow: 'hidden' }}>
                <div className="wr-largura h-full" style={{ width: `${Math.max(6, Math.min(100, it.pct))}%`, borderRadius: 99, background: topo ? th.pop : th.pop2, '--d': `${520 + i * 180}ms` } as CSSProperties} />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ─── RITMO (barras) ────────────────────────────────────────────────────────
function Ritmo({ s }: { s: S<'ritmo'> }) {
  const th = s.theme;
  const max = Math.max(1, ...s.serie.map((x) => x.total));
  const n = s.serie.length;
  const passo = n > 20 ? 28 : 70;
  useSomAoEntrar(() => som().revelar(), 500 + n * passo);
  return (
    <div>
      <Legenda d={100}>{s.label}</Legenda>
      <div className="relative flex items-end" style={{ height: '30cqh', gap: n > 20 ? '0.8cqw' : '1.6cqw', marginTop: '3cqh' }}>
        {s.serie.map((x, i) => {
          const pico = i === s.picoIndice;
          const h = x.total > 0 ? Math.max(3, (x.total / max) * 100) : 1.5;
          return (
            <div key={i} className="flex-1 h-full flex items-end">
              <div className="wr-barra w-full" style={{ height: `${h}%`, borderRadius: '99px 99px 0.6cqw 0.6cqw', background: pico ? th.pop2 : th.pop, opacity: pico ? 1 : x.total > 0 ? 0.62 : 0.25, '--d': `${300 + i * passo}ms` } as CSSProperties} />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between wr-num" style={{ fontSize: '3.2cqw', fontWeight: 600, color: th.dim, marginTop: '1.2cqh' }}>
        <span>{s.serie[0]?.rotulo}</span><span>{s.serie[n - 1]?.rotulo}</span>
      </div>
      {s.picoTexto && (
        <Sobe d={600 + n * passo}>
          <p className="wr-num" style={{ fontSize: caber(s.picoTexto, 9, 88, 0.52), fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, marginTop: '3.4cqh' }}>
            <span style={{ display: 'inline-block', width: '3.4cqw', height: '3.4cqw', borderRadius: '50%', background: th.pop2, marginRight: '2.4cqw', verticalAlign: 'middle' }} />
            {s.picoTexto}
          </p>
        </Sobe>
      )}
      {s.sub && <Sub d={800 + n * passo} th={th}>{s.sub}</Sub>}
    </div>
  );
}

// ─── CALENDÁRIO (dias acesos) ──────────────────────────────────────────────
function Calendario({ s }: { s: S<'calendario'> }) {
  const th = s.theme;
  const ativos = new Set(s.ativos);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const ini = new Date(`${s.inicio}T00:00:00Z`);
  const fim = new Date(`${s.fim}T00:00:00Z`);
  const dias: string[] = [];
  for (let d = new Date(ini); d < fim; d.setUTCDate(d.getUTCDate() + 1)) dias.push(iso(d));

  let grade: React.ReactNode;
  if (!s.anual) {
    const vazios = ini.getUTCDay(); // domingo = 0
    let acesos = 0;
    grade = (
      <div className="grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '2cqw', marginTop: '3cqh' }}>
        {Array.from({ length: vazios }).map((_, i) => <span key={`v${i}`} />)}
        {dias.map((d) => {
          const on = ativos.has(d);
          const ordem = on ? acesos++ : 0;
          return (
            <span key={d} className={on ? 'wr-ponto' : ''} style={{ aspectRatio: '1', borderRadius: '50%', background: on ? th.pop : 'transparent', border: on ? 'none' : `0.45cqw solid ${th.ink}33`, '--d': `${500 + ordem * 35}ms` } as CSSProperties} />
          );
        })}
      </div>
    );
  } else {
    // ano: uma linha por mês, até 31 bolinhas
    const porMes: string[][] = Array.from({ length: 12 }, () => []);
    for (const d of dias) porMes[Number(d.slice(5, 7)) - 1].push(d);
    grade = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1cqh', marginTop: '3cqh' }}>
        {porMes.map((lista, m) => (
          <div key={m} className="flex items-center" style={{ gap: '0.7cqw' }}>
            <span className="wr-num" style={{ width: '4cqw', fontSize: '2.6cqw', fontWeight: 700, color: th.dim }}>{'JFMAMJJASOND'[m]}</span>
            {lista.map((d, j) => {
              const on = ativos.has(d);
              return <span key={d} className={on ? 'wr-ponto' : ''} style={{ width: '2cqw', height: '2cqw', borderRadius: '50%', background: on ? th.pop : `${th.ink}22`, '--d': `${400 + m * 70 + j * 6}ms` } as CSSProperties} />;
            })}
          </div>
        ))}
      </div>
    );
  }
  useSomAoEntrar(() => som().revelar(), 900);
  return (
    <div>
      <Legenda d={100}>{s.label}</Legenda>
      <div className="flex items-baseline" style={{ gap: '2.4cqw', marginTop: '1cqh' }}>
        <Linha d={220}>
          <span className="wr-num" style={{ fontSize: '24cqw', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 0.9 }}>
            <Contador valor={s.valor} formatar={(n) => String(Math.round(n))} d={300} ms={1100} />
          </span>
        </Linha>
        <Sobe d={500}><span style={{ fontSize: '7cqw', fontWeight: 800, color: th.pop }}>{s.sufixo}</span></Sobe>
      </div>
      {grade}
      <Sub d={1200} th={th}>{s.sub}</Sub>
    </div>
  );
}

// ─── LISTA (metas cumpridas) ───────────────────────────────────────────────
function Lista({ s }: { s: S<'lista'> }) {
  const th = s.theme;
  useSonsEmSequencia(s.itens.length, 600, 200);
  return (
    <div>
      <Legenda d={100}>{s.label}</Legenda>
      <h2 style={{ fontSize: caber(s.titulo, 13, 88, 0.62), fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 0.92, marginTop: '1.4cqh' }}>
        <Linha d={250}>{s.titulo}</Linha>
      </h2>
      <ul style={{ marginTop: '3.4cqh', display: 'flex', flexDirection: 'column', gap: '1.8cqh' }}>
        {s.itens.map((it, i) => (
          <li key={i}>
            <Sobe d={600 + i * 200} className="flex items-center" style={{ gap: '3.4cqw' }}>
              <span className="flex items-center justify-center flex-shrink-0" style={{ width: '11cqw', height: '11cqw', borderRadius: '50%', background: th.ink, fontSize: '5.6cqw' }}>{it.emoji}</span>
              <span style={{ fontSize: '5.8cqw', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{it.texto}</span>
              <span className="ml-auto" style={{ fontSize: '5cqw', fontWeight: 800, color: th.pop }}>✓</span>
            </Sobe>
          </li>
        ))}
      </ul>
      {s.sub && <Sub d={700 + s.itens.length * 200} th={th}>{s.sub}</Sub>}
    </div>
  );
}

// ─── PERSONA (carta holográfica) ───────────────────────────────────────────
function Persona({ s }: { s: S<'persona'> }) {
  const th = s.theme;
  useSomAoEntrar(() => som().brilho(), 450);
  return (
    <div className="flex flex-col items-center text-center" style={{ marginBottom: '2cqh' }}>
      <Legenda d={100} cor={th.dim}>{s.label}</Legenda>
      <Pop d={300} style={{ marginTop: '3cqh', transform: 'rotate(-4deg)' }}>
        <div className="wr-holo relative" style={{ width: '70cqw', padding: '1.1cqw', borderRadius: '6cqw', backgroundSize: '300% 300%',
          backgroundImage: `linear-gradient(115deg, ${th.pop2}, ${th.pop}, #ffffff, ${th.pop2}, ${th.pop})`, boxShadow: `0 4cqw 10cqw ${th.dark ? '#00000066' : '#00000026'}` }}>
          <div className="relative overflow-hidden" style={{ borderRadius: '5cqw', background: th.bg, padding: '7cqw 6cqw 6cqw' }}>
            <div className="wr-holo absolute inset-0" style={{ backgroundSize: '250% 250%', opacity: 0.16,
              backgroundImage: `linear-gradient(120deg, transparent 30%, #ffffff 48%, transparent 66%)` }} />
            <span className="wr-flutua block" style={{ fontSize: '24cqw', lineHeight: 1 }}>{s.emoji}</span>
            <p style={{ fontSize: caber(s.nome, 9.6, 58, 0.56), fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 0.95, marginTop: '4cqw', color: th.ink }}>{s.nome}</p>
            <div className="flex flex-wrap justify-center" style={{ gap: '1.6cqw', marginTop: '4cqw' }}>
              {s.tracos.map((t) => (
                <span key={t} style={{ fontSize: '3.2cqw', fontWeight: 700, padding: '1cqw 2.6cqw', borderRadius: 99, border: `0.35cqw solid ${th.pop}`, color: th.pop }}>{t}</span>
              ))}
            </div>
          </div>
        </div>
      </Pop>
      <Sub d={900} th={th}>{s.sub}</Sub>
    </div>
  );
}

// ─── FINAL (o cartaz que vai pro story) ────────────────────────────────────
function Final({ s, deck }: { s: S<'final'>; deck: WrappedDeck }) {
  const th = s.theme;
  useSomAoEntrar(() => som().brilho(), 300);
  return (
    <div className="flex flex-col h-full">
      <Sobe d={80} style={{ marginTop: '3cqh' }}>
        <span className="inline-flex items-center" style={{ gap: '2cqw', padding: '1.4cqw 3.4cqw', borderRadius: 99, fontSize: '3.4cqw', fontWeight: 700, background: th.ink, color: th.bg }}>
          Wrapped de {deck.marca}
        </span>
      </Sobe>
      <div className="flex-1" />
      <h2 className="wr-num whitespace-nowrap" style={{ fontSize: caber(s.titulo, 26, 88, 0.7), fontWeight: 800, letterSpacing: '-0.055em', lineHeight: 0.86 }}>
        <Letras texto={s.titulo} d={200} passo={45} />
      </h2>
      <Legenda d={650} tamanho={7.4}>{s.sub}</Legenda>

      {s.persona && (
        <Pop d={850} className="self-start" style={{ marginTop: '3cqh' }}>
          <span className="inline-flex items-center" style={{ gap: '2cqw', padding: '1.6cqw 3.6cqw 1.6cqw 2cqw', borderRadius: 99, fontSize: '4cqw', fontWeight: 700, background: th.pop, color: th.bg }}>
            <span style={{ fontSize: '5.4cqw' }}>{s.persona.emoji}</span> {s.persona.nome}
          </span>
        </Pop>
      )}

      <div className="grid grid-cols-2" style={{ marginTop: '4cqh', columnGap: '5cqw' }}>
        {s.resumo.map((r, i) => (
          <Sobe key={i} d={1000 + i * 120} style={{ borderTop: `0.35cqw solid ${th.ink}33`, padding: '2cqh 0 2.4cqh' }}>
            <p style={{ fontSize: '3.4cqw', fontWeight: 600, color: th.dim }}>{r.label}</p>
            <p className="wr-num truncate" style={{ fontSize: caber(r.valor, 8.6, 38, 0.58), fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.05, marginTop: '0.6cqh' }}>{r.valor}</p>
          </Sobe>
        ))}
      </div>

      <div className="flex items-center justify-between" style={{ marginTop: '2.4cqh', fontSize: '3.8cqw', fontWeight: 800 }}>
        <span>forsora.com</span>
        <span style={{ color: th.dim, fontWeight: 600 }}>{deck.periodoLabel}</span>
      </div>
    </div>
  );
}
