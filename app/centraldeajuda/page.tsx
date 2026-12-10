import Link from 'next/link';
import { Bug, Lightbulb, HelpCircle } from 'lucide-react';
import PaginaSimples, { H2, CARTAO, BOTAO, BOTAO_SEC } from '@/components/site/PaginaSimples';
import { LINK_WHATSAPP } from '@/lib/contato';

export const metadata = {
  title: 'Central de ajuda — Sora',
  description: 'Chamados e suporte dentro da plataforma, 24 horas por dia.',
};

const ASSUNTOS = [
  { Icone: Bug, t: 'Relatar um problema', d: 'Algo não funcionou como esperado? Conte o que aconteceu.' },
  { Icone: Lightbulb, t: 'Sugerir uma melhoria', d: 'Sentiu falta de alguma coisa? Sua ideia chega direto na equipe.' },
  { Icone: HelpCircle, t: 'Tirar uma dúvida', d: 'Não achou como fazer algo? Pergunte.' },
];
const PASSOS = [
  'Entre na sua conta e toque em Ajuda, no menu do painel.',
  'Abra a seção Suporte e escolha o assunto.',
  'Envie o chamado. Ele vira uma conversa, e o botão Ajuda avisa quando chegar resposta.',
];

export default function CentralDeAjudaPage() {
  return (
    <PaginaSimples titulo="Central de ajuda" sub="O suporte da Sora fica dentro da própria plataforma, no site e no app. Você abre um chamado 24 horas por dia, qualquer dia da semana.">
      <section className="grid gap-3 sm:grid-cols-3">
        {ASSUNTOS.map(({ Icone, t, d }) => (
          <div key={t} className={`${CARTAO} flex flex-col items-center lg:items-start`}>
            <Icone size={20} className="text-[#1F9D55]" aria-hidden />
            <h2 className="mt-3 text-[15px] font-bold text-zinc-900 dark:text-white">{t}</h2>
            <p className="mt-1 text-sm">{d}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className={H2}>Como abrir um chamado</h2>
        <ol className="mt-4 space-y-4">
          {PASSOS.map((p, i) => (
            <li key={p} className="flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:gap-3">
              <span className="grid place-items-center w-8 h-8 shrink-0 rounded-full bg-[#61ce70]/15 text-sm font-bold text-[#1F7A45] dark:text-[#7FE09A]">{i + 1}</span>
              <span className="lg:pt-1">{p}</span>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap justify-center lg:justify-start gap-3">
          <Link href="/ajuda?aba=suporte" className={BOTAO}>Abrir um chamado</Link>
          <a href={LINK_WHATSAPP} target="_blank" rel="noopener noreferrer" className={BOTAO_SEC}>Chamar no WhatsApp</a>
        </div>
      </section>
    </PaginaSimples>
  );
}
