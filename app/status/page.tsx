import PaginaSimples, { CARTAO } from '@/components/site/PaginaSimples';

export const metadata = { title: 'Status do sistema — Sora' };
// Cada visita testa de verdade: nada de "tudo certo" escrito à mão.
export const dynamic = 'force-dynamic';

const BACKEND = 'https://sora-backend-ohio.onrender.com/health';

async function buscar(url: string, headers?: Record<string, string>) {
  try {
    const r = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    return r.ok ? await r.json().catch(() => ({})) : null;
  } catch { return null; }
}

export default async function StatusPage() {
  const [back, banco] = await Promise.all([
    buscar(BACKEND),
    buscar(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '' }),
  ]);
  const servicos = [
    { nome: 'Site', ok: true },
    { nome: 'Servidor da Sora (painel e WhatsApp)', ok: !!back },
    { nome: 'Lembretes e resumos automáticos', ok: back?.crons === true },
    { nome: 'Login e banco de dados', ok: !!banco },
  ];
  const tudo = servicos.every((s) => s.ok);
  const agora = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

  return (
    <PaginaSimples titulo={tudo ? 'Tudo funcionando' : 'Há algo instável agora'}
                   sub={`Verificado em ${agora} (horário de Brasília). Atualize a página para testar de novo.`}>
      <ul className="space-y-3">
        {servicos.map((s) => (
          <li key={s.nome} className={`${CARTAO} flex flex-col items-center gap-1.5 sm:flex-row sm:justify-between sm:text-left`}>
            <span className="font-semibold text-zinc-900 dark:text-white">{s.nome}</span>
            <span className={`inline-flex items-center gap-2 text-sm font-bold ${s.ok ? 'text-[#1F7A45] dark:text-[#7FE09A]' : 'text-amber-700 dark:text-amber-300'}`}>
              <span aria-hidden className={`w-2 h-2 rounded-full ${s.ok ? 'bg-green-500' : 'bg-amber-500'}`} />
              {s.ok ? 'Funcionando' : 'Sem resposta'}
            </span>
          </li>
        ))}
      </ul>
    </PaginaSimples>
  );
}
