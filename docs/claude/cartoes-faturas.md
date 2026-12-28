# Cartões e faturas: ciclo, valor, pagamento, parcelas, atraso, limite, divisão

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
  "Outros", e o "PAGTO.BOLETO" da Caixa virando Reembolso). **Corrigido em 14/12/2026**
  (ver "Relato do Breno de 14/12/2026", no fim deste arquivo).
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
  ⚠️ **SUBSTITUÍDO em 16/12/2026:** agora vale pra TODA compra de cartão; ver
  "Compra no cartão nunca é Paga: está numa fatura".
- Usada na linha, no filtro de status, no quadro Pendentes e no CSV da aba
  Transações, e nos "Recentes" do dashboard. Relatórios já tirava cartão.
- ⚠️ Achado do eval, NÃO corrigido: no cálculo canônico do ciclo
  (`cicloFatura`/`ciclo-fatura`), cartão que fecha 28 e vence 29–31 (ou fecha
  30 e vence 31) tem, em mês curto, DOIS ciclos seguidos com a mesma
  competência — `cicloPorCompetencia` devolve o outro.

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

## Gasto de CONTA dividido (06/12/2026) — migration 211

Sugestão do Arisson: "boleto de R$ 522 meio a meio com a esposa; quando ela
pagar, o crédito aparece na conta". Mesma máquina da 206, estendida:

- `motivoNaoDivide` (backend) e o **espelho** em `lib/divisao.ts` (o
  `eval:divisao` compara 91 combinações) liberam gasto de conta. ⚠️ Duas
  travas, porque a Sora pode APAGAR a linha manual ao juntá-la com a do banco
  (`fusaoDuplicada.planoFusao`), e a divisão e os acertos iriam junto:
  gasto **pendente** (previsto) e gasto **manual numa conta do banco**.
  Cartão continua como antes.
- O acerto do gasto mora no próprio gasto: `divisoes_acertos.gasto_id`
  (CHECK: fatura OU gasto, nunca os dois). `GET /acertos?gasto_id=`;
  `POST /acertos {gasto_id, …}` com as formas conta/vincular/registro. Na forma
  "conta", o reembolso é lançado como `Reembolso` com `transferencia: true`,
  com a descrição "Parte de X · <gasto>".
- Tela: menu da linha → "Dividir" abre o `DividirCompraModal`, que no gasto de
  conta mostra quanto falta, "Cobrar no WhatsApp", "Já pagou"
  (`RegistrarAcerto`, exportado de `DivisoesDaFatura`, sem a opção "Direto na
  fatura") e "Desfazer". A Nova transação divide gasto de conta manual, pago,
  com data de hoje ou passada, que não seja conta fixa.
- ⚠️ "Tirar a divisão" de um gasto com pagamento registrado responde **409**:
  o acerto ficaria solto. Primeiro é preciso desfazer o pagamento.
- Sem a 211: dividir funciona; o bloco de pagamento some (`liberado: false`) e
  o POST responde 503 ANTES de lançar qualquer dinheiro.
- ⚠️ **Não feito:** o reprocesso do agregador (`dedupReprocesso`) apaga a cópia
  velha do banco sem levar `dividida_com`/acertos. Esse risco já existia no
  cartão.

## CONTA FIXA dividida (06/12/2026) — migration 212

A conta fixa guarda a divisão (`recorrencias.dividida_com`, `divisao_modo`,
`divisao_valor`, `divisao_desde`), e os lançamentos dela saem divididos.

- ⚠️ **NENHUM caminho que lança conta fixa foi mexido** (JOB 1, "paguei",
  baixa automática, vínculo na criação, fusão). O **JOB 1W**
  (`services/divisaoFixa.js`, a cada 15 min, separado do JOB 1) acha os
  lançamentos pelo vínculo `recorrencia_id + competencia`, que todos esses
  caminhos já gravam, e divide. Falhar ali nunca impede um lançamento.
- Regras (`node evals/divisaoFixa.eval.js`):
  - vale de `divisao_desde` (o mês em que foi ligada) em diante;
  - cada lançamento passa UMA vez (`transacoes.divisao_fixa_aplicada`): quem
    tira a divisão de um mês não a vê voltar;
  - lançamento já dividido à mão é respeitado;
  - pendente e manual em conta do banco esperam SEM marcar: entram quando
    forem pagos, ou quando o lançamento do banco herdar o vínculo na fusão;
  - valor fixo maior que a conta daquele mês: não divide, só marca;
  - o update tem trava de corrida (`is dividida_com null`).
- Tela: o bloco "Dividir com alguém" fica no `FormRecorrencia`, só para gasto
  fixo, não único, na moeda do grupo e com a 212 rodada. Salvar a conta fixa
  continua igual; a divisão vai depois, por
  `PUT /api/divisoes/recorrencia/:id`, que divide na hora o lançamento deste
  mês. A rota da conta fixa (`routes/recorrencias.js`) não foi tocada.
  Salvar a MESMA divisão não move o `desde`.
- Sem a 212: o job não acha as colunas e não faz nada; o GET responde
  `liberado: false` e o bloco some.
- ⚠️ Editar o VALOR de um lançamento já dividido não recalcula a parte (vale
  para qualquer divisão, inclusive a do cartão). Conta de valor variável nasce
  pendente e só é dividida depois de confirmada, já com o valor real.

## Transações → "Divididos": quem te deve, tudo junto (12/12/2026) — sem migration

Sugestão do Arisson: ver e cobrar de uma vez tudo o que dividiu com a mesma
pessoa. Terceira opção ao lado de "Por mês | Por fatura"; só aparece pra quem já
dividiu algo (`GET /api/divisoes/pessoas`). Nenhum total do app muda.

- **Servidor:** `services/divisoesLista.js` (leitura: `GET /api/divisoes/lista`) e
  `services/divisaoPagamento.js` (a gravação, usada também por `POST /acertos`).
  Gasto de conta = 1 item (`g:<id>`); compras do cartão = 1 item **por fatura**
  (`f:<cartao>:<competência>`), porque o acerto é da fatura. Parcela de fatura
  futura fica separada, desmarcada e fora do "te deve".
- **Um pagamento pra vários** (`POST /pagamento`): abate do mais antigo pro mais
  novo e grava N acertos com o MESMO `transacao_id` (uma entrada só no saldo).
  A tela manda o total que viu (`esperado`); se mudou, **409 `codigo:'mudou'`**.
- ⚠️ **Desfazer um desfaz todos:** por `transacao_id` nas formas conta/vincular, e
  por `created_at` + pessoa no "só registro" (`?lote=1`, só esta tela manda).
  O detalhe da fatura e o do gasto avisam pelo campo `junto`.
- ⚠️ **A fatura de cada compra** usa a régua do detalhe do cartão, comparada em
  `eval:divisao` (50 mil casos). Única diferença, de propósito: com a fatura de
  hoje agrupada pelo vínculo do banco, o detalhe pode mostrar a mesma compra em
  duas faturas ou em nenhuma; na lista cada compra cai em UMA só.
- ⚠️ **Risco que já existia:** se o agregador reprocessar o Pix vinculado (id
  novo), os acertos dele somem junto (`ON DELETE CASCADE`) e a dívida volta.
- **Tela:** `components/divisao/LancamentosDivididos.tsx`. Evals:
  `eval:divisoes-lista` (backend) e `eval:divisao` (painel).
- **Testado em produção** com a conta de testes em 12/12 (API 30/30, com as três formas de pagar e desfazer;
  navegador com "na conta" e "só registro"), saldos conferidos antes e depois.

## Cartão de conexão encerrada: "Usar este cartão manualmente" (14/12/2026)

Dúvida do Breno (cancelar o Open Finance e seguir importando). A conta já tinha
essa saída; o cartão ficava congelado pra sempre: **66 cartões em 31 grupos**.

- Mesma rota da conta: `POST /api/wallets/:id/soltar`, regra em
  `services/soltarCarteira.js` (`eval:soltar-carteira` §8). No cartão zera também
  `of_limite_usado` e grava `of_solto_em` (migration 229).
- ⚠️ **`of_solto_em` é a linha de corte das faturas** (`venceuComOBanco`): a que
  venceu antes dela nunca vira atraso, aviso do JOB 1L nem rolagem. Sem o corte,
  medido: 33 dos 66 cartões ganhariam 51 atrasos falsos.
- ⚠️ **Fatura que o banco FECHOU segue com o valor do banco** depois de solto
  (`valorExibido` lê `of_faturas` quando `of_solto_em` não é null). Conta de cartão
  manual que precise respeitar isso usa `faturaVista.statusDoManual`, não
  `statusFatura` direto.
- Parcelas previstas do sync não entram mais no cartão solto (a fatura importada
  traz a mesma parcela como lançamento).
- Reconectar o banco depois cria OUTRO cartão (igual à conta); a confirmação avisa.

## Relato do Breno de 14/12/2026 — estorno "fora" da fatura, edição desfeita, MP no limite usado

Quatro queixas (Mercado Pago e PicPay). O que era e o que mudou:

- **"A soma dos lançamentos abaixo é R$ 0,00" com R$ 370,92 de compras.** O
  pagamento da fatura (R$ 1.240,34) tinha a categoria que o cliente criou
  ("Pagamento Cartão de Credito") e `valorNaFatura` o contava como ESTORNO.
  Agora o pagamento também é reconhecido pela DESCRIÇÃO do banco
  (`ehPagamentoDeFatura` / `ehPagamentoPelaDescricao` em `valorFatura.js`, com o
  `RE_PAGAMENTO` que morava em `marcaDoBanco.js`; porte em `lib/valor-fatura.ts`,
  `npm run eval:valor-fatura` nos dois repos — o do painel compara 12 mil casos
  com o servidor). ⚠️ **Na soma, a descrição só vale em linha COM `of_tx_id`**:
  é a mesma que `registrarPagamentosDoOF` passa a registrar em
  `pagamentos_fatura` (sai da soma E entra como pago). Sem isso, medido: um
  cartão MANUAL com "PAGTO.BOLETO" importado de OFX ia de R$ 1.828 pra
  R$ 9.875 em aberto. ⚠️ Quem busca linha pra somar fatura precisa pedir
  `observacao` e `of_tx_id`.
  - **Medido antes de subir** (valor de TELA, `statusFatura` + `valorExibido`;
    9 cartões com 47 linhas assim, 7 grupos, 72 faturas jul/26–fev/27): 13
    mudam. 10 são faturas PUBLICADAS pelo banco que apareciam em aberto e
    passam a quitadas (Caixa ×4, BB ×2, Santander, PicPay ×2) — 34 pagamentos,
    R$ 125 mil, entram em `pagamentos_fatura` no sync seguinte. Santander SX de
    nov: R$ 4.054,36 (o limite usado) → R$ 901,48 (a trava
    `simuladoEhOLimiteUsado` voltou a funcionar: a soma do ciclo deixou de ser
    zerada pelo pagamento). Efeito colateral aceito: o mesmo Santander em
    ago/2026 vai de R$ 0 pra R$ 1.269,78 em aberto (fatura velha, sem
    publicação; o pagamento caiu na competência de jul pela data).
- **Estorno rotulado "Transferência".** Ele já abatia a soma; a lista é que não
  dizia. Na aba Transações, crédito em cartão que desconta da fatura aparece
  verde com "Abate a fatura" (`abateFatura` na `TransactionRow`, mesma regra
  da soma), e o resumo da fatura diz "já descontados R$ X de estornos e créditos".
- **"Editei a data e o Open Finance desfez".** `reconciliarParcelas` regrava a
  data de toda parcela 2ª em diante. Agora mudar a DATA de uma linha do banco
  (painel ou WhatsApp) liga `data_travada` (`services/dataTravada.js`, usado no
  PUT de `/api/transacoes/:id` e no `alterarTx`), que a reconciliação já
  respeitava. `npm run eval:data-travada`.
- **MP com a fatura de jan = R$ 618,34 (o limite usado, com fev–mai).** A
  marcação do emissor (`of_bill_forecast`) era gravada uma vez e nunca mais:
  uma corrida de R$ 31,00 nasceu marcada pra dez e o banco a passou pra jan, e
  o MP remarcou as parcelas de uma compra. Com isso "aberta + depois" não batia
  com o `used_amount` e a fatura conferida (`marcaDoBanco`) não valia.
  `backfillBillForecast` agora ACOMPANHA o banco (atualiza quando muda). Medido
  nos 86 cartões com conexão viva (marcação gravada × a da API, mesma regra):
  só 2 mudam, os dois Mercado Pago que mostravam o limite usado — o do relato
  618,34 → **322,79** (o que o cliente montou à mão conferindo com o app) e
  outro 1.539,54 → 1.500,04. Nenhuma conferência existente se perde (3 → 5).
  ⚠️ O cliente tinha apagado as 5 parcelas (27,26) de uma compra CANCELADA que
  o MP segue listando; sem isso a soma não bateria com o limite.
- **"PicPay sem sincronizar desde 10/12".** O sync rodava (Polp: último em
  14/12 às 21h18). O PicPay é que não tinha mandado nada depois de 10/12 — ele
  lança a compra com 1–3 dias de atraso, e houve fim de semana. Não é nosso.

## Compras parceladas do cartão (15/12/2026) — pedido do Heraldo, sem migration

Seção no detalhe do cartão: quanto falta de cada compra e quanto de parcela cai
em cada fatura. `services/comprasParceladas.js` (servidor),
`components/cartoes/ComprasParceladas.tsx`, rota
`GET /api/wallets/compras-parceladas/:phone?cartao_id=`.

- ⚠️ **Não tem regra própria de "em que fatura cai".** Usa `linhasDoCiclo`
  (`faturaRollover.js`), a MESMA escolha da soma da fatura. Medido em 556
  cartões: mês a mês a lista é igual ao que a fatura soma; nada some nem dobra.
- ⚠️ **`parcela_grupo` não identifica a compra sozinho.** O Itaú manda cada
  parcela com a SUA data, então cada uma ganha um grupo: uma compra em 12x virava
  12 (2.191 → 1.651 compras depois de `juntarPedacos`). E compras IGUAIS no mesmo
  dia dividem o grupo: viram vagas separadas.
- A 1ª fatura da conta é a atual, ou a seguinte se ela já está quitada.
- `sem_data` = parcelas que o "N de M" diz existirem e ninguém informou. Vão
  avisadas em texto, **fora** do total.
- Anuidade do banco fica fora da lista (é tarifa), mas segue na soma da fatura.

### Três erros das faturas que vêm, achados na medição

1. **Ciclo ABERTO empurrava linha pra fora** (`separarEmpurradas`): parcela sem
   `of_bill_post_date` sumia da fatura dela e não entrava em nenhuma. 27 faturas
   de 10 cartões; nenhuma já fechada.
2. **Anuidade tratada como compra em 12x** (`services/anuidade.js`): o banco cobra
   uma por mês, com a data do mês. A 8/12 de setembro ia pra abril, e cada cobrança
   era projetada como um 12x novo (413 linhas de `of_parcelas_previstas`). O sync
   devolve a data certa ao que ainda está na janela de 90 dias; o mais antigo
   precisa de correção à parte. ⚠️ "Oab anuidade" e anuidade digitada NÃO entram.
3. **Limite usado como valor da fatura** (`simuladoEhOLimiteUsado`): logo depois do
   fechamento, sem compra nova, a trava não agia. Agora também age quando há
   parcela de fatura SEGUINTE cabendo no usado (caso: 529,15 + 6.631,55 =
   7.160,70, o "valor" que aparecia).

**Limpeza dos dados antigos (15/12, aprovada pelo dono):** 29 anuidades
lançadas no mês errado (fora da janela de 90 dias do sync) foram para a data da
cobrança, e 104 previsões que repetiam transações foram apagadas. 67 faturas
mudaram em 16 cartões; as abertas e futuras só diminuíram. Cópia do que havia
antes: `Sora/backup-limpeza-2026-12-15/antes.json` (fora dos repositórios).
⚠️ Anuidades dentro dos 90 dias o próprio sync corrige; as de cartão com a
conexão parada só mudam quando o cliente reconectar.

Evals: `eval:compras-parceladas`, `eval:anuidade-fatura-aberta`.

## Compra no cartão nunca é "Paga": está numa fatura (Cleiton, 16/12/2026)

Três relatos do mesmo cliente. Origem e correção de cada um (sem migration,
nenhum dado alterado: só leitura e gravação nova).

**1. "Importei a fatura e não apareceram todas; lá dá 2.558, na fatura 5.060."**
As linhas entraram, com a data da COMPRA; a lista mostra o mês aberto e a fatura
reúne outro período. Sem achar, ele digitou tudo de novo e a fatura dobrou.
- O aviso de importação diz em que fatura/mês ficou e leva até lá
  (`lib/resumo-importacao.ts`, `eval:resumo-importacao`).
- Filtrou UM cartão em "Por mês": faixa com o período da fatura + "Ver a fatura".
- Busca: "“termo” também aparece em: novembro (1)" (`BuscaOutrosMeses.tsx`,
  `GET /transacoes/:phone?busca=`, todos os meses).

**2. "Lancei no cartão com a fatura aberta e saiu Pago."** Toda compra é gravada
`pago: true`, e a regra de nov/2026 só valia pra parcela.
- `lib/situacao-transacao.ts`: compra de cartão → "Fatura de dez". Exceções:
  parcela futura com `pago = true` (antecipada) = "Pago"; `pago = false` sem
  parcela que seja futura, recorrente ou `[Previsto]` = "Pendente". Cartão sem
  fechamento = "Na fatura", sem inventar mês.
- ⚠️ O `pago` da linha continua sem mudar, e `valorFatura` o ignora.
- Editar: o "Pago" vira "Entra na fatura de X. Quem fica paga é a fatura".
- ⚠️ "Antecipar" contava qualquer `pago = false`, até compra comum marcada à
  mão: debitaria a conta por algo que a fatura também cobra. Agora só
  `parcelaAntecipavel`.
- Conferido na base: rótulo × lista "Por fatura", 12.881 de 12.881 iguais.

**3. Categoria em dobro:** ver "Mesma categoria com e sem emoji" em
transacoes-categorias.md.

⚠️ Testar a aba Transações no navegador com `textContent`: as linhas têm
`content-visibility: auto` e `innerText` não devolve as que estão fora da tela.

## Gráfico "Faturas" da aba Cartões (Breno, 17/12/2026) — sem migration

"O gráfico das faturas não corresponde ao valor." Ele somava as compras baixadas
no navegador; o card mostra o valor do servidor. Faltavam as parcelas previstas do
banco e as do mês seguinte, e a fatura fechada saía diferente da publicada.
Medido (574 cartões, 227 grupos): manual batia nas passadas (404/404) e errava a
atual em 22; conectado errava ~2 em 3 barras.
- Fonte: `GET /api/wallets/faturas/:phone/historico?de=&ate=`
  (`services/historicoFaturas.js`, `eval:historico-faturas`) — é o `valorExibido`;
  4.018 faturas iguais à rota de faturas. Substituiu 7 listas de transações.
- Painel: `lib/grafico-faturas.ts` (`eval:grafico-faturas`) +
  `components/cartoes/GraficoFaturas.tsx`. Passada = total da fatura; em curso e
  futura = o que FALTA (o número do card e do topo).
- ⚠️ Fatura FECHADA pode ser menor que o pago (Nubank, MP, PicPay descontam o que
  foi pago antes de fechar; pode fechar em R$ 0,00). É o valor do banco, e a tela
  explica. Não somar o "pago antes" por conta própria: há emissor que manda o
  pagamento em dobro (ver `abatimentosDoCiclo`).
- O seletor usa a competência dos cartões (dizia o mês do calendário); com cartões
  em meses diferentes o rótulo é "Dez/Jan".

## Quadros da visão "Por fatura" e "Adicionar cartão" sem conta (Breno, 17/12/2026)

- **Estornos nos quadros.** Em Transações → Por fatura, o quadro "Receitas"
  dizia R$ 0,00 com dois reembolsos abatendo a fatura (401,92 − 79,13 = 322,79).
  Agora, só nessa visão, os quadros são **"Estornos e créditos"** e **"Compras"**
  (`partesDaFatura` em `lib/valor-fatura.ts`, a mesma régua da soma), e o filtro
  e o total filtrado usam os mesmos nomes. ⚠️ Estorno segue **fora** de receita
  no dashboard, nos relatórios e na visão Por mês. Não mudou nenhum cálculo.
- **Conta deixou de ser obrigatória no "Adicionar cartão".** Ela só servia pra
  sugerir o nome (nada era gravado ligando as duas). Opção padrão "Loja ou
  outro"; trocar de conta não apaga mais o nome digitado. No onboarding dá pra
  cadastrar cartão sem ter conta.
- ⚠️ **Nome repetido atualizava a carteira antiga** (upsert por `grupo_id,nome`):
  um cartão chamado "Nubank" transformava a conta "Nubank" em Crédito. A tela
  avisa e manda `novo: true`; o servidor recusa com 409 (`services/nomeConta.js`,
  porte `lib/nome-conta.ts`, `eval:nome-conta` nos dois repos). Sem `novo`, o
  POST segue como antes: é assim que a criação de CONTA ainda funciona.

## Parcela "já paga" ao lançar deixa a fatura vencida paga (Antonio, 25/12/2026) — migration 247

- ⚠️ No cartão, `pago` da parcela é "já caiu na fatura" (aumenta a dívida do cartão), **não** "fatura paga". Quem quita é `pagamentos_fatura`; o `/parcelado` não gravava nada lá, e compra antiga lançada num cartão novo deixava as faturas vencidas "Atrasadas" + aviso de vencida no WhatsApp.
- Agora o `/parcelado` grava um pagamento por parcela marcada como paga **em fatura que já venceu** (antes de hoje), com o valor da parcela, `transacao_id` null, `data` = vencimento, sem mexer em saldo (`services/parcelaPagaAoLancar.js`). Só cartão manual, na moeda do grupo, com dia de vencimento.
- O pagamento fica preso à parcela (`parcela_tx_id`, on delete cascade): excluir a compra por qualquer caminho apaga junto. Editar a parcela (PUT e `alterarTx` do WhatsApp) chama `sincronizarParcela`: acompanha valor/fatura ou sai; edição nunca cria.
- O aviso de atraso das 9h e o selo da fatura (`situacaoDaFatura`, `antesDoCartao`) ignoram fatura que terminou antes de o cartão existir, a mesma parada de `faturasAtrasadas`.
- A tela da fatura (`DetalhesCartaoModal`) tem "Pagar fatura de <mês>" quando ela está vencida ou é a atual (cartão manual, moeda do grupo); a lista de pagamentos mostra "parcela marcada como paga" (`da_parcela`).
- Medido em 25/12: 136 faturas antigas, em 20 grupos, têm parcelas pagas lançadas depois do vencimento e nenhum pagamento. **Não foram mexidas** (só lançamentos novos). Trava: `eval:parcela-paga-ao-lancar`.

## Parcela mostra a data da COMPRA (Arisson, 26/12/2026) — sem migration

- A parcela N fica gravada com `data` = compra + (N−1) meses: é ela que decide a fatura e **não muda**. Na fatura (`DetalhesCartaoModal`) e em Transações aparece também "compra 20/12" (`data_compra`).
- `data_compra` sai da parcela 1 do mesmo `parcela_grupo` (`services/dataDaCompra.js`, porte em `lib/data-da-compra.ts`, ligado no GET `/api/transacoes/:phone` e no SSR `transacoesDireto`). Sem a parcela 1: volta N−1 meses, só com dia ≤ 28 (31/01 + 1 mês vira 03/03 no JS). Parcela 1 não ganha o campo.
- Open Finance: o sync não guarda a data crua da compra; só aparece quando a parcela 1 está no banco. Trava: `eval:data-da-compra` (18 casos, paridade com o backend).

## Trocar fechamento/vencimento não mexe nas faturas antigas (Arisson, 26/12/2026) — migration 250

- Antes, TODA fatura era recalculada com os dias de hoje do cartão. Agora `wallets.ciclos_anteriores` = `[{ate, desde, fechamento, vencimento}]`: os dias que valeram até o fechamento `ate`. A rota `PUT /api/wallets/:id` grava (`historicoAoTrocar`) quando os dias mudam, **só em cartão manual** e só se havia compra até `ate`. `ate` = último fechamento ANTES de hoje (a fatura que fecha hoje já pega os dias novos); `desde` = dia da troca.
- A conta (`regimesDo`/`ciclosComHistorico` em `services/cicloFatura.js`, porte fiel em `lib/ciclo-fatura.ts`) só roda em cartão com histórico. Sem histórico, os caminhos antigos ficam intactos. Ela passa por `cicloPorCompetencia`, `competenciaAtual`, `competenciaVizinha` e `competenciaDoDiaComHistorico` (este último é usado por `divisoesLista.js` e `competenciaDaData`).
- Transição: a fatura que abre depois de `ate` vai até o 1º fechamento novo que cai a partir de `desde`. ⚠️ **Competência é única.** O fechamento mais novo que venceria no mesmo mês do anterior é absorvido. Arisson (fecha 25/vence 1 → 29/5, em 26/12): 26/11–25/12 vence 01/01 (igual), 26/12–29/01 vence 05/02.
- ⚠️ Defeito antigo, não mexido: "fecha 30, vence 31" já repete o mês (fevereiro). São 7 cartões manuais em 585 (medido em 26/12).
- Trava: `eval:ciclo-historico` (144 mil conferências; 3 mutações pegas) + caso 10 de `eval:ciclo` (10 mil faturas TS × JS).
- 250 rodada e testada em produção 26/12 (19/19, cartão de teste apagado). As 18 leituras de wallets que escolhem colunas trazem `ciclos_anteriores` (fora `copiarGrupo.js`); leitura nova de cartão que calcule fatura precisa dela. A tela de editar o cartão avisa que as faturas fechadas não mudam.

## Trocar o fechamento não junta duas parcelas na mesma fatura (Arisson, 28/12/2026) — sem migration

- A parcela N fica gravada na data da compra + (N−1) meses. A fatura de transição mais longa (25 → 29: 25/12 a 28/01) pegava duas datas. Com os dados dele, a troca deixava 8 faturas com duas parcelas da mesma compra.
- `services/parcelasNaFatura.js`: no `PUT /api/wallets/:id`, quando os dias de um cartão MANUAL mudam, as parcelas das faturas abertas e futuras **mantêm a distância em faturas que tinham com os dias antigos** (`planoDeParcelas(novo, parcelas, hoje, antes)`). A referência é a última parcela numa fatura já fechada, ou a 1ª. A parcela fora do lugar ganha o mesmo dia do mês dentro da fatura certa; se não couber, vai para a ponta mais perto. A hora gravada fica. A resposta traz `parcelas_movidas`.
- ⚠️ É "a distância de antes", NÃO "uma por fatura". Em 6 de 164 cartões manuais há séries que já pulam uma fatura de propósito. Sem troca, 0 parcelas mudam (medido em 28/12).
- Trava: `eval:parcelas-na-fatura` (44 mil conferências). Testado em produção em 28/12: fevereiro ficou com R$ 200, e não R$ 400, e 8 parcelas andaram.

## Fatura simulada inflada: anterior em aberto e plástico fora do limite (Ricardo, 28/12/2026) — sem migration

Relato: fevereiro do Itaú Uniclass com **R$ 13.923,59** na Sora contra **R$ 3.187,80**
no app do banco. O simulado é `used_amount − unbilled_amount` (19.974,37 − 6.050,78),
e as duas parcelas da conta estavam erradas:

1. **O limite usado ainda tinha a fatura de janeiro** (fechou 25/12, vence 04/01,
   R$ 6.573,64 em aberto). Entre o fechamento e o pagamento, todo simulado traz as
   duas faturas. `simuladoSemAAnterior` (`faturaVista.js`, ramo 2) tira o "restante"
   da anterior VIZINHA publicada — a mesma conta do ramo 1, então é o restante que a
   tela mostra nela. ⚠️ Só com `of_limite_usado` (o simulado do Mercado Pago é o
   campo legado e NÃO traz a anterior). ⚠️ Piso: se sobrar menos que as compras que
   nós vemos no ciclo (`st.fatura − st.pago`), ou nada, cai no ramo 3 (ciclo +
   previstas) — protege da defasagem "banco liberou o limite, pagamento ainda não
   chegou". Medido em 260 faturas exibidas de 180 cartões: **12 mudam, todas pra
   perto da soma do ciclo** (Nubank 2.965,44 → 745,91 com o ciclo em 745,99).
2. **O `unbilled_amount` só cobre os plásticos que o `limits[]` lista** (doc
   `credit-cards__show.txt`: "filtradas pelo identification_number do limite"); o
   `used_amount` cobre o cartão todo. O cartão dele tinha 7 plásticos fora da lista
   com R$ 2.204,65 de parcelas futuras. Refeita pela fórmula da doc, a soma dos
   listados dá 6.050,78, o número do banco ao centavo. `unbilledForaDoLimite`
   (sync) prova o furo e **descarta o simulado**: saldo 0 → a tela soma o ciclo.
   ⚠️ Não dá pra somar o que falta e seguir: o sync lê 90 dias pela data da COMPRA,
   e mesmo com tudo o usado desse cartão tinha ~R$ 1.457 sem explicação.
   ⚠️ Saldo 0 e não "o restante da publicada": pago pela Sora antes do banco, esse
   valor seria lido como simulado da fatura seguinte.
   ⚠️ **SÓ NO ITAÚ** (`conexao.instituicao` = "Itaú"). Medido em 89 cartões: o furo
   aparece em 15, inclusive 6 Nubank — mas no Nubank a parcela só chega quando a
   fatura é publicada e o ciclo sai a MENOS, então trocar o simulado por ele criaria
   valor errado (um cairia de 1.517 pra 975). No Itaú a parcela vem com a data dela e
   o ciclo é completo: 7 cartões mudam (ex.: 25.381,07 → 3.257,30, com o usado em
   25.475,41 — o simulado era quase o limite inteiro).

Resultado no caso: 13.923,59 → **2.965,73** (ciclo 2.765,05 + previstas 200,68); o
resto até 3.187,80 são compras feitas depois do último sync. Eval:
`evals/simuladoAnterior.eval.js`. A regra 2 só age no próximo sync do cartão.
