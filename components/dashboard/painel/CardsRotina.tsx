'use client';

import Link from 'next/link';
import { CalendarDays, Heart, ListChecks } from 'lucide-react';
import { useApi } from '@/lib/useApi';
import { useVisivel } from '@/lib/useVisivel';
import { api } from '@/lib/api';
import { hojeSP } from '@/lib/ciclo-fatura';
import { umPorEvento, rotuloCurto } from '@/lib/agenda-periodo';
import { usePainel } from './contexto';
import { CardBloco, Chip, Esqueleto, Vazio } from './pecas';

// =============================================================================
// OS CARDS DO GROW. Vieram do antigo GrowResumo (um bloco só) e agora são três,
// pra cada um poder ser movido, crescer ou sair.
//
// ⚠️ `portao: false`: carregam sozinhos, nunca cobrem o painel com a baleia.
// ⚠️ Cada um espera `pronto` E aparecer na tela: juntos com a chamada principal
//    eles disputavam a banda da janela do LCP (o feed sozinho leva ~1,5 s).
// ⚠️ Sem dado ainda ≠ "nada marcado": enquanto não chega é esqueleto. Com ERRO,
//    volta o vazio (esqueleto eterno seria pior).
// =============================================================================

const HUMOR = ['', { e: '😔', l: 'Péssimo' }, { e: '😕', l: 'Mal' }, { e: '😐', l: 'Normal' }, { e: '🙂', l: 'Bem' }, { e: '😄', l: 'Ótimo' }] as const;

function useGrow<T>(nome: string, buscar: (phone: string) => Promise<T>) {
  const { phone, pronto } = usePainel();
  const { ref, visivel } = useVisivel<HTMLElement>(pronto);
  const { data, error } = useApi<T>(phone && pronto && visivel ? `grow:${nome}:${phone}` : null, () => buscar(phone), { portao: false });
  return { ref, data, carregando: data === undefined && !error };
}

export function Eventos() {
  const { ref, data, carregando } = useGrow<any>('feed', (p) => api.grow.compromissos.feed(p));
  const hoje = hojeSP();
  // Só o que ainda vem. Transação já lançada (`transacao`) não é "próximo
  // evento". Evento de vários dias entra UMA vez (o 1º dia que ainda vem).
  const proximos = umPorEvento([...((data?.eventos ?? []) as any[])]
    .filter((e) => e.data >= hoje && e.source !== 'transacao')
    .sort((a, b) => a.data.localeCompare(b.data) || (a.hora || '99').localeCompare(b.hora || '99')))
    .slice(0, 5);
  const rotuloDia = (d: string) => {
    const dif = Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 864e5);
    return dif === 0 ? 'Hoje' : dif === 1 ? 'Amanhã'
      : new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '').replace(' de ', ' ');
  };
  return (
    <CardBloco refEl={ref as any} titulo="Próximos eventos" icon={CalendarDays} href="/grow/agenda" acao="Agenda">
      {carregando ? <Esqueleto linhas={4} /> : proximos.length ? (
        <ul className="space-y-3.5">
          {proximos.map((e: any) => (
            <li key={e.id} className="flex items-center gap-3 min-w-0">
              <span className="w-1 h-5 rounded-full flex-shrink-0" style={{ background: e.cor }} />
              <span className="text-sm text-foreground truncate flex-1">
                {e.titulo}
                {rotuloCurto(e.periodo) && <span className="text-muted-foreground">, {rotuloCurto(e.periodo)}</span>}
              </span>
              <span className="text-xs text-muted-foreground flex-shrink-0 tabular">{rotuloDia(e.data)}</span>
            </li>
          ))}
        </ul>
      ) : <Vazio texto="Nada marcado para os próximos dias." acao="Abrir a agenda" href="/grow/agenda" />}
    </CardBloco>
  );
}

function CardAtalho({ refEl, href, titulo, icon, cor, carregando, children }: {
  refEl: React.Ref<any>; href: string; titulo: string; icon: any; cor: string; carregando: boolean; children: React.ReactNode;
}) {
  return (
    <Link ref={refEl} href={href}
      className="card rounded-2xl p-4 sm:p-5 h-full flex flex-col hover:border-primary/40 active:scale-[0.985]">
      <span className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{titulo}</span>
        <Chip icon={icon} cor={cor} size={30} />
      </span>
      {carregando ? (
        <span className="block mt-3" aria-busy="true" aria-label={`Carregando ${titulo}`}>
          <span className="block h-6 w-20 rounded-md bg-muted motion-safe:animate-pulse" />
          <span className="block h-3.5 w-full rounded-md bg-muted motion-safe:animate-pulse mt-2.5" />
        </span>
      ) : children}
    </Link>
  );
}

export function Tarefas() {
  const { ref, data, carregando } = useGrow<any>('tarefas', (p) => api.grow.tarefas.listar(p, { concluida: false }));
  const t = Array.isArray(data) ? data : [];
  return (
    <CardAtalho refEl={ref} href="/grow/tarefas" titulo="Tarefas" icon={ListChecks} cor="#2563eb" carregando={carregando}>
      <span className="text-[1.625rem] font-bold tracking-tight leading-none tabular mt-3">{t.length}</span>
      <span className="text-xs text-muted-foreground truncate mt-2">
        {!t.length ? 'Tudo em dia' : t.length === 1 ? t[0]?.titulo : `${t[0]?.titulo} e mais ${t.length - 1}`}
      </span>
    </CardAtalho>
  );
}

export function BemEstar() {
  const { ref, data, carregando } = useGrow<any>('humor', (p) => api.grow.humor.listar(p, 1));
  const h = (Array.isArray(data) ? data : []).find((r: any) => r.data === hojeSP());
  const humor = h ? (HUMOR[h.humor] as any) : null;
  return (
    <CardAtalho refEl={ref} href="/grow/bem-estar" titulo="Bem-estar" icon={Heart} cor="#ec4899" carregando={carregando}>
      <span className="text-[1.625rem] font-bold tracking-tight leading-none mt-3">{humor ? humor.e : '—'}</span>
      <span className={`text-xs mt-2 ${humor ? 'text-muted-foreground' : 'text-primary font-semibold'}`}>
        {humor ? `${humor.l} hoje` : 'Registrar como estou'}
      </span>
    </CardAtalho>
  );
}
