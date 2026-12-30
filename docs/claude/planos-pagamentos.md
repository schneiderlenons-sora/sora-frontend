# Planos, Stripe, Mercado Pago, vitalício, afiliados, analytics, modo grátis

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

⚠️ **O evento fala de UMA assinatura, não da pessoa** (15/12/2026,
`eval:stripe-webhook`). Quem troca de plano assinando de novo fica com duas; o
fim da antiga gravava `inativo` por cima da que estava paga (caso real:
Premium anual pago até 2027 e conta inativa). Agora o webhook relê TODAS as
assinaturas (`outraAssinaturaSustenta`): vale a maior em dia, depois a que
renova, depois a mais nova; sem nenhuma, olha a Play/Apple; só então `inativo`.
Falha de leitura responde 500 e o Stripe repete. ⚠️ **Devolver o dinheiro não
encerra a assinatura no Stripe** (segue `active`): a devolvida nunca entra no
lugar de outra. Ao devolver, **cancelar a assinatura também**.

**Colunas novas no Supabase (`users`):**
- `stripe_customer_id`, `stripe_subscription_id`, `plano_intervalo`, `plano_valido_ate`
- Migrations: `sql/018_stripe.sql`, `sql/021_wallet_padrao.sql`, `sql/022_transacoes_pendentes.sql`, `sql/023_cartao_metadata.sql`

---

### Quem para de pagar perde o quê (17/12/2026)

Auditado: 34 contas com plano pago sem vitalício = 31 em dia no Stripe, 2 na Play e 1 liberada à mão; as
que cancelaram ou tiveram o cartão recusado estavam `inativo`. Cada porta:

| Porta | Quem fecha |
|---|---|
| Plano no banco | Webhook (Stripe/Play/Apple), no dia. Cartão recusado na renovação (`past_due`) → `inativo` na hora; o Stripe segue tentando (9× em 14 dias) e, se passar, volta sozinho. Aviso no zap + botão de pagar: ver "Renovação recusada" |
| Painel | `PaywallRedirect` manda pra /planos |
| WhatsApp | trava 3.5 do `webhook.js`. Desde 17/12 também não responde pendente antigo, venda nem duplicada (rodavam antes da trava) |
| Banco (Open Finance) | JOB do excedente: avisa e desliga em 72 h. ⚠️ Nesse prazo o banco segue importando: lançamento novo de conta `inativo` é isso, não é a pessoa usando |
| Avisos automáticos | `avisosLigados` (backend). ⚠️ Antes ninguém fechava: 9 contas sem plano recebiam o resumo da manhã todo dia |
| Plano com data vencida | JOB 2V (`services/vencimentoPlano.js`), 2 dias de folga. Pega webhook que falhou e acesso dado por N dias no /admin. Mais de 8 de uma vez = não corta e grita no log |

`semAcesso(user)` (`config/planos.js`) é a régua. ⚠️ Vitalício nunca entra.
Eval: `eval:acesso-sem-plano` (backend).

### "O Facebook registrou venda e o Stripe não"

O vitalício é cobrado no **Mercado Pago** e manda o MESMO evento `Purchase` que a
assinatura: o Gerenciador de Anúncios não separa os dois. Conferir pelo VALOR e
por `users.vitalicio_em` / `vitalicio_valor` (caso de 17/12: R$ 77,60 = vitalício
com 20% de desconto). A Utmify também escuta o Stripe e recebe as conexões extras
(R$ 6 / R$ 60), que aqui não viram Purchase.
⚠️ O checkout do cadastro (`embedded-session`) não mandava `fbp`/`fbc`/IP no
Purchase até 17/12; agora os dois usam `lib/dados-anuncio.ts` (`eval:dados-anuncio`).

---

## Vitalício (pagamento único) + Mercado Pago + landings /oferta e /kit

**Vitalício = paga UMA vez, acesso pra sempre** (sem mensalidade). Paralelo à assinatura Stripe. Dois tiers + upgrade:

| Tier | Preço | Plano ativado | Inclui |
|---|---|---|---|
| **Kit** | R$47 | `plano='kit'` | Vitalício **SEM WhatsApp** — só painel (as "8 ferramentas" do Kit) |
| **Completa** | R$97 | `plano='premium'` | Vitalício **COM WhatsApp** — tudo (Sora no zap + Negócios + Grow completo) |
| **Upgrade** | +R$50 | `plano='premium'` | Só pra quem já tem o Kit; senão cobra a Completa cheia |
| **Platinum** | R$147 | `plano='platinum'` | ⚠️ dez/2026, oferta MANUAL do dono (caso Fernanda): não aparece em tela nenhuma, só pelo link `/checkout-vitalicio?tier=platinum&rec=1` (`rec=1` = quem já tem conta vai pro login e volta). Kit paga cheio. Eval: `eval:vitalicio-tier` |

- **Kit no WhatsApp:** `plano='kit'` NÃO atende pelo zap — o `processarMensagem` responde com CTA de upgrade (`webhook.js`). Kit organiza só pelo painel.
- ⚠️ **Quem vê qual oferta no painel: `lib/ofertas-plano.ts`** (`eval:ofertas-plano`),
  usado pela `/planos` E por Configurações → Plano e Cobrança. Regra do usuário
  (set/2026): **Kit vê SÓ o upgrade** (+R$ 50, sem assinaturas); **assinante
  (mensal/anual) não vê a Completa vitalícia**; sem plano pago (inativo/grátis)
  vê **só as assinaturas** (⚠️ dez/2026, pedido do dono, caso Fernanda: antes
  via também o card "Premium pra sempre" e perguntava pelo vitalício — o
  vitalício agora só sai pelo funil /oferta e pela recuperação); vitalício
  completo vê as assinaturas (pode migrar); **no app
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

## Espaço extra do Drive (13/12/2026) — migration 225

| Pacote | Mensal | Anual |
|---|---|---|
| +5 GB | R$ 5,90 | R$ 59 |
| +20 GB | R$ 9,90 | R$ 99 |
| +50 GB | R$ 19,90 | R$ 199 |

Add-on em assinatura SEPARADA, como a conexão extra. Qualquer plano que abre o
Drive compra, inclusive vitalício. Preços cravados em `lib/espaco-drive.ts`
(`PACOTES_DRIVE`; um produto do Stripe por pacote). Eval: `eval:espaco-drive`
(nos dois repositórios: aqui a cobrança, no backend o limite).

- ⚠️ **Todo lugar que lê assinatura do Stripe pergunta `ehAssinaturaDoDrive`
  ANTES da regra de plano** (webhook nos 3 eventos, sync, vitalício). Sem isso, a
  assinatura de R$ 5,90 deixaria o cliente `inativo`. O eval confere a ordem.
- `sincronizarEspacoDrive` olha TODAS as assinaturas do Drive da pessoa no Stripe
  e grava o resultado: não depende da ordem dos eventos.
- Troca de pacote: `always_invoice` + **`error_if_incomplete`** (cartão recusado =
  nada muda; a conexão extra não tem isso e já zerou cliente). A tela mostra antes
  quanto cai no cartão (`simular: true`, prévia do Stripe).
- Atrasada ou encerrada no meio: o que já foi pago vale até o fim do período.
- Plano cancelado pelo Stripe → o espaço extra é marcado pra acabar no fim do
  período (`encerrarDriveSemPlano`): sem plano o Drive não abre. ⚠️ Plano que
  acaba pela Play ou pela Apple NÃO passa por aí.
- ⚠️ Só no site: some no app de iPhone (o servidor também recusa, 403) e no
  Android (Play). Novidade (`changelog.ts`) não cita o pacote pelo mesmo motivo.
- Sem a 225: não oferece e a rota responde 503. Admin: card "Espaço do Drive"
  aparece quando houver cliente.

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

**Eventos rastreados:** PageView, CompleteRegistration (signup), InitiateCheckout (clicar assinar), Purchase (webhook Stripe e Mercado Pago).

**Subscribe (18/12/2026):** o webhook do Stripe manda, além do Purchase, um
`Subscribe` (event_id `stripe_sub_<session>`, mesmo valor) em toda assinatura
nova. ⚠️ A campanha de recorrência otimiza por **Subscribe**, não por Purchase:
por Purchase a Meta achava comprador de vitalício (7 de 16 compras, nov–dez).
O vitalício (Mercado Pago) só manda Purchase. Link de anúncio de recorrência
usa `?ciclo=anual` (o bloco de preços das landings abre no anual).

---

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

## Renovação recusada: aviso e "pagar com outro cartão" (18/12/2026) — migration 231

- O Stripe tenta a renovação **9× em 14 dias** e cancela (`payment_failed`). O
  plano vira `inativo` já na 1ª recusa (regra mantida). Antes, ninguém avisava:
  6 das assinaturas perdidas no 1º mês foram cartão recusado.
- Webhook: `invoice.payment_failed` com `billing_reason = subscription_cycle` →
  `handleRenovacaoRecusada`, que marca `users.cobranca_pendente_em` na 1ª e na
  5ª tentativa (só o plano; conexão avulsa e Drive ficam de fora; vitalício
  nunca). Plano em dia de novo → `limparCobrancaRecusada` zera a marca e a contagem.
- ⚠️ A renovação recusada NÃO pode cair na recuperação de lead ("faça login e
  assine" + SORA15): abriria uma 2ª assinatura com a antiga ainda cobrando.
  `handlePagamentoFalhou` sai cedo se o cliente tem assinatura `past_due`/`unpaid`
  (o `payment_intent.payment_failed` da renovação também chega lá).
- Backend JOB 1Q (`processarCobrancasRecusadas`, a cada 15 min, 30 min de
  folga): manda `lembretes_gerais` (no máx. 2 por recusa, `cobranca_avisos`),
  marcando antes de enviar. Desliga com `AVISO_COBRANCA=0`.
- /planos: `/api/stripe/cobranca-pendente` devolve a fatura aberta do Stripe e
  a tela mostra "Pagar com outro cartão" (página da fatura do próprio Stripe;
  pagou → webhook devolve o plano). Fora do app Android.

## Cupom SORA20 (30/12/2026)

- Criado no Stripe (LIVE) a pedido do dono: 20%, `once` (só a 1ª cobrança), só
  1ª compra, preso aos 3 produtos dos planos (Básico, Premium, Platinum), sem
  validade. Cupom `4WdhHrb7`, promotion code `SORA20`.
- No Mercado Pago (vitalício/Kit) ele já valia: está em `lib/cupons.ts`.
- Cupons ativos nos dois lados: SORA10, SORA15, SORA20, SORA25. Só no Stripe:
  SORA97, SORA99, 100sora, TATIANE. Só no vitalício: SORA35, SORA100, CONVIDADO50.

## Natal 2026: cupom NATALSORA e landing enfeitada (15/12/2026) — RETIRADO em 29/12

- **29/12/2026:** a pedido do dono, todo o código do Natal saiu (`lib/natal.ts`,
  `components/landing/Natal.tsx`, `GorroSaudacao`, `public/natal/`, as chaves
  `cupom.natal*` e o NATALSORA de `lib/cupons.ts`). O `CupomFlutuante` ficou fixo
  no **SORA10**. Pro próximo Natal, recuperar do git (commit desta data).

- **Cupom `NATALSORA`, 20%**, criado no Stripe (LIVE) com as regras do SORA10:
  `once` (só a 1ª cobrança) e só 1ª compra. Expira em 25/12/2026 às 23h59 (São
  Paulo) e vale só nos produtos dos planos da Sora. Premium: R$ 29,90 → R$ 23,92.
- No vitalício/Kit (Mercado Pago) ele está em `lib/cupons.ts`, com `VALIDADE`:
  passou da data, vale 0% no servidor também.
- `lib/natal.ts` tem a data única (`FIM_NATAL`). O `CupomFlutuante` (todas as
  landings) mostra NATALSORA até lá e **volta sozinho ao SORA10**.
- Enfeites em `components/landing/Natal.tsx` (`GorroNatal`, `EnfeiteNatal`),
  usados no `Hero` (/, /sora, /oferta, /es; a /financas só tem o gorro): somem na mesma data. ⚠️ O gorro
  fica no celular de TRÁS: no da frente ele corta no menu e cobre o texto.
- **Início do painel no celular/apps:** gorrinho na última letra de "Bom dia,
  Nome" (`components/dashboard/GorroSaudacao.tsx`, imagem de 4 KB em
  `public/natal/`). Some na mesma data. ⚠️ Fica fora do `<h1>` (o `truncate`
  cortaria) e sobe mais em letra alta (l, d, i, maiúscula, acento).
  No computador/iPad vai na PRIMEIRA letra, virado pra esquerda: aquela frase
  quebra em duas linhas, e no fim dela (ou no nome) ele cobria o texto.
- ⚠️ O Premium é mensal: o anúncio diz "no 1º mês", nunca "vitalício".
- Artes: `C:\Users\jenif\sora-video\src\Natal.tsx` (`sh natal.sh`).

## Consultor financeiro com IA + créditos (21/12/2026) — migrations 236, 237 e 238

Ideia do dono: renda mensal do vitalício sem mexer no que foi vendido (a lista de
19 itens de `PricingVitalicio.tsx` é fechada e não fala em funções futuras).

- **Tela:** `/consultor` (`app/(app)/consultor/ConsultorClient.tsx`), link no topo do
  menu, abaixo do WhatsApp (sem gate de plano: quem decide é o saldo). **Backend:** `routes/consultor.js` → `services/consultorAtender.js`
  (o mesmo atendimento serve painel e WhatsApp).
- **Lê** com as 11 ferramentas de `services/ferramentasIa.js` (as mesmas da Sora no
  ChatGPT, que pedem as rotas do painel).
- **Mudanças (237, `services/consultorAcoes.js`, eval `eval:consultor-acoes`):** a IA
  só PROPÕE (`propor_*`: lançar, editar, apagar lançamento, criar meta) — grava uma
  linha `pendente` em `consultor_acoes` (vence em 30 min). Quem executa é a pessoa:
  cartão Confirmar/Cancelar na tela, ou "sim"/"não" no WhatsApp; depois, Desfazer
  por 24 h. A execução passa pelas rotas do painel via `chamadaInterna.pedirInterno`
  (lista FECHADA de escritas). Travas: conta do banco (só categoria/descrição, nunca
  apagar), parcela, conta fixa (não apaga), transferência (só descrição), outra
  moeda (valor pelo painel), edição que mudou desde a proposta. Sem a 237 rodada, só lê.
  ⚠️ Erro técnico fica no log; a pessoa só vê motivo que entende.
- **WhatsApp** (`handlers/consultorWhatsapp.js`): a ação `conversa` vai pro
  Consultor só pra quem está liberado, com crédito e numa pergunta de verdade
  ("oi"/"obrigado" não gastam); senão, a resposta de sempre. Lançamentos e comandos
  seguem grátis pelo caminho local. "sim"/"não" respondem às propostas abertas;
  "desfazer" só pega mudança do Consultor dos últimos 15 min (senão é o apagar de
  sempre). Rodapé: "N créditos · restam X (≈ Y mensagens)".
- Resposta em que TODAS as leituras falharam por erro nosso não cobra (`semCobrar`).
- ⚠️ A IA vê no histórico o que aconteceu com cada proposta (`comEstadoDasPropostas`).
  Mesmo assim ela repropunha mudança desfeita, e marcava "pedido de novo" sozinha:
  a trava é no CÓDIGO (`repeticao` + `pedeDeNovo`, pelo resumo e pelo verbo da
  mensagem atual). Medido rodando o agente local contra a conta de testes.
- **Pacotes (238):** 30 / 60 / 100 créditos por R$ 6 / 10,90 / 16,90 por mês
  (`lib/consultor-creditos.ts`, preços cravados; eval `eval:consultor-creditos`).
  Assinatura SEPARADA, só no site (rota recusa iPhone; tela some nos apps). Cada
  fatura PAGA soma os créditos (`invoice.payment_succeeded` → `creditarFaturaPaga`
  → `consultor_creditar`, uma vez por id de fatura); cortesia, acerto proporcional
  e fatura de plano não dão crédito. Trocar de pacote cobra o novo INTEIRO hoje
  (`billing_cycle_anchor: now`, sem proporcional) e os créditos entram na hora.
  Cancelar só para de renovar. ⚠️ Webhook, sync, vitalício (`addon`), MRR
  (`tipo: 'creditos'`) e cobrança pendente perguntam "é de créditos?" antes da
  regra de plano. Só vende pra quem o backend diz que está liberado.
- **Quem vê:** TODOS desde 21/12/2026 (OK do dono). `CONSULTOR_ABERTO=0` no Render
  volta ao teste fechado (`EMAILS_TESTE`); `CONSULTOR_ATIVO=0` desliga.
  ⚠️ No app de iPhone aparece também (o app abre o site), sem a venda. Antes de
  mandar a 1.3.0 à Apple: citar o Consultor na descrição e nas notas, e a conta da
  revisão (vitalícia, 0 créditos) precisa de créditos pra a Apple conseguir usar.
- **Modelo:** `CONSULTOR_MODELO` (padrão `gpt-6.2-sol`, pela API **Responses**: na Chat
  Completions esse modelo recusa ferramenta junto com raciocínio). Claude
  (`claude-sonnet-5-5`) já tem o caminho pronto, mas a conta da Anthropic estava SEM
  SALDO em 21/12 (a nutrição usa OpenAI; só confere se a chave existe).
- **Créditos** (`services/consultorCreditos.js`, eval `eval:consultor-creditos`):
  Básico 30, Premium 80, Platinum 150 por mês (renovam dia 1º em SP, não acumulam);
  vitalício, Kit, grátis e sem plano = 0. 1 crédito cobre até R$ 0,10 de custo real;
  a mensagem gasta o custo arredondado pra cima (1 a 5). Comprados somam por cima.
  ⚠️ Preço por token tirado de sites de preço, não da página oficial: conferir antes
  de vender. A tela mostra sempre "≈ N mensagens" pela média da pessoa.
- **Medido** (`node evals/consultor.bateria.js gpt-6.2-sol`, conta de testes, 14
  perguntas): 14/14, ~US$ 0,009 (R$ 0,05) e ~4 s por pergunta, sempre 1 crédito.
- ⚠️ A tela esconde o "+" da barra do celular (`data-rodape-aberto`) e o campo usa
  `bottom` negativo: o sticky conta a partir do padding do `<main>` do painel.

## "Vale a pena?" — o Oráculo no painel (21/12/2026)

Aba `/vale-a-pena` (grupo Planejar, ao lado de Metas): passo a passo (o que, quanto, como paga, parcelas/juros/cartão, por que quer, renda se a Sora não sabe) → veredito com os dados da conta. **Sem IA e sem crédito.** Plano: `vale_a_pena` = básico, kit, premium, platinum (o grátis fica de fora, decisão do dono).

- **Conta no backend:** `routes/valeAPena.js` (GET `/contexto`, POST `/analisar`) usa o `lerFoto` do Oráculo + `services/valeAPena.js` (puro, `eval:vale-a-pena`, 101 casos). ⚠️ O veredito é o do Oráculo (`saudeCompra.avaliarCompra`), nunca uma segunda regra.
- **Extras da aba:** juros Price (3% ao mês quando "não sei"), comprometimento da renda, "meses de sobra", atraso das metas, plano de guardar (desconta o que já está acima da reserva), "pague à vista hoje" (`vistaHoje`), "até quanto cabe" e "decida você" (à vista × parcelado). Criar a meta usa `POST /api/metas` com `valor_atual` = o que já tem.
- ⚠️ **À vista na aba = `doCaixa`** (Pix/débito): julgado pelo dinheiro guardado, não como parcela do mês. O WhatsApp NÃO manda `doCaixa` e segue a regra antiga.
- ⚠️ **Corrigido junto (21/12):** `lerFoto` passava `recorrencias.valor` (REAIS) pra `calcularRenda` (centavos): R$ 5.000 viravam R$ 50. Medido: dos 81 grupos com receita fixa, sem histórico, 74 ficavam sem veredito; agora 24.
- Frontend: `lib/vale-a-pena.ts` (prévia da parcela = porte fiel, eval `npm run eval:vale-a-pena`, 39 casos, que também confere os planos do backend). Atalho "Pensando numa compra?" no estado vazio do Consultor.
- **Oráculo no WhatsApp liberado pro Básico (21/12, decisão do dono):** `PLANOS_ORACULO` (backend) e `FEATURES.oraculo` (`lib/plans.ts`) = todo plano pago, menos o grátis; a lista do Básico no paywall ganhou o Oráculo.
- **Onde cortar (21/12):** `valeAPena.gastosCortaveis` (média de 3 meses das categorias que dá pra reduzir: Delivery, Lazer, Compras, Encomendas, Autocuidado, Assinaturas + Restaurante/Lanches/Café/Uber/99/Táxi; subcategoria liga à mãe pela tabela `categorias` do grupo, nome sem emoji) + `ondeCortar` (até 30% de até 4 categorias; só no parcelado, só quando falha a regra da sobra e o cartão passa). ⚠️ Só sugere quando a saída vem do HISTÓRICO e o corte cabe em historico − fixas: se as contas fixas mandam, cortar delivery não muda a conta. Medido: aparece quando a compra quase cabe; com falta grande (R$ 1.600+/mês) não aparece, e o caminho é guardar.
- **Decidir amanhã (21/12):** `POST /api/vale-a-pena/lembrar` grava um compromisso amanhã 10h ("🔮 Decidir: …", lembrete na hora, categoria finanças) e o JOB 1J manda no WhatsApp. ⚠️ Exige o WhatsApp DA PESSOA (409 sem ele): o job cairia no telefone do dono do grupo. Clicar duas vezes devolve o mesmo.
- **WhatsApp = mesma análise da aba (21/12):** `capturaOraculo` usa `valeAPena.analisarForma` (juros 'nao': a frase traz o que a pessoa paga; `vistaNoCartao` quando a frase diz cartão/crédito). A mensagem ganhou tempo/metas, onde cortar, "você já tem o dinheiro", guardar e o link da aba.
- ⚠️ **À vista (`doCaixa`) refinado (21/12):** compra que cabe em 30% da sobra segue a regra de parcela; acima disso, o dinheiro disponível é caixa + sobra do mês. Medido nos 85 grupos pagos com veredito: R$ 500 à vista sai de "não" pra "cuidado" em 31 (mês já negativo, mas com dinheiro na conta); R$ 3.000/10.000 viram "pode" em 16 e "não" em 2.
- ⚠️ **`lerFoto` lê lançamentos em PÁGINAS (21/12):** o servidor corta cada consulta em 1.000 linhas; 4 grupos passavam disso em 3 meses (até 1.493) e o gasto mediano saía de parte dos lançamentos.
- Ideias que sobraram: nenhuma das fases oferecidas ficou pendente.
