# Transações, categorias, regras, limites, alerta de teto, datas, metas (resgate), duplicadas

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

## Limite mensal por categoria é HERDADO (dez/2026)

- Chamado: "as metas por categoria somem no mês seguinte". Cada linha mensal de
  `category_limits` vale do mês dela em diante, até outra da mesma categoria.
  Régua em `services/limites.js` (`limitesDoMes`), porte em
  `lib/limite-heranca.ts` (`eval:limites` lá, `eval:limite-heranca` aqui).
- ⚠️ **Apagar não é `delete`:** grava no mês uma linha com teto 0
  (`removerLimite`). Um `delete` faria o teto anterior voltar. Pausado
  (`ativo:false`) é herdado pausado.
- ⚠️ Herança só a partir de **2026-11** (antes, apagado não deixava rastro).
  Anual não é herdado. Na visão do ano, mês futuro mostra só o gravado nele.
- Aviso do WhatsApp: um por mês; ao avisar um teto herdado, nasce a linha do mês
  (`marcarAlertaEnviado`). Sem migration.
- ⚠️ Nunca filtrar `mes_referencia` mensal direto: usar `buscarLimitesDoMes`.

## Dividir lançamento em categorias (rateio) × chave única do banco (03/12/2026)

Relato (Breno): dividir um pix de novembro → `duplicate key value violates
unique constraint "uq_transacoes_of_tx"`.

- Rota `POST /api/transacoes/:id/rateio` (+ `/rateio/:grupo/desfazer`), regra
  pura em `services/rateio.js` (`eval:rateio`). Insere as partes ANTES de apagar
  a original (nunca o contrário: sem transação no Supabase, é o que evita perder
  o lançamento).
- ⚠️ `of_tx_id` (069) e `pluggy_tx_id` (054) têm índice ÚNICO, e a 1ª parte
  herda a chave. Com a original ainda viva, o insert batia no índice: **nenhum
  lançamento vindo do banco podia ser dividido** (nem juntado de volta).
- Correção (backend 0800624): `soltarChavesUnicas` tira a chave da linha que sai
  logo antes do insert; toda falha depois disso devolve a chave antes de
  responder (sem ela o sync reimportaria = valor em dobro). `fitid` não é único.
- ⚠️ **Migration 152 (`rateio_origem`) NÃO rodada** (medido em 03/12). O retry
  tirava as duas colunas de rótulo, inclusive a `rateio_grupo` (151, que existe),
  e o "voltar ao normal" dava 404 pra TODA divisão. Agora `inserirRateio` tira
  só a coluna que falta (backend 5bcbcdb). Rodar a 152 devolve a categoria
  original no desfazer; sem ela, vale a categoria da maior parte, com aviso.
  ⚠️ E sem ela a linha unificada ganha `id_curto` NOVO (329206c): o da parte
  ainda viva batia no `transacoes_id_curto_key`, também ÚNICO.
- Teste em produção: `teste_rateio.js` (scratchpad) cria um lançamento com chave
  falsa na conta de testes, divide, junta e apaga.

## Transferência entre contas tem DUAS pontas (Tiago, 07/12/2026)

- É UMA linha (`tipo: 'Transferência'`) na conta de origem, com a rota em `observacao` ("A → B"). Regra única em `services/transferenciaConta.js`; espelho de leitura em `lib/transferencia-conta.ts` (os dois têm `eval:transferencia-conta`).
- O extrato da conta e o filtro por conta em Transações mostram a entrada no destino. ⚠️ Menos em conta do Open Finance: o banco já traz a dele.
- ⚠️ Excluir estornava como receita: tirava DE NOVO da origem e não mexia no destino. Agora excluir e editar (valor, conta) ajustam as duas. Saldos que ficaram errados antes não foram corrigidos.
- ⚠️ A rota acha o destino: editar a descrição vira nota ("A → B · nota") e renomear conta atualiza a rota. Em 07/12, 25 de 226 tinham destino que não existe mais; nelas só a origem é devolvida.

## Importar extrato × saldo, e o CSV (Tiago, 07/12/2026)

- O saldo digitado na conta é o de HOJE (o campo se chamava "Saldo inicial"). Importar não mexe nele por padrão; a revisão pergunta, e "Passa para X" manda `somar_saldo` (saldo + entradas − saídas, só do que entrou agora). Cartão e conta do Open Finance não perguntam.
- ⚠️ Migration 215 (`transacoes.fora_do_saldo`): importado que não somou. Excluir, editar ou dividir não mexe no saldo. Antes, excluir estornava o que nunca tinha somado.
- CSV: `lib/csv-transacoes.ts` é o único (Transações e Configurações): ";" e vírgula nos centavos. ⚠️ Configurações lê em páginas de 1.000 com `estavel: 1`; pedir 5.000 trazia só 1.000.
- `eval:saldo-importacao` (backend) e `eval:csv-transacoes`.

## Mesma categoria com e sem emoji (Cleiton, 16/12/2026) — sem migration

`transacoes.categoria` é texto livre. "Nova transação" gravava "🛍️ Compras";
WhatsApp, importação e banco gravam "Compras". Medido: 92 de 278 grupos, 3.839
linhas com as duas grafias. Nos relatórios eram duas linhas, e a aba Categorias
e os limites de Relatórios liam só uma delas (mostravam MENOS do que se gastou).
- Agrupar/comparar SEMPRE pela chave: `services/porCategoria.js` (backend) e
  `lib/por-categoria.ts` (porte fiel; `eval:por-categoria` nos dois).
- `POST /transacoes` e `/parcelado` gravam sem emoji (`categoriaParaGravar`).
  As linhas antigas não foram alteradas: a leitura já soma junto.
- ⚠️ **"🔄 Transferências" é exceção e fica com emoji:** sem ele a linha SAI dos
  totais. Por isso quem limpa é só o servidor, não o formulário.
- ⚠️ Não bloquear nome repetido ao criar categoria: nomes iguais sob pais
  diferentes são permitidos (migration 087, 48 grupos usam).
- A baixa da conta fixa do dia (`jaLancadoHoje`) reconhece a outra grafia.

## Divisão da renda em potes (Fernando, 21/12/2026) — migration 234

Aba **Limites → "Pela renda"** (só no modo Mensal). A pessoa divide a renda do
mês em potes ("50% gastos do mês, 15% viagem, 20% investimentos…") e vê quanto
usou de cada um. É só um plano por cima dos lançamentos: não muda saldo,
limite, fatura nem relatório.

- **Regras e cálculo:** `sora-backend/src/services/divisaoRenda.js` (cabeçalho
  explica as 5 regras) + `evals/divisaoRenda.eval.js` (`npm run eval:divisao-renda`).
  O painel não recalcula: `lib/divisao-renda.ts` só tem modelos, cores e o
  "faltam X%" do editor.
- **Renda automática** = receitas do mês (`calcularResumo`, o número do
  dashboard) + receitas fixas que ainda vêm (`previstosRestantesDoMes`, a conta
  dos Previstos, lida por `widgetResumo.lerRecorrenciasAtivas`). Ou valor fixo.
- **Qual pote recebe o gasto:** o nome mais específico vence (Viagem no pote
  Viagem, o resto do Lazer onde estiver Lazer) → pote "recebe o resto" → "fora
  dos potes" (a tela mostra). Categoria em dois potes é recusada ao salvar.
- **Pote de guardar** mede os aportes: categorias `Investimentos` e `Metas`
  são as que `routes/investimentos.js` e `routes/metas.js` gravam.
- ⚠️ **Alerta 80%/100%** roda dentro do `verificarLimite` (os 3 caminhos de
  gasto), com o MESMO `divisaoDoMes` da tela, template `limite_atingido`
  (alvo "Nome (divisão da renda)"). Dedup em `alertas_enviados` por mês.
  Cache em memória de "grupo sem plano" (10 min) pra não pagar uma ida ao banco
  por lançamento de quem não usa; salvar/apagar limpa o cache.
- ⚠️ As rotas `PUT/DELETE /api/limites/renda` ficam ANTES do `DELETE /:id`.

- **Card Limites do painel (Cesar, 28/12/2026):** troca "Categorias / Pela renda"
  no topo do card, só pra quem tem divisão; a escolha fica no aparelho
  (`sora:painel:limites-modo`). Sem escolha, mostra os tetos se houver, senão os
  potes. Mesma rota e chave da aba (`chave.limitesRenda`), então os números
  batem. "Ver tudo" leva a `/limites-de-gastos?aba=renda` (a página lê `?aba=`).
  ⚠️ A rota da renda é sempre do mês ATUAL: o card diz "Renda de <mês>".
## Itens do orçamento da meta (Fernando, 21/12/2026) — migration 235

"Meta Viagem: hospedagem, refeições, lazer, cada um com valor, e no final o
orçamento geral." `metas.itens` (jsonb `[{id, nome, valor}]`). **Com itens, o
valor da meta É a soma**: o backend recalcula `valor_objetivo` no POST/PUT
(`services/itensMeta.js`, eval `npm run eval:itens-meta`); o modal só mostra a
prévia e deixa o campo "Meta" somente leitura. A barrinha de cada item no
cartão é o PESO no orçamento, não progresso.
- ⚠️ A tela só manda `itens` quando há itens (ou havia, pra limpar): meta sem
  itens não depende da 235. Sem a coluna, salvar COM itens dá 400 amigável.
- O resto do pedido já existia: aporte com "Descontar do saldo de uma conta"
  (transferir da conta) ou desligado (só registra = "depósito simbólico"); o
  texto do desligado agora aparece (`ContaDebitoSelect.ajudaDesligado`). Conta
  em espécie = tipo `Dinheiro`, exibido como "Dinheiro (espécie)" (valor
  gravado não mudou).


## "Importar via OFX" do Open Finance abre a importação (24/12/2026, Antonio)

O botão "Importar via OFX" da tela de Open Finance (e o link "importar o extrato (OFX)" das dúvidas) levava a `/contas-bancarias`, que não tem importação: o cliente caía em Contas sem onde escolher o arquivo. Agora vão a `/transacoes?importar=ofx`, e `TransacoesClient` abre o `ImportarModal` direto (aceita `ofx`, `csv`, `pdf`; respeita o plano; abre uma vez e tira o parâmetro da URL). ⚠️ Lido num efeito, não no valor inicial do `useState` (hydration mismatch), com `setTimeout` por causa do lint `set-state-in-effect`.

## Categoria excluída não deixava recriar (25/12/2026, Cesar)

- **Relato:** excluiu as categorias para recriar e nenhuma criava ("já existe"). O "Restaurar padrão" também não resolvia.
- **Causa:** o DELETE só marca `ativa = false`. O índice `categorias_grupo_pai_nome_uidx` (087) é `(grupo, coalesce(pai, grupo), lower(btrim(nome)))` e vale também para as excluídas. As funções `criar_cat_v4`/`criar_sub_v4` achavam a excluída e pulavam. Medido: 6.193 excluídas em 173 grupos.
- ⚠️ A unique **não** é `(grupo_id, nome)` desde a 087: o mesmo nome pode existir sob pais diferentes (1.429 casos na base).
- **Agora:**
  - `POST /api/categorias`, em conflito, procura a excluída com a mesma chave do índice (mesmo pai, `ilike` sem curinga) e a reativa, com o mesmo id e o ícone, a cor e o tipo pedidos. Ativa de verdade continua 409.
  - **Migration 246:** `restaurar_categorias_padrao` liga `sora.reativar_categorias` na transação; só então as duas funções reativam. Grupo novo e os outros chamadores não mudam. Sem a 246, a rota cai na `criar_categorias_padrao` de antes.
- Testado em produção (conta comercial): recriar categoria e subcategoria.
