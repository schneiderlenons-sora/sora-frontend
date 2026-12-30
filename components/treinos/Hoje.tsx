'use client';

// Aba "Hoje": o treino do dia em destaque, a semana e o ritmo.
import { useMemo } from 'react';
import { Play, Check, Moon, LayoutTemplate, PenLine, Flame, CalendarCheck, Clock, Zap, Activity } from 'lucide-react';
import { nomeMusculo, corMusculo } from '@/lib/treinos/exercicios';
import {
  treinoDeHoje, semanaAtual, semanasSeguidas, minutosEstimados, musculosDaFicha, fmtMin, DIAS_CURTOS, diaSemana,
  type Ficha, type Sessao,
} from '@/lib/treinos/regras';
import { Bloco, COR, COR_VIVA } from './ui';

const nomeDoDia = (iso: string, hoje: string) => {
  const dif = Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(hoje + 'T12:00:00Z')) / 86400000);
  if (dif === 1) return 'amanhã';
  return ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][diaSemana(iso)];
};

function ResumoFicha({ f }: { f: Ficha }) {
  const musc = musculosDaFicha(f).slice(0, 4);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
      <span className="tabular-nums">{f.itens.length} {f.itens.length === 1 ? 'exercício' : 'exercícios'}</span>
      <span className="inline-flex items-center gap-1 tabular-nums"><Clock size={12} aria-hidden />~{fmtMin(minutosEstimados(f))}</span>
      <span className="flex flex-wrap gap-1">
        {musc.map((m) => (
          <span key={m} className="inline-flex items-center gap-1 rounded-full bg-muted/70 px-2 py-0.5 text-[11px] font-medium text-foreground/80">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: corMusculo(m) }} aria-hidden />{nomeMusculo(m)}
          </span>
        ))}
      </span>
    </div>
  );
}

export default function Hoje({ fichas, sessoes, hoje, onComecar, onModelos, onNovaFicha, onOutraAtividade, onVerFichas }: {
  fichas: Ficha[];
  sessoes: Sessao[];
  hoje: string;
  onComecar: (fichaId: string | null) => void;
  onModelos: () => void;
  onNovaFicha: () => void;
  onOutraAtividade: () => void;
  onVerFichas: () => void;
}) {
  const h = useMemo(() => treinoDeHoje(fichas, sessoes, hoje), [fichas, sessoes, hoje]);
  const semana = useMemo(() => semanaAtual(fichas, sessoes, hoje), [fichas, sessoes, hoje]);
  const seguidas = useMemo(() => semanasSeguidas(sessoes, hoje), [sessoes, hoje]);
  const daSemana = sessoes.filter((s) => s.data >= semana[0].iso && s.data <= semana[6].iso);
  const minSemana = daSemana.reduce((a, s) => a + (s.duracao_min || 0), 0);
  const metaSemana = new Set(fichas.flatMap((f) => f.dias)).size;
  // A sessão de HOJE desta ficha (não a primeira do dia: pode ter sido outra ficha).
  const sessaoHoje = h.sugerida ? sessoes.find((s) => s.data === hoje && s.ficha_id === h.sugerida!.id) : undefined;
  const sugeridaFeita = !!sessaoHoje;

  // ── Sem ficha nenhuma: as duas portas de entrada.
  if (h.motivo === 'vazio') {
    return (
      <div className="space-y-4">
        <Bloco className="relative overflow-hidden p-6 sm:p-8">
          <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full blur-3xl opacity-25 pointer-events-none" style={{ background: COR_VIVA }} aria-hidden />
          <h2 className="relative text-xl sm:text-2xl font-bold tracking-tight text-foreground">Monte seu primeiro treino</h2>
          <p className="relative text-sm text-muted-foreground mt-1.5 max-w-lg leading-relaxed">
            A ficha guarda os exercícios, as séries e a carga. No treino, a Sora cronometra, conta o descanso e lembra o peso da última vez.
          </p>
          <div className="relative mt-6 grid sm:grid-cols-2 gap-3">
            <button type="button" onClick={onModelos}
              className="group text-left rounded-2xl p-4 text-white transition active:scale-[0.99] hover:brightness-110 shadow-lg shadow-orange-700/20" style={{ background: COR }}>
              <LayoutTemplate size={20} aria-hidden />
              <span className="block mt-3 text-base font-bold">Usar um modelo pronto</span>
              <span className="block text-sm text-white/85 mt-0.5">ABC, superior e inferior, corpo inteiro ou em casa. Dá pra ajustar depois.</span>
            </button>
            <button type="button" onClick={onNovaFicha}
              className="text-left rounded-2xl p-4 border border-border bg-background/60 transition hover:border-orange-500/50 active:scale-[0.99]">
              <PenLine size={20} className="text-foreground" aria-hidden />
              <span className="block mt-3 text-base font-bold text-foreground">Montar do zero</span>
              <span className="block text-sm text-muted-foreground mt-0.5">Escolha os exercícios entre mais de 100, ou crie os seus.</span>
            </button>
          </div>
        </Bloco>
        <button type="button" onClick={onOutraAtividade}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40" style={{ minHeight: 44 }}>
          <Activity size={15} aria-hidden /> Só registrar uma corrida, aula ou esporte
        </button>
      </div>
    );
  }

  const f = h.sugerida;

  return (
    <div className="space-y-4">
      {/* ── O treino de hoje ── */}
      {f ? (
        <Bloco className="relative overflow-hidden">
          <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: f.cor }} aria-hidden />
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full blur-3xl opacity-20 pointer-events-none" style={{ background: f.cor }} aria-hidden />
          <div className="relative p-5 sm:p-6 pl-6 sm:pl-7">
            <p className="text-xs font-semibold text-muted-foreground">
              {sugeridaFeita ? 'Feito hoje' : h.motivo === 'agenda' ? 'Treino de hoje' : 'Próximo da sequência'}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-tight">{f.nome}</h2>
            <div className="mt-3"><ResumoFicha f={f} /></div>

            {sugeridaFeita && sessaoHoje ? (
              <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-3 rounded-xl bg-emerald-500/10 px-3.5 py-2.5 text-sm">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-white"><Check size={15} strokeWidth={3} aria-hidden /></span>
                  <span className="font-semibold text-foreground">
                    Treino concluído{sessaoHoje.duracao_min ? ` em ${fmtMin(sessaoHoje.duracao_min)}` : ''}
                  </span>
                </div>
                <button type="button" onClick={() => onComecar(f.id)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted/50" style={{ minHeight: 44 }}>
                  Treinar de novo
                </button>
              </div>
            ) : (
              <>
                {f.itens.length > 0 && (
                  <ol className="mt-4 space-y-1.5 text-sm">
                    {f.itens.slice(0, 4).map((it, i) => (
                      <li key={i} className="flex items-baseline gap-2.5">
                        <span className="w-4 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                        <span className="text-foreground truncate">{it.exercicio_nome}</span>
                        <span className="ml-auto flex-shrink-0 text-xs tabular-nums text-muted-foreground">{it.series} × {it.reps}</span>
                      </li>
                    ))}
                    {f.itens.length > 4 && <li className="pl-6 text-xs text-muted-foreground">e mais {f.itens.length - 4}</li>}
                  </ol>
                )}
                <button type="button" onClick={() => onComecar(f.id)}
                  className="mt-5 w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl px-8 text-base font-bold text-white shadow-xl shadow-orange-700/25 transition hover:brightness-110 active:scale-[0.98]"
                  style={{ background: COR, minHeight: 56 }}>
                  <Play size={18} fill="currentColor" aria-hidden /> Começar treino
                </button>
              </>
            )}
            {h.agenda.length > 1 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Também marcado pra hoje: {h.agenda.filter((x) => x.id !== f.id).map((x) => x.nome).join(', ')}.{' '}
                <button type="button" onClick={onVerFichas} className="font-semibold underline underline-offset-2 hover:text-foreground">Ver fichas</button>
              </p>
            )}
          </div>
        </Bloco>
      ) : (
        <Bloco className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"><Moon size={22} aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">{h.feitoHoje ? 'Você já treinou hoje' : 'Dia de descanso'}</p>
              <h2 className="mt-0.5 text-xl font-bold tracking-tight text-foreground">
                {h.feitoHoje ? 'Bom trabalho. Descanse bem.' : 'Músculo cresce no descanso.'}
              </h2>
              {h.proxima && (
                <p className="mt-1 text-sm text-muted-foreground">
                  Próximo: <span className="font-semibold text-foreground">{h.proxima.ficha.nome}</span>, {nomeDoDia(h.proxima.data, hoje)}.
                </p>
              )}
            </div>
          </div>
          <div className="mt-5 flex flex-col sm:flex-row gap-2">
            {h.proxima && (
              <button type="button" onClick={() => onComecar(h.proxima!.ficha.id)}
                className="inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition hover:brightness-110 active:scale-[0.98]" style={{ background: COR, minHeight: 48 }}>
                <Play size={15} fill="currentColor" aria-hidden /> Adiantar {h.proxima.ficha.nome}
              </button>
            )}
            <button type="button" onClick={onVerFichas}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted/50" style={{ minHeight: 48 }}>
              Escolher outra ficha
            </button>
          </div>
        </Bloco>
      )}

      {/* ── A semana ── */}
      <Bloco className="p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-3 mb-3">
          <h3 className="text-sm font-bold text-foreground">Esta semana</h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {daSemana.length}{metaSemana ? ` de ${metaSemana}` : ''} {daSemana.length === 1 && !metaSemana ? 'treino' : 'treinos'}
            {minSemana > 0 && ` · ${fmtMin(minSemana)}`}
          </p>
        </div>
        <ol className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {semana.map((d) => {
            const plan = d.planejadas[0];
            const feito = d.feito > 0;
            const perdeu = !feito && d.passado && d.planejadas.length > 0;
            return (
              <li key={d.iso} aria-label={`${DIAS_CURTOS[diaSemana(d.iso)]} ${d.iso.slice(8)}: ${feito ? 'treinou' : plan ? `planejado ${plan.nome}` : 'livre'}`}
                className={`flex flex-col items-center gap-1.5 rounded-xl py-2.5 ${d.ehHoje ? 'bg-orange-500/10 ring-1 ring-orange-500/40' : ''}`}>
                <span className={`text-[11px] font-bold ${d.ehHoje ? 'text-orange-700 dark:text-orange-400' : 'text-muted-foreground'}`}>{d.letra}</span>
                <span className={`grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-full text-sm font-bold tabular-nums transition ${
                  feito ? 'text-white' : perdeu ? 'text-muted-foreground/60 border border-dashed border-border' : 'text-foreground'}`}
                  style={{
                    background: feito ? (plan?.cor || COR_VIVA) : 'transparent',
                    boxShadow: !feito && plan && !perdeu ? `inset 0 0 0 2px ${plan.cor}` : undefined,
                  }}>
                  {feito ? <Check size={16} strokeWidth={3} aria-hidden /> : d.iso.slice(8).replace(/^0/, '')}
                </span>
                <span className="h-3 text-[9px] font-semibold text-muted-foreground truncate max-w-full px-0.5">
                  {plan ? plan.nome.replace(/^treino\s+/i, '').slice(0, 6) : ''}
                </span>
              </li>
            );
          })}
        </ol>
      </Bloco>

      {/* ── Ritmo ── */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {[
          { icone: Flame, v: String(seguidas), r: seguidas === 1 ? 'semana seguida' : 'semanas seguidas', cor: '#ea580c' },
          { icone: CalendarCheck, v: String(sessoes.filter((s) => s.data.slice(0, 7) === hoje.slice(0, 7)).length), r: 'treinos no mês', cor: '#0891b2' },
          { icone: Zap, v: String(sessoes.reduce((a, s) => a + (s.recordes || 0), 0)), r: 'recordes batidos', cor: '#ca8a04' },
        ].map(({ icone: I, v, r, cor }) => (
          <Bloco key={r} className="p-3.5 sm:p-4">
            <I size={16} style={{ color: cor }} aria-hidden />
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums leading-none">{v}</p>
            <p className="mt-1 text-[11px] leading-tight text-muted-foreground">{r}</p>
          </Bloco>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <button type="button" onClick={() => onComecar(null)}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted/40" style={{ minHeight: 48 }}>
          <PenLine size={15} aria-hidden /> Treino livre, sem ficha
        </button>
        <button type="button" onClick={onOutraAtividade}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted/40" style={{ minHeight: 48 }}>
          <Activity size={15} aria-hidden /> Corrida, aula ou esporte
        </button>
      </div>
    </div>
  );
}
