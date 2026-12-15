'use client';

// Subtarefas dentro do formulário da tarefa e do compromisso (migration 223).
//
// Dono já salvo: cada mudança grava sozinha (o "Cancelar" do formulário não
// desfaz, e o texto diz isso). Dono novo: ficam em rascunho e vão junto quando
// a pessoa cria a tarefa.

import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarClock, Check, ChevronDown, Loader2, Paperclip, Plus, StickyNote, Trash2, X } from 'lucide-react';
import AnexosCompromisso from '@/components/agenda/AnexosCompromisso';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { useHoje } from '@/lib/useHoje';
import { type DonoSub, type Rascunho, type Subtarefa, progressoDe, quandoSub, subtarefasDe } from '@/lib/subtarefas';
import type { LojaSubtarefas, RascunhosSub } from '@/lib/useSubtarefas';

const ESPERA_MS = 700;
const rotuloCampo = 'block text-xs font-semibold text-muted-foreground mb-1.5';

/** Caixinha de marcar, 44px. A mesma do card da tarefa e da lista do formulário. */
export function MarcarSub({ feita, nome, onClick, disabled }: { feita: boolean; nome: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={feita} aria-label={nome} disabled={disabled}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
            className="w-11 h-11 flex-shrink-0 grid place-items-center rounded-xl hover:bg-muted/60 transition-colors">
      <span className={`w-5 h-5 rounded-md grid place-items-center transition-colors ${feita ? 'bg-emerald-500' : 'border-2 border-muted-foreground/40'}`}>
        {feita && <Check size={12} className="text-white" strokeWidth={3} aria-hidden />}
      </span>
    </button>
  );
}

/** Data, observação e arquivos, em uma linha pequena. */
export function DetalhesSub({ s, hoje }: { s: Pick<Subtarefa, 'data' | 'hora' | 'observacao' | 'concluida' | 'anexos'>; hoje: string }) {
  const quando = quandoSub(s.data, s.hora, hoje, s.concluida);
  if (!quando && !s.observacao && !s.anexos) return null;
  return (
    <span className="mt-0.5 flex items-center gap-x-2.5 gap-y-0.5 flex-wrap text-[11px] text-muted-foreground">
      {quando && <span className={`inline-flex items-center gap-1 ${quando.startsWith('atrasada') ? 'text-red-600 dark:text-red-400 font-semibold' : ''}`}><CalendarClock size={11} aria-hidden /> {quando}</span>}
      {!!s.anexos && <span className="inline-flex items-center gap-1"><Paperclip size={11} aria-hidden /> {s.anexos} {s.anexos === 1 ? 'arquivo' : 'arquivos'}</span>}
      {s.observacao && <span className="inline-flex items-center gap-1 min-w-0 max-w-full"><StickyNote size={11} className="flex-shrink-0" aria-hidden /> <span className="truncate">{s.observacao.replace(/\s+/g, ' ')}</span></span>}
    </span>
  );
}

export default function Subtarefas({ loja, dono, rascunhos, nomeDono, dica, ocupado }: {
  loja: LojaSubtarefas; dono: DonoSub | null; rascunhos: RascunhosSub;
  nomeDono: 'tarefa' | 'compromisso'; dica?: string; ocupado?: boolean;
}) {
  const hoje = useHoje();
  const [aberta, setAberta] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const salvas = dono ? subtarefasDe(loja.itens, dono) : [];
  const linhas = [...salvas, ...rascunhos.lista.map((r) => ({ concluida: false, data: null, ...r }))];
  const p = progressoDe(linhas, hoje);

  const falhou = (e: unknown) => setErro((e instanceof Error && e.message) || 'Não consegui salvar agora. Tente de novo.');

  async function adicionar() {
    const titulo = rascunhos.texto.trim();
    if (!titulo || criando) return;
    setErro('');
    if (!dono) { rascunhos.setLista((l) => [...l, { titulo }]); rascunhos.setTexto(''); campo.current?.focus(); return; }
    setCriando(true);
    try { await loja.criar(dono, [{ titulo }]); rascunhos.setTexto(''); } catch (e) { falhou(e); }
    setCriando(false);
    campo.current?.focus();
  }

  if (!loja.liberado) return null;
  return (
    <section aria-label="Subtarefas">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Subtarefas <span className="normal-case tracking-normal font-normal text-muted-foreground/70">(opcional)</span></h3>
        {p.total > 0 && <span className="text-xs font-semibold text-muted-foreground tabular-nums" aria-live="polite">{p.feitas} de {p.total}</span>}
      </div>
      {p.total > 0 && (
        <div className="h-1.5 rounded-full bg-muted/60 overflow-hidden mb-2" aria-hidden>
          <div className="h-full w-full rounded-full bg-emerald-500 origin-left transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${p.feitas / p.total})` }} />
        </div>
      )}

      <ul className="space-y-1.5">
        {salvas.map((s) => (
          <LinhaSub key={s.id} s={s} hoje={hoje} aberta={aberta === s.id} onAbrir={() => setAberta((a) => (a === s.id ? null : s.id))} ocupado={ocupado}
            onMudar={(patch) => loja.editar(s, patch).then(() => { setErro(''); return true; }, (e) => { falhou(e); return false; })}
            onApagar={() => loja.apagar(s.id).catch(falhou)}
            onAnexos={(n) => loja.contarAnexos('subtarefa', s.id, n)} />
        ))}
        {rascunhos.lista.map((r, i) => (
          <LinhaSub key={`r${i}`} s={{ concluida: false, data: null, hora: null, observacao: null, ...r }} hoje={hoje} aberta={aberta === `r${i}`} ocupado={ocupado}
            onAbrir={() => setAberta((a) => (a === `r${i}` ? null : `r${i}`))} nomeDono={nomeDono}
            onMudar={async (patch) => rascunhos.setLista((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)))}
            onApagar={async () => { setAberta(null); rascunhos.setLista((l) => l.filter((_, j) => j !== i)); }} />
        ))}
      </ul>

      <div className={`flex items-center gap-1 rounded-xl border border-dashed border-border focus-within:border-primary ${linhas.length ? 'mt-1.5' : ''}`}>
        <input ref={campo} value={rascunhos.texto} maxLength={200} disabled={ocupado} enterKeyHint="done" autoComplete="off"
               onChange={(e) => { rascunhos.setTexto(e.target.value); if (erro) setErro(''); }}
               onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void adicionar(); } }}
               placeholder="Adicionar subtarefa" aria-label="Nome da nova subtarefa"
               className="flex-1 min-w-0 h-11 pl-3.5 bg-transparent outline-none text-base sm:text-sm text-foreground placeholder:text-muted-foreground" />
        <button type="button" onClick={() => void adicionar()} disabled={!rascunhos.texto.trim() || criando || ocupado} aria-label="Adicionar subtarefa"
                className="w-11 h-11 grid place-items-center rounded-xl text-primary disabled:text-muted-foreground/50">
          {criando ? <Loader2 size={17} className="animate-spin" aria-hidden /> : <Plus size={18} aria-hidden />}
        </button>
      </div>
      {erro && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{erro}</p>}
      <p className="mt-1.5 text-xs text-muted-foreground">
        {linhas.length === 0 ? `Divida em passos. Cada um pode ter data, observação e arquivos${nomeDono === 'compromisso' ? ', e aparece também em Tarefas' : ''}.`
          : dono ? `Toque numa subtarefa para pôr data, observação e arquivos. As mudanças aqui salvam sozinhas.${dica ? ` ${dica}` : ''}`
            : `Toque numa subtarefa para pôr data e observação.${dica ? ` ${dica}` : ''}`}
      </p>
    </section>
  );
}

type Valor = Pick<Subtarefa, 'titulo' | 'data' | 'hora' | 'observacao' | 'concluida'> & Partial<Subtarefa>;

function LinhaSub({ s, hoje, aberta, onAbrir, onMudar, onApagar, onAnexos, ocupado, nomeDono }: {
  s: Valor; hoje: string; aberta: boolean; onAbrir: () => void; ocupado?: boolean; nomeDono?: string;
  onMudar: (p: Partial<Rascunho>) => Promise<unknown>; onApagar: () => Promise<unknown>; onAnexos?: (n: number) => void;
}) {
  return (
    <li className={`rounded-xl border transition-colors ${aberta ? 'border-primary/40 bg-muted/20' : 'border-border/50 bg-muted/30'}`}>
      <div className="flex items-center">
        <MarcarSub feita={s.concluida} nome={`${s.concluida ? 'Reabrir' : 'Concluir'} ${s.titulo}`} disabled={ocupado} onClick={() => void onMudar({ concluida: !s.concluida })} />
        <button type="button" onClick={onAbrir} aria-expanded={aberta} className="flex-1 min-w-0 min-h-11 py-1.5 pr-1 text-left">
          <span className={`block text-sm leading-snug break-words ${s.concluida ? 'line-through text-muted-foreground' : 'text-foreground font-medium'}`}>{s.titulo}</span>
          {!aberta && <DetalhesSub s={s} hoje={hoje} />}
        </button>
        <button type="button" onClick={onAbrir} aria-label={aberta ? `Fechar ${s.titulo}` : `Editar ${s.titulo}`} className="w-11 h-11 flex-shrink-0 grid place-items-center text-muted-foreground">
          <ChevronDown size={16} className={`transition-transform motion-reduce:transition-none ${aberta ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </div>
      {aberta && <EditarSub s={s} onMudar={onMudar} onApagar={onApagar} onAnexos={onAnexos} ocupado={ocupado} nomeDono={nomeDono} />}
    </li>
  );
}

type Campos = { titulo: string; data: string; hora: string; observacao: string };
const camposDe = (s: Valor): Campos => ({ titulo: s.titulo, data: (s.data || '').slice(0, 10), hora: s.hora || '', observacao: s.observacao || '' });

/** Também usada sozinha, na janela da tarefa de compromisso (TarefaDeEvento). */
export function EditarSub({ s, onMudar, onApagar, onAnexos, ocupado, nomeDono, chamar = 'subtarefa' }: {
  /** Na lista geral ela é uma tarefa como as outras. */
  chamar?: 'subtarefa' | 'tarefa';
  s: Valor; onMudar: (p: Partial<Rascunho>) => Promise<unknown>; onApagar: () => Promise<unknown>; onAnexos?: (n: number) => void; ocupado?: boolean; nomeDono?: string;
}) {
  const confirmar = useConfirmar();
  const [v, setV] = useState<Campos>(() => camposDe(s));
  const [apagando, setApagando] = useState(false);
  const atual = useRef(v), salvo = useRef(camposDe(s)), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mudarRef = useRef(onMudar);
  useEffect(() => { mudarRef.current = onMudar; }, [onMudar]);

  /** Manda só o que mudou. Nome apagado não vai: fica o anterior. */
  const gravar = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const a = atual.current, b = salvo.current, p: Partial<Rascunho> = {};
    if (a.titulo.trim() && a.titulo.trim() !== b.titulo) p.titulo = a.titulo.trim();
    if (a.data !== b.data || a.hora !== b.hora) { p.data = a.data || null; p.hora = a.data && a.hora ? a.hora : null; }
    if (a.observacao.trim() !== b.observacao.trim()) p.observacao = a.observacao.trim() || null;
    if (!Object.keys(p).length) return;
    salvo.current = { ...a, titulo: p.titulo || b.titulo };
    const foi = salvo.current;
    void mudarRef.current(p).then((deu) => {
      if (deu !== false) return;
      // Não salvou: volta a contar como mudança, senão a próxima gravação
      // mandaria só o outro campo e este se perderia calado.
      for (const k of Object.keys(b) as (keyof Campos)[]) if (salvo.current[k] === foi[k]) salvo.current = { ...salvo.current, [k]: b[k] };
    });
  }, []);
  // Fechou a linha ou o formulário no meio da digitação: grava antes de sair.
  useEffect(() => () => gravar(), [gravar]);

  const mudar = (p: Partial<Campos>) => {
    atual.current = { ...atual.current, ...p };
    setV(atual.current);
    if (timer.current) clearTimeout(timer.current);
    // Rascunho vai na hora: o "Criar tarefa" pode vir logo em seguida.
    if (!s.id) { gravar(); return; }
    timer.current = setTimeout(gravar, ESPERA_MS);
  };

  async function apagar() {
    const extra = s.anexos ? ' Os arquivos que não estão no Drive também serão excluídos.' : '';
    if (!(await confirmar({ titulo: `Excluir esta ${chamar}?`, mensagem: `“${s.titulo}” será excluída.${extra}`, confirmar: 'Excluir', perigo: true }))) return;
    setApagando(true);
    atual.current = salvo.current; // nada a gravar ao sair
    await onApagar();
    atual.current = v; // só chega aqui com a linha ainda na tela se falhou
    setApagando(false);
  }

  const id = `sub-${s.id || 'nova'}`;
  return (
    <div className="px-3 pb-3 pt-1 space-y-3">
      <div>
        <label htmlFor={`${id}-t`} className={rotuloCampo}>Nome</label>
        <input id={`${id}-t`} value={v.titulo} maxLength={200} onChange={(e) => mudar({ titulo: e.target.value })} onBlur={() => { if (!v.titulo.trim()) mudar({ titulo: salvo.current.titulo }); }} className="input w-full" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <label htmlFor={`${id}-d`} className={rotuloCampo}>Data</label>
          <input id={`${id}-d`} type="date" value={v.data} onChange={(e) => mudar(e.target.value ? { data: e.target.value } : { data: '', hora: '' })} className="input w-full min-w-0" />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-h`} className={rotuloCampo}>Horário</label>
          <input id={`${id}-h`} type="time" value={v.hora} disabled={!v.data} onChange={(e) => mudar({ hora: e.target.value })} className="input w-full min-w-0 disabled:opacity-40" />
        </div>
      </div>
      {v.data && (
        <button type="button" onClick={() => mudar({ data: '', hora: '' })} className="-mt-1 min-h-9 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
          <X size={12} aria-hidden /> Tirar a data
        </button>
      )}
      <div>
        <label htmlFor={`${id}-o`} className={rotuloCampo}>Observação</label>
        <textarea id={`${id}-o`} rows={2} value={v.observacao} maxLength={2000} onChange={(e) => mudar({ observacao: e.target.value })} className="input w-full resize-y" />
      </div>
      {s.id
        ? <AnexosCompromisso compromissoId={s.id} dono="subtarefa" doCompromisso={!!s.compromisso_id} ocupado={ocupado} onMudou={onAnexos} />
        : <p className="text-xs text-muted-foreground">Para anexar arquivos, crie {nomeDono === 'compromisso' ? 'o compromisso' : 'a tarefa'} primeiro.</p>}
      <button type="button" onClick={() => void apagar()} disabled={apagando}
              className="min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400 hover:underline disabled:opacity-50">
        {apagando ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Trash2 size={14} aria-hidden />} Excluir {chamar}
      </button>
    </div>
  );
}
