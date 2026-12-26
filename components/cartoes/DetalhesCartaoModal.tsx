'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Calendar, CalendarClock, ChevronRight, ChevronLeft, ExternalLink, Loader2, Zap, CreditCard, Trash2, AlertTriangle } from 'lucide-react';
import { api, type ParcelaPrevista } from '@/lib/api';
import { getCategoriaTheme, nomeCategoria } from '@/lib/categorias';
import { somarPorCategoria } from '@/lib/por-categoria';
import { parcelaAntecipavel } from '@/lib/situacao-transacao';
import { hojeSP } from '@/lib/ciclo-fatura';
import { bancoLogo, loadCartaoMeta, labelVencimento } from './AdicionarCartaoModal';
import { competenciaAtual, competenciaVizinha, cicloPorCompetencia } from '@/lib/ciclo-fatura';
import { carregarLancamentosDaFatura } from '@/lib/fatura-lista-busca';
import { somarFatura } from '@/lib/valor-fatura';
import { marcaDe } from '@/components/ui/IconeMarca';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import { fmtDataBR } from '@/lib/data-br';
import { textoDataDaCompra } from '@/lib/data-da-compra';
import { useFmt } from '@/lib/valores-ocultos';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { cartaoForaDaBase } from '@/lib/moeda';
import { useTemaCategoria } from '@/contexts/CategoriasUserContext';
import PagamentosDaFatura from '@/components/cartoes/PagamentosDaFatura';
import DivisoesDaFatura from '@/components/divisao/DivisoesDaFatura';
import ComprasParceladas from '@/components/cartoes/ComprasParceladas';
import PagarFaturaModal from '@/components/cartoes/PagarFaturaModal';

const BRAND = 'hsl(var(--primary))';
// 'YYYY-MM-DD' → 'DD/MM' (rótulo do período da fatura).
const ddmm = (iso?: string) => (iso && iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const MES_NOMES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MES_ABREV = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];

// (reconhecimento de marca agora vem do sistema oficial em IconeMarca/marcaDe —
//  removido o mapa local de iniciais que mostrava "S"/"N"/"iF" em vez do logo.)

interface Props {
  phone: string;
  cartao: any;
  /**
   * Em qual fatura ABRIR, relativa à `competenciaAtual`. 1 = a seguinte, quando
   * a atual já fechou E já foi paga.
   *
   * ⚠️ Vem PRONTO do pai. Já foi assim: o modal abria na fatura atual, buscava o
   * status e só então pulava — e o usuário via o valor da fatura velha, um zero
   * e o valor certo, um atrás do outro. Decisão de qual fatura mostrar não pode
   * depender de um fetch que acontece depois do primeiro render.
   */
  offsetInicial?: number;
  onClose: () => void;
  onRefresh?: () => void;
  onExcluir?: () => void;
}

export default function DetalhesCartaoModal({ phone, cartao, offsetInicial = 0, onClose, onRefresh, onExcluir }: Props) {
  const temaCategoria = useTemaCategoria();
  // ⚠️ A fatura, as compras e as parcelas estão NA MOEDA DO CARTÃO (migration
  // 168). Saldo de conta (no seletor de antecipação) segue na moeda do grupo,
  // como sempre foi. Num grupo em real as duas são a mesma.
  const fmtCru = useDinheiro({ moeda: cartao?.moeda });
  const fmt = useFmt(fmtCru);
  const fmtBaseCru = useDinheiro();
  const fmtBase = useFmt(fmtBaseCru);
  const antecipacaoTravada = cartaoForaDaBase(cartao, useMoedaBase());
  // ⚠️ Começa JÁ na competência da fatura (mês do vencimento), não no mês do
  // calendário: partir do mês errado fazia o modal buscar as transações de DOIS
  // ciclos diferentes ao abrir, e a resposta que chegasse por último ganhava —
  // era por isso que fechar e abrir de novo mostrava valores diferentes.
  const [mesRef, setMesRef] = useState(() => {
    const atual = competenciaAtual(cartao);
    return offsetInicial === 0 ? atual : competenciaVizinha(cartao, atual, offsetInicial);
  });
  const [txs,     setTxs]      = useState<any[]>([]);
  const [loading, setLoading]  = useState(false);
  const [verTudo, setVerTudo]  = useState(false);
  const [antecipando, setAntecipando] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [contas, setContas] = useState<any[]>([]);
  const [escolhendoConta, setEscolhendoConta] = useState(false);
  // Quão à frente/atrás da `competenciaAtual` está a fatura exibida.
  const [offsetMes, setOffsetMes] = useState(offsetInicial);
  // A fatura da `competenciaAtual` — é a ela que o valor do banco (`saldo`) e o
  // `of_bill_atual` se referem, mesmo quando a tela abre na seguinte por já
  // estar paga. Navegar de volta pra ela tem de mostrar o valor do banco.
  const ehFaturaEmCurso = offsetMes === 0;

  const meta = loadCartaoMeta(cartao.id);
  const logo = bancoLogo(cartao.nome);

  // `mesRef` = competência (YYYY-MM do VENCIMENTO) da fatura exibida. `offsetMes`
  // navega FATURAS pelo ciclo real, não meses do calendário.
  useEffect(() => {
    const atual = competenciaAtual(cartao);
    setMesRef(offsetMes === 0 ? atual : competenciaVizinha(cartao, atual, offsetMes));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offsetMes, cartao?.id, cartao?.dia_fechamento, cartao?.dia_vencimento]);

  // Parcelas que o BANCO já sabe que vão cair nesta fatura e que a Sora não tem
  // como transação (Mercado Pago manda parcela sem o marcador "N/M", então a 2ª
  // nunca é lançada). Projeção do sync — só existe em fatura FUTURA.
  const [previstas, setPrevistas] = useState<ParcelaPrevista[]>([]);
  const [totalPrevisto, setTotalPrevisto] = useState(0);
  // Fatura quitada segundo o SERVIDOR (pagamento registrado depois do
  // fechamento — inclusive o que o Open Finance trouxe do extrato).
  const [quitadaServidor, setQuitadaServidor] = useState(false);
  // 'atrasada' (venceu sem pagamento) / 'rolada' (passada pra próxima) — do
  // servidor (services/faturaAtrasada.js). Sem isto o selo dizia "Em aberto"
  // numa fatura vencida, e era o que fazia o cliente achar que estava em dia.
  const [situacao, setSituacao] = useState<string | null>(null);
  // ⚠️ O VALOR VEM DO SERVIDOR. `/fatura/status` já devolve `fatura`, `pago` e
  //    `restante` calculados por `faturaVista` — a MESMA fonte do card da
  //    lista e do WhatsApp. Este modal recebia esse payload e usava só as
  //    parcelas previstas, calculando o valor por conta própria logo abaixo.
  const [faturaApi, setFaturaApi] = useState<number | null>(null);
  const [pagoApi, setPagoApi] = useState<number | null>(null);
  const [restanteApi, setRestanteApi] = useState<number | null>(null);
  // Gatilho de recarga: desfazer um pagamento muda "pago" e "restante" no
  // servidor, e sem isto o modal seguiria mostrando o número antigo — a mesma
  // mentira que o recurso existe pra corrigir.
  const [versao, setVersao] = useState(0);
  const rolagemRef = useRef<HTMLDivElement>(null);
  // Abre a fatura de uma competência (tocada nas Compras parceladas) e volta
  // pro topo, onde o valor dela aparece. Só até 12 faturas à frente, o mesmo
  // limite da navegação.
  const abrirFatura = useCallback((comp: string) => {
    const atual = competenciaAtual(cartao);
    let alvo = atual;
    for (let d = 0; d <= 12; d++) {
      if (alvo === comp) {
        setOffsetMes(d);
        rolagemRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      alvo = competenciaVizinha(cartao, alvo, 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartao?.id, cartao?.dia_fechamento, cartao?.dia_vencimento]);
  const recarregarFatura = useCallback(() => {
    setVersao((v) => v + 1);
    onRefresh?.();
  }, [onRefresh]);

  useEffect(() => {
    if (!phone || !cartao?.id || !mesRef) return;
    let cancelado = false;
    setPrevistas([]); setTotalPrevisto(0); setQuitadaServidor(false); setSituacao(null);
    setFaturaApi(null); setPagoApi(null); setRestanteApi(null);
    api.wallets.faturaStatus(phone, cartao.id, mesRef)
      .then((st) => {
        if (cancelado || !st) return;
        setPrevistas(st.parcelas_previstas || []);
        setTotalPrevisto(Number(st.total_previsto) || 0);
        setQuitadaServidor(!!st.quitada);
        setSituacao(st.situacao || null);
        // `null` quando o servidor não sabe — e aí o cálculo local abaixo vale.
        const num = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
        setFaturaApi(num((st as any).fatura));
        setPagoApi(num((st as any).pago));
        setRestanteApi(num((st as any).restante));
      })
      .catch(() => { /* informativo — nunca impede o modal de abrir */ });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // ⚠️ `versao` nas deps: é o que faz a fatura ser relida depois de desfazer
    // um pagamento. Sem ela a tela seguiria mostrando o "pago" antigo — a
    // mesma informação errada que o recurso existe pra corrigir.
  }, [phone, cartao?.id, mesRef, versao]);

  // Ciclo da fatura exibida — período que agrupa as compras dessa fatura.
  const ciclo = useMemo(
    () => cicloPorCompetencia(cartao, mesRef),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cartao?.dia_fechamento, cartao?.dia_vencimento, mesRef],
  );

  // Carrega contas bancárias (não-crédito) p/ escolher de onde pagar
  useEffect(() => {
    if (!phone) return;
    api.wallets.listar(phone)
      .then(ws => setContas((ws || []).filter((w: any) => w.tipo !== 'Crédito')))
      .catch(() => setContas([]));
  }, [phone]);

  // Antecipar: paga as parcelas ainda não cobradas debitando da conta escolhida
  // (regra em lib/situacao-transacao.ts; compra comum não se antecipa).
  const antecipaveis = useMemo(() => txs.filter(t => parcelaAntecipavel(t, hojeSP())), [txs]);
  async function anteciparFatura(contaNome: string) {
    const emAberto = antecipaveis;
    if (emAberto.length === 0) return;
    setAntecipando(true);
    try {
      const r = await api.transacoes.anteciparCartao({
        phone, ids: emAberto.map(t => t.id), conta_nome: contaNome,
      });
      const pagas = new Set(emAberto.map(t => t.id));
      setTxs(prev => prev.map(t => (pagas.has(t.id) ? { ...t, pago: true } : t)));
      setEscolhendoConta(false);
      // Relê as compras parceladas: as antecipadas saem do "falta pagar".
      setVersao((v) => v + 1);
      onRefresh?.();
      alert(`✅ Fatura antecipada: ${fmtBase(r.debitado)} debitado de ${contaNome}.`);
    } catch (e: any) {
      alert(e.message || 'Erro ao antecipar.');
    } finally {
      setAntecipando(false);
    }
  }

  // Carrega as transações da fatura exibida. O ciclo cruza meses (ex.: 25/06 a
  // 24/07), então busca os DOIS meses que ele toca e filtra pelo intervalo.
  useEffect(() => {
    if (!phone || !cartao?.id) return;
    // Guarda contra corrida: trocar de fatura dispara um fetch novo enquanto o
    // anterior ainda está no ar, e sem isto a resposta ATRASADA sobrescrevia a
    // atual (o modal mostrava o total de outro ciclo, mudando a cada abertura).
    let cancelado = false;
    setLoading(true);
    // ⚠️ ZERA a lista ao trocar de fatura. Sem isto, os lançamentos da fatura
    // ANTERIOR continuavam no estado enquanto a nova carregava — e como o valor
    // exibido é calculado a partir deles, aparecia por um instante o total do
    // ciclo errado (medido: R$ 3.190,81 piscando onde o correto era R$ 287,27).
    // Número de dinheiro que pisca alto e depois cai é pior que um spinner.
    setTxs([]);
    // ⚠️ A REGRA DA LISTA MORA EM `lib/fatura-lista.ts` — a mesma da visão
    // "Por fatura" da aba Transações. As duas telas têm de mostrar a mesma
    // lista pra mesma fatura; uma cópia aqui seria o começo da divergência.
    // (Lá está também o porquê de a lista não usar o `of_bill_id` da
    // competência: ele chegava depois da lista e, ao navegar, era o da fatura
    // ANTERIOR.)
    carregarLancamentosDaFatura(phone, cartao, mesRef, { ehFaturaEmCurso })
      .then(({ transacoes }) => {
        if (cancelado) return;
        setTxs(transacoes);
      })
      .catch(() => { if (!cancelado) setTxs([]); })
      .finally(() => { if (!cancelado) setLoading(false); });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, cartao?.id, cartao?.nome, cartao?.of_bill_atual, offsetMes, ciclo]);

  // Métricas
  // Cartão do Open Finance no mês ATUAL: o valor devido vem do banco (saldo
  // negativo = dívida), igual à lista de cartões — antes cada tela calculava o
  // seu e mostravam números diferentes. Somar as transações do mês aqui não dá
  // a fatura: ignora o pagamento da fatura (que não é `tipo: 'Gasto'`) e pega o
  // mês do calendário, não o ciclo. Mês passado segue pela soma.
  // Soma ASSINADA (lib/valor-fatura.ts): compra soma, estorno/crédito ABATE,
  // pagamento de fatura é neutro.
  const somaMes = useMemo(() => somarFatura(txs), [txs]);
  // Fatura: mesma fonte da lista de cartões — cartão do Open Finance no mês
  // atual usa o valor do sync (saldo = −fatura, já sem parcelas a vencer);
  // o resto soma as transações do mês. Ter duas contas diferentes aqui e na
  // lista já fez as duas telas mostrarem números diferentes.
  const valorFatura = useMemo(() => {
    // ⚠️ Saldo ZERO não é "fatura zerada" — é o banco ainda não ter publicado o
    // total do ciclo em aberto (o Mercado Pago manda 0/null o mês inteiro). Só
    // saldo NEGATIVO é valor do banco; sem ele, soma as transações do ciclo.
    // ⚠️ `offsetDeAbertura`, não `0`: o saldo do sync é da fatura que o BANCO
    // considera aberta, que depois do fechamento já é a seguinte. Comparar com
    // 0 fazia o valor do banco aparecer em cima dos lançamentos da fatura velha.
    const doBanco = ehFaturaEmCurso
      && cartao?.of_conta_id && typeof cartao?.saldo === 'number' && cartao.saldo < 0;
    // O total do banco JÁ inclui as parcelas previstas (é ele quem as conhece) —
    // somar de novo contaria em dobro. Elas seguem listadas: são justamente o
    // que explica a distância entre os lançamentos e o total do banco.
    // ⚠️ O SERVIDOR VENCE, SEMPRE QUE ELE SOUBER. `restante` é `fatura − o que
    //    já foi pago`, e é o número que o card da lista mostra. `−saldo` é a
    //    fatura BRUTA: neste cartão eram R$ 3.496,13 no modal contra
    //    R$ 1.041,05 no card, porque R$ 2.854,70 já haviam sido pagos e o
    //    modal não descontava. Mesmo defeito que o `resumo` do WhatsApp tinha.
    if (restanteApi !== null) return restanteApi;
    // ⚠️ `−saldo` NÃO SERVE DE RESERVA NO TRILHO CELCOIN — e este foi o bug
    // relatado: o card mostrava R$ 1.350,58 e o modal R$ 1.618,18 no mesmo
    // cartão, sendo que o banco cobrava R$ 884,36.
    //
    // Os R$ 1.618,18 eram exatamente o LIMITE USADO. O sync grava
    // `saldo = −(used_amount − unbilled_amount)` e, quando `unbilled_amount`
    // vem 0 — o que é CORRETO no começo do ciclo, porque a janela do campo só
    // abre em `fechamento + 1 mês` —, a conta devolve o limite usado inteiro.
    // O `faturaVista` barra esse número no servidor (por isso o card estava
    // "menos errado"), mas esta linha lia `saldo` direto e passava por fora do
    // guard: era uma SEGUNDA fonte da verdade, exatamente o que o CLAUDE.md
    // proíbe — "nunca exibir o limite usado como Fatura atual".
    //
    // Sem resposta do servidor, a reserva passa a ser a soma do ciclo: erra a
    // menos quando há parcela sem marcador, mas é AUDITÁVEL (bate com a lista
    // de lançamentos logo abaixo dela) e nunca inventa um número que o cliente
    // não reconhece. `doBanco` fica só pro trilho legado, onde `saldo` é de
    // fato `−(balance − parcelas a vencer)`.
    const celcoin = cartao?.of_provider === 'polp-celcoin';
    if (doBanco && !celcoin) return -(cartao.saldo as number);
    return somaMes + totalPrevisto;
  }, [restanteApi, ehFaturaEmCurso, cartao?.of_conta_id, cartao?.saldo, cartao?.of_provider, somaMes, totalPrevisto]);
  // "Paga" vem do SERVIDOR quando ele sabe. O localStorage fica só como
  // marcação manual do usuário, que era tudo o que existia antes: cartão de
  // banco conectado ficava eternamente "Em aberto" mesmo depois de pago.
  const pagoFlagLS = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(`sora-fatura-${cartao.id}-${mesRef}`) === 'paga';
  }, [cartao?.id, mesRef]);
  const pagoFlag = quitadaServidor || pagoFlagLS;

  // Pagar a fatura AQUI, onde o selo diz "Atrasada" (relato do Antonio,
  // 25/12/2026: o único botão ficava no card da página Cartões e ele não
  // achou). Mesmas travas de lá: cartão manual, na moeda do grupo. Só fatura
  // vencida ou a atual — a futura se adianta por "Antecipar".
  const podePagarAqui = !cartao?.of_conta_id && !antecipacaoTravada && !pagoFlag
    && situacao !== 'rolada' && restanteApi !== null && restanteApi > 0.009
    && mesRef <= competenciaAtual(cartao);

  // ⚠️ Pagamento PARCIAL existe e é comum (no Mercado Pago dá pra ir abatendo
  //    a fatura em curso). Mostrar "Valor pago R$ 0,00" com R$ 2.854,70 pagos
  //    é a mesma mentira do total errado, na linha de baixo. O servidor sabe
  //    o valor; a marcação manual do localStorage só entra quando ele não sabe.
  const valorPago = (pagoApi ?? 0) > 0 ? (pagoApi as number) : (pagoFlag ? valorFatura : 0);

  const dataPagamento = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem(`sora-fatura-${cartao.id}-${mesRef}-data`) || '';
  }, [cartao?.id, mesRef]);

  // Pagamento mínimo: só o que o BANCO informa (migration 077). Antes era
  // `valorFatura * 0.15` — um chute com cara de dado oficial (mostrava R$211,57
  // enquanto o banco dizia R$31,32). Sem o dado, o campo some.
  const pagamentoMinimo: number | null =
    typeof cartao?.pagamento_minimo === 'number' ? cartao.pagamento_minimo : null;

  // Gastos por categoria — só os Gasto, de propósito: crédito entraria como
  // barra negativa ("Reembolso: −R$ 40") e quebraria a leitura do ranking.
  // O abatimento aparece no TOTAL da fatura, que é onde importa.
  const porCategoria = useMemo(() => {
    return somarPorCategoria(txs.filter(t => t.tipo === 'Gasto'), {
      padrao: '📦 Outros', valor: (t: any) => (t.valor_moeda ?? t.valor) || 0,   // moeda do cartão
    }).map(({ categoria, total }) => ({ cat: categoria, total }));
  }, [txs]);

  const maiorCategoria = porCategoria[0]?.total || 1;

  // Gastos por cartão virtual (Open Finance) — fatura/limite seguem únicos.
  const porCartao = useMemo(() => {
    const acc: Record<string, number> = {};
    // Pluggy grava em `pluggy_card`, Celcoin em `of_card` — aceitar os dois.
    // Só Gasto, mesma razão do ranking por categoria acima.
    txs.filter(t => t.tipo === 'Gasto').forEach(t => {
      const c = t.of_card || t.pluggy_card;
      if (c) acc[c] = (acc[c] || 0) + ((t.valor_moeda ?? t.valor) || 0);
    });
    return Object.entries(acc).sort((a, b) => b[1] - a[1]).map(([numero, total]) => ({ numero, total }));
  }, [txs]);
  const maiorCartao = porCartao[0]?.total || 1;
  const topCategorias = porCategoria.slice(0, 5);
  const restantes = porCategoria.length - 5;

  // Data formatada
  const [ano, m] = mesRef.split('-').map(Number);
  const mesNome = MES_NOMES[m - 1];

  function togglePaga() {
    const novoFlag = !pagoFlag;
    if (typeof window === 'undefined') return;
    if (novoFlag) {
      localStorage.setItem(`sora-fatura-${cartao.id}-${mesRef}`, 'paga');
      localStorage.setItem(
        `sora-fatura-${cartao.id}-${mesRef}-data`,
        new Date().toISOString()
      );
    } else {
      localStorage.removeItem(`sora-fatura-${cartao.id}-${mesRef}`);
      localStorage.removeItem(`sora-fatura-${cartao.id}-${mesRef}-data`);
    }
    onRefresh?.();
    // re-renderiza forçado
    setMesRef(mesRef);
  }

  function fmtDataPagto() {
    if (!dataPagamento) return '';
    const d = new Date(dataPagamento);
    return `Pago em ${d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  }

  // Logo de transação — marca conhecida usa o ícone OFICIAL (mesmo sistema do
  // resto do app); sem marca, cai no emoji da categoria.
  function logoTransacao(tx: any) {
    const obs = tx.observacao || '';
    if (marcaDe(obs)) {
      return <CategoriaIcon nome={obs} size={36} rounded="rounded-lg" />;
    }
    const theme = temaCategoria(tx.categoria || '');
    return (
      <div
        className="w-9 h-9 rounded-lg flex items-center justify-center text-base flex-shrink-0"
        style={{ background: theme.bg, color: theme.color }}
      >
        {theme.emoji}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:justify-end p-0 md:p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      <div
        className="relative w-full md:max-w-md h-[90dvh] md:h-auto md:max-h-[90vh] bg-card rounded-t-3xl md:rounded-3xl shadow-2xl overflow-hidden animate-fade-in flex flex-col border-t md:border border-border"
        onClick={e => e.stopPropagation()}
      >
        {/* Alça (mobile) */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1 flex-shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-muted-foreground/25" />
        </div>
        {/* Header */}
        <div className="flex items-start justify-between px-5 pt-2 pb-4 md:pt-4 border-b border-border">
          <div className="flex items-center gap-3 min-w-0">
            {/* Logo oficial da marca (igual ao card da lista); sem marca → inicial. */}
            {marcaDe(cartao.nome) ? (
              <CategoriaIcon nome={cartao.nome} size={48} rounded="rounded-xl" />
            ) : (
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold shadow-sm flex-shrink-0"
                style={{ background: logo.bg }}
              >
                {logo.text}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold text-foreground truncate">{cartao.nome}</h2>
              {/* Vencimento da fatura EXIBIDA (`ciclo.venc`), não o "próximo dia
                  N no calendário": depois que a fatura pula pra seguinte, o
                  cabeçalho dizia "vence 13 de ago" numa fatura de setembro. */}
              {(ciclo?.venc || cartao.dia_vencimento || meta.diaVencimento) ? (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <Calendar size={11} />
                  Vence em {ciclo?.venc
                    ? `${ciclo.venc.slice(8, 10)} de ${MES_ABREV[Number(ciclo.venc.slice(5, 7)) - 1]}`
                    : labelVencimento(cartao.dia_vencimento ?? meta.diaVencimento)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground mt-0.5">Sem data de vencimento</p>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-muted transition-colors flex-shrink-0">
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>

        {/* Conteúdo rolável */}
        <div ref={rolagemRef} className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">

          {/* Navegação entre faturas (passadas e futuras com parcelas) */}
          <div className="flex items-center justify-between bg-muted/40 rounded-xl p-1">
            <button onClick={() => setOffsetMes(o => o - 1)}
                    className="p-1.5 rounded-lg hover:bg-card transition-colors" title="Fatura anterior">
              <ChevronLeft size={16} className="text-muted-foreground" />
            </button>
            <span className="text-sm font-semibold text-foreground capitalize">
              {/* "atual" é a fatura de ABERTURA — no cartão de Open Finance, a
                  que o banco considera aberta (que depois do fechamento já é a
                  seguinte). Marcar a de julho como "atual" era metade da
                  confusão de "por que estou vendo a fatura velha?". */}
              {/* "atual" é a fatura por onde a tela ABRE: com a do mês já paga,
                  a que interessa é a seguinte — marcá-la como "futura" era
                  metade da confusão. */}
              {mesNome} {ano}{offsetMes === offsetInicial
                ? ' · atual'
                : offsetMes > offsetInicial ? ' · futura' : ''}
            </span>
            <button onClick={() => setOffsetMes(o => Math.min(12, o + 1))}
                    disabled={offsetMes >= 12}
                    className="p-1.5 rounded-lg hover:bg-card transition-colors disabled:opacity-40" title="Próxima fatura">
              <ChevronRight size={16} className="text-muted-foreground" />
            </button>
          </div>

          {/* Antecipar parcelas em aberto desta fatura */}
          {/* ⚠️ Cartão em outra moeda que a do grupo: o backend recusa a
              antecipação (debitaria uma conta misturando moedas). Explica em
              vez de oferecer um botão que falharia. */}
          {antecipacaoTravada && antecipaveis.length > 0 && (
            <p className="text-xs text-muted-foreground text-center leading-relaxed px-2">
              {cartao?.of_conta_id
                ? 'As parcelas deste cartão são pagas pelo próprio banco.'
                : 'Antecipar pela Sora ainda não está disponível pra cartão em outra moeda.'}
            </p>
          )}
          {!antecipacaoTravada && antecipaveis.length > 0 && !escolhendoConta && (
            <button
              onClick={() => setEscolhendoConta(true)}
              disabled={antecipando}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary/10 text-primary font-semibold text-sm hover:bg-primary/15 transition-all disabled:opacity-60"
            >
              {antecipando ? <Loader2 size={15} className="animate-spin" /> : <Zap size={15} />}
              Antecipar {antecipaveis.length} {antecipaveis.length === 1 ? 'parcela' : 'parcelas'} desta fatura
            </button>
          )}

          {/* Seletor de conta de pagamento */}
          {escolhendoConta && (
            <div className="rounded-2xl border border-border bg-muted/20 p-3 space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pagar de qual conta?</p>
                <button onClick={() => setEscolhendoConta(false)} className="text-muted-foreground hover:text-foreground"><X size={14} /></button>
              </div>
              {contas.length === 0 ? (
                <p className="text-xs text-muted-foreground py-1">Nenhuma conta bancária cadastrada.</p>
              ) : contas.map(c => (
                <button
                  key={c.id}
                  onClick={() => anteciparFatura(c.nome)}
                  disabled={antecipando}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-card border border-border hover:border-primary/40 transition-all text-left disabled:opacity-60"
                >
                  <span className="text-sm font-medium text-foreground truncate">{c.nome}</span>
                  <span className="text-xs text-muted-foreground tabular flex-shrink-0">{fmtBase(c.saldo || 0)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Alerta: data de fechamento não cadastrada.
              O `meta` é só o localStorage do cadastro manual — o cartão do Open
              Finance traz o fechamento do próprio banco em `dia_fechamento`, e
              olhar só o localStorage acusava "não cadastrada" com a data lá. */}
          {!meta.diaFechamento && !cartao?.dia_fechamento && (
            <div className="rounded-2xl p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center flex-shrink-0">
                <Calendar size={18} className="text-amber-600 dark:text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-amber-700 dark:text-amber-300">
                  Data de fechamento não cadastrada
                </p>
                <p className="text-xs text-amber-600/80 dark:text-amber-300/80 mt-0.5 leading-relaxed">
                  Configure a data de fechamento do cartão para poder ver faturas mais recentes
                </p>
              </div>
              <ChevronRight size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-2.5" />
            </div>
          )}

          {/* Card: Valor da fatura (ou dívida total, quando vem do banco) */}
          <div className="rounded-2xl p-4 border border-border bg-muted/20">
            <div className="flex items-start justify-between mb-2">
              <p className="text-sm font-semibold text-foreground">Valor da fatura</p>
              {(() => {
                // Selo: ícone + rótulo (nunca só cor). Atrasada e passada pra
                // frente vêm do servidor; "Paga" segue a regra de antes.
                // Cartão cadastrado à mão sem nada lançado nem pago: "Nada a
                // pagar" — o mesmo que o card diz (lib/selo-cartao.ts).
                const semNada = !cartao?.of_conta_id && faturaApi !== null
                  && faturaApi <= 0.009 && (pagoApi ?? 0) <= 0.009 && (restanteApi ?? 0) <= 0.009;
                const estado = situacao === 'atrasada' && !pagoFlag ? 'atrasada'
                  : situacao === 'rolada' && !pagoFlag ? 'rolada'
                  : semNada && !pagoFlagLS ? 'vazia'
                  : pagoFlag ? 'paga'
                  : 'aberta';
                const estilo = {
                  paga: 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400',
                  atrasada: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400',
                  rolada: 'bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
                  vazia: 'bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
                  aberta: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
                }[estado];
                const cor = { paga: '#16a34a', atrasada: '#dc2626', rolada: '#64748b', vazia: '#64748b', aberta: '#d97706' }[estado];
                const rotulo = { paga: 'Paga', atrasada: 'Atrasada', rolada: 'Passada pra próxima', vazia: 'Nada a pagar', aberta: 'Em aberto' }[estado];
                return (
                  <button
                    onClick={togglePaga}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 transition-all ${estilo}`}
                  >
                    {estado === 'atrasada'
                      ? <AlertTriangle size={11} />
                      : <span className="w-1.5 h-1.5 rounded-full" style={{ background: cor }} />}
                    {rotulo}
                  </button>
                );
              })()}
            </div>
            <p className="text-3xl font-bold text-foreground tabular tracking-tight">
              {fmt(valorFatura)}
            </p>

            <div className="mt-4 pt-3 border-t border-border/60 space-y-2">
              {/* ⚠️ Com pagamento parcial o número grande é o que FALTA, e sem
                  esta linha ele parece uma fatura pequena demais. Os três
                  juntos se explicam: total − pago = o de cima. */}
              <div className="flex items-center justify-between" hidden={!(faturaApi !== null && valorPago > 0)}>
                <span className="text-xs text-muted-foreground">Total da fatura</span>
                <span className="text-xs font-semibold text-foreground tabular">
                  {fmt(faturaApi ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Valor pago</span>
                <span className="text-xs font-semibold text-green-600 dark:text-green-400 tabular">
                  {fmt(valorPago)}
                </span>
              </div>
              {pagoFlag && dataPagamento && (
                <p className="text-[11px] text-muted-foreground">
                  {fmtDataPagto()}
                </p>
              )}
              {/* Os pagamentos lançados nesta fatura, com "Desfazer". Até aqui
                  eles eram invisíveis: não havia tela que os listasse nem jeito
                  de reverter um lançado por engano. */}
              {phone && cartao?.id && (
                <PagamentosDaFatura
                  phone={phone}
                  cartaoId={cartao.id}
                  competencia={mesRef}
                  moeda={cartao.moeda}
                  onDesfeito={recarregarFatura}
                />
              )}
              <div className="flex items-center justify-between" hidden={pagamentoMinimo == null}>
                <span className="text-xs text-muted-foreground">Pagamento mínimo</span>
                <span className="text-xs font-semibold text-foreground tabular">
                  {fmt(pagamentoMinimo ?? 0)}
                </span>
              </div>
            </div>

            {podePagarAqui && (
              <button
                type="button"
                onClick={() => setPagando(true)}
                className={`mt-4 w-full min-h-[44px] rounded-xl inline-flex items-center justify-center gap-2 text-sm font-bold transition-colors active:scale-[0.98] ${
                  situacao === 'atrasada'
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-primary/10 text-primary hover:bg-primary hover:text-white'
                }`}
              >
                <CreditCard size={15} />
                Pagar fatura de {mesNome}
              </button>
            )}
          </div>

          {pagando && cartao?.id && restanteApi !== null && (
            <PagarFaturaModal
              cartaoId={cartao.id}
              cartaoNome={cartao.nome}
              valorFatura={restanteApi}
              competencia={mesRef}
              onClose={() => setPagando(false)}
              onPago={recarregarFatura}
            />
          )}

          {/* Compras divididas com outra pessoa (migration 206): quem deve quanto
              NESTA fatura, em cima das mesmas compras listadas abaixo. Some
              quando a fatura não tem compra dividida. */}
          {phone && cartao?.id && !loading && (
            <DivisoesDaFatura
              phone={phone}
              cartao={{ id: cartao.id, nome: cartao.nome }}
              competencia={mesRef}
              rotulo={mesNome}
              linhas={txs}
              contas={contas}
              restante={valorFatura}
              onMudou={recarregarFatura}
            />
          )}

          {/* Compras parceladas em aberto do cartão (pedido do Heraldo, 14/12):
              quanto falta de cada uma e quanto cai em cada fatura. É do CARTÃO,
              não desta fatura — some quando não há parcela em aberto. */}
          {phone && cartao?.id && (
            <ComprasParceladas
              phone={phone}
              cartao={{ id: cartao.id, moeda: cartao.moeda }}
              competenciaVista={mesRef}
              recarga={versao}
              onAbrirFatura={abrirFatura}
            />
          )}

          {/* Por cartão virtual (Open Finance) — só quando há mais de um */}
          {porCartao.length > 1 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                {/* ⚠️ As barras somam só `Gasto` (crédito viraria barra
                    negativa — mesma regra do ranking por categoria), então
                    elas NÃO fecham com o valor acima quando há estorno ou
                    pagamento. Dizer "fatura única" convidava a somá-las. */}
                <span className="text-xs text-muted-foreground">{porCartao.length} cartões · compras do ciclo</span>
              </div>
              <div className="space-y-3">
                {porCartao.map(({ numero, total }, i) => {
                  const cor = `hsl(${(i * 67) % 360} 70% 50%)`;
                  const pct = Math.round((total / maiorCartao) * 100);
                  return (
                    <div key={numero}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm text-foreground flex items-center gap-2 tabular-nums">
                          <CreditCard size={14} style={{ color: cor }} /> final ••{numero}
                        </span>
                        <span className="text-sm font-semibold text-foreground tabular flex-shrink-0">{fmt(total)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: cor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Gastos por categoria */}
          <div>
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-foreground">Gastos por categoria</p>
              <span className="text-xs text-muted-foreground">{txs.length} transaç{txs.length === 1 ? 'ão' : 'ões'}</span>
            </div>
            {/* ⚠️ RÓTULO DO PERÍODO: este ranking é da FATURA (ciclo real de
                fechamento), que CRUZA meses — não do mês-calendário. Sem isto o
                cliente estranha "Combustível R$ 602,99 aqui × R$ 150 no
                relatório" (relato Vander): é a MESMA categoria em janelas
                diferentes. `porCiclo=false` (cartão sem fechamento) cai no
                mês-calendário e o rótulo coincide com o mês — segue correto. */}
            <p className="text-[11px] text-muted-foreground mt-0.5 mb-3">
              Período da fatura · {ddmm(ciclo.ini)} a {ddmm(ciclo.ultimo || ciclo.fim)}
            </p>

            {loading ? (
              <div className="py-6 flex items-center justify-center">
                <Loader2 size={18} className="animate-spin text-muted-foreground" />
              </div>
            ) : porCategoria.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">
                Sem gastos neste mês.
              </p>
            ) : (
              <>
                <div className="space-y-3">
                  {topCategorias.map(({ cat, total }) => {
                    const theme = temaCategoria(cat);
                    const nome = nomeCategoria(cat);
                    const pct = Math.round((total / maiorCategoria) * 100);
                    return (
                      <div key={cat}>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-base flex-shrink-0">{theme.emoji}</span>
                            <span className="text-sm text-foreground truncate">{nome}</span>
                          </div>
                          <span className="text-sm font-semibold text-foreground tabular flex-shrink-0">
                            {fmt(total)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${pct}%`, background: theme.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {restantes > 0 && (
                  <button
                    onClick={() => setVerTudo(v => !v)}
                    className="w-full text-center text-xs text-muted-foreground hover:text-foreground py-3 mt-1"
                  >
                    +{restantes} categoria{restantes !== 1 ? 's' : ''}
                  </button>
                )}
              </>
            )}
          </div>

          {/* Transações da fatura */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-foreground">Transações da fatura</p>
              <a
                href={`/transacoes?conta=${cartao.id}&mes=${mesRef}`}
                className="text-xs font-semibold inline-flex items-center gap-1"
                style={{ color: BRAND }}
              >
                Ver todas <ExternalLink size={11} />
              </a>
            </div>

            {loading ? (
              <div className="py-6 flex items-center justify-center">
                <Loader2 size={18} className="animate-spin text-muted-foreground" />
              </div>
            ) : txs.length === 0 && previstas.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">
                Sem transações neste mês.
              </p>
            ) : txs.length === 0 ? null : (
              <div className="space-y-2">
                {(verTudo ? txs : txs.slice(0, 8)).map((tx, i) => {
                  // Parcela 2+: a data da COMPRA, como no extrato do banco
                  // (Arisson, dez/2026: "na fatura de maio, parcela 5/10 com a
                  // data 20/12"). A fatura em que ela cai continua pela cobrança.
                  const data = tx.data_compra
                    ? textoDataDaCompra(tx.data_compra, tx.data)
                    : fmtDataBR(tx.data, { day: '2-digit', month: 'short' }).replace('.', '');
                  return (
                    <div
                      key={tx.id || i}
                      className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-muted/40 transition-colors"
                    >
                      {logoTransacao(tx)}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {tx.observacao || nomeCategoria(tx.categoria || '')}
                          {tx.parcela_total ? (
                            <span className="ml-1.5 text-[11px] font-semibold text-purple-600 dark:text-purple-400 tabular-nums">
                              {tx.parcela_num}/{tx.parcela_total}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {data}
                          {tx.dividida_com && Number(tx.parte_outro) > 0 && (
                            <> · dividida com {tx.dividida_com} ({fmt(Number(tx.parte_outro))})</>
                          )}
                        </p>
                      </div>
                      <p className="text-sm font-semibold text-foreground tabular flex-shrink-0">
                        {fmt(tx.valor_moeda ?? tx.valor)}
                      </p>
                    </div>
                  );
                })}
                {!verTudo && txs.length > 8 && (
                  <button
                    onClick={() => setVerTudo(true)}
                    className="w-full text-center text-xs text-muted-foreground hover:text-foreground py-2"
                  >
                    Mostrar mais {txs.length - 8}
                  </button>
                )}
              </div>
            )}

            {/* ── Previstas pelo banco ──────────────────────────────────────
                Parcelas que o emissor já sabe que vão cair nesta fatura e que
                a Sora não tem como lançamento: o Mercado Pago manda a parcela
                sem o marcador "N/M", então a 2ª nunca vira transação — e a
                fatura de setembro saía R$ 282,27 onde o app mostrava 558,78.

                Fica visualmente SEPARADO (borda tracejada + rótulo com ícone,
                nunca só cor) porque é projeção: entra no total pra bater com o
                banco, mas não é um lançamento que o usuário possa editar. */}
            {previstas.length > 0 && !loading && (
              <div className="mt-4 pt-3 rounded-2xl px-3 py-3"
                   style={{ border: '1px dashed hsl(var(--border))' }}>
                <div className="flex items-center gap-1.5 mb-2">
                  <CalendarClock size={13} className="text-muted-foreground flex-shrink-0" />
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                    Previstas pelo banco
                  </p>
                </div>
                <div className="space-y-1.5">
                  {previstas.map((p, i) => (
                    <div key={`${p.descricao}-${p.parcela_num}-${i}`} className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-foreground truncate">
                          {p.descricao || 'Compra parcelada'}
                          <span className="ml-1.5 text-[11px] font-semibold text-purple-600 dark:text-purple-400 tabular-nums">
                            {p.parcela_num}/{p.parcela_total}
                          </span>
                        </p>
                      </div>
                      <p className="text-sm font-semibold text-foreground tabular flex-shrink-0">
                        {fmt(p.valor)}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground mt-2 leading-relaxed">
                  Parcelas de compras anteriores que ainda não foram lançadas. Já
                  entram no total desta fatura — o valor final pode variar em
                  centavos no arredondamento da última parcela.
                </p>
              </div>
            )}
          </div>

          {/* Excluir cartão — acessível também no mobile (não só o ícone no card) */}
          {onExcluir && (
            <div className="pt-2 border-t border-border/60">
              <button
                onClick={onExcluir}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-red-600 dark:text-red-400 font-semibold text-sm hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                style={{ minHeight: 44 }}
              >
                <Trash2 size={16} /> Excluir cartão
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
