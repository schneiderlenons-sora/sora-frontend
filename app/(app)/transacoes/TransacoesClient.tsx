'use client';

import { useEffect, useLayoutEffect, useState, useMemo, useCallback, useRef } from 'react';
import { ehPagamentoFatura, ehPagamentoFaturaLegado, ehAjusteSaldo } from '@/lib/categorizar';
import { situacaoDaTransacao, mapaDeCartoes, cartaoDaTransacao, rotuloNaFatura } from '@/lib/situacao-transacao';
import { createPortal } from 'react-dom';
import NovaTransacaoModal from '@/components/dashboard/NovaTransacaoModal';
import ImportarModal from '@/components/transacoes/ImportarModal';
import EditarTransacaoModal from '@/components/transacoes/EditarTransacaoModal';
import EditarLoteModal, { type PatchLote } from '@/components/transacoes/EditarLoteModal';
import RatearModal from '@/components/transacoes/RatearModal';
import JuntarRateioModal from '@/components/transacoes/JuntarRateioModal';
import DividirCompraModal from '@/components/divisao/DividirCompraModal';
import type { ItemDividido, PessoaDividida } from '@/lib/divisao';
import { motivoNaoDivide, chavePessoa } from '@/lib/divisao';
import {
  ConciliarSheet, ConciliarLoteSheet, SeloConciliar,
  type ParConciliavel, idPar, lerDispensados, dispensarPar,
} from '@/components/transacoes/ConciliarBanco';
import PagamentoFaturaSugestoes, {
  type ParPagamentoFatura, idParPagFat, lerPagFatDispensados,
} from '@/components/transacoes/PagamentoFaturaSugestoes';
import TransferenciaSugestoes, {
  type ParTransferencia, idParTransf, lerTransfDispensados,
} from '@/components/transacoes/TransferenciaSugestoes';
import GastosFixosSection from '@/components/transacoes/GastosFixosSection';
import AvatarMembro from '@/components/ui/AvatarMembro';
import { useAvatarMembros } from '@/lib/useAvatarMembros';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirmar, useDecidir, useAvisar } from '@/contexts/ConfirmContext';
import { api } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { useApi } from '@/lib/useApi';
import { getCategoriaTheme, nomeCategoria } from '@/lib/categorias';
import { chaveCategoria, opcoesDeCategoria } from '@/lib/por-categoria';
import { destinoDaImportacao, nomeDoMes } from '@/lib/resumo-importacao';
import { BuscaOutrosMeses } from '@/components/transacoes/BuscaOutrosMeses';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import { temMarcaConhecida } from '@/components/ui/IconeMarca';
// Conta em moeda estrangeira (migration 144): `saldo_brl` vem pronto do
// backend. O fallback pra `saldo` mantem tudo certo antes da migration e em
// payload antigo no cache do SWR, onde `saldo` ja e BRL.
import { saldoNaBase, cartaoForaDaBase } from '@/lib/moeda';
import { fmtDataBR } from '@/lib/data-br';
import useSWR, { useSWRConfig } from 'swr';
import { contaDebitoDoFiltro, saldoInicialDaConta, saldoPrevistoDaConta } from '@/lib/saldo-conta';
import { ymHojeSP, somarMeses } from '@/lib/previstos';
import { hojeSP, competenciaAtual, competenciaVizinha, cicloPorCompetencia, labelCompetencia } from '@/lib/ciclo-fatura';
import { carregarLancamentosDaFatura } from '@/lib/fatura-lista-busca';
import { partesDaFatura, somarFatura, valorNaFatura, type PartesDaFatura } from '@/lib/valor-fatura';
import {
  faturasDoMes, linhaPassa, montarListaComFaturas, totaisDasFaturas, deslocamentosDoMes,
  type LinhaFatura, type ItemLista,
} from '@/lib/faturas-na-lista';
import dynamic from 'next/dynamic';
import {
  Plus, Search, Filter, Download, Upload, ChevronDown, X,
  TrendingUp, TrendingDown, Wallet, Clock, MoreVertical,
  Edit2, Trash2, Eye, EyeOff, ArrowUpRight, ArrowDownRight, ArrowLeftRight,
  CheckCircle2, AlertCircle, FileText, Sparkles, Calendar,
  ChevronLeft, ChevronRight, SplitSquareHorizontal, Merge, Wrench, CreditCard, Building2, Users, Undo2 } from 'lucide-react';
import { useValores } from '@/lib/valores-ocultos';
import BotaoOlhoValores from '@/components/ui/BotaoOlhoValores';
import { csvTransacoes } from '@/lib/csv-transacoes';
import { chegouNaConta } from '@/lib/transferencia-conta';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { contasDoPessoal, contasDaEmpresa, ehLancamentoDaEmpresa } from '@/lib/conta-empresa';
import { useTemaCategoria } from '@/contexts/CategoriasUserContext';
import { useTemMarca } from '@/contexts/MarcasCustomContext';

const BRAND = 'hsl(var(--primary))';

// Detalhe da fatura (o mesmo da tela de cartões). Só carrega quando abre.
const LancamentosDivididos = dynamic(() => import('@/components/divisao/LancamentosDivididos'), { ssr: false });
const DetalhesCartaoModal = dynamic(() => import('@/components/cartoes/DetalhesCartaoModal'), { ssr: false });

// 'YYYY-MM-DD' → 'DD/MM'
const ddmm = (iso?: string | null) => (iso && iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

// Quantas faturas à frente da atual dá pra navegar (mesmo teto dos meses).
const MAX_FATURA_FUTURA = 12;

const fmtData = (d: string) => fmtDataBR(d, { day: '2-digit', month: 'short' });

// Final do cartão que fez a compra. Os dois trilhos do Open Finance gravam em
// colunas diferentes — Pluggy em `pluggy_card`, Celcoin em `of_card`.
const cardDaTx = (t: any): string | null => t?.of_card || t?.pluggy_card || null;

type Tipo   = 'todos' | 'Gasto' | 'Recebimento';
type Status = 'todos' | 'pago' | 'pendente' | 'na_fatura';
// Valores especiais do filtro de conta (nunca colidem com nome de carteira).
const FILTRO_SO_CONTAS = '__so_contas__';
const FILTRO_SO_CARTOES = '__so_cartoes__';

const mesAtual = new Date().toISOString().slice(0, 7);

// ─────────────────────────────────────────────────────────────
// PÁGINA
// ─────────────────────────────────────────────────────────────
// ── Grid da tabela de movimentações (cabeçalho E linhas usam os DOIS) ──────
// ⚠️ A min-width do container PRECISA acomodar a soma das colunas, senão as
// últimas (VALOR e o menu ⋮) ficam cortadas e INALCANÇÁVEIS no scroll do mobile
// — foi exatamente o bug de jul/2026 (minWidth era 764, faltavam 110px).
// Conta: fixas 44+64+130+110+100+110+40 = 598 · flexível mín. 160 ·
// gaps 7×12 (gap-3) = 84 · px-4 = 32  →  874. Usamos 880 (folga).
const GRID_COLS  = '44px minmax(160px,1fr) 64px 130px 110px 100px 110px 40px';
const GRID_MIN_W = 880;

export default function TransacoesClient({ phoneInicial, initialData }: { phoneInicial?: string; initialData?: any } = {}) {
  const fmt = useDinheiro();
  const moedaBase = useMoedaBase();
  // ⚠️ Diálogos PRÓPRIOS, não window.confirm/alert: o painel é aberto pelo
  // navegador embutido do WhatsApp (link que a Sora manda), e ali o nativo é
  // descartado em silêncio — confirm() devolve false e o clique morre. Foi o
  // relato "o botão de excluir não funciona". Ver contexts/ConfirmContext.
  const confirmar = useConfirmar();
  const decidir = useDecidir();
  const avisar = useAvisar();
  const { phone: authPhone, podeUsar, perfil, user } = useAuth();
  const phone = authPhone || phoneInicial || ''; // SSR: phone do servidor até hidratar
  const podeImportarOFX = podeUsar('import_ofx');
  // Em grupo compartilhado (não-Pessoal), mostra o avatar de quem fez cada lançamento.
  const compartilhado = !/pessoal/i.test((perfil?.grupo_ativo as any)?.nome || '');
  // ⚠️ A FOTO VEM DAQUI, não da transação. Ela é base64 e vinha embutida em
  // CADA linha do `criador` — 500 transações baixavam 500 cópias da mesma foto
  // (medido: 12,42 MB numa abertura desta aba, contra 0,41 MB sem). Ver
  // `lib/useAvatarMembros.ts`.
  const avatares = useAvatarMembros((perfil?.grupo_ativo as any)?.id, compartilhado);
  const podeImportarCSV = podeUsar('import_csv');
  const podeImportar = podeImportarOFX || podeImportarCSV;
  const podeExportar = podeUsar('export_dados');

  const [modalOpen,setModalOpen]= useState(false);
  const { ocultos: ocultar } = useValores();
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  const botaoImportarRef = useRef<HTMLButtonElement>(null);
  const [ancoraMenu, setAncoraMenu] = useState<{ top: number; right: number } | null>(null);
  // Rolar ou redimensionar com o menu aberto o deixaria descolado do botão.
  useEffect(() => {
    if (!importMenuOpen) return;
    const fechar = () => setImportMenuOpen(false);
    window.addEventListener('resize', fechar);
    window.addEventListener('scroll', fechar, { passive: true });
    return () => { window.removeEventListener('resize', fechar); window.removeEventListener('scroll', fechar); };
  }, [importMenuOpen]);
  const [importarFormato, setImportarFormato] = useState<'ofx' | 'csv' | 'pdf' | null>(null);
  // `ir` = leva até onde a importação foi parar (mês ou fatura).
  const [importToast, setImportToast] = useState<{ texto: string; ir?: { rotulo: string; acao: () => void } } | null>(null);
  const [rowMenuOpen, setRowMenuOpen] = useState<string | null>(null);
  const [editTx, setEditTx] = useState<any | null>(null);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [loteOpen, setLoteOpen] = useState(false);
  const [ratearTx, setRatearTx] = useState<any | null>(null);
  const [juntarTx, setJuntarTx] = useState<any | null>(null);
  // Compra do cartão dividida com outra pessoa (migration 206).
  const [dividirTx, setDividirTx] = useState<any | null>(null);

  // Filtros
  const [busca,    setBusca]    = useState('');
  const [tipo,     setTipo]     = useState<Tipo>('todos');
  const [status,   setStatus]   = useState<Status>('todos');
  const [catFiltro,setCatFiltro]= useState('todas');
  const [contaId,  setContaId]  = useState('todas');
  const [membroFiltro, setMembroFiltro] = useState('todos'); // só em grupo compartilhado
  const [cartaoFiltro, setCartaoFiltro] = useState('todos'); // por cartão virtual (Open Finance)
  // Lançamentos da conta "só da empresa" (Sora Negócios): escondidos por padrão.
  const [mostrarEmpresa, setMostrarEmpresa] = useState(false);

  // Mês visualizado (0 = atual, -1 = anterior, +1 = próximo…). Passado: ver
  // transações importadas de OFX de meses anteriores. FUTURO: parcelas a vencer
  // e gastos fixos já provisionados — sem isso não dava pra EXCLUIR um
  // lançamento futuro (era o único jeito de chegar nele). Teto de 12 meses pra
  // não virar navegação infinita em meses vazios.
  const MAX_MES_FUTURO = 12;
  const [mesIndex, setMesIndex] = useState(0);
  const refDate = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + mesIndex, 1);
  }, [mesIndex]);
  const mesRef = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}`;
  const mesLabel = refDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  // ── Dados via SWR: cache em memória → revisitar a tela ou trocar de mês é
  // instantâneo (mostra o último dado e revalida em silêncio). keepPreviousData
  // evita piscar pra vazio ao navegar entre meses.
  // Aba "Arquivadas" (migration 131). ⚠️ Entra na CHAVE do SWR, senão as duas
  // visões compartilhariam o mesmo cache e a lista normal apareceria com as
  // arquivadas dentro (ou o contrário) até revalidar.
  const [verArquivadas, setVerArquivadas] = useState(false);
  const { data: txData, mutate: mTx } = useApi(
    phone ? chave.transacoes(phone, { mes: mesRef, limit: 500, arquivadas: verArquivadas }) : null,
    () => api.transacoes.listar(phone, { mes: mesRef, limit: 500, ...(verArquivadas ? { arquivadas: 1 as const } : {}) }),
    // ⚠️ O fallback do SSR é da lista NORMAL — servi-lo na aba de arquivadas
    // mostraria transações visíveis como se estivessem escondidas.
    { fallbackData: verArquivadas ? undefined : initialData?.tx },
  );
  const { data: wData,  mutate: mW }  = useApi(phone ? chave.wallets(phone) : null,            () => api.wallets.listar(phone), { fallbackData: initialData?.wallets });
  const { data: rData,  mutate: mR }  = useApi(phone ? chave.resumo(phone, mesRef) : null,   () => api.transacoes.resumo(phone, mesRef), { fallbackData: initialData?.resumo });

  const wallets: any[] = wData ?? [];
  const resumo: any    = rData ?? { receitas: 0, gastos: 0, por_categoria: [] };

  // ── Visão "Por fatura" ─────────────────────────────────────────────────────
  //
  // ⚠️ SÓ A FONTE DA LISTA MUDA. Filtros, totais, seleção, edição e exclusão são
  // os mesmos da visão por mês — que já funcionam — e passam a operar sobre os
  // lançamentos da fatura escolhida. Nenhum total do painel, dos relatórios ou
  // do WhatsApp é tocado: é só outra forma de olhar a mesma lista.
  //
  // ⚠️ QUAIS LANÇAMENTOS sai de `lib/fatura-lista.ts`, a MESMA regra do detalhe
  // do cartão. As duas telas têm de mostrar a mesma lista pra mesma fatura.
  const [visao, setVisao] = useState<'mes' | 'fatura' | 'divididos'>('mes');
  const cartoesCredito = useMemo(() => wallets.filter((w) => w.tipo === 'Crédito'), [wallets]);
  const [cartaoFaturaId, setCartaoFaturaId] = useState<string | null>(null);
  const cartaoFatura: any = cartoesCredito.find((c) => c.id === cartaoFaturaId) ?? cartoesCredito[0] ?? null;
  // Quão à frente/atrás da fatura atual (0 = a atual). Navega FATURAS pelo ciclo
  // real, não meses do calendário — igual ao detalhe do cartão.
  const [offsetFatura, setOffsetFatura] = useState(0);
  const porFatura = visao === 'fatura' && !!cartaoFatura;
  const compAtualFatura = cartaoFatura ? competenciaAtual(cartaoFatura) : null;
  const compFatura = cartaoFatura && compAtualFatura
    ? (offsetFatura === 0 ? compAtualFatura : competenciaVizinha(cartaoFatura, compAtualFatura, offsetFatura))
    : null;
  const cicloFatura = cartaoFatura && compFatura ? cicloPorCompetencia(cartaoFatura, compFatura) : null;
  // ⚠️ `useSWR` direto, não `useApi`: o `useApi` registraria no LoadingGate e a
  // baleia cobriria a página inteira a cada troca de fatura. Sem
  // `keepPreviousData` de propósito: mostrar a lista da fatura ANTERIOR enquanto
  // a nova carrega faria um total piscar errado (o detalhe do cartão já teve
  // esse defeito, medido: R$ 3.190,81 piscando onde o certo era R$ 287,27).
  const chaveFatura = porFatura && phone && compFatura
    ? ['fatura-lista', phone, cartaoFatura.id, compFatura, cartaoFatura.nome, cartaoFatura.dia_fechamento ?? '', cartaoFatura.dia_vencimento ?? '', cartaoFatura.of_bill_atual ?? '']
    : null;
  const { data: fatData, mutate: mFat, error: erroFatura } = useSWR(
    chaveFatura,
    () => carregarLancamentosDaFatura(phone, cartaoFatura, compFatura as string)
      .then((r) => ({ transacoes: r.transacoes, total: r.transacoes.length })),
    { revalidateOnFocus: false },
  );
  // O VALOR da fatura vem do servidor (`faturaVista`), a mesma fonte do card do
  // cartão e do WhatsApp — nunca da soma da lista.
  const { data: fatStatus } = useSWR(
    porFatura && phone && compFatura ? ['fatura-status', phone, cartaoFatura.id, compFatura] : null,
    () => api.wallets.faturaStatus(phone, cartaoFatura.id, compFatura as string),
    { revalidateOnFocus: false },
  );
  const [detalheFaturaAberto, setDetalheFaturaAberto] = useState(false);
  // Fatura é na moeda do CARTÃO; a lista de lançamentos, na moeda do grupo.
  const fmtCartao = useDinheiro({ moeda: cartaoFatura?.moeda });
  const faturaForaDaBase = cartaoFatura ? cartaoForaDaBase(cartaoFatura, moedaBase) : false;

  const txs: any[] = useMemo(
    () => (porFatura ? (fatData?.transacoes ?? []) : (txData?.transacoes ?? [])),
    [porFatura, fatData, txData],
  );

  // ── "Cartões: Compras | Faturas" (pedido do Arisson, nov/2026) ─────────────
  // Em "Faturas", as compras do cartão saem da lista e cada cartão vira UMA
  // linha: a fatura que vence no mês (regra em lib/faturas-na-lista.ts). Só a
  // TELA muda. Preferência do aparelho, por pessoa.
  const chaveCartoesComo = `sora-transacoes-cartoes:${user?.id || 'anon'}`;
  const [cartoesComo, setCartoesComoEstado] = useState<'compras' | 'faturas'>('compras');
  useEffect(() => {
    try { if (localStorage.getItem(chaveCartoesComo) === 'faturas') setCartoesComoEstado('faturas'); } catch { /* sem storage: fica em compras */ }
  }, [chaveCartoesComo]);
  const setCartoesComo = (v: 'compras' | 'faturas') => {
    setCartoesComoEstado(v);
    setSelecionados(new Set());
    try { localStorage.setItem(chaveCartoesComo, v); } catch { /* só não lembra */ }
  };
  const modoFaturas = cartoesComo === 'faturas' && !porFatura && !verArquivadas && cartoesCredito.length > 0;
  // A fatura "atual" de cada cartão vence neste mês ou no seguinte, então a que
  // vence no mês da tela está num de dois deslocamentos. Chaves canônicas: quem
  // passou por Cartões/Dashboard/Previstos já tem o deslocamento 0 e o −1.
  // ⚠️ `useSWR` direto (não `useApi`): a baleia cobriria a página inteira.
  const [offFatA, offFatB] = deslocamentosDoMes(ymHojeSP(), mesRef);
  const { data: fatDataA, error: erroFatA, mutate: mFatA } = useSWR(
    modoFaturas && phone ? chave.faturas(phone, offFatA) : null,
    () => api.wallets.faturas(phone, offFatA), { revalidateOnFocus: false },
  );
  const { data: fatDataB, error: erroFatB, mutate: mFatB } = useSWR(
    modoFaturas && phone ? chave.faturas(phone, offFatB) : null,
    () => api.wallets.faturas(phone, offFatB), { revalidateOnFocus: false },
  );
  const faturasProntas = modoFaturas && !!fatDataA && !!fatDataB;
  const falhaFaturas = modoFaturas && !faturasProntas && (!!erroFatA || !!erroFatB);
  const [faturaAberta, setFaturaAberta] = useState<{ cartao: any; offset: number } | null>(null);
  const carregandoFatura = porFatura && !fatData && !erroFatura;

  // ⚠️ PONTO ÚNICO de atualização da lista. Toda edição otimista (arquivar,
  // excluir, editar, ratear…) passa por aqui e cai no cache da visão que está
  // na tela. Na visão por fatura, a do mês revalida em silêncio depois — senão
  // voltar pra ela mostraria a lista de antes da edição.
  const mListaFn = useCallback((...args: any[]) => {
    if (!porFatura) return (mTx as any)(...args);
    const r = (mFat as any)(...args);
    Promise.resolve(r).then(() => { mTx(); }, () => { mTx(); });
    return r;
  }, [porFatura, mTx, mFat]);
  const mLista = mListaFn as unknown as typeof mTx;

  // ── Visão "Divididos" (sugestão do Arisson, dez/2026) ─────────────────────
  // Só aparece pra quem já dividiu algo com alguém: quem não usa não ganha
  // mais um botão na tela. A lista é de components/divisao/LancamentosDivididos.
  const { mutate: mutarCache } = useSWRConfig();
  const { data: pessoasDivididas, mutate: mPessoas } = useSWR(phone ? 'd:divisoes-pessoas' : null, () => api.divisoes.pessoas(), { revalidateOnFocus: false });
  const divididos = visao === 'divididos';
  const mostraDivididos = divididos || (!!pessoasDivididas?.liberado && pessoasDivididas.pessoas.length > 0);
  const mDivididos = useCallback(() => { void mPessoas(); void mutarCache(chave.divididos(phone)); }, [mPessoas, mutarCache, phone]);
  // Tocar num item abre o que já existe: o detalhe da fatura ou a divisão do gasto.
  function abrirDividido(i: ItemDividido, p: PessoaDividida) {
    if (i.tipo === 'gasto') {
      setDividirTx({ id: i.gasto_id, descricao: i.descricao, observacao: i.descricao, data: i.data, valor: i.valor, dividida_com: p.nome, parte_outro: i.parte, categoria: i.categoria, carteira_nome: i.conta });
      return;
    }
    const cartao = cartoesCredito.find((c) => c.id === i.cartao_id);
    if (!cartao || !i.competencia) return;
    const [ya, ma] = competenciaAtual(cartao).split('-').map(Number);
    const [yb, mb] = i.competencia.split('-').map(Number);
    setFaturaAberta({ cartao, offset: (yb * 12 + mb) - (ya * 12 + ma) });
  }

  function entrarNaVisao(v: 'mes' | 'fatura' | 'divididos') {
    if (v === visao) return;
    setSelecionados(new Set());
    setRowMenuOpen(null);
    if (v === 'fatura') {
      // A fatura já É de uma conta (o cartão): o filtro de conta e a aba de
      // arquivadas não se aplicam a ela.
      setContaId('todas');
      setVerArquivadas(false);
    }
    setVisao(v);
  }

  // Leva pra fatura `comp` ('YYYY-MM' do vencimento) de um cartão.
  function verFatura(cartao: any, comp: string) {
    const [ya, ma] = competenciaAtual(cartao).split('-').map(Number);
    const [yb, mb] = comp.split('-').map(Number);
    setCartaoFaturaId(cartao.id);
    setOffsetFatura((yb * 12 + mb) - (ya * 12 + ma));
    entrarNaVisao('fatura');
  }
  // Leva pro mês `ym` da visão por mês.
  function verMes(ym: string) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date();
    setMesIndex(Math.min(MAX_MES_FUTURO, (y * 12 + m) - (d.getFullYear() * 12 + d.getMonth() + 1)));
    entrarNaVisao('mes');
  }

  // ── Conciliar previsto manual × cobrança IGUAL do banco ────────────────────
  // ⚠️ `useSWR` direto, não `useApi`: é sugestão secundária, e o `useApi`
  // registraria no LoadingGate — a baleia cobriria a aba inteira esperando um
  // extra. Falha = lista vazia (o servidor já responde 200 com `[]`).
  const { data: concData, mutate: mConc } = useSWR(
    phone && !verArquivadas ? chave.conciliaveis(phone) : null,
    () => api.transacoes.conciliaveis(phone),
    { revalidateOnFocus: false, dedupingInterval: 10000 },
  );
  const [dispensados, setDispensados] = useState<Set<string>>(new Set());
  useEffect(() => { setDispensados(lerDispensados()); }, []);   // localStorage só no client
  const paresConciliar: ParConciliavel[] = useMemo(
    () => (concData?.pares ?? []).filter((p) => !dispensados.has(idPar(p))),
    [concData, dispensados],
  );
  const parPorPrevisto = useMemo(
    () => new Map(paresConciliar.map((p) => [p.previsto.id, p] as const)),
    [paresConciliar],
  );
  const [parAberto, setParAberto] = useState<ParConciliavel | null>(null);
  const [loteAberto, setLoteAberto] = useState(false);

  // ── Transferência entre contas próprias (sugestão, o cliente confirma) ──────
  // Mesmo motivo do `useSWR` direto acima: sugestão secundária fora do LoadingGate.
  const { data: transfData, mutate: mTransf } = useSWR(
    phone && !verArquivadas ? chave.transferenciasSugeridas(phone) : null,
    () => api.transacoes.transferenciasSugeridas(phone),
    { revalidateOnFocus: false, dedupingInterval: 10000 },
  );
  const [transfDispensados, setTransfDispensados] = useState<Set<string>>(new Set());
  useEffect(() => { setTransfDispensados(lerTransfDispensados()); }, []);
  const paresTransf: ParTransferencia[] = useMemo(
    () => (transfData?.pares ?? []).filter((p) => !transfDispensados.has(idParTransf(p))),
    [transfData, transfDispensados],
  );
  // ── Saída de conta que pagou uma fatura (sugestão, o cliente confirma) ──────
  // ⚠️ Cara no servidor (calcula as faturas de cada cartão): 10 min de cache e
  // sem revalidar ao voltar pra aba — fatura fechada não muda de minuto a minuto.
  const { data: pagFatData, mutate: mPagFat } = useSWR(
    phone && !verArquivadas ? chave.pagamentosFaturaSugeridos(phone) : null,
    () => api.transacoes.pagamentosFaturaSugeridos(phone),
    { revalidateOnFocus: false, revalidateIfStale: false, dedupingInterval: 600000 },
  );
  const [pagFatDispensados, setPagFatDispensados] = useState<Set<string>>(new Set());
  useEffect(() => { setPagFatDispensados(lerPagFatDispensados()); }, []);
  const paresPagFat: ParPagamentoFatura[] = useMemo(
    () => (pagFatData?.pares ?? []).filter((p) => !pagFatDispensados.has(idParPagFat(p))),
    [pagFatData, pagFatDispensados],
  );
  async function vincularPagFat(p: ParPagamentoFatura, desfazer = false) {
    await api.transacoes.vincularPagamentoFatura({
      transacao_id: p.saida.id, cartao_id: p.fatura.cartao_id, competencia: p.fatura.competencia, desfazer,
    });
    mLista((cur: any) => cur ? { ...cur, transacoes: (cur.transacoes || []).map((t: any) => (t.id === p.saida.id ? { ...t, transferencia: !desfazer } : t)) } : cur, { revalidate: true });
    mR();
    if (desfazer) mPagFat();
  }

  async function marcarTransf(p: ParTransferencia, desfazer = false) {
    await api.transacoes.marcarTransferencia({ saida_id: p.saida.id, entrada_id: p.entrada.id, desfazer });
    // As duas linhas mudam de "gasto/receita" pra "transferência" na lista e
    // saem dos totais: lista e resumo revalidam. A sugestão NÃO é revalidada
    // aqui — o item marcado fica na tela com "Desfazer".
    const ids = new Set([p.saida.id, p.entrada.id]);
    mLista((cur: any) => cur ? { ...cur, transacoes: (cur.transacoes || []).map((t: any) => (ids.has(t.id) ? { ...t, transferencia: !desfazer } : t)) } : cur, { revalidate: true });
    mR();
    if (desfazer) mTransf();
  }

  // Em passadas (o servidor junta até 150 por vez e diz quantas restam). Para se
  // uma passada não juntar nada: repetir só bateria no mesmo erro.
  async function juntarTodas(progresso: (feitas: number) => void) {
    let feitas = 0;
    for (let i = 0; i < 40; i++) {
      const r = await api.transacoes.conciliarTodos([...dispensados]);
      feitas += r.juntadas;
      progresso(feitas);
      if (!r.restantes || !r.juntadas) break;
    }
    mConc();
    mLista();
    return feitas;
  }

  async function conciliarPar(p: ParConciliavel) {
    // Quem fica é a linha do BANCO, herdando nome e categoria do previsto; o
    // servidor reconfere a prova e recusa se não for a mesma cobrança.
    await api.transacoes.fundir({ manter_id: p.banco.id, descartar_id: p.previsto.id, herdar_rotulo: true });
    setParAberto(null);
    // A fusão JÁ aconteceu: daqui pra baixo é só a tela alcançar o servidor.
    mConc((cur) => cur ? { pares: cur.pares.filter((x) => idPar(x) !== idPar(p)) } : cur, { revalidate: true });
    mLista((cur: any) => cur ? {
      ...cur,
      transacoes: (cur.transacoes || [])
        .filter((t: any) => t.id !== p.previsto.id)
        .map((t: any) => (t.id === p.banco.id ? {
          ...t,
          observacao: p.previsto.observacao || t.observacao,
          categoria: p.previsto.categoria || t.categoria,
        } : t)),
      total: Math.max(0, (cur.total || 1) - 1),
    } : cur, { revalidate: true });
    mR();
    setImportToast({ texto: `✓ Conciliado: “${(p.previsto.observacao || '').trim() || 'lançamento'}” agora é um só, pago pelo banco.` });
    setTimeout(() => setImportToast(null), 5000);
  }

  // Revalida tudo (usado após criar/importar transação).
  const carregar = useCallback(() => { mLista(); mW(); mR(); mDivididos(); }, [mLista, mW, mR, mDivididos]);

  // ── Filtros aplicados ──────────────────────────────────────
  // Nomes dos cartões, pro filtro "só contas" × "só cartões" (pedido do Robert:
  // ver o caixa sem o cartão misturado, sem tirar o cartão da aba).
  const nomesCartao = useMemo(() => new Set(wallets.filter((w) => w.tipo === 'Crédito').map((w) => w.nome)), [wallets]);
  // Conta da linha pelo NOME, do jeito que o servidor casa (chavePessoa), pro
  // "Dividir com alguém" decidir igual a ele.
  const carteirasPorChave = useMemo(() => new Map(wallets.map((w) => [chavePessoa(w.nome), w])), [wallets]);
  const carteiraDaLinha = (nome: string | null | undefined) => carteirasPorChave.get(chavePessoa(nome)) ?? null;
  // Situação de cada linha (pago / pendente / "Fatura de X") — fonte única em
  // lib/situacao-transacao.ts. Parcela de cartão que ainda não chegou não é
  // conta a pagar: vai numa fatura. Filtro, quadro de pendentes, CSV e a linha
  // leem daqui, pra nunca discordarem entre si.
  const mapaCartoes = useMemo(() => mapaDeCartoes(wallets), [wallets]);
  const hojeLista = hojeSP();
  const situacaoDe = useCallback(
    (t: any) => situacaoDaTransacao(t, cartaoDaTransacao(mapaCartoes, t), hojeLista),
    [mapaCartoes, hojeLista],
  );
  const txsBase = useMemo(() => {
    return txs.filter(t => {
      const q = busca.toLowerCase();
      const matchBusca  = !q || t.observacao?.toLowerCase().includes(q) || t.categoria?.toLowerCase().includes(q);
      const matchTipo   = tipo === 'todos' || t.tipo === tipo;
      const matchCat    = catFiltro === 'todas' || chaveCategoria(t.categoria) === catFiltro;
      const nomeConta   = t.carteira_nome || t.wallet_nome;
      const matchConta  = contaId === 'todas'
        || (contaId === FILTRO_SO_CONTAS ? !nomesCartao.has(nomeConta)
          : contaId === FILTRO_SO_CARTOES ? nomesCartao.has(nomeConta)
          : nomeConta === contaId || chegouNaConta(t, carteirasPorChave.get(chavePessoa(contaId))));
      const matchStatus = status === 'todos' || situacaoDe(t).tipo === status;
      const matchMembro = membroFiltro === 'todos' || t.criado_por === membroFiltro;
      const matchCartao = cartaoFiltro === 'todos' || cardDaTx(t) === cartaoFiltro;
      return matchBusca && matchTipo && matchCat && matchConta && matchStatus && matchMembro && matchCartao;
    });
  }, [txs, busca, tipo, status, catFiltro, contaId, membroFiltro, cartaoFiltro, nomesCartao, situacaoDe, carteirasPorChave]);

  // ⚠️ CONTA "SÓ DA EMPRESA" (nov/2026, relato do Robert): os lançamentos dela
  // já não entram em total nenhum (`ignorar_em = 'empresa'`), mas seguiam na
  // lista — e quem olha a lista lê "a empresa está no meu pessoal". Agora saem
  // da lista por padrão, com uma faixa dizendo quantos e um "mostrar".
  // Escolher a conta da empresa no filtro é pedido explícito: aí aparecem.
  // ⚠️ Escondidas saem de TUDO que lê `txsFiltradas` (contador, seleção,
  // rodapé): o rodapé tem de somar exatamente o que a lista mostra.
  const nomesEmpresa = useMemo(() => new Set(contasDaEmpresa(wallets).map((w) => w.nome)), [wallets]);
  const verEmpresa = mostrarEmpresa || nomesEmpresa.has(contaId);
  const { txsFiltradas: txsSemFaturas, qtdEmpresaEscondida, qtdEmpresaNaLista } = useMemo(() => {
    const daEmpresa = txsBase.filter((t) => ehLancamentoDaEmpresa(t, nomesEmpresa)).length;
    if (verEmpresa || !daEmpresa) return { txsFiltradas: txsBase, qtdEmpresaEscondida: 0, qtdEmpresaNaLista: daEmpresa };
    return {
      txsFiltradas: txsBase.filter((t) => !ehLancamentoDaEmpresa(t, nomesEmpresa)),
      qtdEmpresaEscondida: daEmpresa,
      qtdEmpresaNaLista: 0,
    };
  }, [txsBase, verEmpresa, nomesEmpresa]);

  // "Cartões: Faturas": tira as compras do cartão e intercala as faturas do mês.
  // ⚠️ `txsFiltradas` passa a ser o que a LISTA MOSTRA — contador, seleção e
  // totais leem dela, e o rodapé tem de somar exatamente o que está na tela.
  // Enquanto as faturas não chegam (ou se falharem), fica a lista de sempre:
  // nada some sem alguma coisa no lugar.
  const comFaturas = useMemo(() => {
    if (!faturasProntas) return null;
    const doMes = faturasDoMes({
      mes: mesRef, hoje: hojeLista, moedaBase,
      respostas: [(fatDataA as any)?.faturas, (fatDataB as any)?.faturas],
    });
    const conta = contaId === FILTRO_SO_CONTAS ? 'so_contas' : contaId === FILTRO_SO_CARTOES ? 'so_cartoes' : contaId;
    const linhas = doMes.linhas.filter((l) => linhaPassa(l, {
      busca, tipo, status, categoria: catFiltro, conta,
      outroFiltro: membroFiltro !== 'todos' || cartaoFiltro !== 'todos',
    }));
    return montarListaComFaturas({
      txs: txsSemFaturas, linhas,
      cartoes: cartoesCredito.map((c) => ({ id: c.id, nome: c.nome })),
      semCambio: doMes.semCambio,
    });
  }, [faturasProntas, fatDataA, fatDataB, mesRef, hojeLista, moedaBase, contaId, busca, tipo, status, catFiltro,
      membroFiltro, cartaoFiltro, txsSemFaturas, cartoesCredito]);
  const txsFiltradas = comFaturas ? comFaturas.txs : txsSemFaturas;
  const linhasFatura: LinhaFatura[] = useMemo(() => comFaturas?.linhas ?? [], [comFaturas]);
  const totFaturas = useMemo(() => totaisDasFaturas(linhasFatura), [linhasFatura]);
  const itensLista: ItemLista<any>[] = useMemo(
    () => comFaturas?.itens ?? txsFiltradas.map((tx) => ({ tipo: 'tx' as const, tx })),
    [comFaturas, txsFiltradas],
  );

  // ── Métricas calculadas das filtradas ──────────────────────
  //
  // ⚠️ Transferência não é receita NEM despesa, e a regra tem de ser a MESMA
  // dos dois lados. Estava só nas despesas: as receitas somavam tudo que fosse
  // `Recebimento`, inclusive o "Pagamento da fatura" do cartão — que é a mesma
  // grana saindo da conta e entrando no cartão, não dinheiro novo. Medido numa
  // conta real: R$ 4.952,39 exibidos onde a receita de verdade era R$ 2.143,56,
  // porque dois pagamentos de fatura (R$ 2.243,60 + R$ 565,68) entraram como
  // ganho do mês.
  //
  // É o mesmo `ehTransferencia` do backend (services/resumoTransacoes.js) —
  // manter os dois iguais é o que faz o card bater com o /resumo.
  // ⚠️ `ignorar_em` (regra "não considerar", migration 146) TAMBÉM sai daqui,
  // nos dois escopos. Sem esta linha, o total desta página contaria a linha
  // ignorada enquanto o dashboard não contaria — o "número mágico" que este
  // comentário inteiro existe pra evitar. Espelha `ehTransferencia` do backend
  // (services/resumoTransacoes.js) e o de lib/ssr-data.ts.
  const ehTransferencia = useCallback((t: any) =>
    !!t.ignorar_em
    || t.transferencia === true || ehPagamentoFatura(t.categoria)
    || ehPagamentoFaturaLegado(t.categoria) || t.categoria === 'Transferências',
  []);

  // ⚠️ AJUSTE DE SALDO TAMBÉM NÃO É RECEITA NEM DESPESA (set/2026). Com o
  // filtro na conta PJ, R$ 3.485,18 de acerto de saldo entravam como "receita"
  // do mês. É o mesmo `ehAjusteSaldo` do backend, que já tira o ajuste do
  // /resumo — sem ele aqui, o card desta página voltaria a divergir do dashboard.
  const ehAjuste = useCallback((t: any) => !ehTransferencia(t) && ehAjusteSaldo(t.categoria), [ehTransferencia]);
  const contaNoResultado = useCallback((t: any) => !ehTransferencia(t) && !ehAjusteSaldo(t.categoria), [ehTransferencia]);

  const receitasTotal = useMemo(() =>
    txsFiltradas.filter(t => t.tipo === 'Recebimento' && contaNoResultado(t))
      .reduce((s, t) => s + (t.valor || 0), 0),
    [txsFiltradas, contaNoResultado]);
  const despesasTotal = useMemo(() =>
    txsFiltradas.filter(t => t.tipo === 'Gasto' && contaNoResultado(t))
      .reduce((s, t) => s + (t.valor || 0), 0),
    [txsFiltradas, contaNoResultado]);
  // Líquido (entrada + / saída −): um ajuste pra cima e outro pra baixo no
  // mesmo filtro se compensam, como no saldo da conta.
  const ajustesTotal = useMemo(() =>
    txsFiltradas.filter(ehAjuste)
      .reduce((s, t) => s + (t.tipo === 'Gasto' ? -1 : 1) * (t.valor || 0), 0),
    [txsFiltradas, ehAjuste]);
  const temAjuste = useMemo(() => txsFiltradas.some(ehAjuste), [txsFiltradas, ehAjuste]);
  // ⚠️ PENDENTE A RECEBER E A PAGAR SÃO SEPARADOS. O card somava os dois num
  // número só — com o filtro na conta PJ, R$ 11.900 de uma receita pendente
  // apareciam como "pendentes" do mesmo jeito que uma conta a pagar. Mesmo
  // universo de antes (toda linha não paga), só dividido pelo tipo: a soma dos
  // dois é exatamente o total antigo.
  // ⚠️ Parcela de cartão fica FORA (nov/2026): ela é cobrada dentro da fatura,
  // e a fatura já tem a própria conta — somá-la aqui como "a pagar" contava a
  // mesma compra duas vezes pra quem olhasse os dois números.
  const pendentes = useMemo(() => {
    let aReceber = 0, aPagar = 0, qtd = 0;
    for (const t of txsFiltradas) {
      if (situacaoDe(t).tipo !== 'pendente') continue;
      qtd++;
      if (t.tipo === 'Recebimento') aReceber += t.valor || 0; else aPagar += t.valor || 0;
    }
    // "Cartões: Faturas": a fatura em aberto É a conta a pagar do cartão (as
    // compras dela não estão na lista, então não há o que contar em dobro).
    return { aReceber, aPagar: aPagar + totFaturas.aPagar, qtd: qtd + totFaturas.abertas };
  }, [txsFiltradas, situacaoDe, totFaturas]);

  // ⚠️ O QUE `receitasTotal`/`despesasTotal` DEIXAM DE FORA.
  // Os dois excluem transferência (pagamento de fatura, Pix entre contas
  // próprias) — e com razão: contar o pagamento da fatura como despesa conta em
  // DOBRO, porque cada compra dela já foi somada uma a uma.
  //
  // Só que a linha de totais fica logo ABAIXO das linhas, e a pessoa vai
  // conferir somando o que vê. Se essas transações aparecem na lista e somem do
  // total sem explicação, o rodapé vira aquele "número mágico" que não bate com
  // a tela. Por isso elas ganham bloco PRÓPRIO: receitas + despesas +
  // transferências cobrem TODAS as linhas filtradas, nada evapora.
  // ⚠️ As IGNORADAS entram aqui junto com as transferências — é o que a tela
  // mostra em cada linha ("Transferência", igual ao pagamento de fatura), e o
  // rodapé tem de somar o mesmo que a lista exibe. O invariante segue de pé:
  // receitas + despesas + transferências cobrem TODAS as linhas, nada evapora.
  const transferenciasTotal = useMemo(() =>
    txsFiltradas.filter(t => ehTransferencia(t)).reduce((s, t) => s + (t.valor || 0), 0),
    [txsFiltradas, ehTransferencia]);

  // ⚠️ NA VISÃO POR FATURA os quadros são os DA FATURA. Estorno não é receita
  // (segue fora do dashboard e dos relatórios), mas com "Receitas R$ 0,00" aqui
  // a pessoa via R$ 401,92 de despesas, uma fatura de R$ 322,79 e nenhum sinal
  // dos R$ 79,13 que descontaram (pergunta do Breno, 15/12/2026).
  const partesFat = useMemo(() => (porFatura ? partesDaFatura(txsFiltradas) : null), [porFatura, txsFiltradas]);

  // Conta "só da empresa" (Sora Negócios) fica fora do saldo pessoal.
  const saldoTotal = useMemo(() =>
    contasDoPessoal(wallets).filter(w => w.tipo !== 'Crédito').reduce((s, w) => s + (saldoNaBase(w, moedaBase) ?? 0), 0),
    [wallets, moedaBase]);

  // ── SALDO DA CONTA FILTRADA (atual e previsto) ─────────────────────────────
  //
  // ⚠️ O card de saldo ignorava o filtro de conta: com a Inter PJ selecionada
  // ele seguia somando todas (R$ 6.294,15), enquanto os outros três cards
  // obedeciam. Com uma conta de DÉBITO no filtro, ele passa a ser o saldo dela,
  // e embaixo vem o previsto do fim do mês — pelo motor do Extrato dos
  // Previstos (`lib/saldo-conta.ts`, travado em `eval:saldo-conta`).
  const contaFiltrada = useMemo(() => contaDebitoDoFiltro(contaId, wallets), [contaId, wallets]);
  const ymHoje = ymHojeSP();
  const querPrevisto = !!phone && !!contaFiltrada;
  // ⚠️ `useSWR` DIRETO, e não `useApi`: o `useApi` registra no LoadingGate, e o
  // primeiro carregamento cobriria a PÁGINA INTEIRA com a tela de espera só
  // porque a pessoa escolheu uma conta no filtro. Este é um dado secundário: a
  // lista continua na tela e só a linha do previsto espera. Chaves e janelas
  // são as mesmas do Extrato, então quem passou por lá não paga requisição.
  const swrSecundario = { revalidateOnFocus: false, keepPreviousData: true, dedupingInterval: 4000 };
  const { data: txMesAtual, error: erroTxMes } = useSWR(
    querPrevisto ? chave.transacoes(phone, { mes: ymHoje, limit: 500 }) : null,
    () => api.transacoes.listar(phone, { mes: ymHoje, limit: 500 }), swrSecundario,
  );
  const { data: recsConta, error: erroRecs } = useSWR(
    querPrevisto ? chave.recorrencias(phone) : null,
    () => api.recorrencias.listar(phone), swrSecundario,
  );
  const { data: ocorrConta, error: erroOcorr } = useSWR(
    querPrevisto ? chave.ocorrencias(phone, ymHoje) : null,
    () => api.previstos.ocorrencias(phone, ymHoje, somarMeses(ymHoje, 3)), swrSecundario,
  );
  const saldoConta = useMemo(() => {
    if (!contaFiltrada) return null;
    const atual = saldoInicialDaConta(wallets, contaFiltrada.nome, moedaBase);
    const base = { conta: contaFiltrada.nome as string, atual };
    // Sem transações do mês ou sem as contas fixas não há previsão honesta —
    // melhor dizer que não deu do que exibir um número que ignora metade.
    if (erroTxMes || erroRecs) return { ...base, estado: 'erro' as const };
    // Ocorrências falhando = sem baixas registradas, exatamente como o Extrato
    // trata (`quitacoes ?? []`).
    if (!txMesAtual || !recsConta || (!ocorrConta && !erroOcorr)) return { ...base, estado: 'carregando' as const };
    const r = saldoPrevistoDaConta({
      hoje: hojeSP(),
      conta: contaFiltrada.nome,
      wallets,
      transacoes: (txMesAtual as any)?.transacoes ?? [],
      recorrencias: (Array.isArray(recsConta) ? recsConta : []) as any[],
      quitacoes: (ocorrConta as any)?.quitacoes ?? [],
      ajustes: (ocorrConta as any)?.ajustes ?? [],
      moedaBase,
    });
    return { ...base, estado: 'pronto' as const, previsto: r.saldoPrevisto, ate: r.ate, estimado: r.temEstimativa };
  }, [contaFiltrada, wallets, txMesAtual, recsConta, ocorrConta, erroTxMes, erroRecs, erroOcorr, moedaBase]);

  // ── Categorias únicas para filtro (ordem alfabética, igual ao
  //    seletor de categoria da edição de transação) ──────────────
  // ⚠️ Pela CHAVE: "🛍️ Compras" e "Compras" são a mesma opção.
  const categorias = useMemo(() => opcoesDeCategoria(txs), [txs]);

  const idsDoMes = useMemo(() => new Set<string>(txs.map((t) => t.id)), [txs]);
  // Cartão escolhido no filtro de conta + o ciclo da fatura que leva o nome do
  // mês na tela. Só quando o período da fatura NÃO é o próprio mês.
  const cartaoDoFiltro = useMemo(() => {
    const cartao: any = cartoesCredito.find((c) => c.nome === contaId);
    if (!cartao?.dia_fechamento) return null;
    const ciclo = cicloPorCompetencia(cartao, mesRef);
    return ciclo.porCiclo && ciclo.ini.slice(0, 7) !== mesRef ? { cartao, ciclo } : null;
  }, [cartoesCredito, contaId, mesRef]);

  // ── Membros que aparecem nas transações (pro filtro "por membro") ──
  const membros = useMemo(() => {
    const map = new Map<string, any>();
    for (const t of txs) {
      if (t.criado_por && t.criador && !map.has(t.criado_por)) map.set(t.criado_por, t.criador);
    }
    return Array.from(map, ([id, c]) => ({ id, ...c }));
  }, [txs]);

  // ── Cartões virtuais que aparecem nas transações (Open Finance) ──
  // Dois trilhos gravam o final do cartão em colunas diferentes: `pluggy_card`
  // (Pluggy) e `of_card` (Celcoin). Ler só uma escondia o cartão do outro.
  const cartoes = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of txs) { const c = cardDaTx(t); if (c) map.set(c, (map.get(c) || 0) + 1); }
    return Array.from(map, ([numero, qtd]) => ({ numero, qtd })).sort((a, b) => b.qtd - a.qtd);
  }, [txs]);

  // ── Ações ──────────────────────────────────────────────────

  // Esconder / trazer de volta. Otimista: some da lista na hora, porque o
  // efeito é visual e reverter é barato (o item volta se a chamada falhar).
  async function handleArquivar(tx: any, arquivar: boolean) {
    try {
      await mLista(async () => { await api.transacoes.arquivar(tx.id, arquivar); return undefined; }, {
        optimisticData: (atual: any) => ({
          ...atual,
          transacoes: (atual?.transacoes || []).filter((t: any) => t.id !== tx.id),
          total: Math.max(0, (atual?.total || 1) - 1),
        }),
        rollbackOnError: true, populateCache: false, revalidate: true,
      });
      mR(); // o resumo do mês também deixa de contar a transação
      setRowMenuOpen(null);
    } catch (e: any) {
      await avisar({ titulo: 'Não consegui ocultar', mensagem: e?.message || 'Tente de novo em instantes.' });
    }
  }

  async function handleDeletar(tx: any) {
    const id = typeof tx === 'string' ? tx : tx?.id;
    const ehParcela = tx && typeof tx !== 'string' && !!tx.parcela_grupo && (tx.parcela_total || 0) > 1;
    let excluirTodas = false;

    // O que está sendo apagado, dito na confirmação: "Excluir esta transação?"
    // sem dizer QUAL obriga a lembrar de qual linha o menu saiu.
    const objeto = tx && typeof tx !== 'string'
      ? [tx.observacao || nomeCategoria(tx.categoria), fmt(Number(tx.valor) || 0)].filter(Boolean).join(' · ')
      : '';
    // ⚠️ Linha do banco (Open Finance) volta no próximo sync — apagar não
    // adianta. Ocultar é o caminho certo, e a confirmação avisa antes.
    const doBanco = tx && typeof tx !== 'string' && !!tx.of_tx_id;

    if (ehParcela) {
      // ⚠️ UMA pergunta com três saídas. Eram DOIS confirm() em sequência em que
      // "Cancelar" do segundo NÃO cancelava — significava "só esta". Quem
      // desistia no segundo apagava uma parcela sem querer.
      const r = await decidir({
        titulo: `Excluir a parcela ${tx.parcela_num}/${tx.parcela_total}?`,
        mensagem: `${objeto ? objeto + '. ' : ''}Essa compra tem ${tx.parcela_total} parcelas. Você pode excluir só esta ou a compra inteira. Não dá pra desfazer.`,
        confirmar: `Só esta (${tx.parcela_num}/${tx.parcela_total})`,
        alternativa: `Todas as ${tx.parcela_total}`,
        perigo: true,
      });
      if (r === 'cancelar') return;
      excluirTodas = r === 'alternativa';
    } else {
      const ok = await confirmar({
        titulo: 'Excluir esta transação?',
        mensagem: (
          <>
            {objeto && <strong className="text-foreground">{objeto}</strong>}
            {objeto && <br />}
            {doBanco
              ? 'Ela veio do seu banco: se você excluir, pode voltar na próxima sincronização. Para tirá-la da vista, use Ocultar. '
              : ''}
            Não dá pra desfazer.
          </>
        ),
        confirmar: 'Excluir',
        perigo: true,
      });
      if (!ok) return;
    }
    setRowMenuOpen(null);
    // Remoção otimista via SWR — some da lista na hora, reverte se a API falhar.
    try {
      await mLista(
        async () => { await api.transacoes.deletar(id, phone, excluirTodas ? { parcelas: 'todas' } : undefined); return undefined; },
        {
          optimisticData: (cur: any) => {
            const remover = excluirTodas
              ? (t: any) => t.parcela_grupo !== tx.parcela_grupo
              : (t: any) => t.id !== id;
            return { ...(cur || { transacoes: [], total: 0 }), transacoes: (cur?.transacoes || []).filter(remover) };
          },
          rollbackOnError: true,
          populateCache: false,
          revalidate: true,
        },
      );
      mR(); // os totais do resumo mudam após excluir
    } catch (e: any) {
      // ⚠️ Antes era alert() — some no WebView do WhatsApp, e aí a FALHA também
      // era invisível: o item voltava à lista (rollback) sem nenhuma explicação.
      await avisar({ titulo: 'Não consegui excluir', mensagem: e?.message || 'Tente de novo em instantes.' });
    }
  }

  // Aplica o MESMO patch a todas as selecionadas (otimista).
  //
  // ⚠️ Mesmo padrão do excluir logo abaixo, e pelos mesmos motivos: lotes de 20
  // pra não derrubar o rate limit ao editar centenas, e `optimisticData` pra a
  // lista mudar no toque em vez de esperar a rede.
  //
  // ⚠️ Só vão os campos que o usuário escolheu. O modal monta o patch e deixa
  // de fora tudo que ficou em "não alterar" — mandar um campo vazio aqui
  // sobrescreveria a categoria certa de centenas de linhas.
  async function handleEditarSelecionados(patch: PatchLote) {
    const ids = Array.from(selecionados);
    if (!ids.length || !Object.keys(patch).length) return;
    const alvo = new Set(ids);
    await mLista(
      async () => {
        for (let i = 0; i < ids.length; i += 20) {
          await Promise.all(ids.slice(i, i + 20).map(id => api.transacoes.editar(id, { ...patch, phone })));
        }
        return undefined;
      },
      {
        optimisticData: (cur: any) => ({
          ...(cur || { transacoes: [], total: 0 }),
          transacoes: (cur?.transacoes || []).map((t: any) => (alvo.has(t.id) ? { ...t, ...patch } : t)),
        }),
        rollbackOnError: true,
        populateCache: false,
        revalidate: true,
      },
    );
    setSelecionados(new Set());
    // O resumo do mês (receitas/gastos/saldo) muda quando o status vira pago.
    mR();
  }

  // Exclui todas as transações selecionadas de uma vez (otimista).
  async function handleExcluirSelecionados() {
    const ids = Array.from(selecionados);
    if (!ids.length) return;
    const plural = ids.length > 1;
    if (!(await confirmar({
      titulo: `Excluir ${ids.length} transaç${plural ? 'ões' : 'ão'}?`,
      mensagem: `${plural ? 'As selecionadas serão apagadas' : 'A selecionada será apagada'}. Não dá pra desfazer.`,
      confirmar: 'Excluir',
      perigo: true,
    }))) return;
    const alvo = new Set(ids);
    try {
      await mLista(
        async () => {
          // Em lotes de 20 (não derruba o rate limit ao excluir centenas).
          for (let i = 0; i < ids.length; i += 20) {
            await Promise.all(ids.slice(i, i + 20).map(id => api.transacoes.deletar(id, phone)));
          }
          return undefined;
        },
        {
          optimisticData: (cur: any) => ({ ...(cur || { transacoes: [], total: 0 }), transacoes: (cur?.transacoes || []).filter((t: any) => !alvo.has(t.id)) }),
          rollbackOnError: true,
          populateCache: false,
          revalidate: true,
        },
      );
      setSelecionados(new Set());
      mR();
    } catch (e: any) {
      await avisar({ titulo: 'Não consegui excluir', mensagem: e?.message || 'Tente de novo em instantes.' });
    }
  }

  function exportarCSV() {
    const statusCsv = (t: any) => {
      const s = situacaoDe(t);
      return s.tipo === 'pago' ? 'Pago' : s.tipo === 'na_fatura' ? rotuloNaFatura(s.competencia, hojeLista) : 'Pendente';
    };
    // Exporta os LANÇAMENTOS (com as compras do cartão), mesmo no modo
    // "Cartões: Faturas": a planilha é dado, não a forma de olhar a tela.
    const blob = new Blob([csvTransacoes(txsSemFaturas, statusCsv)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = porFatura && compFatura ? `fatura-${compFatura}.csv` : `transacoes-${mesAtual}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function limparFiltros() {
    setBusca(''); setTipo('todos'); setStatus('todos'); setCatFiltro('todas'); setContaId('todas'); setMembroFiltro('todos'); setCartaoFiltro('todos');
  }

  const temFiltro = busca || tipo !== 'todos' || status !== 'todos' || catFiltro !== 'todas' || contaId !== 'todas' || membroFiltro !== 'todos' || cartaoFiltro !== 'todos';

  return (
    <>
      <div className="max-w-7xl mx-auto pb-20 space-y-6 overflow-x-clip">

        {/* ═══════════════════════════════════════════════════════
            HERO HEADER
        ═══════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 animate-fade-in border border-border/60"
             style={{ background: 'linear-gradient(135deg, hsl(var(--bg-card)) 0%, hsl(var(--bg-subtle)) 100%)' }}>

          {/* Mesh decorativo */}
          <div className="absolute inset-0 pointer-events-none opacity-50"
               style={{ background: 'radial-gradient(ellipse at top right, hsl(var(--primary) / .12) 0%, transparent 60%)' }} />

          <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div>
              {/* Navegação de meses. Toque 44pt no mobile (regra do projeto);
                  compacto no desktop. Avança até 12 meses pra alcançar parcelas
                  a vencer / fixos provisionados (e poder excluí-los). */}
              {/* Por mês × Por fatura. Só aparece com cartão de crédito
                  cadastrado — sem cartão não existe fatura pra olhar. */}
              {(cartoesCredito.length > 0 || mostraDivididos) && (
                <div role="radiogroup" aria-label="Como ver as transações"
                     className="inline-flex items-center p-1 mb-3 sm:mr-3 rounded-full bg-muted/60 border border-border/60">
                  {([
                    ['mes', 'Por mês', true], ['fatura', 'Por fatura', cartoesCredito.length > 0], ['divididos', 'Divididos', mostraDivididos],
                  ] as const).filter(([, , aparece]) => aparece).map(([v, rotulo]) => (
                    <button key={v} type="button" role="radio" aria-checked={visao === v}
                      onClick={() => entrarNaVisao(v)}
                      className={`h-9 sm:h-8 px-4 rounded-full text-xs font-semibold transition-colors ${
                        visao === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                      }`}>
                      {rotulo}
                    </button>
                  ))}
                </div>
              )}

              {divididos ? null : porFatura ? (
                <div className="mb-3 space-y-2">
                  {/* Qual cartão — só quando há mais de um. */}
                  {cartoesCredito.length > 1 && (
                    <label className="flex items-center gap-2">
                      <CreditCard size={14} className="text-muted-foreground flex-shrink-0" aria-hidden />
                      <span className="sr-only">Cartão da fatura</span>
                      <select
                        value={cartaoFatura.id}
                        onChange={(e) => { setCartaoFaturaId(e.target.value); setOffsetFatura(0); setSelecionados(new Set()); }}
                        className="input py-2 text-sm text-foreground min-w-0 max-w-[260px]"
                      >
                        {cartoesCredito.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="inline-flex items-center gap-1 flex-wrap">
                    <button
                      onClick={() => { setOffsetFatura((o) => o - 1); setSelecionados(new Set()); }}
                      aria-label="Fatura anterior"
                      className="w-11 h-11 sm:w-7 sm:h-7 rounded-full flex items-center justify-center bg-primary/10 hover:bg-primary/20 transition-colors"
                      style={{ color: BRAND }}>
                      <ChevronLeft className="w-[18px] h-[18px] sm:w-[15px] sm:h-[15px]" />
                    </button>
                    <span className="text-[11px] font-semibold uppercase tracking-wider px-2 min-w-[150px] text-center" style={{ color: BRAND }}>
                      Fatura de {compFatura ? labelCompetencia(compFatura) : ''}
                    </span>
                    <button
                      onClick={() => { setOffsetFatura((o) => Math.min(o + 1, MAX_FATURA_FUTURA)); setSelecionados(new Set()); }}
                      disabled={offsetFatura >= MAX_FATURA_FUTURA}
                      aria-label="Próxima fatura"
                      className="w-11 h-11 sm:w-7 sm:h-7 rounded-full flex items-center justify-center bg-primary/10 hover:bg-primary/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      style={{ color: BRAND }}>
                      <ChevronRight className="w-[18px] h-[18px] sm:w-[15px] sm:h-[15px]" />
                    </button>
                    {offsetFatura !== 0 && (
                      <button
                        onClick={() => { setOffsetFatura(0); setSelecionados(new Set()); }}
                        aria-label="Voltar para a fatura atual"
                        className="h-11 sm:h-7 px-3 ml-1 inline-flex items-center rounded-full bg-primary/10 hover:bg-primary/20 transition-colors text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: BRAND }}>
                        Atual
                      </button>
                    )}
                  </div>
                </div>
              ) : (
              <div className="inline-flex items-center gap-1 mb-3 flex-wrap">
                <button
                  onClick={() => setMesIndex(i => i - 1)}
                  aria-label="Mês anterior"
                  className="w-11 h-11 sm:w-7 sm:h-7 rounded-full flex items-center justify-center bg-primary/10 hover:bg-primary/20 transition-colors"
                  style={{ color: BRAND }}>
                  <ChevronLeft className="w-[18px] h-[18px] sm:w-[15px] sm:h-[15px]" />
                </button>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 min-w-[120px] text-center" style={{ color: BRAND }}>
                  {mesLabel}
                </span>
                <button
                  onClick={() => setMesIndex(i => Math.min(i + 1, MAX_MES_FUTURO))}
                  disabled={mesIndex >= MAX_MES_FUTURO}
                  aria-label="Próximo mês"
                  className="w-11 h-11 sm:w-7 sm:h-7 rounded-full flex items-center justify-center bg-primary/10 hover:bg-primary/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  style={{ color: BRAND }}>
                  <ChevronRight className="w-[18px] h-[18px] sm:w-[15px] sm:h-[15px]" />
                </button>
                {mesIndex !== 0 && (
                  <button
                    onClick={() => setMesIndex(0)}
                    aria-label="Voltar para o mês atual"
                    className="h-11 sm:h-7 px-3 ml-1 inline-flex items-center rounded-full bg-primary/10 hover:bg-primary/20 transition-colors text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: BRAND }}>
                    Hoje
                  </button>
                )}
              </div>
              )}
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-none">
                Transações
              </h1>
              <p className="text-muted-foreground text-sm mt-2 max-w-md">
                {divididos
                  ? 'O que você dividiu com outras pessoas e quanto falta receber'
                  : 'Gerencie todas as suas movimentações financeiras em um só lugar'}
              </p>
            </div>

            {/* Ações — mobile: CTA primário em full-width, secundários em row compact */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              {/* CTA primário (sempre visível e grande no mobile) */}
              <button
                onClick={() => setModalOpen(true)}
                className="btn btn-primary w-full sm:w-auto px-4 py-3 sm:py-2 text-sm gap-2 shadow-glow-sm order-first"
              >
                <Plus size={16} /> Nova transação
              </button>

              {/* Ações secundárias (row compacto) */}
              <div className="flex items-center gap-2 order-last">
                <BotaoOlhoValores />

              <div className="relative">
                <button
                  ref={botaoImportarRef}
                  aria-haspopup="menu"
                  aria-expanded={importMenuOpen}
                  onClick={() => {
                    if (!podeImportar) { void avisar({ titulo: 'Importação é do plano Premium', mensagem: 'Importação de OFX/CSV está disponível no plano Premium.' }); return; }
                    // Mede o botão na hora de abrir: o menu mora no body.
                    const r = botaoImportarRef.current?.getBoundingClientRect();
                    if (r) setAncoraMenu({ top: r.bottom + 8, right: window.innerWidth - r.right });
                    setImportMenuOpen((v) => !v);
                  }}
                  className="btn-outline p-2.5 sm:px-3 sm:py-2 text-sm gap-2"
                  title={podeImportar ? 'Importar extrato' : 'Disponível no plano Premium'}
                  aria-label="Importar"
                >
                  <Upload size={14} />
                  <span className="hidden sm:inline">Importar</span>
                  <ChevronDown size={12} className="hidden sm:block" />
                </button>
                {/* ⚠️ O MENU VAI PRO BODY (portal). Ele era `absolute` dentro do
                    cabeçalho, que tem `overflow-hidden`: no desktop só aparecia a
                    ponta do "Importar OFX" e as outras opções ficavam cortadas
                    (relato com print, set/2026). No mobile é bottom sheet; no
                    desktop, dropdown ancorado no botão pela posição medida. */}
                {/* Só abre por clique, então nunca renderiza no servidor. */}
                {importMenuOpen && podeImportar && typeof document !== 'undefined' && createPortal(
                  <>
                    {/* Backdrop pra fechar (escurece no mobile, invisível no desktop) */}
                    <div className="fixed inset-0 z-40 bg-black/30 sm:bg-transparent" onClick={() => setImportMenuOpen(false)} />
                    <div role="menu" aria-label="Importar"
                         style={ancoraMenu ? ({ '--menu-top': `${ancoraMenu.top}px`, '--menu-right': `${ancoraMenu.right}px` } as React.CSSProperties) : undefined}
                         className="fixed inset-x-3 bottom-3 z-50 card p-1.5 animate-fade-in
                                    sm:inset-x-auto sm:bottom-auto sm:w-60 sm:top-[var(--menu-top)] sm:right-[var(--menu-right)]">
                      <button
                        onClick={() => { setImportarFormato('ofx'); setImportMenuOpen(false); }}
                        disabled={!podeImportarOFX}
                        className="w-full flex items-center gap-2.5 px-3 py-3 sm:py-2 rounded-lg hover:bg-muted text-sm text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FileText size={14} className="text-muted-foreground" />
                        <span>Importar OFX</span>
                      </button>
                      <button
                        onClick={() => { setImportarFormato('csv'); setImportMenuOpen(false); }}
                        disabled={!podeImportarCSV}
                        className="w-full flex items-center gap-2.5 px-3 py-3 sm:py-2 rounded-lg hover:bg-muted text-sm text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FileText size={14} className="text-muted-foreground" />
                        <span>Importar planilha (CSV ou Excel)</span>
                      </button>
                      <button
                        onClick={() => { setImportarFormato('pdf'); setImportMenuOpen(false); }}
                        disabled={!podeImportarCSV}
                        className="w-full flex items-center gap-2.5 px-3 py-3 sm:py-2 rounded-lg hover:bg-muted text-sm text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FileText size={14} className="text-muted-foreground" />
                        <span>Importar PDF (fatura/extrato)</span>
                      </button>
                    </div>
                  </>,
                  document.body,
                )}
              </div>

              {/* Em "Divididos" não há mês na tela: exportar sairia de um mês oculto. */}
              {!divididos && <button
                onClick={() => podeExportar ? exportarCSV() : void avisar({ titulo: 'Exportação é do plano Premium', mensagem: 'Exportação de dados está disponível no plano Premium.' })}
                className="btn-outline p-2.5 sm:px-3 sm:py-2 text-sm gap-2"
                title={podeExportar ? 'Exportar CSV' : 'Disponível no plano Premium'}
                aria-label="Exportar"
              >
                <Download size={14} />
                <span className="hidden sm:inline">Exportar</span>
              </button>}
              </div> {/* fecha row secundário */}
            </div> {/* fecha container de ações */}
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════
            RESUMO DA FATURA (só na visão "Por fatura")
        ═══════════════════════════════════════════════════════ */}
        {porFatura && cicloFatura && (() => {
          const listados = somarFatura(txs);
          // Estornos e créditos já descontados da soma: dizer quanto evita a
          // pessoa achar que eles ficaram de fora (relato do Breno, 14/12/2026).
          const creditos = Math.round(txs.reduce((s2: number, t: any) => {
            const v = valorNaFatura(t);
            return v < 0 ? s2 - v : s2;
          }, 0) * 100) / 100;
          const valorFatura = typeof fatStatus?.fatura === 'number' ? fatStatus.fatura : null;
          const pago = typeof fatStatus?.pago === 'number' ? fatStatus.pago : 0;
          const restante = typeof fatStatus?.restante === 'number' ? fatStatus.restante : null;
          // ⚠️ Só compara na MESMA moeda: fatura de cartão em dólar contra uma
          // lista em reais daria uma "diferença" que é só câmbio.
          const diferente = !faturaForaDaBase && valorFatura !== null && !!fatData
            && Math.abs(valorFatura - listados) >= 0.01;
          return (
            <div className="card rounded-2xl p-4 sm:p-5 animate-fade-in" aria-live="polite">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground break-words">
                    {cartaoFatura.nome} · vence {ddmm(cicloFatura.venc)}
                  </p>
                  <p className="text-base font-semibold text-foreground mt-0.5">
                    Fatura de {labelCompetencia(cicloFatura.competencia)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {cicloFatura.porCiclo
                      ? `Compras de ${ddmm(cicloFatura.ini)} a ${ddmm(cicloFatura.ultimo || cicloFatura.fim)}`
                      : `Compras de ${ddmm(cicloFatura.ini)} a ${ddmm(cicloFatura.fim)} · cadastre o dia de fechamento do cartão pra seguir o ciclo real`}
                  </p>
                </div>
                <div className="sm:text-right flex-shrink-0">
                  <p className="text-xs text-muted-foreground">Valor da fatura</p>
                  <p className="text-xl font-bold text-foreground tabular tracking-tight">
                    {ocultar ? '••••••' : valorFatura === null ? '…' : fmtCartao(valorFatura)}
                  </p>
                  {pago > 0.005 && !ocultar && (
                    <p className="text-xs text-muted-foreground tabular">
                      Pago {fmtCartao(pago)}{restante !== null && restante > 0.005 ? ` · em aberto ${fmtCartao(restante)}` : ''}
                    </p>
                  )}
                </div>
              </div>
              {diferente && (
                // ⚠️ A lista e o valor podem diferir, e isso NÃO é erro: o valor
                // inclui parcelas que só o banco conhece e saldo de fatura
                // anterior. Dizer isso evita a pessoa achar que falta lançamento.
                <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
                  A soma dos lançamentos abaixo é {ocultar ? '••••' : fmt(listados)}
                  {creditos > 0.005 && !ocultar ? `, já descontados ${fmt(creditos)} de estornos e créditos` : ''}. O valor da fatura pode ser diferente
                  porque também inclui parcelas que o banco já conhece e saldo de fatura anterior.
                </p>
              )}
              <button
                type="button"
                onClick={() => setDetalheFaturaAberto(true)}
                className="mt-3 inline-flex items-center gap-1.5 min-h-11 sm:min-h-0 text-xs font-semibold hover:underline"
                style={{ color: BRAND }}
              >
                Ver detalhes e pagamento da fatura <ChevronRight size={13} aria-hidden />
              </button>
            </div>
          );
        })()}

        {divididos && (
          <LancamentosDivididos
            phone={phone}
            contas={wallets.filter((w) => w.tipo !== 'Crédito')}
            onMudou={() => { mLista(); mW(); mR(); }}
            onAbrir={abrirDividido}
          />
        )}

        {/* Daqui até o fim da lista: só em "Por mês" e "Por fatura". */}
        {!divididos && (<>
        {/* ═══════════════════════════════════════════════════════
            STAT CARDS (4)
        ═══════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

          {/* Saldo total — escuro/premium */}
          <div className="relative overflow-hidden rounded-2xl p-5 animate-fade-in"
               style={{ background: 'linear-gradient(135deg, #0a1f12 0%, #1a3d28 100%)' }}>
            <div className="absolute inset-0 opacity-30"
                 style={{ background: `radial-gradient(circle at 80% 20%, ${BRAND} 0%, transparent 60%)` }} />
            <div className="relative">
              <div className="flex items-center justify-between mb-3">
                {/* ⚠️ "Saldo em contas", não "Saldo". São coisas diferentes e o
                    rótulo curto confundia: aqui é quanto EXISTE nas contas hoje,
                    enquanto o "Saldo do mês" dos Relatórios é receitas − despesas
                    do período. Um cliente comparou os dois e achou que o painel
                    estava divergindo de si mesmo. Mesmo nome usado no dashboard. */}
                {/* Com uma conta no filtro, o nome dela QUEBRA LINHA em vez de
                    truncar: "Banco Inter PF Poupança (OF)" cortado deixaria a
                    pessoa sem saber de qual conta é o saldo. */}
                <p className="text-white/50 text-[10px] uppercase tracking-widest font-bold break-words min-w-0">
                  {saldoConta ? `Saldo em ${saldoConta.conta}` : 'Saldo em contas'}
                </p>
                <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ml-2" style={{ background: `color-mix(in srgb, ${BRAND} 19%, transparent)` }}>
                  <Wallet size={13} style={{ color: BRAND }} />
                </div>
              </div>
              <p className="text-2xl font-bold text-white tabular tracking-tight">
                {ocultar ? '••••••' : fmt(saldoConta ? saldoConta.atual : saldoTotal)}
              </p>
              {saldoConta ? (
                // aria-live: o previsto chega depois do saldo; leitor de tela
                // anuncia quando sai do "calculando".
                <div className="mt-1.5 text-xs" aria-live="polite">
                  {saldoConta.estado === 'pronto' ? (
                    <>
                      <p className="text-white/50">
                        Previsto em {saldoConta.ate.slice(8, 10)}/{saldoConta.ate.slice(5, 7)}
                        {saldoConta.estimado && <span title="Inclui conta de valor variável"> · aprox.</span>}
                      </p>
                      <p className="text-white/85 font-semibold tabular">
                        {ocultar ? '••••••' : `${saldoConta.estimado ? '≈ ' : ''}${fmt(saldoConta.previsto)}`}
                      </p>
                    </>
                  ) : saldoConta.estado === 'carregando' ? (
                    <p className="text-white/40">Calculando o previsto…</p>
                  ) : (
                    <p className="text-white/40">Previsto indisponível agora</p>
                  )}
                </div>
              ) : (
                <p className="text-white/40 text-xs mt-1.5">
                  {contasDoPessoal(wallets).filter(w => w.tipo !== 'Crédito').length} conta{contasDoPessoal(wallets).filter(w => w.tipo !== 'Crédito').length !== 1 ? 's' : ''}
                </p>
              )}
            </div>
          </div>

          {/* Receitas (por fatura: o que DESCONTA dela) */}
          {partesFat ? (
          <StatCard
            label="Estornos e créditos"
            value={ocultar ? null : partesFat.creditos}
            icon={Undo2}
            colorHue={142}
            sub={partesFat.qtdCreditos === 0 ? 'nenhum nesta fatura'
              : partesFat.qtdCreditos === 1 ? '1 abate a fatura' : `${partesFat.qtdCreditos} abatem a fatura`}
            delay={60}
            positive
          />
          ) : (
          <StatCard
            label="Receitas"
            value={ocultar ? null : receitasTotal}
            icon={TrendingUp}
            colorHue={142}
            sub={`${txsFiltradas.filter(t => t.tipo === 'Recebimento' && contaNoResultado(t)).length} entradas`}
            delay={60}
            positive
          />
          )}

          {/* Despesas. Em "Cartões: Faturas" (decisão do dono, nov/2026): o que
              saiu das contas + as faturas que vencem no mês — a mesma soma que
              a lista mostra. As compras do cartão estão dentro das faturas. */}
          <StatCard
            label={partesFat ? 'Compras' : 'Despesas'}
            value={ocultar ? null : partesFat ? partesFat.compras : despesasTotal + (comFaturas ? totFaturas.valor : 0)}
            icon={TrendingDown}
            colorHue={0}
            sub={partesFat
              ? `${partesFat.qtdCompras} ${partesFat.qtdCompras === 1 ? 'lançamento' : 'lançamentos'}`
              : comFaturas
              ? `${txsFiltradas.filter(t => t.tipo === 'Gasto' && contaNoResultado(t)).length} das contas + ${linhasFatura.length} ${linhasFatura.length === 1 ? 'fatura' : 'faturas'}`
              : `${txsFiltradas.filter(t => t.tipo === 'Gasto' && contaNoResultado(t)).length} saídas`}
            delay={120}
            negative
          />

          {/* Pendentes — a receber e a pagar separados */}
          <PendentesCard
            aReceber={pendentes.aReceber}
            aPagar={pendentes.aPagar}
            qtd={pendentes.qtd}
            ocultar={ocultar}
            delay={180}
          />
        </div>

        {/* ═══════════════════════════════════════════════════════
            GASTOS FIXOS (recorrências)
        ═══════════════════════════════════════════════════════ */}
        {/* Contas fixas são do MÊS — na visão por fatura não têm a que se referir. */}
        {!porFatura && <GastosFixosSection phone={phone} wallets={wallets} mesRef={mesRef} />}

        {/* ⚠️ O CARD "Já chegou do banco" SAIU (pedido do dono, 23/12/2026):
            poluía a aba e a causa acabou — em conta conectada o "Paguei" não
            cria lançamento (migration 241) e o lançamento à mão é recusado.
            O par antigo que sobrar ainda se junta pelo selo da própria linha
            (`SeloConciliar`, abaixo), sem card. */}

        {/* Saída de conta no valor exato de uma fatura fechada em aberto:
            provável pagamento que nunca chegou pelo cartão. Só aparece com par. */}
        <PagamentoFaturaSugestoes
          pares={paresPagFat}
          onDispensar={(p) => setPagFatDispensados((s) => new Set(s).add(idParPagFat(p)))}
          onVincular={(p) => vincularPagFat(p)}
          onDesfazer={(p) => vincularPagFat(p, true)}
        />

        {/* Saída numa conta e entrada noutra, mesmo valor e dia: provável
            transferência entre contas do próprio cliente. Só aparece com par. */}
        <TransferenciaSugestoes
          pares={paresTransf}
          onDispensar={(p) => setTransfDispensados((s) => new Set(s).add(idParTransf(p)))}
          onMarcar={(p) => marcarTransf(p)}
          onDesfazer={(p) => marcarTransf(p, true)}
        />

        {/* ═══════════════════════════════════════════════════════
            BARRA DE FILTROS
        ═══════════════════════════════════════════════════════ */}
        <div className="card rounded-2xl p-4 animate-fade-in" style={{ animationDelay: '240ms' }}>
          {/* ⚠️ `lg:flex-wrap` + `flex-shrink-0` em TUDO que não é a busca.
              Sem isso, a barra vira uma linha só que não cabe: os selects de
              membro/cartão vinham com `w-full` (100% do container!) e comiam o
              espaço dos vizinhos, a busca era o único com `min-w-0` e encolhia
              até sumir, e as pílulas — sem `flex-shrink-0` — ficavam espremidas
              a ponto de "Todas" desaparecer atrás do ícone da lupa.
              Agora a busca é a única elástica; o resto tem largura própria e
              quebra pra linha de baixo quando não couber. */}
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-3">

            {/* Busca — a única que estica; com piso pra não virar um tracinho */}
            <div className="relative flex-1 min-w-full lg:min-w-[240px]">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                value={busca}
                onChange={e => setBusca(e.target.value)}
                placeholder="Buscar por descrição, categoria..."
                className="input pl-10 py-2.5 w-full"
              />
              {busca && (
                <button onClick={() => setBusca('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-muted">
                  <X size={13} className="text-muted-foreground" />
                </button>
              )}
            </div>

            {/* Pílulas de tipo — centralizadas */}
            <div className="flex justify-center gap-1 bg-muted/60 rounded-xl p-1 flex-shrink-0">
              {([
                { v: 'todos',       l: 'Todas'    },
                { v: 'Recebimento', l: porFatura ? 'Créditos' : 'Receitas' },
                { v: 'Gasto',       l: porFatura ? 'Compras' : 'Despesas' },
              ] as { v: Tipo; l: string }[]).map(opt => (
                <button
                  key={opt.v}
                  onClick={() => setTipo(opt.v)}
                  className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                    tipo === opt.v
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>

            {/* Como o cartão aparece: cada compra, ou só a fatura do mês (que
                abre as compras ao tocar). Só na visão por mês, com cartão. */}
            {!porFatura && !verArquivadas && cartoesCredito.length > 0 && (
              <div role="radiogroup" aria-label="Como os cartões aparecem na lista"
                   className="flex items-center gap-1 bg-muted/60 rounded-xl p-1 flex-shrink-0">
                <span className="flex items-center gap-1 pl-2 pr-1 text-[11px] font-semibold text-muted-foreground">
                  <CreditCard size={12} aria-hidden /> Cartões
                </span>
                {([['compras', 'Compras'], ['faturas', 'Faturas']] as const).map(([v, rotulo]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={cartoesComo === v}
                    onClick={() => setCartoesComo(v)}
                    className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      cartoesComo === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
            )}

            {/* Filtros secundários — 3 colunas no mobile, largura própria no
                desktop. As larguras mínimas existem porque o rótulo estava
                sendo cortado ("Categori…"): select truncado obriga a abrir pra
                saber o que ele filtra. */}
            <div className={`grid ${porFatura ? 'grid-cols-2' : 'grid-cols-3'} gap-2 lg:flex lg:flex-shrink-0`}>
              <select
                value={status}
                onChange={e => setStatus(e.target.value as Status)}
                className="input py-2.5 text-sm text-foreground min-w-0 lg:w-[124px]"
              >
                <option value="todos">Status</option>
                <option value="pago">Pagos</option>
                <option value="pendente">Pendentes</option>
                {/* Compra no cartão não é paga nem pendente: está numa fatura. */}
                {nomesCartao.size > 0 && <option value="na_fatura">Na fatura do cartão</option>}
              </select>

              <select
                value={catFiltro}
                onChange={e => setCatFiltro(e.target.value)}
                className="input py-2.5 text-sm text-foreground min-w-0 lg:w-[150px]"
              >
                <option value="todas">Categorias</option>
                {categorias.map(c => (
                  <option key={c.chave} value={c.chave}>{c.nome}</option>
                ))}
              </select>

              {/* Na visão por fatura a conta já é o cartão escolhido lá em cima. */}
              {!porFatura && (
              <select
                value={contaId}
                onChange={e => setContaId(e.target.value)}
                className="input py-2.5 text-sm text-foreground min-w-0 lg:w-[140px]"
              >
                <option value="todas">Contas</option>
                {/* Agrupado: "só contas" separa o caixa do cartão sem tirar o
                    cartão da aba — ele continua a uma escolha de distância. */}
                {nomesCartao.size > 0 && wallets.some(w => w.tipo !== 'Crédito') && (
                  <optgroup label="Por tipo">
                    <option value={FILTRO_SO_CONTAS}>Só contas (sem cartão)</option>
                    <option value={FILTRO_SO_CARTOES}>Só cartões de crédito</option>
                  </optgroup>
                )}
                <optgroup label="Contas">
                  {contasDoPessoal(wallets).filter(w => w.tipo !== 'Crédito').map(w => (
                    <option key={w.id} value={w.nome}>{w.nome}</option>
                  ))}
                </optgroup>
                {/* Conta "só da empresa": à parte, e escolhê-la mostra os
                    lançamentos dela (que a lista esconde por padrão). */}
                {nomesEmpresa.size > 0 && (
                  <optgroup label="Conta da empresa">
                    {contasDaEmpresa(wallets).map(w => (
                      <option key={w.id} value={w.nome}>{w.nome}</option>
                    ))}
                  </optgroup>
                )}
                {nomesCartao.size > 0 && (
                  <optgroup label="Cartões">
                    {wallets.filter(w => w.tipo === 'Crédito').map(w => (
                      <option key={w.id} value={w.nome}>{w.nome}</option>
                    ))}
                  </optgroup>
                )}
              </select>
              )}
            </div>

            {/* Filtro por membro — só em grupo compartilhado com mais de um autor */}
            {compartilhado && membros.length > 1 && (
              <select
                value={membroFiltro}
                onChange={e => setMembroFiltro(e.target.value)}
                // `w-full` só no mobile: numa linha flex ele pedia 100% do
                // container e esmagava todos os vizinhos.
                className="input py-2.5 text-sm text-foreground w-full lg:w-[190px] lg:flex-shrink-0"
              >
                <option value="todos">👥 Todos os membros</option>
                {membros.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            )}

            {/* Filtro por cartão virtual — quando o Open Finance traz o final do cartão */}
            {cartoes.length > 1 && (
              <select
                value={cartaoFiltro}
                onChange={e => setCartaoFiltro(e.target.value)}
                // Idem membro: era ele que ocupava metade da barra no desktop.
                className="input py-2.5 text-sm text-foreground w-full lg:w-[190px] lg:flex-shrink-0"
              >
                <option value="todos">💳 Todos os cartões</option>
                {cartoes.map(c => (
                  <option key={c.numero} value={c.numero}>final {c.numero} · {c.qtd}</option>
                ))}
              </select>
            )}

            {/* Aba "Arquivadas". ⚠️ Fica SEMPRE visível, mesmo com zero
                arquivadas — se só aparecesse quando há alguma, quem escondeu um
                lançamento não teria como achá-lo de volta (a lista normal já
                não o mostra). Vazio nessa aba é resposta, não ausência. */}
            {/* A fatura lista o que o cartão cobra; arquivadas ficam na visão
                por mês (é lá que se acha um lançamento escondido). */}
            {!porFatura && (
            <button
              onClick={() => setVerArquivadas(v => !v)}
              aria-pressed={verArquivadas}
              className={`px-3 py-2 text-xs gap-1.5 rounded-xl inline-flex items-center transition-colors ${
                verArquivadas ? 'bg-muted text-foreground font-semibold' : 'btn-ghost text-muted-foreground'
              }`}
            >
              {verArquivadas ? <Eye size={13} /> : <EyeOff size={13} />}
              {verArquivadas ? 'Ver normais' : 'Arquivadas'}
            </button>
            )}

            {temFiltro && (
              <button
                onClick={limparFiltros}
                className="btn-ghost px-3 py-2 text-xs gap-1.5 text-muted-foreground"
              >
                <X size={13} /> Limpar
              </button>
            )}
          </div>

          {/* Bar de seleção */}
          {selecionados.size > 0 && (() => {
            const todasSelec = txsFiltradas.length > 0 && txsFiltradas.every(t => selecionados.has(t.id));
            return (
            <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-primary/10 rounded-xl px-3 py-2.5 animate-fade-in">
              <p className="text-xs font-medium text-foreground">
                {selecionados.size} selecionada{selecionados.size > 1 ? 's' : ''}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <button
                  onClick={() => todasSelec
                    ? setSelecionados(new Set())
                    : setSelecionados(new Set(txsFiltradas.map(t => t.id)))}
                  className="text-xs font-medium text-primary hover:underline">
                  {todasSelec ? 'Desmarcar todas' : `Selecionar todas (${txsFiltradas.length})`}
                </button>
                <span className="text-muted-foreground">·</span>
                <button onClick={() => setSelecionados(new Set())}
                        className="text-xs text-muted-foreground hover:text-foreground">
                  Limpar
                </button>
                <span className="text-muted-foreground">·</span>
                <button onClick={() => setLoteOpen(true)}
                        className="text-xs font-semibold text-primary hover:underline">
                  Editar
                </button>
                <span className="text-muted-foreground">·</span>
                <button onClick={handleExcluirSelecionados}
                        className="text-xs text-red-500 hover:text-red-600 font-medium">
                  Excluir
                </button>
              </div>
            </div>
            );
          })()}
        </div>

        {/* ═══════════════════════════════════════════════════════
            LISTA DE TRANSAÇÕES
        ═══════════════════════════════════════════════════════ */}
        <div className="card rounded-2xl overflow-hidden animate-fade-in" style={{ animationDelay: '300ms' }}>

          {/* Header com contador */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
            <div className="flex items-center gap-3">
              <h3 className="font-semibold text-foreground">Movimentações</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium tabular">
                {txsFiltradas.length + linhasFatura.length}
              </span>
            </div>
            <span className="text-xs text-muted-foreground hidden sm:block">
              Ordenado por data (mais recente)
            </span>
          </div>

          {/* "Cartões: Faturas" ainda sem as faturas (chegando ou falhou): a
              lista segue com as compras, e a faixa diz por quê. */}
          {modoFaturas && !comFaturas && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5 border-b border-border/60 bg-muted/30 text-xs text-muted-foreground"
                 role={falhaFaturas ? 'alert' : undefined} aria-live="polite">
              <span className="flex items-center gap-2 min-w-0">
                <CreditCard size={14} className="flex-shrink-0" aria-hidden />
                {falhaFaturas
                  ? 'Não consegui carregar as faturas agora. Mostrando as compras do cartão.'
                  : 'Carregando as faturas dos cartões…'}
              </span>
              {falhaFaturas && (
                <button type="button" onClick={() => { mFatA(); mFatB(); }}
                        className="min-h-11 sm:min-h-0 font-semibold text-foreground underline underline-offset-2 hover:opacity-80">
                  Tentar de novo
                </button>
              )}
            </div>
          )}

          {/* Conta "só da empresa": diz quantos lançamentos ficaram de fora e
              por quê — esconder calado faria parecer que sumiram. */}
          {!porFatura && (qtdEmpresaEscondida > 0 || (mostrarEmpresa && qtdEmpresaNaLista > 0)) && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5 border-b border-border/60 bg-muted/30 text-xs text-muted-foreground">
              <span className="flex items-center gap-2 min-w-0">
                <Building2 size={14} className="flex-shrink-0" aria-hidden="true" />
                {qtdEmpresaEscondida > 0
                  ? <span>{qtdEmpresaEscondida} {qtdEmpresaEscondida === 1 ? 'lançamento da conta da empresa está' : 'lançamentos da conta da empresa estão'} no Sora Negócios e não {qtdEmpresaEscondida === 1 ? 'aparece' : 'aparecem'} aqui.</span>
                  : <span>Mostrando os lançamentos da conta da empresa. Eles não entram nos seus totais.</span>}
              </span>
              <button
                type="button"
                onClick={() => setMostrarEmpresa((v) => !v)}
                className="min-h-11 sm:min-h-0 font-semibold text-foreground underline underline-offset-2 hover:opacity-80"
              >
                {qtdEmpresaEscondida > 0 ? 'Mostrar' : 'Esconder'}
              </button>
            </div>
          )}

          {/* Filtrou UM cartão na visão por mês: aqui é a data da compra, e a
              fatura reúne outro período. Sem isto, "a lista dá 2.558 e a
              fatura 5.060" parece erro de conta (Cleiton, dez/2026). */}
          {!porFatura && !modoFaturas && cartaoDoFiltro && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5 border-b border-border/60 bg-muted/30 text-xs text-muted-foreground">
              <span className="flex items-start sm:items-center gap-2 min-w-0 flex-1 basis-60">
                <CreditCard size={14} className="flex-shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                <span>
                  Aqui estão as compras feitas em {nomeDoMes(mesRef, hojeLista)}. A fatura de {nomeDoMes(mesRef, hojeLista)} reúne
                  as de {ddmm(cartaoDoFiltro.ciclo.ini)} a {ddmm(cartaoDoFiltro.ciclo.ultimo || cartaoDoFiltro.ciclo.fim)}, por isso os valores são diferentes.
                </span>
              </span>
              <button type="button" onClick={() => verFatura(cartaoDoFiltro.cartao, mesRef)}
                className="min-h-11 sm:min-h-0 font-semibold text-foreground underline underline-offset-2 hover:opacity-80">
                Ver a fatura
              </button>
            </div>
          )}
          {!porFatura && !verArquivadas && busca && (
            <BuscaOutrosMeses phone={phone} busca={busca} mesAberto={mesRef} hoje={hojeLista} idsNaTela={idsDoMes}
              conta={[FILTRO_SO_CONTAS, FILTRO_SO_CARTOES, 'todas'].includes(contaId) ? null : contaId} onIr={verMes} />
          )}

          {carregandoFatura ? (
            // ⚠️ Carregando NÃO é "nenhuma transação": dizer que a fatura está
            // vazia enquanto ela chega faria a pessoa achar que perdeu dados.
            <div className="px-5 py-10 text-center text-sm text-muted-foreground" aria-busy="true">
              Carregando os lançamentos da fatura…
            </div>
          ) : porFatura && erroFatura && !fatData ? (
            <div className="px-5 py-10 text-center text-sm text-muted-foreground" role="alert">
              Não consegui carregar os lançamentos desta fatura agora. Eles continuam salvos.
              <button type="button" onClick={() => mFat()} className="block mx-auto mt-3 min-h-11 font-semibold underline" style={{ color: BRAND }}>
                Tentar de novo
              </button>
            </div>
          ) : itensLista.length === 0 ? (
            <EmptyState temFiltro={!!temFiltro} onLimpar={limparFiltros} onCriar={() => setModalOpen(true)} />
          ) : (
            <>
              {/* Total do filtro ABRINDO a lista: o resultado sem rolar até o
                  fim. Fora do `overflow-x-auto` pelo mesmo motivo do rodapé.
                  Em "Cartões: Faturas" ele aparece sempre: é onde a pessoa vê
                  "contas + faturas" separados. */}
              <LinhaTotais
                posicao="topo"
                fatura={partesFat}
                mostrar={!!temFiltro || !!comFaturas}
                qtd={itensLista.length}
                receitas={receitasTotal}
                despesas={despesasTotal}
                faturas={comFaturas ? totFaturas.valor : null}
                filtrado={!!temFiltro}
                transferencias={transferenciasTotal}
                ajustes={temAjuste ? ajustesTotal : null}
                ocultar={ocultar}
              />

              {/* UM único scroll horizontal: cabeçalho + linhas rolam JUNTOS e
                  alinhados, contidos no card (overflow-hidden) — nada vaza pra
                  página no mobile. (Antes cada linha tinha seu próprio scroll.) */}
              <div className="overflow-x-auto scrollbar-none">
                <div style={{ minWidth: GRID_MIN_W }}>
                  {/* Cabeçalho de colunas */}
                  <div className="grid gap-3 items-center px-4 py-2.5 border-b border-border/60 bg-muted/30"
                       style={{ gridTemplateColumns: GRID_COLS }}>
                    <div/>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Descrição</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Parcela</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Categoria</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Conta</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Data</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold text-right">Valor</span>
                    <div/>
                  </div>

                  {/* Linhas */}
                  <div className="divide-y divide-border/40">
                    {itensLista.map((item, i) => {
                      if (item.tipo === 'fatura') return (
                      <LinhaFaturaRow
                        key={item.linha.chave}
                        linha={item.linha}
                        index={i}
                        ocultar={ocultar}
                        hoje={hojeLista}
                        onAbrir={() => {
                          const cartao = cartoesCredito.find((c) => c.id === item.linha.cartaoId);
                          if (!cartao) return;
                          // O detalhe navega por FATURAS a partir da atual do cartão.
                          const atual = competenciaAtual(cartao);
                          const [ya, ma] = atual.split('-').map(Number);
                          const [yb, mb] = item.linha.competencia.split('-').map(Number);
                          setFaturaAberta({ cartao, offset: (yb * 12 + mb) - (ya * 12 + ma) });
                        }}
                      />
                      );
                      const tx = item.tx;
                      return (
                      <TransactionRow
                        key={tx.id}
                        tx={tx}
                        situacao={situacaoDe(tx)}
                        hoje={hojeLista}
                        ehCartao={carteiraDaLinha(tx.carteira_nome || tx.wallet_nome)?.tipo === 'Crédito'}
                        onConciliar={parPorPrevisto.has(tx.id) ? () => setParAberto(parPorPrevisto.get(tx.id)!) : undefined}
                        index={i}
                        ocultar={ocultar}
                        compartilhado={compartilhado}
                        avatar={avatares.get(String(tx.criado_por || tx.criador?.id || ''))}
                        selecionado={selecionados.has(tx.id)}
                        onToggleSelect={() => {
                          const novo = new Set(selecionados);
                          if (novo.has(tx.id)) novo.delete(tx.id);
                          else novo.add(tx.id);
                          setSelecionados(novo);
                        }}
                        menuOpen={rowMenuOpen === tx.id}
                        onToggleMenu={() => setRowMenuOpen(rowMenuOpen === tx.id ? null : tx.id)}
                        onCloseMenu={() => setRowMenuOpen(null)}
                        onDeletar={() => handleDeletar(tx)}
                        onEditar={() => { setEditTx(tx); setRowMenuOpen(null); }}
                        onRatear={() => { setRatearTx(tx); setRowMenuOpen(null); }}
                        onJuntar={
                          // Só quem FAZ PARTE de um rateio pode juntar de volta.
                          // Em transação comum a opção nem existe — item de menu
                          // que não faz nada é pior que item ausente.
                          tx.rateio_grupo
                            ? () => { setJuntarTx(tx); setRowMenuOpen(null); }
                            : undefined
                        }
                        arquivada={!!tx.arquivada_por}
                        onArquivar={() => handleArquivar(tx, !tx.arquivada_por)}
                        onDividirPessoa={
                          // Compra no cartão ou gasto de conta (211), já gravado.
                          // A regra é o ESPELHO do servidor (lib/divisao →
                          // motivoNaoDivide, eval:divisao): gasto de conta
                          // pendente, ou manual em conta do banco, não aparece.
                          !tx._otimista
                            && motivoNaoDivide(tx, carteiraDaLinha(tx.carteira_nome || tx.wallet_nome)) == null
                            ? () => { setDividirTx(tx); setRowMenuOpen(null); }
                            : undefined
                        }
                      />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ⚠️ FORA do `overflow-x-auto` de propósito. Dentro dele o
                  rodapé herdaria o `min-width: 880px` e, no celular, o total
                  ficaria escondido à direita — justamente o número que a
                  pessoa filtrou pra ver. Aqui ele ocupa a largura do card e
                  está sempre visível. */}
              <LinhaTotais
                fatura={partesFat}
                mostrar={(!!temFiltro || !!comFaturas) && itensLista.length > LISTA_LONGA}
                qtd={itensLista.length}
                receitas={receitasTotal}
                despesas={despesasTotal}
                faturas={comFaturas ? totFaturas.valor : null}
                filtrado={!!temFiltro}
                transferencias={transferenciasTotal}
                ajustes={temAjuste ? ajustesTotal : null}
                ocultar={ocultar}
                saldoConta={saldoConta}
              />
            </>
          )}
        </div>
        </>)}
      </div>

      {/* O detalhe da fatura é o MESMO da tela de cartões: valor do servidor,
          pagamentos, parcelas previstas. Abre na fatura que está na tela. */}
      {detalheFaturaAberto && porFatura && (
        <DetalhesCartaoModal
          phone={phone}
          cartao={cartaoFatura}
          offsetInicial={offsetFatura}
          onClose={() => setDetalheFaturaAberto(false)}
          onRefresh={() => { mFat(); mW(); }}
        />
      )}

      {dividirTx && (
        <DividirCompraModal
          tx={dividirTx}
          ehCartao={carteiraDaLinha(dividirTx.carteira_nome || dividirTx.wallet_nome)?.tipo === 'Crédito'}
          contas={wallets.filter((w) => w.tipo !== 'Crédito')}
          onClose={() => setDividirTx(null)}
          onSalvo={(msg) => { mLista(); mDivididos(); setImportToast({ texto: msg }); setTimeout(() => setImportToast(null), 4000); }}
          onMudou={() => { mLista(); mW(); mR(); mDivididos(); }}
        />
      )}

      {/* "Cartões: Faturas": tocar numa fatura abre o MESMO detalhe, na fatura
          da linha (compras, pagamentos e o botão de pagar). */}
      {faturaAberta && (
        <DetalhesCartaoModal
          phone={phone}
          cartao={faturaAberta.cartao}
          offsetInicial={faturaAberta.offset}
          onClose={() => setFaturaAberta(null)}
          onRefresh={() => { mFatA(); mFatB(); mTx(); mW(); mR(); mDivididos(); }}
        />
      )}

      {modalOpen && (
        <NovaTransacaoModal
          phone={phone}
          wallets={wallets}
          onClose={() => setModalOpen(false)}
          onSuccess={carregar}
          onOptimisticCreate={(optimisticRow, doCreate) => {
            // Insere a linha no cache na hora; a API roda em segundo plano e
            // reverte (rollbackOnError) se falhar. mR/mW revalidam totais/saldo.
            mLista(
              async () => { await doCreate(); return undefined; },
              {
                optimisticData: (cur: any) => ({
                  ...(cur || { transacoes: [], total: 0 }),
                  transacoes: [optimisticRow, ...(cur?.transacoes || [])],
                  total: (cur?.total || 0) + 1,
                }),
                rollbackOnError: true,
                populateCache: false,
                revalidate: true,
              },
            ).then(() => { mR(); mW(); }).catch((e: any) => { void avisar({ titulo: 'Não consegui salvar', mensagem: e?.message || 'Tente de novo em instantes.' }); });
          }}
        />
      )}

      {importarFormato && phone && (
        <ImportarModal
          phone={phone}
          wallets={wallets}
          formato={importarFormato}
          onClose={() => setImportarFormato(null)}
          onSuccess={(r) => {
            // ⚠️ Diz o que aconteceu com CADA parte. Antes só havia "N importadas",
            // e uma reimportação que caía toda como repetida virava "0
            // transações importadas" sem explicação (relato de nov/2026).
            const s = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
            const partes: string[] = [];
            if (r.inserted) partes.push(s(r.inserted, 'transação importada', 'transações importadas'));
            if (r.movidas) partes.push(`${s(r.movidas, 'movida', 'movidas')} para ${r.conta}`);
            if (r.duplicados && !r.movidas) partes.push(`${s(r.duplicados, 'já existia e foi pulada', 'já existiam e foram puladas')}`);
            // ⚠️ Diz ONDE ficaram. A linha entra com a data da compra, então a
            // fatura de dezembro traz compras de novembro que não aparecem no
            // mês aberto, e quem não as via digitava tudo de novo (Cleiton,
            // dez/2026). A lib decide mês × fatura.
            const carteira = wallets.find((w) => w.id === r.walletId);
            const destino = r.inserted === r.linhas.length ? destinoDaImportacao(r.linhas, carteira, hojeLista) : null;
            const alvo = destino?.partes[0]?.ym;
            const aqui = !!destino && destino.por === 'mes' && destino.partes.length === 1 && alvo === mesRef && !porFatura;
            const texto = partes.length
              ? `✓ ${partes.join(' · ')}.${destino && !aqui ? (destino.partes.length > 1 ? ` São ${destino.texto}.` : ` ${r.inserted === 1 ? 'Ficou' : 'Ficaram'} ${destino.texto.replace(/^\d+ /, '')}.`) : ''}`
              : 'Nada novo neste arquivo: tudo já estava importado.';
            const ir = destino && alvo && !aqui ? {
              rotulo: destino.por === 'fatura' ? `Ver a fatura de ${nomeDoMes(alvo, hojeLista)}` : `Ver ${nomeDoMes(alvo, hojeLista)}`,
              acao: () => (destino.por === 'fatura' ? verFatura(carteira, alvo) : verMes(alvo)),
            } : undefined;
            const aviso = { texto, ir };
            setImportToast(aviso);
            // Com botão fica mais tempo na tela: a pessoa precisa ler e tocar.
            setTimeout(() => setImportToast((t) => (t === aviso ? null : t)), ir ? 20000 : 7000);
            carregar();
          }}
        />
      )}

      {ratearTx && phone && (
        <RatearModal
          phone={phone}
          tx={ratearTx}
          onClose={() => setRatearTx(null)}
          onSuccess={() => { mLista(); mR(); }}
        />
      )}

      {juntarTx && phone && (
        <JuntarRateioModal
          phone={phone}
          tx={juntarTx}
          // ⚠️ Passa a lista JÁ CARREGADA, não uma busca nova: quem soma de
          // verdade é o servidor (que lê o rateio_grupo inteiro). Isto aqui é
          // só pra tela mostrar o que está sendo fundido — por isso o modal
          // rotula como "o que consegui ver" e nunca afirma um total final.
          partes={txs}
          onClose={() => setJuntarTx(null)}
          onSuccess={() => { mLista(); mR(); }}
        />
      )}

      {loteOpen && phone && (
        <EditarLoteModal
          phone={phone}
          quantidade={selecionados.size}
          wallets={wallets}
          onClose={() => setLoteOpen(false)}
          onAplicar={handleEditarSelecionados}
        />
      )}
      {editTx && phone && (
        <EditarTransacaoModal
          tx={editTx}
          phone={phone}
          wallets={wallets}
          onClose={() => setEditTx(null)}
          onSaved={carregar}
          onOptimisticSave={(optimisticRow, doSave) => {
            mLista(
              async () => { await doSave(); return undefined; },
              {
                optimisticData: (cur: any) => ({
                  ...(cur || { transacoes: [], total: 0 }),
                  transacoes: (cur?.transacoes || []).map((t: any) => (t.id === optimisticRow.id ? optimisticRow : t)),
                }),
                rollbackOnError: true,
                populateCache: false,
                revalidate: true,
              },
            ).then(() => { mR(); mW(); }).catch((e: any) => { void avisar({ titulo: 'Não consegui salvar', mensagem: e?.message || 'Tente de novo em instantes.' }); });
          }}
        />
      )}

      {loteAberto && (
        <ConciliarLoteSheet pares={paresConciliar} onFechar={() => setLoteAberto(false)} onConfirmar={juntarTodas} />
      )}

      {parAberto && (
        <ConciliarSheet
          par={parAberto}
          onFechar={() => setParAberto(null)}
          onConciliar={conciliarPar}
          onDispensar={(p) => { dispensarPar(p); setDispensados((s) => new Set(s).add(idPar(p))); }}
        />
      )}

      {/* Toast simples de feedback.
          ⚠️ Sem `style={{ bottom }}` inline: ele ANULAVA as classes responsivas
          e o toast nascia a 24px do fundo no celular — ATRÁS da barra inferior
          (62px), invisível. As classes já dão a altura certa nos dois tamanhos. */}
      {importToast && (
        <div role="status" aria-live="polite"
             className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] md:bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md text-center px-4 py-3 rounded-2xl bg-green-600 text-white text-sm font-semibold shadow-2xl animate-fade-in">
          {importToast.texto}
          {importToast.ir && (
            <button type="button" onClick={() => { importToast.ir?.acao(); setImportToast(null); }}
              className="block mx-auto mt-1 min-h-11 px-4 font-bold underline underline-offset-4">
              {importToast.ir.rotulo}
            </button>
          )}
        </div>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// SUB-COMPONENTES
// ─────────────────────────────────────────────────────────────

function StatCard({
  label, value, icon: Icon, colorHue, sub, delay = 0, positive, negative,
}: {
  label:    string;
  value:    number | null;
  icon:     any;
  colorHue: number;
  sub:      string;
  delay?:   number;
  positive?: boolean;
  negative?: boolean;
}) {
  const fmt = useDinheiro();
  return (
    <div className="card rounded-2xl p-5 relative overflow-hidden animate-fade-in" style={{ animationDelay: `${delay}ms` }}>
      <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full pointer-events-none opacity-40"
           style={{ background: `radial-gradient(circle, hsl(${colorHue} 80% 55% / .2) 0%, transparent 70%)` }} />

      <div className="relative">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">{label}</p>
          <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ml-2"
               style={{ background: `hsl(${colorHue} 80% 55% / 0.12)` }}>
            <Icon size={13} style={{ color: `hsl(${colorHue} 65% 50%)` }} />
          </div>
        </div>

        <p className={`text-2xl font-bold tabular tracking-tight ${
          positive ? 'text-foreground' : negative ? 'text-foreground' : 'text-foreground'
        }`}>
          {value === null ? '••••••' : fmt(value)}
        </p>

        <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1">
          {positive && <ArrowUpRight size={11} className="text-green-500" />}
          {negative && <ArrowDownRight size={11} className="text-red-500" />}
          {sub}
        </p>
      </div>
    </div>
  );
}

function TransactionRow({
  tx, index, ocultar, compartilhado, avatar, selecionado, onToggleSelect,
  menuOpen, onToggleMenu, onCloseMenu, onDeletar, onEditar, onRatear, onJuntar, arquivada, onArquivar,
  onConciliar, situacao, hoje, onDividirPessoa, ehCartao,
}: any) {
  const fmt = useDinheiro();
  const temaCategoria = useTemaCategoria();
  const temMarca = useTemMarca();
  // ⚠️ "Não considerar" (migration 146) entra AQUI, virando Transferência na
  // tela. É a mesma leitura que o pagamento de fatura nativo já tem hoje —
  // exibir a linha ignorada de outro jeito faria dois pagamentos de fatura
  // idênticos aparecerem diferentes um do outro, sem motivo. E "Transferência"
  // na Sora já significa exatamente isto: não é consumo nem ganho.
  const isIgnorada = !!tx.ignorar_em;
  const isTransfer = isIgnorada || tx.transferencia === true || tx.tipo === 'Transferência';
  // Estorno, cashback ou crédito do banco no CARTÃO: tecnicamente é
  // transferência (não é receita), mas DESCONTA da fatura. Rotulado só como
  // "Transferência" parecia não contar — relato do Breno (14/12/2026), que via
  // os dois reembolsos do Mercado Pago "fora" da fatura. A regra de quem
  // desconta é a mesma da soma (lib/valor-fatura).
  const abateFatura = !!ehCartao && valorNaFatura(tx) < 0;
  const isGasto = tx.tipo === 'Gasto';
  const theme   = temaCategoria(tx.categoria || '');
  const nome    = nomeCategoria(tx.categoria);
  const desc    = tx.observacao || nome;
  // Ícone: prioriza a MARCA da descrição (ex.: "Shopee", "[Recorrente] Spotify")
  // e só cai no emoji da categoria quando a descrição não tem marca conhecida.
  const iconeNome = temMarca(desc) ? desc : nome;

  return (
    <div
      className={`group relative transition-colors animate-fade-in ${
        isIgnorada ? 'opacity-55' : ''
      } ${
        selecionado ? 'bg-primary/5' : 'hover:bg-muted/40'
      }`}
      // content-visibility: o browser pula layout/paint das linhas fora da tela
      // (virtualização nativa, sem lib) → lista de 500+ rola a 60fps. O
      // contain-intrinsic-size reserva a altura aproximada (evita pulo no
      // scroll); `auto` faz o browser lembrar a altura real após medir.
      style={{
        animationDelay: `${Math.min(index * 25, 300)}ms`,
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 60px',
      }}
    >
      {/* Grid idêntico ao cabeçalho. O scroll horizontal + min-width ficam no
          container ÚNICO da tabela (pai) — não em cada linha (senão cada uma
          rola sozinha e desalinha, causando a bagunça no mobile). */}
      <div className="grid px-4 py-3.5 gap-3"
           style={{ gridTemplateColumns: GRID_COLS }}>

      {/* Checkbox */}
      <button
        onClick={onToggleSelect}
        className={`w-6 h-6 self-center rounded border-2 transition-all flex items-center justify-center flex-shrink-0 ${
          selecionado ? 'border-primary bg-primary' : 'border-border'
        }`}
      >
        {selecionado && <CheckCircle2 size={10} className="text-white" />}
      </button>

      {/* Emoji ou logo da marca + descrição */}
      <div className="flex items-center gap-3 min-w-0">
        <CategoriaIcon
          nome={iconeNome}
          icone={theme.emoji}
          bg={theme.bg}
          color={theme.color}
          size={40}
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{desc}</p>
          {/* A linha esmaecida dizia "fora dos totais" sem dizer por quê. A
              marca 'empresa' é da conta vinculada ao Sora Negócios (passo B,
              migration 192): conta lá, não aqui. */}
          {isIgnorada && (
            <p className="text-[11px] text-muted-foreground">
              {tx.ignorar_em === 'empresa' ? 'Da empresa · conta no Sora Negócios' : 'Não considerado nos totais'}
            </p>
          )}
          {tx.dividida_com && Number(tx.parte_outro) > 0 && (
            <p className="text-[11px] text-primary">
              Dividida com {tx.dividida_com} · parte {ocultar ? '••••' : fmt(Number(tx.parte_outro))}
            </p>
          )}
        </div>
      </div>

      {/* Parcela (compra parcelada) — ex.: 3/4 */}
      <div className="flex items-center">
        {tx.parcela_total ? (
          <span className="text-xs font-semibold tabular-nums whitespace-nowrap px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400">
            {tx.parcela_num}/{tx.parcela_total}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground/40">—</span>
        )}
      </div>

      {/* Categoria
          ⚠️ O CHIP QUEBRA EM DUAS LINHAS — não é `whitespace-nowrap`.
          A coluna tem 130px fixos e nome longo não cabe: "Transferência
          recebida" pede ~177px e, como item de grid nasce com
          `min-width:auto`, ele não encolhia — o texto pintava POR CIMA da
          coluna Conta (o banco ficava ilegível atrás da categoria).
          Não são casos isolados: "Manutenção do veículo", "Marketing e
          Publicidade", "Empréstimo recebido" e "Restituição de IR" estouram
          igual. Por isso a correção é da coluna, não de um nome.
          Deixei quebrar em vez de truncar com "…": a categoria é o que
          identifica a linha, e reticências no mobile não têm hover pra
          revelar o resto. `break-words` é a rede pra um nome de palavra única
          gigante. `min-w-0` é o que autoriza o item do grid a encolher até a
          trilha. */}
      {/* ⚠️ O CHIP É `inline` + `box-decoration-clone` DENTRO DE UM BLOCO.
          Uma caixa só, com o texto quebrando em duas linhas, assume a largura
          INTEIRA da coluna (130px) — a "box bem maior que a frase". Não é
          padding: shrink-to-fit no CSS usa todo o espaço quando o conteúdo não
          cabe. Inline, o fundo é pintado por LINHA, cada uma do tamanho exato
          do seu texto.
          ⚠️ O `<div>` INTERMEDIÁRIO É O QUE FAZ ISSO FUNCIONAR. Filho direto de
          flex é "blockificado": o `<span>` virava bloco mesmo com a classe
          inline, e a correção anterior nunca teve efeito (conferido numa
          bancada com Playwright — reproduzia exatamente o print do relato).
          ⚠️ As linhas FUNDEM numa forma só pela `box-shadow` da mesma cor
          (2,5px em volta de cada linha), que independe da métrica da fonte.
          Pra isso o fundo é OPACO (`color-mix` com o fundo do card): o
          `theme.bg` é translúcido, e a sobreposição das linhas escureceria uma
          faixa na junção. Raio 11 = metade da altura, então nome curto continua
          pílula como antes. */}
      <div className="flex items-center min-w-0">
        <div className="min-w-0">
          <span
            className="text-xs font-medium leading-[18px] px-2 py-px rounded-[11px] box-decoration-clone break-words"
            style={{
              background: `color-mix(in srgb, ${theme.color} 12%, hsl(var(--bg-card)))`,
              boxShadow: `0 0 0 2.5px color-mix(in srgb, ${theme.color} 12%, hsl(var(--bg-card)))`,
              color: theme.color,
            }}
          >
            <span className="inline-block w-1.5 h-1.5 mr-1.5 align-middle rounded-full" style={{ background: theme.color }} />
            {nome}
          </span>
        </div>
      </div>

      {/* Conta (+ avatar de quem lançou, em grupo compartilhado) */}
      <div className="flex items-center gap-1.5 min-w-0">
        {compartilhado && tx.criador && (
          <AvatarMembro
            name={tx.criador.name}
            // A foto vem do mapa de membros (uma busca por grupo), não da
            // transação — ver `lib/useAvatarMembros.ts`. Preset e cor seguem
            // podendo vir da linha: são strings curtas, não pesam.
            src={avatar?.url || undefined}
            preset={avatar?.preset ?? tx.criador.avatar_preset}
            cor={avatar?.cor ?? tx.criador.avatar_cor}
            size="sm"
          />
        )}
        <span className="text-xs text-muted-foreground truncate">{tx.wallet_nome || '—'}</span>
        {cardDaTx(tx) && (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground whitespace-nowrap tabular-nums">
            ••{cardDaTx(tx)}
          </span>
        )}
      </div>

      {/* Data */}
      <div className="flex items-center">
        <span className="text-xs text-muted-foreground tabular whitespace-nowrap">{fmtData(tx.data)}</span>
      </div>

      {/* Valor + status */}
      <div className="flex flex-col items-end justify-center">
        {abateFatura ? (
          <>
            <p className="text-sm font-bold tabular whitespace-nowrap text-green-600 dark:text-green-400">
              {ocultar ? '••••' : `+${fmt(tx.valor)}`}
            </p>
            <span
              className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-green-400 whitespace-nowrap"
              title="Estorno ou crédito do banco: desconta da fatura do cartão e não entra como receita."
            >
              <Undo2 size={9} aria-hidden /> Abate a fatura
            </span>
          </>
        ) : isTransfer ? (
          <>
            <p className="text-sm font-bold tabular whitespace-nowrap text-foreground">
              {ocultar ? '••••' : fmt(tx.valor)}
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
              <ArrowLeftRight size={9} /> Transferência
            </span>
          </>
        ) : (
          <>
            <p className={`text-sm font-bold tabular whitespace-nowrap ${
              isGasto ? 'text-red-500 dark:text-red-400' : 'text-green-600 dark:text-green-400'
            }`}>
              {ocultar ? '••••' : `${isGasto ? '−' : '+'}${fmt(tx.valor)}`}
            </p>
            {onConciliar ? (
              // Lançamento manual cuja cobrança IGUAL já chegou do banco
              // (previsto pendente, ou já pago numa conta do banco): no lugar
              // do status, a ação — a linha está contando em dobro.
              <SeloConciliar onClick={onConciliar} />
            ) : situacao?.tipo === 'na_fatura' ? (
              // Parcela de cartão que ainda não chegou: não é conta a pagar,
              // é cobrada dentro da fatura que a linha nomeia. Cor neutra de
              // propósito — âmbar leria como pendência.
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                <CreditCard size={9} aria-hidden /> {rotuloNaFatura(situacao.competencia, hoje)}
              </span>
            ) : (situacao ? situacao.tipo === 'pago' : tx.pago) ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-green-400">
                <CheckCircle2 size={9} /> {isGasto ? 'Pago' : 'Recebido'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                <Clock size={9} /> {isGasto ? 'Pendente' : 'A receber'}
              </span>
            )}
          </>
        )}
      </div>

      {/* Menu de ações — dropdown via portal (não é cortado pelo overflow do scroll) */}
      <div className="flex justify-end flex-shrink-0">
        <MenuAcoes
          menuOpen={menuOpen}
          onToggleMenu={onToggleMenu}
          onCloseMenu={onCloseMenu}
          onDeletar={onDeletar}
          onEditar={onEditar}
          onRatear={onRatear}
          onJuntar={onJuntar}
          arquivada={arquivada}
          onArquivar={onArquivar}
          onDividirPessoa={onDividirPessoa}
          dividida={!!tx.dividida_com}
        />
      </div>

      </div> {/* fecha grid da linha */}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// LINHA DA FATURA — "Cartões: Faturas" (lib/faturas-na-lista.ts).
// Mesmas colunas da lista. A linha inteira é um botão: abre o detalhe da
// fatura (as compras, os pagamentos e o "Pagar"). Sem seleção nem menu — não
// é um lançamento, é o resumo de vários.
// ⚠️ Status sempre com ÍCONE + RÓTULO (a cor sozinha não carrega o sentido).
// ─────────────────────────────────────────────────────────────
function LinhaFaturaRow({ linha, index, ocultar, onAbrir }: {
  linha: LinhaFatura; index: number; ocultar: boolean; hoje: string; onAbrir: () => void;
}) {
  const fmtCru = useDinheiro();
  const fmt = (v: number) => (ocultar ? '••••' : fmtCru(v));
  const temaCategoria = useTemaCategoria();
  const theme = temaCategoria('Fatura');
  const { status, pagamentos } = linha;

  const pagos = pagamentos.length === 1
    ? `${fmt(pagamentos[0].valor)} em ${ddmm(pagamentos[0].data)}${pagamentos[0].conta ? ` · ${pagamentos[0].conta}` : ' · por fora'}`
    : pagamentos.length > 1 ? `${pagamentos.length} pagamentos no mês` : '';
  const detalhe =
    status === 'paga' ? (pagos ? `Paga · ${pagos}` : 'Paga')
    : status === 'atrasada' ? `Venceu em ${ddmm(linha.venc)} · falta ${fmt(linha.restante)}`
    : status === 'parcial' ? `Falta ${fmt(linha.restante)} · vence em ${ddmm(linha.venc)}`
    : status === 'vence_hoje' ? (linha.pago > 0.009 ? `Vence hoje · falta ${fmt(linha.restante)}` : 'Vence hoje')
    : `Vence em ${ddmm(linha.venc)}`;
  const selo =
    status === 'paga' ? { Icone: CheckCircle2, texto: 'Paga', classe: 'text-green-700 dark:text-green-400' }
    : status === 'atrasada' ? { Icone: AlertCircle, texto: 'Atrasada', classe: 'text-red-600 dark:text-red-400' }
    : status === 'parcial' ? { Icone: Clock, texto: 'Parcial', classe: 'text-amber-600 dark:text-amber-400' }
    : status === 'vence_hoje' ? { Icone: Clock, texto: 'Vence hoje', classe: 'text-amber-600 dark:text-amber-400' }
    : { Icone: Clock, texto: 'Em aberto', classe: 'text-amber-600 dark:text-amber-400' };

  return (
    <div className="relative transition-colors animate-fade-in hover:bg-muted/40"
         style={{ animationDelay: `${Math.min(index * 25, 300)}ms`, contentVisibility: 'auto', containIntrinsicSize: 'auto 60px' }}>
      <button
        type="button"
        onClick={onAbrir}
        aria-label={`Fatura ${linha.cartaoNome}: ${selo.texto.toLowerCase()}. Abrir as compras e o pagamento`}
        className="grid px-4 py-3.5 gap-3 w-full text-left"
        style={{ gridTemplateColumns: GRID_COLS }}
      >
        <span aria-hidden />
        <span className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: `color-mix(in srgb, ${theme.color} 14%, transparent)`, color: theme.color }}>
            <CreditCard size={18} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">Fatura {linha.cartaoNome}</span>
            <span className={`block text-[11px] ${status === 'atrasada' ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>{detalhe}</span>
          </span>
        </span>
        <span className="flex items-center"><span className="text-xs text-muted-foreground/40">—</span></span>
        <span className="flex items-center min-w-0">
          <span className="text-xs font-medium leading-[18px] px-2 py-px rounded-[11px]"
                style={{ background: `color-mix(in srgb, ${theme.color} 12%, hsl(var(--bg-card)))`, color: theme.color }}>
            <span className="inline-block w-1.5 h-1.5 mr-1.5 align-middle rounded-full" style={{ background: theme.color }} />
            Fatura
          </span>
        </span>
        <span className="flex items-center min-w-0"><span className="text-xs text-muted-foreground truncate">{linha.cartaoNome}</span></span>
        <span className="flex items-center"><span className="text-xs text-muted-foreground tabular whitespace-nowrap">{fmtData(linha.venc)}</span></span>
        <span className="flex flex-col items-end justify-center">
          <span className="text-sm font-bold tabular whitespace-nowrap text-red-500 dark:text-red-400">
            {ocultar ? '••••' : `−${fmtCru(linha.valor)}`}
          </span>
          <span className={`inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap ${selo.classe}`}>
            <selo.Icone size={9} aria-hidden /> {selo.texto}
          </span>
        </span>
        <span className="flex items-center justify-end text-muted-foreground"><ChevronRight size={16} aria-hidden /></span>
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MENU DE AÇÕES — renderizado via portal pra não ser cortado pelo
// overflow-x-auto da linha (que cria clipping em ambos os eixos).
// ─────────────────────────────────────────────────────────────
function MenuAcoes({ menuOpen, onToggleMenu, onCloseMenu, onDeletar, onEditar, onRatear, onJuntar, arquivada, onArquivar, onDividirPessoa, dividida }: {
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onDeletar: () => void;
  onEditar: () => void;
  onRatear?: () => void;
  onJuntar?: () => void;
  arquivada?: boolean;
  onArquivar?: () => void;
  /** Compra do cartão: dividir com outra pessoa (migration 206). */
  onDividirPessoa?: () => void;
  dividida?: boolean;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; right: number; btnTop: number } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  // Calcula a posição do menu a partir do botão ao abrir
  useEffect(() => {
    if (!menuOpen || !btnRef.current) { setCoords(null); return; }
    const r = btnRef.current.getBoundingClientRect();
    setCoords({ top: r.bottom + 6, right: window.innerWidth - r.right, btnTop: r.top });
  }, [menuOpen]);

  // ⚠️ Na última linha da tela o menu abria pra baixo e os últimos itens
  // ("Excluir") ficavam fora da tela ou atrás da barra de baixo do celular.
  // Sem espaço embaixo, abre pra CIMA do botão. Medido antes de pintar.
  useLayoutEffect(() => {
    if (!coords || !menuRef.current) return;
    const h = menuRef.current.offsetHeight;
    const reserva = window.innerWidth < 768 ? 96 : 12; // barra de baixo + margem
    if (coords.top + h <= window.innerHeight - reserva) return;
    const acima = Math.max(8, coords.btnTop - 6 - h);
    if (acima !== coords.top) setCoords({ ...coords, top: acima });
  }, [coords]);

  // Esc fecha o menu (sem isso, só tocando fora).
  useEffect(() => {
    if (!menuOpen) return;
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseMenu(); };
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [menuOpen, onCloseMenu]);

  return (
    <>
      <button
        ref={btnRef}
        onClick={onToggleMenu}
        className="p-2.5 rounded-lg hover:bg-muted lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
        aria-label="Mais ações"
      >
        <MoreVertical size={16} className="text-muted-foreground" />
      </button>
      {mounted && menuOpen && coords && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={onCloseMenu} />
          <div
            ref={menuRef}
            className="fixed w-52 rounded-2xl bg-card border border-border shadow-2xl p-1.5 z-[61] animate-fade-in"
            style={{ top: coords.top, right: coords.right }}
          >
            <button onClick={onEditar}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-muted text-sm text-foreground transition-colors">
              <Edit2 size={14} className="text-muted-foreground" /> Editar
            </button>
            {/* Dividir por categoria (migration 151). Fica logo abaixo de
                Editar porque é uma correção de classificação, não uma ação
                destrutiva — mas SUBSTITUI a linha, e o modal avisa disso. */}
            {onRatear && (
              <button onClick={onRatear}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-muted text-sm text-foreground transition-colors">
                <SplitSquareHorizontal size={14} className="text-muted-foreground" /> Dividir em categorias
              </button>
            )}
            {/* Dividir com OUTRA PESSOA (migration 206) — não confundir com o de
                cima, que separa a compra em categorias. */}
            {onDividirPessoa && (
              <button onClick={onDividirPessoa}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-muted text-sm text-foreground transition-colors">
                <Users size={14} className="text-muted-foreground" /> {dividida ? 'Mudar a divisão' : 'Dividir com alguém'}
              </button>
            )}
            {/* Voltar ao normal (migration 152) — só aparece em linha que FAZ
                PARTE de um rateio. Fica colado no "Dividir" porque é a mesma
                ideia, no sentido inverso, e nunca os dois ao mesmo tempo:
                lançamento dividido não se divide de novo. */}
            {onJuntar && (
              <button onClick={onJuntar}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-muted text-sm text-foreground transition-colors">
                <Merge size={14} className="text-muted-foreground" /> Juntar de volta
              </button>
            )}
            {/* ⚠️ Ocultar ≠ Excluir, e por isso fica ACIMA e sem cor de perigo.
                A linha continua no banco: em conta de Open Finance apagar não
                adianta, o próximo sync traz de volta. Some pros dois membros do
                grupo e reaparece na aba "Arquivadas" de quem escondeu. */}
            {onArquivar && (
              <button onClick={onArquivar}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-muted text-sm text-foreground transition-colors">
                {arquivada
                  ? <><Eye size={14} className="text-muted-foreground" /> Mostrar</>
                  : <><EyeOff size={14} className="text-muted-foreground" /> Ocultar</>}
              </button>
            )}
            <button
              onClick={onDeletar}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 text-sm text-red-500 transition-colors"
            >
              <Trash2 size={14} /> Excluir
            </button>
          </div>
        </>,
        document.body
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   RODAPÉ DE TOTAIS DO FILTRO

   Aparece SÓ com filtro ativo (qualquer coluna ou a busca). Sem filtro a lista
   é o mês inteiro e os quatro cards do topo já dão esses números — repetir ali
   embaixo seria ruído. Com filtro, esse total não existe em lugar nenhum e a
   alternativa é somar linha por linha na mão.

   ⚠️ FICA NO TOPO DA LISTA, não só no fim (out/2026). Relato: pra ver o
   resultado de um filtro ("Pix") era preciso rolar até a última linha — e de
   novo a cada mês trocado. Hoje a linha abre a lista, logo abaixo do cabeçalho;
   o rodapé só se repete em lista LONGA, onde quem chegou ao fim conferindo
   linha a linha não deveria ter de voltar pra cima. Lista curta com os dois
   seria o mesmo número duas vezes na mesma tela.
   No topo o saldo da conta NÃO entra: o card escuro logo acima já o mostra.

   ⚠️ RECEITA E DESPESA NUNCA VIRAM UM NÚMERO SÓ. Um total líquido de uma lista
   com os dois esconde o tamanho de cada lado: R$ 100 de saldo pode ser
   "100 − 0" ou "10.100 − 10.000", e são situações opostas.
   ═══════════════════════════════════════════════════════════════════════ */
/** A partir de quantas linhas o total também se repete no fim da lista. */
const LISTA_LONGA = 8;

type SaldoContaInfo =
  | { conta: string; atual: number; estado: 'carregando' | 'erro' }
  | { conta: string; atual: number; estado: 'pronto'; previsto: number; ate: string; estimado: boolean };

function LinhaTotais({
  mostrar, qtd, receitas, despesas, faturas = null, transferencias, ajustes, ocultar, saldoConta, posicao = 'rodape',
  filtrado = true, fatura = null,
}: {
  /** Visão "Por fatura": os totais são compras e créditos, não receita e despesa. */
  fatura?: PartesDaFatura | null;
  mostrar: boolean; qtd: number;
  /** Há filtro na lista? Sem filtro (só em "Cartões: Faturas") o total é do mês. */
  filtrado?: boolean;
  posicao?: 'topo' | 'rodape';
  receitas: number; despesas: number; transferencias: number;
  /** "Cartões: Faturas": soma das faturas da lista; null fora desse modo. */
  faturas?: number | null;
  /** Líquido dos ajustes de saldo; null quando a lista não tem nenhum. */
  ajustes?: number | null;
  ocultar: boolean;
  saldoConta?: SaldoContaInfo | null;
}) {
  const fmt = useDinheiro();
  if (!mostrar) return null;

  type Bloco = { rotulo: string; valor: number; cor: string; Icone: any; forte?: boolean };
  const blocos: Bloco[] = [];

  if (fatura) {
    if (fatura.compras > 0) blocos.push({ rotulo: 'Compras', valor: fatura.compras, cor: 'hsl(0 72% 51%)', Icone: ArrowDownRight });
    if (fatura.creditos > 0) blocos.push({ rotulo: 'Estornos e créditos', valor: fatura.creditos, cor: 'hsl(142 71% 40%)', Icone: Undo2 });
    // Pagamento da fatura e o que está fora dela: aparecem na lista, não somam.
    if (fatura.outros > 0) blocos.push({ rotulo: 'Não somam na fatura', valor: fatura.outros, cor: 'hsl(var(--muted-foreground))', Icone: ArrowLeftRight });
    if (fatura.compras > 0 && fatura.creditos > 0) {
      blocos.push({ rotulo: 'Resultado do filtro', valor: fatura.compras - fatura.creditos, forte: true, cor: 'hsl(var(--foreground))', Icone: CreditCard });
    }
  } else {
    if (receitas > 0) blocos.push({ rotulo: 'Receitas', valor: receitas, cor: 'hsl(142 71% 40%)', Icone: ArrowUpRight });
    // Em "Cartões: Faturas" as duas saídas vêm separadas — é o que a pessoa
    // confere: o que saiu das contas e as faturas do mês (as compras estão nelas).
    const comFaturas = faturas != null;
    if (despesas > 0) blocos.push({ rotulo: comFaturas ? 'Despesas das contas' : 'Despesas', valor: despesas, cor: 'hsl(0 72% 51%)',  Icone: ArrowDownRight });
    if (comFaturas && faturas > 0) blocos.push({ rotulo: 'Faturas do mês', valor: faturas, cor: 'hsl(0 72% 51%)', Icone: CreditCard });
    const saidas = despesas + (faturas || 0);
    // Rótulo explica por que estão à parte — sem isso pareceria uma terceira
    // categoria inventada, e não "o que não é consumo nem ganho".
    if (transferencias > 0) blocos.push({ rotulo: 'Transferências', valor: transferencias, cor: 'hsl(var(--muted-foreground))', Icone: ArrowLeftRight });
    // Ajuste de saldo tem bloco PRÓPRIO pelo mesmo motivo das transferências:
    // aparece na lista e não entra em receita/despesa — sem o bloco, a soma que a
    // pessoa confere linha a linha não fecharia.
    if (ajustes != null) blocos.push({ rotulo: 'Ajustes de saldo', valor: ajustes, cor: 'hsl(var(--muted-foreground))', Icone: Wrench });
    // Resultado só quando há os DOIS lados: com um lado só ele repetiria o número
    // anterior trocando o sinal.
    //
    // ⚠️ "RESULTADO DO FILTRO", NUNCA "SALDO". É receitas − despesas das LINHAS
    // listadas (pendentes inclusas) — resultado do período, não dinheiro na
    // conta. Com o rótulo "Saldo" um cliente leu R$ 20.570,36 como saldo da
    // conta, que era R$ 5.217,71. O saldo de verdade vem na linha de baixo.
    if (receitas > 0 && saidas > 0) {
      blocos.push({
        rotulo: filtrado ? 'Resultado do filtro' : 'Resultado do mês', valor: receitas - saidas, forte: true,
        cor: receitas - saidas >= 0 ? 'hsl(142 71% 40%)' : 'hsl(0 72% 51%)',
        Icone: receitas - saidas >= 0 ? ArrowUpRight : ArrowDownRight,
      });
    }
  }
  // Filtro que só pega lançamentos de valor zero: melhor dizer "R$ 0,00" do que
  // mostrar um rodapé vazio, que lê como falha de carregamento.
  if (!blocos.length) blocos.push({ rotulo: 'Total', valor: 0, cor: 'hsl(var(--muted-foreground))', Icone: Filter });

  return (
    <div className={`${posicao === 'topo' ? 'border-b border-border/60' : 'border-t-2 border-border/60'} bg-muted/25 px-4 sm:px-5 py-3.5
                    flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 sm:gap-x-6`}>
      <div className="flex items-center gap-2 flex-shrink-0">
        <Filter size={13} className="text-muted-foreground flex-shrink-0" />
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold">
          {filtrado ? 'Total filtrado' : 'Total do mês'}
        </span>
        <span className="text-[11px] text-muted-foreground/70 tabular">
          · {qtd} {qtd === 1 ? 'lançamento' : 'lançamentos'}
        </span>
      </div>

      {/* Empilha no celular e alinha à direita no desktop, onde fica embaixo da
          coluna Valor. */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 sm:justify-end">
        {blocos.map(({ rotulo, valor, cor, Icone, forte }) => (
          <div key={rotulo} className="flex items-center gap-1.5">
            {/* Ícone + rótulo: a cor sozinha não pode carregar o significado
                (o vermelho/verde some pra quem não distingue as duas). */}
            <Icone size={13} style={{ color: cor }} className="flex-shrink-0" />
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              {rotulo}
            </span>
            <span
              className={`tabular whitespace-nowrap ${forte ? 'text-base font-bold' : 'text-sm font-semibold'}`}
              style={{ color: cor }}
            >
              {ocultar ? '••••' : fmt(valor)}
            </span>
          </div>
        ))}
      </div>

      {/* ── SALDO DA CONTA FILTRADA ───────────────────────────────────────
          Linha própria, separada dos totais da lista: saldo é o que EXISTE na
          conta, os blocos acima são o que a lista soma. Misturar os dois na
          mesma fileira foi o que gerou a leitura errada. */}
      {saldoConta && (
        <div className="sm:basis-full flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-border/40 sm:justify-end">
          <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground font-bold min-w-0 break-words">
            <Wallet size={13} className="flex-shrink-0" />
            {saldoConta.conta}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Saldo atual</span>
            <span className="text-sm font-bold tabular whitespace-nowrap text-foreground">
              {ocultar ? '••••' : fmt(saldoConta.atual)}
            </span>
          </span>
          <span className="flex items-center gap-1.5" aria-live="polite">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              {saldoConta.estado === 'pronto'
                ? `Saldo previsto ${saldoConta.ate.slice(8, 10)}/${saldoConta.ate.slice(5, 7)}`
                : 'Saldo previsto'}
            </span>
            <span className="text-sm font-bold tabular whitespace-nowrap text-foreground">
              {saldoConta.estado === 'pronto'
                ? (ocultar ? '••••' : `${saldoConta.estimado ? '≈ ' : ''}${fmt(saldoConta.previsto)}`)
                : saldoConta.estado === 'carregando' ? '…' : '—'}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

/* Pendentes: a receber e a pagar em linhas próprias, com ícone + rótulo (a cor
   sozinha não carrega o sentido). Empilha rótulo e valor no celular, onde o
   card tem ~120px úteis e os dois lado a lado não cabem. */
function PendentesCard({
  aReceber, aPagar, qtd, ocultar, delay = 0,
}: { aReceber: number; aPagar: number; qtd: number; ocultar: boolean; delay?: number }) {
  const fmt = useDinheiro();
  const linhas = [
    { rotulo: 'A receber', valor: aReceber, Icone: ArrowUpRight, cor: 'text-green-500' },
    { rotulo: 'A pagar', valor: aPagar, Icone: ArrowDownRight, cor: 'text-red-500' },
  ];
  return (
    <div className="card rounded-2xl p-5 relative overflow-hidden animate-fade-in" style={{ animationDelay: `${delay}ms` }}>
      <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full pointer-events-none opacity-40"
           style={{ background: 'radial-gradient(circle, hsl(38 80% 55% / .2) 0%, transparent 70%)' }} />
      <div className="relative">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Pendentes</p>
          <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'hsl(38 80% 55% / 0.12)' }}>
            <Clock size={13} style={{ color: 'hsl(38 65% 50%)' }} />
          </div>
        </div>
        <dl className="space-y-1.5">
          {linhas.map(({ rotulo, valor, Icone, cor }) => (
            <div key={rotulo} className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
              <dt className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                <Icone size={11} className={`${cor} flex-shrink-0`} />
                {rotulo}
              </dt>
              <dd className="text-base font-bold tabular tracking-tight text-foreground whitespace-nowrap">
                {ocultar ? '••••••' : fmt(valor)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground mt-1.5">{qtd} aguardando</p>
      </div>
    </div>
  );
}

function EmptyState({ temFiltro, onLimpar, onCriar }: { temFiltro: boolean; onLimpar: () => void; onCriar: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-6 text-center relative">
      <div className="absolute inset-0 pointer-events-none opacity-30"
           style={{ background: `radial-gradient(ellipse at center, color-mix(in srgb, ${BRAND} 8%, transparent) 0%, transparent 60%)` }} />

      <div className="relative">
        <div className="mx-auto w-20 h-20 rounded-3xl flex items-center justify-center mb-5 ring-1 ring-primary/20"
             style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${BRAND} 15%, transparent), color-mix(in srgb, ${BRAND} 6%, transparent))` }}>
          {temFiltro
            ? <Filter size={28} style={{ color: BRAND }} />
            : <Plus   size={28} style={{ color: BRAND }} />}
        </div>

        {temFiltro ? (
          <>
            <p className="text-foreground font-bold text-lg">Nenhuma transação encontrada</p>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-xs mx-auto">
              Tente ajustar os filtros para encontrar o que procura
            </p>
            <button
              onClick={onLimpar}
              className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-2xl font-semibold text-sm bg-muted hover:bg-muted/70 text-foreground transition-all"
            >
              <X size={14} /> Limpar filtros
            </button>
          </>
        ) : (
          <>
            <p className="text-foreground font-bold text-lg">Nenhuma transação ainda</p>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-xs mx-auto">
              Envie uma mensagem para a Sora no WhatsApp ou adicione manualmente
            </p>
            <button
              onClick={onCriar}
              className="inline-flex items-center gap-2 mt-6 px-6 py-3 rounded-2xl font-semibold text-sm text-white transition-all hover:scale-[1.02] active:scale-[0.98]"
              style={{
                background: `linear-gradient(135deg, ${BRAND}, hsl(154 55% 50%))`,
                boxShadow: `0 8px 24px color-mix(in srgb, ${BRAND} 27%, transparent), 0 2px 6px color-mix(in srgb, ${BRAND} 20%, transparent)`,
              }}
            >
              <Plus size={16} strokeWidth={2.5} /> Adicionar transação
            </button>
          </>
        )}
      </div>
    </div>
  );
}
