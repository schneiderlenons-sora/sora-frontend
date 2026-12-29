# Performance, navegação, egress do Supabase, build, env vars, e-mails de auth, deploy

## Performance do painel — regras que não podem regredir

Otimização de jul/2026 (dashboard: mobile 45 → 64, desktop 45 → 82;
JS 3 MB → 1,16 MB; FCP 2,2s → 1,1s). O que quebrou e não pode voltar:

- **Fonte:** a Inter vem do `next/font` (self-hospedada) e o CSS a referencia por
  `var(--font-inter)`. **NUNCA** voltar com `@import url('fonts.googleapis...')`
  no `globals.css` — bloqueia o render por 830ms. Pedir `'Inter'` pelo NOME faz
  o CSS depender do @import e anula o next/font.
- **recharts (~288 KB + d3):** nunca importar direto numa página. O gráfico mora
  em componente próprio, carregado com `next/dynamic` + `ssr:false` + skeleton de
  altura igual (senão CLS). Ver `components/dashboard/GraficoGastos.tsx`.
- **Sidebar com `prefetch={false}`** (`components/layout/Sidebar.tsx`): ela fica
  sempre visível e o `<Link>` prefetcha a rota INTEIRA ao aparecer na tela — como
  /investimentos, /metas, /relatorios, /juros e /planejamento empacotam recharts,
  o dashboard baixava 3 cópias (864 KB) sem desenhar um gráfico.
- **`lib/useVisivel(ativo, margem)`:** adia trabalho abaixo da dobra. ⚠️ Só
  observe DEPOIS que o conteúdo principal chegou (`ativo = !!data`) — enquanto a
  página é skeleton ela é curta, tudo "parece" visível e o gate abre sozinho
  (medido: gráfico a 1227px com limite de 940px, carregado assim mesmo). Usa
  callback ref de propósito (com `useRef+useEffect`, nó não montado = `null` sem
  reexecução).
- **Meta Pixel em `lazyOnload`**: em `afterInteractive` o `fbevents.js` (103 KB)
  começava em 755ms, ANTES da `/api/dashboard` (1395ms). Analytics não compete
  com conteúdo.
- **`preconnect` pro backend** no `app/layout.tsx` (a chamada do LCP só sai após
  a hidratação e pagava DNS+TLS ali).
- **Medir sempre sem extensão** (janela anônima): Adobe Acrobat/adblock injetam
  script e sujam o resultado. E o Lighthouse roda em **emulação mobile** —
  desktop e mobile dão números bem diferentes.

### Rodada 2 (jul/2026) — SSR + dados diretos + cache — **EM PRODUÇÃO**

O que era "PENDENTE" (SSR) foi feito. A ordem antiga era `baixa JS → hidrata →
chama o Render → pinta`; agora o **servidor busca e o HTML já chega pintado**.
Regras que não podem regredir:

- **SSR por aba** — toda a navegação de Finanças é Server Component, no padrão:
  `page.tsx` (server, busca os dados) + `<Aba>Client.tsx` (`'use client'`) +
  `layout.tsx` (o `DashboardLayout`) + `loading.tsx` (skeleton).
  ⚠️ A key do SWR depende do `phone` — por isso o server passa **`phoneInicial`**;
  sem ele a key é `null` no servidor e o `fallbackData` NÃO pinta.
- **`lib/ssr.ts`** — `contextoSSR()` (sessão via cookie → `phone`, `token`,
  `grupoId`, `userId`), `backendGet()` e `mesRefSSR()` (mês no fuso SP).
- **`lib/ssr-data.ts` — lê DIRETO do Supabase** (corta o hop do Render).
  **Medido:** dashboard **155ms direto × 483ms via Render**. O Render é free tier
  (CPU ~0,1 vCPU) em **Oregon**; o Supabase está em **us-east-2 (Ohio)**.
  ⚠️ **É PORTE FIEL do backend** (`routes/dashboard.js` + `services/resumoTransacoes.js`).
  O backend continua **canônico** e o cliente revalida por ele — se a regra do que
  conta como gasto/transferência mudar lá, **espelhar aqui**, senão os números
  "pulam" na tela ao revalidar.
  ⚠️ **Rotas gated por plano (metas, investimentos) NÃO entram aqui** — ler direto
  furaria o `exigirPlano` do backend; elas seguem no `backendGet`.
- **`lib/swr-cache.ts`** (cache do SWR em localStorage → revisita instantânea) e
  **`lib/perfil-cache.ts`** (perfil persistido → cold-start/F5 instantâneo,
  hidratado com `useLayoutEffect` pra não dar hydration mismatch).
  🔒 **Os dois são limpos no `signOut` e descartados se a sessão for de outro
  `userId`** — senão vaza dado financeiro pro próximo usuário num PC compartilhado.
- **`lib/prefetch.ts` + Sidebar** — prefetch de rota + dados no hover (desktop) e
  no ocioso (`requestIdleCallback`) pra todas as abas. **Sem `onTouchStart`** — no
  mobile isso causava travada no toque.
- **`app/grow/layout.tsx`** — o gate de auth do Grow **não pode voltar a bloquear
  tudo num spinner**: hoje mostra **shell (sidebar) + skeleton**. O spinner antigo
  mascarava qualquer HTML pintado — por isso **SSR nas páginas do Grow é inútil**.
- **Skeletons:** `components/ui/PageSkeleton.tsx` (abas SSR, via `loading.tsx`) e
  `components/ui/SectionSkeleton.tsx` (abas client+SWR: Negócios e todo o Grow).
  Exceções de propósito: `grow/dados` (é gate de **PIN**) e os redirects.
- **Listas longas:** `content-visibility: auto` + `contain-intrinsic-size` nas
  linhas (transações 500+ e movimentações dos relatórios) — virtualização nativa
  do browser, **sem lib** e sem mexer no grid/scroll horizontal.
- **Mutação otimista** (`optimisticData` + `rollbackOnError` + `populateCache:false`):
  transações criar/editar/excluir e deletes de metas/dívidas/categorias. Os modais
  expõem props opt-in (`onOptimisticCreate`/`onOptimisticSave`) — retrocompatíveis.
  ⚠️ Em **toggle rápido** usar `revalidate:false` + **revalidação debounced** (o
  padrão do hábitos); sem isso, clicar rápido perde marcação.
- **`/api/perf-diag`** (auth-gated) — cronometra sessão, lookup, Supabase direto e
  o hop do Render (2× pra flagrar cold start) + região da Vercel. **Medir antes de
  otimizar** (foi ele que provou que o #2 valia).

> **O que sobrou (decisão consciente):** o Render free em Oregon ainda paga a
> travessia até o Supabase (Ohio), mas **as leituras não passam mais por ele** e as
> escritas são otimistas → quase não se sente no painel. Ainda afeta a resposta da
> **Sora no WhatsApp** (toda mensagem passa pelo Render). `sql/089` (índices) é
> seguro de ESCALA, opcional hoje. Falta só o item #7 do roadmap (View Transitions).
> Memórias: `project-roadmap-performance-ultra` e `project-ssr-dados-diretos`.

---

## Navegação entre abas: o app sabotava a si mesmo (set/2026)

Relato: *"ao clicar para mudar de aba existe um delay perceptível; já pedi
otimizações antes e o problema persiste"*. A causa não era lentidão de dado —
eram três coisas que se reforçavam.

### 1. Doze layouts remontavam o shell inteiro — corrigido com route group

Cada aba tinha o SEU `layout.tsx` montando o próprio `DashboardLayout`. No App
Router **segmentos irmãos não compartilham layout**: ir de /dashboard pra
/transacoes desmontava um layout e montava outro, destruindo Sidebar, BottomNav
e tema a cada clique — e re-executando todo `useEffect` do shell.

Hoje existe **`app/(app)/layout.tsx`** com UM `DashboardLayout`, e **as 21 rotas
do painel** vivem dentro. Mesmo desenho já validado em `app/negocios/layout.tsx`.

- ⚠️ **Route group não entra na URL:** /transacoes continua /transacoes.
  Verificado derivando a lista de rotas dos `page.tsx` antes e depois — 82 dos
  dois lados, diff vazio (nas DUAS levas).
- ⚠️ **Aba nova entra dentro de `(app)` e NÃO declara `DashboardLayout` nem
  `layout.tsx` próprio.** Aninhar dois shells traz o remount de volta.
- O gate do Grow continua num layout próprio dentro do grupo (pra persistir
  entre as abas do Grow), mas **parou de montar o `DashboardLayout`**.
- **Fase 2 (set/2026) — FEITA.** As 9 que faltavam (/planos, /configuracoes,
  /open-finance, /comunidade, /reportar-bug, /agentes, /ajuda, /labs, /admin)
  montavam o `DashboardLayout` DENTRO da página, então o defeito continuava vivo
  na **fronteira do grupo**: ir de /transacoes pra /planos remontava o shell —
  e **5 delas são clique direto da sidebar**.
  - Os 15 wrappers viraram **fragmento (`<>`)**, não foram apagados com
    reindentação: fragmento na raiz do `return` é no-op, e assim cada página
    muda 2–5 linhas em vez de deslocar o bloco inteiro. Um diff de 10 páginas de
    produção **precisa continuar revisável** — é nele que um erro real apareceria.
  - Substituição por **token exato, sem regex**: /open-finance tem a palavra
    "DashboardLayout" dentro de um comentário JSX.
- ⚠️ **FORA do grupo DE PROPÓSITO** (não é pendência):
  - **`/negocios`** — painel IRMÃO, shell próprio. O `EmpresaProvider` tem de
    ficar **por fora** do `DashboardLayout` (a Sidebar consome esse contexto);
    trazê-lo pra cá obrigaria a subir o provider pro shell de todos, e o app
    inteiro passaria a carregar empresas. Sair de Finanças pra Negócios ainda
    remonta o shell — é o preço aceito.
  - **`/wrapped`** — tela cheia, nunca teve sidebar; entrar no grupo **ganharia**
    uma.

### 2. ~41 requisições por clique — a auto-sabotagem

Como a Sidebar remontava (item 1), o `useEffect` de aquecimento re-executava a
cada navegação: **38 `router.prefetch()` + 3 prefetch de dados**, competindo com
a navegação que o usuário acabou de pedir pelas 6 conexões que o browser abre
por host. O app enfileirava a própria navegação atrás do próprio prefetch.

Agora aquece **uma vez por sessão**, com **flag de MÓDULO** — `useRef`/`useState`
morrem junto com o componente remontado. Marcada DENTRO do `warm()`: se o
componente desmontar antes do idle, o cleanup cancela e nada foi aquecido —
marcar antes deixaria o app sem prefetch pelo resto da sessão.

### 2B. Aquecimento SOB DEMANDA — o aquecimento era ~37% do processamento (out/2026)

Medido no **Fluid Active CPU** da Vercel (estourou o Hobby: 5h18 de 4h). Somando
as rotas nas últimas 12h (~200s): as ~30 abas pouco usadas tinham TODAS o mesmo
número de chamadas (138 a 202) — assinatura de aquecimento, não de uso — e
somavam ~75s (**~37%**). Cada abertura do painel = ~76 execuções (32 abas × 2
pedidos que o Next faz por aba, ~15ms cada).

- **No ocioso, só as ESSENCIAIS** (`ROTAS_ESSENCIAIS` em `Sidebar.tsx`): barra de
  baixo + Cartões, Contas e Previstos. As outras 26 aquecem **quando o menu
  lateral abre no celular** (`jaAqueceuResto`, flag de módulo por telefone) — a
  pessoa está prestes a escolher, e o tempo até o toque basta. No computador o
  item aquece no `onMouseEnter`, como já era.
- ⚠️ Fora do Negócios/Labs: o menu ali é outro, aquecer o app pessoal seria gasto.
- ⚠️ Aba nova muito usada entra em `ROTAS_ESSENCIAIS`; o resto não precisa de nada.

### 2C. DADOS do Grow e da Gestão compartilhada aquecem com o menu (nov/2026)

São abas só cliente: na 1ª visita (aparelho novo) esperavam o backend com o
esqueleto na frente. Medido no celular, aparelho limpo, já com o backend em
Ohio: **Hábitos 1,4 s → 0,34 · Tarefas 1,4 → 0,26 · Agenda 1,9 → 0,46 ·
Comunidade 1,9 → 0,8 · demais do Grow 0,28–0,66 s.**

- `DADOS_DO_MENU` + `aquecerDadosDoMenu` (`lib/prefetch.ts`): quando o menu abre
  no celular (flag `jaAqueceuDadosMenu`) e no hover do item no computador
  (`prefetchRota`). Lotes de 3 a cada 250 ms, na ordem do menu.
- ⚠️ **Só aba LIBERADA**: a regra do cadeado virou `itemTrancado()` na Sidebar,
  usada pelo item E pelo aquecimento. Item com cadeado não aquece dado (403).
- Custo é **uma vez por aparelho**: `aquecer` pula a chave que o cache (salvo no
  aparelho) já tem. Hábitos/Tarefas/Agenda quase sempre já vêm do
  card de hábitos do dashboard.
- ⚠️ **Tela nova do Grow (ou chave mudada) entra em `DADOS_DO_MENU`**: o
  `eval:prefetch` §5 lê cada página e trava chave E chamada dos dois lados, e
  exige que todo item do Grow no menu tenha o que aquecer.
- ⚠️ Estudos e Saúde apontam pro **painel** (`/grow/estudos/dashboard`,
  `/grow/saude/dashboard`), não pro índice: o índice só redireciona e o
  pré-carregamento da rota parava no redirect (~0,6 s a mais). E as SEÇÕES do fim
  do menu (Gestão compartilhada) entraram em `todasAsRotas` — nunca estiveram.
- ⚠️ **Medir "aparelho novo" exige CONTEXTO NOVO do navegador.** Apagar o
  `sora-swr-cache-v1` e recarregar não basta: o painel salva o cache de novo no
  `visibilitychange`, DEPOIS do `pagehide`. Uma rodada minha mediu revisita
  achando que era 1ª visita.

### 3. `staleTimes` — o Router Cache estava desligado

⚠️ **O default do Next 16 é `experimental.staleTimes.dynamic = 0`**, e TODAS as
rotas do painel são dinâmicas (`ƒ`, por causa do SSR por aba). Com 0, o cache do
roteador DESCARTA o payload RSC assim que chega: voltar a uma aba recém-visitada
refazia a ida ao servidor inteira, e os 38 prefetches eram jogados fora.

`staleTimes: { dynamic: 30 }`. Seguro porque **o número na tela não vem do payload
cacheado**: as telas leem o SWR (`lib/useApi`), que ignora o `fallbackData` do SSR
quando já há cache e revalida ao montar.

### 3B. Sem `loading.tsx` o clique não pinta NADA (set/2026)

Depois das duas fases do route group o usuário ainda relatava **~1s de tela
parada** ao trocar de aba. A causa não era dado lento: **35 segmentos não tinham
`loading.tsx`**.

- ⚠️ **No App Router, `loading.tsx` É o Suspense da rota.** Sem boundary no
  caminho, o Next **segura a transição** até a resposta RSC chegar — o clique
  fica sem efeito visível e a aba aparece inteira de uma vez. Com boundary, o
  esqueleto entra no mesmo frame do toque.
- As 11 abas de Finanças tinham o seu. Faltava em **todo o Grow**, /planos,
  /configuracoes, /open-finance, /comunidade, /reportar-bug, /agentes, /ajuda,
  /labs e /admin — **5 são clique direto da sidebar**.
- **`app/(app)/loading.tsx` resolve os 35 de uma vez:** o boundary vale pra tudo
  **aninhado abaixo** dele, e quem declara o próprio continua com ele (o mais
  próximo vence). Fica **abaixo** do layout do grupo, então Sidebar, BottomNav e
  tema **não entram no Suspense** — só a área de conteúdo troca.
- ⚠️ **Não dá pra conferir esse boundary pelo nome do chunk.** `export { default }
  from '@/components/ui/PageSkeleton'` não gera corpo de módulo próprio e o
  Turbopack funde no chunk do PageSkeleton — parece que não compilou. Pra provar,
  troque por um marcador único e veja `app_(app)_loading_tsx_*.js` no build.

### 3C. `staleTimes` tem de cobrir o aquecimento, senão ele é custo puro

`staleTimes.dynamic` estava em **30s** e a Sidebar aquece as ~38 rotas **uma vez
por sessão** (o guard que tirou as 41 requisições por clique). Meio minuto
depois tudo expirava: **do minuto 1 em diante todo clique voltava a ser ida
completa ao servidor**, e o aquecimento nunca era aproveitado. Hoje **300s**.

⚠️ Ao mexer num dos dois, conferir o outro — eles só funcionam em par.

### 3C-bis. ⚠️ A BALEIA: quando aparece e por quê (nov/2026)

Relato de cliente no plano grátis: "frequentemente aparece a tela com a
baleia". Medido em produção: baleia em **toda** troca de mês (0,7–1,6 s), na
1ª visita a Cartões/Previstos/Relatórios/Investimentos (até 3,5 s) e até com a
aba já desenhada. Duas mudanças (item 2: `ec66c9a`; item 1: este commit):

- ⚠️ **O `isLoading` do SWR NÃO quer dizer "tela vazia".** O SWR monta a tela
  como `{ isLoading: true, ...cache }` quando vai revalidar, e o `mutate` grava
  só `{ data, error }` — chave gravada por `mutate` (aquecimento, otimista) fica
  SEM `isLoading` e abre "carregando" com o dado na mão. E na troca de mês o
  `keepPreviousData` mostra o mês anterior com `isLoading: true`.
- **Regra única em `lib/portao.ts`** (`eval:portao`): nada pra mostrar →
  baleia; dado de OUTRA chave (mês anterior) → `'trocando'` (barra fina +
  conteúdo apagado, sem bloquear, só depois de 150 ms); dado da própria chave →
  nada; `useApi(..., { portao: false })` = consulta secundária (chamados da
  barra, resumo do Grow) nunca segura a tela; **painel `/negocios` segue como
  era** (a chave muda ao trocar de EMPRESA).
- **Aquecimento no ocioso** (`aquecerAbasNoOcioso` em `lib/prefetch.ts`,
  `eval:prefetch`): uma vez por sessão, só as chaves que as abas pedem SEM dado
  do servidor; grava o estado COMPLETO (`isLoading: false`), senão a baleia
  voltava; não repete chave que a tela já está buscando. ⚠️ Tela nova com
  chave sem SSR: incluir em `itensDoAquecimento` (o eval confere o contrato com
  o código das telas). Grow fica de fora (decisão do dono).
- O card de resumo do dashboard busca as faturas na chave canônica
  (`chave.faturas(phone, 0)`) — antes descartava a resposta e Cartões/Previstos
  pediam de novo uma rota de ~4 s.
- **Diagnóstico:** `window.__soraPortao` lista as chaves que seguram a tela
  agora; `[data-portao="esqueleto"|"baleia"|"trocando"]` marca os estados no DOM.
- **No painel não existe mais baleia — é o ESQUELETO DA ROTA (item 4).** A
  pessoa via esqueleto (`loading.tsx`) → baleia em tela cheia → conteúdo, e a
  baleia entrava com opacidade **0,00 no 1º quadro** (fade): a tela zerada
  vazava por trás dela. Hoje `ConteudoDoPortao` (em `LoadingGate.tsx`, dentro do
  `main` do `DashboardLayout`) deixa o conteúdo `visibility: hidden` (continua
  montado e medindo — gráficos ok; invisível não recebe toque) e desenha o MESMO
  esqueleto do `loading.tsx` daquela rota no MESMO lugar (`padding: inherit`,
  medido ao pixel). ⚠️ `esqueletoDaRota` ESPELHA os `loading.tsx` — o
  `eval:portao` §5 lê cada página do app e falha se divergir; `loading.tsx` com
  desenho próprio novo tem de virar componente e entrar ali (como
  `EsqueletoDashboard`/`EsqueletoNegocios`). Fora do painel (só o `/wrapped`)
  segue a baleia. ⚠️ **Modal (`createPortal`) que busca dado usa
  `portao: false`**: o portão da página nunca cobriu o modal (z acima), só
  escondia a tela atrás dele. Peso conferido em A/B (mesma máquina, CPU 4×
  mais lenta, 3 rodadas alternadas): antigo 44 travas / 4,89 s, novo 39 / 5,00 s
  — faixas sobrepostas, sem diferença. ⚠️ O que sobra de espera (Grow,
  Comunidade, Negócios, Cartões cedo) é o BACKEND: ver memória
  `project-render-regiao` (cada ida em série ao banco custa 110–125 ms).
- Medido depois (conta comercial, aparelho sem cache): **zero baleia** nas 11
  abas de Finanças, na abertura e na volta ao dashboard; troca de mês sem
  baleia em Transações, Relatórios e Categorias.
- ⚠️ **O que sobra (medido em produção):** abrir **Cartões nos primeiros ~3 s**
  depois de abrir o app ainda dá ~1,4 s de baleia (antes 3,5 s) — a tela espera
  a busca do aquecimento que já está no ar (pedida UMA vez só). Quem segura é
  `/wallets/faturas` (~2–4 s no Render). Daí pra frente, só deixando essa rota
  mais rápida no backend — não mexer no portão por isso.

### 3D. ⚠️ O `LoadingGate` engolia TODO toque na navegação (set/2026)

Relato: *"cliquei em transações 2x e não abriu, só na terceira foi; depois tive
que clicar 3x na sidebar"*. **Não eram os botões.**

O overlay da baleia (`components/ui/LoadingGate.tsx`), que cobre a tela enquanto
um `useApi` faz o **primeiro** carregamento, era `fixed inset-0 md:left-64 z-40`:

- ⚠️ **`md:left-64` só recua no DESKTOP.** No mobile ele cobria a tela
  **inteira**, inclusive o BottomNav e o botão que abre a sidebar.
- ⚠️ **`z-40` é o MESMO do BottomNav**, e o portão renderiza **depois** na
  árvore (é irmão posterior dos children no provider) — empate de z-index
  resolve por ordem de DOM, então ele ganhava.

Hoje é **z-30**: o BottomNav (z-40) fica por cima, clicável durante o
carregamento; modais (z-50) e drawer (z-[60]) seguem acima de tudo.

- ⚠️ **NÃO resolver subindo o BottomNav pra z-50:** ele empataria com **todos**
  os modais do app (z-50) e passaria a disputar empilhamento por ordem de DOM —
  trocaria bug de toque por modal atrás da barra.
- **Regra:** bloquear o **conteúdo** é o trabalho do portão (evita flash de
  zeros); bloquear a **navegação** nunca é. Overlay novo que cubra a tela no
  mobile precisa ficar **abaixo de z-40** ou recuar do BottomNav.
- Mesma família do overlay da animação de abertura, que engolia toque por ficar
  `pointer-events` ativo durante o fade — ver a seção da animação.

### 3E. ⚠️ Componente declarado DENTRO de componente remonta a cada render (set/2026)

Relato: *"os itens da sidebar piscam toda vez que eu saio da aba da Sora e
volto"*. Duas causas somadas.

**1. A Sidebar remontava inteira a cada render.** `NavLink`, `SubHeader`,
`Subgrupo` e `GroupHeader` eram declarados **no corpo** do componente. Função
declarada no corpo é **recriada a cada render** → pro React é um **tipo de
componente novo** → ele **desmonta e monta** a árvore. Com isso o
`animate-[fade-in]` dos itens, que tem delay escalonado, **tocava de novo**.

- ⚠️ **Não era só ao voltar pra aba:** a Sidebar usa `usePathname()` pro item
  ativo, então re-renderiza a **cada navegação** — a barra era destruída e
  recriada a **cada clique de aba**.
- Hoje são **funções de render** (`navLink({...})`, não `<NavLink/>`): devolvem
  os elementos direto na árvore de quem chama, sem identidade de componente pra
  mudar. Hoistar pra fora resolveria igual, mas exigiria passar ~8 valores de
  escopo como props por 4 níveis; **nenhuma das quatro usa hooks**, então a
  função de render é equivalente e não reescreve a cascata.
- ⚠️ Chamada dentro de `.map()`, o `key` precisa ir no elemento **devolvido** —
  daí o parâmetro `chave`.
- **Regra:** componente declarado dentro de outro componente é sempre remount.
  Se tiver animação de entrada, vira piscada visível.

**2. Voltar pra aba do navegador recarregava o perfil inteiro.** O
`onAuthStateChange` do Supabase **dispara quando a aba volta ao foco** (ele
revalida/renova o token aí), mesmo sem nada ter mudado. O callback fazia
`setUser` com objeto **novo** (identidade diferente, conteúdo igual) + `/api/me`
+ `setPerfil` — e todo consumidor do contexto re-renderizava, a cada foco.

- Hoje, mesmo usuário já em memória → preserva a identidade do objeto e sai sem
  refazer nada. Usuário diferente ou perfil ausente seguem o caminho completo.
- ⚠️ `perfilCarregadoDe` é **ref, não state**: é lido dentro do callback, que é
  registrado uma vez só — com state leria eternamente o valor do 1º render.
- ⚠️ O **`signOut` zera a ref**, senão um relogin do MESMO usuário cairia no
  atalho e o painel abriria sem perfil.

### 4. `getUser()` duplicado por navegação

O middleware valida o JWT com `supabase.auth.getUser()` — ida de REDE ao Supabase
Auth — em toda requisição (o matcher pega os payloads RSC). `contextoSSR()`
chamava `getUser()` **de novo** na mesma requisição. Eram 3 idas sequenciais antes
de buscar qualquer dado; agora são 2.

O middleware repassa o id no header **`x-sora-user-id`** (mesmo mecanismo do
`x-sora-locale`) e o `contextoSSR` usa `getSession()` sozinho, que lê cookie sem
rede. ⚠️ **O middleware SEMPRE escreve ou apaga esse header** — `requestHeaders`
nasce de uma cópia dos headers recebidos, então deixar o valor do cliente passar
seria falsificar identidade.

### 4B. `/api/me` era chamado DUAS vezes em toda abertura (out/2026)

Achado investigando o **Fluid Active CPU** da Vercel, que estourou o plano
Hobby (5h18 de 4h no ciclo). O `/api/me` era ~11% do processamento.

- ⚠️ **A LÓGICA DELE É LEVE — medido:** ~1ms de CPU por passo (as idas ao banco
  são espera, que não conta). Os ~96ms por chamada vistos na Vercel são de
  **acordar a função** (só importar o supabase-js custa ~80ms) e o pacote dela
  já é o mínimo (416 KB). Otimizar o código da rota NÃO move esse ponteiro.
- **O que movia: a abertura pedia o perfil 2× em paralelo.** O `getSession()`
  carrega o perfil e o `onAuthStateChange` dispara `INITIAL_SESSION` antes de
  a 1ª carga terminar — como `perfilCarregadoDe` só é marcado no FIM, o
  callback chamava `/api/me` de novo. Hoje as duas portas compartilham a carga
  em andamento do MESMO usuário (`carregarPerfilNaAbertura`).
- ⚠️ **`recarregar()` NÃO passa pela carga compartilhada:** ele busca o perfil
  NOVO (depois de pagar, trocar de grupo) e não pode herdar uma resposta que
  saiu antes da mudança.

### 5. recharts fora do chunk das rotas do Grow

Oito páginas do Grow importavam `recharts` direto, furando a regra. Hoje são 12
componentes colocados com `next/dynamic` + `ssr:false`, e **zero** páginas do
Grow importam recharts estaticamente.

⚠️ **O build continua com 8 chunks de 289 KB**: o Turbopack não consolida o
recharts entre dynamic imports diferentes. O que mudou não foi o NÚMERO de
cópias, foi QUANDO carregam — antes vinham no chunk da ROTA, agora em chunk lazy
depois do primeiro paint. Consolidar as 12 num módulo único faria as 8
compartilharem um chunk só; sobra como melhoria.

### 5B. Lazy demais trava a rolagem — aquecer no ocioso (set/2026)

Relato: *"no dashboard mobile, ao rolar pra baixo trava e aparece a tela de
carregando no meio da rolagem"*.

- **Não era CLS:** o espaço já estava reservado (`minHeight: 220` + skeleton do
  mesmo tamanho, donut com skeleton redondo do mesmo diâmetro).
- **Era o PARSE.** `useVisivel` abre com **200px** de antecedência, que num
  scroll de celular é quase nada: o dedo chega no gráfico antes de o chunk
  (~289 KB de recharts + d3) baixar **e ser parseado** — e parse é trabalho de
  **main thread**, então trava a rolagem enquanto acontece.
- **Fix:** `import()` dos dois chunks dentro de `requestIdleCallback`, **depois
  de `pronto`**. ⚠️ Isso **não** desfaz a regra do recharts: o que ela proíbe é
  o recharts no bundle **inicial**, disputando a janela do LCP. Aqui ele começa
  quando a chamada principal já respondeu e o navegador está ocioso, e o gate
  depois abre com o módulo já em memória.
- **Padrão pra qualquer conteúdo pesado abaixo da dobra:** gate de visibilidade
  sozinho não basta no mobile — ou aquece no ocioso, ou o usuário encontra o
  esqueleto no meio do scroll.

### 6. O gargalo do backend é a TRAVESSIA, não o processamento (set/2026)

⚠️ **Corrigindo um número que estava errado aqui:** eu havia registrado "Render
300–770ms contra ~100ms da Vercel". Medindo as **duas do mesmo lugar**, a Vercel
também dá ~200ms — boa parte daquilo era latência de rede até a origem, não o
Render.

```
Vercel .......................... mediana ~200ms   pior 226ms
Render 404 (zero código nosso) .. mediana ~215ms   pior 652ms
Render rota real (com auth) ..... mediana ~240ms   pior 671ms
```

- **A diferença entre o 404 e a rota real está dentro do ruído** → não há gordura
  no processamento. Otimizar query/índice não move esse ponteiro. (É por isso que
  a `sql/089` continua opcional.)
- **O que o free tier custa são os PICOS:** ~1 em cada 5 requisições vai a 3×.
- **O que sobra são as IDAS.** Render em **Oregon**, Supabase em **Ohio**: o
  custo de uma consulta é a **travessia**, não o tamanho da query. Duas consultas
  em série custam duas travessias mesmo sendo triviais. **É a única gordura real
  do backend — procurar `await` sequencial independente, não query lenta.**
- Feito nessa leva: `exigirPlano` **relia a mesma linha de `users`** que o `auth`
  acabara de ler (agora o `auth` traz `plano`/`plano_valido_ate` junto e guarda a
  linha crua em `req.authUser.row`; vale pra **toda** rota gated), e
  `GET /api/metas/:phone` fazia em série duas consultas independentes
  (`meta_aportes` e `investimentos` → `Promise.all`).
  - ⚠️ Guardar a **linha crua**, não campos soltos: é o que distingue "plano é
    null no banco" de "não li a linha".
  - ⚠️ Em `Promise.all`, **cada consulta com o seu catch** — uma rejeição derruba
    a outra, e a de investimentos pode falhar de propósito (leitura tolerante da
    migration 147).

### 6B. Backend em Ohio + as duas rotas mais lentas em paralelo (nov/2026)

**Mudou de região em 18/11/2026** (Oregon → Ohio, junto do Supabase): serviço
novo `sora-backend-ohio` (o Render não troca a região de um serviço existente).
Virada: `NEXT_PUBLIC_API_URL` (Vercel), webhook da Meta (Casos de uso → WhatsApp →
Personalizar → Configuração), webhook da Polp/Celcoin, UptimeRobot (o ping a cada
5 min que impede o free tier de dormir) e `CRONS_ATIVOS` (antigo 0, novo 1).
- ⚠️ **Ohio é DOCKER** (criado assim por engano, e funciona igual — só há
  dependência em JS puro): a versão do Node mora no `Dockerfile`
  (`node:26.13.1-alpine`) **e** no `.node-version`. Mexeu num, mexa no outro.
- ⚠️ `engines: ">=20"` sem teto faz o Render pegar o Node MAIS NOVO a cada build
  — Oregon tinha ido sozinho pra 26. Por isso a versão está fixada.

**Medir DENTRO do servidor:** `x-sora-diag: <API_SECRET_TOKEN>` em qualquer
requisição devolve `Server-Timing` (total, banco com nº de idas e quantas EM
SÉRIE, CPU) e `X-Sora-Idas` (início+duração+tabela de cada ida) —
`src/diag/tempoRequisicao.js`. Sem a chave nada muda. Também: `/health` traz
`crons`, e `/health/env?key=` compara variáveis entre servidores sem expor valor.

Medido em Ohio: cada ida em série ~20–25 ms; as rotas lentas eram **>95% espera
de banco** (cálculo 25–46 ms). Por isso o remédio foi paralelizar, não otimizar
cálculo:
- `GET /wallets/faturas`: cartões juntos (`mapEmOrdem`, teto 4, NA ORDEM dos
  cartões); atrasadas + fatura publicada + parcelas previstas junto com a atual;
  parcelas previstas lidas uma vez por cartão/competência (`memoPorRequisicao`).
- `montarFeed` (agenda): as 10 fontes em paralelo, juntadas NA ORDEM de antes (a
  dedup do fim depende dela); faturas por cartão em paralelo.
- `statusFatura`: soma do ciclo e pagamentos juntos (vale pra todo lugar que
  calcula fatura: painel, agenda, WhatsApp, crons).
- **Resultado (mediana de 15, conta comercial, servidor → celular):** fatura atual
  471→258 ms (680→511), seguinte 253→113 (512→308), agenda 427→248 (641→477).
  ~200 ms do celular são a viagem Brasil↔Ohio, fixos.
- ⚠️ **Rodar em paralelo deixa cada consulta mais lenta** (20 → 50–130 ms com
  várias ao mesmo tempo, o banco é o plano gratuito). Paralelizar tem teto; o que
  sobra na fatura atual é a corrente de ATRASADAS (mês a mês pra trás até achar
  uma paga — tem de ser em série).
- **Como foi provado que a resposta não mudou:** a versão antiga (git worktree) e
  a nova lado a lado sobre os grupos reais, escrita no Supabase BLOQUEADA, auth
  stubado, comparando sha256 de cada resposta: 501 faturas (167 grupos × −1/0/1)
  + 425 feeds — todas iguais. ⚠️ A ordem das parcelas de dívida na agenda pode
  variar entre execuções (a consulta não tem ORDER BY) — diferença que aparece
  assim é do banco, não da mudança: confirmar rodando a versão ANTIGA contra ela
  mesma. ⚠️ Rodar as duas versões em momentos diferentes acusa "diferença" de
  dado que mudou no meio — repetir o grupo lado a lado antes de concluir.
- **Não feito (de propósito):** juntar a leitura dupla de `users` nas rotas do Grow
  (`auth` + `getUser`) — exigiria mexer na autenticação de TODA rota por ~20 ms.

### ⚠️ O que NÃO fazer: portar /investimentos e /metas pra leitura direta

As duas ainda usam `backendGet` (hop do Render, ~483ms × ~155ms direto), e a
tentação é portá-las como as outras 8 abas. **Não porte.**

`exigirPlano` (backend) não é uma checagem simples: lê `plano` + `plano_valido_ate`,
aplica `normalizarPlano` (o 'black' aposentado da migration 142), **expira o plano
e grava de volta** se venceu, e só então compara com a lista. Replicar isso no
SSR criaria uma **segunda fonte da verdade do direito de acesso** — e divergir ali
não dá número errado, dá usuário sem plano recebendo dado pago no payload RSC,
ou pagante perdendo acesso quando um plano novo entrar só de um lado.

E o ganho é menor do que parece: as duas já têm `loading.tsx`, então o skeleton
aparece na hora e o que atrasa é só o conteúdo (~330ms), não a navegação.

---

## Egress do Supabase: o que pesa é CONTAGEM de requisição (set/2026)

Cota do Free: **5 GB/ciclo** (dia 11 a 11). Ciclo de set: **1,58 GB em 4 dias**,
99,4% PostgREST — no ritmo, estouraria por volta do dia 22.

- ⚠️ **Cada resposta do PostgREST custa ~1,1 KB no fio, e 1.029 bytes são só
  CABEÇALHO HTTP** (medido: `select id, of_bill_forecast` com 69 bytes de
  corpo). Consulta "pequena" não existe: o custo é o NÚMERO de idas. Procure
  **laço com `await supabase` dentro** antes de procurar consulta pesada.
- **Causa desta rodada:** o sync do Open Finance lia a linha já importada **uma
  vez por transação** em 4 passos (reconciliar parcela, backfill de
  `of_bill_post_date`/`of_bill_forecast`, melhorar descrição). ~18.400
  consultas por rodada, e a **Celcoin dispara o webhook de hora em hora** por
  conexão (31 de 44 sincronizaram na última hora medida). Hoje é leitura em
  lote de 300 com o filtro no banco (`linhasPorOfTxId`); travado em
  `eval:sync-lote` contra a versão antiga (tabela final idêntica, 2.132 → 16).
- **Rodadas anteriores** (06–11/09): validação de token na rede a cada request
  (backend e middleware, cache de 60s), SSR lido em dobro pelo SWR, foto do
  autor em cada transação, foto base64 de dívida/meta no hover da sidebar.
- ⚠️ **Imagem em base64 dentro da linha** ainda existe: um grupo tem ~420 KB em
  `dividas.imagem_url` e ~475 KB em `metas.imagem_url`. Não entra em lista
  que não mostra a foto.
- **Pra NOMEAR a consulta em vez de deduzir:** `sora-backend/docs/diagnostico-egress.sql`
  (`pg_stat_statements`, ordenar por `calls`). Zerar com
  `pg_stat_statements_reset()` depois de um deploy e reler no dia seguinte.
- **Se ainda precisar cortar:** um intervalo mínimo entre syncs da mesma
  conexão (com execução atrasada, não descarte) corta egress e chamadas à
  Polp — mas atrasa dado novo, então é decisão do usuário, não otimização.

## Egress: metade era o sync regravando investimento igual (set/2026)

Segunda rodada, agora com `pg_stat_statements` NOMEANDO as consultas em vez de
palpite. Medido em 16/09/2026, 51,5h desde o reset (todas JÁ com a correção do
dia 14 no ar):

```
294.905 requisições  →  137.481 por dia  →  ~151 MB/dia só de cabeçalho
   62.648  SELECT investimentos   (DUAS por investimento, por sync)
   44.867  UPDATE investimentos   (regravava tudo igual)
   23.900  INSERT investimento_movimentos  (numa tabela de 502 linhas)
    7.189  UPDATE investimentos (fallback da migration 138)
 = 140.442 de 294.905 — 47,6% de TODAS as idas ao banco
```

- ⚠️ **O FILTRO DO DIAGNÓSTICO ESCONDIA 98% DO CONSUMO.** `docs/diagnostico-egress.sql`
  filtrava `query ilike 'select%'`, e **o PostgREST não gera SQL que começa com
  `select`** — ele embrulha tudo em `WITH pgrst_source AS (...)`. A primeira
  leitura voltou só com ruído interno (auth, pg_type, pgbouncer) e nenhuma
  tabela da aplicação. Filtre por `"public"."`. O arquivo foi corrigido.
- ⚠️ **`select set_config(...search_path...)` é o CONTADOR DE REQUISIÇÕES**: o
  PostgREST roda um por requisição. É de onde sai o "137 mil por dia" sem
  precisar do painel. E `pg_stat_statements_info.stats_reset` é o denominador —
  sem ele, `calls` é número solto.
- **A correção:** `upsertInvestimento` lê os campos que escreveria e **pula o
  UPDATE quando nada mudou**; `sincronizarMovimentos` troca N upserts por UMA
  leitura em lote dos `of_mov_id` já gravados; e o id do investimento é passado
  adiante, matando a segunda leitura. Travado em `eval:sync-investimentos`.
- ⚠️ **`select('*')` devolveria o ganho pela porta dos fundos.** Medido: a linha
  de investimento tem **950 B** (39 colunas) contra **646 B** da lista estreita.
  Como o custo é BYTE que sai, ler tudo comeria 40% da economia do UPDATE
  evitado. Lê só as colunas comparadas, com fallback pro `*` se a migration 138
  não tiver rodado.
- ⚠️ **`ultima_atualizacao` FICA FORA da comparação** — ela muda a cada sync por
  construção, e incluí-la faria "mudou" ser sempre verdade. Consequência
  assumida (decisão do dono): o campo passa a marcar *quando mudou de verdade*,
  não *quando o sync passou*.
- ⚠️ **Na dúvida, `mesmoValor` diz que MUDOU.** Dizer "igual" pra algo diferente
  congela o dado do cliente em silêncio — o modo de falha que não se perdoa.
  Booleano não vira número, `null` não é `0`, objeto sempre conta como mudança,
  e numérico em texto ("1234.50") compara como número porque o PostgREST às
  vezes devolve assim.
- **Resultado medido (projeção sobre os números reais):** a parte de
  investimentos cai de **71 → 42 MB/dia** (−40%), e o total de requisições de
  **137 mil → ~101 mil por dia** (−26%).
- **O que sobrou no ranking**, em ordem: `users.id` (18,4 mil — auth por
  requisição), `wallets.*` (5,6 mil), três leituras de `transacoes` (~4,2 mil
  cada). Nada com a concentração dos investimentos.

### ⚠️ A correção acima NÃO pulava nada — medido em 18/09

Leitura de 38h depois do reset: **31.880 SELECT × 31.879 UPDATE** de
investimentos (1:1) e mais um par 4.912 × 4.912. Requisições caíram só 7%
(137 → 128 mil/dia). Os movimentos (INSERT) funcionaram; o "pular o UPDATE"
não. Duas causas, as duas de **formato**:
- ⚠️ **`investimentos.data_compra` é `timestamptz`**: o sync escreve
  `"2026-01-15"` e o banco devolve `"2026-01-15T00:00:00+00:00"`. Texto
  diferente → "mudou" em toda linha com data de compra.
- **`rentabilidade` em float cru** (`0,1111111…`) contra as 6 casas guardadas.
- Hoje `mesmoValor` trata data pura × meia-noite UTC como a mesma data (horário
  real segue estrito) e rentabilidade/valor atual saem na escala da coluna.
  **Simulado nas 633 linhas reais: antiga regravava 633, nova 0.** Projeção:
  ~23 mil UPDATEs/dia a menos (~128 → ~105 mil requisições/dia).
- ⚠️ **LIÇÃO:** o eval comparava data pura com data pura e **passou com a
  economia zerada em produção**. Teste de comparação tem de usar o valor **como
  o banco devolve**, não como o código escreve — ler uma linha real antes.
- **Próxima alavanca:** as ~20 mil leituras/dia restantes são UMA por
  investimento por sync; ler em lote por conexão as reduziria a centenas.

### ✅ Confirmado em produção — medido em 20/09

Primeira leitura desde o reset de 18/09 14:49 (58,8h, cobrindo sexta à tarde a
domingo — **inclui fim de semana**, tráfego mais baixo que dia útil).

**A prova isolada** (proporção, não sofre com variação de tráfego):
```
UPDATE investimentos ÷ SELECT investimentos
  18/09 (antes desta correção) ....  31.879 / 31.880  = 100,0%
  20/09 (depois) ..................   4.657 / 42.514  =  11,0%
```
89% dos upserts de investimento agora pulam a escrita quando nada mudou —
bate com o simulado de 633/633 → 0/633 do dia 18.

**Total geral:** 137.481 (16/09) → ~128.000 (18/09, -7%) → **~83.965/dia**
agora (-34% vs. 18/09, -39% vs. o início) — melhor que a projeção de ~105 mil,
mas parte pode ser o fim de semana no meio da janela; a proporção acima é a
prova que não depende disso.

**Dois itens novos no ranking, nenhum é bug:** `medicamentos` (~1.440/dia — o
cron de lembrete que roda A CADA MINUTO, `jobs/index.js:790`, pro horário
exato) e `bug_reports` "meus" (~1.600/dia — a Sidebar checando resposta do
suporte a cada 2min, `Sidebar.tsx:234`, já feito econômico de propósito).
Só ficaram visíveis porque o item que dominava sumiu.

## ⚠️ Erro de tipo BARRA o deploy (set/2026)

`next.config.ts` **não tem mais** `typescript: { ignoreBuildErrors: true }`.
**Não voltar com ele.**

- Ele custou **dois bugs em produção**, achados só ao rodar `tsc` à mão:
  `IconeMarca` tinha **chave duplicada** no mapa de marcas (em JS a última
  vence, então o iCloud perdia o fallback de logo) e `PlaceholderTema` recebia
  **menos props do que renderiza** (duas linhas saíam `undefined` na tela).
- Como o push vai **direto pra produção**, sem a checagem não havia nada entre
  um erro de tipo e o cliente.
- **O preço:** erro de tipo **bloqueia o deploy**. Rodar `npm run build` antes
  de subir mostra o erro na hora, em vez de descobrir pela Vercel.
- ⚠️ Ao mexer numa flag assim, **provar que ela faz efeito**: criei um arquivo
  com `const numero: number = 'string'`, o build falhou com exit 1, removi e
  voltou a exit 0. "Tirei a flag" não prova que a checagem roda.
- A chave `eslint` saiu junto: o Next 16 a considera *"no longer supported"* e
  avisava em TODO build. Config morta gerando ruído.

## Variáveis de ambiente

**Frontend `.env.local`:**
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_KEY
NEXT_PUBLIC_API_URL=https://... (URL do backend Express)
NEXT_PUBLIC_API_TOKEN
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_PRICE_BASICO_MENSAL / ANUAL
STRIPE_PRICE_PREMIUM_MENSAL / ANUAL
STRIPE_PRICE_BLACK_MENSAL / ANUAL
NEXT_PUBLIC_APP_URL=https://forsora.com
NEXT_PUBLIC_FB_PIXEL_ID
FB_ACCESS_TOKEN
```

**Backend `.env` (Render — configurar em render.com → serviço → Environment):**
```
WHATSAPP_PROVIDER=meta   (dispatcher: 'meta' = Cloud API oficial; 'zapi' = legado)
WHATSAPP_TOKEN           (token PERMANENTE de System User — o do painel expira!)
WHATSAPP_PHONE_NUMBER_ID , WHATSAPP_WABA_ID , WHATSAPP_VERIFY_TOKEN
WHATSAPP_API_VERSION     (opcional, default v21.0)
ZAPI_INSTANCE, ZAPI_TOKEN, ZAPI_CLIENT_TOKEN (Z-API LEGADO — não usar mais)
OPENAI_API_KEY (IA — gpt-4o-mini + Whisper)
BRAPI_TOKEN              (cotação da B3 — o Yahoo recusa o IP do Render. SEM ela, FII/ETF/BDR/UNIT não cotam: 58% da base)
API_SECRET_TOKEN (autenticação entre frontend e backend)
SUPABASE_URL, SUPABASE_KEY
SORA_CAPA_URL (capa 1200x630 da Sora; default ${APP_URL}/sora-capa.png)
CRONS_ATIVOS             (trava dos 24 crons — config/crons.js. Sem a variável = LIGADOS. 0 = este servidor NÃO manda lembrete/aviso/resumo; valor torto também desliga. Estado em GET /health → "crons". Só UM backend no ar pode ter os crons ligados: o remédio guarda o "já mandei" na memória e sairia em dobro. eval:crons-ativos)
```

---

## E-mails de auth (Supabase) — `docs/emails/`

Único e-mail de auth em uso é o de **redefinir senha** (confirmação no cadastro
está desligada). Template em PT + instruções de SMTP próprio em
`docs/emails/` — **é a fonte versionada**; o painel do Supabase não guarda
histórico, então quem editar por lá tem de trazer a mudança pro arquivo.

- ⚠️ O SMTP embutido do Supabase é de desenvolvimento e limita a ~2–4 envios/h
  **em silêncio**. "Pedi e não chegou nada" → suspeitar disso primeiro.
- ⚠️ **NUNCA chamar `exchangeCodeForSession` na `/redefinir-senha`.**
  `createBrowserClient` força PKCE e liga `detectSessionInUrl`: o client já
  troca o `?code=` sozinho na init e o código é de USO ÚNICO. A segunda troca
  falhava e a tela dizia "link expirado" com a sessão criada. Só esperar a
  sessão (`getSession()` aguarda a init internamente).
- ⚠️ PKCE guarda o `code_verifier` no navegador que PEDIU o link → abrir o
  e-mail em outro aparelho falha **sem** erro na URL. É tela própria ("abra no
  mesmo navegador"), não "expirado" — senão a pessoa pede link novo em looping.
- Conferir em *Authentication → URL Configuration* que `forsora.com/**` **e**
  `www.forsora.com/**` estão nas Redirect URLs (host diferente = cookie do
  verifier não acompanha).

## Deployment

- **Frontend:** Vercel — auto-deploy a cada push no branch `master` do GitHub
- **Backend:** Render — auto-deploy via GitHub (`sora-backend-ohio.onrender.com`, região Ohio, runtime **Docker**). Vars de ambiente via painel Render → Environment. ⚠️ `CRONS_ATIVOS` decide qual servidor roda os lembretes — só um pode (ver as env vars).
- **Migrations SQL:** rodar manualmente no Supabase Dashboard → SQL Editor
- **Backup do banco (plano pago do Supabase, visto em 30/11/2026):** diário, ~05:32 UTC (02h32 de Brasília), 7–8 dias na lista; não inclui arquivos do Storage. ⚠️ **Nunca "Restore" na lista agendada** (volta o banco de TODOS os clientes): usar Database → Backups → *Restore to new project*, copiar só as linhas e apagar a cópia. As notas sobre "plano Free" em outras seções são anteriores.
- **Cache Vercel:** `export const revalidate = 0` em `app/page.tsx` pra landing não cachear
- **Service Worker:** `public/sw.js` usa `CACHE = 'sora-v3'`, HTML nunca cacheado

---

## Sair da conta só neste aparelho (29/12/2026)
- ⚠️ `signOut()` do `AuthContext` usa `supabase.auth.signOut({ scope: 'local' })`. O padrão do supabase-js é `global`, que revoga a sessão em TODOS os aparelhos: sair no celular deslogava o computador (relato do dono).
- `local` revoga só o refresh token deste aparelho no servidor (não fica sessão viva para trás). Testado com duas sessões da conta de testes: a outra seguiu renovando.
- Se um dia existir "sair de todos os aparelhos" (ex.: troca de senha), aí sim `scope: 'global'` — de propósito e num botão próprio.
