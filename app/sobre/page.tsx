import Link from 'next/link';
import PaginaSimples, { H2, CARTAO } from '@/components/site/PaginaSimples';

// Apresentação LEVE da Sora (forsora.com/sobre). Nasceu pra ser a "página
// inicial" no Google Cloud, mas o verificador a recusou (07/12/2026): lá está a
// landing. Ver docs/GOOGLE-AGENDA.md.
// ⚠️ Manter leve, pública e com os links de privacidade e termos. Sem preço nem
// plano: ela também abre dentro do app de iPhone.
export const metadata = {
  title: 'Sobre a Sora',
  description: 'A Sora organiza as suas finanças e a sua rotina pelo WhatsApp e pelo painel.',
};

const LINK = 'font-semibold underline text-primary';

const VALORES = [
  { t: 'Simples como uma mensagem', d: 'Se anotar dá trabalho, ninguém anota. Por isso a Sora começa no WhatsApp.' },
  { t: 'Seus dados são seus', d: 'A Sora não vende os seus dados, e você pode excluir a conta quando quiser.' },
  { t: 'Banco só para leitura', d: 'Quando você conecta o banco, a Sora consulta os lançamentos e não movimenta dinheiro.' },
];

export default function SobrePage() {
  return (
    <PaginaSimples titulo="Sobre nós" sub={'A Sora organiza as suas finanças e a sua rotina. Você manda uma mensagem no WhatsApp, como "gastei 50 no mercado" ou "dentista amanhã às 10h", e acompanha tudo no painel.'}>
      <section>
        <h2 className={H2}>Por que a Sora existe</h2>
        <p>
          Muita gente quer se organizar e desiste na terceira semana de planilha. A ideia da Sora é tirar o trabalho do
          caminho: você fala do seu jeito, e ela registra, categoriza e lembra por você. Feita no Brasil, para a vida como
          ela é, com contas a pagar, cartão, família e agenda cheia.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {VALORES.map((v) => (
          <div key={v.t} className={CARTAO}>
            <h2 className="text-[15px] font-bold text-zinc-900 dark:text-white">{v.t}</h2>
            <p className="mt-1 text-sm">{v.d}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className={H2}>O que a Sora faz</h2>
        <ul className="space-y-1">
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
      </section>
    </PaginaSimples>
  );
}
