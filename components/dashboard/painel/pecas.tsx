'use client';

import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronRight, Minus } from 'lucide-react';
import ValorAuto from '@/components/ui/ValorAuto';
import { usePainel } from './contexto';
import type { IdCard } from '@/lib/painel-layout';

// =============================================================================
// PEÇAS DOS CARDS DO PAINEL: cabeçalho, número grande, variação, lista, vazio.
//
// ⚠️ O card se adapta à LARGURA DELE, não à da tela (`@container`). O mesmo card
//    pode ter 1/4 do painel ou a linha inteira (a pessoa escolhe), então `lg:`
//    não diz nada: `@lg:` (512px de card) diz.
// ⚠️ Os valores de uma linha ficam na mesma altura porque o miolo começa sempre
//    na mesma distância do topo. O que varia (barra, gráfico) vai no pé.
// =============================================================================

export const VERDE = 'hsl(var(--primary))';
export const VERMELHO = '#ef4444';
export const ROXO = 'var(--painel-roxo)';   // mais claro no escuro (globals.css)

export const pct = (atual: number, anterior: number) =>
  (anterior ? Math.round(((atual - anterior) / anterior) * 100) : 0);

/** A seta diz pra onde FOI; a cor diz se isso é bom. Antes a seta seguia a cor,
 *  e receita em queda aparecia com a seta pra cima. */
export function Variacao({ val, bomSeCair = false, texto }: { val: number; bomSeCair?: boolean; texto?: string }) {
  const Icone = val > 0 ? ArrowUpRight : val < 0 ? ArrowDownRight : Minus;
  const bom = bomSeCair ? val <= 0 : val >= 0;
  return (
    <span className="inline-flex items-center gap-1 min-w-0 text-xs">
      <span className={`inline-flex items-center gap-0.5 font-semibold tabular ${
        val === 0 ? 'text-muted-foreground' : bom ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'
      }`}>
        <Icone size={13} aria-hidden strokeWidth={2.4} />
        <span className="sr-only">{val > 0 ? 'subiu' : val < 0 ? 'caiu' : 'igual'}</span>
        {Math.abs(val)}%
      </span>
      {texto && <span className="text-muted-foreground truncate">{texto}</span>}
    </span>
  );
}

export function Chip({ icon: Icon, cor, size = 32 }: { icon: any; cor: string; size?: number }) {
  return (
    <span className="rounded-[10px] flex items-center justify-center flex-shrink-0"
          style={{ width: size, height: size, background: `color-mix(in srgb, ${cor} 12%, transparent)` }}>
      <Icon size={Math.round(size * 0.5)} style={{ color: cor }} aria-hidden />
    </span>
  );
}

/**
 * Card de um número. Vira botão quando há detalhe: abre logo abaixo da linha
 * dele (ou já aparece dentro, à direita, quando o card é largo).
 */
export function CardNumero({
  id, titulo, valor, corValor, icon, cor, linha, pe, detalhe, aoLado, compacto = false,
}: {
  id: IdCard; titulo: string; valor: string; corValor?: string;
  icon: any; cor: string;
  /** A linha logo abaixo do número. */
  linha?: React.ReactNode;
  /** Barra ou gráfico, no pé do card. */
  pe?: React.ReactNode;
  detalhe?: boolean;
  /** Conteúdo extra quando o card passa de 512px de largura. */
  aoLado?: React.ReactNode;
  compacto?: boolean;
}) {
  const { aberto, alternar } = usePainel();
  const on = aberto === id;
  const corpo = (
    <span className="flex h-full gap-6">
      <span className="flex flex-col flex-1 min-w-0">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-muted-foreground leading-tight line-clamp-2">{titulo}</span>
          {compacto
            ? detalhe && <ChevronDown size={14} aria-hidden className={`text-muted-foreground/60 transition-transform duration-200 ${on ? 'rotate-180' : ''}`} />
            : <Chip icon={icon} cor={cor} size={30} />}
        </span>
        <ValorAuto max={compacto ? '1.05rem' : '1.625rem'} min="0.8rem"
                   className={`font-bold tracking-tight leading-none ${compacto ? 'mt-1.5' : 'mt-3'}`}
                   style={{ color: corValor || 'hsl(var(--fg))' }}>
          {valor}
        </ValorAuto>
        {(linha || (detalhe && !compacto)) && (
          <span className={`flex items-center justify-between gap-2 min-h-[18px] ${compacto ? 'mt-1' : 'mt-2'}`}>
            <span className="min-w-0 text-xs text-muted-foreground truncate">{linha}</span>
            {detalhe && !compacto && (
              <ChevronDown size={15} aria-hidden
                           className={`flex-shrink-0 text-muted-foreground/60 transition-transform duration-200 ${aoLado ? '@lg:hidden' : ''} ${on ? 'rotate-180' : ''}`} />
            )}
          </span>
        )}
        {pe && <span className="block mt-auto pt-3">{pe}</span>}
      </span>
      {aoLado && (
        <span className="hidden @lg:block w-1/2 pl-6 border-l border-border/60 self-stretch">{aoLado}</span>
      )}
    </span>
  );
  const classe = `@container card rounded-2xl text-left w-full h-full ${compacto ? 'p-3.5' : 'p-4 sm:p-5'}`;
  if (!detalhe) return <div className={classe}>{corpo}</div>;
  return (
    <button type="button" onClick={() => alternar(id)} aria-expanded={on}
            aria-label={`${titulo}: ${valor}. ${on ? 'Recolher' : 'Ver detalhes'}`}
            className={`${classe} active:scale-[0.985] hover:border-primary/40 ${on ? 'ring-2 ring-primary/40' : ''}`}>
      {corpo}
    </button>
  );
}

/** Nome à esquerda, valor à direita. É `span` porque também entra em botão. */
export function Linhas({ itens, vazio, max }: {
  itens: { nome: string; valor: string; cor?: string; ponto?: string }[]; vazio: string; max?: number;
}) {
  if (!itens.length) return <span className="block text-sm text-muted-foreground">{vazio}</span>;
  const lista = max ? itens.slice(0, max) : itens;
  return (
    <span className="block divide-y divide-border/50">
      {lista.map((l, i) => (
        <span key={i} className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
          {l.ponto && <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: l.ponto }} />}
          <span className="text-sm text-foreground truncate flex-1">{l.nome}</span>
          <span className="text-sm font-semibold tabular whitespace-nowrap" style={l.cor ? { color: l.cor } : undefined}>{l.valor}</span>
        </span>
      ))}
    </span>
  );
}

/** Card de bloco (lista, gráfico): título, atalho e conteúdo. */
export function CardBloco({
  titulo, icon, cor = VERDE, href, acao = 'Ver tudo', extra, children, className = '', refEl,
}: {
  titulo: string; icon?: any; cor?: string; href?: string; acao?: string;
  extra?: React.ReactNode; children: React.ReactNode; className?: string; refEl?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div ref={refEl} className={`@container card rounded-3xl p-5 sm:p-6 h-full flex flex-col min-w-0 overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3 mb-4 min-h-[32px]">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <Chip icon={icon} cor={cor} />}
          <h2 className="text-[15px] font-semibold text-foreground tracking-tight truncate">{titulo}</h2>
        </div>
        {extra}
        {href && (
          <Link href={href} className="text-xs font-medium text-muted-foreground hover:text-primary flex items-center gap-0.5 flex-shrink-0 py-2 -my-2 transition-colors">
            {acao} <ChevronRight size={13} aria-hidden />
          </Link>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col">{children}</div>
    </div>
  );
}

export function Barra({ valor, cor, altura = 6 }: { valor: number; cor: string; altura?: number }) {
  return (
    <span className="block w-full rounded-full bg-muted overflow-hidden" style={{ height: altura }}>
      <span className="block h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(0, Math.min(100, valor))}%`, background: cor }} />
    </span>
  );
}

/** Esqueleto de lista. Enquanto não chega não se diz "nada aqui". */
export function Esqueleto({ linhas = 3 }: { linhas?: number }) {
  return (
    <div className="space-y-3.5 flex-1" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="h-4 rounded-md bg-muted motion-safe:animate-pulse" style={{ width: `${88 - i * 14}%` }} />
      ))}
    </div>
  );
}

export function Vazio({ texto, acao, href }: { texto: string; acao?: string; href?: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center py-5 gap-2">
      <p className="text-sm text-muted-foreground max-w-[26ch]">{texto}</p>
      {acao && href && (
        <Link href={href} className="text-xs font-semibold text-primary hover:underline py-1.5">{acao}</Link>
      )}
    </div>
  );
}
