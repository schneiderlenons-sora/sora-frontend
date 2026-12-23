'use client';

import { valorDaParcelaEm } from '@/lib/planilha-parcelas';
import { useCallback, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  ChevronLeft, ChevronRight, TrendingUp, TrendingDown, Wallet,
  LineChart, AlertTriangle,
  Plus, Pencil, Trash2, Loader2, BellOff, ShoppingCart, Banknote,
  ChevronDown, ClipboardList, ArrowDownToLine, ArrowUpFromLine,
  CalendarDays, Landmark, CreditCard, CircleDashed, Sparkles, X,
  ListOrdered, BadgeCheck,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useApi } from '@/lib/useApi';
import { api, type FaturaCartao } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import ExtratoFuturo, { type AcaoOcorrencia } from '@/components/previstos/ExtratoFuturo';
import { useConferirCobranca } from '@/components/previstos/ConferirCobranca';
import ContasDoMes, { CONTAS_MAX_MESES } from '@/components/previstos/ContasDoMes';
import { faturaNaBase, saldoNaBase } from '@/lib/moeda';
import { saldoInicialDaConta } from '@/lib/saldo-conta';
import { contasDoPessoal } from '@/lib/conta-empresa';
import { fmtDataBR } from '@/lib/data-br';
import { useConexoesOF } from '@/lib/conexao-of';
import {
  aindaVemNoMes, calcularSaldoProjetado,
} from '@/lib/saldo-projetado';
import { usaMinhaParte, valorNoPrevisto } from '@/lib/parte-na-fatura';
import FaturasNaPrevisao from '@/components/previstos/FaturasNaPrevisao';
import {
  previstosRestantesDoMes, pendentesDoCaixa, nomesDeCartao, itensDoSaldoProjetado,
  vezesAindaNaLista, parcelaAindaNoMes,
} from '@/lib/ainda-vem-mes';
import {
  projetarMeses, primeiroMesNoVermelho, ymHojeSP, somarMeses, distanciaMeses,
  linhasDoMes, type MesProjetado, type LinhaMes,
} from '@/lib/previstos';
import {
  pendenciasAnteriores, totalPendente, MESES_PADRAO as MESES_ATRASADOS,
  type Pendencia,
} from '@/lib/previstos-atrasados';
import GraficoMeses, { BarraDividida, type BarraMes } from '@/components/previstos/GraficoMeses';
import FormRecorrencia, { type RecorrenciaForm } from '@/components/previstos/FormRecorrencia';
import { descreveQuando, descreveFim, ocorrenciasNoMes, hojeSP } from '@/lib/frequencia-recorrencia';
import { resumoDasVezes, type Vez } from '@/lib/vezes-do-mes';
import { criarPrevistoUnico } from '@/lib/previsto-unico';
import { temaDeContaFixa } from '@/lib/categorias';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { useTemaCategoria } from '@/contexts/CategoriasUserContext';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const VERDE = '#22c55e';
const VERMELHO = '#ef4444';
/** Roxo da projeção e do caixa — o mesmo violeta do Grow, pra "o que ainda
 *  não aconteceu" ter uma cor própria e não disputar com o verde/vermelho
 *  de receita e despesa, que ali significam outra coisa. */
const ROXO = '#7c3aed';

/** Quantos meses o gráfico das seções históricas mostra. */
const PERIODOS = [
  { id: 3,  label: '3 meses' },
  { id: 6,  label: '6 meses' },
  { id: 12, label: '1 ano' },
] as const;

/**
 * Os blocos de um card de composição, na ordem em que aparecem.
 *
 * ⚠️ MESMA ORDEM E MESMOS RÓTULOS do card "Previstos do mês" da aba
 * Transações. Dívida é DESPESA e por isso vem no meio das despesas, não
 * depois das receitas — é uma queixa real de usuário, já corrigida lá, e
 * repeti-la aqui seria reintroduzir um bug já pago.
 */
// ⚠️ "Lançamentos pendentes" (previsto único, "só prever" já criado) faz parte
// do "ainda sai" da manchete — sem o bloco, o card dizia R$ 60 embaixo de um
// "+R$ 105 previsto" no topo da mesma aba. Bloco vazio não aparece (CardComposicao).
const BLOCOS_DESPESA = [
  { grupo: 'fixo',     label: 'Gastos fixos' },
  { grupo: 'variavel', label: 'Gastos variáveis',   hint: 'você confirma o valor' },
  { grupo: 'divida',   label: 'Dívidas',            hint: 'parcela deste mês' },
  { grupo: 'fatura',   label: 'Cartões de crédito', hint: 'fatura em aberto' },
  { grupo: 'pendente', label: 'Lançamentos pendentes', hint: 'ainda não pagos' },
] as const;

const BLOCOS_RECEITA = [
  { grupo: 'fixo',     label: 'Receitas fixas' },
  { grupo: 'variavel', label: 'Receitas variáveis', hint: 'você confirma o valor' },
  { grupo: 'pendente', label: 'Lançamentos pendentes', hint: 'ainda não recebidos' },
] as const;

type ItemComposicao = {
  id: string; titulo: string; legenda: string; valor: number; icone: string;
  grupo: 'fixo' | 'variavel' | 'divida' | 'fatura' | 'pendente';
  /**
   * Só em fatura de cartão do Open Finance: de onde vem o valor.
   * `estimativa` = ciclo em aberto, o valor ainda muda; `banco` = o emissor já
   * fechou e publicou a fatura, o valor é o oficial. Cartão manual não tem selo.
   */
  selo?: 'estimativa' | 'banco' | 'desatualizado';
  /** Presente = dá pra editar por aqui (só recorrência tem). */
  rec?: any;
  semAviso?: boolean;
  /** Cores e emoji do tema da categoria — ver `itemDaRecorrencia`. */
  bg?: string;
  cor?: string;
  /**
   * Quantas das ocorrências deste mês JÁ aconteceram, e quantas ao todo.
   *
   * ⚠️ A linha aparece na lista de qualquer jeito. Sumir com o que já
   * aconteceu fazia a pessoa achar que a conta não estava cadastrada — foi
   * relato real: "tenho duas receitas fixas e só aparece uma".
   */
  jaVezes?: number;
  totalVezes?: number;
  /**
   * Conta que cai VÁRIAS vezes no mês (semanal, "a cada X dias"): quanto já
   * foi PAGO do total do mês — o "R$ 40 de 80 pagos" (pedido do dono, dez/2026).
   */
  progresso?: { pago: number; total: number };
};

/** Distribui os itens nos blocos, na ordem do catálogo. */
function agrupar(itens: ItemComposicao[], defs: readonly { grupo: string; label: string; hint?: string }[]) {
  return defs.map((d) => ({
    key: d.grupo,
    label: d.label,
    hint: d.hint,
    itens: itens.filter((i) => i.grupo === d.grupo),
  }));
}

const somaItens = (itens: ItemComposicao[]) => itens.reduce((s, i) => s + (Number(i.valor) || 0), 0);

/** Quantos meses a Projeção enxerga à frente. */
const MESES_A_FRENTE = 6;

type Aba = 'receitas' | 'despesas' | 'caixa' | 'projecao' | 'extrato' | 'contas';

export default function PrevistosClient({ phoneInicial }: { phoneInicial?: string }) {
  const temaCategoria = useTemaCategoria();
  const moedaBase = useMoedaBase();
  const { phone: authPhone, user } = useAuth();
  const phone = authPhone || phoneInicial || '';

  // ⚠️ PROJEÇÃO É A PORTA DE ENTRADA. É a pergunta que traz a pessoa a esta
  // aba ("quanto vai sobrar"); Receitas, Despesas e Caixa são o detalhe de
  // como se chega lá. Abrir no Caixa dava a conta do mês corrente a quem veio
  // olhar pra frente.
  const [aba, setAba] = useState<Aba>('projecao');
  // ── ABA E FORMULARIO VINDOS DA URL ──────────────────────────────────────
  //
  // O card "Previstos do mes" (aba Transacoes) linka pra ca com
  // ?aba=extrato&novo=1 quando a pessoa toca em "Previsto unico".
  //
  // ⚠️ EFEITO, nao valor inicial do useState: ler a URL no primeiro render
  // divergiria do HTML do servidor (hydration mismatch). E `useSearchParams`
  // exigiria Suspense em volta da pagina.
  const [abrirNovoPrevisto, setAbrirNovoPrevisto] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    if (p.get('aba') === 'extrato') setAba('extrato');
    // Aba "Contas" (contas a pagar e receber do mês) — pedido de cliente, nov/2026.
    if (p.get('aba') === 'contas') setAba('contas');
    if (p.get('novo') === '1') setAbrirNovoPrevisto(true);
  }, []);
  const [periodo, setPeriodo] = useState<number>(6);
  const [mesSel, setMesSel] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);           // navegação de mês

  const ymHoje = ymHojeSP();
  const ymRef = somarMeses(ymHoje, offset);
  const [anoRef, mesRef] = ymRef.split('-').map(Number);

  // ── Dados ────────────────────────────────────────────────────────────────
  const {
    data: recData, mutate: recarregarRec,
  } = useApi(phone ? chave.recorrencias(phone) : null, () => api.recorrencias.listar(phone));
  const { data: divData, mutate: mutDiv } = useApi(phone ? chave.dividas(phone) : null, () => api.dividas.listar(phone));
  const { data: fatData, mutate: mutFat } = useApi(phone ? chave.faturas(phone, 0) : null, () => api.wallets.faturas(phone, 0));
  const { data: walData, mutate: mutWal } = useApi(phone ? chave.wallets(phone) : null, () => api.wallets.listar(phone));
  const { data: resData }  = useApi(phone ? chave.resumo(phone, ymRef) : null, () => api.transacoes.resumo(phone, ymRef));
  // O ano inteiro alimenta os gráficos históricos — mesma fonte do Relatórios,
  // pra os dois nunca divergirem no mesmo mês.
  const { data: anoData }  = useApi(phone ? chave.anual(phone, anoRef) : null, () => api.transacoes.anual(phone, anoRef));
  const { data: anoAntData } = useApi(
    phone && periodo > mesRef ? chave.anual(phone, anoRef - 1) : null,
    () => api.transacoes.anual(phone, anoRef - 1),
  );

  const recorrencias = useMemo(() => (Array.isArray(recData) ? recData : []), [recData]);
  const dividas  = useMemo(() => (divData as any)?.dividas || [], [divData]);
  // ⚠️ Previstos SOMA a fatura com contas fixas e dívidas: vai pra moeda do
  // grupo (migration 168). A fatura vem na moeda do CARTÃO; na base é o mesmo
  // objeto. Sem câmbio ela fica fora — nunca entra em real somada como dólar.
  const faturas  = useMemo(
    () => ((fatData as any)?.faturas || []).map((f: FaturaCartao) => faturaNaBase(f, moedaBase)).filter(Boolean),
    [fatData, moedaBase],
  );
  const wallets  = useMemo(() => (Array.isArray(walData) ? walData : []), [walData]);
  const resumo   = (resData as any) || null;

  // ⚠️ SEM `phone` AS KEYS DO SWR SÃO `null` E O DADO NUNCA CHEGA. Sem esta
  // distinção o skeleton ficava pra sempre — visto na bancada. Um estado que
  // nunca sai do carregando é pior que um erro: ninguém sabe o que fazer.
  const semSessao = !phone;
  const carregando = !semSessao && (!recData || !divData || !walData);

  // ── Projeção ─────────────────────────────────────────────────────────────
  // Conta "só da empresa" (Sora Negócios) fica fora do saldo pessoal.
  const saldoHoje = useMemo(
    () => contasDoPessoal(wallets).filter((w: any) => w.tipo !== 'Crédito')
      .reduce((s: number, w: any) => s + (saldoNaBase(w, moedaBase) ?? 0), 0),
    [wallets, moedaBase],
  );

  // ── Extrato Futuro (aba adicional) ───────────────────────────────────────
  //
  // ⚠️ TUDO AQUI SÓ CARREGA QUANDO A ABA ESTÁ ABERTA (`aba === 'extrato'` na
  // chave do SWR). Sem isso, quem nunca abre o Extrato pagaria duas listagens
  // de transação por visita à aba Previstos — exatamente o desperdício que o
  // `prefetchTopTabs` acabou de deixar de fazer.
  const [carteiraExtrato, setCarteiraExtrato] = useState<string | null>(null);

  // ⚠️ O SALDO DE PARTIDA SEGUE O FILTRO DE CONTA.
  //
  // Relato do cliente: "o saldo de ponto de partida deveria ser o saldo da
  // conta que selecionei. Está correto quando é todas as contas, mas se
  // seleciono uma conta, faz mais sentido ver o saldo atual daquela conta".
  //
  // Ele tem razão, e o defeito era pior do que parece: as LINHAS já filtravam
  // por conta (`carteiras`, no objeto abaixo) e só o saldo inicial não. A
  // coluna de saldo acumulado somava o dinheiro de TODAS as contas aos
  // lançamentos de UMA — e o "ponto mais apertado" do topo, que é a manchete
  // da tela, saía de um número que não existe em conta nenhuma.
  //
  // Sem filtro continua sendo o MESMO `saldoHoje` da aba Projeção: duas telas
  // do mesmo painel não podem partir de números diferentes.
  const saldoPartida = useMemo(() => {
    if (!carteiraExtrato) return saldoHoje;
    // O nome é chave única de carteira no grupo (o upsert casa por
    // `grupo_id,nome`) e é por nome que o resto do painel liga conta a
    // lançamento — a mesma regra do filtro das linhas, que não pode divergir
    // desta. ⚠️ Mora em `lib/saldo-conta.ts` porque Transações mostra o MESMO
    // saldo atual/previsto da conta filtrada: uma cópia aqui divergiria de lá.
    return saldoInicialDaConta(wallets, carteiraExtrato, moedaBase);
  }, [carteiraExtrato, wallets, saldoHoje, moedaBase]);
  // Cartão cuja conexão foi encerrada: o valor parou (ver lib/conexao-of.ts).
  // ⚠️ Fica AQUI, antes do `if (carregando) return`: hook depois de return
  // condicional muda a contagem de hooks entre renders.
  const conexoesOF = useConexoesOF(wallets.some((w) => w.of_conta_id));
  const cartaoParado = useCallback(
    (cartaoId: string) => conexoesOF.encerrada(wallets.find((w) => w.id === cartaoId)),
    [conexoesOF, wallets],
  );

  const [quitandoRec, setQuitandoRec] = useState<string | null>(null);
  const ligado = !!phone && aba === 'extrato';
  const ymProx = somarMeses(ymHoje, 1);

  // ── PERÍODO do extrato (pedido de cliente, set/2026) ──────────────────────
  // Era fixo em "hoje + 60 dias". Começa SEMPRE hoje: o saldo de partida é o
  // saldo de AGORA, e um período que começasse no passado mostraria o saldo de
  // hoje em dias que já passaram. Teto de 1 ano (a lista é gerada dia a dia).
  const [periodoExtrato, setPeriodoExtrato] = useState<string>('60d');
  const ateExtrato = useMemo(() => {
    const hoje = hojeSP();
    const [ay, am, ad] = hoje.split('-').map(Number);
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const teto = iso(new Date(ay, am - 1, ad + 365));
    if (/^\d{4}-\d{2}-\d{2}$/.test(periodoExtrato)) {
      return periodoExtrato < hoje ? hoje : (periodoExtrato > teto ? teto : periodoExtrato);
    }
    if (periodoExtrato === 'mes') return iso(new Date(ay, am, 0));
    const dias = { '30d': 30, '60d': 60, '90d': 90, '6m': 182 }[periodoExtrato] ?? 60;
    return iso(new Date(ay, am - 1, ad + dias));
  }, [periodoExtrato]);
  // Meses que o período cobre além dos dois que já vinham (e que têm chave
  // canônica compartilhada com a aba Transações).
  // Contas baratas de string — sem memo (o React Compiler recusava os dois).
  const ymFimExtrato = ateExtrato.slice(0, 7);
  const mesesExtras: string[] = [];
  for (let m = somarMeses(ymHoje, 2); m <= ymFimExtrato && mesesExtras.length < 12; m = somarMeses(m, 1)) mesesExtras.push(m);
  const ymAteOcorr = ymFimExtrato > somarMeses(ymHoje, 3) ? ymFimExtrato : somarMeses(ymHoje, 3);

  // ── PENDÊNCIAS DE MESES ANTERIORES ───────────────────────────────────────
  //
  // Pedido do cliente (Vander, 01/10/2026): "conseguir apontar que um
  // determinado pagamento se refere a uma previsão NAQUELE MÊS". O extrato
  // começa sempre em hoje, então a conta de setembro sem baixa some em 1º de
  // outubro — e o pagamento atrasado não tem a que se amarrar.
  //
  // ⚠️ CHAVE PRÓPRIA, e `useSWR` em vez de `useApi`: a chave canônica de
  // ocorrências é compartilhada com a aba Transações, e alargar a janela dela
  // faria aquela aba refazer a requisição. E o `useApi` registraria no
  // LoadingGate, cobrindo a página inteira por causa de uma lista acessória.
  const ymPassadoDe = somarMeses(ymHoje, -MESES_ATRASADOS);
  const { data: ocorrPassado, mutate: recarregarPassado } = useSWR(
    ligado ? `d:previstos-passado:${phone}:${ymPassadoDe}` : null,
    () => api.previstos.ocorrencias(phone, ymPassadoDe, somarMeses(ymHoje, -1)),
    { revalidateOnFocus: false },
  );

  const pendencias = useMemo(() => pendenciasAnteriores({
    recorrencias: recorrencias as any,
    quitacoes: (ocorrPassado as any)?.quitacoes ?? [],
    ajustes: (ocorrPassado as any)?.ajustes ?? [],
    hojeYm: ymHoje,
    meses: MESES_ATRASADOS,
  }), [recorrencias, ocorrPassado, ymHoje]);

  const { data: ocorrData, mutate: recarregarOcorr } = useApi(
    // Chave canônica no período padrão (a aba Transações usa a mesma); período
    // maior ganha chave própria, senão devolveria a janela curta do cache.
    ligado
      ? (ymAteOcorr === somarMeses(ymHoje, 3) ? chave.ocorrencias(phone, ymHoje) : `${chave.ocorrencias(phone, ymHoje)}:${ymAteOcorr}`)
      : null,
    () => api.previstos.ocorrencias(phone, ymHoje, ymAteOcorr),
  );
  // Duas listagens porque a janela do extrato cruza o mês. As chaves são as
  // CANÔNICAS de `lib/chaves-swr.ts`, então se a aba Transações já carregou o
  // mês corrente, aqui não custa requisição nenhuma.
  // ⚠️ SEMPRE carregada (antes só com o Extrato aberto): a manchete "fecha o
  // mês em" precisa dos lançamentos PENDENTES do mês — previsto único, conta
  // "só prever" que o cron já criou. A chave é a canônica, então quem veio da
  // aba Transações não paga requisição.
  const { data: txA, mutate: mutTxA } = useApi(
    phone ? chave.transacoes(phone, { mes: ymHoje, limit: 500 }) : null,
    () => api.transacoes.listar(phone, { mes: ymHoje, limit: 500 }),
  );
  const { data: txB, mutate: mutTxB } = useApi(
    ligado ? chave.transacoes(phone, { mes: ymProx, limit: 500 }) : null,
    () => api.transacoes.listar(phone, { mes: ymProx, limit: 500 }),
  );
  // Meses além dos dois primeiros, só quando o período pede. ⚠️ `useSWR`
  // direto e não `useApi`: o useApi registra no LoadingGate e cobriria a
  // página inteira a cada troca de período.
  const { data: txExtra, mutate: mutTxExtra } = useSWR(
    ligado && mesesExtras.length ? `d:tx-extrato:${phone}:${mesesExtras.join(',')}` : null,
    async () => {
      const rs = await Promise.all(mesesExtras.map((m) => api.transacoes.listar(phone, { mes: m, limit: 500 })));
      return rs.flatMap((r) => r?.transacoes ?? []);
    },
    { revalidateOnFocus: false },
  );

  // ── De qual CONTA sai cada fatura (migration 170) ─────────────────────────
  // Sem isso a fatura não tinha em que conta cair no extrato — o cliente
  // pediu justamente pra dizer "pago pelo banco X".
  const contaQuePaga = useCallback((cartaoId?: string | null) => {
    if (!cartaoId) return null;
    const cartao = wallets.find((w) => w.id === cartaoId);
    const conta = cartao?.conta_pagamento_id ? wallets.find((w) => w.id === cartao.conta_pagamento_id) : null;
    return conta?.nome ?? null;
  }, [wallets]);
  // ── De qual CONTA sai cada PARCELA DE DÍVIDA (migration 182) ─────────────
  //
  // Relato: a parcela do IPVA saía como "Sem conta · previsto" e não havia onde
  // escolher — o lápis levava ao modal de dívida, que não tinha o campo. Mesmo
  // desenho da fatura logo acima: o vínculo é por ID, então renomear a conta
  // não o desliga.
  const contaDaDivida = useCallback((d: { conta_pagamento_id?: string | null }) => {
    if (!d?.conta_pagamento_id) return null;
    return wallets.find((w) => w.id === d.conta_pagamento_id)?.nome ?? null;
  }, [wallets]);
  async function definirContaDivida(dividaId: string, contaId: string | null) {
    setErroContaFatura(null);
    try {
      await api.dividas.editar(dividaId, { conta_pagamento_id: contaId });
      await mutDiv?.();
    } catch (e) {
      setErroContaFatura((e as Error)?.message || 'Não consegui salvar a conta de pagamento.');
    }
  }

  const [erroContaFatura, setErroContaFatura] = useState<string | null>(null);
  // ⚠️ ERRO DAS AÇÕES DO EXTRATO (Paguei, Pular, Adiar…) agora APARECE. Antes
  // era `catch {}`: o botão falhava (rede, data inválida, conta apagada) e a
  // tela não dizia nada — pra quem tocou, "o botão não funciona".
  const [erroAcaoExtrato, setErroAcaoExtrato] = useState<string | null>(null);
  // `body.mensagem` é o texto pra pessoa; `message` às vezes é só o código.
  const falhou = (e: unknown) => setErroAcaoExtrato(
    (e as any)?.body?.mensagem || (e as Error)?.message || 'Não consegui salvar agora. Tente de novo.');
  async function definirContaFatura(cartaoId: string, contaId: string | null) {
    setErroContaFatura(null);
    try {
      await api.wallets.editar(cartaoId, { conta_pagamento_id: contaId });
      await mutWal?.();
    } catch (e) {
      setErroContaFatura((e as Error)?.message || 'Não consegui salvar a conta de pagamento.');
    }
  }

  const dadosExtrato = useMemo(() => {
    const hoje = hojeSP();
    const ate = ateExtrato;
    const txs = [
      ...((txA as any)?.transacoes ?? []),
      ...((txB as any)?.transacoes ?? []),
      ...(txExtra ?? []),
    ];
    return {
      de: hoje,
      ate,
      saldoInicial: saldoPartida,
      transacoes: txs,
      recorrencias: recorrencias as any[],
      // ⚠️ DÍVIDAS ENTRAM (relato de cliente, set/2026: "a dívida não aparece no
      // extrato"). Ficavam fora porque a projeção antiga reprojetava a parcela
      // já paga; agora `montarExtrato` usa `proximoVencimento` — a mesma
      // regra do card, que já respeita pagamento adiantado e `data_inicio`.
      // A lista é a mesma de `dividas` acima (a API devolve `{ dividas }`).
      // ⚠️ `carteira` RESOLVIDA aqui, como já era feito com as faturas: o motor
      // do extrato lê `d.carteira` e sempre recebia null — daí o "Sem conta".
      dividas: (dividas as any[]).map((d) => ({ ...d, carteira: contaDaDivida(d) })),
      // ⚠️ FATURAS ENTRAM (pedido de cliente). O mesmo defeito as deixava
      // sempre fora: a API devolve `{ faturas }`, não uma lista. Usa a lista
      // JÁ CONVERTIDA pra moeda do grupo (a mesma da seção "Cartões") e leva a
      // conta que paga — sem ela, a fatura só aparece em "Todas as contas".
      faturas: (faturas as FaturaCartao[]).map((f) => ({ ...f, carteira: contaQuePaga(f.cartao_id) })),
      quitacoes: (ocorrData as any)?.quitacoes ?? [],
      ajustes: (ocorrData as any)?.ajustes ?? [],
      carteiras: carteiraExtrato ? [carteiraExtrato] : undefined,
    };
  }, [txA, txB, txExtra, ateExtrato, saldoPartida, recorrencias, dividas, faturas, contaQuePaga, contaDaDivida, ocorrData, carteiraExtrato]);

  // ── CONSIDERAR / NÃO CONSIDERAR A FATURA (wallets.nos_previstos, 123) ────
  // Otimista: a manchete e a projeção mudam no toque; se o servidor recusar,
  // volta ao que era E diz por quê (antes a falha era silenciosa).
  const [mexendoFatura, setMexendoFatura] = useState<string | null>(null);
  const [erroFatura, setErroFatura] = useState<string | null>(null);
  const alternarFatura = (cartaoId: string, considerar: boolean) => mudarFatura(cartaoId, { nos_previstos: considerar });
  async function mudarFatura(cartaoId: string, mudanca: { nos_previstos?: boolean; previstos_minha_parte?: boolean }) {
    setMexendoFatura(cartaoId); setErroFatura(null);
    const trocar = (cur: any) => cur && ({
      ...cur,
      faturas: (cur.faturas || []).map((x: any) => (x.cartao_id === cartaoId ? { ...x, ...mudanca } : x)),
    });
    try {
      await mutFat(trocar, { revalidate: false });
      await api.wallets.editar(cartaoId, mudanca);
      await Promise.all([mutFat(), mutWal?.()]);
    } catch (e) {
      await mutFat();
      setErroFatura((e as Error)?.message || 'Não consegui salvar. Tente de novo.');
    } finally {
      setMexendoFatura(null);
    }
  }

  const contasPagamento = useMemo(
    () => contasDoPessoal(wallets).filter((w) => w.tipo !== 'Crédito' && !w.arquivada).map((w) => ({ id: String(w.id), nome: String(w.nome) })),
    [wallets],
  );

  const carteirasDebito = useMemo(
    () => contasDoPessoal(wallets).filter((w: any) => w.tipo !== 'Crédito').map((w: any) => w.nome).filter(Boolean),
    [wallets],
  );

  // Contas conectadas ao banco. O Extrato usa isto pra NAO pedir o valor pago
  // nelas: la quem traz o valor real e o proprio extrato bancario, e digitar um
  // a mao criaria a transacao que vai duplicar com a dele.
  const carteirasBanco = useMemo(
    () => wallets.filter((w: any) => w.tipo !== 'Crédito' && w.of_conta_id)
      .map((w: any) => w.nome).filter(Boolean),
    [wallets],
  );

  // `false` = a pessoa fechou o "Foi este?" sem responder: nada foi gravado.
  const { quitar: quitarConferindo, dialogo: dialogoConferir } = useConferirCobranca();
  async function acaoExtrato(a: AcaoOcorrencia): Promise<boolean | void> {
    const { linha, acao } = a;
    if (!linha.recorrenciaId || !linha.competencia) return;
    setErroAcaoExtrato(null);
    const base = { recorrencia_id: linha.recorrenciaId, competencia: linha.competencia };
    // Conta que cai VÁRIAS vezes no mês (semanal, "a cada X dias"): pular e
    // mudar o valor agem só NESTA vez — a chave do ajuste é o dia dela.
    const baseDaVez = linha.ocorrencia ? { ...base, competencia: linha.ocorrencia } : base;

    // ── Correções de uma linha JÁ LANÇADA (Fase C) ──────────────────────────
    //
    // ⚠️ USA O `PUT /api/transacoes/:id` QUE JÁ EXISTE, de propósito. Ele já
    // reconcilia o saldo pela DIFERENÇA (efeito depois − efeito antes), o que
    // cobre sozinho os três casos daqui: mudar a data (não mexe no saldo),
    // mudar o valor (aplica a diferença) e marcar como não paga (devolve o
    // valor inteiro). Escrever uma segunda aritmética de saldo pra isso seria
    // criar a divergência que este projeto já pagou caro várias vezes.
    //
    // O `recorrencia_id`/`competencia` vão junto pra AMARRAR a linha à
    // ocorrência — é o que faz a previsão não reaparecer em dobro depois, nas
    // transações que o cron criou antes da Fase B.
    if (acao === 'corrigir' || acao === 'nao-paguei') {
      if (!linha.transacaoId) return;
      try {
        setQuitandoRec(linha.recorrenciaId);
        await api.transacoes.editar(linha.transacaoId, {
          ...base,
          ...(acao === 'nao-paguei' ? { pago: false } : {}),
          ...(a.data  !== undefined ? { data: a.data }   : {}),
          ...(a.valor !== undefined ? { valor: a.valor } : {}),
        });
        // O PUT mexe no SALDO da conta — sem recarregar as carteiras o saldo
        // de partida do extrato ficava velho até a próxima revalidação.
        // `recarregarRec`: a manchete lê `resolvida_no_mes` da lista de contas fixas.
        await Promise.all([recarregarOcorr(), recarregarRec(), mutTxA?.(), mutTxB?.(), mutTxExtra?.(), mutWal?.()]);
      } catch (e) { falhou(e); }
      finally { setQuitandoRec(null); }
      return;
    }

    try {
      setQuitandoRec(linha.recorrenciaId);
      if (acao === 'quitar') {
        const feito = await quitarConferindo({
          ...base, data: a.data, valor: a.valor,
          // Conta escolhida na tela (ou nenhuma: `sem_conta`). Sem escolha, a
          // da previsão — o comportamento de antes.
          ...(a.conta === null
            ? { sem_conta: true }
            : { carteira_nome: (a.conta ?? linha.carteira) ?? null }),
          ...(a.transacaoBanco ? { transacao_id: a.transacaoBanco } : {}),
          ...(linha.ocorrencia ? { ocorrencia: linha.ocorrencia } : {}),
        }, { titulo: linha.descricao, valor: Number(a.valor) || linha.valor, receita: linha.tipo === 'Recebimento' });
        if (!feito) return false;
        // ⚠️ A baixa agora DEBITA o saldo da conta manual e cria a linha paga:
        // o extrato precisa das duas coisas juntas. Com só uma, a linha paga
        // sairia "já no saldo" contra um saldo que ainda não a descontou.
        // `recarregarRec`: a manchete lê `resolvida_no_mes` da lista de contas fixas.
        await Promise.all([recarregarOcorr(), recarregarRec(), mutTxA?.(), mutTxB?.(), mutTxExtra?.(), mutWal?.()]);
        return;
      } else if (acao === 'pular-mes') {
        // "Pular este mês" inteiro numa conta de várias vezes (as pagas ficam).
        await api.previstos.ajuste({ ...base, status: 'pulado' });
      } else if (acao === 'ajustar-valor') {
        // ⚠️ `status: 'valor'` mantém a previsão ABERTA e só troca o número —
        // a coluna `novo_valor` e o `extrato-futuro` já a respeitavam, faltava
        // poder gravá-la sem pular nem adiar. Exige a migration 181 (o CHECK
        // recusa 'valor' sem ela, e a rota devolve 409 explicando).
        if (!(Number(a.valor) > 0)) return;
        await api.previstos.ajuste({ ...baseDaVez, status: 'valor', novo_valor: Number(a.valor) });
      } else if (acao === 'pular') {
        await api.previstos.ajuste({ ...baseDaVez, status: 'pulado' });
      } else if (acao === 'despular') {
        // Desfaz o "Pular" — a ocorrência volta a ser prevista. Antes não havia
        // volta pela tela (a rota existia, nenhum botão a chamava).
        await api.previstos.removerAjuste(base);
      } else if (acao === 'adiar') {
        // ⚠️ A DATA VEM DA TELA. Antes eram 7 dias fixos — um placeholder que
        // adivinhava por todo mundo. Sem `a.data` não há o que mover: melhor
        // não fazer nada do que mover a conta pra um dia que a pessoa não pediu.
        if (!a.data) return;
        await api.previstos.ajuste({ ...base, status: 'movido', nova_data: a.data });
      }
      // Pular apaga a previsão pendente que o cron já tinha criado: as
      // transações também mudam.
      await Promise.all([recarregarOcorr(), recarregarRec(), ...(acao === 'pular' || acao === 'pular-mes' ? [mutTxA?.(), mutTxB?.(), mutTxExtra?.()] : [])]);
    } catch (e) { falhou(e); }
    finally { setQuitandoRec(null); }
  }

  // ── CONCILIAR UMA PENDÊNCIA DE MÊS ANTERIOR ──────────────────────────────
  //
  // ⚠️ AMARRA, NUNCA CRIA. A rota `quitar` com `transacao_id` aponta a cobrança
  // que JÁ existe pra aquela competência — é o pedido literal do cliente
  // ("apontar que um determinado pagamento se refere a uma previsão NAQUELE
  // MÊS"). Criar uma transação nova aqui seria a duplicata que a baixa existe
  // pra evitar, e ainda com data de um mês fechado.
  //
  // ⚠️ A COMPETÊNCIA É A DA PENDÊNCIA, não a de hoje. É isso que faz o
  // pagamento de outubro quitar a previsão de setembro — o backend sempre
  // aceitou qualquer competência; faltava a tela mandar.
  // "Já paguei" de mês anterior: a MESMA baixa do "Paguei" (23/12/2026). Em
  // conta conectada só marca o mês (241); em conta manual registra hoje e
  // desconta. Antes abria o seletor "qual lançamento pagou?" (conciliação).
  async function pagarPendencia(p: Pendencia) {
    if (!phone) return;
    setQuitandoRec(p.recorrenciaId + ':' + p.competencia);
    try {
      const feito = await quitarConferindo({
        recorrencia_id: p.recorrenciaId, competencia: p.competencia,
        valor: p.valor, carteira_nome: p.carteira ?? null,
      }, { titulo: p.descricao, valor: p.valor, receita: p.tipo === 'Recebimento' });
      if (!feito) return;
      await Promise.all([recarregarPassado(), recarregarOcorr(), recarregarRec(), mutTxA?.(), mutTxB?.(), mutTxExtra?.(), mutWal?.()]);
    } catch (e) { falhou(e); }
    finally { setQuitandoRec(null); }
  }

  // "Essa eu não vou pagar" — tira da lista sem inventar um pagamento.
  async function pularPendencia(p: Pendencia) {
    if (!phone) return;
    setQuitandoRec(p.recorrenciaId + ':' + p.competencia);
    try {
      await api.previstos.ajuste({
        recorrencia_id: p.recorrenciaId, competencia: p.competencia, status: 'pulado',
      });
      await recarregarPassado();
    } catch (e) { falhou(e); }
    finally { setQuitandoRec(null); }
  }

  // A chave global da baixa automática — só existe pra quem tem Open Finance.
  const temOpenFinance = useMemo(
    () => wallets.some((w: any) => w.of_conta_id),
    [wallets],
  );
  const { data: cfgData, mutate: mutCfg } = useApi(
    ligado && temOpenFinance ? `d:previstos-cfg:${phone}` : null,
    () => api.previstos.config(phone),
  );
  async function alternarBaixaAuto(v: boolean) {
    // Otimista: o toggle responde na hora e revalida em silêncio.
    await mutCfg({ baixa_automatica: v }, { revalidate: false });
    try { await api.previstos.setConfig(v); } finally { await mutCfg(); }
  }

  // Previsto ÚNICO (Fase 4). Por baixo é uma transação com data futura: o
  // backend grava `pago: false` e NÃO debita a carteira. Sem tabela nova.
  async function novoPrevistoAvulso(p: {
    descricao: string; valor: number; data: string;
    tipo: 'Gasto' | 'Recebimento'; carteira: string | null;
  }) {
    if (!phone || !(p.valor > 0)) return;
    // Fonte única com o modo "Uma vez só" do modal de conta fixa.
    await criarPrevistoUnico(phone, p);
    await Promise.all([mutTxA?.(), mutTxB?.(), mutTxExtra?.()]);
  }

  // ── Fecha o mês em… (a manchete) ─────────────────────────────────────────
  //
  // ⚠️ SAI DO MESMO `calcularSaldoProjetado` do card da aba Transações e do
  // Relatórios. Três telas respondendo "quanto sobra" com contas diferentes foi
  // o defeito que a gente acabou de corrigir — não vou reintroduzi-lo aqui.
  // ⚠️ FONTE ÚNICA (lib/ainda-vem-mes.ts) com o card da aba Transações e os
  // Relatórios. Antes esta tela montava a lista à mão e contava DUAS VEZES a
  // conta fixa paga antes do vencimento (o valor já tinha saído do saldo e
  // seguia "a pagar" — 23 casos em out/2026) e a parcela de dívida paga
  // adiantada (19); e deixava de fora os lançamentos PENDENTES do mês.
  const restantesDoMes = useMemo(
    () => previstosRestantesDoMes({ recorrencias: recorrencias as any, dividas, faturas: faturas as any }),
    [recorrencias, dividas, faturas],
  );
  const pendentesMes = useMemo(
    () => pendentesDoCaixa((txA as any)?.transacoes, nomesDeCartao(wallets)),
    [txA, wallets],
  );
  const proj = useMemo(
    () => calcularSaldoProjetado(
      contasDoPessoal(wallets).map((w: any) => ({ tipo: w.tipo, saldo: saldoNaBase(w, moedaBase) ?? 0 })),
      itensDoSaldoProjetado(restantesDoMes, pendentesMes),
    ),
    [wallets, restantesDoMes, pendentesMes, moedaBase],
  );
  // ⚠️ A fatura que vence no MÊS SEGUINTE já está no "ainda sai" deste mês
  // (é dinheiro a guardar). Projetada de novo no mês dela, saía DUAS vezes do
  // saldo acumulado — e o "fica no vermelho em…" chegava antes da hora.
  const faturasProjecao = useMemo(() => {
    const noMes0 = new Set(restantesDoMes.filter((r) => r.chave.startsWith('fat:')).map((r) => r.chave.slice(4)));
    return (faturas as FaturaCartao[]).filter((f) => !(noMes0.has(String(f.cartao_id)) && String(f.venc || '').slice(0, 7) > ymHoje));
  }, [faturas, restantesDoMes, ymHoje]);

  const projecao = useMemo<MesProjetado[]>(() => projetarMeses({
    inicio: ymHoje,
    quantidade: MESES_A_FRENTE,
    saldoInicial: saldoHoje,
    recorrencias,
    dividas,
    faturas: faturasProjecao,
    realizado: resumo && offset === 0
      ? { receitas: resumo.receitas || 0, gastos: resumo.gastos || 0 }
      : undefined,
    // ⚠️ SEM ISTO O MÊS 0 CONTAVA O REALIZADO DUAS VEZES: `saldoHoje` já
    // reflete o que entrou e saiu no mês, e a projeção somava por cima. Na
    // tela isso aparecia como a manchete dizendo que o mês fecha em R$ 52,85
    // e a projeção do MESMO mês, logo abaixo, dizendo R$ 154,02.
    restante: { receitas: proj.aReceber, gastos: proj.aPagar },
  }), [ymHoje, saldoHoje, recorrencias, dividas, faturasProjecao, resumo, offset, proj]);

  const vermelho = useMemo(() => primeiroMesNoVermelho(projecao), [projecao]);


  // ── Barras dos gráficos históricos ───────────────────────────────────────
  const barrasHistoricas = useMemo(() => {
    const doAno = (d: any) => (d?.meses || []) as { mes: number; receitas: number; gastos: number; saldo: number }[];
    const todos: { ym: string; receitas: number; gastos: number; saldo: number }[] = [];
    for (const m of doAno(anoAntData)) todos.push({ ym: `${anoRef - 1}-${String(m.mes).padStart(2, '0')}`, ...m });
    for (const m of doAno(anoData))    todos.push({ ym: `${anoRef}-${String(m.mes).padStart(2, '0')}`, ...m });
    // Só até o mês de referência: mês futuro no gráfico "histórico" viria zerado
    // e leria como "você não gastou nada", que é falso.
    const ate = todos.filter((m) => m.ym <= ymRef);

    // ⚠️ E CORTA O QUE VEM ANTES DO PRIMEIRO MÊS COM MOVIMENTO. Quem abriu
    // a conta em julho via abril, maio e junho zerados no gráfico — e mês
    // vazio não lê como "não existe", lê como "não gastei nada", que é uma
    // afirmação. De quebra, os zeros puxavam a média pra baixo.
    const primeiro = ate.findIndex((m) => (m.receitas || 0) > 0 || (m.gastos || 0) > 0);
    return (primeiro < 0 ? ate : ate.slice(primeiro)).slice(-periodo);
  }, [anoData, anoAntData, anoRef, ymRef, periodo]);

  // ⚠️ O MÊS CORRENTE É O ÚNICO QUE SE PARTE EM DOIS, e é essa divisão que
  // dá sentido ao gráfico: mês passado já fechou (tudo realizado) e mês
  // futuro ainda não começou (tudo previsto). Só o mês de hoje tem as duas
  // metades — e é justamente ele que a pessoa está tentando ler.
  //
  // ⚠️ O "previsto" sai do MESMO `proj` da manchete lá em cima. Calcular a
  // parte de cima da barra por outro caminho faria a barra e o número do
  // topo da tela discordarem a três centímetros um do outro.
  const parte = (m: { ym: string }, realizado: number, previsto: number): BarraMes => (
    m.ym === ymHoje
      ? { ym: m.ym, realizado: Math.max(0, realizado), previsto: Math.max(0, previsto) }
      : { ym: m.ym, realizado: Math.max(0, realizado) }
  );

  const barrasReceitas: BarraMes[] = barrasHistoricas.map((m) => parte(m, m.receitas, proj.aReceber));
  const barrasDespesas: BarraMes[] = barrasHistoricas.map((m) => parte(m, m.gastos, proj.aPagar));
  // ⚠️ LIMITE CONHECIDO, herdado: mês em que saiu mais do que entrou vira uma
  // barra VAZIA (o clamp em 0), e barra vazia lê como "não aconteceu nada".
  // Desenhar abaixo do zero pediria um eixo com metade negativa e mudaria os
  // outros três gráficos junto. Enquanto isso, quem dá o número certo é a
  // manchete logo acima, que mostra o valor com sinal.
  const barrasCaixa: BarraMes[] = barrasHistoricas.map(
    (m) => parte(m, m.receitas - m.gastos, proj.aReceber - proj.aPagar),
  );

  // Na projeção o mês 0 já vem com o realizado no lugar da previsão (ver
  // `projetarMeses`), então ele é o único que tem as duas partes. Nos meses
  // seguintes tudo é previsão, e a fatia ESTIMADA (conta de valor variável)
  // ganha listra em vez de virar mais um tom de vermelho.
  const barrasProjecao: BarraMes[] = projecao.map((m, i) => (i === 0
    ? { ym: m.ym, realizado: Math.max(0, m.despesaFirme), previsto: Math.max(0, proj.aPagar) }
    : { ym: m.ym, previsto: Math.max(0, m.despesaFirme + m.despesaEstimada), estimado: m.despesaEstimada }
  ));

  const mesDetalhe = useMemo(
    () => projecao.find((m) => m.ym === mesSel) || null,
    [projecao, mesSel],
  );



  // ── CRUD ─────────────────────────────────────────────────────────────────
  // 'novo' = criando · um item = editando ESSE item · null = fechado.
  const [formTarget, setFormTarget] = useState<'novo' | RecorrenciaForm | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [removendo, setRemovendo]     = useState<string | null>(null);

  async function excluir(id: string) {
    setRemovendo(id);
    try {
      await api.recorrencias.cancelar(id, phone);
      // ⚠️ Revalida em vez de tirar da lista na mão: a mesma recorrência
      // alimenta a projeção, os gráficos e o "fecha o mês em" — sumir da
      // lista com os números velhos ao lado seria o pior dos dois mundos.
      await recarregarRec();
    } finally {
      setRemovendo(null);
      setConfirmando(null);
    }
  }

  // ── A COMPOSIÇÃO DO MÊS ──────────────────────────────────────────────────
  //
  // As linhas que formam o que entra e o que sai. ⚠️ Cada uma leva o `rec`
  // original quando é recorrência: é o que permite editar dali mesmo, sem
  // mandar a pessoa pra outra aba.
  const itemDaRecorrencia = useCallback(
    (r: any, vezes: number, ja = 0): ItemComposicao => {
      // ⚠️ MESMA RECEITA DE ÍCONE DA ABA TRANSAÇÕES. Aqui eu passava um
      // '🔁' fixo como reserva, então toda conta sem logo conhecida (Dentista,
      // Barbeiro) caía no mesmo ícone genérico — enquanto a outra aba, com os
      // MESMOS dados, mostrava o dente e a tesoura. Hoje o tema vem da CATEGORIA e,
      // quando ela é genérica, da descrição.
      // Categoria primeiro, descrição só se ela for genérica (`temaDeContaFixa`).
      const tema = temaDeContaFixa(temaCategoria, r.descricao, r.categoria);
      const emoji = tema.emoji;
      return {
        id: `rec:${r.id}`,
        titulo: r.descricao || r.categoria || 'Conta fixa',
        valor: (Number(r.valor) || 0) * vezes,
        legenda: [
          descreveQuando(r),
          vezes > 1 ? `${vezes}x no mês` : '',
          descreveFim(r.data_fim),
          r.carteira,
        ].filter(Boolean).join(' · '),
        icone: emoji,
        bg: tema.bg,
        cor: tema.color,
        rec: r,
        semAviso: r.lembrete === false,
        grupo: r.valor_variavel ? 'variavel' : 'fixo',
        jaVezes: ja,
        totalVezes: vezes,
      };
    }, [],
  );

  const itemDaDivida = useCallback((d: any): ItemComposicao => ({
    id: `div:${d.id}`,
    titulo: d.titulo || 'Parcela',
    valor: Number(d.valor_parcela) || 0,
    legenda: [
      d.parcelas_total ? `${(d.parcelas_pagas || 0) + 1} de ${d.parcelas_total}` : 'parcela',
      `vence dia ${d.dia_vencimento}`,
      d.credor,
      d.categoria, // categoria da dívida (migration 198), quando escolhida
    ].filter(Boolean).join(' · '),
    icone: '🏦',
    grupo: 'divida',
  }), []);

  const itemDaFatura = useCallback((f: any): ItemComposicao => ({
    id: `fat:${f.cartao_id}`,
    titulo: `Fatura ${f.nome || 'do cartão'}${usaMinhaParte(f) ? ' (sua parte)' : ''}`,
    valor: valorNoPrevisto(f),
    legenda: `vence ${String(f.venc || '').slice(8, 10)}/${String(f.venc || '').slice(5, 7)}`,
    icone: '💳',
    grupo: 'fatura',
    // ⚠️ A pergunta do cliente foi "como ajusto o previsto da fatura quando ela
    // fecha diferente?". No cartão do Open Finance não se ajusta: enquanto o
    // ciclo está aberto o valor é ESTIMATIVA, e quando o banco publica a fatura
    // (`of_bill_id` da competência, migration 118) o sync troca pelo oficial. O
    // selo diz em qual dos dois estados o número está.
    selo: f.of
      ? (cartaoParado(f.cartao_id) ? 'desatualizado' as const : f.of_bill_id ? 'banco' as const : 'estimativa' as const)
      : undefined,
  }), [cartaoParado]);

  // ── AS LINHAS DO MÊS CORRENTE ────────────────────────────────────────────
  //
  // ⚠️ TODAS as linhas, não só as que ainda vêm. A versão anterior listava
  // apenas o que faltava, e o relato foi imediato: "tenho duas receitas fixas
  // e só aparece uma". Some da lista o que já entrou e a pessoa conclui que a
  // conta não está cadastrada. Agora tudo aparece, e o que já aconteceu leva a
  // marca — que é informação, não ruído.
  /** Lançamento PENDENTE do mês como linha das listas (sempre "ainda vem"). */
  const itemDoPendente = useCallback((t: any): ItemComposicao => ({
    id: `tx:${t.id}`,
    titulo: t.observacao || t.categoria || 'Lançamento',
    valor: Number(t.valor) || 0,
    legenda: [fmtDataBR(t.data), t.carteira_nome].filter(Boolean).join(' · '),
    icone: t.tipo === 'Recebimento' ? '💰' : '🧾',
    grupo: 'pendente',
    jaVezes: 0,
    totalVezes: 1,
  } as ItemComposicao), []);

  const fontes = useMemo(() => {
    const doTipo = (tipo: string) => recorrencias
      .filter((r: any) => r.tipo === tipo && Number(r.valor) > 0)
      .map((r: any) => {
        // Várias vezes no mês: cada vez tem estado (GET /recorrencias traz
        // `vezes_no_mes`). A pulada não conta nem no total nem no "já".
        const vezes: Vez[] | null = Array.isArray(r.vezes_no_mes) ? r.vezes_no_mes : null;
        const resumo = vezes ? resumoDasVezes(vezes, r.valor) : null;
        const total = resumo ? resumo.nContam : ocorrenciasNoMes(r, ymHoje);
        // ⚠️ Paga/pulada no mês conta como JÁ (resolvida_no_mes) — antes só a
        // data decidia, e a conta paga antes do vencimento seguia "ainda sai"
        // embaixo de uma manchete que já a tinha descontado.
        const ainda = Math.min(total, vezesAindaNaLista(r));
        return { r, total, ainda, ja: Math.max(0, total - ainda), resumo };
      })
      .filter((x) => x.total > 0)
      .map((x) => {
        const item = itemDaRecorrencia(x.r, x.total, x.ja);
        if (!x.resumo) return item;
        return { ...item, valor: x.resumo.total, progresso: { pago: x.resumo.pago, total: x.resumo.total } };
      });

    // ⚠️ Dívida e fatura entram no MESMO balde dos gastos fixos. Elas já foram
    // um card separado nesta tela, e aí não existia lugar nenhum que
    // respondesse "quanto sai no total deste mês" — que é a pergunta.
    const vai: ItemComposicao[] = [
      ...doTipo('Gasto'),
      ...dividas
        .filter((d: any) => d.status !== 'quitada' && Number(d.valor_parcela) > 0 && d.nos_previstos !== false)
        .map((d: any) => ({
          ...itemDaDivida(d),
          valor: valorDaParcelaEm(d, ymHoje), // com a planilha do banco, o valor deste mês
          // ⚠️ Pelo próximo vencimento (a regra da manchete e do card da
          // dívida): parcela paga ADIANTADA é "já saiu"; atrasada e não paga
          // segue "ainda sai" — a data sozinha errava os dois casos.
          jaVezes: parcelaAindaNoMes(d) ? 0 : 1,
          totalVezes: 1,
        })),
      ...faturas
        .filter((f: any) => valorNoPrevisto(f) > 0.01 && f.nos_previstos !== false)
        .map((f: any) => ({
          ...itemDaFatura(f),
          jaVezes: aindaVemNoMes({
            tipo: 'Gasto' as const, valor: f.restante, dia_vencimento: 0, venc: f.venc,
          }) ? 0 : 1,
          totalVezes: 1,
        })),
    ];

    // Os pendentes do mês entram nas listas como no "ainda sai" da manchete.
    const pend = (pendentesMes as any[]);
    return {
      vem: [...doTipo('Recebimento'), ...pend.filter((t) => t.tipo === 'Recebimento').map(itemDoPendente)],
      vai: [...vai, ...pend.filter((t) => t.tipo === 'Gasto').map(itemDoPendente)],
    };
  }, [recorrencias, dividas, faturas, ymHoje, itemDaRecorrencia, itemDaDivida, itemDaFatura, pendentesMes, itemDoPendente]);

  /**
   * Quanto de uma lista JÁ aconteceu e quanto ainda vem — a divisão da barra.
   *
   * ⚠️ Sai das PRÓPRIAS linhas listadas, não do resumo do mês. É o que impede
   * a barra de contradizer o rodapé do mesmo card, e é proporcional quando a
   * conta é semanal e caiu 2 de 5 vezes.
   */
  const dividir = useCallback((itens: ItemComposicao[]) => {
    let ja = 0;
    let falta = 0;
    for (const i of itens) {
      const total = i.totalVezes || 1;
      const jaN = Math.min(total, i.jaVezes || 0);
      ja += (i.valor / total) * jaN;
      falta += (i.valor / total) * (total - jaN);
    }
    return { ja: Math.round(ja * 100) / 100, falta: Math.round(falta * 100) / 100 };
  }, []);
  /**
   * A composição de UM mês projetado — o card que a aba Projeção mostra.
   *
   * ⚠️ AS REGRAS AQUI TÊM DE SER AS MESMAS DE `projetarMeses`, senão o card
   * soma um valor e a barra do gráfico desenha outro para o mesmo mês:
   * recorrência por `ocorrenciasNoMes`, parcela enquanto `k < restantes`, e
   * fatura SÓ no mês do próprio vencimento (projetar fatura pra frente seria
   * inventar — ela depende de compras que ainda não aconteceram).
   */
  const composicaoDoMes = useCallback((ym: string) => {
    // ⚠️ MÊS CORRENTE: A LISTA SAI DAS MESMAS PEÇAS DO VALOR. O "Ainda sai"
    // é `proj.aPagar` = o que ainda vem (`restantesDoMes`, que sabe o que foi
    // PAGO) + os lançamentos pendentes. A lista vinha de `linhasDoMes`, que
    // lista o mês INTEIRO sem saber de pagamento nem de data — e a conta paga
    // agora há pouco aparecia como "ainda sai" logo abaixo de um total que já
    // não a continha (relato do dono, nov/2026). Mês futuro segue igual.
    if (ym === ymHoje) {
      const desp: ItemComposicao[] = [];
      const rec: ItemComposicao[] = [];
      for (const r of restantesDoMes) {
        const ref: any = r.ref;
        const item = r.chave.startsWith('div:') ? itemDaDivida(ref)
          : r.chave.startsWith('fat:') ? itemDaFatura(ref)
          : itemDaRecorrencia(ref, r.vezes);
        (r.tipo === 'Recebimento' ? rec : desp).push(item);
      }
      for (const t of pendentesMes as any[]) (t.tipo === 'Recebimento' ? rec : desp).push(itemDoPendente(t));
      return {
        blocosDespesa: agrupar(desp, BLOCOS_DESPESA),
        blocosReceita: agrupar(rec, BLOCOS_RECEITA),
        totalDespesas: somaItens(desp),
        totalReceitas: somaItens(rec),
        qtd: desp.length + rec.length,
        aproximado: restantesDoMes.some((r) => r.variavel),
      };
    }

    // ⚠️ AS LINHAS VÊM DE `linhasDoMes`, a MESMA função de onde `projetarMeses`
    // tira a soma. Enquanto isto aqui reimplementava as regras (recorrência por
    // ocorrências, parcela enquanto sobra, fatura só no mês dela), bastava um
    // ajuste em um dos lados pra o card somar um valor embaixo de uma barra
    // desenhada em outro — e o usuário não teria como saber qual está certa.
    const linhas = linhasDoMes({
      ym,
      k: distanciaMeses(ymHoje, ym),
      recorrencias: recorrencias as any,
      dividas: dividas as any,
      faturas: faturas as any,
    });

    const desp: ItemComposicao[] = [];
    const rec: ItemComposicao[] = [];
    for (const l of linhas) {
      if (l.origem === 'divida') { desp.push({ ...itemDaDivida(l.ref), valor: l.valor }); continue; }
      if (l.origem === 'fatura') { desp.push(itemDaFatura(l.ref)); continue; }
      const item = itemDaRecorrencia(l.ref, l.vezes);
      (l.tipo === 'Recebimento' ? rec : desp).push(item);
    }

    return {
      blocosDespesa: agrupar(desp, BLOCOS_DESPESA),
      blocosReceita: agrupar(rec, BLOCOS_RECEITA),
      totalDespesas: somaItens(desp),
      totalReceitas: somaItens(rec),
      qtd: desp.length + rec.length,
      aproximado: linhas.some((l: LinhaMes) => l.estimado),
    };
  }, [recorrencias, dividas, faturas, ymHoje, itemDaRecorrencia, itemDaDivida, itemDaFatura, restantesDoMes, pendentesMes, itemDoPendente]);
  // A composição do mês que a Projeção está exibindo (o tocado no gráfico
  // ou, sem toque, o último da janela).
  const composicaoAlvo = useMemo(() => {
    const ym = (mesDetalhe || projecao[0])?.ym;
    return ym ? composicaoDoMes(ym) : null;
  }, [mesDetalhe, projecao, composicaoDoMes]);
  // ── Patrimônio: passado reconstruído + futuro projetado ──────────────────
  //
  // ⚠️ O PASSADO É RECONSTRUÍDO PRA TRÁS a partir do saldo de HOJE, subtraindo
  // o resultado de cada mês. Não existe histórico de saldo guardado — o que
  // existe é o saldo atual das carteiras e o fluxo de cada mês. É aritmética
  // sobre dado que temos, não estimativa: nada aqui é inventado.
  //
  // ⚠️ Ela PARA no primeiro mês que daria negativo. Antes de a pessoa usar a
  // Sora não há fluxo registrado, então continuar subtraindo produziria um
  // patrimônio negativo que nunca existiu — e o gráfico afirmaria dívida.
  const barrasPatrimonio: BarraMes[] = useMemo(() => {
    const passado: BarraMes[] = [];
    let saldo = proj.saldoHoje;
    const hist = barrasHistoricas.filter((m) => m.ym <= ymHoje);

    for (let i = hist.length - 1; i >= 0; i -= 1) {
      const m = hist[i];
      if (saldo < 0) break;
      passado.unshift(m.ym === ymHoje
        // O mês corrente é o único partido: o que já se tem × o que a
        // projeção acrescenta até o fim dele.
        ? { ym: m.ym, realizado: saldo, previsto: Math.max(0, (projecao[0]?.saldoAcumulado ?? saldo) - saldo) }
        : { ym: m.ym, realizado: saldo });
      saldo -= (Number(m.receitas) || 0) - (Number(m.gastos) || 0);
    }

    const futuro: BarraMes[] = projecao.slice(1).map((m) => ({
      ym: m.ym,
      previsto: Math.max(0, m.saldoAcumulado),
    }));

    return [...passado, ...futuro];
  }, [barrasHistoricas, projecao, proj.saldoHoje, ymHoje]);

  // ── Listas ───────────────────────────────────────────────────────────────
  const receitas = recorrencias.filter((r: any) => r.tipo === 'Recebimento');
  const despesas = recorrencias.filter((r: any) => r.tipo === 'Gasto');

  // ⚠️ OS RETORNOS ANTECIPADOS FICAM AQUI, DEPOIS DE TODOS OS HOOKS (nov/2026).
  // Ficavam no meio do componente, com ~15 hooks (useState do formulário,
  // useMemo/useCallback da composição) DEPOIS deles. Quem abria a aba sem
  // cache (primeira visita, outro aparelho, depois de sair e entrar) via o
  // esqueleto no 1º render e, quando os dados chegavam, o React executava mais
  // hooks do que antes e derrubava a página ("This page couldn't load", erro
  // #310) — reproduzido em produção com uma conta nova. Hook novo entra ACIMA.
  if (carregando) return <SectionSkeleton />;

  if (semSessao) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="max-w-sm text-center">
          <p className="text-base font-semibold text-foreground">Entre para ver seus previstos</p>
          <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">
            Esta aba mostra o que ainda vai entrar e sair da sua conta.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-24 space-y-5">

      {/* ── Seletor de mês ───────────────────────────────────────────────
          ⚠️ A ÚNICA COISA FIXA DA PÁGINA. Tudo o mais que estava aqui — a
          manchete "fecha o mês em", o alerta de furo, o botão de criar — é
          resposta de UMA seção e desceu pra ela. Pendurado no topo, o cartão
          do Caixa aparecia também em Receitas, Despesas e Projeção,
          respondendo uma pergunta que aquelas telas não fazem. */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button" onClick={() => setOffset((o) => o - 1)} aria-label="Mês anterior"
          disabled={aba === 'contas' && offset <= 0}
          className="w-11 h-11 rounded-xl flex items-center justify-center bg-muted/50 hover:bg-muted transition-colors disabled:opacity-30 disabled:pointer-events-none"
          style={{ minHeight: 44, minWidth: 44 }}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="text-base font-bold text-foreground min-w-[10rem] text-center">
          {MESES[mesRef - 1]} {anoRef}
        </span>
        <button
          type="button" onClick={() => setOffset((o) => o + 1)} aria-label="Próximo mês"
          disabled={aba === 'contas' && offset >= CONTAS_MAX_MESES}
          className="w-11 h-11 rounded-xl flex items-center justify-center bg-muted/50 hover:bg-muted transition-colors disabled:opacity-30 disabled:pointer-events-none"
          style={{ minHeight: 44, minWidth: 44 }}
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* ⚠️ SÓ QUANDO NÃO HÁ NENHUMA CONTA FIXA. Sem elas a projeção é uma
          linha reta em cima do saldo de hoje — tecnicamente correta e inútil,
          e nada na tela explica por quê. */}
      {!carregando && recorrencias.length === 0 && (
        <DicaSemFixos onCadastrar={() => setFormTarget('novo')} />
      )}

      {formTarget && (
        <FormRecorrencia
          phone={phone}
          contas={wallets}
          editItem={formTarget === 'novo' ? null : formTarget}
          onCancel={() => setFormTarget(null)}
          onSaved={() => { setFormTarget(null); recarregarRec(); }}
          onVerExtrato={() => { setFormTarget(null); setAba('extrato'); }}
        />
      )}

      {/* ── Sub-abas ───────────────────────────────────────────────────────
          Rolagem horizontal só nelas, nunca na página. */}
      <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0" role="tablist">
        {([
          ['projecao', 'Projeção', LineChart],
          // Contas a pagar e a receber do mês (pedido de cliente, nov/2026).
          ['contas',   'Contas',   ClipboardList],
          ['receitas', 'Receitas', TrendingUp],
          ['despesas', 'Despesas', TrendingDown],
          ['caixa',    'Caixa',    Wallet],
          // ⚠️ ENTRA COMO ABA ADICIONAL, nunca substituindo nenhuma das 4.
          // Quem usa Projeção/Receitas/Despesas/Caixa hoje não sente diferença.
          ['extrato',  'Extrato',  ListOrdered],
        ] as const).map(([id, label, Icone]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => {
              setAba(id); setMesSel(null);
              // Contas só navega do mês atual pra frente (o atrasado já aparece no atual).
              if (id === 'contas') setOffset((o) => Math.min(CONTAS_MAX_MESES, Math.max(0, o)));
            }}
            className={`inline-flex items-center gap-1.5 px-4 h-11 rounded-2xl text-[13.5px] font-bold whitespace-nowrap transition-colors ${
              aba === id ? 'bg-primary text-white' : 'bg-muted/50 text-muted-foreground hover:text-foreground'
            }`}
            style={{ minHeight: 44 }}
          >
            <Icone size={14} /> {label}
          </button>
        ))}
      </div>
      {/* ── Conteúdo ───────────────────────────────────────────────────── */}
      {dialogoConferir}
      {aba === 'contas' ? (
        <ContasDoMes
          phone={phone}
          offset={offset}
          onVoltarMesAtual={() => setOffset(0)}
          userId={user?.id ?? null}
          recorrencias={recorrencias as any[]}
          dividas={dividas as any[]}
          wallets={wallets}
          faturasAtuais={faturas as FaturaCartao[]}
          faturasBrutas={((fatData as any)?.faturas || []) as FaturaCartao[]}
          carteirasBanco={carteirasBanco}
          contasPagamento={contasPagamento}
          onAcaoFixa={acaoExtrato}
          ocupado={quitandoRec}
          erro={erroAcaoExtrato}
          onNovaConta={() => setFormTarget('novo')}
          onMudou={() => { void Promise.all([mutDiv?.(), mutFat?.(), mutWal?.(), recarregarRec(), mutTxA?.()]); }}
        />
      ) : aba === 'extrato' ? (
        <ExtratoFuturo
          dados={dadosExtrato}
          carteiras={carteirasDebito}
          carteirasBanco={carteirasBanco}
          abrirNovo={abrirNovoPrevisto}
          carteiraAtiva={carteiraExtrato}
          onCarteira={setCarteiraExtrato}
          periodo={periodoExtrato}
          ate={ateExtrato}
          onPeriodo={setPeriodoExtrato}
          contasPagamento={contasPagamento}
          onContaFatura={definirContaFatura}
          onContaDivida={definirContaDivida}
          erroContaFatura={erroContaFatura || erroAcaoExtrato}
          onAcao={acaoExtrato}
          ocupado={quitandoRec}
          pendencias={pendencias}
          onPagarPendencia={pagarPendencia}
          onPularPendencia={pularPendencia}
          onNovoPrevisto={novoPrevistoAvulso}
          baixaAutomatica={!!(cfgData as any)?.baixa_automatica}
          onBaixaAutomatica={temOpenFinance ? alternarBaixaAuto : undefined}
        />
      ) : aba === 'projecao' ? (
        <SecaoProjecao
          projecao={projecao}
          barras={barrasPatrimonio}
          mesSel={mesSel}
          onSelecionar={setMesSel}
          detalhe={mesDetalhe}
          saldoHoje={proj.saldoHoje}
          ymHoje={ymHoje}
          vermelho={vermelho}
          composicao={composicaoAlvo}
          onEditar={setFormTarget}
          onExcluir={excluir}
          confirmando={confirmando}
          onConfirmar={setConfirmando}
          removendo={removendo}
        />
      ) : aba === 'caixa' ? (
        <SecaoCaixa
          barras={barrasCaixa}
          periodo={periodo}
          onPeriodo={setPeriodo}
          mesSel={mesSel}
          onSelecionar={setMesSel}
          ymHoje={ymHoje}
          ymRef={ymRef}
          proj={proj}
          resumo={resumo}
          blocosSaida={agrupar(fontes.vai, BLOCOS_DESPESA)}
          blocosEntrada={agrupar(fontes.vem, BLOCOS_RECEITA)}
          totalSaida={somaItens(fontes.vai)}
          totalEntrada={somaItens(fontes.vem)}
          divisaoSaida={dividir(fontes.vai)}
          divisaoEntrada={dividir(fontes.vem)}
          aproximado={fontes.vai.some((i) => i.grupo === 'variavel')}
          onEditar={setFormTarget}
          onNovo={() => setFormTarget('novo')}
          onExcluir={excluir}
          confirmando={confirmando}
          onConfirmar={setConfirmando}
          removendo={removendo}
        />
      ) : (
        <SecaoHistorica
          aba={aba}
          barras={aba === 'receitas' ? barrasReceitas : barrasDespesas}
          periodo={periodo}
          onPeriodo={setPeriodo}
          mesSel={mesSel}
          onSelecionar={setMesSel}
          ymRef={ymRef}
          ymHoje={ymHoje}
          blocos={aba === 'receitas'
            ? agrupar(fontes.vem, BLOCOS_RECEITA)
            : agrupar(fontes.vai, BLOCOS_DESPESA)}
          divisao={dividir(aba === 'receitas' ? fontes.vem : fontes.vai)}
          total={somaItens(aba === 'receitas' ? fontes.vem : fontes.vai)}
          aproximado={(aba === 'receitas' ? fontes.vem : fontes.vai).some((i) => i.grupo === 'variavel')}
          onEditar={setFormTarget}
          onNovo={() => setFormTarget('novo')}
          onExcluir={excluir}
          confirmando={confirmando}
          onConfirmar={setConfirmando}
          removendo={removendo}
        />
      )}

      {/* Considerar ou não a fatura de cada cartão — nas abas que SOMAM a
          fatura (Projeção, Caixa e Extrato). A fatura de fora segue listada,
          desligada: é ela que deixa voltar atrás. */}
      {(aba === 'projecao' || aba === 'caixa' || aba === 'extrato') && (
        <FaturasNaPrevisao
          faturas={faturas as any}
          ocupado={mexendoFatura}
          erro={erroFatura}
          onAlternar={alternarFatura}
          onMinhaParte={(id, minha) => mudarFatura(id, { previstos_minha_parte: minha })}
        />
      )}
    </div>
  );
}

/**
 * Dica de primeiro uso: sem conta fixa cadastrada, não há o que projetar.
 *
 * ⚠️ FLUTUA ACIMA DO "+" GLOBAL, não ao lado dele. A barra do celular tem 62px
 * e o botão "+" flutua a 76px do fundo, com 48px de altura — qualquer coisa
 * abaixo de ~124px ou fica atrás da barra (e vira intocável) ou cobre o "+".
 * É a mesma regra que já custou quatro toasts inalcançáveis neste app.
 *
 * ⚠️ z-40, não mais: modal (z-50) e o formulário (z-70) precisam cobri-la. Uma
 * dica que fica por cima do que a pessoa abriu deixa de ser dica.
 */
function DicaSemFixos({ onCadastrar }: { onCadastrar: () => void }) {
  const CHAVE = 'sora-previstos-dica-fixos';
  // Começa escondida e só aparece depois de ler o storage: renderizar e sumir
  // seria uma piscada em quem já dispensou.
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    try { setVisivel(localStorage.getItem(CHAVE) !== '1'); } catch { setVisivel(true); }
  }, []);

  if (!visivel) return null;

  const fechar = () => {
    setVisivel(false);
    try { localStorage.setItem(CHAVE, '1'); } catch { /* modo privado */ }
  };

  return (
    <div
      role="status"
      className="fixed z-40 inset-x-4 md:inset-x-auto md:right-6 md:w-[23rem]
                 motion-safe:animate-[slide-up_400ms_cubic-bezier(0.22,1,0.36,1)_both]"
      style={{
        // Acima da barra (62px) E do "+" (76px + 48px de altura).
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 8.5rem)',
      }}
    >
      <div className="card rounded-2xl border border-border/60 shadow-xl p-4 backdrop-blur-xl"
           style={{ background: 'hsl(var(--bg-card) / 0.97)' }}>
        <div className="flex items-start gap-3">
          <span
            className="w-9 h-9 rounded-xl grid place-items-center flex-shrink-0"
            style={{ background: `color-mix(in srgb, ${ROXO} 13%, transparent)` }}
          >
            <Sparkles size={16} style={{ color: ROXO }} aria-hidden />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-foreground leading-tight">
              Falta o principal: suas contas fixas
            </p>
            <p className="text-[12.5px] text-muted-foreground mt-1 leading-relaxed">
              Cadastre o que se repete todo mês — aluguel, assinaturas, salário — nas
              abas <strong className="text-foreground/80">Receitas</strong> e
              {' '}<strong className="text-foreground/80">Despesas</strong>. É com elas que a
              Sora calcula quanto vai sobrar nos próximos meses.
            </p>
            <button
              type="button"
              onClick={() => { onCadastrar(); fechar(); }}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 rounded-xl text-[13px] font-bold
                         text-white transition-transform motion-safe:active:scale-[0.97]"
              style={{ height: 40, background: `linear-gradient(135deg, ${ROXO}, #6d28d9)` }}
            >
              <Plus size={14} /> Cadastrar a primeira
            </button>
          </div>

          {/* Alvo de 44px: o X é pequeno, a área de toque não pode ser. */}
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar dica"
            className="flex-shrink-0 -mr-1.5 -mt-1.5 grid place-items-center rounded-xl
                       text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
            style={{ width: 44, height: 44 }}
          >
            <X size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Peças compartilhadas ───────────────────────────────────────────────── */

/** Pílulas de período — as mesmas em toda seção que tem gráfico histórico. */
function FiltroPeriodo({ periodo, onPeriodo }: any) {
  return (
    <div className="flex gap-1 p-1 rounded-2xl bg-muted/50 flex-shrink-0">
      {PERIODOS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onPeriodo(p.id)}
          aria-pressed={periodo === p.id}
          className={`px-2.5 h-9 rounded-xl text-[12px] font-bold transition-colors ${
            periodo === p.id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
          }`}
          style={{ minHeight: 36 }}
        >
          {p.id === 12 ? '1 ano' : `${p.id}m`}
        </button>
      ))}
    </div>
  );
}

/**
 * Ação principal da aba.
 *
 * ⚠️ Botão COM RÓTULO, no topo da seção — nunca um FAB no canto inferior
 * direito: ali mora o "+" global da barra do celular, e dois botões redondos no
 * mesmo canto já geraram o relato "o + aparece duplicado" (CLAUDE.md).
 *
 * ⚠️ Ele NÃO fica no cabeçalho da página. Em Projeção não há o que criar, e um
 * botão fixo ali prometeria uma ação que aquela seção não tem.
 */
function BotaoNovo({ onNovo, rotulo = 'Nova conta fixa' }: any) {
  return (
    <button
      type="button"
      onClick={onNovo}
      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 rounded-2xl
                 text-sm font-bold text-white shadow-sm transition-all duration-200
                 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.99]"
      style={{ height: 48, background: 'linear-gradient(135deg, hsl(var(--primary)), #3FA85A)' }}
    >
      <Plus size={16} /> {rotulo}
    </button>
  );
}

/**
 * Cabeçalho dos cards de composição — total, contagem, o botão de abrir e a
 * barra realizado × previsto.
 */
function CabecalhoFluxo({
  titulo, total, legenda, aberto, onToggle,
  realizado, previsto, cor, rotuloRealizado, rotuloPrevisto,
}: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const temBarra = realizado !== undefined && previsto !== undefined
    && (Number(realizado) || 0) + (Number(previsto) || 0) > 0;
  return (
    <>
      <p className="px-5 pt-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        {titulo}
      </p>

      <button
        type="button"
        onClick={onToggle}
        aria-expanded={aberto}
        className="w-full px-5 pt-2 pb-4 text-left transition-colors hover:bg-muted/25
                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-2xl font-bold tabular tracking-tight text-foreground leading-none">
              {fmt(total)}
            </p>
            <p className="text-[12px] text-muted-foreground mt-1.5">{legenda}</p>
          </div>
          <ChevronDown
            size={18}
            className={`flex-shrink-0 text-muted-foreground transition-transform duration-200 ${aberto ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </div>

        {/* ⚠️ A BARRA MORA AQUI, não embaixo do gráfico. Ela responde "quanto
            disto já aconteceu" — pergunta sobre ESTA lista, não sobre o
            histórico de doze meses. Embaixo do gráfico, lia como legenda dele. */}
        {temBarra && (
          <div className="mt-3.5">
            <BarraDividida
              realizado={Number(realizado) || 0}
              previsto={Number(previsto) || 0}
              cor={cor}
              rotuloRealizado={rotuloRealizado}
              rotuloPrevisto={rotuloPrevisto}
            />
          </div>
        )}
      </button>
    </>
  );
}

/** Uma linha da composição. Vira botão quando dá pra editar. */
function LinhaComposicao({
  item, idx, cor, sinal, onEditar, onExcluir, confirmando, onConfirmar, removendo,
}: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  // ⚠️ Só recorrência abre o formulário. Parcela de dívida e fatura de cartão
  // têm campos que ele não tem (nº de parcelas, credor, juros) — abrir o de
  // conta fixa pra elas ofereceria salvar um objeto que não é o delas.
  const editavel = !!item.rec && !!onEditar;
  // "já veio" · "2 de 5 já" · nada, quando ainda não aconteceu nenhuma vez.
  const total = item.totalVezes || 1;
  const ja = Math.min(total, item.jaVezes || 0);
  // Várias vezes no mês com algo pago: "R$ 40,00 pagos" ao lado do total da
  // linha (R$ 80,00) diz mais que "1 de 2".
  const marcaJa = item.progresso && item.progresso.pago > 0
    ? (item.progresso.pago >= item.progresso.total ? 'pago' : `${fmt(item.progresso.pago)} pagos`)
    : ja <= 0 ? null : (ja >= total ? 'já' : `${ja} de ${total}`);
  const confirmandoEste = confirmando === item.id;
  const saindo = removendo === item.id;
  const Tag: any = editavel ? 'button' : 'div';

  return (
    <li
      className="relative motion-safe:animate-[fade-in_320ms_ease-out_both]"
      style={{ animationDelay: `${Math.min(idx * 30, 180)}ms`, opacity: saindo ? 0.45 : undefined }}
    >
      <div className="flex items-center gap-2 pl-2 pr-2 sm:pr-3">
        {/* ⚠️ A LINHA INTEIRA abre a edição. Um lápis de 16px como único alvo
            obrigaria mira fina no celular — a regra é não exigir toque preciso.
            O ícone fica como PISTA de que dá pra editar. */}
        <Tag
          {...(editavel ? {
            type: 'button',
            onClick: () => onEditar(item.rec),
            'aria-label': `Editar ${item.titulo}`,
          } : {})}
          className={`group min-w-0 flex-1 flex items-center gap-3 px-3 py-3 rounded-xl text-left ${
            editavel
              ? 'transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
              : ''
          }`}
          style={{ minHeight: 56 }}
        >
          <CategoriaIcon
            nome={item.titulo}
            icone={item.icone || '🔁'}
            size={34}
            bg={item.bg}
            color={item.cor}
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="min-w-0 truncate text-sm font-semibold text-foreground">{item.titulo}</span>
              {/* ⚠️ Ícone + rótulo acessível, nunca só a cor: "não te aviso" é
                  informação, e quem não distingue tom precisa dela também. */}
              {item.semAviso && (
                <BellOff size={11} className="flex-shrink-0 text-muted-foreground" aria-label="sem aviso" />
              )}
              {/* ⚠️ Chip de texto, não só uma cor mais fraca: "isto já
                  aconteceu" é informação, e apagar a linha pra dizê-la a
                  faria parecer desligada. */}
              {marcaJa && (
                <span className="flex-shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground">
                  {marcaJa}
                </span>
              )}
            </span>
            {/* Selo da fatura na linha da legenda, não ao lado do título: lá ele
                disputaria espaço com o nome do cartão e o truncaria no celular.
                Ícone + texto, nunca só cor. */}
            <span className="flex items-center gap-1.5 min-w-0">
              {item.selo && (
                <span
                  className={`flex-shrink-0 inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-px rounded-md ${
                    item.selo === 'banco'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : item.selo === 'desatualizado'
                        ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                  title={item.selo === 'banco'
                    ? 'O banco já fechou esta fatura: é o valor oficial.'
                    : item.selo === 'desatualizado'
                      ? 'Este cartão ficou preso numa conexão antiga: o valor parou de atualizar. Reconecte em Open Finance autorizando o cartão.'
                      : 'Fatura em aberto: o valor muda até o banco fechar, e a Sora troca pelo oficial sozinha.'}
                >
                  {item.selo === 'banco'
                    ? <BadgeCheck size={10} aria-hidden />
                    : <CircleDashed size={10} aria-hidden />}
                  {item.selo === 'banco' ? 'Fechada pelo banco' : item.selo === 'desatualizado' ? 'Desatualizado' : 'Estimativa'}
                </span>
              )}
              <span className="min-w-0 text-[11px] text-muted-foreground truncate">
                {item.legenda}
              </span>
            </span>
          </span>
          <span className="text-sm font-bold tabular whitespace-nowrap" style={{ color: cor }}>
            {sinal}{fmt(item.valor)}
          </span>
          {editavel && (
            <Pencil
              size={13}
              className="flex-shrink-0 text-muted-foreground/45 transition-colors group-hover:text-muted-foreground"
              aria-hidden
            />
          )}
        </Tag>

        {/* ⚠️ Excluir NÃO é ícone escondido em hover: no celular não existe
            hover, e a ação simplesmente não existiria. */}
        {editavel && onExcluir && (
          <button
            type="button"
            onClick={() => onConfirmar?.(confirmandoEste ? null : item.id)}
            aria-label={`Excluir ${item.titulo}`}
            aria-expanded={confirmandoEste}
            className={`flex-shrink-0 grid place-items-center rounded-xl transition-colors ${
              confirmandoEste ? 'text-red-500 bg-red-500/10' : 'text-muted-foreground/50 hover:text-red-500 hover:bg-red-500/10'
            }`}
            style={{ width: 44, height: 44 }}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>

      {confirmandoEste && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 -mt-1 motion-safe:animate-[fade-in_180ms_ease-out]">
          <p className="text-xs text-muted-foreground flex-1 min-w-[9rem]" role="status">
            Parar de prever <strong className="text-foreground">{item.titulo}</strong>?
            {' '}Os lançamentos já feitos ficam.
          </p>
          <button
            type="button"
            onClick={() => onExcluir?.(item.rec?.id || item.id)}
            disabled={saindo}
            className="inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-bold
                       text-white bg-red-500 hover:bg-red-600 transition-colors disabled:opacity-50"
            style={{ height: 40 }}
          >
            {saindo ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
            Excluir
          </button>
          <button
            type="button"
            onClick={() => onConfirmar?.(null)}
            className="px-3.5 rounded-xl text-xs font-semibold text-muted-foreground
                       hover:text-foreground hover:bg-muted/60 transition-colors"
            style={{ height: 40 }}
          >
            Manter
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * O card de composição do mês — UM card, com blocos separados dentro.
 *
 * ⚠️ ESTE É O PONTO. Gastos fixos, dívidas e faturas são a MESMA pergunta ("o
 * que sai deste mês") e por isso vivem no mesmo card, separados por faixa e
 * somados no fim — exatamente como no card "Previstos do mês" da aba
 * Transações. Antes eu tinha posto as parcelas e as faturas num card à parte, e
 * aí não existia lugar nenhum na tela que respondesse "quanto sai no total".
 */
function CardComposicao({
  titulo, secoes, legenda, aberturaPadrao = false,
  realizado, previsto, cor, rotuloRealizado, rotuloPrevisto,
  totalCabecalho, vazio,
  onEditar, onExcluir, confirmando, onConfirmar, removendo,
}: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const [aberto, setAberto] = useState(!!aberturaPadrao);
  const vazias = secoes.every((s: any) => s.blocos.every((b: any) => b.itens.length === 0));

  return (
    <section className="card rounded-2xl overflow-hidden">
      <CabecalhoFluxo
        titulo={titulo}
        total={totalCabecalho}
        legenda={legenda}
        aberto={aberto}
        onToggle={() => setAberto((v: boolean) => !v)}
        realizado={realizado}
        previsto={previsto}
        cor={cor}
        rotuloRealizado={rotuloRealizado}
        rotuloPrevisto={rotuloPrevisto}
      />

      {aberto && (
        <div className="border-t border-border/50 motion-safe:animate-[fade-in_200ms_ease-out]">
          {vazias ? (
            <p className="px-5 py-5 text-xs text-muted-foreground text-center">{vazio}</p>
          ) : (
            secoes.map((secao: any) => (
              <div key={secao.key}>
                {secao.blocos.filter((b: any) => b.itens.length > 0).map((bloco: any, bi: number) => (
                  <div key={bloco.key}>
                    {/* Faixa do bloco. A borda só a partir do segundo — a
                        primeira já tem a do cabeçalho logo acima. */}
                    <p className={`px-5 pt-4 pb-1 text-[11px] font-bold uppercase tracking-widest
                                   text-muted-foreground flex items-center gap-2 flex-wrap
                                   ${bi > 0 || secao.key !== secoes[0].key ? 'border-t border-border/50' : ''}`}>
                      {bloco.label}
                      {bloco.hint && (
                        <span className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-muted-foreground/70">
                          <CircleDashed size={11} /> {bloco.hint}
                        </span>
                      )}
                    </p>
                    <ul className="divide-y divide-border/50">
                      {bloco.itens.map((item: any, idx: number) => (
                        <LinhaComposicao
                          key={item.id}
                          item={item}
                          idx={idx}
                          cor={secao.cor}
                          sinal={secao.sinal}
                          {...{ onEditar, onExcluir, confirmando, onConfirmar, removendo }}
                        />
                      ))}
                    </ul>
                  </div>
                ))}

                {/* ⚠️ O TOTAL DA SEÇÃO — o número que faltava. Sem ele, o card
                    lista dez linhas e deixa a soma por conta do usuário. */}
                {secao.total && secao.total.valor > 0 && (
                  <div
                    className="px-5 py-3 border-t border-border/50 flex items-center justify-between gap-3"
                    style={{ background: 'hsl(var(--bg-muted) / 0.4)' }}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                      {secao.total.label}
                    </p>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums" style={{ color: secao.cor }}>
                        {secao.total.aproximado ? '≈ ' : ''}{secao.sinal}{fmt(secao.total.valor)}
                      </p>
                      {secao.total.nota && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">{secao.total.nota}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}

/* ── Seções históricas (Receitas · Despesas) ─────────────────────────────── */

function SecaoHistorica({
  aba, barras, periodo, onPeriodo, mesSel, onSelecionar, ymRef, ymHoje,
  blocos, divisao, total, aproximado,
  onEditar, onNovo, onExcluir, confirmando, onConfirmar, removendo,
}: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const cor = aba === 'receitas' ? VERDE : VERMELHO;

  // O mês em foco é o tocado no gráfico; sem toque, o do seletor do topo.
  const foco: BarraMes | undefined = barras.find((b: BarraMes) => b.ym === (mesSel || ymRef))
    || barras[barras.length - 1];
  const realizadoFoco = foco?.realizado || 0;
  const previstoFoco = foco?.previsto || 0;

  // ⚠️ MÉDIA SÓ DOS MESES COM MOVIMENTO. Somar e dividir por 6 quando três deles
  // são zero (conta nova, ou período que pega meses antes do cadastro) devolve
  // metade do gasto real e a pessoa acha que está gastando pouco.
  const comValor = barras.filter((b: BarraMes) => ((b.realizado || 0) + (b.previsto || 0)) > 0);
  const media = comValor.length
    ? comValor.reduce((s: number, b: BarraMes) => s + (b.realizado || 0) + (b.previsto || 0), 0) / comValor.length
    : 0;

  const ehHoje = foco?.ym === ymHoje;
  const Icone = aba === 'receitas' ? Banknote : ShoppingCart;
  const verbo = aba === 'receitas' ? 'Recebido' : 'Gasto';
  const [anoFoco, mesFoco] = String(foco?.ym || ymRef).split('-').map(Number);

  const temAlgo = blocos.some((b: any) => b.itens.length > 0);

  return (
    <div className="space-y-5 animate-[fade-in_300ms_ease-out]">
      <BotaoNovo onNovo={onNovo} />

      <section className="card rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {/* Manchete no formato "assunto → número": o título diz DE QUE mês é
                o valor logo abaixo. */}
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
              <Icone size={12} className="flex-shrink-0" />
              {verbo} em {MESES[mesFoco - 1]} {anoFoco}
            </p>
            <div className="flex items-baseline gap-2 flex-wrap mt-1">
              <p className="text-[28px] sm:text-3xl font-bold tabular tracking-tight leading-none text-foreground">
                {fmt(realizadoFoco)}
              </p>
              {/* ⚠️ O previsto vem AO LADO do realizado, não somado a ele: o que
                  já saiu é fato e o que falta é estimativa, e um total único
                  apaga a diferença bem no número mais visível da tela. */}
              {previstoFoco > 0 && (
                <p className="text-sm font-bold tabular leading-none" style={{ color: cor }}>
                  +{fmt(previstoFoco)} previsto
                </p>
              )}
            </div>
          </div>
          <FiltroPeriodo periodo={periodo} onPeriodo={onPeriodo} />
        </div>

        <GraficoMeses
          barras={barras}
          cor={cor}
          selecionado={mesSel}
          onSelecionar={onSelecionar}
          titulo={`${verbo} · ${barras.length} ${barras.length === 1 ? 'mês' : 'meses'}`}
          rotuloRealizado={aba === 'receitas' ? 'recebido' : 'gasto'}
          rotuloPrevisto="previsto"
          divisorApos={ehHoje ? undefined : ymHoje}
          destaque={foco?.ym}
          rotuloAcessivel={`${aba} nos últimos ${barras.length} meses`}
        />

        <div className="flex items-center justify-between gap-3 mt-4 flex-wrap">
          <p className="text-[11.5px] text-muted-foreground">
            média <strong className="font-bold text-foreground tabular-nums">{fmt(media)}</strong>/mês
            {comValor.length !== barras.length ? ' nos meses com movimento' : ''}
          </p>
          <p className="text-[11px] text-muted-foreground/70">Toque numa barra</p>
        </div>
      </section>

      {/* ⚠️ Vazio com AÇÃO. "Nada por aqui" é um beco sem saída: quem chega nesta
          aba sem nenhuma conta fixa é exatamente quem mais precisa cadastrar
          uma, e o botão do topo pode já ter rolado. */}
      {!temAlgo && (
        <section className="card rounded-2xl p-6 text-center">
          <p className="text-sm font-bold text-foreground">
            {aba === 'receitas' ? 'Nenhuma receita fixa ainda' : 'Nenhuma conta fixa ainda'}
          </p>
          <p className="text-xs text-muted-foreground mt-1.5 max-w-xs mx-auto leading-relaxed">
            {aba === 'receitas'
              ? 'Cadastre salário, aluguel recebido ou qualquer entrada que se repita — a projeção passa a contar com ela.'
              : 'Cadastre aluguel, assinaturas, IPVA, e conecte suas dívidas e cartões — a Sora passa a saber quanto do mês já está comprometido.'}
          </p>
          <div className="mt-4 flex justify-center"><BotaoNovo onNovo={onNovo} /></div>
        </section>
      )}

      {temAlgo && (
        <CardComposicao
          titulo={aba === 'receitas' ? 'De onde o dinheiro vem' : 'Para onde o dinheiro vai'}
          totalCabecalho={total}
          legenda={`${blocos.reduce((s: number, b: any) => s + b.itens.length, 0)} ${
            aba === 'receitas' ? 'fontes' : 'linhas'
          } neste mês`}
          realizado={divisao.ja}
          previsto={divisao.falta}
          cor={cor}
          rotuloRealizado={aba === 'receitas' ? 'já entrou' : 'já saiu'}
          rotuloPrevisto={aba === 'receitas' ? 'ainda entra' : 'ainda sai'}
          secoes={[{
            key: 'mes',
            cor,
            sinal: aba === 'receitas' ? '+' : '−',
            blocos,
            total: {
              label: aba === 'receitas' ? 'Total do mês' : 'Total do mês',
              valor: total,
              aproximado,
            },
          }]}
          vazio="Nada previsto para este mês."
          {...{ onEditar, onExcluir, confirmando, onConfirmar, removendo }}
        />
      )}
    </div>
  );
}

/* ── Caixa ──────────────────────────────────────────────────────────────── */

function SecaoCaixa({
  barras, periodo, onPeriodo, mesSel, onSelecionar, ymHoje, ymRef,
  proj, resumo, offset, onMes,
  blocosSaida, blocosEntrada, totalSaida, totalEntrada, divisaoSaida, divisaoEntrada, aproximado,
  onEditar, onNovo, onExcluir, confirmando, onConfirmar, removendo,
}: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const [anoRef, mesRef] = ymRef.split('-').map(Number);

  return (
    <div className="space-y-5 animate-[fade-in_300ms_ease-out]">
      {/* ── Manchete ──────────────────────────────────────────────────────
          ⚠️ ELA É DAQUI, não do topo da página. "Fecha o mês em" é a resposta
          da seção CAIXA; em Receitas, Despesas e Projeção ela ficava pendurada
          respondendo uma pergunta que aquelas telas não fazem. No topo da
          página sobra só o seletor de mês, que vale pra todas. */}
      <section className="card rounded-3xl p-5 sm:p-6 relative overflow-hidden">
        <div
          className="absolute -top-16 -right-16 w-48 h-48 rounded-full opacity-40 pointer-events-none"
          style={{ background: 'radial-gradient(circle, hsl(var(--primary) / .22) 0%, transparent 70%)' }}
          aria-hidden
        />
        <div className="relative">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Fecha o mês em
          </p>
          <p className={`text-4xl font-bold tabular tracking-tight mt-1 ${
            proj.projetado >= 0 ? 'text-foreground' : 'text-red-500'
          }`}>
            {fmt(proj.projetado)}
          </p>
          {/* A conta escrita, pra o número não precisar de fé. */}
          <p className="text-[11px] text-muted-foreground mt-1.5">
            {fmt(proj.saldoHoje)} hoje + {fmt(proj.aReceber)} a entrar − {fmt(proj.aPagar)} a sair
            {proj.aproximado && ' · aproximado'}
          </p>

          <div className="grid grid-cols-2 gap-3 mt-5">
            <div className="rounded-2xl p-3.5 bg-muted/30">
              <p className="text-[10px] font-bold uppercase tracking-widest text-green-600 dark:text-green-400 flex items-center gap-1.5">
                <TrendingUp size={11} /> Entrou
              </p>
              <p className="text-lg font-bold tabular mt-1">{fmt(resumo?.receitas || 0)}</p>
              <p className="text-[11px] text-muted-foreground">+{fmt(proj.aReceber)} a entrar</p>
            </div>
            <div className="rounded-2xl p-3.5 bg-muted/30">
              <p className="text-[10px] font-bold uppercase tracking-widest text-red-500 flex items-center gap-1.5">
                <TrendingDown size={11} /> Saiu
              </p>
              <p className="text-lg font-bold tabular mt-1">{fmt(resumo?.gastos || 0)}</p>
              <p className="text-[11px] text-muted-foreground">+{fmt(proj.aPagar)} a sair</p>
            </div>
          </div>
        </div>
      </section>

      <BotaoNovo onNovo={onNovo} />

      <section className="card rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
              <Wallet size={12} className="flex-shrink-0" /> Fluxo de caixa
            </p>
            <p className="text-[12.5px] text-muted-foreground mt-1 leading-relaxed">
              Quanto sobrou em cada mês — o que entrou menos o que saiu.
            </p>
          </div>
          <FiltroPeriodo periodo={periodo} onPeriodo={onPeriodo} />
        </div>

        <GraficoMeses
          barras={barras}
          cor={ROXO}
          selecionado={mesSel}
          onSelecionar={onSelecionar}
          titulo={`Sobrou · ${barras.length} ${barras.length === 1 ? 'mês' : 'meses'}`}
          rotuloRealizado="sobrou"
          rotuloPrevisto="previsto"
          divisorApos={barras.some((b: BarraMes) => b.ym === ymHoje) ? ymHoje : undefined}
          destaque={ymHoje}
          rotuloAcessivel={`Fluxo de caixa dos últimos ${barras.length} meses`}
        />
      </section>

      {/* ⚠️ SAÍDAS PRIMEIRO. É a lista que a pessoa consegue mexer hoje: cortar
          uma assinatura é decisão de agora, arrumar mais receita não é. */}
      <CardComposicao
        titulo="Para onde o dinheiro vai"
        totalCabecalho={totalSaida}
        legenda={`${blocosSaida.reduce((s: number, b: any) => s + b.itens.length, 0)} linhas neste mês`}
        realizado={divisaoSaida.ja}
        previsto={divisaoSaida.falta}
        cor={VERMELHO}
        rotuloRealizado="já saiu"
        rotuloPrevisto="ainda sai"
        secoes={[{
          key: 'saidas', cor: VERMELHO, sinal: '−', blocos: blocosSaida,
          total: { label: 'Total do mês', valor: totalSaida, aproximado },
        }]}
        vazio="Nenhuma saída prevista para este mês."
        {...{ onEditar, onExcluir, confirmando, onConfirmar, removendo }}
      />

      <CardComposicao
        titulo="De onde o dinheiro vem"
        totalCabecalho={totalEntrada}
        legenda={`${blocosEntrada.reduce((s: number, b: any) => s + b.itens.length, 0)} fontes neste mês`}
        realizado={divisaoEntrada.ja}
        previsto={divisaoEntrada.falta}
        cor={VERDE}
        rotuloRealizado="já entrou"
        rotuloPrevisto="ainda entra"
        secoes={[{
          key: 'entradas', cor: VERDE, sinal: '+', blocos: blocosEntrada,
          total: { label: 'Total do mês', valor: totalEntrada },
        }]}
        vazio="Nenhuma entrada prevista para este mês."
        {...{ onEditar, onExcluir, confirmando, onConfirmar, removendo }}
      />
    </div>
  );
}

/* ── Projeção ───────────────────────────────────────────────────────────── */

function SecaoProjecao({
  projecao, barras, mesSel, onSelecionar, detalhe, saldoHoje, ymHoje, vermelho,
  composicao, onEditar, confirmando, onConfirmar, removendo, onExcluir,
}: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const eventos = projecao.flatMap((m: MesProjetado) =>
    m.eventos.map((e: any) => ({ ...e, ym: m.ym })));

  // ⚠️ SEM SELEÇÃO, O MÊS EM FOCO É O CORRENTE — não o último da janela. A
  // versão anterior abria a aba já mostrando fevereiro de 2027, seis meses à
  // frente, como se fosse o assunto. Quem entra em Projeção quer ver onde
  // está e então caminhar pra frente.
  const alvo: MesProjetado | undefined = detalhe || projecao[0];
  const [anoAlvo, mesAlvo] = String(alvo?.ym || ymHoje).split('-').map(Number);

  return (
    <div className="space-y-5 animate-[fade-in_300ms_ease-out]">
      {/* ⚠️ O ALERTA É DAQUI. Ele fala do FUTURO ("seu caixa fica negativo em
          dezembro"), que é o assunto desta seção — no topo da página aparecia
          também em Receitas e Despesas, onde ninguém está olhando pra frente. */}
      {vermelho && (
        <div
          className="rounded-2xl p-4 flex items-start gap-3"
          style={{
            background: 'color-mix(in srgb, #ef4444 10%, transparent)',
            border: '1px solid color-mix(in srgb, #ef4444 30%, transparent)',
          }}
          role="status"
        >
          <AlertTriangle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground">
              Seu caixa fica negativo em {MESES[Number(vermelho.ym.split('-')[1]) - 1].toLowerCase()}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
              Projeção de {fmt(vermelho.saldoAcumulado)} mantendo o ritmo atual de contas fixas e parcelas.
            </p>
          </div>
        </div>
      )}

      <section className="card rounded-3xl p-5">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
          <TrendingUp size={12} className="flex-shrink-0" /> Patrimônio hoje
        </p>
        <p className="text-[28px] sm:text-3xl font-bold tabular tracking-tight leading-none text-foreground mt-1">
          {fmt(saldoHoje)}
        </p>
        {alvo && (
          <p className="text-[12.5px] text-muted-foreground mt-1.5">
            projetado para {MESES[mesAlvo - 1].toLowerCase()} &apos;{String(anoAlvo).slice(2)}:{' '}
            <strong className="font-bold tabular" style={{ color: ROXO }}>{fmt(alvo.saldoAcumulado)}</strong>
          </p>
        )}

        <div className="mt-4">
          <GraficoMeses
            barras={barras}
            cor={ROXO}
            selecionado={mesSel}
            onSelecionar={onSelecionar}
            titulo={`Patrimônio · ${barras.length} ${barras.length === 1 ? 'mês' : 'meses'}`}
            rotuloRealizado="realizado"
            rotuloPrevisto="previsto"
            divisorApos={ymHoje}
            destaque={ymHoje}
            linhaReferencia={saldoHoje}
            rotuloAcessivel={`Patrimônio ao longo de ${barras.length} meses`}
          />

          {/* ⚠️ A amostra da linha é INLINE, não um item de flex: em flex com
              `flex-wrap` ela ganhava a primeira linha só pra si e ficava
              parecendo um tracinho solto no meio do card. */}
          <p className="text-[11px] text-muted-foreground mt-3 leading-relaxed">
            <span
              className="inline-block w-5 align-middle mr-1.5"
              style={{ borderTop: `1.5px dashed color-mix(in srgb, ${ROXO} 70%, transparent)` }}
              aria-hidden
            />
            a tracejada marca o patrimônio de hoje — o que passa dela é o que a
            projeção acrescenta.
          </p>
        </div>
      </section>

      {alvo && (
        <VisaoDoMes
          mes={alvo}
          ymHoje={ymHoje}
          composicao={composicao}
          onEditar={onEditar}
        />
      )}

      {/* ⚠️ A LINHA DO TEMPO É O MIOLO DA ABA. Um gráfico de barras quase iguais
          não informa nada; o que muda decisão é "em dezembro a parcela do sofá
          acaba e sobram R$ 200 por mês". */}
      {eventos.length > 0 && (
        <section className="card rounded-2xl overflow-hidden">
          <p className="px-5 pt-4 pb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            O que muda pela frente
          </p>
          <ul className="divide-y divide-border/50">
            {eventos.map((e: any, i: number) => (
              <li key={`${e.ym}-${i}`} className="px-5 py-3.5 flex items-center gap-3">
                <span className="w-12 flex-shrink-0 text-center">
                  <span className="block text-[10px] uppercase tracking-wider text-muted-foreground leading-none">
                    {MESES[Number(e.ym.split('-')[1]) - 1].slice(0, 3)}
                  </span>
                  <span className="block text-[11px] font-bold text-foreground tabular">
                    {e.ym.split('-')[0].slice(2)}
                  </span>
                </span>
                <span className="min-w-0 flex-1 text-sm text-foreground">{e.texto}</span>
                <span className={`text-sm font-bold tabular whitespace-nowrap ${
                  e.efeito >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'
                }`}>
                  {e.efeito >= 0 ? '+' : '−'}{fmt(Math.abs(e.efeito))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * O mês projetado, linha a linha — e cada linha abre no que a compõe.
 *
 * ⚠️ ESTE CARD SUBSTITUIU UM SEGUNDO CARD "o que compõe X" que ficava logo
 * abaixo. Eram dois cards mostrando o mesmo mês com os mesmos números, um com o
 * resumo e o outro com a lista — a pessoa tinha de casar os dois de cabeça.
 * Agora Receitas e Despesas ABREM na própria linha do total delas.
 */
function VisaoDoMes({ mes, ymHoje, composicao, onEditar }: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const [aberto, setAberto] = useState<'receitas' | 'despesas' | null>(null);
  const [ano, m] = mes.ym.split('-').map(Number);
  const emCurso = mes.ym === ymHoje;

  const receitas = mes.receitaFirme + mes.receitaEstimada;
  const despesas = mes.despesaFirme + mes.despesaEstimada;
  // Quanto das receitas as despesas comem. `null` quando não há receita — 0% e
  // "sem receita" são coisas diferentes, e mostrar 0% mentiria.
  const pct = receitas > 0 ? Math.round((despesas / receitas) * 100) : null;

  return (
    <section className="card rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
        <p className="text-base font-bold text-foreground">{MESES[m - 1]} de {ano}</p>
        <span
          className="text-[11px] font-bold px-2.5 h-7 inline-flex items-center rounded-full"
          style={{
            background: `color-mix(in srgb, ${emCurso ? VERDE : ROXO} 12%, transparent)`,
            color: emCurso ? VERDE : ROXO,
          }}
        >
          {emCurso ? 'em aberto' : 'previsto'}
        </span>
      </div>

      <div className="divide-y divide-border/50 border-t border-border/50">
        <Linha
          Icone={ClipboardList}
          rotulo={emCurso ? 'Saldo hoje' : 'Saldo inicial'}
          extra={emCurso ? 'o que você tem agora nas contas' : undefined}
          valor={fmt(mes.saldoInicial)}
          corValor="text-foreground"
        />

        <div>
          <Linha
            Icone={ArrowDownToLine}
            rotulo={emCurso ? 'Ainda entra' : 'Receitas'}
            extra={emCurso ? undefined : (receitas > 0 ? '100%' : undefined)}
            valor={`+${fmt(receitas)}`}
            corValor="text-green-600 dark:text-green-400"
            corIcone={VERDE}
            aberto={aberto === 'receitas'}
            onToggle={() => setAberto((v) => (v === 'receitas' ? null : 'receitas'))}
          />
          {aberto === 'receitas' && (
            <Detalhe
              blocos={composicao?.blocosReceita || []}
              cor={VERDE}
              sinal="+"
              // ⚠️ Só no mês CORRENTE existe metade realizada. Em mês futuro
              // nada aconteceu ainda, e a lista sozinha soma o total.
              emCurso={emCurso}
              onEditar={onEditar}
            />
          )}
        </div>

        <div>
          <Linha
            Icone={ArrowUpFromLine}
            rotulo={emCurso ? 'Ainda sai' : 'Despesas'}
            extra={emCurso ? undefined : (pct !== null ? `${pct}% das receitas` : undefined)}
            valor={`−${fmt(despesas)}`}
            corValor="text-red-500"
            corIcone={VERMELHO}
            aberto={aberto === 'despesas'}
            onToggle={() => setAberto((v) => (v === 'despesas' ? null : 'despesas'))}
          />
          {aberto === 'despesas' && (
            <Detalhe
              blocos={composicao?.blocosDespesa || []}
              cor={VERMELHO}
              sinal="−"
              emCurso={emCurso}
              onEditar={onEditar}
            />
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-border/50">
        <p className="text-sm font-bold text-foreground">Saldo projetado</p>
        <p className={`text-lg font-bold tabular ${mes.saldoAcumulado >= 0 ? 'text-foreground' : 'text-red-500'}`}>
          {fmt(mes.saldoAcumulado)}
        </p>
      </div>

      {mes.aproximado && (
        <p className="px-5 pb-4 -mt-2 text-[11px] text-muted-foreground">
          Contém conta de valor variável — o número é aproximado.
        </p>
      )}
    </section>
  );
}

/**
 * O que compõe uma linha da Visão do mês.
 *
 * ⚠️ SÓ O QUE AINDA VEM, E É POR ISSO QUE A CONTA FECHA. Duas tentativas
 * anteriores misturaram o que já aconteceu com o que falta, e as duas
 * quebraram pelo mesmo motivo: a COMPRA NO CARTÃO está nos dois lados. Ela é
 * transação no dia em que acontece (nasce `pago=true`) e também compõe a
 * fatura em aberto, que é o que ainda vai sair da conta.
 *
 * Primeiro eu tapei a diferença com uma linha "Outros lançamentos" — uma sobra
 * calculada, sem definição, que ainda por cima ia a NEGATIVO com conta fixa em
 * modo "só prever". Depois exibi as duas metades lado a lado, e aí a fatura
 * apareceu inteira duas vezes: R$ 1.041,05 em cima de R$ 1.345,29 que já a
 * continham.
 *
 * Não é erro de valor, é de base contábil: `realizado` é despesa por
 * COMPETÊNCIA (a compra é despesa quando acontece) e a fatura é saída de CAIXA
 * (o dinheiro sai quando ela é paga). Somar as duas não tem conserto por
 * ajuste — só separando. Este card responde uma pergunta de caixa ("com que
 * saldo o mês fecha"), então aqui mora o que ainda sai. O que já aconteceu é o
 * assunto das abas Caixa e Despesas, que o mostram com a base certa.
 */
function Detalhe({ blocos, cor, sinal, emCurso, onEditar }: any) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  // ⚠️ Só a parte que AINDA vem. Uma conta semanal que caiu 2 de 5 vezes entra
  // aqui com as 3 que faltam — as 2 já estão dentro do realizado acima.
  const restante = (i: any) => {
    const total = i.totalVezes || 1;
    const ja = Math.min(total, i.jaVezes || 0);
    return (Number(i.valor) || 0) / total * (total - ja);
  };

  const comFuturo = blocos
    .map((b: any) => ({ ...b, itens: b.itens.filter((i: any) => restante(i) > 0.005) }))
    .filter((b: any) => b.itens.length > 0);

  if (!comFuturo.length) {
    return (
      <p className="px-5 pb-3 pl-14 text-[12px] text-muted-foreground">
        {emCurso ? 'Nada mais previsto até o fim do mês.' : 'Nada neste mês.'}
      </p>
    );
  }

  return (
    <div className="bg-muted/25 motion-safe:animate-[fade-in_200ms_ease-out]">
      {/* ⚠️ UMA LINHA, NÃO UMA LISTA. O que já aconteceu são TODAS as transações
          do mês — inclusive as avulsas, que não têm nada a ver com conta fixa.
          Detalhar isso aqui seria refazer a aba Transações dentro de um card de
          projeção; o número basta, e ele tem definição exata. */}

      {comFuturo.map((bloco: any, bi: number) => (
        <div key={bloco.key} className={bi > 0 ? 'border-t border-border/40' : ''}>
          <p className="pl-14 pr-5 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            {bloco.label}
          </p>
          <ul>
            {bloco.itens.map((i: any) => {
              const editavel = !!i.rec && !!onEditar;
              const Tag: any = editavel ? 'button' : 'div';
              const total = i.totalVezes || 1;
              const ja = Math.min(total, i.jaVezes || 0);
              return (
                <li key={i.id}>
                  <Tag
                    {...(editavel ? {
                      type: 'button',
                      onClick: () => onEditar(i.rec),
                      'aria-label': `Editar ${i.titulo}`,
                    } : {})}
                    className={`w-full flex items-center gap-2 pl-14 pr-5 py-2 text-left ${
                      editavel ? 'transition-colors hover:bg-muted/50 cursor-pointer' : ''
                    }`}
                    style={{ minHeight: 40 }}
                  >
                    <span className="min-w-0 flex-1 text-[13px] text-foreground truncate">
                      {i.titulo}
                      {/* Semanal que já caiu parte das vezes: o valor aqui é só
                          o que falta, e a marca diz por quê. */}
                      {ja > 0 && ja < total && (
                        <span className="ml-1.5 text-[10px] font-bold text-muted-foreground">
                          faltam {total - ja} de {total}
                        </span>
                      )}
                    </span>
                    <span className="text-[13px] font-bold tabular whitespace-nowrap" style={{ color: cor }}>
                      {sinal}{fmt(restante(i))}
                    </span>
                  </Tag>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Uma linha da Visão do mês. Vira botão só quando há o que abrir. */
function Linha({ Icone, rotulo, extra, valor, corValor, corIcone, aberto, onToggle }: any) {
  const Tag: any = onToggle ? 'button' : 'div';
  return (
    <Tag
      {...(onToggle ? { type: 'button', onClick: onToggle, 'aria-expanded': aberto } : {})}
      className={`w-full flex items-center gap-3 px-5 py-3.5 text-left ${
        onToggle ? 'transition-colors hover:bg-muted/30 cursor-pointer' : ''
      }`}
      style={{ minHeight: 56 }}
    >
      {/* ⚠️ O chevron ocupa lugar fixo mesmo quando não há o que abrir: sem
          isso, as linhas com e sem detalhe desalinham e a coluna de valores
          ganha um degrau. */}
      <span className="w-4 flex-shrink-0">
        {onToggle && (
          <ChevronDown
            size={16}
            className={`text-muted-foreground transition-transform duration-200 ${aberto ? 'rotate-180' : '-rotate-90'}`}
            aria-hidden
          />
        )}
      </span>
      <span
        className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `color-mix(in srgb, ${corIcone || 'hsl(var(--muted-foreground))'} 12%, transparent)` }}
      >
        <Icone size={16} style={{ color: corIcone || 'hsl(var(--muted-foreground))' }} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground truncate">{rotulo}</span>
        {extra && <span className="block text-[11px] text-muted-foreground">{extra}</span>}
      </span>
      <span className={`text-sm font-bold tabular whitespace-nowrap ${corValor}`}>{valor}</span>
    </Tag>
  );
}
