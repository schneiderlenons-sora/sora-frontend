'use client';

import { CalendarDays, Clapperboard, LayoutGrid, MessagesSquare, Smartphone, Users } from 'lucide-react';

// "E ainda tem": o que na landing principal ocupa uma seção inteira cada
// (widgets, Google Agenda, ChatGPT/Claude, gestão compartilhada, Wrapped, app),
// aqui é um cartão de duas linhas. Ícones na MESMA cor: a grade é um índice,
// não seis anúncios disputando atenção.

const ITENS = [
  { Icone: LayoutGrid, titulo: 'Widgets na tela inicial', texto: 'Quanto dá pra gastar hoje, as contas da semana, seu dia e seus hábitos, sem abrir o app.' },
  { Icone: CalendarDays, titulo: 'Google Agenda e Outlook', texto: 'Marcou um compromisso na Sora, ele aparece no seu Google Agenda ou no Outlook.' },
  { Icone: MessagesSquare, titulo: 'No ChatGPT e no Claude', texto: 'Pergunte sobre o seu dinheiro na IA que você já usa, com os seus números.' },
  { Icone: Users, titulo: 'Casal e família', texto: 'Todo mundo na mesma conta, cada um com a sua permissão, e você vê quem gastou o quê.' },
  { Icone: Clapperboard, titulo: 'Wrapped do mês', texto: 'No fim do mês, seus números viram um story pronto pra compartilhar.' },
  { Icone: Smartphone, titulo: 'App no Android e no iPhone', texto: 'O painel inteiro no celular. No iPhone, procure por ForSora.' },
];

export default function ExtrasSora() {
  return (
    <section className="relative py-20 lg:py-28 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <h2 className="max-w-2xl text-4xl sm:text-5xl font-bold leading-[1.05] tracking-[-0.03em] text-zinc-900 dark:text-white">
          E ainda tem mais.
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-white/60">
          Detalhes que fazem a Sora caber no seu dia, não o contrário.
        </p>

        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ITENS.map(({ Icone, titulo, texto }) => (
            <li key={titulo} className="flex gap-4 rounded-3xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-white/[0.02]">
              <span className="grid place-items-center shrink-0 w-11 h-11 rounded-2xl bg-[#61ce70]/15">
                <Icone size={20} className="text-[#1F7A45] dark:text-[#7FE09A]" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-[16px] font-bold tracking-tight text-zinc-900 dark:text-white">{titulo}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-zinc-600 dark:text-white/60">{texto}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-[13px] text-zinc-500 dark:text-white/40">Alguns recursos dependem do plano. Veja a lista completa em cada plano abaixo.</p>
      </div>
    </section>
  );
}
