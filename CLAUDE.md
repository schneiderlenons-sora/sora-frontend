# CLAUDE.md

Arquivo de contexto do projeto — lido automaticamente em toda nova conversa.

## ⚠️ Regras de trabalho (LER SEMPRE)

- **Sem servidor local.** O backend roda no **Render + GitHub** e o frontend na **Vercel**. Não usamos `npm run dev` como ambiente oficial — tudo vive em produção.
- **Commit + push automático.** Depois de QUALQUER alteração de código, faça `git commit` e `git push` por conta própria, sem o usuário pedir. Push no `master` (frontend) / `main` (backend) → deploy automático.
- **Domínio oficial:** **https://www.forsora.com** (site + painel da Sora).
- **Preview só quando pedido.** Às vezes o usuário pede um **preview** das alterações (painel ou landing) sem mandar pra produção — esses previews ficam na **Vercel**. Só gere preview se o usuário pedir explicitamente; o padrão é sempre deploy direto pra produção.
- **Conta de TESTES: `comercialsora@gmail.com`** (a conta comercial da Sora). Sempre que precisar testar no painel ou no banco real, use ESTA conta — **não crie contas novas** (decisão do dono, nov/2026). Pra entrar sem a senha: gerar o link mágico pelo admin do Supabase (`auth.admin.generateLink`, não envia e-mail) e validar o token. Teste que grava dado nela tem de desfazer o que gravou.
  - ⚠️ **Exceção, de propósito (19/11/2026, pedido do dono):** a conta tem
    **dados de demonstração** pro vídeo e a revisão do ChatGPT/Claude —
    ~85 lançamentos de set–nov (transações com `fitid` `DEMO-…`), faturas
    vencidas do Nubank Ultravioleta pagas, 2 dívidas novas e parcelas
    registradas, limites de novembro. **Não são lixo de teste: não apagar.**
    Pra remover: `node remover.js` em `Sora/demo-comercialsora/` (fora dos
    repositórios; o `manifesto.json` lista o que foi criado).

## 📌 Onde está cada coisa (ler antes de supor)

| Assunto | Fonte | Seção aqui |
|---|---|---|
| **Docs da Polp/Celcoin (Open Finance)** | **`sora-backend/docs/celcoin/*.txt`** (as 58 páginas da doc, uma por arquivo — `bills__transactions.txt`, `credit-cards__installments.txt`, `consents__resources.txt`, `changelog.txt`… —; índice em `_URLS.txt`; reatualiza com `node docs/celcoin/baixar.js`, atualizado em 27/11/2026 — o que mudou está em "DOCS DA CELCOIN SALVOS"). ⚠️ Consultar ALI antes de supor qualquer campo da API | "DOCS DA CELCOIN SALVOS" |
| **App de iPhone / App Store** | **`docs/APP-STORE.md`** (textos da loja, notas, histórico das recusas) + `ios-app/README.md` | "App Store (iPhone)" |
| **ChatGPT / Claude (diretórios, ForSora)** | **`docs/DIRETORIOS-IA.md`** (envio aos dois portais) + `docs/diretorios/` (pacote do ChatGPT) | "Sora no ChatGPT e no Claude" |
| **App Android / Play Store (TWA)** | **`docs/ANDROID-TWA.md`** (build, versão, keystore, assetlinks) + build em `C:\Users\jenif\sora-android` | "Play Store (TWA)" |
| Conciliação (previsto × banco, transferências, fatura paga) | `sora-backend/src/services/` (réguas puras com eval) | "Conciliação de ponta a ponta" + "Outubro/2026" |
| Diagnóstico de OF de um cliente | `/api/admin/of-debug?email=<cliente>` (`&foco=saldo` / `cartoes`) | "Open Finance (Polp)" |
| **A Polp/Celcoin está no ar?** (só leitura, de DENTRO do Render — as credenciais só existem lá) | `GET https://sora-backend-ohio.onrender.com/api/open-finance/diag-polp?key=<API_SECRET_TOKEN>` (`&consent=<id>` detalha um): alertas, bancos, consentimentos por status, conexões paradas há +12h como a Polp as vê, e uma consulta em tempo real na Celcoin. **`&debug=<consent>&foco=cartoes&cru=1`** = o mesmo relatório do `/api/admin/of-debug` sem login de admin; **`&txs=<id do cartão na Celcoin>`** = transações CRUAS do cartão (bill_id, bill_post_date, bill_forecast_date). Nasceu no fim da manutenção da Celcoin (26/11/2026). O erro de conectar agora vai em texto de cliente (`erroDeConexaoParaCliente`); o técnico fica no log | "Open Finance (Polp)" |
| Migrations | `sora-backend/sql/` (rodar à mão no Supabase) | "Migrations SQL a rodar" |
| **Consumo do Supabase (egress, cota do Free 5 GB/ciclo)** | `sora-backend/docs/diagnostico-egress.sql` (`pg_stat_statements`, filtrar por `"public"."`) | "Egress do Supabase" + "Egress: metade era o sync" |

## Comandos essenciais

```bash
npm run dev        # Dev server (http://localhost:3000) — app está em forsora.com
npm run build      # Build produção
npm run lint       # ESLint
git push           # Vercel deploya automaticamente do GitHub (branch master)
```

## Visão geral

**Sora** — assistente financeira pessoal integrada ao WhatsApp. Usuário envia "gastei 50 no mercado" pelo WhatsApp e a IA interpreta, categoriza e lança na conta certa.

**URLs:**
- Frontend: https://forsora.com (Vercel, auto-deploy do GitHub)
- Backend: Express.js no Render (sora-backend — repositório separado) → **https://sora-backend-ohio.onrender.com** (região **Ohio**, a mesma do Supabase, desde 18/11/2026; o antigo `sora-backend-jqm8` em Oregon ficou com `CRONS_ATIVOS=0`, sem tráfego, e é SUSPENSO — não reativar sem desligar os crons de um dos dois). ⚠️ O serviço de Ohio é **Docker**: roda pelo `Dockerfile` (Node fixado lá) — ver "Backend em Ohio"
- DB/Auth: Supabase

**Repositórios:**
- Frontend: `c:\Users\jenif\OneDrive\Área de Trabalho\Sora\sora-frontend` (Next.js)
- Backend: `c:\Users\jenif\OneDrive\Área de Trabalho\Sora\sora-backend` (Express.js)

---

## Stack técnica

| Camada | Tech |
|---|---|
| Framework | Next.js 16.2.6 (App Router, Turbopack) |
| UI | React 19 + Tailwind CSS 4 |
| Auth/DB | Supabase (ssr client) |
| Backend | Express.js (Node.js, JS puro) |
| WhatsApp | **WhatsApp Cloud API OFICIAL da Meta** (migrado do Z-API em jul/2026). Flag `WHATSAPP_PROVIDER=meta`. Z-API descontinuado. |
| IA | OpenAI **gpt-4o-mini** via backend (multimodal: texto + visão). Whisper p/ áudio |
| Pagamentos | Stripe (integrado, webhooks em `/api/stripe/webhook`) |
| Analytics | Meta Pixel + Conversions API (CAPI) |
| Charts | Recharts |
| Icons | Lucide React |
| Language | TypeScript 5 (frontend), JavaScript (backend) |
| Idioma | Português Brasil — todo texto user-facing |

---

## Planos e feature gates

**Arquivo central: `lib/plans.ts`** — fonte única da verdade para gates.

> **Black descontinuado** (2026): não existe mais como plano — TODAS as features do Black foram anexadas ao **Premium** (incl. aba Negócios: DRE, integrações Hotmart/Kiwify/Eduzz/Stripe, forecast, conciliação, tributária + limite de grupo 5). Sobram só **Básico** e **Premium** (+ ofertas vitalícias). Usuários com `plano='black'` no banco continuam existindo e são **equivalentes ao Premium** (Black e Premium são idênticos em features/gates). `PLANO_LABEL['black']` mantido só pra esses usuários. O vitalício "completa" agora ativa `plano='premium'` (antes 'black').

| Plano | Preço mensal | Principais |
|---|---|---|
| Básico | R$19,90 | 3 contas, funcionalidades base, Sora Grow básico |
| Premium | R$29,90 | Tudo: contas ilimitadas, OCR, OFX, investimentos, Sora Grow completo **+ aba Negócios** (DRE, integrações, forecast, conciliação) |

**Helpers:** `podeUsar(plano, feature)` e `limiteDe(plano, recurso)` do `lib/plans.ts`.

**AuthContext** expõe: `plano`, `isBlack` (legado — só usuários black existentes), `isPremium` (premium OU black), `podeUsar()`, `limiteDe()`, `temAcessoGrow`, `podeAtivarTrialGrow`. Gate de Negócios agora é `isPremium`/`podeUsar(plano,'negocios')`.

---

## Stripe (pagamentos)

**Integração:** Next.js Route Handlers (não o backend Express).

| Arquivo | Função |
|---|---|
| `app/api/stripe/checkout/route.ts` | Cria Checkout Session |
| `app/api/stripe/portal/route.ts` | Cria Customer Portal session |
| `app/api/stripe/webhook/route.ts` | Recebe eventos, atualiza `users.plano` no Supabase |
| `lib/stripe.ts` | Instância Stripe (lazy Proxy) + mapa Price IDs |
| `lib/supabase-admin.ts` | Client server-side com service role (lazy Proxy) |
| `lib/supabase-server.ts` | Client server-side com cookie auth |

**Env vars necessárias (Vercel):**
```
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_PRICE_BASICO_MENSAL / ANUAL
STRIPE_PRICE_PREMIUM_MENSAL / ANUAL
STRIPE_PRICE_BLACK_MENSAL / ANUAL
NEXT_PUBLIC_APP_URL=https://forsora.com
SUPABASE_SERVICE_KEY (ou SUPABASE_SERVICE_ROLE_KEY)
```

**Webhook:** `https://forsora.com/api/stripe/webhook`
Eventos: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`

**Colunas novas no Supabase (`users`):**
- `stripe_customer_id`, `stripe_subscription_id`, `plano_intervalo`, `plano_valido_ate`
- Migrations: `sql/018_stripe.sql`, `sql/021_wallet_padrao.sql`, `sql/022_transacoes_pendentes.sql`, `sql/023_cartao_metadata.sql`

---

## Vitalício (pagamento único) + Mercado Pago + landings /oferta e /kit

**Vitalício = paga UMA vez, acesso pra sempre** (sem mensalidade). Paralelo à assinatura Stripe. Dois tiers + upgrade:

| Tier | Preço | Plano ativado | Inclui |
|---|---|---|---|
| **Kit** | R$47 | `plano='kit'` | Vitalício **SEM WhatsApp** — só painel (as "8 ferramentas" do Kit) |
| **Completa** | R$97 | `plano='premium'` | Vitalício **COM WhatsApp** — tudo (Sora no zap + Negócios + Grow completo) |
| **Upgrade** | +R$50 | `plano='premium'` | Só pra quem já tem o Kit; senão cobra a Completa cheia |

- **Kit no WhatsApp:** `plano='kit'` NÃO atende pelo zap — o `processarMensagem` responde com CTA de upgrade (`webhook.js`). Kit organiza só pelo painel.
- ⚠️ **Quem vê qual oferta no painel: `lib/ofertas-plano.ts`** (`eval:ofertas-plano`),
  usado pela `/planos` E por Configurações → Plano e Cobrança. Regra do usuário
  (set/2026): **Kit vê SÓ o upgrade** (+R$ 50, sem assinaturas); **assinante
  (mensal/anual) não vê a Completa vitalícia**; sem plano pago (inativo/grátis)
  vê as assinaturas e a Completa; vitalício completo não vê oferta; **no app
  Android nada é vendido**. Antes Configurações mostrava a grade mensal pra todo
  mundo (a conta Kit via só os mensais) e o hero chamava o Kit de "Sora Premium".

**Pagamento = Mercado Pago** (checkout transparente / Payment Brick), NÃO o Stripe (Stripe é só assinatura mensal/anual):
| Arquivo | Função |
|---|---|
| `app/checkout-vitalicio/page.tsx` | Checkout (design à esquerda + Payment Brick à direita). `?tier=kit\|completa\|upgrade&cupom=&rec=1` |
| `app/api/mercadopago/process/route.ts` | Cria o pagamento no MP (valor+plano SEMPRE pelo tier no server). Cartão aprovado → `ativarVitalicio` na hora; Pix → 'pending' + QR |
| `app/api/mercadopago/webhook/route.ts` | Confirma pagamento (fonte da verdade) → `ativarVitalicio` + evento **Purchase** (CAPI, com fbp/fbc/ip/ua guardados no metadata do /process) |
| `lib/mercadopago.ts` | `tierConfig()` (valor+plano+título por tier), `mpCreatePayment`, `mpGetPayment` — **via SDK oficial `mercadopago`** (ver "Qualidade da integração" abaixo) |
| `lib/vitalicio.ts` | `ativarVitalicio(userId, plano)` |
| `lib/cupons.ts` | Cupons: **SORA10/15/20/25/35** (%) + **SORA100** (100% off → libera grátis sem passar no MP). `aplicarCupomVitalicio()` recalcula SEMPRE no server. ⚠️ **É o catálogo inteiro** — código fora dele vale 0% e o checkout cobra CHEIO dizendo "cupom inválido" (foi o caso do SORA20, divulgado sem cadastrar). Cupom novo entra aqui ANTES de ser anunciado; pro **Stripe** (mensal/anual) é preciso criar o code no painel do Stripe também. ⚠️ **Os dois lados JÁ DIVERGEM** (conferido na API LIVE do Stripe em 02/09/2026): SORA10/15/25 existem nos dois, mas **SORA20, SORA35 e SORA100 NÃO existem no Stripe** (lá o de 100% chama-se `100sora`), e o **CONVIDADO50 é só do vitalício por decisão** — foi o cupom que apareceu como "expirado" pra um cliente que tentou usá-lo na assinatura. A tabela completa está no cabeçalho de `lib/cupons.ts`. E no Stripe a **duração** importa: `once` só desconta a 1ª cobrança, `forever` desconta todas (SORA25 é forever) |

- **Env (Vercel):** `MP_ACCESS_TOKEN`, `NEXT_PUBLIC_MP_PUBLIC_KEY` (chaves de PRODUÇÃO). Migration `sql/064_vitalicio_intent.sql` (coluna `vitalicio_intent` p/ recuperação levar de volta pro tier certo).

### Qualidade da integração do Mercado Pago (ago/2026)

O painel do MP dá uma **nota de 0 a 100** pra integração (mínimo exigido 73). Ela
caiu pra **77** e junto veio um pagamento recusado. A nota é medida
automaticamente pelo MP em cima das SUAS chamadas de API — os itens que faltavam
somavam exatamente 23 (8 + 10 + 5).

- **SDK do backend (5 pts) — era o furo real.** `lib/mercadopago.ts` chamava a
  `api.mercadopago.com` com `fetch` cru ("REST direto, sem SDK"). O MP só
  reconhece o item quando a chamada sai com a assinatura do **SDK oficial**
  (`npm i mercadopago`). Trocado sem mudar UM campo do payload: mesmas funções,
  mesmas assinaturas.
  - ⚠️ **`idempotencyKey` é POR CHAMADA (`requestOptions`), nunca global.** No
    `MercadoPagoConfig.options` ela viraria a mesma chave em toda requisição e o
    MP recusaria a 2ª tentativa do cliente como duplicada.
  - O device id continua indo: o SDK expõe `meliSessionId` no `requestOptions`,
    que ele manda como header `X-Meli-Session-Id` (antes era header na mão).
  - De brinde: retry com backoff em 429/5xx protegido pela idempotency key.
- **Device id (`MP_DEVICE_SESSION_ID`) — o que causava a recusa.** O SDK JS V2
  gera o fingerprint sozinho, mas ele era carregado **só quando o Brick
  montava** — dava pra submeter antes de existir e a compra voltava
  `cc_rejected_high_risk`. Agora o SDK entra pela página (`next/script`,
  `afterInteractive`) e o `onSubmit` **espera até 4s** pelo fingerprint antes de
  enviar (se não vier, envia mesmo assim — melhor tentar do que travar a venda).
- **`payer.address` (boas práticas, não pontua).** O Payment Brick **não coleta
  endereço no cartão** — o `formData` de cartão só traz `email` +
  `identification`; endereço só vem em boleto. Então o endereço é enviado quando
  existe (boleto ou cadastro) e omitido quando não. Pra garantir em toda compra
  seria preciso um campo de CEP no checkout — **não feito de propósito** (atrito
  em página de conversão). Junto foi o `additional_info.payer.registration_date`
  (idade da conta), que já tínhamos de graça e o antifraude usa.
- ⚠️ **Os itens "SDK do frontend" (10) e "Secure Fields/PCI" (8) são falso-positivo
  conhecido com Bricks** — o Payment Brick **é** SDK V2 e **já usa** Secure Fields.
  Está reportado e sem solução no [sdk-react#89](https://github.com/mercadopago/sdk-react/discussions/89);
  a saída oficial do MP é abrir ticket com os IDs de pagamento. Nenhuma mudança
  de código resolve isso — não gastar tempo "consertando" o que já está certo.

**Landings de venda:**
- **`/oferta`** (`app/oferta/page.tsx`) — landing do vitalício (Hero + pricing dos tiers). Pixel/CAPI: InitiateCheckout.
- **`/kit`** (`app/kit/page.tsx` + `components/landing/KitOferta.tsx`) — landing dedicada do **Kit**, **tema escuro forçado** (`dark` no `<main>` + `@variant dark` no globals), nav sem toggle de tema, cabeçalho preto. Tem **card flutuante de cupom** `components/landing/CupomFlutuante.tsx` (SORA10, dismissível, copiar). Onboarding do Kit esconde "vincular WhatsApp" e "ver o que sei fazer" (Kit não tem zap).
- Ambas usam o `Footer` e `lib/planos-display.ts` pros dados dos planos.

> Recuperação de pagamento falho: memória `project-recuperacao-pagamento-falho` (crons OFF por padrão — `RECUPERACAO_ATIVA`). CHECK constraint de `users.plano`: todo plano novo (ex. 'kit') precisa entrar no `users_plano_check` via migration senão a ativação falha calada — memória `project-plano-check-constraint`.

---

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

## WhatsApp — conta padrão e conversas pendentes

**Conta padrão (`wallet_padrao_id`):** Se usuário manda "gastei 50 mercado" sem mencionar banco, a Sora usa a conta padrão. Se não tiver configurada e houver múltiplas contas, inicia wizard conversacional perguntando de qual conta saiu.

**State machine de conversas (`transacoes_pendentes`):** Tabela com TTL 10min. Tipos: `escolher_conta`, `marcar_principal`, `criar_conta`, `criar_cartao`, `tipo_conta`. O webhook processa pendente ANTES de chamar a IA.

**Arquivo central backend:** `src/handlers/pendentes.js` — resolve cada tipo de conversa pendente.

**WhatsApp boas-vindas:** Disparado após vincular número. `src/services/welcome.js` + rota `POST /api/user/welcome`.

---

## Programa de afiliados (27/11/2026) — migration 209

Pedido do dono (1ª afiliada: Tatiane). Aprovar no /admin (aba Afiliados) cria
o **código** + cupom no Stripe. **30% da 1ª cobrança, 15% das renovações por 24
meses, 30% do vitalício**, sobre o valor LÍQUIDO (depois da taxa do Stripe/MP),
liberado 30 dias após a cobrança. O Pix é feito fora; "Marcar como pago" só
registra. Divisão automática (Stripe Connect) foi descartada por ora.

- Regras puras: `lib/afiliados-regras.ts` (`eval:afiliados`); banco/Stripe/MP:
  `lib/afiliados.ts` (`eval:afiliados-fluxo`). 34/34 mutações mortas.
- ⚠️ **Comissão é PUXADA, não empurrada:** relê faturas e cobranças do Stripe e
  pagamentos do MP (`external_reference`) de cada cliente trazido — ao abrir a
  tela do afiliado (1×/hora) ou em "Atualizar comissões". Não depende de webhook.
  Comissão paga nunca é reescrita: reembolso vira linha de ajuste negativa.
  Leitura que falha não cancela nem permite marcar repasse.
- ⚠️ A conta do Stripe tem OUTROS produtos: só fatura com preço de plano da Sora
  conta (conexão avulsa não), e o cupom é preso aos produtos dos planos.
- Atribuição: link `?af=CODIGO` (cookie `sora_af`, 60 dias) ou código digitado
  (Stripe e vitalício). Vale o último antes da 1ª compra; nunca o próprio, nem
  quem já é assinante/vitalício. Cupom `once`, só 1ª compra.
- ⚠️ **Nada daqui pode derrubar checkout** (sem a 209 ou com erro: segue sem
  afiliado). Apple e Google Play NÃO contam (não passam por aqui).

## Analytics (Meta Pixel + CAPI)

| Arquivo | Função |
|---|---|
| `components/analytics/MetaPixel.tsx` | Pixel client-side (afterInteractive) |
| `lib/analytics.ts` | Helpers com dedup (event_id) pra ambos os canais |
| `lib/facebook-capi.ts` | Envia eventos server-side pro Graph API |
| `app/api/analytics/route.ts` | Ponte frontend → CAPI |

**Env vars:** `NEXT_PUBLIC_FB_PIXEL_ID`, `FB_ACCESS_TOKEN`.

**Eventos rastreados:** PageView, CompleteRegistration (signup), InitiateCheckout (clicar assinar), Purchase (webhook Stripe).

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

## Sora Grow — design system das abas

Todas as abas do Grow seguem o **estilo da aba Hábitos** (`app/grow/habitos/page.tsx`) — referência obrigatória ao criar/editar abas. Usar a **skill `ui-ux-pro-max`** em todo design novo.

- **Hero:** componente `components/grow/GrowHero.tsx` (badge + título + subtítulo dinâmico). Dashboard do Grow tem hero próprio — não usar o GrowHero lá.
- **Cards:** `rounded-2xl`/`rounded-3xl`, `border border-border/40 backdrop-blur-xl`, fundo `style={{ background: 'hsl(var(--bg-card) / 0.5)' }}`, glow radial `radial-gradient(circle at top right, ${cor}24 0%, transparent 70%)`.
- **Accent:** `BRAND = '#7c3aed'` (violet) é o padrão do Grow. Casa usa âmbar `#d97706` no badge; Receitas usa laranja `#f97316` no botão "Cozinhar".
- **Status:** sempre **ícone + rótulo** (nunca cor sozinha — acessibilidade). Números com `tabular`/`tabular-nums`.
- **Animações:** entrada escalonada `animate-[slide-up_500ms_ease-out_both]` com `animationDelay: ${i*40}ms`. Toggles como `role="switch" aria-checked`. Toque ≥44pt.
- **Otimista:** atualiza UI na hora, chama API, reverte no erro; `onReload(true)` revalida em silêncio.

### Aba Casa (`app/grow/casa/page.tsx`) — 4 sub-abas internas
1. **Compras** — lista de compras + botão "Enviar lista pro WhatsApp" (a Sora manda agrupada por categoria).
2. **Despensa** — itens que você sempre tem (status tem/acabando/acabou). Marcar "acabou" → entra na lista de compras (loop via `despensa_item_id`); comprar → volta pra "tem". Migration 032.
3. **Receitas** — receitas + ingredientes. Botão "Cozinhar" cruza ingredientes com a despensa e manda o que falta pra lista de compras. Migration 034.
4. **Manutenções** — upkeep recorrente (próxima = última + frequência), barra de ciclo, "Fiz hoje", lembrete opt-in. Migration 033.

### Aba Agenda (`app/grow/agenda/page.tsx`) — item próprio no sidebar
Central de tudo que tem data na Sora. Construída em 3 fases (ver memória `project-agenda-grow`):
- **Compromissos nativos** (tabela `compromissos`, migration 035): visão Próximos (lista por dia) + Mês (calendário); categorias coloridas; lembrete opt-in com antecedência.
- **Feed agregador** (`src/services/agendaFeed.js` → `montarFeed`): junta consultas, recorrências, dívidas, faturas de cartão e manutenções no mesmo calendário (read-only, deeplink pra origem). Cada fonte é **tolerante** (try/catch por fonte). Filtro por origem no frontend.
- **Briefing matinal** (opt-in, migration 036, cron JOB 1K) + **criar por linguagem natural** ("marca dentista terça 15h") via parser PT local em `src/handlers/grow.js` (sem IA).

### Backend do Grow
- **Rotas:** `sora-backend/src/routes/grow.js` (CRUD de hábitos, despensa, manutenções, receitas, compromissos + `/agenda/feed` + `/agenda/briefing`). Auth por `requireGrow` (checa acesso ao plano Grow) + `req.userRow.grupo_ativo`.
- **Comandos WhatsApp:** `sora-backend/src/handlers/grow.js` (todos no catálogo `lib/sora-commands.ts` do frontend).
- **Crons:** `sora-backend/src/jobs/index.js` — JOB 1H (hábitos), 1I (manutenções), 1J (compromissos), 1K (briefing). Todos com dedup persistido (à prova de restart) e fuso SP via `agoraSP()`.

---

## Nutrição & macros por foto (Saúde do Grow)

- **Banco local de alimentos:** `sora-backend/src/data/alimentos.json` — **617 itens** de comida brasileira (carnes, peixes, aves, ovos, laticínios, grãos, massas, pães, frutas, legumes, doces, fast food, pratos prontos, bebidas, suplementos, padaria…). Cada entrada: `{nome, aliases[], porcao:{descricao,g}, kcal_100, p_100, c_100, g_100}` (macros por 100g).
- **Service:** `sora-backend/src/services/nutricao.js` — `lookupLocal(termo)`, `macrosParaQuantidade(alimento, gramas)` e **`analisarFotoComida(imageUrl)`** (visão via gpt-4o-mini, refinado com o banco local). Local-first: tenta o banco antes da IA.
- **Roteamento de foto no webhook** (`src/routes/webhook.js`): se a legenda tem palavra de comida (`macro|caloria|kcal|nutri|proteina|carboidrato|gordura|comida|refei|prato|calcula…`) → `analisarFotoComida` → `formatarMacrosFoto`. Senão → OCR de nota fiscal (`lerNotaFiscal`). Gate: `premium`/`black`.
- Comando na Central: `grow-macros-foto` em `lib/sora-commands.ts`.

## Peso com DATA + histórico (Saúde, nov/2026)

Pedido de cliente: escolher a data do peso e ver o histórico. O backend já
aceitava `data`, mas a tela nunca mandava, e o WhatsApp gravava sempre "hoje".

- **Regra única:** `sora-backend/src/services/pesoRegistro.js` (`eval:peso`, 73
  casos, 12/12 mutações): peso 1–599,99 kg, data no passado ou hoje, **hoje =
  dia de São Paulo** (era `toISOString()`, UTC: depois das 21h o peso caía no
  dia seguinte, no zap e na Nutrição). Um peso por dia (`unique(user_id,data)`):
  registrar de novo substitui e a rota devolve `substituiu`; editar pra um dia
  ocupado dá 409.
- **WhatsApp:** "peso 80", "peso 80,5 ontem", "peso 80 dia 10", "peso 80 10/11"
  (`lerComandoPeso` + `dataDaFrase`: data sem ano é a mais recente que JÁ
  passou). ⚠️ O `kg?` antigo exigia o "k" — "peso 75.2", o exemplo da própria
  mensagem de erro, nunca funcionava. Depois de "estou com/tô com" o kg segue
  obrigatório ("estou com 80" pode ser dinheiro). Fast-path no webhook, sem IA.
- ⚠️ **`DELETE /saude/pesos/:id` apagava o peso de QUALQUER conta** (só
  `.eq('id')`). Hoje só o próprio (`user_id`), e há `PUT` com a mesma trava.
  ⚠️ **Mesmo furo em 11 rotas da Saúde ainda abertas** (água, refeições,
  treinos, consultas, exames, medicamentos: update/delete só por id). Algumas
  tabelas são do GRUPO — corrigir tabela por tabela, não em lote.
- **Painel:** `components/saude/ModalPeso.tsx` (com data, editar, avisa ANTES
  quando o dia já tem peso) e `HistoricoPeso.tsx` na subaba **Corpo** (30/90
  dias/1 ano/tudo, lista com variação contra a pesagem ANTERIOR NO TEMPO,
  corrigir, apagar otimista). Card do painel ganhou "Ver histórico de peso".
  Leitura em `lib/peso.ts` (`eval:peso` no front, 17 casos, 6/6 mutações).
- Testado ponta a ponta com conta de teste (apagada): zap pelo handler real +
  tela no computador e no celular.

## Humor com DATA no Bem-estar (nov/2026)

Pedido de cliente (Tatiane): "fui dormir depois da meia-noite e o app já
considerava o dia seguinte" + registrar dia esquecido + corrigir a data.

- ⚠️ **O "hoje" do humor era UTC** (`toISOString`) no painel, na rota e no
  WhatsApp: das 21h à meia-noite caía no dia SEGUINTE. Hoje: data do aparelho
  no painel (`lib/humor.ts` `dataLocal`) e dia de São Paulo no servidor
  (`services/humorRegistro.js`, `eval:humor` 36 verificações, 13/13).
  ⚠️ O mesmo `toISOString().slice(0, 10)` segue em outros pontos do
  `handlers/grow.js` (hábito pelo zap etc.) e no `data_req` das rotas do Grow
  — NÃO corrigidos nesta rodada.
- Check-in rápido com **Ontem | Hoje**; até as 5h sugere ONTEM e diz isso.
- Formulário com o dia (até 1 ano pra trás, nada no futuro); um registro por
  dia: criar num dia ocupado SUBSTITUI (a tela avisa antes); mover um
  registro pra dia ocupado é 409 `dia_ocupado` (a tela trava antes).
  `PUT`/`DELETE /api/grow/humor/:id` só da própria pessoa.
- "Seus registros" lista os dias (tocar corrige humor/data; apagar com
  confirmação). Editar um registro sem energia não inventa energia.
- Testado: evals + tela em produção com servidor simulado e relógio às 00:40
  (backend suspenso na Render no dia). Sem migration.

## Notas no Drive (nov/2026) — migration 203

Pedido de cliente (Tatiane: "Poderia ter um espaço para notas! Eu escrevo
muito!"). O Drive ganhou **"Arquivos e pastas | Notas"** (`/grow/dados?aba=notas`).

- ⚠️ **É a MESMA tabela `notas` do "anota que …" do WhatsApp** (063): o que
  entra por lá aparece aqui, e o "o que anotei sobre …" acha o que se escreve
  aqui. Privada por pessoa (`user_id`), com `grupo_id` = grupo ativo e
  `origem: 'texto'`, como o zap grava. A confirmação do zap aponta pra
  "Drive → Notas".
- Backend: rotas em `routes/dados.js` (`/api/dados/notas`), regra em
  `services/notasPainel.js` (`eval:notas-painel`, 29 casos, 14/14). Texto até
  50.000 caracteres — passou disso dá ERRO com o motivo, **nunca corta calado**.
  Update/delete sempre com `.eq('user_id')` (404 se não for da pessoa).
- Front: `components/dados/NotasDrive.tsx` (busca sem acento, cadernos em
  pílulas, fixadas no topo) + `EditorNota.tsx` (tela cheia no celular, salva
  sozinho em FILA — nunca duas gravações juntas; fechar espera a última e não
  fecha calado se falhar; nota esvaziada some ao fechar). Regras puras em
  `lib/notas.ts` (`eval:notas`, 28 casos, 16/16 mutações). "Caderno" = coluna
  `categoria`.
- ⚠️ **O editor fica SEMPRE no mesmo lugar da árvore** (`<>{corpo()}{editor}</>`).
  Dentro de cada estado (vazio / lista), o 1º salvamento da 1ª nota trocava o
  estado e o React montava o editor de novo: o título sumia e a nota se partia
  em duas. Achado testando em produção.
- ⚠️ Clique no fundo só fecha se o toque COMEÇOU no fundo: arrastar uma
  seleção de texto e soltar fora gera "click" no fundo.
- **Sem a 203:** tudo funciona menos FIXAR (503 "ainda está sendo liberado",
  o alfinete volta); a ordem cai pra data de criação.
- Testado em produção com a conta de testes (API 15/15 + tela no celular e no
  computador); tudo apagado depois.

## Drive: cota de 500 MB por pessoa (nov/2026)

Decisão do dono, depois da pergunta da Tatiane ("qual o espaço desse
drive?"). Os arquivos ficam no bucket privado `dados-arquivos` do Supabase
(10 MB por arquivo); o plano gratuito tem 1 GB pro projeto INTEIRO, e sem
cota um cliente sozinho podia enchê-lo. Notas e campos de texto ficam no banco
e não entram na cota.

- Regra: `sora-backend/src/services/espacoDrive.js` (`eval:espaco-drive`,
  47 verificações, 17/18 mutações — a sobrevivente é equivalente). O uso é
  medido NO STORAGE (pasta `{userId}/`), não numa coluna.
- ⚠️ Arquivo ÓRFÃO (no storage sem item apontando) com mais de 24h NÃO conta
  contra a pessoa — ela não vê nem consegue apagá-lo. O recente conta (upload
  em andamento).
- ⚠️ Sem conseguir medir, DEIXA SUBIR: a cota protege custo, não segurança. O
  excesso possível é de um arquivo.
- Painel: `/upload-url` recebe `tamanho` e responde 413 `drive_cheio` com o
  texto pronto; `GET /api/dados/espaco/:phone` alimenta a barra "X de 500 MB"
  (`EspacoDrive` na aba de arquivos; some quando `usado` é null).
- WhatsApp (`services/drive.js`): cheio nem baixa; máximo por arquivo agora
  10 MB (era 20 e o storage recusava acima de 10).
- ⚠️ **Apagar PASTA ou SUBPASTA não apagava os arquivos** (o banco apaga os
  itens em cascata, o storage não). Hoje lê os caminhos → apaga no banco →
  apaga no storage (nessa ordem). Trocar o arquivo de um item apaga o antigo.
- Item só aceita (POST/PUT) e só apaga arquivo da pasta da PRÓPRIA pessoa —
  antes o caminho vinha do corpo sem conferência.
- ⚠️ Itens tipo "senha" ficam como texto comum no banco; o PIN só tranca a
  tela. Criptografar esses itens é o passo pendente pra dizer "guarde tudo".

## Tarefas: busca e horário opcional (28/11/2026) — migration 210

Pedido de cliente (Tatiane): achar tarefa entre muitas e "fixar horário ou não".

- Busca: `lib/tarefas.ts` (`eval:tarefas`) — sem acento, todas as palavras, em
  título, descrição, categoria, projeto e tags; inclui concluídas, soma com os
  filtros e esconde a faixa "Pra agora" enquanto busca.
- Horário: `tarefas.hora` (texto 'HH:MM', opcional). Regra em
  `sora-backend/src/services/tarefaHora.js` (`eval:tarefa-hora`): hora sem data
  vale hoje; apagar a data apaga a hora. Agenda, briefing e lembrete diário
  mostram o horário. **Não dispara aviso na hora marcada** (isso é compromisso
  da Agenda) e não cria "atrasada por horário". WhatsApp não define hora.
- ⚠️ Leitura que pede `hora` passa por `lerComHora` (sem a 210 repete sem a
  coluna). Sem ela, salvar COM horário responde 503 sem jargão.
- De passagem: editar/apagar tarefa agora só a PRÓPRIA (antes bastava o id).

---

## Card do cartão: situação da fatura vem do SERVIDOR (28/11/2026)

Relato (Tadashi): Nubank pago, e a tela dizia "Paga" num "cartão virtual"
cadastrado à mão e VAZIO e "Em aberto" no cartão do banco.

- ⚠️ **O cartão de Open Finance NUNCA consultava a situação** (`if (!ehManual)
  return`): o `quitada` do comentário era código morto. Fatura paga seguia "Em
  aberto", com "Pagar fatura". Medido: 62 de 146 cartões de banco com a anterior
  paga. Hoje usa o item de `/wallets/faturas` (offsets −1/0/+1) e pergunta
  `/fatura/status` só pra competência fora da lista.
- Regra: `lib/selo-cartao.ts` (`eval:selo-cartao`). Fatura sem nada em cartão
  manual = "Nada a pagar" (era "Paga"); na fatura em curso, "Fatura de X paga ·
  R$" quando a anterior foi quitada; marcação local por COMPETÊNCIA (a mesma do
  modal), não pelo mês do calendário.
- O Nubank (e outros) manda físico, virtual e adicionais num cartão SÓ (uma
  fatura, um limite): não é erro. O detalhe da fatura separa por final.
- `ehMercadoPago` lê `of_consent_id` quando o chamador não pediu a coluna: o
  mesmo cartão do MP saía com um valor na lista e outro no detalhe/zap/agenda.

---

## FAQ local-first no WhatsApp

- **`src/data/faq.js` + `src/services/faq.js`** — ~32 perguntas respondidas **sem IA**. `responderFaq(mensagem)` roda no webhook ANTES da IA. Gatilhos só de pergunta (não colidem com comandos). Local-first puro.
- ⚠️ **Resposta pronta ROUBA a mensagem** (roda depois do leitor de comandos e antes da IA). Caso real (nov/2026, cliente vitalícia): "Mensalidade da IA cobrou no crédito NuBank… 107,54" recebia a **tabela de preços** (gatilho `mensalidade` solto) e o gasto nunca entrava. Hoje: mensagem com valor em dinheiro (centavos/R$) ou com cobrou/debitou/lançou/registrou não recebe resposta pronta; "mensalidade" só casa perguntando o preço ou junto de Sora/assinatura/plano pelo nome; "quanto e" com fronteira (não pega "quanto eu"). `eval:faq` (58 casos, 7/7 mutações). Ainda há gatilhos soltos (`seguro`, `grupo`, `saldo`, `comprovante`, `cupom`, `anual`) — frase sem valor com essas palavras ainda cai neles. Diagnóstico: `/webhook/meta/diag?key=…&frase=` agora devolve `faq` (id da resposta pronta).

## Resumos proativos no WhatsApp (semanal + mensal)

- **`src/services/resumoFinanceiro.js`** — resumo semanal + fechamento mensal, independentes do Wrapped. Opt-out via colunas `resumo_*` em `users`; dedup à prova de restart (`resumo_*_em`). Cron em `jobs/index.js`. Migration **044**.
- Toggle na Central: `resumos-toggle`. Comando de suporte: `suporte`. Lembrete de hábito: `grow-lembrete`.

## Privacidade do Grow em grupos (compartilhamento por aba)

Ao usar gestão compartilhada, nem tudo é do grupo. Modelo: toda linha tem **`user_id` (dono) + `grupo_id`**; a leitura troca o filtro conforme o modo.
- **Sempre privado (cada um o seu):** Hábitos, Tarefas, Agenda (+ Saúde/Estudos/Bem-estar que já eram por `user_id`).
- **Opcional (toggle por aba, default privado):** **Casa** (Compras/Despensa/Receitas/Manutenções) e as 3 **Coleções** (Viagens & Lazer, Filmes & Séries, Leituras).
- Toggles em colunas `grow_compartilha_*` na tabela `grupos`. Helper: `src/services/growShare.js`. Migrations **039** (user_id + backfill) e **040** (flags). UI em `app/grow/configuracoes/`.
- **Crons** mandam lembrete pro **dono real** (`user_id`), não mais pro dono do grupo.

## Outras features novas

- **Coleções do Grow** (`app/grow/viagens|midia|leituras`, migration 038): Viagens & Lazer, Filmes/Séries/Desenhos, Leituras.
- **Drive Inteligente** (ex-"Dados Pessoais", `app/grow/dados`, migrations 041/042): quadros → seções → itens (campo/nota/senha/arquivo), PIN de 4 dígitos (trava de UI), arquivos em bucket **privado** (`dados-arquivos`) com URLs assinadas geradas no backend. Aba **rebatizada pra "Drive"** (label/hero/ícone `FolderLock`; quadro→pasta, seção→subpasta; file-first). **Receber arquivo pelo WhatsApp** (`sora-backend/src/services/drive.js` + branch no `webhook.js`): trata `document` (Z-API) e imagem com intenção "salva/guarda/pasta" → baixa → sobe no bucket → resolve pasta (legenda "pasta X" > mapa de palavras local > "Geral") em `quadro "Recebidos" > seção` → grava item `arquivo`. Gate **Premium** (só o recebimento/busca; a aba segue acessível a todo plano pago pra não trancar dados de Básico). **Busca por WhatsApp** ("ache meu comprovante") devolve o arquivo por URL assinada. Painel tem Recentes + busca (`GET /api/dados/arquivos/:phone`). Central: categoria "Drive Inteligente" + Feature `'drive'`. **Sem migration nova** (reusa 041/042). Pendente: **busca semântica** (embeddings/pgvector — fase 3) e validar o payload real de `document` do Z-API.
- **Tarefa por linguagem natural + Notas/insights** (migrations 062/063, `sora-backend/src/handlers/grow.js` → `capturaRapida` + branch no `webhook.js`): **quick-capture local-first** (sem IA) que roda ANTES da Agenda. Regra de ouro: tarefa/nota **só disparam SEM data** (com data continua Agenda). **Tarefa**: "lembra de comprar as passagens" → cria tarefa + **categoria** por mapa de palavras (Viagem/Compras/Trabalho/Saúde/Estudos/Casa/Contatos/Financeiro); categoria em update tolerante (migration 062). **Nota**: "anota que…"/"tive uma ideia…"/"nota:…" salva na tabela `notas` (063); "o que anotei sobre…"/"minhas notas" consulta por **palavra-chave**. Base do Grow (todo plano pago), **só WhatsApp** (sem painel no MVP). Central: comandos `grow-tarefa-natural`, `grow-nota-salvar`, `grow-nota-consultar`. Pendente: busca **semântica** das notas (fase 2) + painel de notas. Detectores/extratores expostos em `module.exports` do grow.js (testados em 19 frases).
- **Desconto de conta destino** (migration 037, `src/services/descontoConta.js` + `contaDebito.js`): ao registrar aporte/pagamento (meta/investimento/dívida/fatura) a Sora pergunta de qual conta descontar.
- **Sora Wrapped** (`app/wrapped`, migration 037_wrapped_aviso): retrospectiva do mês + aviso WhatsApp com dedup.
- **Transações na Agenda** (`agendaFeed.montarFeed` com flag `incluirTransacoes`, origem `transacao`): calendário mostra movimentações do dia + total líquido por dia. Fora do briefing.
- **Relatar um problema** (migration 043): relato vai pro WhatsApp de suporte (via mensageiro → Cloud API). Hoje mora na seção Suporte da Ajuda — ver "Suporte dentro da Ajuda".
- **Máscara de telefone WhatsApp** (`components/ui/WhatsappInput.tsx`): máscara BR; telefone sempre E.164 sem `+`. Futuro i18n via libphonenumber-js nesse ponto.
- **Landing "Corpo em Dia"** (`components/landing/SaudeShowcase.tsx`): carrossel de 6 imagens 9:16 (3-up desktop / 1-up mobile, bordas redondas + sombra), imagens em `public/landing/corpo/1.png…6.png`, destaque do macros por foto.

### Atualizações jul/2026 (além da migração WhatsApp abaixo)
- **Info legal da empresa no rodapé — REMOVIDA (ago/2026).** Existia razão social/CNPJ/endereço/contato no `Footer.tsx` (jul/2026, pra verificação de negócio na Meta); a pedido do usuário, todas as menções a CNPJ e à razão social foram tiradas das landings e do painel. Se a Meta voltar a exigir, reavaliar.
- **Seção Open Finance nas landings** (`components/landing/OpenFinance.tsx`): seção de marketing "Não quer nem digitar? Conecte seu banco" (carrossel de bancos + garantias + selo "Autorizado pelo BACEN"). Renderizada na **principal (`/`), `/oferta` e `/kit`** (na kit, dentro do bloco `.dark`, logo após o `FinancasChat`/"Controle Financeiro"), além da `/financas`. Foi removida em jul/2026 e **reintroduzida a pedido** do usuário (decisão consciente de manter o selo BACEN). Obs.: o "BACEN · Open Finance" do hero/rodapé/FAQ segue removido — só a **seção** voltou.
- **Extrato de conta bancária** (`components/contas/DetalhesContaModal.tsx`): clicar na caixa "Saldo atual" do card em `/contas-bancarias` abre um modal com saldo, navegação por mês, entradas/saídas/saldo-do-mês, saídas por categoria e movimentações (+entrada verde / −saída vermelha). Espelha o `DetalhesCartaoModal` mas mostra os DOIS fluxos (débito sai da conta). Casa transações por `carteira_nome`.
- **Excluir conta com transações** (`components/contas/ExcluirContaModal.tsx` + backend `DELETE /wallets/:id`): antes deixava transações órfãs; agora, se a conta tem lançamentos, o backend responde 409 e o painel pergunta **mover pra outra conta** ou **excluir junto** (usado em contas-bancarias E cartao-de-credito). Ver memória `project-carteira-fantasma`.
- **Prevenção de conta-fantasma** (backend `handlers/transacoes.js`): `resolverCarteiraReal()` (exato→sem ruído→palavra→fuzzy Levenshtein) casa a conta citada pela IA com uma wallet real; se não achar e o user citou conta, PERGUNTA de qual foi (nº ou nome). Guardrail no import (`routes/transacoes.js`) reconcilia `carteira_nome` → 'Dinheiro' se não existir. "quiosque" → Alimentação no `categorizar.js`.
- ⚠️ **A ENTRADA ERA SÓ METADE — as SAÍDAS também criavam fantasma** (set/2026).
  Relato: *"os lançamentos do WhatsApp não estão sincronizando"*. Medido na base
  (484 carteiras, 14.740 transações): **20 transações órfãs, 10 nomes fantasma,
  9 grupos**. E o padrão entregou a causa — o nome fantasma mais comum é
  **"Dinheiro"**, que é o **fallback que o próprio código escreve**.
  `transacoes.carteira_nome` é TEXTO, não FK: nada no banco impede o órfão, e a
  linha órfã não mexe em saldo, não aparece no extrato da conta e some de
  qualquer filtro por conta — pro usuário, "sumiu".
  - **`services/carteiraGarantida.js`** (novo) concentra a regra. Comparação
    **normalizada** (sem acento/caixa) porque o resto casa por `ilike`; falha de
    LEITURA **não** cria carteira (criar às cegas duplicaria a conta).
  - Três portas fechadas: o **cron de recorrências** (`jobs/index.js`, 2 inserts)
    gravava `rec.carteira || 'Dinheiro'` **sem nunca criar a carteira** — era a
    maior fonte; **`moverCarteira`** (`handlers/pendentes.js`) ajustava saldo só
    se a carteira existisse mas gravava o nome **incondicionalmente**; e
    `handlers/transacoes.js` criava, porém **descartava o erro** do upsert.
  - ⚠️ Quando não dá pra garantir a carteira, a transação **fica na conta antiga**
    (real) — e o **estorno de saldo já aplicado é desfeito** antes de sair, senão
    a falha deixa o saldo da conta antiga errado, estrago maior que não mover.
  - ⚠️ **Ao criar caminho novo que grave `carteira_nome`, use o helper.** O
    guardrail do POST do painel e o do import cobrem só a ENTRADA.
- **Fix "phone obrigatório" no Grow** (backend `routes/grow.js`, `saude.js`, `dados.js`): `requireGrow`/`requirePremiumGrow` NÃO exigem mais `phone` (o usuário vem do JWT via `req.authUser.id`); antes editar tarefa/consulta/Drive dava 400.
- **Fix CLS na landing** (`components/landing/SocialProof.tsx`): depoimentos empilhados em grid ([grid-area:1/1]) + altura fixa dos avatares → sem pulo ao trocar de depoimento.
- **Ícone da PWA no iOS** (`app/layout.tsx`): `apple-touch-icon` agora é `/sora-icon.png` (verde full-bleed) em vez de `/brands/sora.png` (círculo transparente → borda branca). iOS precisa REINSTALAR o PWA pra atualizar o ícone.
- **Categorias v3 — taxonomia refeita** (migrations **084/085/086/087**): `criar_categorias_padrao` redefinida com a taxonomia nova (despesas + receitas), `unique(grupo_id, nome)` força nome único no grupo, e a **087 remapeia transações** das categorias antigas pras novas. A aba `/categorias` mostra **despesas E receitas juntas** com filtro (o botão de alternar saiu). ⚠️ O **categorizador é acoplado aos NOMES** (`categorizar.js`/`.ts` + `ia.js`) — renomear categoria exige mexer lá. Memória `project-categorias-v3`. Gotcha da 087: `for r in (values …) as t(...)` é inválido em PL/pgSQL — usar `for r in select … from (values …) as t(...)`.
- **Marcas personalizadas** (migration **083** `marcas_personalizadas`): o usuário sobe a logo de uma loja e ela casa por nome na transação (igual iFood/Nike). `MarcasCustomContext` + `CategoriaIcon` (prioridade máxima no ícone) + gerenciador "Minhas marcas" na aba Categorias, com **zoom/enquadramento livre** da imagem dentro do círculo. Memória `project-marcas-personalizadas`.
- **Import OFX robusto** (`components/transacoes/ImportarModal.tsx`): o parser agora fatia por `<STMTTRN>` (SGML sem tag de fechamento) e trata decimal com vírgula. Alguns bancos (ex.: **Mercado Pago**) exportam um "OFX" que na prática é PDF/extrato — o painel avisa isso na tela de importação. Nubank funciona.
- **Importar PLANILHA — CSV ou Excel** (`lib/importar-tabela.ts`, set/2026, `eval:importar-tabela`).
  Relato: cliente vindo do GestorMoney (arquivo **.xlsx**) não conseguia importar.
  Três causas: (1) o menu "Importar" era `absolute` dentro do cabeçalho com
  `overflow-hidden` — no desktop só aparecia a ponta do "Importar OFX"; hoje vai
  pro body por **portal**, ancorado pela posição medida do botão. (2) no Android
  o `accept=".csv"` vira filtro por MIME e o gerenciador do Redmi marca CSV como
  outro tipo → arquivo **cinza, impossível de tocar**; hoje o `accept` lista os
  MIMEs junto (o conteúdo é validado depois). (3) só lia CSV — agora lê **.xlsx**
  (`read-excel-file`, import dinâmico: quem não importa Excel não baixa).
  - ⚠️ **O parser antigo importava ERRADO em silêncio:** `"1234.56"` (ponto
    decimal, comum em exportação de app) virava **123456**, e coluna **"Tipo" =
    Despesa com valor positivo** entrava como **receita**. Os dois estão travados
    no eval, junto com a **regressão zero** contra a cópia congelada do parser
    antigo nos extratos de banco que já funcionavam.
  - Cabeçalho é **procurado** nas 20 primeiras linhas (app exporta título e
    período antes da tabela); entrada/saída em colunas separadas; "Tipo" só
    decide o sinal se o CONTEÚDO for despesa/receita (não "Pix"/"Cartão").
  - ⚠️ Data do Excel chega como **meia-noite UTC** — ler com `getDate()` local
    jogaria tudo pro dia anterior no Brasil. Conferido com `.xlsx` real.
  - CSV salvo pelo Excel em português vem em **Windows-1252**: tenta UTF-8 estrito
    e cai pro 1252 (antes, "Descrição" virava "Descri��o").
- **Importar FATURA de cartão (OFX/CSV/PDF) — nov/2026, relato com 3 defeitos:**
  - ⚠️ **"0 importadas" no OFX:** a tela abre com a CONTA CORRENTE escolhida; a
    fatura entrou lá, e a reimportação no cartão foi descartada inteira — o
    FITID é conferido no GRUPO inteiro, e a prévia só procurava repetidos na
    conta escolhida. Hoje: a prévia acha o FITID em qualquer conta e diz onde
    está, com "Mover para <conta>" (`mover_fitids` no `POST /transacoes/bulk`,
    `services/importacaoExtrato.js`, `eval:importacao-extrato` — só importado,
    sem `of_tx_id`, sem mexer em saldo); a conta pode ser trocada NA REVISÃO
    (reanalisa o arquivo); arquivo de cartão (`<CCSTMTRS>`, cabeçalho
    `date,title,amount`, PDF com "fatura") numa conta que não é cartão avisa, e
    com UM cartão só e conta não escolhida à mão vai sozinho pro cartão. O aviso
    final diz importadas / movidas / puladas.
  - ⚠️ **CSV do Nubank:** cabeçalho em inglês (`title` não era descrição → tudo
    "Transação importada") e **compra POSITIVA** — lida como extrato, toda compra
    viraria RECEITA. `analisarTabela`: arquivo de cartão (conta destino cartão ou
    cabeçalho do Nubank) com ≥70% positivos → positivo = gasto. "Tipo" e
    Entrada/Saída mandam sobre a regra. Fora do cartão nada muda (eval §6).
  - ⚠️ **PDF:** a fatura usa "14 OUT" e o leitor só entendia "14/10" → zero
    linhas → a tela dizia "PDF como imagem". `importar-pdf.ts` lê mês escrito
    (abreviado ou inteiro, seguido de pausa — "LOJA 2 MARIAS" não vira 2/mar),
    menos tipográfico (−R$) e tira "•••• 1234". `motivoPdfSemLancamentos`: só
    diz "imagem" quando não há texto. ⚠️ Sem amostra real de PDF do Nubank: a
    regra cobre o formato conhecido, não foi conferida com o arquivo dele.
  - Pagamento da fatura dentro da fatura ("Pagamento recebido") fica DESMARCADO
    na revisão (`ehPagamentoDaFatura`): pagar a fatura não é receita.
- **Dívidas com imagem** (migration **088** `divida_imagem`): mesma organização por foto que já existia em metas.
- **Fix do checkup de hábitos** (`app/grow/habitos/page.tsx`): marcar rápido 2 hábitos perdia um. Causa: otimista com `revalidate:false` sem reconciliar. Fix = **revalidação debounced (600ms)** no `finally` do toggle. Esse é o padrão pra qualquer toggle rápido.

---

## Negócios 2.0 — multi-empresa + negócio FÍSICO (5 fases, EM PRODUÇÃO jul/2026)

A aba Negócios era 100% infoprodutor. Agora atende **loja física** e **múltiplas empresas** (ilimitadas no Premium). Detalhes/pegadinhas: memória `project-negocios-multiempresa`.

- **`empresas`** (migration 090): cada empresa tem `tipo` (`digital`|`fisico`|`hibrido`), logo (data URL, sem bucket — mesmo padrão de marcas), cor de destaque e ícone. **A aba SE ADAPTA ao tipo** — gates `mostraCaixa`/`mostraIntegracoes` em `lib/empresas.ts`. Loja física não vê "Integrações"; digital não vê "Caixa".
- **Empresa ativa por usuário** (`lib/useEmpresaAtiva.ts` + localStorage `sora-empresa-ativa:<userId>`). Componentes: `SeletorEmpresa` (dropdown desktop / bottom sheet mobile), `ModalEmpresa`, `EmpresaAvatar` (iniciais com contraste por luminância WCAG).
- **Caixa** (`/negocios/caixa`, `lancamentos_negocio` migration 091): entradas/saídas, saldo do dia. **Pendente NÃO entra no saldo realizado.**
- **Contas a pagar** (`/negocios/contas`): saída `status=pendente` + vencimento. Uma tabela resolve caixa E contas. Baixa otimista.
- **Equipe/folha** (`/negocios/equipe`, `funcionarios_negocio` migration 092): folha SIMPLES (registro de pagamento, **sem encargos CLT** — decisão consciente). "Pagar" gera lançamento de saída categoria `folha` (não cria estrutura paralela → entra no caixa e no DRE).
- **DRE unificado** (`handlers/negocios.js gerarDre`): agora **por empresa** (era por user_id) e soma o caixa (entrada→receita, saída→custo; só PAGO). Loja física passou a ter DRE.
- **Lembretes de graça:** `agendaFeed.montarFeed` ganhou as fontes `conta_negocio` e `folha` (evento virtual via `ocorrenciasMensais`) → contas/salários vencendo entram no **briefing matinal do WhatsApp** sem cron novo (o briefing já consome o feed).
- **Mock REMOVIDO:** não existe mais `MOCK_DRE`/`DemoBanner`. Sem empresa → onboarding; sem lançamento → zerado (`DRE_ZERO`).
- ⚠️ **Pegadinha resolvida:** `conciliacao_negocio` é a ÚNICA tabela de negócios só com `user_id` (sem grupo_id); `dre_snapshots` unique virou `(empresa_id, periodo)`. Ao mudar constraint, procurar todo `onConflict`/`upsert` que a referencia (isso quebrou o "Atualizar" do DRE entre a 090 e a fase 5).

## Sora Negócios — painel próprio (reconstrução em 7 fases, jul/2026)

Negócios deixou de ser um item da barra do app pessoal e virou **painel irmão do
Sora Labs**: switcher com 3 opções (Sora · Sora Negócios · Sora Labs), navegação
própria e seletor de empresa no topo da sidebar. Plano completo e decisões
aprovadas (ordem das fases, nota fiscal adiada, folha simples + cálculo opcional,
plano pago à parte): memória `project-sora-negocios-fases`.

### ⚠️ ESPAÇAMENTO PADRÃO — vale pra TODA tela do painel

**O container é do LAYOUT, não da página.** `app/negocios/layout.tsx` já envolve
tudo em `max-w-7xl mx-auto w-full`. Tela nova **NÃO declara `max-w-… mx-auto`
no bloco raiz** — devolve só o conteúdo.

> Bug real que gerou a regra: cada página trazia o próprio container (`7xl` no
> Fluxo de caixa, `5xl` no DRE, `3xl` no Insights, `6xl` no Vendas…). A borda
> **pulava de largura ao trocar de aba** e o painel parecia remendado.

Continua valendo dentro do container: `max-w-md mx-auto` em empty state estreito
(paywall, "sem empresa") — isso é **conteúdo**, não container.

### Estrutura (o que garante navegação sem delay)

- **`app/negocios/layout.tsx`** — monta `DashboardLayout` + `EmpresaProvider`
  UMA vez. ⚠️ Página do painel **não importa `DashboardLayout`** (aninharia dois
  shells e traria de volta o remount que causava o delay: antes, cada uma das 11
  páginas montava o próprio, e trocar de aba desmontava sidebar, tema e auth).
- **`components/negocios/EmpresaContext.tsx`** — empresa ativa do painel inteiro.
  Estado DERIVADO (sem `useEffect` sincronizando com props, que dava render em
  cascata e flash de "sem empresa"). Expõe `abrirCadastro()` — o `ModalEmpresa`
  vive no shell e é alcançável de qualquer tela.
- **`lib/negocios-nav.ts`** — FONTE ÚNICA das rotas, agrupadas (Visão geral ·
  Dinheiro · Operação · Gente · Canais). `tipos` esconde o que não faz sentido
  (loja física não vê Integrações; digital não vê Estoque). `breve: true` mostra
  a rota das próximas fases como "em breve" em vez de levar a 404.
- **`app/negocios/loading.tsx`** — skeleton do segmento, no formato do conteúdo
  real (bloco de tamanho errado = salto de layout quando o dado chega).
- **BottomNav tem modo Negócios** — sem ele, cada toque no mobile jogava o
  usuário de volta pro app pessoal.

### As 7 fases — TODAS EM PRODUÇÃO (jul/2026)

Migrations **105→109** (rodar à mão no Supabase). Cada regra de dinheiro nova
tem **eval próprio**: `npm run eval:dre | eval:estoque | eval:folha |
eval:insights-loja | eval:venda-texto`. Erro nesses cálculos **não estoura** —
vira número plausível e errado que o dono usa pra decidir preço.

- **Fase 1 — painel da loja** (`GET /indicadores/:phone` numa chamada só) +
  centro de custo (105).
- **Fase 2 — clientes, produtos e vendas** (106). ⚠️ **VENDA GERA LANÇAMENTO
  NO CAIXA** (à vista = pago, a prazo = pendente = conta a receber). Não existe
  caixa de vendas paralelo — é o que faz DRE e indicadores enxergarem a venda
  sem ponte. **`venda_itens` congela preço E custo**: reprecificar não pode
  reescrever a margem de ontem.
- **Fase 3 — estoque e compras** (107). Custo médio móvel em
  `services/estoque.js` (só muda na ENTRADA). Compra "só pedi" não entra no
  estoque; "recebi" dá entrada e recalcula o custo.
- **Fase 4 — DRE gerencial** (108, `services/dre.js`). ⚠️ **COMPRA DE ESTOQUE
  NÃO É DESPESA**: saída com `compra_id` sai das despesas e vira **CMV** no mês
  em que o item é VENDIDO (pelo custo congelado). Sem isso o mês de
  abastecimento fica no vermelho e o seguinte com margem irreal. Despesa **fixa
  × variável** (mapa em `NATUREZA_PADRAO`, coluna `natureza` vence o mapa)
  existe só pra ter **ponto de equilíbrio** — `null` quando não há receita ou a
  margem de contribuição é negativa (zero leria como "já empatou"). **Mês em
  curso é sempre recalculado**; mês fechado usa o snapshot.
- **Fase 5 — equipe** (109). Comissão **congelada na venda** (`comissao_valor`)
  e `comissao_paga_em` impede pagar duas vezes. Encargos (FGTS/13º/férias +
  **FGTS sobre as provisões**) são **estimativa gerencial opt-in** com aviso de
  contador — desligados porque no Simples I–III a patronal já está no DAS.
  Separar **a pagar** (sai do caixa) de **custo** (com provisão) é o ponto.
- **Fase 6 — insights de loja** (`services/insightsLoja.js`) calculados **AO
  VIVO** (insight de ontem sobre estoque já reposto destrói a confiança na
  tela). Duas regras: **nada abaixo de R$ 50 vira alerta** e a ordem é por
  **ameaça ao caixa**. Mais **venda por WhatsApp** (`services/vendaTexto.js` +
  `handlers/vendaNegocio.js`, local-first): "vendi 3 bolos por 90 pra dona
  Maria". Valor dito = **TOTAL** ("cada" multiplica); **sem valor E sem
  quantidade não é venda** ("vendi bem hoje"); pergunta nunca vira lançamento;
  **fiado vira conta a receber**. Roda no webhook ANTES do Grow e **só com
  empresa física/híbrida cadastrada** — em conta pessoal "vendi meu celular por
  500" é receita.

> **Adiado de propósito:** NF-e (decisão do usuário, entra depois das 7 fases).

### A receber: exportar para Excel + posição por cliente (nov/2026)

Pedido de cliente antes de comprar o vitalício (Jonathan). `/negocios/receber`
ganhou **"Por vencimento | Por cliente"** e **"Exportar para Excel"**, que baixa
o que está na tela (cobranças, uma por linha; ou o resumo por cliente com linha
de TOTAL). Regra única em `lib/receber.ts` (`eval:receber`, 66 casos, 11/11
mutações mortas) — a tela e o arquivo não podem discordar da situação.

- ⚠️ **O cliente é `contraparte` (TEXTO)**, não FK: o agrupamento ignora caixa,
  acento e espaço, e o nome exibido é a grafia mais usada (empate: a mais bem
  escrita). O CSV de cobranças usa esse nome UNIFICADO — com a grafia crua, o
  filtro do Excel separava o mesmo cliente em três.
- CSV no formato do Excel em português: `;`, vírgula decimal sem milhar (lê como
  número), BOM, aspas escapadas e texto começando com `= + - @` vira texto
  (senão o Excel executaria como fórmula).
- **Fora:** recebimento PARCIAL (hoje: registrar a parte recebida e ajustar o
  aberto pro restante) e lançamentos da empresa pelo WhatsApp além da venda.

### Categorias PRÓPRIAS com ícone (nov/2026) — migration 196

Pedido de cliente (Sebastião): criar categorias e escolher ícone. O "Outra" do
formulário aceitava um nome mas não guardava: medido, 7 das 15 empresas que
lançam no caixa digitavam a sua, e a mesma aparecia escrita de 3 jeitos
("CONVENIENCIA", "Conveniencia", "COVENIENCIA").

- ⚠️ **O lançamento guarda o NOME, não um id** (`lancamentos_negocio.categoria`
  sempre foi texto). DRE, Painel, CSV e regras mostram a categoria nova sem
  mudar nada, e o que já foi digitado aparece pra reaproveitar mesmo SEM a 196.
  O preço: **renomear/juntar/mover cascateia** lançamentos + regras aprendidas
  (`cascatearCategoria` em `routes/negocios.js`; desfaz o rename se falhar).
- "Mesma categoria" = mesma CHAVE (sem acento/caixa/espaço) — back
  `services/categoriasNegocio.js`, front `lib/categorias-negocio.ts`, SQL
  `chave_categoria_negocio()` (translate, não unaccent: no Supabase ela não é
  IMMUTABLE). Erro de digitação é outra categoria → "Juntar" na tela (409 até
  a pessoa confirmar).
- Categoria própria não pode ter nome de PADRÃO (valor ou rótulo). As padrão e
  a lista de 56 ícones são espelho nos dois lados — `eval:categorias-negocio`
  do front compara.
- ⚠️ **A tabela `categorias_negocio` JÁ EXISTIA** (migration 105, nunca usada) com
  menos colunas: o `create table if not exists` da 196 não fazia nada e o
  backend ficava em "ainda sendo liberado". A 196 agora completa com ALTER.
  **Antes de criar tabela, procurar o nome em `sora-backend/sql/`.**
- Natureza fixa/variável da própria entra no DRE (`aplicarNatureza`; a do
  lançamento vence).
- Telas: `ModalCategoriasNegocio` (botão "Categorias" no Fluxo de caixa e
  "Gerenciar" no formulário), chips com ícone no `ModalLancamento`, ícone na
  linha do caixa, próprias nas Regras. Criar = operador; renomear/remover =
  admin. ⚠️ O gerenciador avisa o formulário aberto (`onChanged({de, para})`)
  — senão o "Salvar" regravaria o nome velho; e NÃO chama `onSalvo` (fecharia
  o lançamento novo no meio).
- Evals: back `eval:categorias-negocio` (51) + `-rota` (48), 16/16 mutações;
  front 30 casos, 8/8. Testado na tela (sem a 196) com conta de teste apagada.

## Negócios: o mês era FIXADO ao abrir a tela (01/12/2026) — `lib/hoje.ts`

Relato (Renato, loja física): "quando clico em salvar na empresa a saída não é
registrada, só a entrada… mês passado funcionou". **A saída ESTAVA gravada** (7
só naquele dia, todas com data e conta certas) — a tela é que não a mostrava.

- ⚠️ **Caixa, Painel e Vendas da loja calculavam o mês UMA vez** (`useMemo`/`useState`
  com `new Date()`). Com o app aberto desde 30/11 (celular: normal), o lançamento
  salvo em 01/12 entrava com a data de dezembro e a tela seguia em "Novembro",
  zerada ("Nenhum lançamento em novembro", "Ainda não há movimento neste mês" com
  só "Registrar entrada" — daí o "só a entrada"). **Reproduzido em produção** com
  o relógio do navegador em 30/11 avançado a 01/12 sem recarregar: POST 200, linha
  no banco, tela vazia. Foi no 1º dia do mês, por isso "mês passado funcionava".
- Hoje: `lib/useHoje.ts` devolve o dia de SÃO PAULO e o renova (de minuto em minuto
  e ao voltar pro app — o PWA suspenso não roda timer). "Mês atual" é DERIVADO
  dele (`mesEscolhido ?? mesAtual`); só o mês que a pessoa ESCOLHEU fica fixo.
  Depois de salvar, se o lançamento não cai no recorte à vista, a tela vai até o
  mês dele (`dataNoPeriodo`, espelho da janela do backend, 35.200 comparações).
  Recortes "hoje/semana/…" levam o dia na chave do cache.
- ⚠️ **`toISOString()` é UTC**: o formulário de lançamento sugeria a data de
  AMANHÃ depois das 21h no Brasil (e o mês seguinte no dia 30/31). Hoje usa
  `hojeSP`. Mesma correção em Contas a pagar ("vence hoje" virava "venceu há 1
  dia" à noite).
- `eval:hoje` (31 verificações, 10/11 mutações — a sobrevivente é equivalente).
  ⚠️ **Tela nova com "mês atual" não usa `useState(new Date()…)`/`useMemo`**:
  use `useHoje` + `mesEscolhido ?? mesAtual`.
- **Teste de virada com Playwright:** `page.clock.install({ time })` antes de abrir a
  tela e `fastForward`; ⚠️ com o relógio falso o `click()` do Playwright trava
  (actionability usa rAF) — usar `dispatchEvent('click')`.
- ⚠️ **ACHADO, NÃO corrigido:** o "Saldo por conta" do Caixa soma só os lançamentos
  do recorte à vista (mês/semana/hoje) + saldo inicial; o Painel soma TUDO. As
  duas telas divergem (e "zera" no dia 1º). A correção é ler o saldo do servidor
  (`/indicadores` → `contas`) — decisão do dono.
- ⚠️ `VendasDigital` (`app/negocios/vendas/page.tsx`) e o seletor de período do
  Painel digital seguem com o mês fixado ao abrir (fora do relato).

## Conta fixa criada no dia do vencimento: a 1ª vez só no ciclo seguinte (02/12/2026)

Relato (Tatiane): "os lançamentos recorrentes não estão sendo gerados
automaticamente". **O cron NÃO estava parado** (lança de 8 a 47 por dia na base
inteira; conferido por `recorrencia_id`). Na conta dela nenhuma ocorrência
"elegível" tinha vencido ainda:

- ⚠️ **O JOB 1A roda às hh:00 e só age de 8h a 10h de São Paulo, e uma
  recorrência nunca dispara retroativo** (`data_inicio` = o dia em que foi
  criada). Conta criada NO dia do vencimento, de tarde (as dela: 16h43 de
  30/11), não é lançada naquele dia — a próxima ocorrência é no mês seguinte.
  Medido: **47 das 775 recorrências ativas (6%)** nasceram assim, 26 sem nenhum
  lançamento ligado. Nada se perde: a ocorrência do dia aparece EM ABERTO em
  Previstos → Contas (testado com `montarContasDoMes`), e um lançamento à mão no
  mesmo dia é reconhecido (não duplica).
- ⚠️ **Conta ligada ao banco nasce "Só me lembre"** (`modoPadrao` em
  `services/recorrencias.js`), e o "Nova transação" marcado como Recorrente NÃO
  mostra o modo. As dela de 25/11 (Itaú ainda manual) nasceram "Desconta
  sozinho"; as de 30/11, com o Itaú já conectado, "Só me lembre". Por isso as
  três do dia 30 nunca iam gerar lançamento — o banco é quem traz. ⚠️ E o
  Itaú estava sem entregar dados desde 24/11 (falha da Celcoin, ver chamado).
- ⚠️ A recorrência SEM NOME dela vem do "Nova transação" com Recorrente e a
  descrição em branco (`descricao: observacao`); a conta fixa em si exige nome.
- **O que mudou (só a tela, nenhuma regra de dinheiro):** `lib/primeiro-lancamento.ts`
  (`eval:primeiro-lancamento`, 23 verificações + 21.280 comparações com o
  `venceHoje` REAL do backend, 10/12 mutações — as 2 sobreviventes são
  equivalentes) diz QUANDO é a 1ª vez que a Sora lança sozinha. O formulário
  de conta fixa mostra "Primeira vez que lanço sozinha: DD/MM" (+ "a de hoje já
  passou da hora… fica em Previstos → Contas"); o "Nova transação" com
  Recorrente de hoje/passado explica o que acontece ANTES de salvar, e em conta
  do banco diz que "só te lembra no dia".
- ⚠️ **Se o horário do cron mudar** (`'0 * * * *'`, janela 8–10h em `jobs/index.js`),
  atualize `ULTIMA_HORA_DO_CRON` — o eval acusa a divergência.
- Decisão NÃO tomada (dono): lançar na hora a ocorrência de hoje quando a conta
  fixa é criada depois da janela. Hoje ela fica em aberto em Contas.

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
- **MRR mensal** = só pagantes de intervalo **mensal** (ou null). **Anual é pré-pago → fora do MRR mensal** (contava anual pelo preço mensal = inflava). Retorna `anuais`/`recorrentesMensais` pro breakdown.
- **Colunas 074:** `mrr_excluir` (flag admin de cortesia) + `assinatura_cancelada` (webhook Stripe). Fora do MRR: vitalício, cancelado, mrr_excluir, e-mail admin, anual.
- **Badges no card:** `Recorrente` (pagante ativo não-cancelado), `Anual` (azul), `Cancelou`, `Vitalício`. **Filtros:** Recorrentes · Anuais · Vitalícios (+ os antigos).
- ⚠️ **Toggle dentro de `<label>` dispara 2×** (label reencaminha o clique pro button) → use `<button>` na linha inteira, nunca `<button>` aninhado em `<label>`.

## Fatura do cartão = CICLO REAL de fechamento (jul/2026) — fonte única

A fatura **NÃO é o mês-calendário**. Vai do dia seguinte ao fechamento anterior
até o fechamento — uma compra em 30/07 e outra em 01/08 caem na **mesma** fatura
se o cartão fecha dia 5. (Era a queixa de um cliente; antes havia **5 regras de
período** coexistindo, o que já causou "fatura zerada no zap × R$ 146,89 no painel".)

- **Aritmética canônica:** `sora-backend/src/services/cicloFatura.js`, espelhada
  **fielmente** em `sora-frontend/lib/ciclo-fatura.ts`. Mexeu num, mexa no outro e
  rode os DOIS evals (`npm run eval:ciclo` nos dois repos) — o do front compara
  1313 casos campo a campo contra o backend. **Backend é canônico.**
- **`competencia` = 'YYYY-MM' do VENCIMENTO** ("fatura de agosto" = vence em
  agosto, igual Nubank/Itaú). É a chave de `pagamentos_fatura` e `fatura_rollover`
  (096) — e é **única por ciclo**, o que a `unique(cartao_id, competencia)` exige.
- **Clamp ao ÚLTIMO DIA do mês, NUNCA a 28** (`sql/068` já aceita 1..31; 10 cartões
  da base fecham 29/30/31). Cartão que fecha 31 fecha em 28/02 em fevereiro. Ciclos
  consecutivos têm de ser **contíguos** (sem gap nem overlap) — o eval trava isso.
- **`competenciaAtual` = 1º ciclo com `venc >= hoje`**, e olha **1 mês pra trás**:
  quando `venc <= fech` (28 cartões da base), a fatura que vence hoje fechou no mês
  passado — sem isso ele pula pra fatura errada.
- **Cartão sem `dia_fechamento` → mês-calendário** (comportamento legado; quem não
  configurou não sente mudança). **Open Finance continua por `−saldo`** (ver regra
  de ouro abaixo) — não somar transações nele.
- **Datas em `hojeSP()`, nunca `toISOString()`** (é UTC: às 21h BR já é o dia/mês
  seguinte e o pagamento ia pra fatura errada).
- O painel soma filtrando **todas** as transações pelo `[ini, fimExcl)` do ciclo —
  **não** dá pra buscar por mês (o ciclo cruza meses). Fonte em lote pro painel:
  **`GET /api/wallets/faturas/:phone?offset=0`** (offset navega FATURAS, não meses),
  que devolve período, vencimento, `restante` e `vencida` (fatura anterior que
  venceu e ainda tem saldo — não esconder dívida do usuário).
- O rollover ancora o "Fatura anterior" no **`ini` do ciclo seguinte** (era o dia 1
  do mês, podia cair na fatura errada).
- ⚠️ Fatura em aberto **não** é `pago=false`: gasto em cartão nasce `pago=true`
  (por isso o aviso do cron quase nunca saía). Use `statusFatura` (fatura do ciclo
  − `pagamentos_fatura`).
- **Fora de escopo (decisão consciente):** "contabilizar a fatura pelo mês do
  pagamento" (regime de caixa) — mexeria em dashboard/categorias/relatórios/Wrapped.
- **Opção por cartão "compra no dia do fechamento vai pra PRÓXIMA fatura"**
  (`wallets.fechamento_dia_proxima`, migration **200**, sugestão do Arisson,
  nov/2026). Desligada por padrão; só em cartão MANUAL (o form só mostra lá e o
  `PUT /wallets/:id` recusa em cartão do OF). Com ela: `ini` = fechamento
  anterior, `fimExcl` = fechamento; `fim` CONTINUA sendo a data do fechamento
  (vencimento/competência intactos) e o campo novo `ultimo` é o último dia que
  entra (use pra mostrar; `ultimo || fim` em "já fechou"/"depois do fechamento").
  ⚠️ **Por que POR CARTÃO — medido** nas faturas publicadas: a compra do dia do
  fechamento vai pra próxima em 76% (Nubank, C6, MP, maioria Itaú), mas fica na
  Caixa/BB/Inter; trocar pra todos os manuais fazia 11 faturas JÁ PAGAS
  (pago = total ao centavo) aparecerem atrasadas. ⚠️ **Open Finance IGNORA**
  (`diaNaProximaDe` exige `!of_conta_id`): lá `dataDaFatura` usa a data do
  lançamento, que já empurra pra próxima — aplicar por cima piorou o acerto de
  95,1% → 92,6%. Evals: `eval:ciclo` §9 (back: 11.904 combinações iguais à regra
  antiga sem a opção; front compara 1.524 ciclos com a opção),
  `eval:fechamento-dia-proxima` (trava: TODA consulta com `dia_fechamento` lê
  também a opção e o `of_conta_id`; ninguém compara `ciclo.fim` com < ou >).

## Fatura: crédito ABATE, pagamento é NEUTRO (ago/2026) — fonte única

A fatura só sabia **somar**. Os **7** pontos que a calculavam filtravam
`tipo === 'Gasto'` e **descartavam todo crédito** — estorno, cashback,
"Crédito de parcelamento de compra". Estorno de R$ 40 não abatia nada: a fatura
da Sora ficava R$ 40 maior que a do banco **para sempre**, e o limite
comprometido nunca voltava. (Cliente Nubank conferia lançamento por lançamento
todo mês.)

- **Aritmética canônica:** `sora-backend/src/services/valorFatura.js`, espelhada
  **fielmente** em `sora-frontend/lib/valor-fatura.ts`. Mexeu num, mexa no outro
  e rode `npm run eval:valor-fatura`.
- **A soma é ASSINADA:** compra `+valor` · estorno/cashback/crédito `−valor` ·
  **pagamento da fatura `0`**. O pagamento já abate por `pagamentos_fatura`
  (`restante = fatura − pago`) — contar nos dois lugares tira o valor **em dobro**.
- **A regra é ESTREITA de propósito:** só abate `Recebimento` **+**
  `transferencia = true` **+** categoria ≠ Fatura. Sem a condição de
  `transferencia` eu abateria os `📦 Importado` de OFX (um de R$ 2.129,45 com
  cara de pagamento) e um `Salário` lançado por engano na carteira do cartão.
  **Medido nos 102 cartões da base: ZERO faturas mudam de valor.**
- **`normalizeTxCartao` separa `pagouFatura` de `creditoAjuste`.** Antes os dois
  saíam como `categoria: 'Fatura'`, indistinguíveis. Crédito nasce
  `CATEGORIA_ESTORNO` (`'Reembolso'`, já existe na taxonomia v4 — **sem migration**)
  e ambos seguem `transferencia: true`, então estorno **não vira "receita comum"**.
- ⚠️ **`ehPagamentoFaturaCat` normaliza emoji/acento.** O `ehPagamentoFatura` do
  catálogo compara a string EXATA, então `'💳 Fatura'` devolvia `false` — e a
  linha viraria abatimento, derrubando a fatura indevidamente.
- **Rollover intacto:** "Fatura anterior" é `Gasto` com `transferencia=true` e
  continua **somando**. **Open Finance por `−saldo` intocado.**
- O ranking por categoria do `DetalhesCartaoModal` segue **só com `Gasto`** —
  crédito viraria barra negativa. O abatimento aparece no **total**.
- Lançar estorno à mão: toggle **"Estorno / crédito na fatura"** no
  `NovaTransacaoModal` (só com cartão selecionado; o seletor esconde cartão
  quando o tipo é Recebimento, então é a única porta de entrada).

> **Pendente:** "Pix no crédito/NuPay não importa" — única queixa não
> diagnosticável pelo código. Suspeito nº 1: `if (!redistribuida && data > hoje)
> return null` em `normalizeTxCartao` (Pix parcelado **sem** marcador "N/M" é
> descartado). **Não mexer sem o payload cru** — é a mesma linha que impede
> parcela virar despesa em 2027.

## Fatura EM CURSO também tem parcela a vencer (ago/2026)

Relato: fatura atual **R$ 706,08** no app do Itaú × **R$ 218,70** na Sora.

A projeção da migration 116 excluía a **competência atual inteira**, com a
justificativa de que *"a compra do ciclo em curso já veio pelo extrato"*. A
justificativa vale pra **COMPRA (parcela 1)**, não pra **PARCELA** — e o Itaú
também não manda o marcador "N/M", então a parcela 5/9 de R$ 347,52 de uma
compra de abril não é transação nenhuma: só existe em `parcelamentos`.

- **A prova está na fatura JÁ FECHADA do mesmo cartão:** R$ 2.406,28 de
  transações + R$ 347,52 da parcela 4/9 = **R$ 2.753,80**, exatamente o total
  que o banco publicou. O banco cobra a parcela; nós é que não a víamos.
- ⚠️ **O `simulated_bill_total_amount` TAMBÉM não a inclui** — veio 218,70, que
  é exatamente a soma das transações do ciclo. Parcela a vencer ainda não é
  "débito sem fatura", então fica de fora dele. Por isso o ramo **simulada**
  do `faturaVista` soma as previstas (`fonte: 'simulada+previstas'`).
- ⚠️ **A parcela 1 NUNCA é projetada na competência da compra** — é ela que
  chega pelo extrato. É o que impede a contagem em dobro.
- ⚠️ **No ciclo em curso a dedup é MAIS RÍGIDA**: vale também transação **sem
  marcador**, desde que caia dentro do ciclo e bata **no centavo**. Em
  competência futura esse casamento por valor não existe de propósito — lá
  qualquer compra de valor parecido cancelaria uma parcela real.
- **`lerPrevistas` virou fonte única** e o `agendaFeed` passou a usá-la: sem
  isso a agenda mostraria a fatura **sem** as parcelas, divergindo do painel —
  exatamente o que o `faturaVista` existe pra impedir.
- **Raio de impacto medido:** 29 cartões de OF, 12 com projeção, **zero** linhas
  na competência atual hoje → a mudança é **inerte até o sync regravar**. 15
  cartões estão no ramo simulada e podem ganhar valor.
- Travado em `eval:parcelas-previstas` (§5 reescrito — cravava a premissa
  derrubada — e §5B novo) e `eval:fatura-vista` §2B.

> **Pendente medido:** sobram **R$ 139,86** nesse cartão (218,70 + 347,52 =
> 566,22 × 706,08 do banco). Não dá pra fechar sem o payload cru de
> `parcelamentos` — a suspeita é um parcelamento cuja ÚLTIMA parcela cai no
> ciclo em curso, que não deixa rastro na projeção gravada (só grava o futuro).
> Conferir com `/api/admin/of-debug?email=<cliente>&resumo=1`.

## ⚠️ DOCS DA CELCOIN SALVOS EM `sora-backend/docs/celcoin/` (ago/2026)

Os **35 docs** da Polp/Celcoin estão versionados em texto no repo. Consultar
ALI antes de supor qualquer campo — foi supor que custou um dia inteiro de
correções erradas na fatura de um cliente.

- `docs/celcoin/baixar.js` reatualiza a cópia (`node docs/celcoin/baixar.js`).
- ⚠️ **O HTML É LEGÍVEL POR `curl`.** O CLAUDE.md dizia que "não lê, use
  browser" — está errado, o conteúdo vem no HTML servido.
- Nomes: `credit-cards__installments.txt`, `bills__transactions.txt`, etc.
- ⚠️ **A cópia estava PELA METADE: 35 de 51 páginas.** Faltavam `consents/resources`,
  `consents/show`, `changelog`, `enums`, `alerts`, `institutions`, `rate-limits` e
  mais. Foi essa lacuna que travou o diagnóstico do Banco Inter. O `_URLS.txt`
  agora tem as 58 — reconferir contra o índice ao vivo de vez em quando.

### O que mudou nos docs até 27/11/2026 (atualização de 51 → 58 páginas)

- **Frequência real da sincronização** (`sync-frequencies.txt`, "Limites
  Operacionais"): transações e limites do cartão a cada ~3h06, **faturas
  publicadas a cada ~2 dias e 2h15**, saldo da conta a cada ~1h47. A cota é por
  CPF/CNPJ + instituição; consentimento DUPLICADO divide a cota e deixa tudo
  mais lento.
- **`POST /accounts/{account}/balance/sync`** (nova, 30/10): saldo da conta na
  hora. Com `skipScheduleUpdate: false` (padrão) substitui a próxima
  sincronização e NÃO gasta cota extra; 30 req/min; "só quando o usuário pedir,
  nunca polling". Não usamos ainda — é o "atualizar saldo agora" que cliente
  pede (Breno).
- **Tabela "Ciclo de faturamento"** em `credit-cards__transactions.txt`:
  `bill_id` imutável depois de atribuído, `bill_post_date` só avança,
  `bill_forecast_date` sempre preenchido. ⚠️ A garantia é da Polp; o CONTEÚDO
  que o emissor põe ali em parcela não é confiável (ver "Fatura divergente do
  Breno").
- **`/installments`**: `paidInstallments` saiu (14/10 — o código já cai pro nº
  de `occurrences`), agrupa por dia da compra (fuso de Brasília), só DÉBITO,
  inclui parcelas futuras; `purchasedAt` vinha 3h adiantado (corrigido).
- **Consentimento v3** (`x-consent-version: 3`, 14/11): não duplica, reaproveita
  o mesmo id ao reconectar, link de uso único; status novos `AUTHORIZATION_STARTED`
  e `REVOKED`. Usamos a v2 (padrão sem o header) — a v2 será desativada um dia,
  e aí o padrão vira 3 na mesma rota.
- ⚠️ **Desde 14/11, consentimento REJECTED/EXPIRED/REVOKED BLOQUEIA os dados**
  (403 `CONSENT_INACTIVE` nas rotas do consentimento, 404 nas diretas) e eles
  são APAGADOS 6 dias depois. Pendente de autorização expira em 1 hora.
- `counterparty` perdeu `website_url`/`logo_url` (02/10) — não usamos.

### `GET /consents/{id}/resources` — quem responde "por que faltou dado"

O consentimento avisa `PARTIALLY_UNAVAILABLE_RESOURCES` mas **não diz QUAL**
recurso. Esta rota diz: `type` + `status` de cada um, consultando a Celcoin **em
tempo real**. Exposta em `/api/admin/of-debug` como `resources`, em todo foco
(é uma chamada só). Cliente: `polpCelcoin.listarResources`.

- ⚠️ `TEMPORARILY_UNAVAILABLE` **não é erro permanente** — a doc manda fazer
  retry/polling antes de avisar o usuário. Só `UNAVAILABLE` é encerramento.
- Só funciona com o consentimento em `AUTHORISED`.

### Dois achados do changelog que ainda não exploramos

- ⚠️ **`bill_forecast_date` (AAAA-MM), desde 19/08/2026** — o mês de faturamento
  informado pelo EMISSOR, "sempre preenchido, inclusive para parcelas futuras e
  lançamentos agendados". É exatamente o que `cicloFatura` + `parcelasPrevistas`
  + `pertenceAFatura` reconstroem na mão. **Não usamos ainda** — vale medir
  contra a nossa reconstrução antes de trocar.
  - ⚠️ **MEDIDO em 30/10/2026: NÃO trocar.** Contra 381 faturas publicadas
    (jun–out, 108 cartões), o `forecast` ficou mais perto do total do banco em
    **81** e a nossa reconstrução em **93**. E o MÊS não tem convenção única:
    nas linhas já faturadas, 3.282 trazem o mês da fatura e **2.769 o mês
    ANTERIOR** (cada emissor faz de um jeito). Script de medição na conversa de
    30/10. Onde ele ajuda: confirmar um caso pontual (o Robert, abaixo).
- ⚠️ **Data corrigida à mão ERRADA também desloca a fatura.** Cartão do MP do
  Robert com `datas_manuais` 29/4 enquanto o banco publica TODA fatura com 2/7:
  compras que o banco já faturou em outubro entravam em novembro. Medido em
  30/10: 25 cartões com `datas_manuais`, vários divergindo das datas
  publicadas — conferir `of_faturas` antes de investigar "valor errado".
  O 29/4 ERA o ciclo dele até abril/2026; desde maio o MP fecha 2 e vence 7
  (6 faturas seguidas). Corrigido em 30/10 com autorização do dono (2/7,
  `datas_manuais=false`): R$ 1.204,57 → R$ 966,49, e R$ 986,27 quando o MP
  lançar a parcela de 29/10.
  - ⚠️ **Latente:** o sync grava a MODA de TODAS as faturas conhecidas. Cartão
    que mudou de ciclo fica com o ciclo VELHO até as faturas novas virarem
    maioria (no Robert: 6 × 5). Não corrigido.
- ⚠️ **A trava "limite usado não é fatura" exige a coluna `of_limite_usado`.**
  Cinco chamadores de `valorExibido` não a liam (modal Pagar fatura, fatura no
  zap, Agenda, Oráculo, "o que tenho pra pagar") e exibiam o limite usado.
  Hoje `valorExibido` lê a coluna sozinho quando falta (`eval:fatura-vista` §12).
- ⚠️ **`bill_post_date` NUNCA é null**: vem a sentinela `"0001-01-01"` quando
  ainda não há lançamento. Conferido: `dataDaFatura` a neutraliza por acaso (o
  `delta > 7` dá 739.859 dias e cai na data da compra). Quem for usar o campo
  direto **precisa** tratar a sentinela.

### O que os docs corrigiram das nossas suposições

| Suposição que estava no código | O que o doc diz |
|---|---|
| `/installments` não traz a data da compra | **Traz `purchasedAt`** (não documentado, mas vem no payload) |
| `paidInstallments` = quantas parcelas vieram | **É o MAIOR `charge_identificator` observado** — com histórico truncado vem 3 com uma ocorrência só |
| `occurrences` é só contagem | São os **IDs das transações**, ordenados por `charge_identificator` |
| `available_amount` pode incluir a aplicação | **Não inclui** cheque especial, investimentos automáticos nem reservas |
| — | `GET /bills/{bill}/transactions` lista as transações **de uma fatura específica** (ainda não usamos) |
| — | `simulated_bill_total_amount` = "soma dos débitos **sem fatura** no ciclo atual, após o último `bill_closing_date`, até +31 dias" |

## A fatura divergente NÃO era erro de cálculo (ago/2026)

Relato: fatura do Mercado Pago **R$ 1.596,17** no banco × **R$ 1.319,66** na
Sora, depois de meses de divergências em vários clientes.

Medido com o payload **VIVO** da API (`/api/admin/of-debug`):

```
descrição      charge   data crua    → data que o sync calcula
CHINOCA         1/3     2026-06-20     2026-06-20
CHINOCA         2/3     2026-06-20     2026-07-20   ✓
CHINOCA         3/3     2026-06-20     2026-08-20   ✓
PayU *ADI       2/2     2026-07-14     2026-08-13   ✓
JIM.COM PROSED  2/2     2026-08-03     2026-09-03   ✓
```

**Tudo certo.** O emissor manda TODAS as parcelas com a data da COMPRA, e
`normalizeTxCartao` já as desloca pra compra + (N−1) meses usando
`charge_identificator`/`charge_number`.

- ⚠️ **O QUE FALHAVA: o histórico nunca era reescrito.** Essas linhas já
  existiam no banco com a data da compra (importadas antes desse cálculo), e
  `inserirTransacoes` dedupa por `of_tx_id` — a data certa nunca chegava à
  tabela. A fatura da compra ficava inflada e as seguintes vazias, **para
  sempre**. `reconciliarParcelas()` fecha isso.
- ⚠️ É **exceção estreita** à regra "o sync nunca reescreve linha existente":
  a regra protege a **categoria** corrigida à mão. Aqui só `data`, `pago` e os
  campos de parcela são tocados.
- ⚠️ **LIÇÃO DE MEDIÇÃO:** cheguei a construir uma redistribuição por
  `occurrences` inteira porque medi "8 dos 29 cartões não recebem marcador" —
  **medido no NOSSO BANCO**, que reflete linhas antigas, não a API. Na API o
  marcador vem. Medir o sintoma no lugar da origem gerou código de risco pra
  um problema inexistente (removido).
- Travado em `npm run eval:reconciliar-parcelas` (payload real do cartão).

## Fatura: pagamento do banco e parcelas a vencer (ago/2026)

Duas metades do mesmo relato ("o card do cartão continua completamente bugado").

**1. O pagamento vinha e não contava.** O sync JÁ importava o pagamento da
fatura como transação (`Recebimento` + `transferencia`, categoria Fatura), mas
nada chegava em **`pagamentos_fatura`** — a tabela de onde sai
`restante = fatura − pago`. Então `pago = 0` pra sempre e a fatura nunca ficava
quitada. `faturaRollover.registrarPagamentosDoOF` fecha isso no fim do laço de
cartões do `polpCelcoinSync`.
- **Competência = vencimento MAIS PRÓXIMO da data do pagamento**
  (`competenciaDoPagamento`), mesma ideia do `vencimentoCoberto` das dívidas:
  pagar 12/07 quita a que vence 13/07; pagar 20/07 quita **a mesma**, atrasado,
  não a de agosto. Escolher "a próxima a vencer" jogaria todo atraso pra frente.
- **Idempotente por `transacao_id`** (o sync roda todo dia) e tolerante: falha
  aqui não derruba o sync. **Sem `dia_vencimento` não grava** — sem ciclo o
  "mais próximo" compara com o último dia do mês e erra a fatura.
- **Raio de impacto medido antes de ligar:** 113 cartões (7 de OF) → 39
  pagamentos registrados em 5 cartões e **1 único cartão** muda de
  comportamento na tela.
- ⚠️ **Só encerra a fatura o pagamento feito DEPOIS do fechamento**
  (`quitadaDepoisDoFechamento`). No Mercado Pago é comum abater a fatura em curso
  aos poucos — medido nesta conta: fatura de agosto R$ 2.804,28, abatida em
  R$ 2.243,60 no dia 03 (fechando dia 08), e o banco passou a publicar
  R$ 560,68. Ela seguia **aberta**; quem a encerrou foi o pagamento de R$ 565,68
  no dia 09. Contar o abatimento como quitação dava fatura "paga" de pé.
- **Pulo pra fatura seguinte é decisão de TELA** (`DetalhesCartaoModal`): abre em
  `offsetMes = 1` quando o servidor diz `fechada && quitada`. `competenciaAtual`
  (eval de 1313 casos) fica intocada.
- ⚠️ **Não deslocar a fatura "atual" pra frente.** Já tentei: assumi que o valor
  do banco era da fatura NOVA e abri o modal na seguinte. É o contrário — o
  `simulated_bill_total_amount` é o saldo da fatura que **fechou**, e o
  deslocamento jogou o valor dela por cima da fatura em curso. A única regra é
  "fechou E foi paga".

**2. Parcelas que só o banco conhece.** A fatura de setembro saía **R$ 282,27**
onde o app mostrava **R$ 558,78** — faltavam Prosed 79,86 + PayU Adidas 139,99 +
Chinoca 56,66. O Mercado Pago manda parcela **sem o marcador "N/M"**, e é dele
que a redistribuição do sync depende: a 2ª parcela nunca vira transação, só
existe no endpoint `parcelamentos`. `services/parcelasPrevistas.js` +
migration **116**.
- **NÃO vira transação.** É projeção: apagada e regravada a cada sync. (Já
  existiu uma `sql/078` só pra limpar parcela futura importada como gasto.)
- **Dedup por INSTANTE DA COMPRA** (ao segundo) + nº de parcelas + valor ±R$1.
  A Polp manda a mesma compra duas vezes com descrição e 1 centavo diferentes
  (`JIM.COM PROSED ES` 79,86 × `JIM.COM PROSED ESPECIALID` 79,87) — casar por
  descrição devolvia **zero** duplicatas justamente aí.
- **Guiada por DATA, nunca por `paidInstallments`** (a Polp erra: o Chinoca vinha
  "3 de 3 pagas" com uma por vencer).
- ⚠️ **`jaEhTransacao` impede a contagem em dobro**: cartão que manda "N/M"
  (Nubank) já tem a parcela futura lançada — projetar por cima faria a fatura
  sair MAIOR que a do banco, o inverso do bug de origem.
- **Só competência FUTURA.** No ciclo em curso a compra já chegou pelo extrato.
- **Pode dar 1 centavo a mais por compra**: a API informa a parcela NOMINAL e o
  banco arredonda na ÚLTIMA. Por isso a tela rotula "Previstas pelo banco" e diz
  que aproxima — inventar a diferença seria pior.
- Travado em `npm run eval:parcelas-previstas` e `npm run eval:pagamento-fatura`.
- ⚠️ **O LOTE DO SYNC NÃO BASTA pro `jaEhTransacao` (corrigido 27/11/2026).** O
  sync pede só o que tem DATA DE COMPRA nos últimos 90 dias e o emissor manda
  toda parcela com a data da compra: compra parcelada mais velha some do lote e
  a parcela JÁ GRAVADA era projetada de novo (786 linhas, R$ 104.974, 28
  grupos). Hoje as parcelas gravadas do cartão entram na conferência (§7).

### ✅ Fatura aberta CONFERIDA PELO LIMITE (27/11/2026) — `services/marcaDoBanco.js`

Resolve o Nubank e o Mercado Pago do relato do Breno. No sync (depois das
parcelas previstas, lendo o BANCO DE DADOS), a fatura aberta passa a ser a
MARCAÇÃO do emissor (`of_bill_forecast`, linhas sem `bill_id`, pagamento fora)
**só quando** marcação aberta + o que ele marcou pra depois = `used_amount` de
ALGUMA linha de limite, **ao centavo** (< R$ 0,005). Grava só `wallets.saldo`.
Interruptor `OF_FATURA_CONFERIDA=0`. `eval:fatura-conferida` (25, 12/13 — a
viva é equivalente e morre no `eval:medicao-fatura`).
- ⚠️ **A competência é a do SIMULADO** (`competenciaDoSimulado`: a fatura
  SEGUINTE à última publicada), a mesma em que o `faturaVista` mostra o saldo.
  A 1ª versão usou a "atual", que entre o fechamento e o vencimento é a fatura
  JÁ FECHADA: em 1 cartão (Itaú) gravou o valor da fechada (222,54) no saldo da
  aberta (a tela foi de 29,90 pra 222,54). Corrigido no mesmo dia e o saldo
  restaurado. LIÇÃO: ao gravar `wallets.saldo`, simular a tela na competência
  em que ELE aparece, não na "atual".
- ⚠️ **A culpa do MP é meio da Polp:** pela fórmula documentada do
  `unbilled_amount` ("bill_post_date posterior a bill_closing_date + 1 mês"),
  parcela futura — que a própria doc diz vir com `bill_post_date "0001-01-01"`
  — NUNCA entra. Vem 0 e `used − 0` exibia o limite usado com parcelas de
  jan/fev. O Nubank manda data real nas futuras, por isso lá funcionava.
- Medido antes (valor de TELA com `statusFatura` + `valorExibido`): 4 cartões
  mudam — Nubank do relato 500,36 → 586,80, MP 1.995,42 → 1.531,01 (os valores
  do app do banco), Itaú Click 367,80 → 112,30 (somava 10 parcelas futuras),
  Nubank 1.871,90 → 1.795,23 (compra lançada depois do fechamento). Os demais
  não mudam. A medição (207) confere contra as faturas publicadas.

### ✅ Data TRAVADA (migration 208) + correção do PicPay do Breno (27/11/2026)

`transacoes.data_travada`: a reconciliação de parcelas (`patchReconciliacaoParcela`)
NÃO reescreve linha travada; leitura tolerante (sem a 208, como antes). Existe
pra correção pontual a partir do dado do banco. Primeiro uso: as parcelas 3–6
do Airbnb ESTORNADO no PicPay do Breno voltaram pra 24/09 (lançamento do banco,
fatura de outubro, junto do estorno de R$ 2.553,54) — fatura de dezembro
1.120,71 → 695,12; a 208 já as trava. Cópia de antes na pasta temporária da
sessão (`backup-picpay-breno-*.json`). `eval:reconciliar-parcelas` §7.

### Fatura divergente do Breno (27/11/2026) — o que foi MEDIDO e NÃO corrigido (de propósito)

Nubank R$ 500 × 586, Mercado Pago 1.995 × 1.500, PicPay 1.653 × 650. Os três
eram NOSSOS (a Polp mandou tudo coerente). A contagem em dobro (acima) foi
corrigida. As duas correções seguintes foram MEDIDAS com dado vivo de todos os
81 cartões com conexão (616 faturas fechadas × total publicado, funções reais) e
**REJEITADAS — as duas pioram o cálculo**. Não tentar de novo sem fato novo:
- ⚠️ **"Levar a parcela pra fatura que o banco indica (`bill_id`)" — NÃO.** O
  `bill_id` de PARCELA não é confiável: Santander, Bradesco, Inter, MP, Itaú e
  parte do Nubank carimbam em TODAS as parcelas o `bill_id`/`bill_post_date`
  da COMPRA, e cobram mês a mês (os totais publicados provam). As linhas que o
  banco liga a uma fatura só somam o total publicado em 85/118 faturas do
  Nubank, 8/61 do Santander, 6/42 do Itaú, ~0 no C6/Inter/Bradesco. Toda
  versão testada (qualquer direção, só puxar pra trás, 2+ meses, cobrança em
  bloco, só com estorno na mesma fatura, só estorno 7+ dias depois) estraga
  fatura certa de outro cliente (melhor caso: 20 melhoram × 7 pioram).
  ⚠️ **O "ESTORNO" do valor da compra no DIA da compra é o MECANISMO DO
  PARCELAMENTO** (o banco estorna o à vista e põe as parcelas), não devolução —
  é o que derruba a regra "tem estorno, então foi cancelada". O caso do Breno
  (Airbnb estornado 32 dias depois, parcelas 2–6 lançadas de uma vez) é real,
  mas não há sinal que o separe com segurança.
- ⚠️ **"Régua do limite pelas faturas recentes" (MP) — NÃO.** Mudaria só o MP
  do Breno, e a tela iria de R$ 1.995,42 pra **R$ 48,63** (banco: ~1.531): com
  `of_limite_usado` gravado o `simuladoEhOLimiteUsado` dispara e a tela cai na
  soma do ciclo do BANCO DE DADOS, que no MP sai quase zerada (pagamento
  gravado como "Outros" + o empurra-pra-frente do `separarEmpurradas`). A
  medição pela API dizia "melhora" — LIÇÃO: simular o valor de TELA com
  `statusFatura` + `valorExibido` lendo o banco, nunca só a API.
- ⚠️ **Pagamento de fatura com categoria ≠ "Fatura" ABATE a soma do ciclo**
  (`valorNaFatura`: Recebimento + transferência + categoria ≠ Fatura = crédito).
  Medido: 19 linhas, R$ 31,5 mil, 5 grupos (regra de categoria do cliente,
  "Outros", e o "PAGTO.BOLETO" da Caixa virando Reembolso). Não corrigido.
- ⚠️ **Nubank tem uma 2ª linha "OUTROS"** (R$ 86,44, teto = usado) fora do
  `LIMITE_CREDITO_TOTAL`; a fatura do banco = 917,42 − 330,62 (unbilled).
- ⚠️ **`of_bill_forecast` da fatura ABERTA acerta os 3 do Breno ao centavo, mas
  NÃO serve pra todos:** medido nos 109 cartões Celcoin, discorda da tela em 84
  e muitos emissores (C6, Bradesco, Santander, BB) não marcam a fatura aberta
  assim. Só por emissor, com valor do app do banco pra conferir.
- **MEDIÇÃO EM CURSO (migration 207, desde 27/11/2026)** — é ela que decide se a
  marcação vira o valor da tela POR BANCO. O JOB 1V (23h30 SP) grava em
  `medicao_fatura_aberta`, por cartão com conexão viva, o valor da tela
  (`faturasDoGrupo`) e o da marcação (`services/medicaoFaturaAberta.js`,
  `eval:medicao-fatura`). Ler o resultado:
  `GET /api/open-finance/diag-medicao?key=<API_SECRET_TOKEN>` — por banco,
  quantas faturas publicadas cada um acertou (±R$ 1) e quem chegou mais perto,
  usando o último retrato ATÉ o fechamento. `&fotografar=1` tira um retrato na
  hora. Só mede: nada na tela lê a tabela. As faturas de dezembro fecham entre
  01 e 12/12 e o banco publica em até ~2 dias. Ensaio com dados reais: 81
  cartões, 0 falhas, ~1 min.

**3. Quem decide o VALOR exibido: `services/faturaVista.js`** — fonte única das
duas rotas de fatura (`/fatura/status` e `/faturas`) e do feed da agenda, que
antes decidiam cada uma a sua e faziam as telas divergirem no mesmo cartão.
Ordem de prioridade, do mais confiável pro menos:
1. **Fatura PUBLICADA pelo banco** (`of_faturas`, migration 118) — a verdade.
   `bill_total_amount − payments[]`, o número que o cliente vê no app do banco.
2. **SIMULADA** (`simulated_bill_total_amount`, chega em `wallets.saldo`) —
   pro ciclo que o emissor ainda não publicou. ⚠️ Já vem **líquido de
   pagamentos** (não descontar `pago` de novo).
3. **Soma do ciclo + parcelas previstas** (migration 116) — fallback pra fatura
   que ninguém publicou nem simulou. Medido: 282,27 + 276,51 = **558,78**.
4. **Cartão manual → `fatura − pago`**, como sempre.

## Pagamento da fatura: CADA BANCO TEM A SUA FRASE (ago/2026)

Continuação direta da migration **119** (Nubank, "Pagamento recebido"). O
relato era *"o saldo/fatura não bate"*; o diagnóstico mostrou as duas faturas
de agosto do cliente **integralmente em aberto** (R$ 2.753,80 + R$ 13.123,09)
mesmo tendo sido pagas por débito automático.

- **Causa:** nenhuma dessas frases contém a palavra "fatura", então
  `ehPagamentoFaturaDescricao` não casa — de propósito, pra "pagamento pix"
  numa CONTA não virar transferência. A linha caía em `creditoAjuste` →
  categoria **Reembolso** → e passava a **ABATER** a fatura. E, por não ter
  categoria Fatura, nunca chegava em `pagamentos_fatura` (é o filtro de
  `registrarPagamentosDoOF`), então `pago` ficava 0 pra sempre.
- **Medido na base** (1.037 créditos em carteira de cartão, 36 como Reembolso):
  **12 são pagamento de fatura**, e a prova é que o valor **BATE com o total de
  uma fatura publicada pelo banco** —
  `PAGAMENTO DEBITO AUTOMATICO` (Itaú) 4x R$ 30.384,92 · `Obrigado pelo
  pagamento` (Visa Infinite) 3x R$ 2.188,71 · `Pagamento com saldo` (Itaú
  Click) 3x R$ 917,77 · `PAGAMENTO ON LINE` (Gold) 1x R$ 2.024,90.
- ⚠️ **A armadilha que define o formato da regra:** `PAGAMENTO CASHBACK TAG`
  (R$ 5,00 todo mês num cartão da base) tem a palavra "pagamento" e **NÃO é
  quitação** — é cashback, consumo que voltou, e tem de continuar **abatendo**.
  Procurar "pagamento" solto subiria a fatura desse cliente R$ 5,00 por mês do
  nada. Por isso a regra é de **FRASES INTEIRAS**, com o cashback barrado.
- **Escopo:** só crédito, só com `of_tx_id`, só em carteira tipo Crédito. Em
  DÉBITO a mesma frase segue sendo gasto. Migration **127** corrige o histórico
  (o sync nunca reescreve linha existente).
- Travado em `eval:pagamento-fatura` §4C.

## Cotação: o Yahoo RECUSA o IP do Render (out/2026) — `BRAPI_TOKEN`

Relato de cliente premium: *"ainda não está funcionando"* depois de a feature de
lançar lucro ter entrado. Perdi uma rodada inteira testando a função — e ela
passava, sempre. **O defeito não estava no código, estava na MÁQUINA.**

Medido com `GET /api/investimentos/diag-cotacao?key=<API_SECRET_TOKEN>`, que roda
DENTRO do Render:

```
Yahoo pela lib ...  429 "Failed to get crumb, status 429"  em 391ms
Yahoo cru .......   429 "Too Many Requests"                em  57ms
brapi ...........   200 · PETR4 R$ 54,33                   em 170ms
```

- ⚠️ **O 429 EM 57ms É A PROVA.** Limite de volume chega depois de muitas
  chamadas; recusa em 57ms, na primeira, é **bloqueio de faixa de IP** — o Yahoo
  barra nuvem, e o Render é nuvem. O recurso estava morto em produção para
  **todos** os usuários (busca de ativo, cadastro, "Atualizar cotações" e o cron
  das 03:00) enquanto passava em qualquer teste local.
- ⚠️ **A LIÇÃO É DE MEDIÇÃO, e é a mesma do `pg_stat_statements`:** teste de
  função não substitui teste de CAMINHO, e teste na máquina errada não é
  medição. O `eval:cotacao-caminho` existe por isso — ele intercepta
  `yahoo-finance2` e o `fetch` e trava QUEM é chamado, não só a conta.
- **`services/cotacaoBrapi.js`** é a fonte da B3. O **Yahoo FICA** como
  alternativa: é a única fonte de ativo de fora da B3, e volta sozinho, sem
  deploy, quando o bloqueio passar.
- ⚠️ **A BUSCA DE TICKER ESTAVA NO MESMO BARCO** (`yahooFinance.search`) — é o
  mesmo 429, recusa de IP e não de endpoint. Sem ela o cliente não consegue nem
  **achar** o papel pra cadastrar; o campo de digitar o ticker à mão, que
  adicionamos antes, era remendo de sintoma.
- ⚠️ **A busca devolve o ticker COM `.SA`**, de propósito: é o formato que os
  ~700 investimentos da base já usam (padrão Yahoo). Devolver `PETR4` puro
  criaria uma segunda grafia do mesmo papel, e aí o mesmo ativo teria duas
  linhas que nunca se reconhecem. (Já há ticker gravado sem o sufixo —
  `ehTickerBR` aceita os dois.)
- ⚠️ **CONTRA 429 NÃO SE INSISTE.** O retry de 3 tentativas nasceu pra soluço de
  rede, que passa; bloqueio não passa em 300ms. Insistir gastava 1,2s do usuário
  **parado na tela** esperando o preço e batia três vezes na porta de quem já nos
  recusou. `ehBloqueio` separa os dois, e erro de rede comum **segue** com as 3
  tentativas — travado no eval, porque estreitar demais a guarda mataria o retry
  que resolveu um relato real.
- ⚠️ **`ehBloqueio` lê a MENSAGEM, não só o status:** o erro real é
  `Failed to get crumb, status 429` e `err.response` chega **indefinido** (o 429
  aconteceu na etapa do crumb, dentro da lib). Olhar só `err.response.status`
  deixaria passar justamente o caso que motivou tudo isso.
- ⚠️ **`bloqueio_ip` responde "falhou agora, tente de novo", NUNCA "este ativo
  não tem cotação".** O papel tem; quem recusou foi o provedor. A segunda frase
  mentiria sobre o ativo e mandaria o cliente preencher à mão para sempre.
- ⚠️ **O eval novo achou um REGEX CORROMPIDO** no `ehBloqueio`: o `\b` não
  sobreviveu às camadas de escape e virou um **byte de backspace** no arquivo —
  que o motor de regex aceita como literal, então o `429` nunca casava e nada
  acusava. Mesma família dos regexes quebrados do `ExtratoFuturo`. Hoje a
  checagem é `/(^|[^0-9])(429|403)([^0-9]|$)/`, **sem uma barra invertida**.

### ⚠️ `BRAPI_TOKEN` NÃO É OPCIONAL — medido: 58% da base depende dele

O grátis da brapi atende **só ação simples** (4 letras + 1 dígito). Medido nos
194 investimentos com ticker da base, em 07/10/2026:

```
da B3 ......... 180
  ação ........  75   R$ 161.471,76   funciona SEM token
  FII/ETF/BDR .. 105   R$ 119.738,39   PRECISA do token
de fora .......  14   Yahoo (429 hoje) — token não resolve
```

Conferido um a um contra a API viva: **FII (XPML11, TRXF11, MXRF11), ETF
(BOVA11, SMAL11), BDR (AAPL34, MELI34) e até UNIT de banco (SANB11, BPAC11,
TAEE11) voltam todos `MISSING_TOKEN`.** Não é só FII — é tudo que não é ação
simples, e é **mais da metade** da base.

- **Onde entra:** `BRAPI_TOKEN` no Render → serviço → Environment. A chave sai
  de brapi.dev (criar conta → painel). Sem ela o serviço funciona pela metade —
  melhor que zero, mas não é o estado final.
- ⚠️ **Sem token o motivo vira `bloqueio_ip`**, não "sem cotação": a brapi
  recusa e a chamada cai no Yahoo, que dá 429. É confuso de ler no log, e é por
  isso que `MISSING_TOKEN` é **logado à parte** em `cotacoes.js` — senão a falta
  de configuração vira "não achei a cotação" na cara do cliente e ninguém
  descobre.
- **Fora de alcance (não é o token):** cripto por nome (`BITCOIN`, `PEPE` — a
  aba tem caminho próprio pela CoinGecko) e os códigos de CRI/debênture que o
  Open Finance traz (`BRXPLGD08M14`), que nenhum dos dois provedores cota.

### Cripto: a CoinGecko também recusa o Render → Mercado Bitcoin

Achado **testando** a correção da brapi, simulando o botão "Atualizar cotações"
nas 21 contas com ativo cotável. As 8 posições de Cripto da base **nunca**
atualizavam, e três exibiam número absurdo de uma atualização parcial antiga:

```
Ethereum   R$     0,45   com R$   452,20 aportados
Bitcoin    R$     2,31   com R$ 4.200,00 aportados
Pepe       valor = aportado, nunca mexeu
```

⚠️ **NÃO SE ESCOLHE FONTE PELA REPUTAÇÃO.** Sondando cinco fontes gratuitas
**de dentro do Render**, de uma vez — o único jeito de escolher sem adivinhar:

```
CoinGecko ........  429  "You've exceeded the Rate Limit"
brapi (cripto) ...  403  "requer o plano Startup (R$ 119,99/mês)"
Binance ..........  451  "restricted location"   (a região do Render)
CoinCap ..........  fetch failed (a API saiu do ar)
Mercado Bitcoin ..  200  BTC R$ 419.000 · ETH R$ 12.935 · PEPE R$ 0,0000205
```

A CoinGecko é a melhor API de cripto que existe e nos recusa; a Binance é a
maior corretora do mundo e bloqueia a região. Quem decide é **quem responde 200
deste IP** — e foi a corretora brasileira, que de quebra cota em **real nativo**,
sem passar por câmbio.

- **`services/cotacaoCripto.js`** + cascata `FONTES_CRIPTO` em `cotacoes.js`,
  mesmo desenho do `FONTES_CAMBIO`. ⚠️ **A CoinGecko fica PRIMEIRO** mesmo
  recusando: cobre muito mais moeda e volta sozinha quando o limite passa
  (medido: ela alterna entre 200 e 429 ao longo do dia).
- ⚠️ **Preço tem de ser número POSITIVO pra valer**; 0 ou `null` segue pra
  próxima fonte. "Esta moeda não vale nada" iria direto pro patrimônio.
- ⚠️ **O ticker de cripto na base é o id da CoinGecko** (`bitcoin`, `ethereum`,
  `pepe`) — foi dela que a busca sempre veio. A corretora usa a **sigla**
  (`BTC`), então sem traduzir toda chamada daria 404. Mapa curto + palpite "já é
  a sigla", que resolve a posição gravada como `BTC`. Lista longa de moedas
  envelhece mal (lição da lista de ETFs).
- ⚠️ **`"Bitcoin - NuBanck"` existe no campo `nome` e não pode virar chamada de
  API** — o palpite só aceita 2 a 10 caracteres alfanuméricos.
- ⚠️ **404 é RESPOSTA** (`COIN_NOT_FOUND`), não falha: tratar como erro de rede
  faria tentar pra sempre uma moeda que a corretora nunca vai listar. E resposta
  de **erro com corpo válido** (500 com cara de ticker) **não** vira preço.
- **Busca de cripto segue quebrada** quando a CoinGecko recusa (`listarCriptos`
  usa `/coins/list`). **Não corrigido de propósito:** a lista v4 do Mercado
  Bitcoin devolve centenas de recebíveis tokenizados (`CONSRC23-BRL`,
  `FGTS06-BRL`) junto das moedas, e não há campo que os separe — a busca ficaria
  pior que vazia. Só afeta **adicionar** cripto nova, não as posições existentes.
- `eval:cotacao-cripto` (10 seções, 16/16 mutações mortas).

### O estado final, medido nas 21 contas (07/10/2026)

Simulando a rota real de dentro do Render, **sem gravar nada**
(`diag-cotacao?simular=<email>`):

```
161 posições cotaram
 26 não cotaram  →  25 são LINHAS VAZIAS (quantidade 0, R$ 0,00)
                    1 tem dinheiro: MELI
```

As 25 vazias são 18 **direitos de subscrição** (`MXRF12`, `HGLG12`, `ABCB2`…,
expirados), 6 **códigos de CRI/debênture** que o Open Finance importa
(`BRXPLGD08M14`) e 1 **ticker renomeado** (`CVBI11` virou `PCIP11`; a posição
real de 25 cotas está no código novo e cota R$ 78,45). Nenhuma delas é cotável
em lugar nenhum, e nenhuma tem valor a perder.

⚠️ **A única lacuna com dinheiro é ATIVO INTERNACIONAL.** `MELI` (40 cotas) não
casa com `ehTickerBR` (sem dígito no fim), então vai pro Yahoo — que está
bloqueado. A brapi não cobre bolsa de fora no plano atual. Resolver exige um
**terceiro provedor pra ação estrangeira**, medido de dentro do Render antes de
escolher; é decisão de produto, não aritmética.

**Tempo:** o maior grupo (44 posições) sai em **5,5s**, contra os ~23s que teria
sem o disjuntor.

**Diagnóstico:** `GET /api/investimentos/diag-cotacao?key=<API_SECRET_TOKEN>&ticker=X&q=termo`
mede numa chamada só, de dentro do Render: o **fluxo real** (o número que o
cliente vê), a busca, a brapi, o Yahoo pela lib e o Yahoo cru. Tem mais dois
modos, e os três encerraram um caso cada:

- **`&simular=<email>`** roda a MESMA cadeia da rota de "Atualizar cotações"
  (lê os investimentos do grupo → cotação → câmbio → calcula o valor) e devolve
  o número **sem gravar uma linha**. ⚠️ É o que distingue *"a função responde"*
  de *"o recurso funciona"* — e o jeito de provar o botão **sem entrar na conta
  de um cliente**, que é o que um JWT de usuário exigiria.
- **`&cripto=bitcoin,ethereum`** compara a cotação pela Sora com a CoinGecko
  crua e sonda cinco fontes gratuitas de cripto. Foi ela que mostrou que a
  CoinGecko também nos recusa.

⚠️ **Use SEMPRE um destes antes de concluir qualquer coisa sobre cotação.** As
três causas desta rodada (Yahoo, token da brapi, CoinGecko) eram INVISÍVEIS
localmente e nenhuma estava no nosso código.

## Investimento não salvava — CHECK de `tipo` + erro engolido (ago/2026)

Relato de cliente premium: *"tentei incluir valores nos investimentos, porém
não está salvando e atualizando"* — patrimônio R$ 0,00 com a conta saudável
(626 transações, 2 conexões OF ativas). **Nada a ver com Open Finance.**

- **Causa raiz:** a constraint `investimentos_tipo_check` rejeitava **5 dos 13
  tipos** que o modal oferece. Medido inserindo um de cada: passam Ações, FIIs,
  ETFs, Cripto, Tesouro Direto, Previdência, Imóveis e Caixa; **falham CDB,
  Renda Fixa, Fundos, Reserva e Negócio**. Prova de que nunca funcionou: a base
  inteira só tem 5 tipos distintos em 36 investimentos. Migration **121**.
- ⚠️ **Por que ninguém viu:** a rota fazia `const { data } = await
  ...insert()` e respondia `res.json(data)` — **sem ler o `error`**. Falha =
  `data` null = **200 OK com null**, e o painel fechava o modal achando que
  salvou. Corrigido no POST e no PUT (que tinha o mesmo defeito).
- ⚠️ **ISSO TAMBÉM EXPLICA O OPEN FINANCE:** `tipoInvestimento` classifica renda
  fixa bancária como **CDB**, crédito privado como **Renda Fixa** e fundos como
  **Fundos** — os três barrados. O "só apareceu renda variável na base" que eu
  havia registrado como *"pode ser ausência real de dado"* **não era**: era a
  constraint recusando o insert.
- **Bônus:** o modal já mandava `is_reserva_emergencia`, `taxa_anual`,
  `data_vencimento`, `indexador` e `percentual_indexador`, e a rota
  **descartava os 5**. Agora são gravados (o primeiro é o que faz o tipo
  "Reserva" contar na aba de reserva de emergência).
- **Mesma família do `users_plano_check`** (memória
  `project-plano-check-constraint`): valor novo na aplicação tem de entrar no
  CHECK, senão a gravação falha calada. A lista da 121 espelha `TIPOS` em
  `NovoInvestimentoModal.tsx` — mexeu num, mexa no outro.

## Conexão de banco ALÉM do direito: avisa e dá 2 dias (out/2026)

Relato do cliente vitalício (`tfsm89@gmail.com`): *"às vezes ele cancelou o
pagamento do Open Finance"*. Era isso — e o buraco é muito maior que o caso dele.

⚠️ **A FRANQUIA SÓ ERA CHECADA AO CONECTAR.** Depois disso nada reavaliava:
cancelar a assinatura da conexão avulsa zera `of_conexoes_pagas` (webhook do
Stripe), cair pra `inativo` zera a franquia — e as conexões seguiam **vivas e
cobradas pela Polp**, sem nada dizer isso em lugar nenhum.

**Medido com o CÓDIGO REAL** (`acessoOpenFinance` + `estadoExcedente`, nunca uma
regra paralela) em 02/10/2026, 79 conexões / 43 usuários:

```
10 contas usando 20 conexões além do direito
  davidmquinlan@mac.com    VITALICIO  lim=0  usando=5   EXCEDE 5  (5 vivas)
  edipolima7@gmail.com     premium    lim=3  usando=6   EXCEDE 3  (2 mortas + 1 viva)
  andremanzotti@gmail.com  inativo    lim=0  usando=3   EXCEDE 3
  fernanda@vitamed…        inativo    lim=0  usando=2   EXCEDE 2  (as DUAS mortas)
  gilbertojun@gmail.com    VITALICIO  lim=0  usando=2   EXCEDE 2
  … e mais 5 com 1 cada
5 das 20 são conexões MORTAS — custo puro, ninguém perde acesso a nada
```

⚠️ **Um dos 10 é PREMIUM PAGANTE** (6 conexões, direito a 3): o único que perde
conexão **viva** estando em dia com a mensalidade. Vitalício tem franquia **zero**
por decisão (pagou uma vez; cada conexão é mensalidade nossa no agregador).

**A regra (decisão do dono): AVISAR E DAR 48h, nunca cortar na hora.**

| Peça | Papel |
|---|---|
| `services/excedenteConexoes.js` | **aritmética canônica** — estado, prazo e QUAL conexão sai. `eval:excedente-conexoes` |
| `services/desconectarConexao.js` | **fonte única** do desconectar (rota + cron) |
| **JOB 1R** (`jobs/index.js`, ~10:00 SP) | grava o marco, avisa no WhatsApp, e depois de 48h corta. `eval:excedente-cron` (ponta a ponta) |
| `GET /openfinance/conexoes` → `cobertura` | o que a tela exibe. `eval:cobertura-rota` |
| `components/open-finance/AvisoCobertura.tsx` | o aviso com prazo, nomeando os bancos |
| `sql/179_of_excedente.sql` | `of_excedente_desde` + `of_excedente_avisado` |

- ⚠️ **SEM DADO NÃO SE AFIRMA NADA.** Limite não lido, lista de conexões ausente
  ou `select` que erra ⇒ `estado: 'indefinido'`, e **nada é desligado**. É esta
  linha que impede um soluço de rede de cortar o banco de um pagante. Travado em
  7 variações no eval.
- ⚠️ **O PRAZO NUNCA É RETROATIVO.** Conexão excedente há um ano ainda recebe os
  48h inteiros a partir do **primeiro aviso gravado** — é por isso que o marco
  mora numa coluna e não é derivado de `created_at`. O marco é gravado **ANTES**
  de avisar: gravando depois, uma falha de envio reiniciaria o relógio todo dia
  e o prazo nunca venceria.
- ⚠️ **MORTA SAI ANTES DE VIVA.** Conexão que não autoriza/não sincroniza é custo
  puro e desligá-la pode resolver o excedente **sem ninguém perder nada** (foi o
  caso de 2 das 10 contas). Entre duas do mesmo estado sai a **mais nova** —
  quem conectou primeiro vinha usando aquele banco há mais tempo.
- ⚠️ **O CORTE EXIGE A REVOGAÇÃO** (`exigirRevogacao: true`): só apaga a linha se
  a Polp confirmar. Apagar sem revogar perderia o rastro e **a cobrança
  continuaria** — que é justamente o que o corte existe pra parar. Falhou? Não
  faz nada e tenta no passe seguinte. Na **rota** do usuário a ordem é a
  inversa (apaga primeiro): quando a pessoa toca em "Desconectar", o banco tem
  de sair da tela mesmo com o provedor fora do ar.
- ⚠️ **CONEXÃO DE OUTRO MEMBRO DO GRUPO NÃO CONTA.** A lista da aba inclui as do
  grupo (pra mostrar banco de outro membro) e a franquia é do **PLANO DA PESSOA**
  — contar as dos outros acusaria excedente inexistente. Mesma razão pela qual
  `POST /conectar` conta por `user_id`.
- ⚠️ **Conexão sem `user_id`** (legado) é ignorada: não se mexe no que não se
  sabe de quem é.
- **Kill switch:** `OF_EXCEDENTE_CORTAR=0` mantém o aviso e **não desliga nada**.
- **A tela nomeia os bancos** que sairiam, na mesma ordem que o servidor usará.
  "Uma conexão será desligada" obrigaria a pessoa a adivinhar qual — e a
  desconectar a errada. Âmbar enquanto há prazo, **vermelho** quando vence: são
  estados diferentes, e a mesma cor nos dois faz nenhum dos dois ser lido.
- ⚠️ **O `ref` do botão está nas DUAS instâncias de `ContratarConexao`** (ramo
  `liberado` e painel de boas-vindas): só uma monta por vez, e o vitalício —
  o caso mais comum do aviso — cai no segundo. Com o `ref` só no primeiro, o
  botão ficava morto justamente pra ele.
- **Mutação:** 9/10 no serviço e 11/12 no cron. As duas sobreviventes são
  **equivalentes** (redundâncias defensivas que o próprio código documenta), não
  teste fraco — e uma delas só foi reconhecida depois de o eval ganhar a asserção
  que faltava ("não ESCREVE nada a partir de leitura que falhou").
- ⚠️ **Nada acontece até a 179 rodar** (o `select` erra e o job não age) — então
  é a migration que dá a partida no relógio.

## "Trazer movimentações a partir de [data]", por banco (nov/2026)

Pedido de cliente (Tatiane): a conexão trouxe meses que ela não queria, e o
botão Atualizar (180 dias; o sync automático relê 90) podia trazer meses que
nunca tinham vindo. Migration **202** (`of_conexoes.importar_desde`).

- Regra: `sora-backend/src/services/importarDesde.js` (`eval:importar-desde`,
  41 verificações, 14/14 mutações). O dia é o de **São Paulo** (23h de 31/08
  no Brasil é 01/09 em UTC). Data ilegível ENTRA (não some com lançamento).
- ⚠️ **O filtro mora em `inserirTransacoes`** (as duas chamadas levam
  `{ desde: desdeCorte }`, travado no eval): só a GRAVAÇÃO é filtrada — fatura,
  parcelas previstas e dedup do reprocesso seguem vendo o lote inteiro. Faturas
  publicadas antigas (`of_faturas`) continuam navegáveis no cartão.
- `PUT /api/open-finance/conexoes/:id/importar-desde { desde|null,
  apagar_anteriores }` e `GET …/anteriores?desde=` (prévia). ⚠️ Grava o corte
  ANTES de apagar (um sync no meio traria de volta); apaga só movimentação DO
  BANCO (`of_tx_id`) das carteiras da conexão (`wallets.of_consent_id`) — o
  digitado fica. NÃO grava em `of_tx_ignoradas`: mover a data pra trás traz de
  volta o que o banco ainda enviar. Só trilho `polp-celcoin` (legado: 409).
- Tela: linha "Movimentações a partir de … · Alterar" em cada banco da aba Open
  Finance → `components/open-finance/ImportarDesdeModal.tsx` (portal; conta as
  que sairiam; "Salvar e apagar N" em vermelho; "Voltar a trazer tudo").

## Provedor do Open Finance instável (27/11/2026) — não é erro de login

Relato (Tatiane): "Erro no login" + `Celcoin GET /consents/…/credit-cards →
500`, logo depois de usar o "trazer a partir de" (que funcionou; o 500 era da
Polp, passageiro, e 1 das 81 conexões estava assim). `eval:instabilidade-of`
(63 verificações, 21/21 mutações).

- `polpCelcoin.api` repete **só GET** em 5xx/rede (1s, 3s). POST nunca
  (consentimento em dobro). `ehInstabilidade(e)` = 5xx, 429 ou rede.
- Lista de **contas ou cartões** que falha não aborta o sync: `relatorio.falhas`,
  `ultima_sync` não anda, status segue `updated` (só com o consentimento
  confirmado AUTHORISED), nova tentativa em 10/30/90 min
  (`services/repetirSyncOF.js`, em memória). Recusa 4xx segue virando `error`.
- ⚠️ **Recriar um consentimento AUTORISED o REVOGA.** "Autorizar" e a
  retentativa do `/conectar` só recriam o que `lerParaRenovar` confirma que não
  está autorizado; leitura que falha → 503, nada recriado.
- ⚠️ `listarSaldosReservados` **lança** na falha: o `[]` de antes apagava as
  caixinhas.
- `ultimo_erro` no banco segue técnico (admin/diagnóstico); o cliente recebe
  `services/erroDeSyncOF.js`. Rótulo de `error` é "Não atualizou", sem botão
  Autorizar no trilho Celcoin.

## Conta PJ do Open Finance nasce "… PJ" (out/2026)

Relato (Robert): conectou a conta PJ do Mercado Pago; como já havia a pessoal
de mesmo nome, a nova virou **"Mercado Pago (OF)"** no meio das pessoais — ele
leu como "não conectou" e desconectou a conta que funcionava.

- ⚠️ **A Celcoin NÃO devolve se o consentimento é PJ** (nem `consents/show`, nem
  a conta: `subtype` é INDIVIDUAL/CONJUNTA). Só se sabe ao CONECTAR (CNPJ
  informado) → `of_conexoes.empresarial` (migration **188**), só o fato.
- `services/nomeContaOf.js` (`eval:conta-pj`): carteira NOVA de conexão de
  empresa → "Mercado Pago PJ" / "Mercado Pago PJ Crédito". Já vinculada nunca
  é renomeada; sem a marca, o nome é exatamente o de antes.
- ⚠️ **A conta PJ adotava a carteira MANUAL pessoal de mesmo nome do banco**
  (o "adota carteira manual de mesmo nome" do `upsertWallet`), misturando
  empresa e pessoal. Com o PJ aplicado antes da busca, só adota "… PJ".

### Conta do banco alimenta o caixa da EMPRESA — passo A (out/2026)

Migration **189**. Decisões do dono: conta INTEIRA; em 2 passos; categoria
neutra que a pessoa classifica. A conta da empresa (`contas_negocio.wallet_id`)
é ligada a uma carteira do Open Finance e as transações entram em
`lancamentos_negocio` (`transacao_id`, `origem='banco'`).

- **Regra única:** `sora-backend/src/services/espelhoContaEmpresa.js`
  (`eval:espelho-empresa`), rodada no fim do sync (`espelharDoConsentimento`),
  ao vincular e no botão "trazer agora". Idempotente; índice único em
  `transacao_id` segura passadas simultâneas.
- ⚠️ **`movimentacao`** (transferência, aplicação, pagamento de fatura) mexe no
  SALDO mas fica FORA de receita/despesa/DRE — `ehMovimentacao` no back
  (`handlers/negocios.js` gerarDre, indicadores) E no front (`totais` em
  `lib/lancamentos.ts`). Ponto novo que some receita/despesa do caixa: filtrar.
- ⚠️ **Digitado à mão é JUNTADO** (mesmo sentido, valor no centavo, ≤3 dias,
  1:1 pelo mais próximo; não junta "dinheiro" nem outra conta). A simulação na
  base achou 8 duplicatas num cliente que já digitava o caixa.
- ⚠️ **Órfão do reprocesso do agregador** (id novo) é religado, categoria intacta.
- Banco manda em valor/data/sentido/situação (o PUT ignora, a tela mostra só
  leitura); a pessoa manda na categoria. **Não se apaga** (409): voltaria no
  sync — o caminho é classificar como Movimentação.
- Começa no **1º do mês do vínculo** (meses fechados não são reescritos).
- ⚠️ **Só o DONO da empresa vincula**, só carteira do grupo da empresa, só
  corrente/poupança em real (cartão fica pra depois). Membro convidado de outro
  grupo puxar o extrato do dono exporia a conta dele.
- Conta ligada mostra o **saldo do banco** (`saldo_banco`, em centavos).

### Negócios: recorrência, baixa com valor diferente, aprende e passo B (out/2026)

Os quatro pendentes do pedido do Robert, todos na migration **192**.

- **Contas que se repetem** (`services/serieNegocio.js`, `eval:serie-negocio`
  + `-rota`). Cada ocorrência é conta em aberto comum com o mesmo `serie_id`.
  Gera até um horizonte (semanal ~13 sem., mensal ~6 meses, anual ~13 meses);
  **JOB 1T** (05:15) o mantém andando. ⚠️ Só gera DEPOIS da última existente
  (semana apagada à mão não volta), com o dia do mês da 1ª (31→28/fev→31/mar)
  e no máximo 31 dias pra trás. Edição: "aplicar às próximas em aberto" e
  "parar de repetir" (apaga as futuras em aberto, marca `recorrente=false`
  ANTES de apagar). As listas A receber / Contas abrem a conta ao tocar.
- **Baixa com valor diferente** (`services/baixaBancoNegocio.js`,
  `eval:baixa-banco-negocio`). Sugestão, nunca automático: de 6 dias antes a
  20 depois do vencimento, até 10% (mín. R$ 1). ⚠️ Empate só quando valor E
  distância empatam — no semanal de mesmo valor, quem desempata é a data.
  Confirmar: apaga o lançamento solto do banco PRIMEIRO (índice único do
  vínculo) e a conta herda vínculo, valor e data; anota previsto × recebido.
- **Aprende** (`services/regrasNegocio.js`, tabela `regras_negocio`,
  `eval:regras-negocio`). Casamento = `regrasCategoria.casaRegra/termoDe`
  (fonte única). ⚠️ Descrição genérica ("PIX RECEBIDO", só código, nome < 4
  letras) não vira regra. Nunca sobrescreve escolha da pessoa; só acerta o que
  está "a classificar". Tela **"Regras aprendidas"** (botão "Regras" no Fluxo de caixa,
  `ModalRegrasNegocio`, `eval:regras-negocio-rota`): trocar a categoria acerta o
  que ainda está "a classificar"; apagar só para os próximos (o que já foi
  classificado fica).
- **Passo B** (`espelhoContaEmpresa` → `ignorar_em = 'empresa'`,
  `eval:conta-empresa-fora-pessoal`). A transação que entra no caixa sai das
  finanças pessoais pelo "não considerar" que todos os totais já respeitam.
  ⚠️ Valor próprio: desvincular tira exatamente essa marca, sem desfazer a
  escolha da pessoa. `contas_negocio.fora_do_pessoal` (padrão sim; conta
  mista desliga).
  - ⚠️ **A CONTA INTEIRA sai do pessoal (nov/2026, decisão do dono, relato do
    Robert).** Antes só marcava o que entrava no caixa — meses antes do vínculo
    seguiam pessoais. Hoje `marcarCarteira` marca toda a carteira a cada
    passada (cura também o reprocesso do agregador). Pra uma transação dela
    voltar ao pessoal, o caminho é desligar "só da empresa".
  - ⚠️ **O SALDO também sai** — `services/contaDaEmpresa.js` (fonte única,
    DERIVADA do vínculo, sem coluna nova): `/api/wallets` e `/api/dashboard`
    devolvem `da_empresa`; "ver saldos"/resumo do zap e Oráculo a tiram. No
    painel, `lib/conta-empresa.ts` (`contasDoPessoal`) em TODO saldo pessoal
    (dashboard, Transações, Relatórios, Previstos, contas fixas, SSR) — tela
    nova que soma saldo passa por ele. ⚠️ Leitura que falha = conta PESSOAL
    (nunca esconder dinheiro). `eval:conta-empresa` + §6 do backend.
  - Transações esconde os lançamentos da empresa por padrão (faixa "N … no
    Sora Negócios · Mostrar"; escolher a conta no filtro também mostra);
    "Recentes" do dashboard filtra NA CONSULTA (`neq` exclui NULL → `is.null`).
    Contas bancárias: seção "Contas da empresa". Novo lançamento não a oferece.
  - Apagar conta da empresa ligada ao banco DESVINCULA antes (deixava as
    transações marcadas pra sempre).
  - Cartão PJ: a conexão PJ do Robert trouxe SÓ a conta corrente (medido
    03/11) — o "Mercado Pago Crédito" é da conexão pessoal. Cartão na conta da
    empresa segue fora de escopo (só corrente/poupança vinculam).
  - **RESERVAS (caixinhas) seguem a conta (nov/2026).** A caixinha da conta PJ
    aparecia na aba Investimentos pessoal. `of_caixinhas.of_conta_id` = o da
    carteira → `separarCaixinhas`/`reservasDasCarteiras` em
    `services/contaDaEmpresa.js` (§7 do eval). `/investimentos/caixinhas`
    devolve as pessoais + `empresa` à parte (nunca no total pessoal). No
    Negócios: chip "Reservas · conta" no Fluxo de caixa, linha no Gerenciar e
    "Total da empresa (contas + reservas)" no Painel — sempre À PARTE do saldo
    (o banco separa esse dinheiro). Opção por conta "mostrar no pessoal
    também" = `contas_negocio.reservas_no_pessoal` (migration **193**, só
    visual: bloco próprio na aba pessoal). ⚠️ Cartão da conta PJ usa o MESMO
    `of_conta_id` da conta e não é "da empresa" — não pode apagar a marca.
  - Aplicar/resgatar na reserva JÁ chega pelo banco ("Dinheiro reservado /
    retirado") e entra como Movimentação; `labelDoLancamento` (lib/lancamentos)
    só dá o rótulo "Guardou/Tirou da reserva" (sentido pelo TIPO). O Open
    Finance manda as reservas da PJ SOMADAS numa "Caixinha" — não dá pra
    separar por nome. Módulo de investimentos da empresa: só quando uma
    conexão PJ trouxer investimento (hoje zero).
  - **"Uso pessoal / retirada do sócio"** (`uso_pessoal`, só SAÍDA, nov/2026,
    decisão do dono): gasto da pessoa pago pela conta da empresa. Fora do
    resultado — entrou em `ehMovimentacao` (back E front), que é a regra única
    de DRE/Painel/totais — mas sai do saldo da conta. Do banco: a transação
    VOLTA pro pessoal como gasto (categoria do banco). É a ÚNICA exceção à
    conta inteira: `ajustarPessoalDaConta` (estado idempotente) roda no
    espelho, no PUT do lançamento, ao religar e nas regras aprendidas
    (`aplicarNosPendentes`). ⚠️ Só tira a marca 'empresa'; leitura que falha
    NÃO remarca; conta mista não é tocada; entrada nunca vira gasto pessoal;
    baixa sugerida ignora. `eval:conta-empresa-fora-pessoal` §8 + front §5.
  - De passagem: gráfico do dashboard (servidor), Wrapped, Oráculo e resumo do
    WhatsApp **não liam `ignorar_em`** — o "não considerar" da 146 nunca valeu
    ali. Medido: 0 lançamentos marcados, nenhum número atual mudou.
- De passagem: o **centro de custo** do formulário era descartado pela rota
  (POST e PUT). Agora grava, só se for da própria empresa.
- **192 RODADA em 02/11/2026.** Testado ponta a ponta no banco real (conta de
  teste, 26/26): série semanal/mensal/anual, aplicar às próximas, parar,
  vínculo, aprende, Regras aprendidas, fora do pessoal, desvincular.
- **"Trazer meses anteriores"** (`POST /contas/:id/trazer-desde { mes }`,
  `validarTrazerDesde`, no `eval:espelho-empresa`): o histórico da conta do
  banco JÁ está na Sora (o OF traz meses de movimento), mas a cópia pro caixa
  começa no mês do vínculo. O dono recua até 12 meses (só pra trás); os
  snapshots de DRE dos meses fechados afetados são apagados pra recalcular.
  ⚠️ Religar a conta volta o início pro mês atual (o que já entrou fica).
- ⚠️ Aviso de migration pendente nunca vai pro cliente com jargão ("falta
  rodar a migration 192 no Supabase" chegou ao Robert): texto pra cliente na
  resposta, detalhe técnico no `console.warn`.

## Renomear conta/cartão — `PUT /api/wallets/:id` (ago/2026)

Relato de cliente: *"bancos do Open Finance ficam com o nome 'Banco' e não
consigo renomeá-los. Edito, salvo, mas permanece 'Banco'."* **Era bug nosso, e
não tinha nada a ver com o Open Finance.**

- **Causa:** não existia `PUT`. O salvar era só
  `POST /api/wallets` com `upsert(onConflict: 'grupo_id,nome')` — a chave é o
  **NOME**. Mandar um nome novo não achava nada pra atualizar e **criava outra
  carteira**, deixando a antiga intacta. Valia pra QUALQUER carteira (contas e
  cartões), não só as do OF. O modal de cartão até mandava `id` no payload — o
  POST ignorava.
- ⚠️ **RENOMEAR TEM DE CASCATEAR.** Transação não aponta pra wallet por id: ela
  guarda **`carteira_nome` (texto)**. Renomear só a wallet transforma o
  histórico em conta-fantasma. Medido: as 4 carteiras chamadas "Banco" tinham
  **779 transações**. As únicas duas tabelas que ligam por nome são
  `transacoes.carteira_nome` e `recorrencias.carteira` (`dividas`/`metas` não
  têm a coluna).
- **Ordem importa:** renomeia a **wallet primeiro** (é onde o unique pode
  estourar, e falhar ali não deixa rastro), só depois as 700+ transações. Se a
  cascata falhar, **desfaz o rename** em vez de deixar histórico órfão.
- ⚠️ `%` e `_` são curingas no `ilike` — escapados, senão renomear "Banco_1"
  arrastaria as transações de "Banco11".
- **409 `nome_duplicado`** quando o nome já existe no grupo: além de quebrar o
  unique, fundiria duas contas na visão das transações (que casam por nome).
- ✅ **Seguro pro Open Finance:** o sync casa por `of_conta_id`, nunca por nome,
  e `upsertWallet` **não grava `nome`** em carteira existente (devolve
  `ja.nome`) — os lançamentos novos já entram com o nome escolhido. Renomear
  não desliga nem duplica a conexão.
- **Raiz do "Banco":** `brand_name` vem vazio em parte das contas. Agora
  `normalizeConta(acc, instituicao)` usa a instituição do consentimento como 2º
  recurso; "Banco" só sobra quando nem isso existe. Travado no
  `eval:celcoin` §6B. Carteiras JÁ criadas seguem com o nome antigo (o sync não
  reescreve nome) — o usuário renomeia à mão, que agora funciona.

## Detetive Watson interativo — painel + WhatsApp (ago/2026)

O motor de detecção (`services/duplicadas.js`) já existia e era testado, e a
rota `GET /api/transacoes/duplicadas/:phone` também — **mas o painel nunca a
chamava**. O agente só sabia falar sozinho depois do sync; não dava pra pedir.

- **Duas listas, NUNCA misturadas.** `analisar()` devolve `confirmadas` (o que
  ele **afirma**, com prova: mesmo milissegundo ou manual×banco) e `suspeitas`
  (o que ele **pergunta**: mesmo valor + descrição em ≤1 dia). ⚠️ A regra das
  suspeitas é a que, medida na base (4.357 gastos), acusa **27 pares em que a
  maioria é legítima** — por isso ela tem visual próprio, texto de dúvida,
  **nunca vem pré-selecionada e NUNCA entra no aviso proativo do WhatsApp**.
  Agente que grita lobo o usuário desliga. O eval trava que uma transação não
  aparece nas duas listas.
- **Escopo por FATURA ATUAL** (`?cartao=<wallet_id>`): usa `cicloFatura` — não
  filtra por mês, porque o ciclo cruza meses (mesma regra do resto do painel).
  Cartão sem `dia_fechamento` cai nos últimos N dias.
- **Painel** (`components/agentes/WatsonDuplicadas.tsx`, dentro do
  `AgenteDrawer`): exclusão **otimista com "Desfazer" por 10s** — some da tela
  na hora e só vai pro servidor depois. ⚠️ Se o drawer fechar com exclusão
  pendente, ela **acontece mesmo assim**: o usuário mandou apagar, sair da tela
  não é desfazer.
- **WhatsApp** (`handlers/duplicadas.js`, local-first, roda antes do FAQ):
  lista numerada → "apaga a 2" → **confirmação nomeando valor e data** → exclui.
  ⚠️ Nunca em um passo só: no zap não existe desfazer. Aceita *trocar* pra
  manter a outra cópia. **Relê do banco antes de apagar** — entre a listagem e a
  resposta o usuário pode ter resolvido pelo painel, e agir sobre contexto velho
  apagaria a transação errada. Só as **confirmadas** entram no zap.
- Gatilho estreito e travado em eval: *"paguei duas vezes o aluguel"* é relato,
  **não** vira investigação.
- Pendentes novos: `escolher_duplicada` e `confirmar_exclusao_dup`. **Sem
  migration** (reusa `transacoes_pendentes`). `npm run eval:duplicadas`.

## Caixinhas (saldos reservados) na aba Investimentos (ago/2026)

A Polp publicou `GET /accounts/{account}/reserved-balances` — é como as
**"Caixinhas" do Nubank** chegam pelo Open Finance. Antes disso `of_caixinhas`
(tabela da 069) só era escrita pelo trilho **Pluggy legado**: no trilho Celcoin,
que é o que roda hoje, ela tinha **0 linhas com 14 conexões ativas**.

⚠️ **Era dinheiro invisível, não enfeite.** A doc de `GET /accounts/{id}` diz
que `balance.available_amount` "não inclui cheque especial, investimentos
automáticos nem **reservas de saldo**". Quem tinha R$ 5.000 em caixinhas não os
via em lugar nenhum do painel. Pelo mesmo motivo, somar a caixinha à parte
**não duplica** nada.

- **Aritmética:** `normalizeCaixinha` em `polpCelcoinSync.js`, travada em
  `npm run eval:caixinhas`. Migration **120** (colunas de remuneração).
- ⚠️ **`available_amount` é um ARRAY**, não um valor — cada item é
  `{ amount, currency, remuneration? }`. Ler `.amount` direto devolve
  `undefined` e a caixinha entra **zerada**. Somamos todos os itens.
- ⚠️ **A chave é `reserved_identification`** (UUID do Open Finance), não o `id`
  — que a doc chama de "identificador **interno** da reserva".
- `amount` é **string com 2 a 4 casas** ("1000.0400") → `cent()` no fim da soma.
- **Só chamar quando `balance.has_reserved_balance === true`** (a doc manda).
  Lista vazia é resposta válida ("tem o produto, não tem reserva") — e aí a
  reconciliação apaga o que sobrou de um sync anterior. **A reconciliação só
  roda quando a leitura DEU CERTO**: reconciliar em cima de falha de rede
  apagaria todas as caixinhas do cliente.
- **Não conflita com investimento:** a doc diz que o endpoint "não inclui
  reservas atreladas a investimentos do CPF/CNPJ" — essas vêm pelas APIs de
  Investimentos.
- **Painel:** aba **Caixinhas** em `/investimentos` (só aparece quando existem)
  + card de atalho no Resumo. Total **separado** do investido — caixinha não tem
  aporte nem rentabilidade, então misturar sujaria a rentabilidade da carteira.

### Auditoria dos investimentos do OF (mesma leva)

- ⚠️ **`product` aninhado é LEGADO e pode vir `null`.** A doc (versão atual):
  "Campos de `product` passam a existir na **raiz**". O código lia **só o
  legado** — quando ele vinha null o investimento perdia ticker, nome, ISIN e
  datas de uma vez, e em renda variável um FII virava "Ações" (a classificação
  depende do ticker). `produtoDe()` agora lê **raiz primeiro, legado como
  fallback**; travado no `eval:celcoin` §12B.
- ⚠️ **Limite conhecido, sem solução na origem:** a Celcoin **não manda tipo de
  ativo** em renda variável (só `ticker` e `isin_code`). FII × ETF × ação sai de
  heurística "final 11 → FII", o que classifica **ETF como FII** (BOVA11,
  IVVB11) e direito de subscrição (final 12) como ação. Não inventar lista de
  ETFs conhecidos — envelhece mal.
- As 5 famílias **são** consultadas (`FAMILIAS_INVESTIMENTO`). Na base real só
  apareceu `variable_income` (10 posições) — nenhum CDB/fundo/Tesouro; sem
  acesso à API não dá pra saber se é ausência real ou dado não sincronizado.

## Open Finance: fidelidade da fatura ao banco (ago/2026) — leitura dos docs

Releitura completa dos docs da Celcoin (`polp.com.br/docs/celcoin` — cópia local
em `sora-backend/docs/celcoin/`; o HTML é legível por curl) depois de um cliente relatar **app R$ 1.035,55 × banco
R$ 1.788,00** no Nubank. Três achados, todos com correção medida na base:

⚠️ **`simulated_bill_total_amount` NÃO é "a fatura atual".** O doc define:
"soma dos débitos **sem fatura** no ciclo atual (após o último
`bill_closing_date`, até +31 dias)". Ou seja, é o ciclo **seguinte ao da última
fatura PUBLICADA** — que só coincide com a atual quando o emissor publica em
dia. O Mercado Pago nunca publica a fatura em aberto, então lá o simulado é uma
fatura que **já fechou**: pendurá-lo na competência atual mostrava o valor de
uma fatura em cima dos lançamentos de outra (R$ 560,68 de agosto exibido como
setembro). `faturasBanco.competenciaDoSimulado()` resolve isso.

⚠️ **As faturas publicadas eram DESCARTADAS.** O emissor manda `due_date`,
`bill_closing_date`, `bill_total_amount` e `payments[]` a cada sync; a Sora
guardava só o ID da aberta e **reconstruía** o valor somando transações.
Reconstruir falha de três jeitos já vistos em produção: transação faltando,
carteira duplicada contando em dobro, e parcela sem "N/M" sumindo. Agora tudo é
persistido em `of_faturas` (118) e o valor vem pronto do banco.

⚠️ **"Pagamento recebido" (Nubank) ABATIA a fatura.** É como o Nubank descreve o
pagamento — sem "fatura" nem "cartão". O `ehPagamentoFaturaDescricao` exige as
duas palavras juntas **de propósito** (numa CONTA, "pagamento pix" não pode
virar transferência), então a linha caía em crédito de ajuste → Reembolso → e
abatia. Medido: R$ 2.293,71 de abatimento indevido levaram a soma do ciclo a
**−R$ 2.256,09**; na base inteira eram **5 linhas, R$ 4.694,21**. O fix é
**escopado ao cartão** (`normalizeTxCartao`): crédito num cartão com essa
descrição só pode ser quitação — cartão não recebe salário. Migration **119**
corrige o histórico (o sync nunca reescreve linha existente).
Estorno e "Crédito de parcelamento de compra" **continuam abatendo** — são
consumo que voltou, não quitação. Travado em `eval:pagamento-fatura` §4B.

Campos estruturados que o sync já prefere (e devem continuar vindo antes de
qualquer parse de descrição): `charge_identificator`/`charge_number` (parcela
N/M) e `category_ref = LOAN_PAYMENTS_CREDIT_CARD_PAYMENT`. ⚠️ O regex antigo
`credit\s*card\s*payment` **não** casava com esse enum — o separador é
UNDERSCORE, não espaço; agora há comparação direta.

> **Pendente conhecido:** carteira DUPLICADA ao reconectar o banco. Medido: 2
> grupos, 4 carteiras. O consent novo traz `of_conta_id` novo pro mesmo cartão
> físico, `upsertWallet` não reconhece, cria outra e o nome ganha " (OF)" —
> transações entram nas duas. Precisa de fix próprio (merge por
> `payment_methods.identification_number` + nome), com medição à parte.

## `unbilled_amount` 0 = emissor sem transação, não fatura zerada (set/2026)

Cliente com Banco Inter: **R$ 10.217,60 no painel × R$ 1.995,24 no banco**.

- ⚠️ **A definição do campo estava registrada pela metade.** A doc diz "soma das
  transações com `bill_id` null **e `bill_post_date` posterior a
  `bill_closing_date` + 1 mês**". É a cláusula do MÊS que faz o campo ser
  **parcela de fatura FUTURA**, não "fatura em aberto" — e é o que dá sentido à
  regra de ouro (`used − unbilled` = limite usado menos o que já está lançado
  para depois do próximo fechamento).
- ⚠️ **`unbilled_amount: 0` NÃO É BUG DA POLP — a leitura anterior aqui estava
  errada.** A cláusula do mês faz a janela do campo começar em
  `bill_closing_date + 1 mês`: com o último fechamento em **03/08** a janela só
  abre em **03/09**, e em 02/09 não existe transação nela. Zero é o valor
  CORRETO. O que não se pode fazer é ler `used − 0` como fatura — nesse momento
  do ciclo isso devolve o **limite usado inteiro**.
- ⚠️ **O problema real é OUTRO: falta o histórico de transações.**
  `GET /credit-cards/{id}/transactions` devolve **5 transações** num cartão com
  **22 faturas publicadas** — e o recurso está **`AVAILABLE`** no
  `/consents/{id}/resources`, então não é indisponibilidade. O `used_amount` é o
  único campo que vem direto do emissor, por isso é o único íntegro.
- ⚠️ **`PARTIALLY_UNAVAILABLE_RESOURCES` não acusava o cartão.** Medido nos dois
  consentimentos do cliente: no Inter, 22 recursos (10 AVAILABLE / 12
  UNAVAILABLE) e o cartão do relato está **AVAILABLE** — os indisponíveis são um
  SEGUNDO cartão, contas, financiamento, Tesouro e renda fixa. No Itaú, 4
  recursos e só o **FUND** está indisponível. **Nenhum** em
  `TEMPORARILY_UNAVAILABLE`. Ou seja: a flag sozinha não diz nada sobre o
  recurso que você está investigando — tem de abrir a lista.
- 💡 **Pista não explorada: `GET /bills/{bill}/transactions`.** A doc dele avisa
  que `bill_forecast_date` pode vir null "para lançamentos que a Polp só
  sincronizou por ESTA rota (fatura já fechada)" — ou seja, ela alcança linhas
  que a sincronização geral não trouxe. Temos os 22 `of_bill_id` desse cartão
  guardados na 118. **Não usamos essa rota** — é o caminho mais provável pro
  histórico que falta.
- **Não dá pra reconstruir**: nenhuma fórmula sobre esse payload chega em
  1.995,24 (as candidatas dão 8.690,81 e 9.259,74), e ali o `used_amount` é
  `CONSOLIDADO`/`LIMITE_CREDITO_TOTAL` — parece incluir linha de crédito além do
  cartão. Quem barra o número absurdo é `faturaVista.simuladoEhOLimiteUsado`.
- ⚠️ **A tela de cartões tinha uma SEGUNDA fonte da verdade.** `CartaoClient`
  calculava a fatura por conta própria e, no cartão de OF, usava `−wallets.saldo`
  direto — então o guard do backend não a alcançava. Agora ela lê o `restante`
  do payload de `/wallets/faturas`, que já buscava. O `ResumoCards` do dashboard
  sempre fez certo (`restanteApi ?? local`); era por isso que as duas telas
  mostravam números diferentes pro mesmo cartão.

### ⚠️ `payments[]` pertence à fatura SEGUINTE — por contrato, e JÁ ESTÁ TRATADO

"Um pagamento fica atrelado à fatura que fechar em seguida a ele" (doc da
Celcoin). Como se paga a fatura N−1 durante o ciclo N, o pagamento vem pendurado
na fatura **N**, em TODO emissor. No Itaú de um cliente as 12 faturas conferidas
tinham `pago[N] === total[N−1]` **no centavo** — parece bug clamoroso e **não é**.

`faturasBanco.pagoPorCompetencia` já atribui cada pagamento pela **DATA**
(migration **128**, rodada — 325 das 394 faturas da base já têm os pagamentos
datados), e `faturaVista` reporta `fonte: 'banco+datas'` quando isso acontece.
**Não "consertar" de novo.** O `pago` que o `/api/admin/of-debug` mostra é o
**BRUTO** (`pagoDaBill`), exposto só pra diagnóstico — não é o que a tela usa.

---

### Fatura fechada que o cliente PAGOU aparece vencida (medido, NÃO corrigido)

Consequência direta da regra acima: se o pagamento só chega pendurado na fatura
**seguinte**, e o emissor **só publica a fatura depois que ela fecha**, existe uma
janela — do vencimento até a publicação do ciclo seguinte — em que a fatura já
paga aparece **integralmente em aberto**, e como a competência atual já andou, o
`/faturas` ainda a marca como **vencida**.

Medido em 01/09/2026, nos 42 cartões de OF (38 com fatura publicada):

```
última publicada JÁ VENCIDA e ainda em aberto ....  5 cartões
soma exibida como em atraso ..................... R$ 28.522,99

Itaú Azul                     2026-08  venceu 20/08  R$ 21.956,19
Itaú Latam Pass Black         2026-08  venceu 20/08  R$  4.680,61
Itaú Uniclass Platinium+      2026-08  venceu 10/08  R$  1.414,03
Nubank Ultraviolet Black      2026-08  venceu 06/08  R$     49,00
PERSONNALITE MASTERCARD BLACK 2025-08  venceu 09/08  R$    423,16
```

⚠️ **4 dos 5 são Itaú** (o Personnalité é bandeira dele) — é o emissor que mais
demora a publicar. O de 2025-08 é conexão morta, não a janela.

⚠️ **`registrarPagamentosDoOF` NÃO cobre esse caso**: ele lê o pagamento como
TRANSAÇÃO no cartão, e nesses cartões a transação não veio (`pagamentos_fatura`
zerado nas 5 competências). Só o `payments[]` da fatura seguinte fecharia — e ela
ainda não existe.

**Decisão consciente (set/2026): registrado, não corrigido.** Se for atacar, o
caminho é detectar o pagamento por outra via (débito na conta corrente do mesmo
banco no valor da fatura) — e aí medir antes, porque alarme falso de R$ 21 mil e
"quitar" fatura que não foi paga são erros de gravidade parecida.

### ✅ CORRIGIDO quando o pagamento CHEGA como transação (out/2026)

Relato (Vander): Inter de outubro R$ 3.655,35, pago em 15/10 — card, Extrato
Futuro e "fatura em aberto" seguiam cobrando. ⚠️ **O pagamento ESTAVA em
`pagamentos_fatura`** (veio do cartão como "PAGAMENTO DE FATURA"); o ramo da
fatura PUBLICADA do `faturaVista` só ouvia o `payments[]` do emissor.

- `pagoDaPublicada`: pago = **MAIOR** entre o do banco e o que a Sora
  registrou **DEPOIS do fechamento**. Maior, nunca soma (é o mesmo dinheiro em
  duas fontes); só depois do fechamento porque o abatimento ANTES já está no
  total publicado (caso MP R$ 2.243,60 — contá-lo de novo quitaria fatura de pé).
- **Medido em 101 cartões / 276 faturas: 12 mudam, todas conferidas uma a uma**
  (pagamento real, depois do fechamento, no valor da fatura) — ~R$ 57 mil
  exibidos como em aberto estando pagos. Um fica com R$ 0,12 (pagou 6.130,29 de
  6.130,41): honesto, não "quitada".
- `eval:fatura-vista` §11 (3/4 mutações mortas; a 4ª é equivalente).
- O caso da transação que **NÃO** chega pelo cartão ganhou sugestão própria —
  ver "Conciliação de ponta a ponta" abaixo.

### Mercado Pago: abatimento no ciclo, na ORDEM do banco (nov/2026)

Relato (dono): MP fechou em **R$ 1.872,06** no banco × **R$ 5.771,63** na Sora.
O MP deixa abater a fatura EM CURSO e a fecha líquida: 5.771,63 − 2.899,57
(25/10) − 500 (07/11) − 500 (08/11, 21h06) = **1.872,06**, ao centavo.
`competenciaDoPagamento` ("vencimento mais próximo") jogava o de 25/10 em
outubro, já quitada pelo de 09/10.

- `faturaVista.abatimentosDoCiclo` (`eval:abatimento-ciclo`): na fatura fechada
  e NÃO publicada cuja ANTERIOR está publicada, os pagamentos depois do
  fechamento dela a quitam primeiro; a sobra **abate** o ciclo (até o
  fechamento dele) ou é **pago** (depois). Fonte `ciclo+previstas+ordem`.
- ⚠️ **SÓ MERCADO PAGO** (instituição da conexão, nunca o nome da carteira).
  Medido na base inteira antes de subir: a versão geral errava 4 de 5 — CAIXA
  manda o mesmo boleto 2× ("PGTO.BOLETO" + "AUT. PGTO. BOLETO") e crédito de
  renegociação como pagamento; no Bradesco convivem o "paga" manual e o PIX.
  Somados em sequência, ZERAVAM faturas em aberto. Com o recorte: 1 de 18 muda.
- ⚠️ `pagamentos_fatura.data` era o dia em **UTC** (21h06 de 08/11 → 09/11,
  depois do fechamento). Hoje `diaSP`; migration **195** corrige 60 linhas.

## Limite usado do cartão MANUAL desconta a fatura paga (nov/2026)

Relato (Juhlyan): pagou a fatura de R$ 178,15 e a tela de cartões seguiu com
"usado R$ 1.207,56". `comprometidoPorCartao` somava tudo do início da fatura
atual em diante e nunca descontava pagamento. Regra única em
`lib/limite-cartao.ts` (`eval:limite-cartao`, 3.000 casos de regressão contra a
conta antiga + 1.500 de propriedade, 9/10 mutações — a sobrevivente é
equivalente): por fatura da atual em diante, conta `fatura − pago` (nunca < 0;
pagar a mais não libera parcela de outro mês).

- O `pago` vem do `/wallets/faturas` (offsets 0 e 1) que a tela já busca.
- Sem pagamento é EXATAMENTE o de antes (`abatido` 0 mantém o `|| fatura`).
  Medido: 300 de 306 cartões manuais iguais, 6 mudam, nenhum sobe.
- Open Finance intocado (usa `of_limite_usado` do banco).
- ⚠️ O resto da diferença dele era lançamento: parcelas datadas nos dias
  22–27 com fechamento dia 20 caem na fatura SEGUINTE; o banco as cobrou na
  anterior. Com as datas certas o Sora bate ao centavo (874,72 / 1.025,28).
- ⚠️ Fora (decisão pendente): o resumo de cartões do DASHBOARD usa outra regra
  (limite − fatura, sem parcelas futuras) — 3º número pro mesmo cartão.

## Fatura ATRASADA do cartão manual + passar pra próxima por ESCOLHA (nov/2026)

Relato (Fábio): o C6 venceu sem pagamento e a tela pulou pra fatura seguinte
como se a vencida estivesse paga. Decisão do dono: **atrasada até pagar**;
passar o saldo pra próxima é escolha (botão no card ou "passar" no WhatsApp),
com ou sem juros. Open Finance fica de fora (o banco leva o saldo, com os juros).

- ⚠️ **O JOB 1L ROLAVA SOZINHO EM 24h — e quebrava desde 10/08/2026**
  (`row is not defined` em `notificarDono`, depois de gravar e antes de
  avisar). Um rollover SILENCIOSO por dia: **100 faturas** em 3 meses, sem
  mensagem. Hoje o job só AVISA, e só até 3 dias depois do vencimento (o
  estoque antigo fica no painel, não vira rajada de WhatsApp). ⚠️ Os 100
  rollovers já feitos NÃO foram desfeitos (decisão pendente do dono).
- Regra única: back `services/faturaAtrasada.js` (`faturasAtrasadas` para na
  paga, na passada pra frente e antes de o cartão existir; teto 6) +
  `rolarFatura` em `faturaRollover.js` (painel e WhatsApp): só fatura
  vencida, valor RECALCULADO, reserva `aguardando → rolado`, juros viram
  GASTO "Juros" (o saldo segue `transferencia: true`), desfaz tudo se falhar.
  `eval:fatura-atrasada` (69, 22/22 mutações). Front: `lib/fatura-atrasada.ts`.
- `/faturas` devolve `atrasadas`; `/fatura/status` devolve `situacao`
  (`paga|atrasada|rolada|em_aberto`) e `rolagem`. ⚠️ **Fatura passada pra
  frente não oferece "Pagar"** (o saldo dela já está na seguinte — pagaria em
  dobro).
- Tela: selo "Atrasada", bloco vermelho no card (Pagar · Passar pra próxima),
  linha "R$ X em faturas atrasadas" no topo, `PassarFaturaModal`.
- Medido em 17/11: **76 de 288 cartões manuais** (41 grupos) com fatura
  atrasada — 123 faturas, R$ 109.730. Muitos pagam fora e não registram: a
  saída é o "Pagar fatura" (aceita pagamento externo).
- ⚠️ Crons de hora fixa (`'0 9 * * *'` etc.) rodam em **UTC** — o "09:00"
  sai às 06:00 de Brasília. Não mexido (mudaria o horário que os clientes
  recebem).

## Lembrete de compromisso a cada MINUTO (nov/2026)

Terceiro relato de "não recebi o lembrete" (aviso marcado pra 18:50, chamado
às 18:54). As correções de set/out mexeram na supressão pelo briefing; a causa
agora era o intervalo: o JOB 1J rodava de 15 em 15 e o aviso saiu às 19:00
(a Meta confirma a entrega). 32 de 232 lembretes com hora tinham gatilho fora
do quarto de hora. ⚠️ O node-cron 4 só executa no segundo :00 — disparo 1 s
atrasado PULA a rodada.

- Hoje: a cada minuto + `noOverlap`, reserva atômica
  (`update … eq lembrete_enviado false select`), recusa provada da Meta desfaz a
  marca e tenta até 3x, try por compromisso. Regra de tempo em
  `services/lembreteCompromisso.js`; `eval:lembrete-compromisso` roda o cron.
- **Provar se um aviso saiu:** `/webhook/meta/diag?key=…&metricas=<modelo>&meiahora=AAAA-MM-DD`
  (métricas da Meta por modelo e por meia hora). O envio não tem outro rastro.
- ⚠️ Briefing matinal só sai com item no dia, e a tela promete "toda manhã"
  (70% de quem liga não recebeu nada em 3 dias medidos) — decisão pendente.

## Conciliação de ponta a ponta + diagnóstico diário (out/2026)

Relatos repetidos do Vander (e de outros) levaram a um plano em frentes. Todas
seguem a mesma regra: **a régua mora num serviço puro com eval, a tela só
SUGERE, o cliente confirma, o servidor reconfere, e nada mexe em saldo.**

| Frente | Régua (backend) | Na tela | Medido |
|---|---|---|---|
| Previsto × cobrança igual do banco | `fusaoDuplicada.paresConciliaveis` | "Já chegou do banco" | 4 pares na base |
| Transferência entre contas próprias | `transferenciaPropria.paresTransferencia` | "Movimentação entre suas contas?" | ~25 pares; falso positivo conhecido (por isso R$ 50+, par sem disputa, nunca automático) |
| Fatura paga por débito na CONTA | `pagamentoFaturaConta.paresPagamentoFatura` | "Pagou alguma fatura?" | 7 de 171 faturas vencidas |
| Fatura publicada + pagamento registrado | `faturaVista.pagoDaPublicada` | automático (é o mesmo dinheiro) | 12 faturas, ~R$ 57 mil |
| Manual JÁ PAGO × banco, em conta do banco | `fusaoDuplicada.planoFusao({ contaDoBanco })` | "Conciliar" (mesmo quadro) | 39 das 96 duplicatas, R$ 22,3 mil |
| Previsto manual pendente × banco, sem disputa | `escolherAbsorcoes` + `absorverManuais` no sync | **automático** (Watson lista "Juntados automaticamente · desfazer", 7 dias) | só liga com a **184** |
| Conta fixa × cobrança do banco (sugestão / baixa automática) | `casarPrevisao.casar` + `baixaPrevisao` | Extrato Futuro "dar baixa?" | 9 sugestões, todas plausíveis |
| Conta fixa absorvida pelo banco (automático) | `reconciliarPrevisto` (2% / R$ 1, candidata única) | automático | 11 de 16 seguem |

**Regras da fusão (`fusaoDuplicada.js`, `POST /fundir`):** quem FICA é sempre a
linha do banco (`of_tx_id` — apagá-la a jogaria em `of_tx_ignoradas` e a cobrança
some pra sempre); a descartada é a manual; a do banco herda SÓ o rótulo
(observação/categoria) **e o `recorrencia_id`+`competencia`** — sem isso a conta
fixa "esquece" que foi paga. A prova é o mesmo `ehDuplicata('manual-e-banco')` do
Watson. Manual JÁ PAGO só funde em **conta do banco** (decidido pelo SERVIDOR via
`wallets.of_conta_id`): em conta manual o pago já debitou o saldo.

**Absorção automática (migration 184, interruptor `OF_ABSORVER_MANUAL=0`):** muda
só `pago`/`of_tx_id`/`of_card` + o marco `absorvido_auto_em` — valor, data e
rótulo ficam, o que torna o desfazer trivial. ⚠️ Sem a 184 o update falha e a
cobrança entra separada **de propósito** (nunca fundir sem rede de desfazer). ⚠️
`recorrente != true` no Postgres EXCLUI `NULL` — usar `IS NOT TRUE`. Falhas que
saíam caladas (interruptor, update recusado, exceção) hoje logam.

**Juntar em lote (nov/2026, Caio):** criar grupo "trazendo os dados"
(`copiarGrupo`) copia contas e transações SEM o vínculo com o banco; reconectar
repete 90 dias em dobro (~500 linhas). `POST /transacoes/conciliar-todos` +
`planoLote`/`cabeNoLote` (`fusaoDuplicada.js`, `eval:fusao`): botão "Juntar N
repetidas" no quadro "Já chegou do banco". ⚠️ Mais rígido que o par: prova do
Watson **+ mesma descrição ou mesmo instante** (ninguém olha um por um). O
servidor recalcula, em passadas de 150. ⚠️ O quadro aceita QUALQUER prova do
Watson: filtrar só `manual-e-banco` escondia a cópia com mesmo instante e mesma
descrição, que sai como `mesmo-instante` (achado só no teste em banco real).
Medido: 30 → 233 pares na base, 207 cabem no lote.

**Conta fixa em conta conectada:** com "Desconta sozinho" o cron lançava PAGO e o
banco trazia a mesma (13 linhas em dobro em 60 dias). Hoje, em conta do banco, o
cron lança como **previsão** (`contaConectada` em `jobs/index.js`) e o banco
confirma via `reconciliarPrevisto`. O formulário avisa.

**Watson (`duplicadas.temHoraReal`):** horário cheio (`hh:00:00`) não prova "mesmo
instante" — exceto com milissegundo real diferente de zero (`10:00:00.123` é
instante; `12:00:00.000` não).

- ⚠️ **MEIO-PAR conta:** transferência em que uma ponta já está marcada e a
  outra ainda soma como receita (caso real, R$ 5.500). A régua só pula o par
  quando as DUAS já não contam.
- **Janelas da sugestão (nov/2026, relato do Breno):** o Bradesco não marca o
  Pix pra si mesmo (a ENTRADA no outro banco vem marcada) e o OF traz meses de
  histórico — R$ 30 mil de transferências dele contavam como gasto (jun–set),
  fora dos 60 dias que a tela olhava. Hoje `paresParaSugerir`: até 60 dias
  qualquer par (igual antes); de 60 dias a 1 ano SÓ o meio-par (o par sem
  nenhuma ponta marcada é onde mora a coincidência medida). Base: 53 → 217
  pares, os 164 novos todos meio-par, nenhum de 60 dias sumiu. "Marcar todas"
  no quadro (3+ pendentes). `eval:transferencia-propria`.
- **"Transferência entre minhas contas" na EDIÇÃO** (`services/marcaTransferencia.js`
  + espelho `lib/marca-transferencia.ts`, `eval:marca-transferencia` nos dois):
  o banco também marca demais — o Bradesco manda o PAGAMENTO DO FINANCIAMENTO
  (TED pro Itaú) como transferência, e não havia como desmarcar. Só lançamento
  do BANCO (`of_tx_id`; em manual a marca decide o saldo), nunca cartão (mexe
  na fatura), nem pagamento de fatura/ajuste (saem pela categoria). ⚠️ A
  categoria "Transferências" sozinha já tira a linha das somas: tirar a marca
  exige outra categoria (a tela avisa antes de salvar). Só vai no PUT quando
  MUDA. Não mexe em saldo. ⚠️ Latente: se o agregador REPROCESSAR a linha
  (`dedupReprocesso`), a escolha da marca não é levada pro sobrevivente (só a
  categoria é) — igual ao "É transferência" do quadro.
- ⚠️ **Marcar transferência usa `transferencia = true`**, não `ignorar_em`
  (que é das regras do cliente e pode ser sobrescrito). Consequência
  assumida: editar o VALOR depois não ajusta saldo — igual a qualquer
  transferência do sistema (`especial` no `alterarTransacao`).
- **Diagnóstico diário** (`services/diagnosticoFinanceiro.js` +
  `diagnosticoFinanceiroColeta.js`, JOB 1S às 04:30, aba "Saúde financeira" no
  /admin, migration **186**). Só LÊ dado de cliente; chama as MESMAS réguas
  acima — nenhuma regra paralela. ~5 min e ~2.000 idas (janela de 60 dias,
  fatura só de cartão com movimento); por isso roda em segundo plano e o
  painel lê o último retrato. ⚠️ "Fatura paga em aberto" compara o pago com o
  **TOTAL**, nunca com o restante (a 1ª versão acusou 10 pagamentos parciais).
  Hoje essa verificação dá **zero** — é a trava contra regressão do caso Vander.

### Conta fixa "paga" sem ter sido paga (out/2026)

Relato (Vander): *"nem paguei estas contas e já apareceram como pagas"*.
Três defeitos, todos corrigidos com eval:

- ⚠️ **A sugestão e a baixa automática do Extrato NUNCA RODARAM.**
  `baixaPrevisao.previsoesAbertas` pedia a coluna `ativo` (é `ativa`): o select
  falhava inteiro e a função devolvia `[]` desde 11/09, sem log. Agora a lista
  de colunas é conferida contra as colunas reais (`eval:casar-previsao` §9).
  **Lição:** teste de função pura não pega erro de consulta.
- **Conciliação automática de conta fixa** (`reconciliarPrevisto`) era 15% /
  R$ 5 sem descrição: a previsão "Luz" assumiu uma compra de farmácia. Hoje
  **2% / R$ 1 e candidata única**. Medido: 11 das 16 automáticas da base seguem.
- **Casamento da sugestão** (`casarPrevisao`): banda larga **15%**; além de 5%
  exige **nome ou categoria** em comum; categorias específicas **diferentes
  barram** nas duas bandas; ordena por **valor**; automático exige valor exato,
  nome ou categoria. Conferido contra as sugestões reais da base (9, todas
  plausíveis, vindo de 13 com 6 absurdas).
- **Amarrar cobrança do mês anterior** (`quitacao.pagamentoDeOutroMes`): recusa
  lançamento de **mês anterior** e **mais de 20 dias** antes do vencimento.
  Atrasado vale sempre (pendência); adiantado no mesmo mês também.
  Medido: 5 de 426 ligações da base tinham essa cara (3 eram do Vander e foram
  desfeitas; backup em scratchpad da sessão).
- ⚠️ **PENDENTE — decisão do dono, nada foi mexido:** brunopelissoli ("LP Internet"
  de 09/09 ligado a outubro), valterribeirosilvas (condomínio de 28/09 ligado a
  outubro) e uma "Claro ← Pix enviado Ebanx" conciliada pela regra automática
  antiga. Desfazer = zerar `recorrencia_id`/`competencia` da transação (mais
  `recorrente=false` se estava true), como foi feito no Vander.

---

## Outubro/2026 — o que entrou além da conciliação

### Open Finance: o agregador REPROCESSA e regrava tudo com id novo

Relato (Mayra): cartão duplicado. A Celcoin às vezes reprocessa as transações com
`of_tx_id` NOVO; como o sync dedupa por `of_tx_id`, a cópia velha fica. Medido:
**1.094 linhas extras, R$ 302.953 inflados, 39 usuários, 84 contas/cartões**.

- **`services/dedupReprocesso.js`** (`planejarDedupReprocesso`, `eval:dedup-reprocesso`)
  + `polpCelcoinSync.reconciliarReprocesso`, no sync de cartão E de conta.
- ⚠️ **Critério de ORIGEM, nunca "mesma data+valor+descrição" solto** (apagaria
  duas compras iguais). Só é cópia velha a linha cujo `of_tx_id` o agregador NÃO
  manda mais **e** que tem gêmea exata (dia+valor+descrição+parcela) cujo id ESTÁ
  no batch atual. Manual nunca. A categoria corrigida à mão passa pro sobrevivente.
- Limpa sozinho o que está na janela de 90 dias (444 linhas) e previne o futuro.
  Interruptor `OF_DEDUP_REPROCESSO=0`.
- ⚠️ **Backlog >90 dias NÃO foi limpo — decisão do dono** ("se os clientes
  reclamarem, apagamos"). Não limpar por iniciativa própria.

### Conexão avulsa ANUAL não perde o que foi pago (Stripe)

Relatos (gilbertojun, Davidson): pagaram 1 conexão anual (R$ 60), tentaram subir
pra 2, a proration falhou, o Stripe cancelou a assinatura e o webhook **zerou**
`of_conexoes_pagas` — levando a conexão já paga. Recebiam aviso de corte do JOB 1R.

- **`lib/conexao-of-encerramento.ts`** (`decidirEncerramentoConexao`,
  `eval:conexao-encerramento`): anual pré-pago mantém a quantidade PAGA até
  `of_conexoes_pagas_ate` (migration **180**); mensal cancelado zera; sem dado ou
  prazo vencido zera (lado seguro).
- ⚠️ **Quantidade e prazo saem das invoices PAGAS** (`subscription_create`/`cycle`),
  nunca da proration que falhou — creditar só o pago nunca dá conexão de graça.
- Migrations **180** e **185** restituíram à mão os dois casos que já tinham passado.
- **183** (`of_assinatura_fim`, `of_fim_avisado_em`): a Polp cobra por
  CONSENTIMENTO ATIVO, não por uso — pausar o sync não para a cobrança; só cortar.

### Vitalício pode migrar pra assinatura sozinho

Relato (Yoshima): vitalício queria 3+ bancos; R$ 6/conexão inviabilizava.
- `lib/ofertas-plano.ts`: vitalício agora **vê a grade de assinaturas** (não a
  Completa, que já tem). Confirmação forte: a troca é **irreversível**.
- Webhook `checkout.session.completed` de plano recorrente zera o vitalício —
  senão `acessoOpenFinance` seguia dando franquia 0. Só nesse caminho deliberado.
- ⚠️ `window.confirm` foi trocado por diálogo próprio em Planos/Configurações/
  Dívidas: no navegador do WhatsApp o `confirm()` some e devolve `false`.

### Assinante que compra o vitalício: a mensalidade PARA (nov/2026)

Caso real (Cesar): assinante Premium mensal comprou o vitalício em 20/08; a
assinatura seguiu cobrando R$ 29,90/mês, e o `/api/stripe/sync` regravou o
plano com a validade DELA. Quando a data passou, o `exigirPlano` o deixou
`inativo` — pagando os dois, sem acesso. Regra pura em
`lib/assinatura-vitalicio.ts` (`eval:assinatura-vitalicio`, 34, 11/11):

- `ativarVitalicio` encerra as assinaturas de PLANO (ativa → no fim do período
  pago; pendente → já). A da conexão de Open Finance fica.
- `/api/stripe/sync` e o "Sincronizar com Stripe" do admin: numa conta
  vitalícia, só assinatura criada DEPOIS do `vitalicio_em` manda no plano (a
  troca deliberada — e aí zeram `vitalicio`, como o webhook). Ignoram o add-on.
  O do admin não deixa mais vitalício sem assinatura como `inativo`.
- Backend `exigirPlano` não expira vitalício (`eval:plano-vitalicio`).
- ⚠️ **Assinante trocando de plano cria uma SEGUNDA assinatura** (o portal do
  Stripe está sem troca de plano; "Mudar de plano" abre checkout novo). 1 caso
  (Danilo: Premium + Platinum anuais, ficou Premium). Decisão pendente do dono.

### Venda escondida SÓ dentro do app nativo (`useEhAppNativo`)

Relato (Lushima): os planos não apareciam nem no Chrome do Android. O TWA
compartilha storage com o Chrome da mesma origem, e a origem `android` é
persistida — a trava do Play escondia a venda até no navegador.
**`useEhAppNativo` (`lib/useOrigem.ts`) = origem android E janela standalone.**
⚠️ Toda trava de venda por política do Play usa ESTE hook, não o `ehAndroid`.

### Vírgula OU ponto em todo campo de valor — `parseNumeroDigitado` (`lib/formato-br`)

Relato (Vander). `<input type=number>` segue o idioma do navegador, e cada
formulário convertia de um jeito, errando EM SILÊNCIO: `"1.500,00"` → 1,5 (~20
lugares) e `"2911.60"` → 291160 (Extrato, investimento, relatórios).
- Regra única: último separador é o decimal; repetido é milhar; um só é decimal,
  **exceto** dinheiro com 1–3 dígitos + 3 (`"1.234"` = mil). Cota/preço/taxa usam
  `{ dinheiro: false }` (`"0,125"` é fração). Lixo vira `NaN`, nunca número inventado.
- Campos decimais viraram `type="text" inputMode="decimal"`. `eval:formato-br`.
- ⚠️ Campo novo de valor: **use `parseNumeroDigitado`**, nunca `parseFloat`.

### Falha de leitura não pode parecer "vazio"

Relato (Fabricio): *"digitei meus investimentos o dia todo e sumiram"* — os 77
estavam no banco; a BUSCA falhou e a rota respondia **200 com `[]`**. Hoje erro
de leitura vira 500 e a tela diz "não consegui carregar — eles continuam
salvos" com "Tentar de novo". ⚠️ Mesma família dos `const { data }` sem `error`.

### Outros

- **Importar PDF** (fatura/extrato): `lib/importar-pdf.ts` (puro, `eval:importar-pdf`)
  + `app/api/importar/pdf` — extração roda no SERVIDOR (pdf.js no navegador quebra
  no Turbopack; `serverExternalPackages: ['pdfjs-dist']`). Máx 4 MB, nada gravado,
  sempre passa pela tela de revisão. PDF escaneado não lê.
- **Alterar pelo zap no formato curto `<ID> <campo> <valor>`** (Fabio): sem verbo, a
  frase criava transação nova. ID no começo (6 caracteres com dígito E letra) +
  campo conhecido. A confirmação ensina a corrigir.
- **Fatura legada "Cartão de Credito"** não conta como consumo
  (`ehPagamentoFaturaLegado`, back + espelho no front) — afogava o relatório do
  Vander (R$ 2.494,83). ⚠️ Fica FORA de `ehPagamentoFatura`, que governa SALDO.
- **Transações: total do filtro no TOPO da lista** (Bruno) — receitas, despesas e
  "Resultado do filtro" logo abaixo do cabeçalho; rodapé só em lista > 8 linhas.
- **Aviso "Transferir entre contas" no Nova Transação** (Vander): descrição com
  "transfer…" (ou categoria Transferências) + 2+ contas → link pra
  `/contas-bancarias?transferir=1`, que abre o modal. Aviso, não bloqueio.
  ⚠️ **"Transferências" é categoria de RECEITA de propósito** (314 grupos assim, 1
  como despesa): não aparece em Gasto. E categoria que "sumiu" do modal quase
  sempre é `ativa = false` — a exclusão é soft delete. Conferir antes de supor bug.
- Detalhe da fatura mostra o **período do ciclo** no ranking (relatório agrupa por
  mês, cartão por fatura); desligar dívida dos previstos **pede confirmação**;
  **6 cores de tema sóbrias** (`eval:paletas`).
- **Negócios multiusuário** (fases 3–5: Acessos, convite de empresa, "por <nome>"):
  memória `project-negocios-multiusuario`.

## Valor FÓSSIL no cartão: o sync não gravava "eu não sei" (set/2026)

Relato: Mercado Pago **R$ 4.274,85 na Sora × R$ 689,23 no banco**. Não era erro
de cálculo — era um número de agosto que ninguém mais atualizava.

⚠️ **MODALIDADE QUE O CARTÃO NÃO TEM DERRUBAVA OS DOIS CONSENSOS.** O emissor
manda três linhas em `limits[]`, todas `MODALIDADE_OPERACAO` e todas do mesmo
plástico:

```
SAQUE_CREDITO_EXTERIOR   limite      0,00   usado      0,00
SAQUE_CREDITO_BRASIL     limite      0,00   usado      0,00
CREDITO_A_VISTA          limite  2.900,00   usado    655,93
```

As duas de saque são modalidades **não contratadas**: "usou 0 de 0" não informa
nada. Mas `usadoDoCartao` via {0, 0, 655.93}, declarava discordância e devolvia
`null`; e `limitePorModalidade` via tetos {0, 2900} e recusava com "DISCORDAM do
teto". Sem `used_amount` a **regra de ouro não roda**.

⚠️ **E AÍ VEIO O GOLPE: `patchSaldo` NÃO GRAVAVA `null`.** Era
`saldo == null ? {} : { saldo }` — sem valor, o sync **não tocava na coluna**, e
`wallets.saldo` ficava com o número de um sync anterior ao breaking change de
24/08/2026. **Para sempre.** A tela exibia a fatura de agosto, **já paga**, como
se fosse a de hoje. Hoje quem decide é `patchDoSaldo(saldo, limiteRespondeu)`,
que distingue os dois silêncios igual a `limite`/`of_limite_usado`:
- banco **não respondeu** sobre limites (`limits` null, ou a chamada falhou) →
  `null` é ausência de dado, **não toca na coluna**. Soluço de rede não pode
  zerar a fatura de ninguém — era isso que o patch antigo protegia.
- banco **respondeu** e não deu pra derivar → `null` é RESPOSTA ("hoje não sei"),
  **grava** e a tela cai no ciclo auditável.
- ⚠️ **Escopado a cartão de graça:** `_limiteRespondeu` só existe em
  `normalizeCartao`. Em conta bancária a flag nunca é true, e `null` lá apagaria
  o dinheiro da pessoa da tela.

⚠️ **A PROVA de que a linha sobrevivente é a do cartão é a aritmética do PRÓPRIO
BANCO:** `2.900,00 − 655,93 = 2.244,07` = `available_amount`, ao centavo (o mesmo
teste que `tetoEfetivo` já usa). E o 655,93 bate **ao centavo** com a nossa soma
auditável do ciclo aberto — nossos dados estavam completos, faltava o consenso.

**Nenhum limiar calibrado foi tocado.** `TOLERANCIA_SOMA` e
`quitadaDepoisDoFechamento` ficaram como estavam: com o simulado fora de cena,
`simuladoEhOLimiteUsado` recusa o fóssil sozinho, a competência fechada aparece
**quitada** (soma do ciclo 4.018,54 = pagamentos 4.018,54) e a tela pula pra
seguinte, que é o que o banco mostra. Cheguei a suspeitar de circularidade no
`quitadaDepoisDoFechamento` — ela se dissolve sozinha.

**Raio de impacto medido (12/09/2026):** 60 cartões de OF, 44 com `saldo < 0`,
**9 no estado fóssil** (`saldo < 0` + `of_limite_usado` nulo) somando
**R$ 11.346,27** exibidos sem confirmação da API — **7 deles Mercado Pago**.
Desses 9, **6 se corrigem no próximo sync**; **3 não** (1 celcoin e os 2 do
trilho legado `polp`, todos **sem conexão viva** — sync que não roda não
corrige nada).

⚠️ **Pendente conhecido:** cartão de OF com **conexão morta** segue exibindo o
último valor que recebeu, e nenhuma das duas correções o alcança. Anular o saldo
ali só trocaria um número velho por um ciclo velho — precisa de decisão de
produto ("conexão expirada, reconecte"), não de aritmética.

Travado em `eval:celcoin` §15 (as 3 linhas do payload vivo, + o NuPay e os tetos
divergentes seguindo recusados) e §16 (`patchDoSaldo`: calar × apagar).

## Parcela cobrada NÃO é `pago` (set/2026)

Relato: o comando **"parcelas"** no WhatsApp listou *JIM.COM PROSED ES* como a
pagar, com as duas parcelas cobradas — e o cliente viu a 2/2 nas transações de
setembro enquanto o app do Mercado Pago a mostra em "3 de agosto".

- ⚠️ **A DATA ESTAVA CERTA.** O app do MP lista toda parcela com a data da
  COMPRA. Prova: o ciclo 09/08→08/09 com a 2/2 soma **R$ 4.018,54**, igual aos
  pagamentos do banco no centavo. Não "corrigir" a redistribuição.
- ⚠️ **O `pago` é que ficava velho.** Parcela futura nasce `pago: false` (painel,
  WhatsApp e sync) e **nada a vira quando o dia chega**. A reconciliação do sync
  só reescrevia a linha quando a data divergia. Medido: **30 do OF**
  (R$ 14.270,19, 13 clientes) e **240 manuais** (R$ 21.812,15).
- **Regra:** cobrada = `pago` **ou** dia (em SP) ≤ hoje —
  `parcelaJaCobrada`/`agruparParcelas` em `services/consultaParcela.js`. Com o
  total conhecido, **pagas = total − a vencer** (cobre a 1/2 que veio sem
  marcador e o legado "Desc (2/3)", que só busca as não pagas). O texto diz
  **"cobradas"**: a parcela da fatura aberta saiu do cronograma, mas a fatura
  pode não ter sido paga.
- **"antecipar parcela" ignora a já cobrada** — debitaria a conta por um valor
  que a fatura também cobra.
- **Sync:** `patchReconciliacaoParcela` refresca o `pago` na data certa, e
  **só de false pra true** — parcela ANTECIPADA é paga com data futura e o sync a
  devolveria pra "a pagar". Migration **167** corrige o histórico do OF.
- ⚠️ **As 240 manuais NÃO foram tocadas** (decisão do usuário pendente). O
  comando já as trata pela data; o `DetalhesCartaoModal` ainda oferece
  "Antecipar" nelas e o filtro "pendente" de /transacoes ainda as conta.
- Travado em `eval:consulta-parcela` §6 e `eval:reconciliar-parcelas` §6.

### Na TELA a parcela de cartão não é "Pendente" (nov/2026)

Relato (Arisson): "lancei 1.000 em 5x no cartão; a 1ª aparece paga e as
outras pendentes". A aba Transações pintava as parcelas futuras de âmbar e o
quadro "Pendentes · a pagar" as somava — sendo que elas são cobradas DENTRO de
faturas, que já têm a própria conta. Medido: 2.276 manuais + 1.511 do banco em
82 grupos; 995 já cobradas seguiam "Pendente" pra sempre.

- ⚠️ **O `pago` NÃO MUDA — decisão.** `pago = false` com data futura é "não
  cobrada nem antecipada" (comando "parcelas", "Antecipar" no painel e no zap,
  `patchReconciliacaoParcela`); `pago = true` com data futura é ANTECIPADA.
  Marcar tudo pago na criação quebraria os três. A correção é de LEITURA.
- Regra única: `lib/situacao-transacao.ts` (`eval:situacao-transacao`, 14/14
  mutações). Só parcela de cartão (Crédito, Gasto, não transferência,
  `parcela_total > 1`): dia chegou → "Pago" (igual à 1ª); dia não chegou →
  "Fatura de jan/27" (ciclo que CONTÉM o dia, o mesmo da visão "Por fatura").
  Compra de cartão SEM parcela não muda (pode ser previsão de conta fixa).
- Usada na linha, no filtro de status, no quadro Pendentes e no CSV da aba
  Transações, e nos "Recentes" do dashboard. Relatórios já tirava cartão.
- ⚠️ Achado do eval, NÃO corrigido: no cálculo canônico do ciclo
  (`cicloFatura`/`ciclo-fatura`), cartão que fecha 28 e vence 29–31 (ou fecha
  30 e vence 31) tem, em mês curto, DOIS ciclos seguidos com a mesma
  competência — `cicloPorCompetencia` devolve o outro.

## Conta do Open Finance: saldo NUNCA à mão, e a tela diz isso (set/2026)

Relato com vídeo: *"a Sora não sincroniza"* — o cliente lançava pelo app e o
saldo da conta não mudava. A conta era do Open Finance e o painel estava
**certo** (o saldo é o do banco). O defeito era outro: **nada avisava**, e o
**WhatsApp mexia** no saldo da conta do banco (5 arquivos sem trava), então o
mesmo lançamento andava o saldo por um canal e não pelo outro — e o do zap
voltava sozinho no sync seguinte. De quebra, o lançamento manual vira
**duplicata** quando o banco traz a mesma movimentação (medido no cliente: 5
manuais em contas do banco, 1 já duplicada).

- **`services/saldoCarteira.js` é a porta única** (`moverSaldo`, `gravarSaldo`):
  pula conta com `of_conta_id` e, se o objeto não trouxer a coluna, **lê**.
  ⚠️ Código novo que mexe em saldo passa por ela — nunca `update({ saldo })`
  direto. Usada no zap (salvar, apagar, mover de conta, pagar parcelas,
  confirmar recorrência, transferir, `contaDebito`) e no painel (transferir).
- **"Adicionar/alterar saldo" pelo zap numa conta do banco RECUSA explicando** —
  o ajuste seria desfeito no sync e deixaria um lançamento de Ajuste sem
  dinheiro por trás. No painel, o POST (é o "Ajustar") e o PUT ignoram o
  `saldo` de conta do banco; o resto da edição vale.
- **A tela explica:** selo **"Banco"** no seletor de contas e aviso ANTES de
  salvar no `NovaTransacaoModal` (aviso, não bloqueio); no card da conta,
  **"Saldo do banco · atualizado há X"** (`of_consent_id` ↔
  `of_conexoes.external_id`, lido com `useSWR` direto — `useApi` cobriria a
  página no LoadingGate); sem **"Ajustar"** e sem campo de saldo na edição.
- O zap acrescenta à confirmação: *"… está conectada ao seu banco: o saldo vem
  de lá … se aparecer repetida, é só apagar esta."*
- Travado em `eval:saldo-conta-banco` (zap + rotas do painel, sempre em par
  conta do banco × manual); 9 mutações, 9 mortas.

## Conexão ENCERRADA agora é dita na tela (set/2026) — `lib/conexao-of.ts`

Relato: *"a fatura do BTG não bate com o que o banco fechou"*. Não era cálculo:
o cliente **desconectou** o BTG em 09/09 e reconectou em 12/09, e o
consentimento novo trouxe só a conta corrente. O cartão ficou preso ao
consentimento morto (sem transação desde 05/09, sem a fatura que fechou 15/09)
e a tela seguia exibindo o valor como se fosse de hoje. Medido na base:
**19 carteiras de OF (9 cartões) em 7 grupos** nesse estado.

- Conta com `of_conta_id` cujo `of_consent_id` **não está** em `of_conexoes`
  (desconectar move a linha pro histórico) = conexão encerrada.
- ⚠️ **Só afirma com a lista em mãos**: se a busca falhar, nada é marcado —
  alarme falso faria o cliente reconectar banco que funciona. Carteira sem
  `of_consent_id` (legado) nunca é marcada.
- Aparece no card do cartão (aviso + link pra reconectar), no card da conta
  (no lugar do "Saldo do banco") e como selo **"Desatualizado"** nos cartões de
  Previstos. Resolve o pendente "cartão de OF com conexão morta".

### As mensagens de conexão se contradiziam (set/2026)

Relato do mesmo cliente do BTG, com dois prints lado a lado: o card do cartão
dizia **"Conexão com o banco encerrada · Reconecte o banco"** enquanto a aba
Open Finance, na mesma conta, dizia **"Conectado · há 3 min · não precisa
reconectar"**. Ele apontou a contradição — e estava certo.

- ⚠️ **AS DUAS ERAM VERDADE.** O BANCO estava conectado; o que morreu foi o
  consentimento ao qual AQUELE cartão estava preso. O erro era o **SUJEITO**
  da frase: o título falava do banco quando o fato é sobre a carteira. Hoje é
  **"Este cartão parou de atualizar"** / **"Esta conta parou de atualizar"** —
  sem a palavra "banco" no título, não há contradição com a linha da conexão.
- ⚠️ **Não manda mais só "reconecte".** Ele já havia reconectado **duas**
  vezes. Reconectar não traz o cartão quando o banco não o libera, e repetir a
  instrução joga o cliente num laço — **cada volta cria um consentimento novo,
  que a Polp cobra**. O texto passou a dar a segunda saída.
- ⚠️ **Depois das 48h sobrava o SILÊNCIO.** O aviso "o cartão pode levar
  algumas horas" some às 48h de propósito (em conexão velha sem cartão a
  explicação quase sempre é "essa pessoa não tem cartão nesse banco"), mas
  **nada entrava no lugar** — e era o silêncio que empurrava pra reconexão em
  looping. Agora entra uma linha **MUDA, não âmbar**, afirmando só o fato:
  "esta conexão trouxe apenas contas, sem cartão de crédito". Muda porque pra
  maioria das conexões velhas sem cartão isso é normal, e alarme ali é ruído.
- **Medido na conta dele (24/09):** BTG reconectado em 23/09 22:58,
  sincronizando **sem erro** (último sync 20:15), trazendo **só a conta
  corrente**. O cartão não vem do banco, e a carteira antiga **já não existe**
  na base — zero carteiras com "EQI" em toda a base.
- ⚠️ **`wallets` não guarda a instituição** (29 colunas, nenhuma), então não dá
  pra saber, no front, se a conexão viva é do MESMO banco da carteira órfã.
  Adicionar a coluna não resolveria: carteira órfã nunca mais é sincronizada,
  então ficaria nula justamente nas linhas que precisam dela. Por isso o fix
  é de **texto**, não de dado.
- ⚠️ **A coluna é `of_conexoes.instituicao`**, não `instituicao_nome` — ler o
  nome errado devolve `undefined` e o diagnóstico mostra o `provider`
  ("polp-celcoin") no lugar do banco. Custou uma rodada de medição.

## Transações "Por fatura" + a lista da fatura como fonte única (out/2026)

Pedido de cliente (Eduardo): ver os gastos do cartão pelo mês em que são
PAGOS. Primeiro passo entregue: a aba Transações ganhou **Por mês | Por
fatura** — escolhe o cartão e navega pelas faturas (‹ Fatura de novembro ›).

- ⚠️ **SÓ A FONTE DA LISTA MUDA.** Filtros, totais, seleção, edição e exclusão
  são os mesmos da visão por mês, operando sobre os lançamentos da fatura.
  **Nenhum total do painel, dos relatórios ou do WhatsApp muda.** As edições
  passam por `mLista` (ponto único): cai no cache da visão na tela e revalida
  a do mês por trás.
- ⚠️ **QUAIS LANÇAMENTOS = `lib/fatura-lista.ts`**, a mesma regra do
  `DetalhesCartaoModal` (era inline nele e foi MOVIDA, não reescrita).
  `eval:fatura-lista` compara com a cópia congelada da lógica antiga (4.000
  casos) e com 4 mutações mortas; com dados reais, **1.685 de 1.685 faturas
  idênticas**. A busca (rede) fica em `lib/fatura-lista-busca.ts` — separada
  pra o eval rodar sem cliente do Supabase.
- ⚠️ **O VALOR da fatura no topo vem de `/fatura/status` (faturaVista)**, nunca
  da soma da lista — quando diferem, a tela explica (parcelas que só o banco
  conhece, saldo da fatura anterior). Só compara na mesma moeda.
- ⚠️ **ACHADO: o critério "híbrido" (`of_bill_id` da competência) NUNCA rodava
  de verdade no modal.** O id chegava depois de a lista ser montada: ao abrir
  ia `null`; ao NAVEGAR ia o da fatura ANTERIOR (sempre errado). A lista agora
  fixa `null` — igual ao que a pessoa via ao abrir — e a navegação parou de
  usar o id errado. **Ligar o híbrido de verdade muda a lista de 107 das 727
  faturas (15%), algumas esvaziam** (o agrupamento do emissor nem sempre bate
  com o ciclo cadastrado). É decisão própria, com medição própria — não ligar
  como efeito colateral.
- Na visão por fatura somem o filtro de conta, a aba Arquivadas e as contas
  fixas do mês (não se aplicam). "Ver detalhes e pagamento da fatura" abre o
  mesmo modal da tela de cartões, na mesma fatura.
- **Fase seguinte (plano aprovado, não iniciado):** opção por cartão de
  contar as compras no MÊS DO VENCIMENTO nos relatórios/painel/limites/zap —
  ver o plano de 5 fases na conversa de 21/10/2026 (começa por simulação só
  leitura; a opção só aparece pros clientes quando TODAS as telas seguirem).

## Transações → "Cartões: Compras | Faturas" (nov/2026)

Pedido do Arisson: ver Transações como o extrato do banco — o que saiu das
contas e, de cada cartão, só a fatura do mês. Decisão do dono: o topo soma
"contas + faturas do mês".

- Regra: `lib/faturas-na-lista.ts` (`eval:faturas-na-lista`, 46, 16/16).
  "Fatura do mês" = a que VENCE no mês (visão de caixa). Valor PRONTO do
  servidor (`/wallets/faturas`, deslocamentos d−1 e d — a "atual" de cada
  cartão vence neste mês ou no seguinte). Status: Em aberto / Vence hoje /
  Parcial / Atrasada / Paga. Tocar abre o `DetalhesCartaoModal` na fatura.
- ⚠️ **SÓ A TELA MUDA.** Dashboard, relatórios e WhatsApp seguem contando as
  compras pela data. CSV exporta os LANÇAMENTOS (com as compras do cartão).
- ⚠️ Pagamento da fatura feito pela Sora ("Fatura <cartão>", categoria Fatura,
  inclusive "· Esposa (externo)") sai da lista e entra DENTRO da linha da
  fatura. O que o banco manda ("PAGAMENTO FATURA…") não diz o cartão: fica na
  lista. Esconder dinheiro saindo da conta é pior que repetir.
- Cartão em outra moeda sem cotação: as compras dele ficam (sumiriam sem nada
  no lugar). Enquanto as faturas carregam (ou se falharem) a lista é a de
  sempre, com faixa avisando. Preferência por aparelho
  (`sora-transacoes-cartoes:<userId>`). Só na visão por mês.

## Compra do cartão DIVIDIDA com outra pessoa (nov/2026) — migration 206

Pedido do Arisson: "geladeira de R$ 3.000 em 10x de R$ 300, minha esposa
paga metade". Etapa 1 (decisão do dono): **a compra continua INTEIRA** nos
totais e na fatura (bate com o banco); a parte da outra pessoa é o que ela
deve. **Etapa 2 (não feita, decisão do dono):** contar só a parte do cliente
nos relatórios — mexe em todas as somas do app, do tamanho do "ajuste de saldo".

- Dados: `transacoes.dividida_com` + `parte_outro` (por linha/parcela) e a
  tabela `divisoes_acertos` (o que a pessoa já acertou de uma fatura;
  `transacao_id` ON DELETE CASCADE).
- Backend: `services/divisaoCompra.js` + `routes/divisoes.js`
  (`eval:divisao-compra`, 70, 22/22; migration testada no PGlite). Só compra
  de cartão na moeda do grupo. Metade: o centavo ímpar fica com quem passou o
  cartão. Valor fixo maior que alguma parcela: NADA é gravado. Parcelas irmãs
  = mesmo `parcela_grupo` + total + cartão (regra do "aplicar nas parcelas").
- Acertos: **conta manual** → a Sora lança a entrada (Reembolso,
  `transferencia: true`: fora das receitas) e o saldo sobe; **conta do banco**
  → 409, o caminho é LIGAR o Pix que chegou (`vincular` marca a entrada como
  transferência; desfazer devolve); **na fatura** → o "Pagar fatura" manda
  `acerto_pessoa` na linha paga por fora; **de outro jeito** → só anota.
  ⚠️ A tabela é conferida ANTES de mexer em dinheiro; se o acerto não grava,
  a entrada sai e o saldo volta ao valor LIDO ANTES (não desconta duas vezes).
  Desfazer o "pagou na fatura" tira só a marcação (o pagamento se desfaz na
  lista de pagamentos da fatura).
- Painel: `lib/divisao.ts` (`eval:divisao` compara com o backend, 14/14),
  `components/divisao/` (`CamposDivisao` no Nova transação, `DividirCompraModal`
  no menu da compra — o "Dividir" antigo virou "Dividir em categorias" —, e
  `DivisoesDaFatura` no detalhe da fatura). "Quem deve quanto" é calculado
  sobre as MESMAS compras que o detalhe lista. O `PagarFaturaModal` descobre
  as partes sozinho (só se o grupo já dividiu algo: `/divisoes/pessoas`).
- ⚠️ **Cobrar no WhatsApp é BOTÃO, não `<a href>`** — ver "UTMify" abaixo.
  Abre o WhatsApp do próprio cliente (sem custo na Meta, sem guardar o
  telefone da outra pessoa).
- Sem a 206: dividir responde 503 sem jargão; a compra nova é lançada e a tela
  avisa que não foi dividida; leituras voltam vazias.
- ⚠️ Latente: se o agregador REPROCESSAR uma compra do banco (id novo), a
  divisão não vai pro sobrevivente (`dedupReprocesso` leva só a categoria).
- Testado na tela em produção com servidor simulado (backend suspenso).

### ⚠️ A UTMify marca links do wa.me com caracteres invisíveis (nov/2026)

O script de UTMs (`components/analytics/UtmifyPixel.tsx`, no app inteiro)
reescreve todo `<a href="https://wa.me/...?text=...">` e enfia 8 caracteres
invisíveis (U+206C/U+206D) depois da 1ª letra do texto. Medido na aba
WhatsApp do painel: os exemplos chegavam como "g…astei 50 no mercado" e o
leitor local NÃO reconhecia mais o comando (caía na IA ou "não entendi").
- Backend: `processarMensagem` limpa mensagem e legenda na entrada
  (`services/textoEntrada.js`, `eval:texto-entrada`; o ZWJ fica, é dos emojis).
- Mensagem pra OUTRA pessoa (cobrança): abrir por botão (`window.open`), que o
  script não toca. Links de mensagem a humanos que seguem `<a>` (admin →
  cliente, cobrança do Negócios, convite) chegam com a marca invisível —
  não quebra nada pra quem lê, mas é rastreio na mensagem do cliente.
- ⚠️ Escrevendo arquivo por ferramenta, `​` vira o PRÓPRIO caractere.
  Conferir os bytes; o "tirar acento" (`̀-ͯ`) de 3 libs estava assim.

## Extrato Futuro: período e FATURAS com conta de pagamento (set/2026)

- ⚠️ **As faturas NUNCA entravam no extrato**: o código passava
  `Array.isArray(fatData) ? fatData : []`, e a API devolve `{ faturas }`. Hoje
  entra a lista já convertida pra moeda do grupo. **Dívidas entram desde
  18/09** (relato de cliente): a data sai de `proximoVencimento`, a mesma do
  card — não reprojeta parcela paga adiantado nem a 1ª no mês da contratação.
- **Pulada tem volta:** o extrato lista "Puladas neste período" com "Voltar a
  prever", e o selo "pulado este mês" do card de contas fixas tem "desfazer"
  (`removerAjuste` existia e nenhuma tela chamava).
- **De qual conta sai a fatura:** `wallets.conta_pagamento_id` (migration
  **170**, por ID — renomear não desliga). Escolhida tocando na linha da fatura;
  sem conta, a fatura só aparece em "Todas as contas", e o filtro por conta
  **avisa** quantas ficaram de fora. `PUT /wallets/:id` só aceita conta de débito
  do mesmo grupo (`eval:saldo-conta-banco` §7).
- **Período:** este mês / 30 / 60 / 90 dias / 6 meses ou data livre, **sempre a
  partir de hoje** (o saldo de partida é o de agora). Meses além dos dois de
  chave canônica vêm numa chave `useSWR` só — `useApi` cobriria a página no
  LoadingGate a cada troca.

## Dashboard: lançamentos de cada categoria (set/2026) — `CategoriaDetalhe`

Pedido de cliente: ver quais lançamentos formam o total de uma categoria em
"Principais gastos". **Mouse**: painel ao lado depois de 280ms (sem a espera,
descer pela lista abriria sete). **Toque/clique**: expande embaixo — no toque
não existe hover, então é o caminho principal no celular.
- ⚠️ **Buscado só quando abre**: o `txsMes` do dashboard vem SEM descrição
  (colunas enxutas pelo egress), e carregá-la pra todo mundo a cada visita
  custaria mais do que buscar uma categoria sob demanda.
- ⚠️ **A lista tem de fechar com o total**: mesma regra do
  `resumoTransacoes.ehTransferencia` (tira transferência, pagamento de fatura,
  ajuste e "não considerar") e mesma categoria EXATA do `por_categoria`.

## "Paguei" dos Previstos debita o saldo (set/2026)

Relato de cliente com conta manual: o saldo "criava dinheiro". A baixa
(`POST /api/previstos/quitar`) gravava a transação paga **sem debitar** a conta,
e o "Ainda não paguei" usa o `PUT`, que **devolve** o valor — Paguei → Não paguei
somava R$ 1.700 do nada. Hoje a regra mora em `services/quitacao.js`
(`eval:quitacao`, passa pelas rotas reais com banco falso).

- A aritmética é a do `PUT` (efeito = pago ? ±valor : 0): os dois botões são
  inversos exatos. Mesmo `especial` (transferência/fatura não mexem).
- ⚠️ **Nunca em conta de Open Finance nem em moeda estrangeira.** OF é a regra de
  ouro; estrangeira porque o `PUT` devolve em reais e o saldo dela é na moeda
  dela (3 carteiras na base, nenhuma baixa pelo painel). Os TRÊS — `POST`, `PUT`
  e `DELETE` de transação — passaram a pular carteira OF juntos: um pulando e
  outro não faz criar+apagar não voltar ao zero.
- **Data de pagamento no futuro → 400** (havia um "pago" em 06/11 feito em
  setembro). A tela sugere hoje e trava o botão com o motivo escrito.
- **Ocorrência pendente volta a ser paga** (antes respondia "já quitada" e não
  fazia nada). O `update ... eq('pago', false)` é a trava: só um toque vira e
  debita. Dois toques simultâneos no insert: quem não é a 1ª linha se apaga.
- ⚠️ **"Dar baixa" da SUGESTÃO do banco amarra, não cria.** Mandava pro caminho
  de criar: duplicava a cobrança que já veio no extrato — e com o débito novo
  tiraria o valor de uma conta manual por um pagamento que saiu de outra. Agora
  a tela manda `transacao_id` e a rota faz o mesmo da baixa automática.
- ⚠️ Baixas ANTIGAS pelo painel não debitaram; apagá-las ainda estorna. Medido:
  só as 2 do cliente do relato, e nenhuma ficou paga.

## Transações: saldo da conta filtrada = Extrato (set/2026)

Com o filtro numa conta, o card "Saldo em contas" seguia somando todas, e o
rodapé chamava de **"Saldo"** o receitas − despesas da lista (R$ 20.570,36 lido
como saldo de uma conta com R$ 5.217,71).

- Conta de DÉBITO no filtro → card "Saldo em <conta>" + **previsto do fim do
  mês**; o rodapé ganha linha própria com saldo atual/previsto e o antigo
  "Saldo" virou **"Resultado do filtro"**. Pendentes separa a receber/a pagar.
- ⚠️ **O previsto sai do motor do Extrato** (`lib/saldo-conta.ts`), e o Extrato
  passou a usar o MESMO `saldoInicialDaConta`. `eval:saldo-conta` trava a
  igualdade em todo dia do mês com os dados reais (R$ 15.568,01).
- ⚠️ **`useSWR` direto, não `useApi`**, pros dados do previsto: o `useApi`
  registra no `LoadingGate` e cobriria a página inteira só por escolher uma
  conta no filtro. Chaves canônicas (`chave.ocorrencias` é nova), então quem
  passou pelo Extrato não paga requisição.
- ⚠️ O `mutate` importado de `'swr'` fala com o cache PADRÃO, não com o
  `localStorageProvider` do app — use o de `useSWRConfig()`. (O
  `mutateGlobal` que já existia no `GastosFixosSection` é no-op por isso.)

> ⚠️ **PENDENTE (decisão do usuário): o Extrato Futuro nunca recebeu dívidas
> nem faturas.** O `PrevistosClient` passa `Array.isArray(divData) ? divData : []`,
> mas a API devolve `{ dividas }` e `{ faturas }` — sempre `[]`, desde a criação
> da aba. Com filtro de conta não muda nada (nenhuma das duas tem conta de
> débito); em "todas as contas" o extrato sai sem as faturas e parcelas. Ligar
> muda os números da aba e exige decidir a parcela de dívida JÁ paga no mês
> (hoje `linhasDoMes` a projeta mesmo assim).

## Receitas fixas no WhatsApp + "quanto tenho a receber" (nov/2026)

Relato (Fábio): "quais minhas receitas fixas?" respondia "nenhuma receita fixa
cadastrada" com duas no painel, e "quanto tenho a receber ainda no mês" não
citava a 1ª parcela do 13º.

- ⚠️ **Receita fixa é gravada como `tipo = 'Recebimento'`** (como transação).
  `handlers/recorrencias.js` consultava `'Receita'`, que não existe na base (0
  linhas; 129 ativas em 59 grupos são 'Recebimento') — vazio pra TODO mundo, e
  a listagem geral mostrava receita com 💸 e fora do "entra". O contrato
  `filtro: 'Receita'` (interpretador, IA, Central) ficou; a tradução é no
  handler. `eval:listar-recorrencias` roda o handler real (falha 11× no antigo).
- **"Quanto tenho a receber <período>" é ação nova `a_receber`** — espelho do
  `a_pagar`, com as mesmas peças (janela, `ocorrenciasDeFixas`, dia da
  transação): receita fixa não recebida + entrada prevista (`pago=false`) no
  período. Sem período = resto do mês. Sai: recebida/pulada, transferência,
  ajuste, "não considerar", crédito em cartão. `services/aReceberPeriodo.js` +
  `handlers/aReceber.js`; detector logo depois do `a_pagar` no interpretador.
  ⚠️ Exige pergunta + "receber" (infinitivo); recusa "recebi", número na frase,
  "todo mês"/"fixas" (lista de fixas) e resumos/lembretes. Medido: reage a 0
  das 267 frases da Central e a 0 de 60 mil descrições reais.
  `eval:a-receber` (78, 13/14 mutações; a sobrevivente é equivalente) — inclui
  as frases que a Central anuncia (`a-receber-periodo`).

## "O que tenho pra pagar", dívidas no resumo e "Já recebi" (set/2026)

- **WhatsApp "o que tenho pra pagar essa semana/hoje/amanhã/esse mês/nos
  próximos N dias?"** → ação `a_pagar` (`services/aPagarPeriodo.js` +
  `handlers/aPagar.js`, `eval:a-pagar`). Lista por dia: contas fixas (datas
  pelo `venceHoje` do cron), parcela de dívida (`proximoVencimento`), fatura
  atual (`faturaVista`) e gasto pendente fora de cartão. Some o que tem baixa
  no mês, o pulado; o adiado vai pra data nova. A janela começa HOJE; dívida
  atrasada vira aviso no rodapé. ⚠️ O detector roda ANTES de todas as regras
  do `interpretarRapido`, exige pergunta e recusa frase com valor/"paguei".
- **Resumo do mês ganhou o bloco "Dívidas em aberto"** (`services/resumoDividas.js`):
  mesma conta de saldo do "minhas dívidas", atrasadas primeiro, 6 listadas,
  total de todas. Só texto — não mexe no "saldo real".
- **"Já recebi / Já paguei" no card de contas fixas** (`GastosFixosSection`):
  a mesma baixa do Extrato (`/previstos/quitar`). Só aparece em conta que ainda
  vence no mês, modo "lançar", não semanal e de valor fixo. O Extrato Futuro
  passou a dizer "Recebi" nas receitas.
- ⚠️ **O CRON RELANÇAVA O QUE JÁ TINHA SIDO RESOLVIDO.** O dedup do 1A só via
  lançamento DO DIA; baixa antecipada e "pular" eram ignorados. Hoje
  `resolvidasNoMes` (transação com `recorrencia_id` + `competencia`, ou ajuste
  `pulado`) pula a conta. Medido: 2 duplicatas já na base, e 4 das 24 contas de
  20/09 seriam lançadas de novo. Semanal fica de fora (a chave é mensal);
  aviso antecipado também (pode ser do mês seguinte).

## Previstos: auditoria de ponta a ponta (nov/2026)

Pedido do dono ("tenho a impressão de que algo está errado"). Testado com conta
de teste real (apagada depois) + medição só-leitura na base. Achados e fixes:

- ⚠️ **A ABA PREVISTOS QUEBRAVA EM PRODUÇÃO** ("This page couldn't load", erro
  React #310) pra quem abria sem cache: ~15 hooks ficavam DEPOIS do
  `if (carregando) return`. Os retornos antecipados agora ficam no fim, depois
  de todos os hooks. **Hook novo nessa tela entra ACIMA deles.**
- ⚠️ **"VAI SOBRAR" TEM FONTE ÚNICA: `lib/ainda-vem-mes.ts`** (`eval:ainda-vem-mes`,
  com 3.000 casos de regressão contra a regra antiga dos Relatórios). Card da
  Transações, manchete da aba Previstos e Relatórios montavam a lista cada um:
  conta fixa paga ANTES do vencimento (23 em out/2026) e parcela de dívida paga
  adiantada (19) eram contadas DUAS VEZES (saíam do saldo e seguiam "a pagar");
  pendentes (previsto único, "só prever" já lançado) ficavam fora de duas telas.
  Dívida usa `proximoVencimento` (a regra do card e do Extrato).
- A fatura que vence no mês seguinte entra no "vai sobrar" do mês (decisão
  antiga) — por isso a projeção de vários meses a TIRA do mês dela
  (`faturasProjecao`), senão saía 2× do saldo acumulado.
- O card usa o ESTADO da linha (paga/lançada/pulada) na hora; a aba recarrega
  as contas fixas depois de cada ação (`resolvida_no_mes` só vem do servidor).
- ⚠️ **`preload` DO SWR DEVOLVIA DADO VELHO EM TODO O APP.** Ele guarda a
  requisição no cache PADRÃO; o app usa o `localStorageProvider`, e o `mutate()`
  pós-ação limpa só o do app — a 1ª revalidação depois de um pré-carregamento
  recebia a promessa antiga sem ir ao servidor (saldo "não mudava" depois de
  pagar). `lib/prefetch.ts` agora grava no cache do app (`aquecer`), só se não
  houver dado. **Não voltar a usar `preload` com provider customizado.**
- ⚠️ **"Ainda não paguei" e corrigir data/valor no Extrato NUNCA funcionaram:**
  a linha de lançamento não levava `competencia` e a ação saía calada.
  `montarExtrato` agora a preenche (`eval:extrato-futuro` §17). Erros das ações
  do Extrato passaram a aparecer na tela (eram `catch {}`).
- **"Marcar pago" sem descontar de conta** (pedido do dono): `sem_conta: true`
  em `/previstos/quitar` registra o pagamento (despesa do mês, sai da previsão,
  cron não relança) sem mexer em saldo; "Saiu de" escolhe outra conta (tem de
  existir: 400 `conta_inexistente`). `eval:quitacao` §11. O seletor obrigatório
  de lançamento agora só vale pra conta do BANCO (`baixaPrecisaVincular(i,
  { contaDoBanco })`) — 36 contas fixas sem Open Finance estavam presas nele.
- **Fatura nos previstos**: bloco `FaturasNaPrevisao` (interruptor por cartão)
  nas abas Projeção/Caixa/Extrato; no card da Transações o "Não considerar"
  ficou visível (era um olho de 11px só no hover).
- **Não corrigido (anotado):** aviso de hydration na 2ª visita à aba Previstos
  (existe em produção também; o React refaz a tela, nada quebra); e a fatura
  ABERTA do mês seguinte (compras de hoje num cartão que já fechou) não entra
  na projeção de meses futuros — limitação antiga ("projetar fatura seria
  inventar").

### Previstos: as LISTAS concordam com o valor (nov/2026)

Relato (dono): marcou contas como pagas na aba Transações e a Projeção seguia
listando-as em "Ainda sai". Testado na tela com conta de teste, antes × depois.

- ⚠️ **Projeção, mês corrente:** o valor de "Ainda sai/entra" era `proj.aPagar`
  (certo), mas a LISTA vinha de `linhasDoMes`, que lista o mês inteiro sem
  saber de pagamento nem data (R$ 940 listados embaixo de R$ 105). Hoje a lista
  do mês corrente sai de `restantesDoMes` + pendentes — as MESMAS peças do
  valor (`eval:ainda-vem-mes` §7: 1.500 casos, lista = manchete).
- ⚠️ **Receitas/Despesas/Caixa:** decidiam "já saiu" só pela DATA — conta e
  parcela pagas ANTES do vencimento seguiam "ainda sai" (R$ 360 × R$ 60).
  Agora `vezesAindaNaLista` (lê `resolvida_no_mes`) e `parcelaAindaNoMes`
  (`proximoVencimento`), fonte única em `lib/ainda-vem-mes.ts`. Lançamentos
  pendentes entram num bloco próprio (o topo da aba já os somava).
- ⚠️ **Card da aba Transações com mês trocado:** `pularMes`, `despularMes` e
  `anteciparOcorrencia` não tinham `mesRef` nas deps e usavam o mês do 1º
  carregamento. Testado: "Marcar pago" em OUTUBRO com a aba aberta em novembro
  respondia "já quitada" e não gravava nada, com a tela dizendo "pago".
- Marcar/pular no card avisa a aba Previstos (`avisarPrevistos`: `d:rec:` já
  atualizado na hora no mês corrente — sem piscar o valor velho).
- **Pendências de meses anteriores:** sem `data_inicio`, o início é o
  `created_at` (299 contas fixas ativas sem a data; uma conta de novembro
  aparecia "em aberto" em agosto). 20 contas criadas DEPOIS da 157 saíram sem
  a data e a causa não foi achada — `criarRecorrencia` agora loga quando o
  insert completo falha e cai de camada.
- ⚠️ Não é bug: parcela paga 18 dias antes do vencimento é lida como a do mês
  ANTERIOR paga atrasada (`vencimentoCoberto`, "o mais próximo").

### Previstos → aba "Contas": a pagar e a receber do mês (nov/2026)

Pedido de cliente (Fábio, com print do GestorMoney). Decisões do dono: aba
dentro de Previstos, abre no mês atual, entram fatura e parcela de dívida, com
opção de esconder as faturas. `/previstos?aba=contas`.

- **Regra única:** `lib/contas-do-mes.ts` (`montarContasDoMes`, `filtrarContas`,
  `totaisContas`; `eval:contas-do-mes`, 44 verificações, 17/17 mutações). ⚠️
  **Nenhuma regra nova de "já foi pago":** o que está em aberto sai do
  `montarExtrato` (quitações, pulo, adiamento, `[Previsto]` do cron,
  `proximoVencimento` da dívida); o pago sai das BAIXAS do mês (quitações,
  `ultimo_pagamento`, fatura com `pago`). Fatura pelo `/wallets/faturas` (a
  `competencia` do mês; atrasadas pelo `atrasadas`), dívida atrasada de meses
  anteriores pelo `parcelasEmAtraso` (uma linha só, sem a do mês).
- Fica de fora: compra no cartão (entra pela fatura), transferência, ajuste,
  pagamento de fatura e "não considerar". Lançamento avulso conta se `pago=false`.
- Só no mês ATUAL entram as pendências de meses anteriores (contas fixas,
  faturas, parcelas). ⚠️ **O mês é o do seletor da PÁGINA** (um só na tela): com
  Contas aberta ele trava entre o mês atual e +11 (`CONTAS_MAX_MESES`). Mês
  passado fica de fora — o que ficou em aberto dele aparece no atual.
- ⚠️ **Número da parcela NÃO é "pagas + 1"**: com parcela atrasada no meio, a
  de dezembro é a 5ª, não a 4ª. `numeroDaParcela` conta os meses desde a
  primeira em aberto (atrasada mais antiga, senão o próximo vencimento).
- Ações reusam o que já existe (nada de caminho novo de dinheiro): conta fixa →
  `acaoExtrato` (`/previstos/quitar`, com "Nenhuma conta (só registrar)"; em
  conta do banco, `SeletorPagamento`); pular → ajuste `pulado`; fatura →
  `PagarFaturaModal`; parcela → `PagarParcelaModal`; avulso → `pago: true`.
  Conta fixa SEMANAL não tem "Paguei" (a chave da baixa é mensal).
- "Esconder faturas" é preferência do aparelho (`localStorage`
  `sora-contas-ocultar-faturas:<userId>`) e tira as faturas da lista E do total.
- Dados em `useSWR` (não `useApi`: a baleia cobriria a página).
- Testado na tela em produção com o servidor simulado (backend suspenso no
  dia): totais, filtros, busca sem acento, esconder faturas, Paguei/Pular/
  avulso (payloads conferidos), modais de fatura e parcela, mês seguinte.
- De passagem: `PagarParcelaModal` usava `toISOString` (UTC) pro dia padrão e
  pro máximo — depois das 21h sugeria AMANHÃ. Hoje `hojeSP()`.

## Conta paga ANTES do vencimento continuava "a vencer" (set/2026)

Relato de cliente: pagou **Luz, Gás e Internet no dia 21** — antes dos
vencimentos (28, 26 e 25) — e as três seguiram aparecendo no card **"Ainda
vence este mês"** do painel E no **"📌 Ainda neste mês"** do resumo do
WhatsApp.

⚠️ **As transações estavam CERTAS no banco** (com `recorrencia_id` +
`competencia`). Quem não perguntava eram as telas: as duas só comparavam
`dia_vencimento` com o dia de hoje e **nunca checavam se a conta já tinha sido
paga**. A lógica de `modo_lancamento` que existe ali parte da premissa "no dia
do vencimento o cron já rodou e quem responde é a transação" — o que vale do
vencimento em diante, e ignora a **baixa antecipada** que o próprio projeto
adicionou ("Já paguei", migration 165).

- ⚠️ **A regra JÁ EXISTIA — só que dentro do cron.** Nasceu no JOB 1A pra não
  relançar o que já fora resolvido, e nunca foi propagada. Era a **3ª cópia
  divergente** da mesma pergunta. Hoje é **fonte única** em
  `services/resolvidasNoMes.js`, e cron + resumo do WhatsApp + rota do painel
  chamam o mesmo lugar.
- **`GET /api/recorrencias/:phone` devolve `resolvida_no_mes` pronta** — o
  painel só filtra. Refazer a consulta no front criaria a 4ª cópia, que é
  exatamente como este bug nasceu.
- **Resolvida = paga OU pulada:** transação com `recorrencia_id` +
  `competencia` do mês, ou `previsao_ajustes.status = 'pulado'`. ⚠️ **"movido"
  (adiada) NÃO entra** — adiar muda a data, a conta continua a pagar.
- ⚠️ **SEMANAL fica de fora**: a chave é mensal, e a 1ª semana paga bloquearia
  as outras três do mês.
- ⚠️ **Degrada pro lado de MOSTRAR**: falha de leitura → conjunto vazio → tudo
  continua aparecendo. O contrário sumiria com as contas fixas da base inteira
  sem ninguém entender. E o `catch` **descarta o parcial** (`clear()`): metade
  escondida é pior que tudo-ou-nada.
- **Medido na conta do cliente:** a lista caiu de **4 itens para 1** — saíram
  exatamente Internet, Gás e Luz; ficou "Claro Controle Celular", que ele de
  fato não pagou.
- `npm run eval:resolvidas-no-mes` (6 mutações, 6 mortas). ⚠️ **Dois casos do
  eval nasceram FRACOS e só a mutação mostrou**: a "falha de leitura" não
  exercitava o `catch` (o mock resolvia vazio em vez de lançar) e a guarda de
  competência vazia passava por acidente. Teste que não mata a mutação não
  está testando a linha.

## Conciliação: previsão × cobrança do banco, banda larga (set/2026)

> ⚠️ **SUPERADO EM OUT/2026 — os números abaixo NÃO valem mais.** A banda larga
> era 30% sem nome e **nunca tinha rodado** (a consulta pedia a coluna `ativo`).
> Ligada, errava feio. Regra atual: ver "Conta fixa 'paga' sem ter sido paga"
> (15%; além de 5% exige nome OU categoria; categorias diferentes barram).
> O histórico abaixo fica pelo raciocínio.

Relato de cliente (Vander): a Internet prevista em R$169,90 vinha do banco por
R$177,53 (o plano reajustou), e a previsão ficava **para sempre** em aberto,
convivendo na tela com a transação real já paga (a cobrança "MP\*MP" que a
pagou). Ele via as duas ao mesmo tempo, achava — com razão — que estava
duplicado, e pediu uma "conciliação bancária": um link entre previsão e
pagamento, automático quando possível, manual quando não.

- ⚠️ **`sora-backend/src/services/casarPrevisao.js`** já casava por
  carteira+data+valor (nunca por descrição — é o motivo do "O NOME NÃO ENTRA NO
  CASAMENTO" no cabeçalho do arquivo), mas só numa banda apertada de ±R$1. Um
  reajuste de plano (R$7,63) já era demais.
- **Fonte única, aritmética canônica:** duas bandas. A apertada (±R$1) continua
  a ÚNICA elegível a `baixa_automatica` — essa garantia não muda. Quando ela não
  acha nada, uma segunda passada tenta 30% do valor previsto (nunca menos que
  R$1), e o resultado **é sempre sugestão**, nunca automático — mesmo numa conta
  que não é `valor_variavel`. `TOLERANCIA_AMPLA_PCT`, travado em
  `npm run eval:casar-previsao` (mutação testada nas 4 condições novas).
- ⚠️ **`motivo` é texto CRU mostrado ao cliente** — `ExtratoFuturo.tsx` renderiza
  `Confira antes: {motivo}.` sem dicionário de tradução. As quatro frases (uma
  por causa de não-automático) precisam ler natural depois de dois-pontos; a
  banda larga diz "o valor veio um pouco diferente do previsto".
- **Resolve o caso sem mexer na descrição feia do banco.** A "conciliação" dele
  não depende de "MP\*MP" virar algo legível — o casamento nunca olhou pra
  descrição. Deixar a descrição bonita é problema separado (cosmético, sem
  padrão medido na base além deste relato — `RE_DESC_GENERICA` só reescreve
  descrição 100% genérica tipo "Pix" sozinho, não código de adquirente).
- ⚠️ **PENDENTE — vínculo manual de verdade.** O backend já aceita
  (`services/quitacao.js:vincularTransacao`, roteado por qualquer `transacao_id`
  passado a `quitar()` — não só o da sugestão automática), mas **não existe UI**
  pra buscar e escolher uma transação fora da sugestão. Pra previsão que nem a
  banda larga alcança (>30% de diferença, carteira errada, fora da janela de
  5 dias), a única saída hoje continua sendo "pular". Decisão consciente: não
  construído nesta rodada — precisa de um picker de transações (buscar por
  período/valor), componente que não existe ainda no painel.

## Agenda: conta fixa PAGA aparece como paga (out/2026)

Pedido de cliente (Fábio): conta paga antes do vencimento seguia na Agenda
como se fosse a pagar. Medido: as **362** contas fixas pagas em outubro
apareciam todas em aberto.

- ⚠️ **A Agenda tinha a 4ª cópia da pergunta "esta conta já foi resolvida?"**
  — só o dia do vencimento, mês a mês (`ocorrenciasMensais`), sem baixa,
  pulo, adiamento nem frequência. Hoje a regra é **fonte única** em
  `sora-backend/src/services/ocorrenciasFixas.js`, usada pelo `agendaFeed` E
  pelo "o que tenho pra pagar" do WhatsApp (de onde foi extraída).
- **Paga não some:** o evento vem com `pago: true` e a tela mostra
  **"✓ Paga" / "✓ Recebida"** (ícone + rótulo, card esmaecido). Pulada some;
  adiada vai pra data nova com "adiada"; semanal sai toda semana; conta
  encerrada (`data_fim`) para de aparecer.
- ⚠️ **Falha de leitura de baixa/ajuste → aparece como antes (em aberto).**
  Marcar "paga" ou esconder por falta de dado é o erro que não se perdoa.
- ⚠️ **O dedup do fim do feed fundia a adiada com a do mês seguinte** (mesmo
  título, dia e valor) e escondia a ainda não paga. A chave ganhou `pago` e o
  id da adiada (nas outras fontes os campos não existem — chave igual).
- `eval:ocorrencias-fixas` (backend): "a pagar" comparado com a cópia
  congelada da lógica antiga em 4.000 casos; Agenda com banco falso; 17/18
  mutações mortas. Simulação só leitura na base: nenhuma conta em aberto some
  sem motivo (as que saem: antes de a conta existir, encerrada, semanal
  redistribuída, pulada, adiada).

## Agenda: a IA reescrevia a DATA do compromisso (set/2026)

Relato de cliente: marcou consulta pra **25/09** pelo WhatsApp e a Sora salvou
**24/09** — respondendo "Marquei!" com cara de sucesso.

⚠️ **O parser local NÃO tinha bug** — perdi uma rodada inteira procurando ali.
`parseDataPt` acerta "25/09" em qualquer fuso de servidor (é noon-anchored de
propósito). O erro estava no caminho que só roda **quando o parser local não
reconhece a frase**.

- **Como se chega lá:** `pareceCompromisso` exige verbo no começo ("marca…") OU
  uma palavra do catálogo (consulta/médico/dentista/reunião…). **"Dr.Aluísio
  Cardiologista, 25/09 às 10:00" não tem nenhum dos dois** — "cardiologista"
  não está na lista. Aí `handleGrow` percorre a cascata inteira sem casar nada
  e cai no **fallback de IA** (`interpretarGrowComando` em `ia.js`), que traduz
  a frase num comando canônico e **reexecuta `handleGrow` com ele**.
- **A causa:** a IA devolveu `"marca Dr.Aluísio Cardiologista QUINTA 10h"` —
  converteu a data numérica em dia da semana e **errou a conta** (25/09/2026 é
  SEXTA). O parser local então calculou a próxima quinta, 24/09, corretamente.
  Cada peça certa, resultado errado.
- ⚠️ **O prompt pedia isso sem querer:** *"mantenha o dia em palavras
  (amanhã/terça/dia 20)"* + o único exemplo de agenda usando **"quinta"**. Pra
  uma entrada JÁ numérica, "manter em palavras" só se faz convertendo — e
  converter dd/mm em dia da semana é aritmética de calendário, onde LLM falha.
- ⚠️ **PROMPT NÃO É GARANTIA, e isso foi MEDIDO:** `"Dr. Aluísio"` (com espaço)
  devolvia `"dia 25"` ✓ e `"Dr.Aluísio"` (sem espaço) devolvia `"quinta"` ✗ —
  a mesma data, **um caractere** de diferença. Por isso a correção tem 3
  camadas, e a que garante é código:
  1. regra explícita de COPIAR a data como veio (número→número, palavra→palavra);
  2. few-shot com data **numérica** (antes o modelo só tinha exemplo com dia da semana);
  3. **`preservarDataOriginal`** (`handlers/grow.js`): data explícita escrita
     pela pessoa (25/09, "dia 25") **vence** o comando da IA. Cobre também a IA
     **PERDER** a data — sem isso o `dataISO = dt ? dt.iso : isoD(new Date())`
     joga o compromisso pra **hoje**, em silêncio.
- ⚠️ **Data RELATIVA fica de fora da trava de propósito** ("amanhã", "terça"):
  ali a IA só repassa a palavra e quem faz a conta é o parser local. Trava
  ampla demais brigaria com o caminho que funciona — travado no eval §5.
- Medido depois: **14/14** no modelo real. `npm run eval:agenda-data-ia`
  (5 mutações, 5 mortas). O eval **não chama a OpenAI**: o comando que a IA
  devolveu entra como dado fixo, pra ser determinístico e de graça.

> **Lacuna conhecida (não corrigida):** o catálogo de palavras da agenda é
> curto — "cardiologista", "oftalmologista" etc. não estão nele, e é por isso
> que a frase cai no fallback de IA em vez do parser local. Ampliar a lista
> reduziria o uso da IA nesse caminho, mas não era a causa do bug.

### Compromisso de MAIS DE UM DIA (nov/2026) — migration 204

Pedido de cliente (Tatiane): um evento de dois dias seguidos teve de ser
cadastrado duas vezes. `compromissos.data_fim` (opcional); **`data` segue
sendo o INÍCIO** — lembrete (JOB 1J), briefingCobre e Planejamento Semanal
olham `data`, então o lembrete sai antes do 1º dia e nada disso mudou.

- Regra única: `sora-backend/src/services/compromissoPeriodo.js`
  (`eval:compromisso-periodo`, 89 verificações, 21/21 mutações; roda feed,
  rotas e o handler do WhatsApp reais). Até 60 dias; fim igual ao início =
  um dia (`data_fim` nulo; o CHECK do banco exige fim > início).
- ⚠️ **NENHUMA CONSULTA FILTRA POR `data_fim`.** Quem busca pede `data` desde
  `inicioDaBusca(de)` (59 dias antes) e filtra no código — evento que começou
  antes da janela aparece, e nada quebra antes da 204.
- **Feed:** um evento POR DIA com `periodo: { dia, total, inicio, fim }` e o
  mesmo `raw`; evento de um dia sai IGUAL a antes (mesmo id `comp-<id>`,
  sem `periodo` — travado no eval). Briefing: "(dia 2 de 2)".
- **Rotas:** POST só manda a coluna quando há fim; PUT que muda só o início
  MANTÉM a duração (`fimAoMoverInicio`). Sem a 204: um dia grava como
  sempre (o PUT tenta de novo sem a coluna); "até" → 503 sem jargão.
- **WhatsApp:** "marca X de 27 a 28/11", "dias 27 e 28/11", "do dia 27 ao dia
  30", "dia 27 a 29 de novembro". ⚠️ Exige sinal de DATA (mês ou "dia"):
  "reunião de 9 a 11" segue horário; "dias 10 e 20" são dois dias soltos;
  "a 30 minutos"/"2 a 3 pessoas" não viram período. `preservarDataOriginal`
  impede a IA de resumir o período num dia. "minha agenda" mostra o evento
  UMA vez ("até sáb, 28/11" / "dia 2 de 3, até…").
- **Painel:** "Mais de um dia" + "Termina em" no formulário (mudar o início
  leva o fim junto), selo "Dia 1 de 2 · até 28/11", excluir apaga o evento
  inteiro; contagem da semana e "Próximos eventos" do dashboard contam UMA vez
  (`lib/agenda-periodo.ts`, `eval:agenda-periodo` compara o "até" com o
  backend em 88 casos).
- Fora (anotado): Planejamento Semanal recebe só o 1º dia de evento com hora.
- Testado em produção sem a 204 (API + tela); a parte com a 204 só depois de
  rodar (script pronto: `teste-agenda-prod.mjs` no scratchpad da sessão).

### Aniversários e datas comemorativas (nov/2026) — migration 205

Pedido de cliente (Tatiane): aba na Agenda com datas que se repetem todo ano,
lembrete UMA SEMANA antes (presente) e NO DIA. Tabela `aniversarios` (dia +
mês + ano opcional pra idade; tipo aniversario/casamento/data; ideia de
presente vai no aviso da semana). Pessoal (`user_id`), RLS ligada.

- Regra: `sora-backend/src/services/aniversarios.js` (`eval:aniversarios`,
  77 verificações, 25/25 mutações) + `lib/aniversarios.ts` no front (eval
  compara 2.125 casos com o backend). ⚠️ 29/02 cai em 28/02 em ano comum.
  Nascimento no futuro é recusado. Título sem "da/do" ("Aniversário: Ana").
- **JOB 1U** (a cada 30 min, 9h–22h SP): lê SÓ as datas de hoje e de daqui a
  7 dias (`paresDoDia`, inclui o 29/02 quando é 28/02 de ano comum). Cada aviso
  sai UMA vez por ano (`aviso_semana_ano`/`aviso_dia_ano`, reserva atômica
  antes de enviar); recusa provada da Meta desfaz a marca, falha ambígua não
  repete. "No dia" com briefing ligado fica com o briefing (exceto data criada
  hoje). Usa o modelo do lembrete de compromisso (`loki.compromissos`, já
  aprovado) com `direto: true`.
- Feed da Agenda: fonte `aniversario` (todo ano, `anos` = "faz 30 anos"),
  `editavel: false` — a tela abre o formulário próprio pelo `source`. Briefing
  mostra 🎂. "Só compromissos" mantém aniversários (`PESSOAIS`).
- Tela: aba "Aniversários" (`components/agenda/Aniversarios.tsx`, portal),
  botão do topo vira "Nova data" nela; mudar a data no PUT zera as marcas do
  ano. Sem a 205: lista `liberado: false`, criar 503 sem jargão, cron calado.
- Testado: evals + tela em produção com o servidor SIMULADO (backend estava
  suspenso na Render). Falta o teste ponta a ponta depois da 205.
- Fora (anotado): criar aniversário pelo WhatsApp ("marca aniversário da Ana
  dia 5/12" ainda vira compromisso de um dia) e listá-los no "minha agenda".

### Título do compromisso: grafia da pessoa e sem o "dia" (nov/2026)

Relato (Bruno): "marca Reunião com Pedro dia 18/11 as 8h" salvava
"Reunião com pedro dia". `eval:agenda-titulo` (handler real, 15/16 mutações).

- O reconhecimento continua todo em minúsculas (dezenas de regexes dependem
  disso). Só no fim `tituloCompromisso(base, dt, hr, grafia)` devolve a
  grafia: `grafiaPorPalavra` (`services/descricaoTx.js`). Trecho contínuo →
  fatia original, com pontuação ("Dr. Carlos"); data no meio → palavra a
  palavra. Pelo fallback de IA, `opts.original` (a frase da pessoa) vence o
  comando que a IA devolveu. Inicial maiúscula só se a 1ª palavra está toda
  minúscula ("iPhone" fica).
- Sai junto da data o que está COLADO nela ("dia", "no/na/pro/até",
  "próxima", "feira", "que vem") e o "às" da hora, por PALAVRA INTEIRA — a
  remoção por pedaço fazia "qua" (quarta) apagar o miolo de "quadra".
- **"dia N de mês"** lê o mês (antes "dia 5 de janeiro" em novembro = 5/12;
  sem ano, a próxima vez que a data acontece). Só o formato COM "dia": ele já
  era data, então nenhuma frase muda de rumo (agenda × tarefa × nota) — o
  eval compara com a cópia congelada do parser antigo em 1.050 frases. "5 de
  dezembro" sem "dia" segue não sendo data ("Rua 25 de Março").
- Tarefa já usava a frase original — só a Agenda perdia a grafia.

## Selo "EM ATRASO" da dívida anda nos DOIS sentidos (set/2026)

Relato: *"mudei o vencimento do dia 15 pro 20 e continua em atraso"*. O cron
de lembrete gravava `status='em_atraso'` e nada o tirava. Regra única:
`vencidaNoMes`/`statusDeAtraso` em `services/vencimentoDivida.js`
(`eval:vencimento-divida`), usada pelo cron (a cada passada, só grava se
mudar) e pelo `PUT /dividas/:id`. Consertou também: pagamento adiantado virava
atraso (`pago < venc`) e dívida cadastrada depois do vencimento do mês nascia
atrasada. Medido: **26 dívidas** marcadas em atraso sem estar. ⚠️ Dívida do
Open Finance fica de fora (o status vem do sync). O formulário mostra a data
da próxima parcela sob "Data início" (= data da contratação).

### Atrasada ATÉ PAGAR — mas só com prova (nov/2026)

Relato (Fábio, o mesmo do cartão): *"não paguei e no outro mês não mostrava em
atraso"*. `vencidaNoMes` só olha o vencimento do MÊS CORRENTE: a parcela de
10/10 não paga voltava a "ativa" em 1º/11.
- **`parcelasEmAtraso`** (backend canônico + porte fiel em
  `lib/vencimento-divida.ts`): com **pagamento registrado**, a dívida segue em
  atraso enquanto a última parcela vencida não estiver coberta, e devolve
  desde quando e quantas (teto 12 e as que faltam pagar). `statusDeAtraso`
  (cron + edição) usa esta regra.
- ⚠️ **SEM pagamento registrado = exatamente como antes** (só o mês corrente):
  quem paga por fora sem registrar não vira alarme permanente, e o relato
  "mudei do 15 pro 20" segue protegido. Medido: 54 de 113 dívidas manuais
  nunca tiveram pagamento registrado.
- ⚠️ **`vencidaNoMes` continua sendo a regra do LEMBRETE do WhatsApp** — ele só
  avisa depois do vencimento deste mês, e ali as duas regras dão o mesmo
  resultado. Trocar o lembrete pela regra nova mudaria quem recebe mensagem.
- O **card calcula** com a mesma regra (não espera o cron da manhã): selo + bloco
  "N parcelas atrasadas · desde DD/MM" + "Já pagou? Toque em Registrar pagamento".
- ⚠️ Limite que já existia: a Sora só sabe a DATA do último pagamento
  (`vencimentoCoberto` = ocorrência mais próxima). Quem deve 2 e registra 1
  aparece em dia. Resolver exige contar pagamentos por parcela.
- Medido em 18/11: 109 de 113 iguais, 4 passam a em atraso (todas com
  pagamento registrado), nenhuma sai. Evals: back 74.736 combinações de
  não-regressão (6/6 mutações); front = back em 392.042 comparações (4/4).

## Ajuste de saldo NÃO é receita nem despesa (set/2026)

⚠️ **Inverte a nota da migration 135** ("o ajuste continua contando, de
propósito"). Decisão do usuário depois de um cliente ver R$ 3.485,18 de
"receita" por ter acertado o saldo com o banco. O lançamento continua existindo
e mexendo no saldo; só sai das somas.

- **Fonte única:** `ehAjusteSaldo(categoria)` em `services/categorizar.js`,
  espelhado em `lib/categorizar.ts` (`eval:ajuste-saldo` nos dois repos; o do
  front compara caso a caso com o backend). Nome EXATO "Ajuste"/"Ajuste
  recebido", sem ícone/caixa/acento — cobre a "🏦 Ajuste" criada à mão.
  "Ajuste de roupa" e "Ajuste 2" seguem sendo gasto.
- Entra no `ehTransferencia` do backend (resumo do mês e do ano → dashboard,
  relatórios, categorias, previstos, reserva, "quanto gastei") e do
  `lib/ssr-data.ts`; e nos filtros próprios de Transações (bloco "Ajustes de
  saldo" no rodapé, pra lista continuar fechando), gráfico diário, gasto por
  conta, resumo do WhatsApp, Wrapped e Oráculo.
- ⚠️ **Tirar dos totais E das quebras por categoria juntos** — o bug da 135 foi
  exatamente um lado contando e o outro não.
- **Fica** no extrato de conta (`DetalhesContaModal`) e na Agenda: ali é
  movimento da conta, e o ajuste é movimento.
- Raio medido: 60 ajustes em 27 grupos; set/2026, 11 grupos (receitas
  −R$ 13.507,57, despesas −R$ 2.265,97).

## Regras de categoria: casavam pela metade (set/2026)

Relato: *"reclassifico um Pix e os outros com a mesma descrição não mudam — ele
não aprende?"*. Três defeitos somados, todos em `services/regrasCategoria.js`
(`casaRegra` é a fonte única; `eval:regras` §4 e §5).

- ⚠️ **A regra não casava nem com a própria descrição.** O "Valer para todas"
  grava o termo por `termoDe`, que tira "de/da/para" e códigos do MEIO da frase
  ("Pix recebido MARIZA MARIA DA SILVA SANTOS" → "mariza maria silva santos"),
  e o casamento era por pedaço contíguo. Medido: **38,9%** das descrições da
  base (**61,3%** das de Pix). Hoje "contém" também aceita as palavras do termo
  **na mesma ordem** com qualquer coisa entre elas — só alarga.
- ⚠️ **O casamento ao contrário pegava descrição genérica.** "A descrição cabe
  no termo" jogou 5 "Pix recebido" de outras pessoas numa regra da Mariza, e
  "Pagamento" numa regra de Móveis. Decisão do usuário: fica, mas **só com nome
  de verdade** — descrição só de ruído não casa, 4+ letras, palavra inteira
  ("mercado" ≠ "supermercado").
- ⚠️ **O modal desfazia a regra.** Criar regra pelo `EditarTransacaoModal`
  aplicava no servidor, mas o modal seguia aberto com a categoria antiga e o
  "Salvar" do rodapé gravava por cima. A rota devolve os `ids` alterados e o
  modal adota o valor novo.
- Junto: leitura **paginada** (`transacoesDoGrupo`; o `select` parava em 1.000
  linhas), a contagem da tela e o "Valer para todas" usam `casaRegra` (tinham
  cópias), e aplicar no histórico só onde a regra é a que **vence** (mesma
  escolha do import).
- **Dados (aprovados):** 24 lançamentos em balde genérico reaplicados; os 30 em
  categoria específica ficaram (ex.: 18 do Mercado Livre que o cliente separou
  à mão). 11 "PG" que o reverso jogou em Medicamento voltaram pra Outros.

### Editar uma parcela → as outras da compra acompanham (nov/2026)

Relato (Bruno): renomeou a 1ª parcela ("Mlp*Kabum-Fast Shop 1/10" → "Boombox
4"), trocou a categoria, marcou "Valer para todas" e as outras 9 não mudaram.

- ⚠️ **A regra era gravada com o nome NOVO** (`tx` depois do update), que
  nenhuma outra linha tem — nascia "boombox" e não alcançava nada. Hoje a rota
  usa a descrição de **ANTES** da edição.
- ⚠️ **Regra de loja não é "esta compra".** Ela só leva a CATEGORIA, e a TODAS
  as compras da loja. Nome e categoria da compra vão pelo **"Aplicar nas outras
  parcelas desta compra"** (`aplicar_parcelas` no `PUT /transacoes/:id`,
  `services/parcelasIrmas.js`, `eval:parcelas-irmas` 10/10 mutações).
- Irmãs = mesmo `parcela_grupo` **+ mesma carteira (de antes) + mesmo total**
  (o grupo do OF é hash e há 10 grupos espalhados em mais de um cartão).
  Só nome e categoria andam; valor/data/pago/conta não (nada mexe em saldo).
  Nome com o marcador da editada ("X 1/10") vira o de cada irmã ("X 3/10").
- Na tela o interruptor é DERIVADO: liga sozinho quando nome ou categoria
  mudam, quem desmarcar fica desmarcado, e sem mudança dá pra marcar (é como se
  conserta uma compra que ficou pela metade). Sem caminho otimista quando ligado.
- ⚠️ Latente (não mexido): `dedupReprocesso` casa a cópia velha pela
  DESCRIÇÃO; linha renomeada não acha a gêmea se o agregador reprocessar.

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

## Categoria da dívida (nov/2026) — migration 198

Pedido de cliente (Fábio): o Seguro Residencial parcelado entrava nos
relatórios como "Dívidas". A dívida ganhou **categoria opcional**
(`dividas.categoria`, guarda o NOME como `transacoes`/`recorrencias`), e o
pagamento da parcela e a quitação — painel (`/pagar`, `/quitar`) e WhatsApp —
são lançados nela. Sem categoria: "Dívidas", como sempre.

- Regra: back `services/categoriaDivida.js` (só despesa ativa do grupo, grava a
  grafia oficial; leitura que falha não vira "inválida") e front
  `lib/categoria-divida.ts` (opções em árvore; na EDIÇÃO só envia se mudou —
  categoria apagada da lista não trava editar o título).
- ⚠️ Sem a 198 nada quebra: criar/editar salvam sem a categoria. Essa
  tolerância roda ANTES da da foto — o erro de coluna cita "column" e a da foto
  casaria com ele, jogando a FOTO fora.
- ⚠️ WhatsApp lê a categoria À PARTE (`lerCategoriaDivida`): a busca de lá tem
  colunas fixas e quebraria antes da migration.
- ⚠️ A regra que impede contar a dívida 2× (`custoMensalDividas`) usa a
  descrição "Pagamento: <título>" — não depende da categoria. Não mudar a
  descrição que `/pagar` escreve.
- Renomear categoria não propaga (igual transações e contas fixas).
- O "Sem cartão" do Nova Transação passa a categoria escolhida (era
  descartada), só se veio da lista real do grupo.
- De passagem: `/quitar` e `/lembrete` só aceitam dívida do próprio grupo.
- `eval:categoria-divida` nos dois repos (back 40, 12/12 mutações; front 18).

## Tipo da dívida: uma lista só (nov/2026) — `lib/tipos-divida.ts`

Relato (Fábio): "classifico como Parcelamento e depois de salvar aparece
Outros". O banco estava CERTO (`tipo = 'parcelamento'`); o card tinha um mapa
próprio sem esse tipo e caía no "Outro" (rótulo, cor e ícone). Medido: 28
dívidas de parcelamento em 13 grupos exibidas como "OUTRO".

- Formulário (`NovaDividaModal`) e card (`DividasClient`) leem `TIPOS_DIVIDA` /
  `tipoDaDivida`. `rotulo` = formulário, `curto` = selo do card.
- ⚠️ Tipo NOVO entra ali E no CHECK `dividas_tipo_check` (hoje a 125).
  `eval:tipos-divida` lê o CHECK da migration mais recente em
  `sora-backend/sql` e falha se algum tipo aceito pelo banco não tiver entrada
  (61 verificações, 9/9 mutações).
- Fora (anotado): o WhatsApp não cria parcelamento/consórcio por "criar dívida"
  (`detectarTipo` e o prompt de `ia.js` não os listam) — parcelamento entra
  pelo "parcelei com fulano".

## Dívidas: o débito do extrato dá baixa na parcela (out/2026)

Relato (Robert): o extrato do BB trazia os débitos dos empréstimos (727,12 e
79,78 no dia 20) e as parcelas seguiam "não pagas" — nada ligava o débito à
dívida. Migration **190** (`divida_pagamentos.transacao_id`).

- **Régua:** `services/baixaDivida.js` (`eval:baixa-divida`, 19/19 mutações).
  Débito com cara de empréstimo (categoria ou descrição: CDC, empréstimo,
  financiamento, consórcio), de **conta** (não cartão), de 5 dias antes a 10
  depois do vencimento ABERTO mais recente, até **5%** da parcela (mín. R$ 1),
  **par sem disputa**. ⚠️ **Sempre sugestão**: o banco cobra ~1% a mais que a
  parcela cadastrada (727,12 × 720,34), então não há prova de valor exato.
- ⚠️ **Débito único que paga várias dívidas fica FORA da régua** (Cooperforte:
  R$ 1.000,08 por três empréstimos que somam 1.010,76). Liga-se à mão no
  "Pagar parcela" → "Já saiu do extrato?", com o valor da parcela; o mesmo
  débito pode ser usado em várias dívidas, nunca duas vezes na mesma (409).
- `GET /dividas/conciliacao/:phone` (sugestões + débitos recentes) e
  `POST /:id/pagar` com `transacao_id` (`eval:pagar-divida-rota`, 10/10).
  ⚠️ **Com `transacao_id` a conta NÃO é debitada**, mesmo com `wallet_id`.
- ⚠️ **Dívida do Open Finance: `/pagar` não mexe mais na contagem nem no status**
  (o sync os reescreve; o "53/120" pulava e voltava). Só o pagamento é gravado —
  é o `ultimo_pagamento` que diz ao card que a parcela do mês foi paga.
- De passagem: `/pagar` **ignorava o erro do insert** (contava a parcela sem
  pagamento gravado) e **não escopava a dívida ao grupo**. Os dois corrigidos.
- Painel: `components/dividas/SugestoesBaixa.tsx` (quadro no topo de Dívidas,
  "Dar baixa" pede confirmação nomeando valor e data — não há desfazer).
- Medido em 30/10/2026: 70 grupos com dívida ativa → **4 sugestões em 3 grupos**,
  todas plausíveis.

## Dívidas — vencimento respeita o PAGAMENTO (ago/2026) — fonte única

O card dizia *"Próxima parcela em 3 dias"* mesmo depois do usuário pagar: a
regra só olhava `dia_vencimento` + calendário, nunca o pagamento. (Caso real:
cliente quitou **16 dívidas** no dia 07, todas vencendo dia 10 — as 16
seguiram cobrando, no painel **e** no lembrete do WhatsApp.)

- **Aritmética canônica:** `sora-backend/src/services/vencimentoDivida.js`,
  espelhada **fielmente** em `sora-frontend/lib/vencimento-divida.ts`. Mexeu
  num, mexa no outro e rode `npm run eval:vencimento-divida`. Havia **5 cópias
  divergentes** da regra (card, resumo do painel, `ssr-data`, cron de lembrete
  e `agendaFeed`) — todas passaram a chamar o helper.
- **`vencimentoCoberto(pagamento, dia)`** = qual parcela aquele pagamento
  quitou: a ocorrência de `dia` **mais próxima** da data do pagamento. É o que
  separa *"paguei dia 07 a que vence dia 10"* (adiantado → pula) de *"paguei
  dia 12 a que venceu dia 10"* (atrasado → **não** pula a do mês seguinte).
  Esse falso positivo está travado no eval — é o erro fácil aqui.
- **Só anda PRA FRENTE.** Pagamento antigo nunca joga o vencimento pro passado.
  Dívida **sem pagamento registrado na Sora** — todas as do **Open Finance**,
  onde as parcelas pagas vêm do banco — dá o **mesmo** resultado de antes; o
  eval compara 20 casos contra a regra antiga pra provar regressão zero.
- **Clamp ao último dia do mês:** dívida que vence dia 31 vence em **28/02** —
  `new Date(Y, 1, 31)` rolava pra 03/03. Datas em `hojeSP()`, nunca
  `toISOString()` (UTC: depois das 21h no BR a parcela pulava de dia).
- O card mostra **"Parcela paga · próxima em Nd"** (verde) no lugar do alerta.

### Open Finance não duplica dívida cadastrada à mão

Quem lançou o empréstimo manualmente e depois conectou o banco ficava com
**duas linhas** do mesmo contrato — e a cópia manual costuma trazer o **saldo
devedor** no lugar do valor contratado, inflando o total devido (caso real:
`Empréstimo · R$ 18.255,88` convivendo com o `Credito Pessoal · R$ 8.000` que
o OF trouxe do mesmo contrato de 36×629,51).

`upsertDivida` (`polpCelcoinSync.js`) agora **adota** a linha manual em vez de
criar a gêmea — preserva o `id`, logo o histórico de `divida_pagamentos`, a
foto e o lembrete. O casamento (`mesmaDividaManual`) é **estreito de
propósito**: mesmo nº de parcelas + mesma parcela (±R$1) + mesmo banco no
credor/título. **O valor total fica FORA** — é justamente onde os dois
divergem. Deixar uma duplicata passar custa muito menos do que **fundir duas
dívidas diferentes** do usuário. Travado em `npm run eval:divida-duplicada`.

> ⚠️ Ao investigar "o OF importou errado", **confira `origem`/`of_id`/`created_at`
> antes**: neste caso a dívida acusada era `origem: 'manual'`, criada 8 dias
> **antes** de a conexão OF existir. O sync estava correto.

## Open Finance: franquia por plano + conexão avulsa pra QUALQUER plano (ago/2026)

**Franquia grátis** (`LIMITES.conexoes_of` em `lib/plans.ts`): **Básico 1 ·
Premium/Black 3 · vitalício 0** (ele não paga mensalidade nenhuma, então não
ganha franquia — cada conexão custa mensalidade nossa no agregador). Já estava
certo no código; o que faltava era a COMPRA da conexão extra.

**Não existe teto.** Além da franquia, QUALQUER plano — não só o vitalício —
compra quantas conexões extras quiser, uma a uma, R$6/mês (ou R$60/ano) cada,
numa assinatura separada da do plano (`/api/stripe/conexao-of`,
`subscriptionItems.update({ quantity: qtd })` com proration). O preço mora só
no texto de `ContratarConexao` (`app/open-finance/page.tsx`) — não existe
constante central pra não ter dois lugares pra desalinhar.

**Bug real corrigido:** cliente vitalício pagou a 1ª conexão e não conseguia
comprar a 2ª — a tela só mostrava um texto morto, sem botão. Causa:
`<ContratarConexao/>` só renderizava no painel de boas-vindas (`!liberado`,
zero conexões). Assim que ele tinha 1 paga, `liberado` virava `true` e ele caía
no ramo normal, que nunca oferecia comprar mais uma — nem pro vitalício nem pro
assinante Básico/Premium que batesse no teto da franquia. O backend sempre
funcionou; faltava o botão aparecer sempre que `noLimite`, pra qualquer plano.

⚠️ **A quantidade enviada é o TOTAL da assinatura, não um incremento.**
`ContratarConexao` manda `atual + 1` (prop `atual` = `of_conexoes_pagas`) —
reenviar sempre `1` fixo (como era) faria a 2ª compra "atualizar" a assinatura
de volta pra 1 em vez de somar.

**Básico no limite** mostra as DUAS saídas juntas, nunca uma escondendo a
outra: banner "Premium já vem com 3 grátis" + o card de comprar avulso —
porque conectar 2+ bancos costuma sair mais barato no upgrade do que pagando
avulso um a um, mas a escolha é do usuário.

## Open Finance (Polp) — teste fechado, fatura do cartão

Integração **funcionando** com banco real (Nubank + Mercado Pago). Allowlist nos
DOIS lados (`config/openFinanceAccess.js` no back — é quem autoriza de verdade —
e `lib/open-finance-access.ts` no front, que mostra a aba). Fora da lista: aba
"em atualização".

**REGRA DE OURO DA FATURA — não regredir:**
```
fatura do cartão = balance − parcelas a vencer
```
- O `balance` do cartão **NÃO é a fatura**: é o **limite usado**, e inclui parcela
  a vencer. Erra sempre PRA CIMA (medido: MP 904,71 × 708,06 real; Nubank
  5.349,63 × 2.845,20 real).
- **Parcelas a vencer = transações que a Polp manda com data no FUTURO**
  (ex.: `2027-03-13`, `"HOTEIS.COM 12/12"`, `status: PENDING`). Medidas, nunca
  projetadas — projetar a partir de `start_date × total_installments` deu
  6.379,06 onde o real era 2.504,43.
- O sync **não importa transação com data > hoje** (viraria despesa em 2027).
- Não depende de data de fechamento — que nem Nubank nem MP mandam
  (`balanceCloseDate: null`). Sem parcelamento, futuras = 0 → fatura = balance.
- `polpSync.normalizeConta` grava `saldo: 0` em cartão? **NÃO** — grava
  `-(balance − futuras)`. (O `pluggySync` legado zerava e deixava a fatura vir
  das transações; isso dá o mês do CALENDÁRIO, não o ciclo, e ignora o pagamento
  da fatura — deu 1410 onde o real era 708.)

**⚠️ NO TRILHO CELCOIN (v2) A REGRA DE OURO NÃO FECHA — medido em ago/2026:**
- `limits[].used_amount` **4.061,99** × fatura no app do Nubank **3.423,57** →
  sobram **638,42** de parcelas de faturas FUTURAS ocupando limite hoje.
- Não dá pra descontar: **transações com data futura vêm ZERO** (a Celcoin manda
  cada parcela com a data da **COMPRA**, ao contrário da Pluggy), e
  `parcelamentos` vem **DUPLICADO** (3 linhas pro mesmo Mercado Livre, com
  `paidInstallments` 5, 3 e 1) — somando dá 2.887,67 ou 1.159,49, nenhuma perto
  de 638,42.
- Por isso, **no Celcoin a fatura em aberto sai das TRANSAÇÕES do ciclo**
  (auditável: bate com a lista logo abaixo do valor na tela). Sai a MENOS quando
  há parcelamento, e o card **diz isso** em vez de exibir número redondo errado.
  O `used_amount` vai pra **barra de limite** (`wallets.of_limite_usado`,
  migration 110), que é o lugar dele.
- **Nunca exibir o limite usado como "Fatura atual".** Travado em
  `npm run eval:fatura-of`.
- ⚠️ **`escolherFaturaAberta` NÃO tem fallback pra "a mais recente"**: o emissor
  só publica a fatura depois que ela FECHA, então no meio do ciclo a lista para
  na passada. O fallback antigo elegia uma fatura fechada como atual e a tela
  somava as compras dela + as do ciclo novo (**5.013,99** onde o banco mostrava
  3.423,57). Sem fatura publicada à frente → `null`.
- ⚠️ **`pertenceAFatura` decide o critério UMA VEZ por fatura**
  (`criterioDaFatura`), nunca por transação: como o emissor só vincula depois do
  fechamento, o ciclo aberto tem linhas sem `of_bill_id` — decidir linha a linha
  misturava duas faturas.
- Diagnóstico pronto: **`/api/admin/of-debug?email=<cliente>`** (painel, logado
  como admin) mostra limite total/usado/disponível, `bill_total_amount` de cada
  fatura e o que cada regra daria.

**Bugs da POLP (reportados, não são nossos):**
- `GET /accounts/{id}/balance` → **HTTP 500** em conta CREDIT (funciona em BANK).
- `GET /accounts/{id}/installments` **não devolve `paid_installments`** (a doc
  cita o campo no texto). E `start_date`/`end_date` são a janela **observada**,
  não o cronograma → **esse endpoint não serve pra calcular parcela a vencer**.
- O mesmo parcelamento vem **duplicado** com cronogramas deslocados +1 mês
  (suspeita: o usuário mudou a data de vencimento no MP).
- MP não publica a fatura do mês (`List Bills` para no mês passado, já pago) nem
  parcela futura como transação — por isso **MP com parcelamento fica impreciso**.

**Doc da Polp:** trilho Pluggy legado em https://polp.com.br/docs/pluggy;
o trilho que roda hoje é o **Celcoin**, com cópia versionada em
**`sora-backend/docs/celcoin/`** (ver "DOCS DA CELCOIN SALVOS"). O HTML é legível
por curl. `List Bills` = vencimento DESC, 15/página.

> Detalhes e o histórico do diagnóstico: memória `project-open-finance-polp`.

---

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

## WhatsApp Cloud API oficial (Meta) — migração CONCLUÍDA (jul/2026)

A Sora migrou do **Z-API (não-oficial)** pra **WhatsApp Cloud API OFICIAL da Meta**. Z-API descontinuado (ao registrar o número na Cloud API ele sai do app/Z-API — não dá pra voltar). Empresa verificada na Meta (ENOTAS DESENV DE SOFTWARES LTDA, CNPJ 14.422.279/0001-06).

**Arquitetura (backend):**
- **`src/services/mensageiro.js`** — dispatcher: `WHATSAPP_PROVIDER=meta` → `services/whatsapp.js` (Cloud API), senão `services/zapi.js` (legado). Todos os handlers importam do mensageiro. Compara em **lowercase**.
- **`src/services/whatsapp.js`** — Cloud API: enviarTexto/Menu/Imagem/Link/BotaoLink/**enviarTemplate** (com cabeçalho de imagem OU texto) + `baixarMidia`. `to()` reinsere o 9º dígito BR.
- **`src/routes/webhook-meta.js`** (em `/webhook/meta`) — recebe inbound e chama `require('./webhook').processarMensagem` (o MESMO cérebro do Z-API). Tem `/diag?key=<WHATSAPP_VERIFY_TOKEN>` com: lastInbound/lastStatus/lastSendError/lastProcessError/lastTrace, `&status=1`, `&subscribe=1`, `&to=`, `&template=`, `&tplinfo=all|NOME`, `&dbtest=1`, `&welcome=PHONE&nome=X`.
- **9º dígito BR:** a Meta remove o 9 do `wa_id` → `processarMensagem` busca usuário com `variantesPhone` (com E sem o 9). NÃO regredir.

**Janela de 24h (regra da Cloud API):** resposta DENTRO da janela (usuário falou nas últimas 24h) = texto livre/rico como sempre. FORA da janela (proativos) = **só template aprovado**. Proativos roteados via `services/proativo.js → enviarProativo({texto, template})`: crons (`jobs/index.js`, helper `lembrete()`), welcome, resumos, briefing. Catálogo em `sora-backend/docs/MIGRACAO-WHATSAPP-TEMPLATES.md`.

**GOTCHAS (lições aprendidas nessa migração):**
- **Templates são POR WABA.** A WABA mudou no setup → templates da WABA antiga NÃO valem. Todos precisam existir/aprovar na WABA ATUAL (`WHATSAPP_WABA_ID`). O nome no código tem que bater EXATAMENTE (ex.: `boas_vindas`, `lembretes_gerais`). Conferir com `/diag?...&tplinfo=all`.
- **Comparar provider em lowercase.** A env estava `META` (maiúsculo) e a trava comparava `!== 'meta'` → webhook ficava DORMENTE e a Sora recebia mas não respondia. Sempre `.toLowerCase()`.
- **Pagamento obrigatório.** Mesmo resposta grátis in-window exige método de pagamento válido (erro 131042 = "Business eligibility payment issue"). Real (BRL) não aparece na lista de moedas → usar **USD**.
- **Dispatch com `await`.** Handlers no switch do webhook.js precisam de `await` — sem isso, erro do handler vira unhandled rejection e some sem log/resposta.
- **Categoria do template:** cupom/oferta → Marketing; template 100% variável (`{{1}}`) tende a Marketing. Utilidade = aviso específico/transacional (texto fixo + variáveis).
- **Cache do iOS:** número migrado some pra quem tinha o chat antigo ("não está mais no WhatsApp"); link `wa.me/<num>?text=Oi` abre chat novo e contorna.
- ⚠️ **A Meta cacheia URL de imagem de cabeçalho que deu 404.** O `sora.png` do
  agente Sora (`src/agentes/index.js`) ficou 404 por um tempo (arquivo sem
  commit no frontend) — corrigido o 404, a Meta continuou recusando o envio
  pra essa MESMA URL. Fix: `capaVersao` no catálogo anexa `?v=N` só nesse
  agente, forçando a Meta a tratar como URL nova. Se um agente novo tiver o
  mesmo sintoma (imagem responde 200 mas o template continua sendo recusado),
  é isso — sobe o `capaVersao`.

> Detalhes completos + IDs na memória `project-migracao-whatsapp-cloud`.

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
- **Regra geral:** nunca usar `opacity-0 group-hover:opacity-100` pra elementos de ação no mobile — usar `lg:opacity-0 lg:group-hover:opacity-100`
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

## 🌍 Internacionalização (Espanhol) — PRÓXIMO FOCO (planejado, NÃO iniciado)

> Objetivo do usuário: **traduzir a Sora pro espanhol e vender pra outros países**. Este é o roteiro pré-desenhado. Memória: `project-i18n-espanhol`. **Ao começar, use a skill `ui-ux-pro-max` no que for UI e `ai-prompting` no que for IA.**

**Diagnóstico do terreno (medido nesta base):**
- **Nenhuma lib de i18n** instalada. App é **100% português hardcoded** (~75 arquivos usam `Intl … 'pt-BR'` / `currency: 'BRL'`).
- **IA do backend** tem `responda em português` cravado no system prompt (`sora-backend/src/services/ia.js` ~linha 158). O interpretador devolve **nomes de categoria em PT** e o categorizador é **acoplado a esses nomes** (`categorizar.js`/`.ts` + `ia.js`) — ver `project-categorias-v3`. **Esse acoplamento é o problema técnico mais difícil da tradução.**
- **Transações não têm coluna de moeda** — hoje é implícito BRL. Multi-moeda de verdade = migration + tocar em tudo.
- **Pagamento:** Stripe (BRL) + Mercado Pago (BRL). MP cobre LatAm (MX/AR/CO/CL) com credenciais por país; Stripe pro resto.
- **WhatsApp:** número Meta é BR (+55); templates são **por idioma e por WABA** (precisa aprovar versões ES). Máscara de telefone é BR (`components/ui/WhatsappInput.tsx`) — futuro i18n via `libphonenumber-js` já anotado (`project-whatsapp-input-i18n`).

**⚠️ DECISÕES QUE O USUÁRIO PRECISA TOMAR ANTES (perguntar no início):**
1. **Mercado primeiro?** (México / Argentina / Espanha / Colômbia / pan-LatAm) — define moeda, meio de pagamento, formato de telefone e se "DRE/tributário" faz sentido.
2. **Moeda:** por país (MXN/ARS/COP/CLP/USD) ou **USD pra todos** no começo? Recomendação: **moeda por GRUPO/usuário** (não por transação) no MVP — evita a migration de multi-moeda por linha.
3. **Domínio/SEO:** `forsora.com/es`, subdomínio, ou domínio `.mx`/`.com.ar` novo?
4. **WhatsApp:** manter o número BR (funciona, mas +55 gera desconfiança e paga a travessia Render-Oregon→Supabase) ou número local por país (melhor, mais trabalho)?

**Arquitetura recomendada (Next 16 App Router):**
- **`next-intl`** (padrão pra App Router + Server Components). Routing por locale (`/es`, `/pt`), middleware de detecção, catálogos `messages/pt.json` + `messages/es.json`.
- **Extrair as strings hardcoded** pros catálogos — é o grosso do trabalho (~75+ arquivos). Fazer por lote/aba, como foi o SSR.
- **Moeda/data locale-aware:** trocar `'pt-BR'`/`'BRL'` fixos por `locale`/`currency` do usuário (helper central; hoje está espalhado). Criar `lib/i18n.ts` como fonte única de `formatMoney(valor, {locale, currency})`.

**Fases sugeridas (cada uma vai pro preview e valida antes da master):**
1. **Infra i18n** — instala next-intl, locale routing, extrai strings do painel pra `pt.json`/`es.json` (PT continua igual pra quem já usa). Sem mudança de comportamento pro BR.
2. **Locale-aware** — moeda/data/telefone pelo país do usuário (coluna `idioma`/`pais`/`moeda` em `users` ou `grupos`).
3. **IA em espanhol** (skill `ai-prompting`) — system prompt condicional por `idioma`; **decidir a estratégia de categorias**: dar às categorias uma **KEY/slug estável** (neutra) + nome de exibição por locale, e o categorizador casa por key/aliases nos DOIS idiomas — senão a IA em ES devolve nomes que o categorizador PT não reconhece. FAQ local-first, welcome, resumos, briefing e templates da Meta ganham versão ES.
4. **Pagamento + preços por país** (Mercado Pago por país / Stripe internacional; tabela de preços local em `lib/planos-display.ts`).
5. **Landings + SEO + marketing** em ES.

**Regra de ouro:** PT (BR) não pode regredir. Cada fase mantém o português intacto e adiciona o ES ao lado.

---

## Data da transação: `lib/data-br.ts` é a fonte única (set/2026)

Relato: *"transações lançadas hoje (01/09) aparecem com a data do dia anterior
(31/08)"*.

- ⚠️ **`transacoes.data` é `timestamptz` mas guarda DUAS semânticas.**
  **Data pura** — o backend grava a string `'YYYY-MM-DD'` e o Postgres a coage
  pra **meia-noite UTC** (`2026-09-01T00:00:00+00:00`) — e **instante real**, a
  hora da compra vinda do extrato (`2026-09-01T16:59:40.963+00:00`).
- **A causa:** a tela fazia `new Date(v).toLocaleDateString('pt-BR')` nas duas.
  No Brasil (UTC−3) meia-noite UTC é **21h do dia ANTERIOR**.
- ⚠️ **E NÃO DÁ PRA SÓ FATIAR OS 10 PRIMEIROS CARACTERES.** Medido em 12.000
  transações de 2026: **2.882 (24,0%)** são data pura (o fatiamento acerta), mas
  **975 (8,1%)** são instante real entre **00:00 e 02:59 UTC**, onde o dia em SP
  É o anterior e fatiar erraria pro outro lado. As duas têm volume.
- **A regra:** hora exatamente `00:00:00` UTC ⇒ data pura, usa a parte da data.
  Qualquer outra hora ⇒ instante real, converte pra `America/Sao_Paulo`.
  As **452** linhas de Open Finance à meia-noite UTC também são data pura (o
  próprio sync grava assim ao redistribuir parcelas) — não há falso positivo.
- ⚠️ **Dois call sites não eram cosméticos:** `DashboardClient` e
  `RelatoriosClient` agrupavam o **gráfico por dia** com
  `new Date(tx.data).getDate()` — o gasto do dia inteiro ia pro dia anterior.
  Use `diaDoMes()`.
- ⚠️ **`new Date('YYYY-MM-DD')` é interpretado como UTC** e traz o bug de volta
  pela porta dos fundos. Pra virar `Date`, use `dataLocal()`.
- **Comparar instantes (`.getTime()`) para ordenar/filtrar continua certo** —
  esses três call sites ficaram como estavam de propósito.
- **`npm run eval:data-br`** trava a regra e roda com **`TZ=America/Sao_Paulo`
  de propósito**: em UTC o bug não aparece e o eval passaria por acidente.

---

## Resgate de meta devolve o valor pra uma conta (nov/2026)

Pedido de cliente: resgatar R$ 500 de uma meta e o dinheiro voltar pra uma
conta. O modal de resgate ganhou "Devolver o valor pra uma conta?"
(`ContaDebitoSelect modo="credito"`, opcional, cartões fora) e
`POST /api/metas/:id/resgate` aceita `wallet_id`.

- **Mesma função do resgate de investimento (`creditarConta`)**: soma no saldo
  e grava a entrada com `transferencia: true` — resgatar da própria meta não é
  receita do mês. Conta do Open Finance registra a entrada sem mexer no saldo.
- ⚠️ **Tudo ou nada:** a conta é conferida antes de mexer na meta (do grupo,
  não cartão); se a entrada falhar, a meta volta ao valor e status de antes e o
  registro do resgate é apagado.
- De passagem: aporte e resgate só acham meta do PRÓPRIO grupo (antes bastava
  o id) e as escritas do resgate leem o erro.
- `eval:resgate-meta` (backend, 54 verificações, rota e `creditarConta` reais
  sobre banco falso, 10/10 mutações). Testado na tela em produção com a conta
  de testes (desfeito). O WhatsApp só tem aporte de meta, não resgate.

---

## Reserva de emergência e meta atrelada a investimento (set/2026)

Relato de cliente premium: card "Sua reserva de emergência" em **R$ 0,00 ·
CRÍTICO** tendo **R$ 79.836,29** num fundo DI. Três defeitos independentes.

- ⚠️ **A flag nunca podia ser gravada.** `PUT /investimentos/:id` tem whitelist
  `campos` e `is_reserva_emergencia` **não estava nela** — o campo era descartado
  em silêncio e, sem outro campo junto, a rota ainda respondia **400 "Nada para
  atualizar"**. Como a flag só era oferecida na CRIAÇÃO (e só pros tipos CDB,
  Caixa e Reserva), **quem trouxe o investimento pelo Open Finance nunca teve
  como montar a reserva** — e é a origem de praticamente todos.
- ⚠️ **O vazio mandava fazer o impossível:** *"Edite um CDB de liquidez diária"*
  — e não existe edição de investimento em lugar nenhum do painel. Agora a
  própria aba Reserva marca e desmarca ("Adicionar à reserva").
- ⚠️ **`GET /reserva/:phone` somava todo `tipo='Gasto'` cru**, sem o
  `ehTransferencia` de `services/resumoTransacoes.js`. Pagamento de fatura é
  `Gasto` + `transferencia`, então o dinheiro contava **duas vezes**: a compra no
  cartão e a quitação. Medido: **40 dos 73 grupos** mudam de valor. No cliente
  do relato, média **R$ 32.274,02 → R$ 15.094,83** e meta de 12 meses
  **R$ 387.288,24 → R$ 181.138**. Sessenta mil reais de objetivo inexistente,
  num card que já grita CRÍTICO em vermelho.

### Meta atrelada a investimento — migration **147**

- ⚠️ **Metade já existia e estava MORTA.** `POST /api/investimentos/metas`
  gravava `investimento_id` junto de `nome`, `prazo_anos`, `taxa_anual` e
  `aporte_mensal_sugerido` — **cinco colunas que não existem** em `metas`. Fazia
  `const { data } = await ...insert()` **sem ler o `error`**, então respondia
  **200 com `null`**. Mesma família do bug da migration 121. Hoje devolve **410**
  explicando o caminho novo, em vez de mentir sucesso. As metas de verdade são
  as de `routes/metas.js` (`/api/metas`).
- **O vínculo mora em `investimentos.meta_id`, não em `metas.investimento_id`:**
  assim N investimentos lastreiam 1 meta e cada investimento pertence a no
  máximo uma — é o que impede o mesmo dinheiro de somar em duas metas.
  `ON DELETE SET NULL`, nunca CASCADE.
- ⚠️ **O total é somado na LEITURA** (`valor_investido`, `valor_total`), **nunca
  gravado em `metas.valor_atual`** — aquela coluna é alimentada por
  aporte/resgate, e escrever a soma nela deixaria o número inflado PARA SEMPRE
  no instante em que alguém desvinculasse.
- **Dupla contagem é PERMITIDA e AVISADA** (decisão do usuário): um investimento
  pode compor a reserva E lastrear uma meta — são duas leituras da mesma
  carteira. O card e a linha do seletor dizem isso, porque quem soma as duas
  telas acharia que tem o dobro.
- Modal via `createPortal` (o card da meta tem `backdrop-blur`).

---

## Aporte de investimento não somava COTA (set/2026)

Relato: *"tem a opção aporte, mas somente com o valor, e com isso a quantidade
de cota não tem como aumentar"*. O cliente estava certo — e o efeito é bem pior
que o sintoma que ele descreveu.

- ⚠️ **O APORTE ERA APAGADO NO REFRESH DE PREÇO.** Em ativo com ticker,
  `POST /atualizar-precos` recalcula `valor_atual = cotação × quantidade`. Com
  a quantidade parada, a atualização seguinte devolve o valor pro tamanho da
  posição ANTIGA: o `valor_aportado` sobe, o `valor_atual` não, e a tela passa
  a mostrar **prejuízo numa compra**.
- **Medido na conta do relato (RADL3.SA):** 5 cotas a R$ 19,53 = R$ 97,65, mais
  aporte de R$ 19,63 (1 cota) → aportado R$ 117,28 com quantidade ainda em 5. O
  refresh gravou R$ 98,30 (5 × 19,66) e a aba passou a acusar −16% que não
  existe. **A linha dele segue inconsistente** (qtd 5 pra 6 cotas pagas).
- **Aritmética canônica:** `services/aporteInvestimento.js` (`eval:aporte`),
  espelho do `resgateInvestimento.js`. A quantidade é **opcional**: metade da
  base é renda fixa (CDB/LCI/Tesouro), onde cota não significa nada — sem o
  campo o resultado é idêntico ao de antes, e o eval §4 trava essa regressão.
- ⚠️ **O resgate SEMPRE reduziu a quantidade** (proporcional). Era o aporte que
  não somava — a assimetria é que produzia o bug. O eval §6 trava os dois como
  inversos: comprar 5 cotas e resgatar o equivalente volta ao estado inicial.
- ⚠️ **Preço unitário NÃO passa por arredondamento de centavo.** Vira preço
  MÉDIO (`aportado ÷ quantidade`, que é o "PM" já exibido na aba) com 8 casas:
  a base tem cota de R$ 0,0101, que em 2 casas viraria 0,01 e erraria 1%.
- ⚠️ **Posição do Open Finance NÃO aceita lançamento manual** —
  `recusaSeDoBanco` (409 no painel, texto no zap). `upsertInvestimento`
  reescreve quantidade/preço/valores a cada sync, então o lançamento some
  sozinho no dia seguinte. Medido: **632 dos 700** investimentos da base vêm do
  OF, e um já tinha recebido aporte manual de R$ 198,02 que o sync apagou em
  silêncio. Mesma família do "carteira com `of_conta_id` nunca tem saldo
  ajustado".
- ⚠️ **São DUAS portas pro mesmo estrago:** a rota do painel e o
  `handlers/investimentos.js` (aporte por WhatsApp), que grava direto na
  tabela. As duas ganharam a trava. Por texto a quantidade **não** é pedida —
  ninguém diz quantas cotas comprou num "aportei 500 na PETR4".
- A tela **explica** em vez de desabilitar (`read-only-distinction`), e mostra
  a prévia "fica com N cotas · preço médio X" antes de salvar.
- **Sem migration.** A quantidade informada vai na descrição do extrato
  ("Aporte: 1 cota de RADL3.SA"); o que precisa ser estruturado é a posição, e
  ela já tem coluna.

## Reprocessamento do agregador duplica tudo (set/2026)

A Polp **reprocessou** as transações de um cartão e regravou todas com
`of_tx_id` NOVO. Como o sync dedupa por `of_tx_id` — de propósito, é o que
protege a categoria corrigida à mão —, as linhas antigas ficaram convivendo com
as novas. Modo de falha que não existia antes: **id estável é premissa, e o
agregador pode quebrá-la sem avisar.**

- ⚠️ **NÃO dedupar por "mesma data + valor + descrição".** Não distingue
  duplicata de duas compras iguais — o cliente do caso tem R$ 130,00 no mesmo
  bar em 06/08, 24/08 e 31/08, todas legítimas. O critério certo é a **ORIGEM**:
  o reprocesso grava um bloco contíguo de ids; quem está FORA dele e tem gêmeo
  DENTRO é a cópia velha. Medido: 10 no bloco novo, 3 fora com gêmeo, **zero
  fora sem gêmeo** — e é esse zero que prova que o reprocesso é superconjunto.
- ⚠️ **A projeção de parcelas duplicou pelo mesmo motivo.** A dedup de
  `parcelasPrevistas` casava pelo **instante da compra ao segundo**, e o
  reprocesso mudou o `purchasedAt`. Passou a casar pelo **DIA**. Medido antes
  nas 664 linhas: funde **75 pares**, todos com descrição e valor iguais, e
  **zero** pares de compras diferentes. Os 38 pares de mesmo dia com valor
  distante (Renner × C&A, R$ 18,00 × R$ 99,00 da mesma loja) continuam
  separados — é a tolerância de R$ 1 que faz isso.
- ⚠️ **O eval tinha a premissa derrubada cravada** ("1 segundo de diferença =
  duas compras"). Foi invertido, e ganhou um caso provando que **dias
  diferentes** seguem separados — a assinatura que sobrou pra distinguir
  recompra do mesmo item.
- **Bancos ABREVIAM o pagamento de fatura:** "PAGTO", "PGTO". A lista da 127
  exigia a palavra inteira e deixava passar 12 quitações, R$ 57.566,13 abatendo
  fatura já paga, em 5 cartões de 4 clientes. Migration **148**. A prova continua
  sendo o valor bater com uma fatura publicada (9 das 12); as outras 3 são
  pagamento PARCIAL, que por definição não bate com um total.
- **Fecho do caso:** fatura do Inter saiu de R$ 10.217,60 → **R$ 1.995,24**,
  igual ao app do banco, no centavo. Migrations 148 (frases), 149 (transações
  duplicadas), 150 (projeções duplicadas). Conferidos os 40 cartões de OF
  depois: zero valores negativos, zero acima do limite.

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
  `GrowResumo` do dashboard.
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

## Áudio: valor com "R$" não virava lançamento (set/2026)

Relato: *"a Sora não está fazendo os registros por áudio"*. Por texto
funcionava. `"Gastei 3 reais no mercado com inter"` por áudio respondia
**"Nenhum gasto encontrado para mercado com inter"** — resposta de CONSULTA.

- ⚠️ **O que quebra é o PREFIXO `R$`, não a vírgula.** Medido no
  `interpretarRapido`: `"Gastei 3,00 no mercado"` → `salvar`;
  `"Gastei R$ 3,00 no mercado"` → `buscar`. E **`R$ 3,00` é exatamente como o
  Whisper escreve valor falado** — por isso falhava só por áudio: ninguém
  DIGITA "R$".
- A normalização tirava a moeda **depois** do número (`"10 reais"` → `"10"`) e
  nada tratava o prefixo. Sem número nu, a regra de SALVAR não casa e a frase
  cai numa regra de consulta.
- **Raio medido: 9 de 11 formatos de fala** não viravam lançamento, caindo de
  três jeitos — `buscar` (o que o cliente viu), `resumo` (a regra `gastw+`
  ampla) e `null`. Os dois primeiros são os graves: casam regra **errada** e
  **nunca chegam na IA**.
- ⚠️ **A correção é UMA linha na NORMALIZAÇÃO, não nas regras.** São dezenas de
  regexes esperando número nu; remendar uma por uma deixa as outras quebradas.
- ⚠️ **O lookahead de dígito impede estrago:** só remove o `R$` quando há
  NÚMERO depois. Sem ele, um `$` solto em qualquer frase seria apagado.
- ⚠️ `parseValor` já cuida do formato BR, então `R$ 1.250,00` chega como **1250**
  e não 1,25 — travado em eval, porque era o jeito óbvio de errar.
- ⚠️ **Mexer na normalização mexe em TODA regra**, então a regressão das
  consultas entrou no eval junto. Suíte: 97 → **105 casos**.
- ⚠️ **A rota da Meta transcrevia SEM o vocabulário.**
  `transcreverAudio(src, phone, vocab)` usa os nomes das contas como dica de
  grafia. A rota do Z-API sempre passou; a da Cloud API — a que roda hoje —
  chamava com dois argumentos, então "Nubank Crédito" saía "no banco de
  crédito". **Ao mexer em mídia, conferir as DUAS rotas.**

## Regra ampla de "gasto" — CORRIGIDA (set/2026)

Era um **catch-all**: qualquer frase com "gasto/gastei/gastar" que chegasse na
regra virava `buscar` ou `resumo` — nunca `null`, então **nunca alcançava a IA**.

- **Medido em 24 frases:** as 10 consultas legítimas acertavam e **as 14 outras
  intenções eram sequestradas** — `"quero cadastrar um gasto fixo"` → resumo,
  `"apaga o gasto do mercado"` → **busca**, `"o que é um gasto fixo"` → resumo.
- ⚠️ **A INVERSÃO é o ponto:** em vez de aceitar tudo que tem "gasto" e excluir
  exceções (lista que cresce pra sempre), agora se **exige sinal de pergunta** —
  `?`/interrogativa, "no/em que", verbo de exibir, a frase **começar** falando de
  gastos, ou "gast* mais/demais/muito". Sem sinal → `null` → IA.
- ⚠️ **NÃO é lista de verbos proibidos.** Essa foi a tentação e ela erra em
  `"quero VER meus gastos"`: tem "quero" e é pergunta de verdade. Travado em eval.
- Registro (`"gastei 50 no mercado"`) não é afetado: retorna muito antes, por ter
  **valor**.
- ⚠️ **DOIS EVALS REGISTRAVAM O BUG COMO ESPERADO** e foram corrigidos, não
  afrouxados: o `interpretador.eval.js` cobrava `resumo` em 2 casos ("registrado
  como comportamento ATUAL"), e o `capturaRapidaGrow.eval.js` tinha 3 asserções
  que **provavam** o sequestro — foram **invertidas**, e agora testam que o
  interpretador não reivindica mais a frase (teste mais forte). Suíte: 105 → 116.
- ⚠️ **Efeito a jusante conferido:** das 11 frases liberadas, **uma** ("preciso
  registrar um gasto") passa a ser **tarefa** no Grow — `preciso + <verbo>ar` é
  gatilho de `RE_TAREFA_NL`. Leitura defensável e melhor que o resumo de antes; se
  incomodar, tratar em `RE_NAO_TAREFA` do `grow.js`, não nesta regra.

## Consultar a fatura pelo WhatsApp: o catálogo prometia, o código não tinha (set/2026)

Relato com print: *"Estou tentando puxar o relatório do mês que vem de um cartão
e não está indo."*

⚠️ **A Central da Sora ANUNCIAVA o comando** (`id: 'fatura'`, "Ver fatura do
mês", exemplo `fatura nubank`) e ele **nunca existiu**. O webhook só tinha
`pagar_fatura` (que é AÇÃO) e `set_fatura_dia`. Medido no interpretador antes
do fix:

```
fatura nubank ............................................ null → cai pra IA
fatura do nubank ......................................... null → cai pra IA
qual a fatura do nubank .................................. null → cai pra IA
Relatório da fatura do mercado pago credito do mês de outubro
                                       → {"acao":"resumo","periodo":"mes"}
```

- ⚠️ **A frase do cliente caía no CATCH-ALL.** `/\b(resumo|relat[oó]rio)\b/`
  reivindica qualquer frase com "relatório" e devolve o resumo geral do mês
  corrente — **perdendo o cartão E o mês**. Mesma família do catch-all de
  "gasto", corrigido dias antes. Por isso a regra nova roda **ANTES** dele.
- ⚠️ **E a IA não salvava:** o prompt de `ia.js` não tinha ação nenhuma de
  consultar fatura (só `set_fatura_dia`), então as frases curtas caíam pra IA e
  morriam lá. As duas portas estavam fechadas ao mesmo tempo.
- **`handlers/faturaCartao.js`** responde com o ciclo, as compras e o total.
  ⚠️ **O valor sai de `faturaVista.valorExibido`, a fonte única do painel** —
  nunca de soma local. Somar aqui recriaria as divergências "zap × painel" que
  o projeto já pagou caro pra fechar (fatura publicada, simulada, parcelas
  previstas, rollover). A injeção de `parcelasPrevistas: lerPrevistas` é a
  mesma da rota `/wallets/faturas`; sem ela, cartão cujo emissor manda parcela
  sem "N/M" (Mercado Pago) sai MENOR que o do banco.
- ⚠️ **Só COMPRA entra na lista.** Pagamento de fatura é `Gasto` +
  `transferencia` e apareceria como gasto novo; crédito/estorno viraria linha
  negativa no meio. Os dois já estão embutidos no TOTAL — mesma escolha do
  ranking do `DetalhesCartaoModal`.
- ⚠️ **O MÊS É RESOLVIDO NO CÓDIGO, NUNCA PELA IA** (`competenciaPedida`, lendo
  a frase original no `case` do webhook). Pedir a competência a um LLM é
  aritmética de calendário — exatamente o que fez a Sora salvar 24/09 quando o
  cliente disse 25/09 (seção da Agenda). A janela é `dist <= 6`: mês citado a
  mais de 6 meses à frente é lido como passado.
- ⚠️ **A guarda de "faturamento" é aberta por `extrato`, não por `fatura`.** O
  limite de palavra já barra "faturamento" sozinho; quem fura é
  "extrato do faturamento da loja", que sem a guarda vira `fatura_cartao` com
  termo "faturamento loja" e leva quem tem a aba Negócios pro lugar errado.
- ⚠️ **O 1º caso do eval passou POR ACIDENTE e só a mutação mostrou:** usava
  "qual o meu faturamento esse mês", frase em que a regra nem dispara, então
  remover a guarda não quebrava nada. Caso que não mata a mutação não está
  testando a linha. Travado em `npm run eval` (161 → 171 casos, 7 mutações,
  7 mortas), com as três regressões possíveis no mesmo bloco: `resumo`,
  `pagar_fatura` e `buscar` seguem intactos.
- ⚠️ **A competência esperada é CALCULADA a partir de hoje no eval, nunca
  cravada** — "outubro" é mês que vem em setembro e mês passado em novembro.

### A lista da fatura diz QUAL parcela é a daquele mês (set/2026)

Pedido do cliente logo depois de o relatório entrar no ar: *"funcionou sim, na
minha opinião ficaria melhor se as compras que são parceladas mostrar qual
parcela é aquele mês"*.

- Medido: **2.327 dos 11.041** gastos desde 01/08 são parcela (**21%**) — e
  `parcela_num`/`parcela_total` **já vinham estruturados** na transação. Era a
  lista que não os selecionava.
- **`rotuloParcela`** em `services/consultaParcela.js` (onde a regra de parcela
  já mora), não inline no handler.
- ⚠️ **SÓ COM `parcela_total > 1`.** Compra à vista chega ora como `1/1`, ora
  como `null` (medido: **82 × 8.632**); rotular "1/1" encheria 8 de cada 10
  linhas de informação inútil.
- ⚠️ **NÃO REPETE O MARCADOR QUE JÁ VEM NO TEXTO.** Parte das descrições chega
  do banco com ele colado (**69** na amostra) — sem a checagem a linha sairia
  "HOTEIS.COM 12/12 · 12/12". A comparação ignora espaço (pega o
  "CHINOCA 2 / 3"), e um número parecido que não é o marcador ("PNEU 205/55")
  **não** suprime o rótulo.
- ⚠️ **O corte de 28 caracteres acontece ANTES do rótulo**, nunca depois:
  cortar o texto já montado comeria justamente o "3/9" do fim — que é a
  informação pedida.
- `eval:consulta-parcela` §7, 5 mutações / 5 mortas.
- ⚠️ **Só o relatório de fatura ganhou o rótulo.** O `buscar` ("quanto gastei
  com X") lista `emoji data - valor (categoria)` e **nem mostra a descrição**,
  então o marcador ficaria solto ali; e o `resumo` é por CATEGORIA, sem lista
  de compras. Não é lacuna — é onde a informação tem onde encostar.


## Alterar lançamento + descrição na confirmação (out/2026)

Três sugestões de um cliente (Fábio, 05/10/2026) para o lançamento por WhatsApp.

### 001 — ALTERAR o lançamento, não só excluir

Antes a única saída era apagar e lançar de novo: troca o id, perde a data
original e, se a pessoa esquecer de relançar, some com o gasto.

`altera a transação ABC123 para 50` muda **valor, categoria, descrição, conta,
data ou tipo**. Sem campo citado, mostra o estado atual e ensina o formato —
a intenção está clara, só falta o quê, e "não entendi" ali faria desistir.

- ⚠️ **A ARITMÉTICA DO SALDO JÁ EXISTIA**, dentro do `PUT /api/transacoes/:id`.
  Escrever uma segunda cópia seria repetir o erro que este projeto já pagou
  caro (5 cópias do vencimento de dívida, 3 do "resolvida no mês", 7 do valor
  da fatura). Foi extraída pra **`services/alterarTransacao.js`** e o PUT passou
  a chamar de lá. ⚠️ **`eval:alterar-transacao` §1 compara os dois, caso a caso,
  contra uma CÓPIA CONGELADA da lógica antiga** — 36 cenários, regressão zero.
  Sem essa parte seria reescrita no escuro de código que mexe no dinheiro de
  601 carteiras.
- ⚠️ **GATILHO ESTREITO**, e é o ponto. `altera/muda/corrige/edita/troca/ajusta`
  são os verbos mais comuns do idioma, e duas regras amplas demais já custaram
  caro aqui ("gasto" e "relatório"). A frase só é reivindicada quando aponta
  **uma** transação: id curto, ou `última` + a palavra transação/lançamento.
  Sem alvo → `null` → segue o caminho normal. O eval trava **22 frases vizinhas**
  que não podem ser roubadas.
- ⚠️ **MEDIDO ANTES DE ESCREVER:** das 8 frases de alteração, 7 caíam na IA e
  morriam lá, e `"corrige o último lançamento para 80"` era **sequestrada** por
  `alterar_saldo` — a Sora ia acertar o saldo de uma conta chamada "último
  lançamento". Por isso o detector roda **ANTES** da regra de saldo.
- ⚠️ **O id exige dígito.** Um id curto mistura letras e números; aceitar 6
  caracteres quaisquer faria "mercado", "padaria", "nubank" e "cartão" virarem
  id. E vale o **ÚLTIMO** da frase — "altera" também tem 6 letras.
- ⚠️ **A conta citada passa pelo `resolverCarteiraReal`**, e quando não existe a
  Sora **pergunta e lista as contas** em vez de criar. Criar conta a partir de um
  nome digitado torto é como nascem as duplicadas ("Nubnak").
- ⚠️ **A confirmação mostra DE → PARA.** "Alterado!" sozinho obriga a abrir o
  painel pra conferir — que é justamente o que se quer evitar.
- Peças: `services/alterarTransacao.js` (aritmética) · `services/alterarTexto.js`
  (parser local-first) · `handlers/alterarTx.js` (orquestra) ·
  `lib/sora-commands.ts` (a Central **anuncia** o comando — já houve o inverso,
  o "fatura" prometido e inexistente, em set/2026).

### 002 — a DESCRIÇÃO entra na confirmação

Ela só mostrava a **categoria**, e categoria é um balde: "Alimentação" não diz
se foi o almoço ou o mercado. Sem a descrição, conferir o lançamento exigia
abrir o painel.

- ⚠️ **A linha SOME quando repete a categoria** (`"uber 18"` → descrição "uber",
  categoria "Uber"): ali ela não informa nada e só alonga a mensagem. Mas **só
  quando é IGUAL** — "Uber Eats" aparece, e "Mercado" dentro de "Mercado Livre"
  também. A comparação ignora emoji e acento.

### 003 — a GRAFIA que a pessoa escreveu

`"Gastei 25 com Corrida de Uber"` gravava **`corrida de uber`**.

- ⚠️ **NÃO É CAPITALIZAR A INICIAL** — isso daria "Corrida de uber", e o exemplo
  do cliente tem DUAS maiúsculas. Ele mesmo dá o critério: *"igual à forma que o
  usuário lançou"*. O que a Sora fazia era **MINUSCULIZAR**: `interpretarRapido`
  abre com `message.toLowerCase()` (dezenas de regexes dependem disso) e a
  descrição é uma fatia desse texto.
- **`grafiaOriginal`** (`services/descricaoTx.js`) reencontra o trecho na
  mensagem original e devolve a fatia **como veio**. De brinde o **acento volta**
  ("refeicao" → "Refeição"), porque a busca é por chave sem acento. Quando a
  descrição não saiu do texto (a IA resume "50 no zé delivery" como "bebida"),
  sobra a inicial maiúscula — que já é o que o cliente pediu nesse caso.
- ⚠️ **Duas guardas no recorte**, e elas não são decoração: texto **colado** de
  alguns sistemas traz o acento SEPARADO da letra (`e` + U+0301), aí a chave tem
  1 caractere onde o original tem 2, os índices deixam de valer e a fatia sai
  curta. Medido: sem as guardas, `"Café da esquin"` — cortado. Cada guarda
  sozinha cobre o caso (são redes para o mesmo buraco); remover **as duas** mata
  o eval.

### Testes — e os três defeitos que só a mutação achou

5 evals novos, **41/43 mutações mortas**; suíte 91/91; interpretador 171/171.
As 2 sobreviventes são as guardas do recorte, provadas **equivalentes**.

- ⚠️ **A guarda do valor bloqueava alteração combinada:** `"altera ABC123 valor
  80 categoria Mercado"` perdia o 80 **em silêncio** e confirmava as duas coisas.
  Hoje `valor N` explícito sempre vale; só o `"para N"` do fim cede ao campo
  nomeado (em `"categoria 123"` o 123 é o NOME).
- ⚠️ **A âncora do verbo não estava testada.** Meus exemplos de "verbo no meio"
  usavam formas conjugadas ("mudou", "alterou") que o regex nem casa. A frase que
  realmente depende dela é a **NEGAÇÃO**: sem âncora, `"não altera a transação
  ABC123"` vira um comando de alterar — o oposto exato do pedido.
- ⚠️ **O caso do texto colado aceitava resultado TRUNCADO** (só checava que
  começava com "Caf").

**Diagnóstico:** `GET /webhook/meta/diag?key=<WHATSAPP_VERIFY_TOKEN ou
API_SECRET_TOKEN>&frase=...` roda o interpretador **dentro do Render**, com o
código no ar, e devolve a ação escolhida — sem mandar mensagem nem tocar no
banco. É a única forma de conferir uma regra nova do WhatsApp sem pedir a um
cliente que digite a frase. (Nasceu da lição da cotação: função que passa no
teste e recurso que funciona em produção são coisas diferentes.)

## Conta PJ no Open Finance: o CPF vai JUNTO do CNPJ (set/2026)

Relato: *"open finance nao funciona, coloquei cnpj e aparece mensagem abaixo"*
→ `Celcoin POST /consents → 422 O campo cpf é obrigatório para esta instituição`.

A regra está escrita nos docs versionados (`docs/celcoin/institutions.txt` e
`consents__create.txt`) e é o **oposto** do que a tela assumia:

```
PERSONAL → só o CPF (CNPJ é PROIBIDO)
BUSINESS → CPF do operador/representante E o CNPJ da empresa
BOTH     → só CPF (pessoal) OU CPF + CNPJ (empresarial)
```

- ⚠️ **O CPF entra em TODOS os casos** — em PJ ele identifica quem *autoriza*.
  A tela tratava CPF e CNPJ como excludentes: marcar "Empresa (PJ)" escondia o
  campo de CPF e o payload saía `cpf: undefined`. **Nenhuma conta PJ conectava.**
- ⚠️ **`credentials` NÃO basta pra decidir.** Ele é DERIVADO do `type` e vem
  `["cpf","cnpj"]` tanto em BUSINESS (exige os dois) quanto em BOTH (CNPJ
  opcional) — foi essa ambiguidade que o código leu como "escolha um". Quem
  manda é **`institution.type`**, com `credentials` só como fallback de payload
  antigo (`docsDaInstituicao` em `app/(app)/open-finance/page.tsx`).
- **BUSINESS não mostra o toggle PF/PJ** (não existe conexão pessoal ali) e diz
  isso na tela, em vez de deixar o usuário escolher uma opção que vai falhar.
- Guarda antes da chamada: sem CPF, a tela explica o que falta em vez de gastar
  uma requisição e devolver erro cru de API.
- ⚠️ **O backend nunca teve culpa** — `criarConsentimento` sempre repassou os
  dois campos. Era só a tela que não os coletava juntos.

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

## O alerta de teto nunca disparava pra quem gasta em conta fixa (set/2026)

Relato do dono: *"ultrapassei meu limite geral de gastos e não fui avisado"*.
Medido na base: 13 usuários com meta definida, **1 a 823% do teto** com
`meta_mensal_alerta_enviado` NULL — o envio nunca foi sequer tentado.

⚠️ **O serviço funcionava.** Executado à mão contra os dados reais dela, montou
o alerta certo na hora. Perdi tempo procurando erro no cálculo; o defeito era
**quem chama**. Eram três lacunas somadas:

- ⚠️ **O CRON NÃO VERIFICAVA NADA.** `verificarLimite` era chamado por **3 dos
  12** caminhos que inserem em `transacoes` (zap, painel, sync do OF). O cron
  de contas fixas — que gerou 10 dos lançamentos dela, todos às 11:00 — ficava
  de fora. **Quem tem o orçamento dominado por conta fixa nunca era avisado.**
  Hoje `inserirLancamento` (ponto único do cron) acumula os grupos e o alerta
  roda **uma vez por grupo no fim**, nunca por lançamento: o laço percorre a
  base inteira e chamar lá dentro seria N consultas por rodada.
- ⚠️ **O PAINEL SÓ VERIFICAVA `tx.pago`, mas a SOMA conta pago E pendente.**
  28 dos 38 gastos dela são pendentes: ela cruzou o gatilho num lançamento
  `pago=false` e o gatilho não rodou. **Gatilho e soma têm de olhar o mesmo
  conjunto** — era a assimetria que produzia o silêncio.
- ⚠️ **A SOMA NÃO APLICAVA `ehTransferencia`**, então contava pagamento de
  fatura, ajuste de saldo e "não considerar" — disparando por um total que a
  tela do cliente não mostra em lugar nenhum. É a divergência "zap × painel"
  que o projeto já pagou caro pra fechar. A coluna `ignorar_em` é pedida de
  forma **tolerante**: pedir coluna inexistente derrubaria o SELECT inteiro e o
  alerta sumiria pra todo mundo.

> ⚠️ **LIÇÃO DE DIAGNÓSTICO:** meu teste stubou `enviarProativo` pra devolver
> `true`, e o serviço então **gravou `meta_mensal_alerta_enviado` de verdade**
> na linha da cliente — suprimindo o aviso dela. Pra rodar o serviço contra
> produção sem escrever, **o stub devolve `false`**: `avisarGrupo` reporta
> "ninguém recebeu" e o caminho da gravação nem é alcançado, mas os params do
> template já foram montados e dá pra conferir tudo.

## Limites ANUAIS — teto do ano + visão de 12 meses (set/2026)

Pedido de cliente, com print do Minhas Economias: *"limites mensais e anuais —
o de vocês é somente mensal"*. Gasto sazonal (IPVA, seguro, viagem, presentes)
estoura um mês e cabe no ano; só com teto mensal não há como planejar isso.
Migration **171**.

- ⚠️ **O TETO ANUAL REUSA `category_limits`** — sem tabela nova e **sem mexer
  na unique `(grupo_id, categoria, mes_referencia)`**. A chave do ano é o
  próprio `mes_referencia` guardando só o ano (`'2026'` em vez de `'2026-09'`):
  as duas strings são diferentes, então a constraint já os separa e um teto
  mensal e um anual da MESMA categoria convivem sem colidir. **É a invariante
  em que a feature inteira se apoia** — se as chaves colidissem, gravar o teto
  do ano SOBRESCREVERIA o do mês. Travada em `eval:limites` §6 e em mutação.
- **`ehChaveAnual` / `chaveDoPeriodo` são FONTE ÚNICA** em `services/limites.js`.
  Rota, alerta e painel têm de concordar em qual linha é anual; três cópias
  seriam três chances de um teto anual ser lido como mensal.
- ⚠️ **Nenhum dos passes pede a coluna `periodo` no `select`.** Com a migration
  171 pendente o teto anual simplesmente não existe, e o alerta **mensal** — que
  é o que a base inteira usa — continua intacto. É a lição do `getUser` do Grow.
  A coluna existe só pra tela não deduzir o período pelo tamanho do texto.
- **`verificarLimiteAnual` só LÊ as transações do ano se houver algum teto
  anual configurado.** A leitura do ano é cara e quase ninguém usa; pagá-la em
  todo lançamento de todo mundo sairia caro no egress (o custo do Supabase é o
  NÚMERO de idas). E aplica o mesmo `ehTransferencia` do pass mensal — somas
  divergentes dariam dois avisos que não fecham entre si.
- **`GET /limites/:phone/ano`** devolve os 12 meses numa chamada só. ⚠️ O
  **"previsto" do mês é a soma dos tetos MENSAIS daquele mês, nunca o teto anual
  ÷ 12**: são dois orçamentos diferentes e fatiar mentiria sobre o que a pessoa
  configurou.
- ⚠️ **`POST /geral` passou a LER o erro do update.** Sem a 171 as colunas não
  existem e a tela fecharia dizendo que salvou. Família das migrations 121/147.
- **Corrigido de passagem:** as rotas usavam `new Date().toISOString().slice(0,7)`,
  que é **UTC** — no dia 31 às 21h no Brasil já era o mês seguinte, então quem
  abrisse a aba à noite via e gravava o limite do mês errado.

### A tela (`app/(app)/limites-de-gastos/`)

- **O seletor de período fica ACIMA das abas, não como terceira aba:** ele muda
  o HORIZONTE, e "geral"/"por categoria" continuam significando a mesma coisa
  nos dois. Como terceira aba misturaria "o quê" com "em quanto tempo".
- ⚠️ **`components/limites/GraficoAno.tsx` é arquivo próprio**, com
  `next/dynamic` + `ssr:false` e skeleton de **260px, a mesma altura do
  gráfico** — recharts não pode entrar no bundle da página, e skeleton de
  altura diferente vira salto de layout.
- ⚠️ **As duas séries não se distinguem só pela cor:** realizado é sólido,
  previsto é contorno **tracejado**, e a legenda nomeia os dois — a leitura
  sobrevive em escala de cinza.
- ⚠️ **O olho de ocultar valores cobre tooltip E eixo** (`useFmt` nos dois), com
  máscara **VAZIA** no eixo: pontinhos empilhados viram ruído e o gráfico segue
  legível pela forma das barras.
- ⚠️ **A média é dos meses QUE JÁ TIVERAM gasto, não ÷12.** Em março, dividir
  por 12 daria uma média 3× menor e faria o ano parecer folgado.
- ⚠️ **`useSWR` direto, não `useApi`** — o `useApi` registra no `LoadingGate` e
  a baleia cobriria a página inteira só por alguém tocar em "Anual". E só busca
  com o modo anual aberto.
- ⚠️ **O valor inicial do modal geral segue o período aberto.** Abrir no anual
  mostrando o teto mensal faria a pessoa "confirmar" um número que não é
  daquele campo e sobrescrever o teto do ano com ele.


## Dívida quitada por engano não reabria (set/2026)

Relato de cliente: *"quitei uma parcela sem querer e reabri ela diminuindo uma
parcela. Mas ainda assim ela ficou como Quitada"*. Reproduzido na conta dele:
IPVA com `status=quitada` e `parcelas_pagas` **2 de 3**, card exibindo
"Quitada em 19/09/2026" e R$ 0,00.

- ⚠️ **O POST SEMPRE RECALCULOU o status pelas parcelas; o PUT NUNCA.** E o
  `statusDeAtraso`, que o PUT já chamava, **só anda entre ativa e
  em_atraso** e devolve `quitada` intacta de propósito. Somando os dois,
  **não existia caminho nenhum** que reabrisse uma dívida quitada por engano.
- **`statusPorParcelas`** mora em `services/vencimentoDivida.js`, ao lado do
  `statusDeAtraso` — é a mesma família de pergunta, e na rota não seria
  testável. `eval:vencimento-divida` §7, 5 mutações / 5 mortas.
- ⚠️ **DEVOLVE `null` SEM `parcelas_total`, e é isso que protege o resto da
  base.** Dívida sem parcelas é quitada pelo botão "quitar tudo" e está
  corretamente quitada; responder `ativa` ali **desquitaria todas elas na
  primeira edição**, até numa troca de título.
- ⚠️ Só roda quando a edição **mexeu nas parcelas**, respeita `status`
  explícito no corpo e pula dívida do **Open Finance** (o status vem do
  banco). E roda **ANTES** do bloco de atraso: reaberta, a parcela vencida
  ainda precisa poder virar "em atraso".
- A **`data_quitacao` sai junto** ao reabrir — deixá-la faria o card dizer
  "Quitada em <data>" numa dívida em aberto, que foi o texto do print.
- ⚠️ **O código sozinho não conserta o passado:** quem já tem a linha presa só
  sairia desse estado editando as parcelas de novo. Migration **172**.
  Medido antes: **3 linhas de 212**.
- O selo do card lê `divida.status` (`DividasClient.tsx`), então corrigir o
  backend conserta a tela sem tocar no front.

## Editar categoria não gravava o PAI, e o "Dinheiro" ressuscitava (set/2026)

Dois relatos do mesmo cliente, e os dois com a mesma assinatura: **o POST
aceitava o campo, o PUT descartava em silêncio**.

### 1. `parent_id` sumia na edição da categoria

*"Criei uma categoria Carro, mas não consigo colocar Prestação do veículo como
subcategoria dela. Eu altero mas ele não grava."* Medido: as duas na RAIZ.

- ⚠️ **Os DOIS lados estavam quebrados e um escondia o outro.** O PUT de
  `routes/categorias.js` nem desestruturava `parent_id`; e o
  `NovaCategoriaModal` **não enviava o campo** no modo edição — embora o
  seletor *"É subcategoria de"* **apareça** ali (linha 276). A pessoa escolhe,
  salva, e nada acontece. Mesma família do `is_reserva_emergencia` da 147.
- ⚠️ **`'parent_id' in req.body`, não `if (parent_id)`** — mandar `null` é
  como se TIRA a categoria de baixo do pai, e um `if` truthy descartaria isso.
  No front, `?? null` e nunca `|| undefined` (undefined some do JSON).
- ⚠️ **Três guardas contra o TERCEIRO NÍVEL:** não pode ser pai de si mesma, o
  destino precisa ser raiz, e quem tem filhas não vira filha. Um neto quebraria
  o `nomesDoLimite` (que soma a categoria + as filhas **diretas**), a árvore do
  painel e o categorizador.
- O erro do update passou a ser **lido** — era `const { data }` sem `error`, e
  a falha respondia **200 com null**: o modal fechava dizendo que salvou.
- O **seletor de cor** do painel não manda `parent_id`, então segue intacto.

### 2. A conta "Dinheiro" voltava depois de apagada

*"Não consigo remover a conta dinheiro."* ⚠️ **Não era a exclusão — era a
RECRIAÇÃO.** A rota `DELETE /wallets/:id` não tem trava nenhuma pra ela.

- Quem tem **várias contas e nenhuma padrão** cai no **"Caso 5"** do
  `handlers/transacoes.js`: a Sora grava o lançamento em `'Dinheiro'` só pra
  **ter onde pousar**, PERGUNTA de qual conta foi, e move ao responder. Só que
  o pouso criava a carteira de verdade (o upsert logo abaixo) e ela ficava na
  tela pra sempre. Medido: **6 contas, `wallet_padrao_id` nulo** — ou seja,
  TODO lançamento sem conta citada a ressuscitava.
- ⚠️ **Não dá pra parar de criar a carteira no pouso.** A transação ficaria
  apontando pra um nome que não é wallet de ninguém enquanto a pergunta não é
  respondida — a **conta-fantasma** do CLAUDE.md, e **permanente** se a pessoa
  nunca responder. Por isso a limpeza é em `moverCarteira`, **depois** de a
  transação sair em segurança.
- ⚠️ **Três condições estreitas**: a carteira precisa estar **sem lançamento**,
  **zerada** e **não ser a única do grupo**. Quem usa "Dinheiro" como conta de
  verdade tem saldo ou lançamento e nunca é tocado.

## Modo manual grátis + demo do app Android (set/2026)

A Sora era paga desde o primeiro minuto: quem criava conta nascia `inativo` e o
`PaywallRedirect` mandava **toda** rota pro /planos, onboarding incluído. Medido
antes de mexer: **165 usuários, 73 (44%) em `inativo`** e **68 (41%) que nunca
concluíram o onboarding**. Um app de loja não sobrevive a isso.

**`gratis` = o painel do Básico MENOS WhatsApp, Saúde, Open Finance, Drive,
Wrapped, Agenda e Agentes.** Migration **156** (obrigatória: o `users_plano_check`
recusa valor fora da lista e o UPDATE não lê o erro — sem ela o plano não entra
e o usuário fica `inativo` pra sempre).

- ⚠️ **`gratis` NÃO é `inativo`.** `inativo` é paywall; `gratis` usa o app e é
  limitado pelos gates. Juntá-los faria o /admin contar como churn quem nunca
  pagou.
- ⚠️ **O plano grátis NÃO PODE TER VALIDADE.** `exigirPlano` expira qualquer
  plano != inativo com `plano_valido_ate` vencido — um grátis com data viraria
  `inativo` sozinho. Fechado na rota do admin e no middleware.
- ⚠️ **As features `wrapped`, `grow_agenda`, `agentes` e `drive_painel` são
  "todo mundo MENOS gratis".** Essas abas não tinham gate nenhum; nomeá-las e
  listar só 'premium' tiraria Wrapped e Agentes do Básico e do Kit.
- ⚠️ **`drive_painel` ≠ `drive`.** A `drive` é Premium e vale pro WhatsApp; a ABA
  sempre foi aberta a todo plano pago pra não trancar o Básico fora dos próprios
  documentos.
- ⚠️ **Descompasso corrigido:** `temAcessoGrow` do `routes/grow.js` tem lista
  inline própria — o grátis levaria 403 no Grow inteiro com o painel mostrando as
  abas. Ele entrou na base; a Agenda sai por `requireAgenda` (7 rotas).
- **WhatsApp:** `webhook.js` tem um MAPA de planos sem zap (kit → /kit,
  gratis → /planos). É o **único** ponto que segura o WhatsApp — tudo abaixo dele
  já assume usuário com direito.

### No app Android não há paywall — nem pra conta criada no site (set/2026)

Relato: conta criada **no site** sem pagar (`inativo`) instalou o app da Play
Store e caía na /planos. O `gratis` só era dado no cadastro feito **dentro** do
app (`app/signup` → `/api/plano-gratis`); a conta que já existia nunca era
convertida, e o `PaywallRedirect` mandava pra /planos.

- ⚠️ **A /planos dentro do app é a da WEB, com preço e Stripe** — o que a
  política do Play proíbe no app. Não era só usuário travado.
- **Regra (decisão do usuário):** conta `inativo` que abre o app vira `gratis`
  (mesma rota, que só anda de inativo → gratis) e vai pro `/tour` se não fez
  onboarding. O plano é da CONTA: no site ela também passa a usar o modo grátis.
- **No app, as rotas de compra (/planos, /oferta, /checkout-vitalicio) também
  convertem** — o TWA pode reabrir numa delas. Na web continuam livres.
- ⚠️ `detectarOrigem()` **dentro do efeito**, não o `useEhAndroid()`: o hook nasce
  "web" e o paywall redirecionaria antes de saber que é o app.
- ⚠️ Navegação **completa** pro destino: com o plano recém-trocado o
  `OnboardingRedirect` disputaria a rota e mandaria pro wizard longo.
- Decisão pura em `lib/paywall.ts`, travada em `npm run eval:paywall`.

### Aba bloqueada mostra CARD, não redireciona

`GrowGate` (que apesar do nome só recebe uma `Feature`) renderiza
`AbaBloqueada` no lugar da aba. Antes redirecionava pro /planos, e a pessoa caía
numa tabela de preços sem nada dizendo qual aba tinha pedido. O item da sidebar
continua visível com cadeado e leva à **própria aba**.

### Demo do app (`/tour`) e o card em dois modos

- ⚠️ **A política do Google proíbe vender assinatura fora do Play Billing dentro
  do app, e proíbe LINK ou TEXTO PERSUASIVO** levando a outro meio de pagamento.
  Brasil não está na lista de billing alternativo. Por isso `CardPlanos` tem modo
  `android` **sem preço, sem "Assinar" e sem descrever o plano pago** — descrever
  é o texto persuasivo que a política cita. A venda continua no site.
- ⚠️ **`display-mode: standalone` NÃO distingue TWA de PWA.** Quem responde é o
  `document.referrer` (`android-app://`), que só existe na PRIMEIRA navegação —
  daí `lib/origem-app.ts` PERSISTIR o resultado, com `?fonte=android` do
  `startUrl` como segunda fonte. `OrigemSync` roda no provider.
- ⚠️ **`/tour` entrou nas TRÊS allowlists** (abertura em `app/layout.tsx`,
  `OnboardingRedirect`, `PaywallRedirect`). Sem a primeira, a animação de
  abertura cobre a demo por até 9s.
- **Sem autoplay**, ao contrário do WrappedPlayer: aqui a pessoa está decidindo
  se fica. Swipe com o limiar de 50px do `Carrossel.tsx`.
- ⚠️ **As telas de `public/screenshots` são DESKTOP.** Em 390px o `object-cover`
  recortava uma fatia ilegível; ficaram emolduradas. **Screenshots de celular
  melhorariam muito a demo** — é a maior alavanca visual pendente.

### Onboarding curto

`SEQUENCIAS` em `OnboardingContext` diz quais passos cada modo roda
(`curto: [1, 5]`), reaproveitando os mesmos componentes — renumerar quebraria o
`onboarding_step` de quem está no meio do wizard. O step inicial é clampado à
sequência, e o desvio pro Open Finance no fim só vale no modo completo.

⚠️ **O plano não pode ser gravado pelo client** (o onboarding escreve em `users`
direto pelo Supabase, então a tentação é fazer igual). `POST /api/plano-gratis`
faz no servidor e **só anda de `inativo` para `gratis`**.

---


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
    cartão que levava à /planos. Pagante/vitalício/Kit seguem no cartão antigo
    (comprar dali criaria uma 2ª assinatura). No app compra pela Play, no site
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
  - ⚠️ O Livre diz QUAL número manda (`motivo`: limite ou caixa). Texto novo no
    retrato = subir `TEXTOS` em `widgetResumo.js` (entra no ETag).
- ⚠️ **Android: valor que não cabe vira só "R$"** (relato 27/11): com
  `maxLines=1` o texto quebra no espaço e o número fica escondido. Texto de
  dinheiro em widget novo usa `autoSizeTextType="uniform"` com altura fixa em
  sp. O build 15 (sem isso) é socorrido pelo servidor: `paraCaber` em
  `widgetResumo.js` preenche com U+2060 até 14 caracteres (fonte 19sp). A
  correção nativa entra no build 16.
- **Fase 3:** "Hoje" e "Hábitos" com marcar feito. **Fase 4:** tela bloqueada,
  Central de Controle, atualização por notificação no iPhone, "Mês em resumo",
  "Meta".

## Convenções de código

- **Componentes:** functional + hooks, `'use client'` quando usa state/effects
- **Tailwind v4:** `border: 1px solid <color> !important` (border shorthand, não split)
- **Cores:** Brand `#61D17B` (Sora green). Dark mode via classe `.dark`.
- **Moeda (painel):** `useDinheiro()` / `useSimboloMoeda()` de `lib/moeda-base.tsx` —
  **nunca** `Intl.NumberFormat(... currency: 'BRL')` nem `R$` cravado numa tela
  nova. O grupo pode ter outra moeda base (`grupos.moeda_base`, migration 168);
  o formatador sai idêntico ao Intl antigo em BRL (`eval:dinheiro`). Preço da
  Sora continua em real. Plano: `docs/PLANO-MOEDA-BASE.md`.
  ⚠️ **Cartão fica na moeda DELE** (fatura, limite, pagamentos): valor de um
  cartão com `useDinheiro({ moeda: cartao.moeda })`; soma de cartões com
  `valorDoCartaoNaBase` / `faturaNaBase` (`lib/moeda.ts`). Pagar/antecipar
  cartão fora da base é travado — `cartaoForaDaBase`, espelho do backend.
- **Moeda (WhatsApp/backend):** `const fmt = await formatadorDoGrupo(grupoId)`
  de `services/moeda.js` — **nunca** `R$ ${v.toFixed(2)}` num texto novo (além
  de cravar o real, `toFixed` usa PONTO decimal: "R$ 1234.56"). ⚠️ **Três moedas
  convivem no mesmo texto:** total é do **GRUPO** (`transacoes.valor` já está na
  base), saldo é da **CONTA** (`formatar(v, conta.moeda)` — saldo é nativo) e
  fatura/limite/parcela são do **CARTÃO** (`c.moeda || base`). ⚠️ O símbolo é
  concatenado à mão de propósito: `style: 'currency'` insere U+00A0, e
  caractere invisível em parâmetro de template da Meta só quebra em produção.
  Preço da Sora (FAQ, webhook, `ia.js`) e a aba Negócios continuam em real.
- **Plano guard:** sempre usar `podeUsar(plano, feature)` de `lib/plans.ts`
- **IA local-first:** preferir parsers/banco locais (regex, lookup) antes de chamar a OpenAI (gpt-4o-mini); sempre manter fallback local
- **Skill `ai-prompting` (auto):** ao mexer na IA/interpretador (`ia.js`, `interpretador.js`, `categorizar.js`, system prompt, mapear frase→ação, "não entendi", structured outputs/JSON mode, evals/bateria de perguntas), usar a skill `ai-prompting` **sem o usuário precisar pedir**. (Espelha a regra de usar `ui-ux-pro-max` em todo design novo.)

---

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

## Migrations SQL a rodar (se ainda não rodou)

> **Local dos arquivos:** todas em `sora-backend/sql/` (NÃO no frontend). Rodar à mão no Supabase → SQL Editor; são idempotentes.

```
sql/018_stripe.sql              — colunas Stripe em users
sql/019_onboarding.sql          — colunas onboarding em users
sql/020_welcome_tracking.sql    — coluna welcomed_at em users
sql/021_wallet_padrao.sql       — coluna wallet_padrao_id em users
sql/022_transacoes_pendentes.sql — tabela state machine conversas
sql/023_cartao_metadata.sql     — colunas limite/dia_fechamento/bandeira em wallets
sql/030_categorias_extra.sql    — Encomendas/iFood/Uber/Nike/Shein/Adidas (funções criar_categorias_extra + backfill)
sql/031_habito_lembrete.sql     — colunas habito_lembrete_* em users (lembrete diário hábitos)
sql/032_despensa.sql            — tabela despensa_itens + link despensa_item_id em itens_lista_compras
sql/033_manutencoes.sql         — tabela manutencoes (upkeep recorrente da casa)
sql/034_receitas.sql            — tabelas receitas + receita_ingredientes
sql/035_compromissos.sql        — tabela compromissos (Agenda do Grow)
sql/036_agenda_briefing.sql     — colunas agenda_briefing_* em users (briefing matinal)
sql/037_pendente_descontar.sql  — tipo de pendente 'descontar_destino' (aporte/pagamento → descontar de conta)
sql/037_wrapped_aviso.sql       — coluna wrapped_avisado em users (dedup do aviso mensal do Wrapped)
sql/038_grow_colecoes.sql       — tabelas das Coleções do Grow (viagens, bucket_list, midia, leituras)
sql/039_grow_user_id.sql        — user_id (dono) + backfill nas tabelas do Grow (privacidade em grupo)
sql/040_grow_share_flags.sql    — flags grow_compartilha_* na tabela grupos (toggle por aba)
sql/041_dados_pessoais.sql      — aba "Dados Pessoais" do Grow (quadros/seções/itens) + PIN
sql/042_dados_arquivos_bucket.sql — bucket PRIVADO `dados-arquivos` (URLs assinadas) — usado pela aba Drive E pelo recebimento de arquivo por WhatsApp (obrigatório pro Drive funcionar)
sql/043_bug_reports.sql         — tabela bug_reports (aba Relatar um problema)
sql/044_resumos.sql             — colunas resumo_* em users (resumos proativos semanal/mensal no WhatsApp)
sql/062_tarefa_categoria.sql    — coluna categoria em tarefas (tarefa por linguagem natural já categorizada)
sql/063_notas.sql               — tabela notas (insights/ideias salvos e consultados pelo WhatsApp)
sql/069_open_finance.sql        — tabelas of_conexoes/of_caixinhas + of_tx_id/of_conta_id (Open Finance)
sql/075_categoria_trabalho.sql  — categoria "💼 Trabalho/Negócio" (anúncios: FACEBK/Meta/Google Ads)
sql/076_recategorizar_of.sql    — re-categoriza transações OF JÁ importadas (o sync dedupa por of_tx_id e NUNCA reescreve linha existente — de propósito: senão apagaria a categoria corrigida à mão)
sql/077_cartao_minimo.sql       — coluna pagamento_minimo em wallets (o painel estimava 15% da fatura; o banco manda o valor real)
sql/078_limpa_parcela_futura.sql — remove parcelas FUTURAS importadas como gasto (a Polp manda parcela a vencer como transação datada em 2027; o sync já corta, isto limpa o passado)
sql/083_marcas_personalizadas.sql — tabela marcas_personalizadas (logo de loja custom que casa por nome)
sql/084_categorias_v3.sql        — taxonomia nova: redefine criar_categorias_padrao (aditiva)
sql/085_categorias_v3_dedup.sql  — unique(grupo_id, nome) + dedup das duplicadas
sql/086_fix_probe_shein.sql      — remove categoria bugada __probe__ e move a sub "Shein" pra Encomendas
sql/087_categorias_v4_rebuild.sql — rebuild final + REMAPEIA as transações das categorias antigas pras novas
sql/088_divida_imagem.sql        — coluna de imagem em dividas (organização por foto, igual metas)
sql/089_indices_performance.sql  — índices das queries quentes (transacoes grupo_id+data, wallets, categorias, limites, dividas, metas). OPCIONAL hoje: é seguro de ESCALA — as queries já voltam em ~58ms; não muda a latência atual
sql/090_empresas.sql             — Negócios 2.0: tabela `empresas` + empresa_id em tudo + BACKFILL (quem já usava ganha "Meu negócio") + config_negocio PK vira empresa_id + eventos_financeiros.integracao_id nullable (receita manual). RODADA.
sql/091_lancamentos_negocio.sql  — livro caixa do negócio (entrada|saida, status pago|pendente, vencimento). Conta a pagar = saída pendente. RODADA.
sql/092_funcionarios_negocio.sql — quadro de pessoal + folha + FK do lancamentos_negocio.funcionario_id. RODADA.
sql/105_centros_custo.sql        — Sora Negócios fase 1: centro de custo. RODADA.
sql/106_clientes_produtos_vendas.sql — fase 2: clientes, produtos, vendas + venda_itens (congela preço E custo). RODADA.
sql/107_estoque_compras.sql      — fase 3: fornecedores, compras, estoque_movimentos + estoque_atual/controla_estoque nos produtos. RODADA.
sql/108_dre_gerencial.sql        — fase 4: natureza fixa/variável (lançamentos e custos) + CMV/lucro bruto/despesas por natureza/ponto de equilíbrio em dre_snapshots.
sql/109_comissao_encargos.sql    — fase 5: comissao_pct/encargos no funcionário + comissao_valor/comissao_paga_em na venda.
sql/114_wallet_datas_manuais.sql — flag `datas_manuais` em wallets: fechamento/vencimento corrigidos à mão param de ser sobrescritos pelo sync do Open Finance (a API do MP publica 12/17 e o app mostra 8/14).
sql/115_divida_nos_previstos.sql — flag `nos_previstos` em dividas: excluir a dívida do card "Previstos do mês" sem apagá-la da aba Dívidas (reversível lá).
sql/116_of_parcelas_previstas.sql — tabela `of_parcelas_previstas`: parcelas a vencer que o BANCO conhece e a Sora não (MP manda parcela sem "N/M"). É PROJEÇÃO — reescrita a cada sync, nunca vira transação.
sql/117_recorrencia_lembrete_dia.sql — coluna `ultimo_lembrete_dia` em recorrencias: modo "só avisa" não cria transação, então não havia dedup e o lembrete saía 3× (8h/9h/10h).
sql/118_of_faturas.sql          — tabela `of_faturas`: as faturas PUBLICADAS pelo banco (total, pago, fechamento, vencimento). Fim da reconstrução do valor por soma de transações — é a base da fidelidade ao app do banco.
sql/119_pagamento_recebido_cartao.sql — reclassifica "Pagamento recebido" em cartão OF (Nubank) de Reembolso → Fatura. Sem isso o pagamento ABATE a fatura e ela sai menor que a do banco (medido: 5 linhas, R$ 4.694,21).
sql/120_caixinhas_celcoin.sql   — colunas de remuneração em `of_caixinhas` (indexador, taxa, periodicidade) + `of_conta_id`. Sem ela as Caixinhas do Nubank aparecem sem o "rende X% do CDI" (o upsert é tolerante); a tabela em si já vem da 069.
sql/121_investimentos_tipo_check.sql — CHECK de `investimentos.tipo` aceitando os 13 tipos do painel. **OBRIGATÓRIA**: sem ela, CDB, Renda Fixa, Fundos, Reserva e Negócio NÃO salvam (nem à mão nem pelo Open Finance).
sql/122_aportes_resgate.sql     — coluna `tipo` (aporte|resgate) em `aportes`. Sem ela o RESGATE de investimento é recusado com instrução (aporte segue funcionando).
sql/123_cartao_nos_previstos.sql — `wallets.nos_previstos`: tirar/voltar a fatura do card "Previstos do mês". Sem ela a fatura aparece, só o toggle recusa.
sql/124_debito_automatico_fatura.sql — reclassifica "Débito automático FATURA …" (Itaú) de gasto → pagamento de fatura. Sem ela o histórico segue contando a fatura EM DOBRO (medido: R$ 30.384,92 num cliente).
sql/125_divida_consorcio.sql    — tipo `consorcio` no CHECK + carta de crédito, contemplação, lance e grupo/cota. **OBRIGATÓRIA** pro tipo Consórcio salvar.
sql/126_saldo_aplicado.sql      — `wallets.saldo_aplicado`: quanto do saldo está na aplicação automática do banco. O saldo já soma sem ela; a coluna é pra tela explicar "dos quais R$ X aplicados".
sql/127_pagamento_fatura_frases.sql — pagamento de fatura descrito com a frase de CADA banco ("PAGAMENTO DEBITO AUTOMATICO", "Obrigado pelo pagamento", "Pagamento com saldo", "PAGAMENTO ON LINE"). Sem ela a fatura JÁ PAGA segue de pé no painel e o crédito ainda ABATE (medido: 11 linhas, R$ 35.516,30).
sql/153_indicacoes_afiliados.sql — users.codigo_indicacao + tabelas indicacoes e afiliados_candidaturas. **RODADA em 25/11/2026** (testada em produção: candidatura, fila do admin, recusas do código, regras do banco). Antes disso — as duas abas estavam quebradas desde set/2026 (a candidatura respondia "Could not find the table … in the schema cache", relato da Tatiane). ⚠️ Rodar LIGA o crédito de verdade no Stripe (1 mês por amigo que assina).
sql/156_plano_gratis.sql        — plano `gratis` (modo manual) no users_plano_check. **OBRIGATORIA**: sem ela a ativacao falha calada e o usuario fica inativo pra sempre.
sql/171_limites_anuais.sql     — teto ANUAL por categoria (coluna `periodo` em category_limits) + `meta_anual*` em users. **OBRIGATORIA pro limite anual**: sem ela o teto do ano nao grava (a rota agora LE o erro e diz isso). O limite MENSAL continua intacto sem ela — nenhum select pede a coluna nova.
sql/172_reabrir_dividas_presas.sql — reabre divida com status=quitada e parcelas faltando (relato: editou 3→2 parcelas pagas e o card seguiu "Quitada"). So mexe em divida COM parcelas e fora do Open Finance. Medido: 3 linhas de 212. O fix no codigo cobre o futuro; esta cobre o passado.
sql/179_of_excedente.sql       — conexao de Open Finance ALEM do direito do plano: `of_excedente_desde` (marco do prazo de 48h) + `of_excedente_avisado` (dedup do aviso). **OBRIGATORIA pro JOB 1R agir**: sem ela o select erra e o cron nao avisa nem desliga nada — ou seja, o comportamento fica igual ao de hoje. Medido antes: 10 contas usando 20 conexoes alem do direito.
sql/173_empresa_membros.sql    — Negócios multiusuário: membros/papéis por empresa (ver memória project-negocios-multiusuario).
sql/174_custos_orfaos.sql      — carimba empresa_id nos custos_negocio que nasceram sem ele.
sql/175_of_conexao_diagnostico.sql — of_conexoes.produtos/recursos/recursos_em: guarda O QUE O BANCO LIBEROU na conexão (caso do cartão BTG que não vinha).
sql/176_reserva_incluir_dividas.sql — reserva de emergência considera as parcelas de dívida.
sql/177_tarefa_lembrete.sql    — lembrete diário de tarefas em aberto (opt-in, WhatsApp).
sql/178_bug_avisado.sql        — marca se o relato de bug virou aviso no WhatsApp do suporte.
sql/180_conexao_paga_validade.sql — users.of_conexoes_pagas_ate: conexão avulsa ANUAL vale até o fim do período pago (webhook não zera mais). + restituição do gilbertojun.
sql/181_ajuste_valor.sql       — ajustar o VALOR de uma previsão no Extrato (sem pular nem adiar).
sql/182_divida_conta_pagamento.sql — dividas.conta_pagamento_id: de qual conta sai a parcela.
sql/183_assinatura_conexao_fim.sql — users.of_assinatura_fim + of_fim_avisado_em: fim da assinatura da conexão e aviso prévio.
sql/184_absorvido_auto.sql     — transacoes.absorvido_auto_em. **LIGA** a absorção automática do previsto manual pelo banco (sem ela, nada é absorvido — de propósito). CONFIRMAR SE RODOU.
sql/185_davidson_conexao_anual.sql — restitui 1 conexão anual paga (davidson, até 2027-09-19). Pontual.
sql/186_diagnostico_financeiro.sql — tabela diagnostico_financeiro: retratos do diagnóstico diário (JOB 1S + aba "Saúde financeira" do /admin). Sem ela a varredura roda mas não guarda. CONFIRMAR SE RODOU.
sql/187_play_assinaturas.sql   — assinaturas da GOOGLE PLAY (tabela play_assinaturas + users.plano_fonte). **OBRIGATÓRIA antes de vender no app**: sem ela a compra não é registrada nem confirmada, e o Google reembolsa em 3 dias. Ver docs/PLAY-BILLING.md.
sql/188_of_conexao_empresarial.sql — of_conexoes.empresarial: a conexão foi feita com CNPJ (só o FATO, nunca o número). Conta/cartão NOVO de conexão de empresa nasce "Mercado Pago PJ" em vez de "Mercado Pago (OF)". Sem ela tudo segue como antes (conexão vira pessoal). Base do Open Finance no Sora Negócios.
sql/189_conta_empresa_banco.sql — contas_negocio.wallet_id/importar_desde + lancamentos_negocio.origem + índice único em transacao_id: a conta do banco alimenta o caixa da EMPRESA. Sem ela nada muda (ninguém consegue vincular; a tela avisa que falta a migration).
sql/190_divida_pagamento_transacao.sql — divida_pagamentos.transacao_id: o pagamento da parcela LIGADO ao débito do extrato que o pagou. Sem ela a baixa funciona igual (grava sem o vínculo); só perde a trava de "débito já usado".
sql/191_bug_reports_duvida.sql — tipo "duvida" no CHECK de bug_reports (o suporte foi pra Ajuda). Sem ela a dúvida vira "problema" com o texto marcado "❓ Dúvida:".
sql/192_negocios_series_regras_pessoal.sql — Sora Negócios: serie_id/serie_ate (contas que se repetem), tabela regras_negocio (aprende) e contas_negocio.fora_do_pessoal (passo B). Sem ela, repetir avisa que falta, aprender não grava e nada sai do pessoal.
sql/193_reservas_no_pessoal.sql — contas_negocio.reservas_no_pessoal: mostrar as reservas (caixinhas) da conta da empresa TAMBÉM na aba Investimentos pessoal (só visual). Sem ela as reservas ficam só no Negócios e a opção responde "ainda está sendo liberado".
sql/194_ultimo_acesso.sql       — users.ultimo_acesso_em + função admin_ultimo_uso (só service_role): o "último uso" do admin era o último LOGIN (cliente logado no app aparecia "há 68 dias"). Sem ela a tela mostra o login, como antes.
sql/195_pagamento_fatura_dia_sp.sql — corrige pagamentos_fatura.data gravada no dia UTC (pagamento entre 21h e meia-noite caía no dia seguinte). 60 linhas em 27 cartões. Só mexe em data.
sql/196_categorias_negocio.sql — categorias PRÓPRIAS do Sora Negócios (ícone, natureza fixa/variável, oculta). ⚠️ A tabela JÁ EXISTIA desde a 105 (sem uso, sem natureza/oculta/criado_por/updated_at) — a 196 completa as colunas com ALTER; rodar de novo é seguro. Sem ela: as digitadas aparecem pra reaproveitar, renomear/juntar/mover funcionam, mas ícone e "tirar da lista" não (a tela avisa sem jargão).
sql/197_ia_conectada.sql — Sora no ChatGPT e no Claude: ia_conexoes (tokens só em sha256), ia_oauth_codigos (uso único, 5 min), ia_acessos (o que o ChatGPT consultou). **OBRIGATÓRIA pra conectar**: sem ela a aba diz "em teste" e o /oauth/token falha.
sql/198_divida_categoria.sql — dividas.categoria: em que categoria a parcela paga entra. Sem ela a dívida salva sem a categoria e o pagamento segue em "Dívidas" (nada quebra).
sql/199_apple_assinaturas.sql — assinaturas da APPLE (app de iPhone, StoreKit). **OBRIGATÓRIA antes de vender no iPhone**: sem ela a compra não é registrada (o servidor recusa liberar o plano sem gravar). Ver docs/APPLE-COMPRAS.md.
sql/200_fechamento_dia_proxima.sql — wallets.fechamento_dia_proxima (cartão manual: compra no dia do fechamento vai pra próxima fatura). **OBRIGATÓRIA ANTES do deploy do backend**: 17 consultas de cartão pedem a coluna; sem ela elas falham.
sql/202_of_importar_desde.sql — of_conexoes.importar_desde ("trazer movimentações a partir de [data]", por banco). Sem ela nada quebra: o sync grava tudo como antes e a janela responde "ainda sendo liberada".
sql/203_notas_painel.sql — notas.fixada + notas.updated_at (aba Notas do Drive). Sem ela as notas funcionam; só FIXAR responde "ainda está sendo liberado" e a ordem é pela criação.
sql/204_compromisso_varios_dias.sql — compromissos.data_fim + CHECK (fim > início): evento de mais de um dia na Agenda. Sem ela tudo funciona como antes; marcar "até" responde "ainda está sendo liberado" (no zap, marca só o 1º dia e avisa).
sql/205_aniversarios.sql — tabela aniversarios (aba Aniversários da Agenda + JOB 1U). Sem ela a aba diz que está sendo liberada e o cron não faz nada.
sql/206_divisao_compra.sql — compra do cartão dividida com outra pessoa: transacoes.dividida_com + parte_outro (CHECK com `is not null` explícito) e tabela divisoes_acertos. Sem ela: dividir responde "ainda está sendo liberado"; nada quebra.
sql/207_medicao_fatura_aberta.sql — MEDIÇÃO da fatura em aberto (tela × marcação do banco, JOB 1V). Só mede; sem ela o job não grava nada e /diag-medicao responde "sem_tabela".
sql/209_afiliados.sql — afiliados, afiliado_indicados e afiliado_comissoes. **OBRIGATÓRIA pra aprovar afiliado**; sem ela a aba avisa e os checkouts seguem iguais.
sql/210_tarefa_hora.sql — tarefas.hora (horário opcional da tarefa). Sem ela tudo funciona; salvar COM horário responde "ainda está sendo liberado".
sql/208_transacao_data_travada.sql — transacoes.data_travada (a reconciliação de parcelas não reescreve a linha) + trava as 4 parcelas corrigidas do PicPay do relato de 27/11. Sem ela a reconciliação segue como antes — e o "Atualizar" (180 dias) desfaria a correção.
```

> **Pendentes de rodar (confirmar no Supabase):** 042 (bucket dados-arquivos — **obrigatório pro Drive**), 043 (bug_reports), 044 (resumos), **062 (categoria em tarefas), 063 (tabela notas)**, 088 (imagem em dívidas), **114, 115, 116, 117, 118 e 119**. Sem elas as features respectivas não funcionam. (062 é tolerante: a tarefa cria sem categoria até rodar; 063 é obrigatória pras notas.)
> **Já rodadas:** 074 (mrr_excluir/assinatura_cancelada), 083 (marcas), 084→087 (categorias v3), **090+091+092 (Negócios 2.0)**. **089 (índices) NÃO foi rodada — é opcional** (ganho só em escala).
> **Drive Inteligente:** NÃO tem migration própria — reusa 041 (tabelas) + 042 (bucket). Se o Drive não guardar arquivo, quase sempre é o **bucket 042 que não rodou**.

> **Atenção (lição aprendida):** colunas novas NÃO podem entrar no `select()` de queries do caminho crítico (ex.: `getUser` em `routes/grow.js`) ANTES da migration rodar — o Supabase erra e a feature inteira quebra ("Usuário não encontrado"). Buscar colunas novas em query separada/tolerante (try/catch ou maybeSingle) e retornar default se faltar. **Sempre mandar o link da migration nova pro usuário** (ele roda à mão no Supabase).

## Saldo da conta soma a APLICAÇÃO AUTOMÁTICA (ago/2026)

Relato: painel **R$ 1,00** × app do Itaú **R$ 2.541,12**. O diagnóstico
`?foco=saldo` confirmou a causa em vez de deixar no palpite:

```
available_amount ............... R$     1,00   ← era só isto que entrava
automatically_invested_amount .. R$ 2.541,17   ← ignorado
blocked_amount ................. R$     0,00
```

- A doc da Celcoin diz que `available_amount` **"não inclui cheque especial,
  investimentos automáticos nem reservas de saldo"**. Itaú (e afins) jogam quase
  todo o saldo numa aplicação que volta sozinha quando o cliente gasta — é
  dinheiro **disponível**, e é o que o app do banco soma.
- ⚠️ **NÃO duplica com a aba Investimentos:** conferido na conta real, as 11
  posições importadas (CDBs, fundos, Tesouro) **não** incluem a aplicação
  automática. Ela é produto **DA CONTA** e vem em `balance`, não pela API de
  investimentos.
- **`blocked_amount` continua FORA** — bloqueado não é gastável.
- Migration **126** (`wallets.saldo_aplicado`) guarda a parcela aplicada pra a
  tela explicar "dos quais R$ X aplicados", em vez de o saldo mudar sozinho.
- ⚠️ **O eval tinha a suposição errada cravada** (`saldo = available_amount; NÃO
  somar automatically_invested`). Era a premissa que os dados derrubaram —
  `eval:celcoin` §6C agora trava o comportamento certo, com os números reais.

## Diagnóstico de saldo — `?foco=saldo`

`/api/admin/of-debug?email=<cliente>&foco=saldo` mostra, por conta,
`available_amount`, `automatically_invested_amount`, `blocked_amount`,
`has_reserved_balance` e as somas prontas. Use quando o saldo divergir do app do
banco. O modo **completo** faz ~40 chamadas e estoura o timeout no par
Vercel + Render free — daí os focos `cartoes` e `saldo`.

## Tipo CONSÓRCIO em Dívidas (ago/2026)

Pedido: *"onde posso colocar e controlar as cartas de consórcio?"*. Antes só
dava pra usar "Financiamento", que cobre PAGAR mas ignora o que é próprio do
consórcio: a **carta de crédito** (dinheiro a RECEBER — é ativo, não só dívida)
e a **contemplação** (divide a cota em antes e depois). Migration **125** com
`consorcio_credito`, `consorcio_contemplado(_em)`, `consorcio_lance`,
`consorcio_grupo`, `consorcio_cota`.

- ⚠️ **Mesma família do `investimentos_tipo_check`**: o `dividas_tipo_check`
  recusava `'consorcio'`. A 125 recria o CHECK com **todos** os tipos já em uso
  na base — recriar sem algum quebraria dívida existente.
- A **taxa de administração** reusa `taxa_juros` (só muda o rótulo na tela):
  duas colunas pro mesmo número dariam divergência.
- Os campos só vão no payload quando o tipo É consórcio, então trocar de tipo
  não deixa carta órfã.
