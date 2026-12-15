'use client';

// Humor, energia e sono em faixas alinhadas no mesmo calendário, ou uma coisa
// de cada vez. A conta fica em lib/tendencia-bem.ts (eval:tendencia-bem).
//
// ⚠️ Cada assunto tem um DESENHO próprio (linha, blocos, barras) de propósito:
// o gráfico antigo eram duas linhas iguais sem legenda. Não juntar tudo num
// eixo só: humor vai de 1 a 5 e sono é em horas.
// ⚠️ Cor aqui sai de `--fg-muted` / `--border` / `--bg-card`. As variáveis
// `--muted-foreground` e `--card` NÃO existem no globals.css (viram preto).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Equal, LayoutList, Moon, Pencil, Plus, Smile, Zap, type LucideIcon } from 'lucide-react';
import {
  METRICAS, HUMOR_EMOJI, pontos, resumo, doPeriodo, emPalavras, emNumero, emojiDe, fraseMudanca, rumo, distribuicao,
  porDiaDaSemana, rotuloPonto, rotuloEixo, marcasDoEixo, trechos, sequencias, DIAS_SEMANA, frasePonto, horas, valorDe,
  type Metrica, type Periodo, type Ponto, type RegistroBem,
} from '@/lib/tendencia-bem';

type Vista = 'tudo' | Metrica;
const INFO: Record<Metrica, { nome: string; icon: LucideIcon; cor: string; vazio: string }> = {
  humor: { nome: 'Humor', icon: Smile, cor: 'var(--c-humor)', vazio: 'Nenhum humor registrado neste período.' },
  energia: { nome: 'Energia', icon: Zap, cor: 'var(--c-energia)', vazio: 'Nenhuma energia registrada neste período.' },
  sono: { nome: 'Sono', icon: Moon, cor: 'var(--c-sono)', vazio: 'Nenhuma noite anotada neste período.' },
};
const PERIODOS: { v: Periodo; l: string }[] = [{ v: 7, l: '7 dias' }, { v: 30, l: '30 dias' }, { v: 91, l: '3 meses' }];
const MARGEM = 38; // coluna da escala, igual nas três faixas: é o que alinha os dias
const tinta = (cor: string, p: number) => `color-mix(in srgb, ${cor} ${p}%, transparent)`;

function useLargura() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export default function TendenciaBem({ registros, hoje, onAbrir }: {
  registros: RegistroBem[]; hoje: string; onAbrir: (data: string) => void;
}) {
  const [vista, setVista] = useState<Vista>('tudo');
  const [periodo, setPeriodo] = useState<Periodo>(30);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [area, largura] = useLargura();
  const faixas = useRef<HTMLDivElement>(null);

  const lista = useMemo(() => pontos(registros, hoje, periodo), [registros, hoje, periodo]);
  const metricas: Metrica[] = vista === 'tudo' ? METRICAS : [vista];
  const n = lista.length;
  const passo = Math.max(0, largura - MARGEM) / n;
  const x = (i: number) => MARGEM + passo * (i + 0.5);

  // Sem escolha: o último ponto que tem algo do que está na tela.
  const ultimo = lista.reduce((u, p, i) => (metricas.some(m => p[m] != null) ? i : u), -1);
  const achado = lista.findIndex(p => p.inicio === escolhido);
  const sel = achado >= 0 ? achado : ultimo >= 0 ? ultimo : n - 1;
  const ponto = lista[sel];
  const escolher = (i: number) => setEscolhido(lista[Math.min(n - 1, Math.max(0, i))].inicio);
  const peloDedo = (clientX: number) => {
    const b = area.current?.getBoundingClientRect();
    if (b && passo > 0) escolher(Math.floor((clientX - b.left - MARGEM) / passo));
  };

  // Uma revelação da esquerda pra direita ao trocar a vista ou o período.
  const pronto = largura > 0;
  useEffect(() => {
    if (!pronto || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    faixas.current?.querySelectorAll('[data-marca]').forEach(el =>
      el.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 550, easing: 'cubic-bezier(.22,1,.36,1)' }));
  }, [vista, periodo, pronto]);

  const eixo = marcasDoEixo(n, passo, periodo === 7 ? 30 : 46);
  const xPilula = Math.min(x(sel), largura - 24);
  return (
    <section aria-labelledby="tendencia-titulo"
      className="card rounded-3xl p-4 sm:p-6 animate-fade-in [--c-humor:#0d9f6e] dark:[--c-humor:#10b981] [--c-energia:#d97706] [--c-sono:#6366f1]"
      style={{ animationDelay: '160ms' }}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 mb-4">
        <div className="min-w-0">
          <h2 id="tendencia-titulo" className="text-lg font-bold text-foreground">Como você tem estado</h2>
          <p className="text-sm text-muted-foreground">{periodo === 91 ? 'Cada ponto é a média de uma semana.' : 'Toque em um dia para ver como ele foi.'}</p>
        </div>
        <div className="inline-flex w-full sm:w-auto p-1 rounded-xl bg-muted/60" role="group" aria-label="Período">
          {PERIODOS.map(p => (
            <button key={p.v} onClick={() => { setPeriodo(p.v); setEscolhido(null); }} aria-pressed={periodo === p.v}
              className={`flex-1 sm:flex-none h-10 px-3.5 rounded-lg text-[13px] font-semibold transition-colors ${periodo === p.v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              {p.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 mb-5" role="group" aria-label="O que mostrar">
        {(['tudo', ...METRICAS] as Vista[]).map(v => {
          const ativo = vista === v, info = v === 'tudo' ? null : INFO[v];
          const Icone = info?.icon ?? LayoutList, cor = info?.cor ?? 'hsl(var(--fg))';
          return (
            <button key={v} onClick={() => setVista(v)} aria-pressed={ativo}
              className={`min-h-14 sm:min-h-11 px-1 rounded-xl inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-[13px] font-semibold transition-colors ${ativo ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              style={{ border: `1px solid ${ativo ? cor : 'hsl(var(--border))'}`, background: ativo ? tinta(cor, 12) : 'transparent' }}>
              <Icone size={15} style={{ color: ativo ? cor : undefined }} aria-hidden className="flex-shrink-0" />
              {info?.nome ?? 'Tudo'}
            </button>
          );
        })}
      </div>

      <div ref={area}>
        <div ref={faixas} role="slider" tabIndex={0} aria-label={periodo === 91 ? 'Semana escolhida' : 'Dia escolhido'}
          aria-valuemin={1} aria-valuemax={n} aria-valuenow={sel + 1} aria-valuetext={frasePonto(ponto, metricas, hoje)}
          className="relative select-none cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-card"
          style={{ touchAction: 'pan-y' }}
          onPointerDown={e => peloDedo(e.clientX)}
          onPointerMove={e => { if (e.pointerType === 'mouse' || e.buttons) peloDedo(e.clientX); }}
          onKeyDown={e => {
            const para = { ArrowLeft: sel - 1, ArrowDown: sel - 1, ArrowRight: sel + 1, ArrowUp: sel + 1, Home: 0, End: n - 1 }[e.key];
            if (para != null) { e.preventDefault(); escolher(para); }
          }}>
          <div className="space-y-5">
            {metricas.map(m => (
              <Faixa key={m} m={m} lista={lista} registros={registros} hoje={hoje} periodo={periodo}
                sozinha={vista !== 'tudo'} largura={largura} passo={passo} x={x} sel={sel} />
            ))}
          </div>
          {/* Calendário único pras três faixas; o dia escolhido sempre aparece. */}
          <div className="relative h-7 mt-1.5" aria-hidden>
            {pronto && eixo.filter(i => Math.abs(x(i) - xPilula) > (periodo === 7 ? 30 : 48)).map(i => (
              <span key={i} className="absolute top-1 -translate-x-1/2 text-[11px] tabular text-muted-foreground" style={{ left: Math.min(x(i), largura - 15) }}>{rotuloEixo(lista[i], periodo)}</span>
            ))}
            {pronto && (
              <span className="absolute top-0 -translate-x-1/2 px-2 h-6 inline-flex items-center rounded-full bg-foreground text-background text-[11px] font-bold tabular"
                style={{ left: xPilula }}>{rotuloEixo(ponto, periodo)}</span>
            )}
          </div>
        </div>
      </div>

      <Detalhe ponto={ponto} metricas={metricas} hoje={hoje} semana={periodo === 91} onAbrir={onAbrir} />
      {vista !== 'tudo' && <Mais m={vista} registros={registros} hoje={hoje} periodo={periodo} />}
    </section>
  );
}

// ── Uma faixa: cabeçalho que se lê sozinho + o desenho ──────────────────────
function Faixa({ m, lista, registros, hoje, periodo, sozinha, largura, passo, x, sel }: {
  m: Metrica; lista: Ponto[]; registros: RegistroBem[]; hoje: string; periodo: Periodo; sozinha: boolean;
  largura: number; passo: number; x: (i: number) => number; sel: number;
}) {
  const { nome, icon: Icone, cor, vazio } = INFO[m];
  const r = resumo(registros, m, hoje, periodo);
  const alt = sozinha ? 220 : m === 'humor' ? 128 : 100;
  const valor = lista[sel][m];
  const ir = r.diferenca == null ? null : rumo(r.diferenca);
  const Seta = ir === 'sobe' ? ArrowUp : ir === 'desce' ? ArrowDown : Equal;
  const numero = r.media != null ? emNumero(r.media, m) : null;

  return (
    <div>
      <div className="flex items-start gap-2.5 mb-4">
        <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: tinta(cor, 14), color: cor }}><Icone size={17} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-foreground leading-tight">
            <b>{nome}</b>
            {r.media != null && <span className="text-muted-foreground"> em média <b className="text-foreground">{emPalavras(r.media, m)}</b>{numero && ` (${numero})`}</span>}
          </p>
          {r.diferenca != null && (
            <p className="text-xs text-muted-foreground leading-snug mt-0.5 flex items-start gap-1">
              <Seta size={13} className="flex-shrink-0 mt-px" aria-hidden />{fraseMudanca(r.diferenca, m, periodo)}
            </p>
          )}
          {m === 'sono' && r.n > 0 && (
            <p className="text-xs text-muted-foreground leading-snug mt-0.5 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0" style={{ background: cor }} aria-hidden />Cor forte: noite ideal, de 7h a 9h
            </p>
          )}
        </div>
      </div>
      {r.n === 0 ? (
        <p className="text-sm text-muted-foreground rounded-xl px-4 py-5 text-center" style={{ border: '1px dashed hsl(var(--border))' }}>{vazio}</p>
      ) : (
        <div className="relative" style={{ height: alt }}>
          {largura > 0 && <Desenho m={m} lista={lista} alt={alt} largura={largura} passo={passo} x={x} sel={sel} cor={cor} emojis={m === 'humor' && periodo === 7} />}
          {largura > 0 && valor != null && (
            <span className="absolute top-0 -translate-x-1/2 -translate-y-1/2 px-2 h-6 inline-flex items-center gap-1 rounded-full text-[11px] font-bold text-foreground whitespace-nowrap pointer-events-none"
              style={{ left: Math.min(largura - 42, Math.max(MARGEM + 30, x(sel))), background: 'hsl(var(--bg-card))', border: `1px solid ${cor}` }} aria-hidden>
              {m === 'humor' && <span>{emojiDe(valor)}</span>}{emPalavras(valor, m)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

const TOPO = 20, BASE = 8;
function Desenho({ m, lista, alt, largura, passo, x, sel, cor, emojis }: {
  m: Metrica; lista: Ponto[]; alt: number; largura: number; passo: number; x: (i: number) => number; sel: number; cor: string; emojis: boolean;
}) {
  const util = alt - TOPO - BASE, chao = alt - BASE;
  const barra = Math.max(3, Math.min(26, passo * 0.7));
  const sonoMax = Math.max(10, ...lista.map(p => p.sono ?? 0));
  const ySono = (h: number) => chao - (h / sonoMax) * util;
  const yHumor = (v: number) => chao - 8 - ((v - 1) / 4) * (util - 16);
  const eixoTexto = { fontSize: 11, fill: 'hsl(var(--fg-muted))', textAnchor: 'end' as const, dominantBaseline: 'central' as const };
  const linhas = m === 'humor' ? [1, 2, 3, 4, 5].map(yHumor) : [];
  const ts = m === 'humor' ? trechos(lista.map(p => (p.humor == null ? null : yHumor(p.humor))), x) : [];
  const curva = ({ de: [a, b], ate: [c, d] }: (typeof ts)[number]) => `C${(a + c) / 2} ${b} ${(a + c) / 2} ${d} ${c} ${d}`;

  return (
    <svg width={largura} height={alt} className="block" aria-hidden>
      <defs>
        <linearGradient id={`area-${m}`} gradientUnits="userSpaceOnUse" x1="0" y1={TOPO} x2="0" y2={chao}>
          <stop offset="0" style={{ stopColor: cor, stopOpacity: 0.32 }} /><stop offset="1" style={{ stopColor: cor, stopOpacity: 0 }} />
        </linearGradient>
      </defs>

      {/* escala */}
      {linhas.map((y, i) => <line key={y} x1={MARGEM} x2={largura} y1={y} y2={y} stroke="hsl(var(--border))" strokeWidth={1} opacity={i === 2 ? 1 : 0.55} />)}
      {m === 'humor' && [1, 2, 3, 4, 5].map(v => <text key={v} x={MARGEM - 20} y={yHumor(v)} fontSize={alt > 150 ? 18 : 14} textAnchor="middle" dominantBaseline="central">{HUMOR_EMOJI[v]}</text>)}
      {m === 'energia' && <><text x={MARGEM - 8} y={TOPO + 8} {...eixoTexto}>alta</text><text x={MARGEM - 8} y={chao - 8} {...eixoTexto}>baixa</text></>}
      {m === 'sono' && (
        <>
          <rect x={MARGEM} width={Math.max(0, largura - MARGEM)} y={ySono(9)} height={ySono(7) - ySono(9)} rx={4} style={{ fill: cor }} opacity={0.12} />
          <text x={MARGEM - 8} y={ySono(9)} {...eixoTexto}>9h</text><text x={MARGEM - 8} y={ySono(7)} {...eixoTexto}>7h</text>
          <line x1={MARGEM} x2={largura} y1={chao} y2={chao} stroke="hsl(var(--border))" />
        </>
      )}

      {/* o ponto escolhido: a mesma coluna nas três faixas */}
      <rect x={x(sel) - Math.max(passo, 8) / 2} width={Math.max(passo, 8)} y={TOPO - 8} height={alt - TOPO + 8} rx={Math.min(6, passo / 3)} fill="hsl(var(--fg))" opacity={0.08} />

      <g data-marca>
        {m === 'humor' && (
          <>
            {sequencias(ts).map(q => <path key={`a${q[0].de[0]}`} d={`M${q[0].de[0]} ${chao} L${q[0].de[0]} ${q[0].de[1]} ${q.map(curva).join(' ')} L${q[q.length - 1].ate[0]} ${chao}Z`} fill={`url(#area-${m})`} />)}
            {ts.map(t => <path key={`l${t.de[0]}`} d={`M${t.de[0]} ${t.de[1]} ${curva(t)}`} fill="none" style={{ stroke: cor }} strokeWidth={t.falha ? 1.5 : 2.5} strokeLinecap="round" strokeDasharray={t.falha ? '1 5' : undefined} opacity={t.falha ? 0.7 : 1} />)}
            {lista.map((p, i) => p.humor != null && (emojis
              ? <text key={p.inicio} x={x(i)} y={yHumor(p.humor)} fontSize={i === sel ? 26 : 20} textAnchor="middle" dominantBaseline="central">{emojiDe(p.humor)}</text>
              : <circle key={p.inicio} cx={x(i)} cy={yHumor(p.humor)} r={i === sel ? 6 : passo < 14 ? 3 : 4} style={{ fill: cor }} stroke="hsl(var(--bg-card))" strokeWidth={2} />))}
          </>
        )}
        {m === 'energia' && lista.map((p, i) => p.energia != null && [0, 1, 2, 3, 4].map(k => {
          // Uma pilha de 5 blocos; média de semana enche o último pela metade.
          const h = (util - 8) / 5, cheio = Math.max(0, Math.min(1, p.energia! - k)), y = chao - h * (k + 1) - 2 * k;
          return (
            <g key={`${p.inicio}-${k}`}>
              <rect x={x(i) - barra / 2} y={y} width={barra} height={h} rx={Math.min(3, barra / 3)} style={{ fill: cor }} opacity={0.15} />
              {cheio > 0 && <rect x={x(i) - barra / 2} y={y + h * (1 - cheio)} width={barra} height={h * cheio} rx={Math.min(3, barra / 3)} style={{ fill: cor }} opacity={i === sel ? 1 : 0.85} />}
            </g>
          );
        }))}
        {m === 'sono' && lista.map((p, i) => p.sono != null && p.sono > 0 && (
          <path key={p.inicio} style={{ fill: cor }} opacity={p.sono >= 7 && p.sono <= 9 ? 0.95 : 0.42}
            d={(() => { const w = barra / 2, r = Math.min(4, w, chao - ySono(p.sono)), t = ySono(p.sono), c = x(i); return `M${c - w} ${chao}V${t + r}Q${c - w} ${t} ${c - w + r} ${t}H${c + w - r}Q${c + w} ${t} ${c + w} ${t + r}V${chao}Z`; })()} />
        ))}
      </g>
    </svg>
  );
}

// ── O dia (ou a semana) escolhido, por extenso ──────────────────────────────
function Detalhe({ ponto, metricas, hoje, semana, onAbrir }: {
  ponto: Ponto; metricas: Metrica[]; hoje: string; semana: boolean; onAbrir: (data: string) => void;
}) {
  const r = ponto.registro;
  const extra = [r?.emocoes?.join(', '), r?.nota].filter(Boolean).join(' · ');
  return (
    <div className="mt-3 rounded-2xl bg-muted/50 p-4 min-h-[148px] sm:min-h-[124px]">
      <div className="flex items-center justify-between gap-3 min-h-11">
        <p className="text-[15px] font-bold text-foreground first-letter:uppercase">{semana ? `Semana de ${rotuloPonto(ponto, hoje)}` : rotuloPonto(ponto, hoje)}</p>
        {!semana && (!r || r.id) && (
          <button onClick={() => onAbrir(ponto.inicio)}
            className="flex-shrink-0 min-h-11 px-3.5 rounded-xl inline-flex items-center gap-1.5 text-[13px] font-semibold text-foreground bg-card hover:bg-muted transition-colors" style={{ border: '1px solid hsl(var(--border))' }}>
            {r ? <Pencil size={14} aria-hidden /> : <Plus size={15} aria-hidden />}{r ? 'Editar' : 'Registrar'}
          </button>
        )}
      </div>
      {ponto.n === 0 ? <p className="text-sm text-muted-foreground mt-1">{semana ? 'Nenhum registro nesta semana.' : 'Você não registrou nada neste dia.'}</p> : (
        <>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 mt-1">
            {metricas.map(m => {
              const { nome, icon: Icone, cor } = INFO[m], v = ponto[m];
              return (
                <li key={m} className="inline-flex items-center gap-1.5 text-sm text-foreground">
                  <Icone size={14} style={{ color: cor }} aria-hidden /><span className="text-muted-foreground">{nome}</span>
                  <b className="font-semibold">{v == null ? 'não anotou' : emPalavras(v, m)}</b>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] text-muted-foreground mt-1.5 line-clamp-2">{semana ? `Média de ${ponto.n} ${ponto.n === 1 ? 'registro' : 'registros'}.` : extra}</p>
        </>
      )}
    </div>
  );
}

// ── Só com um assunto na tela: como os dias se dividiram e o dia da semana ──
function Mais({ m, registros, hoje, periodo }: { m: Metrica; registros: RegistroBem[]; hoje: string; periodo: Periodo }) {
  const doP = doPeriodo(registros, hoje, periodo);
  const { cor } = INFO[m];
  const dist = distribuicao(doP, m), maior = Math.max(1, ...dist.map(f => f.dias)), total = dist.reduce((s, f) => s + f.dias, 0);
  const semana = porDiaDaSemana(doP, m);
  const teto = m === 'sono' ? Math.max(9, ...semana.map(v => v ?? 0)) : 5;
  if (!total) return null;
  const noites = m === 'sono' ? doP.filter(r => valorDe(r, 'sono') != null).sort((a, b) => a.data.localeCompare(b.data)) : [];
  const ultimas = noites.slice(-7).map(r => valorDe(r, 'sono')!);
  const comSemana = periodo !== 7 && semana.some(v => v != null);
  return (
    <div className={`mt-5 pt-5 grid gap-6 ${comSemana ? 'lg:grid-cols-2' : ''}`} style={{ borderTop: '1px solid hsl(var(--border))' }}>
      <div>
        <h3 className="text-sm font-bold text-foreground mb-3">{m === 'sono' ? 'Como foram suas noites' : 'Como foram seus dias'}</h3>
        <ul className="space-y-2.5">
          {dist.map(f => (
            <li key={f.rotulo} className="flex items-center gap-3 text-sm">
              <span className="w-28 flex-shrink-0 text-foreground flex items-center gap-2">{f.emoji && <span className="text-lg leading-none" aria-hidden>{f.emoji}</span>}{f.rotulo}</span>
              <span className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden" aria-hidden><span className="block h-full rounded-full" style={{ width: `${(f.dias / maior) * 100}%`, background: cor }} /></span>
              <span className="w-16 text-right tabular text-muted-foreground">{f.dias} {m === 'sono' ? (f.dias === 1 ? 'noite' : 'noites') : (f.dias === 1 ? 'dia' : 'dias')}</span>
            </li>
          ))}
        </ul>
        {ultimas.length > 0 && (
          <p className="text-[13px] text-muted-foreground mt-4">
            Última noite anotada: <b className="text-foreground">{horas(ultimas[ultimas.length - 1])}</b>. {ultimas.length > 1 && <>Média das últimas {ultimas.length}: <b className="text-foreground">{horas(ultimas.reduce((s, v) => s + v, 0) / ultimas.length)}</b>. </>}Para a maioria dos adultos, o ideal é dormir de 7h a 9h.
          </p>
        )}
      </div>
      {comSemana && (
        <div>
          <h3 className="text-sm font-bold text-foreground mb-3">Média por dia da semana</h3>
          <ul className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {semana.map((v, i) => (
              <li key={i} className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-semibold tabular text-foreground whitespace-nowrap">{v == null ? '–' : m === 'sono' ? horas(v) : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</span>
                <span className="w-full max-w-9 h-24 rounded-lg bg-muted flex items-end overflow-hidden" aria-hidden>{v != null && <span className="block w-full rounded-lg" style={{ height: `${(v / teto) * 100}%`, background: cor }} />}</span>
                <span className="text-xs text-muted-foreground">{DIAS_SEMANA[i]}</span>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-muted-foreground mt-3">Só entram dias da semana com 2 registros ou mais.</p>
        </div>
      )}
    </div>
  );
}
