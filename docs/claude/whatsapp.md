# WhatsApp: Cloud API, pendentes, FAQ, resumos, comandos, interpretador, áudio

## WhatsApp — conta padrão e conversas pendentes

**Conta padrão (`wallet_padrao_id`):** Se usuário manda "gastei 50 mercado" sem mencionar banco, a Sora usa a conta padrão. Se não tiver configurada e houver múltiplas contas, inicia wizard conversacional perguntando de qual conta saiu.

**State machine de conversas (`transacoes_pendentes`):** Tabela com TTL 10min. Tipos: `escolher_conta`, `marcar_principal`, `criar_conta`, `criar_cartao`, `tipo_conta`. O webhook processa pendente ANTES de chamar a IA.

**Arquivo central backend:** `src/handlers/pendentes.js` — resolve cada tipo de conversa pendente.

**WhatsApp boas-vindas:** Disparado após vincular número. `src/services/welcome.js` + rota `POST /api/user/welcome`.

---

## FAQ local-first no WhatsApp

- **`src/data/faq.js` + `src/services/faq.js`** — ~32 perguntas respondidas **sem IA**. `responderFaq(mensagem)` roda no webhook ANTES da IA. Gatilhos só de pergunta (não colidem com comandos). Local-first puro.
- ⚠️ **Resposta pronta ROUBA a mensagem** (roda depois do leitor de comandos e antes da IA). Caso real (nov/2026, cliente vitalícia): "Mensalidade da IA cobrou no crédito NuBank… 107,54" recebia a **tabela de preços** (gatilho `mensalidade` solto) e o gasto nunca entrava. Hoje: mensagem com valor em dinheiro (centavos/R$) ou com cobrou/debitou/lançou/registrou não recebe resposta pronta; "mensalidade" só casa perguntando o preço ou junto de Sora/assinatura/plano pelo nome; "quanto e" com fronteira (não pega "quanto eu"). `eval:faq` (58 casos, 7/7 mutações). Ainda há gatilhos soltos (`seguro`, `grupo`, `saldo`, `comprovante`, `cupom`, `anual`) — frase sem valor com essas palavras ainda cai neles. Diagnóstico: `/webhook/meta/diag?key=…&frase=` agora devolve `faq` (id da resposta pronta).

## Resumos proativos no WhatsApp (semanal + mensal)

- **`src/services/resumoFinanceiro.js`** — resumo semanal + fechamento mensal, independentes do Wrapped. Opt-out via colunas `resumo_*` em `users`; dedup à prova de restart (`resumo_*_em`). Cron em `jobs/index.js`. Migration **044**.
- Toggle na Central: `resumos-toggle`. Comando de suporte: `suporte`. Lembrete de hábito: `grow-lembrete`.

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

## Comandos de conta aceitam qualquer nome (Tiago, 07/12/2026)

- `transferir`, `ajustar saldo` e `adicionar` só aceitavam 13 bancos cravados; 471 das 935 contas eram recusadas. Agora `services/contaCitada.js` procura nas contas da pessoa. ⚠️ Nome que serve a duas contas pergunta, nunca escolhe; conta e cartão não se misturam.
- "extrato X" (sem fatura/cartão/crédito) é da CONTA: `handlers/extratoConta.js`. Antes caía em `fatura_cartao`, que só conhece cartões.

## Conta convênio + mais frases de vencimento (30/12/2026) — migration 253

- **Convênio = cartão MANUAL marcado** (`wallets.convenio`, tipo 'Crédito').
  Decisão do dono: reaproveitar a máquina da fatura (ciclo, conta única do mês,
  "Paguei", atraso, "fatura do X"). Cadastro na **aba Contas** (opção
  Convênio, só na criação): pede o dia de vencimento; fechamento opcional,
  padrão = **véspera** do vencimento (fechamento = vencimento jogaria o
  pagamento pro mês seguinte, ver `vencimentoApos`). Aparece numa seção
  "Convênios" em Contas e, com o rótulo "Convênio", na aba Cartões, onde é
  editado (sem limite nem bandeira) e pago. Conta no teto de cartões do plano.
- **WhatsApp** (`services/convenio.js`, `eval:convenio`): com convênio
  cadastrado, "no/pelo/via convênio" (ou a legenda "convênio" na foto) lança
  NELE e o pagar depois não roda. Dois convênios: a marca do nome decide ("no
  convênio do posto"); sem ela, pergunta só entre eles. Sem convênio
  cadastrado, tudo como antes. ⚠️ Conta chamada "Convênio" achada só pela
  palavra ("paguei o convênio 300" = plano de saúde) é DESCARTADA e o gasto vai
  pra conta padrão. Os convênios só são lidos quando a frase fala "convênio".
- **Frases novas de prazo:** "vencendo dia 10", "venc. 10", "pagamento para dia
  10", "só/e/eu pago dia 10". De fora de propósito: "pago dia 10" solto
  (Mercado Pago), "boleto dia 10" ("paguei o boleto dia 10") e "pra dia 10"
  (reserva, festa). E "vence" deixou de virar nome de conta (o leitor local
  pegava "gastei 100 no mercado, vence dia 10" → conta "vence" e perguntava).
- Pendente: "fatura do convênio" só acha o convênio se o NOME tiver
  "convênio" (usa o resolvedor de cartões pelo nome).

## Comprar agora, pagar depois (convênio/fiado) — Ademir, 29/12/2026

- Frase de prazo na **legenda da foto** ou no **texto** ("convênio, vence dia 10",
  "pagar dia 10", "fiado", "a prazo", "pendurei") → o gasto nasce `pago: false`
  na data do vencimento e **o saldo não anda**. É a mesma regra do painel para
  data futura, e a baixa é o "Paguei" de Previstos → Contas (aparece no mês do
  vencimento). Não há baixa pelo WhatsApp: o `confirmar` só vale para `[Previsto]`.
- Sem o dia → pergunta "Qual dia vence?" (pendente `vencimento_pagar_depois`,
  60 min). As respostas: dia → conta a pagar; "já paguei" → gasto comum;
  "cancela" → nada. Qualquer outra frase segue o fluxo normal.
- Regra pura: `sora-backend/src/services/pagarDepois.js`; testes em
  `evals/pagarDepois.eval.js` e `evals/pagarDepoisHandler.eval.js`.
- ⚠️ "pago dia 10" **não** é gatilho, porque "no mercado pago dia 10" é a conta
  Mercado Pago. "Convênio" solto no texto é plano de saúde: só vale
  "no/pelo convênio" sem médico/saúde depois. Na legenda, a palavra sozinha vale.
- ⚠️ Junto: `apagar` e trocar a conta (`moverCarteira`,
  `corrigir_ultima_carteira`) de um lançamento `pago: false` mexiam no saldo.
  Agora pendente pesa zero, como já acontecia em `alterarTransacao`.

## Compra com valor virava item da lista de compras (Ademir, 31/12/2026)
- Por áudio, "compra no cartão elite, parada obrigatória lanches, 40 reais" virou o item "lanche" e "compra na farmácia satélite, 10 reais e 90, remédio pra pressão" virou "médico-pressão". Nenhum gasto foi lançado.
- Causa: o leitor local não pega "compra no/na …"; a `classificarIntencao` (Finanças × Grow) oscila ("compra" e "remédio" puxam pro Grow), e o Grow traduzia em "comprar X". A IA de Finanças lê as duas certo (valor, cartão Elite, farmácia).
- Correção: frase com valor em dinheiro (`services/valorNaFrase.js`, eval `valorNaFrase`) pula a classificação e vai direto pra IA de Finanças. ⚠️ Efeito colateral aceito: "comprar arroz 20 reais" agora vira gasto, não item da lista.
