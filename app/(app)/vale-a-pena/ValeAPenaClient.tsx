'use client';

// =============================================================================
// "Vale a pena?" — o Oráculo no painel.
//
// Passo a passo curto (o que, quanto, como paga, parcelas, por que quer) e um
// veredito feito com os dados da conta. ⚠️ A CONTA É DO SERVIDOR
// (routes/valeAPena.js → services/valeAPena.js + o veredito do Oráculo em
// saudeCompra.js). Esta tela só pergunta e mostra; a única conta daqui é a
// prévia da parcela (porte fiel em lib/vale-a-pena.ts, com eval).
// =============================================================================

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import {
  ArrowLeft, Banknote, Car, Check, CircleCheck, CircleX, CreditCard, Hourglass, Laptop,
  Minus, Package, Plane, Plus, RotateCcw, Shirt, Smartphone, Sofa, Sparkles, MessagesSquare,
  TriangleAlert, WandSparkles, PiggyBank, ChevronDown, Loader2, Scissors, BellRing,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import AbaBloqueada from '@/components/planos/AbaBloqueada';
import { api } from '@/lib/api';
import { useDinheiro, useSimboloMoeda } from '@/lib/moeda-base';
import { parseNumeroDigitado } from '@/lib/formato-br';
import {
  TITULO, porques, previaParcelamento, mesLongo, mesCurto, ultimoDiaDoMes, duracaoEmMeses, pct,
  textoFonteRenda, textoFonteSaida, MAX_PARCELAS,
  type AnaliseVA, type ContextoVA, type FormaVA, type JurosVA, type MotivoVA, type ResultadoVA, type Veredito,
} from '@/lib/vale-a-pena';

const ORACULO = '#a855f7';
const RETRATO = '/agentes/oraculo-thumb.jpg';

const CATEGORIAS = [
  { id: 'celular',    nome: 'Celular',     icone: Smartphone, emoji: '📱' },
  { id: 'viagem',     nome: 'Viagem',      icone: Plane,      emoji: '✈️' },
  { id: 'roupa',      nome: 'Roupa',       icone: Shirt,      emoji: '👕' },
  { id: 'eletronico', nome: 'Eletrônico',  icone: Laptop,     emoji: '💻' },
  { id: 'beleza',     nome: 'Beleza',      icone: Sparkles,   emoji: '💄' },
  { id: 'casa',       nome: 'Casa',        icone: Sofa,       emoji: '🛋️' },
  { id: 'carro',      nome: 'Carro',       icone: Car,        emoji: '🚗' },
  { id: 'outra',      nome: 'Outra coisa', icone: Package,    emoji: '🎁' },
] as const;

const ATALHOS_PRECO = [500, 1000, 2000, 5000];
// Opção escolhida: fundo e anel na cor do Oráculo.
const selecionado = { background: `color-mix(in srgb, ${ORACULO} 10%, transparent)`, '--tw-ring-color': ORACULO } as CSSProperties;
const ATALHOS_PARCELAS = [2, 3, 4, 5, 6, 10, 12, 18, 24];

type Etapa = 'oque' | 'preco' | 'forma' | 'parcelas' | 'motivo' | 'renda' | 'analisando' | 'resultado';

const COR_VEREDITO: Record<Veredito, { texto: string; fundo: string; barra: string }> = {
  pode:    { texto: 'text-emerald-600 dark:text-emerald-400', fundo: 'bg-emerald-500/10', barra: 'bg-emerald-500' },
  cuidado: { texto: 'text-amber-600 dark:text-amber-400',     fundo: 'bg-amber-500/10',   barra: 'bg-amber-500' },
  nao:     { texto: 'text-rose-600 dark:text-rose-400',       fundo: 'bg-rose-500/10',    barra: 'bg-rose-500' },
};

export default function ValeAPenaClient() {
  const { perfil, loading, podeUsar } = useAuth();
  if (loading || !perfil) return <Esqueleto />;
  if (!podeUsar('vale_a_pena')) return <AbaBloqueada feature="vale_a_pena" />;
  return <Simulador />;
}

// ─────────────────────────────────────────────────────────────────────────────

function Simulador() {
  const { phone } = useAuth();
  const fmt = useDinheiro();
  const f = (c: number | null | undefined) => fmt((Number(c) || 0) / 100);
  const simbolo = useSimboloMoeda();

  const { data: ctx } = useSWR<ContextoVA>('vale-a-pena:contexto', () => api.valeAPena.contexto(), { revalidateOnFocus: false });

  const [etapa, setEtapa] = useState<Etapa>('oque');
  const [categoria, setCategoria] = useState<(typeof CATEGORIAS)[number]['id'] | null>(null);
  const [nome, setNome] = useState('');
  const [precoTxt, setPrecoTxt] = useState('');
  const [forma, setForma] = useState<FormaVA | null>(null);
  const [parcelas, setParcelas] = useState(12);
  const [juros, setJuros] = useState<JurosVA>('nao_sei');
  const [parcelaTxt, setParcelaTxt] = useState('');
  const [cartaoId, setCartaoId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState<MotivoVA | null>(null);
  const [rendaTxt, setRendaTxt] = useState('');
  // A análise pode voltar sem veredito por falta de renda mesmo quando o
  // contexto achava que ela era conhecida (renda incoerente com a saída).
  const [pedirRenda, setPedirRenda] = useState(false);
  const [resultado, setResultado] = useState<ResultadoVA | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const preco = parseNumeroDigitado(precoTxt);
  const precoOk = Number.isFinite(preco) && preco > 0;
  const parcelaInf = parseNumeroDigitado(parcelaTxt);
  const renda = parseNumeroDigitado(rendaTxt);
  const cat = CATEGORIAS.find((c) => c.id === categoria) || null;
  const titulo = nome.trim() || cat?.nome || 'Compra';

  // O cartão padrão é o de mais limite livre (o contexto já vem ordenado).
  // ⚠️ Sem o contexto ainda (a 1ª leitura da conta pode levar uns segundos),
  // NÃO é "sem cartão": vai `undefined` e o servidor escolhe o de mais
  // limite livre. Mandar 'nenhum' pulava a regra do limite sem ninguém pedir.
  const cartaoEscolhido = cartaoId ?? ctx?.cartoes[0]?.id;

  const ordem = useMemo<Etapa[]>(() => {
    const e: Etapa[] = ['oque', 'preco', 'forma'];
    if (forma && forma !== 'vista') e.push('parcelas');
    e.push('motivo');
    if ((ctx && !ctx.rendaConhecida) || pedirRenda) e.push('renda');
    return e;
  }, [forma, ctx, pedirRenda]);
  const idx = ordem.indexOf(etapa);

  const topo = useRef<HTMLDivElement>(null);
  const irPara = (e: Etapa) => {
    setErro(null);
    setEtapa(e);
    topo.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const proxima = (depoisDe: Etapa = etapa) => {
    const i = ordem.indexOf(depoisDe);
    irPara(i >= 0 && i < ordem.length - 1 ? ordem[i + 1] : 'analisando');
  };
  const voltar = () => { if (idx > 0) irPara(ordem[idx - 1]); };

  const recomecar = () => {
    setCategoria(null); setNome(''); setPrecoTxt(''); setForma(null); setParcelas(12);
    setJuros('nao_sei'); setParcelaTxt(''); setMotivo(null); setResultado(null); setErro(null);
    irPara('oque');
  };

  // ── A análise ───────────────────────────────────────────────────────────
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (etapa !== 'analisando') return;
    let vivo = true;
    // ⚠️ Tempo mínimo de tela: a lista de "o que estou olhando" precisa ser
    // lida. Não é espera falsa: a leitura da conta leva 1 a 4 s de verdade.
    const minimo = new Promise((r) => setTimeout(r, 1800));
    const pedido = api.valeAPena.analisar({
      preco,
      forma: forma || 'vista',
      parcelas,
      juros,
      parcelaInformada: Number.isFinite(parcelaInf) ? parcelaInf : undefined,
      cartaoId: forma === 'vista' ? undefined : cartaoEscolhido,
      rendaInformada: Number.isFinite(renda) && renda > 0 ? renda : undefined,
    });
    Promise.all([pedido, minimo])
      .then(([r]) => { if (vivo) { setResultado(r); setEtapa('resultado'); } })
      .catch((e: unknown) => { if (vivo) setErro(e instanceof Error && e.message ? e.message : 'Não consegui analisar agora.'); });
    return () => { vivo = false; };
    // As respostas não mudam durante a análise; `tentativa` refaz o pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapa, tentativa]);

  const noPasso = idx >= 0;

  return (
    <div ref={topo} className="mx-auto max-w-7xl scroll-mt-24 space-y-6 pb-24 animate-fade-in">
      <Cabecalho />

      {noPasso && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-labelledby="pergunta" className="rounded-3xl border border-border/70 bg-card p-5 sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <button type="button" onClick={voltar} disabled={idx === 0} aria-label="Voltar"
                className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:invisible">
                <ArrowLeft size={18} />
              </button>
              <Progresso total={ordem.length} atual={idx} />
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">{idx + 1} de {ordem.length}</span>
            </div>

            {etapa === 'oque' && (
              <Passo id="pergunta" titulo="O que você quer comprar?">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {CATEGORIAS.map((c) => {
                    const Icone = c.icone;
                    const sel = categoria === c.id;
                    return (
                      <button key={c.id} type="button" onClick={() => setCategoria(c.id)} aria-pressed={sel}
                        className={`flex min-h-[88px] flex-col items-start justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${sel ? 'border-transparent text-foreground ring-2' : 'border-border/70 hover:bg-muted/60'}`}
                        style={sel ? selecionado : undefined}>
                        <Icone size={20} style={{ color: sel ? ORACULO : undefined }} className={sel ? '' : 'text-muted-foreground'} />
                        <span className="text-sm font-semibold">{c.nome}</span>
                      </button>
                    );
                  })}
                </div>
                <label className="mt-5 block">
                  <span className="text-sm font-medium text-foreground">Nome <span className="font-normal text-muted-foreground">(opcional)</span></span>
                  <input value={nome} onChange={(e) => setNome(e.target.value.slice(0, 60))}
                    onKeyDown={(e) => { if (e.key === 'Enter' && categoria) proxima(); }}
                    placeholder={cat ? `Ex.: ${exemploDe(cat.id)}` : 'Ex.: iPhone 16'}
                    className="mt-1.5 h-12 w-full rounded-xl border border-border bg-background px-4 text-[15px] outline-none transition focus:ring-2 focus:ring-primary/40" />
                </label>
                <Continuar desativado={!categoria} onClick={() => proxima()} />
              </Passo>
            )}

            {etapa === 'preco' && (
              <Passo id="pergunta" titulo="Quanto custa?" sub={cat ? `${titulo}, à vista.` : undefined}>
                <label className="block">
                  <span className="sr-only">Preço</span>
                  <div className="flex h-16 items-center gap-2 rounded-2xl border border-border bg-background px-5 transition focus-within:ring-2 focus-within:ring-primary/40">
                    <span className="text-xl font-semibold text-muted-foreground">{simbolo}</span>
                    <input autoFocus inputMode="decimal" value={precoTxt} onChange={(e) => setPrecoTxt(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && precoOk) proxima(); }}
                      placeholder="0,00" aria-label="Preço"
                      className="h-full w-full bg-transparent text-3xl font-bold tabular-nums tracking-tight outline-none placeholder:text-muted-foreground/40" />
                  </div>
                </label>
                {precoTxt && !precoOk && <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">Digite só o valor, como 1.250,90.</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {ATALHOS_PRECO.map((v) => (
                    <button key={v} type="button" onClick={() => setPrecoTxt(String(v))}
                      className="min-h-10 rounded-full border border-border/70 px-4 text-sm font-medium tabular-nums transition hover:bg-muted">
                      {fmt(v).replace(/,00$/, '')}
                    </button>
                  ))}
                </div>
                <Continuar desativado={!precoOk} onClick={() => proxima()} />
              </Passo>
            )}

            {etapa === 'forma' && (
              <Passo id="pergunta" titulo="Como você pensa em pagar?">
                <div className="space-y-2.5">
                  <Opcao icone={<Banknote size={20} />} titulo="À vista" texto="Pix ou débito: sai tudo da conta de uma vez"
                    sel={forma === 'vista'} onClick={() => { setForma('vista'); setTimeout(() => irPara('motivo'), 160); }} />
                  <Opcao icone={<CreditCard size={20} />} titulo="Parcelado" texto="No cartão, carnê ou financiamento"
                    sel={forma === 'parcelado'} onClick={() => { setForma('parcelado'); setTimeout(() => irPara('parcelas'), 160); }} />
                  <Opcao icone={<WandSparkles size={20} />} titulo="Decida você" texto="O Oráculo compara os dois e escolhe o que pesa menos"
                    sel={forma === 'decidir'} onClick={() => { setForma('decidir'); setTimeout(() => irPara('parcelas'), 160); }} />
                </div>
              </Passo>
            )}

            {etapa === 'parcelas' && (
              <Passo id="pergunta" titulo={forma === 'decidir' ? 'Se parcelar, como seria?' : 'Em quantas vezes?'}
                sub={forma === 'decidir' ? 'O Oráculo compara com pagar à vista.' : undefined}>
                <div className="flex items-center gap-3">
                  <button type="button" aria-label="Menos uma parcela" onClick={() => setParcelas((n) => Math.max(2, n - 1))}
                    className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-border transition hover:bg-muted"><Minus size={18} /></button>
                  <div className="min-w-[96px] text-center">
                    <span className="text-4xl font-bold tabular-nums tracking-tight">{parcelas}x</span>
                  </div>
                  <button type="button" aria-label="Mais uma parcela" onClick={() => setParcelas((n) => Math.min(MAX_PARCELAS, n + 1))}
                    className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-border transition hover:bg-muted"><Plus size={18} /></button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ATALHOS_PARCELAS.map((n) => (
                    <button key={n} type="button" onClick={() => setParcelas(n)} aria-pressed={parcelas === n}
                      className={`min-h-10 min-w-12 rounded-full border px-3 text-sm font-medium tabular-nums transition ${parcelas === n ? 'border-transparent bg-foreground text-background' : 'border-border/70 hover:bg-muted'}`}>
                      {n}x
                    </button>
                  ))}
                </div>

                <fieldset className="mt-6">
                  <legend className="text-sm font-medium text-foreground">Tem juros?</legend>
                  <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup">
                    {([['nao', 'Não'], ['sim', 'Sim'], ['nao_sei', 'Não sei']] as [JurosVA, string][]).map(([v, t]) => (
                      <button key={v} type="button" role="radio" aria-checked={juros === v} onClick={() => setJuros(v)}
                        className={`min-h-11 rounded-xl border text-sm font-medium transition ${juros === v ? 'border-transparent bg-foreground text-background' : 'border-border/70 hover:bg-muted'}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {juros === 'sim' && (
                  <label className="mt-4 block">
                    <span className="text-sm font-medium text-foreground">Valor de cada parcela <span className="font-normal text-muted-foreground">(se souber)</span></span>
                    <div className="mt-1.5 flex h-12 items-center gap-2 rounded-xl border border-border bg-background px-4 focus-within:ring-2 focus-within:ring-primary/40">
                      <span className="text-muted-foreground">{simbolo}</span>
                      <input inputMode="decimal" value={parcelaTxt} onChange={(e) => setParcelaTxt(e.target.value)} placeholder="0,00"
                        className="h-full w-full bg-transparent text-[15px] tabular-nums outline-none" />
                    </div>
                  </label>
                )}

                <PreviaParcela preco={preco} n={parcelas} juros={juros} parcelaInf={parcelaInf} f={f} />

                {ctx && ctx.cartoes.length > 0 && (
                  <fieldset className="mt-6">
                    <legend className="text-sm font-medium text-foreground">Onde?</legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ctx.cartoes.map((c) => (
                        <button key={c.id} type="button" onClick={() => setCartaoId(c.id)} aria-pressed={cartaoEscolhido === c.id}
                          className={`min-h-11 rounded-xl border px-3.5 text-left text-sm transition ${cartaoEscolhido === c.id ? 'border-transparent bg-foreground text-background' : 'border-border/70 hover:bg-muted'}`}>
                          <span className="font-medium">{c.nome}</span>
                          <span className={`ml-1.5 tabular-nums ${cartaoEscolhido === c.id ? 'opacity-70' : 'text-muted-foreground'}`}>{f(c.livre)} livres</span>
                        </button>
                      ))}
                      <button type="button" onClick={() => setCartaoId('nenhum')} aria-pressed={cartaoEscolhido === 'nenhum'}
                        className={`min-h-11 rounded-xl border px-3.5 text-sm font-medium transition ${cartaoEscolhido === 'nenhum' ? 'border-transparent bg-foreground text-background' : 'border-border/70 hover:bg-muted'}`}>
                        Carnê ou financiamento
                      </button>
                    </div>
                  </fieldset>
                )}
                <Continuar onClick={() => proxima()} />
              </Passo>
            )}

            {etapa === 'motivo' && (
              <Passo id="pergunta" titulo="Sinceramente, essa compra é…">
                <div className="space-y-2.5">
                  {([
                    ['preciso', 'Preciso mesmo', 'Faz falta no dia a dia'],
                    ['quero', 'Quero muito', 'Penso nela faz tempo'],
                    ['impulso', 'Impulso', 'Vi agora e quis'],
                  ] as [MotivoVA, string, string][]).map(([v, t, d]) => (
                    <Opcao key={v} titulo={t} texto={d} sel={motivo === v}
                      onClick={() => { setMotivo(v); setTimeout(() => proxima('motivo'), 160); }} />
                  ))}
                </div>
              </Passo>
            )}

            {etapa === 'renda' && (
              <Passo id="pergunta" titulo="Quanto entra por mês, mais ou menos?"
                sub="A Sora ainda não sabe sua renda. Vale só para esta simulação: não fica gravado.">
                <div className="flex h-16 items-center gap-2 rounded-2xl border border-border bg-background px-5 focus-within:ring-2 focus-within:ring-primary/40">
                  <span className="text-xl font-semibold text-muted-foreground">{simbolo}</span>
                  <input autoFocus inputMode="decimal" value={rendaTxt} onChange={(e) => setRendaTxt(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && renda > 0) proxima(); }}
                    placeholder="0,00" aria-label="Renda por mês"
                    className="h-full w-full bg-transparent text-3xl font-bold tabular-nums tracking-tight outline-none placeholder:text-muted-foreground/40" />
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  Para não precisar responder de novo, cadastre seu salário como receita fixa em{' '}
                  <Link href="/previstos" className="font-medium text-foreground underline underline-offset-2">Previstos</Link>.
                </p>
                <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button type="button" onClick={() => { setRendaTxt(''); proxima(); }}
                    className="min-h-12 rounded-full px-5 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground">
                    Prefiro não dizer
                  </button>
                  <button type="button" disabled={!(renda > 0)} onClick={() => proxima()}
                    className="min-h-12 rounded-full bg-foreground px-7 text-sm font-semibold text-background transition hover:opacity-90 active:scale-[0.98] disabled:opacity-40">
                    Analisar
                  </button>
                </div>
              </Passo>
            )}
          </section>

          <Resumo
            cat={cat} titulo={titulo} preco={precoOk ? preco : null} forma={forma} parcelas={parcelas}
            juros={juros} motivo={motivo} fmt={fmt} etapa={etapa} irPara={irPara} ordem={ordem}
          />
        </div>
      )}

      {etapa === 'analisando' && (
        <Analisando
          erro={erro}
          parcelado={forma !== 'vista'}
          onTentar={() => { setErro(null); setTentativa((t) => t + 1); }}
          onVoltar={() => irPara(ordem[ordem.length - 1])}
        />
      )}

      {etapa === 'resultado' && resultado && (
        <Resultado
          r={resultado} f={f} fmt={fmt} titulo={titulo} emoji={cat?.emoji || '🎯'} motivo={motivo}
          phone={phone} onRecomecar={recomecar} onInformarRenda={() => { setPedirRenda(true); irPara('renda'); }}
        />
      )}
    </div>
  );
}

function exemploDe(id: string) {
  return ({ celular: 'iPhone 16', viagem: 'Nordeste em julho', roupa: 'Tênis de corrida', eletronico: 'Notebook',
    beleza: 'Secador', casa: 'Sofá', carro: 'Pneus novos', outra: 'Bicicleta' } as Record<string, string>)[id] || 'iPhone 16';
}

// ── Peças do passo a passo ──────────────────────────────────────────────────

function Cabecalho() {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="mb-3 inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3"
          style={{ background: `color-mix(in srgb, ${ORACULO} 12%, transparent)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={RETRATO} alt="" width={22} height={22} className="h-[22px] w-[22px] rounded-full object-cover" />
          <span className="text-xs font-semibold" style={{ color: ORACULO }}>Com o Oráculo</span>
        </div>
        <h1 className="text-3xl font-bold leading-none tracking-tight text-foreground sm:text-4xl">Vale a pena?</h1>
        <p className="mt-2 max-w-lg text-sm text-muted-foreground">
          Antes de comprar, veja se cabe: o Oráculo cruza sua renda, seus gastos, o cartão e as suas metas.
        </p>
      </div>
    </header>
  );
}

function Progresso({ total, atual }: { total: number; atual: number }) {
  return (
    <div className="flex flex-1 gap-1.5" aria-hidden>
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className="h-1.5 flex-1 rounded-full transition-colors duration-300"
          style={{ background: i <= atual ? ORACULO : 'hsl(var(--muted))' }} />
      ))}
    </div>
  );
}

function Passo({ id, titulo, sub, children }: { id: string; titulo: string; sub?: string; children: ReactNode }) {
  return (
    <div key={titulo} className="animate-fade-in">
      <h2 id={id} className="text-2xl font-bold tracking-tight text-foreground sm:text-[28px]">{titulo}</h2>
      {sub && <p className="mt-1.5 text-sm text-muted-foreground">{sub}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Continuar({ desativado, onClick }: { desativado?: boolean; onClick: () => void }) {
  return (
    <div className="mt-8 flex justify-end">
      <button type="button" disabled={desativado} onClick={onClick}
        className="min-h-12 w-full rounded-full bg-foreground px-7 text-sm font-semibold text-background transition hover:opacity-90 active:scale-[0.98] disabled:opacity-40 sm:w-auto">
        Continuar
      </button>
    </div>
  );
}

function Opcao({ icone, titulo, texto, sel, onClick }: { icone?: ReactNode; titulo: string; texto: string; sel: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={sel}
      className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition active:scale-[0.99] ${sel ? 'border-transparent ring-2' : 'border-border/70 hover:bg-muted/60'}`}
      style={sel ? selecionado : undefined}>
      {icone && <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted" style={{ color: sel ? ORACULO : undefined }}>{icone}</span>}
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-foreground">{titulo}</span>
        <span className="block text-sm text-muted-foreground">{texto}</span>
      </span>
    </button>
  );
}

function PreviaParcela({ preco, n, juros, parcelaInf, f }: { preco: number; n: number; juros: JurosVA; parcelaInf: number; f: (c: number) => string }) {
  const p = previaParcelamento(Math.round(preco * 100), n, juros, Number.isFinite(parcelaInf) ? Math.round(parcelaInf * 100) : 0);
  if (!p) return null;
  const precoC = Math.round(preco * 100);
  return (
    <p className="mt-5 rounded-2xl bg-muted/60 px-4 py-3 text-sm leading-relaxed text-foreground" aria-live="polite">
      <strong className="tabular-nums">{n}x de {f(p.parcela)}</strong>
      {p.total > precoC
        ? <> · total pago <strong className="tabular-nums">{f(p.total)}</strong> ({f(p.total - precoC)} de juros)</>
        : <> · sem juros</>}
      {p.suposta && <span className="block text-muted-foreground">Sem saber os juros, conto 3% ao mês, o comum em loja.</span>}
    </p>
  );
}

function Resumo({ cat, titulo, preco, forma, parcelas, juros, motivo, fmt, etapa, irPara, ordem }: {
  cat: (typeof CATEGORIAS)[number] | null; titulo: string; preco: number | null; forma: FormaVA | null; parcelas: number;
  juros: JurosVA; motivo: MotivoVA | null; fmt: (v: number) => string; etapa: Etapa; irPara: (e: Etapa) => void; ordem: Etapa[];
}) {
  const linhas: { etapa: Etapa; rotulo: string; valor: string | null }[] = [
    { etapa: 'oque', rotulo: 'Compra', valor: cat ? titulo : null },
    { etapa: 'preco', rotulo: 'Preço', valor: preco != null ? fmt(preco) : null },
    { etapa: 'forma', rotulo: 'Pagamento', valor: forma === 'vista' ? 'À vista' : forma === 'parcelado' ? 'Parcelado' : forma === 'decidir' ? 'O Oráculo decide' : null },
  ];
  if (forma && forma !== 'vista') {
    linhas.push({ etapa: 'parcelas', rotulo: 'Parcelas', valor: ordem.indexOf(etapa) > ordem.indexOf('parcelas') ? `${parcelas}x · ${juros === 'nao' ? 'sem juros' : juros === 'sim' ? 'com juros' : 'juros?'}` : null });
  }
  linhas.push({ etapa: 'motivo', rotulo: 'Por quê', valor: motivo === 'preciso' ? 'Preciso mesmo' : motivo === 'quero' ? 'Quero muito' : motivo === 'impulso' ? 'Impulso' : null });

  return (
    <aside className="hidden h-fit rounded-3xl border border-border/60 bg-card/60 p-5 lg:block" aria-label="Sua simulação">
      <h3 className="text-sm font-semibold text-foreground">Sua simulação</h3>
      <dl className="mt-3 divide-y divide-border/60">
        {linhas.map((l) => (
          <div key={l.etapa} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <dt className="text-muted-foreground">{l.rotulo}</dt>
            <dd className="min-w-0 truncate text-right">
              {l.valor
                ? <button type="button" onClick={() => irPara(l.etapa)} className="font-medium text-foreground hover:underline">{l.valor}</button>
                : <span className="text-muted-foreground/50">—</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        A conta é feita na hora com o que está na Sora: receitas, gastos dos últimos meses, saldo das contas, faturas e metas. Não usa créditos do Consultor.
      </p>
    </aside>
  );
}

// ── Analisando ──────────────────────────────────────────────────────────────

function Analisando({ erro, parcelado, onTentar, onVoltar }: { erro: string | null; parcelado: boolean; onTentar: () => void; onVoltar: () => void }) {
  const itens = ['O que entra por mês', 'O que já sai: contas fixas, faturas e parcelas', 'Seu dinheiro guardado e a reserva',
    ...(parcelado ? ['O limite do cartão'] : []), 'Suas metas'];
  const [feitos, setFeitos] = useState(0);
  useEffect(() => {
    if (erro) return;
    const t = setInterval(() => setFeitos((n) => Math.min(itens.length, n + 1)), 380);
    return () => clearInterval(t);
  }, [erro, itens.length]);

  return (
    <section className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-border/70 bg-card px-6 py-10 text-center sm:py-14" aria-live="polite">
      <div className="relative h-28 w-28 overflow-hidden rounded-3xl" style={{ boxShadow: `0 0 0 4px color-mix(in srgb, ${ORACULO} 25%, transparent)` }}>
        <video src="/agentes/oraculo.webm" poster={RETRATO} autoPlay muted loop playsInline className="h-full w-full object-cover" />
      </div>
      {erro ? (
        <>
          <h2 className="mt-6 text-xl font-bold text-foreground">Não consegui terminar a conta.</h2>
          <p className="mt-2 text-sm text-muted-foreground">{erro}</p>
          <div className="mt-6 flex gap-2">
            <button type="button" onClick={onVoltar} className="min-h-11 rounded-full px-5 text-sm font-medium hover:bg-muted">Voltar</button>
            <button type="button" onClick={onTentar} className="min-h-11 rounded-full bg-foreground px-6 text-sm font-semibold text-background">Tentar de novo</button>
          </div>
        </>
      ) : (
        <>
          <h2 className="mt-6 text-xl font-bold text-foreground">Olhando o seu mês…</h2>
          <ul className="mt-5 w-full max-w-xs space-y-2.5 text-left">
            {itens.map((t, i) => (
              <li key={t} className={`flex items-center gap-2.5 text-sm transition-colors duration-300 ${i < feitos ? 'text-foreground' : 'text-muted-foreground/50'}`}>
                <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${i < feitos ? 'text-white' : 'bg-muted'}`}
                  style={i < feitos ? { background: ORACULO } : undefined}>
                  {i < feitos ? <Check size={12} strokeWidth={3} /> : i === feitos ? <Loader2 size={12} className="animate-spin" /> : null}
                </span>
                {t}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// ── Resultado ───────────────────────────────────────────────────────────────

function Resultado({ r, f, fmt, titulo, emoji, motivo, phone, onRecomecar, onInformarRenda }: {
  r: ResultadoVA; f: (c: number | null | undefined) => string; fmt: (v: number) => string; titulo: string; emoji: string;
  motivo: MotivoVA | null; phone: string | null | undefined; onRecomecar: () => void; onInformarRenda: () => void;
}) {
  const a = r.principal;
  const c = a.compra;

  if (a.tier !== 'veredito' || !a.veredito) {
    return <SemVeredito a={a} f={f} onRecomecar={onRecomecar} onInformarRenda={onInformarRenda} />;
  }

  const cor = COR_VEREDITO[a.veredito];
  const frases = porques(a, fmt);
  const forma = c.forma === 'vista' ? 'à vista' : `${c.parcelas}x de ${f(c.parcela)}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">
        {/* O veredito */}
        <section className={`rounded-3xl border border-border/70 p-6 sm:p-8 ${cor.fundo}`} aria-labelledby="veredito">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={RETRATO} alt="Oráculo" width={48} height={48} className="h-12 w-12 rounded-2xl object-cover"
              style={{ boxShadow: `0 0 0 3px color-mix(in srgb, ${ORACULO} 30%, transparent)` }} />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-foreground">{titulo}</p>
              <p className="truncate text-muted-foreground tabular-nums">{f(c.preco)} · {forma}{a.noCartao && r.fontes.cartao ? ` no ${r.fontes.cartao}` : ''}</p>
            </div>
          </div>
          <h2 id="veredito" className={`mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl ${cor.texto}`}>{TITULO[a.veredito]}</h2>
          {frases[0] && <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-foreground">{frases[0]}</p>}
          {frases.length > 1 && (
            <ul className="mt-3 max-w-xl space-y-1.5 text-sm leading-relaxed text-foreground/80">
              {frases.slice(1).map((t) => <li key={t} className="flex gap-2"><span aria-hidden className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${cor.barra}`} />{t}</li>)}
            </ul>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {c.juros > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground">
                <TriangleAlert size={13} className="text-amber-500" />
                {f(c.juros)} de juros{c.taxaSuposta ? ' (contando 3% ao mês)' : ` (≈ ${(c.taxa * 100).toFixed(1).replace('.', ',')}% ao mês)`}
              </span>
            )}
            {r.decidiu && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground">
                <WandSparkles size={13} style={{ color: ORACULO }} />
                Escolhi {c.forma === 'vista' ? 'à vista' : 'parcelado'}
                {r.alternativa?.veredito && <span className="text-muted-foreground">· {r.alternativa.compra.forma === 'vista' ? 'à vista' : 'parcelado'}: {TITULO[r.alternativa.veredito].replace('.', '').toLowerCase()}</span>}
              </span>
            )}
          </div>
        </section>

        <NoSeuMes a={a} f={f} cartao={r.fontes.cartao} />
        <Tempo a={a} />
      </div>

      <div className="min-w-0 space-y-6">
        {a.vistaHoje && <VistaHoje v={a.vistaHoje} f={f} />}
        {a.cortes && <OndeCortar c={a.cortes} parcela={f(c.parcela)} f={f} />}
        {a.guardar && <Caminho a={a} f={f} titulo={titulo} emoji={emoji} phone={phone} />}
        {a.ateQuanto != null && a.veredito !== 'pode' && a.ateQuanto > 0 && (
          <section className="rounded-3xl border border-border/70 bg-card p-5 text-sm leading-relaxed">
            <p className="text-muted-foreground">Do mesmo jeito ({c.forma === 'vista' ? 'à vista' : `${c.parcelas}x`}), hoje cabe com folga uma compra de até</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{f(a.ateQuanto)}</p>
          </section>
        )}
        <Conselho motivo={motivo} veredito={a.veredito} preco={f(c.totalPago)} />
        <DecidirAmanha item={titulo} a={a} />
        <ComoCheguei a={a} r={r} f={f} />
        <div className="flex flex-col gap-2">
          <button type="button" onClick={onRecomecar}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:opacity-90 active:scale-[0.98]">
            <RotateCcw size={16} /> Simular outra compra
          </button>
          <Link href="/consultor" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground">
            <MessagesSquare size={16} /> Conversar sobre isso com o Consultor
          </Link>
        </div>
      </div>
    </div>
  );
}

function NoSeuMes({ a, f, cartao }: { a: AnaliseVA; f: (c: number | null | undefined) => string; cartao: string | null }) {
  const n = a.numeros;
  const c = a.compra;
  const cor = COR_VEREDITO[a.veredito as Veredito];
  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6 sm:p-8" aria-labelledby="mes">
      <h3 id="mes" className="text-lg font-semibold text-foreground">No seu mês</h3>

      {a.comprometimento && c.forma === 'parcelado' && (
        <Medidor
          rotulo={<>Da sua renda, <strong>{pct(a.comprometimento.antes)}</strong> já sai todo mês. Com a parcela, vai a <strong>{pct(a.comprometimento.depois)}</strong>.</>}
          antes={a.comprometimento.antes} depois={a.comprometimento.depois} corDepois={cor.barra}
          legenda={[`Entra ${f(n.renda)}`, `Sai ${f(n.saida)}`]}
        />
      )}

      {c.forma === 'parcelado' && n.folga != null && n.folga > 0 && (
        <Medidor
          rotulo={<>A parcela de <strong className="tabular-nums">{f(c.parcela)}</strong> usa <strong>{pct(c.parcela / n.folga)}</strong> dos <span className="tabular-nums">{f(n.folga)}</span> que sobram por mês.</>}
          antes={0} depois={c.parcela / n.folga} corDepois={cor.barra} marca={0.3} textoMarca="até 30% é seguro"
        />
      )}

      {c.forma === 'vista' && (
        <Medidor
          rotulo={<>Nas contas: <strong className="tabular-nums">{f(n.caixa)}</strong> hoje, <strong className="tabular-nums">{f(a.caixaDepois)}</strong> depois da compra.</>}
          antes={0} depois={n.caixa > 0 ? Math.max(0, (a.caixaDepois ?? 0)) / n.caixa : 0} corDepois={cor.barra}
          marca={n.caixa > 0 ? n.reservaAlvo / n.caixa : undefined} textoMarca={`reserva: 1 mês de gastos (${f(n.reservaAlvo)})`}
        />
      )}

      {a.noCartao && n.limiteDisponivel != null && (
        <div className="mt-6 flex items-start gap-3 rounded-2xl bg-muted/50 p-4 text-sm">
          <CreditCard size={18} className="mt-0.5 shrink-0 text-muted-foreground" />
          <p className="leading-relaxed text-foreground">
            Limite livre{cartao ? ` no ${cartao}` : ''}: <strong className="tabular-nums">{f(n.limiteDisponivel)}</strong>.
            {' '}Parcelado, a compra ocupa <strong className="tabular-nums">{f(c.totalPago)}</strong> do limite na hora e vai liberando mês a mês.
          </p>
        </div>
      )}
    </section>
  );
}

/** Barra horizontal: o que já existe (cinza) + o que a compra soma (cor do veredito). */
function Medidor({ rotulo, antes, depois, corDepois, marca, textoMarca, legenda }: {
  rotulo: ReactNode; antes: number; depois: number; corDepois: string; marca?: number; textoMarca?: string; legenda?: string[];
}) {
  const lim = (x: number) => Math.max(0, Math.min(1, x));
  return (
    <div className="mt-5">
      <p className="text-sm leading-relaxed text-foreground">{rotulo}</p>
      <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${pct(depois)}`}>
        <div className={`absolute inset-y-0 left-0 rounded-full ${corDepois}`} style={{ width: `${lim(depois) * 100}%` }} />
        {antes > 0 && <div className="absolute inset-y-0 left-0 rounded-full bg-zinc-400 dark:bg-zinc-500" style={{ width: `${lim(antes) * 100}%` }} />}
        {marca != null && marca > 0 && marca < 1 && <div className="absolute inset-y-[-2px] w-0.5 bg-foreground" style={{ left: `${marca * 100}%` }} />}
      </div>
      {(textoMarca || legenda) && (
        <div className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground">
          <span>{legenda?.[0]}</span>
          <span>{textoMarca || legenda?.[1]}</span>
        </div>
      )}
    </div>
  );
}

function Tempo({ a }: { a: AnaliseVA }) {
  if (a.mesesDeSobra == null) return null;
  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6 sm:p-8" aria-labelledby="tempo">
      <div className="flex items-start gap-3">
        <Hourglass size={20} className="mt-1 shrink-0" style={{ color: ORACULO }} />
        <div>
          <h3 id="tempo" className="text-lg font-semibold leading-snug text-foreground">
            Essa compra vale {duracaoEmMeses(a.mesesDeSobra)} de tudo o que sobra pra você.
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">É o tempo que você levaria juntando o total pago, contando juros.</p>
        </div>
      </div>
      {a.metas.length > 0 && (
        <ul className="mt-5 space-y-2">
          {a.metas.slice(0, 5).map((m) => (
            <li key={(m.id || '') + m.titulo} className="flex items-center gap-3 rounded-2xl bg-muted/50 px-4 py-3 text-sm">
              <span aria-hidden className="text-lg">{m.icone || '🎯'}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground">{m.titulo}</span>
                {m.antes
                  ? <span className="text-muted-foreground"><s>{mesCurto(m.antes)}</s> → {mesCurto(m.depois)}</span>
                  : <span className="text-muted-foreground">sem data definida</span>}
              </span>
              <span className="shrink-0 rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                +{m.meses} {m.meses === 1 ? 'mês' : 'meses'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Caminho({ a, f, titulo, emoji, phone }: { a: AnaliseVA; f: (c: number | null | undefined) => string; titulo: string; emoji: string; phone: string | null | undefined }) {
  const g = a.guardar!;
  const [estado, setEstado] = useState<'livre' | 'criando' | 'criada' | 'erro'>('livre');
  const criar = async () => {
    if (!phone) { setEstado('erro'); return; }
    setEstado('criando');
    try {
      await api.metas.criar({
        phone,
        titulo: titulo.slice(0, 60),
        descricao: `Planejada no Vale a pena?: ${f(g.porMes)} por mês, compra à vista em ${mesLongo(g.quando)}.`
          + (g.jaTem > 0 ? ` Começa com ${f(g.jaTem)} que já estavam nas contas, além da reserva.` : ''),
        valor_objetivo: a.compra.preco / 100,
        // O que já está guardado acima da reserva entra como já guardado: assim
        // o "guardar por mês" da aba Metas bate com o daqui.
        valor_atual: g.jaTem / 100,
        data_alvo: ultimoDiaDoMes(g.quando),
        cor: ORACULO,
        icone: emoji,
      });
      setEstado('criada');
    } catch { setEstado('erro'); }
  };

  return (
    <section className="rounded-3xl border p-6" aria-labelledby="caminho"
      style={{ borderColor: `color-mix(in srgb, ${ORACULO} 35%, transparent)`, background: `color-mix(in srgb, ${ORACULO} 7%, transparent)` }}>
      <PiggyBank size={22} style={{ color: ORACULO }} />
      <h3 id="caminho" className="mt-3 text-lg font-semibold text-foreground">Dá pra fazer caber</h3>
      {g.longe ? (
        <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
          Guardando o que cabe ({f(g.porMes)} por mês), levaria {Math.round(g.meses / 12)} anos. Vale procurar uma opção mais em conta.
        </p>
      ) : (
        <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
          {g.jaTem > 0
            ? <>Com os <strong className="tabular-nums">{f(g.jaTem)}</strong> que você já tem além da reserva, guardando </>
            : <>Guardando </>}
          <strong className="tabular-nums">{f(g.porMes)}</strong> por mês, em <strong>{mesLongo(g.quando)}</strong> você compra à vista, sem juros e sem parcela.
        </p>
      )}
      {!g.longe && (
        estado === 'criada' ? (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-foreground">
            <CircleCheck size={16} className="text-emerald-500" /> Meta criada. <Link href="/metas" className="underline underline-offset-2">Ver a meta</Link>
          </p>
        ) : (
          <>
            <button type="button" onClick={criar} disabled={estado === 'criando'}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
              style={{ background: ORACULO }}>
              {estado === 'criando' && <Loader2 size={15} className="animate-spin" />} Criar a meta
            </button>
            {estado === 'erro' && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">Não consegui criar a meta agora. Tente de novo.</p>}
          </>
        )
      )}
    </section>
  );
}

/** O dinheiro já está nas contas: o caminho é pagar à vista, sem juros e sem ocupar o limite. */
function VistaHoje({ v, f }: { v: NonNullable<AnaliseVA['vistaHoje']>; f: (c: number | null | undefined) => string }) {
  return (
    <section className="rounded-3xl border p-6" aria-labelledby="vista-hoje"
      style={{ borderColor: `color-mix(in srgb, ${ORACULO} 35%, transparent)`, background: `color-mix(in srgb, ${ORACULO} 7%, transparent)` }}>
      <Banknote size={22} style={{ color: ORACULO }} />
      <h3 id="vista-hoje" className="mt-3 text-lg font-semibold text-foreground">Você já tem o dinheiro</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
        Pagando à vista, no Pix ou no débito,{v.economia > 0 ? <> você não paga os <strong className="tabular-nums">{f(v.economia)}</strong> de juros e</> : ''} a compra não ocupa o limite do cartão.
        {' '}Ainda sobram <strong className="tabular-nums">{f(v.sobraAcimaDaReserva)}</strong> além da sua reserva de 1 mês.
      </p>
    </section>
  );
}

/**
 * Onde cortar pra parcela caber. Só aparece quando cortar resolve (até 30% de
 * até 4 categorias que dá pra reduzir) — a regra é do backend, com eval.
 */
function OndeCortar({ c, parcela, f }: { c: NonNullable<AnaliseVA['cortes']>; parcela: string; f: (c: number | null | undefined) => string }) {
  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6" aria-labelledby="onde-cortar">
      <Scissors size={22} style={{ color: ORACULO }} />
      <h3 id="onde-cortar" className="mt-3 text-lg font-semibold text-foreground">Onde cortar</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
        Gastando <strong className="tabular-nums">{f(c.total)}</strong> a menos por mês nisto, a parcela de {parcela} cabe com folga na sua sobra:
      </p>
      <ul className="mt-4 divide-y divide-border/60 text-sm">
        {c.cortes.map((x) => (
          <li key={x.nome} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="font-medium text-foreground">{x.nome}</span>
              <span className="block text-xs text-muted-foreground tabular-nums">hoje, {f(x.media)} por mês</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-foreground">−{f(x.corte)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Média dos últimos 3 meses. Nunca mais que 30% do que você gasta em cada uma.</p>
    </section>
  );
}

/** "Decidir amanhã": compromisso de amanhã às 10h, com aviso no WhatsApp. */
function DecidirAmanha({ item, a }: { item: string; a: AnaliseVA }) {
  const [estado, setEstado] = useState<'livre' | 'marcando' | 'marcado'>('livre');
  const [erro, setErro] = useState<string | null>(null);
  const c = a.compra;
  if (!a.veredito) return null;
  const veredito = a.veredito;
  const marcar = async () => {
    setEstado('marcando'); setErro(null);
    try {
      await api.valeAPena.lembrar({
        item: item.slice(0, 60), preco: c.preco / 100, parcelas: c.parcelas, parcela: c.parcela / 100, veredito,
      });
      setEstado('marcado');
    } catch (e: unknown) {
      setErro(e instanceof Error && e.message ? e.message : 'Não consegui marcar o lembrete agora.');
      setEstado('livre');
    }
  };
  return (
    <section className="rounded-3xl border border-border/70 bg-card p-5 text-sm leading-relaxed">
      {estado === 'marcado' ? (
        <p className="flex gap-2 text-foreground">
          <CircleCheck size={18} className="mt-0.5 shrink-0 text-emerald-500" />
          <span>Combinado: amanhã às 10h te chamo no WhatsApp. Ficou na sua <Link href="/grow/agenda" className="underline underline-offset-2">Agenda</Link>.</span>
        </p>
      ) : (
        <>
          <p className="flex gap-2 text-foreground">
            <BellRing size={18} className="mt-0.5 shrink-0" style={{ color: ORACULO }} />
            <span>Ainda na dúvida? Durma com a ideia e decida amanhã, com a cabeça fria.</span>
          </p>
          <button type="button" onClick={marcar} disabled={estado === 'marcando'}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-border px-5 text-sm font-semibold text-foreground transition hover:bg-muted active:scale-[0.98] disabled:opacity-60">
            {estado === 'marcando' && <Loader2 size={15} className="animate-spin" />} Me lembra amanhã no WhatsApp
          </button>
          {erro && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400" role="alert">{erro}</p>}
        </>
      )}
    </section>
  );
}

function Conselho({ motivo, veredito, preco }: { motivo: MotivoVA | null; veredito: Veredito; preco: string }) {
  let texto: string | null = null;
  if (motivo === 'impulso') {
    texto = veredito === 'pode'
      ? `Cabe, mas foi impulso. Dê 48 horas: se a vontade passar, ficam ${preco} com você.`
      : 'Foi impulso? Espere 48 horas antes de decidir. Se ainda quiser, simule de novo.';
  } else if (motivo === 'preciso' && veredito !== 'pode') {
    texto = 'Se é necessidade, procure uma opção dentro do valor que cabe, ou junte por alguns meses e compre à vista.';
  }
  if (!texto) return null;
  return (
    <section className="flex gap-3 rounded-3xl border border-border/70 bg-card p-5 text-sm leading-relaxed text-foreground">
      <Sparkles size={18} className="mt-0.5 shrink-0" style={{ color: ORACULO }} />
      <p>{texto}</p>
    </section>
  );
}

function ComoCheguei({ a, r, f }: { a: AnaliseVA; r: ResultadoVA; f: (c: number | null | undefined) => string }) {
  const n = a.numeros;
  const g = a.regras || {};
  const vista = a.compra.forma === 'vista';
  const regras: [string, boolean | undefined][] = vista
    ? [
        ['Você tem o dinheiro nas contas', g.temODinheiro],
        ['Sobra ao menos 1 mês de gastos depois', g.reserva],
        ['Seu mês fecha positivo', g.mesFechaPositivo],
        ['Faturas em dia', g.faturasEmDia],
      ]
    : [
        ['A parcela cabe em até 30% do que sobra', g.ocupacao],
        ['Todo mês do parcelamento fecha positivo', g.todoMesPositivo],
        ['Você tem ao menos 1 mês de gastos guardado', g.reserva],
        ...(a.noCartao ? [['Cabe no limite do cartão', g.cartao] as [string, boolean | undefined]] : []),
        ['Faturas em dia', g.faturasEmDia],
      ];
  return (
    <details className="group rounded-3xl border border-border/70 bg-card p-5 text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-foreground [&::-webkit-details-marker]:hidden">
        Como cheguei nisso
        <ChevronDown size={16} className="text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <ul className="mt-4 space-y-2">
        {regras.filter(([, v]) => v !== undefined).map(([t, v]) => (
          <li key={t} className="flex items-center gap-2">
            {v ? <CircleCheck size={16} className="shrink-0 text-emerald-500" /> : <CircleX size={16} className="shrink-0 text-rose-500" />}
            <span className="text-foreground">{t}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2 border-t border-border/60 pt-4 text-muted-foreground">
        <div><dt className="inline font-medium text-foreground">Entra por mês: </dt><dd className="inline tabular-nums">{f(n.renda)} ({textoFonteRenda(r.fontes.renda, r.fontes.rendaVariacao)})</dd></div>
        <div><dt className="inline font-medium text-foreground">Sai por mês: </dt><dd className="inline tabular-nums">{f(n.saida)} ({textoFonteSaida(r.fontes.saida)})</dd></div>
        <div><dt className="inline font-medium text-foreground">Nas contas hoje: </dt><dd className="inline tabular-nums">{f(n.caixa)}</dd></div>
      </dl>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Algo errado? O Oráculo usa o que está na Sora. Corrija a renda e as contas fixas em{' '}
        <Link href="/previstos" className="underline underline-offset-2">Previstos</Link> e os gastos em{' '}
        <Link href="/transacoes" className="underline underline-offset-2">Transações</Link>.
      </p>
    </details>
  );
}

function SemVeredito({ a, f, onRecomecar, onInformarRenda }: { a: AnaliseVA; f: (c: number | null | undefined) => string; onRecomecar: () => void; onInformarRenda: () => void }) {
  const n = a.numeros;
  return (
    <section className="mx-auto max-w-xl rounded-3xl border border-border/70 bg-card p-6 text-center sm:p-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={RETRATO} alt="Oráculo" width={72} height={72} className="mx-auto h-[72px] w-[72px] rounded-3xl object-cover" />
      <h2 className="mt-5 text-2xl font-bold text-foreground">Ainda não consigo cravar.</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {a.faltando.includes('renda')
          ? 'Para dizer se cabe, preciso saber quanto entra por mês.'
          : a.faltando.includes('despesas')
            ? 'Ainda não conheço seus gastos do mês. Lance as transações ou cadastre as contas fixas em Previstos.'
            : 'Falta informação na sua conta para uma resposta segura.'}
      </p>
      {n.caixa > 0 && <p className="mt-3 text-sm text-foreground">Nas contas hoje: <strong className="tabular-nums">{f(n.caixa)}</strong></p>}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        {a.faltando.includes('renda') && (
          <button type="button" onClick={onInformarRenda} className="min-h-12 rounded-full bg-foreground px-6 text-sm font-semibold text-background">Informar a renda</button>
        )}
        {a.faltando.includes('despesas') && (
          <Link href="/previstos" className="inline-flex min-h-12 items-center justify-center rounded-full bg-foreground px-6 text-sm font-semibold text-background">Abrir Previstos</Link>
        )}
        <button type="button" onClick={onRecomecar} className="min-h-12 rounded-full px-6 text-sm font-medium text-muted-foreground hover:bg-muted">Simular outra compra</button>
      </div>
    </section>
  );
}

function Esqueleto() {
  return (
    <div className="mx-auto max-w-7xl space-y-6" aria-busy>
      <div className="h-24 w-72 animate-pulse rounded-2xl bg-muted" />
      <div className="h-96 animate-pulse rounded-3xl bg-muted/70" />
    </div>
  );
}
