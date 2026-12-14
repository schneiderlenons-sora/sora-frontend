'use client';

// Barra "X de 500 MB" do Drive e a janela do espaço extra (pacotes pagos).
// A regra do limite mora no backend (services/espacoDrive.js): o uso é medido no
// armazenamento e o servidor recusa o que não cabe. Preços em lib/espaco-drive.ts.
//
// ⚠️ SÓ NO SITE: no app de iPhone nada se vende e no Android a venda é só pela
// Play. Nos dois, a barra aparece sem botão e sem falar em pacote.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CreditCard, HardDrive, Loader2, Plus, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useEhAppIos, useEhAppNativo } from '@/lib/useOrigem';
import { PACOTES_DRIVE, fmtEspaco, type IntervaloDrive } from '@/lib/espaco-drive';

const BASE = 500 * 1024 * 1024, GB = 1024 ** 3;
export const chaveEspaco = (phone: string) => `dados:espaco:${phone}`;
export const useEspaco = (phone: string) => useApi(chaveEspaco(phone), () => api.dados.arquivo.espaco(phone), { portao: false });

/** Preço da Sora: sempre em real, qualquer que seja a moeda do grupo. */
const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const precoDe = (p: { mensal: number; anual: number }, i: IntervaloDrive) => (i === 'anual' ? `${reais(p.anual)}/ano` : `${reais(p.mensal)}/mês`);
const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

type Situacao = {
  gb: number; ate: string | null; renova: string | null;
  pacote: { gb: number; intervalo: IntervaloDrive; cancelada: boolean; pendente: boolean } | null;
};

async function pedir<T = Situacao>(metodo: string, corpo?: object): Promise<T> {
  const r = await fetch('/api/stripe/espaco-drive', {
    method: metodo, cache: 'no-store',
    ...(corpo ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.erro || 'Não consegui agora. Tente de novo em instantes.');
  return d as T;
}

export default function EspacoDrive({ phone }: { phone: string }) {
  const { data, mutate } = useEspaco(phone);
  const ios = useEhAppIos(), android = useEhAppNativo();
  // Só depois de montar dá pra saber se é o app: antes disso, sem botão.
  const [montado, setMontado] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [aviso, setAviso] = useState('');
  useEffect(() => setMontado(true), []);

  // Voltou do pagamento. Confere com o Stripe na hora, sem depender do aviso dele.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('espaco') !== 'ok') return;
    let vivo = true;
    (async () => {
      setAviso('Pagamento recebido. Liberando seu espaço…');
      for (let i = 0; i < 5 && vivo; i++) {
        const s = await pedir('GET').catch(() => null);
        if (!vivo) return;
        if (s?.gb) { setAviso(`Pronto! Seu Drive agora tem ${fmtEspaco(BASE + s.gb * GB)}.`); void mutate(); break; }
        if (i === 4) setAviso('Seu pagamento está sendo confirmado. O espaço aparece aqui em alguns minutos.');
        else await new Promise((r) => setTimeout(r, 2500));
      }
      if (!vivo) return;
      url.searchParams.delete('espaco');
      window.history.replaceState(null, '', url.pathname + url.search);
    })();
    return () => { vivo = false; };
  }, [mutate]);

  if (!data || data.usado == null || !data.limite) return null;
  const vende = montado && !ios && !android && !!data.vende;
  const extra = data.gb_extra || 0;
  const pct = Math.min(100, (data.usado / data.limite) * 100);
  const cor = pct >= 95 ? '#dc2626' : pct >= 80 ? '#d97706' : 'hsl(var(--primary))';
  const frase = pct >= 100 ? `Seu Drive está cheio. Apague arquivos que não usa mais ${vende ? 'ou aumente o espaço.' : 'pra liberar espaço.'}`
    : pct >= 80 ? 'Seu Drive está quase cheio.'
    : extra > 0 ? `500 MB + ${extra} GB extras` : 'Vai guardar muita coisa?';
  return (
    <div className="rounded-2xl border border-border/40 px-4 py-3" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><HardDrive size={14} aria-hidden /> Espaço do Drive</span>
        <span className="tabular-nums text-muted-foreground"><b className="text-foreground">{fmtEspaco(data.usado)}</b> de {fmtEspaco(data.limite)}</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-label="Espaço usado do Drive"
           aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <div className="h-full rounded-full transition-all" style={{ width: `${data.usado > 0 ? Math.max(pct, 1) : 0}%`, background: cor }} />
      </div>
      {aviso && <p role="status" className="mt-2 text-[13px] font-medium text-foreground">{aviso}</p>}
      {(vende || pct >= 80) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 -mb-1.5">
          <p className={`text-[12px] py-1.5 ${pct >= 80 ? 'font-medium' : 'text-muted-foreground'}`} style={pct >= 80 ? { color: cor } : undefined}>{frase}</p>
          {vende && (
            <button type="button" onClick={() => setAberto(true)} className="inline-flex items-center gap-1 min-h-11 text-[13px] font-bold text-primary hover:underline underline-offset-4">
              {extra > 0 ? 'Gerenciar espaço' : <><Plus size={14} aria-hidden /> Aumentar espaço</>}
            </button>
          )}
        </div>
      )}
      {aberto && vende && <ModalEspaco usado={data.usado} onFechar={() => setAberto(false)} onMudou={() => void mutate()} />}
    </div>
  );
}

function ModalEspaco({ usado, onFechar, onMudou }: { usado: number; onFechar: () => void; onMudou: () => void }) {
  const { perfil } = useAuth();
  const [sit, setSit] = useState<Situacao | null>(null);
  const [intervalo, setIntervalo] = useState<IntervaloDrive>('mensal');
  const [gb, setGb] = useState(5);
  const [previa, setPrevia] = useState<{ chave: string; hoje: number; credito: number } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');

  const aplicar = useCallback((s: Situacao) => {
    setSit(s);
    if (s.pacote) { setGb(s.pacote.gb); setIntervalo(s.pacote.intervalo); }
  }, []);
  // Sem saber se a pessoa já assina, não dá pra oferecer: erro aqui só deixa fechar.
  useEffect(() => { pedir('GET').then(aplicar).catch((e) => setErro(e.message)); }, [aplicar]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onFechar]);

  const atual = sit?.pacote ?? null;
  const escolhido = PACOTES_DRIVE.find((p) => p.gb === gb)!;
  const mesmo = !!atual && atual.gb === gb && atual.intervalo === intervalo;
  const troca = !!atual && !mesmo && !atual.pendente;
  const chave = `${gb}-${intervalo}`;

  // Trocando de pacote, mostra quanto cai no cartão AGORA antes de confirmar.
  useEffect(() => {
    if (!troca) return;
    let vivo = true;
    pedir<{ hoje: number; credito?: number }>('POST', { gb, intervalo, simular: true })
      .then((r) => { if (vivo) setPrevia({ chave, hoje: r.hoje, credito: r.credito || 0 }); })
      .catch((e) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [troca, gb, intervalo, chave]);
  const conta = previa?.chave === chave ? previa : null;

  const escolher = (p: { gb?: number; intervalo?: IntervaloDrive }) => {
    if (p.gb) setGb(p.gb);
    if (p.intervalo) setIntervalo(p.intervalo);
    setErro(''); setOk(''); setCancelando(false);
  };

  async function confirmar() {
    if (ocupado) return;
    setOcupado(true); setErro(''); setOk('');
    try {
      const r = await pedir<Situacao & { url?: string }>('POST', { gb, intervalo });
      if (r.url) { window.location.href = r.url; return; }
      aplicar(r); onMudou();
      setOk(`Pronto! Seu pacote é o de ${r.pacote?.gb ?? gb} GB.`);
    } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  }
  async function cancelar() {
    if (ocupado) return;
    setOcupado(true); setErro(''); setOk('');
    try {
      const r = await pedir('DELETE');
      aplicar(r); onMudou(); setCancelando(false);
      setOk('Cancelado. Nada mais será cobrado.');
    } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  }
  async function cobranca() {
    if (ocupado) return;
    setOcupado(true); setErro('');
    try {
      const r = await fetch('/api/stripe/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ de: 'drive' }) });
      const d = await r.json().catch(() => ({}));
      if (d?.url) { window.location.href = d.url; return; }
    } catch { /* cai no aviso abaixo */ }
    setErro('Não consegui abrir a cobrança. Tente de novo.');
    setOcupado(false);
  }

  const rotulo = !atual ? `Contratar ${gb} GB por ${precoDe(escolhido, intervalo)}`
    : mesmo ? 'Manter meu pacote'
    : atual.gb === gb ? `Passar para o ${intervalo}` : `Trocar para ${gb} GB`;
  const mostraBotao = !atual || (mesmo ? atual.cancelada : !atual.pendente);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-labelledby="espaco-titulo" onClick={(e) => e.stopPropagation()}
           className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-card rounded-3xl border border-border shadow-2xl p-5 sm:p-6 animate-[slide-up_300ms_ease-out_both]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="espaco-titulo" className="text-lg font-bold text-foreground">Mais espaço no Drive</h3>
            <p className="text-[13px] text-muted-foreground mt-0.5">Soma aos 500 MB que você já tem.</p>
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
                O último pagamento do seu espaço extra não passou no cartão. Atualize o cartão em <b>Cobrança e cartão</b>.
              </p>
            )}
            {atual && !atual.pendente && sit.renova && (
              <p className="mt-4 rounded-xl bg-muted/60 px-3.5 py-3 text-[13px] text-foreground">
                Você tem <b>+{atual.gb} GB</b> no plano {atual.intervalo}. {atual.cancelada ? <>Cancelado: vale até <b>{dia(sit.renova)}</b>.</> : <>Renova em <b>{dia(sit.renova)}</b>.</>}
              </p>
            )}

            <div role="radiogroup" aria-label="Como pagar" className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-2xl border border-border">
              {(['mensal', 'anual'] as const).map((i) => (
                <button key={i} type="button" role="radio" aria-checked={intervalo === i} onClick={() => escolher({ intervalo: i })}
                        className={`min-h-11 px-1 rounded-xl text-sm font-semibold transition-colors ${intervalo === i ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'}`}>
                  {i === 'mensal' ? 'Mensal' : <>Anual <span className="font-medium text-[12px]">(2 meses grátis)</span></>}
                </button>
              ))}
            </div>

            <div role="radiogroup" aria-label="Pacote" className="mt-3 space-y-2">
              {PACOTES_DRIVE.map((p) => {
                const on = gb === p.gb;
                return (
                  <button key={p.gb} type="button" role="radio" aria-checked={on} onClick={() => escolher({ gb: p.gb })}
                          className="w-full flex items-center gap-3 rounded-2xl p-3.5 text-left transition-colors"
                          style={{ border: `1px solid ${on ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`, background: on ? 'color-mix(in srgb, hsl(var(--primary)) 9%, transparent)' : 'transparent' }}>
                    <span className="w-5 h-5 rounded-full grid place-items-center flex-shrink-0" style={{ border: `1px solid ${on ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`, background: on ? 'hsl(var(--primary))' : 'transparent' }}>
                      {on && <Check size={13} className="text-white" aria-hidden />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-bold text-foreground">+{p.gb} GB{atual?.gb === p.gb && <span className="ml-2 text-[12px] font-semibold text-primary">Seu pacote</span>}</span>
                      <span className="block text-[12px] text-muted-foreground">{fmtEspaco(BASE + p.gb * GB)} no total</span>
                    </span>
                    <span className="text-sm font-bold text-foreground tabular-nums whitespace-nowrap">{precoDe(p, intervalo)}</span>
                  </button>
                );
              })}
            </div>

            {usado > BASE + gb * GB && (
              <p className="mt-3 text-[13px] text-amber-600 dark:text-amber-400">Você usa {fmtEspaco(usado)}. Com este pacote seus arquivos continuam guardados, mas não dá para enviar novos até liberar espaço.</p>
            )}
            {troca && (
              <p aria-live="polite" className="mt-3 min-h-10 text-[13px] text-muted-foreground">
                {!conta ? (erro ? '' : 'Calculando a diferença…')
                  : conta.hoje > 0 ? <>Agora você paga <b className="text-foreground">{reais(conta.hoje)}</b>, já descontado o que sobrou do pacote atual. Depois, {precoDe(escolhido, intervalo)}.</>
                  : conta.credito > 0 ? <>Nada é cobrado agora. Ficam <b className="text-foreground">{reais(conta.credito)}</b> de crédito para as próximas cobranças, e depois {precoDe(escolhido, intervalo)}.</>
                  : <>Nada é cobrado agora. Depois, {precoDe(escolhido, intervalo)}.</>}
              </p>
            )}

            {erro && <p role="alert" className="mt-3 text-[13px] text-red-500">{erro}</p>}
            {ok && <p role="status" className="mt-3 text-[13px] font-medium text-foreground">{ok}</p>}

            {mostraBotao && (
              <button type="button" onClick={confirmar} disabled={ocupado || (troca && !conta)}
                      className="mt-4 w-full min-h-12 rounded-2xl bg-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-transform">
                {ocupado && <Loader2 size={16} className="animate-spin" />}{rotulo}
              </button>
            )}

            <p className="mt-3 text-[12px] text-muted-foreground leading-relaxed">
              Cobrado à parte{perfil?.vitalicio ? '. Seu acesso vitalício continua igual, sem mensalidade.' : ' do seu plano.'} Cancele quando quiser: nenhum arquivo é apagado, você só não envia novos enquanto estiver acima do limite.
            </p>

            {atual && (
              <div className="mt-3 pt-3 border-t border-border">
                {cancelando ? (
                  <div>
                    <p className="text-[13px] text-foreground">Cancelar o espaço extra? Ele vale até {sit.renova ? dia(sit.renova) : 'o fim do período já pago'} e seus arquivos continuam guardados.</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setCancelando(false)} className="min-h-11 rounded-xl border border-border text-sm font-semibold text-foreground">Voltar</button>
                      <button type="button" onClick={cancelar} disabled={ocupado} className="min-h-11 rounded-xl border border-red-500/50 text-sm font-semibold text-red-500 disabled:opacity-50">Cancelar espaço</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-between gap-x-4">
                    <button type="button" onClick={cobranca} disabled={ocupado} className="min-h-11 inline-flex items-center gap-1.5 text-[13px] font-semibold text-foreground hover:underline underline-offset-4"><CreditCard size={14} aria-hidden /> Cobrança e cartão</button>
                    {!atual.cancelada && <button type="button" onClick={() => setCancelando(true)} className="min-h-11 text-[13px] font-semibold text-muted-foreground hover:text-red-500">Cancelar espaço extra</button>}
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
