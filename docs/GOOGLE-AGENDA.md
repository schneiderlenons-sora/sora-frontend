# Google Agenda: configuração (feita uma vez pelo dono)

Projeto do Google Cloud: **`sora-play-512223`** ("Sora Play"), o mesmo da Play Store.
Os nomes dos menus podem mudar um pouco no painel do Google.

## 1. Ligar a API

Abra [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=sora-play-512223)
e clique em **Ativar**.

## 2. Tela de permissão

Abra [Google Auth Platform](https://console.cloud.google.com/auth/overview?project=sora-play-512223) → **Começar**.

| Campo | O que colocar |
|---|---|
| Nome do app | `Sora` |
| E-mail de suporte | o e-mail da Sora que aparecer na lista |
| Público-alvo | **Externo** |
| Contato do desenvolvedor | `contato@forsora.com` |

Depois, no menu ao lado:

- **Branding:** página inicial `https://www.forsora.com/`, política de privacidade
  `https://www.forsora.com/privacidade`, termos `https://www.forsora.com/termos`,
  domínio autorizado `forsora.com`.
- **Público-alvo** → **Usuários de teste** → adicione `comercialsora@gmail.com` e o
  seu Gmail. Deixe o status em **Teste** por enquanto.
- **Acesso a dados** → **Adicionar ou remover escopos** → em "Adicionar escopos
  manualmente", cole `https://www.googleapis.com/auth/calendar.app.created`, marque
  também `openid` e `.../auth/userinfo.email` → **Salvar**.
  Veja em qual grupo o primeiro apareceu (**não confidencial** ou **confidencial**):
  é isso que define o tamanho da verificação.

## 3. Criar a chave

**Clientes** → **Criar cliente** → tipo **Aplicativo da Web** → nome `Sora Agenda`.
Em **URIs de redirecionamento autorizados**, cole exatamente:

```
https://www.forsora.com/api/google-agenda/callback
```

Copie o **ID do cliente** e a **chave secreta** (a secreta só aparece agora).

## 4. Colocar no Render

Serviço **sora-backend-ohio** → **Environment**:

| Variável | Valor |
|---|---|
| `GOOGLE_AGENDA_CLIENT_ID` | o ID do cliente |
| `GOOGLE_AGENDA_CLIENT_SECRET` | a chave secreta |
| `GOOGLE_AGENDA_ENC_KEY` | clique em **Generate** (o Render cria) |

⚠️ Nunca troque a `GOOGLE_AGENDA_ENC_KEY` depois: todos os clientes teriam de
conectar de novo.

Opcional: `GOOGLE_AGENDA_TESTADORES` = e-mails de contas da Sora que enxergam a
opção antes da liberação, separados por vírgula. Sem ela, só `comercialsora@gmail.com`.

## 5. Liberar para todos

✅ 07/12/2026: `calendar.app.created` apareceu como **não confidencial** no painel.
Por isso não há análise de escopo, vídeo, aviso de "app não verificado" nem o teto
de 100 pessoas. Resta só a verificação da MARCA (nome na tela de permissão).
✅ Domínio: TXT `google-site-verification` no DNS da Vercel (não apagar).

1. **Branding** preenchido (passo 2) e salvo. ⚠️ Página inicial é `https://www.forsora.com/`: a `/sobre` foi recusada por "informações insuficientes". Com a landing sobra só o "não está respondendo", embora ela abra normal (causa desconhecida; em 07/12 o dono preferiu esperar, com um texto de contestação pronto). Isso não impede conectar. Sempre COM `www`: sem ele o verificador diz "não está respondendo" (é um redirecionamento). Em 07/12 ele também recusou a política por "conteúdo insuficiente"; ela ganhou o item 9 e o resumo em inglês.
2. **Público-alvo** → **Publicar app** → Confirmar.
3. **Central de verificação** (ou Branding) → verificar a marca.
4. Testar com um Gmail que NÃO esteja na lista de teste.
5. `GOOGLE_AGENDA_LIBERADA` = `1` no Render.

⚠️ Em modo de **Teste** a autorização vence em 7 dias. Quem conectou nessa fase
deve conectar de novo depois de publicar.

⚠️ Pedir outro escopo do Google Agenda (ler os eventos do cliente, por exemplo)
muda tudo isso: passa a exigir análise, justificativa e vídeo.
