'use client';

// =============================================================================
// COMPRAS PARCELADAS DO CARTÃO — "onde vai diminuindo meu cartão".
//
// Pedido do Heraldo (14/12/2026): comprou em 10x, em 5x… e queria ver quanto
// ainda falta de cada compra e quanto delas pesa em cada fatura que vem.
//
// A conta inteira é do servidor (sora-backend/src/services/comprasParceladas.js):
// a parcela cai na MESMA fatura em que a soma da fatura a conta. Esta tela só
// desenha. Os valores estão na MOEDA DO CARTÃO.
//
// Duas partes:
//   1. Barras: quanto de parcela cai em cada fatura daqui pra frente. Uma série
//      só (sem legenda), a fatura aberta no modal destacada; tocar numa barra
//      mostra o número e oferece abrir aquela fatura.
//   2. Lista das compras: parcela k de N, valor por mês, quanto falta, até quando.
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Layers, RotateCw } from 'lucide-react';
import { api, type ComprasParceladasResp, type CompraParcelada } from '@/lib/api';
import { useDinheiro } from '@/lib/moeda-base';
import { useFmt } from '@/lib/valores-ocultos';

const MES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** Barras visíveis; o resto vira uma linha de texto ("e mais R$ X até …"). */
const MAX_BARRAS = 12;
/** Compras visíveis antes do "Ver todas". */
const MAX_LISTA = 4;

const mesCurto = (ym: string) => `${MES_ABREV[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;
const mesLongo = (ym: string) => `${MES_NOME[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;

/** Mês sem parcela no meio entra com zero: o gráfico é uma linha do tempo. */
function mesesSeguidos(lista: ComprasParceladasResp['porCompetencia']) {
  if (lista.length < 2) return lista;
  const por = new Map(lista.map((m) => [m.competencia, m]));
  const fim = lista[lista.length - 1].competencia;
  const out: typeof lista = [];
  let [a, m] = lista[0].competencia.split('-').map(Number);
  for (let i = 0; i < 120; i++) {
    const ym = `${a}-${String(m).padStart(2, '0')}`;
    out.push(por.get(ym) || { competencia: ym, total: 0, parcelas: 0 });
    if (ym >= fim) break;
    m += 1;
    if (m > 12) { m = 1; a += 1; }
  }
  return out;
}

type Props = {
  phone: string;
  cartao: { id: string; moeda?: string | null };
  /** Competência da fatura aberta no modal — a barra dela fica destacada. */
  competenciaVista: string;
  /** Muda quando algo no cartão mudou (pagamento, antecipação): relê. */
  recarga?: number;
  /** Abre aquela fatura no modal. */
  onAbrirFatura?: (competencia: string) => void;
};

export default function ComprasParceladas({ phone, cartao, competenciaVista, recarga = 0, onAbrirFatura }: Props) {
  const fmt = useFmt(useDinheiro({ moeda: cartao?.moeda || undefined }));
  const [dados, setDados] = useState<ComprasParceladasResp | null>(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [verTodas, setVerTodas] = useState(false);
  const [aberto, setAberto] = useState(true);

  useEffect(() => {
    if (!phone || !cartao?.id) return;
    let cancelado = false;
    api.wallets.comprasParceladas(phone, cartao.id)
      .then((r) => { if (!cancelado) { setDados(r); setErro(false); } })
      .catch(() => { if (!cancelado) setErro(true); });
    return () => { cancelado = true; };
  }, [phone, cartao?.id, recarga, tentativa]);

  const meses = useMemo(() => mesesSeguidos(dados?.porCompetencia || []), [dados]);
  const visiveis = meses.slice(0, MAX_BARRAS);
  const depois = meses.slice(MAX_BARRAS);
  const totalDepois = depois.reduce((s, m) => s + m.total, 0);
  const maior = Math.max(0.01, ...visiveis.map((m) => m.total));

  // Mês em foco: o que a pessoa tocou; senão, a fatura aberta no modal (se ela
  // tiver parcela); senão, a primeira.
  const foco = useMemo(() => {
    const ids = new Set(meses.map((m) => m.competencia));
    if (selecionado && ids.has(selecionado)) return selecionado;
    if (ids.has(competenciaVista)) return competenciaVista;
    return meses[0]?.competencia || null;
  }, [meses, selecionado, competenciaVista]);
  const mesFoco = meses.find((m) => m.competencia === foco) || null;

  if (erro) {
    return (
      <div className="rounded-2xl p-4 border border-border bg-muted/20">
        <p className="text-sm font-semibold text-foreground">Compras parceladas</p>
        <p className="text-xs text-muted-foreground mt-1">Não foi possível carregar as compras parceladas agora.</p>
        <button
          onClick={() => { setErro(false); setDados(null); setTentativa((t) => t + 1); }}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary min-h-[44px] cursor-pointer"
        >
          <RotateCw size={13} /> Tentar de novo
        </button>
      </div>
    );
  }
  if (!dados) {
    return (
      <div className="rounded-2xl p-4 border border-border bg-muted/20" aria-busy="true">
        <div className="h-4 w-36 rounded bg-muted animate-pulse" />
        <div className="h-24 mt-4 rounded-lg bg-muted/60 animate-pulse" />
      </div>
    );
  }
  // Sem compra parcelada em aberto: a seção não aparece.
  if (!dados.compras.length) return null;

  const lista = verTodas ? dados.compras : dados.compras.slice(0, MAX_LISTA);
  const ultima = meses[meses.length - 1]?.competencia;

  return (
    <section className="rounded-2xl border border-border bg-muted/20" aria-labelledby="cp-titulo">
      <button
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        className="w-full flex items-center gap-3 p-4 text-left cursor-pointer"
      >
        <span className="w-9 h-9 rounded-lg flex items-center justify-center bg-primary/10 text-primary flex-shrink-0">
          <Layers size={17} />
        </span>
        <span className="flex-1 min-w-0">
          <span id="cp-titulo" className="block text-sm font-semibold text-foreground">Compras parceladas</span>
          <span className="block text-xs text-muted-foreground">
            {dados.compras.length === 1 ? '1 compra' : `${dados.compras.length} compras`}
            {ultima ? `, até ${mesCurto(ultima)}` : ''}
          </span>
        </span>
        <span className="text-right flex-shrink-0">
          <span className="block text-[11px] text-muted-foreground">Falta pagar</span>
          <span className="block text-sm font-bold text-foreground tabular">{fmt(dados.total)}</span>
        </span>
        <ChevronDown size={16} className={`text-muted-foreground flex-shrink-0 transition-transform duration-200 ${aberto ? 'rotate-180' : ''}`} />
      </button>

      {aberto && (
        <div className="px-4 pb-4">
          {/* ── 1. Quanto de parcela cai em cada fatura ─────────────────────── */}
          <p className="text-xs text-muted-foreground mb-2">Parcelas em cada fatura</p>
          <div
            className="flex items-end gap-[2px] h-28"
            role="group"
            aria-label="Valor das parcelas em cada fatura que vem"
          >
            {visiveis.map((m) => {
              const ativo = m.competencia === foco;
              const altura = m.total > 0 ? Math.max(4, Math.round((m.total / maior) * 100)) : 0;
              return (
                <button
                  key={m.competencia}
                  onClick={() => setSelecionado(m.competencia)}
                  aria-pressed={ativo}
                  aria-label={`Fatura de ${mesLongo(m.competencia)}: ${fmt(m.total)} em ${m.parcelas} ${m.parcelas === 1 ? 'parcela' : 'parcelas'}`}
                  title={`${mesCurto(m.competencia)}: ${fmt(m.total)}`}
                  className="group flex-1 min-w-0 h-full flex flex-col justify-end items-stretch cursor-pointer focus-visible:outline-2 focus-visible:outline-primary rounded-sm"
                >
                  <span
                    className={`block w-full rounded-t-[4px] transition-opacity duration-150 ${ativo ? 'bg-primary' : 'bg-primary/40 group-hover:bg-primary/60'}`}
                    style={{ height: `${altura}%` }}
                  />
                </button>
              );
            })}
          </div>
          <div className="flex gap-[2px] mt-1" aria-hidden="true">
            {visiveis.map((m, i) => {
              // Rótulo de um mês sim, outro não quando são muitas barras.
              const mostra = visiveis.length <= 7 || i % 2 === 0 || m.competencia === foco;
              return (
                <span
                  key={m.competencia}
                  className={`flex-1 min-w-0 text-center text-[10px] leading-tight ${m.competencia === foco ? 'text-foreground font-semibold' : 'text-muted-foreground'}`}
                >
                  {mostra ? MES_ABREV[Number(m.competencia.slice(5, 7)) - 1] : ''}
                </span>
              );
            })}
          </div>

          {mesFoco && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-card border border-border px-3 py-2.5" aria-live="polite">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Fatura de {mesLongo(mesFoco.competencia)}</p>
                <p className="text-sm font-bold text-foreground tabular">
                  {fmt(mesFoco.total)}
                  <span className="font-normal text-xs text-muted-foreground"> em {mesFoco.parcelas} {mesFoco.parcelas === 1 ? 'parcela' : 'parcelas'}</span>
                </p>
              </div>
              {onAbrirFatura && mesFoco.competencia !== competenciaVista && (
                <button
                  onClick={() => onAbrirFatura(mesFoco.competencia)}
                  className="text-xs font-semibold text-primary px-2 min-h-[44px] flex-shrink-0 cursor-pointer"
                >
                  Abrir fatura
                </button>
              )}
            </div>
          )}
          {depois.length > 0 && (
            <p className="text-[11px] text-muted-foreground mt-2">
              E mais {fmt(totalDepois)} nas faturas de {mesCurto(depois[0].competencia)} a {mesCurto(depois[depois.length - 1].competencia)}.
            </p>
          )}

          {/* ── 2. As compras ───────────────────────────────────────────────── */}
          <ul className="mt-4 divide-y divide-border/60">
            {lista.map((c) => <LinhaCompra key={c.id} c={c} fmt={fmt} />)}
          </ul>
          {dados.compras.length > MAX_LISTA && (
            <button
              onClick={() => setVerTodas((v) => !v)}
              className="w-full mt-1 text-xs font-semibold text-primary min-h-[44px] cursor-pointer"
            >
              {verTodas ? 'Mostrar menos' : `Ver as ${dados.compras.length} compras`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function LinhaCompra({ c, fmt }: { c: CompraParcelada; fmt: (v: number) => string }) {
  const total = c.parcelas_total || 0;
  const feitas = c.feitas;
  const pct = total && feitas != null ? Math.min(100, Math.round((feitas / total) * 100)) : null;
  const num = c.proxima?.num;
  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground truncate" title={c.nome}>{c.nome}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {num && total ? `Parcela ${num} de ${total}` : `${c.restantes} ${c.restantes === 1 ? 'parcela' : 'parcelas'}`}
            {`, ${fmt(c.valor_parcela)} por mês`}
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-sm font-semibold text-foreground tabular">
            <span className="text-[11px] font-normal text-muted-foreground">Falta </span>{fmt(c.restante)}
          </p>
          <p className="text-[11px] text-muted-foreground">até {mesCurto(c.termina)}</p>
        </div>
      </div>
      {pct != null && (
        <div
          className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={feitas ?? 0}
          aria-label={`${feitas} de ${total} parcelas já pagas`}
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
      )}
      {(c.prevista || c.sem_data > 0 || c.antecipadas > 0) && (
        <p className="text-[11px] text-muted-foreground mt-1.5">
          {[
            c.prevista ? 'Previsto pelo banco' : null,
            c.antecipadas > 0 ? `${c.antecipadas} ${c.antecipadas === 1 ? 'parcela antecipada' : 'parcelas antecipadas'}` : null,
            c.sem_data > 0 ? `${c.sem_data === 1 ? 'Falta mais 1 parcela que ainda não foi lançada e não está' : `Faltam mais ${c.sem_data} parcelas que ainda não foram lançadas e não estão`} nesta conta` : null,
          ].filter(Boolean).join('. ')}
        </p>
      )}
    </li>
  );
}
