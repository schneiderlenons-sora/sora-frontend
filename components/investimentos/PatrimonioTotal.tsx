'use client';

// =============================================================================
// Patrimônio total: dinheiro em conta + caixinhas + reserva + investimentos,
// com a evolução (pedido de cliente, dez/2026). A soma vem do servidor
// (services/patrimonio.js); a leitura pra tela está em lib/patrimonio.ts.
//
// Este cartão também guarda o gráfico "só investimentos", que antes era um
// cartão próprio no fim da aba.
// =============================================================================

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, ChevronRight, CloudOff, PiggyBank, RefreshCw, Shield, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import { useDinheiro } from '@/lib/moeda-base';
import { fatias, serie, variacao, type Patrimonio, type Periodo, type Visao } from '@/lib/patrimonio';

const Grafico = dynamic(() => import('./GraficoPatrimonioTotal'), {
  ssr: false, loading: () => <div className="w-full h-full rounded-xl bg-muted/40 animate-pulse" role="status" aria-label="Carregando gráfico" />,
});

const PERIODOS: { v: Periodo; l: string; nome: string }[] = [
  { v: '30', l: '30d', nome: '30 dias' }, { v: '90', l: '90d', nome: '90 dias' }, { v: '365', l: '1a', nome: '1 ano' }, { v: 'all', l: 'Tudo', nome: 'Tudo' },
];
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

type Destino = 'caixinhas' | 'reserva' | 'carteira';

export default function PatrimonioTotal({ dados, falhou, tentando, onTentar, onAbrir }: {
  dados: Patrimonio | undefined; falhou: boolean; tentando: boolean; onTentar: () => void; onAbrir: (aba: Destino) => void;
}) {
  const fmt = useDinheiro({ entrada: 'finitoOuZero' });
  const [periodo, setPeriodo] = useState<Periodo>('30');
  const [escolhida, setEscolhida] = useState<Visao | null>(null);

  // Quem ainda não tem histórico do total abre no gráfico de investimentos, que
  // já tinha; quando o total juntar dois dias, ele passa a ser o padrão.
  const visao: Visao = escolhida
    || (serie(dados, 'total', 'all').length < 2 && serie(dados, 'investido', 'all').length > 1 && (dados?.hoje.investido || 0) > 0 ? 'investido' : 'total');
  const pontos = useMemo(() => serie(dados, visao, periodo), [dados, visao, periodo]);
  const mudou = useMemo(() => variacao(pontos), [pontos]);

  if (!dados) {
    if (!falhou) return <div className="card rounded-3xl h-[34rem] sm:h-[30rem] animate-pulse" role="status" aria-label="Carregando patrimônio" />;
    return (
      <div role="alert" className="card rounded-3xl p-5 flex flex-wrap items-center gap-3">
        <CloudOff size={18} aria-hidden className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
        <p className="flex-1 min-w-[12rem] text-sm text-foreground">Não consegui somar seu patrimônio agora.</p>
        <button type="button" onClick={onTentar} disabled={tentando} className="btn-outline min-h-11 px-4 text-sm gap-2">
          <RefreshCw size={14} aria-hidden className={tentando ? 'animate-spin' : ''} /> Tentar de novo
        </button>
      </div>
    );
  }

  const f = fatias(dados.hoje);
  const total = fmt(dados.hoje.total);
  const linhas: { k: string; label: string; valor: number; cor: string; icon: LucideIcon; abrir?: Destino; href?: string }[] = [
    { k: 'conta', label: 'Em conta', valor: f.conta, cor: '#3b82f6', icon: Wallet, href: '/contas-bancarias' },
    ...(f.caixinhas > 0 ? [{ k: 'caixinhas', label: 'Caixinhas', valor: f.caixinhas, cor: '#d97706', icon: PiggyBank, abrir: 'caixinhas' as const }] : []),
    { k: 'reserva', label: 'Reserva de emergência', valor: f.reserva, cor: '#10b981', icon: Shield, abrir: 'reserva' },
    { k: 'investimentos', label: f.reserva > 0 ? 'Outros investimentos' : 'Investimentos', valor: f.investimentos, cor: '#8b5cf6', icon: TrendingUp, abrir: 'carteira' },
  ];
  // Conta no negativo não ocupa espaço na barra, mas continua na lista e na soma.
  const positivo = linhas.reduce((s, l) => s + Math.max(0, l.valor), 0);
  const pct = (v: number) => (v > 0 && positivo > 0 ? `${Math.round((v / positivo) * 100)}%` : '');
  const subiu = (mudou?.valor || 0) >= 0;

  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-labelledby="patrimonio-total">
      <div className="grid lg:grid-cols-5 gap-6 lg:gap-8">
        {/* ── De que ele é feito ── */}
        <div className="lg:col-span-2 min-w-0">
          <h2 id="patrimonio-total" className="text-sm font-semibold text-muted-foreground">Patrimônio total</h2>
          {/* Numa linha só: valor longo diminui em vez de quebrar no meio dos centavos. */}
          <p className={`${total.length > 13 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl lg:text-3xl xl:text-4xl'} font-bold text-foreground tabular tracking-tight leading-tight mt-1 whitespace-nowrap`}>{total}</p>

          {positivo > 0 && (
            <div className="flex gap-0.5 h-2.5 mt-4 rounded-full overflow-hidden" aria-hidden>
              {linhas.filter((l) => l.valor > 0).map((l) => <span key={l.k} style={{ flexGrow: l.valor, flexBasis: 0, minWidth: 4, background: l.cor }} />)}
            </div>
          )}

          <ul className="mt-3 -mx-2">
            {linhas.map((l) => {
              const miolo = (
                <>
                  <l.icon size={16} aria-hidden style={{ color: l.cor }} className="flex-shrink-0" />
                  <span className="flex-1 min-w-0 text-sm text-foreground leading-snug">{l.label}</span>
                  <span className="text-right flex-shrink-0">
                    <span className="block text-sm font-semibold text-foreground tabular whitespace-nowrap">{fmt(l.valor)}</span>
                    {pct(l.valor) && <span className="block text-xs text-muted-foreground tabular">{pct(l.valor)}</span>}
                  </span>
                  <ChevronRight size={15} aria-hidden className="text-muted-foreground flex-shrink-0" />
                </>
              );
              const classe = 'w-full min-h-12 flex items-center gap-3 px-2 py-1.5 rounded-xl text-left hover:bg-muted/40 transition-colors';
              return (
                <li key={l.k}>
                  {l.href ? <Link href={l.href} className={classe}>{miolo}</Link>
                    : <button type="button" onClick={() => onAbrir(l.abrir!)} className={classe}>{miolo}</button>}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">Faturas e dívidas não são descontadas.</p>
        </div>

        {/* ── Como evoluiu ── */}
        <div className="lg:col-span-3 min-w-0 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Opcoes rotulo="O que mostrar no gráfico" valor={visao} onMudar={(v) => setEscolhida(v as Visao)}
              itens={[{ v: 'total', l: 'Total' }, { v: 'investido', l: 'Investimentos' }]} />
            <Opcoes rotulo="Período" valor={periodo} onMudar={(v) => setPeriodo(v as Periodo)} itens={PERIODOS} />
          </div>

          <p className="text-sm mt-3 min-h-5 tabular flex flex-wrap items-center gap-x-1.5" aria-live="polite">
            {mudou && (
              <>
                <span className={`inline-flex items-center gap-1 font-semibold ${subiu ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                  {subiu ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />}
                  {subiu ? '+' : '-'}{fmt(Math.abs(mudou.valor))}{mudou.pct !== null && ` (${mudou.pct >= 0 ? '+' : ''}${mudou.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)`}
                </span>
                <span className="text-muted-foreground">desde {diaCurto(mudou.desde)}{mudou.desde.slice(0, 4) !== dados.dia.slice(0, 4) ? `/${mudou.desde.slice(0, 4)}` : ''}</span>
              </>
            )}
          </p>

          <div className="h-56 sm:h-64 mt-2">
            {pontos.length > 1 ? <Grafico data={pontos} nome={visao === 'total' ? 'Patrimônio total' : 'Investimentos'} /> : (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-1.5 rounded-2xl bg-muted/20">
                <TrendingUp size={22} aria-hidden className="text-muted-foreground" />
                <p className="text-sm font-semibold text-foreground">A evolução começa hoje</p>
                <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">A Sora registra o valor uma vez por dia. Amanhã a linha já aparece aqui.</p>
              </div>
            )}
          </div>
          {pontos.length > 1 && pontos.some((p) => p.estimado) && (
            <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
              <span aria-hidden className="inline-block w-4 align-middle mr-1.5" style={{ borderTop: '2px dashed hsl(var(--primary))' }} />
              Tracejado: estimativa de antes de você cadastrar, a partir da data de compra e da rentabilidade média de cada investimento.
              {visao === 'total' && ' Contas e caixinhas ficam com o saldo do primeiro dia registrado.'}
            </p>
          )}
          {visao === 'investido' && dados.hoje.reserva > 0 && <p className="text-xs text-muted-foreground mt-2">Inclui a reserva de emergência.</p>}
        </div>
      </div>
    </section>
  );
}

function Opcoes({ rotulo, valor, itens, onMudar }: { rotulo: string; valor: string; itens: { v: string; l: string; nome?: string }[]; onMudar: (v: string) => void }) {
  return (
    <div role="group" aria-label={rotulo} className="inline-flex bg-muted/50 rounded-xl p-1 gap-0.5">
      {itens.map(({ v, l, nome }) => (
        <button key={v} type="button" onClick={() => onMudar(v)} aria-pressed={valor === v} aria-label={nome}
          className={`min-h-9 max-sm:min-h-11 min-w-11 px-3 rounded-lg text-xs font-semibold transition-colors ${valor === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{l}</button>
      ))}
    </div>
  );
}
