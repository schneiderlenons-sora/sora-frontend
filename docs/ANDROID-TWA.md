# App Android (TWA) — como publicar

A Sora na Play Store é uma **TWA**: o `.aab` é uma casca que abre
`www.forsora.com` em tela cheia. **O conteúdo não vive dentro do pacote.**

**Estado:** público na Play Store desde **10/10/2026** — pacote `com.forsora.app`,
último `appVersionCode` no build local: **10** em 19/10/2026 (o guia dizia 3 e estava desatualizado); o **12** (1.1.0, cobrança da Play ligada) foi enviado ao Teste interno em 20/10/2026 — o `bubblewrap update` sobe o número sozinho (11→12). O **13** (1.1.1, splash transparente) foi preparado em 21/10/2026. O **14** (1.2.0, widget "Lançar rápido") foi enviado ao Teste interno em 25/11/2026. O **15** (1.3.0, widgets com números: Livre pra gastar, Próximas contas e Cartão) foi preparado em 25/11/2026. O **16** (1.4.0, widgets Hoje e Hábitos + valor que virava só "R$") foi gerado em 09/12/2026 — o 1º pacote saiu SEM widget porque o `aplicar.cjs` não rodou depois do `update`; conferir o .aab antes de enviar. O 16 foi **enviado à Play pelo dono (confirmado em 10/12/2026)**. O **17** (1.5.0) leva os widgets Mês em resumo e Meta (fase 4) — **o próximo é o 17.** Nunca repete — conferir no Explorador de pacotes do Play Console.
URL pública de exclusão de conta (Play Console → Segurança dos dados):
**`https://www.forsora.com/excluir-conta`** (19/10/2026). Lacuna ainda aberta:
operadores na Política de Privacidade — ver a seção "Play Store (TWA)" do
`CLAUDE.md`.

## ⚠️ Mudança no app NÃO exige pacote novo

Todo `git push` no `master` → deploy na Vercel → o app Android está atualizado
na próxima abertura. O service worker colabora: `skipWaiting()` +
`clients.claim()`, caches antigos apagados no activate, e navegação sempre pela
rede (o `offline.html` só entra em falha real de conexão).

**Medido em 08/10/2026:** 96 commits entre o build de 14/09 e aquela data, e
**nenhum** tocou em `public/manifest.json`, nos ícones ou no `sw.js`. Nenhuma
das 96 mudanças precisava de upload.

| Precisa de build novo | Não precisa |
|---|---|
| Nome do pacote, ícone do launcher, splash | Qualquer tela, rota ou regra de negócio |
| Permissões (notificações, Play Billing) | Textos, cores, layout, tema |
| `startUrl`, orientação, `minSdkVersion` | Feature nova inteira |
| Subir `versionCode` pra uma faixa nova | Correção de bug |

## Onde o build mora

```
C:\Users\jenif\sora-android\
```

**FORA deste repositório, e o caminho é ASCII de propósito:** o Android Gradle
Plugin quebra no Windows com acento no caminho, e o repo vive em
`...\OneDrive\Área de Trabalho\...`. O `.gitignore` ignora o projeto Gradle que
`bubblewrap init` deixa cair aqui.

⚠️ **Existe UM só `twa-manifest.json` que vale: o da pasta de build.** O
`.gitignore` tem `/twa-manifest.json` justamente porque `bubblewrap init` já
rodou na pasta do Next.js por engano e largou uma cópia lá. Essa cópia nunca
esteve no git, ninguém a lia, e ela **chegou a divergir** (repo em
`versionCode 1` enquanto o build estava em `3`) — foi apagada em 08/10/2026.
Se aparecer de novo, apague: não sincronize.

## Como publicar uma versão nova

1. Se for mudar o nome da versão, edite `appVersionName` em
   `C:\Users\jenif\sora-android\twa-manifest.json`. ⚠️ **NÃO suba o
   `appVersionCode` à mão:** o `bubblewrap update` sobe sozinho (14 → 15), e
   subir antes pula um número.
2. ```bash
   cd C:\Users\jenif\sora-android
   bubblewrap update    # regenera o projeto Android e sobe o appVersionCode
   node splash-transparente.cjs
   node "C:\Users\jenif\OneDrive\Área de Trabalho\Sora\sora-frontend\android-widgets\aplicar.cjs"
   bubblewrap build     # gera o .aab assinado
   ```
   ⚠️ **Os widgets (desde o build 14) moram no repositório**, em
   `sora-frontend/android-widgets/`, e o `aplicar.cjs` os copia para o projeto
   e registra no manifesto. O `bubblewrap update` reescreve o
   `AndroidManifest.xml`: pular o `aplicar.cjs` gera um app SEM widget, sem
   erro nenhum. Pode rodar quantas vezes quiser.
   ⚠️ O Java do Bubblewrap é de **32 bits**: o Gradle não aceita mais que ~1,5 GB
   de memória. Se o build parar com "OutOfMemoryError", feche programas e tente
   de novo.
3. Suba `app-release-bundle.aab` no Play Console (**Enviar**, não "Adicionar da
   biblioteca" — essa é só pra promover um pacote já enviado).

## Widgets da tela inicial (desde o build 14)

Código em `sora-frontend/android-widgets/` (Java + RemoteViews, sem biblioteca
nova). Quatro widgets: **Lançar rápido** (2x2), **Livre pra gastar** (2x2),
**Próximas contas** (4x2) e **Cartão** (2x2).

- **O retrato vem do servidor** (`GET /api/widget/resumo`, texto já pronto —
  regra em `sora-backend/src/services/widgetResumo.js`, a mesma do iPhone).
  `Resumo.java` busca com ETag (quase sempre volta 304, sem corpo), guarda o
  último e o reaproveita por 90 s quando vários widgets atualizam juntos. Sem
  internet, mostra o último com "Atualizado às HH:MM".
- **Conectar:** a aba Widgets do painel gera um código de 5 min e abre
  `forsora://widget/conectar?codigo=…` → `WidgetConexaoActivity` troca pela
  chave do aparelho (só vale no `/api/widget/*`). Ela só aceita servidor da Sora
  no `api` do link (link forjado não leva o código pra fora).
- **Opções** (toque e segure → Personalizar; no Android 11 e antes, abre ao
  adicionar): mostrar valores e, no do Cartão, qual cartão — `WidgetOpcoesActivity`.
- **Sem conexão** o widget pede pra conectar; **fora do plano** diz que não faz
  parte (só assinantes mensal/anual). O Lançar rápido também segue essa regra.
- ⚠️ **A maré é uma imagem** (`Desenho.mare`) com teto de 320 px por lado: a
  imagem viaja inteira pro lançador e o Android recusa pacote acima de ~1 MB.
- ⚠️ **Ícones, prévias da galeria e o layout das contas são GERADOS** por
  `android-widgets/gerar/*.cjs` (rodar com `node`). Mexeu no layout de um widget?
  Rode `gerar-previas.cjs` de novo, senão a prévia da galeria fica diferente.
- Conferir sem celular: o `aplicar.cjs` aceita outra pasta (uma cópia do
  projeto) e o Gradle compila e roda o lint ali (`processDebugResources
  compileDebugJavaWithJavac lintDebug`). Na conferência o `assembleDebug`
  inteiro ficou sem memória (Java de 32 bits); o pacote de verdade sai do
  `bubblewrap build`, como sempre.

⚠️ **`appVersionCode` nunca pode repetir**, nem se o envio for excluído ou
reprovado. Em 19/10/2026 o build local estava no 10; o 11 é o da cobrança da Play.

## ⚠️ A keystore

```
C:\Users\jenif\OneDrive\Área de Trabalho\Sora\android.keystore   (alias: android)
```

**Perder esse arquivo = não dá mais pra atualizar o app**, nunca, sem abrir
processo de reset de chave com o Google. Ele está dentro do OneDrive, então
corre o risco de virar "somente na nuvem", dar conflito de sincronização ou
sumir numa troca de máquina. **Mantenha uma cópia (e a senha) fora do OneDrive.**

Build novo assinado com outra chave é recusado no envio.

## Digital Asset Links — o que impede a barra do Chrome

Sem o `assetlinks.json` certo, a TWA abre numa Custom Tab: barra verde no topo
com o domínio e três pontinhos. Parece um navegador disfarçado, e é motivo
clássico de reprovação por "funcionalidade mínima".

Servido por `app/api/assetlinks/route.ts` (rota, não arquivo estático — a
impressão digital vem de variável de ambiente na Vercel):
`ANDROID_PACKAGE_NAME` e `ANDROID_SHA256_FINGERPRINT`.

Conferido em 08/10/2026 — `https://www.forsora.com/.well-known/assetlinks.json`
responde 200 com **as duas** impressões:

```
CE:38:9C:4F:…:BA:B2:11   chave de UPLOAD      (a keystore local, CN=Sora)
32:DA:85:2D:…:1A:F0:51   PLAY APP SIGNING     (a do Google)
```

⚠️ **Quem vale pro Android é a do Play App Signing.** Publicar só a de upload
falha exatamente igual a não ter arquivo nenhum — e sem mensagem de erro em
lugar nenhum. O host tem de ser **www** (o apex redireciona).

⚠️ Publicar numa faixa **aberta** TRAVA a escolha de chave de assinatura
permanentemente.

## Decisões gravadas no manifesto

- **`backgroundColor: #44AC74`** — ⚠️ **não é o fundo do tema, é o PRIMEIRO
  QUADRO do vídeo de abertura** (`public/abertura/sora-intro.mp4`). A splash
  nativa do Android é verde → a webview carrega → o vídeo começa no mesmo
  verde, sem piscada. Trocar pelo `#09090B` do tema faria a abertura piscar
  preto→verde. Se o vídeo mudar, remedir o quadro 0 e trocar nos **três**
  lugares: aqui, o `background` de `#sora-abertura` no `globals.css` e o
  `poster` em `app/layout.tsx`.
- **Splash TRANSPARENTE desde o build 13 (21/10/2026)** — o Bubblewrap gera
  `drawable-*/splash.png` a partir do ÍCONE, e o quadrado da Sora aparecia
  por um instante antes da animação (relato do dono). Transparente, sobra só o
  verde do `backgroundColor`, que é o quadro 0 do vídeo. ⚠️ **`bubblewrap
  update` recria o splash com o ícone**: depois de todo update, rodar
  `node splash-transparente.cjs` (na pasta do build) e só então `bubblewrap
  build`. Originais em `backup-antes-v13/`.
- **`playBilling: true` desde o build 11 (19/10/2026)** — o app passou a
  VENDER as assinaturas pela cobrança do Google, a única permitida dentro do
  app (o Brasil não tem billing alternativo, e link ou texto levando ao site/
  Stripe continua proibido). Até o build 10 era `false` e o app não vendia
  nada — a tela de Planos ficava vazia. Configuração e testes:
  **`docs/PLAY-BILLING.md`**. A declaração "Compras no app" passa a ser **Sim**.
- **`startUrl: /dashboard?fonte=android`** — o `?fonte=android` é a segunda
  fonte de detecção do `lib/origem-app.ts`. A primeira é o
  `document.referrer` (`android-app://`), que só existe na PRIMEIRA navegação.
- **`packageId: com.forsora.app`** — permanente, não existe renomear.
