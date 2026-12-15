'use client';

// ═════════════════════════════════════════════════════════════════════════
// Tarefas do Sora Grow.
//
// O que mudou e por quê (ago/2026):
//
// ⚠️ A ABA ESCONDIA DADO QUE JÁ EXISTIA. `data_vencimento`, `recorrente`,
// `frequencia_recorrencia` e `categoria` existem na tabela desde sempre — a IA
// do WhatsApp já preenchia categoria e prazo — mas o painel não tinha campo
// pra nenhum deles. Medido antes de mexer: 52 tarefas na base, TODAS com
// categoria e prazo nulos. Não era falta de recurso, era falta de porta.
//
// Estrutura da tela, de cima pra baixo, na ordem da pergunta que a pessoa faz:
//   1. "O que eu faço agora?"      → faixa HOJE (atrasadas + vencendo hoje)
//   2. "Onde isso se encaixa?"     → filtros de projeto (com progresso) e categoria
//   3. "Como está tudo?"           → Lista (por prazo) ou Quadro (kanban)
//
// A faixa Hoje só aparece quando tem algo — banda vazia todo dia treinaria a
// pessoa a ignorar aquele espaço.
// ═════════════════════════════════════════════════════════════════════════

import { useState, useCallback, useMemo, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import {
  Plus, Loader2, X, Check, Trash2, Tag, AlertCircle, FolderPlus,
  CalendarClock, Repeat, LayoutGrid, List as ListIcon, Flame,
  Plane, ShoppingCart, Briefcase, HeartPulse, GraduationCap,
  Home as HomeIcon, Phone, Wallet, CircleDashed, ArrowRight, Circle, Search, Clock,
  ListChecks, ChevronDown, Paperclip, SquareCheck, CalendarDays,
} from 'lucide-react';
import GrowHero from '@/components/grow/GrowHero';
import { casaBusca, compararHora, comHora } from '@/lib/tarefas';
import AnexosCompromisso, { enviarAnexo } from '@/components/agenda/AnexosCompromisso';
import Subtarefas, { DetalhesSub, MarcarSub } from '@/components/grow/Subtarefas';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { progressoDe, resumoDe, subtarefasDe, type Subtarefa } from '@/lib/subtarefas';
import { useHoje } from '@/lib/useHoje';
import { useRascunhosSub, useSubtarefas, type LojaSubtarefas } from '@/lib/useSubtarefas';
import { EtiquetaEvento, ModalTarefaDeEvento } from '@/components/grow/TarefaDeEvento';
import { ehDeEvento, itensDeEvento, quandoEvento, separarIds } from '@/lib/tarefasEvento';
import { BotaoMarcar, FolhaData, Rodape, type Aviso } from '@/components/grow/ReagendarTarefas';
import { alternarTodas, aplicarDesfazer, aplicarLote, diaDe, ehAtrasada, nTarefas, textoDoDesfazer, textoDoResultado, type Mudada } from '@/lib/tarefasLote';

const BRAND = 'hsl(var(--primary))';
const VISAO_KEY = 'sora-grow-tarefas-visao';
/** Valor de `filtroCat` que mostra só as tarefas criadas dentro de um compromisso. */
const DE_COMPROMISSO = '__compromisso';

const PRIORIDADES = [
  { v: 'urgente', l: 'Urgente', cor: '#ef4444', desc: 'Faça agora' },
  { v: 'alta',    l: 'Alta',    cor: '#f97316', desc: 'Hoje' },
  { v: 'media',   l: 'Média',   cor: '#eab308', desc: 'Esta semana' },
  { v: 'baixa',   l: 'Baixa',   cor: '#22c55e', desc: 'Quando der' },
];
const priDe = (v: string) => PRIORIDADES.find(p => p.v === v) || PRIORIDADES[2];
/** Cor da faixa lateral: a prioridade, ou a cor do compromisso dono da tarefa. */
const corDe = (t: any): string => ehDeEvento(t) ? t.evento.cor || '#7c3aed' : priDe(t.prioridade).cor;
/** Peso pra ordenar: urgente primeiro. */
const PESO_PRI: Record<string, number> = { urgente: 0, alta: 1, media: 2, baixa: 3 };

// As MESMAS 8 categorias que o classificador do WhatsApp usa
// (`CAT_TAREFA` em sora-backend/src/handlers/grow.js). Mexeu lá, mexa aqui —
// senão a tarefa criada pelo zap cai numa categoria que a tela não sabe pintar.
const CATEGORIAS = [
  { v: 'Viagem',     icon: Plane,          cor: '#0ea5e9' },
  { v: 'Compras',    icon: ShoppingCart,   cor: '#ec4899' },
  { v: 'Trabalho',   icon: Briefcase,      cor: '#6366f1' },
  { v: 'Saúde',      icon: HeartPulse,     cor: '#14b8a6' },
  { v: 'Estudos',    icon: GraduationCap,  cor: '#8b5cf6' },
  { v: 'Casa',       icon: HomeIcon,       cor: '#d97706' },
  { v: 'Contatos',   icon: Phone,          cor: '#f43f5e' },
  { v: 'Financeiro', icon: Wallet,         cor: '#16a34a' },
];
const catDe = (v?: string | null) => CATEGORIAS.find(c => c.v === v) || null;

const FREQUENCIAS = [
  { v: 'diaria',   l: 'Todo dia' },
  { v: 'semanal',  l: 'Toda semana' },
  { v: 'quinzenal',l: 'A cada 15 dias' },
  { v: 'mensal',   l: 'Todo mês' },
];
const freqDe = (v?: string | null) => FREQUENCIAS.find(f => f.v === v)?.l || 'Toda semana';

const COLUNAS: { v: 'a_fazer' | 'em_progresso' | 'concluida'; l: string; sub: string }[] = [
  { v: 'a_fazer',      l: 'A fazer',      sub: 'Aguardando' },
  { v: 'em_progresso', l: 'Em progresso', sub: 'Trabalhando' },
  { v: 'concluida',    l: 'Concluídas',   sub: 'Feito' },
];

// ── Datas ───────────────────────────────────────────────────────────────
// Sempre em fuso LOCAL. `toISOString()` é UTC: depois das 21h no Brasil ele já
// devolve o dia seguinte, e uma tarefa de hoje apareceria como "amanhã".
const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const diasAte = (iso: string) => {
  const a = new Date(hojeISO() + 'T12:00:00');
  const b = new Date(String(iso).slice(0, 10) + 'T12:00:00');
  return Math.round((b.getTime() - a.getTime()) / 86400000);
};
/** Rótulo humano do prazo. Atrasado NUNCA é só cor — vem escrito. */
function rotuloPrazo(iso: string) {
  const d = diasAte(iso);
  if (d < -1) return { txt: `atrasada há ${Math.abs(d)} dias`, tom: 'atraso' as const };
  if (d === -1) return { txt: 'atrasada 1 dia',                tom: 'atraso' as const };
  if (d === 0)  return { txt: 'vence hoje',                    tom: 'hoje'   as const };
  if (d === 1)  return { txt: 'amanhã',                        tom: 'perto'  as const };
  if (d <= 7)   return { txt: `em ${d} dias`,                  tom: 'perto'  as const };
  const dt = new Date(String(iso).slice(0, 10) + 'T12:00:00');
  return { txt: dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }), tom: 'longe' as const };
}
const TOM_COR = { atraso: '#ef4444', hoje: '#f97316', perto: '#eab308', longe: 'hsl(var(--muted-foreground))' };

export default function TarefasPage() {
  const { phone } = useAuth();
  const [novaOpen, setNovaOpen] = useState(false);
  const [editando, setEditando] = useState<any | null>(null);
  const [novoProjeto, setNovoProjeto] = useState(false);
  const [filtroProjeto, setFiltroProjeto] = useState<string | null>(null);
  const [filtroCat, setFiltroCat] = useState<string | null>(null);
  const [visao, setVisao] = useState<'lista' | 'quadro'>('lista');
  const [busca, setBusca] = useState('');
  const buscando = busca.trim().length > 0;

  // Visão preferida por aparelho. ⚠️ Lida DEPOIS da montagem: ler
  // localStorage no primeiro render dá hydration mismatch (o servidor não tem
  // localStorage). Sem valor salvo, o padrão vem da largura da tela — quadro
  // no desktop, lista no celular, onde 3 colunas empilhadas viram um rolo.
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(VISAO_KEY);
      if (salvo === 'lista' || salvo === 'quadro') { setVisao(salvo); return; }
    } catch { /* modo privado */ }
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) setVisao('quadro');
  }, []);
  const trocarVisao = (v: 'lista' | 'quadro') => {
    setVisao(v);
    try { localStorage.setItem(VISAO_KEY, v); } catch { /* noop */ }
  };

  // ── Dados via SWR: revisitar a tela é instantâneo (cache em memória). ──
  const { data: tData, mutate: mT } = useApi(phone ? `grow:tarefas-all:${phone}` : null, () => api.grow.tarefas.listar(phone));
  const { data: pData, mutate: mP } = useApi(phone ? `grow:projetos:${phone}` : null,    () => api.grow.projetos.listar(phone));

  const tarefas: any[]  = (tData as any) ?? [];
  const projetos: any[] = (pData as any) ?? [];
  const subs = useSubtarefas(phone);
  // As tarefas criadas dentro de um compromisso entram na mesma lista. Elas
  // seguem sendo subtarefas dele: marcar, editar e excluir vai em `subs`.
  const hoje = hojeISO();
  const deEvento = useMemo(() => itensDeEvento(subs.itens, subs.eventos, hoje), [subs.itens, subs.eventos, hoje]);
  const todas: any[] = useMemo(() => [...((tData as any) ?? []), ...deEvento], [tData, deEvento]);
  const [subAberta, setSubAberta] = useState<string | null>(null);
  const itemAberto = deEvento.find(x => x.id === subAberta) || null;
  // Sem tarefa própria, espera as de compromisso antes de dizer "nenhuma tarefa".
  const loading = tData === undefined || (tarefas.length === 0 && !subs.pronto);
  const confirmar = useConfirmar();

  const carregar = useCallback(() => Promise.all([mT(), mP()]), [mT, mP]);

  const tarefasFiltradas = useMemo(() => todas.filter(t =>
    (!filtroProjeto || t.projeto_id === filtroProjeto) &&
    (!filtroCat || (filtroCat === DE_COMPROMISSO ? ehDeEvento(t) : t.categoria === filtroCat)) &&
    // A busca também acha pelo nome de uma subtarefa.
    casaBusca(busca ? { ...t, tags: [...(t.tags || []), ...subtarefasDe(subs.itens, { tarefa_id: t.id }).map(s => s.titulo)] } : t, busca),
  ), [todas, filtroProjeto, filtroCat, busca, subs.itens]);

  // ── Faixa "Hoje": atrasadas + vencendo hoje, nunca concluídas ─────────
  // Ordena por atraso (mais velha primeiro) e depois por prioridade: o que
  // está parado há mais tempo é o que trava o resto.
  const agora = useMemo(() => tarefasFiltradas
    .filter(t => !t.concluida && t.data_vencimento && diasAte(t.data_vencimento) <= 0)
    .sort((a, b) => diasAte(a.data_vencimento) - diasAte(b.data_vencimento)
      || compararHora(a, b)
      || PESO_PRI[a.prioridade] - PESO_PRI[b.prioridade]),
  [tarefasFiltradas]);

  const porColuna = useMemo(() => {
    const m: any = { a_fazer: [], em_progresso: [], concluida: [] };
    tarefasFiltradas.forEach(t => {
      const col = t.concluida ? 'concluida' : (t.status_kanban || 'a_fazer');
      (m[col] || m.a_fazer).push(t);
    });
    // Dentro da coluna: quem tem prazo antes, e o mais urgente na frente.
    for (const k of Object.keys(m)) {
      m[k].sort((a: any, b: any) => {
        if (!!a.data_vencimento !== !!b.data_vencimento) return a.data_vencimento ? -1 : 1;
        if (a.data_vencimento && b.data_vencimento && a.data_vencimento !== b.data_vencimento)
          return a.data_vencimento < b.data_vencimento ? -1 : 1;
        return compararHora(a, b) || PESO_PRI[a.prioridade] - PESO_PRI[b.prioridade];
      });
    }
    return m;
  }, [tarefasFiltradas]);

  // ── Lista: agrupada por PRAZO, que é como a pessoa pensa o dia ────────
  const grupos = useMemo(() => {
    const abertas = tarefasFiltradas.filter(t => !t.concluida);
    const g: { chave: string; titulo: string; cor: string; itens: any[] }[] = [
      { chave: 'atraso',  titulo: 'Atrasadas',    cor: '#ef4444', itens: [] },
      { chave: 'hoje',    titulo: 'Hoje',         cor: '#f97316', itens: [] },
      { chave: 'semana',  titulo: 'Próximos 7 dias', cor: '#eab308', itens: [] },
      { chave: 'depois',  titulo: 'Mais pra frente', cor: BRAND,   itens: [] },
      { chave: 'semdata', titulo: 'Sem prazo',    cor: 'hsl(var(--muted-foreground))', itens: [] },
    ];
    const ix = Object.fromEntries(g.map((x, i) => [x.chave, i]));
    for (const t of abertas) {
      if (!t.data_vencimento) { g[ix.semdata].itens.push(t); continue; }
      const d = diasAte(t.data_vencimento);
      if (d < 0)      g[ix.atraso].itens.push(t);
      else if (d === 0) g[ix.hoje].itens.push(t);
      else if (d <= 7)  g[ix.semana].itens.push(t);
      else              g[ix.depois].itens.push(t);
    }
    // "Hoje" segue o relógio; nos outros grupos a prioridade continua mandando,
    // com dia e horário desempatando.
    const quando = (a: any, b: any) => String(a.data_vencimento || '').slice(0, 10).localeCompare(String(b.data_vencimento || '').slice(0, 10)) || compararHora(a, b);
    for (const x of g) x.itens.sort((a, b) => x.chave === 'hoje'
      ? compararHora(a, b) || PESO_PRI[a.prioridade] - PESO_PRI[b.prioridade]
      : PESO_PRI[a.prioridade] - PESO_PRI[b.prioridade] || quando(a, b));
    const feitas = tarefasFiltradas.filter(t => t.concluida);
    if (feitas.length) g.push({ chave: 'feitas', titulo: 'Concluídas', cor: '#22c55e', itens: feitas });
    return g.filter(x => x.itens.length);
  }, [tarefasFiltradas]);

  // Progresso por projeto — de graça visualmente e responde "quanto falta?".
  const progressoProjeto = useMemo(() => {
    const m: Record<string, { feitas: number; total: number }> = {};
    for (const t of tarefas) {
      if (!t.projeto_id) continue;
      const p = (m[t.projeto_id] = m[t.projeto_id] || { feitas: 0, total: 0 });
      p.total++; if (t.concluida) p.feitas++;
    }
    return m;
  }, [tarefas]);

  // Categorias que REALMENTE aparecem nas tarefas — filtro que oferece opção
  // vazia é filtro que devolve "nenhum resultado" e parece quebrado.
  const catsEmUso = useMemo(() => {
    const usadas = new Set(tarefas.map(t => t.categoria).filter(Boolean));
    return CATEGORIAS.filter(c => usadas.has(c.v));
  }, [tarefas]);

  // ── Mutações otimistas ────────────────────────────────────────────────
  const patchLocal = (id: string, patch: any) => (cur: any) =>
    (cur || []).map((x: any) => x.id === id ? { ...x, ...patch } : x);

  async function marcarDeEvento(t: any, concluida: boolean) {
    try { await subs.editar(t.sub, { concluida }); }
    catch (e: any) { alert(e?.message || 'Não consegui marcar agora. Tente de novo.'); }
  }

  async function moverTarefa(t: any, novaCol: string) {
    if (ehDeEvento(t)) return marcarDeEvento(t, novaCol === 'concluida');
    const patch = { status_kanban: novaCol, concluida: novaCol === 'concluida' };
    try {
      await mT(async () => { await api.grow.tarefas.editar(t.id, patch); return undefined; },
        { optimisticData: patchLocal(t.id, patch), rollbackOnError: true, populateCache: false, revalidate: false });
    } catch (e: any) { alert(e.message); }
  }

  /** Concluir/reabrir direto no card — o caminho curto pro gesto mais comum. */
  async function alternarConcluida(t: any) {
    const concluida = !t.concluida;
    if (ehDeEvento(t)) return marcarDeEvento(t, concluida);
    const patch = { concluida, status_kanban: concluida ? 'concluida' : 'a_fazer' };
    try {
      await mT(async () => { await api.grow.tarefas.editar(t.id, patch); return undefined; },
        { optimisticData: patchLocal(t.id, patch), rollbackOnError: true, populateCache: false, revalidate: false });
    } catch (e: any) { alert(e.message); }
  }

  async function deletarTarefa(t: any) {
    if (!phone) return;
    if (ehDeEvento(t)) {
      const arquivos = t.sub.anexos ? ' Os arquivos que não estão no Drive também serão excluídos.' : '';
      if (!(await confirmar({ titulo: 'Excluir esta tarefa?', mensagem: `“${t.titulo}” sai da lista e do compromisso “${t.evento.titulo}”.${arquivos}`, confirmar: 'Excluir', perigo: true }))) return;
      try { await subs.apagar(t.id); } catch (e: any) { alert(e?.message || 'Não consegui excluir agora. Tente de novo.'); }
      return;
    }
    const n = subtarefasDe(subs.itens, { tarefa_id: t.id }).length;
    const leva = [n ? (n === 1 ? 'a subtarefa dela' : `as ${n} subtarefas dela`) : '', subs.anexosTarefas[t.id] || subtarefasDe(subs.itens, { tarefa_id: t.id }).some(s => s.anexos) ? 'os arquivos que não estão no Drive' : ''].filter(Boolean).join(' e ');
    if (!(await confirmar({ titulo: 'Excluir esta tarefa?', mensagem: `“${t.titulo}” será excluída${leva ? `, com ${leva}` : ''}.`, confirmar: 'Excluir', perigo: true }))) return;
    try {
      await mT(async () => { await api.grow.tarefas.deletar(t.id, phone); return undefined; },
        { optimisticData: (cur: any) => (cur || []).filter((x: any) => x.id !== t.id),
          rollbackOnError: true, populateCache: false, revalidate: false });
    } catch (e: any) { alert(e.message); }
  }

  // Excluir projeto: as tarefas dele NÃO somem, só ficam sem projeto (on delete set null).
  async function deletarProjeto(p: any) {
    if (!phone) return;
    const n = progressoProjeto[p.id]?.total || 0;
    const aviso = n > 0
      ? `Excluir o projeto "${p.nome}"? As ${n} tarefas dele continuam, só ficam sem projeto.`
      : `Excluir o projeto "${p.nome}"?`;
    if (!confirm(aviso)) return;
    try {
      await api.grow.projetos.deletar(p.id, phone);
      setFiltroProjeto(null);
      await Promise.all([mP(), mT()]);
    } catch (e: any) { alert(e.message || 'Não foi possível excluir o projeto.'); }
  }

  // ── Reagendar várias de uma vez ───────────────────────────────────────
  // `marcadas = null` = fora da seleção. A escolha atravessa busca, filtro e
  // troca de visão: dá pra juntar tarefas de buscas diferentes, e a folha de
  // data mostra a lista inteira antes de mudar. Concluída ou apagada sai sozinha,
  // porque `selecionadas` é sempre recalculada a partir da lista viva.
  const [marcadas, setMarcadas] = useState<ReadonlySet<string> | null>(null);
  const [folha, setFolha] = useState<any[] | null>(null);
  const [aviso, setAviso] = useState<(Aviso & { some?: number }) | null>(null);
  const selecionadas = useMemo(() => marcadas ? todas.filter(t => !t.concluida && marcadas.has(t.id)) : [], [todas, marcadas]);
  const selecionando = marcadas !== null;
  const sairDaSelecao = useCallback(() => { setMarcadas(null); setFolha(null); }, []);
  const alternarMarca = useCallback((t: any) => setMarcadas(m => alternarTodas(m || new Set(), [t.id])), []);
  const marcarGrupo = (itens: any[]) => setMarcadas(m => alternarTodas(m || new Set(), itens.map(t => t.id)));
  const porPrazo = (l: any[]) => [...l].sort((a, b) => (diaDe(a) || '9').localeCompare(diaDe(b) || '9') || compararHora(a, b));
  const reagendarAtrasadas = () => {
    const l = agora.filter(t => ehAtrasada(t, hojeISO()));
    setMarcadas(new Set(l.map(t => t.id))); setFolha(porPrazo(l));
  };

  useEffect(() => {
    if (!selecionando || folha) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) sairDaSelecao();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [selecionando, folha, sairDaSelecao]);
  useEffect(() => {
    if (!aviso?.some) return;
    const t = setTimeout(() => setAviso(null), aviso.some);
    return () => clearTimeout(t);
  }, [aviso]);

  async function confirmarReagendar(data: string) {
    const r = await api.grow.tarefas.reagendar(separarIds(selecionadas), data);
    void mT((cur: any) => cur && aplicarLote(cur, r), { revalidate: true });
    void subs.mudarDatas(r.mudadas.filter(m => m.sub).map(m => ({ id: m.id, data: r.data })));
    if (r.faltaram) { // só acima de 100: a parte que falhou continua marcada
      const foram = new Set(r.mudadas.map(m => m.id));
      setMarcadas(m => new Set([...(m || [])].filter(id => !foram.has(id))));
      throw new Error(`${nTarefas(r.mudadas.length)} mudaram de dia, mas ${r.faltaram} não. Toque de novo para tentar as que faltam.`);
    }
    sairDaSelecao();
    setAviso({
      texto: textoDoResultado(r, hojeISO()), some: 12000,
      ...(r.mudadas.length ? { acao: { rotulo: 'Desfazer', fazer: () => void desfazerReagendar(data, r.mudadas) } } : {}),
    });
  }

  async function desfazerReagendar(para: string, mudadas: Mudada[]) {
    setAviso(a => a && { ...a, some: undefined, ocupado: true });
    try {
      const r = await api.grow.tarefas.desfazerReagendar(para, mudadas);
      void mT((cur: any) => cur && aplicarDesfazer(cur, mudadas, r), { revalidate: true });
      void subs.mudarDatas(mudadas.filter(m => m.sub && r.voltaram.includes(m.id)).map(m => ({ id: m.id, data: m.de })));
      setAviso({ texto: textoDoDesfazer(r), some: 6000 });
    } catch (e: any) {
      setAviso({ texto: e?.message || 'Não consegui desfazer agora.', erro: true, acao: { rotulo: 'Tentar de novo', fazer: () => void desfazerReagendar(para, mudadas) } });
    }
  }

  const abrirEdicao = (t: any) => { if (ehDeEvento(t)) { setSubAberta(t.id); return; } setEditando(t); setNovaOpen(true); };
  // `?abrir=<id>`: a subtarefa na Agenda leva direto à tarefa dela.
  useEffect(() => {
    if (tData === undefined) return;
    const id = new URLSearchParams(window.location.search).get('abrir');
    if (!id) return;
    window.history.replaceState(null, '', window.location.pathname);
    const t = (tData as any[]).find((x) => x.id === id);
    if (t) queueMicrotask(() => { setEditando(t); setNovaOpen(true); });
  }, [tData]);
  const temFiltro = !!filtroProjeto || !!filtroCat || buscando;
  const limparTudo = () => { setFiltroProjeto(null); setFiltroCat(null); setBusca(''); };

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-6">
      <GrowHero
        badge="Tarefas"
        titulo="Tarefas"
        subtitulo="Prazo, prioridade e projeto num lugar só. O que vence hoje aparece primeiro."
      >
        <button onClick={() => setNovoProjeto(true)}
                className="btn-ghost px-3 py-2 text-sm gap-2 inline-flex items-center">
          <FolderPlus size={14} /> Novo projeto
        </button>
        <button onClick={() => { setEditando(null); setNovaOpen(true); }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-primary hover:opacity-90 text-white text-sm font-bold shadow-lg shadow-primary/30">
          <Plus size={16} /> Nova tarefa
        </button>
      </GrowHero>

      {/* ══ FAIXA HOJE ══════════════════════════════════════════════════
          Só existe quando tem algo. Banda vazia todo dia ensina a ignorar
          aquele espaço — e aí ela não serve nem quando importa. */}
      {!loading && !buscando && agora.length > 0 && (
        <FaixaHoje itens={agora} onConcluir={alternarConcluida} onAbrir={abrirEdicao}
                   marcadas={marcadas} onMarcar={alternarMarca} onReagendar={reagendarAtrasadas} />
      )}

      {/* ══ BUSCA ═══════════════════════════════════════════════════════
          Só aparece quando há o que procurar. Procura em tudo (inclusive nas
          concluídas) e soma com os filtros de projeto e categoria. */}
      {!loading && todas.length > 0 && (
        <div role="search" className="relative">
          <Search size={16} aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            type="text" inputMode="search" enterKeyHint="search" value={busca}
            onChange={e => setBusca(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setBusca(''); }}
            aria-label="Buscar tarefa" placeholder="Buscar tarefa" autoComplete="off"
            className="input w-full text-base sm:text-sm" style={{ minHeight: 48, paddingLeft: 40, paddingRight: 48 }}
          />
          {busca && (
            <button type="button" onClick={() => setBusca('')} aria-label="Limpar busca"
              className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground">
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {/* ══ FILTROS ═════════════════════════════════════════════════════ */}
      {(projetos.length > 0 || catsEmUso.length > 0 || deEvento.length > 0) && (
        <div className="space-y-2.5 animate-fade-in" style={{ animationDelay: '60ms' }}>
          {projetos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <PillFiltro ativo={filtroProjeto === null} onClick={() => setFiltroProjeto(null)}>Todos</PillFiltro>
              {projetos.map(p => {
                const pr = progressoProjeto[p.id];
                return (
                  <PillFiltro key={p.id} ativo={filtroProjeto === p.id} cor={p.cor}
                              onClick={() => setFiltroProjeto(filtroProjeto === p.id ? null : p.id)}>
                    <span aria-hidden>{p.icone}</span> {p.nome}
                    {pr && pr.total > 0 && (
                      <span className="tabular opacity-70">{pr.feitas}/{pr.total}</span>
                    )}
                  </PillFiltro>
                );
              })}
            </div>
          )}
          {(catsEmUso.length > 0 || deEvento.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {deEvento.length > 0 && (
                <PillFiltro ativo={filtroCat === DE_COMPROMISSO} cor={BRAND}
                            onClick={() => setFiltroCat(filtroCat === DE_COMPROMISSO ? null : DE_COMPROMISSO)}>
                  <CalendarDays size={12} aria-hidden /> De compromissos
                </PillFiltro>
              )}
              {catsEmUso.map(c => {
                const Icone = c.icon;
                return (
                  <PillFiltro key={c.v} ativo={filtroCat === c.v} cor={c.cor}
                              onClick={() => setFiltroCat(filtroCat === c.v ? null : c.v)}>
                    <Icone size={12} /> {c.v}
                  </PillFiltro>
                );
              })}
            </div>
          )}
        </div>
      )}

      {filtroProjeto && projetos.find(p => p.id === filtroProjeto) && (
        <button type="button" onClick={() => deletarProjeto(projetos.find(p => p.id === filtroProjeto))}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 hover:underline min-h-[44px] -mt-2">
          <Trash2 size={13} aria-hidden /> Excluir este projeto
        </button>
      )}

      {/* Barra de progresso do projeto filtrado — some quando "Todos". */}
      {filtroProjeto && progressoProjeto[filtroProjeto]?.total > 0 && (
        <BarraProjeto
          projeto={projetos.find(p => p.id === filtroProjeto)}
          {...progressoProjeto[filtroProjeto]}
        />
      )}

      {/* ══ TROCA DE VISÃO ══════════════════════════════════════════════ */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {buscando ? (
            <><span className="tabular font-semibold text-foreground">{tarefasFiltradas.length}</span> {tarefasFiltradas.length === 1 ? 'tarefa encontrada' : 'tarefas encontradas'}</>
          ) : (
            <><span className="tabular font-semibold text-foreground">{tarefasFiltradas.filter(t => !t.concluida).length}</span> em aberto</>
          )}
          {temFiltro && <> · <button onClick={limparTudo}
                                    className="underline hover:text-foreground">{buscando ? 'limpar' : 'limpar filtro'}</button></>}
        </p>
        <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        {(selecionando || tarefasFiltradas.some(t => !t.concluida)) && (
          <button type="button" aria-pressed={selecionando}
                  onClick={() => { if (selecionando) sairDaSelecao(); else setMarcadas(new Set()); }}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl text-xs font-bold border transition-colors ${
                    selecionando ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/60 bg-card/60 text-muted-foreground hover:text-foreground'
                  }`}>
            {selecionando ? <X size={14} aria-hidden /> : <SquareCheck size={14} aria-hidden />} {selecionando ? 'Cancelar' : 'Selecionar'}
          </button>
        )}
        <div role="tablist" aria-label="Modo de visualização"
             className="inline-flex p-1 rounded-xl border border-border/60 bg-card/60 backdrop-blur-xl">
          {([['lista', ListIcon, 'Lista'], ['quadro', LayoutGrid, 'Quadro']] as const).map(([v, Icone, label]) => (
            <button key={v} role="tab" aria-selected={visao === v} onClick={() => trocarVisao(v)}
                    className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-xs font-bold transition-all ${
                      visao === v ? 'bg-primary text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}>
              <Icone size={13} /> {label}
            </button>
          ))}
        </div>
        </div>
      </div>

      {/* ══ CONTEÚDO ════════════════════════════════════════════════════ */}
      {loading ? (
        <Skeleton visao={visao} />
      ) : tarefasFiltradas.length === 0 ? (
        <Vazio temFiltro={temFiltro} busca={busca.trim()}
               onLimpar={limparTudo}
               onCriar={() => { setEditando(null); setNovaOpen(true); }}
               projeto={projetos.find(p => p.id === filtroProjeto)}
               onExcluirProjeto={deletarProjeto} />
      ) : visao === 'lista' ? (
        <div className="space-y-6">
          {grupos.map((g, gi) => (
            <section key={g.chave} className="animate-[slide-up_500ms_ease-out_both]"
                     style={{ animationDelay: `${gi * 50}ms` }}>
              <div className="flex items-center gap-2 mb-2.5 px-1">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: g.cor }} aria-hidden />
                <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: g.cor }}>{g.titulo}</h2>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground tabular">
                  {g.itens.length}
                </span>
                {selecionando && g.chave !== 'feitas' && <MarcarTodas itens={g.itens} marcadas={marcadas} onClick={marcarGrupo} nome={g.titulo} />}
              </div>
              <div className="space-y-2">
                {g.itens.map((t, i) => (
                  <CardTarefa key={t.id} t={t} i={i} modo="lista" loja={subs}
                              onConcluir={alternarConcluida} onAbrir={abrirEdicao}
                              onDeletar={deletarTarefa} onMover={moverTarefa}
                              marcadas={marcadas} onMarcar={alternarMarca} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        // ⚠️ No celular o quadro ROLA NA HORIZONTAL com snap, em vez de
        // empilhar as 3 colunas — empilhado, chegar em "Concluídas" exige
        // rolar a lista inteira duas vezes. `snap-x` faz cada coluna parar
        // certinho, e a coluna a 85vw deixa a próxima aparecendo na borda,
        // que é o que sinaliza "tem mais pro lado".
        <div className="flex lg:grid lg:grid-cols-3 gap-4 overflow-x-auto lg:overflow-visible
                        snap-x snap-mandatory scrollbar-none -mx-1 px-1 pb-2">
          {COLUNAS.map((col, ci) => (
            <div key={col.v}
                 className="snap-start shrink-0 w-[85vw] sm:w-[60vw] lg:w-auto rounded-3xl border border-border/40 backdrop-blur-xl p-4 min-h-[260px] animate-[slide-up_500ms_ease-out_both]"
                 style={{ background: 'hsl(var(--bg-card) / 0.5)', animationDelay: `${ci * 60}ms` }}>
              <div className="flex items-center justify-between mb-3 px-1">
                <div>
                  <h2 className="text-sm font-bold text-foreground">{col.l}</h2>
                  <p className="text-[10px] text-muted-foreground">{col.sub}</p>
                </div>
                <div className="flex items-center gap-2">
                  {selecionando && col.v !== 'concluida' && porColuna[col.v]?.length > 0 && <MarcarTodas itens={porColuna[col.v]} marcadas={marcadas} onClick={marcarGrupo} nome={col.l} />}
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground tabular">
                    {porColuna[col.v]?.length || 0}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                {porColuna[col.v]?.length === 0 ? (
                  <p className="text-center py-8 text-xs text-muted-foreground">Nada aqui.</p>
                ) : porColuna[col.v].map((t: any, i: number) => (
                  <CardTarefa key={t.id} t={t} i={i} modo="quadro" colunaAtual={col.v} loja={subs}
                              onConcluir={alternarConcluida} onAbrir={abrirEdicao}
                              onDeletar={deletarTarefa} onMover={moverTarefa}
                              marcadas={marcadas} onMarcar={alternarMarca} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {novaOpen && phone && (
        <ModalTarefa
          phone={phone} tarefa={editando} projetos={projetos} loja={subs}
          onClose={() => { setNovaOpen(false); setEditando(null); }}
          onSuccess={() => { carregar(); setNovaOpen(false); setEditando(null); }}
        />
      )}
      {novoProjeto && phone && (
        <ModalProjeto phone={phone} onClose={() => setNovoProjeto(false)}
                      onSuccess={() => { carregar(); setNovoProjeto(false); }} />
      )}

      {(selecionando || aviso) && (
        <Rodape aviso={aviso} onFecharAviso={() => setAviso(null)}
                selecao={selecionando ? { total: selecionadas.length, onSair: sairDaSelecao, onReagendar: () => setFolha(porPrazo(selecionadas)) } : null} />
      )}
      {folha && (
        <FolhaData itens={folha} marcadas={marcadas || new Set()} hoje={hojeISO()}
                   prazoDe={t => {
                     if (ehDeEvento(t)) {
                       const p = t.diaDoEvento ? null : rotuloPrazo(t.data_vencimento!);
                       return { txt: `${p ? comHora(p.txt, t.hora) : 'sem data'}, de ${t.evento.titulo} (${quandoEvento(t.evento, hoje)})`, cor: p ? TOM_COR[p.tom] : 'hsl(var(--muted-foreground))' };
                     }
                     if (!t.data_vencimento) return null; const p = rotuloPrazo(t.data_vencimento); return { txt: comHora(p.txt, t.hora), cor: TOM_COR[p.tom] }; }}
                   temSubtarefaComData={selecionadas.some(t => subtarefasDe(subs.itens, { tarefa_id: t.id }).some(x => !x.concluida && x.data))}
                   onAlternar={alternarMarca} onConfirmar={confirmarReagendar} onFechar={() => setFolha(null)} />
      )}
      {itemAberto && <ModalTarefaDeEvento item={itemAberto} loja={subs} hoje={hoje} onFechar={() => setSubAberta(null)} />}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   FAIXA HOJE — a resposta pra "o que eu faço agora?"
   ═══════════════════════════════════════════════════════════════════════ */
function FaixaHoje({ itens, onConcluir, onAbrir, marcadas, onMarcar, onReagendar }: any) {
  const selecionando = !!marcadas;
  const atrasadas = itens.filter((t: any) => diasAte(t.data_vencimento) < 0).length;
  const cor = atrasadas > 0 ? '#ef4444' : '#f97316';

  return (
    <section
      className="relative overflow-hidden rounded-3xl border backdrop-blur-xl p-5 animate-[slide-up_500ms_ease-out_both]"
      style={{ background: 'hsl(var(--bg-card) / 0.5)', borderColor: `color-mix(in srgb, ${cor} 35%, transparent)` }}
      aria-label="Tarefas para agora"
    >
      <div aria-hidden className="absolute inset-0 pointer-events-none"
           style={{ background: `radial-gradient(circle at top right, color-mix(in srgb, ${cor} 20%, transparent) 0%, transparent 70%)` }} />
      <div className="relative">
        <div className="flex items-center gap-2 mb-3.5">
          <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: `color-mix(in srgb, ${cor} 15%, transparent)` }}>
            <Flame size={16} style={{ color: cor }} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-foreground leading-tight">Pra agora</h2>
            {/* Ícone + texto, nunca só a cor: quem não distingue vermelho de
                laranja precisa ler quantas estão atrasadas. */}
            <p className="text-[11px] text-muted-foreground leading-tight">
              {atrasadas > 0
                ? <><span className="font-bold" style={{ color: cor }}>{atrasadas} atrasada{atrasadas > 1 ? 's' : ''}</span>
                    {itens.length > atrasadas && <> · {itens.length - atrasadas} vencendo hoje</>}</>
                : <>{itens.length} vencendo hoje</>}
            </p>
          </div>
          {atrasadas > 0 && (
            <button type="button" onClick={onReagendar} aria-label={atrasadas === 1 ? 'Reagendar a tarefa atrasada' : `Reagendar as ${atrasadas} tarefas atrasadas`}
                    className={`ml-auto min-h-11 px-3 inline-flex items-center gap-1.5 rounded-xl border border-border/60 bg-card/60 text-xs font-bold text-foreground hover:border-primary/50 flex-shrink-0 ${selecionando ? 'invisible' : ''}`}>
              <CalendarClock size={14} aria-hidden /> Reagendar
            </button>
          )}
        </div>

        <ul className="space-y-1.5">
          {itens.slice(0, 5).map((t: any) => {
            const pri = priDe(t.prioridade);
            const pz = rotuloPrazo(t.data_vencimento);
            return (
              <li key={t.id} onClick={selecionando ? () => onMarcar(t) : undefined}
                  className={`flex items-center gap-2.5 rounded-2xl bg-card/60 border pl-1 pr-3 py-1 ${selecionando ? 'cursor-pointer select-none' : ''} ${marcadas?.has(t.id) ? 'border-primary' : 'border-border/40'}`}>
                {selecionando ? <BotaoMarcar marcada={marcadas.has(t.id)} titulo={t.titulo} /> : <BotaoConcluir t={t} onConcluir={onConcluir} />}
                <button onClick={selecionando ? undefined : () => onAbrir(t)} tabIndex={selecionando ? -1 : undefined} className="flex-1 min-w-0 text-left py-1.5">
                  <p className="text-sm font-medium text-foreground truncate">{t.titulo}</p>
                  <p className="text-[11px] flex items-center gap-1.5 mt-0.5" style={{ color: TOM_COR[pz.tom] }}>
                    <CalendarClock size={10} className="flex-shrink-0" /> <span className="flex-shrink-0">{ehDeEvento(t) && t.diaDoEvento ? 'compromisso hoje' : comHora(pz.txt, t.hora)}</span>
                    <span className="text-muted-foreground truncate">· {ehDeEvento(t) ? t.evento.titulo : pri.l}</span>
                  </p>
                </button>
                <ArrowRight size={13} className="text-muted-foreground/50 flex-shrink-0" aria-hidden />
              </li>
            );
          })}
        </ul>
        {itens.length > 5 && (
          <p className="text-[11px] text-muted-foreground mt-2.5 px-1">
            + {itens.length - 5} na lista abaixo
          </p>
        )}
      </div>
    </section>
  );
}

/** Alvo de 44px de propósito: é o gesto mais repetido da tela. */
function BotaoConcluir({ t, onConcluir }: any) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onConcluir(t); }}
      role="checkbox" aria-checked={!!t.concluida}
      aria-label={t.concluida ? `Reabrir ${t.titulo}` : `Concluir ${t.titulo}`}
      className="w-11 h-11 flex items-center justify-center flex-shrink-0 rounded-xl hover:bg-muted/60 transition-colors active:scale-90"
    >
      <span className={`w-5 h-5 rounded-full flex items-center justify-center transition-all ${
        t.concluida ? 'bg-emerald-500' : 'border-2 border-muted-foreground/40'
      }`}>
        {t.concluida && <Check size={12} className="text-white" strokeWidth={3} />}
      </span>
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   CARD DE TAREFA
   ═══════════════════════════════════════════════════════════════════════ */
/** "Selecionar todas" do grupo; com todas marcadas, vira "Desmarcar". */
function MarcarTodas({ itens, marcadas, onClick, nome }: { itens: any[]; marcadas: ReadonlySet<string> | null; onClick: (itens: any[]) => void; nome: string }) {
  const todas = itens.every(t => marcadas?.has(t.id));
  return (
    <button type="button" onClick={() => onClick(itens)} aria-label={`${todas ? 'Desmarcar' : 'Selecionar'} todas: ${nome}`}
            className="ml-auto min-h-11 -my-3 px-2 rounded-lg text-xs font-bold text-primary hover:underline">
      {todas ? 'Desmarcar' : 'Selecionar todas'}
    </button>
  );
}

function CardTarefa({ t, i, modo, colunaAtual, loja, onConcluir, onAbrir, onDeletar, onMover, marcadas, onMarcar }: any) {
  // Na seleção o cartão INTEIRO alterna, e só ele tem onClick: os de dentro
  // (caixinha, título) sobem até aqui. O resto fica `inert`, sem mudar de
  // tamanho, pra lista não pular embaixo do dedo. Concluída não se seleciona.
  const selecionando = !!marcadas;
  const podeMarcar = selecionando && !t.concluida;
  const marcada = podeMarcar && marcadas.has(t.id);
  const cor = corDe(t);
  const evento = ehDeEvento(t) ? t.evento : null;
  const cat = catDe(t.categoria);
  // O dia que veio do compromisso já está na etiqueta dele: não vira prazo da tarefa.
  const pz = t.data_vencimento && !t.diaDoEvento ? rotuloPrazo(t.data_vencimento) : null;
  const atrasada = !t.concluida && pz?.tom === 'atraso';
  const IconeCat = cat?.icon;
  const arquivos = (evento ? t.sub.anexos : (loja as LojaSubtarefas).anexosTarefas[t.id]) || 0;

  return (
    <div
      onClick={podeMarcar ? () => onMarcar(t) : undefined}
      inert={selecionando && !podeMarcar}
      className={`group relative overflow-hidden rounded-2xl border backdrop-blur-xl transition-all
                 hover:border-primary/40 animate-[slide-up_400ms_ease-out_both] ${podeMarcar ? 'cursor-pointer select-none' : ''}`}
      style={{
        background: 'hsl(var(--bg-card) / 0.5)',
        // A prioridade vira o clima do card, não só um pontinho. Atrasada
        // rouba o clima pra vermelho — é a informação mais urgente ali.
        borderColor: marcada ? BRAND : atrasada ? 'color-mix(in srgb, #ef4444 45%, transparent)' : 'hsl(var(--border) / 0.5)',
        animationDelay: `${Math.min(i * 35, 280)}ms`,
      }}
    >
      <div aria-hidden className="absolute inset-0 pointer-events-none"
           style={{ background: `radial-gradient(circle at top right, color-mix(in srgb, ${atrasada ? '#ef4444' : cor} 14%, transparent) 0%, transparent 70%)` }} />
      {/* Faixa de prioridade na lateral: legível de longe sem depender de ler. */}
      <span aria-hidden className="absolute left-0 top-0 bottom-0 w-1" style={{ background: cor }} />

      {/* O apagado vai aqui dentro: a animação de entrada prende a opacidade do cartão. */}
      <div className={`relative flex items-start gap-1 pl-1 pr-2 py-1 ${selecionando && !podeMarcar ? 'opacity-50' : ''}`}>
        {podeMarcar ? <BotaoMarcar marcada={marcada} titulo={t.titulo} /> : <BotaoConcluir t={t} onConcluir={onConcluir} />}

        <button onClick={selecionando ? undefined : () => onAbrir(t)} tabIndex={selecionando ? -1 : undefined} className="flex-1 min-w-0 text-left py-2 pr-1">
          <p className={`text-sm font-medium leading-snug ${t.concluida ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
            {t.titulo}
          </p>

          {/* Metadados: só o que existe. Linha vazia de chip é ruído.
              ⚠️ `!!` OBRIGATÓRIO no fim da condição. Sem ele, uma tarefa sem
              prazo, categoria, projeto e recorrência caía em `t.tags?.length`,
              que numa lista VAZIA vale `0` — e o `&&` devolvia esse `0`, que o
              React IMPRIME como texto. Era o "0" solto que aparecia embaixo do
              título das tarefas sem nenhum chip (as com tag não mostravam,
              porque aí o length era 1 e virava true). */}
          {!!(pz || cat || t.projetos || t.recorrente || t.tags?.length || arquivos || evento) && (
            <div className="flex items-center gap-1.5 gap-y-1 mt-1.5 flex-wrap">
              {pz && !t.concluida && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md"
                      style={{ color: TOM_COR[pz.tom], background: `color-mix(in srgb, ${TOM_COR[pz.tom]} 12%, transparent)` }}>
                  <CalendarClock size={9} /> {comHora(pz.txt, t.hora)}
                </span>
              )}
              {t.recorrente && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                  <Repeat size={9} /> {freqDe(t.frequencia_recorrencia)}
                </span>
              )}
              {cat && IconeCat && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md"
                      style={{ color: cat.cor, background: `color-mix(in srgb, ${cat.cor} 12%, transparent)` }}>
                  <IconeCat size={9} /> {cat.v}
                </span>
              )}
              {t.projetos && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md"
                      style={{ background: `color-mix(in srgb, ${t.projetos.cor} 13%, transparent)`, color: t.projetos.cor }}>
                  <span aria-hidden>{t.projetos.icone}</span> {t.projetos.nome}
                </span>
              )}
              {arquivos > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                  <Paperclip size={9} /> {arquivos} {arquivos === 1 ? 'arquivo' : 'arquivos'}
                </span>
              )}
              {evento && <EtiquetaEvento evento={evento} hoje={hojeISO()} />}
              {!evento && t.tags?.map((tag: string, k: number) => (
                <span key={k} className="text-[10px] text-muted-foreground inline-flex items-center gap-0.5">
                  <Tag size={8} /> {tag}
                </span>
              ))}
            </div>
          )}
        </button>

        {/* ⚠️ `lg:opacity-0` e não `opacity-0`: no celular não existe hover, e
            o botão ficaria invisível pra sempre. */}
        <button onClick={(e) => { e.stopPropagation(); onDeletar(t); }}
                aria-label={`Excluir ${t.titulo}`}
                className={`w-11 h-11 flex items-center justify-center flex-shrink-0 rounded-xl
                           lg:opacity-0 lg:group-hover:opacity-100 transition-opacity
                           hover:bg-red-500/10 active:scale-90 ${selecionando ? 'invisible' : ''}`}>
          <Trash2 size={13} className="text-red-500" />
        </button>
      </div>

      <div inert={selecionando} className={selecionando ? 'opacity-50' : ''}>
      <SubtarefasDoCard t={t} loja={loja} onAbrir={onAbrir} />

      {/* Mover entre colunas — só no quadro, onde a coluna é o assunto. Na
          lista o agrupamento é por PRAZO, e um botão "> A fazer" ali seria
          uma ação sem contexto visível. */}
      {modo === 'quadro' && (
        <div className="relative flex items-center gap-1 px-3 pb-2 pl-12">
          {COLUNAS.filter(c => c.v !== colunaAtual && !(evento && c.v === 'em_progresso')).map(c => (
            <button key={c.v} onClick={(e) => { e.stopPropagation(); onMover(t, c.v); }}
                    className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-muted/50 hover:bg-primary/10
                               text-muted-foreground hover:text-primary transition-colors inline-flex items-center gap-1">
              <ArrowRight size={9} /> {c.l}
            </button>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}

/** "2 de 5 subtarefas": abre a lista no próprio card, pra marcar sem entrar. */
function SubtarefasDoCard({ t, loja, onAbrir }: { t: any; loja: LojaSubtarefas; onAbrir: (t: any) => void }) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState('');
  const hoje = useHoje();
  const lista = subtarefasDe(loja.itens, { tarefa_id: t.id });
  if (!lista.length) return null;
  const p = progressoDe(lista, hoje);
  const marcar = (s: Subtarefa) => loja.editar(s, { concluida: !s.concluida }).then(() => setErro(''), (e) => setErro(e?.message || 'Não consegui marcar agora.'));
  return (
    <div className="relative pl-12 pr-2 pb-1.5 -mt-1">
      <button type="button" onClick={() => setAberto(v => !v)} aria-expanded={aberto}
              className="min-h-11 max-w-full inline-flex items-center gap-2 pr-2 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground">
        <ListChecks size={14} aria-hidden className={p.tudo ? 'text-emerald-600 dark:text-emerald-400' : ''} />
        <span className="tabular">{resumoDe(p)}</span>
        {p.atrasadas > 0 && !t.concluida && <span className="text-red-600 dark:text-red-400">{p.atrasadas === 1 ? '1 atrasada' : `${p.atrasadas} atrasadas`}</span>}
        <ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${aberto ? 'rotate-180' : ''}`} />
      </button>
      {aberto && (
        <ul className="-ml-3 animate-fade-in">
          {lista.map(s => (
            <li key={s.id} className="flex items-start">
              <MarcarSub feita={s.concluida} nome={`${s.concluida ? 'Reabrir' : 'Concluir'} ${s.titulo}`} onClick={() => void marcar(s)} />
              <button type="button" onClick={() => onAbrir(t)} className="flex-1 min-w-0 min-h-11 py-2 text-left">
                <span className={`block text-sm leading-snug break-words ${s.concluida ? 'line-through text-muted-foreground' : 'text-foreground'}`}>{s.titulo}</span>
                <DetalhesSub s={s} hoje={hoje} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {erro && <p role="alert" className="pb-2 text-xs text-red-600 dark:text-red-400">{erro}</p>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Peças menores
   ═══════════════════════════════════════════════════════════════════════ */
function PillFiltro({ ativo, cor, onClick, children }: any) {
  return (
    <button onClick={onClick} aria-pressed={ativo}
      className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-semibold transition-all ${
        ativo ? 'text-white shadow-sm' : 'bg-muted/50 hover:bg-muted text-muted-foreground'
      }`}
      style={ativo ? { background: cor || BRAND } : (cor ? { color: cor } : undefined)}>
      {children}
    </button>
  );
}

function BarraProjeto({ projeto, feitas, total }: any) {
  if (!projeto) return null;
  const pct = Math.round((feitas / total) * 100);
  return (
    <div className="rounded-2xl border border-border/40 backdrop-blur-xl p-4 animate-fade-in"
         style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-bold text-foreground inline-flex items-center gap-1.5">
          <span aria-hidden>{projeto.icone}</span> {projeto.nome}
        </p>
        <p className="text-xs font-bold tabular" style={{ color: projeto.cor }}>
          {feitas}/{total} · {pct}%
        </p>
      </div>
      <div className="h-2 rounded-full bg-muted/60 overflow-hidden"
           role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
           aria-label={`Progresso do projeto ${projeto.nome}`}>
        <div className="h-full rounded-full transition-all duration-500"
             style={{ width: `${pct}%`, background: projeto.cor }} />
      </div>
    </div>
  );
}

function Skeleton({ visao }: { visao: 'lista' | 'quadro' }) {
  if (visao === 'lista') {
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} className="h-16 rounded-2xl bg-muted/40 animate-pulse" />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {[0, 1, 2].map(c => (
        <div key={c} className="rounded-3xl border border-border/40 p-4 min-h-[260px] space-y-3 animate-pulse"
             style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
          <div className="h-5 w-24 rounded bg-muted/50" />
          {[0, 1, 2].map(i => <div key={i} className="h-16 rounded-2xl bg-muted/40" />)}
        </div>
      ))}
    </div>
  );
}

function Vazio({ temFiltro, busca, onLimpar, onCriar, projeto, onExcluirProjeto }: any) {
  return (
    <div className="rounded-3xl border border-border/40 backdrop-blur-xl p-10 text-center"
         style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      <CircleDashed size={28} className="mx-auto text-muted-foreground/50 mb-3" />
      <p className="text-sm font-semibold text-foreground">
        {busca ? <>Nenhuma tarefa com “{busca}”.</> : temFiltro ? 'Nada com esse filtro.' : 'Nenhuma tarefa por aqui.'}
      </p>
      <p className="text-xs text-muted-foreground mt-1 max-w-xs mx-auto">
        {busca ? 'Confira a escrita ou tente uma palavra só.' : temFiltro
          ? 'Tente outro projeto ou categoria.'
          : 'Crie aqui ou mande pela Sora no WhatsApp: “lembra de comprar as passagens”.'}
      </p>
      <button onClick={temFiltro ? onLimpar : onCriar}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-primary text-white text-sm font-bold">
        {busca ? <>Limpar busca</> : temFiltro ? <>Limpar filtro</> : <><Plus size={15} /> Nova tarefa</>}
      </button>
      {/* Projeto sem tarefas é onde a pessoa para: o botão tem de estar aqui. */}
      {projeto && !busca && (
        <div>
          <button type="button" onClick={() => onExcluirProjeto(projeto)}
                  className="mt-2 inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-2xl border border-red-500/40 text-red-500 text-sm font-semibold hover:bg-red-500/10">
            <Trash2 size={14} aria-hidden /> Excluir o projeto {projeto.nome}
          </button>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   MODAL DE TAREFA
   ═══════════════════════════════════════════════════════════════════════ */
function ModalTarefa({ phone, tarefa, projetos, loja, onClose: fechar, onSuccess }: any) {
  const ed = !!tarefa;
  // Criou, mas uma subtarefa ou um arquivo falhou: tentar de novo não pode criar
  // a tarefa em dobro, e fechar tem de atualizar a lista.
  const [salva, setSalva] = useState<any>(tarefa || null);
  const rascunhos = useRascunhosSub(loja);
  const [novos, setNovos] = useState<File[]>([]);
  const onClose = () => { if (loading) return; if (salva !== (tarefa || null)) onSuccess(); else fechar(); };
  const [titulo, setTitulo] = useState(tarefa?.titulo || '');
  const [descricao, setDescricao] = useState(tarefa?.descricao || '');
  const [prioridade, setPrioridade] = useState(tarefa?.prioridade || 'media');
  const [projetoId, setProjetoId] = useState(tarefa?.projeto_id || '');
  const [categoria, setCategoria] = useState<string>(tarefa?.categoria || '');
  const [prazo, setPrazo] = useState<string>((tarefa?.data_vencimento || '').slice(0, 10));
  const [hora, setHora] = useState<string>(tarefa?.hora || '');
  const [recorrente, setRecorrente] = useState<boolean>(!!tarefa?.recorrente);
  const [frequencia, setFrequencia] = useState<string>(tarefa?.frequencia_recorrencia || 'semanal');
  const [tagsStr, setTagsStr] = useState((tarefa?.tags || []).join(', '));
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');

  async function salvar() {
    setErro('');
    if (!titulo.trim()) { setErro('Dê um título pra tarefa — é como ela vai aparecer na lista.'); return; }
    setLoading(true);
    const tags = tagsStr.split(',').map((t: string) => t.trim()).filter(Boolean);
    const corpo = {
      titulo: titulo.trim(), descricao, prioridade,
      projeto_id: projetoId || null,
      categoria: categoria || null,
      data_vencimento: prazo || null,
      hora: prazo && hora ? hora : null,
      recorrente,
      frequencia_recorrencia: recorrente ? frequencia : null,
      tags,
    };
    try {
      const t: any = salva ? await api.grow.tarefas.editar(salva.id, corpo) : await api.grow.tarefas.criar({ phone, ...corpo });
      if (!salva) setSalva(t);
      const jaSalvou = salva ? '' : 'A tarefa foi criada, mas ';
      try { await rascunhos.gravar({ tarefa_id: t.id }); }
      catch (e: any) { setErro(`${jaSalvou}${jaSalvou ? 'não' : 'Não'} consegui salvar as subtarefas. ${e.message || ''}`.trim()); return; }
      let falta = novos;
      for (const arq of novos) {
        try { const l = await enviarAnexo(t.id, arq, 'tarefa'); loja.contarAnexos('tarefa', t.id, l.length); falta = falta.filter(f => f !== arq); setNovos(falta); }
        catch (e: any) { setErro(`A tarefa foi criada, mas não consegui anexar ${arq.name}. ${e.message || ''}`.trim()); return; }
      }
      onSuccess();
    } catch (e: any) { setErro(e.message); } finally { setLoading(false); }
  }

  const atalhoPrazo = (dias: number | null) => {
    if (dias === null) { setPrazo(''); setHora(''); return; }
    const d = new Date(); d.setDate(d.getDate() + dias);
    setPrazo(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full md:max-w-md bg-card rounded-t-3xl md:rounded-3xl shadow-2xl border border-border max-h-[92vh] overflow-y-auto animate-fade-in"
           onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-border bg-card">
          <h2 className="text-base font-bold text-foreground">{ed ? 'Editar tarefa' : 'Nova tarefa'}</h2>
          <button onClick={onClose} aria-label="Fechar" className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-muted"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-5">
          <Campo label="Título">
            <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="O que precisa fazer?" className="input" autoFocus />
          </Campo>

          <Campo label="Descrição" opcional>
            <textarea value={descricao} onChange={e => setDescricao(e.target.value)} rows={2} placeholder="Detalhes…" className="input" />
          </Campo>

          <Subtarefas loja={loja} dono={salva ? { tarefa_id: salva.id } : null} rascunhos={rascunhos} nomeDono="tarefa" ocupado={loading} />

          {/* ── PRAZO — o campo que faltava e por isso ninguém usava ──── */}
          <Campo label="Prazo" opcional>
            {/* Atalhos primeiro: "hoje/amanhã/semana" cobre quase todo caso e
                evita abrir o seletor de data pra escolher amanhã. */}
            <div className="flex flex-wrap gap-1.5 mb-2">
              {([['Hoje', 0], ['Amanhã', 1], ['Em 7 dias', 7]] as const).map(([l, d]) => (
                <button key={l} type="button" onClick={() => atalhoPrazo(d)}
                        className="px-3 h-9 rounded-xl text-xs font-semibold bg-muted/50 hover:bg-primary/10 hover:text-primary transition-colors">
                  {l}
                </button>
              ))}
              {prazo && (
                <button type="button" onClick={() => atalhoPrazo(null)}
                        className="px-3 h-9 rounded-xl text-xs font-semibold text-muted-foreground hover:text-red-500 transition-colors inline-flex items-center gap-1">
                  <X size={12} /> Sem prazo
                </button>
              )}
            </div>
            <input type="date" value={prazo} aria-label="Data do prazo"
                   onChange={e => { setPrazo(e.target.value); if (!e.target.value) setHora(''); }} className="input" />
            {prazo && (
              <p className="text-[11px] mt-1.5 inline-flex items-center gap-1" style={{ color: TOM_COR[rotuloPrazo(prazo).tom] }}>
                <CalendarClock size={11} /> {comHora(rotuloPrazo(prazo).txt, hora)} · aparece na Agenda
              </p>
            )}
          </Campo>

          {/* ── HORÁRIO — opcional. Escolher a hora sem data vale pra hoje. ── */}
          <Campo label="Horário" opcional>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Clock size={15} aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input type="time" value={hora} aria-label="Horário da tarefa"
                       onChange={e => { setHora(e.target.value); if (e.target.value && !prazo) atalhoPrazo(0); }}
                       className="input w-full" style={{ minHeight: 44, paddingLeft: 40 }} />
              </div>
              {hora && (
                <button type="button" onClick={() => setHora('')}
                        className="px-3 h-11 rounded-xl text-xs font-semibold text-muted-foreground hover:text-red-500 inline-flex items-center gap-1 flex-shrink-0">
                  <X size={12} /> Sem horário
                </button>
              )}
            </div>
            {!hora && <p className="text-[11px] text-muted-foreground mt-1.5">Deixe em branco se a tarefa não tem hora marcada.</p>}
          </Campo>

          {/* ── RECORRÊNCIA ─────────────────────────────────────────── */}
          <div>
            <button type="button" onClick={() => setRecorrente(v => !v)}
                    role="switch" aria-checked={recorrente}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border transition-colors text-left ${
                      recorrente ? 'bg-primary/10 border-primary/40' : 'bg-muted/30 border-border hover:bg-muted/50'
                    }`} style={{ minHeight: 44 }}>
              <span className={`w-9 h-5 rounded-full flex items-center px-0.5 transition-colors flex-shrink-0 ${
                recorrente ? 'bg-primary justify-end' : 'bg-muted-foreground/30 justify-start'
              }`}>
                <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground inline-flex items-center gap-1.5">
                  <Repeat size={13} /> Tarefa que se repete
                </span>
                <span className="block text-[11px] text-muted-foreground mt-0.5">
                  {recorrente ? freqDe(frequencia) : 'Acontece uma vez só'}
                </span>
              </span>
            </button>

            {/* Progressive disclosure: a frequência só aparece quando faz
                sentido — mostrá-la desligada seria escolha morta na tela. */}
            {recorrente && (
              <div className="grid grid-cols-2 gap-1.5 mt-2">
                {FREQUENCIAS.map(f => (
                  <button key={f.v} type="button" onClick={() => setFrequencia(f.v)}
                          aria-pressed={frequencia === f.v}
                          className={`h-11 rounded-xl text-xs font-bold transition-all ${
                            frequencia === f.v ? 'bg-primary text-white shadow-sm' : 'bg-muted/40 text-muted-foreground hover:bg-muted'
                          }`}>
                    {f.l}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Campo label="Prioridade">
            <div className="grid grid-cols-4 gap-1.5">
              {PRIORIDADES.map(p => (
                <button key={p.v} type="button" onClick={() => setPrioridade(p.v)}
                  aria-pressed={prioridade === p.v}
                  className={`p-2.5 rounded-xl border transition-all ${prioridade === p.v ? 'ring-1' : 'border-border bg-muted/20 hover:border-primary/40'}`}
                  style={prioridade === p.v ? { borderColor: p.cor, background: `color-mix(in srgb, ${p.cor} 8%, transparent)`, ['--tw-ring-color' as any]: p.cor } : {}}>
                  <span className="w-2 h-2 rounded-full block mx-auto mb-1" style={{ background: p.cor }} />
                  <span className="block text-[10px] font-bold text-foreground">{p.l}</span>
                </button>
              ))}
            </div>
          </Campo>

          {/* ── CATEGORIA — a IA do WhatsApp já preenche; aqui dá pra
                 corrigir ou definir na mão. ─────────────────────────── */}
          <Campo label="Categoria" opcional>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIAS.map(c => {
                const Icone = c.icon;
                const on = categoria === c.v;
                return (
                  <button key={c.v} type="button" aria-pressed={on}
                          onClick={() => setCategoria(on ? '' : c.v)}
                          className={`inline-flex items-center gap-1.5 px-3 h-10 rounded-xl text-xs font-semibold transition-all ${
                            on ? 'text-white shadow-sm' : 'bg-muted/40 hover:bg-muted'
                          }`}
                          style={on ? { background: c.cor } : { color: c.cor }}>
                    <Icone size={13} /> {c.v}
                  </button>
                );
              })}
            </div>
          </Campo>

          {projetos.length > 0 && (
            <Campo label="Projeto" opcional>
              <select value={projetoId} onChange={e => setProjetoId(e.target.value)} className="input">
                <option value="">— Sem projeto —</option>
                {projetos.map((p: any) => <option key={p.id} value={p.id}>{p.icone} {p.nome}</option>)}
              </select>
            </Campo>
          )}

          <Campo label="Tags" opcional hint="separe por vírgula">
            <input value={tagsStr} onChange={e => setTagsStr(e.target.value)} placeholder="trabalho, urgente" className="input" />
          </Campo>

          {loja.liberado && (
            <AnexosCompromisso compromissoId={salva?.id} dono="tarefa" ocupado={loading} novos={novos}
              onNovos={salva ? undefined : setNovos} onMudou={(n: number) => loja.contarAnexos('tarefa', salva.id, n)} />
          )}

          {erro && (
            <div role="alert" className="rounded-xl p-2.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-start gap-2">
              <AlertCircle size={14} className="text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-red-700 dark:text-red-400">{erro}</p>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 flex justify-end gap-2 px-6 py-4 border-t border-border bg-card">
          <button onClick={onClose} className="btn-ghost px-4 py-2.5 text-sm">Cancelar</button>
          <button onClick={salvar} disabled={loading || !titulo.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90 disabled:opacity-50">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {salva ? 'Salvar' : 'Criar tarefa'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Campo({ label, opcional, hint, children }: any) {
  return (
    <div>
      <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
        {label}
        {opcional && <span className="normal-case tracking-normal font-normal text-muted-foreground/60">(opcional)</span>}
        {hint && <span className="normal-case tracking-normal font-normal text-muted-foreground/60">— {hint}</span>}
      </label>
      {children}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   MODAL DE PROJETO
   ═══════════════════════════════════════════════════════════════════════ */
function ModalProjeto({ phone, onClose, onSuccess }: any) {
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('📋');
  const [cor, setCor] = useState(BRAND);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const ICONES_PROJ = ['📋','💼','🏠','🎓','💪','✈️','🎨','🔬','💻','📚','🎮','🛒'];
  const CORES_PROJ = ['hsl(var(--primary))','#ec4899','#f59e0b','#10b981','#06b6d4','#3b82f6','#ef4444','#84cc16'];

  async function salvar() {
    setErro('');
    if (!nome.trim()) { setErro('Dê um nome ao projeto.'); return; }
    setLoading(true);
    try { await api.grow.projetos.criar({ phone, nome: nome.trim(), icone, cor }); onSuccess(); }
    catch (e: any) { setErro(e.message); } finally { setLoading(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full md:max-w-sm bg-card rounded-t-3xl md:rounded-3xl shadow-2xl border border-border animate-fade-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-base font-bold text-foreground">Novo projeto</h2>
          <button onClick={onClose} aria-label="Fechar" className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-muted"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-4">
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome do projeto" className="input" autoFocus />
          <div className="grid grid-cols-6 gap-2">
            {ICONES_PROJ.map(i => (
              <button key={i} onClick={() => setIcone(i)} aria-pressed={icone === i} aria-label={`Ícone ${i}`}
                      className={`w-11 h-11 rounded-xl text-xl transition-all ${icone === i ? 'ring-2 ring-primary bg-primary/10' : 'bg-muted/40 hover:bg-muted'}`}>{i}</button>
            ))}
          </div>
          <div className="flex gap-2 flex-wrap">
            {CORES_PROJ.map(c => (
              <button key={c} onClick={() => setCor(c)} aria-pressed={cor === c} aria-label="Cor do projeto"
                className={`w-11 h-11 rounded-xl transition-all ${cor === c ? 'ring-2 ring-offset-2 ring-offset-card' : ''}`}
                style={{ background: c, ['--tw-ring-color' as any]: c }} />
            ))}
          </div>
          {erro && <p role="alert" className="text-xs text-red-600">{erro}</p>}
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
          <button onClick={onClose} className="btn-ghost px-4 py-2.5 text-sm">Cancelar</button>
          <button onClick={salvar} disabled={loading || !nome.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90 disabled:opacity-50">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Criar
          </button>
        </div>
      </div>
    </div>
  );
}
