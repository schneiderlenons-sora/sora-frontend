'use client';

// Criar/editar uma ficha: nome, cor, dias da semana e os exercícios.
import { useState } from 'react';
import { Plus, ChevronUp, ChevronDown, Trash2, Loader2, Check, Dumbbell } from 'lucide-react';
import { api } from '@/lib/api';
import { corMusculo, exercicioDaBiblioteca, nomeMusculo } from '@/lib/treinos/exercicios';
import { LETRAS, ORDEM_SEMANA, DIAS_CURTOS, numeroDoCampo, type ExercicioProprio, type Ficha, type ItemFicha } from '@/lib/treinos/regras';
import SeletorExercicio, { type Escolhido } from './SeletorExercicio';
import { Folha, Passo, BotaoPrincipal, campo, rotulo } from './ui';

export const CORES_FICHA = ['#c2410c', '#b91c1c', '#be185d', '#6d28d9', '#1d4ed8', '#0e7490', '#047857', '#a16207'];
const fmtDescanso = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
const semCarga = (ref: string) => !!exercicioDaBiblioteca(ref)?.semCarga;

type ItemEd = ItemFicha & { cargaTxt: string; chave: string };
let seq = 0;
const chave = () => `i${++seq}`;

export default function FichaEditor({ ficha, sugestaoNome, proprios, onClose, onSalva, onProprioCriado }: {
  ficha: Ficha | null;
  sugestaoNome: string;
  proprios: ExercicioProprio[];
  onClose: () => void;
  onSalva: (msg: string) => void;
  onProprioCriado: () => void;
}) {
  const [nome, setNome] = useState(ficha?.nome ?? sugestaoNome);
  const [cor, setCor] = useState(ficha?.cor ?? CORES_FICHA[0]);
  const [dias, setDias] = useState<number[]>(ficha?.dias ?? []);
  const [itens, setItens] = useState<ItemEd[]>(() => (ficha?.itens ?? []).map((it) => ({
    ...it, chave: chave(), cargaTxt: it.carga == null ? '' : String(it.carga).replace('.', ','),
  })));
  const [seletor, setSeletor] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  const mudar = (k: string, p: Partial<ItemEd>) => setItens((v) => v.map((x) => (x.chave === k ? { ...x, ...p } : x)));
  const mover = (i: number, d: -1 | 1) => setItens((v) => {
    const j = i + d; if (j < 0 || j >= v.length) return v;
    const n = [...v]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const alternarDia = (d: number) => setDias((v) => (v.includes(d) ? v.filter((x) => x !== d) : [...v, d]));

  function adicionar(lista: Escolhido[]) {
    setItens((v) => [...v, ...lista.map((e) => ({
      chave: chave(), exercicio_ref: e.ref, exercicio_nome: e.nome, musculo: e.musculo,
      series: e.musculo === 'cardio' ? 1 : 3, reps: e.musculo === 'cardio' ? '20' : '10', carga: null, cargaTxt: '',
      descanso_s: e.semCarga ? 60 : 90,
    }))]);
    setSeletor(false);
  }

  async function salvar() {
    if (!nome.trim()) { setErro('Dê um nome para a ficha. Ex.: Treino A, Peito e tríceps'); return; }
    if (!itens.length) { setErro('Adicione pelo menos um exercício.'); return; }
    setOcupado(true); setErro('');
    const corpo = {
      nome: nome.trim(), cor, dias,
      itens: itens.map((it) => ({
        exercicio_ref: it.exercicio_ref, exercicio_nome: it.exercicio_nome, musculo: it.musculo,
        series: it.series, reps: it.reps.trim() || '10', descanso_s: it.descanso_s,
        carga: semCarga(it.exercicio_ref) ? null : numeroDoCampo(it.cargaTxt),
      })),
    };
    try {
      if (ficha) await api.saude.treino.editarFicha(ficha.id, corpo);
      else await api.saude.treino.criarFicha(corpo);
      onSalva(ficha ? 'Ficha atualizada.' : `Ficha “${nome.trim()}” criada.`);
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para salvar.'); }
    finally { setOcupado(false); }
  }

  async function apagar() {
    if (!ficha || !confirm(`Apagar a ficha “${ficha.nome}”? Os treinos já feitos com ela continuam no histórico.`)) return;
    setOcupado(true);
    try { await api.saude.treino.apagarFicha(ficha.id); onSalva('Ficha apagada.'); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para apagar.'); setOcupado(false); }
  }

  return (
    <>
      <Folha titulo={ficha ? 'Editar ficha' : 'Nova ficha'} onClose={onClose} ocupado={ocupado} largo
        rodape={
          <div className="space-y-2">
            {erro && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{erro}</p>}
            <BotaoPrincipal className="w-full" onClick={salvar} disabled={ocupado}>
              {ocupado ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Salvar ficha
            </BotaoPrincipal>
          </div>
        }>
        <div className="p-5 space-y-5">
          <div>
            <label htmlFor="ficha-nome" className={rotulo}>Nome</label>
            <input id="ficha-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60}
              placeholder="Ex.: Treino A · Peito e tríceps" className={campo} style={{ minHeight: 48 }} />
          </div>

          <div className="flex flex-col sm:flex-row gap-5">
            <div className="flex-1">
              <span className={rotulo}>Dias da semana</span>
              <div className="flex gap-1.5" role="group" aria-label="Dias da semana">
                {ORDEM_SEMANA.map((d) => {
                  const on = dias.includes(d);
                  return (
                    <button key={d} type="button" onClick={() => alternarDia(d)} aria-pressed={on} aria-label={DIAS_CURTOS[d]}
                      className={`flex-1 sm:flex-none sm:w-11 rounded-xl text-sm font-bold border transition ${on ? 'text-white border-transparent' : 'text-muted-foreground border-border hover:text-foreground'}`}
                      style={{ minHeight: 44, background: on ? cor : 'transparent' }}>
                      {LETRAS[d]}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">Sem dia marcado, a Sora alterna as fichas em ordem (A, B, C…).</p>
            </div>
            <div>
              <span className={rotulo}>Cor</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor da ficha">
                {CORES_FICHA.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={cor === c} aria-label={`Cor ${c}`} onClick={() => setCor(c)}
                    className="grid h-11 w-11 place-items-center rounded-xl transition active:scale-95">
                    <span className={`h-7 w-7 rounded-full ${cor === c ? 'ring-2 ring-offset-2 ring-offset-[hsl(var(--bg-card))]' : ''}`}
                      style={{ background: c, ['--tw-ring-color' as string]: c }} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className={`${rotulo} mb-0`}>Exercícios {itens.length > 0 && `· ${itens.length}`}</span>
            </div>
            {itens.length === 0 ? (
              <button type="button" onClick={() => setSeletor(true)}
                className="w-full rounded-2xl border-2 border-dashed border-border py-8 flex flex-col items-center gap-2 text-muted-foreground hover:text-foreground hover:border-orange-500/50 transition">
                <Dumbbell size={22} aria-hidden />
                <span className="text-sm font-semibold">Adicionar exercícios</span>
                <span className="text-xs">Mais de 100 na biblioteca, ou crie o seu</span>
              </button>
            ) : (
              <ol className="space-y-2.5">
                {itens.map((it, i) => {
                  const sc = semCarga(it.exercicio_ref);
                  const cardio = it.musculo === 'cardio';
                  return (
                    <li key={it.chave} className="rounded-2xl border border-border/60 p-3.5" style={{ background: 'hsl(var(--bg-subtle) / 0.5)' }}>
                      <div className="flex items-start gap-2.5">
                        <span className="mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: corMusculo(it.musculo) }} aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-foreground leading-snug">{it.exercicio_nome}</p>
                          <p className="text-xs text-muted-foreground">{nomeMusculo(it.musculo)}</p>
                        </div>
                        <div className="flex -mr-1.5 -mt-1.5">
                          <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir" className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted/60 disabled:opacity-25"><ChevronUp size={16} /></button>
                          <button type="button" onClick={() => mover(i, 1)} disabled={i === itens.length - 1} aria-label="Descer" className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted/60 disabled:opacity-25"><ChevronDown size={16} /></button>
                          <button type="button" onClick={() => setItens((v) => v.filter((x) => x.chave !== it.chave))} aria-label={`Tirar ${it.exercicio_nome}`} className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:text-red-600 hover:bg-red-500/10"><Trash2 size={15} /></button>
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-2.5 items-end">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Séries</span>
                          <Passo rotulo="séries" valor={it.series} min={1} max={10} onChange={(n) => mudar(it.chave, { series: n })} />
                        </div>
                        <div>
                          <label htmlFor={`reps-${it.chave}`} className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">{cardio ? 'Minutos' : it.exercicio_nome.includes('segundos') ? 'Segundos' : 'Repetições'}</label>
                          <input id={`reps-${it.chave}`} value={it.reps} onChange={(e) => mudar(it.chave, { reps: e.target.value.replace(/[^\d-]/g, '').slice(0, 7) })}
                            inputMode="numeric" placeholder="10 ou 8-12" className={`${campo} text-center font-bold tabular-nums`} style={{ minHeight: 44 }} />
                        </div>
                        {!sc && (
                          <div>
                            <label htmlFor={`carga-${it.chave}`} className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Carga (kg)</label>
                            <input id={`carga-${it.chave}`} value={it.cargaTxt} onChange={(e) => mudar(it.chave, { cargaTxt: e.target.value.replace(/[^\d,.]/g, '').slice(0, 7) })}
                              inputMode="decimal" placeholder="opcional" className={`${campo} text-center font-bold tabular-nums`} style={{ minHeight: 44 }} />
                          </div>
                        )}
                        {!cardio && (
                          <div className={sc ? 'col-span-1' : ''}>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Descanso</span>
                            <Passo rotulo="descanso" valor={it.descanso_s} min={0} max={300} passo={15} formatar={fmtDescanso} onChange={(n) => mudar(it.chave, { descanso_s: n })} />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {itens.length > 0 && (
              <button type="button" onClick={() => setSeletor(true)}
                className="mt-2.5 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm font-semibold text-foreground hover:bg-muted/40" style={{ minHeight: 48 }}>
                <Plus size={16} /> Adicionar exercícios
              </button>
            )}
          </div>

          {ficha && (
            <button type="button" onClick={apagar} disabled={ocupado}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10" style={{ minHeight: 44 }}>
              <Trash2 size={15} /> Apagar ficha
            </button>
          )}
        </div>
      </Folha>
      {seletor && <SeletorExercicio proprios={proprios} onClose={() => setSeletor(false)} onEscolher={adicionar} onProprioCriado={onProprioCriado} />}
    </>
  );
}
