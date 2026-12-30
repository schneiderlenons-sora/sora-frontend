# CLAUDE.md

Arquivo de contexto do projeto, lido em toda conversa. **Mantenha-o curto (menos de 20 KB):** detalhe de feature, relato e armadilha vão em `docs/claude/`.

## 💸 Economia de tokens (LER SEMPRE)

- **Não abrir subagente nem fork** sem o usuário pedir.
- **Nunca ler um arquivo de `docs/claude/` inteiro:** procurar com Grep (nome do arquivo, função, rota ou palavra do relato) e ler só o trecho.
- Arquivo grande de código: Grep primeiro, depois Read com `offset`/`limit`.
- Saída de comando sempre filtrada (`head`, contagem, colunas escolhidas).
- Nunca importar os documentos com `@`: isso voltaria a carregar tudo.

## 📚 Índice da documentação

**Antes de mexer numa área, procure nela os avisos (⚠️).** Quando o texto citar "ver a seção X", use Grep em `docs/claude/`.

| Arquivo | Assunto |
|---|---|
| [docs/claude/planos-pagamentos.md](docs/claude/planos-pagamentos.md) | Planos, Stripe, Mercado Pago, vitalício, afiliados, analytics, modo grátis |
| [docs/claude/painel-ui.md](docs/claude/painel-ui.md) | Onboarding, páginas, sidebar, barra mobile, ocultar valores, responsividade, abertura, catálogos |
| [docs/claude/performance-infra.md](docs/claude/performance-infra.md) | Performance, navegação, egress do Supabase, build, env vars, e-mails de auth, deploy |
| [docs/claude/grow-agenda.md](docs/claude/grow-agenda.md) | Sora Grow: hábitos, saúde, peso, humor, notas, Drive, tarefas, agenda, lembretes, privacidade |
| [docs/claude/whatsapp.md](docs/claude/whatsapp.md) | WhatsApp: Cloud API, pendentes, FAQ, resumos, comandos, interpretador, áudio |
| [docs/claude/negocios.md](docs/claude/negocios.md) | Sora Negócios (empresas, caixa, DRE, vendas, receber, categorias) |
| [docs/claude/cartoes-faturas.md](docs/claude/cartoes-faturas.md) | Cartões e faturas: ciclo, valor, pagamento, parcelas, atraso, limite, divisão |
| [docs/claude/open-finance.md](docs/claude/open-finance.md) | Open Finance (Polp/Celcoin): sync, conexões, PJ, saldo, caixinhas, docs, diagnóstico |
| [docs/claude/dividas-previstos.md](docs/claude/dividas-previstos.md) | Dívidas, contas fixas, previstos, conciliação, extrato futuro, consórcio |
| [docs/claude/transacoes-categorias.md](docs/claude/transacoes-categorias.md) | Transações, categorias, regras, limites, alerta de teto, datas, metas (resgate), duplicadas |
| [docs/claude/investimentos.md](docs/claude/investimentos.md) | Investimentos, cotações, aporte, reserva de emergência |
| [docs/claude/apps-lojas.md](docs/claude/apps-lojas.md) | App Android (Play), App Store (iPhone), widgets, ChatGPT/Claude (MCP) |
| [docs/claude/admin-suporte-grupos.md](docs/claude/admin-suporte-grupos.md) | Painel admin, suporte na Ajuda, grupos e convites |
| [docs/claude/migrations.md](docs/claude/migrations.md) | Lista das migrations SQL e o estado de cada uma |
| [docs/claude/i18n.md](docs/claude/i18n.md) | Plano de internacionalização (espanhol) |

**Onde registrar coisa nova:** no arquivo da área (seção `##` curta), nunca aqui.

## 🧱 Regras que valem sempre

- Tela nova com "mês atual" usa `useHoje` (São Paulo), nunca `toISOString()` nem mês fixado ao abrir.
- Dinheiro digitado: `parseNumeroDigitado`. Exibido: `useDinheiro()` / `formatadorDoGrupo`.
- Saldo de carteira só por `services/saldoCarteira.js`; conta de Open Finance nunca tem saldo ajustado à mão.
- Renomear/gravar `carteira_nome`: transação liga por TEXTO; não criar conta-fantasma.
- Sempre ler o `error` do Supabase. Valor novo de plano/tipo precisa entrar no CHECK via migration.
- Coluna nova não entra em `select` do caminho crítico antes de a migration rodar. Migrations em `sora-backend/sql/`, rodadas à mão: mandar o link.
- Modal `fixed` sempre com `createPortal(document.body)`. Aba nova do painel fica em `app/(app)/` sem `DashboardLayout` próprio.
- ⚠️ **ABA NOVA = IGUAL ÀS OUTRAS (erro repetido, o dono já reclamou várias vezes):**
  - O 1º elemento da página é sempre `<div className="max-w-7xl mx-auto pb-20 space-y-6">`. Nunca `max-w-5xl`, `4xl` ou `2xl`: isso afasta as bordas da sidebar e da direita no computador. Vale também pras subtelas (modo de uso, resumo); no computador elas usam colunas em vez de estreitar.
  - O título é o `GrowHero` (no Grow) com as **cores padrão**: sem `badgeColor`, `badgeBgClass` nem `haloRgba`.
  - Cor de destaque da aba = o **verde da Sora**. Use `bg-primary`, `text-primary` e `hsl(var(--primary))`. Nunca uma cor própria da aba (laranja, vermelho, azul) em botão, aba ativa ou foco. Cor de identidade escolhida pela pessoa (ficha, categoria) pode.
  - Antes de entregar, compare a tela no computador lado a lado com uma aba existente (ex.: Saúde, Hábitos).
- No app de iPhone nada se vende; no Android a venda é só pela Play.
- Regra de dinheiro nova ganha eval; medir o impacto antes de mudar cálculo.

## ⚠️ Regras de trabalho (LER SEMPRE)

- **Sem servidor local.** O backend roda no **Render + GitHub** e o frontend na **Vercel**. Não usamos `npm run dev` como ambiente oficial — tudo vive em produção.
- **Commit + push automático.** Depois de QUALQUER alteração de código, faça `git commit` e `git push` por conta própria, sem o usuário pedir. Push no `master` (frontend) / `main` (backend) → deploy automático.
- **Domínio oficial:** **https://www.forsora.com** (site + painel da Sora).
- **Preview só quando pedido.** Às vezes o usuário pede um **preview** das alterações (painel ou landing) sem mandar pra produção — esses previews ficam na **Vercel**. Só gere preview se o usuário pedir explicitamente; o padrão é sempre deploy direto pra produção.
- **Conta de TESTES: `comercialsora@gmail.com`** (a conta comercial da Sora). Sempre que precisar testar no painel ou no banco real, use ESTA conta — **não crie contas novas** (decisão do dono, nov/2026). Pra entrar sem a senha: gerar o link mágico pelo admin do Supabase (`auth.admin.generateLink`, não envia e-mail) e validar o token. Teste que grava dado nela tem de desfazer o que gravou.
  - ⚠️ **Exceção, de propósito (19/11/2026, pedido do dono):** a conta tem
    **dados de demonstração** pro vídeo e a revisão do ChatGPT/Claude —
    ~85 lançamentos de set–nov (transações com `fitid` `DEMO-…`), faturas
    vencidas do Nubank Ultravioleta pagas, 2 dívidas novas e parcelas
    registradas, limites de novembro. **Não são lixo de teste: não apagar.**
    Pra remover: `node remover.js` em `Sora/demo-comercialsora/` (fora dos
    repositórios; o `manifesto.json` lista o que foi criado).

## 📌 Onde está cada coisa (ler antes de supor)

| Assunto | Fonte | Seção (em docs/claude/) |
|---|---|---|
| **Docs da Polp/Celcoin (Open Finance)** | **`sora-backend/docs/celcoin/*.txt`** (as 58 páginas da doc, uma por arquivo — `bills__transactions.txt`, `credit-cards__installments.txt`, `consents__resources.txt`, `changelog.txt`… —; índice em `_URLS.txt`; reatualiza com `node docs/celcoin/baixar.js`, atualizado em 27/11/2026 — o que mudou está em "DOCS DA CELCOIN SALVOS"). ⚠️ Consultar ALI antes de supor qualquer campo da API | "DOCS DA CELCOIN SALVOS" |
| **App de iPhone / App Store** | **`docs/APP-STORE.md`** (textos da loja, notas, histórico das recusas) + `ios-app/README.md` | "App Store (iPhone)" |
| **ChatGPT / Claude (diretórios, ForSora)** | **`docs/DIRETORIOS-IA.md`** (envio aos dois portais) + `docs/diretorios/` (pacote do ChatGPT) | "Sora no ChatGPT e no Claude" |
| **App Android / Play Store (TWA)** | **`docs/ANDROID-TWA.md`** (build, versão, keystore, assetlinks) + build em `C:\Users\jenif\sora-android` | "Play Store (TWA)" |
| Conciliação (previsto × banco, transferências, fatura paga) | `sora-backend/src/services/` (réguas puras com eval) | "Conciliação de ponta a ponta" + "Outubro/2026" |
| Diagnóstico de OF de um cliente | `/api/admin/of-debug?email=<cliente>` (`&foco=saldo` / `cartoes`) | "Open Finance (Polp)" |
| **A Polp/Celcoin está no ar?** (só leitura, de DENTRO do Render — as credenciais só existem lá) | `GET https://sora-backend-ohio.onrender.com/api/open-finance/diag-polp?key=<API_SECRET_TOKEN>` (`&consent=<id>` detalha um): alertas, bancos, consentimentos por status, conexões paradas há +12h como a Polp as vê, e uma consulta em tempo real na Celcoin. **`&debug=<consent>&foco=cartoes&cru=1`** = o mesmo relatório do `/api/admin/of-debug` sem login de admin; **`&txs=<id do cartão na Celcoin>`** = transações CRUAS do cartão (bill_id, bill_post_date, bill_forecast_date). Nasceu no fim da manutenção da Celcoin (26/11/2026). O erro de conectar agora vai em texto de cliente (`erroDeConexaoParaCliente`); o técnico fica no log | "Open Finance (Polp)" |
| Migrations | `sora-backend/sql/` (rodar à mão no Supabase) | "Migrations SQL a rodar" |
| **Consumo do Supabase (egress, cota do Free 5 GB/ciclo)** | `sora-backend/docs/diagnostico-egress.sql` (`pg_stat_statements`, filtrar por `"public"."`) | "Egress do Supabase" + "Egress: metade era o sync" |

## Comandos essenciais

```bash
npm run dev        # Dev server (http://localhost:3000) — app está em forsora.com
npm run build      # Build produção
npm run lint       # ESLint
git push           # Vercel deploya automaticamente do GitHub (branch master)
```

## Visão geral

**Sora** — assistente financeira pessoal integrada ao WhatsApp. Usuário envia "gastei 50 no mercado" pelo WhatsApp e a IA interpreta, categoriza e lança na conta certa.

**URLs:**
- Frontend: https://forsora.com (Vercel, auto-deploy do GitHub)
- Backend: Express.js no Render (sora-backend — repositório separado) → **https://sora-backend-ohio.onrender.com** (região **Ohio**, a mesma do Supabase, desde 18/11/2026; o antigo `sora-backend-jqm8` em Oregon ficou com `CRONS_ATIVOS=0`, sem tráfego, e é SUSPENSO — não reativar sem desligar os crons de um dos dois). ⚠️ O serviço de Ohio é **Docker**: roda pelo `Dockerfile` (Node fixado lá) — ver "Backend em Ohio"
- DB/Auth: Supabase

**Repositórios:**
- Frontend: `c:\Users\jenif\OneDrive\Área de Trabalho\Sora\sora-frontend` (Next.js)
- Backend: `c:\Users\jenif\OneDrive\Área de Trabalho\Sora\sora-backend` (Express.js)

---

## Stack técnica

| Camada | Tech |
|---|---|
| Framework | Next.js 16.2.6 (App Router, Turbopack) |
| UI | React 19 + Tailwind CSS 4 |
| Auth/DB | Supabase (ssr client) |
| Backend | Express.js (Node.js, JS puro) |
| WhatsApp | **WhatsApp Cloud API OFICIAL da Meta** (migrado do Z-API em jul/2026). Flag `WHATSAPP_PROVIDER=meta`. Z-API descontinuado. |
| IA | OpenAI **gpt-4o-mini** via backend (multimodal: texto + visão). Whisper p/ áudio |
| Pagamentos | Stripe (integrado, webhooks em `/api/stripe/webhook`) |
| Analytics | Meta Pixel + Conversions API (CAPI) |
| Charts | Recharts |
| Icons | Lucide React |
| Language | TypeScript 5 (frontend), JavaScript (backend) |
| Idioma | Português Brasil — todo texto user-facing |

---

## Convenções de código

- **Componentes:** functional + hooks, `'use client'` quando usa state/effects
- **Tailwind v4:** `border: 1px solid <color> !important` (border shorthand, não split)
- **Cores:** Brand `#61D17B` (Sora green). Dark mode via classe `.dark`.
- **Moeda (painel):** `useDinheiro()` / `useSimboloMoeda()` de `lib/moeda-base.tsx` —
  **nunca** `Intl.NumberFormat(... currency: 'BRL')` nem `R$` cravado numa tela
  nova. O grupo pode ter outra moeda base (`grupos.moeda_base`, migration 168);
  o formatador sai idêntico ao Intl antigo em BRL (`eval:dinheiro`). Preço da
  Sora continua em real. Plano: `docs/PLANO-MOEDA-BASE.md`.
  ⚠️ **Cartão fica na moeda DELE** (fatura, limite, pagamentos): valor de um
  cartão com `useDinheiro({ moeda: cartao.moeda })`; soma de cartões com
  `valorDoCartaoNaBase` / `faturaNaBase` (`lib/moeda.ts`). Pagar/antecipar
  cartão fora da base é travado — `cartaoForaDaBase`, espelho do backend.
- **Moeda (WhatsApp/backend):** `const fmt = await formatadorDoGrupo(grupoId)`
  de `services/moeda.js` — **nunca** `R$ ${v.toFixed(2)}` num texto novo (além
  de cravar o real, `toFixed` usa PONTO decimal: "R$ 1234.56"). ⚠️ **Três moedas
  convivem no mesmo texto:** total é do **GRUPO** (`transacoes.valor` já está na
  base), saldo é da **CONTA** (`formatar(v, conta.moeda)` — saldo é nativo) e
  fatura/limite/parcela são do **CARTÃO** (`c.moeda || base`). ⚠️ O símbolo é
  concatenado à mão de propósito: `style: 'currency'` insere U+00A0, e
  caractere invisível em parâmetro de template da Meta só quebra em produção.
  Preço da Sora (FAQ, webhook, `ia.js`) e a aba Negócios continuam em real.
- **Plano guard:** sempre usar `podeUsar(plano, feature)` de `lib/plans.ts`
- **IA local-first:** preferir parsers/banco locais (regex, lookup) antes de chamar a OpenAI (gpt-4o-mini); sempre manter fallback local
- **Skill `ai-prompting` (auto):** ao mexer na IA/interpretador (`ia.js`, `interpretador.js`, `categorizar.js`, system prompt, mapear frase→ação, "não entendi", structured outputs/JSON mode, evals/bateria de perguntas), usar a skill `ai-prompting` **sem o usuário precisar pedir**. (Espelha a regra de usar `ui-ux-pro-max` em todo design novo.)

---
