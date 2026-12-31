'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flag, Hash, ImageIcon, Plus, RefreshCw, Scale, Target, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { useEhAndroid } from '@/lib/useOrigem';
import GrowHero from '@/components/grow/GrowHero';
import CardMeta from '@/components/grow/metas/CardMeta';
import ModalMeta, { type RascunhoMeta } from '@/components/grow/metas/ModalMeta';
import MapaSonhos from '@/components/grow/metas/MapaSonhos';
import { COR_DO_TIPO, type MetaVida, SUGESTOES } from '@/lib/metas-vida';

// =============================================================================
// Grow → Metas de vida (migration 221). Sugestão da Tatiane: "as metas podiam
// ir além de guardar dinheiro". Treino pelo hábito, peso pelas pesagens e uma
// contagem livre. As metas de DINHEIRO continuam em Finanças → Metas.
// =============================================================================

const ICONE_SUGESTAO = { habito: Target, peso: Scale, contagem: Hash } as const;

/** Chuva de confete quando uma meta é alcançada. Some sozinha; sem animação pra quem pediu menos movimento. */
function Celebracao({ cor, onFim }: { cor: string; onFim: () => void }) {
  const pecas = useMemo(() => Array.from({ length: 28 }, (_, i) => ({
    x: (i * 37) % 100, atraso: (i % 7) * 70, giro: (i * 53) % 360,
    cor: [cor, '#f59e0b', '#ec4899', '#22c55e', '#3b82f6'][i % 5],
  })), [cor]);
  useEffect(() => { const t = setTimeout(onFim, 2300); return () => clearTimeout(t); }, [onFim]);
  return (
    <div className="fixed inset-0 z-[70] pointer-events-none overflow-hidden motion-reduce:hidden" aria-hidden>
      <style>{`@keyframes meta-confete{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(105vh) rotate(540deg)}}`}</style>
      {pecas.map((p, i) => (
        <span key={i} className="absolute top-0 w-2 h-3 rounded-[2px]"
              style={{ left: `${p.x}%`, background: p.cor, transform: `rotate(${p.giro}deg)`,
                animation: `meta-confete 1600ms ${p.atraso}ms cubic-bezier(.2,.6,.4,1) both` }} />
      ))}
    </div>
  );
}

export default function MetasVidaPage() {
  const { phone } = useAuth();
  const hoje = useHoje();
  const ehAndroid = useEhAndroid();
  const router = useRouter();
  const params = useSearchParams();
  const aba: 'metas' | 'mapa' = params.get('aba') === 'mapa' ? 'mapa' : 'metas';
  const irPara = (a: 'metas' | 'mapa') => router.replace(a === 'metas' ? '/grow/metas' : '/grow/metas?aba=mapa', { scroll: false });
  const { data, error, mutate } = useApi(phone ? `metas-vida:${phone}` : null, () => api.grow.metasVida.listar());
  const [modal, setModal] = useState<{ meta?: MetaVida | null; rascunho?: RascunhoMeta | null } | null>(null);
  const [festa, setFesta] = useState<{ cor: string; titulo: string } | null>(null);
  const [aviso, setAviso] = useState('');

  // No app da Play a Saúde não existe, então a meta de peso também não aparece.
  const metas = useMemo(() => (data?.metas || []).filter((m) => !(ehAndroid && m.tipo === 'peso')), [data, ehAndroid]);
  const ativas = metas.filter((m) => !m.concluida_em && !m.progresso.atingida);
  const alcancadas = metas.filter((m) => m.concluida_em || m.progresso.atingida);
  const podePeso = (data?.podePeso ?? false) && !ehAndroid;

  const trocar = useCallback((nova: MetaVida) => {
    mutate((d) => d ? { ...d, metas: d.metas.map((m) => (m.id === nova.id ? nova : m)) } : d, { revalidate: false });
    if (nova.acabouDeConcluir) {
      setFesta({ cor: nova.cor || COR_DO_TIPO[nova.tipo], titulo: nova.titulo });
      setAviso(`Meta alcançada: ${nova.titulo}. Parabéns!`);
    }
  }, [mutate]);

  const fimDaFesta = useCallback(() => setFesta(null), []);

  async function apagar(m: MetaVida) {
    if (!confirm(`Apagar a meta "${m.titulo}"? O hábito e os registros de peso continuam como estão.`)) return;
    try {
      await api.grow.metasVida.apagar(m.id);
      mutate((d) => d ? { ...d, metas: d.metas.filter((x) => x.id !== m.id) } : d, { revalidate: false });
      setModal(null);
    } catch (e) { alert(e instanceof Error ? e.message : 'Não foi possível apagar.'); }
  }

  async function marcarHabito(m: MetaVida) {
    if (!m.habito_id || !phone) return;
    // Otimista: o anel anda na hora; o número certo vem do servidor logo depois.
    const feito = !m.progresso.feitoHoje;
    const atual = Math.max(0, m.progresso.atual + (feito ? 1 : -1));
    mutate((d) => d ? { ...d, metas: d.metas.map((x) => x.habito_id === m.habito_id && x.tipo === 'habito'
      ? { ...x, progresso: { ...x.progresso, feitoHoje: feito, atual: x.id === m.id ? atual : x.progresso.atual } } : x) } : d, { revalidate: false });
    try {
      await api.grow.habitos.toggle(m.habito_id, { phone, data: hoje });
    } finally {
      const novo = await mutate();
      const essa = novo?.metas.find((x) => x.id === m.id);
      if (essa?.acabouDeConcluir) trocar(essa);
    }
  }

  async function registrarPeso(m: MetaVida, kgDigitado: number) {
    if (!phone) return;
    await api.saude.pesos.criar({ phone, peso_kg: kgDigitado, data: hoje });
    const novo = await mutate();
    const essa = novo?.metas.find((x) => x.id === m.id);
    if (essa?.acabouDeConcluir) trocar(essa);
  }

  async function somar(m: MetaVida, delta: number) {
    trocar(await api.grow.metasVida.progresso(m.id, delta));
  }

  const subtitulo = !data ? ' '
    : metas.length === 0 ? 'Treino, peso, leitura: o que você quer alcançar além do dinheiro?'
    : [
      ativas.length ? `${ativas.length} ${ativas.length === 1 ? 'meta em andamento' : 'metas em andamento'}` : 'Nenhuma meta em andamento',
      alcancadas.length ? `${alcancadas.length} ${alcancadas.length === 1 ? 'alcançada' : 'alcançadas'}` : '',
    ].filter(Boolean).join(', ');

  const card = (m: MetaVida, i: number) => (
    <CardMeta key={m.id} meta={m} hoje={hoje} indice={i}
      onEditar={() => setModal({ meta: m })}
      onApagar={() => apagar(m)}
      onMarcarHabito={() => marcarHabito(m)}
      onRegistrarPeso={(v) => registrarPeso(m, v)}
      onSomar={(d) => somar(m, d)} />
  );

  return (
    <div className="max-w-7xl mx-auto pb-24 relative space-y-6">
      <GrowHero badge="Metas de vida" badgeIcon={Trophy} titulo="Metas de vida"
        subtitulo={aba === 'mapa' ? 'Fotos e frases do que você quer viver, num quadro montado do seu jeito.' : subtitulo}>
        {aba === 'metas' && !data?.indisponivel && (
          <button type="button" onClick={() => setModal({})}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-primary hover:opacity-90 text-white text-sm font-bold shadow-lg shadow-primary/30 transition-all">
            <Plus size={15} /> Nova meta
          </button>
        )}
      </GrowHero>

      <p className="sr-only" aria-live="polite">{aviso}</p>

      {/* Mesmo visual da sub-navegação da Saúde (SaudeNav). */}
      <div role="tablist" aria-label="Seções de Metas de vida" className="flex items-center gap-1 -mx-1 px-1">
        {([['metas', 'Metas', Target], ['mapa', 'Mapa dos sonhos', ImageIcon]] as const).map(([id, nome, Icon]) => {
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

      {aba === 'mapa' ? <div role="tabpanel" className="animate-fade-in"><MapaSonhos /></div> : (<>

      {error && !data && (
        <div className="rounded-3xl border border-border p-6 text-center space-y-3">
          <p className="text-sm text-foreground">Não foi possível carregar as suas metas.</p>
          <button type="button" onClick={() => mutate()} className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-border text-sm font-semibold hover:bg-muted">
            <RefreshCw size={14} /> Tentar de novo
          </button>
        </div>
      )}

      {data?.indisponivel && (
        <div className="rounded-3xl border border-border/60 p-6 sm:p-8 text-center" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
          <Trophy size={28} className="mx-auto text-primary" aria-hidden />
          <p className="text-base font-bold text-foreground mt-3">As metas de vida estão chegando</p>
          <p className="text-sm text-muted-foreground mt-1">Volte daqui a pouco para criar a sua primeira.</p>
        </div>
      )}

      {/* Estado vazio: três exemplos que já abrem a meta preenchida */}
      {data && !data.indisponivel && metas.length === 0 && (
        <section className="rounded-3xl border-2 border-dashed border-primary/30 p-6 sm:p-10 bg-primary/5 dark:bg-primary/10 animate-fade-in" aria-labelledby="metas-vazio">
          <h2 id="metas-vazio" className="text-lg font-bold text-foreground text-center">Comece por uma destas</h2>
          <p className="text-sm text-muted-foreground text-center mt-1 max-w-md mx-auto">
            A meta de hábito e a de peso andam sozinhas, com o que você já registra na Sora.
          </p>
          <div className="grid sm:grid-cols-3 gap-3 mt-6 max-w-3xl mx-auto">
            {SUGESTOES.filter((s) => s.tipo !== 'peso' || podePeso).map((s) => {
              const I = ICONE_SUGESTAO[s.tipo];
              const cor = COR_DO_TIPO[s.tipo];
              return (
                <button key={s.titulo} type="button" onClick={() => setModal({ rascunho: { tipo: s.tipo, titulo: s.titulo, alvo: s.alvo, unidade: s.unidade, icone: s.tipo === 'contagem' ? s.icone : undefined } })}
                        className="group text-left rounded-2xl border border-border/60 bg-card p-4 min-h-[44px] hover:-translate-y-0.5 hover:shadow-lg transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                  <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `color-mix(in srgb, ${cor} 15%, transparent)`, color: cor }}>
                    <I size={18} aria-hidden />
                  </span>
                  <span className="block text-sm font-bold text-foreground mt-3">{s.titulo}</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">{s.dica}</span>
                </button>
              );
            })}
          </div>
          <div className="text-center mt-6">
            <button type="button" onClick={() => setModal({})} className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-bold text-primary hover:bg-primary/10">
              <Plus size={14} /> Criar outra meta
            </button>
          </div>
        </section>
      )}

      {ativas.length > 0 && (
        <section aria-label="Metas em andamento" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ativas.map(card)}
        </section>
      )}

      {alcancadas.length > 0 && (
        <section aria-labelledby="metas-alcancadas" className="space-y-3">
          <h2 id="metas-alcancadas" className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Trophy size={15} className="text-amber-500" aria-hidden /> Alcançadas
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {alcancadas.map((m, i) => card(m, ativas.length + i))}
          </div>
        </section>
      )}

      {data && !data.indisponivel && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Flag size={13} aria-hidden />
          <span>Metas de dinheiro, como guardar pra uma viagem, ficam em{' '}
            <Link href="/metas" className="font-semibold text-foreground underline underline-offset-2">Finanças, Metas</Link>.
          </span>
        </p>
      )}
      </>)}

      {modal && (
        <ModalMeta meta={modal.meta} rascunho={modal.rascunho} hoje={hoje} semPeso={ehAndroid || (!podePeso && !modal.meta)}
                   onClose={() => setModal(null)}
                   onApagar={modal.meta ? () => apagar(modal.meta!) : undefined}
                   onSalvo={(m, criada) => {
                     if (criada) mutate((d) => d ? { ...d, metas: [...d.metas, m] } : d, { revalidate: false });
                     else trocar(m);
                     setModal(null);
                     if (criada && m.acabouDeConcluir) trocar(m);
                   }} />
      )}

      {festa && <Celebracao cor={festa.cor} onFim={fimDaFesta} />}
    </div>
  );
}
