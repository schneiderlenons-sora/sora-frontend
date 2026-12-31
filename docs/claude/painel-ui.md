# Onboarding, páginas, sidebar, barra mobile, ocultar valores, responsividade, abertura, catálogos

## Onboarding wizard

`app/onboarding/` — 9 steps que rodam antes do dashboard (forçado via `OnboardingRedirect` em `components/providers.tsx`).

**Steps:** Boas-vindas/nome → Perfil de uso → Objetivo → Categorias → Contas (com conta padrão ⭐) → Gastos fixos → Receitas fixas → Meta → WhatsApp tour.

### Step 5: "conectar o banco" × "cadastrar à mão" (ago/2026)

O onboarding não mencionava Open Finance em lugar nenhum — quem ia conectar o
banco cadastrava tudo à mão primeiro e depois via o banco trazer as **mesmas**
contas e cartões, duplicado. Agora o step 5 abre com a escolha.

- ⚠️ **A opção só aparece pra quem TEM Open Finance** (`podeVerOpenFinance`):
  é da assinatura recorrente (Básico 1 conexão, Premium 3). **Vitalício e
  sem-plano não têm** — oferecer a eles seria mandá-los pra uma aba que pede
  pagamento no meio do onboarding. Sem OF, a tela é **idêntica** à de antes.
- Escolhendo conectar, contas **e** cartões (que vivem na MESMA tela, não em
  steps separados) somem e dão lugar a um painel que **explica** o que vai
  acontecer. ⚠️ Não é formulário desabilitado: botão cinza lê como "quebrou".
  Regras `read-only-distinction` + `empty-nav-state` da skill `ui-ux-pro-max`.
- A volta atrás fica **sempre visível** ("prefiro cadastrar à mão") — a escolha
  não pode virar armadilha.
- Quem já tinha cadastrado à mão **não perde nada**: o painel avisa que as
  linhas continuam lá e que o Watson ajuda a limpar repetidos depois.
- **Sem migration:** a escolha vive em `lib/of-intent.ts` (localStorage por
  `userId`, TTL 7 dias). É dica de NAVEGAÇÃO que morre no fim do wizard, não
  dado do usuário. Confere o `userId` pra PC compartilhado não herdar a escolha.
- **Desde 18/12/2026 o banco vem MARCADO** pra quem o tem no plano (`temOF`),
  com o selo "Incluso no seu plano". Motivo medido: assinante mensal que conectou
  o banco saiu no 1º mês em 22% dos casos, quem não conectou em 67%, e só 9 de
  63 conectavam com "à mão" marcado. O padrão é GRAVADO no localStorage (os
  passos 6/7 e o `StepNav` leem de lá), e a escolha "à mão" também é gravada
  (`vai: false`), senão quem voltou um passo seria remarcado. Vitalício sem
  conexão paga continua começando à mão.
- No fim do wizard o `StepNav` manda pra **`/open-finance?onboarding=1`** em vez
  do dashboard — foi o que a tela prometeu.
- Estado derivado (`escolha ?? querOpenFinance(...)`), **não** `useEffect` +
  setState: com efeito, o primeiro render saía "manual" e piscava pra
  "Open Finance" quando o auth chegava.
- ⚠️ **Passos 6 e 7 (gastos/receitas fixas) com o banco escolhido e sem contas**
  mostram `DepoisDoBanco` ("ficam pra depois de conectar · toque em
  Continuar · depois, na aba Previstos"). Antes mostravam "Adicione contas
  primeiro · volte ao passo anterior", que contradizia o passo 5, e o cliente
  leu como travado (nov/2026). O Continuar sempre funcionou; no celular o
  "Pular este passo" nem aparece.
- ⚠️ **Vitalício vê a opção de conectar, mas a conexão é paga à parte**
  (franquia 0, R$ 6/mês por banco) e o passo 5 não diz isso — decisão
  pendente do dono sobre avisar ali (escondido nos apps de celular).

**Guard:** `components/auth/OnboardingRedirect.tsx` — redireciona pra `/onboarding` se `perfil.onboarding_completed === false`.

**Colunas Supabase (`users`):** `onboarding_completed`, `onboarding_step`, `perfil_uso`, `objetivo_principal`, `wallet_padrao_id`, `welcomed_at`.

---

## Catálogos centrais importantes

| Arquivo | O que contém |
|---|---|
| `lib/plans.ts` | Features × planos, helpers `podeUsar` / `limiteDe` |
| `lib/planos-display.ts` | Textos/features/cores dos 3 planos (landing + painel) |
| `lib/stripe.ts` | Price IDs do Stripe + mapa price→plano |
| `lib/sora-commands.ts` | Todos os comandos WhatsApp (Central da Sora) |
| `lib/plan-intent.ts` | Intenção de plano salva no signup (localStorage, TTL 24h) |
| `lib/analytics.ts` | Helpers de eventos Meta Pixel + CAPI |
| `lib/planos-display.ts` | FONTE ÚNICA dos dados visuais dos planos |
| `lib/ssr.ts` | SSR das abas: `contextoSSR()` (phone/token/grupoId/userId), `backendGet`, `mesRefSSR` |
| `lib/ssr-data.ts` | Leitura DIRETA no Supabase pro SSR — **porte fiel do backend** (ver Performance) |
| `lib/swr-cache.ts` | Cache do SWR em localStorage (+ `limparCacheSWR` no logout) |
| `lib/perfil-cache.ts` | Perfil persistido (cold-start instantâneo) — por `userId`, limpo no logout |
| `lib/prefetch.ts` | Prefetch dos dados das abas (hover + ocioso), usado pela Sidebar |

---

## Páginas principais do app

| Rota | Descrição |
|---|---|
| `/` | Landing page (Pricing usa `lib/planos-display.ts`) |
| `/oferta` | Landing do **vitalício** (pagamento único) — tiers Kit/Completa |
| `/kit` | Landing dedicada do **Kit** (R$47), tema escuro forçado + card de cupom flutuante (`KitOferta.tsx`) |
| `/checkout-vitalicio` | Checkout do vitalício via Mercado Pago (`?tier=kit\|completa\|upgrade&cupom=`) |
| `/planos` | Página de upgrade/downgrade dentro do dashboard |
| `/onboarding` | Wizard 9 steps (novo usuário) |
| `/central-sora` | "Central da Sora" — catálogo de comandos WhatsApp |
| `/configuracoes` | Perfil, Plano e Cobrança (hero + cards de planos), WhatsApp, Dados |
| `/categorias` | Categorias com barras de consumo e limites |
| `/transacoes` | Lista de transações com scroll horizontal no mobile |
| `/investimentos` | Premium+ (era Black-only, mudou) |
| `/negocios` | Premium+ **multi-empresa** (digital/físico/híbrido): DRE, vendas, forecast, integrações + **/caixa, /contas, /equipe** (loja física). Ver "Negócios 2.0" |
| `/grow/*` | Sora Grow — hábitos, tarefas, bem-estar, saúde, estudos, casa, agenda, **coleções (viagens/midia/leituras)**, **Drive (`/grow/dados` — ex-Dados Pessoais)**, **configurações** |
| `/wrapped` | Sora Wrapped — retrospectiva financeira do mês (aviso WhatsApp dedup via `wrapped_avisado`) |
| `/admin` | Painel admin (métricas internas) — acesso restrito |
| `/ajuda` | Ajuda: Vídeos e dicas · Comandos WhatsApp · **Suporte** (relatar problema, sugerir melhoria, tirar dúvida + chamados) · **Novidades**. Ver "Suporte dentro da Ajuda" |
| `/reportar-bug` | **Só redireciona** pra `/ajuda` (link antigo em WhatsApp/e-mail; `?aba=`/`?chamado=` caem no lugar certo) |
| `/comunidade` | Comunidade |

---

## Sidebar nav

Arquivo: `components/layout/Sidebar.tsx`. Items com `gate: Feature` mostram badge "Premium" quando bloqueados.

```
Investimentos → gate: 'investimentos' (Premium+)
Negócios      → gate: 'negocios' (Premium+)
Grupos        → gate: 'compartilhamento' (Premium+)
Central da Sora → sem gate (todos)
Planos        → sem gate (todos)
```

`NAV_GROW` (sub-nav do Sora Grow): Dashboard · Hábitos · Tarefas · Bem-estar · Saúde · Estudos · Casa · Agenda · **Viagens & Lazer** · **Filmes & Séries** · **Leituras** · **Dados** · Configurações.

---

## Barra inferior (mobile) — entalhe que segue a aba ativa (set/2026)

`components/layout/BottomNav.tsx` + o bloco `.sora-nav-surface` no `globals.css`.
A aba ativa **sobe** pra fora da barra dentro de um círculo e a superfície abre
um **entalhe** embaixo dela; trocar de aba faz o entalhe **deslizar**.

- ⚠️ **O entalhe é um BURACO de verdade (`mask-image`), não um círculo por cima.**
  A barra é `fixed` e o conteúdo **rola por baixo** dela — um disco da cor do
  fundo esconderia o conteúdo em vez de revelá-lo.
- ⚠️ **`@property` é o que permite ANIMAR.** Custom property comum não
  transiciona: o valor salta. Registrando o tipo, `--sora-notch` vira
  percentagem interpolável. Sem suporte, só salta (layout intacto).
- ⚠️ **O RAIO NUNCA VAI A ZERO — e isso é a correção de um bug que apagou a
  barra inteira no iOS.** `radial-gradient(circle 0px …)` é **degenerado**, e os
  motores discordam: medido lado a lado numa bancada, o **Chromium desenha a
  superfície inteira** e o **WebKit do iOS trata como transparente e APAGA
  TUDO**. Em rota fora da barra (onde eu fechava o entalhe com raio 0) sobravam
  só os ícones — que ficam noutra camada, sem máscara — e o conteúdo da página
  passava por baixo. **Era também a causa do "+ duplicado":** com a barra
  transparente, botões que sempre estiveram ATRÁS dela ficaram à vista.
  - Hoje o raio é fixo em 34px e o buraco sai de cena pela **posição** (−30%,
    fora do elemento). Gradiente sempre válido, e a transição continua animando.
  - **Regra:** nunca leve um `radial-gradient` de máscara a raio 0 pra
    "desligá-lo". Tire-o de cena pela posição.
- ⚠️ **Nada pode nascer em `bottom-6` numa tela com a barra.** A barra tem
  **62px + safe-area**; elementos a 24px do fundo ficam ATRÁS dela e viram
  **inalcançáveis** (foi o caso de 4: toasts de transações/admin/equipe e o FAB
  de hábitos). Use
  `bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] md:bottom-6`.
- ⚠️ **Não criar FAB de página no canto inferior direito.** Ali mora o "+"
  global. O de hábitos era verde, com ícone `Plus`, no mesmo lugar —
  indistinguível, e o relato foi *"o botão + aparece duplicado"*. Ação de página
  vai em botão com **rótulo** no topo (`primary-action`).
- ⚠️ **O "+" FICA FORA DA BARRA, e isso foi MEDIDO.** Ele era a fatia do meio;
  com 5 fatias em 375px cada uma tem 75px, e entalhe (68px) + botão (52px) não
  convivem lado a lado — sobrava um fiapo de 15px e lia como defeito. Hoje são
  **4 destinos** (94px cada) e o "+" flutua acima, à direita.
- ⚠️ **A bolha é `pointer-events-none`.** Ela passa da borda superior, então sem
  isso roubaria o toque — inclusive o do CONTEÚDO atrás da metade de cima dela.
- ⚠️ **A BARRA AGE NO `pointerup`, NÃO NO `click`** — e esta é a causa raiz do
  *"toco na aba e não abre; na segunda ou terceira vai"*, que sobreviveu a três
  rodadas de correção. **No iOS, um toque dado enquanto a página ainda rola por
  INÉRCIA é consumido pra parar a rolagem, e o `click` sintetizado nunca
  acontece** — `pointerdown`/`pointerup` acontecem. Como `<Link>` depende de
  `click`, o primeiro toque depois de rolar não fazia nada. Era isso que dava a
  intermitência (dependia de ter rolado antes de tocar) e os 3 toques no menu.
  - No **`pointerup`** e não no `down`: preserva o "arrastar pra fora cancela".
  - O `<Link>` **continua link** (teclado, leitor de tela, nova aba). `jaNavegou`
    evita navegação em dobro e é zerado no `pointerdown`, pra o teclado — que
    não tem ponteiro — nunca cair no caminho de cancelamento.
  - **Bolha otimista:** a fatia tocada assume antes de a rota chegar; senão o
    toque parece ignorado mesmo quando funcionou.
  - **Descartados com verificação:** `InstallPwa` usa Context sem DOM (não quebra
    `position:fixed`), `touch-action: manipulation` já está no `html`, e o
    portão de carregamento já estava em z-30.
- **Cores por tema:** claro = barra **branca** com ícone escuro; black = barra
  **preta** com ícone claro. ⚠️ O par (fundo, texto) troca **inteiro** — barra
  branca com ícone branco é conteúdo invisível.
- ⚠️ **Consequência assumida:** no tema claro a barra branca sobre a página
  off-white deixa o **entalhe quase invisível** (3% de diferença). Ali quem
  carrega a animação é a bolha, não o recorte.
- ⚠️ **A FAIXA DO HOME-INDICATOR É PINTADA PELO FUNDO DE `html`/`body`.**
  Não é o `theme-color` nem o gradiente do `DashboardLayout` — **tentei os dois
  e a cor não mudou**. Quem entregou foi a medição: a faixa é exatamente
  `hsl(var(--bg))`, que o `globals.css` aplica em `html` e `body`
  (claro `220 20% 97%` = **#F5F6F8**; black `240 10% 4%` = **#0A0A0B**). É por
  isso que no tema black ela parecia *"preta, mas não tão preta quanto a barra"*
  — ela **é** #0A0A0B contra o #000 da barra.
  - Hoje o **`DashboardLayout` pinta `html`+`body`** com a cor da barra, por
    **estilo inline** (vence a regra do globals sem `!important`).
  - ⚠️ **Escopado ao painel**, e por isso mora no componente e não no CSS
    global: `--bg` é o fundo de **toda** a aplicação, landing e login inclusive.
    O cleanup devolve o valor ao sair.
  - **Método:** quando duas hipóteses de "quem pinta" falharem, **comparar o
    valor de cor observado com os tokens** resolve em um passo — foi o que
    faltou nas duas primeiras tentativas.
- **A cor da barra vive em `lib/nav-cores.ts` (fonte única)** e é lida pela
  barra, pelo `DashboardLayout` e pelo `themeColor`.
- ⚠️ **`themeColor` NÃO usa `media`.** `prefers-color-scheme` segue o tema do
  **sistema**, e aqui o tema é **escolha do usuário** (`sora-theme`) — no claro
  com o celular no escuro dava faixa preta sob barra branca.
  `components/layout/ThemeColorSync.tsx` reescreve a meta pelo tema REAL e
  **remove o atributo `media`** das existentes. Ele mora em `providers.tsx`
  (dentro do ThemeProvider, fora do DashboardLayout — a meta é do documento) e
  devolve `null`: wrapper com estilo em volta do app inteiro quebra
  `position: fixed` sem avisar.
- **A faixa NÃO tem como sumir:** o iOS a reserva pro home indicator e o app já
  usa `viewport-fit: cover`. O possível é pintá-la igual à barra — aí ela deixa
  de existir aos olhos.
- **Superfície NEUTRA**, não o verde da sidebar: com fundo colorido a cor da
  marca não marcaria mais nada. Dois tons (light/black) porque no tema black
  `--bg` e `--bg-card` são iguais e a barra sumiria dentro da página.
- **Método:** o desenho foi conferido numa bancada HTML isolada com Playwright a
  375px antes de ir pro componente. Foi ela que mostrou a colisão do "+".

## Sidebar: o `conteudo` era montado DUAS vezes (set/2026)

Relato: *"custa abrir a sidebar"*. `{conteudo}` aparecia no `<aside>` **e** no
drawer. No mobile o `<aside>` é `hidden md:flex` — `display:none`, mas o React
**monta e renderiza a árvore inteira mesmo assim**. O celular pagava a sidebar
completa (~40 itens) o tempo todo, invisível, e ao tocar no menu montava uma
**segunda cópia** de uma vez.

- Hoje renderiza **só a forma que vale pro tamanho de tela**, e no mobile o
  drawer fica **sempre montado, deslocado pra fora**: abrir virou um `translate`
  (composto na GPU) em vez de uma montagem.
- ⚠️ `ehDesktop` começa **`null`** de propósito: no servidor não existe viewport,
  e chutar um valor daria hydration mismatch. Os dois lados desenham o `<aside>`
  e o efeito decide depois, com a medida real.
- ⚠️ Fechado, o drawer **continua no DOM** — então leva `aria-hidden` **e**
  `inert`. Sem isso eu recriaria o bug do portão de carregamento: um painel
  invisível engolindo toque.

## Ocultar valores (o olho do banco) — estado ÚNICO do painel (set/2026)

`lib/valores-ocultos.tsx` (provider + `useValores` + `useFmt`) e
`components/ui/BotaoOlhoValores.tsx`. O olho já existia em **6 telas**, cada
uma com o SEU `useState(false)`: esconder em /transacoes e ir pra /contas
devolvia tudo à vista, e um F5 zerava. Faltava em **dashboard e relatórios**,
que são justamente as duas com mais número na tela.

- ⚠️ **A persistência é COOKIE, não localStorage — é o que evita o FLASH.**
  As telas do painel são SSR: o HTML já chega com os números. Com localStorage
  o servidor não saberia da preferência e os valores apareceriam por um
  instante justamente pra quem pediu pra escondê-los. O cookie é lido em
  `app/(app)/layout.tsx` (Server Component) e desce como estado inicial.
  Fica NESSE layout, não no raiz: ler cookie torna o segmento dinâmico, e as
  rotas do painel já são — a landing não precisa entrar nisso.
- ⚠️ **`useFmt(fmtCru)` é o que cobre TOOLTIP E EIXO de gráfico.** Recharts
  recebe uma FUNÇÃO formatadora e devolve string; não dá pra trocar por JSX.
  Envolvendo o formatador, todo `fmt(v)` que já existia passa a mascarar sem
  a chamada mudar. **No EIXO a máscara é VAZIA**, não pontos: cinco "••••"
  empilhados viram ruído e o gráfico segue legível pela forma.
- ⚠️ **Renomear o `fmt` do módulo pra `fmtCru` transforma "esqueci um
  componente" em ERRO DE TIPO.** Foi assim que os 5 filhos do dashboard e os
  9 dos relatórios foram encontrados, em vez de no olho.
- ⚠️ **O hook vem ANTES do early return** nos tooltips (`if (!active) return
  null`) — Regras dos Hooks. Eles são passados como `content={<Tooltip/>}`,
  ou seja, são componentes de verdade.
- ⚠️ **A máscara tem largura FIXA.** Pontos proporcionais aos dígitos
  entregariam a ordem de grandeza — o que a pessoa quer esconder.
- **Campo de formulário mascara, mas revela no FOCO** (Planejamento anual dos
  Relatórios): fora do foco o input mostra a máscara; ao tocar, o valor real
  entra pra edição (`focado ? txt : fmt(valor)`). Placeholder mascara — não é
  o texto digitado.
- ⚠️ **O ÍCONE MOSTRA O ESTADO, NÃO A AÇÃO.** Olho CORTADO = escondido; olho
  ABERTO = à vista. Nasceu invertido (foi aplicada a leitura de campo de
  SENHA, "o ícone mostra o que o clique faz") e o dono corrigiu na hora. O
  que o clique faz vive no `title`; o `aria-label` é FIXO, porque quem
  carrega o estado é o `aria-pressed` — rótulo que troca junto diz a mesma
  coisa duas vezes e se contradiz no leitor de tela.
- O botão tem `aria-pressed` (é interruptor, não ação) e 44px de alvo no
  mobile. Três das seis telas antigas não tinham `aria-label` nenhum.

## Responsividade mobile — regras aplicadas

- **Sidebar:** botão fechar com `safe-area-inset-top` + toque 44pt
- **Transações:** botões hero mobile-first (CTA full-width); movimentações com scroll horizontal (`overflow-x-auto`, `min-w:700px`, mesmo grid desktop/mobile); filtros em `grid-cols-3`
- **Categorias:** scroll horizontal nas linhas, barras de consumo visíveis no mobile, botões touch 44pt
- **Hábitos Grow:** tabela semana com `overflow-x-auto` + `min-w-[600px]`
- **Negócios:** botões header em scroll horizontal com `whitespace-nowrap`
- **Saúde/Estudos layouts:** `sticky top-0` (não mais `calc(env(safe-area-inset-top))`)
- **Regra geral:** nunca usar `opacity-0 group-hover:opacity-100` pra elementos de ação no mobile — usar `lg:opacity-0 lg:group-hover:opacity-100`. Em 19/12/2026 as últimas telas fora da regra foram corrigidas (subcategorias, hábitos, refeições, treinos, consultas, metas, "Tornar padrão" das contas): no celular o lápis e a lixeira estavam lá, mas invisíveis. Tablet deitado (≥1024px, sem mouse) é coberto por um `@media (hover: none)` no fim do `globals.css`
- **⚠️ Mini-card de stat com valor que pode truncar = SEMPRE expansível.** Qualquer card/chip compacto que mostra um número ou frase que no mobile é cortado com `truncate` (ex.: os 3 chips do hero do dashboard "Gasto em Jul / VS mês anterior / Maior gasto") **precisa** virar um `<button>` que, ao toque, abre um **painel de detalhe full-width abaixo** com o valor/frase COMPLETO — nunca deixar o usuário sem ver o valor inteiro. Padrão (feito no `app/dashboard/DashboardClient.tsx`, hero): estado `statExpandido: 'a'|'b'|null` (um aberto por vez); cada chip é botão com `aria-expanded`, borda/ring de brand quando ativo e um `ChevronRight` que gira `rotate-90`; a expansão usa `grid-template-rows: 0fr→1fr` + `opacity` com `transition-all duration-300` (anima altura sem `max-height` mágico) e o conteúdo completo vem em `text-2xl tabular` + sublinha explicativa. Toque ≥44pt, `active:scale-[0.98]`. Mesma família do `ResumoCards` (Saldo/Gastos/Cartões que expandem por conta). **Regra:** ao criar um card de stat novo desse tipo, já nasce com a expansão — não repetir o bug do valor cortado.
- **⚠️ Card num GRID de 2+ colunas: o painel expandido tem que abrir logo APÓS A LINHA do card tocado, não no fim de tudo** — senão no mobile o painel aparece embaixo dos outros cards e o usuário nem percebe que expandiu. Solução (feita no `ResumoCards`): o painel é um item do PRÓPRIO grid com `col-span-full` e a posição controlada por **`order`** — no mobile `order-3` (depois da 1ª linha) pro card da linha de cima e `order-6` pros da linha de baixo; no desktop (fileira única) `lg:order-last` mantém sempre abaixo. Os cards recebem `order-1/2/4/5` (gap no 3 pro painel encaixar). Renderiza condicional (`{aberto && ...}`) pra não deixar gap do grid quando fechado.
- **⚠️ `animate-fade-in` DEIXA UM `transform` PERMANENTE — e isso cria stacking context.** O keyframe `fade-in` usa `transform: translateY(...)` e o atalho é declarado com `animation-fill-mode: both`, então o `transform: translateY(0)` do estado final **fica aplicado pra sempre**. Transform não-none cria *stacking context*: qualquer filho `absolute` com z-index fica **preso dentro daquele elemento** e não alcança os irmãos de fora. Bug real (set/2026, relato de iPad): na aba Categorias, os itens "Definir limite", "Nova subcategoria" e "Excluir" do menu ⋮ **não recebiam toque nenhum** — a linha tinha `animate-fade-in`, o menu `absolute z-30` ficava preso nela, e as linhas SEGUINTES (que pintam depois no DOM) cobriam o menu e engoliam o toque. Só "Editar categoria" (o 1º item, ainda sobre a área da própria linha) funcionava — exatamente os 3 que o cliente listou. **Provado numa bancada com Playwright**: `elementFromPoint` no centro de cada item devolvia a linha de baixo; removendo só a animação, os 4 voltavam. ⚠️ **z-index NÃO resolve** — dentro de um stacking context ele não alcança quem está fora. As duas saídas: **portal pro body** (menu ⋮, ancorado na posição medida do botão — resolve junto o `overflow-hidden` do card da lista, que cortava o menu da ÚLTIMA linha) ou **elevar o elemento que TEM o transform** (`relative z-30` na linha enquanto o seletor de cor está aberto). Ao criar dropdown/popover dentro de linha animada, já nasça por portal.
- **⚠️ Modal/overlay `fixed` SEMPRE via `createPortal(jsx, document.body)`** — NUNCA renderizar um modal solto dentro da árvore de um card. Os cards do painel usam **`backdrop-blur`** (design system) e um ancestral com `backdrop-filter`/`transform`/`filter`/`will-change` vira o *containing block* do `position: fixed`: o modal fica **preso/recortado dentro do card e aparece ATRÁS** do conteúdo abaixo (bug real: `PagarFaturaModal` ia pra trás do card "Faturas"). z-index NÃO resolve. Guardar `mounted` (`useEffect`→`setMounted(true)` + `if(!mounted) return null`) porque SSR não tem `document`. Memória `feedback-modal-portal-backdrop-blur`.

---

## Animação de abertura no mobile (`app/layout.tsx`) — ago/2026

Vídeo de abertura que roda ao abrir o painel no celular
(`public/abertura/sora-intro.mp4` + `.webm`). Custou 5 tentativas; as duas
causas reais não eram nenhuma das óbvias (arquivo, CSS, service worker,
codec — **todas medidas e todas certas**).

- ⚠️ **O REACT APAGA NÓ CRIADO POR SCRIPT DENTRO DE ELEMENTO QUE ELE RENDERIZA.**
  O `<video>` era criado por JS dentro da `<div id="sora-abertura">`, que vem do
  JSX. Na hidratação o React compara os filhos daquele elemento com o que ele
  desenhou (nenhum) e **remove o extra** — o vídeo sumia antes de tocar. Era o
  "aparece um frame e pula". Fix: o `<video>` vai no HTML do servidor via
  **`dangerouslySetInnerHTML`**, que o React não inspeciona.
- ⚠️ **A decisão roda em `<script>` no `<head>`, nunca em `useEffect`.** Efeito
  roda depois da hidratação, que roda depois do primeiro paint — o painel
  aparecia ANTES da animação. O script põe `data-abertura="on"` no `<html>` e o
  CSS (em `globals.css`) revela o overlay já no primeiro paint.
- ⚠️ **A marca de sessão grava no FIM, não na decisão.** Gravando antes, uma
  tentativa QUE FALHOU queimava a sessão e a animação não voltava nem depois de
  consertada — e no PWA do iOS o `sessionStorage` sobrevive ao app minimizado.
  Ao mexer aqui, **bumpar a chave** (`sora-abertura-v3`) pra destravar quem ficou
  preso.
- **MP4 primeiro**, webm depois: H.264 toca em todo lugar. E **nunca** barrar por
  `canPlayType('video/webm; codecs="vp9"')` — no iOS isso devolve string vazia,
  e essa "proteção" era o que impedia a animação de aparecer no iPhone.
- `muted`/`playsinline` **escritos no atributo**, antes de qualquer fonte ser
  escolhida — são eles que autorizam o play sem gesto no iOS.
- `preload="none"` e sem `autoplay` no HTML; o script liga os dois só quando a
  abertura vai acontecer, senão o desktop baixa o vídeo à toa.
- **`?abertura=1`** força a abertura (ignora sessão, largura e reduced-motion) —
  é como se testa sem depender do estado do aparelho.
- ⚠️ **Modo de Baixo Consumo do iOS bloqueia autoplay inline**, mesmo mudo.
  Nenhum código contorna; é a primeira coisa a checar num "não toca no iPhone".
- ⚠️ **O OVERLAY ENGOLIA O TOQUE DEPOIS DE FICAR INVISÍVEL** (set/2026). Relato:
  *"abri a Sora no celular e tive que clicar 3× no ícone da sidebar"* — e não
  tinha nada a ver com a sidebar. `fim()` põe `opacity: 0`, mas o
  `data-abertura` só cai **420ms depois** (o fade), e nesse intervalo o overlay
  continua `fixed; inset: 0` no maior z-index do app **sem `pointer-events:
  none`**. Invisível e cobrindo tudo. Hoje o `fim()` solta o ponteiro **antes**
  de começar a sumir, e **tocar na abertura encerra a abertura**
  (`pointerdown`, `once`) — quem tocou quer entrar no app, então vale mais
  encerrar do que descartar o toque. Quem não toca vê a animação inteira.
  **Regra:** overlay que some por opacidade solta `pointer-events` no MESMO
  instante em que deixa de ser útil, nunca no fim da transição.

---

## Landing: apps, ChatGPT/Claude e contas do mês (07/12/2026)

- `SelosLojas.tsx`: selos oficiais da Play e da App Store (seção `#celular` e rodapé). ⚠️ Só em página pública.
- `AssistentesShowcase.tsx`: `/`, `/es`, `/financas` (Premium e Platinum), `/oferta` e `/kit` (prop `nota`: vitalício da Completa). ⚠️ Não imitar a tela do ChatGPT nem do Claude.
- `ContasDemo.tsx`: a aba Contas, dentro de `PrevistosShowcase`.
- Listas dos planos: `lib/planos-display.ts` **e** `messages/{pt,es}.json` (`pricing.planos`) são cópias: mudar nas duas. Google Agenda e widgets no Básico, ChatGPT/Claude no Premium. O card vitalício copia a lista do Premium e avisa "widgets não inclusos".

## Landing enxuta /sora (09/12/2026, pedido do dono)

- `app/sora/page.tsx`: a mesma oferta da `/` em ~19 telas no celular (a `/` tem
  52; os planos chegam na tela ~13 em vez de ~45). Fora da busca (`noindex`)
  enquanto a `/` for a oficial. Peças novas em `components/landing/sora/`
  (`PassosSora`, `BlocoAbas`, `ExtrasSora`, `FaixaNegocios`).
- As seções da `/` são REUSADAS com props opcionais (sem elas, a `/` não muda):
  `Hero textos`, `SocialProof titulo/sub/metricas/compacto`, `Pricing resumo`,
  `CtaFinal claro`, `InvestimentosShowcase claro`, `NegociosShowcase claro`,
  `ProdutividadeShowcase onLight`.
- ⚠️ `BlocoAbas` recebe o ícone pelo NOME (a página é do servidor; componente
  não atravessa pro navegador).
- ⚠️ Os números da prova social da `/` (12k usuários, +2M lançamentos, 4.9)
  NÃO batem com o banco (09/12: 492 contas, 103 grupos ativos em 30 dias, 84
  mil lançamentos). A `/sora` usa só "mais de 80 mil lançamentos". Não existe
  página pública do Negócios (`/negocios` é o painel).

## Cópia da landing em /copia (09/12/2026) e mudanças aos poucos na /

- `app/copia/page.tsx` + `components/landing/LandingPageCopia.tsx`: a composição
  da `/` como estava em 09/12, antes de o dono começar a mexer aos poucos
  (noindex). ⚠️ Congela só a ORDEM e QUAIS seções entram; o conteúdo de cada
  seção é compartilhado. A cópia de verdade é o git.
- ⚠️ A `/` tem composição PRÓPRIA: `components/landing/LandingPrincipal.tsx`.
  `LandingPage.tsx` agora serve só a `/es`. Mexer na `/` = mexer na Principal.
- Mudanças na `/` desde então (a `/es` e a `/copia` seguem como eram):
  - sem a seção dos agentes;
  - Previstos: `PrevistosAnimado.tsx` no lugar do `PrevistosShowcase` (sem
    vídeo). Espelha a aba real ("Fecha o mês em" = hoje + a entrar − a sair),
    grupos fixos/variáveis e a Luz confirmada depois de 2,6 s. Os totais são
    somados no código a partir das linhas: mudou um valor, o resto acompanha;
  - Em conjunto: `<Showcase semCompartilhada />` + `CompartilhadaResumo.tsx`
    (3 passos + casa da Ana e do João, barras por pessoa);
  - Personalização e "A Sora também é um app" depois dos Planos;
  - widgets: `<WidgetsShowcase todosDisponiveis />` tira o "Em breve" e mostra
    Meta, Mês em resumo e Tela bloqueada como os outros. ⚠️ Decisão do dono
    (09/12), avisado de que esses três ainda NÃO existem no app (fase 4).
    Quando forem construídos, a prop pode ficar; antes disso, é risco de
    reclamação/reembolso;
  - "E ainda tem mais." (`BlocoAbas id="mais"`, o mesmo da /sora) junta
    Wrapped, Agentes e Sora Labs em abas, logo depois dos Planos. O CTA
    "queroWrapped" saiu junto. Os agentes voltaram à / só dentro dessa aba;
  - ChatGPT/Claude: `<AssistentesShowcase paragrafoKey="paragrafoEspecializada" />`
    (frase nova em `assistentes.paragrafoEspecializada`, pt e es);
  - Solução: `<Solucao pilaresKey="pilaresPrincipal" />` (listas novas do
    Finance e do Grow em `solucao.pilaresPrincipal`, pt e es);
  - Clareza total: `<Showcase limitesAnimado />` troca o vídeo das categorias
    por `LimitesAnimado.tsx` (barras com o iFood + o logo; a notificação do
    WhatsApp desce numa tela bloqueada, fiel ao `services/limites.js`: avisa em
    80% com o mesmo texto). O dono pediu notificação, NÃO conversa;
  - Em conjunto: o texto e o quadro antigos ficam (o dono preferiu; não
    redesenhar). Só entrou a foto `gestao-compartilhada/casal-sofa.webp`
    (recorte da imagem antiga, sem o celular) logo abaixo do texto (ao lado no
    computador), com um card pequeno no canto da poltrona, longe do rosto dela
    e da tela do notebook;
  - Negócios: a faixa fechada da /sora (`sora/FaixaNegocios`);
  - botões pros planos depois de Hábitos (`cta.habitos`) e do Drive (`cta.drive`);
  - **Consultor e Vale a pena (22/12/2026)**, logo depois do CTA de
    Investimentos, com CTA próprio ("Quero decidir com a Sora", texto literal):
    `ConsultorShowcase.tsx` (conversa que roda uma vez ao aparecer: pergunta,
    resposta com barras, proposta de meta → "Meta criada" + Desfazer; botão
    "Ver de novo") e `ValeAPenaDemo.tsx` (3 compras de exemplo com os 3
    vereditos da aba, `TITULO` de `lib/vale-a-pena.ts`; revezam sozinhas a cada
    5,2 s até a pessoa tocar, param com o mouse em cima). Números fictícios,
    avisados embaixo de cada quadro; parcela da viagem = Price a 3% ao mês, a
    mesma suposição da aba. Movimento reduzido: tudo no estado final. ⚠️ Só PT:
    a `/es` não tem essas seções (sem tradução).

## Rodapé do site e páginas institucionais (10/12/2026)

- `landing/Footer.tsx`: no celular as colunas ficam em pares (Produto | Empresa,
  Suporte | Legal). WhatsApp e Contato abrem um cartão em cima do link. Canais
  em `lib/contato.ts`. X, LinkedIn e YouTube são só ícones (sem perfil ainda).
- `/es` e `/copia` usam o `FooterAntigo.tsx` (ficaram como eram).
- Páginas novas, públicas no `middleware.ts`, com o molde `site/PaginaSimples`:
  `/blog`, `/imprensa`, `/centraldeajuda`, `/status` (testa o backend e o
  Supabase a cada visita) e `/sobre` repaginada (⚠️ segue com Google Agenda,
  inglês e links; sem preço).
- ⚠️ Imprensa só tem novidade verdadeira da Sora. O dono pediu uma notícia
  fictícia em um veículo; não fizemos (o visitante tomaria como real).

## Nada "em breve" no painel (dez/2026)

Pedido do dono depois da 3ª recusa 5.6 da Apple. O painel só mostra o que funciona:

- **Labs:** só curso com conteúdo em `lib/labs-conteudo.ts`; as outras capas seguem em `lib/labs-cursos.ts`. Curso de categoria nova: somar o atalho em `NAV_LABS` (Sidebar).
- **Agentes:** a tela usa `AGENTES_NO_AR` (sem Osvaldo e sem o aviso "Conta que não existe"). A landing ainda usa `AGENTES`.
- **Ajuda:** saiu o card de vídeos.
- **Negócios → Integrações:** só Hotmart, Kiwify, Eduzz e Stripe.

## Ordem das contas na aba Contas (14/12/2026)

Sugestão de cliente. Antes a lista vinha sempre em ordem alfabética (é como o
backend devolve). Agora abre no **maior saldo**, com seletor (maior, menor, nome)
guardado por aparelho (`sora-contas-ordem`).

- Regra pura em `lib/ordem-contas.ts` (`eval:ordem-contas`): compara na moeda
  BASE; conta sem câmbio vai pro fim nas duas direções; empate por nome.
- Vale também pras arquivadas e pra seção "Contas da empresa".
- Os seletores de conta (transferir, nova transação) e os saldos do WhatsApp
  seguem em ordem alfabética.

## Dashboard editável (19/12/2026, sugestão de cliente)

Pedido: "Saldo em Contas - Receitas - Despesas (sem cartão) - Gasto no cartão".
Virou a ordem de fábrica no computador **e** um painel que cada um monta. Código em
`components/dashboard/painel/`; regra pura em `lib/painel-layout.ts` (`eval:painel`).

- **Backup de antes:** tag `backup-painel-2026-12-19` nos dois repositórios (e o
  branch `backup/painel-2026-12-19` no frontend, commit `38f69cb`).
- **Computador e celular têm layouts separados**, mas o HTML é um só: cada card leva
  `--op/--vp` (PC) e `--oc/--vc` (celular) e o `.painel-grade` escolhe em 1024 px.
- ⚠️ **O layout não passa pelo SWR**: o cache do SWR fica no localStorage e venceria
  o valor do servidor. Ordem: memória da visita → SSR → localStorage.
- ⚠️ **Durante a edição a ordem do DOM fica congelada** (só muda o `order` do CSS).
  Mover o elemento cancela o gesto de toque no meio. Ao concluir, o DOM acompanha,
  pra leitor de tela e Tab seguirem a ordem visual.
- Toque: segurar 190 ms começa o arraste; antes disso é rolagem. Dá pra mover com as
  setas do teclado. A barra de baixo some durante a edição (`body[data-painel-edicao]`).
- Card novo: entra em `lib/painel-layout.ts` (tamanhos permitidos), em `registro.tsx` e
  ganha uma `Miniatura`. Quem já tem layout salvo vê o card novo só na galeria.
- Salva em `users.dash_layout` (**migration 232**). Sem ela a rota responde
  `salvo:false` e o layout fica só no aparelho.
- ⚠️ `gastos_conta + gastos_cartao = gastos`, sempre, e o cartão conta pela **data da
  compra**, nunca pela fatura (`gastoPorCarteira.js` + porte em `lib/gasto-por-carteira.ts`).
- O "vs mês anterior" do dashboard ainda compara o mês em curso com o anterior INTEIRO;
  Relatórios compara o mesmo trecho. Decisão do dono pendente.
- **Card "Quadro dos sonhos" (`mapa`, 31/12/2026):** opcional (só pela galeria, grupo
  "Sua rotina", `precisa: 'grow'`), `forma: 'quadro'`. Mostra o quadro **em pé** como foi
  montado (`components/grow/metas/QuadroMapaVer.tsx`, só leitura, mesma `Peca` da aba via
  `pecaMapa.tsx`). É alto (`alturaMax` 540): numa linha com outro card, estica o vizinho
  (a linha sempre preenche as 12 colunas). "Editar" abre `/grow/metas?aba=mapa&formato=em_pe`;
  o `?formato=` vale só pra aquela visita e não troca o formato salvo no aparelho.
  ⚠️ Pc e celular têm layouts separados: adicionar no computador não põe no celular.
- ⚠️ **Link pra Saúde/Grow com pixel carregado** (`GuardaSaude.tsx`) vira carregamento
  completo; ele tirava a busca INTEIRA (perdia `?aba=`). Agora tira só `utm_*`, `src`,
  `sck`, `xcod`, `fbclid`, `gclid`.

## Aba Relatórios redesenhada (19/12/2026)

`components/relatorios/visao/` + regra pura em `lib/relatorio-mes.ts`
(`eval:relatorio-mes`). Comparação, previsão e gasto acumulado vêm de
`GET /api/transacoes/:phone/analise` (`services/analiseMes.js`, `eval:analise-mes`).

- **Mês em curso × mesmo trecho do mês anterior** (dia 1 até hoje). Comparar 19 dias
  com 30 dizia "56% a menos" pra quem gastava igual.
- **Previsão** = já lançado + contas em aberto + ritmo do dia a dia dos últimos 3 meses.
  Medida em out e nov/2026 (187 casos): erro mediano no dia 14 caiu de 41% pra 23%. Com
  filtro por membro não há previsão (as contas em aberto são do grupo).
- `Acumulado.tsx`: ⚠️ o SVG estica; traço é `non-scaling-stroke` e bolinha é HTML.
- ⚠️ `BaleiaHumor`: nunca desenhar duas e esconder uma. Os degradês têm id e o da
  escondida vence (a baleia saía sem cor). Usar `tamanho="w-.. sm:w-.."`.
- ⚠️ Descrição exibida passa por `semMarca()`: "[Recorrente] Aluguel" é marca interna.
- Topo: o MESMO card de Metas/Limites/Transações (etiqueta, título, frase, ações à direita).
  A versão sem card foi recusada pelo dono em 19/12. Abas e seletor de mês na mesma linha.
- **PDF**: `Papel.tsx` é um portal que só existe em `@media print`; o botão chama
  `window.print()` e some no app de iPhone (a WebView não imprime).
- O erro de console `reading '_id'` é do script da Utmify, aparece em toda página.

## Próximas faturas + "Já comprometido no mês que vem" (22/12/2026, Breno)

Dois pedidos do Breno depois da linha Saldo/Receitas/Despesas/Cartão.

- **Card "Próximas faturas"** (`prox_faturas`, `lib/proximas-faturas.ts`,
  `eval:proximas-faturas`): soma a MESMA fatura que o card Faturas mostra de cada
  cartão (`useFaturas`), na moeda do grupo; vencimento mais próximo e % do limite.
  ⚠️ **Fora do layout padrão de propósito**: entra pela galeria. O padrão do PC é
  uma linha de 4 cards; um 5º quebraria a linha de todo mundo.
  `ListaFaturas comTotal` mostra o total no detalhe (só com 2+ cartões).
- **Relatórios → "Já comprometido em <mês>"** (`GET /api/transacoes/:phone/comprometido`,
  backend `services/comprometidoMes.js`, `eval:comprometido`): faturas que VENCEM
  no mês seguinte + fixas + parcelas + agendados. Só no mês em curso, sem filtro
  de membro. ⚠️ **Não mexe em total nenhum** do Relatório: a compra no cartão
  continua no mês da compra; pôr a fatura também como gasto do mês seguinte
  contaria duas vezes. ⚠️ Conta fixa lançada num cartão NÃO entra como fixa (vai
  pela fatura) — 63 de 744 fixas ativas em 22/12. Fatura conferida contra a tela
  de cartões em 41 grupos: 0 divergências.
