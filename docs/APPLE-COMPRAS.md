# Assinatura pela Apple (app de iPhone) — o que configurar e como testar

Dentro do app de iPhone a assinatura só pode ser vendida pela cobrança da Apple
(diretriz 3.1.1). O site segue no Stripe e o Android na Google Play. Decisões do
dono (24/11/2026): **implementação própria** (sem RevenueCat), **preço do iPhone
cobrindo a comissão** de 15% e assinaturas criadas **pela API** do App Store
Connect.

O código está pronto e **desligado**: o site só vende pela Apple quando o
User-Agent traz `SoraCompras/<n>` com n ≥ 2 (`uaIosVende` em `lib/app-ios.ts`).

✅ **DESTRAVADO em 16/12/2026.** O dono tirou o CNPJ de pessoa física, o
Formulário fiscal do Brasil está **Ativo** e, no site do App Store Connect, as 6
assinaturas estão em "Preparar para envio", prontas para "Adicionar para revisão".
⚠️ **Mas a API segue em `MISSING_METADATA` e o TestFlight da 1.3.0 (10) recebe a
lista VAZIA** (16/12, ~50 min depois do formulário). O "Preparar para envio" do site
aparece mesmo com algo faltando: vale a API (o pronto é `READY_TO_SUBMIT`).
Conferidos e em ordem: acordo, banco, impostos, permissão de compra no App ID,
perfil, preço, Brasil, nomes (assinatura e grupo) e captura (reenviada na Premium
mensal, sem efeito). Faltam: esperar 24 h, a região da conta Apple do aparelho
(só vende no Brasil) e, se persistir, o suporte da Apple. O plugin
voltou ao projeto com `SoraCompras/2`, versão **1.3.0** (leva também os widgets das
fases 3 e 4). Falta: build no Codemagic → TestFlight → ver os preços e comprar em
sandbox → só então enviar, com as 6 assinaturas, capturas novas (2.3.3), notas e
textos da aba Widgets atualizados.

**17/12/2026 (~24 h depois): nada mudou** — as 6 em `MISSING_METADATA` e o app sem
preço. Conferido também no modelo novo da API (localizações dentro de
`/v1/subscriptions/{id}/versions` e `/v1/subscriptionGroups/{id}/versions`): tudo
preenchido. Regravar os MESMOS valores (nome do grupo; nome, disponibilidade e preço
da Premium mensal) não mudou o estado. A TN3186 (lista oficial pra lista vazia no
sandbox) só deixa acordo, banco e impostos por rever, que exigem login no site. A
edição leva até 1 h pra chegar ao sandbox. Próximo passo: chamado no suporte da
Apple (texto entregue ao dono). Não enviar a versão com a lista vazia: o revisor
veria "Indisponível no momento" no lugar do preço.

Conferido no site em 17/12 (logado): acordo, banco e impostos **ativos**; categoria de
impostos vazia na API é normal (a tela assume "Software da App Store"). A pista é do
lado da Apple: o dado interno `iapRefData` do app traz `isSubscriptionEligible: false`
e, em `iapTypes`, nenhum tipo autorrenovável (campo não documentado). Chamado em
developer.apple.com/contact → Configuração do app → **Disponibilidade e valores**
(aceita e-mail e telefone). ✅ **Enviado em 17/12/2026, caso 103046359477**; aguardando resposta.

✅ **RESOLVIDO em 29/12/2026 (sem resposta da Apple até então): faltava PREÇO NOS 175 PAÍSES.**
A Apple só tira a assinatura de `MISSING_METADATA` quando ela tem preço em TODOS os
países, mesmo vendendo só no Brasil (a disponibilidade continua `BRA`, então não vende
fora). O site não avisa e o "Preparar para envio" engana. Correção pela API, nas 6:
`POST /v1/subscriptionPrices` com cada ponto de
`/v1/subscriptionPricePoints/{ponto do Brasil}/equalizations` (174 países; o
Premium mensal de R$ 35,90 vira US$ 5,99 / € 6,99) → as 6 foram a **`READY_TO_SUBMIT`**
na hora. Junto, por garantia: `marketSettings: ['APP_STORE']` (saíram Apple
Business/School) e `multiSeatStatus: 'DISABLED'`. Sozinha, essa segunda mudança NÃO
resolveu (testado antes, no Premium mensal). Preços no Brasil intactos.
⚠️ **Assinatura nova:** criar já com o preço nos 175 países.
✅ **29/12/2026:** preços no TestFlight e compra sandbox do Básico mensal OK; 1.3.0 enviada com as 6 + o grupo (WAITING_FOR_REVIEW). Como anexar a PRIMEIRA assinatura (a API recusa com FIRST_SUBSCRIPTION_MUST_BE_SUBMITTED_ON_VERSION): ver o 29/12 em docs/APP-STORE.md.
Antes era: TestFlight da 1.3.0 (10) mostrar os preços (até 1 h) → compra em sandbox →
enviar a versão com as 6 anexadas, capturas novas (2.3.3) e notas.

Histórico: **TRAVADO em 25/11/2026 pelo CNPJ.** A Apple exige CNPJ no Formulário fiscal
do Brasil e, sem ele, o StoreKit devolve as assinaturas vazias ("a App Store não
devolveu nenhum plano", conferido no TestFlight). O build **1.1.0 (5)** saiu com
`SoraCompras/1` e **não vende**: aba fora do plano mostra só o cadeado e o aviso
"Fora do seu plano". Quando o CNPJ estiver no formulário:

1. Trocar `appendUserAgent` em `ios-app/capacitor.config.json` para
   `SoraApp-iOS SoraCompras/2` e subir `MARKETING_VERSION` (ex.: 1.2.0).
2. Build no Codemagic → TestFlight → testar a compra (agora deve vir o preço).
3. Enviar a versão à revisão **com as 6 assinaturas** anexadas.

## CNPJ de pessoa física e regras do Brasil (pesquisado em 16/12/2026)

- **Desde 30/11/2026 a Receita dá CNPJ gratuito a pessoa física** (aplicativo
  "CNPJ Pessoa Física com Atividade Econômica", conta gov.br prata/ouro), sem
  abrir empresa. Natureza 413-8, categoria "Profissional liberal/autônomo" ou
  "Demais pessoas físicas". ⚠️ Quem se inscreve como contribuinte entra no IBS/CBS
  pelo regime regular (2027), e a baixa só chega no 1º trimestre de 2027:
  confirmar com contador. ✅ O formulário da Apple aceitou esse CNPJ (16/12).
- **Pagamento fora da Apple no Brasil** (acordo com o CADE, iOS 26.5): permitido,
  mas só **ao lado** da compra da Apple na mesma tela, nunca no lugar dela, com
  relatório mensal e comissão. Não dispensa o StoreKit.
- **Comissão no Brasil:** 10% + 5% de processamento no Small Business (15%, o que
  os preços já cobrem); fora do programa, 21% + 5%.
- Fontes: developer.apple.com/support/app-distribution-in-brazil e o guia "CNPJ
  para Pessoas Físicas" 1.2 da Receita.

## Peças no código

| Peça | Papel |
|---|---|
| `ios-app/ios/App/App/SoraComprasPlugin.swift` | StoreKit 2: produtos, comprar (com `appAccountToken` = id da conta), direitos, restaurar, gerenciar |
| `ios-app/ios/App/App/SoraViewController.swift` | registra o plugin (o `SceneDelegate` usa esta tela) |
| `lib/apple-compras.ts` | ponte do site com o plugin (`Capacitor.nativePromise`) |
| `lib/apple-billing.ts` | regras puras — `npm run eval:apple-billing` |
| `lib/app-store.ts` | conferência dos comprovantes (raiz da Apple em `lib/apple-raiz.ts`) e App Store Server API |
| `lib/apple-sync.ts` | fonte única: lê o estado na Apple, grava, acerta o plano |
| `app/api/apple/verificar` · `notificacoes` · `status` | as três portas |
| `components/planos/useAppleCompra.ts` · `PlanosApple.tsx` | compra na tela (paywall da aba bloqueada, /planos, Configurações) |
| `components/app/SincronizarApple.tsx` | restauração silenciosa a cada sessão |
| `sora-backend/sql/199_apple_assinaturas.sql` | tabela + `plano_fonte = 'apple'` |
| `ios-app/loja/criar-assinaturas.mjs` | cria as 6 assinaturas pela API |

## Regras que não podem regredir

- ⚠️ **StoreKit só vai no build que VENDE** (recusa 5.6, 01/12/2026). A 1.2.0
  levava o plugin com a venda desligada e o site o chamava a cada abertura; a
  Apple leu como função escondida da revisão. O plugin saiu do app
  (`SoraComprasPlugin.swift` está no commit 694f04e). Pra vender: restaurar o
  arquivo e o registro em `SoraViewController.swift` + a linha no
  `project.pbxproj`, pôr `SoraCompras/2` no `appendUserAgent` e enviar o build
  COM as assinaturas anexadas à versão.

- ⚠️ **Na Apple a compra NÃO é devolvida sozinha** (na Play, não confirmar =
  reembolso em 3 dias). Por isso a tela nunca oferece a assinatura da Apple a
  quem já tem plano por outro caminho (vitalício, site, Play). Se acontecer, a
  compra é gravada, o plano não muda e a tela manda pedir o reembolso em
  reportaproblem.apple.com.
- ⚠️ **O estado vem sempre da Apple** (`getAllSubscriptionStatuses`). O app e o
  aviso só dizem qual assinatura olhar.
- ⚠️ **Só rebaixa quem ganhou o plano pela Apple** (`plano_fonte = 'apple'`);
  fim da assinatura → `gratis`, nunca `inativo`.
- ⚠️ **Sandbox convive com produção**: a revisão da Apple e o TestFlight compram
  em sandbox no app de produção. `lib/app-store.ts` tenta os dois ambientes.
- ⚠️ **A tela de assinatura tem de ter** (3.1.2): nome e período, preço, aviso
  de renovação automática e como cancelar, **Restaurar compras** e links de
  Termos de Uso e Política de Privacidade (`AvisoAssinaturaApple`).
- ⚠️ **A Sora não consegue cancelar a assinatura da Apple** de ninguém. A
  exclusão de conta avisa a pessoa a cancelar nos Ajustes antes (5.1.1).
- Sem tabela de preço de reserva no iPhone: sem o preço da App Store, o botão
  fica desligado (o preço do site é outro).

## Passo 1 — Contrato de Apps Pagos (dono)

**Negócios** NÃO fica dentro do app (a barra do app só tem Monetização): é um
ícone da **página inicial** do App Store Connect —
`https://appstoreconnect.apple.com/business`. Lá: **Apps pagos** → aceitar os
termos, cadastrar a conta bancária (no nome do titular: a conta é individual) e
o formulário de impostos. Só o **titular da conta** vê essa área. Sem o contrato
**ativo** não dá nem para testar compra em sandbox. Pode levar dias.

✅ Conferido em 24/11/2026: **Acordo de apps pagos ATIVO** desde 27/10/2026,
conta bancária ativa, W-8BEN ativo. ⚠️ Pendente: o **Formulário fiscal do
Brasil** ("Faltam informações fiscais") pede **CNPJ**, a ajuda da Apple não cita
CPF, e depois de enviado não dá pra editar no App Store Connect (só pelo
suporte). Decisão do dono com o contador.

Não criar nada em **Assinaturas** nem em **Compras dentro do app** à mão: o
script do passo 3 cria o grupo e as 6 assinaturas.

## Passo 2 — Small Business Program (dono)

developer.apple.com/app-store/small-business-program — comissão de 15%.

## Passo 3 — As 6 assinaturas (por script)

Chave em **Usuários e acesso → Integrações → App Store Connect API → Chaves de
equipe**, acesso **Gerente de apps**. O `.p8` fica em `C:\Users\jenif\chaves-apple\`
(fora do OneDrive e do repo).

```bash
APPLE_API_KEY_ID=… APPLE_API_ISSUER_ID=… \
APPLE_API_KEY_PATH=C:/Users/jenif/chaves-apple/AuthKey_….p8 \
node ios-app/loja/criar-assinaturas.mjs            # simulação
node ios-app/loja/criar-assinaturas.mjs --aplicar  # grava
```

Grupo **ForSora**, um produto por plano + ciclo (mesmos IDs da Play), só Brasil:

| ID | Nível | Preço alvo (site ÷ 0,85) |
|---|---|---|
| `sora_platinum_mensal` / `_anual` | 1 | R$ 58,71 / R$ 563,53 |
| `sora_premium_mensal` / `_anual` | 2 | R$ 35,18 / R$ 337,69 |
| `sora_basico_mensal` / `_anual` | 3 | R$ 23,41 / R$ 172,82 |

O script escolhe o **menor preço terminado em ,90 que cubra o alvo** (padrão do
site); sem nenhum ,90 acima do alvo, o menor que cubra.

✅ **CRIADAS em 24/11/2026** (chave de equipe `BZVNC2D656`, o `.p8` em
`C:\Users\jenif\chaves-apple\`). Preços gravados — e o que a Apple diz que você
recebe:

| Plano | Mensal | Anual |
|---|---|---|
| Básico | R$ 23,90 (recebe ~19,60) | R$ 172,90 (~141,82) |
| Premium | R$ 35,90 (~29,45) | R$ 339,90 (~278,80) |
| Platinum | R$ 58,90 (~48,31) | R$ 564,90 (~463,36) |
Preços do site conferidos no Stripe em 24/11/2026: Básico 19,90 / 146,90 ·
Premium 29,90 / 287,04 · Platinum 49,90 / 479,00.

⚠️ Cada assinatura precisa de uma **captura de tela de revisão** (o paywall
aberto no app) antes de ir pra revisão — Assinaturas → produto → Informações de
revisão. E as **primeiras assinaturas vão junto com uma versão do app** (a 1.1.0).

## Passo 4 — Chave de compras no app (dono) e variáveis na Vercel

**Usuários e acesso → Integrações → Compras no app → Gerar chave**. Na Vercel
(Production), depois **Redeploy**:

| Nome | Valor |
|---|---|
| `APPLE_IAP_KEY_ID` | ID dessa chave |
| `APPLE_IAP_ISSUER_ID` | ID do emissor |
| `APPLE_IAP_PRIVATE_KEY` | o conteúdo inteiro do `.p8` |

## Passo 5 — Avisos automáticos

App Store Connect → app → **Informações do app → Notificações do servidor da
App Store** → **Versão 2**, a mesma URL em produção e sandbox:

```
https://www.forsora.com/api/apple/notificacoes
```

Botão "Enviar notificação de teste": nos logs da Vercel aparece
`[apple/notificacoes] aviso de TESTE recebido`.

## Passo 6 — Banco

Rodar `sora-backend/sql/199_apple_assinaturas.sql` no Supabase.

## Passo 7 — Build 1.1.0 e teste

Codemagic → **Start new build** → TestFlight. Testar com uma **conta de
sandbox** (Usuários e acesso → Sandbox → Testadores): comprar, ver o plano
liberar, "Restaurar compras", trocar de plano, cancelar nos Ajustes.

Na revisão: nas Notas, dizer que as assinaturas estão no paywall de qualquer
aba trancada e em Configurações → Plano, e que a conta de demonstração está no
plano Platinum (então ela vê a grade com "Seu plano atual"; para ver o paywall,
usar uma conta nova criada no app).
