import PaginaSimples, { H2, CARTAO } from '@/components/site/PaginaSimples';

export const metadata = {
  title: 'Blog da Sora',
  description: 'Dicas curtas e práticas para organizar o dinheiro e a rotina.',
};

const ARTIGOS = [
  { id: 'comecar', titulo: 'Como começar a organizar o dinheiro em 15 minutos', paragrafos: [
    'Não precisa montar uma planilha perfeita. Comece anotando o que entra por mês e as contas que se repetem: aluguel, luz, internet, parcelas e assinaturas.',
    'Depois, durante 30 dias, registre cada gasto na hora, enquanto você ainda lembra. No fim do mês você vai saber para onde o dinheiro foi, e é daí que saem as decisões.',
  ] },
  { id: '50-30-20', titulo: 'A regra 50-30-20, sem complicação', paragrafos: [
    'É um ponto de partida para dividir a renda: 50% para o essencial (moradia, mercado, transporte), 30% para o que você gosta e 20% para guardar ou quitar dívidas.',
    'Se o essencial passa de 50%, tudo bem. Use os números como referência e melhore um pouco a cada mês.',
  ] },
  { id: 'reserva', titulo: 'Reserva de emergência: quanto guardar', paragrafos: [
    'Uma meta comum é juntar de 3 a 6 meses dos seus gastos essenciais. Quem tem renda que varia costuma mirar mais alto.',
    'Deixe a reserva num lugar seguro e fácil de resgatar, separado do dinheiro do dia a dia. Começar com pouco já protege de muito aperto.',
  ] },
  { id: 'cartao', titulo: 'Cartão de crédito sem susto', paragrafos: [
    'Fechamento é o dia em que a fatura para de receber compras. Vencimento é o dia de pagar. Compra feita logo depois do fechamento só vence no mês seguinte.',
    'Antes de parcelar, some as parcelas que já existem: elas ocupam os próximos meses. E sempre que der, pague a fatura inteira, porque os juros do rotativo são muito altos.',
  ] },
];

export default function BlogPage() {
  return (
    <PaginaSimples titulo="Blog da Sora" sub="Dicas curtas e práticas para organizar o dinheiro e a rotina.">
      <nav aria-label="Artigos" className={CARTAO}>
        <ul className="space-y-2">
          {ARTIGOS.map((a) => <li key={a.id}><a href={`#${a.id}`} className="font-semibold text-[#1F7A45] dark:text-[#7FE09A] hover:underline">{a.titulo}</a></li>)}
        </ul>
      </nav>
      {ARTIGOS.map((a) => (
        <article key={a.id} id={a.id} className="scroll-mt-6">
          <h2 className={H2}>{a.titulo}</h2>
          {a.paragrafos.map((p) => <p key={p} className="mt-3">{p}</p>)}
        </article>
      ))}
    </PaginaSimples>
  );
}
