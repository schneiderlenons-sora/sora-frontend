'use client';

// =============================================================================
// Veículos (Sora Grow) — sugestão do Fábio, 29/12/2026: "uma aba para
// registrar as manutenções do carro [...] valor gasto, onde foi realizada, em
// qual KM e qual KM será a próxima, peças trocadas [...] placa, modelo, marca,
// cor e mais de um carro, pensando numa família".
//
// A regra (KM de hoje, próxima troca, validação) vem PRONTA do backend
// (services/veiculos.js). O gasto nas finanças é criado pela MESMA rota de
// Transações (saldo, cartão e conta conectada iguais a um gasto comum); a
// manutenção só guarda o id dele.
// ⚠️ Modais via portal (regra do projeto).
// =============================================================================

import { useMemo, useState, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Car, Plus, Pencil, Gauge, Wrench, AlertTriangle, Clock, CheckCircle2, X, Loader2, Check,
  Trash2, MapPin, Receipt, CalendarDays,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import GrowHero from '@/components/grow/GrowHero';
import { ErroCard } from '@/components/grow/colecao';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { parseNumeroDigitado } from '@/lib/formato-br';
import { hojeSP } from '@/lib/ciclo-fatura';
import {
  TIPOS_SERVICO, TIPOS_VEICULO, CATEGORIA_GASTO, tipoServico, nomeDoVeiculo, fmtKm, fmtPlaca, textoProxima,
  type Veiculo, type Servico, type Proxima, type RespostaVeiculos, type TipoServico, type TipoVeiculo,
} from '@/lib/veiculos';

const COR = '#0891b2';
const fmtDia = (d?: string | null) => d
  ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/\./g, '')
  : '';
const soDigitos = (s: string) => s.replace(/\D/g, '');

const STATUS: Record<Proxima['status'], { rotulo: string; cor: string; Icone: typeof Clock }> = {
  vencida: { rotulo: 'Vencida', cor: '#dc2626', Icone: AlertTriangle },
  perto:   { rotulo: 'Em breve', cor: '#d97706', Icone: Clock },
  ok:      { rotulo: 'Em dia', cor: '#16a34a', Icone: CheckCircle2 },
};

export default function VeiculosPage() {
  const { phone } = useAuth();
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const { data, error, mutate } = useApi<RespostaVeiculos>(
    phone ? `veiculos:${phone}` : null, () => api.grow.veiculos.listar(phone), { shouldRetryOnError: false });

  const veiculos = useMemo(() => data?.veiculos ?? [], [data]);
  const servicos = useMemo(() => data?.servicos ?? [], [data]);
  const [selId, setSelId] = useState<string | null>(null);
  const sel = veiculos.find((v) => v.id === selId) || veiculos.find((v) => !v.arquivado) || veiculos[0] || null;
  const doSel = useMemo(() => (sel ? servicos.filter((s) => s.veiculo_id === sel.id) : []), [sel, servicos]);

  const [editVeiculo, setEditVeiculo] = useState<Veiculo | 'novo' | null>(null);
  const [editServico, setEditServico] = useState<Servico | 'novo' | null>(null);
  const [editKm, setEditKm] = useState(false);
  const [aviso, setAviso] = useState('');
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 6000); return () => clearTimeout(t); }, [aviso]);

  const faltaMigration = (error as { body?: { codigo?: string } } | undefined)?.body?.codigo === 'migration_252';
  const carregando = data === undefined && !error;

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-6">
      <GrowHero badge="Veículos" badgeIcon={Car} badgeColor={COR} badgeBgClass="bg-cyan-500/10"
        titulo="Veículos"
        subtitulo={veiculos.length
          ? 'Manutenções, gastos e o que vem pela frente em cada carro da família.'
          : 'Guarde cada troca de óleo, pneu e revisão: quanto custou, onde foi e quando é a próxima.'}>
        {data && (
          <button onClick={() => (veiculos.length ? setEditServico('novo') : setEditVeiculo('novo'))}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-primary hover:opacity-90 text-white text-sm font-bold shadow-lg shadow-primary/25 transition-all active:scale-[0.98]"
            style={{ minHeight: 44 }}>
            <Plus size={16} /> {veiculos.length ? 'Registrar manutenção' : 'Adicionar veículo'}
          </button>
        )}
      </GrowHero>

      {aviso && (
        <div role="status" className="rounded-xl p-3 bg-primary/10 border border-primary/20 text-sm text-foreground animate-fade-in">{aviso}</div>
      )}

      {carregando ? <SectionSkeleton /> : faltaMigration ? (
        <Bloco><p className="text-sm text-muted-foreground text-center py-6">A aba Veículos está sendo preparada. Volte em alguns minutos.</p></Bloco>
      ) : error ? <ErroCard onRetry={() => mutate()} /> : veiculos.length === 0 ? (
        <Bloco>
          <div className="py-10 flex flex-col items-center text-center px-4">
            <div className="text-5xl mb-4" aria-hidden>🚗</div>
            <p className="text-base font-bold text-foreground">Nenhum veículo ainda</p>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-md">
              Cadastre o carro ou a moto (placa, modelo, KM) e registre cada manutenção. A Sora avisa quando a próxima troca estiver chegando.
            </p>
            <button onClick={() => setEditVeiculo('novo')}
              className="mt-5 inline-flex items-center gap-2 px-4 rounded-xl text-white text-sm font-bold" style={{ background: COR, minHeight: 44 }}>
              <Plus size={16} /> Adicionar veículo
            </button>
          </div>
        </Bloco>
      ) : sel && (
        <>
          {/* Escolha do veículo (família com mais de um) */}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seus veículos">
            {veiculos.map((v) => {
              const ativo = v.id === sel.id;
              const alerta = (v.proximas || []).some((p) => p.status !== 'ok');
              return (
                <button key={v.id} role="tab" aria-selected={ativo} onClick={() => setSelId(v.id)}
                  className={`inline-flex items-center gap-2 px-3.5 rounded-xl text-sm font-semibold border transition-colors ${ativo ? 'text-white' : 'text-foreground hover:bg-muted/60'} ${v.arquivado ? 'opacity-60' : ''}`}
                  style={{ minHeight: 44, background: ativo ? COR : 'hsl(var(--bg-card) / 0.6)', borderColor: ativo ? COR : 'hsl(var(--border))' }}>
                  <span aria-hidden>{TIPOS_VEICULO.find((t) => t.v === v.tipo)?.emoji || '🚗'}</span>
                  {nomeDoVeiculo(v)}
                  {alerta && <span className="w-2 h-2 rounded-full bg-amber-500" aria-label="tem manutenção chegando" />}
                </button>
              );
            })}
            <button onClick={() => setEditVeiculo('novo')}
              className="inline-flex items-center gap-1.5 px-3.5 rounded-xl text-sm font-semibold text-muted-foreground border border-dashed border-border hover:text-foreground hover:bg-muted/40"
              style={{ minHeight: 44 }}>
              <Plus size={15} /> Veículo
            </button>
          </div>

          <CartaoVeiculo v={sel} fmt={fmt} onEditar={() => setEditVeiculo(sel)} onKm={() => setEditKm(true)} />

          {/* O que vem pela frente */}
          <section aria-labelledby="prox-titulo" className="space-y-3">
            <h2 id="prox-titulo" className="text-sm font-bold text-foreground">Próximas manutenções</h2>
            {(sel.proximas || []).length === 0 ? (
              <Bloco><p className="text-sm text-muted-foreground p-4">
                Nenhuma marcada. Ao registrar uma troca, preencha &quot;Próxima troca&quot; (KM e/ou data) para a Sora acompanhar.
              </p></Bloco>
            ) : (
              <ul className="grid sm:grid-cols-2 gap-3">
                {(sel.proximas || []).map((p, i) => {
                  const st = STATUS[p.status];
                  const t = tipoServico(p.tipo);
                  return (
                    <li key={p.servico_id} className="rounded-2xl border border-border/40 backdrop-blur-xl p-4 flex items-start gap-3 animate-[slide-up_500ms_ease-out_both]"
                        style={{ background: 'hsl(var(--bg-card) / 0.5)', animationDelay: `${i * 40}ms` }}>
                      <span className="text-2xl leading-none mt-0.5" aria-hidden>{t.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-foreground truncate">{p.rotulo}</p>
                        <p className="text-[12.5px] text-muted-foreground mt-0.5 tabular-nums">{textoProxima(p)}</p>
                        <p className="text-[11.5px] text-muted-foreground/80 mt-0.5 tabular-nums">
                          {[p.proxima_km != null ? `aos ${fmtKm(p.proxima_km)}` : null, p.proxima_data ? fmtDia(p.proxima_data) : null].filter(Boolean).join(' ou ')}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full flex-shrink-0"
                            style={{ color: st.cor, background: `color-mix(in srgb, ${st.cor} 12%, transparent)` }}>
                        <st.Icone size={12} /> {st.rotulo}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Histórico */}
          <section aria-labelledby="hist-titulo" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="hist-titulo" className="text-sm font-bold text-foreground">Histórico</h2>
              <button onClick={() => setEditServico('novo')}
                className="inline-flex items-center gap-1.5 px-3 rounded-xl text-[13px] font-semibold hover:bg-muted/60" style={{ color: COR, minHeight: 44 }}>
                <Plus size={15} /> Registrar
              </button>
            </div>
            {doSel.length === 0 ? (
              <Bloco><p className="text-sm text-muted-foreground p-4">Nenhuma manutenção registrada neste veículo ainda.</p></Bloco>
            ) : (
              <ul className="space-y-2">
                {doSel.map((s, i) => {
                  const t = tipoServico(s.tipo);
                  return (
                    <li key={s.id}>
                      <button onClick={() => setEditServico(s)}
                        className="w-full text-left rounded-2xl border border-border/40 backdrop-blur-xl p-4 flex items-start gap-3 hover:bg-muted/30 transition-colors animate-[slide-up_500ms_ease-out_both]"
                        style={{ background: 'hsl(var(--bg-card) / 0.5)', animationDelay: `${Math.min(i, 9) * 40}ms` }}>
                        <span className="text-2xl leading-none mt-0.5" aria-hidden>{t.emoji}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-bold text-foreground">{s.tipo === 'outro' && s.descricao ? s.descricao : t.rotulo}
                              {s.tipo !== 'outro' && s.descricao && <span className="font-normal text-muted-foreground"> · {s.descricao}</span>}
                            </p>
                            {s.valor != null && <span className="text-sm font-bold text-foreground tabular-nums flex-shrink-0">{fmt(Number(s.valor))}</span>}
                          </div>
                          <p className="text-[12.5px] text-muted-foreground mt-0.5 tabular-nums">
                            {[fmtDia(s.data), s.km != null ? fmtKm(s.km) : null].filter(Boolean).join(' · ')}
                          </p>
                          {s.local && <p className="text-[12.5px] text-muted-foreground mt-0.5 inline-flex items-center gap-1"><MapPin size={12} /> {s.local}</p>}
                          {s.pecas && <p className="text-[12.5px] text-muted-foreground mt-1 line-clamp-2"><span className="font-semibold text-foreground/80">Peças:</span> {s.pecas}</p>}
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {(s.proxima_km != null || s.proxima_data) && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-muted/60 text-muted-foreground">
                                <CalendarDays size={11} /> Próxima: {[s.proxima_km != null ? fmtKm(s.proxima_km) : null, s.proxima_data ? fmtDia(s.proxima_data) : null].filter(Boolean).join(' ou ')}
                              </span>
                            )}
                            {s.transacao_id && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                                <Receipt size={11} /> Nas finanças
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {data?.compartilhado && (
            <p className="text-[12px] text-muted-foreground">Quem está no seu grupo também vê e registra nestes veículos. Dá para mudar em Gestão compartilhada.</p>
          )}
        </>
      )}

      {editVeiculo && (
        <VeiculoModal v={editVeiculo === 'novo' ? null : editVeiculo}
          onClose={() => setEditVeiculo(null)}
          onSalvo={(v, msg) => { setEditVeiculo(null); if (v) setSelId(v.id); mutate(); if (msg) setAviso(msg); }} />
      )}
      {editKm && sel && (
        <KmModal v={sel} onClose={() => setEditKm(false)} onSalvo={() => { setEditKm(false); mutate(); }} />
      )}
      {editServico && sel && (
        <ServicoModal s={editServico === 'novo' ? null : editServico} veiculos={veiculos}
          veiculoId={editServico === 'novo' ? sel.id : editServico.veiculo_id}
          onClose={() => setEditServico(null)}
          onSalvo={(msg) => { setEditServico(null); mutate(); if (msg) setAviso(msg); }} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function Bloco({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/40 backdrop-blur-xl" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      {children}
    </div>
  );
}

function CartaoVeiculo({ v, fmt, onEditar, onKm }: { v: Veiculo; fmt: (n: number) => string; onEditar: () => void; onKm: () => void }) {
  const tipo = TIPOS_VEICULO.find((t) => t.v === v.tipo);
  const detalhe = [v.apelido ? [v.marca, v.modelo].filter(Boolean).join(' ') : null, v.ano, v.cor].filter(Boolean).join(' · ');
  return (
    <div className="relative overflow-hidden rounded-3xl border border-border/40 backdrop-blur-xl p-5"
         style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(circle at top right, ${COR}24 0%, transparent 70%)` }} />
      <div className="relative flex items-start gap-4">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl flex-shrink-0" style={{ background: `color-mix(in srgb, ${COR} 12%, transparent)` }} aria-hidden>
          {tipo?.emoji || '🚗'}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-foreground leading-tight">{nomeDoVeiculo(v)}</h2>
              {detalhe && <p className="text-[13px] text-muted-foreground mt-0.5">{detalhe}</p>}
            </div>
            <button onClick={onEditar} aria-label={`Editar ${nomeDoVeiculo(v)}`}
              className="w-11 h-11 -mt-1 -mr-1 flex items-center justify-center rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground flex-shrink-0">
              <Pencil size={16} />
            </button>
          </div>
          {v.placa && (
            <span className="inline-block mt-2 px-2.5 py-0.5 rounded-md text-[12px] font-bold tracking-widest text-foreground border border-border bg-background tabular-nums">
              {fmtPlaca(v.placa)}
            </span>
          )}
          {v.arquivado && <span className="ml-2 text-[11px] font-semibold text-muted-foreground">Arquivado</span>}
        </div>
      </div>
      <div className="relative grid grid-cols-3 gap-2 mt-5">
        <button onClick={onKm} className="rounded-2xl p-3 text-left bg-muted/40 hover:bg-muted/70 transition-colors" aria-label="Atualizar o KM de hoje">
          <p className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1"><Gauge size={12} /> KM hoje</p>
          <p className="text-sm font-bold text-foreground mt-1 tabular-nums">{v.km_hoje != null ? fmtKm(v.km_hoje) : 'Informar'}</p>
        </button>
        <div className="rounded-2xl p-3 bg-muted/40">
          <p className="text-[11px] font-semibold text-muted-foreground">Gasto no ano</p>
          <p className="text-sm font-bold text-foreground mt-1 tabular-nums">{fmt(v.gastos?.ano || 0)}</p>
        </div>
        <div className="rounded-2xl p-3 bg-muted/40">
          <p className="text-[11px] font-semibold text-muted-foreground">Total</p>
          <p className="text-sm font-bold text-foreground mt-1 tabular-nums">{fmt(v.gastos?.total || 0)}</p>
        </div>
      </div>
    </div>
  );
}

// ── Modal base (portal) ───────────────────────────────────────────────────
const semInscricao = () => () => {};
const useMontado = () => useSyncExternalStore(semInscricao, () => true, () => false);

function Folha({ titulo, onClose, children, rodape, ocupado }: { titulo: string; onClose: () => void; children: ReactNode; rodape: ReactNode; ocupado?: boolean }) {
  const montado = useMontado();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !ocupado) onClose(); };
    document.addEventListener('keydown', onKey);
    const ov = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ov; };
  }, [onClose, ocupado]);
  if (!montado) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center sm:justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fade-in_200ms_ease-out]" onClick={() => { if (!ocupado) onClose(); }} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={titulo}
        className="relative w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-border/60 shadow-2xl animate-[slide-up_280ms_ease-out]"
        style={{ background: 'hsl(var(--bg-card))' }}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-border/50 flex-shrink-0">
          <h2 className="text-base font-bold text-foreground truncate">{titulo}</h2>
          <button onClick={onClose} disabled={ocupado} aria-label="Fechar"
            className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">{children}</div>
        <div className="px-5 py-4 border-t border-border/50 flex-shrink-0">{rodape}</div>
      </div>
    </div>,
    document.body,
  );
}

const campo = 'w-full px-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary';
const rotulo = 'text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5 block';

function Campo({ id, label, opcional, children }: { id: string; label: string; opcional?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={rotulo}>
        {label}{opcional && <span className="font-medium normal-case tracking-normal text-muted-foreground/70"> · opcional</span>}
      </label>
      {children}
    </div>
  );
}

function BotaoSalvar({ onClick, ocupado, texto = 'Salvar' }: { onClick: () => void; ocupado: boolean; texto?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={ocupado}
      className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white disabled:opacity-50 transition active:scale-[0.99]"
      style={{ background: COR, minHeight: 48 }}>
      {ocupado ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {texto}
    </button>
  );
}

// ── Veículo ───────────────────────────────────────────────────────────────
function VeiculoModal({ v, onClose, onSalvo }: { v: Veiculo | null; onClose: () => void; onSalvo: (v: Veiculo | null, msg?: string) => void }) {
  const [tipo, setTipo] = useState<TipoVeiculo>(v?.tipo || 'carro');
  const [apelido, setApelido] = useState(v?.apelido || '');
  const [marca, setMarca] = useState(v?.marca || '');
  const [modelo, setModelo] = useState(v?.modelo || '');
  const [ano, setAno] = useState(v?.ano ? String(v.ano) : '');
  const [placa, setPlaca] = useState(v?.placa ? fmtPlaca(v.placa) : '');
  const [cor, setCor] = useState(v?.cor || '');
  const [km, setKm] = useState(v?.km_atual != null ? String(v.km_atual) : '');
  const [arquivado, setArquivado] = useState(!!v?.arquivado);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  async function salvar() {
    setErro('');
    if (!(apelido.trim() || marca.trim() || modelo.trim() || placa.trim())) { setErro('Dê um nome ao veículo: apelido, marca, modelo ou placa.'); return; }
    setOcupado(true);
    try {
      const body = { tipo, apelido, marca, modelo, ano: ano || null, placa, cor, km_atual: km ? Number(soDigitos(km)) : null, arquivado };
      const r = v ? await api.grow.veiculos.editar(v.id, body) : await api.grow.veiculos.criar(body);
      onSalvo(r, v ? undefined : `${nomeDoVeiculo(r)} adicionado.`);
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui salvar.'); }
    finally { setOcupado(false); }
  }
  async function excluir() {
    if (!v) return;
    setOcupado(true); setErro('');
    try {
      await api.grow.veiculos.deletar(v.id);
      onSalvo(null, `${nomeDoVeiculo(v)} excluído. Os gastos lançados nas finanças continuam em Transações.`);
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui excluir.'); setConfirmarExcluir(false); }
    finally { setOcupado(false); }
  }

  return (
    <Folha titulo={v ? 'Editar veículo' : 'Novo veículo'} onClose={onClose} ocupado={ocupado}
      rodape={confirmarExcluir ? (
        <div className="space-y-2">
          <p className="text-[13px] text-foreground">Excluir {nomeDoVeiculo(v)} e todo o histórico de manutenções? Os gastos lançados nas finanças continuam em Transações.</p>
          <div className="flex gap-2">
            <button onClick={() => setConfirmarExcluir(false)} disabled={ocupado} className="flex-1 rounded-xl text-sm font-bold border border-border hover:bg-muted/60" style={{ minHeight: 48 }}>Voltar</button>
            <button onClick={excluir} disabled={ocupado} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50" style={{ minHeight: 48 }}>
              {ocupado ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Excluir
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          {v && (
            <button onClick={() => setConfirmarExcluir(true)} aria-label="Excluir veículo"
              className="w-12 flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-500/10 flex-shrink-0" style={{ minHeight: 48, border: '1px solid color-mix(in srgb, #ef4444 35%, transparent)' }}>
              <Trash2 size={16} />
            </button>
          )}
          <div className="flex-1"><BotaoSalvar onClick={salvar} ocupado={ocupado} texto={v ? 'Salvar' : 'Adicionar veículo'} /></div>
        </div>
      )}>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo de veículo">
        {TIPOS_VEICULO.map((t) => (
          <button key={t.v} type="button" role="radio" aria-checked={tipo === t.v} onClick={() => setTipo(t.v)}
            className={`rounded-xl text-sm font-semibold border transition-colors ${tipo === t.v ? 'text-white' : 'text-foreground hover:bg-muted/60'}`}
            style={{ minHeight: 44, background: tipo === t.v ? COR : 'transparent', borderColor: tipo === t.v ? COR : 'hsl(var(--border))' }}>
            <span aria-hidden>{t.emoji}</span> {t.rotulo}
          </button>
        ))}
      </div>
      <Campo id="v-apelido" label="Apelido" opcional>
        <input id="v-apelido" value={apelido} onChange={(e) => setApelido(e.target.value)} maxLength={40} placeholder="Ex.: Carro da Ana" className={campo} style={{ minHeight: 48 }} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo id="v-marca" label="Marca"><input id="v-marca" value={marca} onChange={(e) => setMarca(e.target.value)} maxLength={40} placeholder="Honda" className={campo} style={{ minHeight: 48 }} /></Campo>
        <Campo id="v-modelo" label="Modelo"><input id="v-modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} maxLength={60} placeholder="Civic" className={campo} style={{ minHeight: 48 }} /></Campo>
        <Campo id="v-ano" label="Ano"><input id="v-ano" inputMode="numeric" value={ano} onChange={(e) => setAno(soDigitos(e.target.value).slice(0, 4))} placeholder="2020" className={`${campo} tabular-nums`} style={{ minHeight: 48 }} /></Campo>
        <Campo id="v-placa" label="Placa"><input id="v-placa" value={placa} onChange={(e) => setPlaca(e.target.value.toUpperCase())} maxLength={9} placeholder="ABC1D23" autoCapitalize="characters" className={`${campo} tracking-widest`} style={{ minHeight: 48 }} /></Campo>
        <Campo id="v-cor" label="Cor"><input id="v-cor" value={cor} onChange={(e) => setCor(e.target.value)} maxLength={30} placeholder="Prata" className={campo} style={{ minHeight: 48 }} /></Campo>
        <Campo id="v-km" label="KM hoje"><input id="v-km" inputMode="numeric" value={km} onChange={(e) => setKm(soDigitos(e.target.value).slice(0, 7))} placeholder="45000" className={`${campo} tabular-nums`} style={{ minHeight: 48 }} /></Campo>
      </div>
      {v && (
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none rounded-xl bg-muted/30 px-3.5" style={{ minHeight: 48 }}>
          <span className="text-sm text-foreground">Arquivar (vendido ou fora de uso)</span>
          <input type="checkbox" checked={arquivado} onChange={(e) => setArquivado(e.target.checked)} className="w-5 h-5 accent-cyan-600" />
        </label>
      )}
      {erro && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{erro}</p>}
    </Folha>
  );
}

function KmModal({ v, onClose, onSalvo }: { v: Veiculo; onClose: () => void; onSalvo: () => void }) {
  const [km, setKm] = useState(v.km_hoje != null ? String(v.km_hoje) : '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  async function salvar() {
    const n = Number(soDigitos(km));
    if (!km || !Number.isFinite(n)) { setErro('Informe o KM do painel do carro.'); return; }
    if (v.km_hoje != null && n < v.km_hoje) { setErro(`O KM não volta: o último registrado foi ${fmtKm(v.km_hoje)}.`); return; }
    setOcupado(true); setErro('');
    try { await api.grow.veiculos.editar(v.id, { km_atual: n }); onSalvo(); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui salvar.'); }
    finally { setOcupado(false); }
  }
  return (
    <Folha titulo={`KM de hoje · ${nomeDoVeiculo(v)}`} onClose={onClose} ocupado={ocupado} rodape={<BotaoSalvar onClick={salvar} ocupado={ocupado} />}>
      <Campo id="km-hoje" label="Quanto marca o painel">
        <input id="km-hoje" inputMode="numeric" autoFocus value={km} onChange={(e) => setKm(soDigitos(e.target.value).slice(0, 7))} placeholder="45000" className={`${campo} tabular-nums text-lg`} style={{ minHeight: 52 }} />
      </Campo>
      <p className="text-[12.5px] text-muted-foreground">Com o KM em dia, a Sora calcula quanto falta para cada troca.</p>
      {erro && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{erro}</p>}
    </Folha>
  );
}

// ── Manutenção ────────────────────────────────────────────────────────────
type Conta = { id: string; nome: string; tipo?: string; moeda?: string | null; of_conta_id?: string | null };

function ServicoModal({ s, veiculos, veiculoId, onClose, onSalvo }: {
  s: Servico | null; veiculos: Veiculo[]; veiculoId: string; onClose: () => void; onSalvo: (msg?: string) => void;
}) {
  const { phone } = useAuth();
  const base = useMoedaBase();
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const hoje = hojeSP();
  const [vId, setVId] = useState(veiculoId);
  const [tipo, setTipo] = useState<TipoServico | ''>(s?.tipo || '');
  const [descricao, setDescricao] = useState(s?.descricao || '');
  const [data, setData] = useState(s?.data || hoje);
  const [km, setKm] = useState(s?.km != null ? String(s.km) : '');
  const [valor, setValor] = useState(s?.valor != null ? String(s.valor).replace('.', ',') : '');
  const [local, setLocal] = useState(s?.local || '');
  const [pecas, setPecas] = useState(s?.pecas || '');
  const [obs, setObs] = useState(s?.observacao || '');
  const [proxKm, setProxKm] = useState(s?.proxima_km != null ? String(s.proxima_km) : '');
  const [proxData, setProxData] = useState(s?.proxima_data || '');
  const [lancar, setLancar] = useState(false);
  const [contaId, setContaId] = useState('');
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  const v = veiculos.find((x) => x.id === vId) || null;
  const valorNum = valor ? parseNumeroDigitado(valor) : NaN;
  const temValor = Number.isFinite(valorNum) && valorNum > 0;
  const podeLancar = temValor && !s?.transacao_id;

  // Contas pra lançar: sem as conectadas (o gasto chega pelo banco) e só na
  // moeda do grupo (o valor digitado é nela). Cartão entra: vai pra fatura.
  useEffect(() => {
    if (!podeLancar || contas !== null || !phone) return;
    api.wallets.listar(phone)
      .then((ws: Conta[]) => setContas((ws || []).filter((w) => !w.of_conta_id && (!w.moeda || w.moeda === base))))
      .catch(() => setContas([]));
  }, [podeLancar, contas, phone, base]);

  const titulo = tipo ? (tipo === 'outro' && descricao ? descricao : tipoServico(tipo).rotulo) : 'Manutenção';

  async function salvar() {
    setErro('');
    if (!tipo) { setErro('Escolha o tipo de manutenção.'); return; }
    if (!data || data > hoje) { setErro('A data é a do serviço feito: hoje ou um dia que já passou.'); return; }
    if (valor && !(Number.isFinite(valorNum) && valorNum >= 0)) { setErro('Valor inválido.'); return; }
    if (km && proxKm && Number(soDigitos(proxKm)) <= Number(soDigitos(km))) { setErro('A próxima troca tem de ser num KM maior que o de agora.'); return; }
    if (proxData && proxData < data) { setErro('A data da próxima tem de ser depois do serviço.'); return; }
    if (lancar && podeLancar && !contaId) { setErro('Escolha de qual conta ou cartão saiu o dinheiro.'); return; }
    setOcupado(true);
    const nomeV = nomeDoVeiculo(v);
    const obsTx = `${titulo} · ${nomeV}`;
    let txCriada: string | null = null;
    try {
      // 1) O gasto nas finanças, pela rota de sempre (saldo e fatura certos).
      if (lancar && podeLancar) {
        const conta = (contas || []).find((c) => c.id === contaId);
        const tx = await api.transacoes.criar({
          phone, tipo: 'Gasto', valor: valorNum, observacao: obsTx, categoria: CATEGORIA_GASTO,
          wallet_id: contaId, carteira_nome: conta?.nome, data,
        }) as { id?: string };
        txCriada = tx?.id || null;
      }
      const body: Record<string, unknown> = {
        tipo, descricao, data, km: km || null, valor: temValor || valor === '0' ? valorNum : null,
        local, pecas, observacao: obs, proxima_km: proxKm || null, proxima_data: proxData || null,
        ...(txCriada ? { transacao_id: txCriada } : {}),
      };
      if (s) await api.grow.veiculos.servicos.editar(s.id, body);
      else await api.grow.veiculos.servicos.criar(vId, body);

      // 2) Gasto já ligado: valor e data acompanham a manutenção.
      let msgTx = '';
      if (s?.transacao_id && (Number(s.valor) !== valorNum || s.data !== data) && temValor) {
        try { await api.transacoes.editar(s.transacao_id, { phone, valor: valorNum, data }); msgTx = ' O gasto em Transações foi atualizado.'; }
        catch { msgTx = ' Ajuste o valor do gasto em Transações: não consegui atualizar.'; }
      }
      onSalvo(s ? `Manutenção salva.${msgTx}` : `${titulo} registrada${txCriada ? ` e lançada nas finanças (${fmt(valorNum)})` : ''}.`);
    } catch (e) {
      // Gasto criado mas a manutenção falhou: desfaz o gasto pra não ficar solto.
      if (txCriada) { try { await api.transacoes.deletar(txCriada, phone || undefined); } catch { /* aviso abaixo */ } }
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
    } finally { setOcupado(false); }
  }

  async function excluir(apagarGasto: boolean) {
    if (!s) return;
    setOcupado(true); setErro('');
    try {
      await api.grow.veiculos.servicos.deletar(s.id);
      let msg = 'Manutenção excluída.';
      if (apagarGasto && s.transacao_id) {
        try { await api.transacoes.deletar(s.transacao_id, phone || undefined); msg += ' O gasto saiu de Transações e o saldo voltou.'; }
        catch { msg += ' O gasto continua em Transações: apague lá.'; }
      }
      onSalvo(msg);
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui excluir.'); setConfirmarExcluir(false); }
    finally { setOcupado(false); }
  }

  const rodape = confirmarExcluir ? (
    <div className="space-y-2">
      <p className="text-[13px] text-foreground">Excluir esta manutenção?</p>
      {s?.transacao_id ? (
        <>
          <button onClick={() => excluir(true)} disabled={ocupado} className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50" style={{ minHeight: 48 }}>
            {ocupado ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Excluir e apagar o gasto das finanças
          </button>
          <button onClick={() => excluir(false)} disabled={ocupado} className="w-full rounded-xl text-sm font-bold border border-border hover:bg-muted/60" style={{ minHeight: 44 }}>Só excluir a manutenção</button>
        </>
      ) : (
        <div className="flex gap-2">
          <button onClick={() => setConfirmarExcluir(false)} disabled={ocupado} className="flex-1 rounded-xl text-sm font-bold border border-border hover:bg-muted/60" style={{ minHeight: 48 }}>Voltar</button>
          <button onClick={() => excluir(false)} disabled={ocupado} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50" style={{ minHeight: 48 }}>
            {ocupado ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Excluir
          </button>
        </div>
      )}
    </div>
  ) : (
    <div className="flex gap-2">
      {s && (
        <button onClick={() => setConfirmarExcluir(true)} aria-label="Excluir manutenção"
          className="w-12 flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-500/10 flex-shrink-0" style={{ minHeight: 48, border: '1px solid color-mix(in srgb, #ef4444 35%, transparent)' }}>
          <Trash2 size={16} />
        </button>
      )}
      <div className="flex-1"><BotaoSalvar onClick={salvar} ocupado={ocupado} texto={s ? 'Salvar' : 'Registrar'} /></div>
    </div>
  );

  return (
    <Folha titulo={s ? 'Editar manutenção' : 'Registrar manutenção'} onClose={onClose} ocupado={ocupado} rodape={rodape}>
      {!s && veiculos.filter((x) => !x.arquivado || x.id === vId).length > 1 && (
        <Campo id="s-veiculo" label="Veículo">
          <select id="s-veiculo" value={vId} onChange={(e) => setVId(e.target.value)} className={campo} style={{ minHeight: 48 }}>
            {veiculos.filter((x) => !x.arquivado || x.id === vId).map((x) => <option key={x.id} value={x.id}>{nomeDoVeiculo(x)}</option>)}
          </select>
        </Campo>
      )}
      <div>
        <p className={rotulo} id="s-tipo-rotulo">O que foi feito</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="s-tipo-rotulo">
          {TIPOS_SERVICO.map((t) => (
            <button key={t.v} type="button" role="radio" aria-checked={tipo === t.v} onClick={() => { setTipo(t.v); setErro(''); }}
              className={`flex items-center gap-2 px-3 rounded-xl text-[13px] font-semibold border text-left transition-colors ${tipo === t.v ? 'text-white' : 'text-foreground hover:bg-muted/60'}`}
              style={{ minHeight: 44, background: tipo === t.v ? COR : 'transparent', borderColor: tipo === t.v ? COR : 'hsl(var(--border))' }}>
              <span aria-hidden>{t.emoji}</span> {t.rotulo}
            </button>
          ))}
        </div>
      </div>
      <Campo id="s-desc" label={tipo === 'outro' ? 'O que foi' : 'Descrição'} opcional={tipo !== 'outro'}>
        <input id="s-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={80}
          placeholder={tipo === 'outro' ? 'Ex.: Alinhamento e balanceamento' : 'Ex.: Óleo sintético 5W30'} className={campo} style={{ minHeight: 48 }} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo id="s-data" label="Data"><input id="s-data" type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} className={campo} style={{ minHeight: 48 }} /></Campo>
        <Campo id="s-km" label="KM" opcional><input id="s-km" inputMode="numeric" value={km} onChange={(e) => setKm(soDigitos(e.target.value).slice(0, 7))} placeholder={v?.km_hoje != null ? String(v.km_hoje) : '45000'} className={`${campo} tabular-nums`} style={{ minHeight: 48 }} /></Campo>
        <Campo id="s-valor" label="Valor" opcional><input id="s-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" className={`${campo} tabular-nums`} style={{ minHeight: 48 }} /></Campo>
        <Campo id="s-local" label="Onde" opcional><input id="s-local" value={local} onChange={(e) => setLocal(e.target.value)} maxLength={80} placeholder="Oficina, posto…" className={campo} style={{ minHeight: 48 }} /></Campo>
      </div>
      <Campo id="s-pecas" label="Peças trocadas" opcional>
        <textarea id="s-pecas" value={pecas} onChange={(e) => setPecas(e.target.value)} maxLength={500} rows={2} placeholder="Ex.: filtro de óleo, filtro de ar" className={`${campo} py-3 resize-none`} />
      </Campo>

      <fieldset className="rounded-2xl border border-border/60 p-3.5 space-y-3">
        <legend className="px-1 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Próxima troca · opcional</legend>
        <div className="grid grid-cols-2 gap-3">
          <Campo id="s-pkm" label="No KM"><input id="s-pkm" inputMode="numeric" value={proxKm} onChange={(e) => setProxKm(soDigitos(e.target.value).slice(0, 7))} placeholder={km ? String(Number(soDigitos(km)) + 10000) : '55000'} className={`${campo} tabular-nums`} style={{ minHeight: 48 }} /></Campo>
          <Campo id="s-pdata" label="Ou na data"><input id="s-pdata" type="date" value={proxData} min={data} onChange={(e) => setProxData(e.target.value)} className={campo} style={{ minHeight: 48 }} /></Campo>
        </div>
        <p className="text-[12px] text-muted-foreground">Vale o que chegar primeiro. A data também aparece na sua Agenda.</p>
      </fieldset>

      <Campo id="s-obs" label="Observação" opcional>
        <input id="s-obs" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} className={campo} style={{ minHeight: 48 }} />
      </Campo>

      {s?.transacao_id ? (
        <p className="text-[12.5px] text-muted-foreground inline-flex items-start gap-1.5"><Receipt size={14} className="mt-0.5 flex-shrink-0" /> Lançada nas finanças: mudar o valor ou a data aqui muda também o gasto em Transações.</p>
      ) : podeLancar && (
        <div className="rounded-xl bg-muted/30 p-3 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none" style={{ minHeight: 32 }}>
            <span className="text-sm font-semibold text-foreground inline-flex items-center gap-2"><Wrench size={15} /> Lançar {fmt(valorNum)} nas finanças</span>
            <input type="checkbox" checked={lancar} onChange={(e) => setLancar(e.target.checked)} className="w-5 h-5 accent-cyan-600" />
          </label>
          {lancar && (contas === null ? (
            <p className="text-[12.5px] text-muted-foreground inline-flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Carregando contas…</p>
          ) : contas.length === 0 ? (
            <p className="text-[12.5px] text-muted-foreground">Nenhuma conta para lançar à mão. Contas conectadas ao banco recebem o gasto sozinhas.</p>
          ) : (
            <>
              <label htmlFor="s-conta" className="sr-only">De qual conta ou cartão saiu</label>
              <select id="s-conta" value={contaId} onChange={(e) => setContaId(e.target.value)} className={campo} style={{ minHeight: 48 }}>
                <option value="">De qual conta ou cartão saiu?</option>
                {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.tipo === 'Crédito' ? ' (cartão)' : ''}</option>)}
              </select>
              <p className="text-[12px] text-muted-foreground">Entra como gasto em Transporte › Manutenção do veículo, na data do serviço.</p>
            </>
          ))}
        </div>
      )}
      {erro && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{erro}</p>}
    </Folha>
  );
}
