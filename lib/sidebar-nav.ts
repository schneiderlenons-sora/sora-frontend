import type { Feature } from '@/lib/plans';

// =============================================================================
// Catálogo da sidebar — FONTE ÚNICA da navegação do app.
//
// Mesmo padrão do `lib/negocios-nav.ts`: o ícone entra pelo NOME, não pelo
// componente. Assim este arquivo não arrasta a árvore do lucide e pode ser lido
// no servidor (prefetch, testes) sem custo de bundle.
//
// ── Hierarquia ───────────────────────────────────────────────────────────────
//   grupo (colapsável) → subgrupo (cabeçalho com ponto de cor) → itens
//
// FINANÇAS e GROW colapsam e guardam o estado; AJUSTES e SUA CONTA são seções
// planas, sempre visíveis — são o destino de quem está PROCURANDO alguma coisa,
// e esconder atrás de mais um clique só atrapalharia.
//
// ⚠️ CADA ITEM APARECE UMA VEZ SÓ. "Dívidas e Parcelas" chegou a ser pedida em
// Finanças E em Analisar, e "Agentes" em Planejar E no bloco fixo. Item repetido
// destrói a noção de "onde eu estava" e quebra `nav-hierarchy`: Dívidas ficou em
// Finanças (é onde se registra) e Agentes só no bloco fixo do rodapé.
//
// ── Sobre o `tom` ────────────────────────────────────────────────────────────
// ⚠️ O FUNDO DA SIDEBAR É A COR DA MARCA (`--primary`), não um cinza claro como
// nos apps de referência — e a marca tem 6 paletas (verde, azul, roxo, laranja,
// rosa, vermelho) mais o tema black. Ícone colorido sobre fundo saturado quebra:
// verde SOME na paleta verde, laranja VIBRA na vermelha. Nenhuma escolha de tom
// salva as seis ao mesmo tempo.
//
// Por isso a cor não vai no ícone. Vai no `tom` do subgrupo, usado em dois
// lugares onde é decorativa e nunca carrega informação sozinha:
//   · o PONTO do cabeçalho (sólido, então o matiz lê de verdade);
//   · a ESPINHA vertical de 1px à esquerda da pilha de itens.
// São pastéis de luminosidade alta (L ≈ 85%): contrastam por CLAREZA, não por
// matiz, então funcionam sobre as seis paletas e sobre o preto. O rótulo em
// texto sempre acompanha (`color-not-only`).
// =============================================================================

export type ItemNav = {
  href:    string;
  label:   string;
  icone:   string;                     // nome do ícone lucide
  gate?:   Feature;                    // feature exigida
  // ⚠️ FORA DO APP ANDROID — e isto é conformidade de loja, não preferência.
  //
  // A política de requisitos do Play Console exige conta de ORGANIZAÇÃO (com
  // CNPJ + D-U-N-S) pra distribuir "health apps, such as Medical apps". A Sora
  // é publicada por conta PESSOAL, e o app Android é um TWA que embrulha o
  // site inteiro — então declarar os recursos de saúde é obrigatório e leva à
  // reprovação. Medido: dois envios recusados em 10/09/2026, o segundo em 11
  // minutos (checagem automática), já com a categoria corrigida.
  //
  // A saída honesta é o app Android REALMENTE não oferecer a seção — assim a
  // declaração de saúde passa a ser "nenhum recurso" de verdade, em vez de
  // desmarcar uma caixa que descreve algo que o app faz (o que seria declaração
  // falsa, e custa suspensão de conta, não outra rejeição).
  //
  // Mesmo padrão que o `CardPlanos` já usa no modo `android` por causa do Play
  // Billing: o app não esconde a informação, ele genuinamente não oferece ali.
  // No navegador nada muda.
  semAndroid?: boolean;
  // 'Básico' existe pros gates que barram SÓ o plano grátis — dizer
  // "Premium" ali mandaria a pessoa pagar 50% a mais do que precisa.
  badge?:  'Básico' | 'Premium' | 'Platinum';   // rótulo quando bloqueado
  breve?:  boolean;                    // aba futura: mostra, não navega
  // Teste fechado: o item só aparece pra quem está na lista do teste
  // (lib/ia-conectada.ts). Fora dela some — não vira cadeado nem "em breve".
  teste?:  'ia_conectada' | 'widgets';
  externa?: boolean;                  // href com query (não casa por igualdade)
};

export type SubgrupoNav = {
  id:     string;
  titulo: string;
  /** Pastel do ponto e da espinha. Ver a nota sobre `tom` acima. */
  tom:    string;
  itens:  ItemNav[];
};

export type GrupoNav = {
  id:          string;
  titulo:      string;
  /** Colapsa e guarda o estado (FINANÇAS e GROW). */
  colapsavel:  boolean;
  /** O grupo inteiro exige acesso ao Sora Grow. */
  grow?:       boolean;
  subgrupos:   SubgrupoNav[];
};

// ── Topo: fora de qualquer grupo ────────────────────────────────────────────
// ⚠️ Negócios fica AQUI, não dentro de Finanças: não é uma aba de finanças
// pessoais, é a porta de outro painel (tem switcher e navegação próprios).
// Enterrá-lo num grupo colapsado esconderia a feature mais cara do produto.
export const NAV_TOPO: ItemNav[] = [
  { href: '/dashboard', label: 'Dashboard', icone: 'LayoutDashboard' },
  { href: '/negocios',  label: 'Negócios',  icone: 'Briefcase', gate: 'negocios', badge: 'Platinum' },
  // ⚠️ FORA DE QUALQUER GRUPO, logo abaixo de Negócios. Dois clientes no mesmo
  // dia (02/10/2026) perguntaram "cadê o WhatsApp da Sora? qual o número?" —
  // o painel inteiro nunca dizia. Enterrar isso num grupo colapsado seria
  // esconder de novo a porta de entrada do produto.
  // `badge: 'Básico'` porque é o MENOR plano que tem a feature — dizer
  // "Premium" mandaria a pessoa pagar mais do que precisa.
  { href: '/whatsapp',  label: 'WhatsApp',  icone: 'MessageCircle', gate: 'whatsapp_sora', badge: 'Básico' },
  // Consultor com IA (dez/2026): aberto pra todos. Sem gate de plano de propósito:
  // quem decide é o saldo de créditos (vitalício começa com 0 e compra no site).
  { href: '/consultor', label: 'Consultor', icone: 'MessagesSquare' },
];

export const GRUPOS: GrupoNav[] = [
  {
    id: 'financas', titulo: 'Finanças', colapsavel: true,
    subgrupos: [
      {
        id: 'dia-a-dia', titulo: 'Dia a dia', tom: '#A7F3D0',
        itens: [
          { href: '/transacoes',        label: 'Transações',         icone: 'ArrowLeftRight' },
          { href: '/contas-bancarias',  label: 'Contas',             icone: 'Landmark' },
          { href: '/cartao-de-credito', label: 'Cartão de crédito',  icone: 'CreditCard' },
          // ⚠️ A feature `open_finance` já existia; o ITEM é que nunca teve
          // gate — quem não tinha direito via a aba e só descobria dentro
          // dela, num card de upsell.
          { href: '/open-finance',      label: 'Open Finance',       icone: 'Building2', gate: 'open_finance', badge: 'Básico' },
          { href: '/dividas',           label: 'Dívidas e Parcelas', icone: 'Receipt' },
        ],
      },
      {
        id: 'planejar', titulo: 'Planejar', tom: '#BFDBFE',
        itens: [
          // Previstos abre o grupo: 'o que ainda vem' é a pergunta que vem
          // ANTES de meta e limite — os dois só fazem sentido sabendo quanto sobra.
          { href: '/previstos',         label: 'Previstos',  icone: 'CalendarClock' },
          { href: '/metas',             label: 'Metas',      icone: 'Flag' },
          // O Oráculo no painel: simula a compra antes de comprar (sem IA,
          // sem crédito). Ao lado de Metas porque o caminho "guardar e comprar
          // à vista" termina criando uma.
          { href: '/vale-a-pena',       label: 'Vale a pena?', icone: 'Scale', gate: 'vale_a_pena', badge: 'Básico' },
          { href: '/limites-de-gastos', label: 'Limites',    icone: 'Target' },
          { href: '/relatorios',        label: 'Relatórios', icone: 'BarChart2' },
        ],
      },
      {
        id: 'analisar', titulo: 'Analisar', tom: '#FDE68A',
        itens: [
          { href: '/categorias',    label: 'Categorias',           icone: 'Tag' },
          { href: '/investimentos', label: 'Investimentos',        icone: 'TrendingUp', gate: 'investimentos', badge: 'Premium' },
          { href: '/juros',         label: 'Calculadora de Juros', icone: 'Percent' },
          // A Sora no ChatGPT ou no Claude do cliente: a conversa (e a análise)
          // acontece na IA dele. Mora em Analisar porque, na fase 1, ela só LÊ.
          { href: '/conectar-ia',   label: 'ChatGPT e Claude',     icone: 'Bot', gate: 'ia_conectada', badge: 'Premium', teste: 'ia_conectada' },
          // Widgets do celular (fase 2). O plano é conferido pelo servidor e a
          // própria aba explica quem fica de fora; o item some fora do teste.
          { href: '/widgets',       label: 'Widgets',              icone: 'LayoutGrid', teste: 'widgets' },
        ],
      },
    ],
  },
  {
    id: 'grow', titulo: 'Grow', colapsavel: true, grow: true,
    subgrupos: [
      {
        id: 'rotina', titulo: 'Rotina', tom: '#DDD6FE',
        itens: [
          { href: '/grow/habitos',   label: 'Hábitos',   icone: 'Target' },
          // Metas que não são de dinheiro (221): treino pelo hábito, peso, contagem.
          { href: '/grow/metas',     label: 'Metas de vida', icone: 'Trophy' },
          { href: '/grow/tarefas',   label: 'Tarefas',   icone: 'ListChecks' },
          { href: '/grow/agenda',    label: 'Agenda',    icone: 'CalendarDays', gate: 'grow_agenda', badge: 'Básico' },
          // ⚠️ Direto no PAINEL de cada um, não no índice (/grow/estudos,
          // /grow/saude): o índice só redireciona, e a ida a mais ao servidor
          // custava ~0,6 s na 1ª visita (medido, nov/2026) — o pré-carregamento
          // da rota ia pro endereço que redireciona, não pro painel.
          { href: '/grow/estudos/dashboard', label: 'Estudos', icone: 'GraduationCap', gate: 'grow_estudos', badge: 'Premium' },
          { href: '/grow/saude/dashboard',   label: 'Saúde',   icone: 'Activity',      gate: 'grow_saude',   badge: 'Premium', semAndroid: true },
          // Fichas, modo treino e histórico (254). Saiu de dentro da Saúde; mesmo
          // plano e fora do Android pelo mesmo motivo (declaração de saúde da Play).
          { href: '/grow/treinos',           label: 'Treinos', icone: 'Dumbbell',      gate: 'grow_saude',   badge: 'Premium', semAndroid: true },
          { href: '/grow/bem-estar', label: 'Bem-estar', icone: 'Heart' },
        ],
      },
      {
        id: 'organizacao', titulo: 'Organização', tom: '#FBCFE8',
        itens: [
          { href: '/grow/casa',     label: 'Casa',            icone: 'Home',         gate: 'grow_casa',     badge: 'Premium' },
          // Carros da família e manutenções (252, sugestão do Fábio).
          { href: '/grow/veiculos', label: 'Veículos',        icone: 'Car',          gate: 'grow_veiculos', badge: 'Premium' },
          { href: '/grow/viagens',  label: 'Viagens',         icone: 'Plane',        gate: 'grow_colecoes', badge: 'Premium' },
          { href: '/grow/midia',    label: 'Filmes & Séries', icone: 'Clapperboard', gate: 'grow_colecoes', badge: 'Premium' },
          { href: '/grow/leituras', label: 'Leituras',        icone: 'BookOpen',     gate: 'grow_colecoes', badge: 'Premium' },
        ],
      },
    ],
  },
];

// ── Seções planas, depois dos grupos ────────────────────────────────────────
export const SECOES: SubgrupoNav[] = [
  {
    id: 'ajustes', titulo: 'Ajustes', tom: '#E2E8F0',
    itens: [
      // ⚠️ O antigo item "Compartilhamento" (/grow/configuracoes) saiu do grupo
      // Grow: virou uma SEÇÃO dentro da Gestão compartilhada, que é onde quem
      // divide a conta já está mexendo. Ter dois lugares pra dividir a mesma
      // coisa era exatamente o que confundia.
      { href: '/comunidade',   label: 'Gestão compartilhada', icone: 'Users', gate: 'compartilhamento', badge: 'Premium' },
      { href: '/planos',       label: 'Planos',               icone: 'Zap' },
      { href: '/configuracoes?aba=aparencia', label: 'Aparência', icone: 'Palette', externa: true },
    ],
  },
  {
    id: 'conta', titulo: 'Sua conta', tom: '#FED7AA',
    itens: [
      { href: '/wrapped', label: 'Sora Wrapped', icone: 'Gift', gate: 'wrapped', badge: 'Básico' },
      // Novidades e o suporte (relatar problema, sugerir melhoria, chamados)
      // moraram em /reportar-bug; hoje são seções da Ajuda, fixa no menu
      // (out/2026). O antigo "Relatar um problema" de Ajustes saiu: o
      // caminho é o "Ajuda" do menu, que ganha o selo de resposta nova.
      { href: '/ajuda?aba=novidades', label: 'Novidades', icone: 'Sparkles', externa: true },
      // Abas que ainda não existem: aparecem pra dar noção do todo, mas não
      // navegam. 404 é pior que "em breve" — mesma regra do `negocios-nav`.
      { href: '/indique',   label: 'Indique e ganhe', icone: 'Share2' },
      { href: '/afiliados', label: 'Seja afiliado',   icone: 'Megaphone' },
    ],
  },
];
