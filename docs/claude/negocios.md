# Sora Negócios (empresas, caixa, DRE, vendas, receber, categorias)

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

## Excluir empresa (04/12/2026)

Relato (Sebastião): "não tem nenhuma ferramenta dizendo apagar ou excluir".

- A rota `DELETE /api/negocios/empresas/:id` existia (arquiva: `ativa=false`,
  histórico guardado, só o DONO) e `api.negocios.empresas.arquivar` também,
  mas NENHUMA tela chamava. Agora: botão "Excluir empresa" no modal Editar
  empresa (`ModalEmpresa`, só com `dono !== false`), confirmação no próprio
  modal; a lista recarrega e a empresa ativa cai na próxima sozinha.
- ⚠️ Antes de arquivar, a rota solta as contas ligadas ao banco
  (`aplicarForaDoPessoal(false)` + `wallet_id=null`, igual ao DELETE
  /contas/:id). Sem isso a carteira "só da empresa" sumia do pessoal E do
  Negócios (backend da62737).
- Não há "restaurar" na tela: volta só pelo banco (`ativa=true`).

## Parcelas com fim saem inteiras + "Quantas vezes" (24/12/2026, Jackson)

- **Relato:** venda em 11 parcelas no A receber mostrava só 7 (até 25/06).
- **Causa:** `planejarSerie` (`sora-backend/src/services/serieNegocio.js`) cortava até a série COM fim no horizonte (mensal 186 dias). O resto só aparecia um mês por vez, pelo JOB 1T.
- **Agora:**
  - Com "até quando", gera tudo até o fim, com teto de 5 anos (`TETO_COM_FIM_DIAS`) e 60 por passada (o job completa o resto).
  - Sem fim, nada muda.
- **Formulário (`ModalLancamento`):** ganhou "Quantas vezes (contando esta)". O número vira `serie_ate` por `fimPorVezes`, porte fiel de `ocorrencia` em `lib/lancamentos.ts`. A tela mostra "N vezes no total, a última vence em…".
  - Máximo por tipo cabe no teto: semanal 260, mensal 60, anual 5.
- **Evals:**
  - `npm run eval:serie-negocio` (front × back);
  - `node evals/serieNegocio.eval.js` (§3).
- ⚠️ As séries antigas com fim são completadas pelo job das 05:15 sozinhas.

## Com entrada e parcelas (24/12/2026, Jackson)

- **Pedido:** "vendo recebendo uma entrada e o restante parcelado".
- **No `ModalLancamento`**, só ao criar, há o cartão "Com entrada e parcelas". Com ele ligado:
  - o campo "Valor" vira o **total**;
  - somem "Já recebi" e "Repetir";
  - aparecem Entrada, "Parcelas do resto" e "1ª parcela vence em" (padrão: um mês depois da data).
- **Gravação: dois POSTs, sem mudar o backend.**
  - A entrada vai paga, com a descrição "X (entrada)".
  - As parcelas vão pendentes, com a descrição "X (parcelas)", como série mensal com `serie_ate = fimPorVezes(1ª, 'mensal', N)` e `data = vencimento`, igual ao que o gerador faz. Com 1 parcela não há série, e a descrição é "X (restante)".
  - Se o 2º POST falha, a entrada é apagada. Se até isso falhar, a mensagem avisa.
- **Conta:** `planoComEntrada` (`lib/lancamentos.ts`). As parcelas são iguais, porque a série copia o valor. Os centavos que não dividem vão para a entrada, e a tela avisa.
  - Eval: `npm run eval:serie-negocio`, §4 (a soma sempre fecha, e o servidor gera N).
- **Testado em produção:** venda de 3.000, com 500 de entrada, em 10 vezes. Saiu 1 paga de 500 e 10 em aberto de 250, de 24/01 a 24/10/2027. A empresa de teste foi apagada depois.
