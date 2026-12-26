// =============================================================================
// Videoaulas da Ajuda (Ajuda → Videoaulas).
//
// ⚠️ O VÍDEO MORA NO YOUTUBE (não listado), não no nosso servidor: o YouTube
// entrega só o pedaço assistido e ajusta a qualidade à internet. Aqui fica só
// o id do vídeo (`youtube`) e uma miniatura leve em /public/videoaulas (~18 KB).
// O player só é carregado quando a pessoa aperta o play.
//
// ⚠️ AULA SEM `youtube` NÃO APARECE para o cliente (nada de "em breve"). Pra
// publicar: subir o vídeo no YouTube como "Não listado" e colar o id (o trecho
// depois de `v=` ou de `youtu.be/`) no campo `youtube` da aula.
//
// `id` é a chave das avaliações (videoaula_feedbacks.aula, migration 244):
// NÃO renomear, ou as notas antigas ficam órfãs. Trocar o vídeo pode.
//
// Fonte dos vídeos: C:\Users\jenif\sora-video (Remotion) → pasta
// "Anúncios Sora/Tutoriais" na Área de Trabalho.
// =============================================================================

export type Videoaula = {
  id: string;
  titulo: string;
  resumo: string;
  /** Duração em segundos. */
  duracao: number;
  /** Partes da aula, na ordem em que aparecem. */
  partes: string[];
  /** Id do vídeo no YouTube. Vazio = ainda não publicada. */
  youtube: string;
  /** Some no app de iPhone: a gravação mostra botão de compra (créditos), e
   *  no app da Apple nada se vende — nem em vídeo. */
  foraDoIphone?: boolean;
};

export type SecaoVideoaulas = { id: string; titulo: string; aulas: Videoaula[] };

export const SECOES_VIDEOAULAS: SecaoVideoaulas[] = [
  {
    id: 'comecando', titulo: 'Começando',
    aulas: [
      { id: 'primeiros-passos', titulo: 'Primeiros passos na Sora', duracao: 231, youtube: 'cmChvSb1mlk',
        resumo: 'Criar a conta, conhecer o painel e montar do seu jeito.',
        partes: ['Criar a sua conta', 'Os primeiros passos', 'Conhecer o painel', 'Monte o painel do seu jeito', 'Fale com a Sora no WhatsApp'] },
      { id: 'whatsapp', titulo: 'Lançar pelo WhatsApp', duracao: 193, youtube: '0YTWSCtLVUs',
        resumo: 'Gastos, receitas, áudio, foto e perguntas numa conversa.',
        partes: ['Lançar um gasto', 'Dinheiro que entra', 'Áudio, foto e PDF', 'Perguntar', 'Corrigir e apagar'] },
      { id: 'instalar-widgets', titulo: 'Instalar o app e widgets', duracao: 79, youtube: 'gipUMdZ8m-w',
        resumo: 'A Sora no iPhone, no Android e no computador.',
        partes: ['Instalar como app', 'Widgets na tela inicial'] },
    ],
  },
  {
    id: 'financas', titulo: 'Finanças',
    aulas: [
      { id: 'contas-cartoes', titulo: 'Contas bancárias e cartões', duracao: 324, youtube: '3Id5N9aAKgg',
        resumo: 'Criar contas e cartões, transferir e pagar a fatura.',
        partes: ['As suas contas', 'Criar uma conta', 'Transferir, ajustar e organizar', 'Os seus cartões', 'Cadastrar um cartão', 'Compra parcelada no cartão', 'Pagar a fatura'] },
      { id: 'open-finance', titulo: 'Conectar o seu banco', duracao: 133, youtube: 'ya9KcJSOUJs',
        resumo: 'Open Finance: o banco manda os lançamentos sozinho.',
        partes: ['O que é o Open Finance', 'Conectar um banco', 'Escolha o que entra', 'Depois de conectar'] },
      { id: 'transacoes', titulo: 'Transações', duracao: 202, youtube: 'gm-d9ia1aN4',
        resumo: 'Lançar, buscar, editar, dividir, importar e exportar.',
        partes: ['A tela de transações', 'Lançar um gasto', 'Lançar uma receita', 'Buscar e filtrar', 'Editar, dividir e apagar', 'Importar e exportar'] },
      { id: 'categorias', titulo: 'Categorias, regras e logos', duracao: 214, youtube: 'M1uRxmW5-ko',
        resumo: 'Organizar categorias e ensinar a Sora a classificar.',
        partes: ['As suas categorias', 'Criar uma categoria', 'Subcategorias e ajustes', 'Regras: a Sora aprende', 'Regra direto da transação', 'A logo das suas lojas'] },
      { id: 'contas-fixas', titulo: 'Contas fixas', duracao: 320, youtube: 'QHgkUQHZs8s',
        resumo: 'Contas que se repetem, valor que muda e o seu futuro.',
        partes: ['Onde ficam as suas contas', 'Cadastrar uma conta fixa', 'Conta que muda de valor', 'A cada X dias', 'Dinheiro que entra todo mês', 'Uma conta de uma vez só', 'Marcar como paga ou pular', 'Editar ou apagar', 'Veja o seu futuro'] },
      { id: 'limites', titulo: 'Limites de gastos e divisão da renda', duracao: 169, youtube: 'DZf3ZKvmRJc',
        resumo: 'Teto do mês, limite por categoria e potes da renda.',
        partes: ['O limite geral do mês', 'Limite por categoria', 'Divida a renda em potes'] },
      { id: 'metas-investimentos', titulo: 'Metas e investimentos', duracao: 228, youtube: 'OLI465Dtagk',
        resumo: 'Juntar pra um objetivo e acompanhar a carteira.',
        partes: ['As suas metas', 'Criar uma meta', 'Aplicar e resgatar', 'Os seus investimentos', 'Cadastrar um investimento', 'Carteira, reserva e simulador'] },
      { id: 'dividas', titulo: 'Dívidas e parcelamentos', duracao: 166, youtube: 'p9CG0kjzYwQ',
        resumo: 'Cadastrar dívidas, registrar pagamentos e parcelas.',
        partes: ['As suas dívidas', 'Cadastrar uma dívida', 'Registrar um pagamento', 'Editar e o parcelamento sem cartão'] },
      { id: 'relatorios-consultor', titulo: 'Relatórios, Consultor e Vale a pena?', duracao: 157, youtube: 'ZxZCHeYuuQo', foraDoIphone: true,
        resumo: 'Entender o mês e decidir com ajuda da IA.',
        partes: ['Relatórios do mês', 'Pendentes, ano e planejar', 'O Consultor com IA', 'Vale a pena?'] },
      { id: 'grupos', titulo: 'Família e grupos', duracao: 115, youtube: 'fq1wzelwexM',
        resumo: 'Dividir as finanças com quem mora com você.',
        partes: ['Os seus grupos', 'Criar um grupo', 'Convidar quem vai dividir', 'Trocar de grupo e privacidade'] },
    ],
  },
  {
    id: 'grow', titulo: 'Sora Grow',
    aulas: [
      { id: 'habitos-tarefas', titulo: 'Hábitos e tarefas', duracao: 157, youtube: 'XmSh8SIeYtY',
        resumo: 'Criar hábitos, acompanhar a constância e organizar tarefas.',
        partes: ['Os hábitos de hoje', 'Criar um hábito', 'Acompanhar a constância', 'Tarefas', 'Organizar e concluir'] },
      { id: 'agenda', titulo: 'Agenda e lembretes', duracao: 143, youtube: 'jLbKUMTxkbY',
        resumo: 'Compromissos, aniversários, briefing e calendários.',
        partes: ['Tudo do seu dia num lugar', 'Novo compromisso', 'Aniversários e datas', 'Briefing e calendários'] },
      { id: 'saude-estudos', titulo: 'Saúde, bem-estar, metas e estudos', duracao: 142, youtube: 'vS7W8dovxsA',
        resumo: 'Cuidar do corpo, da cabeça e dos seus objetivos.',
        partes: ['Saúde', 'Bem-estar', 'Metas de vida', 'Estudos'] },
      { id: 'drive-casa', titulo: 'Drive e Casa', duracao: 119, youtube: '5KgLLLx6ueg',
        resumo: 'Guardar documentos, despensa e lista de compras.',
        partes: ['Seu Drive', 'Guardar arquivos e informações', 'Despensa', 'Lista de compras'] },
    ],
  },
  {
    id: 'negocios', titulo: 'Sora Negócios',
    aulas: [
      { id: 'negocios', titulo: 'Sora Negócios', duracao: 129, youtube: 'ieKJ4eapKoA',
        resumo: 'A sua empresa separada das finanças pessoais.',
        partes: ['Cadastrar a empresa', 'Registrar o que entra e sai', 'Saídas e contas a pagar', 'Tudo da sua loja'] },
    ],
  },
];

/** Só as aulas já publicadas (com vídeo), sem seção vazia. */
export function secoesPublicadas(appIos = false): SecaoVideoaulas[] {
  return SECOES_VIDEOAULAS
    .map((s) => ({ ...s, aulas: s.aulas.filter((a) => a.youtube && !(appIos && a.foraDoIphone)) }))
    .filter((s) => s.aulas.length > 0);
}

export const TODAS_AULAS: Videoaula[] = SECOES_VIDEOAULAS.flatMap((s) => s.aulas);

export const tituloDaAula = (id: string) => TODAS_AULAS.find((a) => a.id === id)?.titulo || id;

export const posterDaAula = (id: string) => `/videoaulas/${id}.jpg`;

/** 319 → "5:19". */
export function duracaoCurta(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = Math.round(seg % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
