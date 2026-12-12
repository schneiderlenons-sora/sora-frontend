'use client';

// Aba "Páginas" do Drive. Sugestão de cliente (dez/2026): "uma página, além das
// notas, tipo como existe no Notion, porém simples, para criarmos algo para
// organizar". A nota é texto corrido; a página é um documento com títulos,
// checklists e outras páginas dentro. Editor em EditorPagina, contas puras em
// lib/paginas.ts (eval:paginas), regras em services/paginasDrive.js.

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, FileText, Files, Loader2, Pin, Plus, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { quandoMudou } from '@/lib/notas';
import { type Modelo, type Pagina, type PaginaItem, MODELOS, caminho, casaPagina, descendentes, filhas, nomeDe, progresso } from '@/lib/paginas';
import EditorPagina from './EditorPagina';

type Dados = { liberado: boolean; itens: PaginaItem[] };

/** A página inteira, no formato da lista (o resumo do servidor chega na próxima leitura). */
function paraLista(p: Pagina): PaginaItem {
  const { id, pai_id, titulo, icone, fixada, created_at, updated_at, blocos } = p;
  const resumo = blocos.map((b) => b.x.trim()).filter(Boolean).slice(0, 6).join('\n').slice(0, 240);
  return { id, pai_id, titulo, icone, fixada, created_at, updated_at, resumo, ...progresso(blocos) };
}

export default function PaginasDrive({ phone }: { phone: string }) {
  const { data, error, mutate } = useApi<Dados>(`dados:paginas:${phone}`, () => api.dados.paginas.listar(phone), { portao: false });
  const [aberta, setAberta] = useState<{ id: string; inicial: Pagina | null } | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [busca, setBusca] = useState('');
  const [achadas, setAchadas] = useState<{ termo: string; ids: string[] }>({ termo: '', ids: [] });
  const termo = busca.trim();

  // Título e começo do texto saem daqui; o resto do texto, quem acha é o servidor.
  useEffect(() => {
    if (termo.length < 2) return;
    let vivo = true;
    const t = setTimeout(() => {
      api.dados.paginas.buscar(termo).then((ids) => { if (vivo) setAchadas({ termo, ids }); }, () => { /* fica a busca local */ });
    }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [termo]);

  const todas = useMemo(() => data?.itens ?? [], [data]);
  const visiveis = termo
    ? todas.filter((p) => casaPagina(p, termo) || (achadas.termo === termo && achadas.ids.includes(p.id)))
    : filhas(todas, null);

  const guardar = (p: Pagina) => void mutate((d) => {
    const item = paraLista(p);
    return { liberado: true, itens: [item, ...(d?.itens || []).filter((x) => x.id !== p.id)] };
  }, { revalidate: false });
  const tirar = (id: string) => void mutate((d) => {
    if (!d) return d;
    const fora = new Set([id, ...descendentes(d.itens, id).map((p) => p.id)]);
    return { ...d, itens: d.itens.filter((p) => !fora.has(p.id)) };
  }, { revalidate: false });

  async function criar(m: Modelo, pai_id: string | null = null) {
    const p = await api.dados.paginas.criar({ titulo: m.id === 'branco' ? '' : m.nome, icone: m.icone, blocos: m.blocos(), pai_id });
    guardar(p);
    setEscolhendo(false);
    setAberta({ id: p.id, inicial: p });
  }

  // ⚠️ O editor fica SEMPRE no mesmo lugar da árvore, como em NotasDrive: se
  // cada estado da tela o montasse por conta própria, o 1º salvamento trocaria
  // "vazio" por "lista" e o que estava escrito sumiria da tela.
  return (
    <>
      {corpo()}
      {escolhendo && <EscolherModelo onCriar={criar} onFechar={() => setEscolhendo(false)} />}
      {aberta && (
        <EditorPagina
          key={aberta.id} id={aberta.id} inicial={aberta.inicial} todas={todas}
          onMudou={guardar} onApagada={tirar}
          onNovaDentro={(pai) => criar(MODELOS[0], pai)}
          onAbrir={(id) => setAberta({ id, inicial: null })}
          onFechar={() => { setAberta(null); void mutate(); }}
        />
      )}
    </>
  );

  function corpo() {
    if (error && !data) {
      return (
        <div className="rounded-2xl border border-border/40 p-6 text-center" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
          <AlertCircle size={22} className="mx-auto text-red-500" aria-hidden />
          <p className="mt-2 text-sm text-foreground">Não consegui carregar suas páginas agora. Elas continuam salvas.</p>
          <button onClick={() => void mutate()} className="mt-3 h-11 px-4 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">Tentar de novo</button>
        </div>
      );
    }
    if (!data) {
      return (
        <div className="space-y-3" aria-busy="true">
          <div className="h-12 rounded-xl bg-muted/50 animate-pulse" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-36 rounded-2xl bg-muted/40 animate-pulse" />)}</div>
        </div>
      );
    }
    if (!data.liberado) {
      return <p className="rounded-2xl border border-border/40 p-8 text-center text-sm text-muted-foreground">As páginas ainda estão sendo liberadas. Volte daqui a pouco.</p>;
    }
    if (!todas.length) {
      return (
        <div className="rounded-3xl border border-dashed border-border/60 px-5 py-10 sm:py-12">
          <div className="max-w-md mx-auto text-center">
            <Files size={30} className="mx-auto text-primary" aria-hidden />
            <h2 className="mt-3 text-lg font-bold text-foreground">Organize do seu jeito</h2>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              Uma página junta títulos, checklists, listas e textos sobre um assunto: a viagem, a reforma, um projeto. E cabe uma página dentro da outra.
            </p>
            <p className="mt-6 mb-2 text-sm font-semibold text-foreground">Escolha por onde começar</p>
          </div>
          <ListaModelos onCriar={criar} />
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <label className="flex-1 min-w-0 flex items-center gap-2 h-12 rounded-xl border border-border/60 bg-background px-3.5 focus-within:border-primary">
            <Search size={16} className="text-muted-foreground flex-shrink-0" aria-hidden />
            <span className="sr-only">Buscar nas páginas</span>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setBusca(''); }} placeholder="Buscar nas páginas"
                   className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-foreground outline-none placeholder:text-muted-foreground" />
            {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca" className="w-11 h-11 -mr-3 grid place-items-center text-muted-foreground hover:text-foreground"><X size={15} aria-hidden /></button>}
          </label>
          <button onClick={() => setEscolhendo(true)} className="h-12 px-4 rounded-xl bg-primary text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-lg shadow-primary/25 active:scale-95 flex-shrink-0">
            <Plus size={16} aria-hidden /> <span className="hidden sm:inline">Nova página</span><span className="sm:hidden">Nova</span>
          </button>
        </div>
        {visiveis.length
          ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visiveis.map(cartao)}</div>
          : <p className="py-10 text-center text-sm text-muted-foreground" role="status">Nenhuma página com “{termo}”.</p>}
      </div>
    );
  }

  function cartao(p: PaginaItem) {
    const dentro = descendentes(todas, p.id).length;
    const onde = termo ? caminho(todas, p.id).map(nomeDe).join(' / ') : '';
    return (
      <button key={p.id} onClick={() => setAberta({ id: p.id, inicial: null })}
              className="text-left rounded-2xl p-4 border border-border/40 hover:border-border transition-colors flex flex-col min-h-[8.5rem]" style={{ background: 'hsl(var(--bg-card) / 0.6)' }}>
        <span className="flex items-start gap-2.5 w-full">
          {p.icone ? <span className="text-xl leading-6 flex-shrink-0" aria-hidden>{p.icone}</span> : <FileText size={18} className="mt-0.5 flex-shrink-0 text-muted-foreground" aria-hidden />}
          <span className="flex-1 min-w-0 font-semibold text-[15px] leading-6 text-foreground line-clamp-2 break-words">{nomeDe(p)}</span>
          {p.fixada && <Pin size={14} className="mt-1 flex-shrink-0 text-primary" fill="currentColor" aria-label="Fixada" />}
        </span>
        {onde && <span className="mt-0.5 block text-xs text-muted-foreground truncate max-w-full">em {onde}</span>}
        {p.resumo && <span className="mt-1.5 block text-[13px] text-muted-foreground leading-relaxed line-clamp-3 whitespace-pre-line break-words">{p.resumo}</span>}
        <span className="mt-auto pt-3 w-full flex items-center gap-3 text-xs text-muted-foreground">
          {p.itens > 0 && <span className="tabular-nums whitespace-nowrap">{p.feitos} de {p.itens} feitos</span>}
          {dentro > 0 && <span className="inline-flex items-center gap-1 whitespace-nowrap"><Files size={12} aria-hidden /> {dentro} {dentro === 1 ? 'página' : 'páginas'}</span>}
          <span className="ml-auto tabular-nums whitespace-nowrap">{quandoMudou(p.updated_at)}</span>
        </span>
      </button>
    );
  }
}

function ListaModelos({ onCriar }: { onCriar: (m: Modelo) => Promise<void> }) {
  const [criando, setCriando] = useState('');
  const [erro, setErro] = useState('');
  return (
    <div className="max-w-md mx-auto">
      <ul className="space-y-1.5">
        {MODELOS.map((m) => (
          <li key={m.id}>
            <button disabled={!!criando} onClick={async () => { setCriando(m.id); setErro(''); try { await onCriar(m); } catch (e) { setErro((e as Error).message || 'Não consegui criar agora.'); } setCriando(''); }}
                    className="w-full min-h-14 px-3.5 rounded-xl border border-border/60 bg-card/60 hover:border-primary/50 flex items-center gap-3 text-left disabled:opacity-60">
              <span className="w-7 grid place-items-center text-xl flex-shrink-0" aria-hidden>
                {criando === m.id ? <Loader2 size={18} className="animate-spin text-primary" /> : m.icone || <Plus size={18} className="text-primary" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{m.nome}</span>
                <span className="block text-xs text-muted-foreground">{m.desc}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {erro && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{erro}</p>}
    </div>
  );
}

function EscolherModelo({ onCriar, onFechar }: { onCriar: (m: Modelo) => Promise<void>; onFechar: () => void }) {
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar(); };
    window.addEventListener('keydown', t);
    return () => window.removeEventListener('keydown', t);
  }, [onFechar]);
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-label="Nova página" onClick={(e) => e.stopPropagation()}
           className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-card rounded-t-3xl sm:rounded-3xl border border-border shadow-2xl p-5" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-foreground">Nova página</h2>
          <button onClick={onFechar} aria-label="Fechar" className="w-11 h-11 -mr-2 grid place-items-center rounded-xl text-muted-foreground hover:bg-muted"><X size={18} aria-hidden /></button>
        </div>
        <ListaModelos onCriar={onCriar} />
      </div>
    </div>,
    document.body,
  );
}
