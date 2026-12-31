# Sora Grow: hábitos, saúde, peso, humor, notas, Drive, tarefas, agenda, lembretes, privacidade

## Sora Grow — design system das abas

Todas as abas do Grow seguem o **estilo da aba Hábitos** (`app/grow/habitos/page.tsx`) — referência obrigatória ao criar/editar abas. Usar a **skill `ui-ux-pro-max`** em todo design novo.

- **Hero:** componente `components/grow/GrowHero.tsx` (badge + título + subtítulo dinâmico). Dashboard do Grow tem hero próprio — não usar o GrowHero lá.
- **Cards:** `rounded-2xl`/`rounded-3xl`, `border border-border/40 backdrop-blur-xl`, fundo `style={{ background: 'hsl(var(--bg-card) / 0.5)' }}`, glow radial `radial-gradient(circle at top right, ${cor}24 0%, transparent 70%)`.
- **Accent:** `BRAND = '#7c3aed'` (violet) é o padrão do Grow. Casa usa âmbar `#d97706` no badge; Receitas usa laranja `#f97316` no botão "Cozinhar".
- **Status:** sempre **ícone + rótulo** (nunca cor sozinha — acessibilidade). Números com `tabular`/`tabular-nums`.
- **Animações:** entrada escalonada `animate-[slide-up_500ms_ease-out_both]` com `animationDelay: ${i*40}ms`. Toggles como `role="switch" aria-checked`. Toque ≥44pt.
- **Otimista:** atualiza UI na hora, chama API, reverte no erro; `onReload(true)` revalida em silêncio.

### Aba Casa (`app/grow/casa/page.tsx`) — 4 sub-abas internas
1. **Compras** — lista de compras + botão "Enviar lista pro WhatsApp" (a Sora manda agrupada por categoria).
2. **Despensa** — itens que você sempre tem (status tem/acabando/acabou). Com a 227, cada item pode ter quantidade: ver "Despensa com quantidade". Marcar "acabou" → entra na lista de compras (loop via `despensa_item_id`); comprar → volta pra "tem". Migration 032.
3. **Receitas** — receitas + ingredientes. Botão "Cozinhar" cruza ingredientes com a despensa e manda o que falta pra lista de compras. Migration 034.
4. **Manutenções** — upkeep recorrente (próxima = última + frequência), barra de ciclo, "Fiz hoje", lembrete opt-in. Migration 033.

### Aba Agenda (`app/grow/agenda/page.tsx`) — item próprio no sidebar
Central de tudo que tem data na Sora. Construída em 3 fases (ver memória `project-agenda-grow`):
- **Compromissos nativos** (tabela `compromissos`, migration 035): visão Próximos (lista por dia) + Mês (calendário); categorias coloridas; lembrete opt-in com antecedência.
- **Feed agregador** (`src/services/agendaFeed.js` → `montarFeed`): junta consultas, recorrências, dívidas, faturas de cartão e manutenções no mesmo calendário (read-only, deeplink pra origem). Cada fonte é **tolerante** (try/catch por fonte). Filtro por origem no frontend.
- **Briefing matinal** (opt-in, migration 036, cron JOB 1K) + **criar por linguagem natural** ("marca dentista terça 15h") via parser PT local em `src/handlers/grow.js` (sem IA).

### Backend do Grow
- **Rotas:** `sora-backend/src/routes/grow.js` (CRUD de hábitos, despensa, manutenções, receitas, compromissos + `/agenda/feed` + `/agenda/briefing`). Auth por `requireGrow` (checa acesso ao plano Grow) + `req.userRow.grupo_ativo`.
- **Comandos WhatsApp:** `sora-backend/src/handlers/grow.js` (todos no catálogo `lib/sora-commands.ts` do frontend).
- **Crons:** `sora-backend/src/jobs/index.js` — JOB 1H (hábitos), 1I (manutenções), 1J (compromissos), 1K (briefing). Todos com dedup persistido (à prova de restart) e fuso SP via `agoraSP()`.

---

## Nutrição & macros por foto (Saúde do Grow)

- **Banco local de alimentos:** `sora-backend/src/data/alimentos.json` — **617 itens** de comida brasileira (carnes, peixes, aves, ovos, laticínios, grãos, massas, pães, frutas, legumes, doces, fast food, pratos prontos, bebidas, suplementos, padaria…). Cada entrada: `{nome, aliases[], porcao:{descricao,g}, kcal_100, p_100, c_100, g_100}` (macros por 100g).
- **Service:** `sora-backend/src/services/nutricao.js` — `lookupLocal(termo)`, `macrosParaQuantidade(alimento, gramas)` e **`analisarFotoComida(imageUrl)`** (visão via gpt-4o-mini, refinado com o banco local). Local-first: tenta o banco antes da IA.
- **Roteamento de foto no webhook** (`src/routes/webhook.js`): se a legenda tem palavra de comida (`macro|caloria|kcal|nutri|proteina|carboidrato|gordura|comida|refei|prato|calcula…`) → `analisarFotoComida` → `formatarMacrosFoto`. Senão → OCR de nota fiscal (`lerNotaFiscal`). Gate: `premium`/`black`.
- Comando na Central: `grow-macros-foto` em `lib/sora-commands.ts`.

## Peso com DATA + histórico (Saúde, nov/2026)

Pedido de cliente: escolher a data do peso e ver o histórico. O backend já
aceitava `data`, mas a tela nunca mandava, e o WhatsApp gravava sempre "hoje".

- **Regra única:** `sora-backend/src/services/pesoRegistro.js` (`eval:peso`, 73
  casos, 12/12 mutações): peso 1–599,99 kg, data no passado ou hoje, **hoje =
  dia de São Paulo** (era `toISOString()`, UTC: depois das 21h o peso caía no
  dia seguinte, no zap e na Nutrição). Um peso por dia (`unique(user_id,data)`):
  registrar de novo substitui e a rota devolve `substituiu`; editar pra um dia
  ocupado dá 409.
- **WhatsApp:** "peso 80", "peso 80,5 ontem", "peso 80 dia 10", "peso 80 10/11"
  (`lerComandoPeso` + `dataDaFrase`: data sem ano é a mais recente que JÁ
  passou). ⚠️ O `kg?` antigo exigia o "k" — "peso 75.2", o exemplo da própria
  mensagem de erro, nunca funcionava. Depois de "estou com/tô com" o kg segue
  obrigatório ("estou com 80" pode ser dinheiro). Fast-path no webhook, sem IA.
- ⚠️ **`DELETE /saude/pesos/:id` apagava o peso de QUALQUER conta** (só
  `.eq('id')`). Hoje só o próprio (`user_id`), e há `PUT` com a mesma trava.
  O mesmo furo nas outras rotas da Saúde, em hábitos e nas coleções (viagens,
  mídia, leituras) foi fechado em 08/12/2026.
- **Painel:** `components/saude/ModalPeso.tsx` (com data, editar, avisa ANTES
  quando o dia já tem peso) e `HistoricoPeso.tsx` na subaba **Corpo** (30/90
  dias/1 ano/tudo, lista com variação contra a pesagem ANTERIOR NO TEMPO,
  corrigir, apagar otimista). Card do painel ganhou "Ver histórico de peso".
  Leitura em `lib/peso.ts` (`eval:peso` no front, 17 casos, 6/6 mutações).
- Testado ponta a ponta com conta de teste (apagada): zap pelo handler real +
  tela no computador e no celular.

## Humor com DATA no Bem-estar (nov/2026)

Pedido de cliente (Tatiane): "fui dormir depois da meia-noite e o app já
considerava o dia seguinte" + registrar dia esquecido + corrigir a data.

- ⚠️ **O "hoje" do humor era UTC** (`toISOString`) no painel, na rota e no
  WhatsApp: das 21h à meia-noite caía no dia SEGUINTE. Hoje: data do aparelho
  no painel (`lib/humor.ts` `dataLocal`) e dia de São Paulo no servidor
  (`services/humorRegistro.js`, `eval:humor` 36 verificações, 13/13).
  ⚠️ O mesmo `toISOString().slice(0, 10)` segue em outros pontos do
  `handlers/grow.js` (hábito pelo zap etc.) e no `data_req` das rotas do Grow
  — NÃO corrigidos nesta rodada.
- Check-in rápido com **Ontem | Hoje**; até as 5h sugere ONTEM e diz isso.
- Formulário com o dia (até 1 ano pra trás, nada no futuro); um registro por
  dia: criar num dia ocupado SUBSTITUI (a tela avisa antes); mover um
  registro pra dia ocupado é 409 `dia_ocupado` (a tela trava antes).
  `PUT`/`DELETE /api/grow/humor/:id` só da própria pessoa.
- "Seus registros" lista os dias (tocar corrige humor/data; apagar com
  confirmação). Editar um registro sem energia não inventa energia.
- Testado: evals + tela em produção com servidor simulado e relógio às 00:40
  (backend suspenso na Render no dia). Sem migration.

## Notas no Drive (nov/2026) — migration 203

Pedido de cliente (Tatiane: "Poderia ter um espaço para notas! Eu escrevo
muito!"). O Drive ganhou **"Arquivos e pastas | Notas"** (`/grow/dados?aba=notas`).

- ⚠️ **É a MESMA tabela `notas` do "anota que …" do WhatsApp** (063): o que
  entra por lá aparece aqui, e o "o que anotei sobre …" acha o que se escreve
  aqui. Privada por pessoa (`user_id`), com `grupo_id` = grupo ativo e
  `origem: 'texto'`, como o zap grava. A confirmação do zap aponta pra
  "Drive → Notas".
- Backend: rotas em `routes/dados.js` (`/api/dados/notas`), regra em
  `services/notasPainel.js` (`eval:notas-painel`, 29 casos, 14/14). Texto até
  50.000 caracteres — passou disso dá ERRO com o motivo, **nunca corta calado**.
  Update/delete sempre com `.eq('user_id')` (404 se não for da pessoa).
- Front: `components/dados/NotasDrive.tsx` (busca sem acento, cadernos em
  pílulas, fixadas no topo) + `EditorNota.tsx` (tela cheia no celular, salva
  sozinho em FILA — nunca duas gravações juntas; fechar espera a última e não
  fecha calado se falhar; nota esvaziada some ao fechar). Regras puras em
  `lib/notas.ts` (`eval:notas`, 28 casos, 16/16 mutações). "Caderno" = coluna
  `categoria`.
- ⚠️ **O editor fica SEMPRE no mesmo lugar da árvore** (`<>{corpo()}{editor}</>`).
  Dentro de cada estado (vazio / lista), o 1º salvamento da 1ª nota trocava o
  estado e o React montava o editor de novo: o título sumia e a nota se partia
  em duas. Achado testando em produção.
- ⚠️ Clique no fundo só fecha se o toque COMEÇOU no fundo: arrastar uma
  seleção de texto e soltar fora gera "click" no fundo.
- **Sem a 203:** tudo funciona menos FIXAR (503 "ainda está sendo liberado",
  o alfinete volta); a ordem cai pra data de criação.
- Testado em produção com a conta de testes (API 15/15 + tela no celular e no
  computador); tudo apagado depois.

## Drive: 500 MB por pessoa + espaço extra pago (nov e dez/2026)

**Espaço extra (13/12/2026, migration 225, pedido a partir da dúvida do Heraldo):**
pacotes de +5, +20 e +50 GB SOMADOS aos 500 MB. Preços, Stripe e regras de
cobrança: `planos-pagamentos.md`, "Espaço extra do Drive". Aqui:

- Limite da pessoa = 500 MB + `users.drive_gb_extra` (enquanto `drive_extra_ate`
  for nulo ou futuro). Toda porta de entrada chama `conferirEspaco` (Drive,
  Agenda, Tarefas, WhatsApp).
- ⚠️ Acabou o pacote: NADA é apagado; só não sobe arquivo novo acima do limite.
- ⚠️ Os textos de erro do servidor aparecem no app de iPhone: nunca citar
  pacote ou compra neles (o eval confere). Quem oferece é a tela e o WhatsApp.
- Cada arquivo: **50 MB** no painel (limite do bucket, lido por
  `maximoPorArquivo`), **25 MB** no WhatsApp (passa pela memória do servidor).
- `components/dados/EspacoDrive.tsx` (barra + janela dos pacotes) e
  `EnviarArquivos.tsx` (vários arquivos de uma vez, 3 por vez; um que falha não
  atrapalha os outros; encheu, o resto nem tenta).

O que segue é a base, de nov/2026 (os números de 10 MB mudaram acima).

Decisão do dono, depois da pergunta da Tatiane ("qual o espaço desse
drive?"). Os arquivos ficam no bucket privado `dados-arquivos` do Supabase
(10 MB por arquivo); o plano gratuito tem 1 GB pro projeto INTEIRO, e sem
cota um cliente sozinho podia enchê-lo. Notas e campos de texto ficam no banco
e não entram na cota.

- Regra: `sora-backend/src/services/espacoDrive.js` (`eval:espaco-drive`,
  47 verificações, 17/18 mutações — a sobrevivente é equivalente). O uso é
  medido NO STORAGE (pasta `{userId}/`), não numa coluna.
- ⚠️ Arquivo ÓRFÃO (no storage sem item apontando) com mais de 24h NÃO conta
  contra a pessoa — ela não vê nem consegue apagá-lo. O recente conta (upload
  em andamento).
- ⚠️ Sem conseguir medir, DEIXA SUBIR: a cota protege custo, não segurança. O
  excesso possível é de um arquivo.
- Painel: `/upload-url` recebe `tamanho` e responde 413 `drive_cheio` com o
  texto pronto; `GET /api/dados/espaco/:phone` alimenta a barra "X de 500 MB"
  (`EspacoDrive` na aba de arquivos; some quando `usado` é null).
- WhatsApp (`services/drive.js`): cheio nem baixa; máximo por arquivo agora
  10 MB (era 20 e o storage recusava acima de 10).
- ⚠️ **Apagar PASTA ou SUBPASTA não apagava os arquivos** (o banco apaga os
  itens em cascata, o storage não). Hoje lê os caminhos → apaga no banco →
  apaga no storage (nessa ordem). Trocar o arquivo de um item apaga o antigo.
- Item só aceita (POST/PUT) e só apaga arquivo da pasta da PRÓPRIA pessoa —
  antes o caminho vinha do corpo sem conferência.
- ⚠️ Itens tipo "senha" ficam como texto comum no banco; o PIN só tranca a
  tela. Criptografar esses itens é o passo pendente pra dizer "guarde tudo".

## Tarefas: busca e horário opcional (28/11/2026) — migration 210

Pedido de cliente (Tatiane): achar tarefa entre muitas e "fixar horário ou não".

- Busca: `lib/tarefas.ts` (`eval:tarefas`) — sem acento, todas as palavras, em
  título, descrição, categoria, projeto e tags; inclui concluídas, soma com os
  filtros e esconde a faixa "Pra agora" enquanto busca.
- Horário: `tarefas.hora` (texto 'HH:MM', opcional). Regra em
  `sora-backend/src/services/tarefaHora.js` (`eval:tarefa-hora`): hora sem data
  vale hoje; apagar a data apaga a hora. Agenda, briefing e lembrete diário
  mostram o horário. **Não dispara aviso na hora marcada** (isso é compromisso
  da Agenda) e não cria "atrasada por horário". WhatsApp não define hora.
- ⚠️ Leitura que pede `hora` passa por `lerComHora` (sem a 210 repete sem a
  coluna). Sem ela, salvar COM horário responde 503 sem jargão.
- De passagem: editar/apagar tarefa agora só a PRÓPRIA (antes bastava o id).

---

## Privacidade do Grow em grupos (compartilhamento por aba)

Ao usar gestão compartilhada, nem tudo é do grupo. Modelo: toda linha tem **`user_id` (dono) + `grupo_id`**; a leitura troca o filtro conforme o modo.
- **Sempre privado (cada um o seu):** Hábitos, Tarefas, Agenda (+ Saúde/Estudos/Bem-estar que já eram por `user_id`).
- **Opcional (toggle por aba, default privado):** **Casa** (Compras/Despensa/Receitas/Manutenções) e as 3 **Coleções** (Viagens & Lazer, Filmes & Séries, Leituras).
- Toggles em colunas `grow_compartilha_*` na tabela `grupos`. Helper: `src/services/growShare.js`. Migrations **039** (user_id + backfill) e **040** (flags). UI em `app/grow/configuracoes/`.
- **Crons** mandam lembrete pro **dono real** (`user_id`), não mais pro dono do grupo.

## Outras features novas

- **Coleções do Grow** (`app/grow/viagens|midia|leituras`, migration 038): Viagens & Lazer, Filmes/Séries/Desenhos, Leituras.
- **Drive Inteligente** (ex-"Dados Pessoais", `app/grow/dados`, migrations 041/042): quadros → seções → itens (campo/nota/senha/arquivo), PIN de 4 dígitos (trava de UI), arquivos em bucket **privado** (`dados-arquivos`) com URLs assinadas geradas no backend. Aba **rebatizada pra "Drive"** (label/hero/ícone `FolderLock`; quadro→pasta, seção→subpasta; file-first). **Receber arquivo pelo WhatsApp** (`sora-backend/src/services/drive.js` + branch no `webhook.js`): trata `document` (Z-API) e imagem com intenção "salva/guarda/pasta" → baixa → sobe no bucket → resolve pasta (legenda "pasta X" > mapa de palavras local > "Geral") em `quadro "Recebidos" > seção` → grava item `arquivo`. Gate **Premium** (só o recebimento/busca; a aba segue acessível a todo plano pago pra não trancar dados de Básico). **Busca por WhatsApp** ("ache meu comprovante") devolve o arquivo por URL assinada. Painel tem Recentes + busca (`GET /api/dados/arquivos/:phone`). Central: categoria "Drive Inteligente" + Feature `'drive'`. **Sem migration nova** (reusa 041/042). Pendente: **busca semântica** (embeddings/pgvector — fase 3) e validar o payload real de `document` do Z-API.
- **Tarefa por linguagem natural + Notas/insights** (migrations 062/063, `sora-backend/src/handlers/grow.js` → `capturaRapida` + branch no `webhook.js`): **quick-capture local-first** (sem IA) que roda ANTES da Agenda. Regra de ouro: tarefa/nota **só disparam SEM data** (com data continua Agenda). **Tarefa**: "lembra de comprar as passagens" → cria tarefa + **categoria** por mapa de palavras (Viagem/Compras/Trabalho/Saúde/Estudos/Casa/Contatos/Financeiro); categoria em update tolerante (migration 062). **Nota**: "anota que…"/"tive uma ideia…"/"nota:…" salva na tabela `notas` (063); "o que anotei sobre…"/"minhas notas" consulta por **palavra-chave**. Base do Grow (todo plano pago), **só WhatsApp** (sem painel no MVP). Central: comandos `grow-tarefa-natural`, `grow-nota-salvar`, `grow-nota-consultar`. Pendente: busca **semântica** das notas (fase 2) + painel de notas. Detectores/extratores expostos em `module.exports` do grow.js (testados em 19 frases).
- **Desconto de conta destino** (migration 037, `src/services/descontoConta.js` + `contaDebito.js`): ao registrar aporte/pagamento (meta/investimento/dívida/fatura) a Sora pergunta de qual conta descontar.
- **Sora Wrapped** (`app/wrapped`, migration 037_wrapped_aviso): retrospectiva do mês/ano + aviso WhatsApp com dedup. Redesenhado em 18/12/2026 — ver "Sora Wrapped (redesenho dez/2026)".
- **Transações na Agenda** (`agendaFeed.montarFeed` com flag `incluirTransacoes`, origem `transacao`): calendário mostra movimentações do dia + total líquido por dia. Fora do briefing.
- **Relatar um problema** (migration 043): relato vai pro WhatsApp de suporte (via mensageiro → Cloud API). Hoje mora na seção Suporte da Ajuda — ver "Suporte dentro da Ajuda".
- **Máscara de telefone WhatsApp** (`components/ui/WhatsappInput.tsx`): máscara BR; telefone sempre E.164 sem `+`. Futuro i18n via libphonenumber-js nesse ponto.
- **Landing "Corpo em Dia"** (`components/landing/SaudeShowcase.tsx`): carrossel de 6 imagens 9:16 (3-up desktop / 1-up mobile, bordas redondas + sombra), imagens em `public/landing/corpo/1.png…6.png`, destaque do macros por foto.

### Atualizações jul/2026 (além da migração WhatsApp abaixo)
- **Info legal da empresa no rodapé — REMOVIDA (ago/2026).** Existia razão social/CNPJ/endereço/contato no `Footer.tsx` (jul/2026, pra verificação de negócio na Meta); a pedido do usuário, todas as menções a CNPJ e à razão social foram tiradas das landings e do painel. Se a Meta voltar a exigir, reavaliar.
- **Seção Open Finance nas landings** (`components/landing/OpenFinance.tsx`): seção de marketing "Não quer nem digitar? Conecte seu banco" (carrossel de bancos + garantias + selo "Autorizado pelo BACEN"). Renderizada na **principal (`/`), `/oferta` e `/kit`** (na kit, dentro do bloco `.dark`, logo após o `FinancasChat`/"Controle Financeiro"), além da `/financas`. Foi removida em jul/2026 e **reintroduzida a pedido** do usuário (decisão consciente de manter o selo BACEN). Obs.: o "BACEN · Open Finance" do hero/rodapé/FAQ segue removido — só a **seção** voltou.
- **Extrato de conta bancária** (`components/contas/DetalhesContaModal.tsx`): clicar na caixa "Saldo atual" do card em `/contas-bancarias` abre um modal com saldo, navegação por mês, entradas/saídas/saldo-do-mês, saídas por categoria e movimentações (+entrada verde / −saída vermelha). Espelha o `DetalhesCartaoModal` mas mostra os DOIS fluxos (débito sai da conta). Casa transações por `carteira_nome`.
- **Excluir conta com transações** (`components/contas/ExcluirContaModal.tsx` + backend `DELETE /wallets/:id`): antes deixava transações órfãs; agora, se a conta tem lançamentos, o backend responde 409 e o painel pergunta **mover pra outra conta** ou **excluir junto** (usado em contas-bancarias E cartao-de-credito). Ver memória `project-carteira-fantasma`.
- **Prevenção de conta-fantasma** (backend `handlers/transacoes.js`): `resolverCarteiraReal()` (exato→sem ruído→palavra→fuzzy Levenshtein) casa a conta citada pela IA com uma wallet real; se não achar e o user citou conta, PERGUNTA de qual foi (nº ou nome). Guardrail no import (`routes/transacoes.js`) reconcilia `carteira_nome` → 'Dinheiro' se não existir. "quiosque" → Alimentação no `categorizar.js`.
- ⚠️ **A ENTRADA ERA SÓ METADE — as SAÍDAS também criavam fantasma** (set/2026).
  Relato: *"os lançamentos do WhatsApp não estão sincronizando"*. Medido na base
  (484 carteiras, 14.740 transações): **20 transações órfãs, 10 nomes fantasma,
  9 grupos**. E o padrão entregou a causa — o nome fantasma mais comum é
  **"Dinheiro"**, que é o **fallback que o próprio código escreve**.
  `transacoes.carteira_nome` é TEXTO, não FK: nada no banco impede o órfão, e a
  linha órfã não mexe em saldo, não aparece no extrato da conta e some de
  qualquer filtro por conta — pro usuário, "sumiu".
  - **`services/carteiraGarantida.js`** (novo) concentra a regra. Comparação
    **normalizada** (sem acento/caixa) porque o resto casa por `ilike`; falha de
    LEITURA **não** cria carteira (criar às cegas duplicaria a conta).
  - Três portas fechadas: o **cron de recorrências** (`jobs/index.js`, 2 inserts)
    gravava `rec.carteira || 'Dinheiro'` **sem nunca criar a carteira** — era a
    maior fonte; **`moverCarteira`** (`handlers/pendentes.js`) ajustava saldo só
    se a carteira existisse mas gravava o nome **incondicionalmente**; e
    `handlers/transacoes.js` criava, porém **descartava o erro** do upsert.
  - ⚠️ Quando não dá pra garantir a carteira, a transação **fica na conta antiga**
    (real) — e o **estorno de saldo já aplicado é desfeito** antes de sair, senão
    a falha deixa o saldo da conta antiga errado, estrago maior que não mover.
  - ⚠️ **Ao criar caminho novo que grave `carteira_nome`, use o helper.** O
    guardrail do POST do painel e o do import cobrem só a ENTRADA.
- **Fix "phone obrigatório" no Grow** (backend `routes/grow.js`, `saude.js`, `dados.js`): `requireGrow`/`requirePremiumGrow` NÃO exigem mais `phone` (o usuário vem do JWT via `req.authUser.id`); antes editar tarefa/consulta/Drive dava 400.
- **Fix CLS na landing** (`components/landing/SocialProof.tsx`): depoimentos empilhados em grid ([grid-area:1/1]) + altura fixa dos avatares → sem pulo ao trocar de depoimento.
- **Ícone da PWA no iOS** (`app/layout.tsx`): `apple-touch-icon` agora é `/sora-icon.png` (verde full-bleed) em vez de `/brands/sora.png` (círculo transparente → borda branca). iOS precisa REINSTALAR o PWA pra atualizar o ícone.
- **Categorias v3 — taxonomia refeita** (migrations **084/085/086/087**): `criar_categorias_padrao` redefinida com a taxonomia nova (despesas + receitas), `unique(grupo_id, nome)` força nome único no grupo, e a **087 remapeia transações** das categorias antigas pras novas. A aba `/categorias` mostra **despesas E receitas juntas** com filtro (o botão de alternar saiu). ⚠️ O **categorizador é acoplado aos NOMES** (`categorizar.js`/`.ts` + `ia.js`) — renomear categoria exige mexer lá. Memória `project-categorias-v3`. Gotcha da 087: `for r in (values …) as t(...)` é inválido em PL/pgSQL — usar `for r in select … from (values …) as t(...)`.
- **Marcas personalizadas** (migration **083** `marcas_personalizadas`): o usuário sobe a logo de uma loja e ela casa por nome na transação (igual iFood/Nike). `MarcasCustomContext` + `CategoriaIcon` (prioridade máxima no ícone) + gerenciador "Minhas marcas" na aba Categorias, com **zoom/enquadramento livre** da imagem dentro do círculo. Memória `project-marcas-personalizadas`.
- **Import OFX robusto** (`components/transacoes/ImportarModal.tsx`): o parser agora fatia por `<STMTTRN>` (SGML sem tag de fechamento) e trata decimal com vírgula. Alguns bancos (ex.: **Mercado Pago**) exportam um "OFX" que na prática é PDF/extrato — o painel avisa isso na tela de importação. Nubank funciona.
- **Importar PLANILHA — CSV ou Excel** (`lib/importar-tabela.ts`, set/2026, `eval:importar-tabela`).
  Relato: cliente vindo do GestorMoney (arquivo **.xlsx**) não conseguia importar.
  Três causas: (1) o menu "Importar" era `absolute` dentro do cabeçalho com
  `overflow-hidden` — no desktop só aparecia a ponta do "Importar OFX"; hoje vai
  pro body por **portal**, ancorado pela posição medida do botão. (2) no Android
  o `accept=".csv"` vira filtro por MIME e o gerenciador do Redmi marca CSV como
  outro tipo → arquivo **cinza, impossível de tocar**; hoje o `accept` lista os
  MIMEs junto (o conteúdo é validado depois). (3) só lia CSV — agora lê **.xlsx**
  (`read-excel-file`, import dinâmico: quem não importa Excel não baixa).
  - ⚠️ **O parser antigo importava ERRADO em silêncio:** `"1234.56"` (ponto
    decimal, comum em exportação de app) virava **123456**, e coluna **"Tipo" =
    Despesa com valor positivo** entrava como **receita**. Os dois estão travados
    no eval, junto com a **regressão zero** contra a cópia congelada do parser
    antigo nos extratos de banco que já funcionavam.
  - Cabeçalho é **procurado** nas 20 primeiras linhas (app exporta título e
    período antes da tabela); entrada/saída em colunas separadas; "Tipo" só
    decide o sinal se o CONTEÚDO for despesa/receita (não "Pix"/"Cartão").
  - ⚠️ Data do Excel chega como **meia-noite UTC** — ler com `getDate()` local
    jogaria tudo pro dia anterior no Brasil. Conferido com `.xlsx` real.
  - CSV salvo pelo Excel em português vem em **Windows-1252**: tenta UTF-8 estrito
    e cai pro 1252 (antes, "Descrição" virava "Descri��o").
- **Importar FATURA de cartão (OFX/CSV/PDF) — nov/2026, relato com 3 defeitos:**
  - ⚠️ **"0 importadas" no OFX:** a tela abre com a CONTA CORRENTE escolhida; a
    fatura entrou lá, e a reimportação no cartão foi descartada inteira — o
    FITID é conferido no GRUPO inteiro, e a prévia só procurava repetidos na
    conta escolhida. Hoje: a prévia acha o FITID em qualquer conta e diz onde
    está, com "Mover para <conta>" (`mover_fitids` no `POST /transacoes/bulk`,
    `services/importacaoExtrato.js`, `eval:importacao-extrato` — só importado,
    sem `of_tx_id`, sem mexer em saldo); a conta pode ser trocada NA REVISÃO
    (reanalisa o arquivo); arquivo de cartão (`<CCSTMTRS>`, cabeçalho
    `date,title,amount`, PDF com "fatura") numa conta que não é cartão avisa, e
    com UM cartão só e conta não escolhida à mão vai sozinho pro cartão. O aviso
    final diz importadas / movidas / puladas.
  - ⚠️ **CSV do Nubank:** cabeçalho em inglês (`title` não era descrição → tudo
    "Transação importada") e **compra POSITIVA** — lida como extrato, toda compra
    viraria RECEITA. `analisarTabela`: arquivo de cartão (conta destino cartão ou
    cabeçalho do Nubank) com ≥70% positivos → positivo = gasto. "Tipo" e
    Entrada/Saída mandam sobre a regra. Fora do cartão nada muda (eval §6).
  - ⚠️ **PDF:** a fatura usa "14 OUT" e o leitor só entendia "14/10" → zero
    linhas → a tela dizia "PDF como imagem". `importar-pdf.ts` lê mês escrito
    (abreviado ou inteiro, seguido de pausa — "LOJA 2 MARIAS" não vira 2/mar),
    menos tipográfico (−R$) e tira "•••• 1234". `motivoPdfSemLancamentos`: só
    diz "imagem" quando não há texto. ⚠️ Sem amostra real de PDF do Nubank: a
    regra cobre o formato conhecido, não foi conferida com o arquivo dele.
  - Pagamento da fatura dentro da fatura ("Pagamento recebido") fica DESMARCADO
    na revisão (`ehPagamentoDaFatura`): pagar a fatura não é receita.
- **Dívidas com imagem** (migration **088** `divida_imagem`): mesma organização por foto que já existia em metas.
- **Fix do checkup de hábitos** (`app/grow/habitos/page.tsx`): marcar rápido 2 hábitos perdia um. Causa: otimista com `revalidate:false` sem reconciliar. Fix = **revalidação debounced (600ms)** no `finally` do toggle. Esse é o padrão pra qualquer toggle rápido.

---

## Lembrete de compromisso a cada MINUTO (nov/2026)

Terceiro relato de "não recebi o lembrete" (aviso marcado pra 18:50, chamado
às 18:54). As correções de set/out mexeram na supressão pelo briefing; a causa
agora era o intervalo: o JOB 1J rodava de 15 em 15 e o aviso saiu às 19:00
(a Meta confirma a entrega). 32 de 232 lembretes com hora tinham gatilho fora
do quarto de hora. ⚠️ O node-cron 4 só executa no segundo :00 — disparo 1 s
atrasado PULA a rodada.

- Hoje: a cada minuto + `noOverlap`, reserva atômica
  (`update … eq lembrete_enviado false select`), recusa provada da Meta desfaz a
  marca e tenta até 3x, try por compromisso. Regra de tempo em
  `services/lembreteCompromisso.js`; `eval:lembrete-compromisso` roda o cron.
- **Provar se um aviso saiu:** `/webhook/meta/diag?key=…&metricas=<modelo>&meiahora=AAAA-MM-DD`
  (métricas da Meta por modelo e por meia hora). O envio não tem outro rastro.
- ⚠️ Briefing matinal só sai com item no dia, e a tela promete "toda manhã"
  (70% de quem liga não recebeu nada em 3 dias medidos) — decisão pendente.

## Agenda: conta fixa PAGA aparece como paga (out/2026)

Pedido de cliente (Fábio): conta paga antes do vencimento seguia na Agenda
como se fosse a pagar. Medido: as **362** contas fixas pagas em outubro
apareciam todas em aberto.

- ⚠️ **A Agenda tinha a 4ª cópia da pergunta "esta conta já foi resolvida?"**
  — só o dia do vencimento, mês a mês (`ocorrenciasMensais`), sem baixa,
  pulo, adiamento nem frequência. Hoje a regra é **fonte única** em
  `sora-backend/src/services/ocorrenciasFixas.js`, usada pelo `agendaFeed` E
  pelo "o que tenho pra pagar" do WhatsApp (de onde foi extraída).
- **Paga não some:** o evento vem com `pago: true` e a tela mostra
  **"✓ Paga" / "✓ Recebida"** (ícone + rótulo, card esmaecido). Pulada some;
  adiada vai pra data nova com "adiada"; semanal sai toda semana; conta
  encerrada (`data_fim`) para de aparecer.
- ⚠️ **Falha de leitura de baixa/ajuste → aparece como antes (em aberto).**
  Marcar "paga" ou esconder por falta de dado é o erro que não se perdoa.
- ⚠️ **O dedup do fim do feed fundia a adiada com a do mês seguinte** (mesmo
  título, dia e valor) e escondia a ainda não paga. A chave ganhou `pago` e o
  id da adiada (nas outras fontes os campos não existem — chave igual).
- `eval:ocorrencias-fixas` (backend): "a pagar" comparado com a cópia
  congelada da lógica antiga em 4.000 casos; Agenda com banco falso; 17/18
  mutações mortas. Simulação só leitura na base: nenhuma conta em aberto some
  sem motivo (as que saem: antes de a conta existir, encerrada, semanal
  redistribuída, pulada, adiada).

## Agenda: a IA reescrevia a DATA do compromisso (set/2026)

Relato de cliente: marcou consulta pra **25/09** pelo WhatsApp e a Sora salvou
**24/09** — respondendo "Marquei!" com cara de sucesso.

⚠️ **O parser local NÃO tinha bug** — perdi uma rodada inteira procurando ali.
`parseDataPt` acerta "25/09" em qualquer fuso de servidor (é noon-anchored de
propósito). O erro estava no caminho que só roda **quando o parser local não
reconhece a frase**.

- **Como se chega lá:** `pareceCompromisso` exige verbo no começo ("marca…") OU
  uma palavra do catálogo (consulta/médico/dentista/reunião…). **"Dr.Aluísio
  Cardiologista, 25/09 às 10:00" não tem nenhum dos dois** — "cardiologista"
  não está na lista. Aí `handleGrow` percorre a cascata inteira sem casar nada
  e cai no **fallback de IA** (`interpretarGrowComando` em `ia.js`), que traduz
  a frase num comando canônico e **reexecuta `handleGrow` com ele**.
- **A causa:** a IA devolveu `"marca Dr.Aluísio Cardiologista QUINTA 10h"` —
  converteu a data numérica em dia da semana e **errou a conta** (25/09/2026 é
  SEXTA). O parser local então calculou a próxima quinta, 24/09, corretamente.
  Cada peça certa, resultado errado.
- ⚠️ **O prompt pedia isso sem querer:** *"mantenha o dia em palavras
  (amanhã/terça/dia 20)"* + o único exemplo de agenda usando **"quinta"**. Pra
  uma entrada JÁ numérica, "manter em palavras" só se faz convertendo — e
  converter dd/mm em dia da semana é aritmética de calendário, onde LLM falha.
- ⚠️ **PROMPT NÃO É GARANTIA, e isso foi MEDIDO:** `"Dr. Aluísio"` (com espaço)
  devolvia `"dia 25"` ✓ e `"Dr.Aluísio"` (sem espaço) devolvia `"quinta"` ✗ —
  a mesma data, **um caractere** de diferença. Por isso a correção tem 3
  camadas, e a que garante é código:
  1. regra explícita de COPIAR a data como veio (número→número, palavra→palavra);
  2. few-shot com data **numérica** (antes o modelo só tinha exemplo com dia da semana);
  3. **`preservarDataOriginal`** (`handlers/grow.js`): data explícita escrita
     pela pessoa (25/09, "dia 25") **vence** o comando da IA. Cobre também a IA
     **PERDER** a data — sem isso o `dataISO = dt ? dt.iso : isoD(new Date())`
     joga o compromisso pra **hoje**, em silêncio.
- ⚠️ **Data RELATIVA fica de fora da trava de propósito** ("amanhã", "terça"):
  ali a IA só repassa a palavra e quem faz a conta é o parser local. Trava
  ampla demais brigaria com o caminho que funciona — travado no eval §5.
- Medido depois: **14/14** no modelo real. `npm run eval:agenda-data-ia`
  (5 mutações, 5 mortas). O eval **não chama a OpenAI**: o comando que a IA
  devolveu entra como dado fixo, pra ser determinístico e de graça.

> **Lacuna conhecida (não corrigida):** o catálogo de palavras da agenda é
> curto — "cardiologista", "oftalmologista" etc. não estão nele, e é por isso
> que a frase cai no fallback de IA em vez do parser local. Ampliar a lista
> reduziria o uso da IA nesse caminho, mas não era a causa do bug.

### Compromisso de MAIS DE UM DIA (nov/2026) — migration 204

Pedido de cliente (Tatiane): um evento de dois dias seguidos teve de ser
cadastrado duas vezes. `compromissos.data_fim` (opcional); **`data` segue
sendo o INÍCIO** — lembrete (JOB 1J), briefingCobre e Planejamento Semanal
olham `data`, então o lembrete sai antes do 1º dia e nada disso mudou.

- Regra única: `sora-backend/src/services/compromissoPeriodo.js`
  (`eval:compromisso-periodo`, 89 verificações, 21/21 mutações; roda feed,
  rotas e o handler do WhatsApp reais). Até 60 dias; fim igual ao início =
  um dia (`data_fim` nulo; o CHECK do banco exige fim > início).
- ⚠️ **NENHUMA CONSULTA FILTRA POR `data_fim`.** Quem busca pede `data` desde
  `inicioDaBusca(de)` (59 dias antes) e filtra no código — evento que começou
  antes da janela aparece, e nada quebra antes da 204.
- **Feed:** um evento POR DIA com `periodo: { dia, total, inicio, fim }` e o
  mesmo `raw`; evento de um dia sai IGUAL a antes (mesmo id `comp-<id>`,
  sem `periodo` — travado no eval). Briefing: "(dia 2 de 2)".
- **Rotas:** POST só manda a coluna quando há fim; PUT que muda só o início
  MANTÉM a duração (`fimAoMoverInicio`). Sem a 204: um dia grava como
  sempre (o PUT tenta de novo sem a coluna); "até" → 503 sem jargão.
- **WhatsApp:** "marca X de 27 a 28/11", "dias 27 e 28/11", "do dia 27 ao dia
  30", "dia 27 a 29 de novembro". ⚠️ Exige sinal de DATA (mês ou "dia"):
  "reunião de 9 a 11" segue horário; "dias 10 e 20" são dois dias soltos;
  "a 30 minutos"/"2 a 3 pessoas" não viram período. `preservarDataOriginal`
  impede a IA de resumir o período num dia. "minha agenda" mostra o evento
  UMA vez ("até sáb, 28/11" / "dia 2 de 3, até…").
- **Painel:** "Mais de um dia" + "Termina em" no formulário (mudar o início
  leva o fim junto), selo "Dia 1 de 2 · até 28/11", excluir apaga o evento
  inteiro; contagem da semana e "Próximos eventos" do dashboard contam UMA vez
  (`lib/agenda-periodo.ts`, `eval:agenda-periodo` compara o "até" com o
  backend em 88 casos).
- Fora (anotado): Planejamento Semanal recebe só o 1º dia de evento com hora.
- Testado em produção sem a 204 (API + tela); a parte com a 204 só depois de
  rodar (script pronto: `teste-agenda-prod.mjs` no scratchpad da sessão).

### Compromisso que SE REPETE a cada X dias (06/12/2026) — migration 213

Pedido de cliente (Renato): 01/12 a 30/12 aparecia no resumo da manhã TODO dia;
ele queria a cada 14 dias (01, 15 e 29/12). `compromissos.intervalo_dias`
(2 a 180; nulo = como sempre) com `data` e `data_fim` (até 1 ano).

- Regra no mesmo `compromissoPeriodo.js` (`validarRepeticao`,
  `proximaOcorrencia`, `marcasDoLembrete`); espelho em `lib/agenda-periodo.ts`.
  Feed, resumo da manhã e "minha agenda" só trazem as datas da série.
- ⚠️ **O lembrete sai antes de CADA data**, por marca própria:
  `lembrete_proximo` = próxima data a avisar; o JOB 1J avança de forma atômica.
  `lembrete_enviado` fica SEMPRE true num repetido, pra consulta comum do job
  não avisar em dobro. Quem gravar lembrete fora da rota usa `marcasDoLembrete`.
- ⚠️ `inicioDaBusca` passou de 59 pra 365 dias antes (série de 1 ano).
- Sem a 213: tudo como antes; só marcar "Repetir" responde 503 sem jargão.
- Fora (anotado): criar repetido por frase no WhatsApp; excluir uma data só da
  série; o Planejamento Semanal recebe só a 1ª data.
- `eval:compromisso-periodo` §4b (força bruta) e `eval:lembrete-compromisso`
  §11 (dezembro inteiro pelo cron real: 3 avisos, um por data).

### Google Agenda, Sora → Google (06/12/2026) — migration 214

Pedido de cliente (Cleiton): ser avisado pelo Google. Passo a passo do dono em
`docs/GOOGLE-AGENDA.md` (projeto `sora-play-512223`). ✅ Liberada a todos em 07/12. Só aparece com as
variáveis do Google no Render e, até `GOOGLE_AGENDA_LIBERADA=1`, só pra conta de testes.

- MÃO ÚNICA, num calendário "Sora" criado por nós. Escopo mínimo
  (`calendar.app.created`): não vê os outros calendários. Gmail ficou de fora.
- Backend: `services/googleAgendaEventos.js` (puro), `googleAgenda.js`,
  `routes/googleAgenda.js`, JOB 1X (a cada minuto). Painel:
  `components/agenda/GoogleAgendaCard.tsx`, `app/api/google-agenda/callback`,
  `app/oauth/google-agenda` (pública: no iPhone abre no Safari, sem login).
- ⚠️ **Leitura ESTRITA, nunca `montarFeed`:** ele engole erro e devolve vazio, e
  vazio aqui é "apague do Google". Só as CONTAS vêm dele, e por isso só saem se
  vierem pagas ou ausentes por mais de 1 hora.
- ⚠️ Gatilhos no banco adiantam `sync_em` de quem conectou; sem mudança não há
  leitura (egress). Campo novo que vá pro Google entra na lista do gatilho.
  Contas não têm gatilho: a cada 3 horas.
- Id do evento é fixo (hash de usuário + item): repetir nunca duplica. Evento
  que já passou fica no Google.
- Dia inteiro: o Google não avisa depois da meia-noite do dia, então o aviso vai
  pra véspera (18h, ou 9h quando é "1 dia antes").
- `eval:google-agenda` (banco e Google de mentira).
- Landing (07/12): `components/landing/GoogleAgendaShowcase.tsx`, depois da seção da
  Agenda em `/`, `/es`, `/oferta` e `/kit` (fora da `/financas`, que é só dinheiro),
  e uma pergunta no FAQ. ⚠️ "Funciona com", nunca "parceira"; nunca prometer mão dupla.

### Agenda do Outlook, Sora → Outlook (23/12/2026) — migration 240

Pedido de cliente que usa o Outlook no trabalho e no pessoal. Passo a passo do
dono em `docs/OUTLOOK-AGENDA.md`. Só aparece com as variáveis da Microsoft no
Render. ✅ Liberada a todos em 23/12 (testada pelo dono com o Outlook dele: 24 eventos); `OUTLOOK_AGENDA_LIBERADA=0` esconde de novo. Divulgada no FAQ da `/`, na lista de planos, nos Extras da `/sora` e na Novidade 1.53 (a cena da landing segue só Google).

- Irmã do Google: o conteúdo sai do MESMO `montarEventos`/`planejar`
  (`googleAgendaEventos.js`) e `paraOutlook` só troca o formato. Leitura
  estrita = `googleAgenda.lerAgenda`. Card: `GoogleAgendaCard provedor="outlook"`.
- ⚠️ Diferenças: a permissão é `Calendars.ReadWrite` (a Microsoft não tem "só o
  calendário do app"); o id do evento é DELA (`ids` na conexão + a chave numa
  propriedade estendida, para achar o evento depois de uma queda); o refresh
  token troca a cada uso e vence com 90 dias parado (renova a cada 30); UM
  aviso por evento (o mais perto). Sem como revogar o acesso pelo app.
- Desconectar mantendo o "Sora" e voltar: reaproveita o calendário e acha os
  eventos pela chave (`ids.__procurar`), sem duplicar.
- **Mais de uma conta Microsoft (23/12, migration 243):** até 3 (`MAX_CONTAS`).
  A chave da conexão é `(user_id, calendario_id)`; cada conta tem o próprio
  calendário "Sora" e recebe o MESMO conteúdo; as opções são as mesmas para
  todas (a conta nova copia as da 1ª). Reconectar acha a conta pelo e-mail
  (sem caixa) ou pelo calendário "Sora" reaproveitado. A tela fala em
  `contas[].id` = hash curto do `calendario_id`; `DELETE` com várias exige
  `conta` (400 sem). O cron reserva conta por conta. ⚠️ Sem a 243 o código
  roda igual, só a 2ª conta é recusada (e o calendário que criou é desfeito).
- Backend: `services/outlookAgenda.js`, `routes/outlookAgenda.js`, JOB 1Z.
  Painel: `app/api/outlook-agenda/callback`, `app/oauth/outlook-agenda`.
  `eval:outlook-agenda` (banco e Microsoft de mentira).

### Aniversários e datas comemorativas (nov/2026) — migration 205

Pedido de cliente (Tatiane): aba na Agenda com datas que se repetem todo ano,
lembrete UMA SEMANA antes (presente) e NO DIA. Tabela `aniversarios` (dia +
mês + ano opcional pra idade; tipo aniversario/casamento/data; ideia de
presente vai no aviso da semana). Pessoal (`user_id`), RLS ligada.

- Regra: `sora-backend/src/services/aniversarios.js` (`eval:aniversarios`,
  77 verificações, 25/25 mutações) + `lib/aniversarios.ts` no front (eval
  compara 2.125 casos com o backend). ⚠️ 29/02 cai em 28/02 em ano comum.
  Nascimento no futuro é recusado. Título sem "da/do" ("Aniversário: Ana").
- **JOB 1U** (a cada 30 min, 9h–22h SP): lê SÓ as datas de hoje e de daqui a
  7 dias (`paresDoDia`, inclui o 29/02 quando é 28/02 de ano comum). Cada aviso
  sai UMA vez por ano (`aviso_semana_ano`/`aviso_dia_ano`, reserva atômica
  antes de enviar); recusa provada da Meta desfaz a marca, falha ambígua não
  repete. "No dia" com briefing ligado fica com o briefing (exceto data criada
  hoje). Usa o modelo do lembrete de compromisso (`loki.compromissos`, já
  aprovado) com `direto: true`.
- Feed da Agenda: fonte `aniversario` (todo ano, `anos` = "faz 30 anos"),
  `editavel: false` — a tela abre o formulário próprio pelo `source`. Briefing
  mostra 🎂. "Só compromissos" mantém aniversários (`PESSOAIS`).
- Tela: aba "Aniversários" (`components/agenda/Aniversarios.tsx`, portal),
  botão do topo vira "Nova data" nela; mudar a data no PUT zera as marcas do
  ano. Sem a 205: lista `liberado: false`, criar 503 sem jargão, cron calado.
- Testado: evals + tela em produção com o servidor SIMULADO (backend estava
  suspenso na Render). Falta o teste ponta a ponta depois da 205.
- Fora (anotado): criar aniversário pelo WhatsApp ("marca aniversário da Ana
  dia 5/12" ainda vira compromisso de um dia) e listá-los no "minha agenda".

### Título do compromisso: grafia da pessoa e sem o "dia" (nov/2026)

Relato (Bruno): "marca Reunião com Pedro dia 18/11 as 8h" salvava
"Reunião com pedro dia". `eval:agenda-titulo` (handler real, 15/16 mutações).

- O reconhecimento continua todo em minúsculas (dezenas de regexes dependem
  disso). Só no fim `tituloCompromisso(base, dt, hr, grafia)` devolve a
  grafia: `grafiaPorPalavra` (`services/descricaoTx.js`). Trecho contínuo →
  fatia original, com pontuação ("Dr. Carlos"); data no meio → palavra a
  palavra. Pelo fallback de IA, `opts.original` (a frase da pessoa) vence o
  comando que a IA devolveu. Inicial maiúscula só se a 1ª palavra está toda
  minúscula ("iPhone" fica).
- Sai junto da data o que está COLADO nela ("dia", "no/na/pro/até",
  "próxima", "feira", "que vem") e o "às" da hora, por PALAVRA INTEIRA — a
  remoção por pedaço fazia "qua" (quarta) apagar o miolo de "quadra".
- **"dia N de mês"** lê o mês (antes "dia 5 de janeiro" em novembro = 5/12;
  sem ano, a próxima vez que a data acontece). Só o formato COM "dia": ele já
  era data, então nenhuma frase muda de rumo (agenda × tarefa × nota) — o
  eval compara com a cópia congelada do parser antigo em 1.050 frases. "5 de
  dezembro" sem "dia" segue não sendo data ("Rua 25 de Março").
- Tarefa já usava a frase original — só a Agenda perdia a grafia.

## Fatura do Banco Inter em PDF entrava como receita (dez/2026)

- A coluna "Beneficiário" vazia sai como traço antes do valor
  (`SERTAO - R$ 34,68`) e era lida como sinal negativo: todas as compras viravam
  Recebimento e sumiam dos gastos e da fatura. `tracoEhColuna` em
  `lib/importar-pdf.ts`; crédito no Inter vem com "+" (`eval:importar-pdf` §10).
- ⚠️ Sem o PDF real do Inter: a regra saiu dos lançamentos gravados.
- ⚠️ PENDENTE: no Inter a parcela vem com a data da COMPRA ORIGINAL
  ("Parcela 03 de 11"), então cai na fatura daquele mês, não na atual.

## Movimentações do dia × pagamento de fatura (04/12/2026)

Relato (Renato): "comprei 100 no crédito, registrei 'paguei a fatura', e a
agenda mostra débito de 200" (dia dele: Agenda −4.199,04 × Transações −2.474,52).

- O feed (`services/agendaFeed.js`, fonte 8, `incluirTransacoes`) somava TODA
  transação, inclusive pagamento de fatura (`transferencia=true`): a compra no
  cartão entrava e o pagamento dela também.
- Agora cada evento sai com `neutra` = `ehTransferencia` de
  `resumoTransacoes.js` (a MESMA regra do resumo: fatura, transferência, ajuste
  de saldo, "não considerar"), e as arquivadas ficam de fora (backend ed1c6c2).
- Tela: `lib/agenda-movimentacoes.ts` (`eval:agenda-movimentacoes`) soma só o
  que não é neutro; a linha neutra continua na lista, cinza, "não entra no
  total". Dia só com neutras não mostra total na célula do calendário.

## Saúde: ciclo, sintomas e cuidados (07/12/2026, pedido da Tatiane)

Abas Ciclo, Sintomas e Cuidados + `/grow/saude/relatorio` (PDF pela impressão).
Premium, Platinum e vitalício (`grow_saude` + `requireGrow`). Migration 216.
- **Backend:** regras puras em `services/ciclo.js` e `services/saudeDiario.js`
  (`eval:ciclo-menstrual`, `eval:saude-diario`); rotas `routes/saudeDiario.js`;
  WhatsApp `handlers/saudeDiario.js` (frase estrita, ANTES do interpretador e da
  IA); lembretes JOB 1Y (`services/saudeLembretes.js`). O front só desenha
  (`lib/saude-diario.ts`, `components/saude/diario/`).
- ⚠️ **Dado sensível: sempre por `user_id`, nunca por grupo.** Ciclo e sintomas
  não vão pra IA, Agenda, Google Agenda, MCP, widget, log nem cache do navegador
  (chave `saude:intimo:`). Cuidados aparecem na Agenda da própria pessoa.
- ⚠️ **Nenhum pixel de anúncio em `/grow/saude`** (`lib/pixels.ts`): o do Meta
  envia sozinho a URL e o texto dos botões. Pixel não se descarrega, então a
  Saúde abre com carregamento completo se a página já tem pixel (`GuardaSaude`).
  Medido: 0 chamadas na Saúde × 11 em Transações. A Utmify também rodava no app
  de iPhone; agora não roda.
- ⚠️ Estimativa, nunca garantia nem diagnóstico; a janela fértil não serve pra
  evitar gravidez. Atraso não "rola" a previsão pra frente.
- ⚠️ **iPhone:** desde 09/12/2026 o Ciclo e a Pressão aparecem no app como no site.
  NUNCA esconder aba no app "até a Apple aprovar": é o que a regra 5.6 recusa
  (ver "Histórico da revisão" em docs/APP-STORE.md). Dado de saúde novo = rever a
  Privacidade do app na loja ANTES do envio. No Android a Saúde inteira fica fora.
- Impressão: o painel rola por dentro; o CSS do relatório solta a altura
  (`*:has(#relatorio-saude)`), senão o PDF sai cortado na 1ª página.

## Bem-estar: emoções × sintomas (08/12/2026, pedido da Tatiane)

Emoções no registro de humor (todos com Grow) e, no Premium/Platinum/vitalício,
sintomas do dia, cruzamento, alertas e seção no relatório. Migration 217; sem
ela `GET /grow/bem-estar` devolve `pronto:false` e o humor funciona como antes.
- A conta é só do backend, sem IA: `services/bemEstar.js` (`eval:bem-estar`).
  Tela: `components/grow/EmocoesCorpo.tsx` e `lib/bem-estar.ts`.
- ⚠️ `emocoes`: null = não respondeu (um toque); `[]` = respondeu "nenhuma".
  Só dia respondido entra na conta.
- ⚠️ `sintomas.origem='humor'` = marcado no humor e ainda não detalhado. O humor
  só tira ou move esses; editar na Saúde limpa a origem.
- ⚠️ **Não afrouxar a régua de padrão** (14 dias, 4 juntos em 3 épocas, o dobro
  dos outros dias, Fisher + FDR 0,03): com FDR 0,10 o acaso virava padrão.
  Simulado: falso em 0,8% a 3,3%; relação real achada em 96%. O texto diz que
  aparecem juntas, nunca que uma causa a outra.
- Humor ruim em 8 de 14 dias, ou humor 1, mostra o CVV (188), em todos os planos.
- Android: só emoções (sem sintomas, padrões e alertas). `/grow/bem-estar` também
  não carrega pixel nem guarda humor no cache em disco.
- WhatsApp: "não estou bem" gravava humor 4; agora grava 2.

## Bem-estar: gráfico de tendência (15/12/2026, crítica da Tatiane)

`components/grow/TendenciaBem.tsx` + `lib/tendencia-bem.ts` (`eval:tendencia-bem`).
Trocou o gráfico de duas linhas e o cartão de sono (recharts saiu da página).
- "Tudo" = três faixas no mesmo calendário, cada uma com um desenho (linha,
  blocos, barras). ⚠️ Não sobrepor num eixo só: humor é 1 a 5 e sono é em horas.
- ⚠️ O eixo é o calendário: dia sem registro fica vazio e a linha vira pontilhada.
- 3 meses = média por semana. A comparação com o período anterior só aparece com
  registros suficientes nos dois (4, 8 ou 20).
- Duas buscas: `bem:humor:<phone>` (30 dias, manda no período dela e recebe o
  toque otimista) e `…:tendencia` (182 dias, só nesta tela). Nenhuma vai pro disco.
- ⚠️ `--muted-foreground` e `--card` NÃO existem no `globals.css`: `hsl(var(--…))`
  com elas sai preto. Usar `--fg-muted` e `--bg-card`. Outros gráficos em recharts
  ainda têm esse erro (datas e números do eixo somem no tema escuro).

## Nutrição "zerava" às 21h (relato do André, corrigido 08/12/2026)

"Hoje" era `toISOString()` (UTC) na tela, em `routes/saude.js` e no zap: depois
das 21h as refeições do dia iam pro histórico e o que se registrava caía no dia
seguinte (também água, treino, exame e medida). Agora `hojeSP`/`useHoje`. Os
registros antigos feitos depois das 21h continuam no dia seguinte.

Na mesma data (08/12/2026): hábitos, manutenções e a **Agenda do WhatsApp**
também usavam o dia UTC ("amanhã" dito às 22h marcava depois de amanhã). ⚠️ Em
`handlers/grow.js` usar `agoraSP()`/`hojeSP()`, nunca `new Date()` como "hoje"
(`eval:agenda-noite`). "Meus remédios", "consultas" e "tomei X" no zap saíam por
`grupo_id` e mostravam os do parceiro; agora são por `user_id`.

## Pressão arterial (08/12/2026, pedido do dono)

Aba `/grow/saude/pressao` (Premium, Platinum e vitalício; no app de iPhone também desde 09/12/2026). Migration 218. Regra pura em `services/pressao.js` (`eval:pressao`): faixas, médias, validação e leitor do WhatsApp.

- ⚠️ O WhatsApp da pressão roda ANTES da pergunta pendente e antes da IA (`capturaPressao` no `webhook.js`): senão "minha pressão tá 12/8" responderia "de qual conta?". A frase precisa ter "pressão"; "12/8" sozinho nunca é medida. A pergunta pendente continua aberta.
- ⚠️ O eval passa todas as frases do `sora-commands.ts` e do eval do interpretador pelo leitor. Afrouxou a frase? Rode.
- Medida em casa: abaixo de 130/80. De 130/80 a 134/84 é "no limite" (12/8 não pode soar como alarme). 180 ou 110: medir de novo, 192 com sintomas. A orientação sai em qualquer plano e até se o banco falhar. Nunca escrever diagnóstico nem sugerir remédio.
- A pressão de outra pessoa não é gravada.

## Compromisso: descrição, anexos e aviso "Outro" (08/12/2026, sugestão do Juhlyan)

- **Descrição:** coluna `descricao` (já existia na 035). Vai no card, no Google Agenda e no lembrete. ⚠️ No lembrete sempre por `resumoDescricao` (uma linha, 200 caracteres): quebra de linha em parâmetro de template derruba o aviso na Meta.
- **Aviso:** 1h30, 2 horas e "Outro" (1 minuto a 2 dias: `antecedenciaValida`, a janela do JOB 1J). No WhatsApp, "1h30 antes" e "1 hora e meia antes". ⚠️ "15h 30 min antes" (com espaço) é evento às 15h com aviso de 30 min.
- **Anexos (migration 219):** `services/anexosAgenda.js` (`eval:anexos-agenda`), até 5 de 10 MB, na cota do Drive. JOB 2A apaga 90 dias depois da última data do compromisso.
  - ⚠️ A limpeza só toca em caminho `{pessoa}/agenda-…`, nunca no que um item do Drive aponta, e leitura que falha não apaga nada.
  - "Guardado" = existe `dados_itens.arquivo_url` com o mesmo caminho (sem cópia). Apagar no Drive um arquivo que ainda está num compromisso tira só o item.
  - A linha sobrevive ao compromisso apagado (`on delete set null`, sem FK de pessoa) pra limpeza achar o arquivo.

## Hábito "a cada X dias" (08/12/2026, sugestão de cliente)

Migration 220: `habitos.intervalo_dias` (2 a 365; NULL = dias da semana, como sempre), `intervalo_inicio`, `intervalo_desde`. Regra pura em `services/habitoIntervalo.js`, porte em `lib/habito-intervalo.ts` (`eval:habito-intervalo` nos dois repositórios).
- Próxima vez = última vez FEITA + X. Venceu e não fez: continua na lista de hoje. Dia passado sem marcar não pesa em "dia perfeito", heatmap nem resumos.
- Sequência em VEZES (folga de 20%). As conquistas "N dias seguidos" ignoram esses hábitos.
- ⚠️ "O hábito é de hoje?" se responde só com `ehDoDia` (nunca `dias_semana.includes`): painel, card do Dashboard, JOB 1H, "fiz todos", "hábitos".
- ⚠️ A última vez pode ser mais antiga que a janela de `registros`: `comHistorico` manda `feitos_antes`.
- `intervalo_desde` só nasce quando a data é escolhida na EDIÇÃO: marcações anteriores deixam de empurrar a próxima.
- WhatsApp: "novo hábito trocar o filtro a cada 15 dias" (também quinzenal, mensal, "de 10 em 10 dias"); "novo hábito …" vai direto ao Grow, sem IA.
- ⚠️ **Em aberto:** `habitos.horario_lembrete` (o "Lembrete no WhatsApp" de cada hábito) não é lido por nenhum cron. Só o lembrete geral de Gerenciar envia.

## Metas de vida (09/12/2026, pedido da Tatiane)

Grow → **Metas de vida** (`app/(app)/grow/metas`): metas que não são de dinheiro. Migration **221** (`metas_vida`, dado da PESSOA). As de dinheiro continuam em Finanças → Metas (link nos dois sentidos).
- 3 tipos: **hábito** (conta os dias marcados desde `inicio`; "Desde o começo" usa o 1º registro), **peso** (de `peso_inicial` até `alvo` kg, pelo último registro de `pesos` feito DEPOIS do início) e **contagem** (soma à mão; `base` = o que já tinha, fora do ritmo).
- ⚠️ O cálculo é SÓ do backend (`services/metaVida.js`, `eval:meta-vida`, 19 mil casos): o painel recebe `progresso` pronto, sem porte. Ritmo só depois de 7 dias (peso: 14); previsão nunca é hoje; 100% só quando alcança.
- `concluida_em` é gravada na 1ª vez que chega (`acabouDeConcluir` dispara o confete uma vez). Mudar alvo, início ou hábito na edição, ou desfazer a soma, reabre.
- Rotas em `routes/grow.js` (`/metas-vida`, `/opcoes`, `/:id/progresso`): o hábito é contado com `count`, nunca baixando linhas (limite de 1000). Sem a 221: lista vazia com `indisponivel` e 503 nas escritas.
- ⚠️ **Peso é Saúde:** criar meta de peso exige Premium/Platinum (`temGrowPremium`); no app Android o tipo e os cards de peso somem (`semAndroid` da Saúde); a aba está em `ROTAS_SEM_PIXEL`. O ritmo do peso só descreve, nunca opina (sem conselho de saúde).
- "Resetar conta" com o Grow apaga as metas (`routes/users.js`); excluir a conta apaga por cascata.
- Ideias que ficaram de fora: meta ligada a Leituras/Estudos, aviso no WhatsApp ao marcar o hábito ("124 de 300").

## Páginas no Drive (12/12/2026, sugestão do Heraldo)

Terceira aba do Drive (`/grow/dados?aba=paginas`): "algo tipo o Notion, porém simples". A **Nota** é texto corrido; a **Página** é feita de linhas com tipo (texto, título, subtítulo, checklist, lista, numerada, destaque, divisória) e pode ter **páginas dentro** (6 níveis).

- **Migration 222** (`paginas`). Sem ela a lista volta `liberado: false` e a aba diz "ainda estão sendo liberadas".
- Backend: `services/paginasDrive.js` (limites no topo), rotas em `routes/dados.js`. Frontend: `lib/paginas.ts` (regras puras), `components/dados/{PaginasDrive,EditorPagina,LinhaPagina}.tsx`. Evals: `eval:paginas` nos dois repositórios.
- ⚠️ **Cada linha é um `<textarea>`, não `contentEditable`:** teclado de Android não dispara `keydown` confiável, por isso Enter/atalhos são tratados no texto que chega (`onChange`).
- ⚠️ **`versao` protege de dois aparelhos:** salvar com versão velha responde 409 com `atual`, e a pessoa escolhe qual fica. Nunca regravar por cima calado.
- ⚠️ O editor é `z-[70]`: acima do menu (60) e **abaixo** da confirmação (80). Subir esconde o "Apagar esta página?".
- Página em branco fechada sem nada escrito é apagada sozinha. Apagar a mãe apaga as de dentro (a confirmação diz quantas).
- Fora de propósito: foto/arquivo na página, tabela, negrito, WhatsApp.

## Subtarefas e arquivos na tarefa (12/12/2026, sugestão do Heraldo)

Tarefa **e** compromisso têm subtarefas, cada uma com data, hora, observação e arquivos. A tarefa também ganhou arquivos próprios.

- **Migration 223** (`subtarefas` + `tarefa_anexos`). Sem ela `liberado: false` e as telas escondem a seção.
- Backend: `services/subtarefas.js`, `services/anexosTarefa.js`, rotas em `routes/grow.js`. Frontend: `components/grow/Subtarefas.tsx` (a mesma nas duas telas), `lib/useSubtarefas.ts`, `AnexosCompromisso` com a prop `dono`. Evals: `eval:subtarefas` nos dois.
- Subtarefa com data entra na **Agenda e no briefing** (`agendaFeed.js`, fonte 6b) como "Subtarefa: X (Tarefa)"; feita, ou com a tarefa concluída, some.
- ⚠️ Em tarefa já salva cada mudança **grava sozinha** (o "Cancelar" não desfaz, e o texto da tela diz). Em tarefa nova fica em rascunho e sobe com o "Criar", inclusive o nome digitado sem Enter.
- ⚠️ Se uma gravação falha, os campos voltam a contar como "não salvos" (`gravar` em `EditarSub`), senão a próxima mandaria só o outro campo e a mudança se perderia.
- ⚠️ O feed vai só até 6 meses: subtarefa cujo compromisso está mais longe busca o compromisso na lista ao tocar (`abrirEvento`).
- **Arquivos:** ficam enquanto a tarefa está aberta e saem 90 dias depois de concluída (JOB 2A); os de subtarefa de compromisso, 90 dias após a última data dele; os guardados no Drive ficam. Contam na cota do Drive (caminho `tarefa-…`).
- Regras simples de propósito: concluir a tarefa **não** marca as subtarefas, nem o contrário; compromisso que se repete tem **uma lista só** para todas as datas; não vai para o Google Agenda, nem para o aviso diário de tarefas, nem para o WhatsApp.

## Tarefas do compromisso na lista geral (15/12/2026, sugestão da Tatiane)

As subtarefas de um compromisso aparecem em **Tarefas** (Lista, Quadro, "Pra agora"), uma linha cada, com a etiqueta do compromisso. **Nada é copiado:** continuam em `subtarefas`, então o que muda num lugar vale no outro. **Sem migration.**

- Frontend: `lib/tarefasEvento.ts` (`itensDeEvento` vira a linha no formato da lista; `eval:tarefas-evento` compara com `compromissoPeriodo.js`), `components/grow/TarefaDeEvento.tsx` (etiqueta e janela de editar, com o `EditarSub` do compromisso). Backend: `GET /subtarefas` devolve `eventos` (vazio no plano sem Agenda; se a leitura falhar, as subtarefas vêm mesmo assim).
- **Dia:** com data, a dela. Sem data, o dia do compromisso (a próxima vez, se repete), e **nunca conta como atrasada**; depois que ele passa vai para "Sem prazo".
- ⚠️ Na página, toda ação confere `ehDeEvento(t)` antes: o id é de `subtarefas`, não de `tarefas`. Não existe "Em progresso" para elas.
- **Reagendar várias** aceita as duas: o pedido leva `{ ids, subtarefas }` e a resposta marca `sub: true`, que o "Desfazer" devolve para saber a tabela.
- `/grow/agenda?abrir=<id do compromisso>` abre o compromisso (a janela usa no "Abrir").
- Fora de propósito: lista de tarefas do WhatsApp, aviso diário de tarefas e resumo do painel (as com data já vão pela Agenda e pelo briefing).

## Reagendar várias tarefas de uma vez (12/12/2026, sugestão da Tatiane)

Botão **"Selecionar"** (Lista e Quadro), "Selecionar todas" por grupo/coluna, barra "N selecionadas" → folha "Para quando?" (Hoje, Amanhã, Segunda, Em 7 dias ou outra data). Atalho **"Reagendar"** na faixa "Pra agora": já abre a folha com todas as atrasadas marcadas. Depois, aviso com **"Desfazer"** (12 s). **Sem migration.**

- Backend: `services/tarefasLote.js`, rotas `POST /api/grow/tarefas/reagendar` e `…/reagendar/desfazer`. Frontend: `lib/tarefasLote.ts`, `components/grow/ReagendarTarefas.tsx`, estado na página. `eval:tarefas-lote` nos dois repositórios.
- Muda **só o dia**: horário, prioridade, projeto e as datas das subtarefas ficam (a folha diz). Google Agenda acompanha pelo gatilho da 214.
- Concluída, apagada ou de outra pessoa é **ignorada e contada**, nunca erro. Até 500 por pedido, gravadas de 100 em 100 (`faltaram` se uma parte falhar).
- Desfazer devolve o prazo exato de cada uma e só mexe na que **ainda está** no dia do lote: quem foi mudada depois fica como está.
- A data mínima no servidor é **ontem** de São Paulo: quem está a oeste ainda está em "hoje" lá.
- A seleção atravessa busca, filtro e troca de visão; a folha lista todas (dá para desmarcar ali) antes de mudar.
- ⚠️ Na seleção só o cartão tem `onClick`; caixinha e título sobem até ele. Outro `onClick` ali dentro marcaria duas vezes.
- ⚠️ Caixinha é `rounded-sm`: com `rounded-md` (10px no tema) saía redonda, igual ao "concluir".
- `body[data-rodape-aberto]` esconde o "+" do celular enquanto a barra ou o aviso está na tela.

## Despensa com quantidade (14/12/2026, sugestão do Heraldo)

Item com quantos tem em casa, − e +, "avisar quando sobrar" e "quero ter em casa". Migration 227.

- **Regra:** `sora-backend/src/services/despensa.js`, portada em `lib/despensa.ts` (`eval:despensa` compara as duas). Item contado tem a situação DERIVADA da quantidade (0 = acabou; ≤ mínimo = acabando). `quantidade` null = item sem contagem, com os 3 botões de sempre.
- **Lista de compras:** acabando/acabou cria UMA linha pendente (`despensa_item_id`) pedindo o que falta pro ideal; repor tira a linha. Marcar comprado soma na despensa e grava `reposto`; desmarcar tira exatamente isso.
- ⚠️ **Baixa é DIFERENÇA, nunca total** (`POST /grow/despensa/:id/ajustar {delta}`, com compare-and-swap): duas pessoas da casa ao mesmo tempo contam as duas. A tela junta os toques de meio segundo num pedido só (`useAjustes`) e manda o pendente ao trocar de aba ou minimizar.
- ⚠️ **Sem a 227**, `GET /grow/despensa` responde `contagem: false` e a tela mostra o modo antigo. O "sim" fica guardado no servidor; o "não" é conferido de novo.
- **Tela:** `components/grow/Despensa.tsx` + `DespensaEditor.tsx`. O filtro guarda quem estava no estado na hora do toque, pra o cartão não sumir debaixo do dedo. No celular o cadastro fica recolhido até digitar.
- **WhatsApp:** `services/despensaComando.js` (leitura) + `handlers/despensa.js`, sem IA, ANTES do `interpretarRapido`. ⚠️ Frase sem a palavra "despensa" ("usei 2 pastas de dente") só vale se o item existe na despensa, e frase com cara de dinheiro nunca entra.
- ⚠️ **"comprei 5 X pra despensa" soma na despensa**; sem a trava virava despesa de R$ 5,00 (achado no teste com o banco real). "comprei 50 DE arroz pra despensa" continua dinheiro. "o que está acabando" é resolvido por `ehVerDespensa`: antes a IA respondia contas a pagar.
- Bug antigo corrigido junto: a página da Casa sempre abria em Compras (o efeito regravava a aba antes de ler a guardada).

## Estudos: módulos e aulas (14/12/2026, sugestão do Heraldo)

Pedido: ao registrar um curso ou concurso, cadastrar módulos e aulas com a duração e ver o progresso ao marcar. Migration **230** (`aulas_estudo`, `disciplinas.ordem`, `cursos.aulas_contam_tempo`).

- **O módulo É a `disciplinas`** (o registro de estudo já usava). A tela chama de "módulo" em curso online/idioma/outro e de "disciplina" em concurso/faculdade; a aula vira "tópico" no concurso (`palavras(tipo)`). Aula sem módulo é permitida (`disciplina_id` null, `curso_id` preenchido).
- Regras: backend `services/conteudoCurso.js` (`eval:conteudo-curso`), tela `lib/conteudo-curso.ts` (mesmo nome de eval, compara `resumir`/`ordenar` com o backend). Progresso pelo TEMPO se todas as aulas têm duração, senão pela quantidade; 100% só com tudo marcado. ⚠️ Curso com aula ignora `progresso_pct` do formulário: a coluna vira cópia do cálculo; sem aula, continua manual.
- ⚠️ **Marcar UMA aula cria uma `sessoes_estudo`** (tipo aula, hoje, duração dela) e guarda em `sessao_id`; desmarcar apaga só essa. Desligável por curso ("Somar ao tempo de estudo"). **Marcar o módulo inteiro não soma tempo** (pra quem já estava no meio). Sessão registrada pelo modal com a aula escolhida marca com `registrar: false`, senão contaria em dobro.
- Tela: `/grow/estudos/cursos/[id]` (todos os tipos; `components/estudos/ConteudoCurso.tsx` + `FolhasConteudo.tsx` + `MontarConteudo.tsx`). O cadastro do curso também aceita módulos e aulas. Concursos e Faculdade leem o mesmo `useConteudoCurso` e mostram 1/3 por disciplina.
- `lerLista` entende lista colada da plataforma ("Seção 1: …", "0 / 3 | 12min", duração na linha de baixo em mm:ss), marcadores, recuo e "Português: crase; pontuação". Mexeu nela, rode o eval.
- Excluir curso online leva os módulos junto; concurso/faculdade mantém a disciplina e leva os tópicos. O tempo registrado fica sempre.
- Corrigido junto: PUT/DELETE de `/api/estudos/*` agora filtram por `user_id` (antes bastava o id); "hoje" em São Paulo nos gráficos e na sequência; "Estudar" num curso já vem ligado a ele; "Faltam N dias" contava um a mais; excluir usava `confirm()`, que não aparece no navegador do WhatsApp; módulos de curso online aparecem pelo nome do curso no resumo e em "minhas disciplinas".


## Sora Wrapped (redesenho dez/2026)

- **Visual:** cartaz duotone (cor chapada + 1 forma grande animada), Bricolage Grotesque + Instrument Serif itálico (`components/wrapped/fontes.ts`, carregadas só no Wrapped). Tudo em `cqw/cqh`: o mesmo slide serve pro celular (tela cheia), pro computador (card 9:16) e pra imagem do story.
- **Movimento** (`components/wrapped/wrapped.css`): o estilo base é o estado FINAL; as entradas animam a partir do escondido. `.wr-congelado` desliga tudo → é assim que a imagem do story sai completa.
- **Player** (`WrappedPlayer.tsx`): tocar à direita/esquerda, SEGURAR pausa, transição em círculo a partir do toque; a barra de progresso é o relógio (`onAnimationEnd`). Faixa na cor do fundo no topo de todo slide: sem ela, barras/botões somem na forma de mesma cor.
- **Som** (`lib/wrapped/som.ts`): trilha 124 BPM e efeitos gerados por Web Audio, nada baixado. Liberado no clique que abre (`som().desbloquear()`); mudo salvo em `localStorage['sora-wrapped-som']`. ⚠️ Em teste com Playwright, silenciar antes (a janela abre na tela do dono).
- **Story:** compartilhar redesenha o slide fora da tela em 1080×1920 (margem pra interface do Instagram + rodapé forsora.com) e manda pela folha do celular; sem ela, baixa o PNG.
- **Período:** mês passado / este mês / ano (São Paulo). Nos dias 1–7 abre no mês passado (é o que o aviso do WhatsApp promete); em janeiro, "o ano" é o que acabou.
- **Números novos** (`sora-backend/src/services/wrappedExtras.js`, eval `wrappedExtras.eval.js`): ritmo dia a dia/mês a mês + pico, dia da semana (≥ 8 dias de dado), favorito por CONTAGEM (≥ 3 idas, sem "Outros"), dias com registro. Grow: estudo (minutos, sessões, aulas), treinos, metas de vida concluídas, emoção mais frequente — cada consulta tolera tabela ausente.
- Dinheiro na moeda base do grupo (`formatadores(moeda)` em `lib/wrapped/build.ts`). O aviso "Instalar Sora" não abre no Wrapped.
- `/wrapped-demo` (dados de `lib/wrapped/mock.ts`) só fora da produção. ⚠️ Nesta máquina o `next dev` cai sem memória: testar em produção com a conta comercial.
- O Wrapped do Negócios (`app/negocios/wrapped`) tem código próprio e NÃO foi redesenhado.

## Veículos (29/12/2026, sugestão do Fábio) — migration 252
- **Aba `/grow/veiculos`** (Premium+, `grow_veiculos`, menu Organização). Veículo: tipo, apelido, marca, modelo, ano, placa, cor, KM. Manutenção: tipo (óleo, pneus, revisão, preventiva, corretiva, peças, lavagem, outro), data (nunca futura), KM, valor, onde, peças, observação e **próxima** por KM e/ou data.
- **Regra no backend** `services/veiculos.js` (`npm run eval:veiculos`, 29): KM de hoje = maior entre o do carro e o dos serviços; por tipo vale só a manutenção MAIS RECENTE ("outro" agrupa pela descrição); status vencida / perto (≤1.000 km ou ≤30 dias) / ok. A tela só desenha.
- **Família:** `grupos.grow_compartilha_veiculos`, padrão LIGADO (decisão do dono). Sempre no grupo ativo; privado = só os seus. Toggle em Gestão compartilhada.
- **Finanças:** o gasto é criado pelo PAINEL na rota de Transações (`🔧 Manutenção do veículo`, data do serviço, conta ou cartão; contas conectadas e de outra moeda ficam fora) e só o id vai em `veiculo_servicos.transacao_id`. Editar valor/data acompanha o gasto; excluir pergunta se apaga o gasto; excluir o veículo mantém os gastos.
- **Agenda:** próxima com data vira evento `veiculo` (fonte 6A do `agendaFeed`, família "Veículos"). A por KM fica só na aba. Sem lembrete no WhatsApp nem comando de zap (2ª fase, se o dono quiser).
- **Testado em produção (29/12, conta de testes, tudo apagado depois):** API 26/26 (validações, KM, próximas, Agenda, privado, saldo ida e volta, exclusão em cascata) e tela a 390px (registrar lavagem lançando numa conta e excluir apagando o gasto: saldo 1000→955→1000). O backend grava o nome OFICIAL da categoria ("Manutenção do veículo"; o 🔧 fica em `categorias.icone`), igual às outras transações.
- ⚠️ App do iPhone mostra a aba (abre o site): incluir "Veículos" na descrição e nas notas da próxima versão enviada à Apple.

## Mapa dos sonhos (30/12/2026, pedido do dono) — migration 255

Grow → Metas de vida → subaba **Mapa dos sonhos** (`?aba=mapa`, `components/grow/metas/MapaSonhos.tsx`). Fotos das metas num mosaico por **partição balanceada** (`montarLinhas` em `lib/mapa-sonhos.ts`, `eval:mapa-sonhos`: 4000 mosaicos + 2000 papéis de parede): escolhe a divisão em linhas que deixa cada uma mais perto da altura alvo (custo em log, simétrico), e TODA linha fecha na largura, a última inclusive. ⚠️ O encaixe guloso deixava vão no fim, e o custo que pesava só a linha alta juntava tudo numa linha baixa: os dois já foram testados e trocados. Poucas fotos (menos de ~75% de uma linha) ficam na altura alvo. Papel de parede: `linhasDoPapel` repete as fotos até cobrir a tela, só linhas completas.
- Cada foto vira DUAS no aparelho (`lib/mapa-sonhos-imagem.ts`): grande 1600 px (apresentação e papel de parede) e pequena 640 px (mosaico), WebP (JPEG no Safari que não gera WebP). Sobe por link assinado: preparar → storage → confirmar.
- ⚠️ **Contam no espaço do Drive** (decisão do dono): `espacoDrive.usoDoDrive` lê `mapa_sonhos_fotos` para não tratá-las como órfãs. Caminho sempre `{pessoa}/mapa-…`; envio não confirmado em 24h é limpo ao listar.
- ⚠️ **Egress:** o backend reaproveita o mesmo link assinado por horas (`services/mapaSonhos.js`), e o upload grava cache de 1 ano: o navegador não baixa tudo de novo a cada visita. A chave SWR `mapa-sonhos:` fica fora do cache em disco (links assinados).
- Foto ligada a UMA meta: de vida (progresso pelo mesmo `montarMetas` da aba) ou de dinheiro (guardado + investido, do grupo). Alcançada → selo "Conquistado" e vai para a faixa Conquistas.
- Palavra do ano (`mapa_sonhos`): em dezembro o rótulo já é do ano seguinte (`anoDaPalavra`). Modo apresentação (tela cheia, zoom lento, sem zoom com menos movimento) e papel de parede 1080×2340 (Compartilhar no celular, download no computador).
- Testado em produção 30/12 (comercialsora, tudo apagado depois): upload de 8 formatos, edição, meta de dinheiro e de vida (selo), palavra, apresentação, papel de parede, Drive contando 2 arquivos por foto, celular claro/escuro.
- "Resetar conta" com o Grow apaga as fotos e os arquivos (`routes/users.js`). Mesmo acesso das Metas de vida (`requireGrow`).


## Mapa dos sonhos: quadro livre (31/12/2026, pedido do dono) — migration 256

Seletor **Quadro | Mosaico** (padrão Quadro). Quadro **deitado 4:3 ou em pé 9:16** (padrão pela tela: em pé no celular). Fotos soltas e sobrepostas: arrastar, girar e mudar o tamanho (alça do canto / dois dedos / setas, + e -, [ e ]), moldura simples, polaroid ou fita, zoom e enquadramento dentro da moldura, Frente/Trás. Código: `components/grow/metas/QuadroMapa.tsx`; regras puras em `lib/mapa-sonhos.ts` (`espalhar`, `lugarLivre`, `posicoesDoQuadro`) com eval; backend `salvarQuadro`/`salvarAjustes` (`PUT /mapa-sonhos/quadro` e `/ajustes`).

- Posição em PROPORÇÃO do quadro (`quadro.deitado` e `quadro.em_pe` separados, jsonb): igual no celular e no computador.
- ⚠️ Foto sem lugar salvo é arrumada no painel de forma determinística (semente = id). No primeiro mexer, salva o lugar de todas as pendentes, senão o quadro pularia quando entrasse foto nova.
- ⚠️ Rolagem no celular: só a foto ESCOLHIDA tem touch-action none. Toque escolhe, depois arrasta.
- Salvar: cache na hora + lote 0,7 s depois (fila por formato), também no pagehide.
- Sem a 256 o backend lê sem as colunas novas (`comColunas256`) e o salvar responde 503 `migration_256`.

### Corte, tamanho do quadro e frases (31/12/2026) — migration 257

- **Cortar foto** (`CortarFotoMapa.tsx`): retângulo livre ou travado (Original, 1:1, 4:5, 3:4, 16:9, 9:16). Fica em `recorte` como `{x,y,w,h}` (fração da foto); o arquivo não muda. Substituiu o zoom da 256 (`{z,x,y}` antigo ainda é lido por `corteDaFoto`). Sem corte = `corteCentral` (o mesmo aparo do mosaico). ⚠️ O corte só vale no QUADRO; mosaico, apresentação e papel de parede usam a foto inteira.
- **Tamanho do quadro**: − / + de 0,5 em 0,5 (deitado até 3×, em pé até 2×), em `mapa_sonhos.tamanho`. ⚠️ O y é fração da ALTURA: ao mudar, `reescalarAltura` regrava o y de tudo para nada sair do lugar (o espaço novo fica embaixo).
- **Frases soltas** em `mapa_sonhos.textos` (lista inteira, até 60, salva com `PUT /mapa-sonhos/textos`): 5 fontes (`fontesMapa.ts`: Inter, Caveat, Instrument Serif, Bebas Neue, Pacifico da marca; `preload: false`), 7 cores, fundo nenhum/etiqueta/faixa escura. ⚠️ `l` da frase é o tamanho da LETRA (cqw do quadro, que é @container), não a largura. Frase vazia some ao fechar e o backend descarta.
- Sem a 257: a lista lê `palavra, modo, formato` (`configDoMapa` tenta 257 → 256 → só palavra); frase e tamanho respondem 503.

### Layout por aparelho e card flutuante (31/12/2026)

- **Formato por aparelho**: o formato não vem mais do servidor (`data.formato` ignorado). Fica no localStorage, `sora-mapa-formato-pc` / `sora-mapa-formato-celular` (useSyncExternalStore); padrão deitado com 640px ou mais, em pé abaixo. Como o lugar de cada foto já é por formato (`quadro.deitado` / `quadro.em_pe`), a pessoa monta um quadro pro computador e outro pro celular.
- **Barra no topo**: Quadro|Mosaico, Deitado|Em pé, Adicionar frase, Rearrumar e o tamanho numa linha; o quadro ocupa a largura toda (em pé: `max-w-[440px]`).
- **Card de edição** (computador, `lg`): portal `fixed` de 340px AO LADO do quadro quando sobra espaço (o em pé é estreito); sem espaço, por cima, do lado oposto ao item. Minimizar/Abrir; Pronto fecha. No celular continua a gaveta de baixo com abas.
- **Deitado e em pé são quadros independentes** (31/12, pedido do dono): fotos, moldura, corte e frases por formato, sem migration. Em `quadro.ajuste[formato]` ficam `moldura`, `recorte` e `fora` (`aplicarNoQuadro`, igual no backend e em `lib/mapa-sonhos.ts`, com eval nos dois). ⚠️ As colunas `moldura`/`recorte` viraram valor antigo, comum aos dois: valem só onde o formato não tem o seu (`fotoNoFormato`). "Tirar daqui" marca `fora` (a foto continua no mapa e no mosaico) e a lista "Fora do quadro" põe de volta. Foto nova entra só no formato da tela. Frase só aparece onde tem `quadro[formato]`; frase dos dois formatos vira duas ao ser editada; apagar tira só do formato. "Apagar foto" de vez ficou só em "Frase e meta".
- **Testado em produção (31/12, conta de testes, apagado depois):** arrastar, polaroid, frase (Impacto + faixa), corte quadrado, 1,5×, tudo salvo no banco; celular em pé por padrão e gaveta ok.


## Treinos: aba própria (30/12/2026) — migration 254
- **Aba `/grow/treinos`** (mesmo portão da Saúde: `grow_saude`, Premium+, fora do Android). Saiu da Saúde: `/grow/saude/treinos` só redireciona; o atalho "Registrar treino" do painel de Saúde aponta pra cá. Abas Hoje / Fichas / Histórico (`?aba=`).
- **Fichas** (`treino_fichas` + `treino_ficha_itens`): dias da semana, cor, exercícios com séries, reps ("8-12"), carga e descanso. Biblioteca de ~105 exercícios em `lib/treinos/exercicios.ts` (⚠️ ids nunca renomeiam: o histórico liga por `exercicio_ref`); os próprios em `treino_exercicios` (`c:<uuid>`). 5 modelos prontos em `lib/treinos/modelos.ts`.
- **Modo treino** `/grow/treinos/sessao`: o treino em andamento mora no aparelho (`lib/treinos/sessaoLocal.ts`, chave `sora-treino-ativo`) e só vai pro banco ao salvar. Cronômetro, descanso automático ao marcar a série, "última vez" pré-preenchida, tela acesa (Wake Lock), "+" de lançamento escondido (`data-rodape-aberto`).
- **Sessão** continua em `treino_registros` (modalidade "Musculação" do catálogo, criada se faltar), por isso hábito, metas, painel de Saúde e Wrapped seguem iguais. Séries em `treino_series`; volume e recordes calculados NO BACKEND (`services/treinoCalc.js`, eval `treinoCalc`): recorde só com histórico anterior, de carga (maior) ou de reps (mesma carga máxima, mais reps).
- Regras da tela em `lib/treinos/regras.ts` (`npm run eval:treinos`): treino de hoje (agenda → rodízio A/B/C quando nenhuma ficha tem dia), semana, sequência, calendário de calor, número BR ("42,5" e "42.5").
- **Testado em produção (30/12, conta de testes, tudo apagado depois):** API 16/16 e tela a 390px nos temas claro e escuro (modelo, editar, treino com descanso, exercício adicionado, recorde no resumo, histórico).
- ⚠️ Publicada com a 1.3.0 ainda em revisão (decisão do dono): incluir "Treinos" na descrição e nas notas da próxima versão enviada à Apple.
- Fase 2 (não feita): gráficos de progressão por exercício, recordes, sugestão de carga, volume por músculo. Fase 3: WhatsApp e compartilhar.
