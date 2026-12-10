import Link from 'next/link';

export const metadata = { title: 'Política de Privacidade — Sora' };

// ⚠️ TEMPLATE — revise com seu/sua advogado(a)/DPO antes de publicar definitivamente.
export default function PrivacidadePage() {
  return (
    <main className="min-h-dvh bg-white dark:bg-[#0a0a0a] text-zinc-900 dark:text-white">
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-16">
        <Link href="/" className="text-sm font-semibold" style={{ color: 'hsl(var(--primary))' }}>← Voltar</Link>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mt-6 mb-2">Política de Privacidade</h1>
        <p className="text-sm text-zinc-500 dark:text-white/50 mb-10">Última atualização: 07/12/2026 · Conforme a LGPD (Lei 13.709/2018)</p>

        <div className="space-y-8 text-[15px] leading-relaxed text-zinc-700 dark:text-white/75">
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">1. Dados que coletamos</h2>
            <p>Cadastro (nome, e-mail, número de WhatsApp); dados financeiros que você registra ou conecta via Open Finance (transações, saldos, contas, cartões, categorias, metas, dívidas e investimentos); dados de saúde e bem-estar que você registra no Sora Grow (consultas, exames, medicamentos, treinos, alimentação, humor, emoções, sintomas, cuidados periódicos e, se você ativar, o ciclo menstrual; ver item 10); fotos, áudios e arquivos que você envia (comprovantes, imagens, documentos do Drive); mensagens de suporte; e o histórico da sua assinatura. Os dados de pagamento são processados pelo Stripe, pelo Mercado Pago ou pela Google Play — não armazenamos o número do cartão.</p>
            <p className="mt-2">No site (forsora.com), usamos pixels de publicidade da Meta, do TikTok e da UTMify para medir nossas campanhas. Eles <strong>não são usados no aplicativo para iPhone</strong> nem nas páginas de Saúde, e nenhum dado financeiro é enviado a eles.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">2. Para que usamos</h2>
            <p>Para operar a Sora (organizar e categorizar suas finanças, enviar mensagens no WhatsApp, gerar relatórios), processar pagamentos, dar suporte e melhorar o serviço. Base legal: execução de contrato, consentimento (Open Finance e comunicações) e legítimo interesse.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">3. Compartilhamento e operadores</h2>
            <p>Compartilhamos dados apenas com os operadores necessários ao funcionamento da Sora, cada um recebendo só o que precisa para a sua função:</p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li><strong>Supabase</strong> — banco de dados, autenticação e armazenamento de arquivos;</li>
              <li><strong>Vercel</strong> e <strong>Render</strong> — hospedagem do site e dos servidores;</li>
              <li><strong>OpenAI</strong> — inteligência artificial que interpreta textos, áudios e imagens (ver item 4);</li>
              <li><strong>Meta (WhatsApp)</strong> — envio e recebimento das mensagens da Sora no WhatsApp;</li>
              <li><strong>Polp / Celcoin</strong> — conexão com o seu banco via Open Finance, apenas com o seu consentimento e somente para leitura (a Sora não movimenta dinheiro);</li>
              <li><strong>Stripe</strong>, <strong>Mercado Pago</strong> e <strong>Google Play</strong> — processamento de pagamentos e assinaturas;</li>
              <li><strong>Google Agenda</strong> — só se você conectar a sua conta Google (ver item 9);</li>
              <li><strong>Meta</strong>, <strong>TikTok</strong> e <strong>UTMify</strong> — medição de campanhas, apenas no site (ver item 1).</li>
            </ul>
            <p className="mt-2">Não vendemos seus dados.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">4. IA</h2>
            <p>Mensagens e mídias enviadas podem ser processadas por modelos de IA da <strong>OpenAI</strong> exclusivamente para interpretar e registrar suas finanças. Não usamos seus dados financeiros para treinar modelos, e os dados enviados pela API da OpenAI não são usados por ela para treinar os modelos dela.</p>
            <p className="mt-2"><strong>Conexão com o ChatGPT ou o Claude (opcional).</strong> Se você conectar o seu ChatGPT (da OpenAI) ou o seu Claude (da Anthropic) à Sora, o assistente passa a <strong>ler</strong> os dados financeiros do seu grupo ativo na Sora quando você faz uma pergunta — sem poder lançar, alterar ou apagar nada. O que o assistente recebe fica na <strong>sua</strong> conta dele e segue as configurações e a política de privacidade dessa conta, definidas pela empresa que o oferece (e não as regras da API descritas acima). A conexão só acontece com a sua autorização, registramos quais consultas foram feitas, e você desconecta quando quiser na aba <strong>ChatGPT e Claude</strong> do painel.</p>
          </section>
          <section>
            <h2 id="lgpd" className="text-lg font-bold text-zinc-900 dark:text-white mb-2">5. Seus direitos (LGPD)</h2>
            <p>Você pode solicitar acesso, correção, portabilidade, anonimização e exclusão dos seus dados, além de revogar consentimentos. Para exercer, escreva para <strong>contato@forsora.com</strong>.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">6. Segurança e retenção</h2>
            <p>Adotamos medidas técnicas e organizacionais para proteger seus dados (criptografia em trânsito, controle de acesso). Mantemos os dados enquanto sua conta estiver ativa e pelo prazo legal aplicável após o encerramento.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">7. Exclusão da conta</h2>
            <p>Você pode solicitar a exclusão da sua conta e dos dados associados a qualquer momento pela página <Link href="/excluir-conta" className="font-semibold underline" style={{ color: 'hsl(var(--primary))' }}>forsora.com/excluir-conta</Link> (abre sem precisar entrar na conta), pelas Configurações do app ou pelo e-mail acima. Lá explicamos o que é apagado, o que fica guardado e por quanto tempo.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">8. Contato / Encarregado (DPO)</h2>
            <p>Para assuntos de privacidade: <strong>contato@forsora.com</strong>.</p>
          </section>
          <section id="google">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">9. Dados da sua conta Google (Google Agenda)</h2>
            <p>A conexão com o Google Agenda é opcional e só acontece com a sua autorização. Com ela, os itens da sua Agenda na Sora aparecem no seu Google Agenda, com os avisos dele.</p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li><strong>O que acessamos:</strong> o endereço de e-mail da sua conta Google e um calendário chamado &quot;Sora&quot;, que a própria Sora cria. Não lemos nem alteramos os seus outros calendários, seus e-mails (Gmail), contatos ou arquivos.</li>
              <li><strong>Como usamos:</strong> para gravar, atualizar e apagar nesse calendário os seus compromissos e, conforme a sua escolha, consultas, tarefas, aniversários e contas a pagar. O e-mail serve só para mostrar qual conta está conectada.</li>
              <li><strong>O que guardamos:</strong> o e-mail da conta, o identificador do calendário, a lista do que já foi enviado e a autorização de acesso, que fica criptografada.</li>
              <li><strong>Com quem compartilhamos:</strong> com ninguém além da hospedagem e do banco de dados da Sora (item 3), que guardam essas informações para o serviço funcionar.</li>
              <li><strong>Por quanto tempo:</strong> enquanto a conexão existir. Ao desconectar na Agenda ou excluir a sua conta, essas informações são apagadas do nosso banco de dados. Ao desconectar, você também escolhe se o calendário &quot;Sora&quot; é apagado do Google. Você pode retirar o acesso a qualquer momento em myaccount.google.com/permissions.</li>
            </ul>
            <p className="mt-2">O uso de informações recebidas das APIs do Google pela Sora segue a <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: 'hsl(var(--primary))' }}>Política de Dados do Usuário dos Serviços de API do Google</a>, inclusive os requisitos de Uso Limitado. Esses dados não são vendidos, não são usados em publicidade e não treinam modelos de IA.</p>
          </section>
          <section id="saude">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">10. Ciclo menstrual, sintomas, pressão, emoções e cuidados de saúde</h2>
            <p>São dados pessoais sensíveis (LGPD, art. 11), registrados por você. O acompanhamento do ciclo só começa com o seu consentimento específico, que você pode retirar quando quiser.</p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li><strong>Para que usamos:</strong> para mostrar o seu histórico, estimar datas, perceber o que se repete e enviar os lembretes que você ligar. A comparação entre emoções e sintomas é uma conta feita nos nossos servidores, sem IA. Não fazemos diagnóstico.</li>
              <li><strong>Quem vê:</strong> só você. Quem divide um grupo com você na Sora não tem acesso. O relatório para a consulta é gerado no seu aparelho, e é você quem decide a quem entregar.</li>
              <li><strong>Anúncios:</strong> estes dados não são usados em publicidade, e as páginas de Saúde e de Bem-estar não carregam pixels.</li>
              <li><strong>Inteligência artificial:</strong> o que você anota no painel não é enviado à IA nem ao ChatGPT ou ao Claude conectados. No WhatsApp, a mensagem passa pela Meta; áudios são transcritos pela OpenAI, e uma frase que a Sora não reconheça sozinha pode ser interpretada por ela (item 4).</li>
              <li><strong>Agenda:</strong> os cuidados periódicos (como exame ou dentista) aparecem na sua Agenda da Sora. O ciclo, os sintomas, a pressão e as emoções não.</li>
              <li><strong>Exclusão:</strong> em Saúde, Ciclo, Ajustes, o botão &quot;Apagar todos os dados do ciclo&quot; apaga tudo e desliga o acompanhamento. Sintomas, medidas de pressão, cuidados e registros de humor podem ser apagados um a um. Tudo é apagado se você excluir a conta.</li>
            </ul>
          </section>
          <section id="english" lang="en">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">Privacy Policy summary (English)</h2>
            <p>Sora (forsora.com) is a personal finance and daily organization app. This is a summary of the policy above.</p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li><strong>Data we collect:</strong> name, email and WhatsApp number; the financial, health and agenda information you enter or choose to connect; files and messages you send us; and your subscription history.</li>
              <li><strong>How we use it:</strong> to run Sora, send the reminders you ask for, process payments, provide support and improve the service.</li>
              <li><strong>Who we share it with:</strong> only the service providers listed in section 3. We do not sell your data.</li>
              <li><strong>Retention and deletion:</strong> we keep your data while your account is active and for any period required by law. You can delete your account at forsora.com/excluir-conta or by writing to contato@forsora.com.</li>
            </ul>
            <h3 className="mt-5 font-bold text-zinc-900 dark:text-white">Google user data (Google Calendar)</h3>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li><strong>Data accessed:</strong> the email address of the Google Account you connect, and one secondary calendar named &quot;Sora&quot; that Sora creates. Sora does not read or change your other calendars, Gmail, contacts or files.</li>
              <li><strong>Data usage:</strong> Sora creates, updates and deletes events in that calendar so that your Sora appointments and, if you choose, medical appointments, tasks, birthdays and bills appear in Google Calendar with its reminders. The email address is only used to show which account is connected.</li>
              <li><strong>Data storage and protection:</strong> we store the email address, the calendar identifier, a list of the items already sent and the access authorization, which is encrypted. Data is encrypted in transit.</li>
              <li><strong>Data sharing:</strong> we do not sell Google user data or share it with third parties, except the hosting and database providers that run Sora. It is not used for advertising or to train AI models.</li>
              <li><strong>Data retention and deletion:</strong> we keep this data while the connection exists. It is deleted from our database when you disconnect Google Calendar in Sora or delete your account. You can also revoke access at any time at myaccount.google.com/permissions.</li>
            </ul>
            <p className="mt-2">Sora&apos;s use and transfer of information received from Google APIs to any other app will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: 'hsl(var(--primary))' }}>Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
