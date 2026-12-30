'use client';

// Histórico: calendário de calor + lista por mês (toque abre as séries).
import { useMemo, useState, useSyncExternalStore } from 'react';
import { ChevronDown, Trash2, Trophy, Clock, Layers, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { calendarioDeCalor, fmtKg, fmtMin, fmtVolume, type Ficha, type Sessao } from '@/lib/treinos/regras';
import { Bloco, COR_VIVA } from './ui';

const mq = '(min-width: 768px)';
const assinar = (cb: () => void) => { const m = window.matchMedia(mq); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const useLargo = () => useSyncExternalStore(assinar, () => window.matchMedia(mq).matches, () => false);

const NIVEIS = ['hsl(var(--bg-muted))', 'color-mix(in srgb, #f97316 35%, transparent)', 'color-mix(in srgb, #f97316 65%, transparent)', '#ea580c'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fmtDia = (iso: string) => {
  const t = new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).replace(/\./g, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const tituloMes = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

export function CalendarioCalor({ sessoes, hoje }: { sessoes: Sessao[]; hoje: string }) {
  const largo = useLargo();
  const semanas = largo ? 26 : 17;
  const grade = useMemo(() => calendarioDeCalor(sessoes, hoje, semanas), [sessoes, hoje, semanas]);
  const total = grade.flat().filter((c) => c.n > 0).length;
  return (
    <figure aria-label={`Calendário das últimas ${semanas} semanas: ${total} dias com treino`}>
      {/* Grade em colunas (uma por semana, segunda em cima): as letras dos dias
          ocupam a 1ª coluna e acompanham a altura dos quadrados. */}
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `0.75rem repeat(${semanas}, minmax(0, 1fr))` }} aria-hidden>
        {['S', '', 'Q', '', 'S', '', 'D'].map((l, i) => <span key={`l${i}`} className="flex items-center text-[9px] leading-none text-muted-foreground">{l}</span>)}
        {grade.flat().map((cel) => (
          <span key={cel.iso} title={cel.n ? `${fmtDia(cel.iso)}: ${cel.n} treino${cel.n > 1 ? 's' : ''}, ${fmtMin(cel.min)}` : fmtDia(cel.iso)}
            className={`block aspect-square w-full rounded-[3px] ${cel.iso === hoje ? 'ring-1 ring-foreground/50' : ''}`}
            style={{ background: cel.futuro ? 'transparent' : NIVEIS[cel.nivel] }} />
        ))}
      </div>
      <figcaption className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{MESES[Number(grade[0][0].iso.slice(5, 7)) - 1]} → hoje</span>
        <span className="inline-flex items-center gap-1.5">Menos {NIVEIS.map((c, i) => <span key={i} className="h-2.5 w-2.5 rounded-[2px]" style={{ background: c }} />)} Mais</span>
      </figcaption>
    </figure>
  );
}

function Detalhes({ sessao, onApagada }: { sessao: Sessao; onApagada: () => void }) {
  const { data, error } = useApi(`treino:series:${sessao.id}`, () => api.saude.treino.seriesDaSessao(sessao.id));
  const series = data ?? null;
  const erro = error ? 'Não deu para carregar as séries.' : '';
  const [apagando, setApagando] = useState(false);
  const porEx = useMemo(() => {
    const m = new Map<string, { nome: string; s: { carga: number | null; reps: number | null }[] }>();
    for (const x of series || []) {
      const k = `${x.ordem_exercicio}|${x.exercicio_ref}`;
      if (!m.has(k)) m.set(k, { nome: x.exercicio_nome, s: [] });
      m.get(k)!.s.push({ carga: x.carga, reps: x.reps });
    }
    return [...m.values()];
  }, [series]);

  async function apagar() {
    if (!confirm('Apagar este treino do histórico?')) return;
    setApagando(true);
    try { await api.saude.treino.apagarSessao(sessao.id); onApagada(); }
    catch (e) { alert(e instanceof Error ? e.message : 'Não deu para apagar.'); setApagando(false); }
  }

  return (
    <div className="px-4 pb-4 pt-1 space-y-3 animate-fade-in">
      {series === null && !erro ? <div className="h-16 rounded-xl bg-muted/40 animate-pulse" /> : erro ? (
        <p className="text-sm text-red-600 dark:text-red-400">{erro}</p>
      ) : porEx.length === 0 ? (
        <p className="text-sm text-muted-foreground">{sessao.observacao || 'Treino registrado sem séries.'}</p>
      ) : (
        <ul className="space-y-2">
          {porEx.map((e, i) => (
            <li key={i} className="text-sm">
              <p className="font-semibold text-foreground">{e.nome}</p>
              <p className="text-muted-foreground tabular-nums">
                {e.s.map((x) => (x.carga != null ? `${fmtKg(x.carga).replace(' kg', '')} × ${x.reps}` : `${x.reps}`)).join('  ·  ')}
                {e.s.some((x) => x.carga != null) && <span className="text-xs"> kg × reps</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={apagar} disabled={apagando}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10" style={{ minHeight: 40 }}>
        {apagando ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Apagar treino
      </button>
    </div>
  );
}

export default function Historico({ sessoes, fichas, hoje, onMudou }: { sessoes: Sessao[]; fichas: Ficha[]; hoje: string; onMudou: () => void }) {
  const [aberta, setAberta] = useState<string | null>(null);
  const [limite, setLimite] = useState(30);
  const corDa = useMemo(() => new Map(fichas.map((f) => [f.id, f.cor])), [fichas]);
  const doMes = sessoes.filter((s) => s.data.slice(0, 7) === hoje.slice(0, 7));
  const minMes = doMes.reduce((a, s) => a + (s.duracao_min || 0), 0);
  const volMes = doMes.reduce((a, s) => a + (Number(s.volume_kg) || 0), 0);

  const grupos = useMemo(() => {
    const g: { mes: string; itens: Sessao[] }[] = [];
    for (const s of sessoes.slice(0, limite)) {
      const m = s.data.slice(0, 7);
      if (!g.length || g[g.length - 1].mes !== m) g.push({ mes: m, itens: [] });
      g[g.length - 1].itens.push(s);
    }
    return g;
  }, [sessoes, limite]);

  return (
    <div className="space-y-5">
      <Bloco className="p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-3 mb-5">
          {[
            { v: String(doMes.length), r: doMes.length === 1 ? 'treino no mês' : 'treinos no mês' },
            { v: fmtMin(minMes), r: 'de treino' },
            { v: fmtVolume(volMes), r: 'levantados' },
          ].map((x) => (
            <div key={x.r}>
              <p className="text-xl sm:text-2xl font-bold tracking-tight text-foreground tabular-nums">{x.v}</p>
              <p className="text-[11px] text-muted-foreground">{x.r}</p>
            </div>
          ))}
        </div>
        <CalendarioCalor sessoes={sessoes} hoje={hoje} />
      </Bloco>

      {sessoes.length === 0 ? (
        <Bloco className="p-8 text-center">
          <p className="text-sm font-semibold text-foreground">Nenhum treino ainda</p>
          <p className="text-sm text-muted-foreground mt-1">Os treinos que você terminar aparecem aqui, com cada série.</p>
        </Bloco>
      ) : grupos.map((g) => (
        <section key={g.mes} aria-label={tituloMes(g.mes + '-15')}>
          <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 px-1">{tituloMes(g.mes + '-15')}</h3>
          <Bloco className="overflow-hidden divide-y divide-border/40">
            {g.itens.map((s) => {
              const cor = (s.ficha_id && corDa.get(s.ficha_id)) || s.treinos?.cor || COR_VIVA;
              const on = aberta === s.id;
              return (
                <div key={s.id}>
                  <button type="button" onClick={() => setAberta(on ? null : s.id)} aria-expanded={on}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/30 transition" style={{ minHeight: 64 }}>
                    <span className="h-10 w-1.5 rounded-full flex-shrink-0" style={{ background: cor }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-foreground truncate">{s.treino_nome || s.treinos?.nome || 'Treino'}</span>
                        {!!s.recordes && <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400"><Trophy size={10} aria-hidden />{s.recordes}</span>}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground mt-0.5">
                        <span>{fmtDia(s.data)}</span>
                        {!!s.duracao_min && <span className="inline-flex items-center gap-1"><Clock size={11} aria-hidden />{fmtMin(s.duracao_min)}</span>}
                        {!!s.series_feitas && <span className="inline-flex items-center gap-1"><Layers size={11} aria-hidden />{s.series_feitas} séries</span>}
                        {!!Number(s.volume_kg) && <span className="tabular-nums">{fmtVolume(Number(s.volume_kg))}</span>}
                      </span>
                    </span>
                    <ChevronDown size={16} className={`flex-shrink-0 text-muted-foreground transition-transform ${on ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                  {on && <Detalhes sessao={s} onApagada={() => { setAberta(null); onMudou(); }} />}
                </div>
              );
            })}
          </Bloco>
        </section>
      ))}
      {sessoes.length > limite && (
        <button type="button" onClick={() => setLimite((l) => l + 30)} className="w-full rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted/40" style={{ minHeight: 44 }}>
          Ver mais treinos
        </button>
      )}
    </div>
  );
}
