# Investimentos, cotações, aporte, reserva de emergência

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

## Patrimônio total e planilha de investimentos (14/12/2026)

Pedido de quem avaliava o Premium. Cartão no topo de Investimentos > Resumo e
botão "Exportar" (também em Configurações > Privacidade e Dados).

- **Conta:** patrimônio = dinheiro em conta (mesma regra do dashboard: sem
  cartão, sem conta "só da empresa", na moeda base) + caixinhas do banco +
  investimentos. A reserva de emergência é uma FATIA dos investimentos, nunca
  soma por cima. Faturas e dívidas não são descontadas (a tela diz).
- **Fonte única:** `sora-backend/src/services/patrimonio.js` (tela, JOB 4 e sync
  do OF usam a mesma soma). ⚠️ Antes o job da noite somava saldo de CARTÃO e o
  sync não: 1.190 dias tinham dois pontos diferentes.
- ⚠️ **Dia sem registro é `null`, nunca zero.** Sem a 228 o passado do total é
  desconhecido; a 228 só preenche `em_conta` onde o valor é certo (cerca de 2/3
  dos grupos). O resto começa hoje e a tela abre no gráfico "Investimentos".
- Rotas: `GET /api/investimentos/:phone/patrimonio-total` e `/exportar`
  (páginas de 1.000). Painel: `lib/patrimonio.ts`,
  `components/investimentos/PatrimonioTotal.tsx`.
- **Planilha:** `lib/exportar-investimentos.ts` (3 abas) sobre
  `lib/xlsx-escrever.ts` (xlsx à mão, sem biblioteca). ⚠️ Texto entra como texto,
  nunca como fórmula; investimento resgatado fica com resultado em branco (não é
  prejuízo de 100%).
- ⚠️ No app de iPhone o download de blob não funciona: `lib/baixar-arquivo.ts`
  abre a folha de compartilhar (ainda não testado num aparelho).
- Evals: `eval:patrimonio` nos dois repositórios.

## Cofrinho: nome, data do aporte/resgate, começar com zero (Melissa, 22/12/2026)

Pedido da Melissa (cofrinho de % do CDI). O que entrou:

- **Renomear:** o lápis da Carteira abre "Editar investimento" (`AtualizarValorModal`)
  com o campo Nome. Só manda o que mudou: valor → `atualizarValor`; nome/código →
  `editar`. Renomear com valor 0 pode salvar.
- **Data no aporte e no resgate** (`MovimentoModal`, `#mov-data`, máx. hoje em SP).
  Backend: `dataDoMovimento(bruta, hoje)` em `services/aporteInvestimento.js` —
  vazio/hoje = agora; dia passado = `instanteDoDia` (12h de SP); futuro e antes de
  1990 recusam ANTES de gravar. A mesma data vai pra transação da conta
  (`debitarConta`/`creditarConta({ data })`). Eval §8.
- **Criar com 0,00** (só tipos que não são de mercado: nada de ação/cripto com
  zero). Rota `POST /api/investimentos` aceita 0 e recusa negativo.
  ⚠️ Posição zerada some da Carteira como "resgatada"; o cofrinho novo ficava
  invisível. O `GET` marca `vazia: true` (`marcarVazias`, eval §9): manual, valor 0,
  aportado ≤ 0,005 e **sem nenhum resgate**. Não usar `ultima_atualizacao` como
  sinal: o cron da noite mexe nela. Medido antes de subir: 0 posição mudou de lado.
- **Conta de origem ao criar** (`#novo-inv-conta`, só com valor > 0): debita na data
  da compra. Falha no débito não desfaz o investimento: o modal mostra o aviso e
  vira "Fechar".
- **Cota:** investimento manual nasce com `quantidade = 1`; o campo "quantidade de
  cotas" do aporte só aparece com código ou fora de renda fixa/caixa (`SEM_COTA`).
- Abas da página com `aria-label` (no celular eram só ícone).
- ⚠️ **NÃO feito:** mudar a data da transação em Transações não muda a do aporte
  (não há vínculo `transacao_id` entre os dois — precisaria de migration).

## Aporte é transferência, não gasto (24/12/2026, Fabricio)

- **Relato:** aporte aparecia como despesa e inflava o resumo do mês, enquanto o resgate ficava fora.
- **Causa:** `debitarConta` gravava o aporte como Gasto comum. `creditarConta`, usado no resgate, já marcava `transferencia: true`. O Open Finance também já marcava aplicação e resgate (categoria "Investimentos" + flag).
- **Agora:** `debitarConta({ ..., movimentacao: true })` marca a transferência (`debitoEhTransferencia`). Passam a marca:
  - os 2 débitos de `routes/investimentos.js` (cadastro com aporte e aporte);
  - o de `routes/metas.js`.
  - Dívida não passa: continua gasto.
- ⚠️ **Pote de guardar** (divisão da renda) lia só `por_categoria` do resumo, então o aporte sumiria dele. `divisaoDoMes` agora soma também `aportesForaDoResumo`: Gasto + transferência em Investimentos/Metas ou subcategoria, fora Pix pra si e fatura. Os aportes do banco, que nunca entravam no pote, passam a entrar.
- **Saldo:** a marca não mexe no débito (`moverSaldo` igual). Apagar ainda estorna. Editar o valor depois não move saldo, igual ao resgate.
- **Eval:** `node evals/aporteTransferencia.eval.js`.
- **NÃO feito:**
  - correção das linhas antigas: 52 aportes de investimento e 4 de meta, sem a marca, em 7 grupos. Aguarda o dono.
  - conta fixa de aporte: feita, ver a seção abaixo.

## Conta fixa de aporte (24/12/2026, Fabricio)

- **O que faz:** a conta fixa de saída pode ser "É um aporte" com destino: um investimento ou uma meta. Quando a vez é **paga**, o lançamento vira transferência (sai dos gastos) e o valor soma no destino. O saldo da conta é descontado igual.
- **Migration 245:** `recorrencias.aporte_destino_tipo/aporte_destino_id`, mais `transacao_id` (índice único) em `aportes` e `meta_aportes`.
- **Regra:** `sora-backend/src/services/aporteContaFixa.js`. A fonte da verdade é o aporte com `transacao_id`. `sincronizarTransacao` é idempotente:
  - cria o aporte quando a vez é paga;
  - desfaz quando a linha é apagada, volta a pendente, é desvinculada ou o valor some;
  - refaz quando o valor é editado.
  - Trocar o destino ou desligar o aporte não mexe no que já somou.
- ⚠️ **Saldo:** `especial` (alterarTransacao) e `mexeNoSaldo` (quitação) pulam linha com transferência. Por isso:
  - a marca só entra depois de pago;
  - quem calcula o saldo põe `aporte_fixo: true` (virtual, vindo de `ehAporteFixo`).
  - Assim o "Ainda não paguei" devolve o dinheiro à conta.
- **Onde sincroniza:**
  - PUT e DELETE de transação;
  - o "Paguei" (`/api/previstos/quitar`);
  - confirmar e alterar pelo zap;
  - o cron depois do lançamento pago;
  - o **JOB 1Z** (minuto 20 de toda hora), rede de segurança para a cobrança do banco que assume a previsão e para a exclusão pelo zap.
- **Não aceita:**
  - investimento com ticker (o `atualizar-precos` apagaria o dinheiro);
  - investimento do Open Finance;
  - conta fixa em cartão;
  - conta fixa de receita.
- **Conta conectada:** o aporte só soma quando a cobrança do banco é ligada à conta fixa.
- **Eval:** `npm run eval:aporte-conta-fixa`.

## Editar e excluir aporte/resgate (Cesar, 25/12/2026) — migration 248

- **Relato:** aporte lançado errado não tinha como corrigir nem apagar.
- **Onde:** Investimentos → Aportes, lápis nas linhas lançadas à mão → `AlterarMovimentoModal`. Rotas `PUT/DELETE /api/investimentos/aportes/:id`; regra pura em `sora-backend/src/services/editarAporteInvestimento.js` (`npm run eval:editar-aporte`). A lista traz `pode` ({editar, excluir, motivo}) por linha.
- **Excluir aporte:** tira o valor do aportado e do atual; as cotas só saem se a linha guardou (`quantidade`). O lançamento da conta ligado (`conta_tx_id`) é apagado e o saldo volta (mesma regra do DELETE de transação). Aporte antigo, sem vínculo: o lançamento fica em Transações e a tela diz isso.
- **Editar aporte:** valor, cotas (só se a linha guardou), data e observação. Desfaz o antigo e aplica o novo; o lançamento da conta acompanha valor e data.
- **Resgate:** só se exclui, e só os lançados depois da 248 (guardam `custo` = quanto saiu do aportado, porque o abatimento é proporcional).
- **Recusas com motivo:** aporte de conta fixa (desfaz em Contas fixas/Transações), investimento do banco (exclui a linha, não mexe na posição), movimentação do banco (sem lápis).
- ⚠️ **O vínculo com a conta é `conta_tx_id`, nunca `transacao_id`.** `transacao_id` é da conta fixa (245) e o `conferirTudo` de hora em hora desfaz todo aporte cujo `transacao_id` aponta pra lançamento sem conta fixa.
- ⚠️ Não se lê cota da descrição ("Aporte: 2 cotas"): a pessoa pode ter digitado isso sem somar cota.

## CDI/Selic rende sozinho, média desde a compra, evolução pela compra (Cesar, 26/12/2026) — migration 249

Relato: (1) evolução do patrimônio mostrava a data do cadastro, não a da compra; (2) no CDI/Selic o cadastro pedia taxa junto e o valor ficava parado ("calcula 0%"); (3) sugestão: média desde a compra pra quem atualiza o valor à mão.

- ⚠️ Antes disto NADA lia `indexador`/`percentual_indexador`: era só texto no cartão.
- **Rende sozinho** — `services/rendaFixaPosFixada.js` + `taxasBcb.js` (SGS do BC: série 12 = CDI, 11 = Selic, % ao dia, só dias úteis; faixa sem dado = 404 "not found" = lista vazia). Só MANUAL, sem ticker, CDI/Selic, % entre 10 e 300 (espelho em `lib/renda-fixa.ts`). JOB 4a às 23:30 UTC, antes da foto das 23:59. `rendimento_ate` = último dia de taxa aplicado; o update trava por `valor_atual` E `rendimento_ate` lidos (valor digitado no meio vence). Valor BRUTO (antes do IR).
- ⚠️ Sem retroativo pro que já existia (33 investimentos em 22 contas em 26/12): `rendimento_ate` nulo = começa ontem. Retroativo só no CADASTRO com data de compra antiga e valor = aplicado (nasce com o dia anterior à compra). Valor digitado à mão ou indexador editado = recomeça de ontem.
- **Média** — `services/rentabilidadeMedia.js`: TIR desde a compra com a data de cada aporte (a conta simples erra com aporte no meio). Inicial = aplicado − aportes + custo dos resgates; resgate SEM custo (todo resgate antes da 248) = sem média. <30 dias ou valor = aplicado = null; <1 ano mostra "a.m.". Vem em `media` no `GET /investimentos/:phone`; cartão mostra "média X% a.a." embaixo do valor (só renda fixa/fundos, não ação).
- **Evolução** — `completarHistorico` no `/patrimonio-total`: dias com foto antes do CADASTRO ganham a estimativa (valor dos aportes à taxa média); antes da 1ª foto, um ponto por dia só de "investido", e só se TODO o investido for manual (senão o do banco faltaria e daria salto falso). Pontos `estimado: true` → tracejado + legenda (`GraficoPatrimonioTotal`). Um investimento antigo cadastrado hoje deixa todo o passado tracejado (de propósito: aqueles dias têm estimativa).
- Cadastro: todo papel de renda fixa (`TIPOS_COM_INDEXADOR`) pergunta "Rende por"; CDI/Selic pedem só o % (100 preenchido), IPCA/pré pedem a taxa; Tesouro sabe pelo título (Selic → Selic 100%). Edição (`AtualizarValorModal`) ganhou "Rende por" — fundo/previdência não têm.
- Evals: `eval:rendimento-investimento` (backend, 32, 4 mutações pegas), `eval:renda-fixa` (frontend, 13).

## Evolução pelo total e resgate de investimento apagado (Cesar, 26/12/2026) — sem migration

- **Aba "Total" do gráfico:** antes da 1ª foto o total passou a ter estimativa: os investimentos estimados mais o saldo de contas e caixinhas da 1ª foto, parado. Se a 1ª foto não tem saldo (anterior à 228), o total segue sem estimativa. A legenda explica.
- **Hora da foto:** `serieDoPatrimonio` devolve `foto_em`. Um investimento falta numa foto quando foi cadastrado DEPOIS da hora dela, e não mais "no dia seguinte". A foto é das 23:59 UTC (20h59 em São Paulo). O Cesar cadastrou R$ 43 mil às 22h, e isso virou uma queda falsa. Série sem `foto_em` continua pela regra do dia.
- **Resgate de investimento apagado:** `oQuePode` libera excluir o resgate sem custo quando o investimento não existe mais (`inv` nulo), porque não há posição a desfazer. Investimento apagado deixa `aportes.investimento_id` nulo. Em 26/12 havia 17 linhas soltas em 4 contas, 8 delas resgates presos.
- Travas: `eval:rendimento-investimento` (34), `eval:patrimonio`, `eval:editar-aporte-investimento` (31). As 3 correções foram desfeitas uma a uma, e os testes pegaram todas. Testado em produção em 26/12 (11/11).

## Aportes antigos sumiam da aba (Cesar, 28/12/2026)

- `GET /api/investimentos/:phone/aportes` tinha `.limit(50)`: quem passava de 50 (o Cesar tinha 103) não via nem editava os antigos, e os totais da aba (mês, ano, aporte médio) somavam só os 50 mais recentes.
- Agora a rota lê TODOS, em lotes de 1000 (`range`, desempate por `id`), e a aba Aportes pagina de 20 em 20 ("Mais recentes" / "Mais antigas").
- Testado em produção na conta de testes com 55 aportes temporários (apagados depois): rota devolveu 55, a aba mostrou 3 páginas, a última com o mais antigo e o lápis de editar.

## Excluir devolvendo à conta + Aportar/Resgatar no card (Antonio, 29/12/2026) — migration 251
- **Relato:** cadastrou com o valor errado, não achou resgate parcial, excluiu e "o valor sumiu" (o débito "Aporte: nome" ficava na conta).
- **Excluir** abre `ExcluirInvestimentoModal`. `GET /investimentos/:id/exclusao` diz o que muda em cada conta; `DELETE /:id?devolver=1` apaga os lançamentos do valor inicial (`investimentos.conta_tx_id`, 251) e de cada aporte/resgate (`aportes.conta_tx_id`, 248), estorna o saldo e apaga essas linhas de aporte. "Só excluir" = comportamento antigo.
- ⚠️ Sem a 251 (ou investimento antigo) o débito inicial é achado pelo texto exato "Aporte: <nome>" + Gasto de Investimentos nascido de −1 a +10 min do cadastro, só com UM casamento (medido: 7 de 311 manuais, 0 ambíguos). Renomeado = não acha.
- Conta conectada: o lançamento sai, o saldo não mexe (vem do banco). Excluir NÃO é fechar aplicação: isso é Resgatar.
- **Card da Carteira** ganhou Aportar/Resgatar (só investimento manual, um item; Resgatar some se zerado/vazio). Antes só existiam na aba Aportes.
- Regra pura `services/excluirInvestimento.js`, `npm run eval:excluir-investimento` (17). Produção 29/12: sem a 251 API 21/21 + tela 390px; 251 rodada e testada no mesmo dia (21/21).
