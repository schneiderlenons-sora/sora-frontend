'use client';

// Consultor financeiro com IA — conversa com a Sora sobre a conta da pessoa.
// Backend: sora-backend/src/routes/consultor.js (créditos: migration 236).
// Os créditos aparecem sempre com "≈ N mensagens". Mudanças na conta (migration
// 237): a Sora só PROPÕE; o cartão embaixo da resposta confirma, cancela e desfaz.

import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import useSWR from 'swr';
import {
  ArrowUp, CalendarDays, Check, CircleAlert, Coins, HandCoins, Lightbulb, Loader2, Pencil, PiggyBank,
  Plus, RotateCcw, Sparkles, Target, Trash2, Undo2,
} from 'lucide-react';
import { api, type ConsultorAcao, type ConsultorMensagem, type ConsultorSaldo } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { useEhAppIos, useEhAppNativo } from '@/lib/useOrigem';
import PacotesCreditos from './PacotesCreditos';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { PACOTES_CREDITOS } from '@/lib/consultor-creditos';

const MAX_TEXTO = 1000;

const SUGESTOES = [
  { icone: CalendarDays, texto: 'Como foi meu mês até agora?' },
  { icone: Lightbulb, texto: 'Onde eu consigo economizar?' },
  { icone: HandCoins, texto: 'Quanto falta pra quitar minhas dívidas?' },
  { icone: PiggyBank, texto: 'Consigo guardar R$ 500 por mês?' },
];

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const nadaMuda = () => () => {};
const PACOTES_TEXTO = PACOTES_CREDITOS.map((p) => `${p.creditos} por R$ ${p.preco.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`).join(', ').replace(/, ([^,]*)$/, ' ou $1');

// ── Texto da Sora: **negrito**, listas com "- " e parágrafos. Sem HTML cru. ──
function Negritos({ texto }: { texto: string }) {
  const partes = texto.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {partes.map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4
        ? <strong key={i} className="font-semibold text-foreground">{p.slice(2, -2)}</strong>
        : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

function TextoSora({ texto }: { texto: string }) {
  const blocos: ReactNode[] = [];
  let lista: string[] = [];
  const fecharLista = () => {
    if (!lista.length) return;
    const itens = lista;
    blocos.push(
      <ul key={`l${blocos.length}`} className="space-y-1.5 pl-1">
        {itens.map((it, i) => (
          <li key={i} className="flex gap-2.5">
            <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
            <span className="min-w-0"><Negritos texto={it} /></span>
          </li>
        ))}
      </ul>,
    );
    lista = [];
  };
  for (const linha of texto.split('\n')) {
    const l = linha.trim();
    const item = l.match(/^[-*•]\s+(.*)$/) || l.match(/^\d+[.)]\s+(.*)$/);
    if (item) { lista.push(item[1]); continue; }
    fecharLista();
    if (l) blocos.push(<p key={`p${blocos.length}`}><Negritos texto={l} /></p>);
  }
  fecharLista();
  return <div className="space-y-3">{blocos}</div>;
}

function AvatarSora({ grande = false }: { grande?: boolean }) {
  return (
    <span aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-primary/15 text-primary ${grande ? 'h-14 w-14' : 'h-8 w-8'}`}>
      <Sparkles size={grande ? 24 : 15} />
    </span>
  );
}

// ── Saldo de créditos ─────────────────────────────────────────────────────────
function Saldo({ saldo, onComprar }: { saldo: ConsultorSaldo; onComprar?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card py-3 pl-4 pr-3">
      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 text-primary">
        <Coins size={17} />
      </span>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-foreground tabular-nums">{plural(saldo.total, 'crédito', 'créditos')}</p>
        <p className="text-xs text-muted-foreground tabular-nums">≈ {plural(saldo.rende, 'mensagem', 'mensagens')}</p>
      </div>
      {onComprar && (
        <button type="button" onClick={onComprar}
          className="ml-auto inline-flex min-h-10 items-center rounded-full px-3.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/10">
          Comprar
        </button>
      )}
    </div>
  );
}

function ComoFunciona({ saldo, vende }: { saldo: ConsultorSaldo; vende: boolean }) {
  return (
    <details className="group rounded-2xl border border-border/60 bg-card/60 px-4 py-3 text-sm">
      <summary className="cursor-pointer list-none font-medium text-foreground marker:hidden [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-2">
          Como funcionam os créditos
          <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
        </span>
      </summary>
      <ul className="mt-3 space-y-1.5 text-muted-foreground">
        <li>Uma pergunta comum usa 1 crédito. Análises maiores, que leem muita coisa da sua conta, usam 2 ou 3.</li>
        <li>
          Pela sua média, seus créditos rendem <strong className="text-foreground">≈ {plural(saldo.rende, 'mensagem', 'mensagens')}</strong>.
        </li>
        {saldo.mensal > 0
          ? <li>Seu plano inclui {plural(saldo.mensal, 'crédito', 'créditos')} por mês. Eles renovam no dia 1º e não acumulam.</li>
          : saldo.vitalicio
            ? <li>O acesso vitalício não inclui créditos do Consultor.{vende && ' Você pode assinar um pacote de créditos por mês.'}</li>
            : <li>Seu plano atual não inclui créditos do Consultor.</li>}
        {vende && <li>Pacotes: {PACOTES_TEXTO}, por mês. Os créditos comprados não vencem.</li>}
        {saldo.comprados > 0 && <li>Você tem {plural(saldo.comprados, 'crédito comprado', 'créditos comprados')}, que não vencem na virada do mês.</li>}
      </ul>
    </details>
  );
}

// Nos apps (iPhone/Android) nada se vende: o texto não fala em compra.
function SemCredito({ saldo, onComprar }: { saldo: ConsultorSaldo; onComprar?: () => void }) {
  const texto = saldo.mensal > 0
    ? `Seus créditos deste mês acabaram. Eles renovam no dia 1º.${onComprar ? ' Se precisar antes, assine um pacote de créditos.' : ''}`
    : saldo.vitalicio
      ? `O acesso vitalício não inclui créditos do Consultor.${onComprar ? ' Assine um pacote para conversar com a Sora.' : ''}`
      : 'Seu plano atual não inclui créditos do Consultor.';
  return (
    <div role="status" className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground sm:flex-row sm:items-center">
      <p className="flex-1">{texto}</p>
      {onComprar && (
        <button type="button" onClick={onComprar}
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 active:scale-[0.98]">
          Ver pacotes
        </button>
      )}
    </div>
  );
}

// ── Tela ─────────────────────────────────────────────────────────────────────
// ── Mudança proposta pela Sora: nada acontece até a pessoa confirmar. ──
const ICONE_ACAO = { lancar: Plus, editar_lancamento: Pencil, apagar_lancamento: Trash2, criar_meta: Target } as const;

function CartaoAcao({ acao, onMudou }: { acao: ConsultorAcao; onMudou: (a: ConsultorAcao) => void }) {
  const [ocupado, setOcupado] = useState<null | 'confirmar' | 'cancelar' | 'desfazer'>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const Icone = ICONE_ACAO[acao.tipo] ?? Sparkles;
  const apagar = acao.tipo === 'apagar_lancamento';

  async function fazer(oque: 'confirmar' | 'cancelar' | 'desfazer') {
    if (ocupado) return;
    setOcupado(oque); setAviso(null);
    try {
      const r = await api.consultor.acao(acao.id, oque);
      if (r.acao) onMudou(r.acao);
    } catch (err) {
      const e = err as Error & { body?: { acao?: ConsultorAcao | null } };
      if (e.body?.acao) onMudou(e.body.acao);
      setAviso(e.message || 'Não consegui fazer isso agora.');
    } finally {
      setOcupado(null);
    }
  }

  const pendente = acao.estado === 'pendente';
  const status = {
    pendente: null,
    executando: { icone: Loader2, texto: 'Fazendo…', cor: 'text-muted-foreground', gira: true },
    feita: { icone: Check, texto: 'Feito', cor: 'text-primary' },
    cancelada: { icone: null, texto: 'Cancelado. Nada mudou.', cor: 'text-muted-foreground' },
    desfeita: { icone: Undo2, texto: 'Desfeito. A conta voltou como estava.', cor: 'text-muted-foreground' },
    expirada: { icone: null, texto: 'Venceu sem confirmação. Se ainda quiser, peça de novo.', cor: 'text-muted-foreground' },
    erro: { icone: CircleAlert, texto: 'Não deu certo, e nada mudou. Tente de novo pedindo à Sora.', cor: 'text-destructive' },
  }[acao.estado];
  const apagada = acao.estado === 'cancelada' || acao.estado === 'expirada' || acao.estado === 'desfeita';

  return (
    <div className={`mt-3 rounded-2xl p-3.5 sm:p-4 ${pendente ? 'border border-primary/35 bg-card shadow-sm' : 'border border-border/50 bg-muted/40'}`}>
      <div className="flex items-start gap-3">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${apagar ? 'bg-destructive/10 text-destructive' : 'bg-primary/12 text-primary'} ${apagada ? 'opacity-50' : ''}`} aria-hidden>
          <Icone className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium leading-snug ${apagada ? 'text-muted-foreground line-through decoration-muted-foreground/40' : 'text-foreground'}`}>
            {acao.resumo}
          </p>
          {pendente && <p className="mt-1 text-xs text-muted-foreground">Nada foi feito ainda. Confira e confirme.</p>}
          {/* Com o motivo do servidor (aviso), o texto genérico de erro sobra. */}
          {status && !(aviso && acao.estado === 'erro') && (
            <p className={`mt-1 inline-flex items-center gap-1.5 text-xs font-medium ${status.cor}`} role="status">
              {status.icone && <status.icone className={`h-3.5 w-3.5 ${'gira' in status && status.gira ? 'animate-spin' : ''}`} aria-hidden />}
              {status.texto}
            </p>
          )}
        </div>
      </div>
      {(pendente || (acao.estado === 'feita' && acao.pode_desfazer)) && (
        <div className="mt-3 flex flex-wrap gap-2 pl-11">
          {pendente ? (
            <>
              <button type="button" onClick={() => fazer('confirmar')} disabled={!!ocupado}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition active:scale-[0.97] disabled:opacity-60 ${apagar ? 'bg-destructive text-white hover:bg-destructive/90' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}>
                {ocupado === 'confirmar' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                {apagar ? 'Apagar' : 'Confirmar'}
              </button>
              <button type="button" onClick={() => fazer('cancelar')} disabled={!!ocupado}
                className="inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60">
                {ocupado === 'cancelar' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : 'Cancelar'}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => fazer('desfazer')} disabled={!!ocupado}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60"
              style={{ border: '1px solid var(--border)' }}>
              {ocupado === 'desfazer' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Undo2 className="h-4 w-4" aria-hidden />}
              Desfazer
            </button>
          )}
        </div>
      )}
      {aviso && <p className="mt-2 pl-11 text-xs text-destructive" role="alert">{aviso}</p>}
    </div>
  );
}

export default function ConsultorClient() {
  const { data: estado, error, mutate } = useSWR(chave.consultor(), () => api.consultor.estado(), {
    revalidateOnFocus: false,
  });
  const pronto = estado && estado.liberado && !estado.liberando ? estado : null;
  // O que mudou nesta visita fica por cima do que veio do servidor.
  const [locais, setLocais] = useState<ConsultorMensagem[] | null>(null);
  const [saldoLocal, setSaldo] = useState<ConsultorSaldo | null>(null);
  const mensagens = locais ?? pronto?.mensagens ?? [];
  const saldo = saldoLocal ?? pronto?.saldo ?? null;
  const setMensagens = (f: (m: ConsultorMensagem[]) => ConsultorMensagem[]) =>
    setLocais((prev) => f(prev ?? pronto?.mensagens ?? []));
  const erroAbrir = error ? (error instanceof Error ? error.message : 'Não consegui abrir o Consultor agora.') : null;
  const carregar = () => { mutate(); };
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<{ erro: string; pergunta: string } | null>(null);
  const [confirmarLimpar, setConfirmarLimpar] = useState(false);
  const fimRef = useRef<HTMLDivElement>(null);
  const campoRef = useRef<HTMLTextAreaElement>(null);

  // Desce até o fim quando a conversa cresce. Quem rola é o <main> do painel.
  useEffect(() => {
    if (!mensagens.length && !enviando) return;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const rolagem = fimRef.current?.closest('main');
    if (rolagem) rolagem.scrollTo({ top: rolagem.scrollHeight, behavior });
    else window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
  }, [mensagens.length, enviando]);

  // A tela tem o próprio campo embaixo: esconde o "+" da barra do celular, que
  // ficaria por cima dele (mesmo sinal do ReagendarTarefas).
  useEffect(() => {
    document.body.dataset.rodapeAberto = '1';
    return () => { delete document.body.dataset.rodapeAberto; };
  }, []);

  // O campo cresce com o texto, até um teto.
  useEffect(() => {
    const el = campoRef.current;
    if (!el) return;
    // Vazio fica com 1 linha: o placeholder quebrado não pode esticar o campo.
    if (!texto) { el.style.height = ''; return; }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [texto]);

  const semCredito = !!saldo && saldo.total < 1;

  // Venda de créditos: só no site (no app de iPhone nada se vende; no Android, só pela Play).
  const ios = useEhAppIos(), android = useEhAppNativo();
  // No servidor ainda não dá pra saber se é o app: sem botão de compra até montar.
  const montado = useSyncExternalStore(nadaMuda, () => true, () => false);
  const vende = montado && !ios && !android && !!saldo;
  const [pacotesAberto, setPacotesAberto] = useState(false);
  const abrirPacotes = vende ? () => setPacotesAberto(true) : undefined;
  const [avisoCompra, setAvisoCompra] = useState('');

  // Voltou do pagamento: os créditos entram pela fatura paga (webhook). Confere
  // algumas vezes, sem depender de a pessoa recarregar.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('creditos') !== 'ok') return;
    url.searchParams.delete('creditos');
    window.history.replaceState(null, '', url.pathname + url.search);
    let vivo = true;
    (async () => {
      setAvisoCompra('Pagamento recebido. Seus créditos entram em instantes…');
      const antes = (await api.consultor.estado().catch(() => null));
      const base = antes && antes.liberado && !antes.liberando ? antes.saldo.comprados : 0;
      for (let i = 0; i < 6 && vivo; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const e = await api.consultor.estado().catch(() => null);
        if (!vivo) return;
        if (e && e.liberado && !e.liberando && e.saldo.comprados > base) {
          setSaldo(null); void mutate(e, { revalidate: false });
          setAvisoCompra(`Pronto! Agora você tem ${plural(e.saldo.total, 'crédito', 'créditos')}.`);
          return;
        }
      }
      if (vivo) { setSaldo(null); void mutate(); setAvisoCompra('Seu pagamento está sendo confirmado. Os créditos aparecem aqui em alguns minutos.'); }
    })();
    return () => { vivo = false; };
  }, [mutate]);

  async function enviar(pergunta: string) {
    const t = pergunta.trim();
    if (!t || enviando || semCredito) return;
    setFalha(null);
    setConfirmarLimpar(false);
    setMensagens((m) => [...m, { id: `p${Date.now()}`, papel: 'pessoa', texto: t }]);
    setTexto('');
    setEnviando(true);
    try {
      const r = await api.consultor.enviar(t);
      setMensagens((m) => [...m, { id: `s${Date.now()}`, papel: 'sora', texto: r.texto, creditos: r.creditos, acoes: r.acoes }]);
      setSaldo(r.saldo);
    } catch (err) {
      const e = err as Error & { status?: number; body?: { saldo?: ConsultorSaldo } };
      // A pergunta não foi respondida: sai da conversa e volta pro campo.
      setMensagens((m) => m.slice(0, -1));
      if (e.status === 402 && e.body?.saldo) { setSaldo(e.body.saldo); setTexto(t); }
      else setFalha({ erro: e.message || 'Não consegui responder agora.', pergunta: t });
    } finally {
      setEnviando(false);
    }
  }

  // Uma proposta mudou de estado (confirmada, cancelada, desfeita).
  function acaoMudou(nova: ConsultorAcao) {
    setMensagens((ms) => ms.map((m) => (m.acoes?.some((a) => a.id === nova.id)
      ? { ...m, acoes: m.acoes.map((a) => (a.id === nova.id ? nova : a)) } : m)));
  }

  async function limpar() {
    try {
      await api.consultor.limpar();
      setLocais([]);
      setFalha(null);
    } catch (err) {
      setFalha({ erro: err instanceof Error ? err.message : 'Não consegui apagar a conversa agora.', pergunta: '' });
    } finally {
      setConfirmarLimpar(false);
    }
  }

  function teclou(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // No computador, Enter envia e Shift+Enter quebra a linha. No toque, Enter quebra.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    enviar(texto);
  }

  // ── Estados de abertura ──
  if (erroAbrir) {
    return (
      <Moldura>
        <div role="alert" className="rounded-2xl border border-border/70 bg-card p-6 text-center">
          <p className="text-sm text-foreground">{erroAbrir}</p>
          <button onClick={carregar}
            className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">
            Tentar de novo
          </button>
        </div>
      </Moldura>
    );
  }
  if (!estado) {
    return (
      <Moldura>
        <div className="flex items-center gap-3 py-16 text-sm text-muted-foreground" aria-busy="true">
          <Loader2 size={18} className="animate-spin" /> Abrindo o Consultor…
        </div>
      </Moldura>
    );
  }
  if (!estado.liberado || estado.liberando) {
    return (
      <Moldura>
        <div className="rounded-2xl border border-border/70 bg-card p-6 text-center">
          <div className="mx-auto mb-3 w-fit"><AvatarSora grande /></div>
          <p className="font-medium text-foreground">
            {estado.liberado ? 'O Consultor está sendo liberado.' : 'O Consultor não está disponível na sua conta agora.'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {estado.liberado ? 'Tente de novo em alguns minutos.' : 'Assim que estiver pronto, ele aparece aqui.'}
          </p>
        </div>
      </Moldura>
    );
  }

  const vazio = mensagens.length === 0 && !enviando;

  return (
    <Moldura
      direita={saldo && <Saldo saldo={saldo} onComprar={abrirPacotes} />}
      acao={mensagens.length > 0 && (
        confirmarLimpar ? (
          <span className="inline-flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Apagar a conversa?</span>
            <button onClick={limpar} className="min-h-11 rounded-xl px-3 font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400">Apagar</button>
            <button onClick={() => setConfirmarLimpar(false)} className="min-h-11 rounded-xl px-3 font-medium hover:bg-muted">Cancelar</button>
          </span>
        ) : (
          <button onClick={() => setConfirmarLimpar(true)} disabled={enviando}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
            <RotateCcw size={15} /> Nova conversa
          </button>
        )
      )}
    >
      {avisoCompra && (
        <p role="status" className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm font-medium text-foreground">{avisoCompra}</p>
      )}
      {saldo && vazio && <ComoFunciona saldo={saldo} vende={vende} />}
      {pacotesAberto && saldo && (
        <PacotesCreditos media={saldo.media} vitalicio={saldo.vitalicio}
          onFechar={() => setPacotesAberto(false)} onMudou={() => { setSaldo(null); void mutate(); }} />
      )}

      {vazio ? (
        <div className="flex flex-col items-center px-2 pb-6 pt-8 text-center sm:pt-12">
          <AvatarSora grande />
          <h2 className="mt-4 text-xl font-semibold text-foreground">O que você quer saber sobre o seu dinheiro?</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            A Sora lê a sua conta para responder com os seus números: gastos, faturas, dívidas, metas e mais.
          </p>
          {semCredito && saldo ? <div className="mt-6 w-full text-left"><SemCredito saldo={saldo} onComprar={abrirPacotes} /></div> : (
          <div className="mt-7 grid w-full gap-2.5 sm:grid-cols-2">
            {SUGESTOES.map(({ icone: Icone, texto: s }) => (
              <button key={s} onClick={() => enviar(s)}
                className="flex min-h-12 items-center gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3 text-left text-sm text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 disabled:opacity-50">
                <Icone size={17} className="shrink-0 text-primary" aria-hidden />
                {s}
              </button>
            ))}
          </div>
          )}
          <AtalhoValeAPena />
        </div>
      ) : (
        <div role="log" aria-live="polite" aria-label="Conversa com a Sora" className="space-y-6 pt-2">
          {mensagens.map((m, i) => (m.papel === 'pessoa' ? (
            <div key={m.id ?? i} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary/12 px-4 py-2.5 text-[15px] leading-relaxed text-foreground">
                {m.texto}
              </p>
            </div>
          ) : (
            <div key={m.id ?? i} className="flex gap-3">
              <AvatarSora />
              <div className="min-w-0 flex-1 pt-1 text-[15px] leading-relaxed text-foreground/90">
                <TextoSora texto={m.texto} />
                {m.acoes?.map((a) => <CartaoAcao key={a.id} acao={a} onMudou={acaoMudou} />)}
                {!!m.creditos && (
                  <p className="mt-2 text-xs text-muted-foreground tabular-nums">{plural(m.creditos, 'crédito', 'créditos')}</p>
                )}
              </div>
            </div>
          )))}
          {enviando && (
            <div className="flex items-center gap-3" aria-busy="true">
              <AvatarSora />
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="h-1.5 w-1.5 rounded-full bg-primary/70 motion-safe:animate-bounce"
                      style={{ animationDelay: `${d * 120}ms` }} />
                  ))}
                </span>
                Consultando sua conta…
              </span>
            </div>
          )}
        </div>
      )}

      {semCredito && saldo && !vazio && <div className="mt-6"><SemCredito saldo={saldo} onComprar={abrirPacotes} /></div>}

      {falha && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-foreground">
          <span>{falha.erro}</span>
          {falha.pergunta && (
            <button onClick={() => enviar(falha.pergunta)} className="font-semibold text-red-600 underline-offset-2 hover:underline dark:text-red-400">
              Tentar de novo
            </button>
          )}
        </div>
      )}

      {/* Campo preso embaixo. A margem negativa anula o respiro do <main> do
          painel (DashboardLayout: pb de 5,5rem + área segura no celular, 1,5rem
          no computador) e o padding devolve o mesmo espaço por dentro: assim o
          bloco vai até o fim da rolagem, cobre o vão atrás da barra de navegação
          e não pula quando a conversa chega ao fim. O `bottom` negativo é porque o
          sticky conta a partir do padding do <main>, não da borda da tela. */}
      <div ref={fimRef}
        className="sticky z-10 mt-6 -bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] -mb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] bg-gradient-to-t from-background from-85% to-transparent pb-[calc(env(safe-area-inset-bottom,0px)+4.75rem)] pt-4 md:-bottom-6 md:-mb-6 md:pb-6">
        <form onSubmit={(e) => { e.preventDefault(); enviar(texto); }}
          className="flex items-end gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm focus-within:border-primary/60">
          <label htmlFor="consultor-pergunta" className="sr-only">Sua pergunta</label>
          <textarea id="consultor-pergunta" ref={campoRef} rows={1} value={texto} maxLength={MAX_TEXTO}
            onChange={(e) => setTexto(e.target.value)} onKeyDown={teclou}
            disabled={semCredito} placeholder={semCredito ? 'Sem créditos no momento' : 'Faça sua pergunta…'}
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed" />
          <button type="submit" aria-label="Enviar pergunta" disabled={!texto.trim() || enviando || semCredito}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-white transition-opacity hover:opacity-90 disabled:opacity-40">
            {enviando ? <Loader2 size={18} className="animate-spin" /> : <ArrowUp size={19} />}
          </button>
        </form>
        <p className="mt-2 px-1 text-center text-[11px] leading-snug text-muted-foreground">
          {texto.length > MAX_TEXTO * 0.8
            ? `${texto.length.toLocaleString('pt-BR')} de 1.000 caracteres`
            : 'A Sora consulta a sua conta para responder e não indica investimentos específicos.'}
        </p>
      </div>
    </Moldura>
  );
}

/**
 * "Pensando numa compra?" — leva ao Vale a pena?, onde o Oráculo faz a conta
 * sem gastar crédito. Só pra quem tem a aba (todo plano pago, menos o grátis).
 */
function AtalhoValeAPena() {
  const { podeUsar } = useAuth();
  if (!podeUsar('vale_a_pena')) return null;
  return (
    <Link href="/vale-a-pena"
      className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/agentes/oraculo-thumb.jpg" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-xl object-cover" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">Pensando numa compra?</span>
        <span className="block text-sm text-muted-foreground">No Vale a pena?, o Oráculo diz se cabe no seu bolso. Não gasta créditos.</span>
      </span>
      <span aria-hidden className="shrink-0 text-muted-foreground">›</span>
    </Link>
  );
}

// ⚠️ ALINHADA À ESQUERDA, como as outras abas (max-w-7xl mx-auto). Era
// `mx-auto max-w-3xl`: no PC a coluna inteira ia pro meio da tela e o título
// ficava longe da barra lateral, diferente de todas as outras abas. A conversa
// continua numa coluna de leitura (max-w-4xl), só que começando na mesma
// margem das outras telas.
function Moldura({ children, direita, acao }: { children: ReactNode; direita?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl animate-fade-in">
    <div className="max-w-4xl space-y-4">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-primary/10 px-2.5 py-1">
            <Sparkles size={12} className="text-primary" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">Novo</span>
          </div>
          <h1 className="text-3xl font-bold leading-none tracking-tight text-foreground sm:text-4xl">Consultor</h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">Converse com a Sora sobre a sua vida financeira.</p>
        </div>
        {direita}
      </header>
      {acao && <div className="flex justify-end">{acao}</div>}
      {children}
    </div>
    </div>
  );
}
