'use client';

// Escolher exercícios (vários de uma vez) da biblioteca + os criados pela pessoa.
import { useMemo, useState } from 'react';
import { Search, Check, Plus, Loader2, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { EXERCICIOS, MUSCULOS, buscarExercicios, corMusculo, nomeMusculo, type Exercicio, type Musculo } from '@/lib/treinos/exercicios';
import type { ExercicioProprio } from '@/lib/treinos/regras';
import { Folha, BotaoPrincipal, campo, rotulo } from './ui';

export interface Escolhido { ref: string; nome: string; musculo: string; semCarga: boolean }

const doProprio = (e: ExercicioProprio): Exercicio & { proprio: true } =>
  ({ id: `c:${e.id}`, nome: e.nome, musculo: (e.musculo as Musculo) || 'outro', equipamento: 'outro', proprio: true });

export default function SeletorExercicio({ proprios, onClose, onEscolher, onProprioCriado }: {
  proprios: ExercicioProprio[];
  onClose: () => void;
  onEscolher: (lista: Escolhido[]) => void;
  onProprioCriado: () => void;
}) {
  const [termo, setTermo] = useState('');
  const [musculo, setMusculo] = useState<Musculo | null>(null);
  const [sel, setSel] = useState<Escolhido[]>([]);
  const [criando, setCriando] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoMusculo, setNovoMusculo] = useState<Musculo>('peito');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [locais, setLocais] = useState<ExercicioProprio[]>([]);

  const todos = useMemo(() => {
    const meus = [...proprios, ...locais.filter((l) => !proprios.some((p) => p.id === l.id))].map(doProprio);
    return [...meus, ...EXERCICIOS];
  }, [proprios, locais]);
  const lista = useMemo(() => buscarExercicios(todos, termo, musculo), [todos, termo, musculo]);

  const marcado = (id: string) => sel.some((s) => s.ref === id);
  const alternar = (e: Exercicio) => setSel((v) => marcado(e.id)
    ? v.filter((s) => s.ref !== e.id)
    : [...v, { ref: e.id, nome: e.nome, musculo: e.musculo, semCarga: !!e.semCarga }]);

  async function criar() {
    const nome = novoNome.trim();
    if (!nome) { setErro('Dê um nome ao exercício.'); return; }
    setOcupado(true); setErro('');
    try {
      const e = await api.saude.treino.criarExercicio({ nome, musculo: novoMusculo });
      setLocais((v) => [...v, e]);
      setSel((v) => [...v, { ref: `c:${e.id}`, nome: e.nome, musculo: e.musculo, semCarga: false }]);
      setCriando(false); setNovoNome(''); setTermo('');
      onProprioCriado();
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para criar.'); }
    finally { setOcupado(false); }
  }

  async function apagarProprio(id: string) {
    if (!confirm('Apagar este exercício da sua lista? As séries já feitas continuam no histórico.')) return;
    try { await api.saude.treino.apagarExercicio(id); setLocais((v) => v.filter((x) => x.id !== id)); onProprioCriado(); }
    catch (e) { alert(e instanceof Error ? e.message : 'Não deu para apagar.'); }
  }

  return (
    <Folha titulo="Adicionar exercícios" subtitulo="Toque em quantos quiser" onClose={onClose} largo
      rodape={
        <BotaoPrincipal className="w-full" disabled={!sel.length} onClick={() => onEscolher(sel)}>
          <Check size={16} /> {sel.length ? `Adicionar ${sel.length} ${sel.length === 1 ? 'exercício' : 'exercícios'}` : 'Escolha um exercício'}
        </BotaoPrincipal>
      }>
      <div className="sticky top-0 z-10 px-5 pt-4 pb-3 space-y-3 border-b border-border/40" style={{ background: 'hsl(var(--bg-card))' }}>
        <label className="relative block">
          <span className="sr-only">Buscar exercício</span>
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar: supino, agachamento, rosca…"
            className={`${campo} pl-10`} style={{ minHeight: 44 }} inputMode="search" />
        </label>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-5 px-5" role="group" aria-label="Filtrar por músculo">
          {[{ id: null, nome: 'Todos', cor: '#64748b' }, ...MUSCULOS.filter((m) => m.id !== 'outro')].map((m) => {
            const ativo = musculo === m.id;
            return (
              <button key={m.nome} type="button" onClick={() => setMusculo(m.id as Musculo | null)} aria-pressed={ativo}
                className={`flex-shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 text-xs font-semibold border transition ${ativo ? 'text-white border-transparent' : 'text-muted-foreground border-border hover:text-foreground'}`}
                style={{ minHeight: 36, background: ativo ? (m.id ? m.cor : '#334155') : 'transparent' }}>
                {m.id && !ativo && <span className="w-2 h-2 rounded-full" style={{ background: m.cor }} aria-hidden />}
                {m.nome}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-3 py-2">
        {!criando ? (
          <button type="button" onClick={() => { setCriando(true); setNovoNome(termo); }}
            className="w-full flex items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-muted/50 transition" style={{ minHeight: 52 }}>
            <span className="grid h-9 w-9 place-items-center rounded-lg border border-dashed border-border text-muted-foreground"><Plus size={16} /></span>
            <span className="text-sm font-semibold text-foreground">Criar exercício{termo.trim() ? ` “${termo.trim()}”` : ''}</span>
          </button>
        ) : (
          <div className="rounded-2xl border border-border/70 p-3.5 m-2 space-y-3 bg-muted/20">
            <div>
              <label htmlFor="novo-ex" className={rotulo}>Nome</label>
              <input id="novo-ex" autoFocus value={novoNome} onChange={(e) => setNovoNome(e.target.value)} className={campo} style={{ minHeight: 44 }} maxLength={80} placeholder="Ex.: Remada na máquina articulada" />
            </div>
            <div>
              <span className={rotulo}>Músculo</span>
              <div className="flex flex-wrap gap-1.5">
                {MUSCULOS.map((m) => (
                  <button key={m.id} type="button" onClick={() => setNovoMusculo(m.id)} aria-pressed={novoMusculo === m.id}
                    className={`rounded-full px-3 text-xs font-semibold border ${novoMusculo === m.id ? 'text-white border-transparent' : 'text-muted-foreground border-border'}`}
                    style={{ minHeight: 34, background: novoMusculo === m.id ? m.cor : 'transparent' }}>{m.nome}</button>
                ))}
              </div>
            </div>
            {erro && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{erro}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setCriando(false)} className="flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted/50" style={{ minHeight: 44 }}>Cancelar</button>
              <button type="button" onClick={criar} disabled={ocupado} className="flex-[2] inline-flex items-center justify-center gap-2 rounded-xl bg-foreground text-background text-sm font-bold disabled:opacity-50" style={{ minHeight: 44 }}>
                {ocupado ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Criar e adicionar
              </button>
            </div>
          </div>
        )}

        {lista.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-10 px-4">Nenhum exercício com esse nome. Crie o seu no botão acima.</p>
        ) : (
          <ul className="divide-y divide-border/40">
            {lista.map((e) => {
              const on = marcado(e.id);
              const proprio = 'proprio' in e;
              return (
                <li key={e.id} className="flex items-center gap-1">
                  <button type="button" onClick={() => alternar(e)} aria-pressed={on}
                    className={`flex-1 min-w-0 flex items-center gap-3 rounded-xl px-2 py-2 text-left transition ${on ? 'bg-primary/10' : 'hover:bg-muted/50'}`} style={{ minHeight: 56 }}>
                    <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg text-[11px] font-bold text-white" style={{ background: corMusculo(e.musculo) }} aria-hidden>
                      {nomeMusculo(e.musculo).slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-foreground truncate">{e.nome}</span>
                      <span className="block text-xs text-muted-foreground">{nomeMusculo(e.musculo)}{proprio ? ' · criado por você' : ` · ${e.equipamento}`}</span>
                    </span>
                    <span className={`grid h-7 w-7 flex-shrink-0 place-items-center rounded-full border-2 transition ${on ? 'border-transparent text-white' : 'border-border'}`} style={{ background: on ? 'hsl(var(--primary))' : 'transparent' }} aria-hidden>
                      {on && <Check size={14} strokeWidth={3} />}
                    </span>
                  </button>
                  {proprio && (
                    <button type="button" onClick={() => apagarProprio(e.id.slice(2))} aria-label={`Apagar ${e.nome} da sua lista`}
                      className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:text-red-600 hover:bg-red-500/10"><Trash2 size={15} /></button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Folha>
  );
}
