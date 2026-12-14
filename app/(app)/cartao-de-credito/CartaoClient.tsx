'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import AdicionarCartaoModal, { bancoLogo, loadCartaoMeta, labelVencimento, CartaoMeta } from '@/components/cartoes/AdicionarCartaoModal';
import DetalhesCartaoModal from '@/components/cartoes/DetalhesCartaoModal';
import PagarFaturaModal from '@/components/cartoes/PagarFaturaModal';
import PassarFaturaModal from '@/components/cartoes/PassarFaturaModal';
import { nomeDoMesFatura, ddmmFatura, textoDiasAtraso } from '@/lib/fatura-atrasada';
import IconeMarca, { slugDaMarca, marcaDe } from '@/components/ui/IconeMarca';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import AvatarMembro from '@/components/ui/AvatarMembro';
import ExcluirContaModal from '@/components/contas/ExcluirContaModal';
import { useAuth } from '@/contexts/AuthContext';
import { api, type FaturaAtrasada, type FaturaCartao } from '@/lib/api';
import { useConexoesOF } from '@/lib/conexao-of';
import { chave } from '@/lib/chaves-swr';
import { useApi } from '@/lib/useApi';
import { mutate as mutateGlobal } from 'swr';
import {
  competenciaAtual, competenciaVizinha, cicloPorCompetencia, pertenceAFatura, criterioDaFatura, labelCompetencia,
  type Ciclo,
} from '@/lib/ciclo-fatura';
import { somarFatura } from '@/lib/valor-fatura';
import { limiteComprometido } from '@/lib/limite-cartao';
import { seloDoCartao, anteriorPaga, type SituacaoServidor } from '@/lib/selo-cartao';
import {
  Plus, Sparkles, CreditCard, DollarSign, Pencil, Trash2, Minus,
  ChevronRight, ChevronLeft, BarChart3, Calendar, Loader2, ArrowRight, AlertTriangle, Check,
} from 'lucide-react';
import { useValores } from '@/lib/valores-ocultos';
import BotaoOlhoValores from '@/components/ui/BotaoOlhoValores';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { MOEDAS, cartaoForaDaBase, normalizarMoeda, valorDoCartaoNaBase } from '@/lib/moeda';
import { ehAppIos } from '@/lib/app-ios';
const BRAND = 'hsl(var(--primary))';
const MES_ABREV  = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const MES_NOMES  = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];

interface Wallet {
  id:     string;
  nome:   string;
  tipo:   string;
  saldo?: number;
  limite?: number;
  // Vínculo com a conta do Open Finance: quando existe, `saldo` é a dívida que
  // o BANCO informa — e não uma soma nossa.
  of_conta_id?: string | number | null;
  // Limite comprometido segundo o EMISSOR (migration 110). Inclui parcelas de
  // faturas futuras — por isso é maior que a fatura em aberto, e por isso vale
  // pra barra de limite mas NÃO pro valor da fatura.
  of_limite_usado?: number | null;
  // Metadados de cartão (migration 023) — fonte da verdade pro fechamento/vencimento
  dia_fechamento?: number | null;
  dia_vencimento?: number | null;
  bandeira?:       string | null;
  ultimos4?:       string | null;
  dono?: { id: string; name: string; phone?: string; avatar_url?: string | null; avatar_preset?: string | null; avatar_cor?: string | null } | null;
  // Moeda do cartão (migration 144) e a taxa dela pra base do grupo (168).
  // Fatura, limite e pagamentos deste cartão estão NESTA moeda.
  moeda?:      string | null;
  taxa_base?:  number | null;
  moeda_base?: string | null;
  taxa_brl?:   number | null;
}

export default function CartaoClient({ phoneInicial, initialData }: { phoneInicial?: string; initialData?: any } = {}) {
  const fmt = useDinheiro();
  const moedaBase = useMoedaBase();
  const { phone: authPhone, perfil, limiteDe } = useAuth();
  const phone = authPhone || phoneInicial || ''; // SSR: phone do servidor até hidratar
  const limiteCartoes = limiteDe('cartoes');
  // Em grupo compartilhado (não-Pessoal), mostra de quem é cada cartão.
  const compartilhado = !/pessoal/i.test((perfil?.grupo_ativo as any)?.nome || '');

  const [txsHistorico,   setTxsHistorico]   = useState<Record<string, any[]>>({});
  const { ocultos: ocultar } = useValores();
  const [addOpen,        setAddOpen]        = useState(false);
  const [edicao,         setEdicao]         = useState<Wallet | null>(null);
  const [detalhes,       setDetalhes]       = useState<Wallet | null>(null);
  // Navega FATURAS (ciclos), não meses: 0 = a atual (próxima a vencer), -1 = a anterior.
  const [mesIndex,       setMesIndex]       = useState(0);
  const [confirmDel,     setConfirmDel]     = useState<Wallet | null>(null);
  const hoje = new Date();

  // Referência de mês só pro rótulo de fallback (vários cartões com ciclos
  // diferentes) e pro eixo do gráfico.
  const refDate = useMemo(() => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + mesIndex, 1);
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesIndex]);

  const mesFallbackLabel = `${MES_NOMES[refDate.getMonth()].charAt(0).toUpperCase() + MES_NOMES[refDate.getMonth()].slice(1)} de ${refDate.getFullYear()}`;

  // Dados via SWR — revisita instantânea (cache em memória).
  // Uma lista só de transações (as 1000 mais recentes): o ciclo da fatura cruza
  // meses, então filtrar por mês não serve. Antes havia um fetch extra só do mês
  // corrente — virou desnecessário quando a fatura passou a ser por ciclo.
  const { data: wRaw,     mutate: mW }  = useApi(phone ? chave.wallets(phone) : null, () => api.wallets.listar(phone), { fallbackData: initialData?.wallets });
  const { data: tAllData, mutate: mTA } = useApi(phone ? chave.transacoes(phone, { limit: 1000 }) : null, () => api.transacoes.listar(phone, { limit: 1000 }), { fallbackData: initialData?.txAll });
  // Situação da fatura ATUAL de cada cartão, numa chamada só. Serve pra uma
  // decisão que precisa acontecer ANTES de desenhar: fatura fechada e já paga
  // não é mais "a atual" — quem manda na tela é a seguinte.
  // ⚠️ Sempre no offset 0 (a competência de verdade), nunca na deslocada: é o
  // que impede o vaivém "pulou → não está mais paga → volta".
  const { data: faturasData, mutate: mF } = useApi(
    phone ? chave.faturas(phone, 0) : null, () => api.wallets.faturas(phone, 0));
  // A fatura SEGUINTE: é dela que saem as parcelas previstas de quem já pagou a
  // atual (a projeção só existe pra fatura futura).
  const { data: faturasProx, mutate: mFP } = useApi(
    phone ? chave.faturas(phone, 1) : null, () => api.wallets.faturas(phone, 1));
  // A ANTERIOR: é o que deixa o card dizer "fatura de novembro paga" junto da
  // fatura em curso. Secundária — não segura a tela.
  const { data: faturasAnt, mutate: mFA } = useApi(
    phone ? chave.faturas(phone, -1) : null, () => api.wallets.faturas(phone, -1), { portao: false });

  // A situação que o SERVIDOR já contou de cada fatura, por cartão+competência.
  const servidorPor = useMemo(() => {
    const acc: Record<string, FaturaCartao> = {};
    type ComFaturas = { faturas?: FaturaCartao[] } | undefined;
    [faturasAnt, faturasData, faturasProx].forEach((dados) => {
      ((dados as ComFaturas)?.faturas || []).forEach((f) => {
        if (f.competencia) acc[`${f.cartao_id}|${f.competencia}`] = f;
      });
    });
    return acc;
  }, [faturasAnt, faturasData, faturasProx]);
  // Antes de as três respostas chegarem, "não está na lista" ainda não quer
  // dizer nada.
  const servidorRespondeu = !!faturasAnt && !!faturasData && !!faturasProx;

  // Parcelas que só o banco conhece, por cartão+competência (migration 116).
  const previstoPor = useMemo(() => {
    const acc: Record<string, number> = {};
    [(faturasData as any)?.faturas, (faturasProx as any)?.faturas].forEach((lista) => {
      (lista || []).forEach((f: any) => {
        acc[`${f.cartao_id}|${f.competencia}`] = Number(f.total_previsto) || 0;
      });
    });
    return acc;
  }, [faturasData, faturasProx]);

  // Fatura do EMISSOR por cartão+competência — é o que deixa a lista agrupar
  // como o banco agrupa (ver `pertenceAFatura` modo híbrido). Mesma fonte do
  // previsto acima, então não custa chamada nova.
  const billPor = useMemo(() => {
    const acc: Record<string, string | null> = {};
    [(faturasData as any)?.faturas, (faturasProx as any)?.faturas].forEach((lista) => {
      (lista || []).forEach((f: any) => {
        acc[`${f.cartao_id}|${f.competencia}`] = f.of_bill_id || null;
      });
    });
    return acc;
  }, [faturasData, faturasProx]);

  // Valor CANÔNICO da fatura por cartão+competência, direto do servidor
  // (`faturaVista.valorExibido` — a MESMA conta do /fatura/status e da agenda).
  // Sai do payload que já era buscado: não custa chamada nova.
  //
  // ⚠️ É ELE QUE MANDA. Esta tela REDERIVAVA a fatura do cartão de Open Finance
  // como `−saldo`, uma SEGUNDA fonte da verdade que ignorava o servidor. Num
  // emissor que manda `unbilled_amount: 0` a regra de ouro (`used − unbilled`)
  // devolve o LIMITE USADO inteiro, e o card exibia R$ 10.217,60 numa fatura de
  // R$ 568,93 (Banco Inter, cliente real). O backend já rejeitava esse valor em
  // `faturaVista.simuladoEhOLimiteUsado` — a tela é que não o consultava.
  // Mesmo padrão que o `ResumoCards` do dashboard já usava, e é o que faz as
  // duas telas pararem de mostrar números diferentes pro mesmo cartão.
  //
  // `restante` (= fatura − pago) e não `fatura`: é o número que o app do banco
  // mostra. Pro cartão de OF o `jaPago` do card é 0, então não desconta duas vezes.
  const faturaCanonPor = useMemo(() => {
    const acc: Record<string, number> = {};
    [(faturasData as any)?.faturas, (faturasProx as any)?.faturas].forEach((lista) => {
      (lista || []).forEach((f: any) => {
        if (typeof f.restante === 'number') acc[`${f.cartao_id}|${f.competencia}`] = f.restante;
      });
    });
    return acc;
  }, [faturasData, faturasProx]);

  // Quanto já foi PAGO de cada fatura (cartão manual), por cartão → competência.
  // É o que tira a fatura paga do limite usado (lib/limite-cartao.ts). Mesma
  // fonte das linhas acima: não custa chamada nova.
  const pagoPor = useMemo(() => {
    const acc: Record<string, Record<string, number>> = {};
    type ComFaturas = { faturas?: FaturaCartao[] } | undefined;
    [(faturasData as ComFaturas)?.faturas, (faturasProx as ComFaturas)?.faturas].forEach((lista) => {
      (lista || []).forEach((f) => {
        if (f.of || !(Number(f.pago) > 0) || !f.competencia) return;
        (acc[f.cartao_id] ||= {})[f.competencia] = Number(f.pago);
      });
    });
    return acc;
  }, [faturasData, faturasProx]);

  // Faturas VENCIDAS e não pagas, por cartão (cartão manual). Sem isto a tela
  // pulava pra fatura seguinte e a vencida sumia como se estivesse paga —
  // relato de nov/2026. Regra única no backend (services/faturaAtrasada.js).
  const atrasadasPor = useMemo(() => {
    const acc: Record<string, FaturaAtrasada[]> = {};
    ((faturasData as { faturas?: FaturaCartao[] } | undefined)?.faturas || []).forEach((f) => {
      if (Array.isArray(f.atrasadas) && f.atrasadas.length) acc[f.cartao_id] = f.atrasadas;
    });
    return acc;
  }, [faturasData]);

  const wallets: Wallet[] = ((wRaw as Wallet[]) ?? []).filter((w: any) => w.tipo === 'Crédito');
  const txsTodas: any[]   = (tAllData as any)?.transacoes ?? [];
  const loading = wRaw === undefined;
  // `mF`: pagar ou passar uma fatura pra frente muda as atrasadas e o valor
  // canônico de cada card — sem recarregar, o bloco de atraso ficaria na tela.
  const carregar = useCallback(() => Promise.all([mW(), mTA(), mF(), mFP(), mFA()]), [mW, mTA, mF, mFP, mFA]);

  // Carrega os últimos meses pro gráfico de histórico. 7 (não 6) porque o ciclo
  // da fatura mais antiga começa no mês anterior a ela.
  useEffect(() => {
    if (!phone) return;
    (async () => {
      const novosHistoricos: Record<string, any[]> = {};
      for (let i = 0; i < 7; i++) {
        const d = new Date(hoje.getFullYear(), hoje.getMonth() + mesIndex - i, 1);
        const ref = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (txsHistorico[ref]) {
          novosHistoricos[ref] = txsHistorico[ref];
          continue;
        }
        try {
          const r = await api.transacoes.listar(phone, { mes: ref, limit: 500 });
          novosHistoricos[ref] = r.transacoes || [];
        } catch {
          novosHistoricos[ref] = [];
        }
      }
      setTxsHistorico(novosHistoricos);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, mesIndex]);

  // As transações guardam `carteira_nome` (string), não wallet_id — o
  // backend nem persiste wallet_id. Match precisa ser por nome.
  const mesmaCarteira = (t: any, w: any) =>
    t.wallet_id === w.id ||
    (t.carteira_nome || '').trim().toLowerCase() === (w.nome || '').trim().toLowerCase();

  // Ciclo da fatura exibida, por cartão. `mesIndex` navega FATURAS (não meses):
  // 0 = a atual (próxima a vencer), -1 = a anterior. Cada cartão tem o seu ciclo
  // (dependem de dia_fechamento), então a competência varia de cartão pra cartão.
  // Cartões cuja fatura atual JÁ FECHOU E JÁ FOI PAGA — a tela abre na seguinte.
  // A decisão vem do servidor (`quitada` = pagamento DEPOIS do fechamento) e é
  // tomada aqui, no pai, de propósito: quando quem decidia era o modal, ele
  // abria na fatura velha e só então pulava — e o usuário via o valor antigo,
  // um zero e o valor novo, em sequência.
  const pulaUma = useMemo(() => {
    const acc: Record<string, boolean> = {};
    ((faturasData as any)?.faturas || []).forEach((f: any) => {
      acc[f.cartao_id] = !!(f.fechada && f.quitada);
    });
    return acc;
  }, [faturasData]);

  const cicloPorCartao = useMemo(() => {
    const acc: Record<string, ReturnType<typeof cicloPorCompetencia>> = {};
    wallets.forEach(w => {
      const atual = competenciaAtual(w);
      // `mesIndex` continua relativo: com a fatura paga, o ‹ leva de volta a ela.
      const passo = mesIndex + (pulaUma[w.id] ? 1 : 0);
      const comp = passo === 0 ? atual : competenciaVizinha(w, atual, passo);
      acc[w.id] = cicloPorCompetencia(w, comp);
    });
    return acc;
  }, [wallets, mesIndex, pulaUma]);

  // Rótulo da fatura exibida ("Agosto de 2026") + o período do ciclo embaixo.
  // Com 1 cartão usa a competência dele; com vários (ciclos diferentes) cai no
  // mês-calendário como referência e omite o período pra não confundir.
  const umCartao = wallets.length === 1 ? wallets[0] : null;
  const refMesLabel = umCartao
    ? labelCompetencia(cicloPorCartao[umCartao.id]?.competencia || '')
    : mesFallbackLabel;
  const cicloLabel = umCartao && cicloPorCartao[umCartao.id]?.porCiclo
    ? cicloPorCartao[umCartao.id].label
    : null;

  // Fatura por cartão, somada pelo CICLO REAL (não pelo mês-calendário) — é o
  // que agrupa uma compra de 30/07 e outra de 01/08 na MESMA fatura.
  // Cartão do Open Finance na fatura atual usa o valor que o sync calculou
  // (saldo = −fatura, já sem as parcelas a vencer). Usa `txsTodas` porque o
  // ciclo cruza meses — `txsMes` (só o mês corrente) cortaria as compras.
  const faturaPorCartao = useMemo(() => {
    const acc: Record<string, number> = {};
    wallets.forEach(w => {
      // ⚠️ `saldo` zerado NÃO é "fatura zero": enquanto o ciclo não fecha, o banco
      // costuma não publicar o total (o Mercado Pago manda 0/null o mês inteiro).
      // Aí a fatura sai das transações importadas, pelo ciclo — senão o painel
      // mostrava "R$ 0,00" com 26 compras na lista logo abaixo.
      // ⚠️ `!pulaUma`: quando a fatura atual já foi paga, a tela mostra a
      // SEGUINTE — e o valor do banco é o daquela que ficou pra trás. Sem esta
      // condição, o card exibia R$ 560,68 (agosto, paga) rotulado como a fatura
      // de setembro.
      const ehAtualDoCartao = mesIndex === 0 && !pulaUma[w.id];
      const ciclo = cicloPorCartao[w.id];

      // 1º) O valor canônico do servidor pra ESTA competência. Existe pras
      // faturas 0 e +1 (as duas que a tela busca); navegando pra trás, cai no
      // cálculo local abaixo, que é o mesmo de sempre.
      const canon = ciclo ? faturaCanonPor[`${w.id}|${ciclo.competencia}`] : undefined;
      if (typeof canon === 'number') { acc[w.id] = canon; return; }

      // 2º) Enquanto o canônico não responde, o `−saldo` gravado pelo sync serve
      // de aproximação — MENOS quando ele é, literalmente, o limite usado.
      // ⚠️ Emissor que manda `unbilled_amount: 0` faz `used − unbilled` devolver
      // o limite comprometido inteiro. Exibir isso nem por um instante: são
      // R$ 10.217,60 piscando no lugar de R$ 568,93. Mesmo teste que o backend
      // faz em `faturaVista.simuladoEhOLimiteUsado`, pra os dois concordarem.
      const usadoBanco = typeof w.of_limite_usado === 'number' ? w.of_limite_usado : null;
      const saldoVira = typeof w.saldo === 'number' && w.saldo < 0 ? -(w.saldo as number) : null;
      const ehOLimiteUsado = saldoVira != null && usadoBanco != null
        && Math.abs(saldoVira - usadoBanco) < 0.01;
      if (ehAtualDoCartao && w.of_conta_id && saldoVira != null && !ehOLimiteUsado) {
        acc[w.id] = saldoVira; return;
      }
      const minhas = txsTodas.filter(t => mesmaCarteira(t, w));
      // Critério decidido UMA vez por fatura. Decidir por transação misturava a
      // fatura vinculada com o ciclo novo e somava as duas.
      const billId = billPor[`${w.id}|${ciclo?.competencia}`] || null;
      const criterio = criterioDaFatura(minhas, w, ehAtualDoCartao, ciclo, billId);
      // Soma ASSINADA (lib/valor-fatura.ts): compra soma, estorno/crédito
      // ABATE, pagamento de fatura é neutro. Antes filtrava só `tipo==='Gasto'`
      // e o crédito era descartado — a fatura ficava maior que a do banco.
      const soma = somarFatura(
        minhas.filter(t => pertenceAFatura(t, w, ciclo, ehAtualDoCartao, criterio, billId)));
      // Parcelas que só o banco conhece (o MP manda parcela sem o marcador
      // "N/M"): entram na fatura que ainda não fechou, senão ela sai a menos.
      const prev = previstoPor[`${w.id}|${ciclo?.competencia}`] || 0;
      acc[w.id] = Math.round((soma + prev) * 100) / 100;
    });
    return acc;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallets, txsTodas, cicloPorCartao, mesIndex, pulaUma, previstoPor, billPor, faturaCanonPor]);

  // Restante pós-pagamento por cartão (reportado por cada CardCartao — é ele
  // quem sabe o status real via /fatura/status, migration 096). O header
  // "Fatura atual" soma isso, não o bruto do mês — senão continuava mostrando
  // o total cheio mesmo depois do usuário pagar uma fatura.
  const [restantePorCartao, setRestantePorCartao] = useState<Record<string, number>>({});
  const onRestanteChange = useCallback((id: string, valor: number) => {
    setRestantePorCartao(prev => (prev[id] === valor ? prev : { ...prev, [id]: valor }));
  }, []);

  // O restante só vale pra fatura ATUAL (é o que os cards reportam); navegando
  // pra uma fatura anterior, o header volta a somar o bruto daquele ciclo.
  // ⚠️ Cada card está NA MOEDA DO CARTÃO; a soma vai pra moeda do grupo
  // (migration 168). Cartão na base: o próprio valor. Sem câmbio fica fora.
  // Atrasadas na moeda do grupo (cada uma está na moeda do cartão).
  const { totalAtrasado, qtdAtrasadas } = useMemo(() => {
    let total = 0, qtd = 0;
    wallets.forEach((w) => {
      if (w.of_conta_id) return;
      (atrasadasPor[w.id] || []).forEach((a) => {
        qtd++;
        total += valorDoCartaoNaBase(a.restante, w, moedaBase) ?? 0;
      });
    });
    return { totalAtrasado: total, qtdAtrasadas: qtd };
  }, [wallets, atrasadasPor, moedaBase]);

  const faturaTotal = useMemo(
    () => wallets.reduce((s, w) => {
      const bruto = faturaPorCartao[w.id] || 0;
      const usaRestante = mesIndex === 0 && restantePorCartao[w.id] !== undefined;
      return s + (valorDoCartaoNaBase(usaRestante ? restantePorCartao[w.id] : bruto, w, moedaBase) ?? 0);
    }, 0),
    [wallets, restantePorCartao, faturaPorCartao, mesIndex, moedaBase]
  );

  // Limite COMPROMETIDO por cartão = fatura atual + parcelas futuras.
  // No cartão, a transação fica pago=true ao ser lançada, mas conceitualmente
  // ocupa o limite até a fatura ser paga — então contamos tudo do início do
  // ciclo atual em diante (compras do ciclo + parcelas dos próximos meses).
  //
  // ⚠️ CARTÃO MANUAL: o que já foi PAGO de cada fatura sai da conta (relato de
  // nov/2026: fatura de R$ 178,15 paga e o "usado" seguia contando ela). Regra
  // única em lib/limite-cartao.ts. `abatido` diz se algum pagamento entrou —
  // sem pagamento o número é exatamente o de antes.
  const comprometidoPorCartao = useMemo(() => {
    const acc: Record<string, { valor: number; abatido: number }> = {};
    wallets.forEach(w => {
      const minhas = txsTodas.filter(t => mesmaCarteira(t, w));
      if (!w.of_conta_id) { acc[w.id] = limiteComprometido(w, minhas, pagoPor[w.id]); return; }
      const inicio = cicloPorCompetencia(w, competenciaAtual(w)).ini;
      // Também assinada: estorno DEVOLVE limite. Era a queixa do cliente —
      // pedia reembolso, o banco liberava o limite e a Sora não mexia em nada.
      acc[w.id] = { valor: somarFatura(minhas.filter(t => (t.data || '').slice(0, 10) >= inicio)), abatido: 0 };
    });
    return acc;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallets, txsTodas, pagoPor]);

  // Dados do gráfico (6 FATURAS, mais recente à direita). Como o ciclo cruza
  // meses, junta as transações de todos os meses baixados num pote só e soma
  // por ciclo de cada cartão. Panorama de tendência — não é número contábil.
  const dadosHistorico = useMemo(() => {
    const pote = Object.values(txsHistorico).flat() as any[];
    return Array.from({ length: 6 }, (_, idx) => {
      const i = 5 - idx;                       // 5 = mais antiga … 0 = a exibida
      const passo = mesIndex - i;
      let total = 0;
      let rotulo = '';
      for (const w of wallets) {
        const comp = passo === 0 ? competenciaAtual(w) : competenciaVizinha(w, competenciaAtual(w), passo);
        const ciclo = cicloPorCompetencia(w, comp);
        if (!rotulo) rotulo = MES_ABREV[parseInt(comp.slice(5, 7), 10) - 1];
        // Soma na moeda do cartão; o gráfico junta cartões, então vai pra base.
        total += valorDoCartaoNaBase(somarFatura(pote
          .filter((t) => mesmaCarteira(t, w) && pertenceAFatura(t, w, ciclo, passo === 0))), w, moedaBase) ?? 0;
      }
      // Sem cartão nenhum: mantém o eixo com o rótulo do mês.
      if (!rotulo) {
        const d = new Date(hoje.getFullYear(), hoje.getMonth() + passo, 1);
        rotulo = MES_ABREV[d.getMonth()];
      }
      return { mes: rotulo, ref: String(passo), total, atual: i === 0 };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txsHistorico, wallets, mesIndex, moedaBase]);

  return (
    <>
      <div className="max-w-7xl mx-auto pb-20 space-y-6">

        {/* ═══════════════════════════════════════════════════════
            HERO HEADER
        ═══════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 animate-fade-in border border-border/60"
             style={{ background: 'linear-gradient(135deg, hsl(var(--bg-card)) 0%, hsl(var(--bg-subtle)) 100%)' }}>

          <div className="absolute inset-0 pointer-events-none opacity-50"
               style={{ background: 'radial-gradient(ellipse at top right, hsl(var(--primary) / .12) 0%, transparent 60%)' }} />

          <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 mb-3">
                <Sparkles size={12} style={{ color: BRAND }} />
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: BRAND }}>
                  {wallets.length} {wallets.length === 1 ? 'cartão' : 'cartões'}
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-none">
                Cartões de crédito
              </h1>
              <p className="text-muted-foreground text-sm mt-2 max-w-md">
                Gerencie seus cartões e acompanhe as faturas mensais.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <BotaoOlhoValores />

              <button
                onClick={() => {
                  if (wallets.length >= limiteCartoes) {
                    // App de iPhone: sem convite de upgrade (lib/app-ios.ts).
                    alert(ehAppIos()
                      ? `Seu plano permite ${limiteCartoes} cartões.`
                      : `Plano atual permite ${limiteCartoes} cartões. Faça upgrade para Premium para ter cartões ilimitados.`);
                    return;
                  }
                  setEdicao(null); setAddOpen(true);
                }}
                className="btn btn-primary px-4 py-2.5 text-sm gap-2 shadow-glow-sm"
              >
                <Plus size={16} /> Adicionar cartão
              </button>
            </div>
          </div>
          {wallets.length >= limiteCartoes && Number.isFinite(limiteCartoes) && (
            <p className="relative mt-3 text-xs text-amber-600 dark:text-amber-400">
              Você atingiu o limite de {limiteCartoes} cartões do plano atual. <a href="/configuracoes#plano" className="underline font-semibold">Upgrade para Premium</a> para cartões ilimitados.
            </p>
          )}
        </div>

        {/* ═══════════════════════════════════════════════════════
            FATURA ATUAL TOTAL — branco no light, preto no dark
        ═══════════════════════════════════════════════════════ */}
        <div
          className="fatura-hero relative overflow-hidden rounded-3xl p-8 sm:p-10 animate-fade-in"
          style={{ animationDelay: '60ms' }}
        >
          {/* Halo verde único, contido no canto superior-esquerdo */}
          <div
            className="absolute -top-24 -left-24 w-72 h-72 rounded-full pointer-events-none opacity-25 dark:opacity-20"
            style={{ background: `radial-gradient(circle, ${BRAND} 0%, transparent 60%)` }}
          />

          <div className="relative text-center space-y-2">
            <div className="inline-flex items-center justify-center gap-1.5 text-muted-foreground text-[11px] uppercase tracking-widest font-semibold">
              <DollarSign size={12} />
              Fatura atual
            </div>
            <p className="text-4xl sm:text-6xl font-bold text-foreground tabular tracking-tight leading-none">
              {ocultar ? '••••••••' : fmt(faturaTotal)}
            </p>
            {wallets.length > 0 && (
              <p className="text-muted-foreground text-xs">
                Soma de {wallets.length} {wallets.length === 1 ? 'cartão' : 'cartões'}
              </p>
            )}
            {/* O total acima é das faturas que ainda vão vencer; o que JÁ
                venceu sem pagamento aparece à parte, sem se misturar a ele. */}
            {mesIndex === 0 && totalAtrasado > 0 && (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5">
                <AlertTriangle size={12} />
                {ocultar ? '••••' : fmt(totalAtrasado)} em {qtdAtrasadas === 1 ? 'fatura atrasada' : `${qtdAtrasadas} faturas atrasadas`}
              </p>
            )}
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════
            SEUS CARTÕES
        ═══════════════════════════════════════════════════════ */}
        <div className="space-y-3 animate-fade-in" style={{ animationDelay: '120ms' }}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
              <CreditCard size={16} className="text-foreground" />
            </div>
            <h2 className="text-base font-bold text-foreground">
              Seus cartões{' '}
              <span className="text-muted-foreground font-normal">({wallets.length})</span>
            </h2>
          </div>

          {loading && wallets.length === 0 ? (
            <div className="card rounded-3xl p-10 flex items-center justify-center">
              <Loader2 size={20} className="animate-spin text-muted-foreground" />
            </div>
          ) : wallets.length === 0 ? (
            <div className="card rounded-3xl p-10 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center mb-4">
                <CreditCard size={22} className="text-muted-foreground" />
              </div>
              <p className="text-sm font-semibold text-foreground">Nenhum cartão cadastrado</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                Adicione seu primeiro cartão para acompanhar a fatura mensal e os gastos por categoria.
              </p>
              <button
                onClick={() => { setEdicao(null); setAddOpen(true); }}
                className="btn btn-primary px-4 py-2 text-sm gap-2 mt-5"
              >
                <Plus size={14} /> Adicionar cartão
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {wallets.map((w, i) => (
                <CardCartao
                  key={w.id}
                  cartao={w}
                  fatura={faturaPorCartao[w.id] || 0}
                  comprometido={comprometidoPorCartao[w.id]?.valor || 0}
                  comprometidoComPagamento={(comprometidoPorCartao[w.id]?.abatido || 0) > 0}
                  ocultar={ocultar}
                  competencia={cicloPorCartao[w.id]?.competencia || ''}
                  ciclo={cicloPorCartao[w.id]}
                  ehMesAtual={mesIndex === 0}
                  atrasadas={atrasadasPor[w.id] || []}
                  servidor={servidorPor[`${w.id}|${cicloPorCartao[w.id]?.competencia}`]
                    ?? (servidorRespondeu ? null : undefined)}
                  pagaAntes={(() => {
                    const comp = cicloPorCartao[w.id]?.competencia;
                    if (mesIndex !== 0 || !comp) return null;
                    const antes = competenciaVizinha(w, comp, -1);
                    return anteriorPaga(servidorPor[`${w.id}|${antes}`], antes);
                  })()}
                  compartilhado={compartilhado}
                  delay={i * 50}
                  onEditar={() => { setEdicao(w); setAddOpen(true); }}
                  onExcluir={() => setConfirmDel(w)}
                  onAbrir={() => setDetalhes(w)}
                  onRestanteChange={onRestanteChange}
                  onRefresh={carregar}
                />
              ))}
            </div>
          )}
        </div>

        {/* ═══════════════════════════════════════════════════════
            FATURAS ANTERIORES — gráfico de barras
        ═══════════════════════════════════════════════════════ */}
        {wallets.length > 0 && (
          <div className="card rounded-3xl p-5 sm:p-6 animate-fade-in" style={{ animationDelay: '180ms' }}>
            <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                  <BarChart3 size={16} className="text-foreground" />
                </div>
                <h2 className="text-base font-bold text-foreground">Faturas</h2>
              </div>

              {/* Navegação de FATURA (por ciclo, não por mês-calendário) */}
              <div className="flex items-center bg-muted/40 rounded-xl p-1">
                <button
                  onClick={() => setMesIndex(i => i - 1)}
                  className="p-1.5 rounded-lg hover:bg-card transition-colors"
                  title="Fatura anterior"
                  aria-label="Fatura anterior"
                >
                  <ChevronLeft size={14} className="text-muted-foreground" />
                </button>
                <div className="px-3 py-1 min-w-[150px] text-center">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Calendar size={12} className="text-muted-foreground" />
                    {refMesLabel}
                  </span>
                  {/* Período do ciclo — deixa claro POR QUE o valor é esse */}
                  {cicloLabel && (
                    <span className="block text-[10px] text-muted-foreground tabular leading-tight mt-0.5">
                      {cicloLabel}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setMesIndex(i => Math.min(12, i + 1))}
                  disabled={mesIndex >= 12}
                  className="p-1.5 rounded-lg hover:bg-card transition-colors disabled:opacity-40"
                  title="Próxima fatura"
                  aria-label="Próxima fatura"
                >
                  <ChevronRight size={14} className="text-muted-foreground" />
                </button>
              </div>
            </div>

            {/* Gráfico de barras em CSS puro — sem Recharts (que disparava
                React #284 neste layout). Robusto e sempre renderiza. */}
            {(() => {
              const maxTotal = Math.max(...dadosHistorico.map(d => d.total), 1);
              return (
                <div className="flex items-end justify-between gap-2 sm:gap-3" style={{ height: 200 }}>
                  {dadosHistorico.map((d, i) => {
                    const h = Math.max((d.total / maxTotal) * 160, d.total > 0 ? 6 : 2);
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center justify-end gap-2 group">
                        <span className={`text-[10px] tabular font-semibold transition-opacity ${d.total > 0 ? 'text-foreground opacity-0 group-hover:opacity-100' : 'opacity-0'}`}>
                          {fmt(d.total)}
                        </span>
                        <div
                          className="w-full rounded-t-lg transition-all duration-500"
                          style={{
                            height: h,
                            background: d.atual ? BRAND : 'hsl(var(--bg-muted))',
                            minHeight: 2,
                          }}
                          title={`${d.mes}: ${fmt(d.total)}`}
                        />
                        <span className={`text-[11px] font-medium ${d.atual ? 'text-foreground' : 'text-muted-foreground'}`}>
                          {d.mes}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════
          MODAIS
      ═══════════════════════════════════════════════════════ */}
      {addOpen && phone && (
        <AdicionarCartaoModal
          phone={phone}
          cartaoExistente={edicao}
          onClose={() => { setAddOpen(false); setEdicao(null); }}
          onSuccess={carregar}
        />
      )}

      {detalhes && phone && (
        <DetalhesCartaoModal
          phone={phone}
          cartao={detalhes}
          // Decisão já tomada aqui: o modal abre direto na fatura certa em vez
          // de abrir na velha e pular depois (o que fazia o valor antigo, um
          // zero e o valor novo aparecerem em sequência).
          offsetInicial={pulaUma[detalhes.id] ? 1 : 0}
          onClose={() => setDetalhes(null)}
          onRefresh={carregar}
          onExcluir={() => { setConfirmDel(detalhes); setDetalhes(null); }}
        />
      )}

      {confirmDel && (
        <ExcluirContaModal
          conta={confirmDel}
          contas={(wRaw as Wallet[]) ?? []}
          onClose={() => setConfirmDel(null)}
          onExcluida={() => {
            if (typeof window !== 'undefined') localStorage.removeItem(`sora-cartao-${confirmDel.id}`);
            carregar();
          }}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// COMPONENTE DO CARTÃO INDIVIDUAL
// ─────────────────────────────────────────────────────────────
interface CardCartaoProps {
  cartao:    Wallet;
  fatura:    number;
  comprometido: number;
  /** Algum pagamento de fatura saiu do `comprometido` (cartão manual). */
  comprometidoComPagamento?: boolean;
  ocultar:   boolean;
  delay:     number;
  competencia: string;   // 'YYYY-MM' do VENCIMENTO da fatura exibida
  /** Ciclo real da fatura exibida (período + vencimento). */
  ciclo?: Ciclo;
  ehMesAtual: boolean;
  /** Faturas VENCIDAS e não pagas deste cartão (só cartão manual). */
  atrasadas?: FaturaAtrasada[];
  /** A fatura exibida como o servidor a calculou. `undefined` = ainda não
   *  chegou; `null` = não veio na lista (o card pergunta por ela). */
  servidor?: SituacaoServidor | null;
  /** A fatura anterior à exibida, quando está paga. */
  pagaAntes?: { competencia: string; pago: number } | null;
  compartilhado?: boolean;
  onEditar:  () => void;
  onExcluir: () => void;
  onAbrir:   () => void;
  onRefresh: () => void;
  /** Reporta o RESTANTE (pós-pagamento) pro pai somar no header "Fatura atual"
   *  — sem isso o header ficava com a soma bruta do mês, sem descontar pagamento. */
  onRestanteChange?: (cartaoId: string, restante: number) => void;
}

function CardCartao({ cartao, fatura, comprometido, comprometidoComPagamento, ocultar, delay, competencia, ciclo, ehMesAtual, atrasadas = [], servidor, pagaAntes, compartilhado, onEditar, onExcluir, onAbrir, onRefresh, onRestanteChange }: CardCartaoProps) {
  // Conexão do banco encerrada? (ver lib/conexao-of.ts — o caso do BTG). Só
  // busca pra cartão que vem do Open Finance; o SWR divide a lista entre os cards.
  const conexoes = useConexoesOF(!!cartao.of_conta_id);
  const conexaoEncerrada = conexoes.encerrada(cartao as never);
  // Em que pé está a conexão — ver `lib/status-conexao-of.ts`. A fatura deste
  // card vem do banco; se a última sincronização falhou, o valor é de antes
  // dela e a tela precisa dizer isso.
  const estadoConexao = conexoes.estado(cartao as never);
  // Cartão de conexão encerrada volta a ser manual (o servidor confere de novo
  // que não há conexão viva; regra em sora-backend/src/services/soltarCarteira.js).
  const [soltando, setSoltando] = useState(false);
  const [erroSoltar, setErroSoltar] = useState('');
  async function usarManualmente(e: React.MouseEvent) {
    e.stopPropagation();
    if (soltando) return;
    if (!window.confirm(
      `Usar "${cartao.nome}" manualmente?\n\n` +
      'As faturas e os lançamentos que já vieram do banco continuam aqui. A partir de agora, a fatura passa a somar o que você importar ou lançar, e o pagamento é registrado por você.\n\n' +
      'Se você reconectar este banco depois, ele vai criar um cartão novo e este seguirá manual.'
    )) return;
    setSoltando(true); setErroSoltar('');
    try { await api.wallets.soltar(cartao.id); onRefresh?.(); }
    catch (err) { setErroSoltar((err as Error)?.message || 'Não consegui mudar o cartão agora. Tente de novo.'); }
    finally { setSoltando(false); }
  }
  // ⚠️ Tudo neste card está NA MOEDA DO CARTÃO (migration 168): fatura, limite,
  // pago e rollover — é o número que o app do banco mostra. Num grupo em real
  // (todo cartão hoje) é a mesma moeda do grupo e nada muda.
  const fmt = useDinheiro({ moeda: cartao.moeda });
  const fmtBase = useDinheiro();
  const moedaBase = useMoedaBase();
  const outraMoeda = cartao.moeda != null && normalizarMoeda(cartao.moeda) !== moedaBase;
  const pagamentoTravado = cartaoForaDaBase(cartao, moedaBase);
  const { phone } = useAuth();
  const [meta, setMeta] = useState<CartaoMeta>({});
  const [pagarOpen, setPagarOpen] = useState(false);
  // Cartão MANUAL rastreia pago/restante/rollover (migration 096).
  const ehManual = !cartao.of_conta_id;
  const [statusBuscado, setStatus] = useState<SituacaoServidor | null>(null);
  // ⚠️ Resposta de OUTRA fatura (troca de mês) não vale pra esta.
  const doPedido = statusBuscado?.competencia === competencia ? statusBuscado : null;
  // ⚠️ CARTÃO DO BANCO TAMBÉM CONSULTA O SERVIDOR (relato de 28/11/2026). Antes
  // só o manual consultava: fatura paga pelo banco seguia "Em aberto", com
  // botão de pagar. Usa o que já veio na lista; só pergunta o que não veio.
  const status = ehManual ? doPedido : (servidor ?? doPedido);
  // Fatura passada pra frente: o saldo dela já está na seguinte. Pagar AQUI
  // cobraria duas vezes — então nem oferece o botão.
  const rolada = ehManual && status?.situacao === 'rolada';
  // Fatura atrasada sendo paga / passada pra próxima, e a confirmação depois.
  const [pagarAtrasada, setPagarAtrasada] = useState<FaturaAtrasada | null>(null);
  const [passarAtrasada, setPassarAtrasada] = useState<FaturaAtrasada | null>(null);
  const [avisoAtraso, setAvisoAtraso] = useState('');
  // Resolvidas AGORA (paga ou passada): saem da tela na hora. A lista do
  // servidor (`/faturas`) leva alguns segundos pra voltar, e o bloco vermelho
  // ficava ao lado do "pagamento registrado" — parecia que não tinha dado certo.
  // ⚠️ Vale SÓ enquanto a lista na tela é a mesma de antes da ação (`de`):
  // quando o servidor responde, a lista nova manda — um pagamento PARCIAL
  // deixa a fatura atrasada (com valor menor), e ela tem de voltar.
  const [resolvidas, setResolvidas] = useState<{ comps: string[]; de: FaturaAtrasada[] | null }>({ comps: [], de: null });
  const marcarResolvida = (comp: string) =>
    setResolvidas((r) => ({ comps: r.de === atrasadas ? [...r.comps, comp] : [comp], de: atrasadas }));
  // Só na fatura atual e só cartão manual (no Open Finance o banco leva o
  // saldo pra frente sozinho, com os juros dele).
  const atrasadasVisiveis = ehMesAtual && !cartao.of_conta_id
    ? atrasadas.filter((a) => !(resolvidas.de === atrasadas && resolvidas.comps.includes(a.competencia)))
    : [];

  useEffect(() => {
    setMeta(loadCartaoMeta(cartao.id));
  }, [cartao.id]);

  // Busca status da fatura (pago/restante/rollover). No cartão do banco, só
  // quando a lista não trouxe esta competência (navegando pra trás).
  const precisaPerguntar = ehManual || servidor === null;
  const pedidoRef = useRef(0);
  const recarregarStatus = useCallback(() => {
    if (!phone || !competencia || !precisaPerguntar) return;
    const pedido = ++pedidoRef.current;
    api.wallets.faturaStatus(phone, cartao.id, competencia)
      .then((r) => { if (pedido === pedidoRef.current) setStatus(r); })
      .catch(() => { if (pedido === pedidoRef.current) setStatus(null); });
  }, [phone, cartao.id, competencia, precisaPerguntar]);
  useEffect(() => { recarregarStatus(); }, [recarregarStatus, fatura]);

  // Fonte da verdade = banco (wallets.dia_fechamento/vencimento, migration 023);
  // localStorage só como fallback. Antes lia só o `meta` em state, que não
  // recarregava após editar (deps [cartao.id] não mudam) → datas "não salvavam".
  const diaFechamento = cartao.dia_fechamento ?? meta.diaFechamento ?? null;
  const diaVencimento = cartao.dia_vencimento ?? meta.diaVencimento ?? null;

  const logo = bancoLogo(cartao.nome);
  const limite = cartao.limite || 0;
  // "Usado" do limite: no Open Finance quem sabe é o BANCO — ele informa o
  // limite comprometido, que inclui parcelas de faturas futuras. Nossa soma de
  // transações não vê essas parcelas (a Celcoin manda cada uma com a data da
  // COMPRA), então calcular aqui dava um número menor que a própria fatura —
  // era o "Usado R$ 1.870,24" embaixo de uma fatura maior.
  // Cartão manual segue no comprometido (fatura + parcelas futuras lançadas).
  const usadoBanco = typeof cartao.of_limite_usado === 'number' ? cartao.of_limite_usado : null;
  // ⚠️ Com pagamento descontado, o comprometido é a resposta mesmo quando dá 0
  // (tudo pago): cair no `|| fatura` mostraria a fatura exibida — e, navegando
  // pra uma fatura antiga, o limite "usado" viraria o valor dela.
  const usado = usadoBanco ?? (comprometidoComPagamento ? comprometido : (comprometido || fatura));
  const disponivel = Math.max(limite - usado, 0);
  const pctUsado = limite > 0 ? Math.min((usado / limite) * 100, 100) : 0;

  // Marcação manual neste aparelho, por FATURA (a mesma chave do modal de
  // detalhes). Pelo mês do calendário, marcar uma pintava a seguinte de paga.
  const [pagaLS, setPagaLS] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setPagaLS(localStorage.getItem(`sora-fatura-${cartao.id}-${competencia}`) === 'paga');
  }, [cartao.id, competencia]);
  const restante = typeof status?.restante === 'number' ? status.restante : fatura;
  const jaPago   = typeof status?.pago === 'number' ? status.pago : 0;
  // No cartão de banco conectado, "paga" é o que o servidor sabe (pagamento
  // registrado depois do fechamento, vindo do extrato). O localStorage fica só
  // como marcação manual — era ele sozinho antes, e por isso cartão de Open
  // Finance ficava eternamente "Em aberto" mesmo depois de pago.
  const paga = status && ehManual
    ? Number(status.restante) <= 0.01
    : (!!status?.quitada || pagaLS);
  const selo = seloDoCartao({
    manual: ehManual, status, marcadaPaga: pagaLS, temAtrasada: atrasadasVisiveis.length > 0,
  });

  // Reporta o restante pro pai (soma do header "Fatura atual"). Só quando é o
  // mês ATUAL — meses passados não entram na fatura "atual" do topo.
  useEffect(() => {
    if (ehMesAtual) onRestanteChange?.(cartao.id, restante);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartao.id, restante, ehMesAtual]);

  // Vencimento da fatura EXIBIDA (`ciclo.venc`), não "o próximo dia N no
  // calendário": as duas se separam depois do fechamento, e o card acabava
  // dizendo "vence 13 de ago" embaixo do valor da fatura de setembro.
  const vencimentoLabel = ciclo?.venc
    ? `${ciclo.venc.slice(8, 10)} de ${MES_ABREV[Number(ciclo.venc.slice(5, 7)) - 1].toLowerCase()}`
    : labelVencimento(diaVencimento);

  return (
    <>
    <div
      role="button"
      tabIndex={0}
      onClick={onAbrir}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAbrir(); } }}
      className="card-hover rounded-2xl p-5 animate-fade-in group relative overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* Halo decorativo (canto direito) */}
      <div
        className="absolute -top-12 -right-12 w-40 h-40 rounded-full opacity-15 pointer-events-none transition-opacity group-hover:opacity-25"
        style={{ background: `radial-gradient(circle, ${logo.bg} 0%, transparent 70%)` }}
      />

      {/* Header: logo + nome + badge */}
      <div className="flex items-start justify-between gap-3 mb-3 relative">
        <div className="flex items-center gap-3 min-w-0">
          {/* Mesmo ícone das contas bancárias — marca conhecida usa CategoriaIcon
              (PNG circular full-bleed). Sem marca → fallback com cor + inicial. */}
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
            <p className="text-sm font-bold text-foreground truncate">{cartao.nome}</p>
            <p className="text-[11px] text-muted-foreground tabular tracking-widest">
              •••• {meta.ultimos4 || '••••'}
            </p>
            {compartilhado && cartao.dono && (
              <div className="flex items-center gap-1.5 mt-1">
                <AvatarMembro
                  name={cartao.dono.name}
                  src={cartao.dono.avatar_url}
                  preset={cartao.dono.avatar_preset}
                  cor={cartao.dono.avatar_cor}
                  size="sm"
                />
                <span className="text-[11px] text-muted-foreground">de <strong className="text-foreground font-semibold">{cartao.dono.name?.split(' ')[0]}</strong></span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-2 flex-shrink-0">
          {/* ⚠️ Fatura VENCIDA manda no selo: "Paga"/"Em aberto" falam da
              fatura exibida (a próxima), e a vencida sumia da leitura. */}
          {selo === 'atrasada' ? (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400">
              <AlertTriangle size={11} />
              {atrasadasVisiveis.length > 1 ? `${atrasadasVisiveis.length} atrasadas` : 'Atrasada'}
            </span>
          ) : rolada ? (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              <ArrowRight size={11} /> Passada pra próxima
            </span>
          ) : selo === 'vazia' ? (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              <Minus size={11} /> Nada a pagar
            </span>
          ) : (
          <span
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 ${
              selo === 'paga'
                ? 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
            }`}
          >
            {selo === 'paga'
              ? <Check size={11} />
              : <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#d97706' }} />}
            {selo === 'paga' ? 'Paga' : 'Em aberto'}
          </span>
          )}

          {/* Ações. ⚠️ SEMPRE VISÍVEIS NO CELULAR: não existe hover no toque, e
              o usuário tinha de adivinhar que precisava segurar o dedo no card.
              No desktop seguem aparecendo no hover — e ficam EMBAIXO do selo,
              não por cima (antes cobriam o "Em aberto"). `lg:absolute` tira do
              fluxo no desktop, então lá o card fica com a altura de sempre.
              z-10 pra ficar acima do clique do card. */}
          <div onKeyDown={(e) => e.stopPropagation()}
               className="flex items-center gap-1.5 z-10 transition-opacity
                          lg:absolute lg:top-9 lg:right-0 lg:gap-1
                          lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onEditar(); }}
              aria-label={`Editar ${cartao.nome}`}
              title="Editar"
              className="w-11 h-11 lg:w-8 lg:h-8 flex items-center justify-center rounded-xl lg:rounded-lg bg-card/80 backdrop-blur-sm border border-border hover:bg-muted active:scale-95 transition-all shadow-sm"
            >
              <Pencil size={15} className="text-muted-foreground" />
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onExcluir(); }}
              aria-label={`Excluir ${cartao.nome}`}
              title="Excluir"
              className="w-11 h-11 lg:w-8 lg:h-8 flex items-center justify-center rounded-xl lg:rounded-lg bg-card/80 backdrop-blur-sm border border-border hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-95 transition-all shadow-sm group/excluir"
            >
              <Trash2 size={15} className="text-muted-foreground group-hover/excluir:text-red-500" />
            </button>
          </div>
        </div>
      </div>

      {/* Fatura atual — mostra o VALOR QUE FALTA (já diminui com pagamentos). */}
      <div className="relative">
        <p className="text-xs text-muted-foreground">
          {ehMesAtual ? 'Fatura atual' : `Fatura de ${labelCompetencia(competencia)}`}
        </p>
        <p className="text-2xl font-bold text-foreground tabular tracking-tight mt-0.5">
          {ocultar ? '••••••' : fmt(restante)}
        </p>
        {/* Cartão em outra moeda: o equivalente na do grupo, como nas contas. */}
        {outraMoeda && !ocultar && valorDoCartaoNaBase(restante, cartao, moedaBase) !== null && (
          <p className="text-[11px] text-muted-foreground tabular mt-0.5">
            ≈ {fmtBase(valorDoCartaoNaBase(restante, cartao, moedaBase) as number)}
          </p>
        )}

        {/* ⚠️ Valor PARADO não pode parecer valor de hoje.
            ⚠️ O SUJEITO É O CARTÃO, NUNCA "O BANCO" — e essa palavra foi a
            causa de um relato (set/2026): o título dizia "Conexão com o banco
            encerrada" enquanto a aba Open Finance, na mesma tela, mostrava
            "Conectado · há 3 min". O cliente apontou que as duas mensagens se
            contradiziam, e ele estava certo. As duas eram verdade: o BANCO
            está conectado, mas ESTE cartão ficou preso ao consentimento
            antigo, porque a conexão nova não o trouxe.
            ⚠️ E não manda mais só "reconecte": ele tinha reconectado DUAS
            vezes, e reconectar não traz o cartão quando o banco não o libera.
            Repetir a mesma instrução é jogar o cliente num laço. */}
        {conexaoEncerrada && (
          <div className="mt-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2">
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Este cartão parou de atualizar</p>
            <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
              A fatura mostrada é a última que o banco enviou. Para voltar a atualizar sozinho,{' '}
              <a href="/open-finance" onClick={(e) => e.stopPropagation()} className="font-semibold underline">
                reconecte o banco
              </a>{' '}
              autorizando o cartão de crédito junto. Se já reconectou e ele continua assim,{' '}
              <a href="/ajuda?aba=suporte" onClick={(e) => e.stopPropagation()} className="font-semibold underline">
                fale com a gente
              </a>.
            </p>
            {/* A outra saída: quem encerrou a conexão de propósito e vai
                importar a fatura ou lançar à mão. Sem ela o cartão ficava
                congelado pra sempre (66 cartões assim em dez/2026). */}
            <button type="button" onClick={usarManualmente} onKeyDown={(e) => e.stopPropagation()} disabled={soltando}
              className="mt-1 -mb-1 min-h-11 inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200 underline underline-offset-2 disabled:opacity-60">
              {soltando && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
              Usar este cartão manualmente
            </button>
            {erroSoltar && <p role="alert" className="text-xs text-red-700 dark:text-red-400 leading-relaxed">{erroSoltar}</p>}
          </div>
        )}

        {/* ⚠️ A AUTORIZAÇÃO VENCEU — aqui reconectar resolve de verdade. */}
        {estadoConexao === 'expirada' && (
          <div className="mt-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2">
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">A autorização deste banco expirou</p>
            <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
              A fatura abaixo parou no dia em que a autorização venceu.{' '}
              <a href="/open-finance" onClick={(e) => e.stopPropagation()} className="font-semibold underline">
                Reconecte o banco
              </a>{' '}
              para voltar a atualizar.
            </p>
          </div>
        )}

        {/* ⚠️ A ÚLTIMA SINCRONIZAÇÃO FALHOU. O card mostrava o valor antigo sem
            nenhum aviso — mesmo defeito que levou o cliente do Santander a
            achar que a Sora tinha parado de funcionar (30/09/2026).
            ⚠️ Sem CTA de reconectar: falha de sincronização não se resolve
            assim, e reconectar cria consentimento novo que nos é cobrado. */}
        {estadoConexao === 'falhando' && (
          <div className="mt-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2">
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">A última atualização com o banco falhou</p>
            <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
              A fatura abaixo pode estar defasada. A Sora tenta de novo sozinha — não precisa reconectar.
            </p>
          </div>
        )}

        {/* Período do ciclo — explica de onde vem o valor (compras de X a Y),
            que é o ponto todo da migração pro ciclo real de fechamento. */}
        {ciclo?.porCiclo && (
          <p className="text-[11px] text-muted-foreground tabular mt-0.5">
            Compras de {ciclo.label}
          </p>
        )}

        {/* Nota discreta do que já foi pago nessa fatura. */}
        {jaPago > 0 && (
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {ocultar ? '•••' : fmt(jaPago)} já pago nesta fatura
          </p>
        )}

        {/* ⚠️ QUEM ACABOU DE PAGAR vê aqui a PRÓXIMA fatura "Em aberto". Sem
            esta linha parece que o pagamento não foi reconhecido. */}
        {pagaAntes && (
          <p className="mt-1.5 text-[11px] font-semibold text-green-700 dark:text-green-400 flex items-start gap-1.5 leading-snug">
            <Check size={12} className="flex-shrink-0 mt-px" />
            <span>
              Fatura de {nomeDoMesFatura(pagaAntes.competencia)} paga
              {ocultar ? '' : ` · ${fmt(pagaAntes.pago)}`}
            </span>
          </p>
        )}

        {/* ⚠️ AQUI HAVIA UM AVISO DE "valor parcial" — REMOVIDO em ago/2026.
            Ele existia porque a fatura em aberto do Open Finance era estimada
            pela soma das compras do ciclo, e essa soma não enxergava as parcelas
            (a Celcoin manda toda parcela com a data da COMPRA). O aviso dizia
            que a diferença pro limite usado eram parcelas ainda não lançadas.

            Deixou de ser verdade: com o `unbilled_amount` (breaking change da
            Celcoin de 24/08/2026) a fatura passou a sair da REGRA DE OURO,
            `used_amount − unbilled_amount`, e bate no centavo com o app do
            banco. Não há mais "parcial" a explicar — e manter o aviso ao lado
            de um número correto só faz o usuário duvidar dele. */}

        {/* ⚠️ FATURA VENCIDA E NÃO PAGA (nov/2026). A tela mostra a próxima a
            vencer; sem este bloco a vencida sumia como se estivesse paga.
            Ela fica aqui até ser paga — passar pra próxima é escolha da pessoa,
            nunca automático. (Substitui o antigo "Sobrou X. Rolar?", que dizia
            "sobrou" até pra quem não tinha pago nada.) */}
        {atrasadasVisiveis.length > 0 && (
          <div role="group" aria-label="Faturas atrasadas" onClick={(e) => e.stopPropagation()}
               onKeyDown={(e) => e.stopPropagation()}
               className="relative z-10 mt-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 divide-y divide-red-200/70 dark:divide-red-900/50">
            {atrasadasVisiveis.map((a) => (
              <div key={a.competencia} className="p-3">
                <p className="text-[11px] font-semibold text-red-700 dark:text-red-300 inline-flex items-center gap-1.5">
                  <AlertTriangle size={12} /> Fatura de {nomeDoMesFatura(a.competencia)} atrasada
                </p>
                <p className="text-lg font-bold tabular text-red-800 dark:text-red-200 leading-tight mt-0.5">
                  {ocultar ? '••••••' : fmt(a.restante)}
                </p>
                <p className="text-[11px] text-red-700/80 dark:text-red-300/80">
                  Venceu em {ddmmFatura(a.venc)}{a.diasAtraso ? ` · ${textoDiasAtraso(a.diasAtraso)}` : ''}
                  {a.pago && a.pago > 0 ? ` · ${ocultar ? '•••' : fmt(a.pago)} já pago` : ''}
                </p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {!pagamentoTravado && (
                    <button type="button" onClick={() => setPagarAtrasada(a)}
                            className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-[36px] px-3 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 active:scale-[0.98] transition-all">
                      <CreditCard size={13} /> Pagar fatura
                    </button>
                  )}
                  <button type="button" onClick={() => setPassarAtrasada(a)}
                          className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-[36px] px-3 rounded-lg border border-red-300 dark:border-red-800 bg-white/70 dark:bg-transparent text-red-700 dark:text-red-300 text-xs font-bold hover:bg-white dark:hover:bg-red-950/50 active:scale-[0.98] transition-all">
                    <ArrowRight size={13} /> Passar pra próxima
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {avisoAtraso && (
          <p role="status" className="relative mt-2 text-[11px] font-semibold text-green-700 dark:text-green-400 inline-flex items-center gap-1.5">
            <Check size={12} /> {avisoAtraso}
          </p>
        )}

        {rolada && (
          <p className="relative mt-2 text-[11px] text-muted-foreground leading-snug inline-flex items-center gap-1.5">
            <ArrowRight size={11} /> O saldo desta fatura foi passado pra fatura seguinte.
          </p>
        )}

        {restante > 0 && !paga && !rolada && (pagamentoTravado ? (
          // ⚠️ Cartão em outra moeda que a do grupo: o backend recusa o
          // pagamento pela Sora (debitaria uma conta misturando moedas). A tela
          // EXPLICA em vez de mostrar botão desabilitado, que leria como defeito.
          <p className="relative mt-2 text-[11px] text-muted-foreground leading-snug">
            {cartao.of_conta_id
              ? 'O pagamento deste cartão chega pelo próprio banco.'
              : `Pagar pela Sora ainda não está disponível pra cartão em ${MOEDAS[normalizarMoeda(cartao.moeda)].nome.toLowerCase()}.`}
          </p>
        ) : (
          <button onClick={(e) => { e.stopPropagation(); setPagarOpen(true); }}
            className="relative z-10 mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[11px] font-bold hover:bg-primary hover:text-white transition-colors">
            <CreditCard size={11} />
            {/* Com uma atrasada no card, há dois "Pagar fatura" — diz qual é qual. */}
            {atrasadasVisiveis.length > 0 ? `Pagar fatura de ${nomeDoMesFatura(competencia)}` : 'Pagar fatura'}
          </button>
        ))}

        {/* Alerta de fechamento não configurado */}
        {!diaFechamento ? (
          <>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5 leading-snug">
              Configure a data de fechamento do cartão para poder ver faturas mais recentes
            </p>
            <button
              onClick={(e) => { e.stopPropagation(); onEditar(); }}
              className="relative z-10 mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline"
            >
              <Calendar size={11} /> Definir fechamento
            </button>
          </>
        ) : (
          vencimentoLabel && (
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Vence <span className="font-semibold text-foreground">{vencimentoLabel}</span>
            </p>
          )
        )}
      </div>

      {/* Barra de limite */}
      {limite > 0 && (
        <div className="mt-4 pt-4 border-t border-border/60 relative">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
              <CreditCard size={11} />
              Limite total
            </span>
            <span className="text-[11px] font-semibold text-foreground tabular">
              {ocultar ? '•••' : fmt(limite)}
            </span>
          </div>

          <div className="h-2 rounded-full bg-muted overflow-hidden flex">
            <div
              className="h-full transition-all duration-500"
              style={{
                width: `${pctUsado}%`,
                background: 'linear-gradient(90deg, #3b82f6 0%, #6366f1 100%)',
              }}
            />
            <div
              className="h-full transition-all duration-500"
              style={{
                width: `${100 - pctUsado}%`,
                background: BRAND,
              }}
            />
          </div>

          <div className="flex items-center justify-between mt-1.5 text-[10px]">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <span className="text-muted-foreground">Usado</span>
              <span className="font-semibold text-foreground tabular ml-0.5">
                {ocultar ? '•••' : fmt(usado)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: BRAND }} />
              <span className="text-muted-foreground">Disponível</span>
              <span className="font-semibold text-foreground tabular ml-0.5">
                {ocultar ? '•••' : fmt(disponivel)}
              </span>
            </div>
          </div>
        </div>
      )}

    </div>
    {pagarAtrasada && (
      <PagarFaturaModal
        cartaoId={cartao.id}
        cartaoNome={cartao.nome}
        valorFatura={pagarAtrasada.restante}
        competencia={pagarAtrasada.competencia}
        onClose={() => setPagarAtrasada(null)}
        onPago={() => {
          setAvisoAtraso(`Pagamento da fatura de ${nomeDoMesFatura(pagarAtrasada.competencia)} registrado.`);
          // Some na hora; se o pagamento foi PARCIAL, volta (menor) quando o
          // servidor responder — ver `resolvidas`.
          marcarResolvida(pagarAtrasada.competencia);
          recarregarStatus();
          onRefresh();
          mutateGlobal(() => true);
        }}
      />
    )}
    {passarAtrasada && (
      <PassarFaturaModal
        cartaoId={cartao.id}
        cartaoNome={cartao.nome}
        atrasada={passarAtrasada}
        onClose={() => setPassarAtrasada(null)}
        onPassada={(msg) => {
          setAvisoAtraso(msg);
          marcarResolvida(passarAtrasada.competencia);
          recarregarStatus();
          onRefresh();
          mutateGlobal(() => true);
        }}
      />
    )}
    {pagarOpen && (
      <PagarFaturaModal
        cartaoId={cartao.id}
        cartaoNome={cartao.nome}
        valorFatura={fatura}
        competencia={competencia}
        onClose={() => setPagarOpen(false)}
        onPago={() => {
          // Manual: recarrega o restante real (pagamento pode ter sido parcial).
          // OF/legado: mantém a flag localStorage.
          if (ehManual) { recarregarStatus(); }
          else { try { localStorage.setItem(`sora-fatura-${cartao.id}-${competencia}`, 'paga'); } catch {} setPagaLS(true); }
          onRefresh();
          // Revalida TUDO (SWR global): saldo das contas, transações e dashboard
          // são caches separados — sem isso o débito e a transação não aparecem.
          mutateGlobal(() => true);
        }}
      />
    )}
    </>
  );
}
