'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Repeat, Plus, Trash2, Loader2, Check, X, Calendar,
  ArrowDownRight, ArrowUpRight, Sparkles, CircleDashed, Pencil, Circle,
  Bell, ChevronDown, Link2, EyeOff, TrendingUp, Wallet as WalletIcon, Clock, SkipForward,
} from 'lucide-react';
import { api, type ModoLancamentoFixo, type SugestaoCategoriaFixa } from '@/lib/api';
import useSWR, { mutate as mutateGlobal, useSWRConfig } from 'swr';
import { chave } from '@/lib/chaves-swr';
import FormRecorrencia from '@/components/previstos/FormRecorrencia';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import { nomeCategoria, temaDeContaFixa } from '@/lib/categorias';
import { calcularSaldoProjetado, diaHojeSP } from '@/lib/saldo-projetado';
import { contasDoPessoal } from '@/lib/conta-empresa';
import { ocorrenciasNoMes, variasNoMes, descreveQuando, foraDoMes } from '@/lib/frequencia-recorrencia';
import { estadoDasVezes, resumoDasVezes, type ResumoVezes, type Vez, type TxDaVez, type AjusteDaVez } from '@/lib/vezes-do-mes';
import { useTemaCategoria } from '@/contexts/CategoriasUserContext';

const BRAND = 'hsl(var(--primary))';

/** 'outubro' a partir de 'YYYY-MM'.
 *
 *  ⚠️ `new Date('2026-10')` seria lido como UTC e, à noite no Brasil, cairia
 *  no mês ANTERIOR — o título diria "setembro" numa tela de outubro. Por isso
 *  o dia 15 fica cravado: longe das duas bordas, nenhum fuso desloca o mês. */
const nomeDoMes = (ym: string) =>
  new Date(`${ym}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' });

type Tipo = 'Gasto' | 'Recebimento';

type Recorrencia = {
  id:             string;
  tipo:           Tipo;
  valor:          number;
  dia_vencimento: number;
  descricao:      string;
  carteira:       string | null;
  categoria:      string | null;
  valor_variavel?: boolean;
  // Migration 112 — o que a Sora faz no vencimento, por conta fixa.
  modo_lancamento?: ModoLancamento;
  lembrete?:        boolean;
  // Migration 157. Ausentes = mensal e pra sempre, o comportamento de sempre.
  frequencia?:      'semanal' | 'mensal' | 'anual' | 'dias' | null;
  intervalo_dias?: number | null;
  dia_semana?:      number | null;
  mes_vencimento?:  number | null;
  repeticoes?:      number | null;
  data_inicio?:     string | null;
  data_fim?:        string | null;
  lembrete_dias?:   number | null;
};

/** Fatura em aberto de um cartão, como o card de previstos precisa dela.
 *  Vem de `GET /api/wallets/faturas` — mesma fonte da aba Cartão de crédito. */
type FaturaPrevista = {
  cartao_id:      string;
  nome:           string;
  /** Fatura − pago. É o que ainda vai sair. */
  restante:       number;
  /** Compras divididas: quem ainda deve, e a escolha do cartão (migration 233). */
  a_receber?:     AReceber[];
  previstos_minha_parte?: boolean;
  /** Vencimento em ISO (YYYY-MM-DD) — o dia sai daqui. */
  venc?:          string;
  of?:            boolean;
  /** Migration 123. Ausente = conta (o padrão). */
  nos_previstos?: boolean;
};

/** `lancar` cria a transação paga · `prever` cria [Previsto] pra reconciliar
 *  com a cobrança do banco · `nao_lancar` não cria nada (só lembra). */
type ModoLancamento = ModoLancamentoFixo;

// ⚠️ OS RÓTULOS VÊM DE `FormRecorrencia`, NÃO SÃO COPIADOS AQUI.
// Esta seção e a aba Previstos oferecem a MESMA escolha; com duas listas, um
// ajuste numa delas faria a mesma opção ter nomes diferentes conforme a tela
// de onde foi aberta — e ninguém reporta isso, só sente.
import { MODOS, modosOferecidos, AJUDA_CONTA_CONECTADA } from '@/components/previstos/FormRecorrencia';
import { useConferirCobranca } from '@/components/previstos/ConferirCobranca';
import { podeDarBaixa } from '@/lib/baixa-previsto';
import {
  mesAtualSP, posicaoDoMes, venceuNoMes, estadoDasOcorrencias, valorNoMes,
  type EstadoOcorrencia, type Quitacao, type Ajuste,
} from '@/lib/previstos-mes';
import { useFmt } from '@/lib/valores-ocultos';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { faturaNaBase, saldoNaBase } from '@/lib/moeda';
import { usaMinhaParte, valorNoPrevisto, type AReceber } from '@/lib/parte-na-fatura';
import { previstosRestantesDoMes, pendentesDoCaixa, nomesDeCartao, itensDoSaldoProjetado } from '@/lib/ainda-vem-mes';

// `saldo` sempre vem (a rota faz `select('*')`) — o tipo é que não declarava,
// e sem ele o saldo projetado somaria `undefined` e daria sempre zero.
type Wallet = { id: string; nome: string; tipo?: string; saldo?: number };

type Sugestao = {
  descricao: string; valor: number; dia: number;
  tipo: Tipo; categoria: string; ocorrencias: number; meses: number;
};

interface Props {
  phone?:  string;
  wallets: Wallet[];
  /** Mês exibido ('YYYY-MM'), vindo do filtro da página.
   *
   *  ⚠️ ERA O BUG: este card usava SEMPRE o mês de hoje, em seis pontos — e a
   *  pessoa navegava para novembro com a tela inteira escrita "Novembro"
   *  enquanto o card seguia mostrando outubro. Opcional pra não quebrar quem
   *  monta o componente sem o filtro; sem ele, cai no mês corrente. */
  mesRef?: string;
}

export default function GastosFixosSection({ phone, wallets, mesRef: mesRefProp }: Props) {
  // O mês que este card inteiro enxerga. Daqui pra baixo NÃO existe mais
  // `mesRefSP()` — todo ponto que precisa de competência usa este valor.
  const mesRef = (mesRefProp || '').slice(0, 7) || mesAtualSP();
  const posMes = posicaoDoMes(mesRef);
  const temaCategoria = useTemaCategoria();
  const fmtCru = useDinheiro();
  const moedaBase = useMoedaBase();
  const fmt = useFmt(fmtCru);
  // Em ref, não na lista de dependências do `carregar`: ele dispara um efeito
  // de carregamento, e uma identidade instável aqui viraria laço de requisições.
  const { mutate: mutateSWR } = useSWRConfig();
  const mutateRef = useRef(mutateSWR);
  mutateRef.current = mutateSWR;
  const [itens, setItens]         = useState<Recorrencia[]>([]);
  const [carregando, setCarreg]   = useState(true);
  const [confirmando, setConfirm] = useState<string | null>(null); // id em confirmação de cancelamento
  const [removendo, setRemovendo] = useState<string | null>(null);
  // 'novo' = form de criação aberto; um item = editando ESSE item; null = fechado.
  const [formTarget, setFormTarget] = useState<'novo' | Recorrencia | null>(null);
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [dividas, setDividas]     = useState<any[]>([]);
  const [tirando, setTirando]     = useState<string | null>(null); // dívida saindo da previsão
  // Faturas de cartão: as que CONTAM e as que o usuário tirou (pra poder voltar).
  const [faturas, setFaturas]     = useState<FaturaPrevista[]>([]);
  const [mexendoCartao, setMexendoCartao] = useState<string | null>(null);

  // ── SEÇÃO RECOLHIDA POR PADRÃO, TODA VISITA ─────────────────────────────
  //
  // A seção acumulou fixos, variáveis, cartões, dívidas e sugestões, e virou
  // a maior parte da aba Transações — que é a aba das TRANSAÇÕES. Recolhida,
  // ela mostra o resumo e sai da frente; o detalhe completo tem aba própria.
  //
  // ⚠️ A ESCOLHA NÃO É MAIS LEMBRADA, e isso é o conserto. A versão anterior
  // gravava em `localStorage`, então UM toque pra espiar a lista deixava o
  // card aberto PARA SEMPRE — e o "minimizado por padrão" valia só pra quem
  // nunca tinha aberto. Na prática o card voltou a tomar a aba de quem já
  // usava o app, que é exatamente o que a mudança existia pra evitar.
  //
  // Sem storage também some o motivo de existir o `useLayoutEffect`: servidor
  // e cliente desenham o mesmo estado, então não há hydration mismatch — e o
  // HTML do servidor deixa de carregar a lista inteira que ninguém vai ver.
  const [recolhida, setRecolhida] = useState(true);
  const alternarRecolhida = useCallback(() => setRecolhida((v) => !v), []);
  const [aceitando, setAceitando] = useState<string | null>(null); // descricao em processamento
  // Sugestões de CATEGORIA pras contas fixas que ficaram em "Outros",
  // indexadas por id da recorrência (a linha consulta pelo próprio id).
  const [sugCats, setSugCats] = useState<Record<string, SugestaoCategoriaFixa>>({});

  // ── OCORRÊNCIAS JÁ PAGAS NESTE MÊS ──────────────────────────────────────
  //
  // ⚠️ SEM ISTO A CONTA PAGA CONTINUAVA "EM ABERTO" AQUI. Relato do cliente:
  // ele marcou "Paguei" no plano de saúde pelo Extrato, e este card seguiu
  // somando os R$ 1.700 no total do mês. A única saída visível era EXCLUIR —
  // que apaga a recorrência de TODOS os meses, e foi exatamente o que ele
  // estranhou ("se apago ele de lá, apaga todas as previsões de todos os
  // mêses").
  //
  // A causa é de MODELO: a quitação é por OCORRÊNCIA (recorrência +
  // competência, migration 165) e este card só conhecia a REGRA. Ele somava
  // `valor × ocorrenciasNoMes` sem nunca perguntar o que já foi pago.
  //
  // ⚠️ LEITURA TOLERANTE: falhar aqui devolve o comportamento anterior (nada
  // marcado como pago) em vez de derrubar o card. Mesmo padrão das outras
  // fontes desta seção.
  // ⚠️ UM MAPA, NÃO DOIS CONJUNTOS. "Pago" e "a previsão já virou lançamento"
  // eram a mesma coisa aqui, e era exatamente o bug do relato: em modo
  // `prever`/`nao_lancar` a transação nasce PENDENTE de propósito, e o card
  // a exibia com "✓ pago" numa conta que nem tinha vencido. A regra (com qual
  // valor ela entra, o que vence o quê) mora em `lib/previstos-mes`, testada.
  const [estadosBase, setEstados] = useState<Map<string, EstadoOcorrencia>>(new Map());
  // As quitações e ajustes CRUS do mês: as contas de várias vezes precisam
  // deles pra saber QUAL vez foi paga (lib/vezes-do-mes.ts).
  const [ocorrCru, setOcorrCru] = useState<{ quitacoes: (Quitacao & TxDaVez)[]; ajustes: (Ajuste & AjusteDaVez)[] } | null>(null);
  const [versaoOcorr, setVersaoOcorr] = useState(0);
  const mesDoEstado = useRef(mesRef);
  useEffect(() => {
    if (!phone) return;
    let vivo = true;
    // Zera ao trocar de mês: sem isto o mês novo herdaria por um instante os
    // selos do anterior — que é a cara do bug que esta mudança corrige.
    if (mesDoEstado.current !== mesRef) { setEstados(new Map()); setOcorrCru(null); mesDoEstado.current = mesRef; }
    api.previstos.ocorrencias(phone, mesRef, mesRef)
      .then((r: any) => {
        if (!vivo) return;
        setEstados(estadoDasOcorrencias(mesRef, r?.quitacoes, r?.ajustes));
        setOcorrCru({ quitacoes: r?.quitacoes || [], ajustes: r?.ajustes || [] });
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, [phone, mesRef, versaoOcorr]);

  // ── CONTAS QUE CAEM VÁRIAS VEZES NO MÊS (semanal, "a cada X dias") ──
  // Pedido do dono (dez/2026): barbeiro quinzenal de R$ 40 = R$ 80 no mês, e
  // pagar a 1ª vez deixa "R$ 40 de 80 pagos" — não o mês inteiro pago.
  const vezesPorId = useMemo(() => {
    const m = new Map<string, { vezes: Vez[]; resumo: ResumoVezes }>();
    if (!ocorrCru) return m;
    for (const i of itens) {
      if (!variasNoMes(i)) continue;
      const vezes = estadoDasVezes(i as never, mesRef, {
        transacoes: ocorrCru.quitacoes.filter((q) => q.recorrenciaId === i.id && q.competencia === mesRef),
        ajustes: ocorrCru.ajustes.filter((a) => a.recorrenciaId === i.id),
      });
      if (vezes.length) m.set(i.id, { vezes, resumo: resumoDasVezes(vezes, i.valor) });
    }
    return m;
  }, [ocorrCru, itens, mesRef]);
  // O estado POR MÊS das contas de várias vezes sai das vezes: em aberto
  // enquanto falta alguma (com o que falta como valor), paga quando todas
  // foram, pulada quando nenhuma conta mais.
  const estados = useMemo(() => {
    if (!vezesPorId.size) return estadosBase;
    const m = new Map(estadosBase);
    for (const [id, { resumo }] of vezesPorId) {
      if (resumo.nContam === 0) m.set(id, { situacao: 'pulada', valor: null, transacaoId: null });
      else if (resumo.aberto <= 0.009) m.set(id, { situacao: 'paga', valor: resumo.pago, transacaoId: null });
      else m.set(id, { situacao: 'aberta', valor: resumo.aberto, transacaoId: null });
    }
    return m;
  }, [estadosBase, vezesPorId]);

  const pagas   = useMemo(() => new Set(
    [...estados].filter(([, e]) => e.situacao === 'paga').map(([id]) => id)), [estados]);
  const lancadas = useMemo(() => new Set(
    [...estados].filter(([, e]) => e.situacao === 'lancada').map(([id]) => id)), [estados]);
  const puladas = useMemo(() => new Set(
    [...estados].filter(([, e]) => e.situacao === 'pulada').map(([id]) => id)), [estados]);

  /** Otimista: marca a conta como paga sem esperar o servidor. */
  const marcarPaga = useCallback((id: string, valor?: number | null) => {
    setEstados((m) => new Map(m).set(id, {
      situacao: 'paga', valor: valor ?? m.get(id)?.valor ?? null,
      transacaoId: m.get(id)?.transacaoId ?? null,
    }));
  }, []);

  // ── SAIR SÓ DESTE MÊS ───────────────────────────────────────────────
  //
  // ⚠️ A queixa: "se apago ele de lá, apaga todas as previsões de todos os
  // mêses". Era verdade — o único botão apagava a RECORRÊNCIA. Agora a
  // confirmação oferece as duas coisas, e "só este mês" reusa o MESMO
  // `status: pulado` que o Extrato já grava (nenhuma regra nova).
  // ⚠️ A ABA PREVISTOS LÊ OUTRAS CHAVES (contas fixas com `resolvida_no_mes`,
  // ocorrências do Extrato). Sem avisá-las, quem marcava aqui e ia direto pra
  // lá via a conta como "ainda sai" (relato do dono, nov/2026).
  // `resolvida`: só no MÊS CORRENTE — é o único mês que `resolvida_no_mes`
  // descreve — a lista guardada já muda na hora (sem a piscada do valor velho).
  const avisarPrevistos = useCallback((id: string, resolvida?: boolean) => {
    if (!phone) return;
    if (resolvida !== undefined && mesRef === mesAtualSP()) {
      mutateRef.current(chave.recorrencias(phone),
        (atual: any) => (Array.isArray(atual)
          ? atual.map((r: any) => (r.id === id ? { ...r, resolvida_no_mes: resolvida } : r))
          : atual),
        { revalidate: false });
    }
    const pref = [`d:tx:${phone}:`, `d:wallets:${phone}`, `d:resumo:${phone}:`, `d:ocorrencias:${phone}:`, `d:rec:${phone}`];
    mutateRef.current((k: unknown) => typeof k === 'string' && pref.some((p) => k.startsWith(p)));
  }, [phone, mesRef]);

  const pularMes = useCallback(async (id: string) => {
    setRemovendo(id);
    try {
      await api.previstos.ajuste({ recorrencia_id: id, competencia: mesRef, status: 'pulado' });
      // Otimista: a linha sai do total na hora. O carregamento seguinte
      // confirma pelo servidor.
      setEstados((m) => new Map(m).set(id, { situacao: 'pulada', valor: null, transacaoId: null }));
      setConfirm(null);
      avisarPrevistos(id, true);
      // Pular apaga a previsão pendente e, na conta de várias vezes, leva só
      // as vezes sem pagamento: relê o mês.
      setVersaoOcorr((v) => v + 1);
    } catch { /* silencioso: a linha continua como estava */ }
    finally { setRemovendo(null); }
  // ⚠️ `mesRef` NAS DEPS: sem ele a função guardava o mês do 1º carregamento
  // e "pular" em outro mês da aba Transações pulava o mês ERRADO.
  }, [mesRef, avisarPrevistos]);

  // ── DESFAZER O "SÓ ESTE MÊS" ────────────────────────────────────────
  // O pulo não tinha volta por tela nenhuma (a rota DELETE existia, nenhum
  // botão a chamava) — quem pulou sem querer via a conta sumir da previsão.
  const despularMes = useCallback(async (id: string) => {
    setRemovendo(id);
    try {
      await api.previstos.removerAjuste({ recorrencia_id: id, competencia: mesRef });
      setEstados((m) => { const n = new Map(m); n.delete(id); return n; });
      avisarPrevistos(id, false);
      setVersaoOcorr((v) => v + 1);
    } catch { /* silencioso: a linha continua pulada */ }
    finally { setRemovendo(null); }
  }, [mesRef, avisarPrevistos]);

  // ── "JÁ RECEBI" / "JÁ PAGUEI" ANTES DO DIA ──────────────────────────
  //
  // Pedido de cliente (set/2026): o vale cai todo dia 20, mas este mês caiu
  // dia 18 — e não havia onde dizer isso no painel. O Extrato Futuro já tinha
  // o "Paguei", só que escondido atrás de outra aba e com texto de pagamento.
  //
  // ⚠️ É A MESMA ROTA do Extrato (`/previstos/quitar`, services/quitacao.js):
  // cria a transação AMARRADA à ocorrência do mês e credita/debita a conta
  // manual. É esse vínculo que faz o cron NÃO lançar de novo no dia 20 — sem
  // ele o saldo receberia o vale duas vezes (jobs/index.js, "resolvidasNoMes").
  //
  // ⚠️ Pede CONFIRMAÇÃO (mostra valor, data e conta): um toque acidental
  // mexeria no saldo. Desfazer continua existindo pelo Extrato ("Ainda não
  // recebi"), que devolve o valor.
  const [antecipando, setAntecipando] = useState<string | null>(null);
  const [ocupadoAntecipar, setOcupadoAntecipar] = useState<string | null>(null);
  const [erroAntecipar, setErroAntecipar] = useState<{ id: string; msg: string } | null>(null);
  // Conta cuja baixa precisa AMARRAR um lançamento existente: o seletor abre
  // aqui e o vínculo sai por `vincularOcorrencia` logo abaixo.

  // `conta`: undefined = a da conta fixa (comportamento antigo); string = a
  // conta escolhida na confirmação; null = "não descontar de nenhuma conta".
  // Devolve `false` quando a pessoa fechou o "Foi este?" sem responder.
  const { quitar: quitarConferindo, dialogo: dialogoConferir } = useConferirCobranca();
  const anteciparOcorrencia = useCallback(async (item: Recorrencia, transacaoId?: string, conta?: string | null): Promise<boolean> => {
    setOcupadoAntecipar(item.id);
    setErroAntecipar(null);
    // Várias vezes no mês: quita a vez mais antiga em aberto, com o valor dela.
    const varias = vezesPorId.get(item.id);
    const vez = varias?.resumo.proxima ? varias.vezes.find((v) => v.data === varias.resumo.proxima) : undefined;
    const valorDaVez = vez?.valor != null ? vez.valor : Number(item.valor) || 0;
    try {
      const feito = await quitarConferindo({
        recorrencia_id: item.id,
        competencia: mesRef,
        ...(vez ? { ocorrencia: vez.data } : {}),
        // ⚠️ Com `transacao_id` o backend AMARRA a cobrança existente e ignora
        // data/valor/carteira — é o caminho de quem recebe o lançamento pelo
        // banco. Sem ele, cria a transação como sempre fez.
        ...(transacaoId
          ? { transacao_id: transacaoId }
          : {
            data: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
            valor: (vez ? valorDaVez : Number(item.valor)) || undefined,
            ...(conta === null
              ? { sem_conta: true }
              : { carteira_nome: (conta ?? item.carteira) ?? null }),
          }),
      }, { titulo: item.descricao || 'Conta fixa', valor: Number(item.valor) || 0, receita: item.tipo === 'Recebimento' });
      if (!feito) return false;
      if (vez) setVersaoOcorr((v) => v + 1);
      else marcarPaga(item.id, Number(item.valor) || null);
      setAntecipando(null);
      // A baixa cria a transação e mexe no saldo: lista, saldos, resumo, o
      // Extrato e a aba Previstos precisam revalidar. ⚠️ `mutate` do
      // useSWRConfig, não o de 'swr' — aquele fala com o cache padrão.
      avisarPrevistos(item.id, true);
      return true;
    } catch (e) {
      // `body.mensagem` é o texto pra pessoa; `message` às vezes é só o código.
      setErroAntecipar({ id: item.id, msg: (e as any)?.body?.mensagem || (e as Error)?.message || 'Não consegui registrar agora. Tente de novo.' });
      return true; // com erro o seletor fecha como sempre: a mensagem fica na linha da conta
    } finally {
      setOcupadoAntecipar(null);
    }
  // ⚠️ `mesRef` NAS DEPS (nov/2026): sem ele a baixa ia pra competência do 1º
  // carregamento. Testado: marcar pago em OUTUBRO, com a aba aberta em
  // novembro, respondia "já quitada" (a de novembro) e não gravava nada —
  // enquanto a tela mostrava "pago".
  }, [mesRef, avisarPrevistos, marcarPaga, quitarConferindo, vezesPorId]);

  const carregar = useCallback(async () => {
    if (!phone) { setCarreg(false); return; }
    try {
      const data = await api.recorrencias.listar(phone);
      setItens(Array.isArray(data) ? (data as Recorrencia[]) : []);
      // O card "Saldo em <conta>" desta mesma página projeta o fim do mês com
      // as recorrências da chave canônica do SWR. Criar/editar uma conta fixa
      // aqui recarrega esta lista — sem repassar ao cache, o previsto ficaria
      // velho até a próxima visita. ⚠️ `mutate` do PROVIDER (useSWRConfig): o
      // `mutate` importado de 'swr' fala com o cache padrão, não com o do app.
      if (Array.isArray(data)) mutateRef.current(chave.recorrencias(phone), data, { revalidate: false });
    } catch {
      setItens([]);
    } finally {
      setCarreg(false);
    }
  }, [phone]);

  /** Dívidas que entram na PREVISÃO do mês.
   *
   *  A parcela de um financiamento é gasto previsto igual à luz — o card só
   *  olhava `recorrencias`, então quem tem dívida via um total menor que a
   *  realidade. Aqui elas entram como leitura: dá pra tirar do card, mas não
   *  pra criar (dívida precisa de nº de parcelas, credor, juros… que não cabem
   *  no formulário de conta fixa).
   *
   *  Filtro: ativa (nem quitada nem sem parcela) e não removida da previsão
   *  (`nos_previstos`, migration 115). `!== false` e não `=== true` porque
   *  antes da migration a coluna não vem — e o certo é MOSTRAR. */
  const carregarDividas = useCallback(async () => {
    if (!phone) return;
    try {
      const r = await api.dividas.listar(phone);
      setDividas((r?.dividas || []).filter((d: any) =>
        d.status !== 'quitada' && Number(d.valor_parcela) > 0 && d.nos_previstos !== false));
    } catch { setDividas([]); }
  }, [phone]);

  /** Faturas de cartão que entram na PREVISÃO do mês.
   *
   *  Pedido de usuário: "por que os valores de cartão de crédito não aparecem
   *  como previsto no mês? Isso ajudaria na previsão de saldos." Ele tem razão:
   *  a fatura costuma ser a maior saída previsível e ficava fora justamente do
   *  card que existe pra prever o mês.
   *
   *  `GET /api/wallets/faturas` já devolve tudo pronto (`restante` = fatura −
   *  pago, `venc`, `quitada`) — a mesma fonte da aba Cartão de crédito, então
   *  não há risco de os dois números divergirem.
   *
   *  ⚠️ Só entra o que AINDA É PREVISÃO: fatura quitada (`restante <= 0`) sai
   *  sozinha. E `nos_previstos !== false` (migration 123) respeita quem tirou
   *  da previsão — `!== false` e não `=== true` porque antes da migration a
   *  coluna não vem, e o certo é MOSTRAR. */
  const carregarFaturas = useCallback(async () => {
    if (!phone) return;
    try {
      const r = await api.wallets.faturas(phone, 0);
      // ⚠️ Na moeda do GRUPO (migration 168): a fatura soma com as contas fixas
      // no total do mês. Cartão na base: o mesmo objeto. Sem câmbio fica fora.
      const lista = ((r?.faturas || []) as FaturaPrevista[])
        .map((f) => faturaNaBase(f, moedaBase))
        .filter((f): f is FaturaPrevista => !!f);
      setFaturas(lista.filter((f) => Number(f.restante) > 0.01));
    } catch { setFaturas([]); }
  }, [phone, moedaBase]);

  const carregarSugestoes = useCallback(async () => {
    try { const r = await api.recorrencias.sugestoes(); setSugestoes(r.sugestoes || []); }
    catch { setSugestoes([]); }
  }, []);

  const carregarSugCats = useCallback(async () => {
    try {
      const r = await api.recorrencias.categoriasSugeridas();
      const ix: Record<string, SugestaoCategoriaFixa> = {};
      for (const s of r.sugestoes || []) ix[s.id] = s;
      setSugCats(ix);
    } catch { setSugCats({}); }
  }, []);

  useEffect(() => { carregar(); carregarSugestoes(); carregarSugCats(); carregarDividas(); carregarFaturas(); },
    [carregar, carregarSugestoes, carregarSugCats, carregarDividas, carregarFaturas]);

  /** Tira/coloca a fatura do cartão na previsão (migration 123).
   *
   *  Diferente da dívida, aqui dá pra VOLTAR pela própria tela — o usuário
   *  pediu isso explicitamente. Otimista nos dois sentidos: muda na hora e
   *  recarrega do servidor se falhar (sem a migration o PUT recusa com
   *  mensagem, e a lista volta ao que era — comportamento honesto). */
  async function alternarCartao(cartaoId: string, entrar: boolean) {
    setMexendoCartao(cartaoId);
    setFaturas((prev) => prev.map((f) =>
      f.cartao_id === cartaoId ? { ...f, nos_previstos: entrar } : f));
    try {
      await api.wallets.editar(cartaoId, { nos_previstos: entrar });
    } catch {
      await carregarFaturas();   // servidor recusou → mostra a verdade
    } finally {
      setMexendoCartao(null);
    }
  }

  /** Tira a dívida da PREVISÃO (não apaga a dívida). Otimista: some da lista na
   *  hora e volta se o servidor recusar — se a migration 115 não rodou, o PUT
   *  falha e a linha reaparece, que é o comportamento honesto. */
  async function tirarDosPrevistos(d: any) {
    setTirando(d.id);
    const backup = dividas;
    setDividas((prev) => prev.filter((x) => x.id !== d.id));
    try {
      await api.dividas.editar(d.id, { nos_previstos: false });
    } catch {
      setDividas(backup);
    }
    setTirando(null);
  }

  /** Aceita a categoria sugerida pra UMA conta fixa. Otimista, e some da lista
   *  de sugestões na hora — o backend ainda propaga a categoria pro lançamento
   *  deste mês (`propagadas`), então revalida o cache global quando isso ocorre. */
  async function aceitarCategoria(s: SugestaoCategoriaFixa) {
    setSugCats((prev) => { const n = { ...prev }; delete n[s.id]; return n; });
    setItens((prev) => prev.map((i) => (i.id === s.id ? { ...i, categoria: s.sugerida } : i)));
    try {
      const r: { propagadas?: number } = await api.recorrencias.editar(s.id, { categoria: s.sugerida });
      if (r?.propagadas) mutateGlobal(() => true, undefined, { revalidate: true });
    } catch {
      carregar(); carregarSugCats();   // servidor recusou: volta ao estado real
    }
  }

  /** Ignora a sugestão só nesta sessão — não vale gravar "dispensada" no banco
   *  por uma categoria; se a conta continuar em "Outros", faz sentido ela voltar
   *  a aparecer na próxima visita. */
  function ignorarCategoria(id: string) {
    setSugCats((prev) => { const n = { ...prev }; delete n[id]; return n; });
  }

  // Aprova uma sugestão (1 clique) → vira recorrência fixa.
  async function aceitarSugestao(s: Sugestao) {
    if (!phone) return;
    setAceitando(s.descricao);
    setSugestoes((prev) => prev.filter((x) => x.descricao !== s.descricao)); // otimista
    try {
      await api.recorrencias.criar({
        phone, tipo: s.tipo, descricao: s.descricao, valor: s.valor,
        dia_vencimento: s.dia, categoria: s.categoria,
      });
      carregar(); // mostra na lista
    } catch {
      carregarSugestoes(); // reverte (recoloca a sugestão)
    }
    setAceitando(null);
  }

  function dispensarSugestao(descricao: string) {
    setSugestoes((prev) => prev.filter((x) => x.descricao !== descricao));
    // Persiste no backend pra NÃO voltar no próximo carregamento.
    api.recorrencias.dispensarSugestao(descricao).catch(() => { /* tolerante */ });
  }

  // ── 4 grupos: gasto/receita × fixo/variável. Só rendo os não-vazios. ──
  const gastosFixos   = useMemo(() => itens.filter((i) => i.tipo === 'Gasto'       && !i.valor_variavel), [itens]);
  const gastosVar     = useMemo(() => itens.filter((i) => i.tipo === 'Gasto'       &&  i.valor_variavel), [itens]);
  const receitasFixas = useMemo(() => itens.filter((i) => i.tipo === 'Recebimento' && !i.valor_variavel), [itens]);
  const receitasVar   = useMemo(() => itens.filter((i) => i.tipo === 'Recebimento' &&  i.valor_variavel), [itens]);
  // Uma parcela por dívida por mês — é assim que a dívida pesa no mês.
  const totalDividas  = useMemo(() => dividas.reduce((s, d) => s + (Number(d.valor_parcela) || 0), 0), [dividas]);

  // Cartões: só os que o usuário deixou entrar na previsão somam.
  const cartoesNaPrevisao = useMemo(() => faturas.filter((f) => f.nos_previstos !== false), [faturas]);
  const cartoesDeFora     = useMemo(() => faturas.filter((f) => f.nos_previstos === false), [faturas]);
  const totalCartoes      = useMemo(
    () => cartoesNaPrevisao.reduce((s, f) => s + valorNoPrevisto(f), 0), [cartoesNaPrevisao]);

  // ⚠️ `× ocorrenciasNoMes`: com a migration 157 a conta fixa pode ser
  // semanal (cai 4 ou 5 vezes) ou anual (não cai neste mês). Somar o valor
  // cru, como era, dizia "R$ 150/mês" pra uma diarista de R$ 150 por SEMANA
  // e cobrava o IPVA todo mês — nos dois casos um número plausível e errado
  // logo abaixo do título da seção.
  // ⚠️ `!pagas.has(i.id)`: conta já quitada neste mês SAI do total. Era a
  // segunda metade da queixa — o selo sem tirar do total ainda mostraria
  // "R$ 15.104,91/mês" incluindo o que a pessoa acabou de pagar.
  // ⚠️ `valorNoMes` decide por linha: paga e pulada pesam 0; LANÇADA continua
  // pesando (ainda vai sair do bolso) e usa o valor REAL do lançamento, não a
  // estimativa da regra — foi o que fez o total passar a bater com o extrato do
  // banco (medido: regra R$ 1.962,78 × lançamento real R$ 2.051,68).
  const totalGastos   = useMemo(
    () => itens.filter((i) => i.tipo === 'Gasto')
      .reduce((s, i) => s + valorNoMes(estados.get(i.id), i.valor, ocorrenciasNoMes(i, mesRef)), 0)
      + totalDividas + totalCartoes,
    [itens, totalDividas, totalCartoes, estados, mesRef]);
  const temVariavel   = useMemo(() => itens.some((i) => i.valor_variavel), [itens]);

  /** ⚠️ Fatura JÁ CADASTRADA como conta fixa contaria DUAS VEZES.
   *  O CLAUDE.md orienta cadastrar contas de valor variável — inclusive cartão
   *  — como recorrência, então a sobreposição é possível. Medido na base: de
   *  240 recorrências ativas, só 1 é fatura de cartão. Raro, mas quando
   *  acontece o card AVISA em vez de somar calado. */
  const cartaoDuplicado = useMemo(() => {
    if (!cartoesNaPrevisao.length) return null;
    const re = /\bfatura\b|cart[ãa]o/i;
    const rec = itens.find((i) => i.tipo === 'Gasto' && re.test(i.descricao || ''));
    return rec ? rec.descricao : null;
  }, [itens, cartoesNaPrevisao]);

  // ── SALDO PROJETADO ────────────────────────────────────────────────────
  // "Com o que ainda vai entrar e sair, como eu termino o mês?" — pedido de
  // cliente. A aritmética (e o cuidado de não contar duas vezes o que já
  // venceu) mora em lib/saldo-projetado.ts, com eval próprio.
  // ⚠️ FONTE ÚNICA (lib/ainda-vem-mes.ts) com a aba Previstos e os Relatórios.
  // Antes este card passava TODAS as contas fixas e dívidas só pelo filtro de
  // data: a conta paga antes do vencimento (23 casos em out/2026) e a parcela
  // paga adiantada (19) saíam do saldo E continuavam "a pagar" — contadas duas
  // vezes no "vai sobrar". E os lançamentos PENDENTES do mês ficavam de fora.
  //
  // Os pendentes vêm da chave CANÔNICA do mês corrente — a mesma que a lista
  // desta página usa quando está no mês atual, então não custa requisição.
  // `useSWR` direto (não `useApi`): é dado secundário, não pode cobrir a
  // página com a tela de carregamento.
  const ymAtual = mesAtualSP();
  const { data: txMesAtual } = useSWR(
    phone ? chave.transacoes(phone, { mes: ymAtual, limit: 500 }) : null,
    () => api.transacoes.listar(phone as string, { mes: ymAtual, limit: 500 }),
    { revalidateOnFocus: false, dedupingInterval: 4000 },
  );
  // ⚠️ O ESTADO DA LINHA VALE NA HORA. `resolvida_no_mes` vem do servidor
  // junto com a lista e só muda quando ela é recarregada — sem isto, marcar
  // uma conta como paga tirava o dinheiro do saldo e a deixava "a pagar" até
  // o próximo carregamento (pego no teste de ponta a ponta: sobra R$ 3.750
  // onde o certo era R$ 4.050). Mesma regra do servidor: paga, LANÇADA
  // (pendente, que já entra pelos pendentes) ou pulada = resolvida.
  const itensProjecao = useMemo(() => (mesRef !== ymAtual ? itens : itens.map((i) => {
    const sit = estados.get(i.id)?.situacao;
    return sit && sit !== 'aberta' ? { ...i, resolvida_no_mes: true } : i;
  })), [itens, estados, mesRef, ymAtual]);
  const projecao = useMemo(
    () => calcularSaldoProjetado(
      // Na moeda BASE, como a aba Previstos (conta em moeda estrangeira).
      contasDoPessoal(wallets).map((w: any) => ({ tipo: w.tipo, saldo: saldoNaBase(w, moedaBase) ?? 0 })),
      itensDoSaldoProjetado(
        previstosRestantesDoMes({ recorrencias: itensProjecao as any, dividas, faturas }),
        pendentesDoCaixa((txMesAtual as any)?.transacoes, nomesDeCartao(wallets)),
      ),
    ),
    [wallets, itensProjecao, dividas, faturas, txMesAtual, moedaBase]);

  // Despesas e receitas separadas (não um `grupos` só): dívida é DESPESA e
  // precisa ficar entre "Gastos variáveis" e "Receitas fixas" — antes ela
  // vinha depois de tudo, inclusive das receitas, porque o bloco de dívidas
  // era renderizado fora do laço, sempre por último (queixa real do usuário).
  // ── "AINDA VEM" × "JÁ PASSOU" ──────────────────────────────────────────
  //
  // Dúvida real de cliente: "cadastrei todas as recorrências, mas meu mês já
  // está todo pago — não consigo marcar que já foi pago?". Nada estava errado
  // (o cron só lança NO dia do vencimento, então cadastrar no meio do mês não
  // cria nada retroativo) — o card é que listava tudo achatado, e o total
  // parecia dívida em aberto.
  //
  // Ordenar por "ainda vem" primeiro e marcar o que já venceu resolve sem
  // botão nenhum. ⚠️ NENHUM número muda: o "Total previsto" continua sendo o
  // custo fixo do mês inteiro. O que entra é o subtotal do que FALTA — que é a
  // pergunta que o cliente estava tentando responder.
  //
  // `diaHojeSP` vem de lib/saldo-projetado (já testado, fuso de SP): com
  // `getDate()` local a virada do dia sairia errada pra quem não está em SP.
  const hoje = useMemo(() => diaHojeSP(), []);
  // ⚠️ `venceuNoMes` troca "dia < hoje" por uma pergunta que sabe QUAL mês está
  // na tela: em mês futuro nada venceu, em mês passado tudo venceu. Com a
  // comparação antiga, o dia 20 de julho apareceria como "ainda vai vencer".
  // Data inteira pra quem tem vencimento com mês (cartão). Ver o filtro abaixo.
  const hojeISO = useMemo(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), []);
  const jaPassou = useCallback(
    (dia?: number | null) => venceuNoMes(dia, mesRef, undefined, hoje), [hoje, mesRef]);

  /**
   * A linha oferece dar baixa ("Já paguei" / "Já recebi")?
   *
   * ⚠️ O VENCIMENTO SAIU DA CONDIÇÃO (26/09/2026). Antes exigia
   * `!jaPassou(dia)` — "só quando ainda VAI vencer neste mês" —, porque o
   * botão nasceu pra ANTECIPAR. Só que ele virou a única porta de baixa, e a
   * condição escondia justamente o caso comum: a conta venceu, a pessoa pagou,
   * e é AÍ que ela quer marcar.
   *
   * MEDIDO na conta do cliente que reclamou: das 9 contas fixas ativas dele,
   * **0 ofereciam o botão** — todas já tinham vencido, e 7 ainda estavam em
   * modo `prever`/`nao_lancar`. Ele descreveu o efeito assim: "tem coisas que
   * já paguei mas não consigo flegar como pago". Sem saída, acabou usando
   * "pular" em contas que PAGOU — e pular significa "não vai acontecer".
   *
   * ⚠️ RELANÇAR NÃO É RISCO: `resolvidasNoMes` já impede o cron de lançar o
   * que tem baixa, e a baixa recusa data futura no backend.
   *
   * O que CONTINUA de fora:
   *  · com baixa ou "pulado" — não há o que marcar;
   *  · semanal — a baixa é por MÊS, e numa semanal esconderia as outras semanas;
   *  · valor variável — o valor real difere da estimativa, e o Extrato Futuro
   *    (que pergunta o valor) é o lugar dela.
   *
   * Em conta conectada a baixa só marca o mês (migration 241, 23/12/2026).
   */
  // ⚠️ MÊS FUTURO NÃO OFERECE BAIXA. A baixa grava a transação com a data de
  // HOJE, e o backend recusa data futura — oferecer o botão em novembro daria
  // erro na cara da pessoa. Em mês passado continua valendo: é justamente onde
  // mora a conta atrasada que ela quer marcar.
  const podeAntecipar = useCallback((i: Recorrencia) =>
    posMes !== 'futuro' && (vezesPorId.has(i.id)
      // Várias vezes no mês: enquanto houver vez a pagar (a mais antiga).
      ? !!vezesPorId.get(i.id)!.resumo.proxima
      : podeDarBaixa(i, {
        paga: pagas.has(i.id) || lancadas.has(i.id),
        pulada: puladas.has(i.id),
        ocorrenciasNoMes: ocorrenciasNoMes(i, mesRef),
      })),
  [pagas, lancadas, puladas, mesRef, posMes, vezesPorId]);

  // Contas que a confirmação oferece: as de débito (cartão não paga conta).
  const contasDaBaixa = useMemo(
    () => (wallets || []).filter((w: any) => w.tipo !== 'Crédito' && !w.arquivada)
      .map((w: any) => ({ nome: String(w.nome), banco: !!w.of_conta_id })),
    [wallets]);

  /** Ainda a vencer primeiro; dentro de cada bloco, por dia. */
  const ordenar = useCallback((lista: Recorrencia[]) => [...lista].sort((a, b) => {
    const pa = jaPassou(a.dia_vencimento) ? 1 : 0;
    const pb = jaPassou(b.dia_vencimento) ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return (a.dia_vencimento || 0) - (b.dia_vencimento || 0);
  }), [jaPassou]);

  // ── CONTAS FIXAS EM ABERTO, VISÍVEIS COM A SEÇÃO RECOLHIDA ──────────────
  //
  // Chamado de 03/12/2026 (Tatiane): "tô precisando lançar uma a uma
  // mensalmente". A conta a pagar existia, mas só aparecia com esta seção
  // aberta (ela nasce recolhida, de propósito) ou em Previstos → Contas.
  // O resumo abaixo do cabeçalho diz o que está em aberto e abre a lista,
  // onde o "Paguei" (com a escolha da conta) já existe. Nenhuma regra nova.
  //
  // Em aberto = ocorre neste mês (respeita início, fim e frequência), sem
  // baixa, sem "pular" e sem lançamento pendente (esse já está na lista de
  // transações). Mês futuro fica de fora: ainda não há o que pagar.
  const emAberto = useMemo(() => (posMes === 'futuro' ? [] : itens
    .filter((i) => ocorrenciasNoMes(i, mesRef) > 0
      && !pagas.has(i.id) && !lancadas.has(i.id) && !puladas.has(i.id))
    .sort((a, b) => (a.dia_vencimento || 0) - (b.dia_vencimento || 0))),
  [posMes, itens, mesRef, pagas, lancadas, puladas]);
  // Várias vezes no mês: o dia da próxima vez a pagar, não o da âncora.
  const diaDaProxima = (i: Recorrencia) => {
    const p = vezesPorId.get(i.id)?.resumo.proxima;
    return p ? Number(p.slice(8, 10)) : i.dia_vencimento;
  };
  const emAbertoVencidas = useMemo(
    () => emAberto.filter((i) => jaPassou(i.dia_vencimento)).length, [emAberto, jaPassou]);
  const emAbertoAPagar = useMemo(() => emAberto.filter((i) => i.tipo === 'Gasto')
    .reduce((s, i) => s + valorNoMes(estados.get(i.id), i.valor, ocorrenciasNoMes(i, mesRef)), 0),
  [emAberto, estados, mesRef]);

  /** Quanto ainda falta sair — o subtotal que responde "o que eu ainda devo?". */
  const faltaPagar = useMemo(() => {
    const recs = itens
      .filter((i) => i.tipo === 'Gasto' && !jaPassou(i.dia_vencimento))
      .reduce((s, i) => s + (i.valor || 0), 0);
    const divs = dividas
      .filter((d) => !jaPassou(Number(d.dia_vencimento)))
      .reduce((s, d) => s + (Number(d.valor_parcela) || 0), 0);
    const carts = cartoesNaPrevisao
      // ⚠️ CARTÃO SE COMPARA POR DATA INTEIRA, não pelo dia. A recorrência é
      // mensal (dia 20 é sempre deste mês); a fatura não — o ciclo cruza meses
      // e ela pode vencer no mês que vem. Reduzida ao dia, uma fatura que vence
      // 13/09 virava "13" e, com hoje = 19, saía daqui como se já tivesse
      // vencido: entrava no "Total previsto" e sumia do "ainda falta sair", que
      // é a incoerência que o cliente viu na tela.
      .filter((f) => !f.venc || String(f.venc).slice(0, 10) >= hojeISO)
      .reduce((s, f) => s + valorNoPrevisto(f), 0);
    return recs + divs + carts;
  }, [itens, dividas, cartoesNaPrevisao, jaPassou]);

  /** Sobrou algo já vencido? Só então vale mostrar os dois números. */
  const temJaPassou = useMemo(
    () => itens.some((i) => jaPassou(i.dia_vencimento))
      || dividas.some((d) => jaPassou(Number(d.dia_vencimento))),
    [itens, dividas, jaPassou]);

  const gruposDespesas = useMemo(() => ([
    { key: 'gf', label: 'Gastos fixos',       hint: '',                      itens: ordenar(gastosFixos) },
    { key: 'gv', label: 'Gastos variáveis',   hint: 'você confirma no dia',  itens: ordenar(gastosVar)   },
  ].filter((g) => g.itens.length > 0)), [gastosFixos, gastosVar, ordenar]);
  const gruposReceitas = useMemo(() => ([
    { key: 'rf', label: 'Receitas fixas',     hint: '',                      itens: ordenar(receitasFixas) },
    { key: 'rv', label: 'Receitas variáveis', hint: 'você confirma no dia',  itens: ordenar(receitasVar)   },
  ].filter((g) => g.itens.length > 0)), [receitasFixas, receitasVar, ordenar]);

  async function cancelar(id: string) {
    if (!phone) return;
    setRemovendo(id);
    const backup = itens;
    setItens((prev) => prev.filter((i) => i.id !== id)); // otimista
    setConfirm(null);
    try {
      await api.recorrencias.cancelar(id, phone);
    } catch {
      setItens(backup); // reverte se falhar
    }
    setRemovendo(null);
  }

  /** Muda o modo de lançamento / o lembrete de UMA conta fixa. Otimista: a
   *  UI responde na hora e reverte se o servidor recusar (são toggles, o
   *  usuário costuma mexer em vários seguidos). */
  async function mudarModo(id: string, patch: { modo_lancamento?: ModoLancamento; lembrete?: boolean }) {
    const backup = itens;
    setItens((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    try {
      await api.recorrencias.editar(id, patch);
    } catch {
      setItens(backup);
    }
  }

  return (
    <section
      className="rounded-3xl border border-border/60 bg-card overflow-hidden animate-fade-in"
      aria-label="Contas previstas do mês"
    >
      {/* ── Header ───────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 p-5 sm:p-6 border-b border-border/60">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: `color-mix(in srgb, ${BRAND} 10%, transparent)` }}
          >
            <Repeat size={18} style={{ color: BRAND }} />
          </div>
          <div className="min-w-0">
            {/* ⚠️ O MÊS ENTRA NO TÍTULO. Era só "Previstos do mês", e este
                card mostra SEMPRE o mês corrente — ele não acompanha o filtro
                de mês da aba de Transações, logo acima. Relato de cliente:
                "fui dar uma olhada no mês de outubro, e os previstos do mês
                aparecem como pago, ou já passou" — ele estava vendo setembro
                com a tela toda dizendo outubro. Nomear o mês desfaz o engano
                sem precisar acoplar este card ao filtro (que mudaria o
                significado de "já venceu" e de toda a projeção do mês). */}
            <h3 className="font-semibold text-foreground leading-tight flex items-center gap-2">
              Previstos de {nomeDoMes(mesRef)}
              {!carregando && itens.length + dividas.length > 0 && (
                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md tabular-nums"
                      style={{ background: `color-mix(in srgb, ${BRAND} 10%, transparent)`, color: BRAND }}>
                  {itens.length + dividas.length}
                </span>
              )}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">
              {totalGastos > 0
                ? <>Contas que se repetem todo mês · <span className="tabular-nums font-medium text-foreground/80">{temVariavel ? '≈ ' : ''}{fmt(totalGastos)}</span>/mês</>
                : 'Contas que se repetem todo mês — fixas ou de valor variável'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={() => setFormTarget('novo')}
            className="flex items-center gap-1.5 px-3 h-11 rounded-xl text-sm font-semibold transition-all
                       hover:-translate-y-0.5 active:translate-y-0 flex-shrink-0"
            style={{ background: `color-mix(in srgb, ${BRAND} 10%, transparent)`, color: BRAND }}
            aria-haspopup="dialog"
          >
            <Plus size={16} />
            <span className="hidden sm:inline">Adicionar</span>
          </button>

          {/* Recolher a seção. Fica SEPARADO do "Adicionar" (não é um menu
              escondido) porque é o controle que o usuário vai usar toda vez
              que a lista estiver no caminho. */}
          <button
            type="button"
            onClick={alternarRecolhida}
            aria-expanded={!recolhida}
            aria-controls="previstos-conteudo"
            aria-label={recolhida ? 'Mostrar os previstos do mês' : 'Recolher os previstos do mês'}
            title={recolhida ? 'Mostrar' : 'Recolher'}
            className="h-11 w-11 rounded-xl flex items-center justify-center flex-shrink-0
                       text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronDown size={18} className={`transition-transform duration-200 ${recolhida ? '-rotate-90' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── Form de adicionar/editar ──────────────────────────────────────
          ⚠️ FORA do bloco recolhível. Ele é um sheet em portal (o card usa
          `backdrop-blur`, então `fixed` preso aqui dentro ficaria ATRÁS do
          conteúdo), e o botão que o abre vive no cabeçalho — que continua
          visível com a seção recolhida. Deixá-lo lá dentro fazia "Adicionar"
          não abrir nada quando a seção estava fechada, que é o padrão. */}
      {formTarget && (
        <FormRecorrencia
          phone={phone}
          contas={wallets}
          editItem={formTarget === 'novo' ? null : formTarget}
          onCancel={() => setFormTarget(null)}
          onSaved={() => { setFormTarget(null); carregar(); }}
        />
      )}

      {dialogoConferir}

      {/* Resumo do que está em aberto: só com a seção RECOLHIDA (aberta, a
          própria lista mostra). Tocar abre a lista, onde fica o "Paguei". */}
      {recolhida && !carregando && emAberto.length > 0 && (
        <button
          type="button"
          onClick={alternarRecolhida}
          aria-controls="previstos-conteudo"
          className="w-full text-left px-5 sm:px-6 py-3.5 flex items-center gap-3 hover:bg-muted/30 transition-colors
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] font-semibold text-foreground">
              {emAberto.length} {emAberto.length === 1 ? 'conta fixa em aberto' : 'contas fixas em aberto'} em {nomeDoMes(mesRef)}
              {emAbertoAPagar > 0 && <span className="font-normal text-muted-foreground"> · <span className="tabular-nums">{fmt(emAbertoAPagar)}</span> a pagar</span>}
              {emAbertoVencidas > 0 && (
                <span className="text-red-600 dark:text-red-400"> · {emAbertoVencidas} {emAbertoVencidas === 1 ? 'venceu' : 'venceram'}</span>
              )}
            </span>
            <span className="block text-xs text-muted-foreground truncate mt-0.5">
              {emAberto.slice(0, 3).map((i) => `${(i.descricao || '').trim() || (i.tipo === 'Recebimento' ? 'Receita fixa' : 'Conta fixa')} (dia ${diaDaProxima(i)})`).join(' · ')}
              {emAberto.length > 3 ? ` · +${emAberto.length - 3}` : ''}
            </span>
          </span>
          <span className="text-xs font-bold flex-shrink-0" style={{ color: BRAND }}>Ver e marcar pago</span>
        </button>
      )}

      {/* Tudo daqui pra baixo é o conteúdo recolhível.
          Render CONDICIONAL em vez de esconder por CSS: a lista tem N itens,
          cada um com ícone e estado próprio — mantê-los montados só pra ficarem
          invisíveis é trabalho à toa justo na aba mais pesada do painel.
          Por isso não animo a altura: `0fr→1fr` exigiria o conteúdo montado. */}
      {!recolhida && (
      <div id="previstos-conteudo">


      {/* ── Sugestões detectadas (Open Finance / extratos) ───── */}
      {sugestoes.length > 0 && (
        <div className="px-4 sm:px-6 py-4 border-b border-border/60"
             style={{ background: `color-mix(in srgb, ${BRAND} 5%, transparent)` }}>
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5">
            <Sparkles size={12} style={{ color: BRAND }} /> Encontramos possíveis fixos
          </p>
          <p className="text-xs text-muted-foreground mb-3">
            Cobranças que se repetem nas suas transações. Adicione com 1 toque pra a Sora acompanhar todo mês.
          </p>
          <ul className="space-y-2">
            {sugestoes.map((s) => {
              const theme = temaCategoria(s.categoria || '');
              const ehGasto = s.tipo === 'Gasto';
              return (
                <li key={s.descricao}
                    className="flex items-center gap-3 rounded-2xl border border-border/50 bg-card p-3">
                  <CategoriaIcon nome={s.descricao} icone={theme.emoji}
                    bg={ehGasto ? '#ef444418' : `color-mix(in srgb, ${BRAND} 9%, transparent)`}
                    color={ehGasto ? '#ef4444' : BRAND} size={36} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{s.descricao}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="tabular-nums font-medium text-foreground/80">{fmt(s.valor)}</span>
                      {' · '}todo dia {s.dia}{' · '}
                      <span className="text-muted-foreground/80">{s.meses}× nos últimos meses</span>
                    </p>
                  </div>
                  <button
                    onClick={() => aceitarSugestao(s)}
                    disabled={aceitando === s.descricao}
                    className="flex items-center gap-1.5 px-3 h-10 rounded-xl text-sm font-bold text-white disabled:opacity-60 flex-shrink-0"
                    style={{ background: BRAND, minHeight: 40 }}
                  >
                    {aceitando === s.descricao ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                    <span className="hidden sm:inline">Adicionar</span>
                  </button>
                  <button
                    onClick={() => dispensarSugestao(s.descricao)}
                    className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex-shrink-0"
                    aria-label="Dispensar sugestão"
                  >
                    <X size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* ── Lista ────────────────────────────────────────────── */}
      {carregando ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground p-6">
          <Loader2 size={16} className="animate-spin" /> Carregando…
        </div>
      ) : itens.length === 0 && dividas.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center gap-2 px-6 py-10">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: 'hsl(var(--bg-muted))' }}>
            <Calendar size={20} className="text-muted-foreground" />
          </div>
          <p className="text-sm font-medium text-foreground">Nenhuma conta prevista ainda</p>
          <p className="text-xs text-muted-foreground max-w-xs">
            <strong className="text-foreground/80">Fixas</strong> (aluguel, Netflix, salário) a Sora lança sozinha no dia certo.
            {' '}<strong className="text-foreground/80">Variáveis</strong> (luz, água, cartão) ela te lembra pra você confirmar o valor.
          </p>
          {!formTarget && (
            <button
              onClick={() => setFormTarget('novo')}
              className="mt-1 flex items-center gap-1.5 px-3 h-11 rounded-xl text-sm font-semibold"
              style={{ background: `color-mix(in srgb, ${BRAND} 10%, transparent)`, color: BRAND }}
            >
              <Plus size={16} /> Adicionar conta
            </button>
          )}
        </div>
      ) : (
        <div>
          {/* ── DESPESAS: fixas → variáveis → dívidas → total ─────────────
              Nessa ordem de propósito (dívida é DESPESA — antes ela vinha
              depois até das receitas, porque o bloco era renderizado fora do
              laço, sempre por último; queixa real do usuário). */}
          {gruposDespesas.map((g, gi) => (
            <div key={g.key}>
              <p className={`px-4 sm:px-6 pt-4 pb-1 text-[11px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2 ${gi > 0 ? 'border-t border-border/50' : ''}`}>
                {g.label}
                {g.hint && (
                  <span className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-muted-foreground/70">
                    <CircleDashed size={11} /> {g.hint}
                  </span>
                )}
              </p>
              <ul className="divide-y divide-border/50">
                {g.itens.map((item, idx) => (
                  <Linha key={item.id} item={item} idx={idx} pago={pagas.has(item.id)} lancado={lancadas.has(item.id)}
                    valorReal={vezesPorId.has(item.id) ? null : (estados.get(item.id)?.valor ?? null)}
                    progresso={vezesPorId.get(item.id)?.resumo ?? null}
                    pulado={puladas.has(item.id)} onPularMes={pularMes} onDespularMes={despularMes}
                    confirmando={confirmando} removendo={removendo}
                    onPedir={setConfirm} onCancelar={cancelar}
                    onEditar={() => setFormTarget(item)}
                    onModo={mudarModo}
                    sugCat={sugCats[item.id]}
                    onAceitarCat={aceitarCategoria}
                    onIgnorarCat={ignorarCategoria}
                    foraDoMes={foraDoMes(item, mesRef)}
                    jaPassou={!foraDoMes(item, mesRef) && jaPassou(item.dia_vencimento)}
                    podeAntecipar={podeAntecipar(item)}
                    emAntecipar={antecipando === item.id}
                    ocupadoAntecipar={ocupadoAntecipar === item.id}
                    erroAntecipar={erroAntecipar?.id === item.id ? erroAntecipar.msg : null}
                    onPedirAntecipar={(v: boolean) => { setErroAntecipar(null); setAntecipando(v ? item.id : null); }}
                    contasDaBaixa={contasDaBaixa}
                    onAntecipar={(conta?: string | null) => anteciparOcorrencia(item, undefined, conta)} />
                ))}
              </ul>
            </div>
          ))}

          {/* ── DÍVIDAS ────────────────────────────────────────────────────
              A parcela do mês de cada dívida ativa. Só aparece se existir
              dívida — quem não tem nem sabe que o bloco existe.

              É LEITURA: não dá pra criar dívida por aqui (precisa de nº de
              parcelas, credor, juros… que não cabem no form de conta fixa) nem
              de mudar o modo de lançamento. A única ação é TIRAR da previsão,
              que não apaga nada — a dívida segue inteira na aba Dívidas. */}
          {dividas.length > 0 && (
            <div>
              <p className={`px-4 sm:px-6 pt-4 pb-1 text-[11px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2 ${gruposDespesas.length > 0 ? 'border-t border-border/50' : ''}`}>
                Dívidas
                <span className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-muted-foreground/70">
                  <CircleDashed size={11} /> parcela deste mês
                </span>
              </p>
              <ul className="divide-y divide-border/50">
                {dividas.map((d, idx) => (
                  <LinhaDivida key={d.id} divida={d} idx={idx}
                    saindo={tirando === d.id} onTirar={() => tirarDosPrevistos(d)} />
                ))}
              </ul>
              {/* REMOVIDO A PEDIDO (ago/2026): o parágrafo "Gerencie as dívidas
                  na aba Dívidas...". O caminho pra aba agora está nos próprios
                  ícones de editar/excluir de cada linha, que levam pra lá. */}
            </div>
          )}

          {/* ── CARTÕES DE CRÉDITO ─────────────────────────────────────────
              Pedido de usuário: "por que os valores de cartão não aparecem
              como previsto no mês?". A fatura é a maior saída previsível de
              muita gente e ficava fora do card que existe pra prever o mês.

              É LEITURA, como as dívidas: o valor vem da mesma fonte da aba
              Cartão de crédito (`restante` = fatura − pago), então os dois
              números nunca divergem. A única ação é tirar/colocar na previsão. */}
          {faturas.length > 0 && (
            <div>
              <p className={`px-4 sm:px-6 pt-4 pb-1 text-[11px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2 ${
                gruposDespesas.length > 0 || dividas.length > 0 ? 'border-t border-border/50' : ''
              }`}>
                Cartões de crédito
                <span className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-muted-foreground/70">
                  <CircleDashed size={11} /> fatura em aberto
                </span>
              </p>

              {cartaoDuplicado && (
                <div className="mx-4 sm:mx-6 mt-1.5 mb-1 p-2.5 rounded-xl border text-[11.5px] leading-snug"
                     style={{ borderColor: 'color-mix(in srgb, #f59e0b 40%, transparent)',
                              background: 'color-mix(in srgb, #f59e0b 8%, transparent)' }}>
                  <strong className="text-foreground">Atenção:</strong> você tem a conta fixa
                  {' '}<strong className="text-foreground">&ldquo;{cartaoDuplicado}&rdquo;</strong> que parece ser
                  fatura de cartão. Se for a mesma coisa, o valor está contando duas vezes — tire uma das duas
                  da previsão.
                </div>
              )}

              <ul className="divide-y divide-border/50">
                {cartoesNaPrevisao.map((f, idx) => (
                  <LinhaCartao key={f.cartao_id} fatura={f} idx={idx}
                    mexendo={mexendoCartao === f.cartao_id}
                    onTirar={() => alternarCartao(f.cartao_id, false)} />
                ))}
              </ul>

              {/* Os que ele tirou — com a volta, que foi o pedido explícito. */}
              {cartoesDeFora.length > 0 && (
                <div className="px-4 sm:px-6 py-3 space-y-2 border-t border-border/50">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                    Faturas que você não está considerando
                  </p>
                  {cartoesDeFora.map((f) => (
                    <div key={f.cartao_id} className="flex items-center justify-between gap-3">
                      <span className="text-[13px] text-muted-foreground truncate">
                        {f.nome} · <span className="tabular-nums">{fmt(Number(f.restante) || 0)}</span>
                      </span>
                      <button
                        onClick={() => alternarCartao(f.cartao_id, true)}
                        disabled={mexendoCartao === f.cartao_id}
                        className="inline-flex items-center gap-1.5 px-3 rounded-lg text-[12px] font-bold shrink-0 disabled:opacity-50 transition-colors"
                        style={{ background: `color-mix(in srgb, ${BRAND} 12%, transparent)`, color: BRAND, minHeight: 36 }}
                      >
                        {mexendoCartao === f.cartao_id ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                        Considerar de novo
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* REMOVIDO A PEDIDO (ago/2026): o parágrafo "Valor da fatura ainda
                  em aberto, igual à aba Cartão de crédito. Fatura paga sai daqui
                  sozinha." Ocupava três linhas num card já denso, e o previsto de
                  cartão já se identifica pelo nome + pelo chip "fatura em aberto"
                  logo acima. */}
            </div>
          )}

          {/* ── TOTAL PREVISTO (despesas) ──────────────────────────────────
              Soma gastos fixos + variáveis + dívidas — mesmo `totalGastos`
              que já alimenta o resumo do cabeçalho do card, então não existe
              risco de os dois números divergirem. Só aparece quando há
              alguma despesa prevista (senão seria "Total: R$ 0,00" solto). */}
          {totalGastos > 0 && (
            <div className="px-4 sm:px-6 py-3 border-t border-border/50 flex items-center justify-between gap-3"
                 style={{ background: 'hsl(var(--bg-muted) / 0.4)' }}>
              {/* Subtítulo "custo fixo do mês inteiro" REMOVIDO a pedido: o
                  contraste com o "ainda falta sair" ao lado já diz que um é o
                  mês todo e o outro é o que resta. */}
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                Total previsto
              </p>
              <div className="text-right">
                <p className="text-[13px] sm:text-sm font-bold tabular-nums inline-flex items-center gap-0.5 text-red-500">
                  <ArrowDownRight size={12} />
                  {temVariavel ? '≈ ' : ''}{fmt(totalGastos)}
                </p>
                {/* ⚠️ O número que o cliente estava procurando. Só aparece
                    quando ALGO já venceu — senão os dois totais seriam iguais
                    e a linha viraria ruído. O "Total previsto" acima não muda:
                    ele continua sendo o custo do mês inteiro. */}
                {temJaPassou && (
                  <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                    ainda falta sair: <strong className="text-foreground">{temVariavel ? '≈ ' : ''}{fmt(faltaPagar)}</strong>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ── RECEITAS: fixas → variáveis ──────────────────────────────── */}
          {gruposReceitas.map((g, gi) => (
            <div key={g.key}>
              <p className={`px-4 sm:px-6 pt-4 pb-1 text-[11px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2 ${
                gi > 0 || gruposDespesas.length > 0 || dividas.length > 0 ? 'border-t border-border/50' : ''
              }`}>
                {g.label}
                {g.hint && (
                  <span className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-muted-foreground/70">
                    <CircleDashed size={11} /> {g.hint}
                  </span>
                )}
              </p>
              <ul className="divide-y divide-border/50">
                {g.itens.map((item, idx) => (
                  <Linha key={item.id} item={item} idx={idx} pago={pagas.has(item.id)} lancado={lancadas.has(item.id)}
                    valorReal={vezesPorId.has(item.id) ? null : (estados.get(item.id)?.valor ?? null)}
                    progresso={vezesPorId.get(item.id)?.resumo ?? null}
                    pulado={puladas.has(item.id)} onPularMes={pularMes} onDespularMes={despularMes}
                    confirmando={confirmando} removendo={removendo}
                    onPedir={setConfirm} onCancelar={cancelar}
                    onEditar={() => setFormTarget(item)}
                    onModo={mudarModo}
                    sugCat={sugCats[item.id]}
                    onAceitarCat={aceitarCategoria}
                    onIgnorarCat={ignorarCategoria}
                    foraDoMes={foraDoMes(item, mesRef)}
                    jaPassou={!foraDoMes(item, mesRef) && jaPassou(item.dia_vencimento)}
                    podeAntecipar={podeAntecipar(item)}
                    emAntecipar={antecipando === item.id}
                    ocupadoAntecipar={ocupadoAntecipar === item.id}
                    erroAntecipar={erroAntecipar?.id === item.id ? erroAntecipar.msg : null}
                    onPedirAntecipar={(v: boolean) => { setErroAntecipar(null); setAntecipando(v ? item.id : null); }}
                    contasDaBaixa={contasDaBaixa}
                    onAntecipar={(conta?: string | null) => anteciparOcorrencia(item, undefined, conta)} />
                ))}
              </ul>
            </div>
          ))}

          {/* ── SALDO PROJETADO ───────────────────────────────────────────
              A conta que o cliente pediu: saldo de hoje + o que ainda entra
              − o que ainda sai. Fica no FIM do card de propósito — é a
              conclusão de tudo que está listado acima, não um número solto.

              ⚠️ Só aparece quando há item a projetar. Sem conta prevista, a
              projeção seria só o saldo atual repetido, que já está no
              dashboard — repetir número não informa nada. */}
          {projecao.itens > 0 && (
            <div className="border-t border-border/50 px-4 sm:px-6 py-4"
                 style={{ background: 'hsl(var(--bg-muted) / 0.4)' }}>
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp size={13} className="text-muted-foreground" />
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  Se tudo acontecer como previsto
                </p>
              </div>

              {/* A conta, aberta — o usuário precisa ver de onde saiu o número,
                  senão é só mais um total em que ele tem que confiar. */}
              <dl className="flex flex-col gap-1.5 mb-3">
                <LinhaConta
                  icone={<WalletIcon size={12} />}
                  rotulo="Saldo hoje"
                  valor={fmt(projecao.saldoHoje)}
                  dica="soma das contas (cartão não entra)"
                />
                {projecao.aReceber > 0 && (
                  <LinhaConta
                    icone={<ArrowUpRight size={12} />}
                    rotulo="Ainda entra"
                    valor={`+ ${fmt(projecao.aReceber)}`}
                    cor="text-green-600 dark:text-green-400"
                  />
                )}
                {projecao.aPagar > 0 && (
                  <LinhaConta
                    icone={<ArrowDownRight size={12} />}
                    rotulo="Ainda sai"
                    valor={`− ${fmt(projecao.aPagar)}`}
                    cor="text-red-500"
                  />
                )}
              </dl>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/50">
                <p className="text-sm font-semibold text-foreground">
                  Sobra no fim do mês
                </p>
                {/* Ícone + valor: o sinal nunca é comunicado só pela cor. */}
                <p className={`text-lg font-bold tabular-nums inline-flex items-center gap-1 ${
                  projecao.projetado >= 0 ? 'text-foreground' : 'text-red-500'
                }`}>
                  {projecao.projetado < 0 && <ArrowDownRight size={15} />}
                  {projecao.aproximado ? '≈ ' : ''}{fmt(projecao.projetado)}
                </p>
              </div>

              <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                {projecao.projetado < 0
                  ? 'Do jeito que está, o mês fecha no vermelho. Dá tempo de ajustar.'
                  : 'Conta só o que ainda não venceu — o que já passou está dentro do saldo de hoje.'}
                {projecao.aproximado && ' Tem conta de valor variável, então o número é uma estimativa.'}
              </p>
            </div>
          )}
        </div>
      )}

      </div>
      )}{/* fim do conteúdo recolhível */}
    </section>
  );
}

// Uma linha da conta do saldo projetado (rótulo à esquerda, valor à direita).
function LinhaConta({ icone, rotulo, valor, dica, cor }: {
  icone: React.ReactNode; rotulo: string; valor: string; dica?: string; cor?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[12px] text-muted-foreground inline-flex items-center gap-1.5 min-w-0">
        <span className="text-muted-foreground/70 shrink-0">{icone}</span>
        <span className="truncate">{rotulo}</span>
        {dica && <span className="hidden sm:inline text-[11px] text-muted-foreground/60 truncate">· {dica}</span>}
      </dt>
      <dd className={`text-[13px] font-semibold tabular-nums shrink-0 ${cor || 'text-foreground'}`}>{valor}</dd>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Linha de uma recorrência (gasto ou receita, fixa ou variável)
// ─────────────────────────────────────────────────────────────
function Linha({
  item, idx, confirmando, removendo, onPedir, onCancelar, onEditar, onModo, pago, lancado, valorReal, pulado, onPularMes, onDespularMes, progresso,
  sugCat, onAceitarCat, onIgnorarCat, jaPassou, foraDoMes: fora,
  podeAntecipar, emAntecipar, ocupadoAntecipar, erroAntecipar, onPedirAntecipar, onAntecipar,
  contasDaBaixa,
}: {
  /** Contas de débito oferecidas na confirmação (`banco` = Open Finance). */
  contasDaBaixa?:    { nome: string; banco: boolean }[];
  /** Oferece "Já recebi / Já paguei" (ocorrência deste mês, antes do dia). */
  podeAntecipar?:    boolean;
  /** A confirmação da antecipação está aberta nesta linha. */
  emAntecipar?:      boolean;
  ocupadoAntecipar?: boolean;
  erroAntecipar?:    string | null;
  onPedirAntecipar?: (abrir: boolean) => void;
  /** `conta`: string = conta escolhida; null = sem descontar de conta nenhuma. */
  onAntecipar?:      (conta?: string | null) => void;
  /** A conta não cai neste mês (criada depois do dia, anual de outro mês ou
   *  encerrada): no lugar de "venceu" e "Pular mês", diz quando é a próxima.
   *  Ver `foraDoMes` em lib/frequencia-recorrencia.ts. */
  foraDoMes?:  ReturnType<typeof foraDoMes>;
  /** Vencimento já passou neste mês? Só muda a APRESENTAÇÃO — a conta segue
   *  igual, e o "Total previsto" continua sendo o custo do mês inteiro. */
  jaPassou?:   boolean;
  /** Esta ocorrência já foi paga neste mês (existe transação com
   *  `recorrencia_id` + `competencia`). Só muda a APRESENTAÇÃO; quem tira
   *  do total é `totalGastos` lá em cima. */
  pago?:       boolean;
  /** A previsão deste mês já virou lançamento, mas AINDA NÃO FOI PAGA. */
  lancado?:    boolean;
  /** Valor do lançamento real, quando existe. */
  valorReal?:  number | null;
  /** Conta de várias vezes no mês: quanto já foi pago do total e a próxima vez. */
  progresso?:  ResumoVezes | null;
  /** Ocorrência pulada neste mês (ajuste `pulado`). */
  pulado?:     boolean;
  onPularMes:  (id: string) => void;
  /** Desfaz o "só este mês" — a ocorrência volta a ser prevista. */
  onDespularMes?: (id: string) => void;
  item:        Recorrencia;
  idx:         number;
  confirmando: string | null;
  removendo:   string | null;
  onPedir:     (id: string | null) => void;
  onCancelar:  (id: string) => void;
  onEditar:    () => void;
  onModo:      (id: string, patch: { modo_lancamento?: ModoLancamento; lembrete?: boolean }) => void;
  sugCat?:     SugestaoCategoriaFixa;
  onAceitarCat: (s: SugestaoCategoriaFixa) => void;
  onIgnorarCat: (id: string) => void;
}) {
  const fmtCru = useDinheiro();
  const [aberto, setAberto] = useState(false);
  // De qual conta saiu o pagamento, na confirmação. '' = nenhuma conta.
  // Começa na conta da própria conta fixa (o comportamento de sempre) quando
  // ela existe; senão, em "nenhuma" — nunca numa conta que a pessoa não citou.
  const contaPadrao = (contasDaBaixa || []).some((c) => c.nome === item.carteira) ? String(item.carteira) : '';
  const [contaBaixa, setContaBaixa] = useState<string>(contaPadrao);
  const contaBaixaEhBanco = (contasDaBaixa || []).some((c) => c.nome === contaBaixa && c.banco);
  const modo = item.modo_lancamento || 'lancar';
  const modoInfo = MODOS.find((m) => m.id === modo) || MODOS[0];
  // Conta conectada (23/12/2026): sem escolha de modo, é só lembrete.
  const itemConectado = !!item.carteira && (contasDaBaixa || []).some((c) => c.nome === item.carteira && c.banco);
  const querLembrete = item.lembrete !== false;
  const fmt = useFmt(fmtCru);
  const temaCategoria = useTemaCategoria();
  // Categoria primeiro; a descrição só quando a categoria é genérica ("Outros"
  // → "academia" ainda vira 💪). Ver `temaDeContaFixa`.
  const tema = temaDeContaFixa(temaCategoria, item.descricao, item.categoria);
  const emoji = tema.emoji;
  const ehGasto = item.tipo === 'Gasto';
  const regraVariavel = !!item.valor_variavel;
  // ⚠️ O VALOR DO LANÇAMENTO VENCE O DA REGRA — e tem de vencer AQUI também,
  // não só no total. Com o total somando R$ 2.051,68 e a linha exibindo os
  // R$ 1.962,78 da regra, as linhas não fechariam com o número do cabeçalho.
  const valorExibido = valorReal != null && Number.isFinite(valorReal) ? valorReal : item.valor;
  // Com valor real em mãos a estimativa deixa de ser estimativa: o "~" sai.
  const mostrarTil = regraVariavel && valorReal == null;
  const semEstimativa = mostrarTil && !(valorExibido > 0);
  const emConfirm = confirmando === item.id;
  const saindo = removendo === item.id;
  return (
    <li
      className="group transition-colors hover:bg-muted/30 animate-fade-in"
      // Já vencido fica levemente recuado (0.65) — o suficiente pra o olho ir
      // primeiro no que falta, sem sumir: a linha continua clicável e editável.
      style={{ animationDelay: `${Math.min(idx * 40, 240)}ms`,
               opacity: saindo ? 0.5 : (jaPassou ? 0.65 : undefined) }}
    >
    {/* ── Layout em 3 faixas ────────────────────────────────────────────────
        Antes era UMA linha com 8 elementos disputando espaço (ícone, título,
        chip de dia, conta, valor, chip de modo, editar, excluir). Em 375px a
        coluna do meio sobrava com ~130px: o nome da conta virava "Mercado …" e
        o chip de modo quebrava em duas linhas ("Não / lançar"), que é a bagunça
        que o usuário reportou.

        Agora cada faixa tem um trabalho:
          1. identidade + valor  → o que a pessoa lê primeiro, lado a lado
          2. metadados           → dia e conta, com espaço pra caber inteiros
          3. controles           → modo à esquerda, ações à direita

        Vale nos dois tamanhos de tela de propósito: manter dois layouts
        diferentes é o tipo de coisa que volta a desalinhar na próxima mexida. */}
    <div className="px-3 sm:px-6 py-2.5 sm:py-3">
      <div className="flex items-start gap-2.5 sm:gap-3">
        {/* ⚠️ O ícone encolhe SÓ no mobile via `scale`, não por prop: o
            `CategoriaIcon` recebe um número e não aceita breakpoint. A caixa
            externa acompanha (w-[32px]) pra não sobrar buraco ao lado. */}
        <div className="w-[32px] sm:w-[38px] flex-shrink-0">
          <div className="scale-[0.842] sm:scale-100 origin-top-left">
            <CategoriaIcon nome={item.descricao} icone={emoji} size={38} bg={tema.bg} color={tema.color} rounded="rounded-xl" />
          </div>
        </div>

        <div className="flex-1 min-w-0">
          {/* ─── FAIXA 1: nome · "já passou" ······ valor ────────────────
              ⚠️ `items-center`, NÃO `items-start`: o chip tem padding próprio e
              o nome tem line-height; encostados no topo eles nunca alinham — foi
              a causa do desalinhamento que aparecia só em alguns itens.

              O SÍMBOLO DO MODO SAIU DAQUI a pedido: lançar/prever/não lançar só
              aparecem na edição. O estado deixa de ser visível de relance, o que
              é uma troca consciente por uma linha mais limpa.

              No lugar dele entrou o "já passou", que responde a pergunta que a
              pessoa realmente faz ao correr o olho pela lista: isso ainda vem ou
              já foi? Fica menor que o nome de propósito — é qualificador, não
              título. */}
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <p className="min-w-0 truncate text-[12.5px] sm:text-sm font-medium text-foreground leading-none">
                {item.descricao}
              </p>
              {/* Ícone + TEXTO no desktop, nunca só a cor — quem não distingue
                  tons precisa LER que já passou. No mobile fica só o ✓, com
                  `aria-label` mantendo o nome acessível. */}
              {jaPassou && !pago && (
                /* ⚠️ ERA UM ✓ VERDE — IGUALZINHO AO DE "pago" LOGO ABAIXO, e
                   foi exatamente isso que um cliente relatou: "os previstos do
                   mês aparecem como pago, ou já passou. Não está fazendo muito
                   sentido". Dois estados opostos ("já saiu da conta" × "venceu
                   e ninguém marcou") usavam o mesmo sinal visual.

                   Hoje é ÂMBAR com RELÓGIO: venceu é pendência, não conquista.
                   E some quando `pago` — os dois nunca mais aparecem juntos.

                   ⚠️ SEM CAIXA NO MOBILE: só o ícone. A pílula existia pra
                   segurar o texto; sem ele virava moldura de um ícone de 9px.
                   No desktop, onde o texto aparece, a caixa volta (`sm:`). O
                   nome acessível fica no aria-label — ícone não é rótulo. */
                <span className="flex-shrink-0 inline-flex items-center gap-0.5 sm:gap-1 rounded-md leading-none
                                 text-[9px] sm:text-[10px] font-medium text-amber-600 dark:text-amber-400
                                 sm:px-1.5 sm:py-px sm:bg-amber-500/[0.13]"
                      aria-label="venceu e não foi marcada como paga" title="venceu — marque se já pagou">
                  <Clock size={11} className="sm:w-[9px] sm:h-[9px]" /> <span className="hidden sm:inline">venceu</span>
                </span>
              )}
            </div>

            {semEstimativa ? (
              <p className="flex-shrink-0 text-[12.5px] sm:text-sm font-semibold tabular-nums inline-flex items-center gap-1 leading-none text-muted-foreground">
                <CircleDashed size={11} /> a definir
              </p>
            ) : (
              <p className={`flex-shrink-0 text-[12.5px] sm:text-sm font-bold tabular-nums inline-flex items-center gap-0.5 leading-none ${ehGasto ? 'text-red-500' : 'text-emerald-500'}`}>
                {ehGasto ? <ArrowDownRight size={11} /> : <ArrowUpRight size={11} />}
                {mostrarTil ? '~' : ''}{fmt(valorExibido)}
              </p>
            )}
          </div>

          {/* ─── FAIXA 2: dia · conta ······ editar · excluir ─────────────────
              As ações vivem AQUI, na escala dos metadados, e não na faixa do
              valor: ao lado de um número em vermelho e negrito, dois ícones de
              14px disputavam a atenção com o que a pessoa veio ler. Aqui elas
              ficam à mão e em segundo plano, que é o peso certo pra "editar". */}
          <div className="flex items-center gap-1 sm:gap-1.5 mt-1 text-[10px] sm:text-xs text-muted-foreground">
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 flex-wrap">
              <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1.5 py-px sm:py-0.5 rounded-md bg-muted/60 font-medium tabular-nums">
                <Calendar size={9} /> {variasNoMes(item) ? descreveQuando(item) : `dia ${item.dia_vencimento}`}
              </span>
              {/* "estimado" REMOVIDO a pedido. O "~" na frente do valor já
                  marca que é estimativa, e o cabeçalho da seção diz "você
                  confirma no dia" — o chip repetia a mesma informação uma
                  terceira vez. */}
              {/* Não cai neste mês: diz quando cai, sem "venceu" nem botões. */}
              {fora && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-px sm:py-0.5 rounded-md font-medium bg-muted/60 tabular-nums">
                  {fora.tipo === 'encerrada'
                    ? 'encerrada'
                    : `${fora.tipo === 'comeca' ? 'começa em' : 'próxima em'} ${fora.data!.slice(8, 10)}/${fora.data!.slice(5, 7)}`}
                </span>
              )}
              {pago && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-px sm:py-0.5 rounded-md font-semibold
                                 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <Check size={9} /> {ehGasto ? 'pago' : 'recebido'}
                </span>
              )}
              {/* Várias vezes no mês com parte paga: "R$ 40 de R$ 80 pagos". */}
              {!pago && progresso && progresso.pago > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-px sm:py-0.5 rounded-md font-semibold tabular-nums
                                 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <Check size={9} /> {fmtCru(progresso.pago)} de {fmtCru(progresso.total)} {ehGasto ? 'pagos' : 'recebidos'}
                </span>
              )}
              {/* ⚠️ NÃO É VERDE E NÃO DIZ "PAGO". Esta conta tem lançamento no
                  mês mas segue em aberto — era ela que aparecia como paga e fez
                  o cliente escrever "aparecem pagos sendo que nem paguei nada
                  ainda". O rótulo afirma só o que se sabe: o lançamento existe. */}
              {lancado && !pago && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-px sm:py-0.5 rounded-md font-semibold
                                 bg-amber-500/12 text-amber-700 dark:text-amber-400"
                      title="O lançamento deste mês já existe e ainda está em aberto — não foi pago.">
                  <Clock size={11} className="sm:w-[9px] sm:h-[9px]" /> a pagar
                </span>
              )}
              {pulado && !pago && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-px sm:py-0.5 rounded-md font-semibold
                                 bg-muted text-muted-foreground">
                  pulado este mês
                  {onDespularMes && (
                    <button
                      type="button"
                      onClick={() => onDespularMes(item.id)}
                      disabled={saindo}
                      className="ml-1 underline underline-offset-2 font-semibold text-primary hover:opacity-80 -my-2 py-2"
                      aria-label={`Voltar a prever ${item.descricao} este mês`}
                    >
                      desfazer
                    </button>
                  )}
                </span>
              )}
              {item.carteira && <span className="truncate">· {item.carteira}</span>}
              {/* Visível SEMPRE (não só no hover): no celular não existe hover,
                  e é justamente lá que a pessoa vê o vale cair antes. */}
              {podeAntecipar && !emAntecipar && !emConfirm && (
                <button
                  type="button"
                  onClick={() => onPedirAntecipar?.(true)}
                  // ⚠️ ESTE BOTÃO ERA LIDO COMO SELO, e o cliente reportou duas
                  // vezes "aparecem pagos sendo que nem paguei". Ele tinha
                  // `<Check/>` + fundo verde translúcido + "Já paguei" — ou seja,
                  // o MESMO desenho do selo de estado "✓ pago" que fica na linha
                  // ao lado, e um texto que em português é AFIRMAÇÃO na primeira
                  // pessoa. Três coisas mudaram juntas, porque qualquer uma
                  // sozinha deixava a leitura ambígua:
                  //   · `Circle` vazio no lugar do `Check` — check é o símbolo de
                  //     concluído, e era ele que dizia "já está pago";
                  //   · BORDA em vez de fundo preenchido — chip preenchido lê
                  //     como status, botão com contorno lê como ação;
                  //   · "Marcar pago", imperativo, no lugar de "Já paguei".
                  // Regra `read-only-distinction` da skill ui-ux-pro-max, e a
                  // mesma lição do olho de ocultar valores: o ícone mostra o
                  // ESTADO; o que o clique faz vai no rótulo.
                  //
                  // `-my-2 py-2` dá alvo de toque maior sem engordar a linha.
                  className="inline-flex items-center gap-1 px-2 py-2 -my-2 sm:py-1 sm:-my-1 rounded-md font-semibold
                             border border-primary/40 text-primary bg-transparent
                             hover:bg-primary/10 transition-colors active:scale-[0.97]"
                  aria-label={progresso?.proxima
                    ? `Marcar ${item.descricao} de ${progresso.proxima.slice(8, 10)}/${progresso.proxima.slice(5, 7)} como ${ehGasto ? 'paga' : 'recebida'}`
                    : `Marcar ${item.descricao} como ${ehGasto ? 'paga' : 'recebida'} neste mês`}
                >
                  <Circle size={9} /> {ehGasto ? 'Marcar pago' : 'Marcar recebido'}
                  {progresso?.proxima ? <span className="font-medium tabular-nums">{` ${progresso.proxima.slice(8, 10)}/${progresso.proxima.slice(5, 7)}`}</span> : null}
                </button>
              )}
              {/* "Pular mês" à vista (pedido do dono, dez/2026): antes só existia
                  escondido dentro do "excluir" ("Só este mês"). Pular = a conta
                  não acontece neste mês e a Sora não lança nada dela. */}
              {!pago && !pulado && !fora && !emAntecipar && !emConfirm && (
                <button
                  type="button"
                  onClick={() => onPularMes(item.id)}
                  disabled={removendo === item.id}
                  className="inline-flex items-center gap-1 px-2 py-2 -my-2 sm:py-1 sm:-my-1 rounded-md font-semibold
                             text-muted-foreground hover:text-foreground hover:bg-muted transition-colors active:scale-[0.97] disabled:opacity-60"
                  aria-label={`Pular ${item.descricao} neste mês: não acontece e a Sora não lança nada`}
                  title="Não acontece neste mês: sai da previsão e a Sora não lança nada"
                >
                  {removendo === item.id ? <Loader2 size={9} className="animate-spin" /> : <SkipForward size={9} />} Pular mês
                </button>
              )}
            </div>

            {emConfirm ? (
              <div className="flex items-center gap-1 flex-shrink-0">
                {/* ⚠️ DUAS SAÍDAS, e a de menos estrago vem PRIMEIRO. Antes
                    só existia "Cancelar", que apaga a recorrência inteira —
                    quem só queria tirar a conta DESTE mês não tinha opção e
                    perdia todos os meses seguintes. */}
                <button
                  onClick={() => onPularMes(item.id)}
                  disabled={saindo}
                  className="h-6 px-2 rounded-md bg-muted text-foreground text-[10px] font-semibold flex items-center gap-1 hover:bg-muted/70 transition-colors"
                  aria-label={`Tirar ${item.descricao} só deste mês`}
                >
                  {saindo ? <Loader2 size={11} className="animate-spin" /> : null} Só este mês
                </button>
                <button
                  onClick={() => onCancelar(item.id)}
                  disabled={saindo}
                  className="h-6 px-2 rounded-md bg-red-500 text-white text-[10px] font-semibold flex items-center gap-1 hover:bg-red-600 transition-colors"
                  aria-label={`Apagar ${item.descricao} de todos os meses`}
                >
                  {saindo ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Todos os meses
                </button>
                <button
                  onClick={() => onPedir(null)}
                  className="h-6 w-6 rounded-md bg-muted/60 hover:bg-muted text-muted-foreground flex items-center justify-center transition-colors"
                  aria-label="Voltar"
                >
                  <X size={12} />
                </button>
              </div>
            ) : (
              /* ⚠️ `-my-2 py-2` devolve os 40px de alvo tocável que o ícone de
                 12px não tem sozinho. O botão parece pequeno; a área não é. */
              <div className="flex items-center gap-0.5 flex-shrink-0 -my-2 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100">
                <button
                  onClick={onEditar}
                  className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  aria-label={`Editar ${item.descricao}`}
                  title="Editar"
                >
                  <Pencil className="w-[11px] h-[11px] sm:w-3 sm:h-3" />
                </button>
                <button
                  onClick={() => onPedir(item.id)}
                  className="p-2 rounded-md text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors"
                  aria-label={`Cancelar ${item.descricao}`}
                  title="Cancelar"
                >
                  <Trash2 className="w-[11px] h-[11px] sm:w-3 sm:h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Confirmação do "Já recebi / Já paguei": diz O QUE vai acontecer
              (valor, data e conta) antes de mexer no saldo. */}
          {emAntecipar && (
            <div className="mt-2 p-2.5 rounded-xl bg-primary/[0.07] border border-primary/20 space-y-2 animate-fade-in">
              <p className="text-[11.5px] sm:text-xs text-foreground leading-snug">
                {ehGasto ? 'Registrar o pagamento de ' : 'Registrar o recebimento de '}
                <strong className="font-semibold tabular-nums">{fmt(item.valor)}</strong> hoje?
              </p>
              {/* ⚠️ DE ONDE SAIU (nov/2026). Antes a baixa SEMPRE descontava da
                  conta da conta fixa — quem pagou por fora, ou só controla o
                  saldo pelo extrato do banco, não tinha como marcar sem
                  bagunçar o saldo. "Nenhuma conta" registra o pagamento (conta
                  como despesa do mês e sai da previsão) sem mexer em saldo. */}
              <label className="block text-[11px] font-medium text-muted-foreground">
                {ehGasto ? 'Saiu de' : 'Entrou em'}
                <select
                  value={contaBaixa}
                  onChange={(e) => setContaBaixa(e.target.value)}
                  disabled={ocupadoAntecipar}
                  className="mt-1 w-full h-10 px-2.5 rounded-lg bg-background border border-border/60 text-[13px] text-foreground"
                >
                  <option value="">{ehGasto ? 'Não descontar de nenhuma conta' : 'Não somar em nenhuma conta'}</option>
                  {(contasDaBaixa || []).map((c) => (
                    <option key={c.nome} value={c.nome}>{c.nome}{c.banco ? ' (banco conectado)' : ''}</option>
                  ))}
                </select>
              </label>
              <p className="text-[10.5px] text-muted-foreground leading-snug">
                {!contaBaixa
                  ? `Fica registrada como ${ehGasto ? 'paga' : 'recebida'} neste mês, sem mexer no saldo de nenhuma conta.`
                  : contaBaixaEhBanco
                    ? `A Sora só marca este mês como ${ehGasto ? 'pago' : 'recebido'}: o lançamento chega sozinho pelo banco.`
                    : `${ehGasto ? 'Sai do' : 'Entra no'} saldo de ${contaBaixa} agora.`}
                {' '}Não é lançada de novo no dia {item.dia_vencimento}.
              </p>
              {erroAntecipar && (
                <p role="alert" className="text-[11px] font-medium text-red-600 dark:text-red-400">{erroAntecipar}</p>
              )}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAntecipar?.(contaBaixa || null)}
                  disabled={ocupadoAntecipar}
                  className="h-9 px-3 rounded-lg bg-primary text-white text-xs font-semibold inline-flex items-center gap-1.5
                             hover:opacity-90 disabled:opacity-60 transition-opacity active:scale-[0.98]"
                >
                  {ocupadoAntecipar ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                  {ehGasto ? 'Confirmar pagamento' : 'Confirmar recebimento'}
                </button>
                <button
                  type="button"
                  onClick={() => onPedirAntecipar?.(false)}
                  disabled={ocupadoAntecipar}
                  className="h-9 px-3 rounded-lg bg-muted/70 text-foreground text-xs font-semibold hover:bg-muted transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* 3. Pílula com o rótulo por extenso — SÓ com o painel aberto.
              Fechado, quem mostra o estado é o símbolo lá em cima, e esta faixa
              inteira deixa de existir. */}
          {aberto && (
          <div className="flex items-center gap-2 mt-1.5 sm:mt-2">
            <button
              type="button"
              onClick={() => setAberto((v) => !v)}
              aria-expanded={aberto}
              aria-label={`Fechar opções de lançamento de ${item.descricao}`}
              className={`inline-flex items-center gap-1 pl-2 pr-1.5 sm:pl-2.5 sm:pr-2 h-8 sm:h-9
                          rounded-lg text-[10px] sm:text-[11px] font-semibold
                          whitespace-nowrap flex-shrink-0 transition-colors active:scale-[0.98] ${
                modo === 'nao_lancar'
                  ? 'bg-muted/70 text-muted-foreground hover:bg-muted'
                  : modo === 'prever'
                    ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20'
                    : 'bg-primary/12 text-primary hover:bg-primary/20'
              }`}
            >
              {modo === 'nao_lancar' ? <CircleDashed size={10} /> : modo === 'prever' ? <Link2 size={10} /> : <Bell size={10} />}
              {modoInfo.label}
              <ChevronDown size={12} className="rotate-180" />
            </button>
          </div>
          )}
        </div>{/* fim coluna de conteúdo */}
      </div>{/* fim linha ícone + conteúdo */}
    </div>

    {/* Sugestão de categoria pra conta fixa que ficou em "Outros". A ORIGEM
        vem escrita: "você categorizou assim 5 de 5 vezes" pesa diferente de
        "pelo nome da conta", e quem aceita com 1 clique merece saber a
        diferença. Nunca aplica sozinha — categoria mexe em relatório,
        limite e Wrapped. */}
    {sugCat && (
      <div className="mx-4 sm:mx-6 mb-3 -mt-1 flex flex-wrap items-center gap-2 px-3 py-2.5 rounded-xl
                      bg-primary/[0.07] border border-primary/20 animate-fade-in">
        <Sparkles size={14} className="text-primary flex-shrink-0" />
        <p className="text-xs text-foreground flex-1 min-w-0">
          Categorizar como <strong className="font-semibold">{nomeCategoria(sugCat.sugerida)}</strong>?
          <span className="text-muted-foreground"> — {sugCat.motivo}</span>
        </p>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => onAceitarCat(sugCat)}
            className="h-9 px-3 rounded-lg bg-primary text-white text-xs font-semibold
                       hover:opacity-90 transition-opacity active:scale-[0.98]"
          >
            Aplicar
          </button>
          <button
            type="button"
            onClick={() => onIgnorarCat(sugCat.id)}
            className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-muted-foreground
                       hover:bg-muted transition-colors"
            aria-label={`Ignorar sugestão para ${item.descricao}`}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    )}

    {/* Controles do vencimento. Anima a altura com grid 0fr→1fr (sem
        max-height mágico) — mesmo padrão dos chips do hero do dashboard. */}
    <div className="grid transition-all duration-300 ease-out px-4 sm:px-6"
         style={{ gridTemplateRows: aberto ? '1fr' : '0fr', opacity: aberto ? 1 : 0 }}>
      <div className="overflow-hidden">
        {aberto && (
          <div className="pb-3 pt-0.5 space-y-2.5 animate-fade-in">
            <div>
              {itemConectado ? (
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {AJUDA_CONTA_CONECTADA(String(item.carteira), item.tipo === 'Recebimento')}
                </p>
              ) : (<>
              <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground mb-1.5">
                No dia {item.dia_vencimento}, a Sora deve:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {modosOferecidos(modo).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onModo(item.id, { modo_lancamento: m.id })}
                    aria-pressed={modo === m.id}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all active:scale-[0.98] ${
                      modo === m.id
                        ? 'bg-primary text-white shadow-glow-sm'
                        : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">{modoInfo.ajuda}</p>
              </>)}
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={querLembrete}
              onClick={() => onModo(item.id, { lembrete: !querLembrete })}
              className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-muted/40
                         hover:bg-muted/70 transition-colors active:scale-[0.99]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-foreground">
                <Bell size={13} className="text-muted-foreground" />
                Lembrar no WhatsApp
              </span>
              <span className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${
                querLembrete ? 'bg-primary' : 'bg-muted-foreground/30'
              }`}>
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                  querLembrete ? 'left-[1.125rem]' : 'left-0.5'
                }`} />
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
    </li>
  );
}

// ⚠️ O `AddForm` que morava AQUI virou `components/previstos/FormRecorrencia`.
// Ele agora é usado pela aba Previstos também, e manter uma cópia em cada
// tela garantiria que as duas passassem a salvar campos diferentes — um bug
// que ninguém reporta, só sente ('criei pelo outro lugar e não ficou igual').

// ─────────────────────────────────────────────────────────────
// Linha de uma DÍVIDA no card de previstos.
//
// Mesmo desenho de 3 faixas da Linha de recorrência (título+valor / meta /
// ação), pra as duas listas não parecerem componentes de telas diferentes.
// A diferença é o que ela NÃO tem: sem editar, sem modo de lançamento, sem
// excluir. A única ação é sair da previsão.
// ─────────────────────────────────────────────────────────────
// Linha de uma FATURA de cartão no card de previstos.
// Espelha a LinhaDivida: leitura + a única ação de tirar da previsão.
function LinhaCartao({ fatura, idx, mexendo, onTirar }: {
  fatura: FaturaPrevista;
  idx: number;
  mexendo: boolean;
  onTirar: () => void;
}) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  const dia = String(fatura.venc || '').slice(8, 10);
  return (
    <li className="group flex items-center gap-2.5 sm:gap-3 px-3 sm:px-6 py-2.5 sm:py-3 transition-colors hover:bg-muted/30 animate-fade-in"
        style={{ animationDelay: `${Math.min(idx * 40, 240)}ms`, opacity: mexendo ? 0.5 : undefined }}>
      {/* ⚠️ MESMA ESCALA DAS OUTRAS LINHAS. Esta usava ícone de 36px, nome em
          `text-sm font-semibold` e valor em `text-sm` — enquanto gasto fixo e
          dívida usam 32px e `text-[12.5px] font-medium`. Lado a lado no mesmo
          card, o cartão parecia de outra tela. */}
      {/* ⚠️ ICONE OFICIAL DO BANCO, nao a carteira generica. `CategoriaIcon`
          casa o nome da carteira com o catalogo de marcas (`marcaDe`), entao
          "Nubank Ultravioleta" acha /brands/nubank.png. Era a mesma logica que
          as outras linhas ja usavam — so esta ficou com o icone roxo padrao,
          e por isso o cartao nao parecia do mesmo banco que a conta logo acima.
          Sem marca conhecida, o proprio CategoriaIcon cai no emoji de carteira. */}
      <div className="w-[32px] sm:w-[38px] flex-shrink-0">
        <div className="scale-[0.842] sm:scale-100 origin-top-left">
          <CategoriaIcon nome={fatura.nome} icone="💳" size={38}
            bg="color-mix(in srgb, #8b5cf6 13%, transparent)" color="#8b5cf6" rounded="rounded-xl" />
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="min-w-0 truncate text-[12.5px] sm:text-sm font-medium text-foreground leading-none">
            {fatura.nome}
          </p>
          <span className="flex-shrink-0 text-[12.5px] sm:text-sm font-bold tabular-nums text-foreground ml-auto leading-none">
            {fmt(valorNoPrevisto(fatura))}
          </span>
        </div>

        {/* A ação vive na MESMA linha de "Fatura · vence dia 10" e no tamanho
            dela — igual às linhas de gasto fixo. `-my-2 p-2` devolve os 40px de
            alvo tocável que um ícone de 11px não tem sozinho. */}
        <div className="flex items-center gap-1.5 mt-1 text-[10px] sm:text-xs text-muted-foreground">
          <span className="flex-1 min-w-0 truncate">{usaMinhaParte(fatura) ? 'Sua parte da fatura' : 'Fatura'}{dia ? ` · vence dia ${dia}` : ''}</span>
          {/* ⚠️ VISÍVEL E COM RÓTULO (nov/2026). Era um olho de 11px sem texto
              que, no computador, só aparecia com o mouse em cima — o dono pediu
              "a opção de desconsiderar a fatura" sem saber que ela existia. */}
          <button
            onClick={onTirar}
            disabled={mexendo}
            title="Não contar esta fatura nos previstos do mês"
            aria-label={`Não considerar a fatura do ${fatura.nome} nos previstos`}
            className="flex-shrink-0 -my-2 inline-flex items-center gap-1 px-2 py-2 sm:py-1 rounded-md font-semibold
                       border border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/60
                       transition-colors disabled:opacity-50"
          >
            {mexendo
              ? <Loader2 className="w-[11px] h-[11px] sm:w-3 sm:h-3 animate-spin" />
              : <EyeOff className="w-[11px] h-[11px] sm:w-3 sm:h-3" />}
            Não considerar
          </button>
        </div>
      </div>
    </li>
  );
}

// ⚠️ `onTirar` segue na assinatura de propósito. O botão "Não contar aqui" saiu
// da TELA a pedido, mas `tirarDosPrevistos` continua sendo o único caminho pra
// excluir uma dívida da previsão SEM apagá-la — arrancar o prop junto obrigaria
// a reescrever o fluxo caso o botão volte.
function LinhaDivida({
  divida, idx, saindo, onTirar,
}: { divida: any; idx: number; saindo: boolean; onTirar?: () => void }) {
  const fmtCru = useDinheiro();
  const fmt = useFmt(fmtCru);
  const temaCategoria = useTemaCategoria();
  void onTirar;
  const parcelas = Number(divida.parcelas_total) || 0;
  const pagas    = Number(divida.parcelas_pagas) || 0;
  const restantes = Math.max(0, parcelas - pagas);
  const tema = temaCategoria(divida.titulo);

  return (
    <li
      className="group transition-colors hover:bg-muted/30 animate-fade-in"
      style={{ animationDelay: `${Math.min(idx * 40, 240)}ms`, opacity: saindo ? 0.5 : undefined }}
    >
      <div className="px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="flex items-start gap-2.5 sm:gap-3">
          {/* ⚠️ MESMO WRAPPER DE ESCALA DAS OUTRAS LINHAS. Esta ficou pra tras
              na compactacao e seguia com o icone cheio (38px), o que a fazia
              parecer maior que gasto fixo e cartao no mesmo card. */}
          <div className="w-[32px] sm:w-[38px] flex-shrink-0">
            <div className="scale-[0.842] sm:scale-100 origin-top-left">
              <CategoriaIcon nome={divida.titulo} icone="💳" size={38}
                bg="#ef444418" color="#ef4444" rounded="rounded-xl" />
            </div>
          </div>

          <div className="flex-1 min-w-0">
            {/* 1. Título + valor da parcela */}
            <div className="flex items-center gap-1.5">
              <p className="flex-1 min-w-0 truncate text-[12.5px] sm:text-sm font-medium text-foreground leading-none">{divida.titulo}</p>
              <p className="flex-shrink-0 text-[13px] sm:text-sm font-bold tabular-nums inline-flex items-center gap-0.5 text-red-500">
                <ArrowDownRight size={12} />{fmt(divida.valor_parcela)}
              </p>
            </div>

            {/* 2. Quando vence, quanto falta, pra quem — e as ações, na MESMA
                escala dos metadados (igual às linhas de gasto fixo). */}
            <div className="flex items-center gap-1 sm:gap-1.5 mt-1 text-[10px] sm:text-xs text-muted-foreground">
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 flex-wrap">
              {divida.dia_vencimento && (
                <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1.5 py-px sm:py-0.5 rounded-md bg-muted/60 font-medium tabular-nums">
                  <Calendar size={9} /> dia {divida.dia_vencimento}
                </span>
              )}
              {parcelas > 0 && (
                <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1.5 py-px sm:py-0.5 rounded-md bg-muted/60 font-medium tabular-nums">
                  {restantes}/{parcelas}
                </span>
              )}
                {divida.credor && <span className="truncate">· {divida.credor}</span>}
              </div>

              {/* ⚠️ DÍVIDA NÃO SE EDITA NEM SE APAGA AQUI. Estes dois ícones
                  LEVAM pra aba Dívidas, que é a dona do registro — apagar por
                  aqui seria destruir parcelas, histórico de pagamento e foto a
                  partir de um card de previsão, que existe só pra somar o mês.
                  Por isso são <a>, não <button>: o alvo é uma NAVEGAÇÃO, e
                  precisa se comportar como link (abrir em nova aba, mostrar o
                  destino na barra de status). O `title` diz pra onde vai. */}
              <div className="flex items-center gap-0.5 flex-shrink-0 -my-2 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100">
                <a
                  href="/dividas"
                  className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  aria-label={`Editar ${divida.titulo} na aba Dívidas`}
                  title="Editar na aba Dívidas"
                >
                  <Pencil className="w-[11px] h-[11px] sm:w-3 sm:h-3" />
                </a>
                <a
                  href="/dividas"
                  className="p-2 rounded-md text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors"
                  aria-label={`Excluir ${divida.titulo} na aba Dívidas`}
                  title="Excluir na aba Dívidas"
                >
                  <Trash2 className="w-[11px] h-[11px] sm:w-3 sm:h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}
