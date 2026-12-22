'use client';

import { useMemo } from 'react';
import { CalendarClock, CalendarRange, CreditCard, PiggyBank, Receipt, TrendingDown, TrendingUp, Trophy, Wallet } from 'lucide-react';
import IconeMarca from '@/components/ui/IconeMarca';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import {
  acumuladoDe, BarraContas, fatiasDeContas, gastoPorContaDe, IconesContas, saldoPorContaDe, Sparkline,
} from '@/components/dashboard/stat-visuais';
import { getCategoriaTheme, nomeCategoria } from '@/lib/categorias';
import { linhaDasFaturas, somarProximasFaturas } from '@/lib/proximas-faturas';
import { usePainel } from './contexto';
import { useFaturas } from './useFaturas';
import { Barra, CardNumero, Linhas, pct, ROXO, Variacao, VERDE, VERMELHO } from './pecas';

// =============================================================================
// OS NÚMEROS DO MÊS. A linha padrão lê como uma conta (pedido do Breno):
//   Saldo em contas · Receitas · Despesas sem cartão · Gasto no cartão
//
// ⚠️ DESPESAS + CARTÃO = "Gastos do mês", sempre (services/gastoPorCarteira.js).
//    "Gasto no cartão" são as COMPRAS feitas no mês; a FATURA é outra conta (a
//    do ciclo) e só aparece com esse nome, no detalhe e no card Faturas.
// ⚠️ Sem a repartição (cache antigo), Despesas mostra o total COM o nome
//    "Gastos do mês". Nunca o total com nome de "sem cartão".
// =============================================================================

function useLinhasDeSaldo() {
  const { contas, fmt } = usePainel();
  return useMemo(() => {
    const cor = new Map(fatiasDeContas(contas).map((f) => [f.nome, f.cor]));
    return saldoPorContaDe(contas).map((c) => ({
      nome: c.nome,
      // ⚠️ Sem câmbio a linha DIZ isso: nem R$ 0,00, nem o valor nativo com "R$".
      valor: c.saldo === null ? 'câmbio indisponível' : fmt(c.saldo),
      cor: (c.saldo ?? 0) < 0 ? VERMELHO : undefined,
      ponto: cor.get(c.nome) || 'hsl(var(--fg-muted) / .35)',
    }));
  }, [contas, fmt]);
}

export function Saldo() {
  const { contas, saldoTotal, fmt } = usePainel();
  const fatias = useMemo(() => fatiasDeContas(contas), [contas]);
  const linhas = useLinhasDeSaldo();
  const n = contas.length;
  return (
    <CardNumero id="saldo" titulo="Saldo em contas" valor={fmt(saldoTotal)} icon={Wallet} cor={VERDE}
      linha={n === 0 ? 'Nenhuma conta ainda' : `${n} conta${n === 1 ? '' : 's'}`}
      pe={<>
        <span className="flex justify-start mb-2.5"><IconesContas contas={contas} size={26} /></span>
        <BarraContas fatias={fatias} />
      </>}
      detalhe aoLado={<Linhas itens={linhas} max={4} vazio="Sem contas cadastradas." />} />
  );
}
export function DetalheSaldo() {
  return <Painel titulo="Saldo por conta"><Linhas itens={useLinhasDeSaldo()} vazio="Sem contas cadastradas." /></Painel>;
}

export function Receitas() {
  const { resumo, resumoAnt, mesAntNome, fmt } = usePainel();
  const rec = resumo?.receitas || 0;
  const gasto = resumo?.gastos || 0;
  const usado = rec > 0 ? Math.round((gasto / rec) * 100) : null;
  return (
    <CardNumero id="receitas" titulo="Receitas" valor={fmt(rec)} icon={TrendingUp} cor={VERDE}
      linha={resumoAnt?.receitas
        ? <Variacao val={pct(rec, resumoAnt.receitas)} texto={`vs ${mesAntNome.slice(0, 3)}`} />
        : 'O que entrou no mês'}
      pe={usado !== null && (
        <>
          <span className="block text-[11px] text-muted-foreground mb-1.5 tabular">
            {usado > 100 ? 'Os gastos passaram das receitas' : `${usado}% já foi gasto`}
          </span>
          <Barra valor={usado} cor={usado > 100 ? VERMELHO : VERDE} />
        </>
      )} />
  );
}

const parteDoTotal = (v: number, total: number) => (total > 0 ? Math.round((v / total) * 100) : 0);

function useLinhasDeGasto(cartao: boolean) {
  const { reparticao, txsMes, fmt } = usePainel();
  return useMemo(() => {
    const lista = reparticao
      ? reparticao.por_carteira.filter((c) => c.cartao === cartao)
      : gastoPorContaDe(txsMes);
    return lista.map((c) => ({ nome: c.nome, valor: fmt(c.total) }));
  }, [reparticao, txsMes, fmt, cartao]);
}

export function Despesas() {
  const { resumo, resumoAnt, reparticao, reparticaoAnt, mesAntNome, fmt } = usePainel();
  const linhas = useLinhasDeGasto(false);
  const total = resumo?.gastos || 0;
  const valor = reparticao ? reparticao.gastos_conta : total;
  const antes = reparticao ? reparticaoAnt?.gastos_conta : resumoAnt?.gastos;
  const parte = parteDoTotal(valor, total);
  return (
    <CardNumero id="despesas" titulo={reparticao ? 'Despesas sem cartão' : 'Gastos do mês'}
      valor={fmt(valor)} corValor={VERMELHO} icon={TrendingDown} cor={VERMELHO}
      linha={antes ? <Variacao val={pct(valor, antes)} bomSeCair texto={`vs ${mesAntNome.slice(0, 3)}`} /> : 'O que saiu das contas'}
      pe={reparticao && (
        <>
          <span className="block text-[11px] text-muted-foreground mb-1.5 tabular">{parte}% dos gastos do mês</span>
          <Barra valor={parte} cor={VERMELHO} />
        </>
      )}
      detalhe aoLado={<Linhas itens={linhas} max={4} vazio="Nenhuma despesa neste mês." />} />
  );
}
export function DetalheDespesas() {
  const { reparticao } = usePainel();
  return (
    <Painel titulo={reparticao ? 'Despesas por conta' : 'Gastos por conta'}>
      <Linhas itens={useLinhasDeGasto(false)} vazio="Nenhuma despesa neste mês." />
    </Painel>
  );
}

export function Cartao() {
  const { resumo, reparticao, reparticaoAnt, mesAntNome, wallets, fmt } = usePainel();
  const linhas = useLinhasDeGasto(true);
  const total = resumo?.gastos || 0;
  const valor = reparticao?.gastos_cartao ?? 0;
  const parte = parteDoTotal(valor, total);
  const temCartao = wallets.some((w) => w.tipo === 'Crédito');
  return (
    <CardNumero id="cartao" titulo="Gasto no cartão" valor={reparticao ? fmt(valor) : '—'} corValor={ROXO}
      icon={CreditCard} cor={ROXO}
      linha={!temCartao ? 'Nenhum cartão'
        : reparticaoAnt?.gastos_cartao
          ? <Variacao val={pct(valor, reparticaoAnt.gastos_cartao)} bomSeCair texto={`vs ${mesAntNome.slice(0, 3)}`} />
          : 'Compras do mês'}
      pe={reparticao && temCartao && (
        <>
          <span className="block text-[11px] text-muted-foreground mb-1.5 tabular">{parte}% dos gastos do mês</span>
          <Barra valor={parte} cor={ROXO} />
        </>
      )}
      detalhe={temCartao}
      aoLado={temCartao && <Linhas itens={linhas} max={4} vazio="Nenhuma compra no cartão neste mês." />} />
  );
}
export function DetalheCartao() {
  const { mesNome } = usePainel();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Painel titulo={`Compras de ${mesNome}`}>
        <Linhas itens={useLinhasDeGasto(true)} vazio="Nenhuma compra no cartão neste mês." />
      </Painel>
      <Painel titulo="Fatura atual"><ListaFaturas comTotal /></Painel>
    </div>
  );
}

// ── Próximas faturas (pedido do Breno, dez/2026) ───────────────────────────
// A soma da MESMA fatura que o card Faturas mostra de cada cartão. Regra pura e
// avisos em lib/proximas-faturas.ts. Não é o "Gasto no cartão" (compras do mês).
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function ProximasFaturas() {
  const { phone, wallets, txsMes, fmt } = usePainel();
  const { cartoes, fmtCartao } = useFaturas({ phone, wallets, txsMes });
  const soma = useMemo(() => somarProximasFaturas(cartoes), [cartoes]);
  const linhas = useMemo(
    () => cartoes.filter((c) => (c.fatura ?? 0) > 0.009).map((c) => ({ nome: c.nome, valor: fmtCartao(c.fatura as number, c.moeda) })),
    [cartoes, fmtCartao],
  );
  const temCartao = cartoes.length > 0;
  const uso = soma.usoLimite;
  return (
    <CardNumero id="prox_faturas" titulo="Próximas faturas" valor={temCartao ? fmt(soma.total) : '—'} corValor={ROXO}
      icon={CalendarClock} cor={ROXO}
      linha={linhaDasFaturas(soma, temCartao, ddmm)}
      pe={uso !== null && soma.qtd > 0 && (
        <>
          <span className="block text-[11px] text-muted-foreground mb-1.5 tabular truncate">{uso}% do limite dos cartões</span>
          <Barra valor={uso} cor={uso >= 90 ? VERMELHO : ROXO} />
        </>
      )}
      detalhe={temCartao}
      aoLado={temCartao && <Linhas itens={linhas} max={4} vazio="Nenhuma fatura a pagar." />} />
  );
}
export function DetalheProximasFaturas() {
  return <Painel titulo="Fatura de cada cartão"><ListaFaturas comTotal /></Painel>;
}

/** Fatura atual, limite e disponível de cada cartão (na moeda DELE). */
export function ListaFaturas({ max, comTotal = false }: { max?: number; comTotal?: boolean }) {
  const { phone, wallets, txsMes, fmt } = usePainel();
  const { cartoes, fmtCartao } = useFaturas({ phone, wallets, txsMes });
  const soma = useMemo(() => somarProximasFaturas(cartoes), [cartoes]);
  if (!cartoes.length) return <p className="text-sm text-muted-foreground">Nenhum cartão cadastrado.</p>;
  return (
    <div className="space-y-4">
      {cartoes.slice(0, max ?? cartoes.length).map((c) => {
        const uso = c.limite > 0 && c.fatura !== null ? Math.min((c.fatura / c.limite) * 100, 100) : 0;
        return (
          <div key={c.id} className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-[10px] overflow-hidden flex items-center justify-center flex-shrink-0 bg-muted">
              <IconeMarca nome={c.nome} size={36} className="w-full h-full" fallback={<CreditCard size={16} className="text-muted-foreground" />} />
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-foreground truncate">{c.nome}</span>
                <span className="text-sm font-semibold tabular whitespace-nowrap">{c.fatura === null ? '—' : fmtCartao(c.fatura, c.moeda)}</span>
              </div>
              {c.limite > 0 && <div className="mt-1.5"><Barra valor={uso} cor={uso >= 90 ? VERMELHO : ROXO} altura={4} /></div>}
              <p className="text-[11px] text-muted-foreground mt-1 tabular truncate">
                {c.limite > 0 && c.disponivel !== null
                  ? `${fmtCartao(c.disponivel, c.moeda)} livres de ${fmtCartao(c.limite, c.moeda)}`
                  : c.limite > 0 ? `Limite ${fmtCartao(c.limite, c.moeda)}` : 'Sem limite cadastrado'}
              </p>
            </div>
          </div>
        );
      })}
      {/* Só com 2+ cartões: com um, o total repetiria a linha de cima. */}
      {comTotal && cartoes.length > 1 && (
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/60">
          <span className="text-sm text-muted-foreground">Total a pagar{soma.fora ? ' (sem os que faltam calcular)' : ''}</span>
          <span className="text-sm font-bold tabular whitespace-nowrap">{fmt(soma.total)}</span>
        </div>
      )}
    </div>
  );
}

export function Gastos() {
  const { resumo, resumoAnt, gastoPorDia, mesAntNome, mesNome, reparticao, txsMes, fmt } = usePainel();
  const acumulado = useMemo(() => acumuladoDe(gastoPorDia), [gastoPorDia]);
  const linhas = useMemo(
    () => (reparticao ? reparticao.por_carteira : gastoPorContaDe(txsMes)).map((c) => ({ nome: c.nome, valor: fmt(c.total) })),
    [reparticao, txsMes, fmt],
  );
  const v = resumo?.gastos || 0;
  return (
    <CardNumero id="gastos" titulo="Gastos do mês" valor={fmt(v)} icon={Receipt} cor={VERMELHO}
      linha={resumoAnt?.gastos ? <Variacao val={pct(v, resumoAnt.gastos)} bomSeCair texto={`vs ${mesAntNome.slice(0, 3)}`} /> : mesNome}
      pe={<span className="block h-9"><Sparkline valores={acumulado} /></span>}
      detalhe aoLado={<Linhas itens={linhas} max={4} vazio="Nenhum gasto neste mês." />} />
  );
}
export function DetalheGastos() {
  const { reparticao, txsMes, mesNome, fmt } = usePainel();
  const lista = reparticao ? reparticao.por_carteira : gastoPorContaDe(txsMes);
  return (
    <Painel titulo={`Gastos por conta em ${mesNome}`}>
      <Linhas vazio={`Nenhum gasto em ${mesNome} ainda.`}
        itens={lista.map((c) => ({ nome: c.nome, valor: fmt(c.total), ponto: (c as any).cartao ? ROXO : VERMELHO }))} />
    </Painel>
  );
}

export function Sobra() {
  const { resumo, fmt } = usePainel();
  const rec = resumo?.receitas || 0;
  const sobra = rec - (resumo?.gastos || 0);
  const parte = rec > 0 ? Math.round((sobra / rec) * 100) : null;
  return (
    <CardNumero id="sobra" titulo="Sobra do mês" valor={fmt(sobra)} corValor={sobra < 0 ? VERMELHO : VERDE}
      icon={PiggyBank} cor={VERDE}
      linha={sobra < 0 ? 'Gastou mais do que recebeu' : 'Receitas menos gastos'}
      pe={parte !== null && parte >= 0 && (
        <>
          <span className="block text-[11px] text-muted-foreground mb-1.5 tabular">{parte}% do que entrou</span>
          <Barra valor={parte} cor={VERDE} />
        </>
      )} />
  );
}

export function Comparacao() {
  const { resumo, resumoAnt } = usePainel();
  const antes = resumoAnt?.gastos || 0;
  const v = pct(resumo?.gastos || 0, antes);
  return (
    <CardNumero id="comparacao" compacto titulo="Vs mês anterior"
      valor={antes ? `${v > 0 ? '+' : ''}${v}%` : '—'}
      corValor={!antes ? 'hsl(var(--fg-muted))' : v > 0 ? VERMELHO : '#16a34a'}
      icon={CalendarRange} cor={VERDE} detalhe />
  );
}
export function DetalheComparacao() {
  const { resumo, resumoAnt, mesNome, mesAntNome, fmt } = usePainel();
  const agora = resumo?.gastos || 0;
  const antes = resumoAnt?.gastos || 0;
  if (!antes) return <p className="text-sm text-muted-foreground">Sem dados de {mesAntNome} para comparar ainda.</p>;
  const maior = Math.max(agora, antes, 1);
  return (
    <Painel titulo="Gastos dos dois meses">
      <div className="space-y-3.5">
        {[{ n: mesNome, v: agora, c: VERDE }, { n: mesAntNome, v: antes, c: 'hsl(var(--fg-muted) / .4)' }].map((x) => (
          <div key={x.n}>
            <div className="flex justify-between text-sm mb-1.5">
              <span className="text-foreground first-letter:uppercase">{x.n}</span>
              <span className="font-semibold tabular">{fmt(x.v)}</span>
            </div>
            <Barra valor={(x.v / maior) * 100} cor={x.c} />
          </div>
        ))}
      </div>
    </Painel>
  );
}

export function Maior() {
  const { resumo } = usePainel();
  const c = resumo?.por_categoria?.[0];
  return (
    <CardNumero id="maior" compacto titulo="Maior gasto" valor={c ? nomeCategoria(c.categoria) : '—'}
      icon={Trophy} cor="#ea580c" detalhe={!!c} />
  );
}
export function DetalheMaior() {
  const { resumo, categorias, mesNome, fmt } = usePainel();
  const c = resumo?.por_categoria?.[0];
  if (!c) return null;
  const tema = getCategoriaTheme(c.categoria || '', categorias);
  const parte = parteDoTotal(c.total, resumo?.gastos || 0);
  return (
    <div className="flex items-center gap-4">
      <CategoriaIcon nome={nomeCategoria(c.categoria)} icone={tema.emoji} color={tema.color}
        bg={`color-mix(in srgb, ${tema.color} 13%, transparent)`} size={44} rounded="rounded-xl" />
      <div className="flex-1 min-w-0">
        <p className="text-xl font-bold tabular tracking-tight">{fmt(c.total)}</p>
        <p className="text-sm text-muted-foreground mt-0.5">{parte}% do que você gastou em {mesNome}</p>
      </div>
    </div>
  );
}

function Painel({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] font-medium text-muted-foreground mb-3">{titulo}</p>
      {children}
    </div>
  );
}
