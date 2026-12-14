'use client';
import SectionSkeleton from '@/components/ui/SectionSkeleton';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { useConteudoCurso } from '@/lib/useConteudoCurso';
import { contar, fmtMin as duracao, resumir, ultimosDias } from '@/lib/conteudo-curso';
import { Barra } from '@/components/estudos/ConteudoCurso';
import EstudosNav from '../EstudosNav';
import ModalCurso from '@/components/estudos/ModalCurso';
import ModalDisciplina from '@/components/estudos/ModalDisciplina';
import ModalSessao from '@/components/estudos/ModalSessao';
import ModalProva from '@/components/estudos/ModalProva';
import {
  Trophy, Sparkles, Plus, Flame, Clock, Calendar, Target,
  Pencil, ChevronRight, FileText, BookOpen, Play, TrendingUp, ListChecks,
} from 'lucide-react';
import dynamic from 'next/dynamic';

// ⚠️ Skeletons com a MESMA ALTURA dos gráficos (h-48 e h-32).
const GraficoEstudoConcurso = dynamic(() => import('./GraficoEstudoConcurso'), {
  ssr: false,
  loading: () => <div className="h-48 rounded-xl bg-muted/30 animate-pulse" />,
});
const GraficoSimulados = dynamic(() => import('./GraficoSimulados'), {
  ssr: false,
  loading: () => <div className="h-32 rounded-xl bg-muted/30 animate-pulse" />,
});

const BRAND = 'hsl(var(--primary))';
const COR_CONCURSO = '#f59e0b';

const fmtData = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
const fmtDataLonga = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
const fmtMin = (min: number) => {
  if (!min) return '0min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? m + 'min' : ''}` : `${m}min`;
};

function diasAte(iso: string) {
  const d = new Date(iso + 'T12:00:00');
  const hoje = new Date(); hoje.setHours(12,0,0,0);
  return Math.round((d.getTime() - hoje.getTime()) / 86400000);
}

export default function ConcursosPage() {
  const { phone } = useAuth();
  const router = useRouter();
  const hoje = useHoje();
  const [concursoSel, setConcursoSel] = useState<string | null>(null);
  const [modalCurso, setModalCurso]   = useState(false);
  const [edCurso, setEdCurso]         = useState<any | null>(null);
  const [modalDisc, setModalDisc]     = useState(false);
  const [modalSessao, setModalSessao] = useState(false);
  const [modalProva, setModalProva]   = useState(false);
  const [periodo, setPeriodo]         = useState<7 | 30 | 90>(30);

  // Dados via SWR — revisita instantânea (cache em memória).
  const { data: cData, mutate: mC } = useApi(phone ? `conc:cursos:${phone}` : null,  () => api.estudos.cursos.listar(phone, { tipo: 'concurso' }));
  const { data: dData, mutate: mD } = useApi(phone ? `conc:disc:${phone}` : null,    () => api.estudos.disciplinas.listar(phone));
  const { data: sData, mutate: mS } = useApi(phone ? `conc:sessoes:${phone}` : null, () => api.estudos.sessoes.listar(phone, { dias: 365 }));
  const { data: pData, mutate: mP } = useApi(phone ? `conc:provas:${phone}` : null,  () => api.estudos.provas.listar(phone));

  const concursos: any[]   = (cData as any) ?? [];
  const disciplinas: any[] = (dData as any) ?? [];
  const sessoes: any[]     = (sData as any) ?? [];
  const provas: any[]      = (pData as any) ?? [];
  const loading = cData === undefined;
  // Tópicos de cada disciplina do concurso aberto (migration 230).
  const loja = useConteudoCurso(concursoSel, { portao: false });
  const { recarregar: mT } = loja;
  const carregar = useCallback(() => Promise.all([mC(), mD(), mS(), mP(), mT()]), [mC, mD, mS, mP, mT]);
  const topicos = loja.dados?.liberado ? loja.dados.aulas : [];
  const edital = resumir(topicos);

  // Seleciona o concurso ativo por padrão quando os dados chegam.
  useEffect(() => {
    if (!concursoSel && concursos.length > 0) {
      const ativo = concursos.find((x: any) => x.status === 'ativo');
      if (ativo) setConcursoSel(ativo.id);
    }
  }, [cData, concursoSel]); // eslint-disable-line react-hooks/exhaustive-deps

  const concurso = useMemo(() => concursos.find(c => c.id === concursoSel), [concursos, concursoSel]);

  // Sessões filtradas pelo concurso selecionado (ou por disciplinas vinculadas)
  const sessoesConcurso = useMemo(() => {
    if (!concursoSel) return sessoes;
    const discIds = new Set(disciplinas.filter(d => d.curso_id === concursoSel).map(d => d.id));
    return sessoes.filter(s => s.curso_id === concursoSel || (s.disciplina_id && discIds.has(s.disciplina_id)));
  }, [sessoes, concursoSel, disciplinas]);

  // Streak (dias consecutivos com qualquer sessão)
  const streak = useMemo(() => {
    const datas = new Set(sessoesConcurso.map(s => s.data));
    let s = 0;
    for (const iso of ultimosDias(hoje, 365).reverse()) {
      if (datas.has(iso)) s++;
      else if (iso === hoje) continue;
      else break;
    }
    return s;
  }, [sessoesConcurso, hoje]);

  // Total acumulado
  const totalMin = useMemo(() => sessoesConcurso.reduce((s, x) => s + (x.duracao_min || 0), 0), [sessoesConcurso]);
  const sessoesTotal = sessoesConcurso.length;
  const dispDist = useMemo(() => {
    const set = new Set(sessoesConcurso.filter(s => s.disciplina_id).map(s => s.disciplina_id));
    return set.size;
  }, [sessoesConcurso]);

  // Heatmap 365 dias
  const heatmap365 = useMemo(() => {
    const map: Record<string, number> = {};
    sessoesConcurso.forEach(s => { map[s.data] = (map[s.data] || 0) + (s.duracao_min || 0); });
    return ultimosDias(hoje, 365).map(iso => ({ data: iso, min: map[iso] || 0 }));
  }, [sessoesConcurso, hoje]);

  // Gráfico de período (7/30/90)
  const grafico = useMemo(() => {
    const arr: { dia: string; min: number }[] = [];
    for (const iso of ultimosDias(hoje, periodo)) {
      const total = sessoesConcurso.filter(s => s.data === iso).reduce((s, x) => s + (x.duracao_min || 0), 0);
      arr.push({
        dia: periodo === 7
          ? new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
          : fmtData(iso),
        min: total,
      });
    }
    return arr;
  }, [sessoesConcurso, periodo, hoje]);

  // Disciplinas do concurso com horas
  const disciplinasDoConcurso = useMemo(() => {
    if (!concursoSel) return disciplinas;
    return disciplinas.filter(d => d.curso_id === concursoSel);
  }, [disciplinas, concursoSel]);

  const horasPorDisc = useMemo(() => {
    const m: Record<string, number> = {};
    sessoesConcurso.forEach(s => {
      if (s.disciplina_id) m[s.disciplina_id] = (m[s.disciplina_id] || 0) + (s.duracao_min || 0);
    });
    return m;
  }, [sessoesConcurso]);

  // Simulados realizados (provas com tipo='simulado' e realizada=true)
  const simulados = useMemo(() => {
    return provas
      .filter(p => p.tipo === 'simulado' && p.realizada && p.nota_obtida != null)
      .filter(p => !concursoSel || p.curso_id === concursoSel)
      .sort((a, b) => a.data.localeCompare(b.data));
  }, [provas, concursoSel]);

  const simuladosGrafico = useMemo(() => {
    return simulados.map(s => ({
      dia: fmtData(s.data),
      nota: parseFloat(s.nota_obtida),
      max: parseFloat(s.nota_maxima) || 10,
    }));
  }, [simulados]);

  if (loading) {
    return (
      <SectionSkeleton />
    );
  }

  const diasRestantes = concurso?.data_fim ? diasAte(concurso.data_fim) : null;
  const corContagem = diasRestantes != null && diasRestantes <= 30 ? '#ef4444' : diasRestantes != null && diasRestantes <= 90 ? '#f59e0b' : COR_CONCURSO;

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-5">

      {/* HERO */}
      <div className="relative overflow-hidden rounded-3xl border border-border/40 backdrop-blur-xl p-6 sm:p-8 animate-fade-in"
           style={{ background: 'linear-gradient(135deg, hsl(var(--bg-card) / 0.7) 0%, hsl(var(--bg-subtle) / 0.5) 100%)' }}>
        <div className="absolute inset-0 pointer-events-none"
             style={{ background: `radial-gradient(ellipse at top right, ${COR_CONCURSO}24 0%, transparent 55%)` }} />
        <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full mb-3" style={{ background: `${COR_CONCURSO}1A` }}>
              <Sparkles size={11} style={{ color: COR_CONCURSO }} />
              <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: COR_CONCURSO }}>Concursos</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-none">
              {concurso ? concurso.nome : 'Concursos'}
            </h1>
            {concurso ? (
              <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1.5">
                {diasRestantes != null && diasRestantes >= 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Faltam</p>
                    <p className="text-3xl font-bold tabular tracking-tight" style={{ color: corContagem }}>
                      {diasRestantes} <span className="text-sm font-medium text-muted-foreground">dia{diasRestantes === 1 ? '' : 's'}</span>
                    </p>
                  </div>
                )}
                {concurso.data_fim && <p className="text-[11px] text-muted-foreground">Prova em <strong className="text-foreground">{fmtDataLonga(concurso.data_fim)}</strong></p>}
                {concurso.instituicao && <p className="text-[11px] text-muted-foreground">Banca: <strong className="text-foreground">{concurso.instituicao}</strong></p>}
                {concurso.instrutor && <p className="text-[11px] text-muted-foreground">Cargo: <strong className="text-foreground">{concurso.instrutor}</strong></p>}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm mt-2 max-w-md leading-relaxed">
                Cadastre o concurso que você vai prestar, vincule disciplinas e construa o streak.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {concurso && (
              <button onClick={() => { setEdCurso(concurso); setModalCurso(true); }}
                      aria-label="Editar concurso" className="inline-flex items-center gap-2 px-3 py-2.5 rounded-2xl text-sm font-bold border border-border/60 bg-card/60 backdrop-blur-xl hover:border-primary/40">
                <Pencil size={13} />
              </button>
            )}
            <button onClick={() => { setEdCurso(null); setModalCurso(true); }}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-bold border border-border/60 bg-card/60 backdrop-blur-xl hover:border-primary/40 dark:hover:border-primary transition-all">
              <Plus size={14} /> Concurso
            </button>
            <button onClick={() => setModalSessao(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-primary hover:opacity-90 text-white text-sm font-bold shadow-lg shadow-primary/30">
              <Play size={14} fill="currentColor" /> Estudar
            </button>
          </div>
        </div>
      </div>

      <EstudosNav />

      {/* Tabs de concursos (se mais de 1) */}
      {concursos.length > 1 && (
        <div className="flex flex-wrap gap-2 animate-fade-in" style={{ animationDelay: '60ms' }}>
          {concursos.map(c => (
            <button key={c.id} onClick={() => setConcursoSel(c.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                concursoSel === c.id ? 'text-white shadow-sm' : 'bg-muted/50 text-muted-foreground hover:bg-muted'
              }`}
              style={concursoSel === c.id ? { background: c.cor || COR_CONCURSO } : {}}>
              {c.icone || '🏆'} {c.nome}
            </button>
          ))}
        </div>
      )}

      {concursos.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-amber-300 dark:border-amber-800 p-10 sm:p-12 bg-amber-50/30 dark:bg-amber-950/10 animate-fade-in text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 bg-amber-100 dark:bg-amber-900/40">
            <Trophy size={28} className="text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-base font-bold text-foreground">Nenhum concurso cadastrado</p>
          <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto leading-relaxed">
            Cadastre o concurso (BB, INSS, OAB, ENEM...) com banca, cargo e data da prova. A Sora calcula a contagem regressiva e mostra a evolução do seu estudo.
          </p>
          <button onClick={() => { setEdCurso(null); setModalCurso(true); }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 mt-5 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90">
            <Plus size={13} /> Primeiro concurso
          </button>
        </div>
      ) : (
        <>
          {/* STATS */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-in" style={{ animationDelay: '120ms' }}>
            <StatBig icon={Flame}      label="Streak"          value={streak}        unit={streak === 1 ? 'dia' : 'dias'} cor={streak >= 7 ? '#f97316' : COR_CONCURSO} destaque={streak >= 7} />
            <StatBig icon={Clock}      label="Horas totais"     value={Math.floor(totalMin / 60)} unit="h" cor={BRAND} />
            <StatBig icon={BookOpen}   label="Sessões"          value={sessoesTotal}  cor="#06b6d4" />
            <StatBig icon={Target}     label="Disciplinas"      value={dispDist}      cor="#ec4899" />
          </div>

          {/* HEATMAP 365 dias */}
          <div className="rounded-3xl border border-border/40 backdrop-blur-xl p-5 sm:p-6 animate-fade-in"
               style={{ background: 'hsl(var(--bg-card) / 0.5)', animationDelay: '180ms' }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">365 dias de estudo</p>
                <p className="text-base font-bold text-foreground">Sua jornada completa</p>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span>menos</span>
                <div className="flex items-center gap-0.5">
                  {[0, 1, 2, 3, 4].map(n => (
                    <div key={n} className="w-3 h-3 rounded-sm" style={{ background: n === 0 ? 'hsl(var(--muted))' : `rgba(245, 158, 11, ${0.2 + n * 0.2})` }} />
                  ))}
                </div>
                <span>mais</span>
              </div>
            </div>
            <div className="overflow-x-auto pb-2">
              <div className="flex flex-wrap gap-1" style={{ minWidth: 700 }}>
                {heatmap365.map(({ data: d, min }) => {
                  let nivel = 0;
                  if (min > 0 && min < 30) nivel = 1;
                  else if (min < 60) nivel = 2;
                  else if (min < 120) nivel = 3;
                  else if (min >= 120) nivel = 4;
                  const bg = nivel === 0 ? 'hsl(var(--muted))' : `rgba(245, 158, 11, ${0.2 + nivel * 0.2})`;
                  return (
                    <div key={d} title={`${fmtData(d)} · ${fmtMin(min)}`}
                         className="w-3 h-3 rounded-sm transition-transform hover:scale-150 hover:ring-1 hover:ring-amber-500"
                         style={{ background: bg }} />
                  );
                })}
              </div>
            </div>
          </div>

          {/* GRÁFICO DE TEMPO */}
          <div className="rounded-3xl border border-border/40 backdrop-blur-xl p-5 sm:p-6 animate-fade-in"
               style={{ background: 'hsl(var(--bg-card) / 0.5)', animationDelay: '240ms' }}>
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Tempo de estudo</p>
                <p className="text-base font-bold text-foreground">Últimos {periodo} dias</p>
              </div>
              <div className="inline-flex items-center gap-1 bg-muted/40 rounded-xl p-1">
                {[7, 30, 90].map(p => (
                  <button key={p} onClick={() => setPeriodo(p as any)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all ${
                      periodo === p ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}>
                    {p}d
                  </button>
                ))}
              </div>
            </div>
            <GraficoEstudoConcurso
                data={grafico}
                cor={COR_CONCURSO}
              />
          </div>

          {/* DISCIPLINAS + SIMULADOS */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 animate-fade-in" style={{ animationDelay: '300ms' }}>

            <div className="lg:col-span-3 rounded-2xl border border-border/40 backdrop-blur-xl p-5"
                 style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Disciplinas</p>
                  <p className="text-base font-bold text-foreground">{disciplinasDoConcurso.length} cadastrada{disciplinasDoConcurso.length === 1 ? '' : 's'}</p>
                </div>
                {concurso && (
                  <button onClick={() => setModalDisc(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary text-[11px] font-bold hover:bg-primary/10 dark:hover:bg-primary/15">
                    <Plus size={11} /> Adicionar
                  </button>
                )}
              </div>
              {concurso && loja.dados?.liberado && (
                <Link href={`/grow/estudos/cursos/${concurso.id}`} className="mb-3 flex items-center gap-3 min-h-14 px-3.5 py-3 rounded-xl bg-violet-500/10 hover:bg-violet-500/15 transition-colors">
                  <ListChecks size={18} className="text-violet-700 dark:text-violet-300 flex-shrink-0" aria-hidden />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-foreground">{edital.aulas ? `${edital.pct}% do conteúdo estudado` : 'Dividir em tópicos'}</span>
                    <span className="block text-xs text-muted-foreground tabular">{edital.aulas ? `${edital.feitas} de ${contar(edital.aulas, 'tópico', 'tópicos')}${edital.min > edital.min_feitos ? `, faltam ${duracao(edital.min - edital.min_feitos)}` : ''}` : 'Cole o edital e vá marcando o que já estudou'}</span>
                    {edital.aulas > 0 && <span className="block mt-2"><Barra pct={edital.pct} cor="#7c3aed" /></span>}
                  </span>
                  <ChevronRight size={16} className="text-muted-foreground flex-shrink-0" aria-hidden />
                </Link>
              )}
              {disciplinasDoConcurso.length === 0 ? (
                <div className="text-center py-6 text-xs text-muted-foreground">Nenhuma disciplina ainda.</div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {disciplinasDoConcurso
                    .map(d => ({ ...d, min: horasPorDisc[d.id] || 0 }))
                    .sort((a, b) => b.min - a.min)
                    .map(d => {
                      const maxMin = Math.max(...Object.values(horasPorDisc), 1);
                      const pct = (d.min / maxMin) * 100;
                      const t = resumir(topicos.filter(a => a.disciplina_id === d.id));
                      return (
                        <div key={d.id} className="p-2.5 rounded-xl bg-muted/30 border border-border/40">
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-base">{d.icone || '📚'}</span>
                            <p className="text-xs font-bold text-foreground flex-1 truncate">{d.nome}{t.aulas > 0 && <span className="font-normal text-muted-foreground tabular"> {t.feitas}/{t.aulas}</span>}</p>
                            <p className="text-[11px] font-bold tabular" style={{ color: d.cor || BRAND }}>{fmtMin(d.min)}</p>
                          </div>
                          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                            <div className="h-full transition-all duration-700" style={{ width: `${pct}%`, background: d.cor || BRAND }} />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 rounded-2xl border border-border/40 backdrop-blur-xl p-5"
                 style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Simulados</p>
                  <p className="text-base font-bold text-foreground">{simulados.length} realizado{simulados.length === 1 ? '' : 's'}</p>
                </div>
                <button onClick={() => setModalProva(true)}
                        className="text-[10px] font-bold text-primary dark:text-primary inline-flex items-center gap-0.5">
                  <Plus size={11} />
                </button>
              </div>
              {simuladosGrafico.length === 0 ? (
                <div className="text-center py-6 text-xs text-muted-foreground">Cadastre simulados pra ver evolução.</div>
              ) : (
                <GraficoSimulados data={simuladosGrafico} />
              )}
              {simulados.length > 0 && (
                <div className="mt-2 pt-2 border-t border-border/40 space-y-1 max-h-32 overflow-y-auto">
                  {simulados.slice(-5).reverse().map(s => (
                    <div key={s.id} className="flex items-center justify-between text-[10px]">
                      <span className="text-muted-foreground truncate">{s.titulo}</span>
                      <span className="font-bold tabular text-foreground">{s.nota_obtida}/{s.nota_maxima}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {modalCurso && phone && (
        <ModalCurso phone={phone} curso={edCurso} tipoInicial="concurso" onClose={() => { setModalCurso(false); setEdCurso(null); }} onExcluido={() => { setConcursoSel(null); mC(); mD(); setModalCurso(false); setEdCurso(null); }}
                    onSuccess={(novo) => { carregar(); setModalCurso(false); setEdCurso(null); if (novo) setConcursoSel(novo.id); if (novo?.comAulas) router.push(`/grow/estudos/cursos/${novo.id}`); }} />
      )}
      {modalDisc && phone && (
        <ModalDisciplina phone={phone} cursos={concursos} cursoIdInicial={concursoSel || undefined} onClose={() => setModalDisc(false)} onSuccess={() => { carregar(); setModalDisc(false); }} />
      )}
      {modalSessao && phone && (
        <ModalSessao phone={phone} disciplinas={disciplinasDoConcurso} cursos={concursos} cursoInicial={concursoSel} onClose={() => setModalSessao(false)} onSuccess={() => { carregar(); setModalSessao(false); }} />
      )}
      {modalProva && phone && (
        <ModalProva phone={phone} cursos={concursos} disciplinas={disciplinasDoConcurso} cursoIdInicial={concursoSel || undefined} onClose={() => setModalProva(false)} onSuccess={() => { carregar(); setModalProva(false); }} />
      )}
    </div>
  );
}

function StatBig({ icon: Icon, label, value, unit, cor, destaque }: any) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border backdrop-blur-xl p-4 transition-all hover:scale-[1.015] ${
      destaque ? 'border-amber-300 dark:border-amber-800 ring-1 ring-amber-300/40' : 'border-border/40'
    }`}
         style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      <div className="absolute inset-0 pointer-events-none opacity-50"
           style={{ background: `radial-gradient(circle at top right, color-mix(in srgb, ${cor} 12%, transparent) 0%, transparent 70%)` }} />
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold tabular tracking-tight mt-1.5 text-foreground inline-flex items-baseline gap-1">
            {value}{unit && <span className="text-xs font-medium text-muted-foreground">{unit}</span>}
          </p>
        </div>
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `color-mix(in srgb, ${cor} 10%, transparent)` }}>
          <Icon size={16} style={{ color: cor }} />
        </div>
      </div>
    </div>
  );
}
