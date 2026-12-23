# Dívidas, contas fixas, previstos, conciliação, extrato futuro, consórcio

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

## Recorrente "Deixar a pagar" + contas em aberto + aviso de repetida (03/12/2026)

Segundo relato da Tatiane: "é conta que preciso pagar todo mês e escolho em qual
banco pagar". O cron funcionava; faltava o modo certo e a conta à vista.

- **Nova transação → Recorrente**: em conta manual que não é cartão, escolhe
  "Descontar sozinho" (`lancar`, o padrão de sempre) ou "Deixar a pagar"
  (`nao_lancar`). Cartão e conta do banco não mostram a escolha (nada muda).
  O backend só aceita esses dois valores em `modo_lancamento` do `POST /transacoes`.
- ⚠️ **O lançamento criado junto com a recorrência é AMARRADO** a ela
  (`recorrencia_id` + `competencia`), só no mês corrente. Sem isso a ocorrência
  do mês aparecia "atrasada" numa conta já paga e o "Paguei" duplicaria.
- **Transações → Previstos do mês (recolhido)**: resumo "N contas fixas em aberto"
  que abre a lista, onde o "Paguei" (com escolha da conta) já existia.
- **Aviso de conta fixa repetida** (`lib/conta-fixa-repetida.ts`,
  `eval:conta-fixa-repetida`): mesmo tipo + valor + nome (sem nome: categoria).
  Só avisa. No Nova transação e no formulário de conta fixa.
- ⚠️ A trava do cron (categoria + valor no dia) continua furando com categorias
  diferentes. Não mexido.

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

## Parcelamento pago a mais: o saldo conta o VALOR pago (dez/2026)

Relato (Tatiane): 2× de R$ 193,50, pagou R$ 200 na 1ª; saldo e "próxima
parcela" seguiam R$ 193,50 (certo: R$ 187). A conta só olhava `parcelas_pagas`.

- Regra única: `sora-backend/src/services/saldoDivida.js` (porte fiel em
  `lib/saldo-divida.ts`; `eval:saldo-divida` nos dois, o do front compara com
  o backend). `saldo = restantes × parcela − Σ(pago − parcela)` dos pagamentos
  `parcela`/`antecipacao`; próxima parcela = `min(parcela, saldo)`.
- ⚠️ **Só `tipo = 'parcelamento'` manual.** Nunca com `of_id` ou
  `saldo_devedor` (saldo do banco). Empréstimo/financiamento manual também não:
  ali a diferença paga é juros/IOF. Medido em 05/12/2026: das 154 dívidas do
  Open Finance ativas, 0 mudaram; só 3 parcelamentos manuais mudaram.
- A rota `GET /dividas/:phone` (e `dividasDireto` do SSR) anexa
  `ajuste_pagamentos` em cada dívida (0 fora da regra). Usam: card, total
  devido, próxima parcela, valor padrão do "Pagar parcela", `/quitar` sem
  valor, WhatsApp (minhas dívidas, pagar, quitar, bloco do resumo).
- `/pagar` (painel e WhatsApp): parcelamento manual cujo pago cobre o total
  vira `quitada` mesmo antes de a contagem fechar.
- **Ligar qualquer lançamento ao pagamento:** `GET /dividas/debitos/:phone?q=&valor=&divida=`
  busca débitos de conta (120 dias, sem cartão/transferência/arquivada). Só
  roda quando a pessoa abre "Procurar o lançamento" no modal. A lista do
  `/conciliacao` (cara de empréstimo, alimenta as sugestões) NÃO mudou.
  Sem a migration 190 o pagamento grava sem o vínculo (`semVinculo`).

## Planilha de parcelas do banco (Breno, 13/12/2026)

Pedido: financiamento com parcela que muda todo mês (SAC); importar a lista do
banco e ir registrando os pagamentos. **Migration 224** (`divida_parcelas` +
`dividas.cronograma_em`).

- **A planilha não cria uma segunda conta.** A cada pagamento (painel ou
  WhatsApp) ela preenche `valor_parcela`, `saldo_devedor` e `proximo_vencimento`
  da dívida, que todas as telas já liam. Regra: `services/cronogramaDivida.js`
  (`eval:cronograma-divida`, com as rotas). Rotas `GET/PUT/DELETE
  /api/dividas/:id/cronograma`.
- ⚠️ Próxima = a primeira parcela **depois** de N pagas; saldo = o da última
  **até** N. Nunca `numero === N+1`: o "pula parcela" do Itaú deixa buraco.
- ⚠️ Corrigir `parcelas_pagas` na edição reposiciona pela planilha, mas só se a
  contagem MUDOU (o formulário manda o campo sempre). Trocar o dia de vencimento
  solta `proximo_vencimento` até o próximo pagamento.
- ⚠️ Nunca em dívida do Open Finance (o sync escreve as mesmas colunas).
- `cronograma_proximas` (da última paga até 24 adiante) vai junto na lista de
  dívidas e no SSR; `valorDaParcelaEm` dá o valor **daquele mês** em Previstos,
  Extrato futuro e contas do mês. Sem planilha, nada muda. A agenda consulta à
  parte (`parcelasNoPeriodo`).
- **Leitura do arquivo** (`lib/planilha-parcelas.ts`, `eval:planilha-parcelas`):
  local, sem IA. Com a situação escrita (Itaú, "Demonstrativo Descritivo de
  Crédito"), o que vem depois de "Paga/Projetada" é valor total e saldo. Outros
  bancos, Excel e CSV: colunas deduzidas, e a tela pede pra comparar. Nome, CPF
  e contrato não são lidos. `/api/importar/pdf` com `modo=tabela` usa
  `lib/pdf-tabela.ts` (página girada, células desalinhadas, até 80 páginas);
  fatura e extrato seguem como eram.
- ⚠️ Feito a partir de uma FOTO do PDF do cliente, não do arquivo. Se uma linha
  não sair certa, pedir o arquivo (ou um print da conferência).
- Importar não cria lançamento: as parcelas já pagas não viram transação.

## Saldo devedor informado pela pessoa (Breno, 10/12/2026)

Relato: financiamento imobiliário com parcela que muda (SAC); o saldo saía
"parcelas que faltam × parcela", errado. Agora a dívida MANUAL aceita o campo
**Saldo devedor hoje** (mesma coluna `saldo_devedor` do Open Finance, sem
migration nova).

- Regra: `saldoInformado` / `saldoDepoisDoPagamento` em
  `sora-backend/src/services/saldoDivida.js` (porte em `lib/saldo-divida.ts`,
  `eval:saldo-divida` compara os dois). A cada parcela paga o saldo cai na
  proporção das que faltam (`saldo × depois ÷ antes`) = amortização do SAC.
  Juros de atraso não mexem. Sem `parcelas_total`, o saldo fica como informado.
- Gravam o saldo novo: `POST /:id/pagar` e o "pagar dívida" do WhatsApp.
  Quitar (painel e WhatsApp) usa o saldo informado como valor padrão.
- ⚠️ **Open Finance não muda.** O "minhas dívidas" e o resumo do WhatsApp
  seguem com parcelas × valor nas dívidas do banco (145 delas mostram número
  diferente do painel, medido em 10/12/2026): decisão à parte, não mexida aqui.
- Formulário: a parcela agora só se preenche sozinha enquanto a pessoa não a
  digitou (antes travava em total ÷ 3 no 1º dígito de "360").
- Testes: `pagarDividaRota.eval.js` §9–10 (rota e PUT) e `saldoDivida.eval.js` §9.

## Conta fixa quinzenal / "a cada X dias" (23/12/2026) — migration 242

Pedido do dono. No formulário: Semanal · Quinzenal · Mensal / Anual · Personalizada.
Quinzenal e Personalizada gravam o MESMO: `frequencia = 'dias'` + `intervalo_dias`
(2 a 365; quinzenal = 14, "a cada 2 semanas", mesmo dia da semana).
- **Âncora = `data_inicio`** ("Próxima vez" na tela): vence nela e de X em X dias.
  Data passada ROLA pro mesmo ciclo a partir de hoje (`ancoraDoIntervalo`:
  barbeiro dia 20, de 15 em 15 → 04/01), pra não inventar ocorrência atrasada.
  `dia_vencimento` = dia do mês da âncora, só pra ordenar.
- Regra em `services/frequenciaRecorrencia.js` (`venceHoje`, `calcularDataFim`,
  `variasNoMes`, `ancoraDoIntervalo`); porte em `lib/frequencia-recorrencia.ts`
  (eval compara os dois em ~30 mil casos). Sem âncora ou intervalo NÃO dispara.
- ⚠️ **Trata como a semanal** (`variasNoMes`): sem chave por mês — sem baixa
  automática, fora do `resolvidasNoMes` e do `cobrancaDoPrevisto`; o cron
  deduplica por dia. Pagar e pular são por VEZ: ver a seção abaixo.
- ⚠️ **Não cai de camada**: se o insert/update completo falhar (242 não rodada),
  responde 409 `migration_242` em vez de gravar uma MENSAL no lugar.
- Na edição a âncora só é reenviada se a pessoa mexer na data (senão a
  ocorrência deste mês anterior a ela sumiria do histórico).
- Selects com `intervalo_dias`: rota `/api/recorrencias`, agendaFeed, aPagar/
  aReceberPeriodo, baixaPrevisao, widgetResumo (o cron usa `*`).
- Fica igual à semanal (anterior): o "📌 Ainda neste mês" do resumo do WhatsApp
  mostra "dia N".
- ✅ No ar e testada em produção 23/12 (`prod_quinzenal`, 14/14; nada lançado, contas de teste apagadas).
- **Ícone da conta fixa (mesmo dia):** vinha do tema da DESCRIÇÃO e caía no 📦
  (POLP/Supabase em Assinaturas, Cama Box em Casa e decoração). Agora
  `temaDeContaFixa` (lib/categorias.ts): categoria primeiro, descrição só se a
  categoria for genérica; logo de marca continua vencendo. Eval `tema-conta-fixa`.

## Conta fixa criada depois do dia: "começa em" (23/12/2026)

Relato do dono: conta mensal criada depois do vencimento (YouCine em 23/12, dia
22) aparecia em Transações como "venceu", sem "Marcar pago" e com "Pular
mês". O início é o dia da criação (`services/recorrencias.js`), então a 1ª
vez é no mês seguinte — o cron, Previstos e os totais (`ocorrenciasNoMes`) já
sabiam; só a LINHA do card não. Medido: 86 mensais ativas criadas em dez nesse caso.

- Decisão do dono: a conta começa no mês que vem (nenhum cálculo mudou).
- `foraDoMes(r, ym)` em `lib/frequencia-recorrencia.ts` (eval: 2.400
  combinações batem com `ocorrenciasNoMes === 0`): a linha mostra
  "começa em dd/mm" / "próxima em dd/mm" (anual de outro mês) / "encerrada",
  sem "venceu" e sem "Pular mês".

## Pagar e pular por VEZ + "Pular este mês" (23/12/2026) — sem migration

Pedido do dono: barbeiro de R$ 40 quinzenal = R$ 80 no mês; "Paguei" na 1ª tem
de deixar "R$ 40 de 80 pagos" (antes o 1º lançamento marcava o MÊS inteiro
pago e a 2ª vez sumia). E um "pular / desconsiderar este mês" à vista, sem a
Sora lançar nada.
- **Regra** (`services/vezesDoMes.js`, porte `lib/vezes-do-mes.ts`, eval de
  paridade): cada vez do mês (semanal / a cada X dias) tem estado — aberta,
  paga, lançada (pendente) ou pulada. (1) ajuste do DIA
  (`previsao_ajustes.competencia = 'YYYY-MM-DD'`, texto livre): pulado | pago
  (conectada) | valor; (2) as transações do mês (`competencia` continua o mês)
  ocupam as vezes abertas da mais antiga pra mais nova, na ordem de
  `created_at`; (3) ajuste `pulado` do MÊS leva as vezes sem pagamento.
  ⚠️ Por isso **"Paguei" quita sempre a vez mais antiga em aberto** — as telas
  só oferecem o botão nela (`vezProxima`); pular vale pra qualquer vez.
- **Rotas**: `/quitar` aceita `ocorrencia` (`quitacao.quitarVez`; conectada
  grava o pago do DIA); `/ajuste` e `DELETE /ajuste` aceitam competência de
  dia (só conta de várias vezes, só pulado/valor, dia em que a conta cai);
  `/ocorrencias` devolve `created_at` (`criadoEm`) e os ajustes de dia CRUS
  (inclusive o 'pago', que NÃO vira quitação sintética do mês);
  `GET /recorrencias` traz `vezes_no_mes` (mês corrente) pra lista e o
  "ainda vem" (`aindaVemMes` dos dois lados desconta as vezes resolvidas).
- ⚠️ **Pular apaga a previsão PENDENTE** que o cron já criou (mensal: as do
  mês; várias: a da vez, ou as do mês) — nunca a do banco nem a dividida.
  Pular mês/vez já PAGO → 409 `ja_paga`. O cron pula vez paga/lançada/pulada
  (`vezResolvida`) e o aviso antecipado também (mensal e várias); variável de
  várias vezes deduplica pelo DIA em `ultimo_previsto_ym`.
- **Telas**: Previstos → lista principal (chip "R$ 40,00 pagos" + total do mês),
  Contas do mês ("Pular" com texto; folha "Só a de dd/mm" × "O mês todo"; pagas
  uma linha por vez), Extrato (Paguei só na próxima; "Pular esta vez" e "Pular
  o mês"; pulada do mês = uma linha "o mês todo"); Transações → contas fixas
  ("R$ 40 de R$ 80 pagos", "Marcar pago dd/mm", **"Pular mês" à vista** em
  todas as contas fixas, inclusive mensais).

## Conta conectada: conta fixa é só lembrete e "Paguei" não lança (23/12/2026) — migration 241

Pedido do dono: o card "Já chegou do banco" poluía Transações e juntar duplicou
gastos dele. A causa era a Sora criar lançamento numa conta que o banco já
alimenta. A regra agora (conectada = `wallets.of_conta_id` preenchido; régua
pura em `sora-backend/src/services/contaConectada.js`):

- **"Paguei" numa conta fixa** cuja conta (a escolhida ou a da conta fixa) é
  conectada → `quitacao.pagoSemLancamento`: grava `previsao_ajustes.status =
  'pago'` (nova_data/novo_valor), apaga a previsão PENDENTE do mês (nunca
  mexeu em saldo) e **não cria transação**. Sem a 241 o CHECK recusa → 409
  `migration_241` e nada é apagado. "Sem conta" e conta manual: como antes.
- `/ocorrencias` devolve o 'pago' como **quitação sintética** (`transacaoId:
  null, semLancamento: true`) e o tira de `ajustes` (as telas leriam como
  pulado). `ocorrenciasFixas` = paga; `resolvidasNoMes` = resolvida.
  Desfazer = `DELETE /ajuste` (botão "Desfazer" em Previstos → Contas → Pagas).
- **Cron**: conta fixa em conta conectada = `nao_lancar` (só lembrete),
  qualquer modo gravado, inclusive valor variável (`modoEfetivo`). Conta
  manual em 'prever' (69 contas em 23/12) segue igual; a opção "Espero o
  banco" sumiu da tela e só aparece pra quem já a tem.
- **Lançamento à mão em conta conectada é recusado**: `POST /transacoes`
  (pago) e `/parcelado` → 409 `conta_conectada` (pendente/futuro passa);
  Nova transação bloqueia com aviso e prefere conta manual como padrão;
  WhatsApp não grava (conta citada, padrão conectada ignorada, menu só com
  manuais, "em dinheiro" → Dinheiro), nem move lançamento manual pra conta
  conectada ("última foi do X", "ABC123 conta X"), nem parcela no cartão
  conectado; "confirmar luz 243" vira o 'pago' sem lançamento.
- **Limpeza da conciliação (23/12, depois da 241):** saíram as rotas
  `GET /api/transacoes/conciliaveis`, `POST /conciliar-todos` e
  `GET /api/previstos/cobrancas`; o `/ocorrencias` não roda mais
  `sugerirBaixas` (era uma consulta a cada abertura de Previstos, e o
  `/conciliaveis`, uma a cada abertura de Transações). No front saíram
  `ConciliarBanco.tsx` (card, selo por linha, folhas), `SeletorPagamento.tsx`,
  `baixaPrecisaVincular`, o "Já lancei esse pagamento?" das contas fixas e
  a sugestão "O banco confirmou esta cobrança" do Extrato futuro (no lugar,
  "Já paguei", que chama o mesmo `quitar` do "Paguei").
- **Ficaram de propósito:** a absorção no sync (`reconciliar`/`absorverManuais`,
  que limpa as previsões antigas quando o banco traz a cobrança), a baixa
  automática opcional (`aplicarBaixaAutomatica`) e o `desfazer-quitacao`
  dela, o aviso 409 `cobranca_ja_chegou` do `ConferirCobranca` (conta fixa
  de conta MANUAL cobrada noutra conta) e o `POST /fundir` (Detetive Watson).
- Evals: `quitacao` §5/§12/§13 reescritos + §15–§17, `contaConectada`,
  `saldoContaBanco` §4b, `moedaBase` (moeda testada em cartão manual),
  front `baixa-previsto` §5 e `contas-do-mes` §8.
- **241 rodada e testada em produção (23/12, 9/9).** Decisão do dono: as 196
  previsões pendentes antigas em contas conectadas FICAM (não apagar); as 69
  manuais em 'prever' também ficam como estão.

## "Foi este pagamento?" — marcar conta fixa como paga sem contar duas vezes (15/12/2026)

> ⚠️ Substituído em conta conectada pela seção acima (23/12/2026).

Relato do dono: com Open Finance, marcar a conta fixa como paga ("sem escolher
lançamento") criava um gasto novo ao lado da cobrança que o banco **já tinha
trazido** com outro valor (Claude 110 × 113,85; Supabase 120 × 144,65). Saldo
intacto, despesa do mês em dobro. "Já chegou do banco" não pegava (exige mesmo
valor e ≤1 dia). Medido: 143 baixas manuais em grupos com banco, 51 com cobrança
provável ao lado.

- **Régua pura:** `sora-backend/src/services/cobrancaDoPrevisto.js`
  (`eval:cobranca-previsto`). Nome em comum até 40% de diferença (5% se as
  categorias se desmentem); sem nome, só valor igual ao centavo a ≤7 dias, ou
  mesma categoria específica até 10%. Janela: 20 dias antes a 15 depois.
  ⚠️ **Só pra PERGUNTAR; nunca usar em caminho automático.** Transferência e
  fatura ficam de fora.
- **Antes de criar:** `POST /previstos/quitar` com `conferir: true` responde 409
  `cobranca_ja_chegou` + `candidatas`, sem gravar nem debitar. Sem `conferir` é a
  baixa de sempre ("não foi este" e app antigo). Falha na consulta não trava.
- ⚠️ **Na tela, toda baixa sem `transacao_id` passa por `useConferirCobranca`**
  (`components/previstos/ConferirCobranca.tsx`), nunca direto por
  `api.previstos.quitar`. Devolve `false` quando a pessoa fecha a pergunta: nada
  foi gravado, a tela não pode mostrar "pago".
- **Seletor:** "Parece que foi este" no topo (`GET /previstos/cobrancas`).
- **Previsão pendente do mês não bloqueia mais o vínculo:** `vincularTransacao`
  respondia "já quitada" sem amarrar nada. Agora amarra a cobrança e depois apaga
  a pendente (só manual, `pago=false`, sem `of_tx_id`, não dividida).
- **Cobrança que chega DEPOIS com outro valor:** `GET /conciliaveis` soma os
  pares `aproximado: true` (`paresDeBaixa`), com os dois valores na tela.
  ⚠️ Fora do "juntar todas"; baixa em conta MANUAL nunca entra (já debitou).
  `/fundir` refaz a prova e passa o vínculo da conta fixa sempre.
- `ContasDoMes` mandava `conta: null` e a baixa ficava sem conta, contra o texto
  da tela: corrigido.
- Os lançamentos em dobro antigos não foram mexidos; aparecem em "Já chegou do
  banco" (últimos 92 dias) pra pessoa juntar.

## "Só a minha parte" da fatura nos Previstos (20/12/2026) — migration 233

Sugestão do Arisson: fatura de 7.700, com 2.460 da esposa e 532 da mãe; nos
previstos devia aparecer 4.708. Em Previstos → "Faturas nos previstos", cartão
com compras divididas ganha a escolha "Fatura inteira | Só a minha parte".

- Coluna `wallets.previstos_minha_parte` (por cartão, padrão `false`). Sem a 233 o
  PUT responde 400 em texto de cliente e a tela volta a escolha.
- `GET /wallets/faturas` manda `a_receber: [{pessoa, valor}]` (só quando alguém deve)
  e `previstos_minha_parte`. Quem deve quanto sai de `divisoesLista.js`, a mesma
  conta da tela "Divididos". Medido em 229 grupos: nenhum outro campo mudou.
- ⚠️ **Desconta o que FALTA receber, nunca a parte toda.** Quem já pagou mandou o
  dinheiro pra conta e ele já está no saldo; descontar de novo contaria duas vezes.
- ⚠️ **Toda soma de fatura em PREVISÃO passa por `valorNoPrevisto`**
  (`lib/parte-na-fatura.ts`, espelho de `services/parteNaFatura.js`): está dentro de
  `ainda-vem-mes`, `previstos` e `extrato-futuro`, então vale em Previstos, card da aba
  Transações, "Contas a pagar" do dashboard, Pendentes dos Relatórios e widget "Livre".
- Seguem com o valor do banco: aba Cartões, pagar fatura, relatórios de gasto, "Contas
  do mês" e o `aPagarPeriodo` do WhatsApp (a conta a pagar é a inteira).
- Evals: `eval:parte-na-fatura` (nos dois repositórios) e `eval:ainda-vem-mes-back`.
