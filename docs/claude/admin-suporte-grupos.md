# Painel admin, suporte na Ajuda, grupos e convites

## Painel admin reorganizado (nov/2026)

Topo: faixa **"O que espera você"** (cliente respondeu chamado, chamado sem
resposta, pagando conexão sem banco, banco parado) e métricas em 3 grupos
(Receita · Clientes · Funil). Aba na URL (`/admin?aba=chamados|openfinance|…`).

- **Chamados** (`components/admin/ChamadosPainel.tsx`) juntou Bugs + Melhorias.
  Situação e ordem em `lib/chamados-admin.ts` (`eval:chamados-admin`):
  precisa de resposta → aguardando o cliente → resolvidos no fim, recolhidos;
  **em cada bloco o mais recente primeiro** (abertura ou última mensagem —
  pedido do dono em 25/11/2026; antes o mais antigo vinha primeiro). Melhoria
  sem resposta não acende. **Busca** por nome, e-mail ou telefone (`casaBusca`):
  buscando, bloco vazio some e os resolvidos abrem sozinhos.
  ⚠️ Abrir a conversa MARCA COMO LIDA em produção — não abrir chamado real em teste.
- **Responder chamado NÃO avisa mais no WhatsApp** (26/11/2026, decisão do
  dono, pra economizar mensagens pagas na Meta): `responder-relato` só grava
  a resposta e o cliente vê pelo selo do painel (`useChamadosNaoLidos`). A rota
  do backend com o mesmo nome ficou sem uso. O aviso ao número de SUPORTE
  quando chega relato novo (`routes/bug.js`) continua.
- **Selo vermelho no item Admin** da sidebar (e ponto no "Menu" do celular):
  `lib/useAdminPendencias.ts` → `/api/admin/pendencias`, 2 min, só pra admin;
  leva a `/admin?aba=chamados`. Existe porque o aviso ao suporte por WhatsApp é
  texto livre e a Meta não entrega fora da janela de 24h.
- ⚠️ **Open Finance conta por CLIENTE DONO (`of_conexoes.user_id`) em todas as
  telas.** Antes o topo contava grupos (42), a aba Usuários casava por
  `grupo_ativo` e cortava no limite de 300 (34 em vez de 41).
- **Ações sem abrir o Stripe/Polp:** no painel do cliente (seção Open Finance,
  `ClienteOpenFinance.tsx`) e na aba Open Finance: **Desconectar** um banco
  (backend `POST /api/admin/desconectar-conexao`, só apaga se a Polp confirmar)
  e **Cancelar cobrança** (fim do período ou agora), **Desfazer cancelamento** e
  **Conferir com o Stripe** (`/api/admin/open-finance/cancelar`, `acao`).
  "Consultar Polp" lista o que só existe lá e **revoga**
  (`POST /api/admin/revogar-consentimento`). Desconectar e cancelar cobrança são
  SEPARADOS de propósito.
- ⚠️ **`revogarConsentimento` engolia o erro** — o "só apaga se revogar" do
  corte de excedente e da exclusão de conta nunca falhava. Hoje
  `{ estrito: true }` faz o erro subir; 404 = já revogado
  (`eval:revogar-consentimento`, pelo cliente real com fetch falso).
- ⚠️ **API do Stripe atual: `current_period_end` mora no ITEM** (no topo vem
  undefined). O webhook não gravava `of_assinatura_fim` (o aviso de 3 dias
  nunca saía). A lógica do add-on saiu do webhook pra `lib/conexao-of-stripe.ts`
  (movida, não reescrita) e é a mesma usada pelo admin.
- "Na conta da Polp (mês)" = ativas + desconectadas desde o dia 1 (antes somava
  todo o histórico, cortado em 100).

## Painel admin — MRR (correções jul/2026)

`/admin` são **Route Handlers do Next** (`app/api/admin/*`), não o backend Express — usam `supabaseAdmin`. MRR calculado em `app/api/admin/overview/route.ts`.
> ⚠️ A conta mudou em 15/12/2026: ver "MRR: cancelou hoje, sai hoje" logo abaixo.
- **MRR mensal** = só pagantes de intervalo **mensal** (ou null). **Anual é pré-pago → fora do MRR mensal** (contava anual pelo preço mensal = inflava). Retorna `anuais`/`recorrentesMensais` pro breakdown.
- **Colunas 074:** `mrr_excluir` (flag admin de cortesia) + `assinatura_cancelada` (webhook Stripe). Fora do MRR: vitalício, cancelado, mrr_excluir, e-mail admin, anual.
- **Badges no card:** `Recorrente` (pagante ativo não-cancelado), `Anual` (azul), `Cancelou`, `Vitalício`. **Filtros:** Recorrentes · Anuais · Vitalícios (+ os antigos).
- ⚠️ **Toggle dentro de `<label>` dispara 2×** (label reencaminha o clique pro button) → use `<button>` na linha inteira, nunca `<button>` aninhado em `<label>`.

## MRR: cancelou hoje, sai hoje (15/12/2026)

Pergunta do dono: "se cancelar hoje com plano até o dia 28, o MRR muda hoje?"
Deveria, e não mudava: 9 cancelados (R$ 259,10) seguiam em R$ 687,70.

- ⚠️ **O portal do Stripe cancela por `cancel_at`** e deixa
  `cancel_at_period_end = false` (assinaturas `billing_mode: flexible`). Nunca
  ler o campo cru: `lib/cancelamento-stripe.ts` (`estaCancelando`,
  `fimDoCancelamento`, `paramsDesfazerCancelamento`). O mesmo erro calava o
  aviso "sua conexão termina em 3 dias" (`of_assinatura_fim` nulo).
- **A conta:** `lib/mrr.ts` (pura, `eval:mrr`) + `lib/mrr-stripe.ts` (busca). Lê
  as assinaturas vivas do Stripe, `play_assinaturas` e `apple_assinaturas`; a
  marca `assinatura_cancelada` é só o plano B se o Stripe não responder (o
  cartão avisa "valor estimado"). A lista de clientes usa a MESMA
  `situacaoDaAssinatura`.
- **Cartões:** "MRR mensal" (clientes por loja: site · Play Store) e "MRR com
  anuais" (mensais + conexões + Drive + anuais ÷ 12). O segundo é o que se
  compara com o do Stripe, que ainda soma pagamento atrasado e não tem a Play.
- Sem cobrança viva por trás do plano = fora da conta.

## Suporte dentro da Ajuda (out/2026)

Relato (Robert): "difícil achar os chamados". O suporte vivia em
`/reportar-bug` (item "Relatar um problema" perdido em Ajustes). Decisão do
dono: virar seção da **Ajuda**, que é fixa no menu, com o **selo de resposta
nova no botão Ajuda**.

- `components/suporte/SecaoSuporte.tsx`: três assuntos — **Relatar um
  problema · Sugerir uma melhoria · Tirar uma dúvida** — e os chamados
  (`MeusChamados`, a mesma conversa de antes). Novidades virou a 4ª seção.
- **Tipo `duvida`** novo (migration **191**, CHECK de `bug_reports.tipo`). Sem
  ela a rota grava como `problema` com o texto "❓ Dúvida: …" — nada se perde.
  No admin, dúvidas entram na aba **Bugs** com selo "❓ Dúvida" (`?tipo=problema,duvida`).
- **Selo:** `lib/useChamadosNaoLidos.ts` (chave canônica `d:chamados:<phone>`,
  2 min) no botão **Ajuda** da sidebar **e um ponto no "Menu" da barra
  inferior** — no celular o Ajuda mora dentro do menu, sem o ponto o selo nunca
  seria visto. ⚠️ O hook responde 0 até montar (cache em localStorage →
  hydration mismatch).
- ⚠️ **Posições decididas UMA VEZ.** Com resposta nova, a Ajuda abre em Suporte
  e os chamados vêm antes dos assuntos. Abrir a conversa zera o contador; se a
  seção/posição dependesse dele ao vivo, o React recriaria a lista e FECHARIA a
  conversa no meio da leitura.
- ⚠️ **A Ajuda lê a seção com `useSearchParams`** (nasce certa no SSR, sem
  piscar) e a página é remontada por `key` quando o endereço muda — por isso os
  botões de seção **não** reescrevem a URL.
- `/reportar-bug` é só redirecionamento; `AvisoChamado` leva a
  `/ajuda?aba=suporte&chamado=<id>` e some na própria Ajuda.

## Convite de grupo: o QR mandava o convidado pra uma busca na web (set/2026)

Relato: *"Nao consigo colocar outros membros, qr code do convite abre para
fazer compra de papelão. Pelo site pede para criar conta e efetuar pagamento."*
Dois defeitos independentes, os dois nossos.

- ⚠️ **O QR CODIFICAVA O CÓDIGO CRU** (`?data=A1B2C3`), não uma URL. Texto solto
  num QR não é link: a câmera do celular cai na **busca na web / leitor de
  código de produto** — e um código alfanumérico casou com um anúncio de
  papelão. Não era bug do leitor dele; era o conteúdo do QR.
- ⚠️ **QUEM CHEGAVA PELO SITE BATIA NO PAYWALL.** Conta nova nasce `inativo` e o
  `PaywallRedirect` manda **toda** rota pro /planos, então o convidado nunca
  alcançava "Comunidade → Entrar em grupo" — era despejado numa tabela de
  preços. **Isso CONTRARIA o próprio backend:** `POST /grupos/entrar` não exige
  plano nenhum do convidado; o limite de membros sai do plano do **DONO**
  (`LIMITE_MEMBROS[grupo.dono.plano]`). Quem paga é quem convida.
- **`app/convite/[codigo]/page.tsx`** é a porta: resolve o código, e deslogado
  manda pro login/criar conta **preservando o destino**.
- ⚠️ **O modo grátis é liberado só DEPOIS de o backend aceitar o código** —
  nunca por um convite inválido ou por grupo que já estourou o limite. E **não
  é brecha nova**: `POST /api/plano-gratis` não recebe argumento e já é
  chamável por qualquer conta autenticada (é o que o app Android faz com todo
  mundo). O paywall da web sempre foi parede **mole**, não fronteira de
  segurança — aqui a porta é mais estreita que a que já existia.
- ⚠️ **A rota entrou nas TRÊS allowlists** (abertura em `app/layout.tsx`,
  `OnboardingRedirect`, `PaywallRedirect`) — mesma lição do `/tour`. Faltando a
  do onboarding, o convidado novo era mandado pro wizard e **perdia o código**.
- A mensagem de WhatsApp manda o **link**, não mais instruções de 3 passos
  ("acesse o site → ache Comunidade → digite o código"), que era justamente o
  caminho que terminava no paywall.
- ⚠️ **`navigator.share` leva `url`**, não o código no `text`: sem isso o app de
  destino não reconhece como link e o problema volta pela porta dos fundos.



### O convite nunca abriu pra quem NÃO TINHA CONTA (nov/2026)

Relato (Pollyana): *"mando o link, ele pede pra criar senha e quer cobrar"*.
A correção de set/2026 só valia pra quem já estava logado.

- ⚠️ **`/convite` não era rota pública do middleware**: o convidado caía no
  login com "Sua sessão expirou" e o "Criar conta" de lá ia pro cadastro com
  plano e pagamento. Hoje `/convite/*` e `/convite-empresa/*` são públicas e o
  login leva o `next` pro "Criar conta".
- ⚠️ **O dono abrindo o PRÓPRIO link gastava o código** e virava membro
  "escrita" do próprio grupo (o papel de membro vence o de dono). Hoje 409
  `convite_proprio`, e quem já participa só troca de grupo sem gastar. Medido:
  4 donos, 7 linhas (3 da Pollyana), nenhuma com convidado real.
- Cadastro vindo do convite: sem etapas Plano/Pagamento nem selo do Stripe; no
  app (iPhone/Android) o convite vem ANTES do desvio pro tour; conta nova que
  entra por convite pula o onboarding (gravaria contas no grupo de quem convidou).

### ⚠️ Quem paga pelo convidado — DECISÃO DO DONO (set/2026)

**O convidado entra de graça, em `gratis`, e NÃO herda o plano do dono.**
Decisão consciente, tomada depois de medir; não é lacuna.

- **O que ele PODE:** o painel do grupo — transações, contas, cartões, metas,
  dívidas, limites, categorias, previstos e relatórios. Essas rotas resolvem
  por `grupo_ativo`, então ele enxerga e edita o dinheiro compartilhado.
- **O que ele NÃO pode:** tudo que é gated pelo plano DELE — Open Finance,
  Drive, Saúde, Wrapped, Agenda, Agentes e, principalmente, **o WhatsApp**
  (`SEM_WHATSAPP` em `webhook.js` devolve CTA pro /planos). Na prática o
  convite vira funil: entra de graça no painel, e o zap é o upsell.
- ⚠️ **NÃO EXISTE HERANÇA DE PLANO em lugar nenhum.** `dono_id` só decide o
  **papel** (admin/escrita/leitura) em `middlewares/permissao.js` e no
  `/api/me`. O `plano` é sempre o da própria linha de `users` — inclusive no
  `exigirPlano`. Quem for implementar "plano do grupo" precisa mexer nos dois
  lados, e isso foi **adiado de propósito**.
- ⚠️ **A base NÃO prova intenção.** Medido em 24/09/2026: 18 linhas em
  `grupo_membros`, **4 convidados, todos `premium`**. Parece "cada um paga o
  seu", mas era o paywall obrigando — nenhuma regra deliberada exigia plano do
  convidado, e `POST /grupos/entrar` nunca checou. Não reintroduzir a
  exigência achando que é o comportamento histórico.
- ⚠️ **Tensão conhecida com o texto de venda:** a Comunidade diz *"grupos com
  até 5 pessoas… Disponível no plano Premium"* e `LIMITE_MEMBROS[dono]` dá 5
  vagas — formato de plano-família. Com esta decisão, as 5 vagas dão acesso ao
  **painel compartilhado**, não ao plano do dono. Se um cliente reclamar que
  "paguei Platinum e meu cônjuge não usa o zap", é ISTO, e é esperado.

## Toda conta tem um grupo; o original não se abandona (nov/2026)

Relato (Paulo, vitalício com 2 conexões pagas): WhatsApp "Erro ao carregar seu
perfil" em toda mensagem e Open Finance "Você não tem um grupo ativo".

- **Como chegou lá:** o grupo criado com a conta foi RENOMEADO, um convidado
  entrou e o dono tocou em "Sair". A trava olhava só `/pessoal/i` no nome; a
  posse foi pro convidado e a conta ficou com `grupo_ativo = null` e nenhum grupo.
- ⚠️ **Original = nasceu com a conta** (`created_at` igual ao do usuário, mesma
  transação do trigger; 344 de 348 contas, 9 já renomeadas). **Não é "o mais
  antigo de que é dono"**: grupo recebido por transferência é mais velho que o
  Pessoal de quem recebeu. `services/grupoDoUsuario.js`, `eval:grupo-do-usuario`.
- **Conta sem grupo se recupera** (`garantirGrupoAtivo`, no `auth` e no webhook):
  volta pra um grupo dela, senão cria "Pessoal de X". ⚠️ O painel dispara ~10
  chamadas juntas: promessa em andamento por usuário + update condicional
  (`grupo_ativo is null`), senão nasceriam 10 grupos. Leitura que falha não cria.
- `GET /grupos/:phone` devolve `original`; a Comunidade não oferece "Sair" nele.

### Sair do grupo NUNCA apaga dados (30/11/2026) — `services/sairDoGrupo.js`

Relato: "a Sora zerou meus dados". O dono, sozinho num grupo, tocou em "Sair":
a rota APAGAVA o grupo e o banco apagava tudo em cascata — inclusive
`of_conexoes`, **sem revogar o consentimento na Polp**. O aviso falava só em
"transferir o papel de admin". Medido: 20 grupos com dados sumiriam igual.

- Regra (`eval:sair-grupo`): principal não se abandona; o dono não sai do ÚNICO
  grupo que é dele; sozinho com QUALQUER registro, recusa (manda pro suporte);
  só grupo vazio é apagado; **leitura que falha nunca apaga**.
- ⚠️ **Tabela nova com `grupo_id` entra em `TABELAS_COM_DADOS` ou
  `TABELAS_IGNORADAS`** — o eval lê as migrations e cobra.
- Apagar um grupo com dados (só a pedido, pelo suporte): revogar os
  consentimentos ANTES.

### Remover membro / mudar papel: o DONO não tem linha (nov/2026)

Relato (Arisson): "sou ADM e não consigo remover um membro". As rotas
`DELETE`/`PATCH /grupos/membro/:id` procuravam o papel de quem pediu SÓ em
`grupo_membros`, e o dono do grupo original não tem linha ali → 403. Medido:
4 dos 18 grupos com convidados. Hoje `administracaoDoGrupo` (backend
`routes/grupos.js`): o dono sempre administra (vence até uma linha "escrita"
no próprio grupo); admin promovido não remove nem rebaixa quem criou o grupo;
falha de gravação dá 500. `eval:membros-grupo` (35, 9/9 mutações).
⚠️ **Rota nova que decide "é admin do grupo?" tem de olhar `grupos.dono_id`
também** — `papelNoGrupo` e `administracaoDoGrupo` fazem isso.
De passagem: o menu ⋮ do membro ficava preso no card (`animate-fade-in`) e o
card seguinte cobria a parte de baixo do "Remover do grupo"; o card sobe pra
`z-30` enquanto o menu está aberto.

## Excluir conta apaga os arquivos (08/12/2026)

O storage não sai em cascata: `lib/apagar-arquivos-conta.ts` esvazia a pasta da pessoa em `dados-arquivos` (Drive, Saúde e Agenda) e os prints dos chamados dela, antes de apagar a conta no admin. ⚠️ Se falhar, a conta não é apagada e dá pra repetir. Bucket novo com arquivo de cliente entra ali.

## Cliente exclui o próprio chamado (24/12/2026, Antonio)

Botão **Excluir** no topo da conversa do chamado (`components/suporte/MeusChamados.tsx`, com `useConfirmar` de perigo) → `DELETE /api/bug/:id` (`sora-backend/src/routes/bug.js`). Faz o mesmo que o **Encerrar** do admin (status `resolvido`, conversa e prints apagados) e ainda zera o `user_id`, por isso some da lista do cliente. ⚠️ O relato de abertura FICA no histórico do admin (contadores e "o que já foi pedido"), igual ao Encerrar. Sem migration: `user_id` já aceita nulo e o painel admin não usa a coluna. Anti-IDOR: só exclui chamado do próprio usuário (404 para os outros).

## Videoaulas na Ajuda (24/12/2026)

- Catálogo em `lib/videoaulas.ts` (18 aulas em 4 seções). O vídeo fica no
  **YouTube, não listado**: a aula só guarda o id (`youtube`) e uma miniatura de
  ~18 KB em `public/videoaulas/<id>.jpg` (quadro da gravação de tela, gerado com o
  ffmpeg do Remotion em `sora-video/node_modules/@remotion/compositor-win32-x64-msvc`).
- ⚠️ Aula com `youtube: ''` NÃO aparece; sem nenhuma publicada, a seção some da
  Ajuda. Pra publicar: colar o id do vídeo no campo `youtube`.
- ⚠️ `id` da aula é a chave das avaliações (`videoaula_feedbacks.aula`): não renomear.
- Player (`components/ajuda/Videoaulas.tsx`): o script do YouTube só baixa no play
  (capa com a miniatura antes), host `youtube-nocookie`, alvo do player é um div
  criado à mão (o YouTube troca o nó pelo iframe). Velocidade 0,75× a 2× pelo
  `setPlaybackRate`, lembrada no aparelho (`sora-videoaula-vel`); o menu do próprio
  YouTube também atualiza os botões. Fim do vídeo (estado 0) rola até a avaliação.
  Testado com vídeo público: velocidades, troca e fim funcionam.
- Avaliação 1–5 + comentário opcional, uma por cliente e aula (upsert):
  `POST /api/videoaulas/feedback`, `GET /api/videoaulas/minhas` (backend,
  `routes/videoaulas.js`), migration **244**. Admin → aba **Videoaulas**
  (`/api/admin/videoaulas`): média por aula + lista com comentário.
- `?aba=aulas&aula=<id>` abre direto uma aula. "Dicas do painel" continua sendo a
  seção que abre primeiro.
- ⚠️ `relatorios-consultor` tem `foraDoIphone`: a gravação mostra o botão
  "Comprar" créditos, e no app da Apple nada se vende.
- O texto final dos vídeos manda abrir chamado em Ajuda › Suporte
  (`sora-video/src/tutorial/fim.ts`).
- **As 18 publicadas em 25/12/2026**, canal "Sora Organiza", todas não listadas. O final
  antigo dizia só "forsora.com"; o novo, "Ficou com dúvida? Abra um chamado em Ajuda ›
  Suporte". Conferir no YouTube antes de colar um id: pular pra `duration - 2.5` no
  watch (o Studio redireciona `/video/<id>/edit` pra lista).
