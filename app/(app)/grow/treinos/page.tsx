'use client';

// Sora Grow · Treinos (migration 254). Fichas, modo treino e histórico.
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Dumbbell, Play, Timer, Sun, ClipboardList, History } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import GrowHero from '@/components/grow/GrowHero';
import { ErroCard } from '@/components/grow/colecao';
import ModalTreino from '@/components/saude/ModalTreino';
import { treinoDeHoje, fmtCronometro, progressoSessao, type Ficha, type Painel } from '@/lib/treinos/regras';
import { useSessaoLocal } from '@/lib/treinos/sessaoLocal';
import Hoje from '@/components/treinos/Hoje';
import FichasLista from '@/components/treinos/FichasLista';
import Historico from '@/components/treinos/Historico';
import FichaEditor from '@/components/treinos/FichaEditor';
import ModelosFolha from '@/components/treinos/ModelosFolha';
import { Bloco, COR } from '@/components/treinos/ui';

const ABAS = [
  { id: 'hoje', nome: 'Hoje', icone: Sun },
  { id: 'fichas', nome: 'Fichas', icone: ClipboardList },
  { id: 'historico', nome: 'Histórico', icone: History },
] as const;
type Aba = (typeof ABAS)[number]['id'];
const LETRA_FICHA = ['Treino A', 'Treino B', 'Treino C', 'Treino D', 'Treino E', 'Treino F'];

function useAgora(ativo: boolean) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ativo]);
  return agora;
}

export default function TreinosPage() {
  const { phone } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const hoje = useHoje();
  const aba: Aba = (ABAS.find((a) => a.id === params.get('aba'))?.id) ?? 'hoje';
  const irPara = (a: Aba) => router.replace(a === 'hoje' ? '/grow/treinos' : `/grow/treinos?aba=${a}`, { scroll: false });

  const { data, error, mutate } = useApi<Painel>(phone ? `treino:painel:${phone}` : null, () => api.saude.treino.painel(), { shouldRetryOnError: false });
  const fichas = useMemo(() => data?.fichas ?? [], [data]);
  const sessoes = useMemo(() => data?.sessoes ?? [], [data]);

  const emAndamento = useSessaoLocal();
  const agora = useAgora(!!emAndamento);

  const [editor, setEditor] = useState<Ficha | 'nova' | null>(null);
  const [modelos, setModelos] = useState(false);
  const [outra, setOutra] = useState<unknown[] | null>(null);
  const [aviso, setAviso] = useState('');
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 5000); return () => clearTimeout(t); }, [aviso]);

  const faltaMigration = (error as { body?: { codigo?: string } } | undefined)?.body?.codigo === 'migration_254';
  const carregando = data === undefined && !error;

  function comecar(fichaId: string | null) {
    if (emAndamento && emAndamento.ficha_id !== fichaId) {
      if (!confirm(`Você tem “${emAndamento.nome}” em andamento. Descartar e começar outro?`)) {
        router.push('/grow/treinos/sessao');
        return;
      }
    }
    router.push(fichaId ? `/grow/treinos/sessao?ficha=${fichaId}` : '/grow/treinos/sessao?livre=1');
  }

  async function abrirOutraAtividade() {
    try { setOutra(await api.saude.treinos.catalogo(phone)); }
    catch { setAviso('Não deu para abrir agora. Tente de novo.'); }
  }

  const h = data ? treinoDeHoje(fichas, sessoes, hoje) : null;
  const subtitulo = !data ? 'Suas fichas, o cronômetro e a evolução de cada carga.'
    : !fichas.length ? 'Monte a ficha uma vez. No treino, a Sora cronometra, conta o descanso e lembra a carga.'
      : h?.sugerida && h.motivo === 'agenda' ? `Hoje é dia de ${h.sugerida.nome}.`
        : h?.feitoHoje ? 'Treino de hoje feito.' : 'Escolha a ficha e bora.';

  const prog = emAndamento ? progressoSessao(emAndamento) : null;

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-6">
      <GrowHero badge="Treinos" badgeIcon={Dumbbell} titulo="Treinos" subtitulo={subtitulo} />

      {emAndamento && prog && (
        <button type="button" onClick={() => router.push('/grow/treinos/sessao')}
          className="w-full flex items-center gap-3 rounded-2xl p-3.5 pr-4 text-left text-white shadow-lg shadow-primary/25 transition hover:brightness-110 active:scale-[0.99]"
          style={{ background: COR }}>
          <span className="relative grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl bg-white/15">
            <Timer size={20} aria-hidden />
            <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-white animate-pulse" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold truncate">{emAndamento.nome} em andamento</span>
            <span className="block text-xs text-white/85 tabular-nums">
              {fmtCronometro((agora - Date.parse(emAndamento.iniciado_em)) / 1000)} · {prog.feitas} de {prog.total} séries
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white text-sm font-bold px-3.5" style={{ color: COR, minHeight: 40 }}>
            <Play size={13} fill="currentColor" aria-hidden /> Continuar
          </span>
        </button>
      )}

      {aviso && <div role="status" className="rounded-xl p-3 bg-primary/10 border border-primary/25 text-sm text-foreground animate-fade-in">{aviso}</div>}

      {carregando ? <SectionSkeleton /> : faltaMigration ? (
        <Bloco><p className="text-sm text-muted-foreground text-center py-8 px-4">A aba Treinos está sendo preparada. Volte em alguns minutos.</p></Bloco>
      ) : error || !data ? <ErroCard onRetry={() => mutate()} /> : (
        <>
          {/* Mesmo visual da sub-navegação da Saúde (SaudeNav). */}
          <div role="tablist" aria-label="Seções de Treinos" className="flex items-center gap-1 -mx-1 px-1">
            {ABAS.map(({ id, nome, icone: Icon }) => {
              const on = aba === id;
              return (
                <button key={id} role="tab" aria-selected={on} type="button" onClick={() => irPara(id)}
                  className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    on ? 'bg-primary text-white shadow-sm shadow-primary/20' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
                  <Icon size={12} aria-hidden />
                  {nome}
                </button>
              );
            })}
          </div>

          <div role="tabpanel" className="animate-fade-in" key={aba}>
            {aba === 'hoje' && (
              <Hoje fichas={fichas} sessoes={sessoes} hoje={hoje} onComecar={comecar}
                onModelos={() => setModelos(true)} onNovaFicha={() => setEditor('nova')}
                onOutraAtividade={abrirOutraAtividade} onVerFichas={() => irPara('fichas')} />
            )}
            {aba === 'fichas' && (
              <FichasLista fichas={fichas} onComecar={comecar} onEditar={(f) => setEditor(f)}
                onNova={() => setEditor('nova')} onModelos={() => setModelos(true)} onMudou={() => mutate()} />
            )}
            {aba === 'historico' && <Historico sessoes={sessoes} fichas={fichas} hoje={hoje} onMudou={() => mutate()} />}
          </div>
        </>
      )}

      {editor && data && (
        <FichaEditor ficha={editor === 'nova' ? null : editor}
          sugestaoNome={LETRA_FICHA[fichas.length] || ''}
          proprios={data.exercicios}
          onClose={() => setEditor(null)}
          onProprioCriado={() => mutate()}
          onSalva={(msg) => { setEditor(null); setAviso(msg); mutate(); }} />
      )}
      {modelos && (
        <ModelosFolha onClose={() => setModelos(false)}
          onCriado={(msg) => { setModelos(false); setAviso(msg); mutate(); irPara('fichas'); }} />
      )}
      {outra && (
        <ModalTreino phone={phone} catalogo={outra as never[]} onClose={() => setOutra(null)}
          onSuccess={() => { setOutra(null); setAviso('Atividade registrada.'); mutate(); }} />
      )}
    </div>
  );
}
