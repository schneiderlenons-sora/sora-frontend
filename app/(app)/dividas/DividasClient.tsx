'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import NovaDividaModal from '@/components/dividas/NovaDividaModal';
import PagarParcelaModal from '@/components/dividas/PagarParcelaModal';
import PlanilhaParcelasModal from '@/components/dividas/PlanilhaParcelasModal';
import SugestoesBaixa from '@/components/dividas/SugestoesBaixa';
import PermissaoGuard from '@/components/ui/PermissaoGuard';
import IconeMarca, { slugDaMarca } from '@/components/ui/IconeMarca';
import { proximoVencimento, parcelasEmAtraso, statusDeAtraso, hojeSP } from '@/lib/vencimento-divida';
import {
  Plus, Sparkles, Receipt, Pencil, Trash2, ArrowDownRight, CheckCircle2,
  AlertCircle, Loader2, TrendingDown, Calendar, Zap, Eye, EyeOff,
  AlertTriangle, MoreVertical, Bell, BellOff, Trophy, Tag, ListChecks,
} from 'lucide-react';
import { tipoDaDivida } from '@/lib/tipos-divida';
import { usaValorPago, saldoDaDivida, proximaParcela, saldoInformado } from '@/lib/saldo-divida';
import { useValores } from '@/lib/valores-ocultos';
import BotaoOlhoValores from '@/components/ui/BotaoOlhoValores';
import { useDinheiro } from '@/lib/moeda-base';

const BRAND = 'hsl(var(--primary))';

const STATUS_INFO: Record<string, { label: string; cor: string }> = {
  ativa:        { label: 'Ativa',         cor: '#3b82f6' },
  em_atraso:    { label: 'Em atraso',     cor: '#ef4444' },
  quitada:      { label: 'Quitada ✓',     cor: '#22c55e' },
  renegociada:  { label: 'Renegociada',   cor: '#8b5cf6' },
  suspensa:     { label: 'Suspensa',      cor: '#64748b' },
};

/** 'YYYY-MM-DD' → '10/10' (com o ano quando não é o ano corrente: '10/11/2025'). */
function diaMes(iso: string) {
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return y === hojeSP().slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y}`;
}

export default function DividasClient({ phoneInicial, initialData }: { phoneInicial?: string; initialData?: any } = {}) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const { phone: authPhone } = useAuth();
  const confirmar = useConfirmar();
  const phone = authPhone || phoneInicial || ''; // SSR: phone do servidor até hidratar
  const [dividas, setDividas] = useState<any[]>([]);
  const [resumo,  setResumo]  = useState<any>({
    total_devido: 0, total_ativas: 0, total_quitadas: 0,
    parcelas_mes_valor: 0, parcelas_mes_count: 0, proxima_parcela: null,
    lembretes_dividas: true,
  });
  const [lembretesGlobais, setLembretesGlobais] = useState(true);
  const [salvandoLembrete, setSalvandoLembrete] = useState(false);
  const { ocultos: ocultar } = useValores();
  const [novaOpen,  setNovaOpen]  = useState(false);
  const [edicao,    setEdicao]    = useState<any | null>(null);
  const [pagarOpen, setPagarOpen] = useState<any | null>(null);
  const [confirmDel,setConfirmDel]= useState<any | null>(null);
  // Planilha de parcelas do banco: a dívida que a recebe, ou null pra criar uma.
  const [planilha,  setPlanilha]  = useState<{ divida: any | null } | null>(null);
  const [toast,     setToast]     = useState<string>('');
  const [filtro,    setFiltro]    = useState<'ativas' | 'quitadas' | 'todas'>('ativas');

  // SWR cacheia (revisita instantânea); mantém os states locais pro otimismo
  // dos toggles de lembrete.
  const { data: divData, mutate: mDiv } = useApi(phone ? `dividas:${phone}` : null, () => api.dividas.listar(phone), { fallbackData: initialData });
  useEffect(() => {
    if (divData === undefined) return;
    setDividas((divData as any).dividas || []);
    setResumo((divData as any).resumo || {});
    setLembretesGlobais(((divData as any).resumo)?.lembretes_dividas !== false);
  }, [divData]);
  const loading = divData === undefined;
  const carregar = useCallback(() => mDiv(), [mDiv]);

  function flash(txt: string) { setToast(txt); setTimeout(() => setToast(''), 4000); }

  async function handleDelete(d: any) {
    if (!phone) return;
    setConfirmDel(null);
    // Otimista (mesmo padrão do toggle de lembrete): some da lista na hora,
    // reverte no erro. carregar() revalida os totais do resumo.
    const antes = dividas;
    setDividas(prev => prev.filter(x => x.id !== d.id));
    flash('✓ Dívida removida.');
    try {
      await api.dividas.deletar(d.id, phone);
      carregar();
    } catch (e: any) {
      setDividas(antes);
      alert(e.message);
    }
  }

  /** Mostra/esconde a parcela desta dívida no card "Previstos do mês" da aba
   *  Transações (migration 115). NÃO mexe na dívida em si — é só se ela entra
   *  ou não na PREVISÃO de gastos do mês. Otimista, com reversão: se a 115
   *  ainda não rodou, o PUT falha e o estado volta. */
  async function togglePrevistos(d: any) {
    const novo = d.nos_previstos === false;   // estava fora → passa a mostrar
    // ⚠️ DESLIGAR pede confirmação: tirar a dívida dos previstos a faz sumir do
    // Extrato e do total do mês EM SILÊNCIO — e foi exatamente a confusão do
    // relato (Vander achou que a parcela da Creta tinha sumido). Ligar de volta
    // não precisa confirmar.
    if (!novo) {
      const titulo = d.titulo || d.credor || 'esta dívida';
      // Diálogo próprio: window.confirm some no navegador do WhatsApp.
      const ok = await confirmar({
        titulo: `Tirar "${titulo}" dos previstos?`,
        mensagem: 'A parcela deixa de aparecer no Extrato Futuro e no total do mês (a dívida '
          + 'continua na aba Dívidas). Você pode voltar a qualquer momento no botão "Voltar" do card.',
        confirmar: 'Tirar dos previstos',
      });
      if (!ok) return;
    }
    setDividas(prev => prev.map(x => x.id === d.id ? { ...x, nos_previstos: novo } : x));
    try {
      await api.dividas.editar(d.id, { nos_previstos: novo });
      flash(novo ? '✅ Agora conta nos previstos do mês.' : '👁 Não conta mais nos previstos.');
    } catch (e: any) {
      setDividas(prev => prev.map(x => x.id === d.id ? { ...x, nos_previstos: !novo } : x));
      alert(e.message);
    }
  }

  async function toggleLembreteDivida(d: any) {
    if (!phone) return;
    const novo = !d.lembretes_ativos;
    setDividas(prev => prev.map(x => x.id === d.id ? { ...x, lembretes_ativos: novo } : x));
    try {
      await api.dividas.toggleLembrete(d.id, { phone, ativo: novo });
      flash(novo ? '🔔 Lembretes ativados.' : '🔕 Lembretes silenciados.');
    } catch (e: any) {
      setDividas(prev => prev.map(x => x.id === d.id ? { ...x, lembretes_ativos: !novo } : x));
      alert(e.message);
    }
  }

  async function toggleLembretesGlobais() {
    if (!phone || salvandoLembrete) return;
    const novo = !lembretesGlobais;
    setSalvandoLembrete(true);
    setLembretesGlobais(novo);
    try {
      await api.dividas.toggleLembretesGlobal(phone, novo);
      flash(novo ? '🔔 Lembretes de dívidas ativados.' : '🔕 Você não receberá mais lembretes de dívidas.');
    } catch (e: any) {
      setLembretesGlobais(!novo);
      alert(e.message);
    } finally { setSalvandoLembrete(false); }
  }

  const dividasFiltradas = useMemo(() => {
    if (filtro === 'todas') return dividas;
    if (filtro === 'quitadas') return dividas.filter(d => d.status === 'quitada');
    return dividas.filter(d => d.status === 'ativa' || d.status === 'em_atraso');
  }, [dividas, filtro]);

  return (
    <>
      <div className="max-w-7xl mx-auto pb-20 space-y-6">

        {/* HERO HEADER */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 animate-fade-in border border-border/60"
             style={{ background: 'linear-gradient(135deg, hsl(var(--bg-card)) 0%, hsl(var(--bg-subtle)) 100%)' }}>
          <div className="absolute inset-0 pointer-events-none opacity-50"
               style={{ background: 'radial-gradient(ellipse at top right, hsl(var(--primary) / .12) 0%, transparent 60%)' }} />
          <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 mb-3">
                <Sparkles size={12} style={{ color: BRAND }} />
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: BRAND }}>
                  Dívidas e parcelamentos
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-none">
                Dívidas e Parcelamentos
              </h1>
              <p className="text-muted-foreground text-sm mt-2 max-w-md">
                Empréstimos, financiamentos e compras parceladas (inclusive sem cartão) em um só lugar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <BotaoOlhoValores />
              <button
                onClick={toggleLembretesGlobais}
                disabled={salvandoLembrete}
                className="btn-ghost px-3 py-2 text-sm gap-2 inline-flex items-center"
                title={lembretesGlobais ? 'Lembretes do WhatsApp ativos — clique para silenciar' : 'Lembretes silenciados — clique para reativar'}
              >
                {lembretesGlobais ? <Bell size={15} /> : <BellOff size={15} className="text-muted-foreground" />}
                <span className="hidden sm:inline text-xs">{lembretesGlobais ? 'Lembretes' : 'Mudos'}</span>
              </button>
              <PermissaoGuard>
                <button onClick={() => { setEdicao(null); setNovaOpen(true); }}
                        className="btn btn-primary px-4 py-2.5 text-sm gap-2 shadow-glow-sm">
                  <Plus size={16} /> Nova dívida
                </button>
              </PermissaoGuard>
            </div>
          </div>
        </div>

        {/* STATS — 3 cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-fade-in" style={{ animationDelay: '60ms' }}>
          <CardStat
            label="Total devido"
            value={ocultar ? '•••••' : fmt(resumo.total_devido)}
            sub={`${resumo.total_ativas} ativa${resumo.total_ativas === 1 ? '' : 's'}`}
            icon={TrendingDown}
            cor="#ef4444"
          />
          <CardStat
            label="Parcelas do mês"
            value={ocultar ? '•••••' : fmt(resumo.parcelas_mes_valor)}
            sub={`${resumo.parcelas_mes_count} parcela${resumo.parcelas_mes_count === 1 ? '' : 's'}`}
            icon={Receipt}
            cor="#f59e0b"
          />
          <CardStat
            label="Próximo vencimento"
            value={resumo.proxima_parcela
              ? new Date(resumo.proxima_parcela.data + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
              : '—'}
            sub={resumo.proxima_parcela
              ? `${resumo.proxima_parcela.titulo} · ${resumo.proxima_parcela.dias === 0 ? 'hoje' : (resumo.proxima_parcela.dias < 0 ? `${Math.abs(resumo.proxima_parcela.dias)}d atrasado` : `em ${resumo.proxima_parcela.dias}d`)}`
              : 'Nenhum agendado'}
            icon={Calendar}
            cor={resumo.proxima_parcela?.dias < 7 ? '#ef4444' : '#3b82f6'}
            alerta={resumo.proxima_parcela?.dias <= 3 && resumo.proxima_parcela?.dias >= 0}
          />
        </div>

        {/* Débitos do extrato que parecem parcelas (relato do Robert): some
            sozinho quando não há nenhum. */}
        {phone && (
          <PermissaoGuard>
            <SugestoesBaixa phone={phone} onBaixa={(t) => { carregar(); flash(`✓ Parcela de ${t} marcada como paga.`); }} />
          </PermissaoGuard>
        )}

        {/* Filtros */}
        <div className="inline-flex items-center gap-1 bg-muted/40 rounded-2xl p-1.5 animate-fade-in" style={{ animationDelay: '90ms' }}>
          {[
            { v: 'ativas',   l: 'Ativas',   count: dividas.filter(d => d.status === 'ativa' || d.status === 'em_atraso').length },
            { v: 'quitadas', l: 'Quitadas', count: dividas.filter(d => d.status === 'quitada').length },
            { v: 'todas',    l: 'Todas',    count: dividas.length },
          ].map(({ v, l, count }) => {
            const ativo = filtro === v;
            return (
              <button key={v} onClick={() => setFiltro(v as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  ativo ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}>
                {l}
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular ${
                  ativo ? 'bg-primary/15 text-primary' : 'bg-muted-foreground/15 text-muted-foreground'
                }`}>{count}</span>
              </button>
            );
          })}
        </div>

        {/* Lista de dívidas */}
        {loading && dividas.length === 0 ? (
          <div className="card rounded-3xl p-10 flex items-center justify-center">
            <Loader2 size={20} className="animate-spin text-muted-foreground" />
          </div>
        ) : dividasFiltradas.length === 0 ? (
          <EmptyState filtro={filtro} totalDividas={dividas.length} onCriar={() => { setEdicao(null); setNovaOpen(true); }} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-fade-in" style={{ animationDelay: '120ms' }}>
            {dividasFiltradas.map((d, i) => (
              <DividaCard
                key={d.id}
                divida={d}
                ocultar={ocultar}
                delay={i * 50}
                onPagar={() => setPagarOpen(d)}
                onEditar={() => { setEdicao(d); setNovaOpen(true); }}
                onExcluir={() => setConfirmDel(d)}
                onPlanilha={() => setPlanilha({ divida: d })}
                onToggleLembrete={() => toggleLembreteDivida(d)}
                onTogglePrevistos={() => togglePrevistos(d)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modais */}
      {novaOpen && phone && (
        <NovaDividaModal
          phone={phone}
          edicao={edicao}
          onClose={() => { setNovaOpen(false); setEdicao(null); }}
          onSuccess={() => { carregar(); flash(edicao ? '✓ Dívida atualizada.' : '✓ Dívida criada.'); }}
          onPlanilha={() => { const d = edicao; setNovaOpen(false); setEdicao(null); setPlanilha({ divida: d }); }}
        />
      )}

      {planilha && phone && (
        <PlanilhaParcelasModal
          phone={phone}
          divida={planilha.divida}
          onClose={() => setPlanilha(null)}
          onSuccess={(msg) => { carregar(); flash(msg); }}
        />
      )}

      {pagarOpen && phone && (
        <PagarParcelaModal
          phone={phone}
          divida={pagarOpen}
          onClose={() => setPagarOpen(null)}
          onSuccess={(quitada) => {
            carregar();
            flash(quitada ? '🎉 Dívida quitada! Parabéns!' : '✓ Pagamento registrado.');
          }}
        />
      )}

      {confirmDel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setConfirmDel(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-sm bg-card rounded-3xl shadow-2xl border border-border animate-fade-in p-6"
               onClick={e => e.stopPropagation()}>
            <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center mb-4">
              <AlertCircle size={22} className="text-red-600 dark:text-red-400" />
            </div>
            <h3 className="text-base font-bold text-foreground">Excluir dívida?</h3>
            <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">
              <strong className="text-foreground">{confirmDel.titulo}</strong> e todo o histórico de pagamentos serão apagados permanentemente.
            </p>
            <div className="flex items-center justify-end gap-2 mt-5">
              <button onClick={() => setConfirmDel(null)} className="btn-ghost px-4 py-2 text-sm">Cancelar</button>
              <button onClick={() => handleDelete(confirmDel)}
                      className="btn-danger px-4 py-2 text-sm gap-2 inline-flex items-center">
                <Trash2 size={14} /> Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 z-[60] px-4 py-3 rounded-2xl bg-green-600 text-white text-sm font-semibold shadow-2xl animate-fade-in"
             style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}>
          {toast}
        </div>
      )}
    </>
  );
}

// ════════════════════════════════════════════════════════════════
// CARD STAT
// ════════════════════════════════════════════════════════════════
function CardStat({ label, value, sub, icon: Icon, cor, alerta }: {
  label: string; value: string; sub: string; icon: any; cor: string; alerta?: boolean;
}) {
  return (
    <div className={`card rounded-2xl p-5 relative overflow-hidden ${alerta ? 'animate-pulse' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold tabular tracking-tight mt-1.5" style={{ color: cor }}>{value}</p>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">{sub}</p>
        </div>
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
             style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)` }}>
          <Icon size={18} style={{ color: cor }} />
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
// CARD DE DÍVIDA
// ════════════════════════════════════════════════════════════════
interface DividaCardProps {
  divida:    any;
  ocultar:   boolean;
  delay:     number;
  onPagar:   () => void;
  onEditar:  () => void;
  onExcluir: () => void;
  onPlanilha: () => void;
  onToggleLembrete: () => void;
  onTogglePrevistos: () => void;
}

function DividaCard({ divida, ocultar, delay, onPagar, onEditar, onExcluir, onPlanilha, onToggleLembrete, onTogglePrevistos }: DividaCardProps) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const [menuOpen, setMenuOpen] = useState(false);
  // Rótulo, cor e ícone do tipo: a MESMA lista do formulário (lib/tipos-divida).
  // Com uma lista própria aqui, "Parcelamento" virava "Outro" depois de salvo.
  const tipo = tipoDaDivida(divida.tipo);
  // ⚠️ ATRASADA ATÉ PAGAR (nov/2026, relato do Fábio — o mesmo do cartão). A
  // regra antiga só via o vencimento do MÊS CORRENTE: a parcela de outubro não
  // paga voltava a "Ativa" em 1º de novembro, como se tivesse sido paga. O
  // card calcula com a MESMA regra do backend (lib/vencimento-divida.ts,
  // `eval:vencimento-divida`), então mostra na hora — sem esperar o cron da
  // manhã seguinte regravar o status. Dívida do Open Finance: o status vem do
  // banco e é exibido como veio.
  const ehDoBanco = !!divida.of_id;
  const atraso = divida.status === 'quitada' || ehDoBanco ? null : parcelasEmAtraso(divida);
  const statusChave = ehDoBanco ? divida.status : (statusDeAtraso(divida) || divida.status);
  const status = STATUS_INFO[statusChave] || STATUS_INFO.ativa;
  const TipoIcon = tipo.icon;

  const pagas  = divida.parcelas_pagas || 0;
  const total  = divida.parcelas_total || 0;
  const pct    = total > 0 ? Math.min((pagas / total) * 100, 100) : 0;
  const restantes = Math.max(0, total - pagas);
  // ⚠️ O SALDO DO BANCO VENCE A CONTA LOCAL (migration 155).
  //
  // `restantes × parcela` mede a soma do que ainda será pago ao longo do
  // contrato, com os juros futuros dentro — não o valor de quitação hoje,
  // que é o que o app do banco (e este rótulo) chamam de saldo devedor. E
  // ela depende de `parcelas_pagas`, contagem que o emissor manda furada:
  // um contrato cuja 1ª parcela ainda nem venceu chega com "11 de 48 pagas".
  // Medido: R$ 28.165,88 aqui contra R$ 9.069,95 que o banco informa.
  //
  // Dívida manual não tem o campo e segue na conta local, sem mudança —
  // salvo o PARCELAMENTO manual, que conta o valor pago a mais/a menos
  // (relato da Tatiane, dez/2026; regra em lib/saldo-divida.ts).
  const saldoDevedor = divida.saldo_devedor != null
    ? Number(divida.saldo_devedor)
    : usaValorPago(divida) ? saldoDaDivida(divida) : restantes * (divida.valor_parcela || 0);

  const concluida = divida.status === 'quitada';

  // Próximo vencimento desta dívida — regra única em lib/vencimento-divida.ts
  // (porte fiel do backend). Já pula a parcela paga neste ciclo: antes o card
  // seguia dizendo "Próxima parcela em 3 dias" depois do usuário pagar.
  const proxVenc = concluida ? null : proximoVencimento(divida);

  const credor = divida.credor || divida.titulo;
  const temLogoOficial = slugDaMarca(credor);

  return (
    <div
      className={`card-hover rounded-2xl p-5 animate-fade-in relative overflow-hidden ${concluida ? 'opacity-75' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* Linha decorativa superior com a cor do tipo */}
      <div className="absolute top-0 left-0 right-0 h-1 opacity-90 z-10"
           style={{ background: `linear-gradient(90deg, ${tipo.cor}, color-mix(in srgb, ${tipo.cor} 40%, transparent))` }} />

      {/* Foto do que está sendo pago (banner full-bleed) */}
      {divida.imagem_url && (
        <div className="-mx-5 -mt-5 mb-4 relative h-24 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={divida.imagem_url} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/10 to-transparent" />
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          {/* Avatar — logo da marca ou ícone do tipo */}
          <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
               style={{ background: `color-mix(in srgb, ${tipo.cor} 9%, transparent)` }}>
            {temLogoOficial ? (
              <IconeMarca
                nome={credor}
                size={28}
                fallback={<TipoIcon size={20} style={{ color: tipo.cor }} />}
              />
            ) : (
              <TipoIcon size={20} style={{ color: tipo.cor }} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-foreground truncate">{divida.titulo}</p>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
                    style={{ background: `color-mix(in srgb, ${tipo.cor} 13%, transparent)`, color: tipo.cor }}>
                {tipo.curto}
              </span>
              {divida.credor && (
                <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">{divida.credor}</span>
              )}
              {/* Categoria (migration 198): onde a parcela paga entra nos relatórios. */}
              {divida.categoria && (
                <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground truncate max-w-[120px]"
                      title="Categoria das parcelas pagas">
                  <Tag size={10} aria-hidden className="flex-shrink-0" /> {divida.categoria}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Status badge + menu */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
                style={{ background: `color-mix(in srgb, ${status.cor} 13%, transparent)`, color: status.cor }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: status.cor }} />
            {status.label}
          </span>
          <PermissaoGuard>
            <div className="relative">
              <button
                onClick={() => setMenuOpen(v => !v)}
                className="p-1.5 rounded-lg hover:bg-muted transition-colors"
              >
                <MoreVertical size={14} className="text-muted-foreground" />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-1 w-52 card p-1 z-20 animate-fade-in border border-border shadow-xl">
                    <button onClick={() => { setMenuOpen(false); onToggleLembrete(); }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-muted text-xs text-foreground transition-colors">
                      {divida.lembretes_ativos !== false ? <><BellOff size={12} /> Silenciar lembretes</> : <><Bell size={12} /> Ativar lembretes</>}
                    </button>
                    {/* Volta (ou tira) a parcela do card "Previstos do mês" da
                        aba Transações — migration 115. É o caminho de volta pra
                        quem tirou a dívida de lá: sem isso, tirar seria uma
                        porta sem maçaneta do outro lado. */}
                    <button onClick={() => { setMenuOpen(false); onTogglePrevistos(); }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-muted text-xs text-foreground transition-colors">
                      {divida.nos_previstos === false
                        ? <><Eye size={12} /> Mostrar nos previstos</>
                        : <><EyeOff size={12} /> Não contar nos previstos</>}
                    </button>
                    <button onClick={() => { setMenuOpen(false); onEditar(); }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-muted text-xs text-foreground transition-colors">
                      <Pencil size={12} /> Editar
                    </button>
                    {/* Open Finance não: ali o banco já atualiza as parcelas. */}
                    {!ehDoBanco && (
                      <button onClick={() => { setMenuOpen(false); onPlanilha(); }}
                              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-muted text-xs text-foreground transition-colors">
                        <ListChecks size={12} /> {divida.cronograma_em ? 'Parcelas do banco' : 'Importar parcelas (PDF)'}
                      </button>
                    )}
                    <button onClick={() => { setMenuOpen(false); onExcluir(); }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-xs text-red-600 dark:text-red-400 transition-colors">
                      <Trash2 size={12} /> Excluir
                    </button>
                  </div>
                </>
              )}
            </div>
          </PermissaoGuard>
        </div>
      </div>

      {/* Aviso de lembretes silenciados */}
      {divida.lembretes_ativos === false && !concluida && (
        <div className="rounded-lg px-2.5 py-1.5 bg-muted/40 border border-border/60 flex items-center gap-1.5 mb-3 text-[10px] text-muted-foreground">
          <BellOff size={11} />
          <span>Lembretes silenciados pra esta dívida</span>
        </div>
      )}

      {/* Valores */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Valor total</p>
          <p className="text-lg font-bold text-foreground tabular tracking-tight mt-0.5">
            {ocultar ? '•••••' : fmt(divida.valor_total)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            {concluida ? 'Quitada' : 'Saldo devedor'}
          </p>
          {!concluida && saldoInformado(divida) && (
            <p className="text-[10px] text-muted-foreground">{divida.cronograma_em ? 'pela lista do banco' : 'informado por você'}</p>
          )}
          <p className="text-lg font-bold tabular tracking-tight mt-0.5"
             style={{ color: concluida ? '#22c55e' : tipo.cor }}>
            {concluida ? `✓ ${fmt(0)}` : (ocultar ? '•••••' : fmt(saldoDevedor || divida.valor_total))}
          </p>
        </div>
      </div>

      {/* Progresso */}
      {total > 0 && (
        <div className="mb-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-muted-foreground">
              <strong className="text-foreground tabular">{pagas}</strong> de <strong className="text-foreground tabular">{total}</strong> parcelas
            </span>
            <span className="font-bold tabular" style={{ color: concluida ? '#22c55e' : tipo.cor }}>
              {pct.toFixed(0)}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700"
                 style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${tipo.cor}, color-mix(in srgb, ${tipo.cor} 67%, transparent))` }} />
          </div>
        </div>
      )}

      {/* Planilha do banco importada (migration 224): o caminho pra lista. */}
      {divida.cronograma_em && !ehDoBanco && (
        <button onClick={onPlanilha}
                className="w-full mb-3 rounded-xl px-3 py-2.5 bg-muted/40 hover:bg-muted/70 transition-colors flex items-center gap-2 text-left text-[11px]"
                style={{ border: '1px solid hsl(var(--border) / 0.6)' }}>
          <ListChecks size={13} className="text-primary flex-shrink-0" />
          <span className="flex-1 min-w-0 text-muted-foreground">Parcelas do banco importadas</span>
          <span className="font-semibold text-primary flex-shrink-0">Ver lista</span>
        </button>
      )}

      {/* PARCELA EM ATRASO — fica aqui até o pagamento ser registrado.
          Ícone + texto (nunca só a cor). A dica do fim existe porque a Sora
          só sabe do pagamento que foi REGISTRADO: quem pagou por fora vê o
          caminho pra tirar o aviso, em vez de um alarme sem saída. */}
      {atraso && (
        <div role="status"
             className="rounded-xl p-2.5 mb-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-[11px]">
          <div className="flex items-start gap-2">
            <AlertTriangle size={13} className="text-red-600 dark:text-red-400 flex-shrink-0 mt-px" />
            <div className="min-w-0">
              <p className="text-red-700 dark:text-red-300">
                {atraso.quantas === 1
                  ? <><strong>Atrasada há {atraso.dias} dia{atraso.dias === 1 ? '' : 's'}</strong> · parcela de {diaMes(atraso.desde)}:</>
                  : <><strong>{atraso.quantas}{atraso.ouMais ? ' ou mais' : ''} parcelas atrasadas</strong> · desde {diaMes(atraso.desde)}:</>}
                {' '}
                <strong className="text-foreground tabular">
                  {ocultar ? '•••' : fmt((divida.valor_parcela || 0) * atraso.quantas)}
                </strong>
              </p>
              <p className="text-muted-foreground mt-0.5">
                Já pagou? Toque em <strong>Registrar pagamento</strong> pra tirar o aviso.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Próximo vencimento.
          `quitadaNoCiclo` = a parcela deste ciclo já foi paga: em vez do alerta
          vermelho (que insistia numa parcela quitada), confirma o pagamento e
          mostra quando cai a próxima. */}
      {proxVenc && !concluida && (
        <div className={`rounded-xl p-2.5 flex items-center gap-2 text-[11px] mb-3 ${
          proxVenc.quitadaNoCiclo
            ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60'
            : proxVenc.dias <= 3
              ? 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60'
              : 'bg-muted/40 border border-border/60'
        }`}>
          {proxVenc.quitadaNoCiclo
            ? <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
            : <Calendar size={13} className={`flex-shrink-0 ${proxVenc.dias <= 3 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`} />}
          <p className={
            proxVenc.quitadaNoCiclo ? 'text-emerald-700 dark:text-emerald-300'
              : proxVenc.dias <= 3 ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground'
          }>
            {proxVenc.quitadaNoCiclo ? <><strong>Parcela paga</strong> · próxima em {proxVenc.dias} dia{proxVenc.dias === 1 ? '' : 's'}:</> :
             proxVenc.dias === 0 ? <><strong>Vence hoje:</strong></> :
             proxVenc.dias < 0  ? <><strong>Atrasada</strong> há {Math.abs(proxVenc.dias)} dia{Math.abs(proxVenc.dias) === 1 ? '' : 's'}:</> :
             <>Próxima parcela <strong>em {proxVenc.dias} dia{proxVenc.dias === 1 ? '' : 's'}</strong>:</>}
            {' '}
            <strong className="text-foreground tabular">
              {ocultar ? '•••' : fmt(proximaParcela(divida))}
            </strong>
          </p>
        </div>
      )}

      {/* ── CONSÓRCIO: a carta e a contemplação ──────────────────────────
          O que o usuário quer saber de relance numa cota: quanto vai
          receber e se já foi contemplado. Nenhum outro tipo tem isso. */}
      {divida.tipo === 'consorcio' && (divida.consorcio_credito || divida.consorcio_contemplado || divida.consorcio_grupo) && (
        <div className="rounded-xl px-3 py-2.5 mb-3 flex items-center gap-3 flex-wrap"
             style={{ background: 'color-mix(in srgb, #0ea5e9 8%, transparent)' }}>
          {divida.consorcio_credito > 0 && (
            <span className="inline-flex flex-col">
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold">Carta de crédito</span>
              <span className="text-sm font-bold tabular" style={{ color: '#0ea5e9' }}>{fmt(divida.consorcio_credito)}</span>
            </span>
          )}
          {/* Ícone + TEXTO, nunca só cor — a contemplação é a informação mais
              importante da cota e precisa ser legível sem depender de tom. */}
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold ml-auto"
                style={{ color: divida.consorcio_contemplado ? '#16a34a' : 'hsl(var(--muted-foreground))' }}>
            <Trophy size={12} />
            {divida.consorcio_contemplado ? 'Contemplada' : 'Aguardando contemplação'}
          </span>
          {(divida.consorcio_grupo || divida.consorcio_cota) && (
            <span className="w-full text-[10px] text-muted-foreground tabular">
              {divida.consorcio_grupo && `Grupo ${divida.consorcio_grupo}`}
              {divida.consorcio_grupo && divida.consorcio_cota && ' · '}
              {divida.consorcio_cota && `Cota ${divida.consorcio_cota}`}
              {divida.consorcio_lance > 0 && ` · Lance ${fmt(divida.consorcio_lance)}`}
            </span>
          )}
        </div>
      )}

      {/* Taxa de juros + dia (info adicional) */}
      {(divida.taxa_juros || divida.dia_vencimento) && (
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground mb-3 flex-wrap">
          {divida.taxa_juros && (
            <span className="inline-flex items-center gap-1">
              <Zap size={10} />
              <strong className="text-foreground tabular">{divida.taxa_juros.toFixed(2)}%</strong> a.m.
              {divida.indexador && ` (${divida.indexador})`}
            </span>
          )}
          {divida.dia_vencimento && (
            <span className="inline-flex items-center gap-1">
              <Calendar size={10} />
              Vence dia <strong className="text-foreground tabular">{divida.dia_vencimento}</strong>
            </span>
          )}
        </div>
      )}

      {/* ⚠️ O ESTADO EXISTIA E A TELA NÃO DIZIA. Relato (out/2026): a dívida
          não aparecia no Extrato nem nos Previstos do mês, e o card só mostrava
          "ATIVA" — nada indicava que ela tinha sido tirada da previsão. A
          pessoa olha a dívida, vê que está ativa, e não tem como ligar uma
          coisa à outra.

          Medido na base: 7 de 170 dívidas ativas (4,1%) estão assim, em 4
          grupos. É uso legítimo na maioria ("LIMITE ESTILO", "LIMITE DA CONTA"
          — cheque especial que ninguém quer prever), então o estado fica; o
          que faltava era ele ser VISÍVEL e ter a volta à mão.

          ⚠️ MUDO, não alarmante: quem tirou de propósito não precisa de alerta
          âmbar todo mês. O que precisa existir é o fato escrito e o caminho de
          volta — mesma escolha da linha "esta conexão trouxe apenas contas" do
          Open Finance. */}
      {divida.nos_previstos === false && !concluida && (
        <button
          onClick={onTogglePrevistos}
          className="w-full mb-2 rounded-xl p-2.5 bg-muted/40 hover:bg-muted/70 transition-colors flex items-center gap-2 text-left"
          style={{ border: '1px solid hsl(var(--border) / 0.6)' }}
        >
          <EyeOff size={13} className="text-muted-foreground flex-shrink-0" />
          <span className="flex-1 min-w-0 text-[11px] leading-snug text-muted-foreground">
            Fora dos previstos — esta parcela não entra no Extrato nem no total do mês.
          </span>
          <span className="text-[11px] font-semibold text-primary flex-shrink-0">Voltar</span>
        </button>
      )}

      {/* Botão Pagar (ou indicador de quitada) */}
      {concluida ? (
        <div className="rounded-xl p-2.5 bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900/60 flex items-center gap-2">
          <CheckCircle2 size={14} className="text-green-600 dark:text-green-400" />
          <p className="text-[11px] font-semibold text-green-700 dark:text-green-300">
            Quitada {divida.data_quitacao && `em ${new Date(divida.data_quitacao + 'T12:00:00').toLocaleDateString('pt-BR')}`}
          </p>
        </div>
      ) : (
        <PermissaoGuard>
          <button onClick={onPagar}
                  className="btn btn-primary w-full py-2.5 text-sm gap-2 shadow-glow-sm">
            <ArrowDownRight size={14} />
            Registrar pagamento
          </button>
        </PermissaoGuard>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════
// EMPTY STATE
// ════════════════════════════════════════════════════════════════
function EmptyState({ filtro, totalDividas, onCriar }: { filtro: string; totalDividas: number; onCriar: () => void }) {
  // Caso especial: TODAS as dívidas estão quitadas
  if (filtro === 'ativas' && totalDividas > 0) {
    return (
      <div className="card rounded-3xl py-16 flex flex-col items-center text-center px-6 animate-fade-in">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-glow"
             style={{ background: 'linear-gradient(135deg, #22c55e, #16a34a)' }}>
          <CheckCircle2 size={28} className="text-white" />
        </div>
        <p className="text-xl font-bold text-foreground">Você está livre de dívidas! 🎉</p>
        <p className="text-sm text-muted-foreground mt-1.5 max-w-md leading-relaxed">
          Nenhuma dívida ativa. Continue assim! Veja o histórico clicando em "Quitadas".
        </p>
      </div>
    );
  }
  if (filtro === 'quitadas') {
    return (
      <div className="card rounded-3xl py-16 flex flex-col items-center text-center px-6 animate-fade-in">
        <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
          <CheckCircle2 size={26} className="text-muted-foreground" />
        </div>
        <p className="text-base font-bold text-foreground">Sem dívidas quitadas ainda</p>
        <p className="text-sm text-muted-foreground mt-1.5 max-w-md">
          Quando você terminar de pagar uma dívida, ela aparece aqui.
        </p>
      </div>
    );
  }
  // Default: nada registrado
  return (
    <div className="card rounded-3xl py-16 flex flex-col items-center text-center px-6 animate-fade-in">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-glow-sm"
           style={{ background: `color-mix(in srgb, ${BRAND} 13%, transparent)` }}>
        <Receipt size={26} style={{ color: BRAND }} />
      </div>
      <p className="text-base font-bold text-foreground">Sem dívidas registradas</p>
      <p className="text-sm text-muted-foreground mt-1.5 max-w-md leading-relaxed">
        Adicione empréstimos, financiamentos ou crediários pra ver progresso, parcelas e juros pagos. A Sora te ajuda a manter o controle.
      </p>
      <PermissaoGuard>
        <button onClick={onCriar}
                className="btn btn-primary px-4 py-2 text-sm gap-2 mt-5 shadow-glow-sm">
          <Plus size={14} /> Adicionar primeira dívida
        </button>
      </PermissaoGuard>
    </div>
  );
}
