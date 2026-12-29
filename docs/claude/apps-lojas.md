# App Android (Play), App Store (iPhone), widgets, ChatGPT/Claude (MCP)

## Sora no ChatGPT e no Claude — servidor MCP só leitura (nov/2026, ABERTA)

O cliente conecta o ChatGPT OU o Claude DELE à Sora; a conversa e a IA ficam
lá, no plano da pessoa (a Sora não paga pela IA — nos dois). Decisões do dono:
ChatGPT e Claude, fase 1 **só leitura**, Premium/Platinum. Migration **197**
(rodada em 18/11/2026).

- **Backend:** `routes/mcp.js` (`/mcp` stateless, `/.well-known/*`,
  `/oauth/token`, `/oauth/revoke`, `/api/ia-conectada/*`), `services/oauthIa.js`
  (PKCE S256, código de uso único, refresh com rotação, tokens em sha256),
  `services/ferramentasIa.js` (11 ferramentas), `config/iaConectada.js`.
- ⚠️ **NENHUMA REGRA DE DINHEIRO NOVA.** Cada ferramenta lê a MESMA rota do
  painel por loopback (`services/chamadaInterna.js`, HMAC com segredo que só
  existe na memória do processo, só GET, só 127.0.0.1) — inclusive os 403 de
  plano. O arquivo das ferramentas só escolhe campos e tira telefone de membro.
- ⚠️ **OAuth PRÓPRIO, não o do Supabase:** o JWT do Supabase valeria em toda
  rota do backend e direto no banco. O token da IA é opaco e só vale no
  `/mcp` — o eval e o teste em produção provam que ele é recusado no painel.
- **Cliente por URL (CIMD), sem cadastro aberto** (`CLIENTES` em
  `config/iaConectada.js`): ChatGPT = `https://chatgpt.com/oauth/…client.json`,
  retorno só em chatgpt.com; Claude = `https://claude.ai/oauth/mcp-oauth-client-metadata`,
  retorno só em claude.ai/claude.com. ⚠️ **Os domínios de retorno são POR
  CLIENTE** — o documento de um não consegue mandar o código pro domínio do
  outro (eval §3). O Claude não manda `resource` (vale o /mcp por padrão).
  O claude.ai responde ao Render com desafio do Cloudflare: a lista
  `CLIENTES_CONHECIDOS` é o que segura nesse caso.
- ⚠️ **Claude Code (linha de comando) fica de fora:** volta pra `localhost`.
- **Tela de consentimento:** `app/oauth/autorizar` (pública no middleware — a
  própria tela pede login; nas allowlists da abertura, onboarding e paywall;
  sem iframe; cita a empresa certa, OpenAI ou Anthropic). **Aba:**
  `app/(app)/conectar-ia` ("ChatGPT e Claude", Finanças → Analisar), gate
  `ia_conectada`, item com `teste: 'ia_conectada'` (some pra quem não está na lista).
- **ABERTA pra todo Premium/Platinum desde 19/11/2026** (quem não tem o plano
  vê a aba com cadeado). Voltar ao teste fechado: `IA_CONECTADA_ABERTA=0` no
  Render + `ABERTA = false` em `lib/ia-conectada.ts` (aí só a lista de e-mails
  entra; `eval:ia-conectada` compara os dois lados). Desligar tudo na hora:
  `IA_CONECTADA_ATIVA=0`.
- ⚠️ **Endereço: `https://mcp.forsora.com/mcp`** — CNAME `mcp` na Vercel DNS →
  `sora-backend-ohio.onrender.com` + custom domain no Render. Fica gravado na IA
  de cada cliente: trocar de servidor = apontar o CNAME pro novo, NUNCA mudar o
  endereço (derrubaria todas as conexões). O Claude exige domínio da empresa.
- **Diretórios (ForSora):** guia em `docs/DIRETORIOS-IA.md`; pacote do ChatGPT
  em `docs/diretorios/forsora-chatgpt.zip` (fonte em `docs/diretorios/chatgpt/`,
  validado contra o esquema oficial). Documentação pública exigida:
  `app/assistentes` (forsora.com/assistentes). Verificação de domínio da OpenAI:
  `/.well-known/openai-apps-challenge` lê `OPENAI_APPS_CHALLENGE` do Render.
  ⚠️ Regras já cumpridas, não desfazer: nada de plano/upgrade na conversa
  (diretriz do ChatGPT), "ForSora" em tudo que o modelo vê, anotações em toda
  ferramenta, sem telefone nem id interno na resposta.
- Evals: back `eval:ia-conectada` (inclui o `/mcp` por HTTP com o `auth`
  real); front `eval:ia-conectada`. Teste em produção com a conta comercial
  (gera link mágico, aprova, token, as 11 ferramentas, compara com o painel,
  rotação, desconectar; apaga as linhas ia_* e revoga a sessão no fim): 31/31.
- **Fase 2 (não feita):** escrita com confirmação (lançar, recategorizar)
  reusando `alterarTransacao`/`quitacao`.

## Play Store (TWA) — o que já está pronto (set/2026)

A Sora vai pra Play Store empacotada como **TWA**: o app Android abre a própria
`www.forsora.com` em tela cheia. **iOS continua na PWA** — a Apple não entra
nisso. Plano completo aprovado; a Fase 1 está feita.

- **Ícones:** `sora-icon-192.png` (any) e `sora-icon-192-maskable.png`. O manifest
  declarava 192 pra um arquivo de 512 — tamanho errado vira aviso no Lighthouse e
  o Bubblewrap pode recusar. ⚠️ A **zona segura** do maskable foi MEDIDA: a marca
  ocupa x 93–416 / y 104–419 em 512, e o corte do Android é 51–461. Cabe.
- ⚠️ **O SW voltou a interceptar navegação — e isso já quebrou o PWA uma vez.**
  Requisição de navegação tem `redirect: 'manual'`, e devolver por `respondWith`
  uma resposta que veio de **redirect** é erro de protocolo ("This page couldn't
  load"). A Sora redireciona muito (apex→www, `/`→`/dashboard`, locale, auth).
  A correção é **reconstruir a resposta** sem a marca de redirect. Ao mexer no
  `sw.js`, não remova isso.
  - O `catch` só pega **falha de rede real**: 500/404 é resposta, e servir a
    página de offline ali mentiria sobre o que aconteceu.
  - `offline.html` é **autossuficiente** (CSS inline, SVG à mão, zero
    requisição) — qualquer recurso externo falharia pelo mesmo motivo que a
    trouxe à tela.
- **assetlinks é ROTA** (`app/api/assetlinks`), servida em
  `/.well-known/assetlinks.json` por rewrite. Lê `ANDROID_PACKAGE_NAME` e
  `ANDROID_SHA256_FINGERPRINT` da Vercel, então a impressão digital entra sem
  tocar em código. **404 enquanto não configurado**, nunca placeholder: um
  assetlinks errado falha igual a um ausente, mas *parece* pronto.
  - ⚠️ A impressão é a do **Play App Signing**, não a da keystore de upload.
    Trocar as duas é o erro clássico, e o sintoma é a barra de endereço
    continuar aparecendo, sem mensagem nenhuma.
  - ⚠️ O host é **www**: o app redireciona apex→www, e se divergirem a
    verificação falha em silêncio.
### Estado em out/2026 — app PÚBLICO na Play Store (próximo foco do dono)

> 🎯 **A próxima conversa vai focar na Play Store.** Comece por aqui e por
> `docs/ANDROID-TWA.md`; as lacunas de conformidade estão no fim desta seção.

**Procedimento completo, gotchas e decisões: `docs/ANDROID-TWA.md`.** O
essencial pra não errar:

- ✅ **Saiu do teste fechado em 10/10/2026** (`ca4c60a`). Pacote
  **`com.forsora.app`**; o link é a página pública
  `play.google.com/store/apps/details?id=com.forsora.app`, trocável sem código por
  `NEXT_PUBLIC_PLAY_URL` (`lib/play-store.ts`).
- **`components/app/BarraPlayStore.tsx`** (topo do painel, mobile): "A Sora está
  na Play Store" com botão que baixa direto. Só **Android fora do app**. O X
  dispensa PRA SEMPRE (localStorage `sora-barraplay-dispensada-v1`).
- **`InstallPwa`** por plataforma: Android → Play Store (app nativo); iOS →
  "Adicionar à Tela de Início" (PWA); desktop → instalar como app.
- ⚠️ **Detecção "estou DENTRO do app" = `useEhAppNativo`** (`lib/useOrigem.ts`):
  origem android **E** janela standalone. O `ehAndroid` persistido sozinho
  vaza pro Chrome (o TWA compartilha a storage da origem) e escondeu os planos
  de uma cliente no navegador. Toda trava de política do Play (não vender, não
  mostrar preço, não linkar pagamento) usa este hook.

- ⚠️ **MUDANÇA NO APP NÃO EXIGE PACOTE NOVO.** A TWA é uma casca que abre
  `www.forsora.com`; todo push no `master` já chega no app Android na próxima
  abertura. Medido: **96 commits** entre o build de 14/09 e 08/10, **nenhum**
  tocando em `manifest.json`, ícones ou `sw.js` — nenhum precisava de upload.
  Build novo só pra ícone/splash/permissão/`startUrl`/`versionCode`.
- **O build mora em `C:\Users\jenif\sora-android`** (fora do repo: o Android
  Gradle Plugin quebra com acento no caminho, e o repo está em "Área de
  Trabalho"). ⚠️ **Existe UM só `twa-manifest.json` que vale, o de lá.** O
  `.gitignore` ignora `/twa-manifest.json` porque `bubblewrap init` já largou
  uma cópia aqui por engano; ela nunca esteve no git, chegou a divergir (repo
  em `versionCode 1`, build em `3`) e foi apagada. Se reaparecer, apague.
- ⚠️ **`appVersionCode` nunca repete**, nem após exclusão ou reprovação. O build
  local estava no **10** em 19/10/2026 (este arquivo dizia 3 — estava velho); o
  **12** (1.1.0, cobrança da Play) foi pro Teste interno em 20/10/2026. O **13** (1.1.1) tem o splash TRANSPARENTE (sem o quadrado do ícone antes da animação; `bubblewrap update` recria o splash — rodar `node splash-transparente.cjs` depois). O **14** (1.2.0, widget "Lançar rápido") foi pro Teste interno em 25/11/2026. O **15** (1.3.0, widgets com números) foi preparado em 25/11/2026 (`bubblewrap update --appVersionName=1.3.0` + splash + `android-widgets/aplicar.cjs`; cópia em `backup-antes-v15/`) — falta o `bubblewrap build`, que pede as senhas. **Próximo: 16.**
  ⚠️ O `bubblewrap update` incrementa o número sozinho — não pré-incrementar no manifesto.
- ✅ **assetlinks no ar e correto** (conferido 08/10): responde 200 com as DUAS
  impressões — `CE:38:9C…` (upload, CN=Sora) e `32:DA:85…` (Play App Signing).
  ⚠️ Publicar numa faixa **aberta TRAVA a chave de assinatura pra sempre**.
- ⚠️ **`backgroundColor: #44AC74` é o 1º QUADRO DO VÍDEO de abertura**, não o
  fundo do tema. Já quase foi "corrigido" pro `#09090B` por parecer
  divergência do `manifest.json` — trocar faria a abertura piscar preto→verde.
  Mudou o vídeo? Remedir e trocar nos três: `twa-manifest.json`, o
  `#sora-abertura` do `globals.css` e o `poster` do `app/layout.tsx`.
- **ASSINATURA PELA GOOGLE PLAY (19/10/2026) — `docs/PLAY-BILLING.md`.** O app
  passou a vender Básico/Premium/Platinum (mensal e anual, MESMO preço do site)
  pela cobrança do Google — `playBilling: true` no build 11. Até o 10 o app não
  vendia nada e a aba bloqueada levava a uma /planos VAZIA (beco sem saída).
  - **6 produtos, um por plano+ciclo** (`sora_<plano>_<ciclo>`): a ponte da TWA
    (androidbrowserhelper billing 1.2.0, lida no .aar) compra SEMPRE a 1ª oferta
    do produto — mensal e anual no mesmo produto deixaria o anual incomprável.
  - **O estado vem sempre da API do Google** (`lib/play-sync.ts`); o app e o
    aviso automático (RTDN, `/api/play/rtdn`) só entregam o `purchaseToken`.
  - ⚠️ **Recusar = não confirmar = o Google reembolsa em 3 dias.** Vitalício e
    assinante do Stripe não ganham plano pela Play.
  - ⚠️ **Só rebaixa quem ganhou pela Play** (`users.plano_fonte = 'play'`,
    migration **187**); fim da assinatura → `gratis`, nunca `inativo`.
    Validade = vencimento + 1 dia (o `exigirPlano` expira sozinho).
  - **Site × Play:** assinante Play não vê o Stripe (`ofertasDoPlano`
    `assinaturaPlay`) e o checkout responde 409; excluir conta cancela na Play.
  - **Restauração:** `SincronizarPlay` reenvia as compras do aparelho 1×/sessão
    (rede de segurança se a confirmação falhar logo após pagar).
  - Regras em `lib/play-billing.ts` (`eval:play-billing`, 8/8 mutações mortas).
  - **Paywall da aba bloqueada** (`components/planos/paywall/`): quem está em
    `gratis`/`inativo` e toca numa aba trancada vê `PaywallPlanos` (3 celulares
    desenhados em código + escolha de plano/ciclo + compra ali mesmo) em vez do
    cartão que levava à /planos. Pagante pelo Stripe/vitalício/Kit seguem no cartão antigo
    (comprar dali criaria uma 2ª assinatura). ⚠️ Desde 29/12/2026 quem assina Básico/Premium
    pela loja DESTE app (`plano_fonte` = `apple` no iPhone que vende, `play` no app Android)
    também vê o paywall (`useVePaywallCompleto`), já só com os planos acima do atual e
    "Agora não": a loja troca o plano (mesmo grupo na Apple, `replacementMode` na Play).
    Teste com navegador: o User-Agent do iPhone tem de ir no CONTEXTO novo
    (`newContext({ userAgent })`); `setExtraHTTPHeaders` só valeu na 1ª abertura.
    ⚠️ Quem assina pela loja vê TODOS os planos (não só os que destravam a aba), com o
    atual marcado (✓ no nome + "Seu plano atual" no ciclo); só a MESMA combinação
    plano+ciclo fica travada ("Este já é o seu plano"). Tocar no plano atual já abre no
    outro ciclo. Troca adiada na Apple (descer/só ciclo) avisa "Troca agendada…".
    Quem não assina segue vendo só os planos que destravam a aba.
  - **Negócios trancado → `/conhecer-negocios`** (29/12/2026): cartão dos planos no
    painel PRINCIPAL (feature `negocios`), em vez do /negocios, que é painel irmão e
    prendia a pessoa no menu dele. Menu, seletor de painel e link direto (o layout
    do /negocios faz `replace` quando o perfil carrega sem `temNegocios`) levam pra lá;
    fechar = `router.back` = tela anterior. A `PaywallNegocios` antiga só pisca agora. No app compra pela Play, no site
    pelo Stripe. ⚠️ Só aparecem os planos que **destravam a aba tocada**
    (`planoMinimo`). ⚠️ A lista "O que destrava" é promessa de venda conferida
    contra `lib/plans.ts` — mexeu num plano, confira lá. O fluxo de compra da
    Play é fonte única em `components/planos/usePlayCompra.ts` (a /planos usa o
    mesmo). Celulares em `cqw`/`em`: escalam sem breakpoint.
  - **Fora (fase seguinte):** Kit/vitalício comprando pela Play, conexão avulsa
    de OF no app, assinantes Play no MRR do /admin.
- ⚠️ **A keystore está no OneDrive** (`...\Sora\android.keystore`, alias
  `android`). Perdê-la = **nunca mais atualizar o app**. Manter cópia fora.
- **Ficha e formulários da loja (o dono faz no Play Console):** os screenshots
  de `public/screenshots` são DESKTOP (vale fazer de celular); Segurança dos
  Dados (⚠️ **declarar SAÚDE**: o Grow tem consultas, medicamentos e macros);
  Recursos Financeiros (só "gestão de finanças pessoais" — "investimento" faz o
  Google pedir registro na CVM). Como o app já foi aprovado, **confirmar com o
  dono** o que foi declarado antes de mexer.
- ✅ **Exclusão de conta pública — FEITA em 19/10/2026: `www.forsora.com/excluir-conta`.**
  É a URL que vai no Play Console (Conteúdo do app → Segurança dos dados →
  Exclusão de dados). Abre **sem login** e diz como pedir, o que é apagado, o
  que fica (pagamentos e o próprio pedido: até 5 anos) e o prazo (**15 dias**).
  - ⚠️ **O botão de Configurações dizia "Solicitação registrada" e NÃO
    REGISTRAVA NADA.** Hoje ele leva pra esta página (é o caminho "de dentro do
    app", que o Google também exige).
  - **O pedido vai pelo canal do "Relatar um problema"** (`POST /api/bug`):
    grava em `bug_reports`, chega no WhatsApp do suporte e aparece no /admin
    com o prefixo "🗑️ PEDIDO DE EXCLUSÃO DE CONTA". Sem migration. A exclusão
    **não é imediata, de propósito**: grupo criado pela pessoa some também pros
    outros membros, então um humano confere antes.
  - ⚠️ **QUEM EXECUTA É O BOTÃO DE APAGAR DO /admin**
    (`DELETE /api/admin/users/[id]`), que agora, ANTES de apagar, **revoga as
    conexões de banco na Polp** (backend `POST /api/admin/revogar-conexoes-usuario`,
    `exigirRevogacao: true`) e **cancela toda assinatura do customer no Stripe**
    (plano + conexão avulsa, que é outra). Antes ele apagava só as linhas — e
    `of_conexoes` sai em CASCATA com o usuário, sem avisar a Polp, que seguia
    cobrando. Qualquer falha **aborta** a exclusão (conta apagada com cobrança
    viva é pior do que conta não apagada).
  - A rota está nas 4 allowlists (`middleware.ts`, `lib/paywall.ts`,
    `OnboardingRedirect`, abertura do `app/layout.tsx`), no rodapé do site e na
    Política de Privacidade (§7).
- ⚠️ **Lacuna de conformidade AINDA ABERTA (conferido no código em 19/10/2026):**
  - **A Política de Privacidade (`app/privacidade`) não nomeia os operadores**
    OpenAI, Mercado Pago, Meta (Pixel/CAPI/WhatsApp) nem Polp/Celcoin — é
    exatamente o cruzamento que o Google faz com o formulário de Segurança dos
    Dados.

## App Store (iPhone) — casca Capacitor + "nada se vende" (out/2026)

App `com.forsora.app` (App Store Connect `6827597771`, Team `V4P649QY95`).
Projeto em **`ios-app/`** (Capacitor 8, abre `www.forsora.com/login`) e
montado no **Codemagic** (`codemagic.yaml` na raiz): o Xcode só existe em Mac.
Detalhes em `ios-app/README.md`. Push no `master` chega no app sem build novo.

- **O site reconhece o app pelo User-Agent** `SoraApp-iOS` (`lib/app-ios.ts`,
  `eval:app-ios`). ⚠️ NÃO é o `ehAndroid`: no Android a venda existe (Play
  Billing) e a aba Saúde é bloqueada (regra do Google); no iPhone **nada se
  vende** (Apple 3.1.1 + anti-steering — nem "assine pelo site") e a Saúde fica.
- **Três camadas**, cada uma pro seu lugar:
  1. **middleware**: landings com preço, funis e checkout (`ROTAS_DE_VENDA_IOS`)
     → `/login`. O revisor chega nelas saindo do login.
  2. **painel** (`app/(app)`): `useEhAppIos()` vem do SERVIDOR via
     `AppIosProvider` no layout — a /planos não pisca preço. /planos e "Plano e
     Cobrança" viram `PlanosNoAppIos` (só o plano atual); aba fora do plano
     **some do menu** e, por link direto, `AbaBloqueada` diz "fora do seu plano"
     sem botão; Open Finance sem contratar conexão nem portal do Stripe.
  3. **fora do painel** (login, cadastro): o `<head>` marca `data-app-ios` no
     `<html>` antes do 1º paint e a classe **`oculto-no-app-ios`** esconde
     ("Pagamento seguro com Stripe", etapas Plano/Pagamento do cadastro).
- ⚠️ **Pixel do Facebook, TikTok e o envio server-side (CAPI/Events API)
  DESLIGADOS no app** — na Privacidade do app declaramos "não rastreia". Os
  pixels checam o User-Agent DENTRO do script; `lib/analytics.ts` corta os 4
  helpers de saída. Medido: 0 chamadas no app × 9 no Safari.
- `inativo` no app vira `gratis` (mesma regra do Android em `PaywallRedirect`)
  e o cadastro cai no `/tour` com o card sem preço.
- **Varredura com conta grátis antes do reenvio (08/11/2026):** Negócios fica fora
  de `app/(app)` e tinha "Ver planos"; "Seja afiliado"/"Indique e ganhe" estavam no
  menu. Hoje saem do menu e o middleware os tira do app (`ROTAS_DE_VENDA_IOS`).
- ⚠️ **Tela nova com preço, "Assinar", "upgrade" ou link pra /planos/Stripe:
  esconder no app de iPhone** (`useEhAppIos` no painel, `oculto-no-app-ios` fora).
- ⚠️ **No iPhone a marca é "ForSora" (nov/2026).** A Apple recusou pela 4.1(a):
  "Sora" é o app de vídeo da OpenAI. Loja: "ForSora - Controle Financeiro";
  ícone `CFBundleDisplayName` = ForSora. Dentro do app, `MarcaAppIos` troca
  "Sora" → "ForSora" nos textos da TELA (regra em `lib/marca-app-ios.ts`,
  `eval:marca-app-ios`), só depois da hidratação; input/textarea não são
  tocados (o dado não muda). A abertura (vídeo termina com "Sora" escrito) é
  desligada no app. ⚠️ Imagem nova com "Sora" ESCRITO não é coberta — no app
  de iPhone, esconder. Web, Android e WhatsApp seguem "Sora".
  **Textos da loja, notas de revisão e histórico das recusas: `docs/APP-STORE.md`.**
- ✅ **No ar desde 23/11/2026** (1.0, build 4): apps.apple.com/br/app/forsora-controle-de-gastos/id6827597771.
- **Assinatura pela Apple (StoreKit) — código pronto, build 1.1.0 (nov/2026).**
  Roteiro e regras: **`docs/APPLE-COMPRAS.md`**. Plugin próprio em Swift
  (`SoraComprasPlugin.swift`, registrado pelo `SoraViewController`), servidor
  com a biblioteca oficial da Apple (`lib/app-store.ts`, `lib/apple-sync.ts`,
  `app/api/apple/*`), regras em `lib/apple-billing.ts` (`eval:apple-billing`,
  12/12 mutações), migration **199**. Mesmos IDs de produto da Play.
  - ⚠️ **Só o build que vende** liga a venda: o User-Agent traz
    `SoraCompras/<n>` com **n ≥ 2** (`VERSAO_COMPRAS_QUE_VENDE`, `uaIosVende`,
    `useIosVende`). Convite a plano que vale com a Apple usa a classe
    `oculto-sem-venda-ios`; coisa do Stripe/site segue em `oculto-no-app-ios`.
  - ⚠️ **TRAVADO (25/11/2026): a Apple exige CNPJ** no Formulário fiscal do
    Brasil e o dono não tem (conta pessoa física; MEI não cobre software). Sem
    ele a App Store devolve as assinaturas VAZIAS. Por isso o build **1.1.0 saiu
    com `SoraCompras/1` e NÃO vende**; o build que for à revisão com as
    assinaturas sobe pra `SoraCompras/2` (capacitor.config.json). Nunca ligar a
    venda por fora num build aprovado (2.3.1/2.5.19).
  - **Sem venda (app 1.0 e 1.1.0):** aba fora do plano aparece na barra com
    cadeado e SEM selo de plano; o toque abre o aviso neutro "Fora do seu
    plano" (AbaBloqueada). ⚠️ Nada de preço, "Assinar" ou "assine pelo site"
    dentro do app (3.1.1/3.1.3) — o app abre o site, então isso iria ao ar sem
    revisão. Falar do site é permitido FORA do app (e-mail, WhatsApp).
  - Assinaturas JÁ CRIADAS no App Store Connect (grupo ForSora, 23,90/35,90/
    58,90 e 172,90/339,90/564,90, só Brasil, capturas de revisão enviadas) por
    `ios-app/loja/criar-assinaturas.mjs` e `enviar-capturas-revisao.mjs`.
  - ⚠️ **Na Apple a compra não é devolvida sozinha** (na Play, sim): nunca
    oferecer a quem já tem plano por outro caminho (`appleMandaNoPlano`).
  - ⚠️ A Sora **não cancela** assinatura da Apple: a exclusão de conta avisa.
  - Preço do iPhone cobre os 15% da Apple (decisão do dono, 24/11/2026).
- **Primeiros passos do app (nov/2026):** quem cria conta pelo app (modo
  `curto`, /tour) vê os 10 passos, como no navegador. O passo 10 (comandos do
  WhatsApp) avisa que o zap não faz parte do plano grátis.

## Widgets (iPhone e Android) — fase 1 de 4 (nov/2026)

Sugestão de cliente (Juhlyan). Plano aprovado pelo dono, com prévia visual em
https://claude.ai/artifact/29FwHYfxW4KQT3F87CT9zo (design aprovado). Decisões:
widgets **só para assinantes (mensal E anual)**; valores aparecem por padrão,
com opção de esconder; offline completo **descartado** (medido: a maior conta
tem 2,4 MB, memória não é o problema; o risco é duplicar dinheiro ao
sincronizar — o widget guarda o último retrato e o WhatsApp já é o "lançar sem
internet").

- **Fase 1 (código pronto, 25/11/2026): "Lançar rápido"** — Gasto, Receita,
  Áudio e Foto, todos para a conversa da Sora no WhatsApp ("gastei " / "recebi "
  já escritos). Sem login e sem dados.
  - Android: `android-widgets/` (Java + RemoteViews, sem dependência nova),
    aplicado no projeto do Bubblewrap por `aplicar.cjs` — ver ANDROID-TWA.md.
  - iPhone: alvo `SoraWidgets` (iOS 18+) — ver `ios-app/README.md`. ⚠️ Widget
    de iPhone não abre outro app: os botões rodam `AbrirLancamentoIntent`
    (nos DOIS alvos, `openAppWhenRun`), que abre a ForSora e, dentro dela, o
    WhatsApp. ⚠️ `Button(intent: OpenURLIntent(url))` direto NÃO funcionou
    (build 6: o toque não fazia nada). `app/lancar/[acao]` é a rede de
    segurança no navegador, pública no middleware.
  - ⚠️ O número da Sora tem cópias nos dois nativos (ver `lib/sora-whatsapp.ts`).
  - ⚠️ Sem login, este widget **não sabe o plano**: segurar em teste (TestFlight
    / Teste interno) até a fase 2 trazer a conexão — decisão do dono.
- **Fase 2 — SERVIDOR NO AR (25/11/2026), apps pendentes.** `routes/widget.js`
  (`/api/widget`: `/codigo` com login → código de uso único 5 min; `/token`
  troca pela chave do aparelho; `/resumo` com a chave; `/aparelhos`),
  `services/widgetChave.js` (chave opaca, só sha256 no banco),
  `services/widgetResumo.js` (retrato com o TEXTO pronto — "Amanhã", "R$ 47",
  "Atrasada há 2 dias" — pra iPhone e Android só desenharem),
  `config/widgets.js` (só assinante mensal/anual; **ABERTO desde 25/11/2026** —
  `WIDGETS_ABERTOS=0` volta ao teste fechado da lista de e-mails, que entra
  sempre; `WIDGETS_ATIVOS=0` desliga). Migration
  **201** (gatilhos de versão por grupo + `widget_contexto`), testada num
  Postgres em memória (PGlite, 23 verificações).
  - ⚠️ "Vai sobrar" no servidor = `services/aindaVemMes.js`, CÓPIA FIEL do
    painel: `eval:ainda-vem-mes-back` (front, 12.312 comparações) e 60 grupos
    reais iguais à aba Previstos. Mexeu em `lib/ainda-vem-mes.ts` ou
    `saldo-projetado.ts`, mexa lá.
  - ⚠️ A rota `/wallets/faturas` virou `services/faturasDoGrupo.js` (mesma
    lógica, conferida resposta a resposta) — o widget usa a mesma.
  - ⚠️ Conta fixa nunca aparece como "atrasada" no widget (muita gente paga por
    fora sem marcar); atrasada só com prova: fatura vencida, parcela de dívida
    (`parcelasEmAtraso`) e lançamento pendente com data passada. ⚠️ Custo no Supabase MEDIDO: o retrato completo custa 12–14
  consultas (18 KB conta típica, 67 KB a maior), ~1 KB de cabeçalho por
  consulta. Desenho obrigatório: versão por grupo marcada pelo banco (trigger)
  e o widget só pergunta "mudou?" (1 KB); recálculo só quando muda; "por dia" e
  "amanhã" calculados no aparelho; ler só o que o widget instalado mostra.
  Estimativa: ~4 MB/pessoa/mês (~0,1 GB/mês para os 32 assinantes de hoje).
  - **Apps (25/11/2026, código pronto):** aba **Widgets** do
    painel (`app/(app)/widgets`, `lib/widgets.ts`, item com `teste: 'widgets'`)
    gera o código e conecta o aparelho. iPhone: plugin `SoraWidget` + chave no
    keychain compartilhado + Livre/Contas/Cartão em `WidgetsNumeros.swift`
    (commit c111003). Android: `android-widgets/` (BaseWidget, Resumo,
    Livre/Contas/Cartão, `WidgetConexaoActivity` pelo link
    `forsora://widget/conectar`, `WidgetOpcoesActivity`; commit a97f8cc) —
    detalhes em `docs/ANDROID-TWA.md` → "Widgets da tela inicial".
  - ⚠️ O Lançar rápido agora também pede conexão e plano (igual ao iPhone).
  - **Aberto pra todo assinante em 25/11/2026** (decisão do dono: os clientes
    testam; o Android não foi testado em aparelho). Voltar ao teste fechado:
    `WIDGETS_ABERTOS=0` no Render **e** `WIDGETS_ABERTO = false` em
    `lib/widgets.ts`. ⚠️ A conta comercial (revisão da Apple) está na lista e
    entra sempre, mesmo sendo vitalícia.
  - **Vitalício NÃO tem widget** (`acessoWidget`, decisão antiga). Desde 29/12/2026 (relato do Cesar,
    vitalício que achou que era "membro" e caía na cobrança) a aba `/widgets` diz isso com todas as letras:
    "O plano vitalício não inclui os widgets…" (`isVitalicio`). Os demais leem "Básico, Premium e Platinum".
  - ⚠️ O Livre diz QUAL número manda (`motivo`: limite ou caixa). Texto novo no
    retrato = subir `TEXTOS` em `widgetResumo.js` (entra no ETag).
- ⚠️ **Android: valor que não cabe vira só "R$"** (relato 27/11): com
  `maxLines=1` o texto quebra no espaço e o número fica escondido. Texto de
  dinheiro em widget novo usa `autoSizeTextType="uniform"` com altura fixa em
  sp. O build 15 (sem isso) é socorrido pelo servidor: `paraCaber` em
  `widgetResumo.js` preenche com U+2060 até 14 caracteres (fonte 19sp). A
  correção nativa entra no build 16.
- **Na landing (07/12/2026):** `components/landing/WidgetsShowcase.tsx`, SÓ em página
  que vende assinatura (`/`, `/es` e `/financas`; nesta com `comVitalicio`, que avisa
  que o vitalício não inclui). ⚠️ Nunca na `/oferta`, no `/kit` nem na lista de
  recursos do Premium (o card vitalício a copia). Desde 09/12 (pedido do dono) Hoje e Hábitos
  ficam na fileira de cima, com o desenho real; só a fase 4 continua "Em breve". ⚠️ Mudou
  um widget de verdade = mudar o quadro dele aqui também.
  ⚠️ Quando a Apple aprovar a 1.2.0, trocar `widgets.disponivel` em `messages/*.json`
  e a entrada "Widgets no celular" de `lib/changelog.ts`.
- **Fase 4 (código pronto em 10/12/2026, sem build):** ver a seção "Widgets fase 4"
  abaixo. A atualização por notificação no iPhone ficou de fora (ver lá).

## Widgets fase 3: "Hoje" e "Hábitos" (código pronto em 09/12/2026, sem build)

- **Servidor (no ar):** `sora-backend/src/services/widgetDia.js` + rotas em
  `routes/widget.js`: `GET /api/widget/hoje`, `GET /api/widget/habitos`,
  `POST /api/widget/habitos/:id {feito, dia}`. Mesma chave do aparelho e mesmo
  `acessoWidget` das fases 1 e 2; ETag → 304. Eval: `npm run eval:widget-dia`.
  - ⚠️ **"Hoje" = o feed do resumo da manhã** (`montarFeed(..., paraBriefing: true)`),
    no máximo 8 itens por hora; **"Hábitos" = a regra da aba**
    (`habitoIntervalo.ehDoDia`). Nunca uma regra própria do widget: os dois
    divergiriam do painel.
  - Marcar é idempotente. Se o `dia` do toque já não é hoje (passou da
    meia-noite), responde **409 `dia_virou`** com a lista nova e não grava.
  - `sincronizarTreinoDoHabito` saiu de `routes/grow.js` pra `services/habitoTreino.js`
    (o widget marca hábito de treino igual à aba).
- **iPhone:** `SoraWidgets/ServicoDia.swift` + `WidgetsDia.swift` (kinds `SoraHoje`
  médio/grande e `SoraHabitos` pequeno/médio). Marcar é `Button(intent: MarcarHabitoIntent)`:
  muda o retrato na hora, depois vai ao servidor; erro desfaz. ⚠️ Entra só num
  build NOVO (1.3.0) depois da aprovação da 1.2.0, e as notas da revisão precisam
  citar os dois widgets novos.
- **Android:** `Dia.java`, `HojeWidget.java`, `HabitosWidget.java`; recursos
  gerados por `android-widgets/gerar/gerar-fase3.cjs` (rodar de novo se mudar
  algo lá). O toque no hábito é um broadcast EXPLÍCITO pra `HabitosWidget`
  (`MARCAR_HABITO`) com um segredo por instalação: o receptor é exportado e
  sem o segredo qualquer app marcaria hábito. Os dois já estão em `aplicar.cjs`
  e em `BaseWidget.atualizarTodos`. Entra no build 16 (o dono roda
  `aplicar.cjs` + `bubblewrap build`).
  - Compilado em 09/12 contra o `android-36/android.jar` do Bubblewrap com um
    `R` falso (só sintaxe e tipos); o Swift não foi compilado (sem Mac).

## Widgets fase 4: "Mês em resumo", "Meta", tela bloqueada e Central de Controle (código pronto em 10/12/2026, sem build)

- **Servidor (no ar, backend 4158ee1):**
  - "Mês em resumo" = campo `mes` do `/api/widget/resumo` (`mes()` em
    `widgetResumo.js`): os números do DASHBOARD (`calcularResumo`: receitas,
    gastos, saldo). `TEXTOS` subiu para 4.
  - "Meta" = `GET /api/widget/metas` (`services/widgetMetas.js`): a soma da aba
    Metas (guardado + investido, `routes/metas.js`). Sem versão por grupo (a 201
    não olha `metas`): ETag pelo hash do corpo, como "Hoje".
  - Eval: `npm run eval:widget-fase4` (paridade com a aba Metas, rota, 304).
  - ⚠️ % da meta arredonda PRA BAIXO (99,97% mostra 99%, nunca 100% em aberto).
- **iPhone** (`SoraWidgets/WidgetsFase4.swift`, num `SoraFase4Bundle` à parte:
  um WidgetBundle aceita até 10 itens):
  - Tela inicial: Mês em resumo e Meta (escolhe a meta em Editar widget).
  - Tela bloqueada: Livre pra gastar, Próxima conta e Meta.
  - Central de Controle (iOS 18): "Lançar gasto" e "Áudio pra Sora", com o mesmo
    `AbrirLancamentoIntent` do Lançar rápido. Sem widget conectado, o intent abre
    a aba Widgets em vez do WhatsApp.
  - O app recarrega os widgets ao ir pro fundo (`sceneDidEnterBackground`).
  - ⚠️ `NavegarApp.caminhos` ganhou `/grow`, `/metas`, `/dashboard`. Faltava `/grow`
    desde a fase 3: o toque em Hoje/Hábitos abria o app sem mudar de tela.
  - Entra no MESMO build 1.3.0 da fase 3 (depois da aprovação da 1.2.0). As notas
    da revisão precisam citar os widgets da tela bloqueada e os controles.
- **Android** (`MesWidget.java`, `MetaWidget.java`; recursos por
  `android-widgets/gerar/gerar-fase4.cjs`; registrados em `aplicar.cjs`):
  - Mês em resumo e Meta. A escolha da meta usa a mesma chave de opções do cartão.
  - Tela bloqueada e Central de Controle não existem no Android.
  - Conferido em 10/12: `aapt2` compila e linka os recursos, o Java compila
    contra o `R` real, e o Gradle roda numa cópia do projeto.
  - O pacote 16 (1.4.0) já tinha sido gerado sem eles: entram no próximo
    (`appVersionCode` 17, ou o 16 regerado se ele ainda não foi enviado).
- **Ficou de fora: atualização por notificação no iPhone** (push de widget). Isso
  exige uma chave APNs (.p8) no Render e uma API do WidgetKit que precisa ser
  testada num Mac. Hoje a atualização é de hora em hora, ao sair do app e ao
  conectar. Mudança feita pelo WhatsApp só aparece na consulta seguinte.
- **Aba Widgets (10/12/2026, pedido do dono):** já lista Hoje, Hábitos, Mês e Meta,
  com o aviso de que no iPhone chegam na próxima atualização. Tirar o aviso quando
  a 1.3.0 for aprovada. Falta tirar o "Em breve" da `/es` (`WidgetsShowcase`).
