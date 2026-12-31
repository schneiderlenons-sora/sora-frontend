import type { AnexoAgenda } from '@/components/agenda/AnexosCompromisso';
import type { Aula, Modulo, ModuloNovo, Resumo } from './conteudo-curso';
import type { Bloco, Pagina, PaginaItem } from '@/lib/paginas';
import type { DonoSub, Rascunho, Subtarefa } from '@/lib/subtarefas';
import type { Mudada, ResultadoDesfazer, ResultadoLote } from '@/lib/tarefasLote';
import type { EstadoPressao } from '@/lib/pressao';
import type { EstadoCiclo, ConfigCiclo, DiaCiclo, Sintoma, Cuidado } from '@/lib/saude-diario';
import type { BemEstar } from '@/lib/bem-estar';
import { supabase } from '@/lib/supabase';
import type { Empresa, MembroEmpresa, ConviteEmpresa } from '@/lib/empresas';
import type {
  Lancamento, ContaNegocio, CentroCusto, IndicadoresNegocio,
  ClienteNegocio, ClienteFicha, ProdutoNegocio, VendaNegocio,
  ItemEstoque, ResumoEstoque, FornecedorNegocio, CompraNegocio, ContaBancoDisponivel,
  TipoLancamento,
} from '@/lib/lancamentos';
import type { CategoriaPropria } from '@/lib/categorias-negocio';
import type { RegistroPeso } from '@/lib/peso';
import type { MetaVida, OpcoesMetaVida, TipoMetaVida } from '@/lib/metas-vida';
import type { AreaMapa, FormatoQuadro, FotoMapa, MapaSonhos, ModoMapa, Moldura, OpcoesMapa, PosicaoQuadro, Recorte, TextoQuadro } from '@/lib/mapa-sonhos';
import type { Funcionario } from '@/lib/funcionarios';
import type { Frequencia } from '@/lib/frequencia-recorrencia';
import type { DivisaoPedido, AcertoDivisao, PessoaDividida } from '@/lib/divisao';

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export type GoogleAgendaOpcoes = { consultas: boolean; tarefas: boolean; aniversarios: boolean; contas: boolean; valores: boolean };
export type GoogleAgendaStatus = {
  disponivel: boolean; conectado?: boolean; status?: 'ativa' | 'reconectar' | 'sem_calendario' | null;
  email?: string | null; opcoes?: GoogleAgendaOpcoes; ultima_sync?: string | null;
  /** Só no Outlook (migration 243): cada conta Microsoft conectada. */
  contas?: AgendaConta[]; max_contas?: number;
};
export type AgendaConta = { id: string; email: string | null; status: 'ativa' | 'reconectar' | 'sem_calendario'; ultima_sync: string | null };

/**
 * Query string a partir de um objeto, DESCARTANDO chave sem valor.
 *
 * ⚠️ `new URLSearchParams({ criado_por: undefined })` NÃO pula a chave: ela
 * vira a STRING `"undefined"`. E aí o backend, que testa `if (criado_por)`,
 * recebe algo truthy e filtra por isso.
 *
 * Bug real: a aba Relatórios manda `criado_por: undefined` quando o filtro de
 * membro está em "todos" — que é o padrão. Virava
 * `?criado_por=undefined`, o Postgres respondia
 * `invalid input syntax for type uuid: "undefined"` e a rota devolvia ZERO
 * transações. Resultado na tela: "Lançamentos pendentes" sempre vazio, e o
 * gráfico de frequência diária idem, para TODO usuário que não escolheu um
 * membro. Medido: 141 transações no mês viravam 0.
 */
function qs(params?: Record<string, unknown> | null): string {
  if (!params) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    p.set(k, String(v));
  }
  return p.toString();
}

// Faz chamadas ao backend com tratamento de erro centralizado.
// Autentica com o JWT da sessão do Supabase (Authorization: Bearer) — o
// backend valida e amarra o request ao próprio usuário.
export type ConsultorSaldo = {
  total: number; do_plano: number; comprados: number; mensal: number;
  /** Média de créditos por mensagem da pessoa (1 sem histórico). */
  media: number;
  /** Quantas mensagens o saldo rende, pela média. */
  rende: number;
  vitalicio: boolean;
};
// Mudança que a Sora PROPÔS (migration 237): só acontece quando a pessoa confirma.
export type ConsultorAcao = {
  id: string;
  tipo: 'lancar' | 'editar_lancamento' | 'apagar_lancamento' | 'criar_meta';
  resumo: string;
  estado: 'pendente' | 'executando' | 'feita' | 'cancelada' | 'desfeita' | 'erro' | 'expirada';
  pode_desfazer?: boolean;
};
export type ConsultorMensagem = { id?: number | string; papel: 'pessoa' | 'sora'; texto: string; creditos?: number | null; acoes?: ConsultorAcao[] };
export type ConsultorEstado =
  | { liberado: false }
  | { liberado: true; liberando: true }
  | { liberado: true; liberando?: false; saldo: ConsultorSaldo; mensagens: ConsultorMensagem[] };

export interface ResumoSessaoTreino {
  duracao_min: number | null; volume_kg: number; series_feitas: number; exercicios: number;
  recordes: { exercicio_ref: string; exercicio_nome: string; tipo: 'carga' | 'reps'; valor: number; reps: number; antes: number }[];
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${BASE}${path}`;

  let token: string | null = null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    token = session?.access_token ?? null;
  } catch { /* sem sessão */ }

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (networkErr: any) {
    console.error('[api] Erro de rede:', { url, err: networkErr });
    throw new Error(`Falha de conexão com o servidor (${url}). Verifique se o backend está rodando.`);
  }

  if (!res.ok) {
    const raw = await res.text();
    let parsed: any = null;
    try { parsed = JSON.parse(raw); } catch { /* não era JSON */ }
    console.error('[api] HTTP', res.status, url, parsed ?? raw);
    const msg =
      parsed?.erro ||
      parsed?.error ||
      parsed?.message ||
      (typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, 300) : null) ||
      `Erro ${res.status}`;
    // Anexa status + corpo parseado pro chamador poder tratar casos específicos
    // (ex.: 409 'conta_com_transacoes' abre o modal de mover/excluir).
    const err: any = new Error(msg);
    err.status = res.status;
    err.body = parsed;
    throw err;
  }
  return res.json();
}

/** O que aconteceu com a divisão pedida junto com a criação da compra. */
export type ResultadoDivisao = { ok: boolean; erro?: string; codigo?: string; atualizadas?: number };

// Preferências da central de avisos (espelha /api/user/avisos no backend).
/** O que a Sora faz no vencimento de uma conta fixa (migration 112).
 *  `lancar` cria a transação paga · `prever` cria [Previsto] pra a cobrança do
 *  banco reconciliar · `nao_lancar` não cria nada (o card só soma o custo fixo). */
export type ModoLancamentoFixo = 'lancar' | 'prever' | 'nao_lancar';

/** Uma ponta de um par de lançamentos (ex.: transferência sugerida). */
export type ParConciliavelTx = {
  id: string; valor: number; tipo: string; observacao: string | null;
  categoria: string | null; carteira_nome: string | null; data: string;
  /** Só no lado manual: true = já lançado como PAGO (conta do banco). */
  pago?: boolean;
};

/** Cobrança do banco que parece pagar uma conta fixa (o 409 `cobranca_ja_chegou` do quitar). */
export type CobrancaProvavel = {
  id: string; data: string; valor: number; tipo: string; observacao: string | null;
  categoria: string | null; carteira_nome: string | null; motivo: 'nome' | 'valor' | 'categoria';
};

/** Regra aprendida do caixa da empresa: descrição parecida → categoria (migration 192). */
export type RegraNegocio = {
  id: string; termo: string; tipo: 'entrada' | 'saida' | null; categoria: string;
  created_at?: string; updated_at?: string;
};

/** Uma linha da planilha de parcelas do banco (`saldo` = saldo devedor depois dela). */
export interface ParcelaPlanilha { numero: number; vencimento: string; valor: number; saldo: number | null }

/** Débito do extrato que parece ter pago a parcela de uma dívida (GET /dividas/conciliacao). */
export type SugestaoBaixaDivida = {
  divida_id: string; titulo: string; valor_parcela: number; vencimento: string;
  transacao: { id: string; data: string; valor: number; descricao: string | null; conta: string | null };
  /** valor do débito − parcela cadastrada (o banco costuma cobrar um pouco mais). */
  diferenca: number;
};

/** Débito recente com cara de empréstimo, pra ligar à mão no "Pagar parcela". */
export type DebitoEmprestimo = {
  id: string; data: string; valor: number; descricao: string | null; conta: string | null;
  /** Dívidas que já usaram este débito (um débito único pode pagar várias). */
  ligado_a: string[];
  /** Os ids dessas dívidas — o título se repete ("Empréstimo Pessoal" × 2). */
  ligado_ids: string[];
};

export type SugestaoCategoriaFixa = {
  id: string;
  descricao: string;
  atual: string;
  sugerida: string;
  /** 'transacoes' = o usuário já categorizou assim · 'descricao' = palpite pelo nome. */
  fonte: 'transacoes' | 'descricao';
  motivo: string;
  ocorrencias: number;
  analisadas: number;
};

export type AvisosPrefs = {
  avisos_ativos: boolean;          // toggle mestre (kill-switch)
  resumo_semanal: boolean;
  resumo_mensal: boolean;
  habito_lembrete_ativo: boolean;  // "checkup de hábitos"
  habito_lembrete_horario: string; // 'HH:MM'
  tarefa_lembrete_ativo: boolean;  // tarefas em aberto, uma vez por dia (migration 177)
  tarefa_lembrete_horario: string; // 'HH:MM'
  agenda_briefing_ativo: boolean;  // briefing matinal
  agenda_briefing_horario: string; // 'HH:MM'
  lembretes_ativos: boolean;       // contas/recorrências/parcelas/fatura
  lembretes_dividas: boolean;
};

// Período de uma fatura (ciclo real de fechamento) — espelha o `ciclo` que o
// backend devolve (services/cicloFatura.js).
export type FaturaCiclo = {
  ini: string; fim: string; fimExcl: string;  // 'YYYY-MM-DD' (fimExcl exclusivo)
  venc: string; competencia: string;          // vencimento e 'YYYY-MM' dele
  label: string;                              // 'DD/MM a DD/MM'
  porCiclo: boolean;                          // false = fallback mês-calendário
};

/**
 * Parcela que o BANCO já sabe que vai cair numa fatura futura e que a Sora não
 * tem como transação — o Mercado Pago manda parcela sem o marcador "N/M", então
 * a 2ª nunca é lançada. É PROJEÇÃO (migration 116), regravada a cada sync do
 * Open Finance, e nunca vira transação.
 */
export type ParcelaPrevista = {
  descricao: string | null;
  valor: number;
  parcela_num: number;
  parcela_total: number;
};

// ── Chamados de suporte (migration 143) ──────────────────────────────────────
export type StatusChamado = 'aberto' | 'em_andamento' | 'resolvido';
/** 'duvida' é da migration 191 (o suporte foi pra aba Ajuda). */
export type TipoChamado = 'problema' | 'melhoria' | 'duvida';

export type ChamadoResumo = {
  id: string;
  mensagem: string;                 // o relato de abertura
  tipo?: TipoChamado;
  status: StatusChamado;
  created_at: string;
  tem_imagem?: boolean;
  /** Mensagens do suporte que o usuário ainda não abriu — acende o badge. */
  nao_lidas: number;
  ultima_msg: { autor: 'usuario' | 'suporte'; texto: string; created_at: string } | null;
};

export type ChamadoMensagem = {
  id: string;
  autor: 'usuario' | 'suporte';
  texto: string;
  created_at: string;
  /** URL ASSINADA e temporária — o bucket dos anexos é privado. */
  imagem_url: string | null;
};

export type ChamadoDetalhe = {
  id: string;
  mensagem: string;
  tipo?: TipoChamado;
  status: StatusChamado;
  created_at: string;
  imagem_url: string | null;
};

// Fatura de um cartão vinda de GET /api/wallets/faturas/:phone (em lote).
export type FaturaCartao = FaturaCiclo & {
  cartao_id: string;
  nome: string;
  limite: number | null;
  of: boolean;             // Open Finance → valor vem do banco (−saldo)
  /**
   * Moeda da fatura = a do CARTÃO (migration 168): todos os valores desta linha
   * estão nela. `taxa_base` leva pra moeda do grupo (use `faturaNaBase` pra
   * somar). Ausentes em payload antigo — aí a fatura é da moeda do grupo.
   */
  moeda?: string;
  moeda_base?: string;
  taxa_base?: number | null;
  /** Por que pagar/antecipar pela Sora está travado neste cartão, ou null. */
  bloqueio_pagamento?: string | null;
  fatura: number;          // total do ciclo
  pago: number;            // já pago nessa competência
  restante: number;        // fatura − pago (é o que o painel destaca)
  /** Já foi paga por inteiro. Sinal de NAVEGAÇÃO (a tela pula pra seguinte). */
  quitada?: boolean;
  /** O ciclo já fechou — não entram mais compras nela. */
  fechada?: boolean;
  /** Parcelas que o banco projeta pra esta fatura (só em fatura futura). */
  parcelas_previstas?: ParcelaPrevista[];
  total_previsto?: number;
  /** Fatura anterior que já venceu e ainda tem saldo (a mais recente de `atrasadas`). */
  vencida?: FaturaAtrasada | null;
  /** Faturas VENCIDAS e não pagas (cartão manual), da mais recente pra mais antiga. */
  atrasadas?: FaturaAtrasada[];
  rollover?: { id: string; valor: number; competencia: string; status: string; confirmar_ate?: string } | null;
  /** Compras divididas: quem ainda deve nesta fatura. Ausente = ninguém. */
  a_receber?: { pessoa: string; valor: number }[];
  /** Nos previstos, conta só a parte da pessoa (migration 233). */
  previstos_minha_parte?: boolean;
};

/** Fatura de cartão manual que venceu sem ser paga (services/faturaAtrasada.js). */
export type FaturaAtrasada = {
  competencia: string; venc: string; label: string;
  fatura?: number; pago?: number; restante: number; diasAtraso?: number;
};

// ── USUÁRIO ──────────────────────────────────────────────────────
export type ConteudoDoCurso = { liberado: boolean; curso: any; modulos: Modulo[]; aulas: Aula[] };

export const api = {
  user: {
    get: (phone: string) =>
      req<any>(`/api/user/${phone}`),
    updatePlan: (body: { phone: string; plano: string; valido_ate?: string }) =>
      req('/api/user/update-plan', { method: 'POST', body: JSON.stringify(body) }),
    /** Dispara mensagem de boas-vindas no WhatsApp (idempotente por user_id). */
    welcome: (body: { user_id: string; phone: string; nome?: string; force?: boolean }) =>
      req<{ enviado: boolean; motivo?: string }>('/api/user/welcome', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    /** Preferência de resumos proativos (semanal/mensal) no WhatsApp. */
    resumos: {
      get: () => req<{ semanal: boolean; mensal: boolean }>('/api/user/resumos'),
      set: (body: { semanal?: boolean; mensal?: boolean }) =>
        req<{ ok: boolean }>('/api/user/resumos', { method: 'POST', body: JSON.stringify(body) }),
    },
    /** Central de avisos — todas as preferências de notificação da Sora. */
    avisos: {
      get: () => req<AvisosPrefs>('/api/user/avisos'),
      set: (body: Partial<AvisosPrefs>) =>
        req<{ ok: boolean }>('/api/user/avisos', { method: 'POST', body: JSON.stringify(body) }),
    },
    /** Arranjo do painel (lib/painel-layout.ts). `salvo: false` = a migration 232 ainda não rodou. */
    painel: {
      get: () => req<{ layout: unknown | null; salvo: boolean }>('/api/user/painel'),
      salvar: (layout: unknown | null) =>
        req<{ ok: boolean; salvo: boolean }>('/api/user/painel', { method: 'POST', body: JSON.stringify({ layout }) }),
    },
    /** Reseta os dados da conta por módulo (sem excluir a conta). */
    resetar: (body: { financas?: boolean; negocios?: boolean; grow?: boolean }) =>
      req<{ ok: boolean; resetado: Record<string, boolean> }>('/api/user/resetar', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  // ── RELATAR BUG ───────────────────────────────────────────────
  bug: {
    /** Envia um relato de bug, sugestão de melhoria ou dúvida (texto + imagem base64 opcional) pro suporte. */
    reportar: (body: { mensagem: string; imagem?: string; tipo?: TipoChamado }) =>
      req<{ ok: boolean; id?: string }>('/api/bug', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    /** Chamados do usuário logado, com contagem do que ele ainda não leu. */
    meusChamados: () =>
      req<{ chamados: ChamadoResumo[] }>('/api/bug/meus'),
    /** Conversa de um chamado (marca as do suporte como lidas). */
    conversa: (id: string) =>
      req<{ chamado: ChamadoDetalhe; mensagens: ChamadoMensagem[] }>(`/api/bug/${id}/mensagens`),
    /** Usuário responde no chamado. */
    responder: (id: string, body: { texto: string; imagem?: string }) =>
      req<{ ok: boolean; id?: string; created_at?: string }>(`/api/bug/${id}/mensagens`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    /** O próprio cliente exclui o chamado (some da lista dele; a conversa é apagada). */
    excluir: (id: string) =>
      req<{ ok: boolean }>(`/api/bug/${id}`, { method: 'DELETE' }),
  },

  // ── VIDEOAULAS (Ajuda → Videoaulas; migration 244) ────────────
  videoaulas: {
    /** Notas que o cliente já deu, por aula. */
    minhas: () =>
      req<{ avaliacoes: Record<string, { nota: number; comentario: string }> }>('/api/videoaulas/minhas'),
    /** Avalia uma aula (1–5 + comentário opcional). Mandar de novo substitui. */
    avaliar: (body: { aula: string; nota: number; comentario?: string }) =>
      req<{ ok: boolean }>('/api/videoaulas/feedback', { method: 'POST', body: JSON.stringify(body) }),
  },

  // ── OPEN FINANCE (Pluggy) ─────────────────────────────────────
  pluggy: {
    /** Gera o connect token pro widget Pluggy Connect. itemId = reconectar. */
    connectToken: (itemId?: string) =>
      req<{ connectToken: string }>('/api/pluggy/connect-token', { method: 'POST', body: JSON.stringify({ itemId }) }),
    /** Registra a conexão criada no widget e dispara a sincronização. */
    registrarItem: (itemId: string, connectorNome?: string) =>
      req<{ ok: boolean }>('/api/pluggy/item', { method: 'POST', body: JSON.stringify({ itemId, connectorNome }) }),
    /** Lista as conexões (bancos) do grupo. */
    conexoes: () =>
      req<{ conexoes: any[] }>('/api/pluggy/connections'),
    /** Diagnóstico: cartões (final mascarado) nas transações de crédito. */
    debugCartoes: () =>
      req<{ contas: { conta: string; total: number; cartoes: { numero: string; qtd: number }[]; sem_identificacao: number }[] }>(`/api/pluggy/debug-cartoes`),
    /** Re-sincroniza uma conexão sob demanda. Retorna diagnóstico. */
    sincronizar: (itemId: string) =>
      req<{ ok: boolean; novas?: number; statusPluggy?: string; erro?: string;
            contas?: { tipo: string; nome?: string; txs?: number; novas?: number; erro?: string }[] }>(
        `/api/pluggy/connections/${itemId}/sync`, { method: 'POST' }),
    /** Desconecta um banco (mantém o histórico). */
    desconectar: (itemId: string) =>
      req<{ ok: boolean }>(`/api/pluggy/connections/${itemId}`, { method: 'DELETE' }),
  },

  // ── OPEN FINANCE (Polp) ───────────────────────────────────────
  // Fluxo de REDIRECT: lista bancos → cria integração → abre url_to_authenticate
  // → usuário autoriza → webhook/sincronizar importa.
  openFinance: {
    instituicoes: () =>
      req<{ instituicoes: any[] }>('/api/open-finance/instituicoes'),
    /** `escopo: 'cartao'` = só o cartão de crédito; `importar_desde: 'hoje'` =
     *  nada anterior ao dia da conexão (o servidor resolve "hoje" em SP). */
    conectar: (body: { institution_id: number | string; cpf?: string; cnpj?: string; instituicao_nome?: string;
      escopo?: 'tudo' | 'cartao'; importar_desde?: 'hoje' | string }) =>
      req<{ ok: boolean; externalId: string; status?: string; urlToAuthenticate?: string | null }>(
        '/api/open-finance/conectar', { method: 'POST', body: JSON.stringify(body) }),
    /** `cobertura` = conexão além do que o plano cobre (migration 179).
     *  Vem `null` quando está tudo em dia OU quando o servidor não conseguiu
     *  ler o direito — nos dois casos a tela não afirma nada. */
    conexoes: () =>
      req<{ conexoes: any[]; cobertura?: any }>('/api/open-finance/conexoes'),
    sincronizar: (externalId: string) =>
      req<{ ok: boolean; novas?: number; erro?: string; pendente?: string; urlToAuthenticate?: string | null; contas?: any[]; falhas?: { parte: string }[] }>(
        `/api/open-finance/conexoes/${externalId}/sincronizar`, { method: 'POST' }),
    /** URL de autorização atual (conexão pendente de aprovação no banco). */
    autorizar: (externalId: string) =>
      req<{ urlToAuthenticate?: string | null; status?: string | null }>(
        `/api/open-finance/conexoes/${externalId}/autorizar`),
    /** RENOVA a URL de autorização de uma conexão pendente.
     *
     *  ⚠️ Não é o mesmo que `autorizar`. O `request_uri` de PAR é de USO
     *  ÚNICO: reabrir a mesma URL devolve "invalid_request_uri" para sempre,
     *  e era isso que prendia quem falhava na primeira tentativa. O servidor
     *  só recria quando precisa (URL recém-emitida é reaproveitada) e NUNCA
     *  numa conexão já autorizada. */
    reautorizar: (externalId: string) =>
      req<{ urlToAuthenticate?: string | null; status?: string | null;
        renovada?: boolean; jaAutorizada?: boolean }>(
        `/api/open-finance/conexoes/${externalId}/reautorizar`, { method: 'POST' }),
    /** Move a conexão (e as contas/transações dela) pra outro grupo SEU. Sem
     *  `grupo_id`, vai pro grupo ativo. É MOVIMENTO, não cópia — sai da origem.
     *  Só o dono do consentimento pode; ver o comentário da rota no backend. */
    mover: (externalId: string, grupo_id?: string) =>
      req<{ ok: boolean; contas?: number; jaEstava?: boolean; aviso?: string }>(
        `/api/open-finance/conexoes/${externalId}/mover`,
        { method: 'POST', body: JSON.stringify(grupo_id ? { grupo_id } : {}) }),
    desconectar: (externalId: string) =>
      req<{ ok: boolean }>(`/api/open-finance/conexoes/${externalId}`, { method: 'DELETE' }),
    /** Quantas movimentações DO BANCO desta conexão são anteriores a `desde`
     *  (prévia do "trazer a partir de"; só leitura). */
    anteriores: (externalId: string, desde: string) =>
      req<{ quantidade: number }>(
        `/api/open-finance/conexoes/${externalId}/anteriores?desde=${encodeURIComponent(desde)}`),
    /** "Trazer movimentações a partir de" (migration 202). `desde: null` volta a
     *  trazer tudo. `apagar_anteriores` apaga as do banco de antes da data (o
     *  digitado fica). Nenhuma sincronização grava nada anterior ao corte. */
    importarDesde: (externalId: string, desde: string | null, apagar_anteriores: boolean) =>
      req<{ ok: boolean; importar_desde: string | null; apagadas: number }>(
        `/api/open-finance/conexoes/${externalId}/importar-desde`,
        { method: 'PUT', body: JSON.stringify({ desde, apagar_anteriores }) }),
    /** Diagnóstico (temporário): resposta crua da Polp pra ajustar o mapeamento. */
    debug: (externalId: string) =>
      req<any>(`/api/open-finance/debug/${externalId}`),
  },

  // ── DASHBOARD (consolidado) ───────────────────────────────────
  // Junta resumo (mês + mês anterior), carteiras, transações recentes,
  // gastos do mês e categorias numa única chamada. O painel tem fallback
  // pras chamadas individuais caso este endpoint falhe.
  dashboard: {
    get: (phone: string, mes: string, mesAnt: string) =>
      req<any>(`/api/dashboard/${phone}?mes=${mes}&mesAnt=${mesAnt}`),
  },

  // ── TRANSAÇÕES ────────────────────────────────────────────────
  transacoes: {
    // `bill_id` busca pela FATURA do emissor (Open Finance) em vez de por mês —
    // é o único jeito de trazer a parcela cujo lançamento tem a data da compra.
    listar: (phone: string, params?: { mes?: string; tipo?: string; categoria?: string; limit?: number; offset?: number; criado_por?: string; criado_por_me?: boolean; criado_por_phone?: string; ate?: string; bill_id?: string; arquivadas?: 1; /** pedaço da descrição; sem `mes`, procura em todos */ busca?: string; /** desempata por id: ler tudo em páginas sem pular linha */ estavel?: 1 }) => {
      const q = qs(params);
      return req<{ transacoes: any[]; total: number }>(`/api/transacoes/${phone}${q ? `?${q}` : ''}`);
    },
    /** Esconde (ou traz de volta) uma transação. NÃO é exclusão: a linha fica
     *  no banco e some só da VISÃO — apagar seria inútil em conta de Open
     *  Finance, o próximo sync traria de volta. Some pros dois membros e
     *  reaparece na aba Arquivadas de quem escondeu. */
    arquivar: (id: string, arquivar = true) =>
      req<{ ok: boolean; arquivada: boolean }>(`/api/transacoes/${id}/arquivar`, {
        method: 'PATCH', body: JSON.stringify({ arquivar }),
      }),
    /**
     * Análise do Detetive Watson. `cartao` (wallet id) recorta pela FATURA
     * ATUAL daquele cartão; sem ele, os últimos `dias`.
     * `grupos` = duplicata com prova · `suspeitas` = só coincidência.
     */
    duplicadas: (phone: string, opts?: { cartao?: string; dias?: number }) => {
      const p = new URLSearchParams();
      if (opts?.cartao) p.set('cartao', opts.cartao);
      if (opts?.dias) p.set('dias', String(opts.dias));
      const q = p.toString();
      return req<{
        total: number;
        grupos: { motivo: string; explicacao: string; transacoes: any[] }[];
        suspeitas: { motivo: string; explicacao: string; transacoes: any[] }[];
        escopo: any;
      }>(`/api/transacoes/duplicadas/${phone}${q ? `?${q}` : ''}`);
    },
    resumo: (phone: string, mes?: string, opts?: { criado_por_me?: boolean; criado_por?: string }) => {
      const params = new URLSearchParams();
      if (mes) params.set('mes', mes);
      if (opts?.criado_por) params.set('criado_por', opts.criado_por);
      else if (opts?.criado_por_me) params.set('criado_por_me', 'true');
      const q = params.toString();
      return req<any>(`/api/transacoes/${phone}/resumo${q ? `?${q}` : ''}`);
    },
    /** Os 12 meses do ano, com a MESMA regra do resumo mensal (fonte única no
     *  backend). Alimenta a aba Fluxo de caixa, que antes desenhava os meses a
     *  partir de uma senoide sobre o mês atual. */
    /** Comparação justa, composição, previsão e 6 meses (backend: services/analiseMes.js). */
    analise: (phone: string, mes: string, opts?: { criado_por?: string }) => {
      const params = new URLSearchParams({ mes });
      if (opts?.criado_por) params.set('criado_por', opts.criado_por);
      return req<import('./relatorio-mes').AnaliseMes>(`/api/transacoes/${phone}/analise?${params.toString()}`);
    },
    /** O que já sai da conta no mês `mes` (faturas, fixas, parcelas). Backend: services/comprometidoMes.js. */
    comprometido: (phone: string, mes: string) =>
      req<import('./relatorio-mes').ComprometidoMes>(`/api/transacoes/${phone}/comprometido?mes=${encodeURIComponent(mes)}`),
    anual: (phone: string, ano: number, opts?: { criado_por?: string }) => {
      const params = new URLSearchParams({ ano: String(ano) });
      if (opts?.criado_por) params.set('criado_por', opts.criado_por);
      return req<{
        ano: number; receitas: number; gastos: number;
        meses: { mes: number; receitas: number; gastos: number; saldo: number }[];
      }>(`/api/transacoes/${phone}/anual?${params.toString()}`);
    },
    criar: (body: any) =>
      req('/api/transacoes', { method: 'POST', body: JSON.stringify(body) }),
    // Compra parcelada no cartão: valor_parcela × num_parcelas (uma tx por mês).
    criarParcelado: (body: {
      phone: string; categoria: string; observacao?: string; carteira_nome: string;
      valor_parcela: number; num_parcelas: number; data: string; pagas: number[];
      /** Já nasce dividida com outra pessoa (migration 206). */
      divisao?: DivisaoPedido | null;
    }) => req<{ ok: boolean; parcela_grupo: string; criadas: number; divisao_resultado?: ResultadoDivisao }>(
      '/api/transacoes/parcelado', { method: 'POST', body: JSON.stringify(body) }),
    /** Importação de extrato. `mover_fitids`: as já importadas noutra conta vão pra `carteira_destino`. */
    criarBulk: (body: { phone: string; transacoes: any[]; mover_fitids?: string[]; carteira_destino?: string; somar_saldo?: boolean }) =>
      req<{ inserted: number; duplicados?: number; movidas?: number }>('/api/transacoes/bulk', { method: 'POST', body: JSON.stringify(body) }),
    editar: (id: string, body: any) =>
      req(`/api/transacoes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    // Divide o lançamento em N categorias (migration 151). SUBSTITUI a
    // transação por partes que somam o mesmo valor — não há linha-pai, então
    // nenhuma soma do painel muda. Regra e recusas em services/rateio.js,
    // travadas em `npm run eval:rateio`.
    ratear: (id: string, body: { phone: string; partes: Array<{ categoria: string; valor: number }> }) =>
      req<{ ok: boolean; grupo: string; partes: number }>(`/api/transacoes/${id}/rateio`, {
        method: 'POST', body: JSON.stringify(body),
      }),
    // Junta as partes de volta num lançamento só (migration 152). Também é
    // SUBSTITUIÇÃO e também é neutro no saldo — por isso o backend RECUSA
    // (422) quando as partes foram editadas pra contas/tipos diferentes, o
    // que faria juntar mudar o saldo. `aviso` vem quando o total mudou desde
    // a divisão, ou quando a categoria original não estava guardada.
    desfazerRateio: (grupo: string, phone: string) =>
      req<{ ok: boolean; id: string; partes: number; aviso: string | null }>(
        `/api/transacoes/rateio/${grupo}/desfazer`,
        { method: 'POST', body: JSON.stringify({ phone }) },
      ),
    // opts.parcelas='todas' → exclui a compra parcelada inteira (todas as parcelas).
    deletar: (id: string, phone?: string, opts?: { parcelas?: 'todas' }) => {
      const qs = new URLSearchParams();
      if (phone) qs.set('phone', phone);
      if (opts?.parcelas) qs.set('parcelas', opts.parcelas);
      const q = qs.toString();
      return req(`/api/transacoes/${id}${q ? `?${q}` : ''}`, { method: 'DELETE' });
    },
    anteciparCartao: (body: { phone: string; ids: string[]; conta_nome: string }) =>
      req<{ ok: boolean; debitado: number; conta?: string }>('/api/transacoes/antecipar-cartao', { method: 'POST', body: JSON.stringify(body) }),
    // Funde uma previsão manual pendente com a cobrança real do banco (mantém a
    // do banco, herda o rótulo da manual). Backend recusa se os lados não forem
    // "manual pendente × banco" ou se não baterem como a mesma cobrança.
    fundir: (body: { manter_id: string; descartar_id: string; herdar_rotulo?: boolean }) =>
      req<{ ok: boolean; mantida: string; removida: string }>('/api/transacoes/fundir', { method: 'POST', body: JSON.stringify(body) }),
    // Saída numa conta e entrada noutra, mesmo valor e dia: provável dinheiro do
    // cliente mudando de conta (contando como gasto E receita). Só SUGESTÃO —
    // régua em services/transferenciaPropria.js; quem marca é o cliente.
    transferenciasSugeridas: (phone: string) =>
      req<{ pares: { saida: ParConciliavelTx; entrada: ParConciliavelTx }[] }>(`/api/transacoes/transferencias-sugeridas/${phone}`),
    // Marca (ou, com desfazer, desmarca) as DUAS pontas como transferência. Não
    // mexe em saldo; o servidor reconfere o par.
    marcarTransferencia: (body: { saida_id: string; entrada_id: string; desfazer?: boolean }) =>
      req<{ ok: boolean; transferencia: boolean }>('/api/transacoes/marcar-transferencia', { method: 'POST', body: JSON.stringify(body) }),
    // Saída de CONTA no valor exato de uma fatura fechada em aberto: provável
    // pagamento que nunca chegou pelo cartão. Só SUGESTÃO (pagamentoFaturaConta.js).
    pagamentosFaturaSugeridos: (phone: string) =>
      req<{ pares: { saida: { id: string; valor: number; observacao: string | null; carteira_nome: string | null; data: string };
        fatura: { cartao_id: string; cartao_nome: string; competencia: string; fatura: number; restante: number; venc: string } }[] }>(
        `/api/transacoes/pagamentos-fatura-sugeridos/${phone}`),
    // Registra (ou, com desfazer, remove) a saída como pagamento da fatura. Não
    // mexe em saldo; o servidor recalcula a fatura e reconfere o par.
    vincularPagamentoFatura: (body: { transacao_id: string; cartao_id: string; competencia: string; desfazer?: boolean }) =>
      req<{ ok: boolean; vinculado: boolean }>('/api/transacoes/vincular-pagamento-fatura', { method: 'POST', body: JSON.stringify(body) }),
    // Previsões que o sync juntou SOZINHO com a cobrança do banco (últimos 7 dias).
    fusoesAuto: (phone: string) =>
      req<{ fusoes: any[] }>(`/api/transacoes/fusoes-auto/${phone}`),
    // Desfaz uma absorção automática: volta a ser previsão pendente; o próximo
    // sync reimporta a cobrança do banco como linha separada.
    desfazerFusao: (id: string) =>
      req<{ ok: boolean }>('/api/transacoes/desfazer-fusao', { method: 'POST', body: JSON.stringify({ id }) }),
  },

  // ── CONTAS BANCÁRIAS ──────────────────────────────────────────
  wallets: {
    listar: (phone: string) =>
      req<any[]>(`/api/wallets/${phone}`),
    salvar: (body: any) =>
      req('/api/wallets', { method: 'POST', body: JSON.stringify(body) }),
    /** Devolve uma conta ÓRFÃ do Open Finance ao uso manual.
     *
     *  ⚠️ Terminada a conexão, a carteira continua com `of_conta_id` — e o
     *  saldo dela nunca é mexido por lançamento manual (regra de ouro). Sem
     *  isto a conta fica congelada para sempre, e a única saída era criar
     *  OUTRA com o mesmo nome, partindo o histórico em duas. */
    soltar: (id: string) =>
      req<{ ok: boolean; wallet: any }>(`/api/wallets/${id}/soltar`, { method: 'POST' }),
    /**
     * Edita a conta POR ID — é o único caminho que RENOMEIA de verdade.
     *
     * ⚠️ `salvar` (POST) faz upsert por NOME: mandar um nome novo lá cria outra
     * conta e deixa a antiga intacta. O PUT renomeia e leva junto o
     * `carteira_nome` de todas as transações (senão o histórico fica órfão).
     * 409 `nome_duplicado` = já existe conta com esse nome no grupo.
     */
    editar: (id: string, body: any) =>
      req<any>(`/api/wallets/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    // Exclui a conta. Se tiver transações e nenhuma ação, o backend responde
    // 409 { motivo:'conta_com_transacoes', count } pro painel perguntar.
    deletar: (id: string, opts?: { transacoes?: 'mover' | 'excluir'; destino?: string }) => {
      const qs = new URLSearchParams();
      if (opts?.transacoes) qs.set('transacoes', opts.transacoes);
      if (opts?.destino) qs.set('destino', opts.destino);
      const q = qs.toString();
      return req<{ ok: boolean; movidas?: number; excluidas?: number }>(
        `/api/wallets/${id}${q ? `?${q}` : ''}`, { method: 'DELETE' });
    },
    // Paga a fatura do cartão debitando de UMA conta (wallet_id + valor) OU de
    // VÁRIAS (pagamentos: [{wallet_id, valor}]) pra dividir entre contas.
    // `competencia` (YYYY-MM) = mês da fatura paga (rastreio parcial/rollover).
    pagarFatura: (body: {
      phone: string; cartao_id: string; competencia?: string;
      wallet_id?: string; valor?: number;
      // `acerto_pessoa`: a parte paga por fora é a de quem dividiu a compra (migration 206).
      pagamentos?: { wallet_id?: string; valor: number; descricao?: string; externa?: boolean; acerto_pessoa?: string }[];
    }) =>
      req<{ ok: boolean; debito: any; debitos?: any[] }>('/api/wallets/fatura/pagar', { method: 'POST', body: JSON.stringify(body) }),
    /**
     * Os pagamentos já lançados numa fatura — a base do "desfazer".
     *
     * `conta` é `null` quando o lançamento não existe mais (ou nunca existiu,
     * no pagamento externo); a tela diz isso em vez de inventar uma conta.
     */
    faturaPagamentos: (phone: string, cartao_id: string, competencia?: string) => {
      const q = new URLSearchParams({ cartao_id }); if (competencia) q.set('competencia', competencia);
      return req<{
        pagamentos: {
          id: string; competencia: string; valor: number; data: string;
          transacao_id: string | null; conta: string | null; transacao_existe: boolean;
        }[];
      }>(`/api/wallets/fatura/pagamentos/${phone}?${q}`);
    },
    /**
     * Desfaz um pagamento lançado por engano: apaga o registro, apaga o
     * lançamento e devolve o saldo da conta — numa operação só.
     *
     * ⚠️ Recusa (409) em cartão do Open Finance e quando a sobra da fatura já
     * rolou pra seguinte. O `codigo` diz qual dos dois.
     */
    desfazerPagamentoFatura: (id: string) =>
      req<{
        ok: boolean; jaDesfeito?: boolean; valor?: number; competencia?: string;
        saldoDevolvido?: boolean; valorDevolvido?: number; conta?: string | null;
      }>(`/api/wallets/fatura/pagamento/${id}`, { method: 'DELETE' }),
    // Status da fatura: { fatura, pago, restante, ciclo, rollover? } (migration 096).
    faturaStatus: (phone: string, cartao_id: string, competencia?: string) => {
      const q = new URLSearchParams({ cartao_id }); if (competencia) q.set('competencia', competencia);
      return req<{
        fatura: number; pago: number; restante: number; competencia: string;
        ciclo?: FaturaCiclo; rollover?: any;
        /** Paga por inteiro DEPOIS do fechamento — é o que libera pular pra seguinte. */
        quitada?: boolean;
        /** O ciclo já fechou. */
        fechada?: boolean;
        /** O valor veio do emissor (Open Finance), não da nossa soma do ciclo. */
        doBanco?: boolean;
        parcelas_previstas?: ParcelaPrevista[]; total_previsto?: number;
        /** 'atrasada' = venceu sem pagamento; 'rolada' = passada pra próxima fatura. */
        situacao?: 'paga' | 'atrasada' | 'rolada' | 'em_aberto';
        rolagem?: { id: string; valor: number; competencia: string; rolado_em?: string | null } | null;
      }>(`/api/wallets/fatura/status/${phone}?${q}`);
    },
    /**
     * Compras parceladas EM ABERTO do cartão (pedido do Heraldo, 14/12/2026):
     * quanto falta de cada uma e quanto cai em cada fatura que vem. Os valores
     * estão na MOEDA DO CARTÃO. Fonte: services/comprasParceladas.js.
     */
    comprasParceladas: (phone: string, cartao_id: string) =>
      req<ComprasParceladasResp>(`/api/wallets/compras-parceladas/${phone}?${new URLSearchParams({ cartao_id })}`),
    /**
     * Faturas de TODOS os cartões numa chamada, pelo CICLO REAL de fechamento
     * (fonte única compartilhada com o WhatsApp e os crons). `offset` navega
     * entre faturas: 0 = atual (próxima a vencer), -1 = anterior, +1 = próxima.
     */
    faturas: (phone: string, offset = 0) =>
      req<{ offset: number; faturas: FaturaCartao[] }>(`/api/wallets/faturas/${phone}?offset=${offset}`),
    /** O valor de cada fatura, mês a mês, pela mesma regra do card (services/historicoFaturas.js). */
    faturasHistorico: (phone: string, de: number, ate: number) =>
      req<{ faturas: { cartao_id: string; competencia: string; fatura: number; restante: number | null; do_banco: boolean }[] }>(
        `/api/wallets/faturas/${phone}/historico?de=${de}&ate=${ate}`),
    // Passa o saldo de uma fatura VENCIDA pra próxima, por escolha da pessoa
    // (com ou sem juros). Nunca é automático.
    rolarFatura: (body: { rollover_id?: string; cartao_id?: string; competencia?: string; juros?: number }) =>
      req<{
        ok: boolean; jaRolado?: boolean; valor?: number; juros?: number;
        competenciaDestino?: string; transacao_id?: string;
      }>('/api/wallets/fatura/rolar', { method: 'POST', body: JSON.stringify(body) }),
    // Transfere valor entre duas contas (ajusta saldos + grava registro)
    transferir: (body: { phone: string; origem_id: string; destino_id: string; valor: number }) =>
      req<{ ok: boolean; tx: any }>('/api/wallets/transferir', { method: 'POST', body: JSON.stringify(body) }),
  },

  // ── CATEGORIAS ────────────────────────────────────────────────
  categorias: {
    listar: (phone: string, tipo?: 'despesa' | 'receita') =>
      req<any[]>(`/api/categorias/${phone}${tipo ? `?tipo=${tipo}` : ''}`),
    criar: (body: any) =>
      req('/api/categorias', { method: 'POST', body: JSON.stringify(body) }),
    editar: (id: string, body: any) =>
      req(`/api/categorias/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deletar: (id: string) =>
      req(`/api/categorias/${id}`, { method: 'DELETE' }),
    restaurarPadrao: (phone: string) =>
      req<{ ok: boolean; total: number }>(`/api/categorias/restaurar-padrao/${phone}`, { method: 'POST' }),
  },

  // ── MARCAS PERSONALIZADAS (logo de loja custom, casa por nome) ──
  marcas: {
    listar: (phone: string) =>
      req<{ id: string; termo: string; logo_url: string }[]>(`/api/marcas/${phone}`),
    criar: (body: { phone: string; termo: string; logo_url: string }) =>
      req<{ id: string; termo: string; logo_url: string }>('/api/marcas', { method: 'POST', body: JSON.stringify(body) }),
    remover: (id: string, phone: string) =>
      req(`/api/marcas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
  },

  // ── REGRAS DE CATEGORIA ──────────────────────────────────────
  //
  // O motor existe desde a migration 104 e roda no sync do Open Finance, no
  // import de OFX e no WhatsApp — mas não tinha tela, e por isso a base inteira
  // tinha ZERO regras. Estes três endpoints são a tela.
  //
  // ⚠️ Não há `criar`. A regra continua nascendo de corrigir uma transação
  // (`transacoes.editar` com `aplicar_todas`), que é onde a pessoa tem o
  // contexto. Um "criar do zero" exigiria adivinhar qual pedaço da descrição
  // casa — o formulário que fica vazio.
  // (tipos `Regra` e `NovaRegra` no fim do arquivo)
  regras: {
    /** `lancamentos` = quantos casam hoje; `fora` = quantos ainda mudariam. */
    listar: (phone: string) =>
      req<Regra[]>(`/api/regras/${phone}`),
    /**
     * Só as regras que RENOMEIAM, com `termo` + `renomear_para`.
     *
     * ⚠️ Use esta, não a `listar`, fora da tela de gestão: a `listar` varre
     * todas as transações do grupo pra contar o uso de cada regra, e isso é
     * caro demais pra rodar no painel inteiro.
     */
    renomes: (phone: string) =>
      req<{ termo: string; renomear_para: string }[]>(`/api/regras/${phone}?simples=1`),
    /** Cria do zero. `descricao` é o texto COMO O BANCO ESCREVE — o servidor só
     *  normaliza caixa e acento, sem tirar palavra nenhuma. */
    criar: (body: NovaRegra & { phone: string }) =>
      req<{ ok: true; termo: string; atualizadas: number; ids?: string[] }>('/api/regras', {
        method: 'POST', body: JSON.stringify(body),
      }),
    editar: (id: string, body: Partial<NovaRegra> & { phone: string; aplicar_agora?: boolean }) =>
      req<Regra & { atualizadas: number }>(`/api/regras/${id}`, {
        method: 'PUT', body: JSON.stringify(body),
      }),
    remover: (id: string, phone: string) =>
      req(`/api/regras/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    /** O Watson propondo: descrições que se repetem e estão em "Outros". */
    sugestoes: (phone: string) =>
      req<{ sugestoes: { termo: string; exemplo: string; n: number; total: number; ultima: string }[] }>(
        `/api/regras/sugestoes/${phone}`),
  },

  // ── RECORRÊNCIAS (gastos/receitas fixas) ─────────────────────
  //
  // ⚠️ Os campos da migration 157 (frequencia, dia_semana, mes_vencimento,
  // repeticoes, lembrete_dias) são OPCIONAIS no contrato de propósito: sem
  // eles o backend cria mensal e pra sempre, que é o comportamento de
  // sempre. Quem chamar sem saber deles continua funcionando.
  recorrencias: {
    listar: (phone: string) =>
      req<any[]>(`/api/recorrencias/${phone}`),
    /** Gastos/receitas fixas detectados nas transações (Open Finance/OFX). */
    sugestoes: () =>
      req<{ sugestoes: { descricao: string; valor: number; dia: number; tipo: 'Gasto' | 'Recebimento'; categoria: string; ocorrencias: number; meses: number }[] }>(`/api/recorrencias/sugestoes`),
    /** Contas fixas em "Outros" que a Sora acha que sabe categorizar.
     *  `fonte: 'transacoes'` é evidência real (o usuário já categorizou assim);
     *  `'descricao'` é palpite pelo nome — mais fraco, e a tela avisa isso. */
    categoriasSugeridas: () =>
      req<{ sugestoes: SugestaoCategoriaFixa[] }>('/api/recorrencias/categorias-sugeridas'),
    /** Dispensa uma sugestão de gasto fixo (não volta a aparecer). */
    dispensarSugestao: (descricao: string) =>
      req<{ ok: boolean }>('/api/recorrencias/dispensar', { method: 'POST', body: JSON.stringify({ descricao }) }),
    criar: (body: { phone: string; tipo: 'Gasto' | 'Recebimento'; descricao: string; valor: number; dia_vencimento: number; carteira?: string; categoria?: string; valor_variavel?: boolean; modo_lancamento?: ModoLancamentoFixo; lembrete?: boolean; frequencia?: Frequencia; dia_semana?: number | null; mes_vencimento?: number | null; intervalo_dias?: number | null; data_inicio?: string; repeticoes?: number | null; lembrete_dias?: number }) =>
      req<any>('/api/recorrencias', { method: 'POST', body: JSON.stringify(body) }),
    /** `propagadas` = quantos lançamentos DESTE MÊS tiveram a categoria atualizada
     *  junto (a recorrência é template; sem isso o lançamento já feito ficava com
     *  a categoria antiga e parecia que a edição não salvou). */
    editar: (id: string, body: { categoria?: string; valor?: number; dia_vencimento?: number; descricao?: string; carteira?: string; modo_lancamento?: ModoLancamentoFixo; lembrete?: boolean; frequencia?: Frequencia; dia_semana?: number | null; mes_vencimento?: number | null; intervalo_dias?: number | null; data_inicio?: string; repeticoes?: number | null; lembrete_dias?: number }) =>
      req<any & { propagadas?: number }>(`/api/recorrencias/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    cancelar: (id: string, phone: string) =>
      req(`/api/recorrencias/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
  },

  // ── LIMITES ───────────────────────────────────────────────────
  // ── LIMITES — teto MENSAL e teto ANUAL (migration 171) ─────────
  //
  // ⚠️ `periodo: 'anual'` muda a CHAVE de gravação: o backend guarda o teto do
  // ano com `mes_referencia` = '2026' (em vez de '2026-09'), e é isso que faz
  // um teto mensal e um anual da MESMA categoria conviverem sem sobrescrever um
  // ao outro. Omitir o campo continua gravando mensal — todo payload antigo
  // chega assim.
  limites: {
    listar: (phone: string, mes?: string) =>
      req<any>(`/api/limites/${phone}${mes ? `?mes=${mes}` : ''}`),
    /** Os 12 meses do ano (realizado × previsto) numa chamada só. */
    ano: (phone: string, ano?: string) =>
      req<{
        ano: string;
        meses: { mes: string; realizado: number; previsto: number }[];
        categorias: { categoria: string; realizado: number; teto_ano: number; teto_meses: number }[];
        total: { realizado: number; previsto: number };
      }>(`/api/limites/${phone}/ano${ano ? `?ano=${ano}` : ''}`),
    /** Divisão da renda em potes do mês (null = sem plano). Ver lib/divisao-renda.ts. */
    renda: (phone: string) =>
      req<{ plano: import('./divisao-renda').DivisaoDoMes | null; mes?: string; indisponivel?: boolean }>(`/api/limites/${phone}/renda`),
    salvarRenda: (body: import('./divisao-renda').PlanoParaSalvar) =>
      req<{ plano: import('./divisao-renda').DivisaoDoMes; mes: string }>('/api/limites/renda', { method: 'PUT', body: JSON.stringify(body) }),
    apagarRenda: () => req('/api/limites/renda', { method: 'DELETE' }),
    setGeral: (body: { phone: string; valor: number; ativo?: boolean; alerta_ativo?: boolean; alerta_pct?: number; periodo?: 'mensal' | 'anual' }) =>
      req('/api/limites/geral', { method: 'POST', body: JSON.stringify(body) }),
    setCategoria: (body: any) =>
      req('/api/limites/categoria', { method: 'POST', body: JSON.stringify(body) }),
    deletar: (id: string) =>
      req(`/api/limites/${id}`, { method: 'DELETE' }),
  },

  // ── PREVISTOS (ocorrencias: quitar / pular / adiar) ────────────
  //
  // Migration 165. A chave e sempre recorrencia_id + competencia ('YYYY-MM'),
  // NUNCA a data: e isso que faz "paguei dia 8 a conta do dia 10" cancelar a
  // previsao de setembro.
  previstos: {
    ocorrencias: (phone: string, de?: string, ate?: string) => {
      const q = new URLSearchParams();
      if (de) q.set('de', de);
      if (ate) q.set('ate', ate);
      const qs = q.toString();
      return req<{ quitacoes: any[]; ajustes: any[] }>(
        `/api/previstos/ocorrencias/${phone}${qs ? '?' + qs : ''}`,
      );
    },
    /** Cobranças do banco que parecem pagar esta ocorrência ("Parece que foi esta"). */
    quitar: (body: {
      recorrencia_id: string; competencia: string;
      data?: string; valor?: number; carteira_nome?: string | null;
      /** Cobrança do banco que JÁ é o pagamento: amarra em vez de criar. */
      transacao_id?: string;
      /** Registra o pagamento SEM descontar de conta nenhuma (nov/2026). */
      sem_conta?: boolean;
      /** Antes de criar, o servidor confere se a cobrança já chegou do banco (409
       *  `cobranca_ja_chegou`). Use pelo hook `useConferirCobranca`. */
      conferir?: boolean;
      /** Conta que cai VÁRIAS vezes no mês: o dia da vez ('YYYY-MM-DD'). Sem
       *  ele, a vez mais antiga em aberto (services/vezesDoMes.js). */
      ocorrencia?: string;
    }) => req<any>('/api/previstos/quitar', { method: 'POST', body: JSON.stringify(body) }),
    ajuste: (body: {
      recorrencia_id: string; competencia: string;
      status: 'pulado' | 'movido' | 'valor'; nova_data?: string; novo_valor?: number;
    }) => req<any>('/api/previstos/ajuste', { method: 'POST', body: JSON.stringify(body) }),
    removerAjuste: (body: { recorrencia_id: string; competencia: string }) =>
      req<any>('/api/previstos/ajuste', { method: 'DELETE', body: JSON.stringify(body) }),
    // Chave GLOBAL da baixa automatica. Nasce DESLIGADA: ligada, a Sora amarra
    // sozinha a cobranca do banco a previsao; desligada, ela apenas SUGERE.
    config: (phone: string) =>
      req<{ baixa_automatica: boolean }>(`/api/previstos/config/${phone}`),
    setConfig: (baixa_automatica: boolean) =>
      req<any>('/api/previstos/config', { method: 'POST', body: JSON.stringify({ baixa_automatica }) }),
    desfazerQuitacao: (body: { transacao_id: string }) =>
      req<any>('/api/previstos/desfazer-quitacao', { method: 'POST', body: JSON.stringify(body) }),
  },

  // ── GRUPOS ────────────────────────────────────────────────────
  grupos: {
    listar: (phone: string) =>
      req<any[]>(`/api/grupos/${phone}`),
    // Moeda base do grupo ATIVO (Fase 6). `travada` vem com o porquê escrito:
    // a tela EXPLICA em vez de mostrar seletor cinza.
    moedaBase: () =>
      req<{
        moeda: string;
        opcoes: { codigo: string; nome: string; simbolo: string }[];
        travada: boolean;
        motivo: 'nao_dono' | 'tem_dados' | null;
        explicacao: string | null;
      }>('/api/grupos/moeda-base'),
    definirMoedaBase: (moeda: string) =>
      req<{ ok: boolean; moeda: string }>('/api/grupos/moeda-base', { method: 'PUT', body: JSON.stringify({ moeda }) }),
    convidar: (phone: string, grupo_id: string) =>
      req<{ codigo: string }>('/api/grupos/convidar', { method: 'POST', body: JSON.stringify({ phone, grupo_id }) }),
    aceitar: (phone: string, codigo: string) =>
      req('/api/grupos/aceitar', { method: 'POST', body: JSON.stringify({ phone, codigo }) }),
    trocar: (phone: string, grupo_id: string) =>
      req('/api/grupos/trocar', { method: 'POST', body: JSON.stringify({ phone, grupo_id }) }),
    criar: (body: { phone: string; nome: string; emoji?: string; copiar_dados?: boolean }) =>
      req<{ ok: boolean; grupo: any }>('/api/grupos/criar', { method: 'POST', body: JSON.stringify(body) }),
    editarGrupo: (grupo_id: string, body: { nome?: string; emoji?: string }) =>
      req<{ id: string; nome: string; emoji?: string }>(`/api/grupos/${grupo_id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    sair: (grupo_id: string, phone: string) =>
      req(`/api/grupos/sair/${grupo_id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    atualizarMembro: (membro_id: string, body: { phone: string; papel: 'admin' | 'escrita' | 'leitura' }) =>
      req(`/api/grupos/membro/${membro_id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    removerMembro: (membro_id: string, phone: string) =>
      req(`/api/grupos/membro/${membro_id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    membros: (grupo_id: string) =>
      req<any[]>(`/api/grupos/${grupo_id}/membros`),
    stats: (grupo_id: string) =>
      req<any>(`/api/grupos/${grupo_id}/stats`),
  },

  // ── INVESTIMENTOS (plano Black) ───────────────────────────────
  investimentos: {
    listar: (phone: string) =>
      req<any[]>(`/api/investimentos/${phone}`),
    distribuicao: (phone: string) =>
      req<any>(`/api/investimentos/${phone}/distribuicao`),
    patrimonio: (phone: string) =>
      req<any[]>(`/api/investimentos/${phone}/patrimonio`),
    /** Contas + caixinhas + investimentos de agora e um ponto por dia. */
    patrimonioTotal: (phone: string) =>
      req<import('./patrimonio').Patrimonio>(`/api/investimentos/${phone}/patrimonio-total`),
    /** Tudo o que vai na planilha de investimentos (lib/exportar-investimentos.ts). */
    exportar: (phone: string) =>
      req<import('./exportar-investimentos').DadosExportacao>(`/api/investimentos/${phone}/exportar`),
    criar: (body: any) =>
      req('/api/investimentos', { method: 'POST', body: JSON.stringify(body) }),
    editar: (id: string, body: any) =>
      req(`/api/investimentos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    /** `devolver`: desfaz também os lançamentos que ele fez nas contas (Antonio, 29/12/2026). */
    deletar: (id: string, opts?: { devolver?: boolean }) =>
      req<{ ok: boolean; devolvido?: { conta: string; delta: number; saldo_voltou: boolean }[]; avisos?: string[] }>(
        `/api/investimentos/${id}${opts?.devolver ? '?devolver=1' : ''}`, { method: 'DELETE' }),
    /** O que "excluir e desfazer" muda em cada conta, pra perguntar antes. */
    exclusao: (id: string) =>
      req<{ lancamentos: number; contas: { conta: string; delta: number; banco: boolean; existe: boolean }[] }>(
        `/api/investimentos/${id}/exclusao`),
    buscarTicker: (q: string) =>
      req<any[]>(`/api/investimentos/buscar-ticker?q=${encodeURIComponent(q)}`),
    buscarCripto: (q: string) =>
      req<any[]>(`/api/investimentos/buscar-cripto?q=${encodeURIComponent(q)}`),
    /** Cotação atual JÁ em reais (converte USD→BRL etc.) e na moeda base do grupo (`precoBase`). */
    cotacao: (ticker: string, tipo: 'acao' | 'cripto') =>
      req<{ precoBRL?: number; moeda?: string; precoOriginal?: number; moedaOriginal?: string; taxa?: number; variacaoDia?: number;
            precoBase?: number; moedaBase?: string; taxaBase?: number;
            /** Por que não veio: 'sem_cotacao' (o papel não tem) ou
             *  'falha_temporaria' (deu erro agora — vale tentar de novo). */
            motivo?: 'sem_cotacao' | 'falha_temporaria' }>(
        `/api/investimentos/cotacao?ticker=${encodeURIComponent(ticker)}&tipo=${tipo}`),
    /** "quanto este investimento vale hoje" — mexe SÓ no valor atual.
     *
     *  ⚠️ Rota PRÓPRIA, não o PUT genérico: aqui o `valor_aportado` não é nem
     *  aceito no corpo. Ele é quanto a pessoa colocou do bolso, e tocá-lo
     *  apagaria o lucro em vez de registrá-lo. */
    atualizarValor: (id: string, valor_atual: number) =>
      req<{ ok: boolean; investimento: any; temporario: boolean }>(
        `/api/investimentos/${id}/valor`, { method: 'PUT', body: JSON.stringify({ valor_atual }) }),
    atualizarPrecos: (phone: string) =>
      req<{ atualizados: number; total: number }>(`/api/investimentos/atualizar-precos/${phone}`, { method: 'POST' }),
    /** Caixinhas/cofrinhos do Open Finance (saldos reservados — fora do saldo da conta). */
    caixinhas: (phone: string) =>
      req<{ caixinhas: any[]; total: number; empresa?: any[] }>(`/api/investimentos/caixinhas/${phone}`),
    reserva: (phone: string) =>
      req<any>(`/api/investimentos/reserva/${phone}`),
    /** ⚠️ Campos OPCIONAIS: o servidor só grava o que vier. Mandar
     *  `meses_objetivo` junto do toggle devolveria a meta de quem escolheu 12
     *  meses para o default. */
    atualizarReserva: (phone: string, body: { meses_objetivo?: number; incluir_dividas?: boolean }) =>
      req(`/api/investimentos/reserva/${phone}`, { method: 'POST', body: JSON.stringify(body) }),

    /** Aportes, resgates e proventos que o BANCO reporta (migration 139).
     *  Vem do Open Finance, ao lado dos aportes lançados à mão. */
    movimentos: (phone: string, limite = 300) =>
      req<{ movimentos: any[]; totais: { aporte: number; resgate: number; provento: number; imposto: number } | null; pendente?: boolean }>(
        `/api/investimentos/${phone}/movimentos?limite=${limite}`),
    aportes: {
      listar: (phone: string) =>
        req<any[]>(`/api/investimentos/${phone}/aportes`),
      criar: (body: any) =>
        req('/api/investimentos/aportes', { method: 'POST', body: JSON.stringify(body) }),
      /**
       * Resgate — tira dinheiro do investimento.
       * O abatimento no investimento é PROPORCIONAL (aportado cai junto), pra
       * a rentabilidade não virar prejuízo depois de um saque parcial.
       * `wallet_id` opcional: credita o valor de volta numa conta.
       */
      resgatar: (body: { investimento_id: string; valor: number; descricao?: string; wallet_id?: string; data?: string }) =>
        req<any>('/api/investimentos/resgates', { method: 'POST', body: JSON.stringify(body) }),
      /**
       * Alterar um aporte lançado à mão (Cesar, dez/2026). O investimento e o
       * lançamento da conta, quando ligado, acompanham. Regra no backend:
       * services/editarAporteInvestimento.js.
       */
      editar: (id: string, body: { valor: number; quantidade?: number | null; data?: string; descricao?: string }) =>
        req<{ ok: true; conta: { nome: string; aviso: string | null } | null }>(
          `/api/investimentos/aportes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      /** Excluir aporte ou resgate: desfaz no investimento e apaga o lançamento da conta ligado. */
      excluir: (id: string) =>
        req<{ ok: true; conta: { nome: string; apagado?: boolean; aviso?: string } | null; aviso_cotas: boolean; sem_vinculo: boolean }>(
          `/api/investimentos/aportes/${id}`, { method: 'DELETE' }),
    },

    metas: {
      listar: (phone: string) =>
        req<any[]>(`/api/investimentos/${phone}/metas`),
      criar: (body: any) =>
        req('/api/investimentos/metas', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string) =>
        req(`/api/investimentos/metas/${id}`, { method: 'DELETE' }),
    },
  },

  // ── DIVISÃO DE COMPRA (migration 206, routes/divisoes.js) ────
  divisoes: {
    /** Divide (ou tira a divisão, com `divisao: null`) uma compra do cartão. */
    dividir: (id: string, body: { divisao: DivisaoPedido | null; aplicar_parcelas?: boolean }) =>
      req<{ ok: true; atualizadas: number; linhas: number; divisao: DivisaoPedido | null }>(
        `/api/divisoes/transacao/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    pessoas: () => req<{ pessoas: string[]; liberado: boolean }>('/api/divisoes/pessoas'),
    acertos: (cartaoId: string, competencia: string) =>
      req<{ acertos: AcertoDivisao[]; liberado: boolean }>(
        `/api/divisoes/acertos?cartao_id=${encodeURIComponent(cartaoId)}&competencia=${encodeURIComponent(competencia)}`),
    /** Acertos de UM gasto de conta dividido (migration 211). */
    acertosDoGasto: (gastoId: string) =>
      req<{ acertos: AcertoDivisao[]; liberado: boolean }>(`/api/divisoes/acertos?gasto_id=${encodeURIComponent(gastoId)}`),
    recebimentos: (walletId: string, esperado?: number) =>
      req<{ recebimentos: { id: string; data: string; valor: number; observacao: string }[]; conta: { id: string; nome: string; banco: boolean } }>(
        `/api/divisoes/recebimentos?wallet_id=${encodeURIComponent(walletId)}${esperado ? `&esperado=${esperado}` : ''}`),
    /** Acerto de uma FATURA (cartao_id + competencia) ou de um GASTO de conta (gasto_id). */
    registrarAcerto: (body: ({ cartao_id: string; competencia: string } | { gasto_id: string }) & {
      pessoa: string; valor: number;
      forma: 'conta' | 'vincular' | 'registro'; wallet_id?: string; transacao_id?: string;
    }) => req<{ ok: true; acerto: AcertoDivisao; transacao_id?: string }>('/api/divisoes/acertos', { method: 'POST', body: JSON.stringify(body) }),
    /** `lote`: desfaz também os registros feitos junto com ele (aba Divididos). */
    desfazerAcerto: (id: string, lote = false) =>
      req<{ ok: true; aviso?: string }>(`/api/divisoes/acertos/${id}${lote ? '?lote=1' : ''}`, { method: 'DELETE' }),
    /** Tudo o que o grupo dividiu, por pessoa (aba Divididos). */
    lista: () => req<{ liberado: boolean; pessoas: PessoaDividida[] }>('/api/divisoes/lista'),
    /** UM pagamento que quita vários itens da lista. `esperado` = o que a tela mostrou que faltava. */
    registrarPagamento: (body: {
      pessoa: string; itens: string[]; esperado: number; valor: number;
      forma: 'conta' | 'vincular' | 'registro'; wallet_id?: string; transacao_id?: string;
    }) => req<{ ok: true; acertos: number; transacao_id?: string }>('/api/divisoes/pagamento', { method: 'POST', body: JSON.stringify(body) }),
    /** A divisão de cada conta fixa do grupo (migration 212). */
    recorrencias: () =>
      req<{ recorrencias: { id: string; dividida_com: string; divisao_modo: 'metade' | 'valor'; divisao_valor: number | null; divisao_desde: string }[]; liberado: boolean }>(
        '/api/divisoes/recorrencias'),
    /** Divide (ou tira, com `divisao: null`) uma conta fixa. Vale do mês atual em diante. */
    dividirRecorrencia: (id: string, divisao: DivisaoPedido | null) =>
      req<{ ok: true; mudou: boolean; divididas: number }>(
        `/api/divisoes/recorrencia/${id}`, { method: 'PUT', body: JSON.stringify({ divisao }) }),
  },

  // ── DÍVIDAS (empréstimos, financiamentos, crediário) ─────────
  dividas: {
    listar: (phone: string) =>
      req<{ dividas: any[]; resumo: any }>(`/api/dividas/${phone}`),
    criar: (body: { phone: string; titulo: string; tipo: string; valor_total: number; valor_parcela?: number; parcelas_total?: number; parcelas_pagas?: number; credor?: string; taxa_juros?: number; indexador?: string; dia_vencimento?: number; data_inicio?: string; observacao?: string; categoria?: string | null }) =>
      req<any>('/api/dividas', { method: 'POST', body: JSON.stringify(body) }),
    editar: (id: string, body: any) =>
      req<any>(`/api/dividas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deletar: (id: string, phone: string) =>
      req(`/api/dividas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    pagar: (id: string, body: { phone: string; valor: number; tipo?: string; data_pagamento?: string; observacao?: string; numero_parcela?: number; wallet_id?: string | null; transacao_id?: string | null }) =>
      req<{ divida: any; quitada: boolean; debito?: any; semVinculo?: boolean }>(`/api/dividas/${id}/pagar`, { method: 'POST', body: JSON.stringify(body) }),
    quitar: (id: string, body: { phone: string; valor?: number; data_pagamento?: string; observacao?: string; wallet_id?: string | null }) =>
      req<{ divida: any; quitada: boolean; debito?: any }>(`/api/dividas/${id}/quitar`, { method: 'POST', body: JSON.stringify(body) }),
    pagamentos: (id: string) =>
      req<any[]>(`/api/dividas/${id}/pagamentos`),
    // Planilha de parcelas do banco (migration 224). O arquivo é lido no painel;
    // só número, vencimento, valor e saldo vão pro servidor.
    cronograma: (id: string) =>
      req<{ parcelas: ParcelaPlanilha[] }>(`/api/dividas/${id}/cronograma`),
    salvarCronograma: (id: string, body: { phone: string; parcelas: ParcelaPlanilha[]; parcelas_pagas: number; taxa_juros?: number | null }) =>
      req<{ divida: any; parcelas: number }>(`/api/dividas/${id}/cronograma`, { method: 'PUT', body: JSON.stringify(body) }),
    removerCronograma: (id: string, phone: string) =>
      req<{ divida: any }>(`/api/dividas/${id}/cronograma`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    // Débitos do extrato que parecem parcelas (sugestões) + débitos recentes de empréstimo (ligar à mão).
    conciliacao: (phone: string) =>
      req<{ sugestoes: SugestaoBaixaDivida[]; debitos: DebitoEmprestimo[] }>(`/api/dividas/conciliacao/${phone}`),
    // QUALQUER débito de conta (não só os com cara de empréstimo) — só quando a
    // pessoa abre "Procurar outro lançamento" no Pagar parcela.
    debitos: (phone: string, p: { q?: string; valor?: number; divida?: string }) => {
      const qs = new URLSearchParams();
      if (p.q) qs.set('q', p.q);
      if (p.valor) qs.set('valor', String(p.valor));
      if (p.divida) qs.set('divida', p.divida);
      return req<{ debitos: DebitoEmprestimo[] }>(`/api/dividas/debitos/${phone}?${qs.toString()}`);
    },
    toggleLembrete: (id: string, body: { phone: string; ativo: boolean }) =>
      req<any>(`/api/dividas/${id}/lembrete`, { method: 'PATCH', body: JSON.stringify(body) }),
    toggleLembretesGlobal: (phone: string, ativo: boolean) =>
      req<{ phone: string; lembretes_dividas: boolean }>(`/api/dividas/lembretes/${phone}`, { method: 'PATCH', body: JSON.stringify({ ativo }) }),
  },

  // ── DADOS PESSOAIS (aba privada do Grow, com PIN) ─────
  dados: {
    pin: {
      status:    (phone: string) => req<{ definido: boolean; travadoAte: string | null }>(`/api/dados/pin/status/${phone}`),
      definir:   (body: { phone: string; pinAtual?: string; pinNovo: string }) => req<{ ok: boolean }>('/api/dados/pin/definir', { method: 'POST', body: JSON.stringify(body) }),
      verificar: (body: { phone: string; pin: string }) => req<{ ok: boolean; restantes?: number; travadoAte?: string | null }>('/api/dados/pin/verificar', { method: 'POST', body: JSON.stringify(body) }),
      remover:   (body: { phone: string; pin: string }) => req<{ ok: boolean }>('/api/dados/pin/remover', { method: 'POST', body: JSON.stringify(body) }),
      resetar:   (body: { phone: string; pinNovo: string }) => req<{ ok: boolean }>('/api/dados/pin/resetar', { method: 'POST', body: JSON.stringify(body) }),
    },
    quadros: {
      listar:  (phone: string) => req<any[]>(`/api/dados/dados_quadros/${phone}`),
      criar:   (body: any) => req<any>('/api/dados/dados_quadros', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/dados/dados_quadros/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/dados/dados_quadros/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    secoes: {
      listar:      (phone: string, quadro_id: string) => req<any[]>(`/api/dados/dados_secoes/${phone}?quadro_id=${quadro_id}`),
      listarTodas: (phone: string) => req<any[]>(`/api/dados/dados_secoes/${phone}`),
      criar:   (body: any) => req<any>('/api/dados/dados_secoes', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/dados/dados_secoes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/dados/dados_secoes/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    itens: {
      listar:  (phone: string, secao_id: string) => req<any[]>(`/api/dados/dados_itens/${phone}?secao_id=${secao_id}`),
      criar:   (body: any) => req<any>('/api/dados/dados_itens', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/dados/dados_itens/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/dados/dados_itens/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    arquivo: {
      // `tamanho` (bytes): o servidor confere o espaço da pessoa antes de liberar o upload.
      uploadUrl:   (body: { phone: string; filename: string; tamanho?: number }) => req<{ path: string; token: string; nome: string }>('/api/dados/upload-url', { method: 'POST', body: JSON.stringify(body) }),
      /** Quanto a pessoa usa do Drive (`usado` null = não deu pra medir agora). */
      espaco:      (phone: string) => req<{ usado: number | null; arquivos: number | null; limite: number; gb_extra?: number; vende?: boolean; max_arquivo?: number }>(`/api/dados/espaco/${phone}`),
      downloadUrl: (body: { phone: string; path: string }) => req<{ url: string }>('/api/dados/download-url', { method: 'POST', body: JSON.stringify(body) }),
      todos:       (phone: string) => req<any[]>(`/api/dados/arquivos/${phone}`),
    },
    /** Notas do Drive (tabela `notas`, a mesma do "anota que …" do WhatsApp).
     *  Privadas por pessoa. Ver lib/notas.ts e services/notasPainel.js. */
    notas: {
      listar:  (phone: string) => req<import('@/lib/notas').Nota[]>(`/api/dados/notas/${phone}`),
      criar:   (body: { titulo?: string | null; texto?: string; categoria?: string | null; fixada?: boolean }) =>
        req<import('@/lib/notas').Nota>('/api/dados/notas', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: { titulo?: string | null; texto?: string; categoria?: string | null; fixada?: boolean }) =>
        req<import('@/lib/notas').Nota>(`/api/dados/notas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string) => req<{ ok: boolean }>(`/api/dados/notas/${id}`, { method: 'DELETE' }),
    },
    // Páginas do Drive (migration 222). Conflito de versão = erro 409 com `body.atual`.
    paginas: {
      listar:  (phone: string) => req<{ liberado: boolean; itens: PaginaItem[] }>(`/api/dados/paginas/${phone}`),
      buscar:  (q: string) => req<string[]>(`/api/dados/paginas-busca?q=${encodeURIComponent(q)}`),
      abrir:   (id: string) => req<Pagina>(`/api/dados/pagina/${id}`),
      criar:   (body: { titulo?: string; icone?: string | null; pai_id?: string | null; blocos?: Bloco[] }) =>
        req<Pagina>('/api/dados/paginas', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: { titulo?: string; icone?: string | null; blocos?: Bloco[]; versao?: number; fixada?: boolean; pai_id?: string | null }) =>
        req<Pagina>(`/api/dados/paginas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string) => req<{ ok: boolean }>(`/api/dados/paginas/${id}`, { method: 'DELETE' }),
    },
  },

  // ── GROW (segundo painel: hábitos, tarefas, humor, casa) ─────
  grow: {
    status: (phone: string) =>
      req<{ temAcesso: boolean; plano: string; planoGrow: string; painelAtivo: 'finance' | 'grow'; trial: { ativo: boolean; diasRestantes: number; inicio: string | null; fim: string | null } }>(`/api/grow/status/${phone}`),
    ativarTrial: (phone: string) =>
      req<{ ok: boolean; fim: string; diasRestantes: number }>(`/api/grow/ativar-trial/${phone}`, { method: 'POST' }),
    trocarPainel: (phone: string, painel: 'finance' | 'grow') =>
      req<{ ok: boolean; painelAtivo: 'finance' | 'grow' }>(`/api/grow/trocar-painel/${phone}`, { method: 'POST', body: JSON.stringify({ painel }) }),

    // ── Compartilhamento por aba (Casa + Coleções), por grupo ──
    shareConfig: {
      get: (phone: string) =>
        req<{ config: { casa: boolean; viagens: boolean; midia: boolean; leituras: boolean; veiculos?: boolean }; totalMembros: number; isAdmin: boolean }>(`/api/grow/share-config/${phone}`),
      set: (phone: string, aba: 'casa' | 'viagens' | 'midia' | 'leituras' | 'veiculos', valor: boolean) =>
        req<{ ok: boolean; config: { casa: boolean; viagens: boolean; midia: boolean; leituras: boolean; veiculos?: boolean } }>('/api/grow/share-config', { method: 'POST', body: JSON.stringify({ phone, aba, valor }) }),
    },

    // ── Veículos (migration 252, sugestão do Fábio) ──
    veiculos: {
      listar:  (phone: string) => req<import('./veiculos').RespostaVeiculos>(`/api/grow/veiculos/${phone}`),
      criar:   (body: Record<string, unknown>) => req<import('./veiculos').Veiculo>('/api/grow/veiculos', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: Record<string, unknown>) => req<import('./veiculos').Veiculo>(`/api/grow/veiculos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string) => req<{ ok: boolean }>(`/api/grow/veiculos/${id}`, { method: 'DELETE' }),
      servicos: {
        criar:   (veiculoId: string, body: Record<string, unknown>) => req<import('./veiculos').Servico>(`/api/grow/veiculos/${veiculoId}/servicos`, { method: 'POST', body: JSON.stringify(body) }),
        editar:  (id: string, body: Record<string, unknown>) => req<import('./veiculos').Servico>(`/api/grow/veiculos/servicos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
        deletar: (id: string) => req<{ ok: boolean }>(`/api/grow/veiculos/servicos/${id}`, { method: 'DELETE' }),
      },
    },

    // ── Coleções (Viagens, Bucket list, Mídia, Leituras) ──
    viagens: {
      listar:  (phone: string) => req<any[]>(`/api/grow/viagens/${phone}`),
      criar:   (body: any) => req<any>('/api/grow/viagens', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/grow/viagens/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/grow/viagens/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    bucketList: {
      listar:  (phone: string) => req<any[]>(`/api/grow/bucket_list/${phone}`),
      criar:   (body: any) => req<any>('/api/grow/bucket_list', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/grow/bucket_list/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/grow/bucket_list/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    midia: {
      listar:  (phone: string) => req<any[]>(`/api/grow/midia/${phone}`),
      criar:   (body: any) => req<any>('/api/grow/midia', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/grow/midia/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/grow/midia/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    leituras: {
      listar:  (phone: string) => req<any[]>(`/api/grow/leituras/${phone}`),
      criar:   (body: any) => req<any>('/api/grow/leituras', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/grow/leituras/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/grow/leituras/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    // Planejamento semanal (rotina) — blocos dia × horário, sem check-in.
    // `de`/`ate` delimitam os blocos PONTUAIS (vindos da Agenda); o template
    // (que repete toda semana) vem sempre.
    rotina: {
      listar: (phone: string, params?: { de?: string; ate?: string }) => {
        const q = new URLSearchParams();
        if (params?.de)  q.set('de', params.de);
        if (params?.ate) q.set('ate', params.ate);
        const qs = q.toString();
        return req<any[]>(`/api/grow/rotina/${phone}${qs ? `?${qs}` : ''}`);
      },
      /** `dias_semana` cria o mesmo bloco em vários dias de uma vez ("colar em todos"). */
      criar: (body: { phone: string; dia_semana?: number; dias_semana?: number[]; hora: string; titulo: string; cor?: string | null; data_especifica?: string | null }) =>
        req<any[]>('/api/grow/rotina', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: { phone: string; titulo?: string; hora?: string; cor?: string | null; dia_semana?: number }) =>
        req<any>(`/api/grow/rotina/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/rotina/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    habitos: {
      listar: (phone: string, params?: { dias?: number; incluir_arquivados?: boolean }) => {
        const q = new URLSearchParams();
        if (params?.dias) q.set('dias', String(params.dias));
        if (params?.incluir_arquivados) q.set('incluir_arquivados', 'true');
        const qs = q.toString();
        return req<{ habitos: any[]; registros: any[]; lembrete?: { ativo: boolean; horario: string | null } }>(`/api/grow/habitos/${phone}${qs ? `?${qs}` : ''}`);
      },
      criar: (body: { phone: string; nome: string; descricao?: string; icone?: string; cor?: string; frequencia?: string; dias_semana?: number[]; intervalo_dias?: number | null; intervalo_inicio?: string; horario_lembrete?: string | null; motivo?: string; tipo?: 'construir'|'eliminar'; ordem?: number; treino_id?: string; treino_duracao_padrao?: number | null }) =>
        req<any>('/api/grow/habitos', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: any) =>
        req<any>(`/api/grow/habitos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/habitos/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
      toggle: (id: string, body: { phone: string; data?: string }) =>
        req<any>(`/api/grow/habitos/${id}/toggle`, { method: 'POST', body: JSON.stringify(body) }),
      reordenar: (phone: string, ordens: Array<{ id: string; ordem: number }>) =>
        req<{ ok: boolean }>(`/api/grow/habitos/reordenar`, { method: 'POST', body: JSON.stringify({ phone, ordens }) }),
      lembrete: (phone: string, body: { ativo: boolean; horario?: string | null }) =>
        req<{ ok: boolean; lembrete: { ativo: boolean; horario: string | null } }>(`/api/grow/habitos/lembrete`, { method: 'POST', body: JSON.stringify({ phone, ...body }) }),
    },

    // Metas de vida (migration 221): o progresso vem pronto do servidor.
    metasVida: {
      listar: () => req<{ metas: MetaVida[]; podePeso?: boolean; indisponivel?: boolean }>('/api/grow/metas-vida'),
      opcoes: () => req<OpcoesMetaVida>('/api/grow/metas-vida/opcoes'),
      criar: (body: { tipo: TipoMetaVida; titulo: string; alvo: number; icone?: string | null; cor?: string | null; unidade?: string | null; habito_id?: string; peso_inicial?: number; atual?: number; inicio?: string; prazo?: string | null; registrar_peso?: boolean }) =>
        req<MetaVida>('/api/grow/metas-vida', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: Partial<{ titulo: string; alvo: number; icone: string | null; cor: string | null; unidade: string | null; habito_id: string; peso_inicial: number; inicio: string; prazo: string | null }>) =>
        req<MetaVida>(`/api/grow/metas-vida/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      progresso: (id: string, delta: number) =>
        req<MetaVida>(`/api/grow/metas-vida/${id}/progresso`, { method: 'POST', body: JSON.stringify({ delta }) }),
      apagar: (id: string) => req<{ ok: boolean }>(`/api/grow/metas-vida/${id}`, { method: 'DELETE' }),
    },

    // Mapa dos sonhos (migration 255): fotos das metas. Subir = preparar → storage → confirmar (lib/mapa-sonhos-imagem).
    mapaSonhos: {
      listar: () => req<MapaSonhos>('/api/grow/mapa-sonhos'),
      opcoes: () => req<OpcoesMapa>('/api/grow/mapa-sonhos/opcoes'),
      preparar: (body: { largura: number; altura: number; cor: string | null; tamanho: number; tamanho_mini: number }) =>
        req<{ id: string; path: string; token: string; path_mini: string; token_mini: string }>('/api/grow/mapa-sonhos/fotos', { method: 'POST', body: JSON.stringify(body) }),
      confirmar: (id: string) => req<FotoMapa>(`/api/grow/mapa-sonhos/fotos/${id}/confirmar`, { method: 'POST' }),
      editar: (id: string, body: Partial<{ frase: string | null; area: AreaMapa | null; meta: { tipo: 'vida' | 'dinheiro'; id: string } | null; destacar: boolean }>) =>
        req<FotoMapa>(`/api/grow/mapa-sonhos/fotos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      apagar: (id: string) => req<{ ok: boolean }>(`/api/grow/mapa-sonhos/fotos/${id}`, { method: 'DELETE' }),
      palavra: (palavra: string | null) => req<{ palavra: string | null }>('/api/grow/mapa-sonhos/palavra', { method: 'PUT', body: JSON.stringify({ palavra }) }),
      // Quadro livre (migration 256).
      quadro: (body: { formato: FormatoQuadro; itens: Array<{ id: string; pos?: PosicaoQuadro; moldura?: Moldura | null; recorte?: Recorte | null }> }) =>
        req<{ ok: boolean; salvas: number }>('/api/grow/mapa-sonhos/quadro', { method: 'PUT', body: JSON.stringify(body) }),
      ajustes: (body: Partial<{ modo: ModoMapa; formato: FormatoQuadro; tamanho: Partial<Record<FormatoQuadro, number>> }>) =>
        req<Record<string, unknown>>('/api/grow/mapa-sonhos/ajustes', { method: 'PUT', body: JSON.stringify(body) }),
      // Frases soltas (migration 257): a lista inteira.
      textos: (textos: TextoQuadro[]) => req<{ textos: TextoQuadro[] }>('/api/grow/mapa-sonhos/textos', { method: 'PUT', body: JSON.stringify({ textos }) }),
    },

    tarefas: {
      listar: (phone: string, params?: { concluida?: boolean; projeto_id?: string; prioridade?: string }) => {
        const q = new URLSearchParams();
        if (params?.concluida !== undefined) q.set('concluida', String(params.concluida));
        if (params?.projeto_id) q.set('projeto_id', params.projeto_id);
        if (params?.prioridade) q.set('prioridade', params.prioridade);
        const qs = q.toString();
        return req<any[]>(`/api/grow/tarefas/${phone}${qs ? `?${qs}` : ''}`);
      },
      criar: (body: {
        phone: string; titulo: string; descricao?: string; prioridade?: string;
        data_vencimento?: string | null; projeto_id?: string | null;
        tags?: string[]; status_kanban?: string;
        // Existiam na tabela e no POST desde sempre, mas fora deste tipo —
        // só o WhatsApp gravava. O painel passou a mandar os três.
        categoria?: string | null; recorrente?: boolean;
        frequencia_recorrencia?: string | null;
      }) =>
        req<any>('/api/grow/tarefas', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: any) =>
        req<any>(`/api/grow/tarefas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/tarefas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
      // Várias de uma vez: muda só o dia. `desfazer` devolve cada uma ao prazo anterior.
      reagendar: (quais: { ids: string[]; subtarefas: string[] }, data: string) =>
        req<ResultadoLote>('/api/grow/tarefas/reagendar', { method: 'POST', body: JSON.stringify({ ...quais, data }) }),
      desfazerReagendar: (para: string, itens: Mudada[]) =>
        req<ResultadoDesfazer>('/api/grow/tarefas/reagendar/desfazer', { method: 'POST', body: JSON.stringify({ para, itens }) }),
    },

    projetos: {
      listar: (phone: string) =>
        req<any[]>(`/api/grow/projetos/${phone}`),
      criar: (body: { phone: string; nome: string; descricao?: string; cor?: string; icone?: string; data_prazo?: string | null }) =>
        req<any>('/api/grow/projetos', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/projetos/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    humor: {
      /** Emoções × sintomas, padrões e alertas (services/bemEstar.js). */
      bemEstar: () => req<BemEstar>('/api/grow/bem-estar'),
      listar: (phone: string, dias?: number) =>
        req<any[]>(`/api/grow/humor/${phone}?dias=${dias || 30}`),
      registrar: (body: { phone: string; humor: number; nota?: string; gratidao?: string[]; energia?: number; sono_horas?: number; data?: string; emocoes?: string[] | null; sintomas?: string[] }) =>
        req<any>('/api/grow/humor', { method: 'POST', body: JSON.stringify(body) }),
      // Corrigir um registro (inclusive MUDAR O DIA). Dia ocupado: 409 'dia_ocupado'.
      editar: (id: string, body: Record<string, unknown>) =>
        req<any>(`/api/grow/humor/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      apagar: (id: string) => req<{ ok: boolean }>(`/api/grow/humor/${id}`, { method: 'DELETE' }),
    },

    compras: {
      listar: (phone: string) =>
        req<{ lista_id: string; itens: any[] }>(`/api/grow/lista-compras/${phone}`),
      adicionar: (body: { phone: string; nome: string; quantidade?: string; unidade?: string; categoria?: string; preco_estimado?: number }) =>
        req<any>('/api/grow/lista-compras/item', { method: 'POST', body: JSON.stringify(body) }),
      atualizar: (id: string, body: { phone: string; comprado?: boolean; nome?: string; quantidade?: string; categoria?: string }) =>
        req<any>(`/api/grow/lista-compras/item/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/lista-compras/item/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
      limpar: (phone: string) =>
        req(`/api/grow/lista-compras/limpar`, { method: 'POST', body: JSON.stringify({ phone }) }),
      enviarWhatsapp: (phone: string, destinatarios?: string[]) =>
        req<{ ok: boolean; enviados: number; destinatarios?: number }>(`/api/grow/lista-compras/enviar`, { method: 'POST', body: JSON.stringify({ phone, destinatarios }) }),
    },
    despensa: {
      listar: (phone: string) =>
        req<{ itens: any[]; contagem?: boolean }>(`/api/grow/despensa/${phone}`),
      adicionar: (body: { phone: string; nome: string; categoria?: string; status?: 'tem'|'acabando'|'acabou'; quantidade?: number; minimo?: number; ideal?: number | null; unidade?: string }) =>
        req<any>('/api/grow/despensa', { method: 'POST', body: JSON.stringify(body) }),
      atualizar: (id: string, body: { phone: string; status?: 'tem'|'acabando'|'acabou'; [campo: string]: string | number | null | undefined }) =>
        req<any>(`/api/grow/despensa/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      /** − e +: manda a DIFERENÇA, nunca o total (duas pessoas ao mesmo tempo). */
      ajustar: (id: string, body: { phone: string; delta: number }) =>
        req<any>(`/api/grow/despensa/${id}/ajustar`, { method: 'POST', body: JSON.stringify(body), keepalive: true }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/despensa/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    manutencoes: {
      listar: (phone: string) =>
        req<{ itens: any[] }>(`/api/grow/manutencoes/${phone}`),
      adicionar: (body: { phone: string; nome: string; icone?: string; frequencia_dias: number; ultima_data?: string | null; observacao?: string; lembrete_ativo?: boolean }) =>
        req<any>('/api/grow/manutencoes', { method: 'POST', body: JSON.stringify(body) }),
      atualizar: (id: string, body: { phone: string; nome?: string; icone?: string; frequencia_dias?: number; ultima_data?: string | null; observacao?: string; lembrete_ativo?: boolean }) =>
        req<any>(`/api/grow/manutencoes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      feito: (id: string, phone: string, data?: string) =>
        req<any>(`/api/grow/manutencoes/${id}/feito`, { method: 'POST', body: JSON.stringify({ phone, data }) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/manutencoes/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    receitas: {
      listar: (phone: string) =>
        req<{ itens: any[] }>(`/api/grow/receitas/${phone}`),
      adicionar: (body: { phone: string; nome: string; icone?: string; porcoes?: number | null; tempo_min?: number | null; modo_preparo?: string; ingredientes?: { nome: string; quantidade?: string; categoria?: string }[] }) =>
        req<any>('/api/grow/receitas', { method: 'POST', body: JSON.stringify(body) }),
      atualizar: (id: string, body: { phone: string; nome?: string; icone?: string; porcoes?: number | null; tempo_min?: number | null; modo_preparo?: string; ingredientes?: { nome: string; quantidade?: string; categoria?: string }[] }) =>
        req<any>(`/api/grow/receitas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      cozinhar: (id: string, phone: string) =>
        req<{ ok: boolean; receita: string; adicionados: string[]; jaTem: string[] }>(`/api/grow/receitas/${id}/cozinhar`, { method: 'POST', body: JSON.stringify({ phone }) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/receitas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
    /** Aniversários e datas comemorativas (migration 205) — repetem todo ano.
     *  `liberado: false` = a tabela ainda não existe. Ver lib/aniversarios.ts. */
    aniversarios: {
      listar:  (phone: string) => req<{ itens: import('@/lib/aniversarios').Aniversario[]; liberado: boolean }>(`/api/grow/aniversarios/${phone}`),
      criar:   (body: Record<string, unknown>) => req<import('@/lib/aniversarios').Aniversario>('/api/grow/aniversarios', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: Record<string, unknown>) => req<import('@/lib/aniversarios').Aniversario>(`/api/grow/aniversarios/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string) => req<{ ok: boolean }>(`/api/grow/aniversarios/${id}`, { method: 'DELETE' }),
    },
    // Subtarefas de tarefa e compromisso, e os arquivos da tarefa (migration 223).
    subtarefas: {
      listar:  (phone: string) => req<{ liberado: boolean; itens: Subtarefa[]; anexos_tarefas: Record<string, number>; eventos?: Record<string, import('@/lib/tarefasEvento').EventoSub> }>(`/api/grow/subtarefas/${phone}`),
      criar:   (dono: DonoSub, itens: Rascunho[]) => req<Subtarefa[]>('/api/grow/subtarefas', { method: 'POST', body: JSON.stringify({ ...dono, itens }) }),
      editar:  (id: string, body: Partial<Rascunho>) => req<Subtarefa>(`/api/grow/subtarefas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string) => req<{ ok: boolean }>(`/api/grow/subtarefas/${id}`, { method: 'DELETE' }),
    },
    anexosTarefa: {
      listar:    (dono: 'tarefa' | 'subtarefa', id: string) => req<AnexoAgenda[]>(`/api/grow/anexos-de/${dono}/${id}`),
      preparar:  (dono: 'tarefa' | 'subtarefa', id: string, body: { filename: string; tamanho: number }) => req<{ id: string; path: string; token: string }>(`/api/grow/anexos-de/${dono}/${id}`, { method: 'POST', body: JSON.stringify(body) }),
      confirmar: (id: string) => req<AnexoAgenda[]>(`/api/grow/anexo-tarefa/${id}/confirmar`, { method: 'POST' }),
      guardar:   (id: string) => req<AnexoAgenda[]>(`/api/grow/anexo-tarefa/${id}/drive`, { method: 'POST' }),
      remover:   (id: string) => req<AnexoAgenda[]>(`/api/grow/anexo-tarefa/${id}`, { method: 'DELETE' }),
    },
    anexos: {
      listar:    (compId: string) => req<AnexoAgenda[]>(`/api/grow/compromissos/${compId}/anexos`),
      preparar:  (compId: string, body: { filename: string; tamanho: number }) => req<{ id: string; path: string; token: string }>(`/api/grow/compromissos/${compId}/anexos`, { method: 'POST', body: JSON.stringify(body) }),
      confirmar: (id: string) => req<AnexoAgenda[]>(`/api/grow/anexos/${id}/confirmar`, { method: 'POST' }),
      guardar:   (id: string) => req<AnexoAgenda[]>(`/api/grow/anexos/${id}/drive`, { method: 'POST' }),
      remover:   (id: string) => req<AnexoAgenda[]>(`/api/grow/anexos/${id}`, { method: 'DELETE' }),
    },
    compromissos: {
      listar: (phone: string, range?: { de?: string; ate?: string }) => {
        const qs = new URLSearchParams();
        if (range?.de)  qs.set('de', range.de);
        if (range?.ate) qs.set('ate', range.ate);
        const q = qs.toString();
        return req<{ itens: any[] }>(`/api/grow/compromissos/${phone}${q ? `?${q}` : ''}`);
      },
      adicionar: (body: { phone: string; titulo: string; descricao?: string | null; data: string; data_fim?: string | null; intervalo_dias?: number | null; hora?: string | null; local?: string | null; categoria?: string; cor?: string; lembrete_ativo?: boolean; lembrete_antecedencia?: number }) =>
        req<any>('/api/grow/compromissos', { method: 'POST', body: JSON.stringify(body) }),
      atualizar: (id: string, body: { phone: string; titulo?: string; descricao?: string | null; data?: string; data_fim?: string | null; intervalo_dias?: number | null; hora?: string | null; local?: string | null; categoria?: string; cor?: string; lembrete_ativo?: boolean; lembrete_antecedencia?: number }) =>
        req<any>(`/api/grow/compromissos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/grow/compromissos/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
      // Fase 2 — feed unificado: compromissos + consultas + finanças + casa
      feed: (phone: string, range?: { de?: string; ate?: string }) => {
        const qs = new URLSearchParams();
        if (range?.de)  qs.set('de', range.de);
        if (range?.ate) qs.set('ate', range.ate);
        const q = qs.toString();
        return req<{ eventos: any[] }>(`/api/grow/agenda/feed/${phone}${q ? `?${q}` : ''}`);
      },
      // Fase 3 — briefing matinal (opt-in)
      briefing: {
        get: (phone: string) => req<{ ativo: boolean; horario: string }>(`/api/grow/agenda/briefing/${phone}`),
        salvar: (body: { phone: string; ativo?: boolean; horario?: string }) =>
          req<{ ok: boolean }>('/api/grow/agenda/briefing', { method: 'POST', body: JSON.stringify(body) }),
      },
    },
  },

  // ── GOOGLE AGENDA (migration 214) ────────────────────────────
  googleAgenda: {
    status: () => req<GoogleAgendaStatus>('/api/google-agenda/status'),
    conectar: () => req<{ url: string }>('/api/google-agenda/conectar', { method: 'POST', body: '{}' }),
    opcoes: (body: Partial<GoogleAgendaOpcoes>) => req<{ opcoes: GoogleAgendaOpcoes }>('/api/google-agenda/opcoes', { method: 'PUT', body: JSON.stringify(body) }),
    desconectar: (apagar: boolean) => req<{ ok: boolean; apagado: boolean }>('/api/google-agenda', { method: 'DELETE', body: JSON.stringify({ apagar }) }),
  },

  // ── AGENDA DO OUTLOOK (migration 240) — mesmo formato do Google ──
  outlookAgenda: {
    status: () => req<GoogleAgendaStatus>('/api/outlook-agenda/status'),
    conectar: () => req<{ url: string }>('/api/outlook-agenda/conectar', { method: 'POST', body: '{}' }),
    opcoes: (body: Partial<GoogleAgendaOpcoes>) => req<{ opcoes: GoogleAgendaOpcoes }>('/api/outlook-agenda/opcoes', { method: 'PUT', body: JSON.stringify(body) }),
    desconectar: (apagar: boolean, conta?: string) => req<{ ok: boolean; apagado: boolean }>('/api/outlook-agenda', { method: 'DELETE', body: JSON.stringify({ apagar, conta }) }),
  },

  // ── SAÚDE & CORPO (sub-aba do Sora Grow) ─────────────────────
  saude: {
    dashboard: (phone: string) => req<any>(`/api/saude/dashboard/${phone}`),

    perfil: {
      get:    (phone: string) => req<any>(`/api/saude/perfil/${phone}`),
      salvar: (phone: string, body: any) => req<any>(`/api/saude/perfil/${phone}`, { method: 'PUT', body: JSON.stringify({ ...body, phone }) }),
    },

    pesos: {
      /** `dias`: 30/90/365… ou 'todos' (o histórico inteiro). Padrão do servidor: 90. */
      listar:  (phone: string, dias?: number | 'todos') => req<RegistroPeso[]>(`/api/saude/pesos/${phone}${dias ? `?dias=${dias}` : ''}`),
      /** Sem `data`, o servidor usa HOJE em São Paulo. `substituiu` = já havia peso nesse dia. */
      criar:   (body: { phone: string; peso_kg: number; data?: string; observacao?: string }) =>
        req<RegistroPeso & { substituiu: boolean }>('/api/saude/pesos', { method: 'POST', body: JSON.stringify(body) }),
      /** 409 quando a data nova já tem outro peso. */
      editar:  (id: string, body: { peso_kg: number; data: string; observacao?: string | null }) =>
        req<RegistroPeso>(`/api/saude/pesos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/saude/pesos/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    agua: {
      listar:   (phone: string, dias?: number) => req<any[]>(`/api/saude/agua/${phone}${dias ? `?dias=${dias}` : ''}`),
      registrar:(body: { phone: string; ml: number; data?: string }) =>
        req<any>('/api/saude/agua', { method: 'POST', body: JSON.stringify(body) }),
      deletar:  (id: string, phone: string) =>
        req(`/api/saude/agua/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    metas: {
      get:    (phone: string) => req<any>(`/api/saude/metas/${phone}`),
      salvar: (phone: string, body: any) => req<any>(`/api/saude/metas/${phone}`, { method: 'PUT', body: JSON.stringify({ ...body, phone }) }),
    },

    refeicoes: {
      listar:  (phone: string, dias?: number) => req<any[]>(`/api/saude/refeicoes/${phone}${dias ? `?dias=${dias}` : ''}`),
      criar:   (body: any) => req<any>('/api/saude/refeicoes', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/saude/refeicoes/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    nutricao: {
      buscarAlimentos: (phone: string, q?: string) =>
        req<any[]>(`/api/saude/nutricao/alimentos?phone=${phone}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
      analisar:    (body: { phone: string; texto: string }) =>
        req<{ itens: any[] }>('/api/saude/nutricao/analisar', { method: 'POST', body: JSON.stringify(body) }),
      calcular:    (body: { phone: string; peso_kg: number; altura_cm: number; idade: number; sexo: 'M'|'F'|'outro'; nivel_atividade: string; objetivo: string; tipo_dieta?: string; salvar?: boolean }) =>
        req<any>('/api/saude/nutricao/calcular', { method: 'POST', body: JSON.stringify(body) }),
      diagnostico: (phone: string) =>
        req<{ macros_hoje: any; meta: any; diagnostico: any[] }>(`/api/saude/nutricao/diagnostico/${phone}`),
    },

    treinos: {
      catalogo:    (phone: string) => req<any[]>(`/api/saude/treinos/${phone}`),
      criar:       (body: any)     => req<any>('/api/saude/treinos', { method: 'POST', body: JSON.stringify(body) }),
      deletar:     (id: string, phone: string) =>
        req(`/api/saude/treinos/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
      registros:   (phone: string, dias?: number) =>
        req<any[]>(`/api/saude/treino-registros/${phone}${dias ? `?dias=${dias}` : ''}`),
      registrar:   (body: any) => req<any>('/api/saude/treino-registros', { method: 'POST', body: JSON.stringify(body) }),
      deletarReg:  (id: string, phone: string) =>
        req(`/api/saude/treino-registros/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    // Aba Treinos (migration 254): fichas, sessões com séries, exercícios próprios.
    treino: {
      painel:        () => req<import('@/lib/treinos/regras').Painel>('/api/saude/treino/painel'),
      criarFicha:    (body: unknown) => req<{ id: string }>('/api/saude/treino/fichas', { method: 'POST', body: JSON.stringify(body) }),
      criarLote:     (fichas: unknown[]) => req<{ criadas: number }>('/api/saude/treino/fichas/lote', { method: 'POST', body: JSON.stringify({ fichas }) }),
      editarFicha:   (id: string, body: unknown) => req<{ id: string }>(`/api/saude/treino/fichas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      ordenarFichas: (ids: string[]) => req('/api/saude/treino/fichas-ordem', { method: 'PUT', body: JSON.stringify({ ids }) }),
      apagarFicha:   (id: string) => req(`/api/saude/treino/fichas/${id}`, { method: 'DELETE' }),
      criarExercicio:(body: { nome: string; musculo: string; equipamento?: string | null }) =>
        req<import('@/lib/treinos/regras').ExercicioProprio>('/api/saude/treino/exercicios', { method: 'POST', body: JSON.stringify(body) }),
      apagarExercicio: (id: string) => req(`/api/saude/treino/exercicios/${id}`, { method: 'DELETE' }),
      salvarSessao:  (body: unknown) => req<{ registro: { id: string }; resumo: ResumoSessaoTreino }>('/api/saude/treino/sessoes', { method: 'POST', body: JSON.stringify(body) }),
      seriesDaSessao:(id: string) => req<{ exercicio_ref: string; exercicio_nome: string; musculo: string | null; ordem_exercicio: number; n: number; carga: number | null; reps: number | null }[]>(`/api/saude/treino/sessoes/${id}/series`),
      apagarSessao:  (id: string) => req(`/api/saude/treino/sessoes/${id}`, { method: 'DELETE' }),
    },

    consultas: {
      listar:  (phone: string, status?: string) =>
        req<any[]>(`/api/saude/consultas/${phone}${status ? `?status=${status}` : ''}`),
      criar:   (body: any) => req<any>('/api/saude/consultas', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/saude/consultas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/saude/consultas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    exames: {
      listar:  (phone: string, nome?: string) =>
        req<any[]>(`/api/saude/exames/${phone}${nome ? `?nome=${encodeURIComponent(nome)}` : ''}`),
      criar:   (body: any) => req<any>('/api/saude/exames', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/saude/exames/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    medicamentos: {
      listar:  (phone: string) => req<any[]>(`/api/saude/medicamentos/${phone}`),
      criar:   (body: any) => req<any>('/api/saude/medicamentos', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/saude/medicamentos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) =>
        req(`/api/saude/medicamentos/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
      tomar:   (id: string, body: { phone: string; datetime_planejado?: string; horario?: string }) =>
        req<any>(`/api/saude/medicamentos/${id}/tomar`, { method: 'POST', body: JSON.stringify(body) }),
      desfazer: (id: string, body: { phone: string; horario?: string }) =>
        req<any>(`/api/saude/medicamentos/${id}/desfazer`, { method: 'POST', body: JSON.stringify(body) }),
      doses:   (id: string, phone: string) =>
        req<any[]>(`/api/saude/medicamentos/${id}/doses?phone=${phone}`),
    },

    medidas: {
      listar: (phone: string) => req<any[]>(`/api/saude/medidas/${phone}`),
      criar:  (body: any) => req<any>('/api/saude/medidas', { method: 'POST', body: JSON.stringify(body) }),
    },

    fotos: {
      listar: (phone: string) => req<any[]>(`/api/saude/fotos/${phone}`),
      criar:  (body: any) => req<any>('/api/saude/fotos', { method: 'POST', body: JSON.stringify(body) }),
    },


    vacinas: {
      listar: (phone: string) => req<any[]>(`/api/saude/vacinas/${phone}`),
      criar:  (body: any) => req<any>('/api/saude/vacinas', { method: 'POST', body: JSON.stringify(body) }),
    },

    // Migration 216. O dono sai do login; toda escrita do ciclo e dos cuidados
    // devolve o estado novo inteiro.
    ciclo: {
      ler:           () => req<EstadoCiclo>('/api/saude/ciclo'),
      ativar:        (body: object) => req<EstadoCiclo>('/api/saude/ciclo/ativar', { method: 'POST', body: JSON.stringify(body) }),
      configurar:    (body: Partial<ConfigCiclo>) => req<EstadoCiclo>('/api/saude/ciclo/config', { method: 'PUT', body: JSON.stringify(body) }),
      apagarTudo:    () => req<EstadoCiclo>('/api/saude/ciclo', { method: 'DELETE' }),
      criarPeriodo:  (body: { data_inicio: string; data_fim?: string | null }) => req<EstadoCiclo>('/api/saude/ciclo/periodos', { method: 'POST', body: JSON.stringify(body) }),
      editarPeriodo: (id: string, body: { data_inicio?: string; data_fim?: string | null }) => req<EstadoCiclo>(`/api/saude/ciclo/periodos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      apagarPeriodo: (id: string) => req<EstadoCiclo>(`/api/saude/ciclo/periodos/${id}`, { method: 'DELETE' }),
      salvarDia:     (body: DiaCiclo) => req<EstadoCiclo>('/api/saude/ciclo/dias', { method: 'PUT', body: JSON.stringify(body) }),
    },
    sintomas: {
      listar: () => req<Sintoma[]>('/api/saude/sintomas'),
      criar:  (body: Partial<Sintoma>) => req<Sintoma>('/api/saude/sintomas', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: Partial<Sintoma>) => req<Sintoma>(`/api/saude/sintomas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      passou: (id: string) => req<Sintoma>(`/api/saude/sintomas/${id}/passou`, { method: 'POST' }),
      apagar: (id: string) => req<{ ok: boolean }>(`/api/saude/sintomas/${id}`, { method: 'DELETE' }),
    },
    pressao: {
      ler:    () => req<EstadoPressao>('/api/saude/pressao'),
      criar:  (body: object) => req<EstadoPressao>('/api/saude/pressao', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: object) => req<EstadoPressao>(`/api/saude/pressao/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      apagar: (id: string) => req<EstadoPressao>(`/api/saude/pressao/${id}`, { method: 'DELETE' }),
    },
    cuidados: {
      listar: () => req<Cuidado[]>('/api/saude/cuidados'),
      criar:  (body: object) => req<Cuidado[]>('/api/saude/cuidados', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: object) => req<Cuidado[]>(`/api/saude/cuidados/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      apagar: (id: string) => req<Cuidado[]>(`/api/saude/cuidados/${id}`, { method: 'DELETE' }),
      feito:  (id: string, body: { data: string; observacao?: string; arquivo_path?: string; arquivo_nome?: string }) => req<Cuidado[]>(`/api/saude/cuidados/${id}/feito`, { method: 'POST', body: JSON.stringify(body) }),
      desfazer: (registroId: string) => req<Cuidado[]>(`/api/saude/cuidados/registros/${registroId}`, { method: 'DELETE' }),
    },
  },

  // ── ESTUDOS (sub-aba do Sora Grow) ───────────────────────────
  estudos: {
    dashboard: (phone: string) => req<any>(`/api/estudos/dashboard/${phone}`),

    cursos: {
      listar:  (phone: string, params?: { tipo?: string; status?: string }) => {
        const q = new URLSearchParams();
        if (params?.tipo) q.set('tipo', params.tipo);
        if (params?.status) q.set('status', params.status);
        const qs = q.toString();
        return req<any[]>(`/api/estudos/cursos/${phone}${qs ? `?${qs}` : ''}`);
      },
      criar:   (body: any) => req<any>('/api/estudos/cursos', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/estudos/cursos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/estudos/cursos/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    disciplinas: {
      listar:  (phone: string, curso_id?: string) =>
        req<any[]>(`/api/estudos/disciplinas/${phone}${curso_id ? `?curso_id=${curso_id}` : ''}`),
      criar:   (body: any) => req<any>('/api/estudos/disciplinas', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/estudos/disciplinas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/estudos/disciplinas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    // Módulos e aulas do curso (migration 230). Quem escreve devolve o curso inteiro.
    conteudo: {
      ler:     (cursoId: string) => req<ConteudoDoCurso>(`/api/estudos/conteudo/${cursoId}`),
      criar:   (curso_id: string, modulos: ModuloNovo[]) => req<ConteudoDoCurso>('/api/estudos/conteudo', { method: 'POST', body: JSON.stringify({ curso_id, modulos }) }),
      mover:   (body: { curso_id: string; tipo: 'modulo' | 'aula'; id: string; passo: 1 | -1 }) => req<ConteudoDoCurso>('/api/estudos/conteudo/mover', { method: 'POST', body: JSON.stringify(body) }),
      concluirModulo: (body: { curso_id: string; disciplina_id: string | null; concluida: boolean }) => req<ConteudoDoCurso>('/api/estudos/conteudo/concluir-modulo', { method: 'POST', body: JSON.stringify(body) }),
      editarAula: (id: string, body: { titulo?: string; duracao_min?: number | null; disciplina_id?: string | null }) => req<ConteudoDoCurso>(`/api/estudos/aulas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      apagarAula: (id: string) => req<ConteudoDoCurso>(`/api/estudos/aulas/${id}`, { method: 'DELETE' }),
      concluirAula: (id: string, concluida: boolean, registrar = true) => req<{ aula: Aula; resumo: Resumo | null; registrou: boolean }>(`/api/estudos/aulas/${id}/concluir`, { method: 'POST', body: JSON.stringify({ concluida, registrar }) }),
    },

    provas: {
      listar:  (phone: string, params?: { curso_id?: string; realizada?: boolean }) => {
        const q = new URLSearchParams();
        if (params?.curso_id) q.set('curso_id', params.curso_id);
        if (params?.realizada !== undefined) q.set('realizada', String(params.realizada));
        const qs = q.toString();
        return req<any[]>(`/api/estudos/provas/${phone}${qs ? `?${qs}` : ''}`);
      },
      criar:   (body: any) => req<any>('/api/estudos/provas', { method: 'POST', body: JSON.stringify(body) }),
      editar:  (id: string, body: any) => req<any>(`/api/estudos/provas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/estudos/provas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    sessoes: {
      listar:  (phone: string, params?: { dias?: number; curso_id?: string; disciplina_id?: string }) => {
        const q = new URLSearchParams();
        if (params?.dias) q.set('dias', String(params.dias));
        if (params?.curso_id) q.set('curso_id', params.curso_id);
        if (params?.disciplina_id) q.set('disciplina_id', params.disciplina_id);
        const qs = q.toString();
        return req<any[]>(`/api/estudos/sessoes/${phone}${qs ? `?${qs}` : ''}`);
      },
      criar:   (body: any) => req<any>('/api/estudos/sessoes', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/estudos/sessoes/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },

    metas: {
      get:    (phone: string, curso_id?: string) =>
        req<any>(`/api/estudos/metas/${phone}${curso_id ? `?curso_id=${curso_id}` : ''}`),
      salvar: (phone: string, body: any) => req<any>(`/api/estudos/metas/${phone}`, { method: 'PUT', body: JSON.stringify({ ...body, phone }) }),
    },

    anotacoes: {
      listar:  (phone: string, params?: { disciplina_id?: string; curso_id?: string }) => {
        const q = new URLSearchParams();
        if (params?.disciplina_id) q.set('disciplina_id', params.disciplina_id);
        if (params?.curso_id) q.set('curso_id', params.curso_id);
        const qs = q.toString();
        return req<any[]>(`/api/estudos/anotacoes/${phone}${qs ? `?${qs}` : ''}`);
      },
      criar:   (body: any) => req<any>('/api/estudos/anotacoes', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string, phone: string) => req(`/api/estudos/anotacoes/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    },
  },

  // ── BÍBLIA (seção de estudos bíblicos do Grow) ───────────────
  biblia: {
    get:          (phone: string) => req<any>(`/api/biblia/${phone}`),
    definirPlano: (plano_id: string) => req<any>('/api/biblia/plano', { method: 'POST', body: JSON.stringify({ plano_id }) }),
    registrar:    (body: { plano_id?: string | null; dia?: number | null; referencia: string; duracao_min?: number; reflexao?: string | null }) =>
      req<any>('/api/biblia/leitura', { method: 'POST', body: JSON.stringify(body) }),
    remover:      (id: string) => req(`/api/biblia/leitura/${id}`, { method: 'DELETE' }),
    // Fase 2 — oração
    oracoes: {
      listar:  (phone: string) => req<any[]>(`/api/biblia/oracoes/${phone}`),
      criar:   (pedido: string) => req<any>('/api/biblia/oracoes', { method: 'POST', body: JSON.stringify({ pedido }) }),
      alternar: (id: string, respondida: boolean) => req<any>(`/api/biblia/oracoes/${id}`, { method: 'PUT', body: JSON.stringify({ respondida }) }),
      remover: (id: string) => req(`/api/biblia/oracoes/${id}`, { method: 'DELETE' }),
    },
    // Fase 2 — memorização (repetição espaçada)
    memo: {
      listar:  (phone: string) => req<{ versos: any[]; paraRevisar: number }>(`/api/biblia/memorizacao/${phone}`),
      criar:   (body: { referencia: string; texto?: string }) => req<any>('/api/biblia/memorizacao', { method: 'POST', body: JSON.stringify(body) }),
      revisar: (id: string, acertou: boolean) => req<any>(`/api/biblia/memorizacao/${id}/revisar`, { method: 'POST', body: JSON.stringify({ acertou }) }),
      remover: (id: string) => req(`/api/biblia/memorizacao/${id}`, { method: 'DELETE' }),
    },
  },

  // ── METAS E OBJETIVOS (planejamento financeiro) ──────────────
  // Consultor financeiro com IA (migration 236). Ver sora-backend/src/routes/consultor.js.
  consultor: {
    estado: () => req<ConsultorEstado>('/api/consultor/estado'),
    enviar: (texto: string) =>
      req<{ texto: string; creditos: number; saldo: ConsultorSaldo; acoes?: ConsultorAcao[] }>('/api/consultor/mensagem', { method: 'POST', body: JSON.stringify({ texto }) }),
    // Confirmar / cancelar / desfazer uma proposta. Não gastam crédito.
    acao: (id: string, oque: 'confirmar' | 'cancelar' | 'desfazer') =>
      req<{ ok: boolean; texto: string; acao: ConsultorAcao | null }>(`/api/consultor/acoes/${encodeURIComponent(id)}/${oque}`, { method: 'POST' }),
    limpar: () => req<{ ok: boolean }>('/api/consultor/conversa', { method: 'DELETE' }),
  },
  // Aba "Vale a pena?" (routes/valeAPena.js). Sem IA e sem crédito.
  valeAPena: {
    contexto: () => req<import('./vale-a-pena').ContextoVA>('/api/vale-a-pena/contexto'),
    analisar: (pedido: import('./vale-a-pena').PedidoVA) =>
      req<import('./vale-a-pena').ResultadoVA>('/api/vale-a-pena/analisar', { method: 'POST', body: JSON.stringify(pedido) }),
    lembrar: (pedido: import('./vale-a-pena').PedidoLembreteVA) =>
      req<{ ok: true; id: string; data: string; hora: string; repetido?: boolean }>('/api/vale-a-pena/lembrar', { method: 'POST', body: JSON.stringify(pedido) }),
  },
  metas: {
    listar: (phone: string) =>
      req<any[]>(`/api/metas/${phone}`),
    criar: (body: { phone: string; titulo: string; descricao?: string; valor_objetivo: number; valor_atual?: number; data_alvo?: string | null; imagem_url?: string | null; cor?: string; icone?: string; itens?: { id: string; nome: string; valor: number }[] }) =>
      req<any>('/api/metas', { method: 'POST', body: JSON.stringify(body) }),
    editar: (id: string, body: any) =>
      req<any>(`/api/metas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deletar: (id: string, phone: string) =>
      req(`/api/metas/${id}`, { method: 'DELETE', body: JSON.stringify({ phone }) }),
    aportar: (id: string, body: { phone: string; valor: number; observacao?: string; data?: string; wallet_id?: string | null }) =>
      req<any>(`/api/metas/${id}/aporte`, { method: 'POST', body: JSON.stringify(body) }),
    resgatar: (id: string, body: { phone: string; valor: number; observacao?: string; data?: string; wallet_id?: string | null }) =>
      req<any>(`/api/metas/${id}/resgate`, { method: 'POST', body: JSON.stringify(body) }),
  },

  // ── SORA WRAPPED (resumos compartilháveis) ───────────────────
  wrapped: {
    financas: (phone: string, periodo?: string) =>
      req<any>(`/api/wrapped/financas/${phone}${periodo ? `?periodo=${periodo}` : ''}`),
    grow: (phone: string, periodo?: string) =>
      req<any>(`/api/wrapped/grow/${phone}${periodo ? `?periodo=${periodo}` : ''}`),
  },

  // ── SORA NO CHATGPT / CLAUDE (servidor MCP + OAuth, sora-backend/src/routes/mcp.js) ──
  // Identidade pelo JWT (sem telefone): quem tem só e-mail também conecta.
  iaConectada: {
    /** Confere o pedido que o ChatGPT mandou pra tela de consentimento. */
    pedido: (params: Record<string, string>) =>
      req<{ ok: true; cliente: { nome: string; logo: string | null; host: string; chave?: string; empresa?: string }; escopo: string;
        acesso: import('@/lib/ia-conectada').AcessoIa; email: string | null }>(
        `/api/ia-conectada/pedido?${qs(params)}`),
    aprovar: (params: Record<string, string>) =>
      req<{ ok: boolean; url: string }>('/api/ia-conectada/aprovar', { method: 'POST', body: JSON.stringify(params) }),
    negar: (params: Record<string, string>) =>
      req<{ ok: boolean; url: string | null }>('/api/ia-conectada/negar', { method: 'POST', body: JSON.stringify(params) }),
    conexoes: () => req<import('@/lib/ia-conectada').EstadoIa>('/api/ia-conectada/conexoes'),
    desconectar: (id: string) =>
      req<{ ok: boolean; revogada: boolean }>(`/api/ia-conectada/conexoes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  // ── WIDGETS DO CELULAR (fase 2 — sora-backend/src/routes/widget.js) ────
  widget: {
    estado: () => req<import('@/lib/widgets').EstadoWidgets>('/api/widget/aparelhos'),
    codigo: () => req<{ codigo: string; expira_em: string }>('/api/widget/codigo', { method: 'POST' }),
    desconectar: (id: string) =>
      req<{ ok: boolean }>(`/api/widget/aparelhos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  // ── NEGÓCIOS (CFO de bolso — DRE, integrações, custos, IA) ────
  negocios: {
    // Multi-empresa (ilimitadas no Premium). `tipo` define como a aba se
    // adapta: digital = integrações/DRE · fisico = caixa/contas/equipe.
    empresas: {
      listar: (phone: string) =>
        req<Empresa[]>(`/api/negocios/empresas/${phone}`),
      criar: (body: Partial<Empresa> & { nome: string }) =>
        req<{ ok: boolean; empresa: Empresa }>('/api/negocios/empresas', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: Partial<Empresa> & { nome: string }) =>
        req<{ ok: boolean; empresa: Empresa }>(`/api/negocios/empresas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      arquivar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/empresas/${id}`, { method: 'DELETE' }),
    },
    // ── Acessos: a EQUIPE que opera a empresa pelo app (empresa_membros) ──
    // Não confundir com a aba Equipe (folha/funcionários). Só admin gerencia.
    acessos: {
      listar: (empresaId: string) =>
        req<{ membros: MembroEmpresa[]; convites: ConviteEmpresa[] }>(`/api/negocios/empresas/${empresaId}/membros`),
      convidar: (empresaId: string, papel: 'admin' | 'operador' | 'leitura') =>
        req<{ ok: boolean; codigo: string }>(`/api/negocios/empresas/${empresaId}/convite`, { method: 'POST', body: JSON.stringify({ papel }) }),
      trocarPapel: (empresaId: string, userId: string, papel: 'admin' | 'operador' | 'leitura') =>
        req<{ ok: boolean }>(`/api/negocios/empresas/${empresaId}/membros/${userId}`, { method: 'PATCH', body: JSON.stringify({ papel }) }),
      remover: (empresaId: string, userId: string) =>
        req<{ ok: boolean }>(`/api/negocios/empresas/${empresaId}/membros/${userId}`, { method: 'DELETE' }),
      // Aceitar convite (reusa /convite-empresa/[codigo] no front). Não exige
      // plano: aceitar cria o vínculo; operar é que depende do Platinum.
      resolverConvite: (codigo: string) =>
        req<{ ok: boolean; empresa_id: string; empresa_nome: string; papel: string; tem_plano: boolean }>(`/api/negocios/convite-empresa/${codigo}`),
      aceitarConvite: (codigo: string) =>
        req<{ ok: boolean; empresa_id: string; tem_plano: boolean }>(`/api/negocios/convite-empresa/${codigo}/aceitar`, { method: 'POST' }),
    },
    // Painel da loja física: TODOS os números numa chamada só (evita 4 idas ao
    // Render pra desenhar uma tela). Valores em CENTAVOS.
    indicadores: (phone: string, empresa_id: string, mes?: string) =>
      req<IndicadoresNegocio>(
        `/api/negocios/indicadores/${phone}?empresa_id=${empresa_id}${mes ? `&mes=${mes}` : ''}`,
      ),
    // ── Operação: clientes, produtos e vendas (migration 106) ────────────
    clientes: {
      listar: (phone: string, empresa_id: string, q?: string) =>
        req<ClienteNegocio[]>(`/api/negocios/clientes/${phone}?empresa_id=${empresa_id}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
      // Ficha = cadastro + o que ele já comprou (responde "quanto vale").
      ficha: (phone: string, id: string) =>
        req<ClienteFicha>(`/api/negocios/clientes/${phone}/${id}`),
      criar: (body: Partial<ClienteNegocio> & { empresa_id: string; nome: string }) =>
        req<{ ok: boolean; cliente: ClienteNegocio }>('/api/negocios/clientes', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: Partial<ClienteNegocio>) =>
        req<{ ok: boolean; cliente: ClienteNegocio }>(`/api/negocios/clientes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      arquivar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/clientes/${id}`, { method: 'DELETE' }),
    },
    produtos: {
      // `codigo` busca exata (scanner de código de barras); `q` busca por texto.
      listar: (phone: string, empresa_id: string, opts?: { q?: string; codigo?: string }) => {
        const p = new URLSearchParams({ empresa_id });
        if (opts?.q)      p.set('q', opts.q);
        if (opts?.codigo) p.set('codigo', opts.codigo);
        return req<ProdutoNegocio[]>(`/api/negocios/produtos/${phone}?${p.toString()}`);
      },
      criar: (body: Partial<ProdutoNegocio> & { empresa_id: string; nome: string }) =>
        req<{ ok: boolean; produto: ProdutoNegocio }>('/api/negocios/produtos', { method: 'POST', body: JSON.stringify(body) }),
      // `estoque` só vem quando o controle foi LIGADO nesta chamada: o
      // servidor reconstrói o saldo do histórico já lançado e devolve quanto
      // entrou, pra a tela poder dizer de onde veio o número.
      editar: (id: string, body: Partial<ProdutoNegocio>) =>
        req<{ ok: boolean; produto: ProdutoNegocio; estoque: { movimentos: number; saldo: number } | null }>(
          `/api/negocios/produtos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      arquivar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/produtos/${id}`, { method: 'DELETE' }),
    },
    vendas: {
      listar: (phone: string, empresa_id: string, opts?: { mes?: string; cliente_id?: string; status?: string }) => {
        const p = new URLSearchParams({ empresa_id, ...(opts || {}) } as any);
        return req<VendaNegocio[]>(`/api/negocios/vendas/${phone}?${p.toString()}`);
      },
      // Registra a venda E o dinheiro dela (lançamento no caixa).
      criar: (body: {
        empresa_id: string;
        itens: { produto_id?: string | null; nome?: string; quantidade: number; preco_unit?: number; custo_unit?: number }[];
        cliente_id?: string | null; cliente_nome?: string; desconto?: number;
        forma_pagamento?: string; status?: 'pago' | 'pendente'; vencimento?: string;
        data?: string; conta_id?: string | null; observacao?: string;
        /** quem vendeu — o backend calcula e congela a comissão a partir daqui */
        vendedor_id?: string | null;
      }) => req<{ ok: boolean; venda: VendaNegocio }>('/api/negocios/vendas', { method: 'POST', body: JSON.stringify(body) }),
      cancelar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/vendas/${id}`, { method: 'DELETE' }),
    },
    // ── Estoque e compras (migration 107) ────────────────────────────────
    estoque: {
      listar: (phone: string, empresa_id: string) =>
        req<{ produtos: ItemEstoque[]; resumo: ResumoEstoque | null }>(
          `/api/negocios/estoque/${phone}?empresa_id=${empresa_id}`),
      // Acerto manual: contagem, perda/quebra, devolução.
      ajustar: (body: {
        empresa_id: string; produto_id: string; tipo: 'entrada' | 'saida';
        quantidade: number; motivo?: 'ajuste' | 'perda' | 'devolucao';
        custo_unit?: number; observacao?: string;
      }) => req<{ ok: boolean; saldo: number; custo: number }>(
        '/api/negocios/estoque/ajuste', { method: 'POST', body: JSON.stringify(body) }),
    },
    fornecedores: {
      listar: (phone: string, empresa_id: string) =>
        req<FornecedorNegocio[]>(`/api/negocios/fornecedores/${phone}?empresa_id=${empresa_id}`),
      criar: (body: Partial<FornecedorNegocio> & { empresa_id: string; nome: string }) =>
        req<{ ok: boolean; fornecedor: FornecedorNegocio }>('/api/negocios/fornecedores', { method: 'POST', body: JSON.stringify(body) }),
      arquivar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/fornecedores/${id}`, { method: 'DELETE' }),
    },
    compras: {
      listar: (phone: string, empresa_id: string) =>
        req<CompraNegocio[]>(`/api/negocios/compras/${phone}?empresa_id=${empresa_id}`),
      // Gera conta a pagar; só entra no estoque quando `status='recebida'`.
      criar: (body: {
        empresa_id: string;
        itens: { produto_id?: string | null; nome: string; quantidade: number; custo_unit: number }[];
        fornecedor_id?: string | null; fornecedor_nome?: string;
        status?: 'pedida' | 'recebida'; a_prazo?: boolean; vencimento?: string;
        data?: string; conta_id?: string | null; observacao?: string;
      }) => req<{ ok: boolean; compra: CompraNegocio }>('/api/negocios/compras', { method: 'POST', body: JSON.stringify(body) }),
      // É aqui que a mercadoria pedida entra no estoque.
      receber: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/compras/${id}/receber`, { method: 'POST' }),
    },
    // Centros de custo (migration 105) — "qual parte do negócio gastou isto".
    centrosCusto: {
      listar: (phone: string, empresa_id: string) =>
        req<CentroCusto[]>(`/api/negocios/centros-custo/${phone}?empresa_id=${empresa_id}`),
      criar: (body: { empresa_id: string; nome: string; cor?: string }) =>
        req<{ ok: boolean; centro: CentroCusto }>('/api/negocios/centros-custo', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: { nome?: string; cor?: string }) =>
        req<{ ok: boolean; centro: CentroCusto }>(`/api/negocios/centros-custo/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      arquivar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/centros-custo/${id}`, { method: 'DELETE' }),
    },
    // Contas do negócio (caixas nomeadas) por empresa — migration 095.
    contas: {
      listar: (phone: string, empresa_id: string) =>
        req<ContaNegocio[]>(`/api/negocios/contas/${phone}?empresa_id=${empresa_id}`),
      criar: (body: { empresa_id: string; nome: string; tipo?: string; saldo_inicial?: number; cor?: string }) =>
        req<{ ok: boolean; conta: ContaNegocio }>('/api/negocios/contas', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: { nome?: string; tipo?: string; saldo_inicial?: number; cor?: string }) =>
        req<{ ok: boolean; conta: ContaNegocio }>(`/api/negocios/contas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      arquivar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/contas/${id}`, { method: 'DELETE' }),
      // Conta do banco (Open Finance) alimentando a conta da empresa — migration 189.
      bancosDisponiveis: (phone: string, empresa_id: string) =>
        req<{ dono: boolean; contas: ContaBancoDisponivel[] }>(`/api/negocios/contas-banco/${phone}?empresa_id=${empresa_id}`),
      // `fora_do_pessoal` (padrão sim, migration 192): as movimentações da conta
      // saem das finanças PESSOAIS. Conta mista (pessoal e empresa) manda false.
      vincularBanco: (id: string, wallet_id: string, fora_do_pessoal = true) =>
        req<{ ok: boolean; inseridos: number; juntados: number; atualizados: number; foraDoPessoal?: number }>(`/api/negocios/contas/${id}/vincular-banco`, { method: 'POST', body: JSON.stringify({ wallet_id, fora_do_pessoal }) }),
      desvincularBanco: (id: string) =>
        req<{ ok: boolean; devolvidas?: number }>(`/api/negocios/contas/${id}/vincular-banco`, { method: 'DELETE' }),
      /** Muda "esta conta é só da empresa" e aplica ao que ela já trouxe. */
      foraDoPessoal: (id: string, ativo: boolean) =>
        req<{ ok: boolean; fora_do_pessoal: boolean; mudaram: number }>(`/api/negocios/contas/${id}/fora-do-pessoal`, { method: 'POST', body: JSON.stringify({ ativo }) }),
      /** Traz pro caixa os meses ANTERIORES ao vínculo ('YYYY-MM'): só recua, até 12 meses. */
      trazerDesde: (id: string, mes: string) =>
        req<{ ok: boolean; desde: string; inseridos: number; juntados: number; atualizados: number }>(`/api/negocios/contas/${id}/trazer-desde`, { method: 'POST', body: JSON.stringify({ mes }) }),
      /** Mostrar as reservas (caixinhas) desta conta também na aba Investimentos pessoal (migration 193). */
      reservasNoPessoal: (id: string, ativo: boolean) =>
        req<{ ok: boolean; reservas_no_pessoal: boolean }>(`/api/negocios/contas/${id}/reservas-no-pessoal`, { method: 'POST', body: JSON.stringify({ ativo }) }),
      trazerDoBanco: (id: string) =>
        req<{ ok: boolean; inseridos: number; juntados: number; atualizados: number }>(`/api/negocios/contas/${id}/espelhar`, { method: 'POST' }),
    },
    // Livro caixa: entradas, saídas e contas a pagar (saída pendente).
    // `valor` SEMPRE em centavos.
    lancamentos: {
      // `status:'pendente'` + `tipo:'entrada'` = contas a RECEBER;
      // + `tipo:'saida'` = contas a PAGAR. `periodo` recorta o fluxo de caixa
      // (hoje·semana·trimestre·ano) e ignora `mes`.
      listar: (phone: string, params: {
        empresa_id: string; mes?: string; status?: string;
        tipo?: 'entrada' | 'saida'; periodo?: 'hoje' | 'semana' | 'mes' | 'trimestre' | 'ano';
      }) => {
        const q = new URLSearchParams(
          Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== '')) as any,
        ).toString();
        return req<Lancamento[]>(`/api/negocios/lancamentos/${phone}?${q}`);
      },
      // `recorrencia` (semanal|mensal|anual) cria uma conta que SE REPETE: o
      // servidor gera as próximas em aberto e devolve quantas (`gerados`).
      criar: (body: Partial<Lancamento> & { empresa_id: string; tipo: string; descricao: string; valor: number; data: string; centro_custo_id?: string | null }) =>
        req<{ ok: boolean; lancamento: Lancamento; gerados?: number }>('/api/negocios/lancamentos', { method: 'POST', body: JSON.stringify(body) }),
      // `aplicar_serie`: a mudança vale também pras próximas em aberto da série.
      editar: (id: string, body: Partial<Lancamento> & { aplicar_serie?: boolean; aprender?: boolean; centro_custo_id?: string | null }) =>
        req<{ ok: boolean; lancamento: Lancamento; aplicadas?: number }>(`/api/negocios/lancamentos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      /** "Parar de repetir": apaga as próximas em aberto; esta e as pagas ficam. */
      pararSerie: (id: string) =>
        req<{ ok: boolean; removidas: number }>(`/api/negocios/lancamentos/${id}/parar-serie`, { method: 'POST' }),
      /** Quita a conta em aberto com um lançamento que veio do banco (valor diferente). */
      baixaBanco: (id: string, bancoId: string) =>
        req<{ ok: boolean; lancamento: Lancamento }>(`/api/negocios/lancamentos/${id}/baixa-banco`, {
          method: 'POST', body: JSON.stringify({ banco_id: bancoId }),
        }),
      /** Regras aprendidas do caixa (o "aprende", migration 192). */
      regras: {
        listar: (phone: string, empresa_id: string) =>
          req<{ regras: RegraNegocio[]; semMigration?: boolean }>(`/api/negocios/regras/${phone}?empresa_id=${empresa_id}`),
        /** Troca a categoria; acerta o que ainda está "a classificar". */
        editar: (id: string, categoria: string) =>
          req<{ ok: boolean; regra: RegraNegocio; aplicadas: number }>(`/api/negocios/regras/${id}`, {
            method: 'PUT', body: JSON.stringify({ categoria }),
          }),
        /** Para de classificar os próximos; o que já foi classificado fica. */
        apagar: (id: string) =>
          req<{ ok: boolean }>(`/api/negocios/regras/${id}`, { method: 'DELETE' }),
      },
      /** "Chegou do banco, parecido com esta conta": pares sugeridos (só lê). */
      conciliacaoBanco: (phone: string, empresa_id: string) =>
        req<{ sugestoes: { aberto: Lancamento; banco: Lancamento; diferenca: number }[] }>(
          `/api/negocios/conciliacao-banco/${phone}?empresa_id=${empresa_id}`),
      deletar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/lancamentos/${id}`, { method: 'DELETE' }),
    },
    // Categorias PRÓPRIAS da empresa (migration 196). O lançamento guarda o
    // NOME; renomear/juntar/remover levam os lançamentos junto (no servidor).
    categorias: {
      listar: (phone: string, empresa_id: string) =>
        req<{ categorias: CategoriaPropria[]; semMigration?: boolean }>(
          `/api/negocios/categorias/${phone}?empresa_id=${empresa_id}`),
      /** Cria, ou atualiza ícone/natureza da que já existe com esse nome. */
      salvar: (body: { empresa_id: string; tipo: TipoLancamento; nome: string; icone?: string | null; natureza?: 'fixa' | 'variavel' | null }) =>
        req<{ ok: boolean; criada: boolean }>('/api/negocios/categorias', { method: 'POST', body: JSON.stringify(body) }),
      /** 409 com `existente` quando o nome novo é de outra → reenviar com `juntar`. */
      renomear: (body: { empresa_id: string; tipo: TipoLancamento; de: string; para: string; juntar?: boolean }) =>
        req<{ ok: boolean; nome: string; lancamentos: number; juntou: boolean }>('/api/negocios/categorias/renomear', {
          method: 'POST', body: JSON.stringify(body),
        }),
      /** Sem lançamento apaga; com, `acao` move (pra `para`) ou só tira da lista. */
      remover: (body: { empresa_id: string; tipo: TipoLancamento; nome: string; acao?: 'mover' | 'ocultar'; para?: string }) =>
        req<{ ok: boolean; lancamentos?: number }>('/api/negocios/categorias/remover', {
          method: 'POST', body: JSON.stringify(body),
        }),
    },
    // Quadro de pessoal + folha. `pagar` gera um lançamento de saída
    // (categoria 'folha') vinculado ao funcionário — sem estrutura paralela.
    funcionarios: {
      listar: (phone: string, empresa_id: string) =>
        req<Funcionario[]>(`/api/negocios/funcionarios/${phone}?empresa_id=${empresa_id}`),
      criar: (body: Partial<Funcionario> & { empresa_id: string; nome: string }) =>
        req<{ ok: boolean; funcionario: Funcionario }>('/api/negocios/funcionarios', { method: 'POST', body: JSON.stringify(body) }),
      editar: (id: string, body: Partial<Funcionario> & { nome: string }) =>
        req<{ ok: boolean; funcionario: Funcionario }>(`/api/negocios/funcionarios/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      arquivar: (id: string) =>
        req<{ ok: boolean }>(`/api/negocios/funcionarios/${id}`, { method: 'DELETE' }),
      pagar: (id: string, body?: { valor?: number; data?: string; forma_pagamento?: string; status?: string }) =>
        req<{ ok: boolean; lancamento: any }>(`/api/negocios/funcionarios/${id}/pagar`, { method: 'POST', body: JSON.stringify(body || {}) }),
      pagarComissao: (id: string) =>
        req<{ ok: boolean; total?: number; nada?: boolean }>(
          `/api/negocios/funcionarios/${id}/pagar-comissao`, { method: 'POST', body: '{}' }),
      // Mês inteiro numa chamada: salário, comissão devida e encargos por pessoa.
      equipe: (phone: string, empresaId: string, mes?: string, inssPatronal?: boolean) => {
        const q = new URLSearchParams({ empresa_id: empresaId });
        if (mes) q.set('mes', mes);
        if (inssPatronal) q.set('inss_patronal', '1');
        return req<import('./funcionarios').ResumoEquipe>(`/api/negocios/equipe/${phone}?${q}`);
      },
    },
    integracoes: {
      listar: (phone: string) =>
        req<any[]>(`/api/negocios/integracoes/${phone}`),
      conectar: (body: { phone: string; plataforma: string; credenciais: any; apelido?: string }) =>
        req<{ ok: boolean; integracao: { id: string; webhook_secret: string } }>('/api/negocios/integracoes', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string) =>
        req(`/api/negocios/integracoes/${id}`, { method: 'DELETE' }),
      importarHistorico: (id: string) =>
        req<{ ok: boolean; job: string }>(`/api/negocios/integracoes/${id}/importar-historico`, { method: 'POST' }),
    },
    // DRE é POR EMPRESA (fase 5). Sem empresa_id o backend cai na primeira
    // ativa — compat com chamadas antigas.
    dre: {
      get: (phone: string, periodo?: string, empresaId?: string) => {
        const q = new URLSearchParams();
        if (periodo) q.set('periodo', periodo);
        if (empresaId) q.set('empresa_id', empresaId);
        const s = q.toString();
        return req<any>(`/api/negocios/dre/${phone}${s ? `?${s}` : ''}`);
      },
      detalhado: (phone: string, periodo?: string) =>
        req<any>(`/api/negocios/dre-detalhado/${phone}${periodo ? `?periodo=${periodo}` : ''}`),
      // Cascata completa + ponto de equilíbrio + histórico (fase 4).
      gerencial: (phone: string, periodo?: string, empresaId?: string) => {
        const q = new URLSearchParams();
        if (periodo) q.set('periodo', periodo);
        if (empresaId) q.set('empresa_id', empresaId);
        const s = q.toString();
        return req<import('./dre').DreGerencial | null>(
          `/api/negocios/dre-gerencial/${phone}${s ? `?${s}` : ''}`);
      },
      recalcular: (body: { phone: string; periodo?: string; empresa_id?: string }) =>
        req<any>('/api/negocios/dre/recalcular', { method: 'POST', body: JSON.stringify(body) }),
    },
    eventos: {
      listar: (phone: string, params?: { limit?: number; offset?: number; tipo?: string; plataforma?: string; periodo?: string }) => {
        // Mesmo `qs` do resto: chave sem valor não pode virar "undefined".
        const q = qs(params as any);
        return req<{ eventos: any[]; total: number }>(`/api/negocios/eventos/${phone}${q ? `?${q}` : ''}`);
      },
    },
    custos: {
      listar: (phone: string, periodo?: string) =>
        req<any[]>(`/api/negocios/custos/${phone}${periodo ? `?periodo=${periodo}` : ''}`),
      criar: (body: { phone: string; categoria: string; descricao: string; valor: number; data?: string; fornecedor?: string; recorrente?: boolean; recorrencia?: string; observacao?: string }) =>
        req<{ ok: boolean; custo: any }>('/api/negocios/custos', { method: 'POST', body: JSON.stringify(body) }),
      deletar: (id: string) =>
        req(`/api/negocios/custos/${id}`, { method: 'DELETE' }),
    },
    config: {
      get: (phone: string) => req<any>(`/api/negocios/config/${phone}`),
      salvar: (body: { phone: string; regime_tributario?: string; aliquota_simples?: number; reservar_imposto?: boolean; pct_reserva_imposto?: number; ai_insights_ativo?: boolean; notificar_meta_lucro?: number | null }) =>
        req<any>('/api/negocios/config', { method: 'PUT', body: JSON.stringify(body) }),
    },
    insights: {
      listar: (phone: string) => req<any[]>(`/api/negocios/insights/${phone}`),
      visto: (id: string) => req(`/api/negocios/insights/${id}/visto`, { method: 'POST' }),
      dispensar: (id: string) => req(`/api/negocios/insights/${id}/dispensar`, { method: 'POST' }),
      gerar: (phone: string) => req<{ ok: boolean; gerados: number; insights: any[] }>('/api/negocios/insights/gerar', { method: 'POST', body: JSON.stringify({ phone }) }),
      // Loja física: calculado AO VIVO (estoque, preço, cliente, caixa).
      loja: (phone: string, empresaId: string) =>
        req<{ insights: any[]; gerado_em: string }>(
          `/api/negocios/insights-loja/${phone}?empresa_id=${empresaId}`),
    },
    wrapped: {
      get: (phone: string, periodo?: string) =>
        req<any>(`/api/negocios/wrapped/${phone}${periodo ? `?periodo=${periodo}` : ''}`),
    },
    forecast: {
      get: (phone: string) => req<any>(`/api/negocios/forecast/${phone}`),
    },
    conciliacao: {
      sugerir: (phone: string) =>
        req<any[]>(`/api/negocios/conciliacao/sugerir/${phone}`),
      conciliadas: (phone: string) =>
        req<any[]>(`/api/negocios/conciliacao/conciliadas/${phone}`),
      conciliar: (body: { phone: string; evento_id: string; transacao_id: string; match_tipo?: string }) =>
        req('/api/negocios/conciliacao', { method: 'POST', body: JSON.stringify(body) }),
      desconciliar: (id: string) =>
        req(`/api/negocios/conciliacao/${id}`, { method: 'DELETE' }),
    },
  },
};
// ── REGRAS (migration 104 + 146) ─────────────────────────────────────────────
// Espelha `regras_categoria`. Os campos novos têm default no servidor, então
// uma regra antiga (só termo + categoria) continua válida aqui.
export type ModoMatch = 'exato' | 'contem';
export type TipoRegra = 'categorizar' | 'ignorar';
/** 'tudo' = fora das somas E da fatura · 'fluxo' = fora só de despesa/receita */
export type EscopoIgnorar = 'tudo' | 'fluxo';

export type Regra = {
  id: string;
  termo: string;
  categoria: string | null;
  tipo: TipoRegra;
  modo_match: ModoMatch;
  renomear_para: string | null;
  ignorar_escopo: EscopoIgnorar | null;
  created_at: string;
  updated_at: string;
  /** Quantos lançamentos casam hoje / quantos ainda estão fora da regra. */
  lancamentos: number;
  fora: number;
};

export type NovaRegra = {
  /** O texto COMO O BANCO ESCREVE. Não é adivinhação: é copiar da descrição. */
  descricao: string;
  tipo: TipoRegra;
  modo_match: ModoMatch;
  categoria?: string | null;
  renomear_para?: string | null;
  ignorar_escopo?: EscopoIgnorar;
  /** Aplica no histórico que já existe (default: sim). */
  aplicar_agora?: boolean;
};

/** Uma compra parcelada em aberto (GET /api/wallets/compras-parceladas). */
export interface CompraParcelada {
  id: string;
  nome: string;
  parcelas_total: number | null;
  valor_parcela: number;
  proxima: { num: number | null; competencia: string; valor: number } | null;
  /** Parcelas já pagas antes da próxima (null quando o banco não numera). */
  pagas: number | null;
  /** Quantas das N já saíram do caminho (pagas + antecipadas); null se não dá pra saber. */
  feitas: number | null;
  restantes: number;
  restante: number;
  antecipadas: number;
  /** Competência (mês do vencimento) da última parcela conhecida. */
  termina: string;
  /** A última parcela da compra é conhecida (senão faltam parcelas que ninguém informou). */
  completa: boolean;
  /** Parcelas depois da última conhecida: o banco ainda não as informou e elas NÃO estão em `restante`. */
  sem_data: number;
  /** Toda a compra só existe na previsão do banco (of_parcelas_previstas). */
  prevista: boolean;
  parcelas: { id: string | null; num: number | null; competencia: string; valor: number; prevista: boolean; antecipada: boolean }[];
}
export interface ComprasParceladasResp {
  cartao_id: string;
  inicio: string;
  compras: CompraParcelada[];
  porCompetencia: { competencia: string; total: number; parcelas: number }[];
  total: number;
}
