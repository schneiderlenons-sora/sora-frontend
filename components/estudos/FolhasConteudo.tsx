'use client';

// Folhas da tela do curso: adicionar módulos e aulas, editar uma aula e editar
// um módulo. Quem chama cuida de abrir e fechar.

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Check, Loader2, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useConfirmar } from '@/contexts/ConfirmContext';
import type { LojaConteudo } from '@/lib/useConteudoCurso';
import { contar, lerDuracao, maiuscula, palavras, problemaDe, totalDe, type Aula, type Grupo, type Modulo, type ModuloNovo } from '@/lib/conteudo-curso';
import Folha from './Folha';
import MontarConteudo, { CAMPO, Rotulo, textoTotal } from './MontarConteudo';

export const mensagemDe = (e: unknown) => (e instanceof Error && e.message) || 'Não deu certo agora. Tente de novo.';

const BOTAO = 'min-h-11 inline-flex items-center justify-center gap-2 rounded-xl text-sm disabled:opacity-60';
const Girando = () => <Loader2 size={15} className="animate-spin" aria-hidden />;
const Salvar = ({ indo, texto, ...b }: { indo: boolean; texto: string } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...b} className={`${BOTAO} flex-1 px-4 bg-violet-600 text-white font-bold hover:bg-violet-700`}>{indo && <Girando />} {texto}</button>
);
const Excluir = ({ indo, ...b }: { indo: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...b} className={`${BOTAO} px-4 font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10`}>{indo ? <Girando /> : <Trash2 size={15} aria-hidden />} Excluir</button>
);
const Erro = ({ texto }: { texto: string }) => (texto ? <p role="alert" className="mt-4 rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">{texto}</p> : null);

/** Uma ação por vez; deu certo, fecha (a não ser que a ação peça pra ficar). */
function useAcao(onFim: () => void) {
  const [indo, setIndo] = useState(''), [erro, setErro] = useState('');
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const rodar = async (nome: string, f: () => Promise<unknown>, fechar = true) => {
    setIndo(nome); setErro('');
    try { await f(); if (fechar) onFim(); } catch (e) { if (vivo.current) setErro(mensagemDe(e)); }
    if (vivo.current) setIndo('');
  };
  return { indo, erro, setErro, rodar };
}

const Mover = ({ i, total, indo, onMover }: { i: number; total: number; indo: boolean; onMover: (passo: 1 | -1) => void }) => (
  <div className="flex items-center gap-2">
    <span className="flex-1 text-sm text-muted-foreground tabular" aria-live="polite">Posição {i + 1} de {total}</span>
    {([[-1, 'Subir', ArrowUp, i <= 0], [1, 'Descer', ArrowDown, i >= total - 1]] as const).map(([d, t, I, fim]) => (
      <button key={t} type="button" onClick={() => onMover(d)} disabled={fim || indo} className={`${BOTAO} px-3.5 bg-muted/70 text-foreground font-semibold hover:bg-muted disabled:!opacity-40`}><I size={15} aria-hidden /> {t}</button>
    ))}
  </div>
);

/** `modulo` undefined = módulos e aulas; null = aulas direto no curso. */
export function FolhaMontar({ curso, modulo, ja, noModulo, onFechar, onSalvar }: {
  curso: any; modulo?: Modulo | null; ja: { modulos: number; aulas: number }; noModulo: number; onFechar: () => void; onSalvar: (m: ModuloNovo[]) => Promise<void>;
}) {
  const p = palavras(curso.tipo), soAulas = modulo !== undefined, nomeGrupo = modulo ? modulo.nome : `Sem ${p.modulo}`;
  const [novos, setNovos] = useState<ModuloNovo[]>([]);
  const { indo, erro, rodar } = useAcao(() => {});
  const problema = problemaDe(novos, curso.tipo, ja), t = totalDe(novos), tem = t.aulas + t.modulos > 0;
  return (
    <Folha titulo={soAulas ? `Adicionar ${p.aulas}` : `Adicionar ${p.modulos} e ${p.aulas}`} ocupado={!!indo} onFechar={onFechar}
           rodape={<Salvar type="button" indo={!!indo} disabled={!tem || !!problema || !!indo} texto={tem ? `Adicionar ${textoTotal(novos, curso.tipo)}` : 'Adicionar'} onClick={() => rodar('salvar', () => onSalvar(novos))} />}>
      {soAulas && <p className="text-sm text-muted-foreground mb-3 break-words">Em {nomeGrupo}</p>}
      {!soAulas && !ja.aulas && Number(curso.progresso_pct) > 0 && <p className="text-sm text-muted-foreground mb-4 leading-relaxed">Hoje o progresso está em {Math.round(Number(curso.progresso_pct))}%, digitado por você. Com {p.aula === 'aula' ? 'as aulas' : 'os tópicos'}, ele passa a ser calculado pelo que estiver marcado.</p>}
      <MontarConteudo tipo={curso.tipo} modulo={soAulas ? { id: modulo?.id || null, nome: nomeGrupo } : undefined} jaTem={{ modulos: ja.modulos, aulas: noModulo }} onMudar={setNovos} />
      <Erro texto={problema || erro} />
    </Folha>
  );
}

export function FolhaAula({ a, tipo, modulos, irmas, loja, onFechar }: { a: Aula; tipo: string; modulos: Modulo[]; irmas: Aula[]; loja: LojaConteudo; onFechar: () => void }) {
  const p = palavras(tipo), { indo, erro, setErro, rodar } = useAcao(onFechar);
  const [titulo, setTitulo] = useState(a.titulo), [dur, setDur] = useState(a.duracao_min ? String(a.duracao_min) : ''), [mod, setMod] = useState(a.disciplina_id || '');
  function salvar(e: FormEvent) {
    e.preventDefault();
    const min = lerDuracao(dur);
    if (!titulo.trim()) { setErro(`Dê um nome pr${p.aula === 'aula' ? 'a aula' : 'o tópico'}.`); return; }
    if (min === undefined) { setErro('Não entendi a duração. Escreva os minutos, como 30, ou 1h20.'); return; }
    void rodar('salvar', () => loja.trocar(api.estudos.conteudo.editarAula(a.id, { titulo: titulo.trim(), duracao_min: min, disciplina_id: mod || null })));
  }
  return (
    <Folha titulo={`Editar ${p.aula}`} ocupado={!!indo} onFechar={onFechar} rodape={<>
      <Excluir indo={indo === 'apagar'} disabled={!!indo} onClick={() => rodar('apagar', () => loja.trocar(api.estudos.conteudo.apagarAula(a.id)))} />
      <Salvar type="submit" form="form-aula" indo={indo === 'salvar'} disabled={!!indo} texto="Salvar" />
    </>}>
      <form id="form-aula" onSubmit={salvar} className="space-y-4">
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
          <label className="block min-w-0"><Rotulo>Nome</Rotulo><input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} className={CAMPO} /></label>
          <label className="block"><Rotulo>Minutos</Rotulo><input value={dur} onChange={(e) => setDur(e.target.value.slice(0, 12))} placeholder="30" className={`${CAMPO} tabular text-center`} /></label>
        </div>
        {modulos.length > 0 && (
          <label className="block"><Rotulo>{maiuscula(p.modulo)}</Rotulo>
            <select value={mod} onChange={(e) => setMod(e.target.value)} className={CAMPO}>
              <option value="">Sem {p.modulo}</option>
              {modulos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select></label>
        )}
        {irmas.length > 1 && <Mover i={irmas.findIndex((x) => x.id === a.id)} total={irmas.length} indo={!!indo} onMover={(passo) => rodar('mover', () => loja.trocar(api.estudos.conteudo.mover({ curso_id: a.curso_id!, tipo: 'aula', id: a.id, passo })), false)} />}
      </form>
      <Erro texto={erro} />
    </Folha>
  );
}

export function FolhaModulo({ g, curso, modulos, loja, phone, onFechar }: { g: Grupo; curso: any; modulos: Modulo[]; loja: LojaConteudo; phone: string | null | undefined; onFechar: () => void }) {
  const p = palavras(curso.tipo), m = g.modulo, n = g.aulas.length, confirmar = useConfirmar();
  const { indo, erro, setErro, rodar } = useAcao(onFechar);
  const [nome, setNome] = useState(m?.nome || '');
  const faltam = g.aulas.filter((a) => !a.concluida_em).length;
  function salvar(e: FormEvent) {
    e.preventDefault();
    if (!m) return;
    if (!nome.trim()) { setErro(`Dê um nome pr${p.modulo === 'módulo' ? 'o módulo' : 'a disciplina'}.`); return; }
    if (nome.trim() === m.nome) { onFechar(); return; }
    void rodar('salvar', async () => { await api.estudos.disciplinas.editar(m.id, { nome: nome.trim() }); await loja.recarregar(); });
  }
  async function excluir() {
    if (!m) return;
    const descricao = `${n ? `${contar(n, p.aula, p.aulas)} ${n === 1 ? 'sai' : 'saem'} junto. ` : ''}O tempo de estudo já registrado continua no histórico.`;
    if (!(await confirmar({ titulo: `Excluir "${m.nome}"?`, mensagem: descricao, confirmar: 'Excluir', perigo: true }))) return;
    void rodar('apagar', async () => { await api.estudos.disciplinas.deletar(m.id, phone || ''); await loja.recarregar(); });
  }
  return (
    <Folha titulo={m ? `Editar ${p.modulo}` : `${maiuscula(p.aulas)} sem ${p.modulo}`} ocupado={!!indo} onFechar={onFechar} rodape={m && <>
      <Excluir indo={indo === 'apagar'} disabled={!!indo} onClick={excluir} />
      <Salvar type="submit" form="form-modulo" indo={indo === 'salvar'} disabled={!!indo} texto="Salvar" />
    </>}>
      <form id="form-modulo" onSubmit={salvar} className="space-y-4">
        {m && <label className="block"><Rotulo>Nome</Rotulo><input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} className={CAMPO} /></label>}
        {m && modulos.length > 1 && <Mover i={modulos.findIndex((x) => x.id === m.id)} total={modulos.length} indo={!!indo} onMover={(passo) => rodar('mover', () => loja.trocar(api.estudos.conteudo.mover({ curso_id: curso.id, tipo: 'modulo', id: m.id, passo })), false)} />}
        {n > 0 && (
          <div>
            <button type="button" disabled={!!indo} onClick={() => rodar('tudo', () => loja.trocar(api.estudos.conteudo.concluirModulo({ curso_id: curso.id, disciplina_id: m?.id || null, concluida: faltam > 0 })))}
                    className={`${BOTAO} w-full px-4 bg-muted/70 text-foreground font-semibold hover:bg-muted`}>{indo === 'tudo' ? <Girando /> : <Check size={15} aria-hidden />} {faltam ? 'Marcar' : 'Desmarcar'} {p.todas}</button>
            <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{faltam ? 'Pra quem já estava no meio do curso: não soma tempo de estudo.' : `O tempo somado ao marcar cada ${p.aula} também sai.`}</p>
          </div>
        )}
      </form>
      <Erro texto={erro} />
    </Folha>
  );
}
