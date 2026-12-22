'use client';

import { useAvatarMembros } from '@/lib/useAvatarMembros';
import { useState, useMemo, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@/contexts/AuthContext';
import { humorPorFinancas } from '@/components/relatorios/BaleiaHumor';
import { api, type FaturaCartao } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { useApi } from '@/lib/useApi';
import { nomeCategoria } from '@/lib/categorias';
import AvatarMembro from '@/components/ui/AvatarMembro';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import ValorAuto from '@/components/ui/ValorAuto';
// Conta em moeda estrangeira (migration 144): `saldo_brl` vem pronto do
// backend. O fallback pra `saldo` mantem tudo certo antes da migration e em
// payload antigo no cache do SWR, onde `saldo` ja e BRL.
import { faturaNaBase, saldoNaBase } from '@/lib/moeda';
import { fmtDataBR } from '@/lib/data-br';
import { calcularSaldoProjetado } from '@/lib/saldo-projetado';
import { contasDoPessoal } from '@/lib/conta-empresa';
import { previstosRestantesDoMes } from '@/lib/ainda-vem-mes';
import {
  FileDown, TrendingUp, TrendingDown, Wallet, BarChart3, ArrowUpRight, ArrowDownRight,
  RefreshCw, CheckCircle2, ClipboardList, Activity, CalendarClock, Target, AlertTriangle,
  Gauge, CalendarRange, Sparkles, Plus, Trash2, PiggyBank, Lock, Wand2, Pencil, CircleDashed,
} from 'lucide-react';
import { useFmt } from '@/lib/valores-ocultos';
import BotaoOlhoValores from '@/components/ui/BotaoOlhoValores';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { parseNumeroDigitado } from '@/lib/formato-br';
import { useTemaCategoria } from '@/contexts/CategoriasUserContext';
import { useEhAppIos } from '@/lib/useOrigem';
import { usoDosLimites } from '@/lib/uso-limites';
import { hojeSP } from '@/lib/ciclo-fatura';
import VisaoDoMes, { type VisaoProps } from '@/components/relatorios/visao/VisaoDoMes';
import Papel from '@/components/relatorios/visao/Papel';
import type { ComprometidoMes } from '@/lib/relatorio-mes';
import SeletorMes from '@/components/relatorios/visao/SeletorMes';
import { useTemMarca } from '@/contexts/MarcasCustomContext';
// recharts sob demanda: os gráficos (e o CategoryDonut, que também usa recharts)
// saem do bundle inicial. Skeleton com altura própria pra não gerar CLS.
const skel = (h: number) => () => <div className="w-full rounded-xl bg-muted/40 animate-pulse" style={{ height: h }} role="status" aria-label="Carregando gráfico" />;
const GraficoFluxo        = dynamic(() => import('./Graficos').then(m => m.GraficoFluxo),        { ssr: false, loading: skel(340) });
const GraficoComparativo  = dynamic(() => import('./Graficos').then(m => m.GraficoComparativo),  { ssr: false, loading: skel(260) });
const GraficoPlanejamento = dynamic(() => import('./Graficos').then(m => m.GraficoPlanejamento),  { ssr: false, loading: skel(330) });

const BRAND       = 'hsl(var(--primary))';
const RED         = '#ef4444';
const BLUE        = '#3b82f6';

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MESES_CURTO = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

type Tab    = 'graficos' | 'pendentes' | 'fluxo' | 'planejamento';

/** Hoje em fuso LOCAL. `toISOString()` é UTC e depois das 21h no Brasil já
 *  devolve o dia seguinte — uma conta que vence hoje apareceria como atrasada. */
const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/** Situação de um lançamento pendente. Atraso NUNCA é só a cor: vem escrito. */
function situacaoPendente(iso: string) {
  const dia = String(iso || '').slice(0, 10);
  const hoje = hojeISO();
  if (!dia) return null;
  const d = Math.round(
    (new Date(dia + 'T12:00:00').getTime() - new Date(hoje + 'T12:00:00').getTime()) / 86400000,
  );
  if (d < -1) return { txt: `atrasado há ${Math.abs(d)} dias`, cor: '#ef4444', alerta: true };
  if (d === -1) return { txt: 'atrasado 1 dia',                cor: '#ef4444', alerta: true };
  if (d === 0)  return { txt: 'vence hoje',                    cor: '#f97316', alerta: true };
  if (d === 1)  return { txt: 'vence amanhã',                  cor: '#eab308', alerta: false };
  if (d <= 7)   return { txt: `em ${d} dias`,                  cor: '#eab308', alerta: false };
  return { txt: `em ${d} dias`, cor: 'hsl(var(--muted-foreground))', alerta: false };
}

/** Conta que só acontece em alguns meses do ano (IPVA, IPTU, Natal). */
type ContaSazonal = { id: string; nome: string; valor: number; mes: number };

/** Ajuste manual por mês. Só guarda o que foi mexido — o resto segue automático. */
type Ajustes = Record<number, { receita?: number; despesa?: number }>;

// Atalhos do lançamento sazonal — os que quase todo mundo tem, no mês certo.
const SAZONAIS_SUGERIDAS = [
  { nome: 'IPVA', mes: 0 }, { nome: 'IPTU', mes: 1 }, { nome: 'Material escolar', mes: 1 },
  { nome: 'Seguro do carro', mes: 5 }, { nome: 'Férias', mes: 11 }, { nome: 'Natal', mes: 11 },
];

// ─────────────────────────────────────────────────────────────
// TOOLTIP PERSONALIZADO
// ─────────────────────────────────────────────────────────────
// CustomTooltip foi pra app/relatorios/Graficos.tsx (junto dos gráficos) — se
// ficasse aqui, o type de <Tooltip content> puxaria recharts de volta pra página.

// ─────────────────────────────────────────────────────────────
// PÁGINA
// ─────────────────────────────────────────────────────────────
export default function RelatoriosClient({ phoneInicial, initialData }: { phoneInicial?: string; initialData?: any } = {}) {
  const fmtCru = useDinheiro();
  const moedaBase = useMoedaBase();
  const fmt = useFmt(fmtCru);
  const { phone: authPhone, perfil } = useAuth();
  const phone = authPhone || phoneInicial || ''; // SSR: phone do servidor até hidratar
  const hoje = new Date();

  const [tab,      setTab]      = useState<Tab>('graficos');
  const [ano,      setAno]      = useState(hoje.getFullYear());
  const [mes,      setMes]      = useState(hoje.getMonth());

  // Gestão compartilhada: filtro por membro do grupo ('todos' | user_id).
  const [membroFiltro, setMembroFiltro] = useState('todos');
  const compartilhado = !/pessoal/i.test(((perfil?.grupo_ativo as any)?.nome) || '');
  const grupoId = (perfil?.grupo_ativo as any)?.id as string | undefined;
  const criadoPorParam = membroFiltro !== 'todos' ? membroFiltro : undefined;

  const mesRef = `${ano}-${String(mes + 1).padStart(2, '0')}`;
  // ⚠️ O dado do servidor é do MÊS DE ABERTURA e sem filtro. Como `fallback` de
  // qualquer chave, ele aparecia por um instante com o nome de outro mês.
  const [mesAbertura] = useState(mesRef);
  const inicial = mesRef === mesAbertura && !criadoPorParam ? initialData : undefined;

  // Dados via SWR — revisita/troca de mês instantânea (cache em memória).
  const { data: rData, isValidating: refreshing, mutate: mR } =
    useApi(phone ? chave.resumo(phone, mesRef, criadoPorParam) : null, () => api.transacoes.resumo(phone, mesRef, { criado_por: criadoPorParam }), { fallbackData: inicial?.resumo });
  // Comparação justa, composição, previsão e os seis meses (services/analiseMes.js).
  const { data: analise, error: erroAnalise, mutate: mA } =
    useApi(phone && tab === 'graficos' ? chave.analise(phone, mesRef, criadoPorParam) : null,
      () => api.transacoes.analise(phone, mesRef, { criado_por: criadoPorParam }), { portao: false });
  // O que já sai da conta no mês que vem (pedido do Breno, dez/2026). Só no mês
  // em curso e sem filtro de membro: as contas e faturas são do grupo todo.
  const ymHojeRel = hojeSP().slice(0, 7);
  const mesQueVem = (() => { const [Y, M] = ymHojeRel.split('-').map(Number); return M === 12 ? `${Y + 1}-01` : `${Y}-${String(M + 1).padStart(2, '0')}`; })();
  const verComprometido = tab === 'graficos' && mesRef === ymHojeRel && !criadoPorParam;
  const { data: comprometido, error: erroComprometido } =
    useApi(phone && verComprometido ? chave.comprometido(phone, mesQueVem) : null,
      () => api.transacoes.comprometido(phone, mesQueVem), { portao: false });
  const { data: tData, mutate: mT } =
    useApi(phone ? chave.transacoes(phone, { mes: mesRef, limit: 500, criadoPor: criadoPorParam }) : null, () => api.transacoes.listar(phone, { mes: mesRef, limit: 500, criado_por: criadoPorParam }), { fallbackData: inicial?.txs });
  const { data: wData, mutate: mW } =
    useApi(phone ? chave.wallets(phone) : null, () => api.wallets.listar(phone), { fallbackData: initialData?.wallets });
  const { data: cData, mutate: mC } =
    useApi(phone ? chave.categorias(phone) : null, () => api.categorias.listar(phone), { fallbackData: initialData?.cats });
  // Membros do grupo (só em gestão compartilhada) — pro seletor de membro.
  const { data: membrosData } =
    useApi(compartilhado && grupoId ? chave.membros(grupoId) : null, () => api.grupos.membros(grupoId!));
  const membros: any[] = Array.isArray(membrosData) ? membrosData : [];
  // ⚠️ A foto de quem lançou sai DAQUI, não da transação. Embutida na linha,
  // ela era baixada uma vez por transação (base64) e estourou a cota de egress
  // do Supabase — ver `lib/useAvatarMembros.ts`. O hook reaproveita a mesma
  // rota de membros que a linha acima já usa.
  const avatares = useAvatarMembros(grupoId, compartilhado);

  // ── O QUE FALTAVA NA ABA DE PENDENTES ──────────────────────────────────
  //
  // RELATO: "não mostra nenhuma receita a receber e nenhum gasto a pagar,
  // sendo que tenho várias contas a pagar em previstos e conta a receber
  // amanhã". A aba não estava quebrada — ela respondia OUTRA pergunta.
  //
  // "Pendente" aqui sempre significou `transacoes` com `pago = false`. Só que
  // conta fixa em modo "não lançar" NÃO CRIA TRANSAÇÃO NENHUMA (é o desenho:
  // ver jobs/index.js — o modo existe pra quem tem Open Finance e recebe a
  // cobrança real pelo banco). Medido na conta do relato: 8 recorrências
  // ativas, TODAS em `nao_lancar` — daí a tela vazia com o card "Previstos do
  // mês" cheio, na aba ao lado.
  //
  // Duas telas do mesmo app respondendo diferente à mesma pergunta lê como
  // bug mesmo quando cada uma está certa isolada. Agora esta aba soma as duas
  // fontes, com a MESMA regra do card (`aindaVemNoMes`, lib/saldo-projetado).
  //
  // ⚠️ Só busca na aba de pendentes (key null nas outras): as demais abas não
  // usam nada disso, e a chamada extra sairia de graça no caminho do LCP.
  const ehPendentes = tab === 'pendentes';
  const { data: recData } = useApi(
    phone && ehPendentes ? chave.recorrencias(phone) : null, () => api.recorrencias.listar(phone));
  const { data: divData } = useApi(
    phone && ehPendentes ? chave.dividas(phone) : null, () => api.dividas.listar(phone));
  const { data: fatData } = useApi(
    phone && ehPendentes ? chave.faturas(phone, 0) : null, () => api.wallets.faturas(phone, 0));

  // Os 12 meses REAIS do ano — alimentam o gráfico de fluxo E a média/projeção.
  // Não busca na aba de pendentes, que não usa nada disso. Como a key do SWR é
  // a mesma nas duas abas, trocar entre elas não refaz a chamada.
  const { data: anualData } = useApi(
    phone && (tab === 'fluxo' || tab === 'planejamento') ? chave.anual(phone, ano, criadoPorParam) : null,
    () => api.transacoes.anual(phone, ano, { criado_por: criadoPorParam }),
  );

  // Limites por categoria do mês (mesma fonte da aba Categorias).
  const { data: limitesData } = useApi(
    phone ? chave.limites(phone, mesRef) : null,
    () => api.limites.listar(phone, mesRef),
  );

  /* ── Contas sazonais do planejamento ───────────────────────────────────
     O único pedaço do plano que a pessoa digita: IPVA, IPTU, Natal. O
     histórico não tem como saber que janeiro tem IPVA se o app só existe
     desde maio.

     ⚠️ MESMA CHAVE da página /planejamento, e o resto do objeto é preservado
     ao salvar — as duas telas coexistem e quem já lançou o IPVA por lá não
     perde nada aqui. Ainda é localStorage (por aparelho); levar pro banco
     precisa de migration e fica pra uma próxima. */
  const [sazonais, setSazonais] = useState<ContaSazonal[]>([]);
  // Ajustes manuais por mês: { 9: { receita: 8000 } }. Guardar SÓ o que foi
  // mexido (e não os 12 meses) é o que permite o valor automático continuar
  // valendo — e continuar mudando — em tudo que a pessoa não tocou.
  const [ajustes, setAjustes] = useState<Ajustes>({});
  const chavePlano = `sora_planejamento_${(perfil as any)?.id || 'anon'}_${ano}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(chavePlano);
      const obj = raw ? JSON.parse(raw) : {};
      setSazonais(obj.contas ?? []);

      // ⚠️ IMPORTA O QUE FOI DIGITADO NA PÁGINA /planejamento ANTIGA.
      // Ela guardava `meses: [{receita, despesa}, …]` na MESMA chave. Como
      // aquela tela saiu do menu, quem tinha preenchido os 12 meses à mão
      // perderia o trabalho sem isto — os valores viram ajustes manuais aqui,
      // que é exatamente o que eles são.
      // Só roda quando ainda não há ajuste nenhum: depois disso o que vale é o
      // desta tela, e reimportar apagaria edição nova por cima.
      const jaTem = obj.ajustes && Object.keys(obj.ajustes).length > 0;
      if (!jaTem && Array.isArray(obj.meses)) {
        const importados: Ajustes = {};
        obj.meses.forEach((m: any, i: number) => {
          const doMes: { receita?: number; despesa?: number } = {};
          if (m?.receita > 0) doMes.receita = m.receita;
          if (m?.despesa > 0) doMes.despesa = m.despesa;
          if (Object.keys(doMes).length) importados[i] = doMes;
        });
        if (Object.keys(importados).length) {
          setAjustes(importados);
          const atual = raw ? JSON.parse(raw) : {};
          localStorage.setItem(chavePlano, JSON.stringify({ ...atual, ajustes: importados }));
          return;
        }
      }
      setAjustes(obj.ajustes ?? {});
    } catch { setSazonais([]); setAjustes({}); }
  }, [chavePlano]);

  /** Grava preservando o resto do objeto — a página /planejamento antiga usa a
   *  MESMA chave e guarda `meses` ali. */
  const gravarPlano = useCallback((patch: { contas?: ContaSazonal[]; ajustes?: Ajustes }) => {
    try {
      const raw = localStorage.getItem(chavePlano);
      const atual = raw ? JSON.parse(raw) : {};
      localStorage.setItem(chavePlano, JSON.stringify({ ...atual, ...patch }));
    } catch { /* modo privado / quota */ }
  }, [chavePlano]);

  const salvarSazonais = useCallback((novas: ContaSazonal[]) => {
    setSazonais(novas);
    gravarPlano({ contas: novas });
  }, [gravarPlano]);

  /** `valor === null` remove o ajuste e o mês volta ao automático. */
  const ajustarMes = useCallback((mesIx: number, campo: 'receita' | 'despesa', valor: number | null) => {
    setAjustes(prev => {
      const doMes = { ...(prev[mesIx] || {}) };
      if (valor === null) delete doMes[campo];
      else doMes[campo] = valor;
      const novo = { ...prev };
      // Mês sem nenhum campo ajustado sai do objeto — assim `qtdAjustes` conta
      // o que a pessoa realmente mexeu, e não chaves vazias esquecidas.
      if (Object.keys(doMes).length === 0) delete novo[mesIx];
      else novo[mesIx] = doMes;
      gravarPlano({ ajustes: novo });
      return novo;
    });
  }, [gravarPlano]);

  /** Preenchimento rápido: aplica uma média manual em TODO mês ainda aberto. */
  const preencherAberto = useCallback((rec: number | null, des: number | null, linhas: any[]) => {
    setAjustes(prev => {
      const novo = { ...prev };
      for (const l of linhas) {
        // ⚠️ Só mês que AINDA VEM. Editar um mês passado é escolha deliberada,
        // card a card; uma média jogada por cima de tudo apagaria em massa o
        // que a pessoa preencheu à mão do histórico dela.
        if (l.estado === 'realizado') continue;
        const doMes = { ...(novo[l.i] || {}) };
        if (rec !== null) doMes.receita = rec;
        if (des !== null) doMes.despesa = des;
        if (Object.keys(doMes).length) novo[l.i] = doMes;
      }
      gravarPlano({ ajustes: novo });
      return novo;
    });
  }, [gravarPlano]);

  const limparAjustes = useCallback(() => {
    setAjustes({});
    gravarPlano({ ajustes: {} });
  }, [gravarPlano]);

  const resumo: any       = (rData as any)    ?? { receitas: 0, gastos: 0, por_categoria: [], por_membro: [] };
  const txs: any[]        = (tData as any)?.transacoes ?? [];
  const wallets: any[]    = (wData as any) ?? [];
  const categorias: any[] = (cData as any) ?? [];
  const carregar = useCallback(() => Promise.all([mR(), mA(), mT(), mW(), mC()]), [mR, mA, mT, mW, mC]);

  // ── Métricas derivadas ─────────────────────────────────────
  const saldoBanco  = contasDoPessoal(wallets).filter(w => w.tipo !== 'Crédito').reduce((s, w) => s + (saldoNaBase(w, moedaBase) ?? 0), 0);

  // Humor da baleia: com receita lançada → taxa de economia; sem receita →
  // quanto do saldo disponível do banco já foi gasto no mês (fica triste se
  // passar do saldo).
  const humorBaleia = humorPorFinancas({
    receitas:   resumo?.receitas || 0,
    gastos:     resumo?.gastos || 0,
    saldoBanco,
  });

  // ── Pendentes ──────────────────────────────────────────────
  //
  // ⚠️ ORDENA POR DATA CRESCENTE, o contrário da lista de transações. Ali o
  // mais recente vem primeiro porque é o que acabou de acontecer; aqui o que
  // importa é o mais ANTIGO — ele é o mais atrasado, o que já devia ter sido
  // pago. Com a ordem herdada (mais novo no topo), a conta vencida há duas
  // semanas ficava no fim da lista.
  // ⚠️ GASTO EM CARTÃO NÃO É PENDENTE INDIVIDUAL, e este é o filtro que mais
  // muda a tela. A compra no crédito entra na FATURA, e quem se paga é a
  // fatura — listar cada parcela como "despesa a pagar" pede pra pessoa
  // resolver duas vezes a mesma coisa.
  //
  // Pior: `normalizeTxCartao` grava `pago: !(data > hoje)` pra parcela ainda
  // não cobrada contar como prevista. Isso é verdade NO DIA em que a linha é
  // escrita — e como o sync nunca reescreve linha existente, quando a data
  // passa o `pago=false` fica lá pra sempre. Medido na base: das 1.000
  // transações com `pago=false`, **969 são de cartão**, e 204 já venceram,
  // somando R$ 21.433,88 de falso pendente.
  //
  // A migration 141 limpa o histórico; este filtro impede que volte.
  const nomesCartao = useMemo(
    () => new Set(wallets.filter(w => w.tipo === 'Crédito')
      .map(w => String(w.nome || '').trim().toLowerCase())),
    [wallets],
  );
  const pendentes = useMemo(
    () => txs
      .filter(t => !t.pago)
      .filter(t => !nomesCartao.has(String(t.carteira_nome || t.wallet_nome || '').trim().toLowerCase()))
      // ⚠️ "[Previsto]" NÃO é filtrado aqui, e isso é decisão. O previsto de
      // conta VARIÁVEL (luz, água) é pendente de verdade — falta a pessoa
      // confirmar o valor real. Quem não deveria existir é só o previsto de
      // recorrência em modo "não lançar", e esse a migration 141 apaga na
      // origem. Filtrar por prefixo aqui esconderia os dois.
      .slice()
      .sort((a, b) => String(a.data || '').localeCompare(String(b.data || ''))),
    [txs, nomesCartao],
  );
  const recebPendentes = pendentes.filter(t => t.tipo === 'Recebimento');
  const gastoPendentes = pendentes.filter(t => t.tipo === 'Gasto');
  // Quantos já passaram da data — é o número que decide se a tela é um alerta
  // ou só uma lista.
  const atrasados = useMemo(
    () => pendentes.filter(t => String(t.data || '').slice(0, 10) < hojeISO()).length,
    [pendentes],
  );

  /** Dar baixa direto da lista. Otimista: a linha some na hora e a chamada vai
   *  em segundo plano — reverter é barato (ela volta se falhar) e esperar o
   *  servidor pra ver o item sair da lista deixa o clique com cara de travado. */
  const darBaixa = useCallback(async (tx: any) => {
    try {
      await mT(
        async () => { await api.transacoes.editar(tx.id, { pago: true }); return undefined; },
        {
          optimisticData: (cur: any) => ({
            ...(cur || {}),
            transacoes: (cur?.transacoes || []).map((x: any) => x.id === tx.id ? { ...x, pago: true } : x),
          }),
          rollbackOnError: true, populateCache: false, revalidate: false,
        },
      );
      // O resumo do mês não muda com isto (pendente já conta no total), mas o
      // saldo previsto e os cards de conta sim — revalida em silêncio.
      mR();
    } catch (e: any) { alert(e?.message || 'Não consegui dar baixa.'); }
  }, [mT, mR]);
  // ── PREVISTOS: o que ainda vence e NÃO virou transação ──────────────────
  //
  // Mesma regra do card "Previstos do mês" (`aindaVemNoMes`), de propósito:
  // era a divergência entre as duas telas que fazia esta aba parecer quebrada.
  //
  // ⚠️ O CUIDADO QUE IMPEDE CONTAR EM DOBRO é o `modo_lancamento`. Recorrência
  // em "lançar" ou "só prever" VIRA transação no dia do vencimento — e essa
  // transação já aparece na lista de pendentes logo acima. Somar as duas
  // mostraria a mesma conta duas vezes. Então:
  //   · `nao_lancar`      → nunca cria nada  → entra a partir de HOJE;
  //   · `lancar`/`prever` → cria no dia      → entra só se ainda FALTAM dias.
  // No dia do vencimento o cron já rodou e quem responde é a transação.
  // ⚠️ FONTE ÚNICA (lib/ainda-vem-mes.ts) com a aba Previstos e o card da aba
  // Transações. As regras de conta fixa são as que moravam aqui (o eval prova
  // regressão zero contra a cópia congelada); o que mudou é a DÍVIDA, que
  // agora usa `proximoVencimento` — a parcela paga adiantada saía como "ainda
  // vence" (19 casos em out/2026).
  const previstos = useMemo(() => previstosRestantesDoMes({
    recorrencias: Array.isArray(recData) ? recData : [],
    dividas: (divData as any)?.dividas || [],
    // Na moeda do GRUPO (migration 168). Cartão na base: o mesmo objeto. Sem câmbio fica fora.
    faturas: ((fatData as any)?.faturas || []).map((f: FaturaCartao) => faturaNaBase(f, moedaBase)).filter(Boolean),
  }), [recData, divData, fatData, moedaBase]);
  const prevReceber = previstos.filter((i) => i.tipo === "Recebimento");
  const prevPagar   = previstos.filter((i) => i.tipo === "Gasto");
  const somaPrev = (l: any[]) => l.reduce((s, i) => s + (i.valor || 0), 0);

  // Os cards somam AS DUAS fontes — é o total que a pergunta "quanto tenho a
  // receber?" espera. A composição fica escrita logo abaixo do número, pra
  // ninguém precisar adivinhar de onde veio.
  const lancReceber  = recebPendentes.reduce((s, t) => s + (t.valor || 0), 0);
  const lancPagar    = gastoPendentes.reduce((s, t) => s + (t.valor || 0), 0);
  const totalReceber = lancReceber + somaPrev(prevReceber);
  const totalPagar   = lancPagar + somaPrev(prevPagar);
  // ── SALDO PREVISTO: mesma definição do card "Previstos do mês" ──────────
  //
  // Era `receitas − gastos do mês + saldo em conta`, que responde "como o mês
  // se comportou", NÃO "como eu termino o mês". Duas diferenças concretas:
  // contava o que JÁ aconteceu (receita que caiu, gasto que saiu — dinheiro
  // que o saldo em conta já reflete, então entrava duas vezes) e ignorava o
  // que ainda vai vencer.
  //
  // Agora é a mesma pergunta da aba Transações: saldo de hoje + o que ainda
  // entra − o que ainda sai. E os dois termos são EXATAMENTE os números dos
  // dois cards ao lado, então dá pra conferir a conta na própria tela.
  //
  // ⚠️ A aritmética vem de `calcularSaldoProjetado` (lib/saldo-projetado.ts,
  // com eval próprio) em vez de somada à mão aqui — era ter duas contas pro
  // mesmo nome que gerou a divergência que este bloco corrige.
  //
  // ⚠️ Os itens entram com `dia_vencimento: 0`, que o helper trata como
  // "ainda vem". É de propósito: `totalReceber`/`totalPagar` JÁ aplicaram a
  // regra de data — os previstos filtrados por `aindaVemNoMes` e os
  // lançamentos pendentes INCLUINDO os atrasados, que continuam tendo de ser
  // pagos. Refiltrar aqui derrubaria justamente a conta vencida.
  const saldoPrevisto = useMemo(() => calcularSaldoProjetado(
    // ⚠️ NORMALIZADO NA MOEDA BASE antes de entrar. O helper soma `saldo` cru, e
    // esta aba mostra `saldoNaBase(w)` logo acima, no mesmo card: com conta em
    // moeda estrangeira os dois números discordariam a um centímetro um do outro.
    contasDoPessoal(wallets).map((w: any) => ({ tipo: w.tipo, saldo: saldoNaBase(w, moedaBase) ?? 0 })),
    [{ tipo: 'Recebimento' as const, valor: totalReceber, dia_vencimento: 0 },
     { tipo: 'Gasto' as const, valor: totalPagar, dia_vencimento: 0 }],
  ).projetado, [wallets, totalReceber, totalPagar, moedaBase]);

  // ── Dados para gráficos ────────────────────────────────────

  // Fluxo de caixa — 12 meses (com base no atual)
  // ⚠️ DADO REAL, VINDO DO BANCO — não invente mês.
  //
  // Isto aqui era uma SENOIDE: `0.6 + Math.sin((i + ano) * 0.7) * 0.3` aplicada
  // ao valor do mês atual, com o comentário "simulação suave". Os 12 meses do
  // gráfico não tinham relação nenhuma com o histórico da pessoa, e os cards
  // diziam "Receitas no ano" mostrando `mês × 12 × 0,6`. Medido numa conta
  // real: exibia R$ 29.501,86 de despesa no ano onde o verdadeiro é
  // R$ 7.644,67 — quase 4× pra cima. Numa tela de dinheiro isso não é
  // enfeite de placeholder, é número errado que a pessoa usa pra decidir.
  //
  // Agora vem de `GET /api/transacoes/:phone/anual`, que roda a MESMA regra do
  // resumo mensal (fonte única no backend) — conferido: agosto do anual bate ao
  // centavo com o card do mês.
  const dadosFluxo = useMemo(() => {
    const meses = anualData?.meses;
    return Array.from({ length: 12 }, (_, i) => {
      const m = meses?.[i];
      return {
        name: MESES_CURTO[i],
        Receitas: m?.receitas || 0,
        Despesas: m?.gastos || 0,
        Saldo: m?.saldo || 0,
      };
    });
  }, [anualData]);
  const anualCarregando = tab === 'fluxo' && anualData === undefined;

  /* ══════════════════════════════════════════════════════════════════════
     PLANEJAMENTO ANUAL QUE SE PREENCHE SOZINHO
     ══════════════════════════════════════════════════════════════════════

     Cada mês do ano está num de três estados, e o estado sai do CALENDÁRIO —
     ninguém precisa "fechar" nada à mão. Quando setembro vira outubro, setembro
     deixa de ser estimativa e passa a entrar na média que estima novembro. O
     plano se corrige sozinho, que é o ponto:

       realizado  mês passado    → número REAL do banco, imutável
       em curso   mês atual      → o que já saiu + projeção até o fim do mês
       previsto   mês futuro     → estimativa

     ⚠️ A ESTIMATIVA DO MÊS FUTURO É `max(média, já lançado) + sazonais`, e cada
     pedaço tem um porquê:

     · `já lançado` é o que JÁ EXISTE no banco com data naquele mês — parcela de
       compra, recorrência materializada. O endpoint anual traz isso porque
       varre o ano inteiro, sem cortar em "hoje". Ignorá-lo faria a Sora prever
       um outubro tranquilo quando já há três parcelas marcadas ali.
     · `média` cobre o que ainda nem existe: o mercado, a gasolina, o padrão.
     · `max` e não soma: a média dos meses fechados JÁ CONTÉM as parcelas e
       recorrências daqueles meses. Somar as duas contaria o hábito duas vezes.
     · `sazonais` são somadas de verdade porque são one-offs que a média não
       viu — IPVA em janeiro não aconteceu em maio, junho nem julho. É o único
       pedaço que a pessoa digita, porque é o único que o histórico não sabe. */
  const plano = useMemo(() => {
    const meses = anualData?.meses;
    if (!meses) return null;

    const ehAnoAtual = ano === hoje.getFullYear();
    const mesHoje = hoje.getMonth();
    const ultimoFechado = ano < hoje.getFullYear() ? 11 : mesHoje - 1;

    const estadoDe = (i: number): 'realizado' | 'emCurso' | 'previsto' =>
      ano < hoje.getFullYear() ? 'realizado'
      : ano > hoje.getFullYear() ? 'previsto'
      : i < mesHoje ? 'realizado' : i === mesHoje ? 'emCurso' : 'previsto';

    // Valor EFETIVO de um mês: o ajuste manual quando existe, senão o real.
    const efetivo = (m: any, i: number) => ({
      receitas: ajustes[i]?.receita ?? m.receitas,
      gastos:   ajustes[i]?.despesa ?? m.gastos,
    });

    // Base da média = mês PASSADO com movimento — mesma regra do "Ritmo do mês".
    //
    // ⚠️ CADA SÉRIE TEM O PRÓPRIO DIVISOR. Um divisor comum ("meses com
    // qualquer movimento") deixa entrar mês que teve receita e ZERO despesa:
    // ele soma nada na despesa e mesmo assim aumenta o denominador. Medido
    // nesta conta — fevereiro, março e abril têm R$ 0,17, R$ 0,24 e R$ 0,10 de
    // rendimento e nenhuma despesa; com divisor comum a média de despesa caía
    // de R$ 1.155,78 pra R$ 577,89, exatamente metade, e o plano previa um ano
    // barato que não existe.
    //
    // ⚠️ MÊS FECHADO PREENCHIDO À MÃO ENTRA NA MÉDIA. Quem digita janeiro está
    // dizendo "foi isto que aconteceu, o app é que não estava aqui" — é
    // informação melhor que a ausência dela.
    // Já o ajuste de mês FUTURO fica de fora, e isso é proposital: ele é
    // previsão, e deixá-lo alimentar a média que prevê os outros meses
    // futuros criaria um laço — a previsão de outubro puxando a de novembro,
    // que puxa a de dezembro, sem nenhum fato no meio.
    const fechadosEf = meses.map((m, i) => ({ ...efetivo(m, i), i })).filter(x => x.i <= ultimoFechado);
    const baseRec = fechadosEf.filter(x => x.receitas > 0);
    const baseDes = fechadosEf.filter(x => x.gastos > 0);
    const mediaRec = baseRec.length ? baseRec.reduce((s, m) => s + m.receitas, 0) / baseRec.length : 0;
    const mediaDes = baseDes.length ? baseDes.reduce((s, m) => s + m.gastos, 0) / baseDes.length : 0;
    const fechados = baseDes.length >= baseRec.length ? baseDes : baseRec;

    // Projeção do mês em curso — mesma aritmética do card de ritmo.
    const diaHoje = hoje.getDate();
    const diasNoMes = new Date(ano, mesHoje + 1, 0).getDate();
    const fator = diaHoje >= 3 ? diasNoMes / diaHoje : null;

    const extras: number[] = Array(12).fill(0);
    for (const c of sazonais) extras[c.mes] = (extras[c.mes] || 0) + (c.valor || 0);

    let acumulado = 0;
    const linhas = meses.map((m, i) => {
      const estado = estadoDe(i);

      // 1) O valor AUTOMÁTICO — o que a Sora estima sozinha.
      let autoRec = m.receitas;
      let autoDes = m.gastos;
      if (estado === 'emCurso' && fator) {
        autoRec = m.receitas * fator;
        autoDes = m.gastos * fator;
      } else if (estado === 'previsto') {
        autoRec = Math.max(mediaRec, m.receitas);
        autoDes = Math.max(mediaDes, m.gastos) + extras[i];
      }

      // 2) O AJUSTE MANUAL por cima, quando existe — em QUALQUER mês.
      //
      // ⚠️ MÊS FECHADO TAMBÉM É EDITÁVEL. Eu tinha travado, com o argumento de
      // que mês passado é fato. O argumento não se sustenta: mês anterior à
      // chegada da pessoa na Sora não é "fato zero", é AUSÊNCIA DE DADO — nesta
      // conta, janeiro a abril aparecem com R$ 0,00 só porque o app ainda não
      // existia ali. Travar a edição obrigava a planejar o ano com quatro meses
      // fantasmas.
      //
      // O que continua valendo: isto vive SÓ no planejamento. Não cria, não
      // altera e não apaga transação nenhuma — dashboard, categorias, fluxo de
      // caixa e o resumo do mês seguem lendo o banco, intocados.
      const aj = ajustes[i];
      const receita = aj?.receita != null ? aj.receita : autoRec;
      const despesa = aj?.despesa != null ? aj.despesa : autoDes;

      const saldo = receita - despesa;
      acumulado += saldo;
      return {
        i, name: MESES_CURTO[i], nomeLongo: MESES[i], estado,
        Receitas: receita, Despesas: despesa,
        autoRec, autoDes,
        manualRec: aj?.receita != null,
        manualDes: aj?.despesa != null,
        // Mês passado sem nenhum lançamento — quase sempre "o app ainda não
        // estava aqui". A tela convida a preencher em vez de mostrar um zero
        // que parece dado.
        semDados: estado === 'realizado' && m.receitas === 0 && m.gastos === 0,
        saldo, acumulado,
        jaLancado: m.gastos,          // o que o banco já conhece daquele mês
        sazonais: estado === 'previsto' ? extras[i] : 0,
        // Duas séries pra linha do acumulado quebrar no "hoje". O ponto de
        // fronteira entra nas DUAS, senão fica um buraco entre elas.
        AcumuladoReal: estado === 'realizado' || estado === 'emCurso' ? acumulado : null,
        AcumuladoPrev: estado === 'previsto' || estado === 'emCurso' ? acumulado : null,
      };
    });

    const totalRec = linhas.reduce((s, l) => s + l.Receitas, 0);
    const totalDes = linhas.reduce((s, l) => s + l.Despesas, 0);
    // Mês mais apertado = menor acumulado. É a pergunta que o planejamento
    // existe pra responder: "quando o caixa aperta?".
    const pior = linhas.reduce((p, l) => (l.acumulado < p.acumulado ? l : p), linhas[0]);
    const primeiroNegativo = linhas.find(l => l.acumulado < 0) || null;

    return {
      linhas, totalRec, totalDes, saldoAno: totalRec - totalDes, pior, primeiroNegativo,
      mediaRec, mediaDes, mesesNaBase: fechados.length,
      mesesRec: baseRec.length, mesesDes: baseDes.length,
      qtdAjustes: linhas.filter(l => l.manualRec || l.manualDes).length,
      mesAtualIx: ehAnoAtual ? mesHoje : null,
      temHistorico: fechados.length > 0,
    };
    // ⚠️ `ajustes` PRECISA estar aqui. Sem ele o memo não recalcula e digitar
    // um valor não mudava nada na tela — o número voltava sozinho.
  }, [anualData, ano, hoje, sazonais, ajustes]);

  // ── Visão do mês ───────────────────────────────────────────
  const limites = useMemo(() => usoDosLimites(limitesData, resumo?.por_categoria, categorias), [limitesData, resumo, categorias]);
  const ehIos = useEhAppIos();   // o app de iPhone não imprime (WebView)
  const mesAntNome = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  const curtoCru = useCallback((v: number) => Math.round(v).toLocaleString('pt-BR'), []);
  // O papel mora no <body>: só depois de montar no navegador.
  const [pronto, setPronto] = useState(false);
  useEffect(() => { const t = setTimeout(() => setPronto(true), 0); return () => clearTimeout(t); }, []);
  const visao: VisaoProps = {
    phone, mes: mesRef, mesNome: MESES[mes].toLowerCase(), mesAntNome, hoje: hojeSP(),
    resumo, txs, categorias, analise, erroAnalise: !!erroAnalise && !analise,
    verComprometido, comprometido: comprometido as ComprometidoMes | undefined,
    erroComprometido: !!erroComprometido && !comprometido,
    limites, criadoPor: criadoPorParam, humor: humorBaleia, fmt, curto: useFmt(curtoCru),
    onAbrirMes: (m) => { setAno(Number(m.slice(0, 4))); setMes(Number(m.slice(5, 7)) - 1); window.document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }); },
  };

  return (
    <>
      <div className="max-w-7xl mx-auto pb-20 space-y-6">

        {/* Mesmo card de topo de Metas, Limites e Transações. */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 animate-fade-in border border-border/60"
             style={{ background: 'linear-gradient(135deg, hsl(var(--bg-card)) 0%, hsl(var(--bg-subtle)) 100%)' }}>
          <div className="absolute inset-0 pointer-events-none opacity-50"
               style={{ background: 'radial-gradient(ellipse at top right, hsl(var(--primary) / .12) 0%, transparent 60%)' }} />
          <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 mb-3">
                <BarChart3 size={12} style={{ color: BRAND }} aria-hidden />
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: BRAND }}>Análise financeira</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-none">Relatórios</h1>
              <p className="text-muted-foreground text-sm mt-2 max-w-md">
                Entenda para onde foi o seu dinheiro e como o mês deve fechar.
              </p>
            </div>
            <div className="flex items-center gap-2 -ml-3.5 sm:ml-0">
              <BotaoOlhoValores />
              <button type="button" onClick={carregar} disabled={refreshing} aria-label="Atualizar" title="Atualizar"
                className="btn-outline w-11 h-11 sm:w-10 sm:h-10 p-0">
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
              </button>
              {tab === 'graficos' && !ehIos && (
                <button type="button" onClick={() => window.print()} title="Salvar em PDF ou imprimir"
                  className="btn-outline h-11 sm:h-10 px-4 text-sm gap-2">
                  <FileDown size={15} aria-hidden /> PDF
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Abas e mês na mesma linha; onde não cabe, o mês desce inteiro. */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* ⚠️ O NOME APARECE SEMPRE. No celular só havia o ícone, e quatro ícones
              parecidos não dizem em qual deles está o que se procura. */}
          <div role="tablist" aria-label="Relatórios" className="w-full grid grid-cols-4 sm:flex sm:w-fit gap-1 bg-muted/50 rounded-2xl p-1">
            {([
              { v: 'graficos',     l: 'Mês',             icon: BarChart3 },
              { v: 'pendentes',    l: 'Pendentes',       icon: ClipboardList },
              { v: 'fluxo',        l: 'Ano',             icon: Activity },
              { v: 'planejamento', l: 'Planejar',        icon: CalendarRange },
            ] as { v: Tab; l: string; icon: any }[]).map(({ v, l, icon: Icon }) => (
              <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-5 min-h-[52px] sm:min-h-[44px] rounded-xl text-xs sm:text-sm font-medium transition-all ${
                  tab === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                <Icon size={16} aria-hidden /> {l}
              </button>
            ))}
          </div>
          <SeletorMes ano={ano} mes={mes} onMudar={(a, m) => { setAno(a); setMes(m); }} />
          {(mes !== hoje.getMonth() || ano !== hoje.getFullYear()) && (
            <button type="button" onClick={() => { setMes(hoje.getMonth()); setAno(hoje.getFullYear()); }}
              className="min-h-[46px] sm:min-h-[52px] px-4 rounded-2xl text-sm font-semibold bg-primary/10 text-green-700 dark:text-primary hover:bg-primary/20 transition-colors">
              Mês atual
            </button>
          )}
          {/* Filtro por membro — só em gestão compartilhada com 2+ membros */}
          {compartilhado && membros.length > 1 && (
            <select value={membroFiltro} onChange={e => setMembroFiltro(e.target.value)} aria-label="Filtrar por membro"
              className="card min-h-[46px] sm:min-h-[52px] flex-1 sm:flex-none px-4 rounded-2xl text-sm font-medium text-foreground cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <option value="todos">Todos os membros</option>
              {membros.map(m => {
                const id = m.user_id || m.users?.id;
                return <option key={id} value={id}>{m.users?.name || 'Membro'}</option>;
              })}
            </select>
          )}
        </div>

        {/* Chip do filtro de membro ativo */}
        {membroFiltro !== 'todos' && (
          <div className="flex items-center gap-2 animate-fade-in">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/15 border border-primary/30">
              <span className="text-[11px] font-semibold text-primary">
                👤 {membros.find(m => (m.user_id || m.users?.id) === membroFiltro)?.users?.name || 'Membro'}
              </span>
              <button onClick={() => setMembroFiltro('todos')} className="text-primary hover:text-primary/70 -mr-0.5">×</button>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Só os lançamentos desse membro · <strong className="text-foreground tabular">{txs.length}</strong> no mês
            </span>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════
            TAB: GRÁFICOS
        ═══════════════════════════════════════════════════════ */}
        {tab === 'graficos' && <VisaoDoMes {...visao} />}
        {tab === 'graficos' && pronto && !ehIos && <Papel p={visao} titulo={`${visao.mesNome} de ${ano}`} pessoa={perfil?.name || ''} />}

        {/* ═══════════════════════════════════════════════════════
            TAB: LANÇAMENTOS PENDENTES
        ═══════════════════════════════════════════════════════ */}
        {tab === 'pendentes' && (
          <div className="space-y-5 animate-fade-in">

            {/* Atraso primeiro. Sem esta faixa o dado existia — na data de cada
                linha — mas ninguém o encontrava: era preciso comparar 12 datas
                com o calendário mental pra descobrir que 3 já venceram. */}
            {atrasados > 0 && (
              <div className="rounded-2xl p-4 flex items-start gap-3"
                   style={{ background: 'color-mix(in srgb, #ef4444 10%, transparent)',
                            border: '1px solid color-mix(in srgb, #ef4444 30%, transparent)' }}>
                <AlertTriangle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">
                    {atrasados === 1 ? '1 lançamento já passou da data' : `${atrasados} lançamentos já passaram da data`}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    Estão no topo das listas abaixo. Se já foram pagos, use o{' '}
                    <CheckCircle2 size={11} className="inline align-text-bottom" /> pra dar baixa.
                  </p>
                </div>
              </div>
            )}

            {/* 3 cards horizontais maiores */}
            <div className="grid lg:grid-cols-3 gap-4">

              {/* Total a receber */}
              <div className="card rounded-2xl p-5 relative overflow-hidden">
                <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full opacity-40"
                     style={{ background: 'radial-gradient(circle, hsl(142 71% 50% / .25) 0%, transparent 70%)' }} />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] uppercase tracking-widest font-bold text-green-600 dark:text-green-400 flex items-center gap-1.5">
                      <ArrowUpRight size={11} /> Total a receber
                    </span>
                  </div>
                  <ValorAuto max="1.875rem" className="font-bold text-green-600 dark:text-green-400 tracking-tight">
                    {fmt(totalReceber)}
                  </ValorAuto>
                  <p className="text-xs text-muted-foreground mt-1.5">
                    {recebPendentes.length > 0 && prevReceber.length > 0
                      ? `${recebPendentes.length} lançado${recebPendentes.length !== 1 ? 's' : ''} · ${prevReceber.length} conta${prevReceber.length !== 1 ? 's' : ''} a vencer`
                      : prevReceber.length > 0
                        ? `${prevReceber.length} conta${prevReceber.length !== 1 ? 's' : ''} fixa${prevReceber.length !== 1 ? 's' : ''} a vencer`
                        : `${recebPendentes.length} lançamento${recebPendentes.length !== 1 ? 's' : ''} pendente${recebPendentes.length !== 1 ? 's' : ''}`}
                  </p>
                </div>
              </div>

              {/* Total a pagar */}
              <div className="card rounded-2xl p-5 relative overflow-hidden">
                <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full opacity-40"
                     style={{ background: 'radial-gradient(circle, hsl(0 72% 55% / .25) 0%, transparent 70%)' }} />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] uppercase tracking-widest font-bold text-red-500 flex items-center gap-1.5">
                      <ArrowDownRight size={11} /> Total a pagar
                    </span>
                  </div>
                  <ValorAuto max="1.875rem" className="font-bold text-red-500 tracking-tight">{fmt(totalPagar)}</ValorAuto>
                  <p className="text-xs text-muted-foreground mt-1.5">
                    {gastoPendentes.length > 0 && prevPagar.length > 0
                      ? `${gastoPendentes.length} lançado${gastoPendentes.length !== 1 ? 's' : ''} · ${prevPagar.length} conta${prevPagar.length !== 1 ? 's' : ''} a vencer`
                      : prevPagar.length > 0
                        ? `${prevPagar.length} conta${prevPagar.length !== 1 ? 's' : ''} fixa${prevPagar.length !== 1 ? 's' : ''} a vencer`
                        : `${gastoPendentes.length} lançamento${gastoPendentes.length !== 1 ? 's' : ''} pendente${gastoPendentes.length !== 1 ? 's' : ''}`}
                  </p>
                </div>
              </div>

              {/* Saldos */}
              <div className="rounded-2xl p-5 relative overflow-hidden"
                   style={{ background: 'linear-gradient(135deg, #0a1f12 0%, #1a3d28 100%)' }}>
                <div className="absolute inset-0 opacity-30"
                     style={{ background: `radial-gradient(circle at 80% 20%, ${BRAND} 0%, transparent 60%)` }} />
                <div className="relative space-y-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest font-bold text-white/60 mb-1">Saldo disponível</p>
                    <ValorAuto max="1.25rem" className="font-bold text-white">{fmt(saldoBanco)}</ValorAuto>
                  </div>
                  <div className="h-px bg-white/10" />
                  <div>
                    <p className="text-[10px] uppercase tracking-widest font-bold text-white/60 mb-1 flex items-center gap-1">
                      Saldo previsto
                    </p>
                    <ValorAuto max="1.25rem" className={`font-bold ${saldoPrevisto >= 0 ? 'text-white' : 'text-red-300'}`}>
                      {fmt(saldoPrevisto)}
                    </ValorAuto>
                    {/* O "(?)" que ficava no rótulo não explicava nada — e o
                        número mudou de definição, então agora ele se explica.
                        Os dois termos são os cards ao lado: dá pra conferir a
                        conta sem sair da tela. */}
                    <p className="text-[10px] text-white/50 mt-1 leading-relaxed">
                      Saldo de hoje + a receber − a pagar
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Listas 2 colunas */}
            <div className="grid lg:grid-cols-2 gap-4">
              <PendentesList
                title="Receitas pendentes"
                subtitle="Lançamentos a receber"
                badgeText="Receita"
                badgeColor="green"
                items={recebPendentes}
                empty="Nenhuma receita pendente"
                compartilhado={compartilhado}
                avatares={avatares}
                onBaixar={darBaixa}
                positive
              />
              <PendentesList
                title="Despesas pendentes"
                subtitle="Lançamentos a pagar"
                badgeText="Despesa"
                badgeColor="red"
                items={gastoPendentes}
                empty="Nenhuma despesa pendente"
                compartilhado={compartilhado}
                avatares={avatares}
                onBaixar={darBaixa}
              />
            </div>

            {/* ── Contas fixas que ainda vencem ──────────────────────────
                Fica FORA das duas listas de propósito: aqui não existe "dar
                baixa". Estes itens não são transações — são compromissos que
                ainda vão virar uma, ou que a Sora nunca lança (modo "não
                lançar", de quem recebe a cobrança pelo banco). Misturar com
                a lista acionável convidaria a um clique que não existe.

                ⚠️ E o bloco só aparece quando há item: seção vazia num lugar
                onde antes não havia nada seria ruído puro. */}
            {previstos.length > 0 && (
              <div className="card rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-border/60 flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 13%, transparent)' }}>
                    <CalendarClock size={16} style={{ color: BRAND }} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-foreground leading-tight">Ainda vence este mês</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Contas fixas, parcelas e faturas com data à frente. Não são lançamentos —
                      entram sozinhas quando chegar o dia.
                    </p>
                  </div>
                </div>

                <ul className="divide-y divide-border/50">
                  {previstos.map((i) => (
                    <li key={i.chave} className="px-5 py-3 flex items-center gap-3">
                      {/* Dia como âncora visual: a pergunta aqui é "quando", */}
                      {/* e ele é o que ordena a lista. */}
                      <span className="w-9 flex-shrink-0 text-center">
                        <span className="block text-[10px] uppercase tracking-wider text-muted-foreground leading-none">dia</span>
                        <span className="block text-sm font-bold text-foreground tabular leading-tight">{i.dia || "—"}</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground truncate">{i.titulo}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {i.origem}
                          {/* Valor que muda (luz, água) é aproximação — dizer isso */}
                          {/* evita que o total pareça uma promessa exata. */}
                          {i.variavel ? ' · valor estimado' : ''}
                        </p>
                      </div>
                      <span className={`text-sm font-bold tabular whitespace-nowrap ${
                        i.tipo === 'Recebimento' ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>
                        {i.tipo === 'Recebimento' ? '+' : '−'}{fmt(i.valor)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════
            TAB: FLUXO DE CAIXA
        ═══════════════════════════════════════════════════════ */}
        {tab === 'fluxo' && (
          <div className="space-y-5 animate-fade-in">

            {/* Big stat cards */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Rótulo com o ANO explícito: "Receitas no ano" sozinho, com o
                  seletor de mês logo acima, dava pra ler como "no mês". */}
              <PremiumStatCard
                label={`Receitas em ${ano}`}
                value={anualData?.receitas || 0}
                icon={TrendingUp}
                hue={142}
                positive
                delay={0}
              />
              <PremiumStatCard
                label={`Despesas em ${ano}`}
                value={anualData?.gastos || 0}
                icon={TrendingDown}
                hue={0}
                negative
                delay={60}
              />
              <PremiumStatCard
                label="Saldo acumulado"
                value={saldoBanco}
                icon={Wallet}
                hue={saldoBanco >= 0 ? 134 : 0}
                accent
                delay={120}
              />
            </div>

            {/* Gráfico principal - Receitas x Despesas x Saldo no ano */}
            <ChartCard
              title="Fluxo de caixa anual"
              subtitle="Evolução de receitas, despesas e saldo ao longo do ano"
              icon={<Activity size={14} className="text-blue-500" />}
              badgeColor="blue"
            >
              {/* ⚠️ Skeleton de altura IGUAL à do gráfico. Antes o dado era
                  fabricado e sempre existia; agora ele vem da rede, e um
                  bloco de altura diferente daria salto de layout quando
                  chegasse. */}
              {anualCarregando ? (
                <div className="h-[340px] rounded-xl bg-muted/40 animate-pulse"
                     role="status" aria-label="Carregando o fluxo do ano" />
              ) : (
                <>
                  <GraficoFluxo data={dadosFluxo} />
                  <ChartLegend items={[
                    { label: 'Receitas', color: BRAND },
                    { label: 'Despesas', color: RED },
                    { label: 'Saldo',    color: BLUE, dashed: true },
                  ]} />
                </>
              )}
            </ChartCard>

            {/* Resumo mensal em barras */}
            <ChartCard
              title="Comparativo mensal"
              subtitle="Receitas vs Despesas por mês"
              icon={<BarChart3 size={14} className="text-emerald-500" />}
              badgeColor="green"
            >
              {anualCarregando
                ? <div className="h-[260px] rounded-xl bg-muted/40 animate-pulse"
                       role="status" aria-label="Carregando o comparativo mensal" />
                : <GraficoComparativo data={dadosFluxo} />}
            </ChartCard>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════
            TAB: PLANEJAMENTO ANUAL
        ═══════════════════════════════════════════════════════ */}
        {tab === 'planejamento' && (
          <div className="space-y-5 animate-fade-in">
            {!plano ? (
              <div className="space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[0, 1, 2, 3].map(i => <div key={i} className="h-[92px] rounded-2xl bg-muted/40 animate-pulse" />)}
                </div>
                <div className="h-[330px] rounded-2xl bg-muted/40 animate-pulse"
                     role="status" aria-label="Montando o planejamento do ano" />
              </div>
            ) : !plano.temHistorico ? (
              <SemHistorico ano={ano} />
            ) : (
              <>
                <ResumoPlano plano={plano} ano={ano} />

                <ChartCard
                  title={`Planejamento de ${ano}`}
                  subtitle="Barra sólida é o que já aconteceu · hachurada é estimativa"
                  icon={<CalendarRange size={14} className="text-indigo-500" />}
                  badgeColor="blue"
                >
                  <GraficoPlanejamento data={plano.linhas} mesAtual={plano.mesAtualIx} />
                  <LegendaPlano />
                  <ComoFoiCalculado {...plano} />
                </ChartCard>

                <PreenchimentoRapido
                  plano={plano}
                  onAplicar={(r: number | null, d: number | null) => preencherAberto(r, d, plano.linhas)}
                  onLimpar={limparAjustes}
                />

                <GradeMeses linhas={plano.linhas} onAjustar={ajustarMes} />

                <ContasSazonais
                  contas={sazonais}
                  onSalvar={salvarSazonais}
                  linhas={plano.linhas}
                />
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// SUB-COMPONENTES
// ─────────────────────────────────────────────────────────────

function PremiumStatCard({ label, value, sub, icon: Icon, hue, accent }: any) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  return (
    <div className="card rounded-2xl p-4 sm:p-5 h-full">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground leading-tight">{label}</span>
        <span className="w-[30px] h-[30px] rounded-[10px] flex items-center justify-center flex-shrink-0"
              style={{ background: `hsl(${hue} 80% 55% / 0.12)` }}>
          <Icon size={15} style={{ color: `hsl(${hue} 65% 50%)` }} aria-hidden />
        </span>
      </div>
      {/* ValorAuto: no mobile o card tem ~2 colunas e o valor negativo
          ("-R$ 2.529,92") quebrava a linha depois do hífen. */}
      <ValorAuto max="1.625rem" className={`font-bold tracking-tight leading-none mt-3 ${
        accent ? (value >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400') : 'text-foreground'}`}>
        {fmt(value)}
      </ValorAuto>
      {sub && <p className="text-xs text-muted-foreground mt-2 truncate">{sub}</p>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   PLANEJAMENTO ANUAL — peças da tela
   ═══════════════════════════════════════════════════════════════════════ */

function SemHistorico({ ano }: { ano: number }) {
  return (
    <div className="card rounded-2xl p-10 text-center">
      <CalendarRange size={28} className="mx-auto text-muted-foreground/50 mb-3" />
      <p className="text-sm font-semibold text-foreground">Ainda não dá pra planejar {ano}.</p>
      <p className="text-xs text-muted-foreground mt-1.5 max-w-sm mx-auto leading-relaxed">
        O planejamento se monta a partir dos seus meses já fechados, e {ano} ainda não tem nenhum.
        Depois do primeiro mês completo os números aparecem aqui sozinhos — você não precisa
        digitar nada.
      </p>
    </div>
  );
}

function ResumoPlano({ plano, ano }: any) {
  const { totalRec, totalDes, saldoAno, pior, primeiroNegativo } = plano;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Com o ano em curso, somam também a estimativa: a aba Ano mostra só o que já aconteceu. */}
      <PremiumStatCard label={ano >= new Date().getFullYear() ? 'Receitas previstas' : `Receitas em ${ano}`} value={totalRec} icon={TrendingUp} hue={142} positive delay={0} />
      <PremiumStatCard label={ano >= new Date().getFullYear() ? 'Despesas previstas' : `Despesas em ${ano}`} value={totalDes} icon={TrendingDown} hue={0} negative delay={60} />
      <PremiumStatCard label="Sobra no ano" value={saldoAno} icon={PiggyBank}
                       hue={saldoAno >= 0 ? 134 : 0} accent delay={120} />
      {/* ⚠️ "Pior acumulado", NÃO "caixa fica negativo". O acumulado aqui é o
          resultado do ANO somado mês a mês, começando do zero em janeiro — não
          é o saldo da sua conta. Dizer "caixa negativo" faria a pessoa achar
          que vai ficar sem dinheiro no banco, quando pode ter reserva de
          sobra. */}
      <PremiumStatCard
        label="Pior acumulado do ano"
        value={pior?.acumulado || 0}
        sub={`${pior?.name}${primeiroNegativo ? ` · fica negativo em ${primeiroNegativo.name}` : ''}`}
        icon={AlertTriangle} hue={(pior?.acumulado || 0) < 0 ? 0 : 28} delay={180}
      />
    </div>
  );
}

function LegendaPlano() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mt-4 pt-3 border-t border-border/50">
      {[
        { l: 'Receitas', cor: BRAND },
        { l: 'Despesas', cor: RED },
      ].map(x => (
        <span key={x.l} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: x.cor }} /> {x.l}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        {/* A amostra da hachura, no mesmo desenho do gráfico — legenda que
            descreve o padrão em palavras exige tradução mental. */}
        <span className="w-2.5 h-2.5 rounded-sm border border-border"
              style={{ backgroundImage: `repeating-linear-gradient(45deg, ${BRAND} 0 2px, transparent 2px 4px)` }} />
        Estimativa
      </span>
      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="w-4 h-0 border-t-2 border-dashed" style={{ borderColor: BLUE }} /> Acumulado
      </span>
    </div>
  );
}

/** O plano se explicando. Estimativa sem memória de cálculo vira palpite. */
function ComoFoiCalculado({ mediaRec, mediaDes, mesesRec, mesesDes }: any) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  return (
    <p className="text-[11px] text-muted-foreground mt-3 flex items-start gap-1.5 leading-relaxed">
      <Sparkles size={11} className="flex-shrink-0 mt-0.5" />
      <span>
        Os meses futuros usam a sua média de <strong className="text-foreground tabular">{fmt(mediaDes)}</strong> de
        despesa ({mesesDes} {mesesDes === 1 ? 'mês' : 'meses'}) e{' '}
        <strong className="text-foreground tabular">{fmt(mediaRec)}</strong> de receita
        ({mesesRec} {mesesRec === 1 ? 'mês' : 'meses'}) — ou o que já estiver lançado no mês, quando
        for maior. Cada mês que fecha entra na média e corrige os seguintes, sem você mexer em nada.
      </span>
    </p>
  );
}

/* ── Preenchimento rápido ────────────────────────────────────────────────
   ⚠️ Só mexe em mês ABERTO. A versão antiga preenchia os 12 e passava por
   cima do que de fato aconteceu; aqui os fechados são fato e ficam de fora. */
function PreenchimentoRapido({ plano, onAplicar, onLimpar }: any) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  const [rec, setRec] = useState('');
  const [des, setDes] = useState('');
  const abertos = plano.linhas.filter((l: any) => l.estado !== 'realizado').length;
  const num = (s: string) => {
    const v = parseNumeroDigitado(s);   // vírgula OU ponto (antes "2911.60" virava 291160)
    return Number.isFinite(v) ? v : null;
  };

  return (
    <div className="card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2">
          <Wand2 size={15} className="text-primary" />
          <h3 className="font-semibold text-foreground">Preenchimento rápido</h3>
        </div>
        {plano.qtdAjustes > 0 && (
          <button onClick={onLimpar}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 h-11 px-3 rounded-lg hover:bg-muted transition-colors">
            <RefreshCw size={12} /> Voltar tudo ao automático ({plano.qtdAjustes})
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground mb-4 max-w-xl leading-relaxed">
        Sabe que vai ganhar ou gastar diferente do que a Sora estimou? Defina uma média sua para os{' '}
        <strong className="text-foreground">{abertos}</strong> {abertos === 1 ? 'mês que ainda vem' : 'meses que ainda vêm'}.
        Meses passados ficam de fora daqui — se quiser preencher algum, edite o card dele lá embaixo.
      </p>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 min-w-[130px]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 block">Receita por mês</span>
          <input inputMode="decimal" value={rec} onChange={e => setRec(e.target.value)}
                 placeholder={fmt(plano.mediaRec)} className="input tabular" />
        </label>
        <label className="flex-1 min-w-[130px]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 block">Despesa por mês</span>
          <input inputMode="decimal" value={des} onChange={e => setDes(e.target.value)}
                 placeholder={fmt(plano.mediaDes)} className="input tabular" />
        </label>
        <button
          onClick={() => { onAplicar(num(rec), num(des)); setRec(''); setDes(''); }}
          disabled={num(rec) === null && num(des) === null}
          className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl bg-primary text-white text-sm font-bold disabled:opacity-50">
          <Wand2 size={14} /> Aplicar
        </button>
      </div>
      {/* O placeholder mostra a média automática: assim dá pra ver do que se
          está discordando antes de digitar. */}
      <p className="text-[11px] text-muted-foreground mt-2">
        Em branco = mantém o automático. Deixe só um dos dois preenchido pra ajustar apenas ele.
      </p>
    </div>
  );
}

/* ── Grade dos 12 meses, editável ────────────────────────────────────── */
function GradeMeses({ linhas, onAjustar }: any) {
  return (
    <div>
      <div className="mb-3 px-1">
        <h3 className="font-semibold text-foreground">Mês a mês</h3>
        <p className="text-xs text-muted-foreground mt-0.5 max-w-2xl leading-relaxed">
          Todo mês aceita valor digitado — inclusive os que passaram antes de você usar a Sora e
          por isso aparecem sem registro.{' '}
          {/* A garantia que o usuário pediu, dita onde a dúvida nasce. */}
          <strong className="text-foreground">O que você escreve aqui fica só no planejamento</strong>{' '}
          e não cria nem altera lançamento nenhum — dashboard, categorias e relatórios continuam
          mostrando o que está no banco.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {linhas.map((l: any) => <CardMes key={l.i} l={l} onAjustar={onAjustar} />)}
      </div>
    </div>
  );
}

function CardMes({ l, onAjustar }: any) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  const manual = l.manualRec || l.manualDes;
  const borda = manual ? 'color-mix(in srgb, #6366f1 45%, transparent)'
    : l.estado === 'realizado' ? 'hsl(var(--border) / 0.6)'
    : 'hsl(var(--border))';

  return (
    <div className="rounded-2xl border bg-card p-4 animate-[slide-up_400ms_ease-out_both]"
         style={{ borderColor: borda, animationDelay: `${l.i * 25}ms` }}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-bold text-foreground">{l.name}</span>
          <SeloEstado l={l} manual={manual} />
        </div>
        <span className={`text-sm font-bold tabular flex-shrink-0 ${l.saldo >= 0 ? 'text-primary' : 'text-red-500'}`}>
          {fmt(l.saldo)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <CampoMes rotulo="Receita" valor={l.Receitas} auto={l.autoRec} manual={l.manualRec}
                  mes={l.nomeLongo} vazio={l.semDados}
                  onMudar={(v: number | null) => onAjustar(l.i, 'receita', v)} />
        <CampoMes rotulo="Despesa" valor={l.Despesas} auto={l.autoDes} manual={l.manualDes}
                  mes={l.nomeLongo} vazio={l.semDados}
                  onMudar={(v: number | null) => onAjustar(l.i, 'despesa', v)} />
      </div>

      {l.sazonais > 0 && (
        <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-2 flex items-center gap-1">
          <Target size={9} /> inclui {fmt(l.sazonais)} de conta sazonal
        </p>
      )}
      {/* Só aparece quando o banco já conhece algo daquele mês futuro — é a
          informação que explica uma previsão acima da média. */}
      {l.estado === 'previsto' && l.jaLancado > 0 && (
        <p className="text-[10px] text-muted-foreground mt-1.5 flex items-center gap-1">
          <Lock size={9} /> {fmt(l.jaLancado)} já lançado (parcelas, recorrências)
        </p>
      )}

      <div className="mt-2.5 pt-2.5 border-t border-border/40 flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">Acumulado no ano</span>
        <span className={`tabular font-semibold ${l.acumulado >= 0 ? 'text-foreground' : 'text-red-500'}`}>
          {fmt(l.acumulado)}
        </span>
      </div>
    </div>
  );
}

function SeloEstado({ l, manual }: any) {
  // Ícone + palavra: o estado do mês nunca depende só de cor.
  const cfg = manual
    ? { Icone: Pencil, txt: 'manual',  cor: '#6366f1' }
    // "sem registro" e não "fechado": o mês passou, mas a Sora não tem nada
    // dele. Chamar isso de fechado sugere que o zero é resultado apurado.
    : l.semDados               ? { Icone: CircleDashed, txt: 'sem registro', cor: 'hsl(var(--fg-muted))' }
    : l.estado === 'realizado' ? { Icone: Lock, txt: 'fechado', cor: 'hsl(var(--fg-muted))' }
    : l.estado === 'emCurso'   ? { Icone: Gauge, txt: 'em curso', cor: '#f59e0b' }
    : { Icone: Sparkles, txt: 'previsto', cor: '#6366f1' };
  return (
    <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
          style={{ color: cfg.cor, background: `color-mix(in srgb, ${cfg.cor} 12%, transparent)` }}>
      <cfg.Icone size={9} /> {cfg.txt}
    </span>
  );
}

function CampoMes({ rotulo, valor, auto, manual, mes, vazio, onMudar }: any) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  const [txt, setTxt] = useState('');
  const [focado, setFocado] = useState(false);

  const confirmar = () => {
    setFocado(false);
    const t = txt.trim();
    if (t === '') { setTxt(''); return; }               // saiu sem mexer
    const v = parseNumeroDigitado(t);   // vírgula OU ponto (antes "2911.60" virava 291160)
    onMudar(Number.isFinite(v) && v >= 0 ? v : null);
    setTxt('');
  };

  return (
    <div>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 flex items-center justify-between gap-1">
        {rotulo}
        {manual && (
          <button type="button" onClick={() => onMudar(null)}
                  title={`Voltar ${rotulo.toLowerCase()} de ${mes} ao valor automático (${fmt(auto)})`}
                  aria-label={`Voltar ${rotulo.toLowerCase()} de ${mes} ao automático`}
                  className="normal-case tracking-normal text-[10px] font-semibold text-indigo-500 hover:underline -my-2 py-2 px-1">
            desfazer
          </button>
        )}
      </span>
      {/* ⚠️ Mês passado sem lançamento nenhum mostra PLACEHOLDER, não "R$ 0,00".
          Zero desenhado como valor lê-se "não gastei nada"; o certo ali é "a
          Sora não estava aqui pra saber" — e o campo vazio convida a preencher
          em vez de afirmar. */}
      <input
        inputMode="decimal"
        value={focado ? txt : (vazio && !manual ? '' : fmt(valor))}
        placeholder={vazio && !manual ? 'não registrado' : undefined}
        onFocus={(e) => { setFocado(true); setTxt(valor ? String(valor.toFixed(2)).replace('.', ',') : ''); requestAnimationFrame(() => e.target.select()); }}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setTxt(''); setFocado(false); } }}
        aria-label={`${rotulo} de ${mes}`}
        className="input tabular text-sm placeholder:text-muted-foreground/60 placeholder:text-xs"
        style={{ minHeight: 44, borderColor: manual ? 'color-mix(in srgb, #6366f1 50%, transparent)' : undefined }}
      />
    </div>
  );
}

function ContasSazonais({ contas, onSalvar, linhas }: any) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  const [nome, setNome]   = useState('');
  const [valor, setValor] = useState('');
  const [mes, setMes]     = useState(0);

  const add = () => {
    const v = parseNumeroDigitado(valor);   // antes "1.500,00" virava 1,5
    if (!nome.trim() || !Number.isFinite(v) || v <= 0) return;
    onSalvar([...contas, { id: Math.random().toString(36).slice(2), nome: nome.trim(), valor: v, mes }]);
    setNome(''); setValor('');
  };
  const del = (id: string) => onSalvar(contas.filter((c: any) => c.id !== id));
  // Lançar sazonal num mês que já fechou não muda nada — o mês fechado usa o
  // número real. Dizer isso evita a pessoa achar que a conta "sumiu".
  const mesJaFechado = linhas[mes]?.estado === 'realizado';

  return (
    <div className="card rounded-2xl p-5">
      <div className="flex items-center gap-2">
        <Target size={15} className="text-amber-500" />
        <h3 className="font-semibold text-foreground">Contas que só caem em alguns meses</h3>
      </div>
      <p className="text-xs text-muted-foreground mt-1 mb-4 max-w-xl leading-relaxed">
        IPVA, IPTU, seguro, Natal. A média não enxerga isso — se o app só conhece maio a julho,
        ele não tem como saber que janeiro tem IPVA. Lance aqui e o mês previsto já soma.
      </p>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {SAZONAIS_SUGERIDAS.map(s => (
          <button key={s.nome} type="button"
                  onClick={() => { setNome(s.nome); setMes(s.mes); }}
                  className="text-xs px-3 h-9 rounded-full border border-border bg-muted/20 text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
            + {s.nome}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 min-w-[140px]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 block">Nome</span>
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex.: IPVA" className="input" />
        </label>
        <label className="w-32">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 block">Valor</span>
          <input inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} placeholder="0,00" className="input tabular" />
        </label>
        <label className="w-28">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 block">Mês</span>
          <select value={mes} onChange={e => setMes(Number(e.target.value))} className="input">
            {MESES_CURTO.map((m, i) => <option key={m} value={i}>{m}</option>)}
          </select>
        </label>
        <button onClick={add} disabled={!nome.trim() || !valor}
                className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl bg-primary text-white text-sm font-bold disabled:opacity-50">
          <Plus size={15} /> Lançar
        </button>
      </div>

      {mesJaFechado && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-2 flex items-center gap-1.5">
          <AlertTriangle size={11} /> {MESES[mes]} já fechou — o valor real dele manda, então lançar aqui não muda o gráfico.
        </p>
      )}

      {contas.length > 0 && (
        <ul className="mt-5 space-y-2">
          {[...contas].sort((a: any, b: any) => a.mes - b.mes).map((c: any) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-[10px] font-bold uppercase text-primary w-8 flex-shrink-0">{MESES_CURTO[c.mes]}</span>
                <span className="text-sm text-foreground truncate">{c.nome}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-sm font-semibold tabular text-foreground">{fmt(c.valor)}</span>
                <button onClick={() => del(c.id)} aria-label={`Remover ${c.nome}`}
                        className="w-11 h-11 flex items-center justify-center rounded-xl text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors">
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-muted-foreground mt-4">
        Salvo neste aparelho. Sincronizar entre dispositivos ainda está por fazer.
      </p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   RITMO DO MÊS — média × mês atual × projeção
   ═══════════════════════════════════════════════════════════════════════ */
function ChartCard({
  title, subtitle, icon, badgeColor, children,
}: {
  title:    string;
  subtitle?:string;
  icon?:    React.ReactNode;
  badgeColor?: 'green' | 'red' | 'blue' | 'purple';
  children: React.ReactNode;
}) {
  const bgs: Record<string, string> = {
    green:  'bg-green-500/10',
    red:    'bg-red-500/10',
    blue:   'bg-blue-500/10',
    purple: 'bg-purple-500/10',
  };

  return (
    <div className="card rounded-3xl p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="flex items-center gap-2">
            {icon && <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${badgeColor ? bgs[badgeColor] : 'bg-muted'}`}>{icon}</div>}
            <h3 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h3>
          </div>
          {subtitle && <p className="text-xs text-muted-foreground mt-1 ml-9">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function ChartLegend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-4 mt-3 pt-3 border-t border-border/40">
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-1.5">
          {it.dashed ? (
            <div className="w-5 border-t-2 border-dashed" style={{ borderColor: it.color }} />
          ) : (
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: it.color }} />
          )}
          <span className="text-xs text-muted-foreground">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

function PendentesList({
  title, subtitle, badgeText, badgeColor, items, empty, positive, compartilhado, avatares, onBaixar,
}: {
  title:      string;
  subtitle:   string;
  badgeText:  string;
  badgeColor: 'green' | 'red';
  items:      any[];
  empty:      string;
  avatares?:  Map<string, { url?: string | null; preset?: string | null; cor?: string | null }>;
  positive?:  boolean;
  compartilhado?: boolean;
  onBaixar?:  (tx: any) => void;
}) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  const temaCategoria = useTemaCategoria();
  const temMarca = useTemMarca();
  const badgeBg = badgeColor === 'green'
    ? 'bg-green-500/10 text-green-600 dark:text-green-400'
    : 'bg-red-500/10 text-red-500';

  return (
    <div className="card rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
        <div>
          <h3 className="font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>
        <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${badgeBg}`}>
          {badgeText}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center py-12 px-6">
          <div className="w-14 h-14 rounded-2xl bg-muted/60 flex items-center justify-center mb-3">
            <CheckCircle2 size={22} className="text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground">{empty}</p>
        </div>
      ) : (
        <div className="divide-y divide-border/40 max-h-[400px] overflow-y-auto">
          {items.map((tx, i) => {
            const theme = temaCategoria(tx.categoria || '');
            const catNome = nomeCategoria(tx.categoria);
            // Ícone: prioriza a marca da descrição (ex.: "Shopee", "Spotify")
            const iconeNome = tx.observacao && temMarca(tx.observacao) ? tx.observacao : catNome;
            return (
              <div key={tx.id || i}
                   className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40 transition-colors animate-fade-in"
                   // content-visibility: pula render das linhas fora da tela (lista longa).
                   style={{ animationDelay: `${i * 30}ms`, contentVisibility: 'auto', containIntrinsicSize: 'auto 60px' }}>
                <CategoriaIcon
                  nome={iconeNome}
                  icone={theme.emoji}
                  bg={theme.bg}
                  color={theme.color}
                  size={36}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {tx.observacao || nomeCategoria(tx.categoria)}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="text-[10px] text-muted-foreground tabular">
                      {fmtDataBR(tx.data, { day: '2-digit', month: '2-digit', year: 'numeric' })}
                    </span>
                    {/* ⚠️ O ATRASO ERA INVISÍVEL. A linha mostrava só a data
                        crua, em cinza: uma conta vencida há duas semanas ficava
                        idêntica a uma que vence mês que vem. Ícone + texto,
                        nunca só a cor. */}
                    {(() => {
                      const s = situacaoPendente(tx.data);
                      if (!s) return null;
                      return (
                        <span className="text-[10px] font-bold inline-flex items-center gap-1"
                              style={{ color: s.cor }}>
                          {s.alerta && <AlertTriangle size={9} />}
                          {s.txt}
                        </span>
                      );
                    })()}
                    <span className="text-muted-foreground/40">·</span>
                    <span className="text-[10px] font-medium" style={{ color: theme.color }}>
                      {nomeCategoria(tx.categoria)}
                    </span>
                    {compartilhado && tx.criador && (
                      <>
                        <span className="text-muted-foreground/40">·</span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground min-w-0">
                          {/* Foto do mapa de membros (uma busca), não da linha
                              — ver `lib/useAvatarMembros.ts`. */}
                          <AvatarMembro name={tx.criador.name} src={avatares?.get(String(tx.criado_por || tx.criador?.id || ''))?.url || undefined} preset={tx.criador.avatar_preset} cor={tx.criador.avatar_cor} size="sm" />
                          <span className="truncate">{(tx.criador.name || '').split(' ')[0]}</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <p className={`text-sm font-bold tabular flex-shrink-0 ${
                  positive ? 'text-green-600 dark:text-green-400' : 'text-red-500'
                }`}>
                  {positive ? '+' : '−'}{fmt(tx.valor)}
                </p>
                {/* A ação que faltava: a tela listava o que está pendente e não
                    deixava resolver — pra dar baixa era preciso ir até
                    Transações, achar a linha e editar. */}
                {onBaixar && (
                  <button
                    onClick={() => onBaixar(tx)}
                    aria-label={`Marcar "${tx.observacao || nomeCategoria(tx.categoria)}" como ${positive ? 'recebido' : 'pago'}`}
                    title={positive ? 'Marcar como recebido' : 'Marcar como pago'}
                    className="w-11 h-11 flex items-center justify-center rounded-xl flex-shrink-0
                               text-muted-foreground hover:text-green-600 hover:bg-green-500/10 transition-colors active:scale-90"
                  >
                    <CheckCircle2 size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
