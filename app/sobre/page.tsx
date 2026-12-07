import Link from 'next/link';

// Apresentação LEVE da Sora (forsora.com/sobre). É a "página inicial" cadastrada
// no Google Cloud: o verificador de marca dizia que a landing "não está
// respondendo" (07/12/2026), e ela abre normal em qualquer navegador.
// ⚠️ Manter leve, pública e com os links de privacidade e termos. Sem preço nem
// plano: ela também abre dentro do app de iPhone.
export const metadata = {
  title: 'Sobre a Sora',
  description: 'A Sora organiza as suas finanças e a sua rotina pelo WhatsApp e pelo painel.',
};

const H2 = 'text-lg font-bold text-zinc-900 dark:text-white mb-2';
const LINK = 'font-semibold underline text-primary';

export default function SobrePage() {
  return (
    <main className="min-h-dvh bg-white dark:bg-[#0a0a0a] text-zinc-900 dark:text-white">
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-16">
        <Link href="/" className="text-sm font-semibold text-primary">← Página inicial</Link>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mt-6 mb-3">Sora</h1>
        <p className="text-[17px] leading-relaxed text-zinc-700 dark:text-white/75">
          A Sora organiza as suas finanças e a sua rotina. Você manda uma mensagem no WhatsApp, como &quot;gastei 50 no
          mercado&quot; ou &quot;dentista amanhã às 10h&quot;, e acompanha tudo no painel.
        </p>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-zinc-700 dark:text-white/75">
          <section>
            <h2 className={H2}>O que a Sora faz</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Registra e categoriza gastos e receitas;</li>
              <li>Acompanha contas, cartões, faturas, dívidas e metas;</li>
              <li>Guarda compromissos, tarefas, consultas e aniversários na Agenda;</li>
              <li>Manda lembretes pelo WhatsApp.</li>
            </ul>
          </section>
          <section>
            <h2 className={H2}>Google Agenda</h2>
            <p>
              Se você quiser, a Sora cria um calendário chamado &quot;Sora&quot; na sua conta Google e coloca nele os itens
              da sua Agenda, para o Google também avisar você. Ela acessa só esse calendário, e você desconecta quando
              quiser. <Link href="/privacidade#google" className={LINK}>Como tratamos os dados do Google</Link>.
            </p>
          </section>
          <section lang="en">
            <h2 className={H2}>About Sora (English)</h2>
            <p>
              Sora is a personal finance and daily organization app. Users record expenses, bills, appointments and tasks
              through WhatsApp or the web dashboard, and receive reminders. If the user chooses to connect Google Calendar,
              Sora creates one secondary calendar named &quot;Sora&quot; and adds the user&apos;s Sora agenda items to it, so
              that Google Calendar can remind them. Sora does not read or change the user&apos;s other calendars.
            </p>
          </section>
          <section>
            <h2 className={H2}>Links</h2>
            <p>
              <Link href="/privacidade" className={LINK}>Política de Privacidade (Privacy Policy)</Link>
              {' · '}
              <Link href="/termos" className={LINK}>Termos de Uso (Terms of Service)</Link>
            </p>
            <p className="mt-2">Contato: <strong>contato@forsora.com</strong></p>
          </section>
        </div>
      </div>
    </main>
  );
}
