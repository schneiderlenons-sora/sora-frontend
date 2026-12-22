'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowDownRight, ArrowUpRight, CalendarClock, ChevronDown, GitCompareArrows, Layers, PieChart, Receipt, Store, Target, TrendingUp, Users } from 'lucide-react';
import BaleiaHumor, { type HumorBaleia } from '@/components/relatorios/BaleiaHumor';
import AvatarMembro from '@/components/ui/AvatarMembro';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import ValorAuto from '@/components/ui/ValorAuto';
import CategoriaDetalhe from '@/components/dashboard/CategoriaDetalhe';
import { Barra, CardBloco, Esqueleto, ROXO, Vazio, VERDE, VERMELHO } from '@/components/dashboard/painel/pecas';
import { Segmento } from '@/components/dashboard/painel/CardsBlocos';
import { citrico, getCategoriaTheme, nomeCategoria } from '@/lib/categorias';
import { useTemMarca } from '@/contexts/MarcasCustomContext';
import { reparticaoDoResumo } from '@/lib/gasto-por-carteira';
import { fmtDataBR } from '@/lib/data-br';
import {
  assinaturasDoMes, manchete, maioresGastos, mediaDosOutros, nomeDaLoja, porDia, porLoja, porque,
  type AnaliseMes, type ComprometidoMes, type ItemComprometido, type TxRel,
} from '@/lib/relatorio-mes';
import type { UsoDoLimite } from '@/lib/uso-limites';
import { BarraRepartida } from './pecas';
import Acumulado from './Acumulado';
import Calendario from './Calendario';
import UltimosMeses from './UltimosMeses';

// =============================================================================
// RELATÓRIOS · VISÃO DO MÊS. A ordem é a das perguntas que a pessoa faz:
//   quanto sobrou → o que mudou → como vai fechar → para onde foi → quando →
//   o que pesou → como vêm os meses → limites e quem gastou.
//
// ⚠️ O mês em curso é sempre comparado com o MESMO TRECHO do mês passado, e a
//    tela diz isso. Comparar 19 dias com 30 fazia todo mês parecer econômico.
// ⚠️ Previsão é estimativa e vem com a conta aberta embaixo.
// =============================================================================

const CategoryDonut = dynamic(() => import('@/components/relatorios/CategoryDonut'), {
  ssr: false, loading: () => <div className="w-full h-full rounded-full bg-muted/40 motion-safe:animate-pulse" role="status" aria-label="Carregando gráfico" />,
});
const TOPO = 7;
const AZUL = '#2563eb';
const AMBAR = '#d97706';
const PETROLEO = '#0d9488';

export type VisaoProps = {
  phone: string; mes: string; mesNome: string; mesAntNome: string; hoje: string;
  resumo: any; txs: TxRel[]; categorias: any[]; analise: AnaliseMes | undefined; erroAnalise: boolean;
  /** Mostra o "Já comprometido no mês que vem" (só no mês em curso e sem filtro de membro). */
  verComprometido?: boolean; comprometido?: ComprometidoMes; erroComprometido?: boolean;
  limites: UsoDoLimite[]; criadoPor?: string; humor: HumorBaleia;
  fmt: (v: number) => string; curto: (v: number) => string; onAbrirMes: (mes: string) => void;
};

export default function VisaoDoMes(p: VisaoProps) {
  const { mes, resumo, txs, fmt } = p;
  const dias = useMemo(() => porDia(txs, mes), [txs, mes]);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 lg:gap-5">
      <div className="lg:col-span-12 min-w-0"><Abertura {...p} /></div>
      <div className="lg:col-span-6 min-w-0"><OQueMudou {...p} /></div>
      <div className="lg:col-span-6 min-w-0"><ComoFecha {...p} /></div>
      {p.verComprometido && <div className="lg:col-span-12 min-w-0"><Comprometido {...p} /></div>}
      <div className="lg:col-span-12 min-w-0"><ParaOndeFoi {...p} /></div>
      <div className="lg:col-span-7 min-w-0"><Calendario key={mes} dias={dias} mes={mes} hoje={p.hoje} fmt={fmt} curto={p.curto} /></div>
      <div className="lg:col-span-5 min-w-0"><MaioresELojas {...p} /></div>
      <div className="lg:col-span-7 min-w-0">
        <UltimosMeses phone={p.phone} mes={mes} seis={p.analise?.meses} criadoPor={p.criadoPor} fmt={fmt} onAbrir={p.onAbrirMes} />
      </div>
      <div className="lg:col-span-5 min-w-0"><DoQueEFeito {...p} /></div>
      {p.limites.length > 0 && <div className="lg:col-span-12 min-w-0"><Limites {...p} /></div>}
      {!p.criadoPor && (resumo?.por_membro || []).length >= 2 && <div className="lg:col-span-12 min-w-0"><PorMembro {...p} /></div>}
    </div>
  );
}

// ── 1. Quanto sobrou ────────────────────────────────────────────────────────
function Abertura({ resumo, analise, erroAnalise, mesNome, mesAntNome, mes, hoje, humor, fmt }: VisaoProps) {
  const rec = resumo?.receitas || 0;
  const gas = resumo?.gastos || 0;
  const m = manchete({ receitas: rec, gastos: gas, emCurso: mes === hoje.slice(0, 7), mesNome });
  const frase = analise ? porque(analise, mesAntNome, fmt, nomeCategoria) : erroAnalise ? [] : null;
  const rep = reparticaoDoResumo(resumo);
  const partes = [
    ...(rep
      ? [{ nome: 'Despesas sem cartão', valor: rep.gastos_conta, cor: VERMELHO }, { nome: 'Gasto no cartão', valor: rep.gastos_cartao, cor: ROXO }]
      : [{ nome: 'Gastos', valor: gas, cor: VERMELHO }]),
    { nome: 'Sobra', valor: Math.max(0, rec - gas), cor: VERDE },
  ];
  return (
    <section className="@container card rounded-3xl p-5 sm:p-8 overflow-hidden" aria-label="Resumo do mês">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-medium text-muted-foreground">{m.rotulo}</h2>
          {m.valor !== null && (
            <ValorAuto max="3.25rem" min="1.75rem" className="font-bold tracking-[-0.035em] leading-[1.05] mt-1"
              style={{ color: m.bom ? 'hsl(var(--fg))' : VERMELHO }}>{fmt(m.valor)}</ValorAuto>
          )}
          {frase === null ? (
            <div className="mt-4 space-y-2" aria-hidden>
              <div className="h-4 w-full max-w-[460px] rounded bg-muted motion-safe:animate-pulse" />
              <div className="h-4 w-2/3 max-w-[300px] rounded bg-muted motion-safe:animate-pulse" />
            </div>
          ) : frase.length > 0 && (
            <p className="hidden sm:block text-base text-muted-foreground leading-relaxed mt-3 max-w-[58ch]"><Frase partes={frase} /></p>
          )}
        </div>
        <div className="flex-shrink-0 -mt-2 -mr-1 sm:mr-0"><BaleiaHumor estado={humor} tamanho="w-[84px] h-[84px] sm:w-[116px] sm:h-[116px]" /></div>
      </div>
      {/* No celular a frase usa a largura toda, abaixo da baleia. */}
      {!!frase?.length && <p className="sm:hidden text-[15px] text-muted-foreground leading-relaxed mt-3"><Frase partes={frase} /></p>}
      {(rec > 0 || gas > 0) && (
        <div className="mt-6 sm:mt-7">
          <p className="text-sm text-muted-foreground mb-2.5">
            {rec > 0 ? <>De <span className="font-semibold text-foreground tabular">{fmt(rec)}</span> que entraram</> : 'Nenhuma receita lançada neste mês'}
          </p>
          <BarraRepartida partes={partes} fmt={fmt} altura={14} />
        </div>
      )}
    </section>
  );
}
const Frase = ({ partes }: { partes: { t: string; forte?: boolean }[] }) => (
  <>{partes.map((x, i) => (x.forte ? <strong key={i} className="font-semibold text-foreground">{x.t}</strong> : <span key={i}>{x.t}</span>))}</>
);

// ── 2. O que mudou ──────────────────────────────────────────────────────────
function OQueMudou({ analise, erroAnalise, categorias, mesAntNome, fmt }: VisaoProps) {
  const lista = (analise?.categorias || []).filter((c) => Math.abs(c.diferenca) >= 1).slice(0, 5);
  const maior = Math.max(1, ...lista.map((c) => Math.abs(c.diferenca)));
  const ate = analise?.comparacao.ate_dia;
  const semAnterior = !!analise && !analise.comparacao.gastos_ant;
  return (
    <CardBloco titulo="O que mudou" icon={GitCompareArrows}>
      {!analise ? (erroAnalise ? <Vazio texto="Não consegui comparar os meses agora. Atualize para tentar de novo." /> : <Esqueleto linhas={5} />)
        : semAnterior || !lista.length ? <Vazio texto={semAnterior ? `Sem gastos em ${mesAntNome} para comparar.` : 'Nada mudou de um mês para o outro.'} /> : (
          <>
            <p className="text-sm text-muted-foreground -mt-1 mb-4">
              {ate ? `Até o dia ${ate}, contra o mesmo período de ${mesAntNome}` : `Contra ${mesAntNome}`}
            </p>
            <ul className="space-y-4">
              {lista.map((c) => {
                const subiu = c.diferenca > 0;
                const tema = getCategoriaTheme(c.categoria, categorias);
                return (
                  <li key={c.categoria} className="flex items-center gap-3">
                    <CategoriaIcon nome={nomeCategoria(c.categoria)} icone={tema.emoji} color={tema.color} size={36} rounded="rounded-[10px]"
                      bg={`color-mix(in srgb, ${tema.color} 13%, transparent)`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-medium text-foreground truncate">{nomeCategoria(c.categoria)}</span>
                        <span className={`inline-flex items-center gap-0.5 text-sm font-semibold tabular whitespace-nowrap ${subiu ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>
                          {subiu ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />}
                          <span className="sr-only">{subiu ? 'a mais' : 'a menos'}</span>{fmt(Math.abs(c.diferenca))}
                        </span>
                      </div>
                      {/* O meio é "igual": menos gasto cresce pra esquerda, mais gasto pra direita. */}
                      <div className="relative h-1.5 mt-1.5 rounded-full bg-muted overflow-hidden" aria-hidden>
                        <span className="absolute inset-y-0 rounded-full transition-[width] duration-700"
                          style={{ [subiu ? 'left' : 'right']: '50%', width: `${(Math.abs(c.diferenca) / maior) * 50}%`, background: subiu ? VERMELHO : VERDE }} />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 tabular truncate">De {fmt(c.anterior)} para {fmt(c.atual)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
    </CardBloco>
  );
}

// ── 3. Como o mês fecha ─────────────────────────────────────────────────────
function ComoFecha({ analise, erroAnalise, resumo, mesNome, mesAntNome, criadoPor, fmt }: VisaoProps) {
  const corpo = () => {
    if (!analise) return erroAnalise ? <Vazio texto="Não consegui calcular a previsão agora." /> : <Esqueleto linhas={5} />;
    const { media, meses } = mediaDosOutros(analise);
    const p = analise.projecao;
    if (analise.em_curso && !p) {
      return <Vazio texto={criadoPor ? 'A previsão considera as contas do grupo todo. Escolha "Todos" para ver.' : 'Ainda é cedo para prever. Registre mais alguns gastos.'} />;
    }
    const valor = p ? p.total : resumo?.gastos || 0;
    const dif = media > 0 ? Math.round(((valor - media) / media) * 100) : null;
    const maior = Math.max(valor, media, 1);
    return (
      <>
        <p className="text-sm text-muted-foreground -mt-1">{p ? `Gastos previstos para ${mesNome}` : `Gastos de ${mesNome}`}</p>
        <ValorAuto max="2.25rem" min="1.5rem" className="font-bold tracking-[-0.03em] leading-tight mt-1">{fmt(valor)}</ValorAuto>
        {dif !== null && (
          <p className="text-sm text-muted-foreground mt-1.5">
            {Math.abs(dif) < 5 ? 'Na sua média' : (
              <><span className={`font-semibold ${dif > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>{Math.abs(dif)}% {dif > 0 ? 'acima' : 'abaixo'}</span> da sua média</>
            )}{' '}de {fmt(media)} ({meses} {meses === 1 ? 'mês' : 'meses'})
          </p>
        )}
        {analise.acumulado && <Acumulado mes={analise.mes} atual={analise.acumulado.atual} anterior={analise.acumulado.anterior}
          previsto={p?.total} mesNome={mesNome} mesAntNome={mesAntNome} fmt={fmt} />}
        <div className="mt-auto pt-5">
          {p ? (
            <>
              <BarraRepartida fmt={fmt} partes={[
                { nome: 'Já lançado', valor: p.lancado, cor: VERMELHO },
                { nome: 'Contas a vencer', valor: p.em_aberto, cor: AMBAR, dica: p.em_aberto_qtd ? `${p.em_aberto_qtd} em aberto` : undefined },
                { nome: 'Dia a dia', valor: p.dia_a_dia, cor: AZUL, dica: p.dias_faltam ? `${p.dias_faltam} ${p.dias_faltam === 1 ? 'dia' : 'dias'} de ${fmt(p.ritmo)}` : undefined },
              ]} />
              <p className="text-xs text-muted-foreground mt-4 leading-relaxed">
                É uma estimativa. O dia a dia usa {p.base === 'historico' ? `o seu ritmo ${p.meses_base === 1 ? 'do último mês' : `dos últimos ${p.meses_base} meses`}` : 'o ritmo deste mês'}, sem contar fixas e parcelas.
              </p>
            </>
          ) : (
            <div className="space-y-3.5">
              {[{ n: mesNome, v: valor, c: dif !== null && dif > 0 ? VERMELHO : VERDE }, { n: 'sua média', v: media, c: 'hsl(var(--fg-muted) / .4)' }].map((x) => (
                <div key={x.n}>
                  <div className="flex justify-between text-sm mb-1.5"><span className="first-letter:uppercase text-foreground">{x.n}</span><span className="font-semibold tabular">{fmt(x.v)}</span></div>
                  <Barra valor={(x.v / maior) * 100} cor={x.c} altura={8} />
                </div>
              ))}
            </div>
          )}
        </div>
      </>
    );
  };
  return <CardBloco titulo={analise && !analise.em_curso ? 'Comparado à sua média' : 'Como o mês deve fechar'} icon={TrendingUp}>{corpo()}</CardBloco>;
}

// ── 3b. O que já está comprometido no mês que vem ──────────────────────────
// Pedido do Breno (dez/2026): "o cartão deveria entrar como projeção para
// janeiro". ⚠️ NÃO mexe em total nenhum: este Relatório conta a compra no cartão
// no mês da COMPRA; aqui é o que SAI DA CONTA no mês seguinte (a fatura que vence
// nele, as fixas, as parcelas). Pôr a compra nos dois meses contaria duas vezes.
// Regra e avisos em sora-backend/src/services/comprometidoMes.js.
const ORIGENS = {
  fatura: { nome: 'Faturas', item: 'Fatura', cor: ROXO },
  fixa: { nome: 'Contas fixas', item: 'Conta fixa', cor: AMBAR },
  divida: { nome: 'Parcelas', item: 'Parcela', cor: PETROLEO },
  agendado: { nome: 'Agendados', item: 'Agendado', cor: AZUL },
} as const;
const MAX_COMPROMETIDOS = 6;
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function detalheDoItem(i: ItemComprometido): string {
  const base = ORIGENS[i.origem]?.item || 'Conta';
  if (i.origem === 'fatura' && i.aberta && i.fecha) return `Fatura aberta até ${ddmm(i.fecha)}`;
  // "parcela 23/48" já diz o que é: vira "Parcela 23/48", sem repetir a palavra.
  if (i.detalhe) return i.origem === 'divida' && /^parcela\b/i.test(i.detalhe)
    ? i.detalhe.replace(/^parcela/i, 'Parcela') : `${base}, ${i.detalhe}`;
  if (i.variavel) return `${base}, o valor varia`;
  return base;
}

function Comprometido({ comprometido: c, erroComprometido, fmt }: VisaoProps) {
  const [todos, setTodos] = useState(false);
  const nomeMes = c ? new Date(`${c.mes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' }) : '';
  const corpo = () => {
    if (!c) return erroComprometido ? <Vazio texto="Não consegui calcular agora. Atualize a página para tentar de novo." /> : <Esqueleto linhas={5} />;
    if (!c.itens.length) return <Vazio texto={`Nada com data marcada para ${nomeMes} ainda. Faturas, contas fixas e parcelas aparecem aqui.`} />;
    const chaves = Object.keys(ORIGENS) as (keyof typeof ORIGENS)[];
    const partes = chaves.filter((k) => c.por_origem[k] > 0).map((k) => ({ nome: ORIGENS[k].nome, valor: c.por_origem[k], cor: ORIGENS[k].cor }));
    const abertas = c.itens.filter((i) => i.aberta);
    const lista = todos ? c.itens : c.itens.slice(0, MAX_COMPROMETIDOS);
    const fora = c.sem_valor + c.sem_cambio;
    return (
      <div className="grid gap-6 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @3xl:gap-10">
        {/* @container próprio: a legenda se arruma pela largura DESTA coluna. */}
        <div className="@container min-w-0 flex flex-col">
          <p className="text-sm text-muted-foreground -mt-1">Sai da sua conta em {nomeMes}, com data marcada</p>
          <ValorAuto max="2.25rem" min="1.5rem" className="font-bold tracking-[-0.03em] leading-tight mt-1">{fmt(c.total)}</ValorAuto>
          {abertas.length > 0 && (
            <p className="text-sm text-muted-foreground mt-1.5">
              {abertas.length === 1
                ? `${abertas[0].descricao} ainda recebe compras${abertas[0].fecha ? ` até ${ddmm(abertas[0].fecha)}` : ''}, então pode crescer.`
                : `${abertas.length} faturas ainda recebem compras, então o valor pode crescer.`}
            </p>
          )}
          {partes.length > 0 && <div className="mt-5"><BarraRepartida partes={partes} fmt={fmt} /></div>}
          <p className="text-xs text-muted-foreground mt-4 leading-relaxed">
            Não muda os gastos deste relatório: a compra no cartão continua contando no mês em que foi feita.
            {fora > 0 && ` ${fora} ${fora === 1 ? 'conta ficou' : 'contas ficaram'} fora do total por ainda não ter valor.`}
          </p>
        </div>
        <div className="min-w-0">
          <ul className="divide-y divide-border/50">
            {lista.map((i, n) => (
              <li key={`${i.data}-${i.descricao}-${n}`} className="flex items-center gap-3 py-2.5 first:pt-0">
                <span className="w-11 flex-shrink-0 rounded-lg bg-muted/60 py-1 text-center" aria-hidden>
                  <span className="block text-[15px] font-semibold tabular leading-none text-foreground">{i.data.slice(8, 10)}</span>
                  <span className="block text-[10px] text-muted-foreground mt-0.5">{new Date(`${i.data}T12:00:00`).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: ORIGENS[i.origem]?.cor }} aria-hidden />
                    <span className="text-sm text-foreground truncate">{i.descricao}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground truncate mt-0.5">
                    <span className="sr-only">Vence em {ddmm(i.data)}. </span>{detalheDoItem(i)}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular whitespace-nowrap">
                  {i.valor === null ? <span className="font-normal text-muted-foreground">sem valor</span> : fmt(i.valor)}
                </span>
              </li>
            ))}
          </ul>
          {c.itens.length > MAX_COMPROMETIDOS && (
            <button type="button" onClick={() => setTodos((v) => !v)} aria-expanded={todos}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline py-2">
              {todos ? 'Mostrar menos' : `Ver todas as ${c.itens.length}`}
              <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${todos ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </div>
    );
  };
  return (
    <CardBloco titulo={c ? `Já comprometido em ${nomeMes}` : 'Já comprometido no mês que vem'} icon={CalendarClock} cor={ROXO}>
      {corpo()}
    </CardBloco>
  );
}

// ── 4. Para onde foi ────────────────────────────────────────────────────────
function ParaOndeFoi({ phone, mes, resumo, categorias, criadoPor, mesNome, fmt }: VisaoProps) {
  const [lado, setLado] = useState<'gastos' | 'receitas'>('gastos');
  const [aberta, setAberta] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const gastos = lado === 'gastos';
  const total = (gastos ? resumo?.gastos : resumo?.receitas) || 0;
  const linhas = useMemo(() => {
    const base: { categoria: string; total: number }[] = (gastos ? resumo?.por_categoria : resumo?.por_categoria_receitas) || [];
    return [...base].sort((a, b) => b.total - a.total).map((c) => {
      const tema = getCategoriaTheme(c.categoria || '', categorias);
      return { categoria: c.categoria, nome: nomeCategoria(c.categoria || ''), total: c.total || 0, cor: citrico(tema.color), emoji: tema.emoji };
    });
  }, [resumo, categorias, gastos]);
  // ⚠️ O resto vira UMA fatia ("Demais categorias", nunca "Outras": existe uma
  // categoria "Outros"): a rosca soma o que desenha, e sem ele o total do centro
  // seria menor que o do topo da tela.
  const fatias = useMemo(() => {
    const f = linhas.slice(0, TOPO).map((l) => ({ name: l.nome, value: l.total, color: l.cor, emoji: l.emoji }));
    const resto = linhas.slice(TOPO).reduce((s, l) => s + l.total, 0);
    if (resto > 0.5) f.push({ name: 'Demais categorias', value: resto, color: '#94a3b8', emoji: '•' });
    return f;
  }, [linhas]);
  const visiveis = todas ? linhas : linhas.slice(0, TOPO);
  const trocar = (v: 'gastos' | 'receitas') => { setLado(v); setAberta(null); setTodas(false); };

  return (
    <CardBloco titulo={gastos ? 'Para onde foi' : 'De onde veio'} icon={PieChart}
      extra={<Segmento rotulo="Ver" valor={lado} onMudar={trocar} opcoes={[{ v: 'gastos', l: 'Gastos' }, { v: 'receitas', l: 'Receitas' }]} />}>
      {!linhas.length ? <Vazio texto={`${gastos ? 'Nenhum gasto' : 'Nenhuma receita'} em ${mesNome}.`} /> : (
        <div className="flex flex-col @3xl:flex-row @3xl:items-start gap-6 @3xl:gap-12">
          <div className="w-full max-w-[280px] mx-auto @3xl:mx-0 @3xl:w-[280px] flex-shrink-0 aspect-square">
            <CategoryDonut key={lado} data={fatias} showList={false} espacado valorGrande
              legendaCentro={gastos ? 'em gastos' : 'em receitas'} height="100%" innerRadius="74%" outerRadius="96%" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="space-y-3">
              {visiveis.map((c) => {
                const parte = total > 0 ? (c.total / total) * 100 : 0;
                const linha = (
                  <div className="flex items-center gap-3">
                    <CategoriaIcon nome={c.nome} icone={c.emoji} color={c.cor} size={34} rounded="rounded-[10px]"
                      bg={`color-mix(in srgb, ${c.cor} 13%, transparent)`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-3 mb-1.5">
                        <span className="text-sm font-medium text-foreground truncate">{c.nome}</span>
                        <span className="flex items-baseline gap-2 flex-shrink-0">
                          <span className="text-xs text-muted-foreground tabular">{parte < 1 ? '<1' : Math.round(parte)}%</span>
                          <span className="text-sm font-semibold text-foreground tabular">{fmt(c.total)}</span>
                        </span>
                      </div>
                      <Barra valor={parte} cor={c.cor} />
                    </div>
                    {gastos && <ChevronDown size={15} aria-hidden className={`text-muted-foreground/60 flex-shrink-0 transition-transform duration-200 ${aberta === c.categoria ? 'rotate-180' : ''}`} />}
                  </div>
                );
                return gastos ? (
                  <CategoriaDetalhe key={c.categoria} phone={phone} mes={mes} categoria={c.categoria} nome={c.nome} total={c.total} fmt={fmt}
                    criadoPor={criadoPor} aberta={aberta === c.categoria} onToggle={() => setAberta((a) => (a === c.categoria ? null : c.categoria))}>
                    {linha}
                  </CategoriaDetalhe>
                ) : <div key={c.categoria} className="py-1">{linha}</div>;
              })}
            </div>
            {linhas.length > TOPO && (
              <button type="button" onClick={() => setTodas((v) => !v)} aria-expanded={todas}
                className="mt-3 min-h-[44px] text-sm font-semibold text-primary hover:underline">
                {todas ? 'Mostrar menos' : `Ver as ${linhas.length} categorias`}
              </button>
            )}
          </div>
        </div>
      )}
    </CardBloco>
  );
}

// ── 5. Maiores gastos, lojas e assinaturas ──────────────────────────────────
function MaioresELojas({ txs, categorias, fmt }: VisaoProps) {
  const [aba, setAba] = useState<'maiores' | 'lojas' | 'assinaturas'>('maiores');
  const temMarca = useTemMarca();
  const lista = useMemo(() => {
    if (aba === 'maiores') {
      return maioresGastos(txs, 7).map((t) => ({
        k: t.id, nome: nomeDaLoja(t.observacao) || nomeCategoria(t.categoria || ''), valor: t.valor, categoria: t.categoria || '',
        sub: [fmtDataBR(t.data, { day: '2-digit', month: 'short' }), t.carteira_nome].filter(Boolean).join(', '),
      }));
    }
    if (aba === 'lojas') {
      return porLoja(txs).slice(0, 7).map((l) => ({ k: l.nome, nome: l.nome, valor: l.total, categoria: l.categoria, sub: l.vezes === 1 ? '1 compra' : `${l.vezes} compras` }));
    }
    const pai = categorias.find((c) => nomeCategoria(c.nome).toLowerCase() === 'assinaturas');
    const nomes = new Set(['assinaturas', ...categorias.filter((c) => pai && c.parent_id === pai.id).map((c) => nomeCategoria(c.nome).toLowerCase())]);
    return assinaturasDoMes(txs, nomes, nomeCategoria).map((l) => ({
      k: l.nome, nome: l.nome, valor: l.total, categoria: l.categoria, sub: l.vezes === 1 ? 'Cobrada uma vez no mês' : `Cobrada ${l.vezes} vezes no mês`,
    }));
  }, [aba, txs, categorias]);
  const soma = lista.reduce((s, l) => s + l.valor, 0);
  return (
    <CardBloco titulo={aba === 'maiores' ? 'Maiores gastos' : aba === 'lojas' ? 'Onde você mais gasta' : 'Assinaturas'} icon={aba === 'maiores' ? Receipt : Store}>
      <div className="mb-5 [&>div]:w-full [&_button]:flex-1 [&_button]:px-1">
        <Segmento rotulo="Ver" valor={aba} onMudar={setAba} opcoes={[{ v: 'maiores', l: 'Maiores' }, { v: 'lojas', l: 'Lojas' }, { v: 'assinaturas', l: 'Assinaturas' }]} />
      </div>
      {!lista.length ? <Vazio texto={aba === 'assinaturas' ? 'Nenhuma assinatura cobrada neste mês. Entram aqui os gastos da categoria Assinaturas.' : 'Nenhum gasto neste mês ainda.'} /> : (
        <ul className="space-y-4">
          {lista.slice(0, 7).map((l) => {
            const tema = getCategoriaTheme(l.categoria, categorias);
            return (
              <li key={l.k} className="flex items-center gap-3">
                <CategoriaIcon nome={temMarca(l.nome) ? l.nome : nomeCategoria(l.categoria)} icone={tema.emoji} color={tema.color} size={36}
                  bg={`color-mix(in srgb, ${tema.color} 13%, transparent)`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{l.nome}</p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{l.sub}</p>
                </div>
                <span className="text-sm font-semibold tabular whitespace-nowrap">{fmt(l.valor)}</span>
              </li>
            );
          })}
        </ul>
      )}
      {aba === 'assinaturas' && lista.length > 0 && (
        <p className="text-sm text-muted-foreground mt-4 pt-4 border-t border-border">Em um ano, cerca de <span className="font-semibold text-foreground tabular">{fmt(soma * 12)}</span>.</p>
      )}
    </CardBloco>
  );
}

// ── 6. Do que é feito ───────────────────────────────────────────────────────
function DoQueEFeito({ analise, erroAnalise, resumo, fmt }: VisaoProps) {
  const rep = reparticaoDoResumo(resumo);
  const c = analise?.composicao;
  const total = c ? c.fixas + c.parcelas + c.dia_a_dia : 0;
  const preso = total > 0 && c ? Math.round(((c.fixas + c.parcelas) / total) * 100) : 0;
  return (
    <CardBloco titulo="Do que são feitos os gastos" icon={Layers}>
      {!analise && !erroAnalise ? <Esqueleto linhas={5} /> : (
        <div className="space-y-7">
          {c && (
            <div>
              <p className="text-sm text-muted-foreground mb-3">
                {total > 0 ? <><span className="font-semibold text-foreground">{preso}%</span> são contas fixas e parcelas</> : 'Nenhum gasto neste mês ainda'}
              </p>
              <BarraRepartida fmt={fmt} partes={[
                { nome: 'Contas fixas', valor: c.fixas, cor: AZUL }, { nome: 'Parcelas', valor: c.parcelas, cor: AMBAR }, { nome: 'Dia a dia', valor: c.dia_a_dia, cor: PETROLEO },
              ]} />
            </div>
          )}
          {rep && rep.por_carteira.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-3">
                <p className="text-sm text-muted-foreground">De onde saiu</p>
                <p className="flex gap-3.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><i className="w-2 h-2 rounded-full" style={{ background: VERMELHO }} />Conta</span>
                  <span className="inline-flex items-center gap-1.5"><i className="w-2 h-2 rounded-full" style={{ background: ROXO }} />Cartão</span>
                </p>
              </div>
              <ul className="space-y-3">
                {rep.por_carteira.slice(0, 5).map((w) => (
                  <li key={w.nome}>
                    <div className="flex items-baseline justify-between gap-3 mb-1.5">
                      <span className="text-sm text-foreground truncate">{w.nome}</span>
                      <span className="text-sm font-semibold tabular whitespace-nowrap">{fmt(w.total)}</span>
                    </div>
                    <Barra valor={resumo?.gastos > 0 ? (w.total / resumo.gastos) * 100 : 0} cor={w.cartao ? ROXO : VERMELHO} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </CardBloco>
  );
}

// ── 7. Limites e membros ────────────────────────────────────────────────────
function Limites({ limites, fmt }: VisaoProps) {
  const [todos, setTodos] = useState(false);
  const visiveis = todos ? limites : limites.slice(0, 6);
  return (
    <CardBloco titulo="Limites por categoria" icon={Target} href="/limites-de-gastos" acao="Ajustar">
      <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-5">
        {visiveis.map((l) => {
          const cor = l.pct > 100 ? VERMELHO : l.pct >= 80 ? AMBAR : VERDE;
          return (
            <li key={l.nome} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                <span className="text-sm font-medium text-foreground truncate">{l.nome}</span>
                <span className="text-sm tabular whitespace-nowrap text-muted-foreground"><span className="font-semibold text-foreground">{fmt(l.gasto)}</span> de {fmt(l.limite)}</span>
              </div>
              <Barra valor={l.pct} cor={cor} />
              <p className="text-xs mt-1.5 tabular" style={{ color: l.pct >= 80 ? cor : 'hsl(var(--fg-muted))' }}>
                {l.pct > 100 ? `Passou ${fmt(l.gasto - l.limite)}` : `${l.pct >= 80 ? 'Faltam só' : 'Restam'} ${fmt(l.limite - l.gasto)}`}
                {l.filhas > 0 && <span className="text-muted-foreground">, contando {l.filhas} subcategoria{l.filhas === 1 ? '' : 's'}</span>}
              </p>
            </li>
          );
        })}
      </ul>
      {limites.length > 6 && (
        <button type="button" onClick={() => setTodos((v) => !v)} aria-expanded={todos} className="mt-3 min-h-[44px] self-start text-sm font-semibold text-primary hover:underline">
          {todos ? 'Mostrar menos' : `Ver os ${limites.length} limites`}
        </button>
      )}
    </CardBloco>
  );
}

function PorMembro({ resumo, fmt }: VisaoProps) {
  const total = resumo?.gastos || 0;
  return (
    <CardBloco titulo="Por membro" icon={Users}>
      <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-5">
        {(resumo.por_membro as any[]).map((m, i) => {
          const gasto = m.gastos ?? m.total ?? 0;
          const receita = m.receitas ?? 0;
          const saldo = m.saldo ?? receita - gasto;
          return (
            <li key={m.user_id || i} className="flex items-center gap-3 min-w-0">
              <AvatarMembro name={m.name} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-3 mb-1.5">
                  <span className="text-sm font-medium text-foreground truncate">{m.name}</span>
                  <span className="text-sm font-semibold tabular whitespace-nowrap">{fmt(gasto)}</span>
                </div>
                <Barra valor={total > 0 ? (gasto / total) * 100 : 0} cor={VERMELHO} />
                <p className="text-xs text-muted-foreground mt-1.5 tabular truncate">Recebeu {fmt(receita)}, {saldo < 0 ? 'faltaram' : 'sobraram'} {fmt(Math.abs(saldo))}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </CardBloco>
  );
}
