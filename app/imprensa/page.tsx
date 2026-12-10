import PaginaSimples, { H2, CARTAO, BOTAO, BOTAO_SEC } from '@/components/site/PaginaSimples';
import { EMAIL_CONTATO } from '@/lib/contato';

export const metadata = {
  title: 'Imprensa — Sora',
  description: 'Novidades da Sora, material da marca e contato para jornalistas.',
};

// ⚠️ Só novidade verdadeira, publicada pela própria Sora. Não inventar
// reportagem nem citar veículo que não falou da Sora.
const NOTAS = [
  { data: 'Dezembro de 2026', titulo: 'Sora passa a se conectar ao Google Agenda', texto: 'Compromissos, consultas e lembretes da Agenda da Sora agora também podem avisar pelo Google Agenda de quem quiser conectar.' },
  { data: 'Dezembro de 2026', titulo: 'Metas vão além do dinheiro', texto: 'No Sora Grow dá para acompanhar metas de vida, como dias de treino, peso e livros lidos, com o progresso calculado pelos registros do dia a dia.' },
  { data: 'Dezembro de 2026', titulo: 'Saúde ganha ciclo menstrual e pressão arterial', texto: 'Os novos registros ficam privados, junto de consultas, remédios, treinos e peso.' },
];

export default function ImprensaPage() {
  return (
    <PaginaSimples titulo="Sala de imprensa" sub="Novidades da Sora, material da marca e contato para quem quer falar da gente.">
      <section className="space-y-3">
        {NOTAS.map((n) => (
          <article key={n.titulo} className={CARTAO}>
            <p className="text-xs font-semibold text-zinc-500 dark:text-white/50">{n.data}</p>
            <h2 className="mt-1 text-[17px] font-bold text-zinc-900 dark:text-white">{n.titulo}</h2>
            <p className="mt-1">{n.texto}</p>
          </article>
        ))}
      </section>

      <section>
        <h2 className={H2}>A Sora em um parágrafo</h2>
        <p>
          A Sora é uma assistente brasileira que organiza finanças e rotina pelo WhatsApp e por um painel. A pessoa escreve
          “gastei 50 no mercado” e a inteligência artificial entende, categoriza e registra.
        </p>
      </section>

      <section>
        <h2 className={H2}>Material e contato</h2>
        <p>Baixe o ícone da marca ou escreva para a gente.</p>
        <div className="mt-4 flex flex-wrap justify-center lg:justify-start gap-3">
          <a href="/sora-icon.png" download className={BOTAO_SEC}>Baixar o ícone</a>
          <a href={`mailto:${EMAIL_CONTATO}?subject=Imprensa`} className={BOTAO}>Falar com a Sora</a>
        </div>
      </section>
    </PaginaSimples>
  );
}
