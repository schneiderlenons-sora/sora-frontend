'use client';

// Pacotes de créditos do Consultor (assinatura mensal, migration 238).
// Rota: app/api/stripe/consultor-creditos. Regras: lib/consultor-creditos.ts.
// ⚠️ SÓ NO SITE: quem abre esta janela já confere que não é o app (iPhone/Android).

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CreditCard, Loader2, X } from 'lucide-react';
import { PACOTES_CREDITOS, mensagensDoPacote } from '@/lib/consultor-creditos';

/** Preço da Sora: sempre em real, qualquer que seja a moeda do grupo. */
const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

type Situacao = {
  renova: string | null;
  pacote: { creditos: number; preco: number; cancelada: boolean; pendente: boolean } | null;
};

async function pedir<T = Situacao>(metodo: string, corpo?: object): Promise<T> {
  const r = await fetch('/api/stripe/consultor-creditos', {
    method: metodo, cache: 'no-store',
    ...(corpo ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.erro || 'Não consegui agora. Tente de novo em instantes.');
  return d as T;
}

export default function PacotesCreditos({ media, vitalicio, onFechar, onMudou }: {
  media: number; vitalicio: boolean; onFechar: () => void; onMudou: () => void;
}) {
  const [sit, setSit] = useState<Situacao | null>(null);
  const [creditos, setCreditos] = useState(60);
  const [ocupado, setOcupado] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  const aplicar = useCallback((s: Situacao) => {
    setSit(s);
    if (s.pacote) setCreditos(s.pacote.creditos);
  }, []);
  // Sem saber se a pessoa já assina, não dá pra oferecer: erro aqui só deixa fechar.
  useEffect(() => { pedir('GET').then(aplicar).catch((e) => setErro(e.message)); }, [aplicar]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onFechar]);

  const atual = sit?.pacote ?? null;
  const escolhido = PACOTES_CREDITOS.find((p) => p.creditos === creditos)!;
  const mesmo = !!atual && atual.creditos === creditos;
  const troca = !!atual && !mesmo && !atual.pendente;
  const diaDoMes = new Date().toLocaleDateString('pt-BR', { day: 'numeric', timeZone: 'America/Sao_Paulo' });

  const escolher = (c: number) => { setCreditos(c); setErro(''); setOk(''); setCancelando(false); };

  async function confirmar() {
    if (ocupado) return;
    setOcupado(true); setErro(''); setOk('');
    try {
      const r = await pedir<Situacao & { url?: string }>('POST', { creditos });
      if (r.url) { window.location.href = r.url; return; }
      aplicar(r); onMudou();
      setOk(mesmo ? 'Pronto! Seu pacote continua.' : `Pronto! Seu pacote agora é o de ${r.pacote?.creditos ?? creditos} créditos. Eles entram em instantes.`);
    } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  }
  async function cancelar() {
    if (ocupado) return;
    setOcupado(true); setErro(''); setOk('');
    try {
      const r = await pedir('DELETE');
      aplicar(r); onMudou(); setCancelando(false);
      setOk('Cancelado. Nada mais será cobrado, e os créditos que você já tem continuam seus.');
    } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  }
  async function cobranca() {
    if (ocupado) return;
    setOcupado(true); setErro('');
    try {
      const r = await fetch('/api/stripe/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ de: 'consultor' }) });
      const d = await r.json().catch(() => ({}));
      if (d?.url) { window.location.href = d.url; return; }
    } catch { /* cai no aviso abaixo */ }
    setErro('Não consegui abrir a cobrança. Tente de novo.');
    setOcupado(false);
  }

  const rotulo = !atual ? `Assinar ${creditos} créditos por ${reais(escolhido.preco)}/mês`
    : mesmo ? 'Manter meu pacote'
    : `Trocar para ${creditos} créditos`;
  const mostraBotao = !atual || (mesmo ? atual.cancelada : !atual.pendente);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-labelledby="creditos-titulo" onClick={(e) => e.stopPropagation()}
           className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-card rounded-3xl border border-border shadow-2xl p-5 sm:p-6 animate-[slide-up_300ms_ease-out_both]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="creditos-titulo" className="text-lg font-bold text-foreground">Créditos do Consultor</h3>
            <p className="text-[13px] text-muted-foreground mt-0.5">Todo mês, somados aos que você já tem.</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="w-11 h-11 -mr-2 -mt-2 grid place-items-center rounded-xl text-muted-foreground hover:bg-foreground/10"><X size={18} /></button>
        </div>

        {!sit ? (
          <div className="py-16 grid place-items-center text-center">
            {erro ? <p role="alert" className="text-sm text-red-500">{erro}</p> : <Loader2 size={22} className="animate-spin text-primary" />}
          </div>
        ) : (
          <>
            {atual?.pendente && (
              <p role="alert" className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3 text-[13px] text-foreground">
                O último pagamento do seu pacote não passou no cartão. Atualize o cartão em <b>Cobrança e cartão</b>.
              </p>
            )}
            {atual && !atual.pendente && sit.renova && (
              <p className="mt-4 rounded-xl bg-muted/60 px-3.5 py-3 text-[13px] text-foreground">
                Você assina <b>{atual.creditos} créditos por mês</b>. {atual.cancelada ? <>Cancelado: não renova em <b>{dia(sit.renova)}</b>.</> : <>Renova em <b>{dia(sit.renova)}</b>.</>}
              </p>
            )}

            <div role="radiogroup" aria-label="Pacote" className="mt-4 space-y-2">
              {PACOTES_CREDITOS.map((p) => {
                const on = creditos === p.creditos;
                return (
                  <button key={p.creditos} type="button" role="radio" aria-checked={on} onClick={() => escolher(p.creditos)}
                          className="w-full flex items-center gap-3 rounded-2xl p-3.5 text-left transition-colors"
                          style={{ border: `1px solid ${on ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`, background: on ? 'color-mix(in srgb, hsl(var(--primary)) 9%, transparent)' : 'transparent' }}>
                    <span className="w-5 h-5 rounded-full grid place-items-center flex-shrink-0" style={{ border: `1px solid ${on ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`, background: on ? 'hsl(var(--primary))' : 'transparent' }}>
                      {on && <Check size={13} className="text-white" aria-hidden />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-bold text-foreground">{p.creditos} créditos{atual?.creditos === p.creditos && <span className="ml-2 text-[12px] font-semibold text-primary">Seu pacote</span>}</span>
                      <span className="block text-[12px] text-muted-foreground tabular-nums">≈ {mensagensDoPacote(p.creditos, media)} mensagens por mês</span>
                    </span>
                    <span className="text-sm font-bold text-foreground tabular-nums whitespace-nowrap">{reais(p.preco)}/mês</span>
                  </button>
                );
              })}
            </div>

            {troca && (
              <p className="mt-3 text-[13px] text-muted-foreground">
                Hoje você paga <b className="text-foreground">{reais(escolhido.preco)}</b> e os {escolhido.creditos} créditos entram na hora. A renovação passa a ser todo dia {diaDoMes}. Os créditos que você já tem continuam.
              </p>
            )}

            {erro && <p role="alert" className="mt-3 text-[13px] text-red-500">{erro}</p>}
            {ok && <p role="status" className="mt-3 text-[13px] font-medium text-foreground">{ok}</p>}

            {mostraBotao && (
              <button type="button" onClick={confirmar} disabled={ocupado}
                      className="mt-4 w-full min-h-12 rounded-2xl bg-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-transform">
                {ocupado && <Loader2 size={16} className="animate-spin" />}{rotulo}
              </button>
            )}

            <p className="mt-3 text-[12px] text-muted-foreground leading-relaxed">
              Cobrado à parte{vitalicio ? '. Seu acesso vitalício continua igual, sem mensalidade.' : ' do seu plano.'} Os créditos comprados não vencem. Cancele quando quiser: os que você já tem continuam seus.
            </p>

            {atual && (
              <div className="mt-3 pt-3 border-t border-border">
                {cancelando ? (
                  <div>
                    <p className="text-[13px] text-foreground">Cancelar o pacote? Ele não renova{sit.renova ? ` em ${dia(sit.renova)}` : ''}, e os créditos que você já tem continuam seus.</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setCancelando(false)} className="min-h-11 rounded-xl border border-border text-sm font-semibold text-foreground">Voltar</button>
                      <button type="button" onClick={cancelar} disabled={ocupado} className="min-h-11 rounded-xl border border-red-500/50 text-sm font-semibold text-red-500 disabled:opacity-50">Cancelar pacote</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-between gap-x-4">
                    <button type="button" onClick={cobranca} disabled={ocupado} className="min-h-11 inline-flex items-center gap-1.5 text-[13px] font-semibold text-foreground hover:underline underline-offset-4"><CreditCard size={14} aria-hidden /> Cobrança e cartão</button>
                    {!atual.cancelada && <button type="button" onClick={() => setCancelando(true)} className="min-h-11 text-[13px] font-semibold text-muted-foreground hover:text-red-500">Cancelar pacote</button>}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
