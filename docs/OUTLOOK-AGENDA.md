# Agenda do Outlook: passo a passo do dono

A Sora grava os compromissos num calendário "Sora" na conta Microsoft do
cliente (Outlook.com, Hotmail, Live ou conta do trabalho). Mão única, igual ao
Google Agenda. Código: `sora-backend/src/services/outlookAgenda.js`.

## 1. Cadastrar o aplicativo na Microsoft (uma vez)

1. Abrir https://entra.microsoft.com e entrar com a conta Microsoft da Sora.
   Se pedir para criar assinatura do Azure com cartão: parar e avisar (não é
   preciso para isto).
2. Menu: **Entra ID → Registros de aplicativo → Novo registro**.
   - Nome: `Sora`
   - Tipos de conta: **Contas em qualquer diretório organizacional
     (multilocatário) e contas pessoais da Microsoft**
   - URI de redirecionamento: plataforma **Web**,
     `https://www.forsora.com/api/outlook-agenda/callback`
   - **Registrar**.
3. Na página do app, copiar o **ID do aplicativo (cliente)**.
4. **Certificados e segredos → Novo segredo do cliente**: descrição `Render`,
   validade 24 meses. Copiar o **Valor** (aparece uma vez só; não é o "ID do
   segredo"). ⚠️ Vence em 24 meses: anotar para renovar.
5. **Permissões de API → Adicionar uma permissão → Microsoft Graph →
   Permissões delegadas**: marcar `Calendars.ReadWrite`, `offline_access`,
   `openid`, `email`, `profile`. Não precisa de "consentimento do administrador".
6. **Identidade visual**: logo da Sora, página inicial
   `https://www.forsora.com`, termos e privacidade do site.

## 2. Render (sora-backend-ohio → Environment)

- `OUTLOOK_AGENDA_CLIENT_ID` = o ID do passo 3
- `OUTLOOK_AGENDA_CLIENT_SECRET` = o Valor do passo 4
- Opcional, para testar com outra conta além da de testes:
  `OUTLOOK_AGENDA_TESTADORES` = e-mails da Sora separados por vírgula.
- Para abrir a todos depois do teste: `OUTLOOK_AGENDA_LIBERADA=1`.

## 3. Banco

Rodar `sora-backend/sql/240_outlook_agenda.sql` no Supabase.

## Sabido

- Conta de trabalho: algumas empresas bloqueiam apps de fora e a Microsoft
  mostra "Precisa de aprovação do administrador". Quem resolve é o TI da
  empresa. A "verificação de editor" (Microsoft Partner, com o CNPJ) tira o
  aviso de "não verificado" e ajuda nesses casos.
- A Sora não consegue retirar o próprio acesso: quem desconecta e quer tirar
  de vez remove em https://account.live.com/consent/Manage (conta pessoal) ou
  https://myapps.microsoft.com (trabalho).
