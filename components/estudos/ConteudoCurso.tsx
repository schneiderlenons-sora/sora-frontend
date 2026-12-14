'use client';

// =============================================================================
// Módulos e aulas de um curso (migration 230). O progresso vem das aulas
// marcadas; marcar uma aula também soma o tempo dela nos estudos, se o curso
// permitir (`aulas_contam_tempo`). As folhas de editar estão em FolhasConteudo.
// =============================================================================

import { useRef, useState, type FormEvent } from 'react';
import { Check, ChevronDown, Loader2, MoreHorizontal, PartyPopper, Play, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import Switch from '@/components/ui/Switch';
import { useHoje } from '@/lib/useHoje';
import type { LojaConteudo } from '@/lib/useConteudoCurso';
import {
  agrupar, contar, fmtMin, lerDuracao, maiuscula, palavras, proximaAula, resumir, ritmo,
  type Aula, type AulaNova, type Grupo, type Modulo,
} from '@/lib/conteudo-curso';
import { FolhaAula, FolhaModulo, FolhaMontar, mensagemDe } from './FolhasConteudo';
import { CAMPO } from './MontarConteudo';

const CARTAO = 'rounded-2xl bg-card p-4 sm:p-5';
const BORDA = { border: '1px solid hsl(var(--border) / 0.6)' };
const ROXO = 'min-h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-700 disabled:opacity-60';
const chaveDe = (m: Modulo | null) => m?.id || 'soltas';
const dataCurta = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

function Marcar({ feita, nome, ocupada, onClick }: { feita: boolean; nome: string; ocupada: boolean; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={feita} aria-label={nome} aria-busy={ocupada} onClick={onClick}
            className="w-11 h-11 flex-shrink-0 grid place-items-center rounded-xl hover:bg-muted/60 transition-[background-color,transform] active:scale-90 touch-manipulation">
      <span className={`w-6 h-6 rounded-full grid place-items-center transition-colors ${feita ? 'bg-emerald-600' : 'border-2 border-muted-foreground/40'}`}>
        {feita && <Check size={14} className="text-white" strokeWidth={3} aria-hidden />}
      </span>
    </button>
  );
}

export function Barra({ pct, cor, alta }: { pct: number; cor: string; alta?: boolean }) {
  return (
    <span className={`block w-full ${alta ? 'h-2.5' : 'h-1.5'} rounded-full bg-muted overflow-hidden`} aria-hidden>
      <span className="block h-full w-full rounded-full origin-left transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${pct / 100})`, background: cor }} />
    </span>
  );
}

type Aberta = { tipo: 'montar' } | { tipo: 'aulas' | 'modulo'; modulo: Modulo | null } | { tipo: 'aula'; id: string } | null;

export default function ConteudoCurso({ loja, phone, onEstudar }: { loja: LojaConteudo; phone: string | null | undefined; onEstudar: (a: Aula) => void }) {
  const hoje = useHoje();
  const { curso, modulos, aulas, liberado } = loja.dados!;
  const p = palavras(curso.tipo), cor = curso.cor || '#7c3aed', as = p.aula === 'aula' ? 'as' : 'os';
  const grupos = agrupar(modulos, aulas), resumo = resumir(aulas), proxima = proximaAula(grupos);
  const [abertos, setAbertos] = useState<Record<string, boolean>>(() => {
    const m = proxima ? proxima.modulo : grupos.length === 1 ? grupos[0].modulo : undefined;
    return m === undefined ? {} : { [chaveDe(m)]: true };
  });
  const [folha, setFolha] = useState<Aberta>(null);
  const [erro, setErro] = useState(''), [aviso, setAviso] = useState('');
  const [conta, setConta] = useState<boolean | null>(null);
  const [concluindo, setConcluindo] = useState(false);
  const contaTempo = conta ?? curso.aulas_contam_tempo !== false;
  const abrir = (k: string, v: boolean) => setAbertos((a) => ({ ...a, [k]: v }));

  async function marcar(a: Aula) {
    const feita = !a.concluida_em;
    setErro(''); abrir(a.disciplina_id || 'soltas', true);
    // Terminou o módulo: o próximo abre, e este fica como está.
    const depois = feita && proximaAula(agrupar(modulos, aulas.map((x) => (x.id === a.id ? { ...x, concluida_em: hoje } : x))));
    if (depois) abrir(chaveDe(depois.modulo), true);
    try {
      const r = await loja.concluir(a, feita, hoje);
      if (r) setAviso(`${a.titulo}: ${feita ? p.feita : `não ${p.feita}`}.${r.registrou ? ` ${fmtMin(a.duracao_min || 0)} somados aos seus estudos.` : ''}`);
    } catch (e) { setErro(mensagemDe(e)); }
  }
  async function mudarCurso(body: object) {
    setErro('');
    try { await api.estudos.cursos.editar(curso.id, body); await loja.recarregar(); } catch (e) { setErro(mensagemDe(e)); }
  }

  if (!liberado) {
    return <div className={CARTAO} style={BORDA}><p className="text-sm font-bold text-foreground">Esta parte ainda está sendo liberada</p><p className="text-sm text-muted-foreground mt-1">Tente de novo em alguns minutos.</p></div>;
  }

  const passo = ritmo(resumo, curso.data_fim, hoje);
  const ate = curso.data_fim && (curso.tipo === 'concurso' ? `até a prova, em ${dataCurta(curso.data_fim)}` : `até ${dataCurta(curso.data_fim)}`);
  const carga = (curso.carga_horaria_h || 0) * 60;
  const aulaAberta = folha?.tipo === 'aula' ? aulas.find((a) => a.id === folha.id) : null;
  const grupoDe = (id: string | null) => grupos.find((g) => (g.modulo?.id || null) === id);
  const grupoAberto = folha?.tipo === 'modulo' ? grupoDe(folha.modulo?.id || null) : null;
  const ordenados = grupos.flatMap((g) => (g.modulo ? [g.modulo] : []));

  // Ao lado no computador; no celular, depois das aulas.
  const somar = (
    <section className={`${CARTAO} flex items-center gap-3`} style={BORDA}>
      <div className="flex-1 min-w-0"><p className="text-sm font-semibold text-foreground">Somar ao tempo de estudo</p><p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">Ao marcar, a duração d{as === 'as' ? 'a' : 'o'} {p.aula} entra nos seus estudos de hoje.</p></div>
      <Switch on={contaTempo} onToggle={async () => { setConta(!contaTempo); await mudarCurso({ aulas_contam_tempo: !contaTempo }); setConta(null); }} label="Somar ao tempo de estudo" cor="#7c3aed" disabled={conta !== null} />
    </section>
  );

  return (
    <div>
      <p className="sr-only" role="status">{aviso}</p>
      {erro && <p role="alert" className="mb-3 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">{erro}</p>}

      {!aulas.length && !modulos.length ? (
        <div className={`${CARTAO} text-center !py-10`} style={BORDA}>
          <p className="text-base font-bold text-foreground">Divida em {p.modulos} e {p.aulas}</p>
          <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto leading-relaxed">Coloque a duração de cada {p.aula} e vá marcando {as} que terminar. A Sora mostra o progresso e quanto tempo falta.</p>
          <button type="button" onClick={() => setFolha({ tipo: 'montar' })} className={`${ROXO} mt-5 px-5`}><Plus size={16} aria-hidden /> Adicionar {p.modulos} e {p.aulas}</button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          {/* Resumo: primeiro no celular, ao lado no computador. */}
          <aside className="flex flex-col gap-3 min-w-0 lg:order-2 lg:sticky lg:top-4">
            <section className={CARTAO} style={BORDA} aria-label="Progresso">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-3xl font-bold tabular text-foreground leading-none">{resumo.pct}%</p>
                <p className="text-sm text-muted-foreground tabular text-right">{resumo.feitas} de {contar(resumo.aulas, p.aula, p.aulas)}</p>
              </div>
              <div className="mt-3"><Barra pct={resumo.pct} cor={cor} alta /></div>
              {resumo.min > 0 && <p className="mt-3 text-sm text-foreground tabular">{resumo.min_feitos && resumo.min > resumo.min_feitos ? <>Faltam <strong>{fmtMin(resumo.min - resumo.min_feitos)}</strong> de {fmtMin(resumo.min)}</> : <>{fmtMin(resumo.min)} no total</>}</p>}
              {passo && <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">Pra terminar {ate}: {passo.tipo === 'min_dia' ? `cerca de ${fmtMin(passo.n)} por dia` : `${contar(passo.n, p.aula, p.aulas)} por ${passo.tipo === 'aulas_dia' ? 'dia' : 'semana'}`}.</p>}
              {resumo.sem_duracao > 0 && resumo.min > 0 && <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{contar(resumo.sem_duracao, `${p.aula} está`, `${p.aulas} estão`)} sem duração, então o progresso conta pela quantidade.</p>}
              {resumo.por_tempo && carga > 0 && Math.abs(carga - resumo.min) >= 60 && <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">Você informou {fmtMin(carga)} de carga horária, e {as} {p.aulas} somam {fmtMin(resumo.min)}.</p>}
            </section>

            {proxima ? (
              <section className={CARTAO} style={BORDA} aria-label="Continuar">
                <p className="text-xs font-semibold text-muted-foreground">Continue por aqui</p>
                <p className="mt-1 text-base font-bold text-foreground leading-snug break-words">{proxima.aula.titulo}</p>
                <p className="text-sm text-muted-foreground break-words">{[proxima.modulo?.nome, proxima.aula.duracao_min ? fmtMin(proxima.aula.duracao_min) : ''].filter(Boolean).join(', ')}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => onEstudar(proxima.aula)} className="min-h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-muted/70 text-foreground text-sm font-semibold hover:bg-muted"><Play size={13} fill="currentColor" aria-hidden /> Estudar</button>
                  <button type="button" onClick={() => marcar(proxima.aula)} disabled={loja.ocupadas.size > 0} className={ROXO}><Check size={15} aria-hidden /> Concluir</button>
                </div>
              </section>
            ) : resumo.aulas > 0 && (
              <section className={CARTAO} style={BORDA}>
                <p className="flex items-center gap-2 text-base font-bold text-foreground"><PartyPopper size={18} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" aria-hidden /> {curso.status === 'concluido' ? 'Tudo concluído' : `Você terminou ${p.todas}`}</p>
                {curso.status !== 'concluido' && <button type="button" disabled={concluindo} className={`${ROXO} mt-3 w-full`} onClick={async () => { setConcluindo(true); await mudarCurso({ status: 'concluido' }); setConcluindo(false); }}>{concluindo && <Loader2 size={15} className="animate-spin" aria-hidden />} Marcar {curso.tipo === 'concurso' ? 'concurso' : 'curso'} como concluído</button>}
              </section>
            )}

            {resumo.min > 0 && <div className="hidden lg:block">{somar}</div>}
          </aside>

          <div className="space-y-3 lg:order-1 min-w-0">
            {grupos.map((g) => (
              <Bloco key={chaveDe(g.modulo)} g={g} tipo={curso.tipo} cor={cor} aberto={!!abertos[chaveDe(g.modulo)]} onAbrir={(v) => abrir(chaveDe(g.modulo), v)}
                     ocupadas={loja.ocupadas} onMarcar={marcar} onAula={(a) => setFolha({ tipo: 'aula', id: a.id })} onModulo={() => setFolha({ tipo: 'modulo', modulo: g.modulo })}
                     onVarias={() => setFolha({ tipo: 'aulas', modulo: g.modulo })}
                     onAdicionar={(a) => loja.trocar(api.estudos.conteudo.criar(curso.id, [{ id: g.modulo?.id, aulas: [a] }]))} />
            ))}
            <button type="button" onClick={() => setFolha({ tipo: 'montar' })} className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/10" style={{ border: '1px dashed hsl(var(--border))' }}><Plus size={16} aria-hidden /> Adicionar {p.modulos}</button>
            {resumo.min > 0 && <div className="lg:hidden">{somar}</div>}
          </div>
        </div>
      )}

      {(folha?.tipo === 'montar' || folha?.tipo === 'aulas') && (
        <FolhaMontar curso={curso} modulo={folha.tipo === 'aulas' ? folha.modulo : undefined} ja={{ modulos: modulos.length, aulas: aulas.length }}
                     noModulo={folha.tipo === 'aulas' ? grupoDe(folha.modulo?.id || null)?.aulas.length || 0 : 0} onFechar={() => setFolha(null)}
                     onSalvar={async (novos) => {
                       const antes = new Set(modulos.map((m) => m.id));
                       const d = await loja.trocar(api.estudos.conteudo.criar(curso.id, novos));
                       // Abre só o primeiro dos novos: com muitos, a tela viraria uma lista sem fim.
                       const primeiro = d.modulos.find((m) => !antes.has(m.id));
                       if (primeiro) abrir(primeiro.id, true); else if (novos.some((m) => !m.id)) abrir('soltas', true);
                       setFolha(null);
                     }} />
      )}
      {aulaAberta && <FolhaAula key={aulaAberta.id} a={aulaAberta} tipo={curso.tipo} modulos={ordenados} irmas={grupoDe(aulaAberta.disciplina_id || null)?.aulas || []} loja={loja} onFechar={() => setFolha(null)} />}
      {grupoAberto && <FolhaModulo g={grupoAberto} curso={curso} modulos={ordenados} loja={loja} phone={phone} onFechar={() => setFolha(null)} />}
    </div>
  );
}

/** Um módulo com as aulas dele. */
function Bloco({ g, tipo, cor, aberto, onAbrir, ocupadas, onMarcar, onAula, onModulo, onVarias, onAdicionar }: {
  g: Grupo; tipo: string; cor: string; aberto: boolean; onAbrir: (v: boolean) => void; ocupadas: ReadonlySet<string>;
  onMarcar: (a: Aula) => void; onAula: (a: Aula) => void; onModulo: () => void; onVarias: () => void; onAdicionar: (a: AulaNova) => Promise<unknown>;
}) {
  const p = palavras(tipo), r = resumir(g.aulas), nome = g.modulo?.nome || `${maiuscula(p.aulas)} sem ${p.modulo}`;
  const pronto = r.aulas > 0 && r.feitas === r.aulas, total = contar(r.aulas, p.aula, p.aulas);
  const linha = !r.aulas ? `${p.nenhuma} ainda`
    : pronto ? `${total}${r.min ? `, ${fmtMin(r.min)}` : ''}`
      : `${r.feitas} de ${total}${r.min ? `, ${r.min_feitos ? `faltam ${fmtMin(r.min - r.min_feitos)}` : fmtMin(r.min)}` : ''}`;
  return (
    <section className="rounded-2xl bg-card overflow-hidden" style={BORDA} aria-label={nome}>
      <div className="flex items-center">
        <h2 className="flex-1 min-w-0">
          <button type="button" aria-expanded={aberto} onClick={() => onAbrir(!aberto)} className="w-full min-h-[4.25rem] flex items-center gap-3 pl-4 pr-1 py-3 text-left">
            <ChevronDown size={18} className={`flex-shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${aberto ? '' : '-rotate-90'}`} aria-hidden />
            <span className="flex-1 min-w-0">
              <span className="block text-sm sm:text-[15px] font-bold text-foreground leading-snug break-words">{nome}</span>
              <span className="mt-0.5 block text-xs font-normal text-muted-foreground tabular">{linha}</span>
              {r.feitas > 0 && !pronto && <span className="mt-2 block max-w-xs"><Barra pct={r.pct} cor={cor} /></span>}
            </span>
            {pronto && <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex-shrink-0"><Check size={14} strokeWidth={3} aria-hidden /> Conclu{p.modulo === 'módulo' ? 'ído' : 'ída'}</span>}
          </button>
        </h2>
        <button type="button" onClick={onModulo} aria-label={`Opções de ${nome}`} className="w-11 h-11 mr-1.5 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted flex-shrink-0"><MoreHorizontal size={18} aria-hidden /></button>
      </div>
      {aberto && (
        <div className="pb-2" style={{ borderTop: '1px solid hsl(var(--border) / 0.5)' }}>
          <ul className="px-1.5 pt-1">
            {g.aulas.map((a) => (
              <li key={a.id} className="flex items-center">
                <Marcar feita={!!a.concluida_em} nome={a.titulo} ocupada={ocupadas.has(a.id)} onClick={() => onMarcar(a)} />
                <button type="button" onClick={() => onAula(a)} aria-label={`Editar ${a.titulo}`} className="flex-1 min-w-0 min-h-11 flex items-center gap-3 px-2 py-2 rounded-xl text-left hover:bg-muted/50">
                  <span className={`flex-1 min-w-0 text-sm leading-snug break-words ${a.concluida_em ? 'text-muted-foreground' : 'text-foreground'}`}>{a.titulo}</span>
                  {a.duracao_min && <span className="text-xs text-muted-foreground tabular flex-shrink-0">{fmtMin(a.duracao_min)}</span>}
                </button>
              </li>
            ))}
          </ul>
          <NovaAula tipo={tipo} sugestao={g.aulas[g.aulas.length - 1]?.duracao_min || null} onAdicionar={onAdicionar} onVarias={onVarias} />
        </div>
      )}
    </section>
  );
}

function NovaAula({ tipo, sugestao, onAdicionar, onVarias }: { tipo: string; sugestao: number | null; onAdicionar: (a: AulaNova) => Promise<unknown>; onVarias: () => void }) {
  const p = palavras(tipo), campo = useRef<HTMLInputElement>(null), fem = p.aula === 'aula';
  const [titulo, setTitulo] = useState(''), [dur, setDur] = useState<string | null>(null);
  const [indo, setIndo] = useState(false), [erro, setErro] = useState('');
  const texto = dur ?? (sugestao ? String(sugestao) : ''), min = lerDuracao(texto), usando = !!titulo.trim();
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usando || indo) return;
    if (min === undefined) { setErro('Escreva a duração em minutos, como 30, ou 1h20.'); return; }
    setIndo(true); setErro('');
    try { await onAdicionar({ titulo: titulo.trim(), duracao_min: min }); setTitulo(''); setDur(null); campo.current?.focus(); } catch (x) { setErro(mensagemDe(x)); }
    setIndo(false);
  }
  return (
    <form onSubmit={enviar} className="px-3 pt-2 pb-1">
      <div className="flex items-center gap-2">
        <input ref={campo} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} placeholder={`Adicionar ${p.aula}`} aria-label={`Nome d${fem ? 'a nova' : 'o novo'} ${p.aula}`} className={`${CAMPO} flex-1 min-w-0`} />
        {usando && <input value={texto} onChange={(e) => setDur(e.target.value.slice(0, 12))} placeholder="min" aria-label="Duração em minutos" aria-invalid={min === undefined} className={`${CAMPO} tabular text-center !w-[4.5rem] !px-1 flex-shrink-0`} />}
        {usando
          ? <button type="submit" disabled={indo} aria-label={`Adicionar ${p.aula}`} className="w-11 h-11 grid place-items-center rounded-xl bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60 flex-shrink-0">{indo ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Plus size={18} aria-hidden />}</button>
          : <button type="button" onClick={onVarias} className="min-h-11 px-3 rounded-xl text-sm font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/10 flex-shrink-0">{fem ? 'Várias' : 'Vários'} de uma vez</button>}
      </div>
      {erro && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{erro}</p>}
    </form>
  );
}
