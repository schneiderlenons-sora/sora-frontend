'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ImagePlus, LayoutGrid, Loader2, Pencil, Play, RectangleHorizontal, RectangleVertical, RefreshCw, Smartphone, StickyNote, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { AREAS, MAX_PALAVRA, aplicarNoQuadro, anoDaPalavra, type AreaMapa, type FormatoQuadro, type FotoMapa, type MapaSonhos as Mapa, type ModoMapa, type TextoQuadro } from '@/lib/mapa-sonhos';
import { entregarImagem, enviarFoto, gerarPapelDeParede } from '@/lib/mapa-sonhos-imagem';
import MosaicoMapa from './MosaicoMapa';
import QuadroMapa, { type MudancaQuadro } from './QuadroMapa';
import EditarFotoMapa from './EditarFotoMapa';
import ApresentacaoMapa from './ApresentacaoMapa';

// =============================================================================
// Grow → Metas de vida → Mapa dos sonhos (migration 255, pedido do dono em
// 30/12/2026). Fotos das metas num mosaico que se monta sozinho; cada foto
// pode ser ligada a uma meta (mostra quanto falta e ganha o selo quando é
// alcançada). Palavra do ano, modo apresentação e papel de parede.
// As fotos contam no espaço do Drive.
// =============================================================================

const bloco = 'rounded-3xl border border-border/60 p-5 sm:p-6';
const fundo = { background: 'hsl(var(--bg-card) / 0.5)' };
// Formato padrão do quadro enquanto a pessoa não escolhe: em pé no celular, deitado no computador.
const largoQuery = '(min-width: 640px)';
const assinarLargura = (cb: () => void) => { const m = window.matchMedia(largoQuery); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const telaLarga = () => window.matchMedia(largoQuery).matches;

// Formato do quadro guardado NESTE aparelho (o computador e o celular têm quadros separados).
const chaveFormato = (largo: boolean) => `sora-mapa-formato-${largo ? 'pc' : 'celular'}`;
/** `?formato=em_pe` (vem do card do dashboard): abre naquele quadro sem trocar o que o aparelho lembra. */
const nada = () => () => {};
const formatoDoLink = () => { const q = new URLSearchParams(window.location.search).get('formato'); return q === 'em_pe' || q === 'deitado' ? q : null; };
const lerFormato = (largo: boolean) => { try { return localStorage.getItem(chaveFormato(largo)); } catch { return null; } };
const assinarFormato = (cb: () => void) => {
  window.addEventListener('storage', cb); window.addEventListener('sora-mapa-formato', cb);
  return () => { window.removeEventListener('storage', cb); window.removeEventListener('sora-mapa-formato', cb); };
};

const segmento = 'inline-flex rounded-xl border border-border p-1';
const opcao = (on: boolean) => `inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
  on ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`;

const botao2 = 'inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border px-2.5 sm:gap-2 sm:px-4 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50 transition-colors';

export default function MapaSonhos() {
  const { phone } = useAuth();
  const hoje = useHoje();
  const ano = anoDaPalavra(hoje);
  const chave = phone ? `mapa-sonhos:${phone}` : null;
  const { data, error, mutate } = useApi(chave, () => api.grow.mapaSonhos.listar());
  const [filtro, setFiltro] = useState<AreaMapa | 'todas'>('todas');
  const [editando, setEditando] = useState<FotoMapa | null>(null);
  const [apresentar, setApresentar] = useState(false);
  const [envio, setEnvio] = useState<{ feitas: number; total: number } | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [palavraEdit, setPalavraEdit] = useState<string | null>(null);
  const [salvandoPalavra, setSalvandoPalavra] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const fecharEditor = useCallback(() => setEditando(null), []);
  const fecharApresentacao = useCallback(() => setApresentar(false), []);
  const largo = useSyncExternalStore(assinarLargura, telaLarga, () => true);
  const modo: ModoMapa = data?.modo || 'quadro';
  // Cada aparelho lembra o próprio formato (pedido do dono): um quadro para o computador e outro para o celular.
  const formatoSalvo = useSyncExternalStore(assinarFormato, () => lerFormato(largo), () => null);
  const doLink = useSyncExternalStore(nada, formatoDoLink, () => null);
  const [semLink, setSemLink] = useState(false);
  const formato: FormatoQuadro = !semLink && doLink ? doLink
    : formatoSalvo === 'deitado' || formatoSalvo === 'em_pe' ? formatoSalvo : largo ? 'deitado' : 'em_pe';
  const escolherFormato = (f: FormatoQuadro) => {
    setSemLink(true);
    try { localStorage.setItem(chaveFormato(largo), f); } catch { /* aba anônima: vale só agora */ }
    window.dispatchEvent(new Event('sora-mapa-formato'));
  };
  const tamanho = data?.tamanho?.[formato] || 1;
  const textos = useMemo(() => data?.textos || [], [data]);

  // ── Quadro: o que mudou vai para o cache na hora e é salvo em lote, 0,7 s depois do último toque.
  const fila = useRef(new Map<FormatoQuadro, Map<string, MudancaQuadro>>());
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textosPendentes = useRef<TextoQuadro[] | null>(null);
  const salvarFila = useCallback(async () => {
    if (relogio.current) { clearTimeout(relogio.current); relogio.current = null; }
    const lotes = [...fila.current.entries()];
    fila.current = new Map();
    const frases = textosPendentes.current;
    textosPendentes.current = null;
    if (frases) {
      try { await api.grow.mapaSonhos.textos(frases); }
      catch (e) {
        setAviso({ tipo: 'erro', texto: (e as { status?: number }).status === 503
          ? 'As frases estão sendo liberadas. Esta mudança não foi salva; tente daqui a pouco.'
          : 'Não consegui salvar as frases. Confira a internet e tente de novo.' });
      }
    }
    for (const [f, m] of lotes) {
      const itens = [...m.values()];
      if (!itens.length) continue;
      try { await api.grow.mapaSonhos.quadro({ formato: f, itens }); }
      catch (e) {
        setAviso({ tipo: 'erro', texto: (e as { status?: number }).status === 503
          ? 'O quadro está sendo liberado. Esta mudança não foi salva; tente daqui a pouco.'
          : 'Não consegui salvar o quadro. Confira a internet e tente de novo.' });
        mutate();
      }
    }
  }, [mutate]);
  useEffect(() => {
    const sair = () => { void salvarFila(); };
    window.addEventListener('pagehide', sair);
    return () => { window.removeEventListener('pagehide', sair); void salvarFila(); };
  }, [salvarFila]);

  /** Foto apagada sai da tela e da fila: salvar a posição dela daria 404 e derrubaria o lote. */
  const tirarFoto = useCallback((id: string) => {
    for (const m of fila.current.values()) m.delete(id);
    mutate((d) => d ? { ...d, fotos: d.fotos.filter((x) => x.id !== id) } : d, { revalidate: false });
  }, [mutate]);

  /** Cada formato é um quadro à parte: a mudança vale só para `fmt` (o da tela, se não disser). */
  const mudarQuadro = useCallback((itens: MudancaQuadro[], fmt: FormatoQuadro = formato) => {
    const porId = new Map(itens.map((i) => [i.id, i]));
    mutate((d) => d ? { ...d, fotos: d.fotos.map((f) => {
      const it = porId.get(f.id);
      return it ? { ...f, quadro: aplicarNoQuadro(f.quadro, fmt, it) } : f;
    }) } : d, { revalidate: false });
    const m = fila.current.get(fmt) || new Map<string, MudancaQuadro>();
    for (const it of itens) m.set(it.id, { ...(m.get(it.id) || {}), ...it });
    fila.current.set(fmt, m);
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => { void salvarFila(); }, 700);
  }, [formato, mutate, salvarFila]);

  const mudarTextos = useCallback((lista: TextoQuadro[]) => {
    mutate((d) => d ? { ...d, textos: lista } : d, { revalidate: false });
    textosPendentes.current = lista;
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => { void salvarFila(); }, 700);
  }, [mutate, salvarFila]);

  async function ajustar(campos: Partial<{ modo: ModoMapa; formato: FormatoQuadro; tamanho: Partial<Record<FormatoQuadro, number>> }>) {
    mutate((d) => d ? { ...d, ...campos } : d, { revalidate: false });
    await salvarFila();
    try { await api.grow.mapaSonhos.ajustes(campos); }
    catch (e) { if (campos.tamanho) setAviso({ tipo: 'erro', texto: (e as { status?: number }).status === 503 ? 'O tamanho do quadro está sendo liberado; por enquanto ele não fica salvo.' : 'Não consegui salvar o tamanho do quadro.' }); }
  }
  const mudarTamanho = (k: number) => ajustar({ tamanho: { ...(data?.tamanho || {}), [formato]: k } });

  const indisponivel = (error as { status?: number } | undefined)?.status === 503;
  const fotos = useMemo(() => data?.fotos || [], [data]);
  const areasUsadas = useMemo(() => AREAS.filter((a) => fotos.some((f) => f.area === a.id)), [fotos]);
  const visiveis = filtro === 'todas' ? fotos : fotos.filter((f) => f.area === filtro);
  const sonhos = visiveis.filter((f) => !f.meta?.concluida);
  const conquistas = visiveis.filter((f) => f.meta?.concluida);
  const apagadas = useMemo(() => new Set(filtro === 'todas' ? [] : fotos.filter((f) => f.area !== filtro).map((f) => f.id)), [fotos, filtro]);

  const trocar = (f: FotoMapa) => mutate((d) => d ? { ...d, fotos: d.fotos.map((x) => (x.id === f.id ? f : x)) } : d, { revalidate: false });

  async function escolher(lista: FileList | null) {
    const arqs = Array.from(lista || []);
    if (arquivo.current) arquivo.current.value = '';
    if (!arqs.length) return;
    setAviso(null);
    setEnvio({ feitas: 0, total: arqs.length });
    const erros: string[] = [];
    let ultima: FotoMapa | null = null;
    // Uma por vez: foto de celular é pesada para abrir, e o espaço do Drive é conferido a cada uma.
    for (const [k, arq] of arqs.entries()) {
      try {
        const f = await enviarFoto(arq);
        ultima = f;
        mutate((d: Mapa | undefined) => d ? { ...d, fotos: [f, ...d.fotos] } : { palavra: null, fotos: [f] }, { revalidate: false });
        // Foto nova entra só no quadro deste formato; no outro ela fica em "Fora deste quadro".
        mudarQuadro([{ id: f.id, fora: true }], formato === 'deitado' ? 'em_pe' : 'deitado');
      } catch (e) {
        erros.push(e instanceof Error ? e.message : 'O envio falhou.');
        // Drive cheio: as próximas também não cabem.
        if ((e as { status?: number }).status === 413) break;
      }
      setEnvio({ feitas: k + 1, total: arqs.length });
    }
    setEnvio(null);
    if (erros.length) {
      const ok = arqs.length - erros.length;
      setAviso({ tipo: 'erro', texto: ok > 0 ? `${ok} de ${arqs.length} fotos entraram. ${erros[0]}` : erros[0] });
    } else if (arqs.length === 1 && ultima) setEditando(ultima);
    else setAviso({ tipo: 'ok', texto: `${arqs.length} fotos entraram no mapa. Toque em uma para pôr a frase ou ligar a uma meta.` });
  }

  async function salvarPalavra() {
    if (palavraEdit == null) return;
    setSalvandoPalavra(true);
    try {
      const r = await api.grow.mapaSonhos.palavra(palavraEdit.trim() || null);
      mutate((d) => d ? { ...d, palavra: r.palavra } : d, { revalidate: false });
      setPalavraEdit(null);
    } catch (e) { setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não consegui salvar a palavra.' }); }
    finally { setSalvandoPalavra(false); }
  }

  async function papelDeParede() {
    setGerando(true); setAviso(null);
    try {
      const blob = await gerarPapelDeParede([...sonhos, ...conquistas], data?.palavra || null, ano);
      await entregarImagem(blob, `mapa-dos-sonhos-${ano}.jpg`);
    } catch (e) { setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não consegui gerar a imagem.' }); }
    finally { setGerando(false); }
  }

  if (indisponivel) {
    return (
      <div className={`${bloco} text-center`} style={fundo}>
        <ImagePlus size={28} className="mx-auto text-primary" aria-hidden />
        <p className="mt-3 text-base font-bold text-foreground">O mapa dos sonhos está chegando</p>
        <p className="mt-1 text-sm text-muted-foreground">Volte daqui a pouco para pôr as suas fotos.</p>
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="rounded-3xl border border-border p-6 text-center space-y-3">
        <p className="text-sm text-foreground">Não foi possível carregar o seu mapa.</p>
        <button type="button" onClick={() => mutate()} className={botao2}><RefreshCw size={14} /> Tentar de novo</button>
      </div>
    );
  }

  // Quadro | Mosaico e Deitado | Em pé. No quadro, vão para a barra do topo dele.
  const seletores = (
    <>
      <div className={segmento} role="group" aria-label="Como ver o mapa">
        <button type="button" aria-pressed={modo === 'quadro'} onClick={() => ajustar({ modo: 'quadro' })} className={opcao(modo === 'quadro')}>
          <StickyNote size={15} aria-hidden /> Quadro
        </button>
        <button type="button" aria-pressed={modo === 'mosaico'} onClick={() => ajustar({ modo: 'mosaico' })} className={opcao(modo === 'mosaico')}>
          <LayoutGrid size={15} aria-hidden /> Mosaico
        </button>
      </div>
      {modo === 'quadro' && (
        <div className={segmento} role="group" aria-label="Formato do quadro">
          <button type="button" aria-pressed={formato === 'deitado'} onClick={() => escolherFormato('deitado')} className={opcao(formato === 'deitado')}>
            <RectangleHorizontal size={15} aria-hidden /> Deitado
          </button>
          <button type="button" aria-pressed={formato === 'em_pe'} onClick={() => escolherFormato('em_pe')} className={opcao(formato === 'em_pe')}>
            <RectangleVertical size={15} aria-hidden /> Em pé
          </button>
        </div>
      )}
    </>
  );
  const filtros = areasUsadas.length > 1 ? (
    <div role="group" aria-label="Filtrar por área da vida" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {[{ id: 'todas' as const, nome: 'Todas', icone: null }, ...areasUsadas].map(({ id, nome, icone: I }) => {
        const on = filtro === id;
        return (
          <button key={id} type="button" aria-pressed={on} onClick={() => setFiltro(id)}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors ${
              on ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
            {I && <I size={14} aria-hidden />} {nome}
          </button>
        );
      })}
    </div>
  ) : null;

  const enviando = !!envio;
  // Frase sozinha (sem foto) também mantém o quadro aberto.
  const temFotos = fotos.length > 0 || textos.length > 0;

  return (
    <div className="space-y-6">
      <input ref={arquivo} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => escolher(e.target.files)} />

      {/* Palavra do ano + ações */}
      <section className={`${bloco} flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between`} style={fundo} aria-labelledby="mapa-palavra">
        <div className="min-w-0">
          <p id="mapa-palavra" className="text-sm font-medium text-muted-foreground">Minha palavra para {ano}</p>
          {palavraEdit == null ? (
            data?.palavra ? (
              <button type="button" onClick={() => setPalavraEdit(data.palavra || '')}
                className="group mt-1 inline-flex max-w-full items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="break-words text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{data.palavra}</span>
                <Pencil size={16} className="shrink-0 text-muted-foreground group-hover:text-foreground" aria-label="Trocar a palavra" />
              </button>
            ) : (
              <button type="button" onClick={() => setPalavraEdit('')} disabled={!data}
                className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-1 text-base font-bold text-primary hover:underline underline-offset-4 disabled:opacity-50">
                <Pencil size={15} aria-hidden /> Escolher a palavra do ano
              </button>
            )
          ) : (
            <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); salvarPalavra(); }}>
              <input autoFocus value={palavraEdit} onChange={(e) => setPalavraEdit(e.target.value.slice(0, MAX_PALAVRA))} maxLength={MAX_PALAVRA}
                placeholder="Ex.: Aprovação" aria-label={`Minha palavra para ${ano}`}
                className="min-h-[44px] w-full max-w-xs rounded-xl border border-border bg-background px-3 text-lg font-bold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
              <button type="submit" disabled={salvandoPalavra} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50">
                {salvandoPalavra && <Loader2 size={14} className="animate-spin" />} Salvar
              </button>
              <button type="button" onClick={() => setPalavraEdit(null)} className="min-h-[44px] rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-muted">Cancelar</button>
            </form>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:justify-end">
          <button type="button" onClick={() => arquivo.current?.click()} disabled={enviando || !data}
            className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:opacity-90 disabled:opacity-60 sm:col-span-1">
            {enviando ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} aria-hidden />}
            {enviando ? `Enviando ${Math.min(envio!.feitas + 1, envio!.total)} de ${envio!.total}` : 'Adicionar fotos'}
          </button>
          <button type="button" onClick={() => setApresentar(true)} disabled={!visiveis.length} className={botao2}>
            <Play size={15} aria-hidden /> Apresentar
          </button>
          <button type="button" onClick={papelDeParede} disabled={!visiveis.length || gerando} className={botao2}>
            {gerando ? <Loader2 size={15} className="animate-spin" /> : <Smartphone size={15} aria-hidden />} Papel de parede
          </button>
        </div>
      </section>

      {aviso && (
        <div role={aviso.tipo === 'erro' ? 'alert' : 'status'}
          className={`rounded-xl border p-3 text-sm animate-fade-in ${aviso.tipo === 'erro' ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300' : 'border-primary/25 bg-primary/10 text-foreground'}`}>
          {aviso.texto}
        </div>
      )}

      {!data ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-hidden>
          {[0, 1, 2, 3].map((k) => <div key={k} className="h-40 animate-pulse rounded-2xl bg-muted/60" />)}
        </div>
      ) : !temFotos ? (
        <section className="rounded-3xl border-2 border-dashed border-primary/30 bg-primary/5 p-6 text-center dark:bg-primary/10 sm:p-10" aria-labelledby="mapa-vazio">
          <ImagePlus size={30} className="mx-auto text-primary" aria-hidden />
          <h2 id="mapa-vazio" className="mt-3 text-lg font-bold text-foreground">Monte o seu mapa dos sonhos</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Ponha fotos do que você quer viver: a viagem, a aprovação, a casa nova. Monte o quadro do seu jeito e veja quanto falta para cada meta.
          </p>
          <button type="button" onClick={() => arquivo.current?.click()} disabled={enviando}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:opacity-90 disabled:opacity-60">
            <ImagePlus size={15} aria-hidden /> Adicionar fotos
          </button>
          <p className="mt-3 text-xs text-muted-foreground">As fotos ficam guardadas no espaço do seu Drive.</p>
        </section>
      ) : (
        <>
          {modo === 'mosaico' && <div className="flex flex-wrap items-center gap-2">{seletores}</div>}
          {modo === 'mosaico' && filtros}

          {modo === 'quadro' ? (
            <section aria-label="Quadro dos sonhos">
              <QuadroMapa fotos={fotos} textos={textos} apagadas={apagadas} formato={formato} tamanho={tamanho}
                cabecalho={seletores} filtros={filtros}
                onMudar={mudarQuadro} onTextos={mudarTextos} onTamanho={mudarTamanho} onEditar={setEditando} />
            </section>
          ) : (<>
          {sonhos.length > 0 ? (
            <section aria-label="Sonhos">
              <MosaicoMapa fotos={sonhos} onAbrir={setEditando} />
            </section>
          ) : (
            <p className="rounded-2xl border border-border/60 p-5 text-center text-sm text-muted-foreground">
              {conquistas.length ? 'Tudo desta área já foi conquistado. Que tal o próximo sonho?' : 'Nenhuma foto nesta área.'}
            </p>
          )}

          {conquistas.length > 0 && (
            <section aria-labelledby="mapa-conquistas" className="space-y-3">
              <h2 id="mapa-conquistas" className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Trophy size={15} className="text-amber-500" aria-hidden /> Conquistas
                <span className="font-medium text-muted-foreground">{conquistas.length}</span>
              </h2>
              <MosaicoMapa fotos={conquistas} onAbrir={setEditando} escala={0.75} />
            </section>
          )}

          <p className="text-xs text-muted-foreground">Toque numa foto para pôr uma frase, escolher a área ou ligar a uma meta. As fotos ficam no espaço do seu Drive.</p>
          </>)}
        </>
      )}

      {editando && (
        <EditarFotoMapa foto={editando} onClose={fecharEditor} semDestacar={modo === 'quadro'}
          onSalvo={(f) => { trocar(f); setEditando(null); mutate(); }}
          onApagado={(id) => { tirarFoto(id); setEditando(null); }} />
      )}
      {apresentar && <ApresentacaoMapa fotos={[...sonhos, ...conquistas]} palavra={data?.palavra || null} ano={ano} onClose={fecharApresentacao} />}
    </div>
  );
}
