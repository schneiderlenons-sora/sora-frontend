'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { ChevronLeft, ChevronRight, Play, Check, Loader2, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { ehAppIos } from '@/lib/app-ios';
import {
  secoesPublicadas, posterDaAula, duracaoCurta,
  type Videoaula,
} from '@/lib/videoaulas';

// =============================================================================
// Ajuda → Videoaulas.
//
//   lista (miniaturas) → aula (player + velocidade + avaliação)
//
// ⚠️ LEVE DE PROPÓSITO. A lista é só imagem (~18 KB cada, `loading=lazy`); o
// player do YouTube (script + iframe, ~1 MB) só é baixado quando a pessoa
// aperta o play, e o vídeo vem do YouTube — nada sai do nosso servidor nem do
// Supabase. Fora da aula aberta, nenhum player fica vivo.
//
// ⚠️ ESTADO LOCAL, não rota — mesmo motivo das Dicas (VideosEDicas.tsx).
// =============================================================================

const BRAND = 'hsl(var(--primary))';
const VELOCIDADES = [0.75, 1, 1.25, 1.5, 2] as const;
const K_VEL = 'sora-videoaula-vel';
const semInscricao = () => () => {};

export default function Videoaulas({ aulaInicial }: { aulaInicial?: string | null }) {
  const appIos = useSyncExternalStore(semInscricao, ehAppIos, () => false);
  const secoes = secoesPublicadas(appIos);
  const todas = secoes.flatMap((s) => s.aulas);
  const [abertaId, setAbertaId] = useState<string | null>(aulaInicial ?? null);
  const aberta = todas.find((a) => a.id === abertaId) || null;

  const { user } = useAuth();
  const chave = user ? `d:videoaulas:${user.id}` : null;
  const { data } = useSWR(chave, () => api.videoaulas.minhas());
  // ⚠️ Só depois de montar: o cache do SWR vive no localStorage, e um selo que
  // aparece no 1º render do navegador mas não no HTML do servidor quebra a
  // hidratação (mesmo cuidado de useChamadosNaoLidos).
  const montado = useSyncExternalStore(semInscricao, () => true, () => false);
  const avaliacoes = montado ? data?.avaliacoes || {} : {};

  if (aberta) {
    const i = todas.indexOf(aberta);
    return (
      <Aula
        key={aberta.id}
        aula={aberta}
        anterior={avaliacoes[aberta.id]}
        chave={chave}
        proxima={todas[i + 1] || null}
        onVoltar={() => setAbertaId(null)}
        onAbrir={(id) => { setAbertaId(id); window.scrollTo({ top: 0 }); }}
      />
    );
  }

  return (
    <section className="space-y-6">
      <p className="text-sm text-muted-foreground leading-relaxed">
        Aulas curtas, com a tela da Sora, mostrando cada função passo a passo.
      </p>
      {secoes.map((s) => (
        <div key={s.id} className="space-y-3">
          <h2 className="text-[15px] font-bold text-foreground">{s.titulo}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {s.aulas.map((a) => (
              <li key={a.id}>
                <CartaoAula aula={a} nota={avaliacoes[a.id]?.nota}
                            onAbrir={() => { setAbertaId(a.id); window.scrollTo({ top: 0 }); }} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function CartaoAula({ aula, nota, onAbrir }: { aula: Videoaula; nota?: number; onAbrir: () => void }) {
  return (
    <button
      type="button" onClick={onAbrir}
      className="group w-full text-left rounded-2xl border border-border/60 overflow-hidden transition-colors hover:border-border focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ background: 'hsl(var(--bg-card) / 0.5)' }}
    >
      <span className="relative block aspect-video bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={posterDaAula(aula.id)} alt="" width={640} height={360} loading="lazy" decoding="async"
             className="absolute inset-0 h-full w-full object-cover" />
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          <span className="grid h-12 w-12 place-items-center rounded-full text-white shadow-lg transition-transform group-hover:scale-105"
                style={{ background: BRAND }}>
            <Play size={20} className="ml-0.5" fill="currentColor" />
          </span>
        </span>
        <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
          {duracaoCurta(aula.duracao)}
        </span>
      </span>
      <span className="block p-3.5">
        <span className="block text-[15px] font-semibold text-foreground leading-snug">{aula.titulo}</span>
        <span className="block text-[13px] text-muted-foreground mt-0.5 leading-snug">{aula.resumo}</span>
        {nota ? (
          <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-muted-foreground tabular-nums">
            <Check size={13} style={{ color: BRAND }} /> Sua nota: {nota} de 5
          </span>
        ) : null}
      </span>
    </button>
  );
}

// ── A aula aberta ────────────────────────────────────────────────────────────
function Aula({ aula, anterior, chave, proxima, onVoltar, onAbrir }: {
  aula: Videoaula;
  anterior?: { nota: number; comentario: string };
  chave: string | null;
  proxima: Videoaula | null;
  onVoltar: () => void;
  onAbrir: (id: string) => void;
}) {
  // Velocidade lembrada entre as aulas (no aparelho).
  const salva = useSyncExternalStore(
    semInscricao,
    () => Number(localStorage.getItem(K_VEL)) || 1,
    () => 1,
  );
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const vel = escolhida ?? salva;
  const [terminou, setTerminou] = useState(false);
  const avaliacaoRef = useRef<HTMLDivElement>(null);

  function mudarVel(v: number) {
    setEscolhida(v);
    try { localStorage.setItem(K_VEL, String(v)); } catch { /* modo privado */ }
  }

  function aoTerminar() {
    setTerminou(true);
    avaliacaoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <section className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <button
          type="button" onClick={onVoltar} aria-label="Voltar para as videoaulas"
          className="grid flex-shrink-0 place-items-center rounded-full border border-border/60 text-muted-foreground hover:text-foreground transition-colors"
          style={{ width: 44, height: 44 }}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="text-[13px] font-bold text-muted-foreground">Videoaulas</span>
      </div>

      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight leading-tight">{aula.titulo}</h2>
        <p className="mt-1 text-[15px] text-muted-foreground">{aula.resumo}</p>
      </div>

      <PlayerYoutube aula={aula} vel={vel} onVel={mudarVel} onFim={aoTerminar} />

      {/* Velocidade */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold text-muted-foreground mr-1">Velocidade</span>
        <div role="group" aria-label="Velocidade do vídeo" className="flex flex-wrap gap-1.5">
          {VELOCIDADES.map((v) => {
            const ativo = Math.abs(vel - v) < 0.01;
            return (
              <button
                key={v} type="button" onClick={() => mudarVel(v)} aria-pressed={ativo}
                className={`rounded-xl px-3 text-[13px] font-bold tabular-nums transition-colors ${
                  ativo ? 'text-white' : 'text-muted-foreground hover:text-foreground border border-border/60'}`}
                style={{ minHeight: 40, minWidth: 52, background: ativo ? BRAND : 'transparent' }}
              >
                {String(v).replace('.', ',')}×
              </button>
            );
          })}
        </div>
      </div>

      <div ref={avaliacaoRef}>
        <Avaliacao
          aulaId={aula.id} anterior={anterior} chave={chave} destaque={terminou}
        />
      </div>

      {/* Partes da aula, na ordem do vídeo. */}
      <div className="rounded-2xl border border-border/60 p-4" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
        <h3 className="text-[14px] font-bold text-foreground">Nesta aula</h3>
        <ol className="mt-2 space-y-1.5">
          {aula.partes.map((p, i) => (
            <li key={p} className="flex gap-2.5 text-[14px] text-muted-foreground">
              <span className="w-5 flex-shrink-0 text-right font-bold tabular-nums text-foreground/70">{i + 1}</span>
              <span>{p}</span>
            </li>
          ))}
        </ol>
      </div>

      {proxima && (
        <button
          type="button" onClick={() => onAbrir(proxima.id)}
          className="w-full flex items-center gap-3 rounded-2xl border border-border/60 p-3 text-left hover:border-border transition-colors"
          style={{ background: 'hsl(var(--bg-card) / 0.5)' }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterDaAula(proxima.id)} alt="" width={112} height={63} loading="lazy"
               className="h-[63px] w-[112px] flex-shrink-0 rounded-lg object-cover bg-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-semibold text-muted-foreground">Próxima aula</span>
            <span className="block text-[15px] font-semibold text-foreground leading-snug">{proxima.titulo}</span>
          </span>
          <ChevronRight size={18} className="flex-shrink-0 text-muted-foreground" />
        </button>
      )}
    </section>
  );
}

// ── Player do YouTube (carrega só no play) ───────────────────────────────────
type YTPlayer = {
  setPlaybackRate: (v: number) => void;
  playVideo: () => void;
  destroy: () => void;
};

type YTEvento = { data: number; target: YTPlayer };
type YTApi = { Player: new (alvo: HTMLElement, opcoes: unknown) => YTPlayer };
type JanelaYT = { YT?: YTApi; onYouTubeIframeAPIReady?: () => void };

let promessaYT: Promise<YTApi> | null = null;
function carregarYT(): Promise<YTApi> {
  const w = window as unknown as JanelaYT;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (promessaYT) return promessaYT;
  promessaYT = new Promise((resolve, reject) => {
    const anterior = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { anterior?.(); if (w.YT) resolve(w.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { promessaYT = null; reject(new Error('youtube')); };
    document.head.appendChild(s);
  });
  return promessaYT;
}

function PlayerYoutube({ aula, vel, onVel, onFim }: {
  aula: Videoaula; vel: number; onVel: (v: number) => void; onFim: () => void;
}) {
  const [estado, setEstado] = useState<'capa' | 'carregando' | 'pronto' | 'erro'>('capa');
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  // Os eventos do YouTube são ligados uma vez, no play: leem o valor atual
  // por ref, atualizada depois de cada render.
  const velRef = useRef(vel);
  const onFimRef = useRef(onFim);
  const onVelRef = useRef(onVel);
  useEffect(() => {
    velRef.current = vel;
    onFimRef.current = onFim;
    onVelRef.current = onVel;
  });

  // Troca de velocidade pelos botões de fora.
  useEffect(() => { playerRef.current?.setPlaybackRate(vel); }, [vel]);

  // Sai da aula → derruba o player (para o som e solta a memória).
  useEffect(() => () => { playerRef.current?.destroy(); playerRef.current = null; }, []);

  async function tocar() {
    setEstado('carregando');
    try {
      const YT = await carregarYT();
      const host = hostRef.current;
      if (!host) return;
      // ⚠️ O YouTube TROCA o elemento pelo iframe. Por isso o alvo é um div
      // criado aqui, sem React dentro: um nó que o React desenhou e o YouTube
      // substituiu quebraria a desmontagem.
      host.replaceChildren();
      const alvo = document.createElement('div');
      host.appendChild(alvo);
      playerRef.current = new YT.Player(alvo, {
        host: 'https://www.youtube-nocookie.com',
        videoId: aula.youtube,
        width: '100%', height: '100%',
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: (e: YTEvento) => {
            e.target.setPlaybackRate(velRef.current);
            e.target.playVideo();
            setEstado('pronto');
          },
          onStateChange: (e: YTEvento) => { if (e.data === 0) onFimRef.current(); },
          // Mudou a velocidade pelo menu do próprio YouTube → os botões acompanham.
          onPlaybackRateChange: (e: YTEvento) => {
            if (Math.abs(e.data - velRef.current) > 0.01) onVelRef.current(e.data);
          },
          onError: () => setEstado('erro'),
        },
      });
    } catch {
      setEstado('erro');
    }
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
      <div ref={hostRef} className="absolute inset-0 [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
      {estado !== 'pronto' && (
        <button
          type="button" onClick={tocar} disabled={estado === 'carregando'}
          aria-label={estado === 'erro' ? 'Tentar abrir o vídeo de novo' : `Assistir: ${aula.titulo}`}
          className="absolute inset-0 grid place-items-center"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterDaAula(aula.id)} alt="" width={640} height={360}
               className="absolute inset-0 h-full w-full object-cover" />
          <span aria-hidden className="absolute inset-0 bg-black/25" />
          {estado === 'erro' ? (
            <span className="relative mx-4 rounded-2xl bg-black/80 px-4 py-3 text-center text-[14px] text-white">
              Não deu pra abrir o vídeo. Confira a internet e toque para tentar de novo.
            </span>
          ) : (
            <span className="relative grid h-16 w-16 place-items-center rounded-full text-white shadow-xl"
                  style={{ background: BRAND }}>
              {estado === 'carregando'
                ? <Loader2 size={26} className="animate-spin" />
                : <Play size={28} className="ml-1" fill="currentColor" />}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

// ── Avaliação (1 a 5 + comentário opcional) ──────────────────────────────────
function Avaliacao({ aulaId, anterior, chave, destaque }: {
  aulaId: string;
  anterior?: { nota: number; comentario: string };
  chave: string | null;
  destaque: boolean;
}) {
  const { mutate } = useSWRConfig();
  const [nota, setNota] = useState(anterior?.nota ?? 0);
  const [comentario, setComentario] = useState(anterior?.comentario ?? '');
  const [editando, setEditando] = useState(!anterior);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [enviou, setEnviou] = useState(false);

  // A nota que já existia chega depois (SWR) → entra uma vez, sem remontar.
  // Depois de enviar aqui, a resposta do servidor não apaga o agradecimento.
  const [base, setBase] = useState(anterior);
  if (anterior && !base && !enviou) {
    setBase(anterior);
    setNota(anterior.nota);
    setComentario(anterior.comentario);
    setEditando(false);
  }

  async function enviar() {
    if (!nota || enviando) return;
    setEnviando(true); setErro('');
    try {
      await api.videoaulas.avaliar({ aula: aulaId, nota, comentario: comentario.trim() || undefined });
      setEnviou(true); setEditando(false);
      if (chave) mutate(chave);
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : 'Não deu pra enviar. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  // Terminou o vídeo → a caixa ganha a borda da marca (é pra onde a tela rola).
  const caixa = 'rounded-2xl p-4';
  const estilo = {
    background: 'hsl(var(--bg-card) / 0.5)',
    border: destaque && editando ? `2px solid ${BRAND}` : '1px solid hsl(var(--border) / 0.6)',
  };

  if (!editando) {
    return (
      <div className={caixa} style={estilo} role="status" aria-live="polite">
        <p className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
          <Check size={17} style={{ color: BRAND }} />
          {enviou ? 'Obrigado! A sua avaliação chegou à equipe da Sora.' : `Você deu nota ${nota} de 5 a esta aula.`}
        </p>
        <button type="button" onClick={() => { setEditando(true); setEnviou(false); }}
                className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
                style={{ minHeight: 36 }}>
          <RotateCcw size={13} /> Mudar avaliação
        </button>
      </div>
    );
  }

  return (
    <div className={caixa} style={estilo}>
      <h3 className="text-[15px] font-bold text-foreground">
        {destaque ? 'Terminou! Esta aula te ajudou?' : 'Esta aula te ajudou?'}
      </h3>
      <p className="text-[13px] text-muted-foreground mt-0.5">De 1 (não ajudou) a 5 (ajudou muito).</p>

      <div role="radiogroup" aria-label="Nota da aula" className="mt-3 grid grid-cols-5 gap-2 max-w-sm">
        {[1, 2, 3, 4, 5].map((n) => {
          const ativo = nota === n;
          return (
            <button
              key={n} type="button" role="radio" aria-checked={ativo} onClick={() => setNota(n)}
              className={`rounded-xl text-[16px] font-bold tabular-nums transition-colors ${
                ativo ? 'text-white' : 'text-foreground border border-border/60 hover:border-border'}`}
              style={{ minHeight: 48, background: ativo ? BRAND : 'transparent' }}
            >
              {n}
            </button>
          );
        })}
      </div>

      <label className="mt-4 block">
        <span className="text-[13px] font-semibold text-foreground">
          O que dá pra melhorar? <span className="font-normal text-muted-foreground">(opcional)</span>
        </span>
        <textarea
          value={comentario} onChange={(e) => setComentario(e.target.value)} maxLength={2000} rows={3}
          placeholder="Ficou faltando alguma coisa? Algo foi rápido demais?"
          className="mt-1.5 w-full rounded-xl bg-transparent px-3 py-2.5 text-[16px] sm:text-[14px] text-foreground placeholder:text-muted-foreground/70 resize-y"
          style={{ border: '1px solid hsl(var(--border))' }}
        />
      </label>

      {erro && <p role="alert" className="mt-2 text-[13px] text-red-500">{erro}</p>}

      <button
        type="button" onClick={enviar} disabled={!nota || enviando}
        className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl px-5 text-[14px] font-bold text-white transition-opacity disabled:opacity-45"
        style={{ minHeight: 44, background: BRAND }}
      >
        {enviando && <Loader2 size={15} className="animate-spin" />}
        {base ? 'Salvar avaliação' : 'Enviar avaliação'}
      </button>
      {!nota && <span className="ml-3 text-[12px] text-muted-foreground">Escolha uma nota para enviar.</span>}
    </div>
  );
}
