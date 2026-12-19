'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { BarChart3, Clock, LineChart } from 'lucide-react';
import { useVisivel } from '@/lib/useVisivel';
import { getCategoriaTheme, nomeCategoria } from '@/lib/categorias';
import CategoriaDetalhe from '@/components/dashboard/CategoriaDetalhe';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import AvatarMembro from '@/components/ui/AvatarMembro';
import { fmtDataBR } from '@/lib/data-br';
import { situacaoDaTransacao, mapaDeCartoes, cartaoDaTransacao, rotuloNaFatura } from '@/lib/situacao-transacao';
import { hojeSP } from '@/lib/ciclo-fatura';
import { useTemMarca } from '@/contexts/MarcasCustomContext';
import { usePainel } from './contexto';
import { CardBloco, Vazio, VERDE, VERMELHO } from './pecas';

// ⚠️ recharts NUNCA entra estático aqui (~288 KB): só por `next/dynamic`, e
// atrás do `useVisivel` / `graficosAquecidos` (ver DashboardClient).
const GraficoGastos = dynamic(() => import('@/components/dashboard/GraficoGastos'), {
  ssr: false, loading: () => <EsperaGrafico />,
});
const DonutCategorias = dynamic(() => import('@/components/relatorios/CategoryDonut'), {
  ssr: false, loading: () => <EsperaDonut />,
});

function EsperaGrafico() {
  return (
    <div className="w-full rounded-xl bg-muted/40 motion-safe:animate-pulse" style={{ height: 220 }}
         role="status" aria-label="Carregando gráfico" />
  );
}
function EsperaDonut() {
  return (
    <div className="w-full h-full rounded-full bg-muted/40 motion-safe:animate-pulse"
         role="status" aria-label="Carregando gráfico de categorias" />
  );
}

function parseCategoria(cat: string) {
  const parts = (cat || '').split(' ');
  const hasEmoji = /\p{Emoji}/u.test(parts[0] || '');
  return { emoji: hasEmoji ? parts[0] : '📦', nome: hasEmoji ? parts.slice(1).join(' ') : cat };
}

/** Seletor de poucas opções, no canto do card. */
export function Segmento<T extends string>({ valor, opcoes, onMudar, rotulo }: {
  valor: T; opcoes: { v: T; l: string }[]; onMudar: (v: T) => void; rotulo: string;
}) {
  return (
    <div role="group" aria-label={rotulo} className="flex gap-0.5 bg-muted/70 rounded-[10px] p-0.5 flex-shrink-0">
      {opcoes.map((o) => (
        <button key={o.v} type="button" onClick={() => onMudar(o.v)} aria-pressed={valor === o.v}
          className={`px-3 h-8 rounded-lg text-xs font-medium transition-all ${
            valor === o.v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

// ── Gastos por dia ──────────────────────────────────────────────────────────
export function Fluxo() {
  const { categoriasDoMes, gastoPorDia, pronto, graficosAquecidos } = usePainel();
  const [modo, setModo] = useState<'area' | 'bar'>('area');
  const { ref, visivel } = useVisivel<HTMLDivElement>(pronto);
  return (
    <CardBloco
      titulo={modo === 'area' ? 'Gastos por dia' : 'Gastos por categoria'}
      icon={LineChart}
      extra={(
        <Segmento rotulo="Ver o gráfico por" valor={modo} onMudar={setModo}
          opcoes={[{ v: 'area', l: 'Dia' }, { v: 'bar', l: 'Categoria' }]} />
      )}
    >
      <div ref={ref} className="flex-1 flex items-center" style={{ minHeight: 220 }}>
        {(visivel || graficosAquecidos) ? (
          <GraficoGastos
            modo={modo}
            area={gastoPorDia}
            barras={categoriasDoMes.map((c: any) => ({
              name: parseCategoria(c.categoria).nome.slice(0, 10), gastos: c.total, color: c.color,
            }))}
          />
        ) : <EsperaGrafico />}
      </div>
    </CardBloco>
  );
}

// ── Principais gastos ───────────────────────────────────────────────────────
export function Categorias() {
  const { phone, mes, categoriasDoMes, fatiasDoMes, pronto, graficosAquecidos, fmt } = usePainel();
  const [aberta, setAberta] = useState<string | null>(null);
  const { ref, visivel } = useVisivel<HTMLDivElement>(pronto);

  if (!categoriasDoMes.length) {
    return (
      <CardBloco titulo="Principais gastos" icon={BarChart3}>
        <Vazio texto="Registre um gasto pelo WhatsApp ou pelo painel para ver suas categorias aqui." />
      </CardBloco>
    );
  }
  return (
    <CardBloco titulo="Principais gastos" icon={BarChart3} href="/relatorios">
      {/* Card largo: rosca à esquerda e lista à direita. Estreito: empilhado. */}
      <div className="flex flex-col @3xl:flex-row @3xl:items-center gap-6 @3xl:gap-12">
        <div ref={ref} className="w-full max-w-[300px] mx-auto @3xl:mx-0 @3xl:w-[260px] flex-shrink-0 aspect-square">
          {(visivel || graficosAquecidos) ? (
            <DonutCategorias
              data={fatiasDoMes} showList={false} espacado valorGrande
              legendaCentro="gastos esse mês" height="100%" innerRadius="74%" outerRadius="96%"
            />
          ) : <EsperaDonut />}
        </div>
        <div className="space-y-4 flex-1 min-w-0">
          {categoriasDoMes.map((c: any) => {
            const nome = nomeCategoria(c.categoria);
            return (
              // Passar o mouse (desktop) ou tocar (qualquer aparelho) mostra
              // QUAIS lançamentos formam o valor.
              <CategoriaDetalhe
                key={c.categoria} phone={phone} mes={mes} categoria={c.categoria} nome={nome}
                total={c.total} fmt={fmt} aberta={aberta === c.categoria}
                onToggle={() => setAberta((a) => (a === c.categoria ? null : c.categoria))}
              >
                <div className="flex items-center gap-3">
                  <CategoriaIcon nome={nome} icone={c.emoji} color={c.color} size={32} rounded="rounded-[10px]"
                    bg={`color-mix(in srgb, ${c.color} 13%, transparent)`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-3 mb-1.5">
                      <span className="text-sm font-medium text-foreground truncate">{nome}</span>
                      <span className="flex items-baseline gap-2 flex-shrink-0">
                        <span className="text-xs text-muted-foreground tabular">{c.pct}%</span>
                        <span className="text-sm font-semibold text-foreground tabular">{fmt(c.total)}</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full transition-[width] duration-500"
                           style={{ width: `${c.pct}%`, background: c.color }} />
                    </div>
                  </div>
                </div>
              </CategoriaDetalhe>
            );
          })}
        </div>
      </div>
    </CardBloco>
  );
}

// ── Transações recentes ─────────────────────────────────────────────────────
export function Recentes() {
  const { txsRecentes, wallets, categorias, compartilhado, avatares, fmt } = usePainel();
  const temMarca = useTemMarca();
  const cartoes = useMemo(() => mapaDeCartoes(wallets), [wallets]);
  const hoje = hojeSP();

  if (!txsRecentes.length) {
    return (
      <CardBloco titulo="Transações recentes" icon={Clock}>
        <Vazio texto="Envie um gasto pelo WhatsApp e ele aparece aqui na hora." />
      </CardBloco>
    );
  }
  return (
    <CardBloco titulo="Transações recentes" icon={Clock} href="/transacoes">
      {/* Antes a lista tinha largura mínima e rolava de lado no celular. Agora o
          nome da conta é que encolhe: nada sai da tela. */}
      <div className="-mx-2">
        {txsRecentes.map((tx) => {
          const isGasto = tx.tipo === 'Gasto';
          const { emoji: emojiProprio, nome } = parseCategoria(tx.categoria || '');
          // Emoji da categoria: se o nome já traz um emoji próprio ("🎸 Música"),
          // usa ele; senão resolve pelo catálogo (manuais, WhatsApp, OFX e Open
          // Finance vêm sem emoji e caíam no 📦).
          const temEmojiProprio = /\p{Emoji}/u.test((tx.categoria || '').trim().split(' ')[0] || '');
          const emoji = temEmojiProprio ? emojiProprio : getCategoriaTheme(tx.categoria || '', categorias).emoji;
          // Ícone: prioriza a marca da descrição (ex.: "Shopee", "Spotify").
          const iconeNome = tx.observacao && temMarca(tx.observacao) ? tx.observacao : nome;
          // Mesma regra da aba Transações (lib/situacao-transacao): compra no
          // cartão não é paga nem pendente, vai na fatura.
          const s = situacaoDaTransacao(tx, (cartaoDaTransacao(cartoes, tx) || false) as any, hoje);
          const [cor, texto] = s.tipo === 'pago' ? ['text-green-700 dark:text-green-400', 'Pago']
            : s.tipo === 'na_fatura' ? ['text-sky-700 dark:text-sky-400', rotuloNaFatura(s.competencia, hoje)]
            : ['text-amber-700 dark:text-amber-400', 'Pendente'];
          return (
            <div key={tx.id} className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-muted/50 transition-colors">
              <CategoriaIcon nome={iconeNome} icone={emoji} size={38} color={isGasto ? VERMELHO : VERDE}
                bg={isGasto ? '#ef444418' : `color-mix(in srgb, ${VERDE} 9%, transparent)`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{tx.observacao || nome}</p>
                <p className="text-xs text-muted-foreground truncate mt-0.5">
                  {fmtDataBR(tx.data, { day: '2-digit', month: 'short' })}
                  {tx.wallet_nome && `, ${tx.wallet_nome}`}
                </p>
              </div>
              {compartilhado && tx.criador?.name && (
                <AvatarMembro
                  name={tx.criador.name}
                  src={avatares.get(String(tx.criado_por || tx.criador?.id || ''))?.url || undefined}
                  preset={tx.criador.avatar_preset} cor={tx.criador.avatar_cor} size="sm"
                />
              )}
              <div className="text-right flex-shrink-0">
                <p className={`text-sm font-semibold tabular ${isGasto ? 'text-foreground' : 'text-green-700 dark:text-green-400'}`}>
                  {isGasto ? '-' : '+'}{fmt(tx.valor)}
                </p>
                <span className={`text-[11px] font-medium whitespace-nowrap ${cor}`}>{texto}</span>
              </div>
            </div>
          );
        })}
      </div>
    </CardBloco>
  );
}
