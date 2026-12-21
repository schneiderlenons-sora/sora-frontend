'use client';

// =============================================================================
// Aba Limites → "Pela renda": a renda do mês dividida em potes (dez/2026,
// sugestão de cliente). O cálculo vem pronto do backend
// (services/divisaoRenda.js); esta tela só mostra e abre o editor.
//
// A peça central é a RÉGUA: uma barra só com a renda inteira, fatiada pelos
// potes. Cada fatia tem a largura do quanto o pote recebe e enche por dentro
// conforme o pote é usado — o mês inteiro num relance, sem gráfico a decifrar.
// =============================================================================
import { useState } from 'react';
import useSWR from 'swr';
import { AlertCircle, CheckCircle2, Pencil, RefreshCw, Layers, ArrowRight, Info } from 'lucide-react';
import { api } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { useDinheiro } from '@/lib/moeda-base';
import { useValores } from '@/lib/valores-ocultos';
import {
  MODELOS, CORES_POTE, corDoPote, IconePote, fmtPct, potesDoModelo, potesDoPlano,
  type DivisaoDoMes, type PoteDoMes, type IdModelo, type PlanoParaSalvar,
} from '@/lib/divisao-renda';
import EditorDivisao from './EditorDivisao';

export interface CategoriaDoGrupo { id: string; nome: string; icone?: string; parent_id?: string | null; tipo?: string | null }

const OCULTO = '••••';

export default function DivisaoRenda({ phone, categorias, receitasDoMes, rotuloMes }: {
  phone: string;
  categorias: CategoriaDoGrupo[];
  /** Receitas já lançadas no mês (do resumo da aba): mostradas antes de existir plano. */
  receitasDoMes: number;
  rotuloMes: string;
}) {
  const { data, error, isLoading, mutate } = useSWR(
    phone ? chave.limitesRenda(phone) : null,
    () => api.limites.renda(phone),
    { revalidateOnFocus: false },
  );
  const [editor, setEditor] = useState<PlanoParaSalvar | null>(null);
  const plano = data?.plano ?? null;
  const rendaConhecida = plano?.renda.valor ?? receitasDoMes;

  const abrirModelo = (id: IdModelo) => setEditor({
    modo: 'pct', base: 'automatica', renda_fixa: null, alerta_ativo: true,
    potes: potesDoModelo(id, categorias),
  });
  const abrirPlano = () => plano && setEditor({
    modo: plano.modo, base: plano.base, renda_fixa: plano.renda_fixa, alerta_ativo: plano.alerta_ativo,
    potes: potesDoPlano(plano),
  });

  let corpo: React.ReactNode;
  if (isLoading && !data) corpo = <Esqueleto />;
  else if (error) {
    corpo = (
      <div className="card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div className="flex items-start gap-3">
          <AlertCircle size={20} className="text-red-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-foreground">Não consegui carregar a divisão da renda.</p>
            <p className="text-xs text-muted-foreground mt-1">{(error as Error).message}</p>
          </div>
        </div>
        <button onClick={() => mutate()} className="btn-outline text-sm min-h-[44px]">
          <RefreshCw size={14} /> Tentar de novo
        </button>
      </div>
    );
  } else if (!plano) corpo = <ComecarPlano receitas={receitasDoMes} rotuloMes={rotuloMes} onModelo={abrirModelo} />;
  else corpo = <VisaoDoPlano plano={plano} rotuloMes={rotuloMes} onEditar={abrirPlano} />;

  return (
    <div className="animate-fade-in" style={{ animationDelay: '100ms' }}>
      {corpo}
      {editor && (
        <EditorDivisao
          inicial={editor}
          existe={!!plano}
          categorias={categorias}
          rendaAutomatica={rendaConhecida}
          rendaAproximada={!!plano?.renda.aproximado}
          onFechar={() => setEditor(null)}
          onSalvo={(novo) => { mutate({ plano: novo }, { revalidate: false }); setEditor(null); }}
          onApagado={() => { mutate({ plano: null }, { revalidate: false }); setEditor(null); }}
        />
      )}
    </div>
  );
}

// ── Régua ───────────────────────────────────────────────────────────────────

export function Regua({ fatias, altura = 14, rotulo }: {
  fatias: { id: string; cor: string; peso: number; uso?: number }[];
  altura?: number;
  rotulo: string;
}) {
  const total = fatias.reduce((s, f) => s + Math.max(0, f.peso), 0);
  return (
    <div role="img" aria-label={rotulo} className="flex w-full gap-[2px] rounded-full overflow-hidden bg-muted/60"
         style={{ height: altura }}>
      {total > 0 && fatias.filter((f) => f.peso > 0).map((f) => (
        <div key={f.id} className="relative h-full overflow-hidden first:rounded-l-full last:rounded-r-full"
             style={{ flex: `${f.peso} 1 0`, minWidth: 6, background: `color-mix(in srgb, ${f.cor} 26%, transparent)` }}>
          {f.uso !== undefined && (
            <div className="absolute inset-y-0 left-0 transition-[width] duration-700 ease-out"
                 style={{ width: `${Math.min(1, Math.max(0, f.uso)) * 100}%`, background: f.cor }} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── Sem plano: escolher um modelo ───────────────────────────────────────────

function ComecarPlano({ receitas, rotuloMes, onModelo }: { receitas: number; rotuloMes: string; onModelo: (id: IdModelo) => void }) {
  const fmt = useDinheiro();
  const { ocultos } = useValores();
  return (
    <div className="card rounded-3xl p-5 sm:p-8">
      <div className="max-w-2xl">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-primary/10 mb-4">
          <Layers size={22} className="text-primary" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">Divida sua renda em potes</h2>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          Decida antes para onde vai cada parte do que entra no mês. A Sora acompanha quanto você já usou de cada pote
          e avisa no WhatsApp quando um deles estiver acabando.
        </p>
        {receitas > 0 && (
          <p className="text-sm text-foreground mt-3">
            Receitas de {rotuloMes} até agora:{' '}
            <span className="font-semibold tabular">{ocultos ? OCULTO : fmt(receitas)}</span>
          </p>
        )}
      </div>

      <p className="text-xs font-semibold text-muted-foreground mt-7 mb-3">Comece por um modelo e ajuste do seu jeito</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {MODELOS.map((m) => (
          <button key={m.id} onClick={() => onModelo(m.id)}
                  className="group flex flex-col justify-start text-left rounded-2xl p-4 sm:p-5 bg-muted/30 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  style={{ border: '1px solid hsl(var(--border))' }}>
            <div className="w-full flex items-center justify-between gap-2">
              <p className="text-base font-bold text-foreground">{m.titulo}</p>
              <ArrowRight size={16} className="text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed min-h-[2.5rem]">{m.texto}</p>
            <div className="mt-4 w-full">
              <Regua altura={10} rotulo={m.fatias.map((f) => `${f.nome} ${f.pct}%`).join(', ')}
                     fatias={m.fatias.map((f, i) => ({ id: f.nome, cor: CORES_POTE[i], peso: f.pct, uso: 1 }))} />
              <ul className="mt-3 space-y-1">
                {m.fatias.map((f, i) => (
                  <li key={f.nome} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 min-w-0 text-muted-foreground">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: CORES_POTE[i] }} />
                      <span className="truncate">{f.nome}</span>
                    </span>
                    <span className="font-semibold text-foreground tabular">{f.pct}%</span>
                  </li>
                ))}
              </ul>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Com plano ───────────────────────────────────────────────────────────────

function VisaoDoPlano({ plano, rotuloMes, onEditar }: { plano: DivisaoDoMes; rotuloMes: string; onEditar: () => void }) {
  const fmt = useDinheiro();
  const { ocultos } = useValores();
  const v = (n: number) => (ocultos ? OCULTO : fmt(n));
  const { renda } = plano;
  const fatias = plano.potes.map((p, i) => ({
    id: p.id, cor: corDoPote(p, i), peso: p.planejado > 0 ? p.planejado : (plano.modo === 'pct' ? p.valor : 0),
    uso: p.planejado > 0 ? p.usado / p.planejado : 0,
  }));
  const rotuloRegua = plano.potes.map((p) => `${p.nome}: ${fmtPct(p.pct_renda)} da renda, ${Math.round(p.pct_usado)}% usado`).join('; ');

  const origem = plano.base === 'fixa'
    ? 'Valor fixo que você definiu'
    : renda.a_receber > 0
      ? <>{v(renda.receitas)} lançados + {v(renda.a_receber)} de receitas fixas que ainda vêm{renda.aproximado ? ' (estimativa)' : ''}</>
      : 'Receitas lançadas no mês';

  return (
    <div className="space-y-5">
      <section className="card rounded-3xl p-5 sm:p-7" aria-labelledby="renda-titulo">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <p id="renda-titulo" className="text-sm font-medium text-muted-foreground">Renda de {rotuloMes}</p>
            <p className="text-3xl sm:text-4xl font-bold text-foreground tabular tracking-tight mt-1">{v(renda.valor)}</p>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{origem}</p>
          </div>
          <button onClick={onEditar} className="btn-outline text-sm min-h-[44px] self-start shrink-0">
            <Pencil size={14} /> Editar divisão
          </button>
        </div>

        {renda.valor <= 0 && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-muted/50 p-3.5">
            <Info size={16} className="text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              Nenhuma receita em {rotuloMes} ainda, então os potes estão em zero. Lance o que entrou, cadastre seu salário
              como receita fixa em Previstos ou use um valor fixo em <button onClick={onEditar} className="underline font-medium text-foreground">Editar divisão</button>.
            </p>
          </div>
        )}

        <div className="mt-6">
          <Regua fatias={fatias} altura={18} rotulo={rotuloRegua} />
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            {plano.potes.map((p, i) => (
              <li key={p.id} className="flex items-center gap-2 text-xs">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: corDoPote(p, i) }} />
                <span className="text-foreground font-medium">{p.nome}</span>
                <span className="text-muted-foreground tabular">{fmtPct(p.pct_renda)}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-muted-foreground mt-3">A parte cheia de cada cor é o que já foi usado do pote.</p>
        </div>

        {plano.modo === 'valor' && Math.abs(plano.sem_pote) >= 0.01 && renda.valor > 0 && (
          <p className={`mt-4 text-xs font-medium ${plano.sem_pote < 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
            {plano.sem_pote > 0
              ? <>{v(plano.sem_pote)} da renda ainda não está em nenhum pote.</>
              : <span className="inline-flex items-center gap-1.5"><AlertCircle size={13} /> Os potes somam {v(-plano.sem_pote)} a mais do que a renda.</span>}
          </p>
        )}
      </section>

      {plano.fora.total > 0 && (
        <div className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/40"
             style={{ border: '1px solid hsl(var(--border))' }}>
          <div className="flex items-start gap-3 min-w-0">
            <AlertCircle size={18} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <p className="text-sm text-foreground leading-relaxed">
              <span className="font-semibold tabular">{v(plano.fora.total)}</span> em gastos que não estão em nenhum pote
              <span className="text-muted-foreground">: {plano.fora.categorias.slice(0, 4).map((c) => c.categoria).join(', ')}
                {plano.fora.categorias.length > 4 ? ` e mais ${plano.fora.categorias.length - 4}` : ''}.</span>
            </p>
          </div>
          <button onClick={onEditar} className="btn-outline text-sm min-h-[44px] shrink-0">Escolher o pote</button>
        </div>
      )}

      <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {plano.potes.map((p, i) => <CartaoPote key={p.id} pote={p} cor={corDoPote(p, i)} delay={i * 40} />)}
      </ul>
    </div>
  );
}

function CartaoPote({ pote, cor, delay }: { pote: PoteDoMes; cor: string; delay: number }) {
  const fmt = useDinheiro();
  const { ocultos } = useValores();
  const v = (n: number) => (ocultos ? OCULTO : fmt(n));
  const guardar = pote.tipo === 'guardar';
  const passou = !guardar && pote.restante < -0.004;
  const completo = guardar && pote.planejado > 0 && pote.restante <= 0.004;
  const pct = Math.max(0, pote.pct_usado);

  const { rotulo, valor, tom } = guardar
    ? completo
      ? { rotulo: 'Guardado', valor: v(pote.usado), tom: 'ok' as const }
      : { rotulo: 'Falta guardar', valor: v(Math.max(0, pote.restante)), tom: 'normal' as const }
    : passou
      ? { rotulo: 'Passou do pote', valor: v(-pote.restante), tom: 'alerta' as const }
      : { rotulo: 'Ainda cabe', valor: v(pote.restante), tom: 'normal' as const };

  const categoriasTexto = pote.detalhe.length
    ? null
    : pote.resto
      ? 'Recebe os gastos que não estão em outro pote'
      : pote.categorias.length
        ? pote.categorias.slice(0, 3).join(', ') + (pote.categorias.length > 3 ? ` e mais ${pote.categorias.length - 3}` : '')
        : 'Nenhuma categoria escolhida';

  return (
    <li className="card rounded-2xl p-5 flex flex-col animate-fade-in" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: `color-mix(in srgb, ${cor} 14%, transparent)` }}>
          <IconePote icone={pote.icone} size={20} style={{ color: cor }} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground truncate">{pote.nome}</p>
          <p className="text-xs text-muted-foreground tabular">
            {fmtPct(pote.pct_renda)} da renda · {guardar ? 'para guardar' : 'para gastar'}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <p className={`text-xs font-medium flex items-center gap-1.5 ${tom === 'alerta' ? 'text-red-600 dark:text-red-400' : tom === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>
          {tom === 'alerta' && <AlertCircle size={13} aria-hidden />}
          {tom === 'ok' && <CheckCircle2 size={13} aria-hidden />}
          {rotulo}
        </p>
        <p className={`text-2xl font-bold tabular tracking-tight mt-0.5 ${tom === 'alerta' ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`}>
          {valor}
        </p>
      </div>

      <div className="mt-4 h-2.5 rounded-full overflow-hidden" style={{ background: `color-mix(in srgb, ${cor} 16%, transparent)` }}
           role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(pct, 100))}
           aria-label={`${pote.nome}: ${Math.round(pct)}% ${guardar ? 'guardado' : 'usado'}`}>
        <div className="h-full rounded-full transition-[width] duration-700 ease-out"
             style={{ width: `${Math.min(pct, 100)}%`, background: passou ? '#ef4444' : cor }} />
      </div>
      <div className="flex items-center justify-between gap-2 mt-2 text-xs">
        <span className="text-muted-foreground tabular truncate">
          {v(pote.usado)} de {v(pote.planejado)}
        </span>
        <span className="font-semibold text-foreground tabular">{Math.round(pct)}%</span>
      </div>

      <div className="mt-4 pt-4 border-t border-border/60 flex-1">
        {categoriasTexto ? (
          <p className="text-xs text-muted-foreground leading-relaxed">{categoriasTexto}</p>
        ) : (
          <ul className="space-y-1.5">
            {pote.detalhe.slice(0, 3).map((d) => (
              <li key={d.categoria} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-muted-foreground truncate">{d.categoria}</span>
                <span className="text-foreground font-medium tabular shrink-0">{v(d.total)}</span>
              </li>
            ))}
            {pote.detalhe.length > 3 && (
              <li className="text-[11px] text-muted-foreground">e mais {pote.detalhe.length - 3} categoria{pote.detalhe.length - 3 > 1 ? 's' : ''}</li>
            )}
          </ul>
        )}
      </div>
    </li>
  );
}

function Esqueleto() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Carregando a divisão da renda">
      <div className="card rounded-3xl p-6 space-y-4">
        <div className="skeleton h-4 w-32 rounded" />
        <div className="skeleton h-9 w-48 rounded-lg" />
        <div className="skeleton h-4 w-full rounded-full" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => <div key={i} className="card rounded-2xl p-5 h-48 skeleton" />)}
      </div>
    </div>
  );
}
