'use client';

// Modo treino: cronômetro, séries (kg × reps × ✓), descanso e resumo.
// O treino em andamento vive no aparelho (sessaoLocal) até ser salvo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Check, Plus, Minus, Trash2, Flag, Trophy, Loader2, Clock, Layers, Dumbbell, Weight, X, SkipForward } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/contexts/AuthContext';
import { api, type ResumoSessaoTreino } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { corMusculo, nomeMusculo } from '@/lib/treinos/exercicios';
import {
  sessaoDaFicha, exercicioVivo, seriesParaSalvar, progressoSessao, fmtCronometro, fmtKg, fmtVolume, fmtMin,
  type Painel, type SessaoViva, type ExercicioVivo, type SerieViva,
} from '@/lib/treinos/regras';
import { sessaoLocal, useSessaoLocal } from '@/lib/treinos/sessaoLocal';
import SeletorExercicio, { type Escolhido } from '@/components/treinos/SeletorExercicio';
import { Folha, BotaoPrincipal, COR, COR_VIVA, useMontado, campo } from '@/components/treinos/ui';

const INTENSIDADES = ['Leve', 'Moderado', 'Puxado', 'Intenso', 'No limite'];
const fmtDataCurta = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const daquiA = (seg: number) => Date.now() + seg * 1000;
const numTxt = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));

function useAgora(ms: number) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return agora;
}

/** Mantém a tela acesa durante o treino (quando o navegador deixa). */
function useTelaAcesa(ativo: boolean) {
  useEffect(() => {
    if (!ativo || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let trava: { release: () => Promise<void> } | null = null;
    const pedir = async () => {
      try { trava = await (navigator as Navigator & { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock.request('screen'); }
      catch { trava = null; }
    };
    const aoVoltar = () => { if (document.visibilityState === 'visible') pedir(); };
    pedir();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { document.removeEventListener('visibilitychange', aoVoltar); trava?.release().catch(() => {}); };
  }, [ativo]);
}

// ── Descanso ─────────────────────────────────────────────────────────────────
function Descanso({ fim, total, onMudar, onFechar }: { fim: number; total: number; onMudar: (s: number) => void; onFechar: () => void }) {
  const montado = useMontado();
  const agora = useAgora(250);
  const resta = Math.max(0, Math.ceil((fim - agora) / 1000));
  const acabou = resta === 0;
  const avisou = useRef(false);
  useEffect(() => {
    if (acabou && !avisou.current) {
      avisou.current = true;
      try { navigator.vibrate?.([180, 90, 180]); } catch { /* sem vibração */ }
      const t = setTimeout(onFechar, 4000);
      return () => clearTimeout(t);
    }
  }, [acabou, onFechar]);
  if (!montado) return null;
  const R = 26, C = 2 * Math.PI * R;
  const frac = total ? Math.min(1, Math.max(0, (fim - agora) / (total * 1000))) : 0;
  return createPortal(
    <div className="fixed inset-x-0 z-[90] px-3 md:px-6 bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] md:bottom-6 pointer-events-none animate-[slide-up_240ms_ease-out]">
      <div role="timer" aria-live="off" aria-label={acabou ? 'Descanso terminou' : `Descanso: ${resta} segundos`}
        className="pointer-events-auto mx-auto max-w-md flex items-center gap-3 rounded-2xl p-3 pr-2 text-white shadow-2xl"
        style={{ background: acabou ? '#047857' : '#1c1917' }}>
        <div className="relative h-16 w-16 flex-shrink-0">
          <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
            <circle cx="32" cy="32" r={R} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="5" />
            <circle cx="32" cy="32" r={R} fill="none" stroke={acabou ? '#fff' : COR_VIVA} strokeWidth="5" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset 250ms linear' }} />
          </svg>
          <span className="absolute inset-0 grid place-items-center">
            {acabou ? <Check size={22} strokeWidth={3} aria-hidden /> : <span className="text-sm font-bold tabular-nums">{fmtCronometro(resta)}</span>}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{acabou ? 'Bora pra próxima série' : 'Descanso'}</p>
          {!acabou && <p className="text-xs text-white/70 tabular-nums">de {fmtCronometro(total)}</p>}
        </div>
        {!acabou && (
          <>
            <button type="button" onClick={() => onMudar(-15)} aria-label="Menos 15 segundos" className="h-11 min-w-11 px-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 tabular-nums">−15</button>
            <button type="button" onClick={() => onMudar(15)} aria-label="Mais 15 segundos" className="h-11 min-w-11 px-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 tabular-nums">+15</button>
          </>
        )}
        <button type="button" onClick={onFechar} aria-label={acabou ? 'Fechar' : 'Pular descanso'} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/15">
          {acabou ? <X size={18} /> : <SkipForward size={18} />}
        </button>
      </div>
    </div>,
    document.body,
  );
}

// ── Um exercício ─────────────────────────────────────────────────────────────
function CartaoExercicio({ e, i, onSerie, onMarcar, onMaisSerie, onMenosSerie, onTirar }: {
  e: ExercicioVivo; i: number;
  onSerie: (k: number, p: Partial<SerieViva>) => void;
  onMarcar: (k: number) => void;
  onMaisSerie: () => void; onMenosSerie: () => void; onTirar: () => void;
}) {
  const feitas = e.series.filter((x) => x.feita).length;
  const completo = feitas === e.series.length;
  const cardio = e.musculo === 'cardio';
  const ultima = e.series[0]?.antes;
  return (
    <section aria-label={e.nome} className={`rounded-2xl border transition-colors ${completo ? 'border-emerald-500/40' : 'border-border/60'}`} style={{ background: 'hsl(var(--bg-card) / 0.7)' }}>
      <header className="flex items-start gap-3 p-4 pb-2">
        <span className={`mt-0.5 grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg text-xs font-bold text-white ${completo ? 'bg-emerald-600' : ''}`}
          style={completo ? undefined : { background: corMusculo(e.musculo || 'outro') }} aria-hidden>
          {completo ? <Check size={15} strokeWidth={3} /> : i + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-foreground leading-snug">{e.nome}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {nomeMusculo(e.musculo || 'outro')} · meta {e.alvo}
            {ultima && e.ultimaData && <> · <span className="text-foreground/80">última {fmtDataCurta(e.ultimaData)}: {ultima.carga != null ? `${numTxt(ultima.carga)} kg × ` : ''}{ultima.reps}</span></>}
          </p>
        </div>
        <button type="button" onClick={onTirar} aria-label={`Tirar ${e.nome} do treino`} className="grid h-10 w-10 -mr-2 -mt-1 flex-shrink-0 place-items-center rounded-lg text-muted-foreground hover:text-red-600 hover:bg-red-500/10">
          <Trash2 size={15} />
        </button>
      </header>

      <div className="px-2 sm:px-3">
        <div className="grid grid-cols-[2rem_3.75rem_1fr_1fr_2.75rem] sm:grid-cols-[2.5rem_5rem_1fr_1fr_3rem] gap-1.5 sm:gap-2 px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          <span className="text-center">Série</span>
          <span className="text-center">Antes</span>
          <span className="text-center">{e.semCarga ? '' : 'kg'}</span>
          <span className="text-center">{cardio ? 'min' : 'reps'}</span>
          <span className="sr-only">Feita</span>
        </div>
        <ol>
          {e.series.map((x, k) => (
            <li key={k} className={`grid grid-cols-[2rem_3.75rem_1fr_1fr_2.75rem] sm:grid-cols-[2.5rem_5rem_1fr_1fr_3rem] items-center gap-1.5 sm:gap-2 rounded-xl px-1 py-1 transition-colors ${x.feita ? 'bg-emerald-500/10' : ''}`}>
              <span className="text-center text-sm font-bold tabular-nums text-muted-foreground">{x.n}</span>
              <span className="text-center text-xs tabular-nums text-muted-foreground truncate">
                {x.antes ? (x.antes.carga != null && !e.semCarga ? `${numTxt(x.antes.carga)}×${x.antes.reps ?? ''}` : `${x.antes.reps ?? '–'}`) : '–'}
              </span>
              {e.semCarga ? <span aria-hidden /> : (
                <input value={x.carga} onChange={(ev) => onSerie(k, { carga: ev.target.value.replace(/[^\d,.]/g, '').slice(0, 6) })}
                  inputMode="decimal" enterKeyHint="next" placeholder="0" aria-label={`Carga em kg, série ${x.n} de ${e.nome}`}
                  className={`${campo} h-11 px-1 text-center text-base font-bold tabular-nums ${x.feita ? 'bg-transparent border-transparent' : ''}`} />
              )}
              <input value={x.reps} onChange={(ev) => onSerie(k, { reps: ev.target.value.replace(/\D/g, '').slice(0, 3) })}
                inputMode="numeric" enterKeyHint="done" placeholder="0" aria-label={`${cardio ? 'Minutos' : 'Repetições'}, série ${x.n} de ${e.nome}`}
                className={`${campo} h-11 px-1 text-center text-base font-bold tabular-nums ${x.feita ? 'bg-transparent border-transparent' : ''}`} />
              <button type="button" onClick={() => onMarcar(k)} aria-pressed={x.feita} aria-label={`${x.feita ? 'Desmarcar' : 'Marcar'} série ${x.n} de ${e.nome}`}
                className={`grid h-11 w-11 place-items-center rounded-xl border-2 transition active:scale-90 ${x.feita ? 'border-transparent bg-emerald-600 text-white' : 'border-border text-muted-foreground hover:border-emerald-500 hover:text-emerald-600'}`}>
                <Check size={18} strokeWidth={3} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex items-center gap-2 p-3 pt-2">
        <button type="button" onClick={onMaisSerie} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-muted/50 text-sm font-semibold text-foreground hover:bg-muted" style={{ minHeight: 42 }}>
          <Plus size={15} aria-hidden /> Série
        </button>
        {e.series.length > 1 && (
          <button type="button" onClick={onMenosSerie} aria-label="Tirar a última série" className="grid w-11 place-items-center rounded-xl bg-muted/50 text-muted-foreground hover:bg-muted" style={{ minHeight: 42 }}>
            <Minus size={15} />
          </button>
        )}
      </div>
    </section>
  );
}

// ── Resumo ───────────────────────────────────────────────────────────────────
function Resumo({ nome, cor, r }: { nome: string; cor: string; r: ResumoSessaoTreino }) {
  const stats = [
    { i: Clock, v: r.duracao_min ? fmtMin(r.duracao_min) : '–', l: 'de treino' },
    { i: Layers, v: String(r.series_feitas), l: r.series_feitas === 1 ? 'série' : 'séries' },
    { i: Dumbbell, v: String(r.exercicios), l: r.exercicios === 1 ? 'exercício' : 'exercícios' },
    { i: Weight, v: fmtVolume(r.volume_kg), l: 'levantados' },
  ];
  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-4 animate-fade-in">
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white text-center shadow-xl" style={{ background: `linear-gradient(150deg, ${cor} 0%, #1c1917 130%)` }}>
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 h-56 w-56 rounded-full bg-white/20 blur-3xl pointer-events-none" aria-hidden />
        <span className="relative mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/20 ring-4 ring-white/10 animate-[fade-in_400ms_ease-out]">
          <Check size={30} strokeWidth={3} aria-hidden />
        </span>
        <h1 className="relative mt-4 text-2xl sm:text-3xl font-bold tracking-tight">Treino concluído</h1>
        <p className="relative mt-1 text-white/85">{nome}</p>
        <dl className="relative mt-6 grid grid-cols-2 md:grid-cols-4 gap-2.5 text-left md:max-w-3xl md:mx-auto">
          {stats.map(({ i: I, v, l }) => (
            <div key={l} className="rounded-2xl px-3.5 py-3" style={{ background: 'rgba(255,255,255,.12)' }}>
              <I size={15} className="text-white/80" aria-hidden />
              <dd className="mt-1.5 text-xl font-bold tabular-nums leading-none">{v}</dd>
              <dt className="mt-1 text-xs text-white/75">{l}</dt>
            </div>
          ))}
        </dl>
      </div>

      {r.recordes.length > 0 && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Trophy size={16} className="text-amber-600 dark:text-amber-400" aria-hidden />
            {r.recordes.length === 1 ? 'Recorde novo' : `${r.recordes.length} recordes novos`}
          </h2>
          <ul className="mt-3 space-y-2.5">
            {r.recordes.map((x) => (
              <li key={x.exercicio_ref} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-foreground font-medium min-w-0 truncate">{x.exercicio_nome}</span>
                <span className="flex-shrink-0 tabular-nums text-right">
                  <span className="font-bold text-foreground">{x.tipo === 'carga' ? fmtKg(x.valor) : `${x.reps} reps com ${fmtKg(x.valor)}`}</span>
                  <span className="block text-xs text-muted-foreground">antes {x.tipo === 'carga' ? fmtKg(x.antes) : `${x.antes} reps`}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 sm:max-w-md sm:ml-auto">
        <Link href="/grow/treinos?aba=historico" className="inline-flex items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted/40" style={{ minHeight: 48 }}>
          Ver histórico
        </Link>
        <Link href="/grow/treinos" className="inline-flex items-center justify-center rounded-xl text-sm font-bold text-white hover:brightness-110" style={{ background: COR, minHeight: 48 }}>
          Pronto
        </Link>
      </div>
    </div>
  );
}

// ── Página ───────────────────────────────────────────────────────────────────
export default function SessaoTreinoPage() {
  const { phone } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const s = useSessaoLocal();
  const { data: painel, error, mutate } = useApi<Painel>(phone ? `treino:painel:${phone}` : null, () => api.saude.treino.painel(), { shouldRetryOnError: false });

  const [descanso, setDescanso] = useState<{ fim: number; total: number } | null>(null);
  // Treino livre novo já abre a lista de exercícios.
  const [seletor, setSeletor] = useState(() => {
    if (params.get('livre') !== '1') return false;
    const l = sessaoLocal.ler();
    return !(l && l.ficha_id === null && l.exercicios.length > 0);
  });
  const [terminando, setTerminando] = useState(false);
  const [intensidade, setIntensidade] = useState<number | null>(null);
  const [obs, setObs] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [resumo, setResumo] = useState<{ nome: string; cor: string; r: ResumoSessaoTreino } | null>(null);
  const iniciou = useRef(false);
  const agora = useAgora(1000);
  useTelaAcesa(!!s && !resumo);
  // Sem o "+" de lançamento flutuando por cima do descanso (mesmo padrão do Consultor).
  useEffect(() => {
    document.body.dataset.rodapeAberto = '1';
    return () => { delete document.body.dataset.rodapeAberto; };
  }, []);

  // Abre a sessão: retoma a do aparelho ou monta uma nova a partir da ficha.
  useEffect(() => {
    if (iniciou.current || resumo) return;
    const fichaId = params.get('ficha');
    const livre = params.get('livre') === '1';
    const local = sessaoLocal.ler();
    if (!fichaId && !livre) {
      iniciou.current = true;
      if (!local) router.replace('/grow/treinos');
      return;
    }
    const mesma = local && (livre ? local.ficha_id === null : local.ficha_id === fichaId);
    if (mesma) { iniciou.current = true; router.replace('/grow/treinos/sessao'); return; }
    if (!painel) return;
    iniciou.current = true;
    const ficha = fichaId ? painel.fichas.find((f) => f.id === fichaId) ?? null : null;
    if (fichaId && !ficha) { router.replace('/grow/treinos'); return; }
    sessaoLocal.gravar(sessaoDaFicha(ficha, painel.ultimas, new Date().toISOString()));
    router.replace('/grow/treinos/sessao');
  }, [params, painel, router, resumo]);

  const mudar = useCallback((fn: (x: SessaoViva) => SessaoViva) => {
    const atual = sessaoLocal.ler();
    if (atual) sessaoLocal.gravar(fn(atual));
  }, []);
  const mudarEx = (i: number, fn: (e: ExercicioVivo) => ExercicioVivo) =>
    mudar((x) => ({ ...x, exercicios: x.exercicios.map((e, j) => (j === i ? fn(e) : e)) }));

  function marcar(i: number, k: number) {
    const e = s?.exercicios[i];
    if (!e) return;
    const vaiMarcar = !e.series[k].feita;
    mudarEx(i, (ex) => ({ ...ex, series: ex.series.map((x, j) => (j === k ? { ...x, feita: vaiMarcar, reps: x.reps || String(ex.alvo.split('×')[1]?.trim().split('-')[0] || '') } : x)) }));
    if (vaiMarcar) {
      try { navigator.vibrate?.(30); } catch { /* nada */ }
      const ultimaDoTreino = s!.exercicios.every((ex, a) => ex.series.every((x, b) => x.feita || (a === i && b === k)));
      if (e.descanso_s > 0 && !ultimaDoTreino) setDescanso({ fim: daquiA(e.descanso_s), total: e.descanso_s });
      else setDescanso(null);
    }
  }

  function maisSerie(i: number) {
    mudarEx(i, (e) => {
      const ult = e.series[e.series.length - 1];
      return { ...e, series: [...e.series, { n: e.series.length + 1, carga: ult?.carga ?? '', reps: ult?.reps ?? '', feita: false, antes: null }] };
    });
  }
  const menosSerie = (i: number) => mudarEx(i, (e) => ({ ...e, series: e.series.slice(0, -1) }));
  function tirar(i: number) {
    const e = s?.exercicios[i];
    if (e && e.series.some((x) => x.feita) && !confirm(`Tirar ${e.nome}? As séries feitas dele não serão salvas.`)) return;
    mudar((x) => ({ ...x, exercicios: x.exercicios.filter((_, j) => j !== i) }));
  }
  function adicionar(lista: Escolhido[]) {
    mudar((x) => ({
      ...x,
      exercicios: [...x.exercicios, ...lista.map((e) => exercicioVivo(
        { exercicio_ref: e.ref, exercicio_nome: e.nome, musculo: e.musculo, series: e.musculo === 'cardio' ? 1 : 3, reps: e.musculo === 'cardio' ? '20' : '10', descanso_s: e.semCarga ? 60 : 90 },
        painel?.ultimas[e.ref],
      ))],
    }));
    setSeletor(false);
  }
  function descartar() {
    if (!confirm('Descartar este treino? Nada dele será salvo.')) return;
    sessaoLocal.apagar();
    router.replace('/grow/treinos');
  }

  async function salvar() {
    if (!s) return;
    setSalvando(true); setErro('');
    try {
      const r = await api.saude.treino.salvarSessao({
        ficha_id: s.ficha_id, nome: s.nome, iniciado_em: s.iniciado_em, finalizado_em: new Date().toISOString(),
        series: seriesParaSalvar(s), intensidade, observacao: obs.trim() || null,
      });
      setResumo({ nome: s.nome, cor: s.cor, r: r.resumo });
      setTerminando(false); setDescanso(null);
      sessaoLocal.apagar();
      mutate();
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para salvar. Seu treino continua guardado neste aparelho; tente de novo.');
    } finally { setSalvando(false); }
  }

  if (resumo) return <Resumo {...resumo} />;

  if (!s) {
    const falta = (error as { body?: { codigo?: string } } | undefined)?.body?.codigo === 'migration_254';
    return (
      <div className="max-w-7xl mx-auto py-16 text-center text-sm text-muted-foreground">
        {falta ? 'A aba Treinos está sendo preparada. Volte em alguns minutos.' : error ? 'Não consegui abrir o treino agora.' : <Loader2 size={20} className="mx-auto animate-spin" aria-label="Abrindo o treino" />}
      </div>
    );
  }

  const prog = progressoSessao(s);
  const decorrido = Math.max(0, (agora - Date.parse(s.iniciado_em)) / 1000);
  const paraSalvar = seriesParaSalvar(s);

  return (
    <div className="max-w-7xl mx-auto pb-40 -mt-2">
      {/* Barra do treino */}
      <div className="sticky top-0 z-30 -mx-4 sm:mx-0 px-4 sm:px-0 pb-3 backdrop-blur-xl" style={{ background: 'hsl(var(--bg) / 0.88)', paddingTop: 'calc(var(--sora-topo-safe) + 0.5rem)' }}>
        <div className="flex items-center gap-2 pr-14 md:pr-0">
          <Link href="/grow/treinos" aria-label="Voltar para Treinos (o treino continua)" className="grid h-11 w-11 -ml-2 flex-shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground">
            <ChevronLeft size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground truncate">
              <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: s.cor }} aria-hidden />{s.nome}
            </p>
            <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums leading-tight" role="timer" aria-label="Tempo de treino">{fmtCronometro(decorrido)}</p>
          </div>
          <div className="text-right mr-1 hidden min-[430px]:block">
            <p className="text-sm font-bold tabular-nums text-foreground">{prog.feitas}/{prog.total}</p>
            <p className="text-[11px] text-muted-foreground tabular-nums">{fmtVolume(prog.volume)}</p>
          </div>
          <button type="button" onClick={() => { setErro(''); setTerminando(true); }}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white transition hover:brightness-110 active:scale-[0.97]" style={{ background: COR, minHeight: 44 }}>
            <Flag size={14} aria-hidden /> Terminar
          </button>
        </div>
        <div className="mt-2.5 h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={prog.total} aria-valuenow={prog.feitas} aria-label="Séries feitas">
          <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${prog.pct * 100}%`, background: `linear-gradient(90deg, ${COR}, ${COR_VIVA})` }} />
        </div>
      </div>

      <div className="mt-2 grid gap-3 lg:grid-cols-2 items-start">
        {s.exercicios.length === 0 && (
          <div className="lg:col-span-2 rounded-2xl border-2 border-dashed border-border p-8 text-center">
            <p className="text-sm font-semibold text-foreground">Treino livre</p>
            <p className="text-sm text-muted-foreground mt-1">Adicione os exercícios conforme for fazendo.</p>
          </div>
        )}
        {s.exercicios.map((e, i) => (
          <CartaoExercicio key={`${e.ref}-${i}`} e={e} i={i}
            onSerie={(k, p) => mudarEx(i, (ex) => ({ ...ex, series: ex.series.map((x, j) => (j === k ? { ...x, ...p } : x)) }))}
            onMarcar={(k) => marcar(i, k)} onMaisSerie={() => maisSerie(i)} onMenosSerie={() => menosSerie(i)} onTirar={() => tirar(i)} />
        ))}

        <button type="button" onClick={() => setSeletor(true)}
          className="lg:col-span-2 w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border text-sm font-bold text-foreground hover:border-primary/50 hover:bg-primary/5" style={{ minHeight: 56 }}>
          <Plus size={17} aria-hidden /> Adicionar exercício
        </button>
        <button type="button" onClick={descartar}
          className="lg:col-span-2 w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10" style={{ minHeight: 44 }}>
          <Trash2 size={14} aria-hidden /> Descartar treino
        </button>
      </div>

      {descanso && (
        <Descanso fim={descanso.fim} total={descanso.total} onFechar={() => setDescanso(null)}
          onMudar={(d) => setDescanso((x) => (x ? { fim: Math.max(Date.now(), x.fim + d * 1000), total: Math.max(15, x.total + d) } : x))} />
      )}
      {seletor && painel && (
        <SeletorExercicio proprios={painel.exercicios} onClose={() => setSeletor(false)} onEscolher={adicionar} onProprioCriado={() => mutate()} />
      )}
      {terminando && (
        <Folha titulo="Terminar treino" subtitulo={`${fmtCronometro(decorrido)} · ${paraSalvar.length} ${paraSalvar.length === 1 ? 'série feita' : 'séries feitas'}`}
          onClose={() => setTerminando(false)} ocupado={salvando}
          rodape={
            <div className="space-y-2">
              {erro && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{erro}</p>}
              {paraSalvar.length === 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setTerminando(false)} className="rounded-xl border border-border text-sm font-semibold text-foreground" style={{ minHeight: 48 }}>Voltar ao treino</button>
                  <button type="button" onClick={descartar} className="rounded-xl bg-red-600 text-white text-sm font-bold" style={{ minHeight: 48 }}>Descartar</button>
                </div>
              ) : (
                <BotaoPrincipal className="w-full" onClick={salvar} disabled={salvando}>
                  {salvando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Salvar treino
                </BotaoPrincipal>
              )}
            </div>
          }>
          <div className="p-5 space-y-5">
            {paraSalvar.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma série foi marcada como feita. Marque com ✓ as séries que você fez, ou descarte o treino.</p>
            ) : (
              <>
                {prog.feitas < prog.total && (
                  <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
                    {prog.total - prog.feitas} {prog.total - prog.feitas === 1 ? 'série ficou' : 'séries ficaram'} sem marcar e não {prog.total - prog.feitas === 1 ? 'entra' : 'entram'} no histórico.
                  </p>
                )}
                <fieldset>
                  <legend className="text-sm font-bold text-foreground mb-2">Como foi?</legend>
                  <div className="grid grid-cols-5 gap-1.5">
                    {INTENSIDADES.map((nome, k) => {
                      const on = intensidade === k + 1;
                      return (
                        <button key={nome} type="button" onClick={() => setIntensidade(on ? null : k + 1)} aria-pressed={on}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1 text-[11px] font-semibold transition ${on ? 'text-white border-transparent' : 'text-muted-foreground border-border hover:text-foreground'}`}
                          style={{ minHeight: 58, background: on ? COR : 'transparent' }}>
                          <span className="flex items-end gap-0.5 h-4" aria-hidden>
                            {[0, 1, 2, 3, 4].map((b) => (
                              <span key={b} className="w-1 rounded-sm" style={{ height: `${(b + 1) * 3}px`, background: b <= k ? 'currentColor' : 'color-mix(in srgb, currentColor 25%, transparent)' }} />
                            ))}
                          </span>
                          {nome}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <div>
                  <label htmlFor="obs-treino" className="text-sm font-bold text-foreground mb-2 block">Anotação <span className="font-normal text-muted-foreground">(opcional)</span></label>
                  <textarea id="obs-treino" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} rows={2}
                    placeholder="Ex.: ombro incomodou no desenvolvimento" className={`${campo} py-2.5 text-base sm:text-sm resize-none`} />
                </div>
              </>
            )}
          </div>
        </Folha>
      )}
    </div>
  );
}
