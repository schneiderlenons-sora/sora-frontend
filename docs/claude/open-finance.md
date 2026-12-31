# Open Finance (Polp/Celcoin): sync, conexões, PJ, saldo, caixinhas, docs, diagnóstico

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

**A regra (decisão do dono): AVISAR E DAR PRAZO, nunca cortar na hora.** O prazo é `PRAZO_HORAS` em `excedenteConexoes.js` (72h desde a mudança de 48h).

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
- ⚠️ **CARTÃO RECUSADO NÃO É "ALÉM DO PLANO"** (thicoroe e Tatiane, 29/12/2026).
  A renovação mensal da conexão extra falhou em 25/12: o webhook zera
  `of_conexoes_pagas`, mas `of_assinatura_id` continua e o Stripe tenta de novo
  por dias. O aviso mandava "contratar a conexão extra" a quem já tinha. Agora,
  com assinatura e 0 pagas (o mesmo sinal da aba, que mostra "Gerenciar
  cobrança"), o texto diz que o pagamento não passou e pede pra trocar o cartão.
  **O prazo (72h) e o corte NÃO mudaram, por decisão do dono:** o corte ainda
  pode cair antes da última tentativa do Stripe (o thicoroe perdeu 1 banco às
  10h de 29/12, com nova cobrança marcada pras 20h53). Testado em
  `eval:excedente-cron` §2b.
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

## "Só o cartão de crédito" e "a partir de hoje" ao conectar (Arisson, 10/12/2026)

Pedido de cliente: conectou o Itaú, a conta corrente veio junto e bagunçou o
que ele lança à mão; queria só o cartão, sem histórico. A tela do banco não
deixa desmarcar nada: quem escolhe o que é pedido é a Sora.

- Regra: `sora-backend/src/services/escopoConexaoOF.js`
  (`eval:conectar-so-cartao`, 61 verificações, 9/9 mutações). A tela de
  conectar tem duas escolhas ("O que conectar" e "Trazer movimentações"), e
  por padrão fica tudo como antes.
- `POST /conectar { escopo: 'cartao', importar_desde: 'hoje'|AAAA-MM-DD }`.
  ⚠️ "Tudo" continua **sem** `products`, porque a Polp resolve a combinação de
  cada banco. Só o "cartão" manda `['CREDIT_CARD_ACCOUNT']`, e se o banco
  recusar **não** cai para "tudo" (422 com texto). A lista crua
  `req.body.products` deixou de ser aceita.
- ⚠️ **O corte mora na linha BASE do upsert.** A migration 175 (`produtos`)
  **não rodou**, então as duas primeiras tentativas do upsert caem. Com o corte
  só nelas, a 1ª sincronização traria o passado.
- ⚠️ **Reaproveitar tentativa morta:** recriar sem `products` reusa os da
  tentativa velha. Por isso o "só cartão" vai explícito, e "tudo" sobre uma
  tentativa velha só-cartão **não** reaproveita (segue o fluxo normal). O corte
  é regravado na linha reaproveitada.
- Sync: `ehSoCartao(consent.products)` (do provedor, não da nossa linha) pula
  a lista de contas, cujo 403 abortaria o sync inteiro. Lista ausente,
  desconhecida ou ilegível lê as contas como sempre.
- ⚠️ Não testado contra um banco real: a regra de combinação é de cada banco.
  Se um recusar, o cliente lê o aviso e pode escolher "Conta e cartão".
- ⚠️ **O Itaú OBRIGA marcar a conta (11/12/2026, 1º uso real, Arisson).** A
  Polp gravou o pedido só com `["CREDIT_CARD_ACCOUNT"]` (provado pelo
  `diag-polp&recentes=48`), e mesmo assim a tela do banco trouxe "dados da
  conta — obrigatório"; desmarcando, não deixa autorizar. Não é nosso pedido:
  é o banco (ou a tradução da Celcoin em permissões). A saída é marcar a conta
  lá: a sincronização pula as contas se o PROVEDOR **ou** a nossa linha
  (`of_conexoes.produtos`, migration 175) disser só cartão
  (`conexaoSoCartao`, `eval:conectar-so-cartao` 69/69). O painel avisa
  embaixo da opção. Indício de que a Polp guarda o produto PEDIDO, não o
  autorizado: conexões autorizadas listam os 5, inclusive câmbio.
- `diag-polp&recentes=<horas>` (até 168): consentimentos recentes com
  produtos, status e se viraram linha nossa — a tentativa abandonada some da
  nossa tabela e só a Polp a guarda (6 dias).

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

## Reconectar o banco duplicava a conta (dez/2026, caso Bruno) — CORRIGIDO

O consent novo traz `of_conta_id` NOVO pra mesma conta/cartão; `upsertWallet`
não achava e criava "Nubank (OF)" / "Nubank Croma 6470" ao lado das antigas, e
o histórico reenviado entrava em dobro (Bruno: 450 repetidas, 154 delas
renomeadas por ele na conta antiga).

- **Adoção** (`services/adocaoCarteiraOf.js`, eval `adocaoCarteiraOf`): a conexão
  nova adota a carteira de mesmo provedor, TIPO e NOME (o nome do banco — a
  colisão era o que gerava o sufixo), cartão com os mesmos 4 dígitos, cuja
  conexão MORREU (consent fora de `of_conexoes`; desconectar apaga a linha).
  Só com UMA candidata; sem `of_consent_id` não adota. Medido: 5 carteiras em
  3 grupos, 0 nas outras 407. Depois, o `reconciliarReprocesso` já existente
  resolve as gêmeas (ids novos na mesma carteira).
- ⚠️ **Fatura com id novo** (`faturasSubstituidas` em `faturasBanco.js`): a velha
  da MESMA competência sai — com duas na competência, `faturaDaCompetencia`
  (maybeSingle) devolve null e a tela perde o valor. Não apaga mês que o banco
  não manda mais nem quando o próprio lote traz duas no mês.
- ⚠️ **Pagamento de fatura** (`planejarPagamentosOF` em `faturaRollover.js`): a
  transação velha apagada deixa o pagamento com `transacao_id` null (FK set
  null) e a nova gerava OUTRO → fatura paga em dobro. Agora o órfão de mesmo
  cartão/competência/valor/dia é RELIGADO.
- **Já existiam antes, não mexidos:** 43 competências com duas faturas do
  próprio banco (11 cartões, as duas seguem atualizando) e 2 pagamentos em
  dobro; outras 2 contas de cliente com a carteira duplicada pela reconexão
  (o código novo não junta o que já duplicou — precisa de reparo como o do Bruno).
- **Reparo de conta já duplicada** (feito à mão no Bruno): par 1-a-1 por dia +
  valor + tipo + descrição e, nas que sobram, dia + valor + tipo (o cliente
  RENOMEIA); a ANTIGA fica e herda o `of_tx_id` novo; as faturas do banco da nova
  substituem as da mesma competência; a carteira antiga passa a seguir a
  conexão nova. Backup em `Sora/backups/`.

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
  do payload de `/wallets/faturas`, que já buscava. O card Gasto no cartão (`painel/CardsDinheiro.tsx`) do dashboard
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

## "Não consigo conectar" = limite de conexões do vitalício (03/12/2026)

Relato (Tatiane): "não consigo conectar minha segunda conta do Inter PJ".

- Ela é **vitalícia** com 2 conexões avulsas pagas → limite 2 (`acessoOpenFinance`:
  vitalício não tem franquia, o limite é `of_conexoes_pagas`), e as 2 estavam em
  uso (Itaú + Inter PJ). O `/conectar` recusa com 409 `limite_conexoes` e **não
  grava linha** — não fica rastro no banco, só no log do Render.
- O texto da tela dizia "Seu plano Premium permite 2… faça upgrade" (o Premium dá
  3 e vitalício não tem upgrade). Agora, pra vitalício: "Você tem N conexões de
  banco contratadas… Contrate mais uma logo abaixo" (no iPhone, só "desconecte").
- ⚠️ Um consentimento pode cobrir **mais de uma conta** do mesmo banco; recurso
  `ACCOUNT:UNAVAILABLE` (diag `&consent=`) = o banco não compartilha aquela conta
  (doc: UNAVAILABLE indica encerramento; TEMPORARILY_ é que volta sozinho).
  Outra empresa (outro CNPJ) exige OUTRO consentimento = outra vaga.
- Itaú: alerta da Polp de 29/11 ("atualização dos consentimentos Itaú e Itaú
  Empresas interrompida desde 27/11, sem previsão"; criar consentimento Itaú
  suspenso). Em 03/12 ainda sem alerta de normalização; não reconectar.

## Aumento de conexão RECUSADO zerava as já pagas e o "contratar" DIMINUÍA (05/12/2026)

Relato (Tatiane, vitalícia, mensal): "só posso 1 conta mesmo pagando cada uma?".
Linha do tempo no Stripe (04/12): pagava 2 → pediu a 3ª às 22:59 → a cobrança
proporcional (R$ 4,12) foi recusada (`insufficient_funds`) → assinatura
`past_due` → o webhook (`gravarConexoesPagas`) ZEROU `of_conexoes_pagas`
(mensal não ativo = 0) → a tela mostrou 0 → ela tocou em contratar → o POST
mandou `atual + 1 = 1` → a assinatura DESCEU de 3 pra 1 (23:08) → aviso
"plano inclui 1, você tem 2". Ela tocou "Manter conectado" duas vezes e voltou
a 3 (pago com o crédito da redução).

- `past_due`: mantém a quantidade da última fatura PAGA ainda em vigor (criação,
  ciclo ou aumento já pago), até o fim do período pago
  (`quantidadePagaEmVigor` em `lib/conexao-of-encerramento.ts`, casos 8 do
  `eval:conexao-encerramento` com as faturas dela). Nunca acima da quantidade
  da assinatura; período acabado → 0 como antes.
- `POST /api/stripe/conexao-of` com assinatura existente: quantidade = a do
  STRIPE + 1, nunca o número da tela. Com `past_due`/`unpaid`/`incomplete`
  responde 409 pedindo pra atualizar o cartão ("Gerenciar cobrança").
- ⚠️ Em DINHEIRO ela pagou só 2 conexões (R$ 10,98); o Stripe conta 3 porque o
  crédito da redução das 23:08 incluiu a 3ª, nunca paga. Ficou uma fatura ABERTA de R$ 4,12 (in_1Uj8GDQlbb8xkB6tAyzIoECK, a do
  aumento recusado). Não é cobrança em dobro: o crédito da redução das 23:08
  já descontou esse valor como se tivesse sido pago.
- Desfecho (06/12): ela desistiu da 3ª. Fatura de R$ 4,12 ANULADA e assinatura
  baixada pra 2 com `proration_behavior: 'none'` (a 3ª nunca foi paga em
  dinheiro; crédito proporcional seria desconto sobre o que não pagou). O Stripe
  NÃO volta sozinho de `past_due` ao anular uma fatura que não é a última: fica
  assim até a próxima paga. A regra `quantidadePagaEmVigor` segurou as 2 no
  banco (teto = quantidade da assinatura).

## "Não autorizado" no banco: a nova tentativa saía com o CPF ANTIGO (14/12/2026)

Relato: Banco do Brasil recusando sempre ("Não autorizado" no site do BB e, na
volta, "URL de callback inválida" na página da Polp — a 2ª é consequência da
1ª). No provedor: `rejectedBy: ASPSP`, `CONSENT_EXPIRED` (o banco nunca concluiu
a autorização). Outras conexões do BB da mesma semana funcionavam.

- ⚠️ **`/recreate` mantém CPF/CNPJ** (doc da Polp). O `/conectar` reaproveitava a
  tentativa morta com ele: quem errou o CPF e digitava o certo continuava
  recusado. Agora conectar de novo cria um pedido com o que foi digitado AGORA,
  troca o `external_id` na MESMA linha (sem gastar vaga) e cancela o antigo. O
  `/recreate` ficou só no botão "Autorizar" (mesmo CPF, por definição).
- A tela travava "Conectar banco" no limite mesmo quando a única conexão era a
  recusada; `noLimiteDeConexoes` (lib/status-conexao-of.ts) espelha o backend.
- O CPF é conferido pelos dígitos antes de enviar (`cpfValido`). CPF válido de
  outra pessoa continua passando: só o banco sabe quem é o titular.
- A Polp **não devolve** o documento do pedido: não dá pra saber qual CPF saiu.
- Motivo da recusa de um cliente: `/api/open-finance/diag-polp?key=…&debug=<consent>&foco=saldo&cru=1` → `consentimento.error`.
- Evals: `eval:conectar-so-cartao` §3, `eval:instabilidade-of` §7 (backend), `eval:of-docs` §8 (frontend).

## "Entre contas próprias" só com o CPF do titular (22/12/2026) — migration 239

Relato do dono (Mercado Pago): Pix recebidos de outras pessoas e "Liberação de
dinheiro Venda com Pix" caíam como Transferência e sumiam das receitas.

- **Causa 1:** o sync marcava transferência sempre que `category_ref` era
  `TRANSFER_IN/OUT_ACCOUNT_TRANSFER`. A Celcoin manda essa categoria pra Pix de
  CPFs que NÃO são do titular (conta do dono: 49 linhas em 01/10–22/12, 23 do
  próprio CPF e 26 de terceiros; base: 39 contas com 2+ CPFs nessas linhas).
  **Correção:** `services/titularConta.js` (eval `eval:titular-conta`). Com o
  titular conhecido, documento da contraparte (`partie_cnpj_cpf`) diferente →
  Pix comum (`refSemEngano`), nos dois sentidos. Sem titular, conexão de
  empresa ou linha sem documento: regra antiga. Cofrinho/caixinha
  (`TRANSFERENCIA_SALDO_RESERVADO`) nunca vira terceiro.
- **Titular:** a Celcoin NÃO devolve o CPF no consentimento (conferido com
  `diag-polp&campos=`). Fica em `of_conexoes.titular_doc_hash` (239), só o
  HMAC (`OF_DOC_PEPPER` ou `API_SECRET_TOKEN`): o CPF digitado ao conectar
  (`/conectar`, update à parte e tolerante) ou aprendido no sync por cofrinho
  ou nome completo cadastrado. ⚠️ Nunca "o CPF mais frequente". Medido: o
  aprendizado só acha o titular em 3 de 116 contas antigas; o caminho certo é
  o CPF digitado nas conexões novas.
- **Causa 2:** o categorizador mandava "liberacao de dinheiro" pra
  "Transferências", e a CATEGORIA sozinha já tira das receitas
  (`resumoTransacoes.ehTransferencia`). Agora vai pra **Venda de produtos**
  (antes do PIX e de "mercado pago"; espelhado em `lib/categorizar.ts`).
  Medido: 4 grupos, 103 linhas, R$ 13.462 em 90 dias fora das receitas.
- ⚠️ O sync só grava linha NOVA: o histórico não muda. O dono decidiu (23/12)
  NÃO reclassificar o passado, NÃO pedir CPF nas conexões antigas e NÃO mexer
  nas 1.855 linhas fora das somas só pela categoria "Transferências" (77
  grupos, 90 dias).
- Diagnóstico só leitura: `diag-polp&txsconta=<of_conta_id>&de=YYYY-MM-DD`
  (transações cruas da conta) e `&campos=<consent>` (campos do consentimento).

## Trocar o cartão com a conexão atrasada (Bruno, 28/12/2026)

- Relato: "preciso mudar o cartão da cobrança automática do Open Finance, mas não
  acho 'Gerenciar cobrança'". Vitalício com a conexão avulsa recusada
  (`past_due`, 5 tentativas): o webhook zera `of_conexoes_pagas` e
  `of_assinatura_id` continua.
- ⚠️ O botão SUMIA justamente aí: a caixa da aba Open Finance saía com
  `pagas <= 0` e o botão de /configuracoes só aparece pro vitalício com
  `temAssinaturaConexao`, que também lia só `pagas`. E o 409 do
  `POST /api/stripe/conexao-of` manda a pessoa a "Gerenciar cobrança".
- Agora os dois também contam `of_assinatura_id` (encerrada limpa o id, então
  só sobra o caso de pagamento falho). Na aba Open Finance o texto vira "O
  pagamento da sua conexão não passou — troque o cartão". Medido: 3 contas
  nessa situação (2 vitalícias).

## 402 "plano ativo": a conta da Sora na Celcoin parou (30–31/12/2026)

- Desde 30/12 ~11h10 (Brasília) toda chamada à Celcoin volta **402 "É necessário possuir
  um plano ativo para acessar este recurso."** Pela doc (`docs/celcoin/authentication.txt`),
  402 = **plano inativo** (ou, com outra frase, fatura em atraso). É a conta da SORA, não
  do cliente: 63 de 97 conexões paradas, nenhuma sincronização e nenhuma conexão nova.
  Só se resolve no painel da Polp (reativar plano/pagar).
- Achado pelo chamado do Erivelto: "Iniciando…" e a mesma tela de volta. O erro do
  `/conectar` aparecia só na página, **atrás** da janela; agora aparece dentro dela.
- 402 ao conectar → 503 "fora do ar, do nosso lado" (`erroDeConexaoParaCliente`); na lista,
  `PARADO_NOSSO` em `erroDeSyncOF.js` ("não precisa reconectar"). Eval `instabilidadeOF` (66).
- Como ver de novo: `diag-polp` → `consentimentos.erro`.
