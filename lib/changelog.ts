// =============================================================================
// Catálogo de novidades do painel — fonte única da seção "Novidades" da
// aba Ajuda (era /reportar-bug). Editado à mão: ao terminar uma feature nova voltada pro
// usuário, soma uma entrada no FIM desta lista com o próximo número
// (1.1 → 1.2 → ...). Não documentar aqui fix interno/invisível — só o que a
// pessoa percebe usando o app.
// =============================================================================

export type NovidadeEntry = {
  versao: string;   // "1.1", "1.2"...
  data: string;      // 'YYYY-MM-DD'
  titulo: string;
  descricao: string;
};

// Ordem de CRIAÇÃO (mais antiga primeiro) — a tela inverte pra mostrar a mais
// recente no topo.
export const CHANGELOG: NovidadeEntry[] = [
  {
    versao: '1.1',
    data: '2026-09-16',
    titulo: 'Ocultar valores',
    descricao: 'Um botão de "olho" no dashboard e nos relatórios pra esconder os números na hora — útil quando alguém está olhando a tela.',
  },
  {
    versao: '1.2',
    data: '2026-09-17',
    titulo: 'Moeda do grupo',
    descricao: 'Agora dá pra escolher a moeda do seu grupo (real, dólar, coroa norueguesa e outras) — o painel inteiro passa a mostrar saldos, cartões e investimentos na moeda certa.',
  },
  {
    versao: '1.3',
    data: '2026-09-18',
    titulo: 'Importar planilha em Excel',
    descricao: 'Além de CSV, agora dá pra importar suas transações direto de um arquivo .xlsx.',
  },
  {
    versao: '1.4',
    data: '2026-09-18',
    titulo: 'Extrato Futuro mais completo',
    descricao: 'Dívidas e faturas de cartão entraram na projeção do Extrato Futuro, e dá pra "pular" a previsão de um mês numa conta e voltar atrás depois.',
  },
  {
    versao: '1.5',
    data: '2026-09-18',
    titulo: '"Já recebi" e "Já paguei" antes do vencimento',
    descricao: 'Dá pra confirmar um recebimento ou pagamento antes mesmo do dia de vencimento chegar, sem esperar a data virar.',
  },
  {
    versao: '1.6',
    data: '2026-09-21',
    titulo: 'Conciliação bancária de contas previstas',
    descricao: 'Quando uma conta prevista (como aluguel ou internet) é paga por um valor um pouco diferente do esperado — por causa de um reajuste, por exemplo —, a Sora agora reconhece o pagamento e sugere a baixa.',
  },
  {
    versao: '1.7',
    data: '2026-09-21',
    titulo: 'Categorias em ordem alfabética',
    descricao: 'Todos os filtros e listas de categoria do painel agora aparecem em ordem alfabética, pra achar mais rápido.',
  },
  {
    versao: '1.8',
    data: '2026-10-30',
    titulo: 'Parcela de empréstimo paga pelo extrato',
    descricao: 'Quando o débito de um empréstimo chega do banco, a aba Dívidas sugere dar baixa na parcela, sem descontar o saldo de novo. E no "Registrar pagamento" dá pra escolher o débito que já saiu do extrato.',
  },
  {
    versao: '1.9',
    data: '2026-10-30',
    titulo: 'Suporte dentro da Ajuda',
    descricao: 'Relatar um problema, sugerir uma melhoria ou tirar uma dúvida agora fica na aba Ajuda, junto com seus chamados. Quando o suporte responder, aparece um aviso no botão Ajuda do menu.',
  },
  {
    versao: '1.10',
    data: '2026-11-17',
    titulo: 'Fatura atrasada no cartão',
    descricao: 'Se a fatura de um cartão manual vence sem pagamento, ela aparece como "Atrasada". Dali mesmo você paga ou passa o valor pra próxima fatura, com ou sem juros.',
  },
  {
    versao: '1.11',
    data: '2026-11-19',
    titulo: 'Sora no ChatGPT e no Claude',
    descricao: 'Conecte a Sora ao ChatGPT ou ao Claude e pergunte sobre as suas finanças por lá. É só leitura: eles não mudam nada na sua conta. Fica no menu "ChatGPT e Claude" e não faz parte de todos os planos.',
  },
  {
    versao: '1.12',
    data: '2026-11-19',
    titulo: 'Resgate da meta volta pra conta',
    descricao: 'Ao resgatar dinheiro de uma meta, você pode escolher a conta que recebe o valor. O saldo dela é atualizado na hora.',
  },
  {
    versao: '1.13',
    data: '2026-11-25',
    titulo: 'Widgets no celular',
    descricao: 'Veja na tela inicial quanto está livre pra gastar, as próximas contas e a fatura do cartão, ou lance um gasto com um toque. Conecte o aparelho em Menu → Widgets. Não faz parte de todos os planos.',
  },
  {
    versao: '1.14',
    data: '2026-11-26',
    titulo: 'Contas a pagar e a receber do mês',
    descricao: 'A área de Previstos ganhou a aba "Contas", que junta tudo o que você tem a pagar e a receber no mês.',
  },
  {
    versao: '1.15',
    data: '2026-11-26',
    titulo: 'Notas no Drive',
    descricao: 'Escreva e organize suas notas em cadernos, fixe as importantes e busque pelo texto. O que você pede pra Sora anotar no WhatsApp aparece no mesmo lugar.',
  },
  {
    versao: '1.16',
    data: '2026-11-26',
    titulo: 'Aniversários e eventos de vários dias',
    descricao: 'A Agenda ganhou a aba "Aniversários" e aceita eventos de mais de um dia, como uma viagem.',
  },
  {
    versao: '1.17',
    data: '2026-11-26',
    titulo: 'Humor de outro dia',
    descricao: 'Esqueceu de registrar o humor ontem? Agora dá pra escolher o dia e corrigir a data de um registro antigo.',
  },
  {
    versao: '1.18',
    data: '2026-11-26',
    titulo: 'Open Finance a partir de quando você quiser',
    descricao: 'Em cada banco conectado, escolha a data a partir da qual a Sora traz as movimentações.',
  },
  {
    versao: '1.19',
    data: '2026-11-27',
    titulo: 'Cartão como fatura nas Transações',
    descricao: 'Em Transações, alterne entre "Compras" e "Faturas". Em "Faturas", cada cartão vira uma linha só, com o valor da fatura do mês.',
  },
  {
    versao: '1.20',
    data: '2026-11-28',
    titulo: 'Busca e horário nas tarefas',
    descricao: 'Encontre uma tarefa pela barra de busca e, se quiser, coloque um horário nela.',
  },
  {
    versao: '1.21',
    data: '2026-12-03',
    titulo: 'Conta recorrente "a pagar"',
    descricao: 'Ao criar um gasto recorrente, você pode deixá-lo a pagar em vez de já lançar como pago. As contas em aberto também aparecem em Transações.',
  },
  {
    versao: '1.22',
    data: '2026-12-06',
    titulo: 'Dividir gastos com outra pessoa',
    descricao: 'Divida uma compra do cartão, um gasto da conta ou uma conta fixa. A Sora mostra quanto falta receber e, quando a pessoa paga, você registra o reembolso.',
  },
  {
    versao: '1.23',
    data: '2026-12-06',
    titulo: 'Compromisso que se repete a cada X dias',
    descricao: 'Agora dá pra marcar um compromisso que volta a cada 10, 15 ou quantos dias você precisar.',
  },
  {
    versao: '1.24',
    data: '2026-12-07',
    titulo: 'Google Agenda',
    descricao: 'Conecte a sua conta Google na Agenda, e o que você marcar na Sora aparece também no Google Agenda, que te avisa no celular. Você escolhe se quer enviar tarefas, consultas, aniversários e contas a pagar.',
  },
  {
    versao: '1.25',
    data: '2026-12-07',
    titulo: 'Saúde: sintomas, cuidados e ciclo menstrual',
    descricao: 'Anote dores e crises e veja com que frequência voltam. Receba lembrete de vermífugo, exame, dentista e vacina. Acompanhe o ciclo menstrual com previsão da próxima menstruação. E leve tudo em PDF para a consulta. Nos planos Premium, Platinum e vitalício.',
  },
  {
    versao: '1.26',
    data: '2026-12-08',
    titulo: 'Emoções no Bem-estar',
    descricao: 'Ao registrar o humor, marque também o que você sentiu. No Premium, Platinum e vitalício, marque os sintomas do dia e veja quais costumam aparecer junto com cada emoção. Tudo pode entrar no relatório em PDF para a consulta.',
  },
  {
    versao: '1.27',
    data: '2026-12-08',
    titulo: 'Pressão arterial',
    descricao: 'Em Saúde, a aba Pressão guarda cada medida com hora e batimentos, mostra a média e o gráfico, e entra no PDF para a consulta. No WhatsApp, é só mandar "minha pressão tá 12 por 8". Nos planos Premium, Platinum e vitalício.',
  },
  {
    versao: '1.28',
    data: '2026-12-08',
    titulo: 'Agenda: descrição, arquivos e aviso no seu tempo',
    descricao: 'Cada compromisso agora tem uma descrição, que também vai no lembrete do WhatsApp, e aceita até 5 arquivos. Eles são excluídos 90 dias depois, e dá para guardar no Drive os que você quiser manter. O aviso pode ser 1h30, 2 horas ou o tempo que você escolher, até 2 dias antes.',
  },
  {
    versao: '1.29',
    data: '2026-12-08',
    titulo: 'Hábitos a cada 10, 15 ou 30 dias',
    descricao: 'Nem todo hábito é de toda semana. Ao criar ou editar um hábito, escolha "A cada X dias" e o intervalo que quiser, até 365. A conta recomeça no dia em que você marca como feito, e a Sora mostra quando é a próxima vez. No WhatsApp: "novo hábito trocar o filtro a cada 15 dias".',
  },
  {
    versao: '1.30',
    data: '2026-12-09',
    titulo: 'Metas de vida, além do dinheiro',
    descricao: 'Em Grow, Metas de vida: "300 dias de treino" conta sozinha pelo seu hábito, "emagrecer 10 kg" anda a cada pesagem e "ler 24 livros" você soma com um toque. Com prazo, a Sora mostra se você está no ritmo pra chegar lá.',
  },
  {
    versao: '1.31',
    data: '2026-12-12',
    titulo: 'Páginas no Drive e subtarefas',
    descricao: 'No Drive, a aba Páginas junta títulos, checklists, listas e textos sobre um assunto, como uma viagem ou uma reforma, e cabe uma página dentro da outra. Em Tarefas e na Agenda, divida em subtarefas, cada uma com data, horário, observação e arquivos. As que têm data aparecem na Agenda.',
  },
  {
    versao: '1.32',
    data: '2026-12-12',
    titulo: 'Tudo o que você dividiu, num lugar só',
    descricao: 'Em Transações, a opção "Divididos" junta os gastos e as compras do cartão que você dividiu com outras pessoas, e mostra quanto cada uma te deve. Dá pra marcar vários, cobrar todos numa mensagem só no WhatsApp e registrar um pagamento que quita todos de uma vez. A opção aparece depois que você divide o primeiro gasto.',
  },
  {
    versao: '1.33',
    data: '2026-12-12',
    titulo: 'Reagendar várias tarefas de uma vez',
    descricao: 'Em Tarefas, toque em "Selecionar", marque as que quiser e escolha a nova data. As atrasadas têm um atalho: "Reagendar", no quadro "Pra agora". Dá para desfazer logo depois.',
  },
  {
    versao: '1.34',
    data: '2026-12-13',
    titulo: 'Importe as parcelas do seu financiamento',
    descricao: 'Em Dívidas, importe o arquivo do banco com a lista de parcelas (PDF, Excel ou CSV). A cada pagamento registrado, o valor da próxima parcela e o saldo devedor seguem a lista. Ideal para financiamento com parcela que muda todo mês.',
  },
  {
    versao: '1.35',
    data: '2026-12-13',
    titulo: 'Vários arquivos de uma vez no Drive',
    descricao: 'Abra uma pasta do Drive, toque em "Adicionar" e marque quantos arquivos quiser, ou arraste todos para a janela. Cada arquivo agora pode ter até 50 MB.',
  },
  {
    versao: '1.36',
    data: '2026-12-14',
    titulo: 'Despensa com quantidade',
    descricao: 'Em Casa, na aba Despensa, diga quantos você tem de cada item e dê baixa no "−" quando usar. Quando sobrar pouco, o item vai sozinho para a lista de compras, já com a quantidade que falta. Ao marcar como comprado, ela volta para a despensa. Pelo WhatsApp também: "usei 2 pastas de dente".',
  },
  {
    versao: '1.37',
    data: '2026-12-14',
    titulo: 'Patrimônio total e planilha de investimentos',
    descricao: 'A aba Investimentos agora abre com o seu patrimônio total: dinheiro em conta, caixinhas, reserva de emergência e investimentos somados, com um gráfico de como ele evoluiu. E o botão "Exportar" baixa uma planilha de Excel com a carteira, os aportes, resgates e rendimentos e a evolução do patrimônio.',
  },
  {
    versao: '1.38',
    data: '2026-12-14',
    titulo: 'Contas em ordem de saldo',
    descricao: 'A aba Contas agora mostra primeiro o banco com mais dinheiro. Se preferir, troque para menor saldo ou ordem alfabética no seletor acima da lista: a escolha fica salva.',
  },
  {
    versao: '1.39',
    data: '2026-12-14',
    titulo: 'Cartão desconectado pode ser usado manualmente',
    descricao: 'Desconectou o banco e quer continuar com o cartão na Sora? Em Cartão de crédito, toque em "Usar este cartão manualmente". O histórico continua, e a fatura passa a somar o que você importar ou lançar.',
  },
  {
    versao: '1.40',
    data: '2026-12-14',
    titulo: 'Módulos e aulas nos cursos e concursos',
    descricao: 'Em Estudos, divida o curso em módulos e aulas (ou o concurso em disciplinas e tópicos), com a duração de cada uma. Dá pra criar várias de uma vez ou colar a lista pronta. Conforme você marca, a Sora mostra o progresso, quanto tempo falta e qual é a próxima aula.',
  },
  {
    versao: '1.41',
    data: '2026-12-15',
    titulo: 'Compras parceladas do cartão',
    descricao: 'Abra um cartão de crédito e veja cada compra parcelada: em que parcela está, quanto ainda falta e até quando vai. O gráfico mostra quanto de parcela cai em cada fatura que vem.',
  },
  {
    versao: '1.42',
    data: '2026-12-15',
    titulo: 'Gráfico novo no Bem-estar',
    descricao: 'Humor, energia e sono agora aparecem separados e alinhados no mesmo calendário. Veja tudo junto ou um de cada vez, em 7 dias, 30 dias ou 3 meses, e toque em um dia para ver como ele foi.',
  },
  {
    versao: '1.43',
    data: '2026-12-15',
    titulo: 'Conta paga sem contar duas vezes',
    descricao: 'Com banco conectado, ao marcar uma conta fixa como paga a Sora confere se o lançamento já chegou e pergunta se é ele. Se chegar depois com outro valor, ele aparece em “Já chegou do banco” para você juntar os dois.',
  },
  {
    versao: '1.44',
    data: '2026-12-15',
    titulo: 'Tarefas dos compromissos na lista geral',
    descricao: 'As tarefas que você cria dentro de um compromisso agora aparecem também em Tarefas, com o nome do compromisso em cada uma. Dá pra concluir, editar, buscar e reagendar por ali, e o que muda num lugar vale no outro.',
  },
  {
    versao: '1.45',
    data: '2026-12-19',
    titulo: 'Dashboard do seu jeito e Relatórios nova',
    descricao: 'Toque no ícone de quadradinhos, ao lado do olho, para arrastar, aumentar, tirar e adicionar cards no dashboard. A aba Relatórios ganhou comparação entre meses, previsão de fechamento, calendário de gastos e PDF.',
  },
  {
    versao: '1.46',
    data: '2026-12-20',
    titulo: 'Só a sua parte da fatura nos Previstos',
    descricao: 'Se você divide compras do cartão com alguém, escolha em Previstos se quer contar a fatura inteira ou só a sua parte. Conforme as pessoas pagam e você registra, o valor se ajusta sozinho.',
  },
  {
    versao: '1.47',
    data: '2026-12-21',
    titulo: 'Divida sua renda em potes',
    descricao: 'Em Limites, a nova aba "Pela renda" divide o que entra no mês em potes, por porcentagem ou por valor: gastos do mês, viagem, investimentos, poupança, imprevistos. Comece por um modelo pronto, escolha as categorias de cada pote e acompanhe quanto já usou. A Sora avisa no WhatsApp quando um pote chegar a 80% e a 100%.',
  },
  {
    versao: '1.48',
    data: '2026-12-21',
    titulo: 'Orçamento por itens nas metas',
    descricao: 'Ao criar uma meta, divida o valor em itens, como hospedagem, refeições e lazer. O valor da meta vira a soma deles, o orçamento geral, e o cartão da meta mostra quanto vai para cada parte.',
  },
  {
    versao: '1.49',
    data: '2026-12-21',
    titulo: 'Consultor financeiro com IA',
    descricao: 'Na aba Consultor, converse com a Sora sobre o seu dinheiro: como foi o mês, onde dá pra economizar, quanto falta pra quitar uma dívida. Ela lê a sua conta pra responder. Quando sugere uma mudança, como lançar ou corrigir um gasto ou criar uma meta, nada acontece até você confirmar, e dá pra desfazer em até 24 horas. Cada pergunta usa créditos: os planos mensais ganham créditos todo mês, e dá pra assinar um pacote se precisar de mais.',
  },
  {
    versao: '1.50',
    data: '2026-12-21',
    titulo: '"Vale a pena?" antes de comprar',
    descricao: 'Pensando numa compra? Na aba "Vale a pena?", diga o que é, quanto custa e como vai pagar. A Sora olha o seu mês e responde: "Pode comprar", "Cabe, mas aperta" ou "Eu não compraria agora". Ela mostra os juros do parcelamento, onde dá pra cortar, até quanto cabe hoje e quanto tempo leva pra juntar o dinheiro. Se quiser pensar com calma, toque em "Me lembra amanhã no WhatsApp".',
  },
  {
    versao: '1.51',
    data: '2026-12-22',
    titulo: 'Próximas faturas e o mês que vem',
    descricao: 'O dashboard ganhou o card "Próximas faturas", com a soma das faturas que ainda vão vencer de todos os cartões: adicione pelo ícone de quadradinhos, ao lado do olho. E em Relatórios, o bloco "Já comprometido" mostra o que já vai sair no mês que vem: faturas, contas fixas e parcelas.',
  },
  {
    versao: '1.52',
    data: '2026-12-22',
    titulo: 'Cofrinhos e caixinhas mais fáceis',
    descricao: 'Em Investimentos, dá pra criar uma caixinha começando em R$ 0,00 e escolher de qual conta sai o dinheiro. No aporte e no resgate, escolha a data, e a transação na conta fica com a mesma data. E o lápis do investimento agora também muda o nome.',
  },
  {
    versao: '1.53',
    data: '2026-12-23',
    titulo: 'Sua agenda também no Outlook',
    descricao: 'Usa o Outlook no trabalho ou no pessoal? Na aba Agenda, toque em "Conectar Outlook". A Sora cria um calendário "Sora" na sua conta Microsoft e manda para ele os compromissos, as consultas, as tarefas com data e os aniversários, e o Outlook também te avisa. Para mudar um evento, mude na Sora.',
  },
  {
    versao: '1.54',
    data: '2026-12-23',
    titulo: 'Conta conectada ao banco sem gasto em dobro',
    descricao: 'Nas contas conectadas pelo Open Finance, quem lança é o banco. Ao marcar uma conta fixa como paga, a Sora só marca o mês, sem criar outro gasto, e no dia do vencimento ela te lembra. Gasto feito em dinheiro ou em outra conta continua sendo anotado normalmente, pelo painel ou pelo WhatsApp.',
  },
  {
    versao: '1.55',
    data: '2026-12-23',
    titulo: 'Conta fixa quinzenal ou a cada X dias',
    descricao: 'Barbeiro de 15 em 15 dias, diarista a cada duas semanas, remédio a cada 20 dias: ao criar uma conta fixa, escolha "Quinzenal" (a cada 14 dias) ou "Personalizada" e diga de quantos em quantos dias ela se repete e quando é a próxima vez. A projeção e os lembretes já contam cada uma das vezes no mês.',
  },
  {
    versao: '1.56',
    data: '2026-12-23',
    titulo: 'Pagar uma vez de cada vez e pular o mês',
    descricao: 'Conta que se repete mais de uma vez no mês (semanal, quinzenal ou a cada X dias) agora é paga uma vez de cada vez: marcou a primeira e a tela mostra "R$ 40 de R$ 80 pagos", e a segunda continua prevista. E toda conta fixa ganhou o botão "Pular mês", para o mês em que ela não acontece: ela sai da previsão e a Sora não lança nada dela naquele mês. Na conta que se repete dá pra pular só uma das vezes ou o mês todo.',
  },
  {
    versao: '1.57',
    data: '2026-12-23',
    titulo: 'Agenda do Outlook em mais de uma conta',
    descricao: 'Usa o Outlook no trabalho e no pessoal? Agora dá para conectar até 3 contas Microsoft na Agenda: cada uma ganha o próprio calendário "Sora" e recebe os mesmos compromissos. Toque em "Conectar outra conta Microsoft" no card do Outlook.',
  },
];
