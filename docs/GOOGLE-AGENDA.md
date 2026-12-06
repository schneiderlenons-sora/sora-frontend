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

- **Branding:** página inicial `https://www.forsora.com`, política de privacidade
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

## 5. Liberar para todos (depois dos testes)

1. Confirmar o domínio `forsora.com` no [Search Console](https://search.google.com/search-console)
   com a mesma conta Google do projeto.
2. **Público-alvo** → **Publicar app** e, em **Central de verificação**, enviar para análise.
   Se a permissão for confidencial, o Google pede um vídeo curto da conexão e uma justificativa.
3. Aprovado: `GOOGLE_AGENDA_LIBERADA` = `1` no Render.

⚠️ Em modo de **Teste** a autorização do Google vence em 7 dias. O card mostra
"Conectar de novo"; é esperado e acaba quando o app é publicado.

⚠️ Não liberar antes da aprovação: app sem verificação mostra aviso de "app não
verificado" e aceita no máximo 100 pessoas na vida do projeto.

## Justificativa pronta (em inglês, para o formulário)

> Sora is a personal organizer. When the user chooses to connect Google Calendar, Sora
> creates one secondary calendar named "Sora" and writes the user's own Sora items
> (appointments, tasks, birthdays and, if enabled, bills) to it, so that Google Calendar
> can remind them. calendar.app.created is the narrowest scope that allows this: Sora
> never reads or changes the user's other calendars.
