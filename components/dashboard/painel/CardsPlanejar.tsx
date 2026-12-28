'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CalendarClock, CreditCard, Flag, HandCoins, Landmark, Target, Gauge } from 'lucide-react';
import { useApi } from '@/lib/useApi';
import { useVisivel } from '@/lib/useVisivel';
import { api, type FaturaCartao } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { faturaNaBase } from '@/lib/moeda';
import { useMoedaBase } from '@/lib/moeda-base';
import { previstosRestantesDoMes } from '@/lib/ainda-vem-mes';
import { usoDosLimites } from '@/lib/uso-limites';
import { corDoPote, type DivisaoDoMes } from '@/lib/divisao-renda';
import { hojeSP } from '@/lib/ciclo-fatura';
import { fatias as fatiasPatrimonio } from '@/lib/patrimonio';
import { usePainel } from './contexto';
import { Barra, CardBloco, Chip, Esqueleto, Vazio, VERDE, VERMELHO, ROXO } from './pecas';
import { ListaFaturas } from './CardsDinheiro';

// =============================================================================
// CARDS DE PLANEJAMENTO: só entram quando a pessoa adiciona pela galeria, por
// isso este arquivo é carregado sob demanda (registro.tsx). Cada um usa a MESMA
// chave de cache e a MESMA regra da aba de origem: o número daqui nunca pode
// discordar do de lá.
// =============================================================================

const LARANJA = '#ea580c';

function useSobDemanda<T>(key: string | null, buscar: () => Promise<T>) {
  const { phone, pronto } = usePainel();
  const { ref, visivel } = useVisivel<HTMLDivElement>(pronto);
  const { data, error } = useApi<T>(phone && pronto && visivel ? key : null, buscar, { portao: false });
  return { ref, data, carregando: data === undefined && !error, visivel };
}

/** Card pequeno que leva pra aba dele. */
function Atalho({ refEl, href, titulo, icon, cor, carregando, children }: {
  refEl: React.Ref<any>; href: string; titulo: string; icon: any; cor: string; carregando: boolean; children: React.ReactNode;
}) {
  return (
    <Link ref={refEl} href={href} className="@container card rounded-2xl p-4 sm:p-5 h-full flex flex-col hover:border-primary/40 active:scale-[0.985]">
      <span className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{titulo}</span>
        <Chip icon={icon} cor={cor} size={30} />
      </span>
      {carregando ? (
        <span className="block mt-3" aria-busy="true" aria-label={`Carregando ${titulo}`}>
          <span className="block h-6 w-28 rounded-md bg-muted motion-safe:animate-pulse" />
          <span className="block h-3.5 w-full rounded-md bg-muted motion-safe:animate-pulse mt-2.5" />
        </span>
      ) : children}
    </Link>
  );
}
const NUMERO = 'text-xl @3xs:text-[1.625rem] font-bold tracking-tight leading-none tabular mt-3 truncate';

// ── Ainda posso gastar ──────────────────────────────────────────────────────
export function Livre() {
  const { phone, mes, resumo, fmt } = usePainel();
  const { ref, data, carregando } = useSobDemanda<any>(chave.limites(phone, mes), () => api.limites.listar(phone, mes));
  const teto = data?.meta_mensal_ativo !== false ? Number(data?.meta_mensal) || 0 : 0;
  const gasto = resumo?.gastos || 0;
  const resta = teto - gasto;
  const hoje = hojeSP();
  const [a, m] = mes.split('-').map(Number);
  const dias = Math.max(1, new Date(a, m, 0).getDate() - Number(hoje.slice(8, 10)) + 1);
  const usado = teto > 0 ? (gasto / teto) * 100 : 0;
  const cor = usado > 100 ? VERMELHO : usado >= 80 ? '#d97706' : VERDE;
  return (
    <Atalho refEl={ref} href="/limites-de-gastos" titulo="Ainda posso gastar" icon={Gauge} cor={cor} carregando={carregando}>
      {teto <= 0 ? (
        <>
          <span className="text-sm text-muted-foreground mt-3 leading-snug">Defina um limite para o mês e veja aqui quanto resta.</span>
          <span className="text-xs font-semibold text-primary mt-auto pt-3">Definir limite</span>
        </>
      ) : (
        <>
          <span className={NUMERO} style={{ color: resta < 0 ? VERMELHO : undefined }}>{fmt(Math.max(resta, 0))}</span>
          <span className="text-xs text-muted-foreground mt-2 truncate">
            {resta < 0 ? `Passou ${fmt(-resta)} do limite` : `${fmt(resta / dias)} por dia até o fim do mês`}
          </span>
          <span className="block mt-auto pt-3">
            <span className="block text-[11px] text-muted-foreground mb-1.5 tabular truncate">{Math.round(usado)}% de {fmt(teto)}</span>
            <Barra valor={usado} cor={cor} />
          </span>
        </>
      )}
    </Atalho>
  );
}

// ── Contas a pagar ──────────────────────────────────────────────────────────
export function APagar() {
  const { phone, pronto, fmt } = usePainel();
  const moedaBase = useMoedaBase();
  const { ref, visivel } = useVisivel<HTMLDivElement>(pronto);
  const ativo = !!phone && pronto && visivel;
  const { data: rec, error: e1 } = useApi<any>(ativo ? chave.recorrencias(phone) : null, () => api.recorrencias.listar(phone), { portao: false });
  const { data: div, error: e2 } = useApi<any>(ativo ? chave.dividas(phone) : null, () => api.dividas.listar(phone), { portao: false });
  const { data: fat, error: e3 } = useApi<any>(ativo ? chave.faturas(phone, 0) : null, () => api.wallets.faturas(phone, 0), { portao: false });
  const carregando = (rec === undefined && !e1) || (div === undefined && !e2) || (fat === undefined && !e3);
  // Fonte única (lib/ainda-vem-mes.ts) com Previstos, Transações e Relatórios.
  const itens = useMemo(() => previstosRestantesDoMes({
    recorrencias: Array.isArray(rec) ? rec : [],
    dividas: div?.dividas || [],
    faturas: ((fat?.faturas || []) as FaturaCartao[]).map((f) => faturaNaBase(f, moedaBase)).filter(Boolean) as any[],
  }).filter((i) => i.tipo === 'Gasto'), [rec, div, fat, moedaBase]);
  const total = itens.reduce((s, i) => s + i.valor, 0);
  return (
    <CardBloco refEl={ref} titulo="Contas a pagar" icon={CalendarClock} cor={LARANJA} href="/previstos" acao="Previstos">
      {carregando ? <Esqueleto linhas={4} /> : !itens.length ? <Vazio texto="Nada mais a pagar neste mês." /> : (
        <>
          <p className="text-2xl font-bold tracking-tight tabular leading-none">{fmt(total)}</p>
          <p className="text-xs text-muted-foreground mt-1.5 mb-4">{itens.length} conta{itens.length === 1 ? '' : 's'} até o fim do mês</p>
          <ul className="space-y-3 mt-auto">
            {itens.slice(0, 4).map((i) => (
              <li key={i.chave} className="flex items-center gap-3">
                <span className="w-8 text-center text-xs font-semibold tabular rounded-lg bg-muted py-1.5 flex-shrink-0">{i.dia || '—'}</span>
                <span className="text-sm text-foreground truncate flex-1">{i.titulo}</span>
                <span className="text-sm font-semibold tabular whitespace-nowrap">{i.variavel ? '≈ ' : ''}{fmt(i.valor)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </CardBloco>
  );
}

export function Faturas() {
  return (
    <CardBloco titulo="Faturas" icon={CreditCard} cor={ROXO} href="/cartao-de-credito" acao="Cartões">
      <ListaFaturas max={5} />
    </CardBloco>
  );
}

// ── Limites: por categoria ou pela renda ────────────────────────────────────
// Pedido de cliente (Cesar, 28/12/2026): quem divide a renda em potes quer ver
// os potes no painel, não só os tetos por categoria. A troca só aparece pra quem
// tem a divisão e fica guardada no aparelho. Os potes vêm da MESMA rota e da
// MESMA chave de cache da aba "Pela renda": o número daqui nunca discorda do de lá.
type ModoLimites = 'categorias' | 'renda';
const CHAVE_MODO_LIMITES = 'sora:painel:limites-modo';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function Limites() {
  const { phone, mes, resumo, categorias, fmt, pronto } = usePainel();
  const { ref, data, carregando, visivel } = useSobDemanda<any>(chave.limites(phone, mes), () => api.limites.listar(phone, mes));
  const { data: rendaData, error: rendaErro } = useApi<{ plano: DivisaoDoMes | null; mes?: string }>(
    phone && pronto && visivel ? chave.limitesRenda(phone) : null, () => api.limites.renda(phone), { portao: false });
  const usos = useMemo(() => usoDosLimites(data, resumo?.por_categoria, categorias), [data, resumo, categorias]);
  const plano = rendaData?.plano ?? null;
  const rendaCarregando = rendaData === undefined && !rendaErro;

  // Card só do cliente (`ssr: false` em registro.tsx): pode ler o aparelho já no 1º render.
  const [escolhido, setEscolhido] = useState<ModoLimites | null>(() => {
    try {
      const v = localStorage.getItem(CHAVE_MODO_LIMITES);
      return v === 'categorias' || v === 'renda' ? v : null;
    } catch { return null; }                 // sem armazenamento: fica no automático
  });
  const escolher = (m: ModoLimites) => {
    setEscolhido(m);
    try { localStorage.setItem(CHAVE_MODO_LIMITES, m); } catch { /* ignora */ }
  };

  // Sem escolha: mostra o que a pessoa tem (tetos primeiro, como sempre foi).
  const modo: ModoLimites = escolhido && (escolhido === 'categorias' || plano)
    ? escolhido
    : usos.length ? 'categorias' : plano ? 'renda' : 'categorias';
  const esperando = carregando || (modo === 'categorias' && !usos.length && rendaCarregando);
  const mm = Number(String(rendaData?.mes || '').split('-')[1]);
  const mesPlano = mm >= 1 && mm <= 12 ? MESES[mm - 1] : null;

  return (
    <CardBloco refEl={ref} titulo="Limites" icon={Target} cor="#d97706"
               href={modo === 'renda' ? '/limites-de-gastos?aba=renda' : '/limites-de-gastos'}>
      {plano && !esperando && (
        <div role="tablist" aria-label="O que o card mostra" className="inline-flex self-start rounded-full bg-muted p-0.5 mb-4 -mt-1">
          {([['categorias', 'Categorias'], ['renda', 'Pela renda']] as const).map(([v, rotulo]) => (
            <button key={v} type="button" role="tab" aria-selected={modo === v} onClick={() => escolher(v)}
                    className={`px-3 min-h-[32px] rounded-full text-xs font-medium transition-colors ${modo === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              {rotulo}
            </button>
          ))}
        </div>
      )}
      {esperando ? <Esqueleto linhas={4} /> : modo === 'renda' && plano ? (
        <>
          <p className="text-xs text-muted-foreground mb-3 tabular">
            Renda{mesPlano ? ` de ${mesPlano}` : ''}: <span className="font-semibold text-foreground">{fmt(plano.renda.valor)}</span>
          </p>
          <ul className="space-y-4">
            {plano.potes.slice(0, 4).map((p, i) => {
              const cor = corDoPote(p, i);
              const passou = p.tipo !== 'guardar' && p.restante < -0.004;
              return (
                <li key={p.id}>
                  <div className="flex items-baseline justify-between gap-3 mb-1.5">
                    <span className="text-sm text-foreground truncate flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: cor }} aria-hidden />
                      <span className="truncate">{p.nome}</span>
                    </span>
                    <span className="text-xs text-muted-foreground tabular whitespace-nowrap">
                      <span className="text-sm font-semibold text-foreground">{fmt(p.usado)}</span> de {fmt(p.planejado)}
                    </span>
                  </div>
                  <Barra valor={p.pct_usado} cor={passou ? VERMELHO : cor} />
                  {passou && (
                    <p className="text-[11px] mt-1 flex items-center gap-1" style={{ color: VERMELHO }}>
                      <AlertCircle size={11} aria-hidden /> Passou {fmt(-p.restante)}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {plano.potes.length > 4 && (
            <p className="text-[11px] text-muted-foreground mt-3">E mais {plano.potes.length - 4} {plano.potes.length - 4 === 1 ? 'pote' : 'potes'} em Ver tudo.</p>
          )}
        </>
      ) : !usos.length
        ? <Vazio texto="Escolha um teto para as categorias em que você quer gastar menos." acao="Criar limite" href="/limites-de-gastos" />
        : (
          <ul className="space-y-4">
            {usos.slice(0, 4).map((u) => {
              const cor = u.pct > 100 ? VERMELHO : u.pct >= 80 ? '#d97706' : VERDE;
              return (
                <li key={u.nome}>
                  <div className="flex items-baseline justify-between gap-3 mb-1.5">
                    <span className="text-sm text-foreground truncate">{u.nome}</span>
                    <span className="text-xs text-muted-foreground tabular whitespace-nowrap">
                      <span className="text-sm font-semibold text-foreground">{fmt(u.gasto)}</span> de {fmt(u.limite)}
                    </span>
                  </div>
                  <Barra valor={u.pct} cor={cor} />
                  {u.pct > 100 && <p className="text-[11px] mt-1" style={{ color: VERMELHO }}>Passou {fmt(u.gasto - u.limite)}</p>}
                </li>
              );
            })}
          </ul>
        )}
    </CardBloco>
  );
}

// ── Metas ───────────────────────────────────────────────────────────────────
export function Metas() {
  const { phone, fmt } = usePainel();
  const { ref, data, carregando } = useSobDemanda<any>(`metas:${phone}`, () => api.metas.listar(phone));
  const metas = (Array.isArray(data) ? data : []).filter((m: any) => m.status !== 'concluido');
  return (
    <CardBloco refEl={ref} titulo="Metas" icon={Flag} cor="#2563eb" href="/metas">
      {carregando ? <Esqueleto linhas={3} /> : !metas.length
        ? <Vazio texto="Dê nome ao que você quer conquistar e acompanhe quanto falta." acao="Criar meta" href="/metas" />
        : (
          <ul className="space-y-4">
            {metas.slice(0, 4).map((m: any) => {
              const tem = m.valor_total != null ? Number(m.valor_total) : Number(m.valor_atual) || 0;
              const alvo = Number(m.valor_objetivo) || 0;
              const parte = alvo > 0 ? Math.min(100, (tem / alvo) * 100) : 0;
              return (
                <li key={m.id} className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-[10px] bg-muted flex items-center justify-center text-lg flex-shrink-0" aria-hidden>{m.icone || '🎯'}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-3 mb-1.5">
                      <span className="text-sm text-foreground truncate">{m.titulo}</span>
                      <span className="text-sm font-semibold tabular">{Math.round(parte)}%</span>
                    </div>
                    <Barra valor={parte} cor={m.cor || VERDE} />
                    <p className="text-[11px] text-muted-foreground mt-1 tabular truncate">{fmt(tem)} de {fmt(alvo)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
    </CardBloco>
  );
}

// ── Dívidas ─────────────────────────────────────────────────────────────────
export function Dividas() {
  const { phone, fmt } = usePainel();
  const { ref, data, carregando } = useSobDemanda<any>(chave.dividas(phone), () => api.dividas.listar(phone));
  const r = data?.resumo;
  const n = r?.total_ativas || 0;
  return (
    <Atalho refEl={ref} href="/dividas" titulo="Dívidas" icon={HandCoins} cor={LARANJA} carregando={carregando}>
      {n === 0 ? <span className="text-sm text-muted-foreground mt-3">Nenhuma dívida em aberto.</span> : (
        <>
          <span className={NUMERO}>{fmt(Number(r?.total_devido) || 0)}</span>
          <span className="text-xs text-muted-foreground mt-2 truncate">
            {n} em aberto{Number(r?.parcelas_mes_valor) > 0 ? `, ${fmt(Number(r.parcelas_mes_valor))} por mês` : ''}
          </span>
        </>
      )}
    </Atalho>
  );
}

// ── Patrimônio ──────────────────────────────────────────────────────────────
export function Patrimonio() {
  const { phone, fmt } = usePainel();
  const { ref, data, carregando } = useSobDemanda(`inv:patrimonio-total:${phone}`, () => api.investimentos.patrimonioTotal(phone));
  const f = data?.hoje ? fatiasPatrimonio(data.hoje) : null;
  const partes = f ? [
    { n: 'Contas', v: f.conta, c: VERDE }, { n: 'Caixinhas', v: f.caixinhas, c: '#0d9488' },
    { n: 'Reserva', v: f.reserva, c: '#2563eb' }, { n: 'Investimentos', v: f.investimentos, c: ROXO },
  ].filter((p) => p.v > 0) : [];
  const soma = partes.reduce((s, p) => s + p.v, 0);
  return (
    <Atalho refEl={ref} href="/investimentos" titulo="Patrimônio" icon={Landmark} cor="#0d9488" carregando={carregando}>
      <span className={NUMERO}>{fmt(data?.hoje?.total || 0)}</span>
      <span className="text-xs text-muted-foreground mt-2 truncate">{partes.map((p) => p.n).join(', ') || 'Nada investido ainda'}</span>
      {soma > 0 && (
        <span className="block mt-auto pt-3">
          <span className="flex gap-1 h-1.5" role="img"
                aria-label={partes.map((p) => `${p.n} ${Math.round((p.v / soma) * 100)}%`).join(', ')}>
            {partes.map((p) => <span key={p.n} className="h-full rounded-full min-w-[6px]" style={{ width: `${(p.v / soma) * 100}%`, background: p.c }} />)}
          </span>
        </span>
      )}
    </Atalho>
  );
}
