# Lista das migrations SQL e o estado de cada uma

## Migrations SQL a rodar (se ainda não rodou)

> **Local dos arquivos:** todas em `sora-backend/sql/` (NÃO no frontend). Rodar à mão no Supabase → SQL Editor; são idempotentes.

```
sql/018_stripe.sql              — colunas Stripe em users
sql/019_onboarding.sql          — colunas onboarding em users
sql/020_welcome_tracking.sql    — coluna welcomed_at em users
sql/021_wallet_padrao.sql       — coluna wallet_padrao_id em users
sql/022_transacoes_pendentes.sql — tabela state machine conversas
sql/023_cartao_metadata.sql     — colunas limite/dia_fechamento/bandeira em wallets
sql/030_categorias_extra.sql    — Encomendas/iFood/Uber/Nike/Shein/Adidas (funções criar_categorias_extra + backfill)
sql/031_habito_lembrete.sql     — colunas habito_lembrete_* em users (lembrete diário hábitos)
sql/032_despensa.sql            — tabela despensa_itens + link despensa_item_id em itens_lista_compras
sql/033_manutencoes.sql         — tabela manutencoes (upkeep recorrente da casa)
sql/034_receitas.sql            — tabelas receitas + receita_ingredientes
sql/035_compromissos.sql        — tabela compromissos (Agenda do Grow)
sql/036_agenda_briefing.sql     — colunas agenda_briefing_* em users (briefing matinal)
sql/037_pendente_descontar.sql  — tipo de pendente 'descontar_destino' (aporte/pagamento → descontar de conta)
sql/037_wrapped_aviso.sql       — coluna wrapped_avisado em users (dedup do aviso mensal do Wrapped)
sql/038_grow_colecoes.sql       — tabelas das Coleções do Grow (viagens, bucket_list, midia, leituras)
sql/039_grow_user_id.sql        — user_id (dono) + backfill nas tabelas do Grow (privacidade em grupo)
sql/040_grow_share_flags.sql    — flags grow_compartilha_* na tabela grupos (toggle por aba)
sql/041_dados_pessoais.sql      — aba "Dados Pessoais" do Grow (quadros/seções/itens) + PIN
sql/042_dados_arquivos_bucket.sql — bucket PRIVADO `dados-arquivos` (URLs assinadas) — usado pela aba Drive E pelo recebimento de arquivo por WhatsApp (obrigatório pro Drive funcionar)
sql/043_bug_reports.sql         — tabela bug_reports (aba Relatar um problema)
sql/044_resumos.sql             — colunas resumo_* em users (resumos proativos semanal/mensal no WhatsApp)
sql/062_tarefa_categoria.sql    — coluna categoria em tarefas (tarefa por linguagem natural já categorizada)
sql/063_notas.sql               — tabela notas (insights/ideias salvos e consultados pelo WhatsApp)
sql/069_open_finance.sql        — tabelas of_conexoes/of_caixinhas + of_tx_id/of_conta_id (Open Finance)
sql/075_categoria_trabalho.sql  — categoria "💼 Trabalho/Negócio" (anúncios: FACEBK/Meta/Google Ads)
sql/076_recategorizar_of.sql    — re-categoriza transações OF JÁ importadas (o sync dedupa por of_tx_id e NUNCA reescreve linha existente — de propósito: senão apagaria a categoria corrigida à mão)
sql/077_cartao_minimo.sql       — coluna pagamento_minimo em wallets (o painel estimava 15% da fatura; o banco manda o valor real)
sql/078_limpa_parcela_futura.sql — remove parcelas FUTURAS importadas como gasto (a Polp manda parcela a vencer como transação datada em 2027; o sync já corta, isto limpa o passado)
sql/083_marcas_personalizadas.sql — tabela marcas_personalizadas (logo de loja custom que casa por nome)
sql/084_categorias_v3.sql        — taxonomia nova: redefine criar_categorias_padrao (aditiva)
sql/085_categorias_v3_dedup.sql  — unique(grupo_id, nome) + dedup das duplicadas
sql/086_fix_probe_shein.sql      — remove categoria bugada __probe__ e move a sub "Shein" pra Encomendas
sql/087_categorias_v4_rebuild.sql — rebuild final + REMAPEIA as transações das categorias antigas pras novas
sql/088_divida_imagem.sql        — coluna de imagem em dividas (organização por foto, igual metas)
sql/089_indices_performance.sql  — índices das queries quentes (transacoes grupo_id+data, wallets, categorias, limites, dividas, metas). OPCIONAL hoje: é seguro de ESCALA — as queries já voltam em ~58ms; não muda a latência atual
sql/090_empresas.sql             — Negócios 2.0: tabela `empresas` + empresa_id em tudo + BACKFILL (quem já usava ganha "Meu negócio") + config_negocio PK vira empresa_id + eventos_financeiros.integracao_id nullable (receita manual). RODADA.
sql/091_lancamentos_negocio.sql  — livro caixa do negócio (entrada|saida, status pago|pendente, vencimento). Conta a pagar = saída pendente. RODADA.
sql/092_funcionarios_negocio.sql — quadro de pessoal + folha + FK do lancamentos_negocio.funcionario_id. RODADA.
sql/105_centros_custo.sql        — Sora Negócios fase 1: centro de custo. RODADA.
sql/106_clientes_produtos_vendas.sql — fase 2: clientes, produtos, vendas + venda_itens (congela preço E custo). RODADA.
sql/107_estoque_compras.sql      — fase 3: fornecedores, compras, estoque_movimentos + estoque_atual/controla_estoque nos produtos. RODADA.
sql/108_dre_gerencial.sql        — fase 4: natureza fixa/variável (lançamentos e custos) + CMV/lucro bruto/despesas por natureza/ponto de equilíbrio em dre_snapshots.
sql/109_comissao_encargos.sql    — fase 5: comissao_pct/encargos no funcionário + comissao_valor/comissao_paga_em na venda.
sql/114_wallet_datas_manuais.sql — flag `datas_manuais` em wallets: fechamento/vencimento corrigidos à mão param de ser sobrescritos pelo sync do Open Finance (a API do MP publica 12/17 e o app mostra 8/14).
sql/115_divida_nos_previstos.sql — flag `nos_previstos` em dividas: excluir a dívida do card "Previstos do mês" sem apagá-la da aba Dívidas (reversível lá).
sql/116_of_parcelas_previstas.sql — tabela `of_parcelas_previstas`: parcelas a vencer que o BANCO conhece e a Sora não (MP manda parcela sem "N/M"). É PROJEÇÃO — reescrita a cada sync, nunca vira transação.
sql/117_recorrencia_lembrete_dia.sql — coluna `ultimo_lembrete_dia` em recorrencias: modo "só avisa" não cria transação, então não havia dedup e o lembrete saía 3× (8h/9h/10h).
sql/118_of_faturas.sql          — tabela `of_faturas`: as faturas PUBLICADAS pelo banco (total, pago, fechamento, vencimento). Fim da reconstrução do valor por soma de transações — é a base da fidelidade ao app do banco.
sql/119_pagamento_recebido_cartao.sql — reclassifica "Pagamento recebido" em cartão OF (Nubank) de Reembolso → Fatura. Sem isso o pagamento ABATE a fatura e ela sai menor que a do banco (medido: 5 linhas, R$ 4.694,21).
sql/120_caixinhas_celcoin.sql   — colunas de remuneração em `of_caixinhas` (indexador, taxa, periodicidade) + `of_conta_id`. Sem ela as Caixinhas do Nubank aparecem sem o "rende X% do CDI" (o upsert é tolerante); a tabela em si já vem da 069.
sql/121_investimentos_tipo_check.sql — CHECK de `investimentos.tipo` aceitando os 13 tipos do painel. **OBRIGATÓRIA**: sem ela, CDB, Renda Fixa, Fundos, Reserva e Negócio NÃO salvam (nem à mão nem pelo Open Finance).
sql/122_aportes_resgate.sql     — coluna `tipo` (aporte|resgate) em `aportes`. Sem ela o RESGATE de investimento é recusado com instrução (aporte segue funcionando).
sql/123_cartao_nos_previstos.sql — `wallets.nos_previstos`: tirar/voltar a fatura do card "Previstos do mês". Sem ela a fatura aparece, só o toggle recusa.
sql/124_debito_automatico_fatura.sql — reclassifica "Débito automático FATURA …" (Itaú) de gasto → pagamento de fatura. Sem ela o histórico segue contando a fatura EM DOBRO (medido: R$ 30.384,92 num cliente).
sql/125_divida_consorcio.sql    — tipo `consorcio` no CHECK + carta de crédito, contemplação, lance e grupo/cota. **OBRIGATÓRIA** pro tipo Consórcio salvar.
sql/126_saldo_aplicado.sql      — `wallets.saldo_aplicado`: quanto do saldo está na aplicação automática do banco. O saldo já soma sem ela; a coluna é pra tela explicar "dos quais R$ X aplicados".
sql/127_pagamento_fatura_frases.sql — pagamento de fatura descrito com a frase de CADA banco ("PAGAMENTO DEBITO AUTOMATICO", "Obrigado pelo pagamento", "Pagamento com saldo", "PAGAMENTO ON LINE"). Sem ela a fatura JÁ PAGA segue de pé no painel e o crédito ainda ABATE (medido: 11 linhas, R$ 35.516,30).
sql/153_indicacoes_afiliados.sql — users.codigo_indicacao + tabelas indicacoes e afiliados_candidaturas. **RODADA em 25/11/2026** (testada em produção: candidatura, fila do admin, recusas do código, regras do banco). Antes disso — as duas abas estavam quebradas desde set/2026 (a candidatura respondia "Could not find the table … in the schema cache", relato da Tatiane). ⚠️ Rodar LIGA o crédito de verdade no Stripe (1 mês por amigo que assina).
sql/156_plano_gratis.sql        — plano `gratis` (modo manual) no users_plano_check. **OBRIGATORIA**: sem ela a ativacao falha calada e o usuario fica inativo pra sempre.
sql/171_limites_anuais.sql     — teto ANUAL por categoria (coluna `periodo` em category_limits) + `meta_anual*` em users. **OBRIGATORIA pro limite anual**: sem ela o teto do ano nao grava (a rota agora LE o erro e diz isso). O limite MENSAL continua intacto sem ela — nenhum select pede a coluna nova.
sql/172_reabrir_dividas_presas.sql — reabre divida com status=quitada e parcelas faltando (relato: editou 3→2 parcelas pagas e o card seguiu "Quitada"). So mexe em divida COM parcelas e fora do Open Finance. Medido: 3 linhas de 212. O fix no codigo cobre o futuro; esta cobre o passado.
sql/179_of_excedente.sql       — conexao de Open Finance ALEM do direito do plano: `of_excedente_desde` (marco do prazo de 48h) + `of_excedente_avisado` (dedup do aviso). **OBRIGATORIA pro JOB 1R agir**: sem ela o select erra e o cron nao avisa nem desliga nada — ou seja, o comportamento fica igual ao de hoje. Medido antes: 10 contas usando 20 conexoes alem do direito.
sql/173_empresa_membros.sql    — Negócios multiusuário: membros/papéis por empresa (ver memória project-negocios-multiusuario).
sql/174_custos_orfaos.sql      — carimba empresa_id nos custos_negocio que nasceram sem ele.
sql/175_of_conexao_diagnostico.sql — of_conexoes.produtos/recursos/recursos_em: guarda O QUE O BANCO LIBEROU na conexão (caso do cartão BTG que não vinha).
sql/176_reserva_incluir_dividas.sql — reserva de emergência considera as parcelas de dívida.
sql/177_tarefa_lembrete.sql    — lembrete diário de tarefas em aberto (opt-in, WhatsApp).
sql/178_bug_avisado.sql        — marca se o relato de bug virou aviso no WhatsApp do suporte.
sql/180_conexao_paga_validade.sql — users.of_conexoes_pagas_ate: conexão avulsa ANUAL vale até o fim do período pago (webhook não zera mais). + restituição do gilbertojun.
sql/181_ajuste_valor.sql       — ajustar o VALOR de uma previsão no Extrato (sem pular nem adiar).
sql/182_divida_conta_pagamento.sql — dividas.conta_pagamento_id: de qual conta sai a parcela.
sql/183_assinatura_conexao_fim.sql — users.of_assinatura_fim + of_fim_avisado_em: fim da assinatura da conexão e aviso prévio.
sql/184_absorvido_auto.sql     — transacoes.absorvido_auto_em. **LIGA** a absorção automática do previsto manual pelo banco (sem ela, nada é absorvido — de propósito). CONFIRMAR SE RODOU.
sql/185_davidson_conexao_anual.sql — restitui 1 conexão anual paga (davidson, até 2027-09-19). Pontual.
sql/186_diagnostico_financeiro.sql — tabela diagnostico_financeiro: retratos do diagnóstico diário (JOB 1S + aba "Saúde financeira" do /admin). Sem ela a varredura roda mas não guarda. CONFIRMAR SE RODOU.
sql/187_play_assinaturas.sql   — assinaturas da GOOGLE PLAY (tabela play_assinaturas + users.plano_fonte). **OBRIGATÓRIA antes de vender no app**: sem ela a compra não é registrada nem confirmada, e o Google reembolsa em 3 dias. Ver docs/PLAY-BILLING.md.
sql/188_of_conexao_empresarial.sql — of_conexoes.empresarial: a conexão foi feita com CNPJ (só o FATO, nunca o número). Conta/cartão NOVO de conexão de empresa nasce "Mercado Pago PJ" em vez de "Mercado Pago (OF)". Sem ela tudo segue como antes (conexão vira pessoal). Base do Open Finance no Sora Negócios.
sql/189_conta_empresa_banco.sql — contas_negocio.wallet_id/importar_desde + lancamentos_negocio.origem + índice único em transacao_id: a conta do banco alimenta o caixa da EMPRESA. Sem ela nada muda (ninguém consegue vincular; a tela avisa que falta a migration).
sql/190_divida_pagamento_transacao.sql — divida_pagamentos.transacao_id: o pagamento da parcela LIGADO ao débito do extrato que o pagou. Sem ela a baixa funciona igual (grava sem o vínculo); só perde a trava de "débito já usado". ✅ RODADA em 05/12/2026 (testada em produção).
sql/191_bug_reports_duvida.sql — tipo "duvida" no CHECK de bug_reports (o suporte foi pra Ajuda). Sem ela a dúvida vira "problema" com o texto marcado "❓ Dúvida:".
sql/192_negocios_series_regras_pessoal.sql — Sora Negócios: serie_id/serie_ate (contas que se repetem), tabela regras_negocio (aprende) e contas_negocio.fora_do_pessoal (passo B). Sem ela, repetir avisa que falta, aprender não grava e nada sai do pessoal.
sql/193_reservas_no_pessoal.sql — contas_negocio.reservas_no_pessoal: mostrar as reservas (caixinhas) da conta da empresa TAMBÉM na aba Investimentos pessoal (só visual). Sem ela as reservas ficam só no Negócios e a opção responde "ainda está sendo liberado".
sql/194_ultimo_acesso.sql       — users.ultimo_acesso_em + função admin_ultimo_uso (só service_role): o "último uso" do admin era o último LOGIN (cliente logado no app aparecia "há 68 dias"). Sem ela a tela mostra o login, como antes.
sql/195_pagamento_fatura_dia_sp.sql — corrige pagamentos_fatura.data gravada no dia UTC (pagamento entre 21h e meia-noite caía no dia seguinte). 60 linhas em 27 cartões. Só mexe em data.
sql/196_categorias_negocio.sql — categorias PRÓPRIAS do Sora Negócios (ícone, natureza fixa/variável, oculta). ⚠️ A tabela JÁ EXISTIA desde a 105 (sem uso, sem natureza/oculta/criado_por/updated_at) — a 196 completa as colunas com ALTER; rodar de novo é seguro. Sem ela: as digitadas aparecem pra reaproveitar, renomear/juntar/mover funcionam, mas ícone e "tirar da lista" não (a tela avisa sem jargão).
sql/197_ia_conectada.sql — Sora no ChatGPT e no Claude: ia_conexoes (tokens só em sha256), ia_oauth_codigos (uso único, 5 min), ia_acessos (o que o ChatGPT consultou). **OBRIGATÓRIA pra conectar**: sem ela a aba diz "em teste" e o /oauth/token falha.
sql/198_divida_categoria.sql — dividas.categoria: em que categoria a parcela paga entra. Sem ela a dívida salva sem a categoria e o pagamento segue em "Dívidas" (nada quebra).
sql/199_apple_assinaturas.sql — assinaturas da APPLE (app de iPhone, StoreKit). **OBRIGATÓRIA antes de vender no iPhone**: sem ela a compra não é registrada (o servidor recusa liberar o plano sem gravar). Ver docs/APPLE-COMPRAS.md.
sql/200_fechamento_dia_proxima.sql — wallets.fechamento_dia_proxima (cartão manual: compra no dia do fechamento vai pra próxima fatura). **OBRIGATÓRIA ANTES do deploy do backend**: 17 consultas de cartão pedem a coluna; sem ela elas falham.
sql/202_of_importar_desde.sql — of_conexoes.importar_desde ("trazer movimentações a partir de [data]", por banco). Sem ela nada quebra: o sync grava tudo como antes e a janela responde "ainda sendo liberada".
sql/203_notas_painel.sql — notas.fixada + notas.updated_at (aba Notas do Drive). Sem ela as notas funcionam; só FIXAR responde "ainda está sendo liberado" e a ordem é pela criação.
sql/204_compromisso_varios_dias.sql — compromissos.data_fim + CHECK (fim > início): evento de mais de um dia na Agenda. Sem ela tudo funciona como antes; marcar "até" responde "ainda está sendo liberado" (no zap, marca só o 1º dia e avisa).
sql/205_aniversarios.sql — tabela aniversarios (aba Aniversários da Agenda + JOB 1U). Sem ela a aba diz que está sendo liberada e o cron não faz nada.
sql/206_divisao_compra.sql — compra do cartão dividida com outra pessoa: transacoes.dividida_com + parte_outro (CHECK com `is not null` explícito) e tabela divisoes_acertos. Sem ela: dividir responde "ainda está sendo liberado"; nada quebra.
sql/207_medicao_fatura_aberta.sql — MEDIÇÃO da fatura em aberto (tela × marcação do banco, JOB 1V). Só mede; sem ela o job não grava nada e /diag-medicao responde "sem_tabela".
sql/209_afiliados.sql — afiliados, afiliado_indicados e afiliado_comissoes. **OBRIGATÓRIA pra aprovar afiliado**; sem ela a aba avisa e os checkouts seguem iguais.
sql/210_tarefa_hora.sql — tarefas.hora (horário opcional da tarefa). Sem ela tudo funciona; salvar COM horário responde "ainda está sendo liberado".
sql/211_divisao_gasto_conta.sql — divisoes_acertos.gasto_id + cartao_id/competencia opcionais (CHECK: fatura OU gasto): acerto de gasto de CONTA dividido. Sem ela dividir funciona; registrar o pagamento do gasto responde "ainda está sendo liberado". ✅ RODADA em 06/12/2026 (testada em produção: 17/17 conta + 10/10 regressão do cartão).
sql/212_divisao_conta_fixa.sql — recorrencias.dividida_com/divisao_modo/divisao_valor/divisao_desde (CHECK) + transacoes.divisao_fixa_aplicada: conta fixa dividida (JOB 1W). Sem ela o job não faz nada e a opção não aparece no formulário. ✅ rodada e testada em 06/12 (15/15).
sql/213_compromisso_repete.sql — compromissos.intervalo_dias + lembrete_proximo (CHECK 2 a 180, exige data_fim): compromisso que se repete a cada X dias. Sem ela só marcar "Repetir" responde "ainda está sendo liberada". ✅ Rodada e testada em 06/12 (14/14).
sql/214_google_agenda.sql — tabela google_agenda_conexoes + gatilhos em compromissos, consultas, tarefas e aniversarios (só marcam quem conectou). Sem ela o card do Google Agenda não aparece. ✅ Rodada em 06/12 (gatilhos testados).
sql/215_fora_do_saldo.sql — rodada em 07/12/2026: marca o importado que não entrou no saldo. Sem ela tudo funciona, mas excluir um importado segue estornando o saldo.
sql/217_emocoes_humor.sql — rodada e testada em produção em 08/12/2026: emoções no humor e origem do sintoma. Sem ela o Bem-estar funciona como antes, sem emoções.
sql/218_pressao_arterial.sql — rodada e testada em produção em 08/12/2026: pressão arterial. 
sql/219_compromisso_anexos.sql — rodada e testada em produção em 08/12/2026: arquivos do compromisso.
sql/220_habito_intervalo.sql — hábito a cada X dias. A RODAR (08/12/2026). Sem ela só essa opção responde "ainda está sendo liberado".
sql/221_metas_vida.sql — metas de vida do Grow (hábito, peso, contagem). RODADA e testada em produção (09/12/2026).
sql/222_paginas.sql — Páginas no Drive. RODADA e testada em produção (12/12/2026). Sem ela a aba diz "ainda estão sendo liberadas".
sql/223_subtarefas.sql — subtarefas de tarefa/compromisso e arquivos na tarefa. RODADA e testada em produção (12/12/2026). Sem ela a seção fica escondida.
sql/227_despensa_quantidade.sql — despensa com quantidade (Heraldo). RODADA e testada em produção (14/12/2026). Sem ela a despensa fica como antes (Tem/Acabando/Acabou), sem erro.
sql/228_patrimonio_partes.sql — partes do patrimônio por dia (em conta, caixinhas, reserva). RODADA e conferida em produção (14/12/2026): 192 de 302 grupos com passado do total. Sem ela o total de hoje aparece e o gráfico "Investimentos" funciona; o gráfico do total fica sem passado. Idempotente.
sql/229_cartao_solto_do_banco.sql — `wallets.of_solto_em`: dia em que o cartão do banco virou manual. RODADA e testada em produção (14/12/2026). Sem ela o botão "Usar este cartão manualmente" responde 503 com aviso e não muda nada.
sql/230_aulas_estudo.sql — tabela `aulas_estudo` (aulas/tópicos dentro de módulos e disciplinas), `disciplinas.ordem` e `cursos.aulas_contam_tempo`. RODADA e testada em produção (14/12/2026, 16 checagens, conta de teste deixada como estava). Sem ela a tela do curso avisaria que a parte está sendo liberada.
sql/231_cobranca_recusada.sql — `users.cobranca_pendente_em` e `users.cobranca_avisos` (aviso de renovação recusada no WhatsApp, JOB 1Q). PENDENTE de rodar (18/12/2026). Sem ela o webhook e o cron só logam e nada é avisado; o resto funciona.
sql/232_painel_personalizado.sql — `users.dash_layout` (layout do dashboard editável, um por tela). PENDENTE de rodar (19/12/2026). Sem ela o layout fica só no aparelho (`salvo:false`).
sql/233_fatura_minha_parte.sql — `wallets.previstos_minha_parte` (Previstos contam só a parte da pessoa na fatura dividida). RODADA e testada em produção (21/12/2026).
sql/234_divisao_renda.sql — tabela `divisao_renda` (divisão da renda em potes, aba Limites → Pela renda). RODADA e testada em produção (21/12/2026): criar, ler, editar e apagar.
sql/235_metas_itens.sql — `metas.itens` (itens do orçamento da meta; com itens, valor_objetivo = soma). RODADA e testada em produção (21/12/2026): criar, editar, limpar e apagar meta com itens na conta de testes.
sql/236_consultor_ia.sql — Consultor com IA: `consultor_creditos` (saldo do plano + comprado, por pessoa), `consultor_uso` (extrato com tokens e custo em US$), `consultor_mensagens` (a conversa) e a função atômica `consultor_usar_creditos` (renova o mês e debita). RODADA e testada em produção (21/12/2026): créditos debitam, conversa grava e apaga, função e tabelas fechadas pro navegador.
sql/237_consultor_acoes.sql — Consultor com IA: `consultor_acoes` (mudança proposta pela IA, que só acontece quando a pessoa confirma; guarda como desfazer) + `consultor_mensagens.acao_ids`. RODADA e testada em produção (21/12/2026): propor, confirmar, desfazer e cancelar.
sql/238_consultor_compra.sql — Consultor com IA: `consultor_uso.ref` (único) + função `consultor_creditar` (soma os créditos de uma fatura paga UMA vez). RODADA e testada em produção (21/12/2026): soma uma vez por fatura, recusa o navegador; webhook testado com fatura simulada; página de pagamento real aberta e encerrada sem pagar.
sql/239_of_titular_doc.sql — `of_conexoes.titular_doc_hash` (HMAC do CPF do titular, pra separar Pix de terceiros de "entre contas próprias"). RODADA em 23/12/2026 (coluna conferida no banco).
sql/240_outlook_agenda.sql — `outlook_agenda_conexoes` (agenda do Outlook, Sora → Outlook) + gatilhos próprios nas tabelas da Agenda. RODADA e testada em produção (23/12/2026).
sql/241_pago_sem_lancamento.sql — `previsao_ajustes_status_check` aceita 'pago' (conta fixa paga em conta conectada, sem lançamento). ✅ RODADA e testada em produção (23/12/2026).
sql/247_pagamento_parcela_paga.sql — `pagamentos_fatura.parcela_tx_id` (on delete cascade) + índice único: parcela marcada "já paga" ao lançar compra parcelada deixa a fatura vencida paga (Antonio, 25/12/2026). Sem ela nada é gravado (comportamento antigo). ✅ RODADA e testada em produção 25/12 (14/14).
sql/248_aporte_editar_excluir.sql — `aportes.quantidade`, `custo` e `conta_tx_id` (on delete set null): editar e excluir aporte/resgate desfaz cotas, aportado e o lançamento da conta (Cesar, 25/12/2026). Sem ela: excluir aporte funciona sem apagar o lançamento da conta; resgate não se exclui. ✅ RODADA e testada em produção 25/12 (30/30).
sql/250_cartao_ciclos_anteriores.sql — `wallets.ciclos_anteriores` (jsonb): dias antigos de fechamento/vencimento do cartão manual, pra troca não mexer nas faturas que já fecharam (Arisson, 26/12/2026). Sem ela: nada muda (a rota só grava com a coluna). ✅ RODADA e testada em produção 26/12 (19/19: troca 25/1 → 29/5, faturas de dez e jan iguais, a próxima 26/12–29/01 vence 05/02).
sql/251_investimento_conta_tx.sql — `investimentos.conta_tx_id` (on delete set null): o lançamento do valor inicial, pra excluir o investimento devolvendo o dinheiro à conta (Antonio, 29/12/2026). Sem ela: a exclusão acha o débito pelo nome e pela hora do cadastro. ✅ RODADA e testada em produção 29/12 (21/21, cadastro já grava o vínculo).
sql/252_veiculos.sql — `veiculos`, `veiculo_servicos` (transacao_id on delete set null) e `grupos.grow_compartilha_veiculos` (padrão true): aba Veículos do Grow (Fábio, 29/12/2026). Sem ela: a aba mostra "está sendo preparada" e nada mais muda. ✅ RODADA e testada em produção (29/12).
sql/253_wallet_convenio.sql — `wallets.convenio` (boolean, padrão false): conta convênio = cartão manual marcado (30/12/2026). Sem ela: criar convênio responde 503 "rode a 253" e o WhatsApp segue como antes. ✅ RODADA e testada em produção (30/12).
sql/254_treinos_fichas.sql — aba Treinos: `treino_fichas`, `treino_ficha_itens`, `treino_exercicios`, `treino_series` e colunas novas em `treino_registros` (ficha_id, iniciado_em, finalizado_em, volume_kg, series_feitas, recordes) (30/12/2026). Sem ela: a aba mostra "sendo preparada" (503 `migration_254`). ✅ RODADA e testada em produção (30/12).
sql/255_mapa_sonhos.sql — Mapa dos sonhos (Metas de vida): `mapa_sonhos_fotos` (foto grande + pequena no bucket do Drive, frase, área, meta ligada) e `mapa_sonhos` (palavra do ano) (30/12/2026). Sem ela: a subaba mostra "está chegando" (503 `migration_255`). ✅ RODADA e testada em produção (30/12).
sql/256_mapa_sonhos_quadro.sql — Mapa dos sonhos, quadro livre: `mapa_sonhos_fotos.quadro/moldura/recorte` e `mapa_sonhos.modo/formato` (31/12/2026). Sem ela: o mapa funciona, mas o quadro não salva (503 `migration_256`). ✅ RODADA (31/12).
sql/257_mapa_sonhos_frases.sql — Mapa dos sonhos: `mapa_sonhos.tamanho` (quadro mais comprido) e `mapa_sonhos.textos` (frases soltas com fonte) (31/12/2026). Sem ela: o quadro funciona, mas frase e tamanho não salvam (503). ✅ RODADA (31/12).
sql/249_renda_fixa_rende_sozinha.sql — `investimentos.rendimento_ate` (date): último dia de taxa do CDI/Selic aplicado à renda fixa manual pós-fixada (Cesar, 26/12/2026). Sem ela: nada quebra, o JOB 4a só avisa no log e não rende. ✅ RODADA e testada em produção 26/12 (19/19: CDB de 01/06 rendeu até R$ 10.765,74, igual ao CDI do BC).
sql/242_recorrencia_a_cada_x_dias.sql — `recorrencias.intervalo_dias` + `frequencia = 'dias'` no CHECK (conta fixa quinzenal / a cada X dias). ✅ RODADA e testada em produção (23/12/2026, 14/14). Sem ela, criar "Quinzenal"/"Personalizada" responderia 409 `migration_242`.
sql/226_users_colunas_protegidas.sql — ⚠️ SEGURANÇA: o navegador só grava em `users` os 10 campos que as telas editam. Antes, uma pessoa logada trocava o próprio `plano`/`vitalicio` pela API do banco (medido em 13/12/2026 na conta de testes). RODADA e testada em produção (13/12/2026).
sql/225_drive_espaco_extra.sql — espaço extra do Drive (colunas `drive_*` em users) e arquivo de até 50 MB no bucket. RODADA e testada em produção (13/12/2026). Sem ela, o Drive segue em 500 MB / 10 MB por arquivo e não oferece pacote.
sql/224_divida_parcelas.sql — planilha de parcelas do banco na dívida (Breno, 13/12/2026). RODADA e testada em produção (13/12/2026). Sem ela, salvar a planilha responde 503 com aviso e o resto das dívidas segue igual.
sql/216_saude_ciclo_sintomas.sql — rodada e testada em produção em 07/12/2026: ciclo menstrual, sintomas e cuidados. Sem ela as 3 abas mostram "sendo ativada" e o resto funciona.
sql/208_transacao_data_travada.sql — transacoes.data_travada (a reconciliação de parcelas não reescreve a linha) + trava as 4 parcelas corrigidas do PicPay do relato de 27/11. Sem ela a reconciliação segue como antes — e o "Atualizar" (180 dias) desfaria a correção.
```

> **Pendentes de rodar (confirmar no Supabase):** 042 (bucket dados-arquivos — **obrigatório pro Drive**), 043 (bug_reports), 044 (resumos), **062 (categoria em tarefas), 063 (tabela notas)**, 088 (imagem em dívidas), **114, 115, 116, 117, 118 e 119**. Sem elas as features respectivas não funcionam. (062 é tolerante: a tarefa cria sem categoria até rodar; 063 é obrigatória pras notas.)
> **Já rodadas:** 074 (mrr_excluir/assinatura_cancelada), 083 (marcas), 084→087 (categorias v3), **090+091+092 (Negócios 2.0)**. **089 (índices) NÃO foi rodada — é opcional** (ganho só em escala).
> **Drive Inteligente:** NÃO tem migration própria — reusa 041 (tabelas) + 042 (bucket). Se o Drive não guardar arquivo, quase sempre é o **bucket 042 que não rodou**.

> **Atenção (lição aprendida):** colunas novas NÃO podem entrar no `select()` de queries do caminho crítico (ex.: `getUser` em `routes/grow.js`) ANTES da migration rodar — o Supabase erra e a feature inteira quebra ("Usuário não encontrado"). Buscar colunas novas em query separada/tolerante (try/catch ou maybeSingle) e retornar default se faltar. **Sempre mandar o link da migration nova pro usuário** (ele roda à mão no Supabase).
