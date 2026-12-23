import Link from 'next/link';
import { CalendarCheck, CalendarX } from 'lucide-react';

// Tela final da conexão com a agenda do Outlook (espelho da do Google). Fica em /oauth/ porque esse
// caminho já é público (middleware, onboarding, paywall e abertura): no app de
// iPhone ela abre no Safari, onde a pessoa não está logada.
export const metadata = { title: 'Agenda do Outlook', robots: { index: false } };

const TEXTOS: Record<string, { titulo: string; texto: string }> = {
  ok: {
    titulo: 'Outlook conectado',
    texto: 'Em poucos minutos, seus compromissos aparecem no calendário "Sora" do Outlook. Se você começou no app, já pode voltar para ele.',
  },
  cancelado: { titulo: 'Conexão cancelada', texto: 'Nada foi conectado. Quando quiser, é só tentar de novo pela Agenda.' },
  expirado: { titulo: 'O tempo para conectar acabou', texto: 'Por segurança, o pedido vale por 15 minutos. Volte à Agenda e toque em conectar de novo.' },
  'sem-permissao': {
    titulo: 'Faltou marcar a permissão',
    texto: 'Na tela da Microsoft, aceite o acesso à agenda. Volte à Agenda e toque em conectar de novo.',
  },
  limite: {
    titulo: 'Você já tem 3 contas conectadas',
    texto: 'A Sora envia a agenda para até 3 contas Microsoft. Para trocar uma delas, desconecte na Agenda a que você não usa mais e conecte a nova.',
  },
  erro: { titulo: 'Não deu para conectar', texto: 'A Microsoft não respondeu como esperado. Em conta de trabalho, a empresa pode precisar liberar a Sora. Volte à Agenda e tente de novo em instantes.' },
};

export default async function OutlookAgendaResultado({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const ok = r === 'ok';
  const t = (r && Object.hasOwn(TEXTOS, r) && TEXTOS[r]) || TEXTOS.erro;
  const Icone = ok ? CalendarCheck : CalendarX;
  return (
    <main className="min-h-dvh flex items-center justify-center px-6 bg-white dark:bg-[#0a0a0a] text-zinc-900 dark:text-white">
      <div className="w-full max-w-sm text-center">
        <span className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center ${ok ? 'bg-primary/10 text-primary' : 'bg-amber-500/10 text-amber-600'}`}>
          <Icone size={26} aria-hidden />
        </span>
        <h1 className="mt-5 text-xl font-bold">{t.titulo}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-600 dark:text-white/70">{t.texto}</p>
        <Link href="/grow/agenda" className="mt-6 inline-flex items-center justify-center w-full min-h-[44px] rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90">
          Abrir a Agenda
        </Link>
      </div>
    </main>
  );
}
