# App Store (iPhone) — textos da loja e histórico da revisão

Fonte versionada do que está cadastrado no App Store Connect (app `6827597771`,
bundle `com.forsora.app`). O App Store Connect não guarda histórico: mudou lá,
traga pra cá. Como o app é montado e por que nada se vende nele: `ios-app/README.md`
e a seção "App Store (iPhone)" do CLAUDE.md.

## ⚠️ No iPhone a marca é "ForSora"

A Apple recusou o app pela **4.1(a) Copycats** (11/11/2026): "Sora" é o nome do
app de vídeo da OpenAI. Nada na loja nem no app de iPhone pode usar "Sora"
sozinho — nome, subtítulo, descrição, palavras-chave, **copyright**, capturas e
imagens. Não há registro da marca no INPI (sugerido registrar "ForSora",
classes 9 e 36). Dentro do app a troca é feita na tela por `MarcaAppIos`.

## Textos atuais (11/11/2026)

**Nome:** `ForSora - Controle de Gastos`

**Subtítulo:** `Finanças pelo WhatsApp e IA`

**Copyright:** `2026 ForSora`

**Palavras-chave:**
```
finanças,gastos,orçamento,dinheiro,despesas,controle,economia,metas,contas,dívidas,investimento
```
⚠️ Nunca nome de outro app (WhatsApp incluído) nas palavras-chave — a Apple proíbe.

**Texto promocional:**
```
Mande "gastei 50 no mercado" no WhatsApp e pronto: a ForSora entende, categoriza e lança na conta certa. Seu dinheiro organizado sem planilha.
```

**Descrição:**
```
A ForSora é uma assistente financeira pessoal que funciona pelo WhatsApp. Você conta o que gastou ou recebeu, do jeito que falaria com alguém, e ela registra tudo no lugar certo.

COMO FUNCIONA
• Escreva ou mande um áudio: "gastei 32 no almoço", "recebi 2 mil de salário", "paguei a luz".
• A ForSora entende a frase, escolhe a categoria e lança na conta ou no cartão.
• Mande a foto de uma nota fiscal e ela lê os valores para você.
• Pergunte "quanto gastei com mercado este mês?" e receba a resposta na hora.

NO APP
• Painel com saldo, gastos do mês e para onde o dinheiro está indo.
• Contas bancárias e cartões de crédito, com a fatura pelo ciclo real de fechamento.
• Contas fixas e previsão do mês: o que ainda vence e quanto vai sobrar.
• Limites de gastos por categoria, com aviso quando estiver perto do teto.
• Metas, dívidas, parcelamentos e investimentos no mesmo lugar.
• Relatórios por mês, por categoria e por membro da família.
• Gestão compartilhada: organize as finanças da casa junto com quem mora com você.
• Conexão com o banco por Open Finance, para os lançamentos chegarem sozinhos.

ALÉM DO DINHEIRO
• Hábitos, tarefas e agenda com lembretes.
• Lista de compras, despensa e receitas da casa.
• Drive para guardar comprovantes e documentos importantes.

PRIVACIDADE
Seus dados são seus. A ForSora não vende informação de ninguém e não rastreia você em outros apps.

Dúvidas ou sugestões: fale com o suporte pela aba Ajuda do app.
```

**Notas para a revisão** (Informações para revisão do app → Notas):
```
The app was renamed to "ForSora" to address Guideline 4.1(a): the App Store name, the name under the icon and all text inside the app now show "ForSora". ForSora is a Brazilian personal finance assistant (forsora.com) with no affiliation with any other app.

Demo account: comercialsora@gmail.com (password in the Sign-In Information section).

No purchases are available inside the iOS app.
```

**Capturas:** `Sora/capturas-app-store/` (fora do repo), conta comercialsora@gmail.com.
Conferidas em 11/11/2026: nenhuma mostra "Sora".

**Capturas da 1.0.1 (24/11/2026):** artes de marketing do dono em
`Sora/capturas-app-store/v1.0.1/` (1320×2868 e 1206×2622). Vieram em 1080×1920
(9:16), que a App Store não aceita: foram escaladas pela largura e o fundo
estendido em cima e embaixo, sem cortar nem distorcer.
⚠️ Trocar captura exige VERSÃO NOVA (versão aprovada trava as capturas), e
versão nova exige build com o mesmo número: `MARKETING_VERSION` em
`ios-app/ios/App/App.xcodeproj/project.pbxproj` (o Codemagic só numera o build).

## Histórico da revisão

| Data | O que aconteceu |
|---|---|
| 28/10/2026 | 1º envio, build 1.0 (2) |
| 01/11/2026 | Recusa 2.1 "Information Needed" (conta nova): pediram vídeo em iPhone real. Respondido |
| 04/11/2026 | Apple: "resubmit once any necessary adjustments have been made" |
| 08/11/2026 | Venda residual tirada do app (76ee10c); reenviado o mesmo build |
| 11/11/2026 | Recusa **4.1(a) Copycats** (nome "Sora"). App vira ForSora (5bb5845, 9381f20); build **1.0 (4)**; reenviado com resposta e notas |
| até 24/11/2026 | ✅ **APROVADO** — build 1.0 (4), "ForSora - Controle de Gastos". Nada se vende no app (fase 2 = StoreKit) |
| 25/11/2026 | Versão **1.1.0 (5)** enviada pela API (`WAITING_FOR_REVIEW`): capturas novas, primeiros passos completos, abas fora do plano com cadeado e aviso "Fora do seu plano". **Sem assinaturas** (CNPJ pendente — ver docs/APPLE-COMPRAS.md); notas: "No purchases are available inside the iOS app". Liberação automática depois de aprovada |
| 25/11/2026 | A 1.1.0 saiu da fila ANTES de entrar em revisão e virou **1.2.0 (8)** — widgets (Livre pra gastar, Próximas contas, Cartão, Lançar rápido) + tudo da 1.1.0. Feito pela API (script da sessão: cancela o envio, troca versão e build, novidades, notas com o passo a passo dos widgets pela conta comercial, envio novo). `WAITING_FOR_REVIEW`, liberação automática. ⚠️ A conta comercial é vitalícia: só vê os widgets por estar na lista `EMAILS_TESTE` de `config/widgets.js` — não tirar enquanto ela for a conta da revisão |
| 01/12/2026 | Recusa **5.6 Developer Code of Conduct**: "features that appear to have been intentionally hidden during the review process". Causa provável: o build 1.2.0 (8) levava o plugin de compra da Apple (StoreKit) e o site o chamava em toda abertura (`SincronizarApple` → `direitos`), com 6 assinaturas criadas no App Store Connect, enquanto as notas diziam "No purchases are available inside the iOS app" e a venda ficava desligada pelo User-Agent `SoraCompras/1`. Corrigido em 06/12: plugin e marca `SoraCompras/` saíram do app; o site só toca no StoreKit em build que vende (`compraAppleDisponivel`). Novo build na mesma versão 1.2.0 |
| 06/12/2026 | Build **1.2.0 (9)** (sem StoreKit, ~40 KB menor que o 8) anexado e **reenviado pela API** (`WAITING_FOR_REVIEW`). Notas começam explicando a recusa 5.6. Pela API: o item recusado do envio precisa de `resolved: true` antes do `submitted: true`. A resposta na Central de Resolução não tem API |
| 07/12/2026 | A API mostra a 1.2.0 (9) **RECUSADA de novo** (`REJECTED`, envio `UNRESOLVED_ISSUES`). O motivo só aparece na Central de Resolução: ler antes de qualquer reenvio. O texto "Novidades" da 1.2.0 foi atualizado pela API (Google Agenda, divisão, agenda, notas), sem reenviar |
| 09/12/2026 | O motivo da recusa da 1.2.0 (9) é a **5.6 de novo** (recebida 07/12). O StoreKit não era a causa (ou não a única). Achado: a conta da revisão (vitalícia) via o **Open Finance**, anunciado na descrição, **trancado** → liberada na lista (`lib/open-finance-access.ts` + backend, e o limite do site igual ao do backend); **Ciclo e Pressão** deixaram de ser escondidos no app (`semIos` removido — esconder "até aprovar" é o que a 5.6 pune); a **descrição** passou a citar Saúde, Bem-estar, Metas de vida, Negócios, widgets e ChatGPT/Claude (a Saúde inteira não estava em lugar nenhum — regra 2.3.1, "recurso não documentado"); **notas** reescritas listando cada seção do menu e as 6 assinaturas paradas. Falta: o dono declarar dados de saúde na Privacidade do app, colar a resposta na Central de Resolução e reenviar o build 9 (o site muda sozinho, não precisa de build novo). |
| 09/12/2026 | Saúde e Condicionamento físico já estavam declarados na Privacidade. Resposta colada pelo dono na Central de Resolução. **Build 9 REENVIADO** com as notas novas (`WAITING_FOR_REVIEW`). |
| 13/12/2026 | **3ª recusa pela 5.6** (envio de 09/12, build 9), com o mesmo texto e sem dizer a função. A Apple não confirmou a causa. Varredura como o revisor (User-Agent do app + conta da revisão): (1) a aba Widgets listava 4 widgets que o build não tem e dizia "chegam na próxima atualização do app" (no ar desde 10/12, DURANTE a revisão); (2) Novidades dizia que Ciclo e Pressão ficam "no site" e que os widgets "chegam com a próxima atualização"; (3) o relatório de saúde mandava "abrir no navegador"; (4) as notas diziam listar tudo e não citavam **Sora Labs**, Wrapped, Novidades, Planos e Aparência; (5) ~25 publicações do site depois do envio. Corrigidos 1 a 3 e o cartão "em breve" de Saúde → Corpo. Estrutura que continua: `server.url` abre o site (função nova entra sem revisão), `SoraApp-iOS` muda telas, e conta grátis vê cadeado. **Não reenviar sem decidir isso com o dono** |
| 16/12/2026 | Resposta da Apple: a 5.6 não foi repetida; agora são **2.3.3** (a maioria das capturas de 6,3" é arte, não o app em uso) e **3.1.1** (o app dá acesso a plano pago comprado fora, "Planos", e ele não está à venda pela Apple). ⚠️ Saída: vender pela Apple (3.1.3(b)); esconder "Planos" não resolve e lembra a 5.6. Ver "CNPJ de pessoa física" em `APPLE-COMPRAS.md`. Capturas novas: telas reais do app, no máximo com um título em cima |
| 29/12/2026 | **1.3.0 (10) preparada pela API** (a ficha recusada da 1.2.0 virou 1.3.0): 8 capturas REAIS do app em 6,9" (`APP_IPHONE_67`, 1320×2868) e 6,3" (`APP_IPHONE_61`, 1206×2622), tiradas em produção com o User-Agent do app e a conta comercialsora (em `Sora/capturas-app-store/v1.3.0/`); descrição com Veículos, Consultor, Outlook, bloco "Planos e assinaturas" e links de Termos (EULA da Apple + /termos) e Privacidade; notas novas. **Duas contas de revisão:** comercialsora (vitalícia, tudo aberto, 100 créditos do Consultor dados por `consultor_creditar` motivo `ajuste`) e **comercialsora+revisao@gmail.com** (plano grátis, criada com OK do dono SÓ pra revisão testar a compra; senha nas notas da revisão). ⚠️ A PRIMEIRA assinatura do app NÃO se anexa pela API (`FIRST_SUBSCRIPTION_MUST_BE_SUBMITTED_ON_VERSION`): e a página da versão NÃO tem mais a seção de compras. Caminho que funcionou: "Cancelar envio" no envio recusado → "Adicionar para revisão" na versão (cria rascunho) → em CADA assinatura e no GRUPO, "Adicionar para revisão" → "Rascunho do envio do iOS" → "Enviar para revisão" (8 itens). **Enviada 29/12/2026 20:08: versão e as 6 em WAITING_FOR_REVIEW** |

Resposta enviada à Apple em 11/11/2026:
```
Hello,

Thank you for the review. We have removed the reference that caused the concern: the app is now named "ForSora - Controle de Gastos", the name shown on the device is "ForSora", the app itself now displays "ForSora", and the description no longer uses the word "Sora" on its own. ForSora is a Brazilian personal finance assistant (forsora.com) and has no affiliation with any other app or company.

A new build with these changes has been submitted.

Best regards
```

⚠️ A recusa veio com aviso de **"Extended Review"**: reenviar sem mudar nada
alonga as próximas análises e pode levar à remoção da conta de desenvolvedor.

## ⚠️ Enquanto uma versão estiver em revisão

- **Nada de função nova nas telas do app**: o app abre o site, e o revisor vê a mudança no meio da análise.
- O app só fala do que o build instalado tem. Nunca "no site", "no navegador", "no Android" ou "na próxima atualização".
- As notas citam **todo** item do menu, incluindo o seletor de painel (Negócios, Labs) e o que está "em breve".
- Conferir com o User-Agent `SoraApp-iOS` e a conta da revisão antes de enviar.
