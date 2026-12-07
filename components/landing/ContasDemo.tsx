'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';

// A aba "Contas" dos Previstos (components/previstos/ContasDoMes.tsx), de brincar:
// tocar em "Paguei" leva a conta pra "Pagas e recebidas" e os totais acompanham.

type Conta = { nome: string; quando: string; valor: number; tipo: 'pagar' | 'receber'; atrasada?: boolean; paga?: boolean };
type Aba = 'pagar' | 'receber' | 'pagas';

export default function ContasDemo() {
  const t = useTranslations('contasMes');
  const [contas, setContas] = useState(() => t.raw('contas') as Conta[]);
  const [aba, setAba] = useState<Aba>('pagar');
  const fmt = (v: number) => t('moeda', { v: v.toLocaleString(t('local'), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
  const abertas = contas.filter((c) => !c.paga);
  const soma = (l: Conta[]) => l.reduce((s, c) => s + c.valor, 0);
  const atrasadas = abertas.filter((c) => c.atrasada);
  // As 4 pagas mais recentes: a última marcada vai pro topo.
  const lista = aba === 'pagas' ? contas.filter((c) => c.paga).slice(0, 4) : abertas.filter((c) => c.tipo === aba);
  const VERMELHO = 'text-[#b42318] dark:text-[#ff9497]', VERDE = 'text-[#1f7a45] dark:text-[#7fe09a]';

  const pagar = (c: Conta) => setContas((l) => [
    { ...c, paga: true, atrasada: false, quando: t(c.tipo === 'receber' ? 'recebidoHoje' : 'pagoHoje') }, ...l.filter((x) => x.nome !== c.nome)]);

  return (
    <div className="w-full text-left rounded-[28px] border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#131415] p-4 sm:p-6 shadow-[0_40px_80px_-50px_rgba(12,81,57,0.55)]">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 px-1">
        {([
          [t('faltaPagar'), fmt(soma(abertas.filter((c) => c.tipo === 'pagar'))), VERMELHO, ''],
          [t('faltaReceber'), fmt(soma(abertas.filter((c) => c.tipo === 'receber'))), VERDE, ''],
          [t('atrasadas'), atrasadas.length ? fmt(soma(atrasadas)) : t('nenhuma'), atrasadas.length ? VERMELHO : 'text-zinc-500 dark:text-white/55', 'hidden sm:block'],
        ]).map(([rotulo, valor, cor, cls]) => (
          <p key={rotulo} className={cls}><span className="block text-[13px] text-zinc-600 dark:text-white/60">{rotulo}</span><span className={`block mt-0.5 text-[20px] font-bold tabular-nums tracking-[-0.02em] ${cor}`}>{valor}</span></p>
        ))}
      </div>

      <div role="group" aria-label={t('titulo')} className="mt-5 flex gap-1 p-1 rounded-[16px] bg-zinc-100 dark:bg-white/[0.06]">
        {(['pagar', 'receber', 'pagas'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={aba === k} onClick={() => setAba(k)}
            className={`flex-1 min-h-[44px] px-1 rounded-[12px] text-[14px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1f8560] ${aba === k
              ? 'bg-white text-zinc-900 shadow-sm dark:bg-white/[0.14] dark:text-white' : 'text-zinc-600 dark:text-white/60'}`}>{t(`aba_${k}`)}</button>
        ))}
      </div>

      {/* Altura reservada para 4 linhas: marcar como paga não mexe na página. */}
      <ul className="mt-2 min-h-[279px] divide-y divide-zinc-100 dark:divide-white/[0.07]">
        {lista.map((c) => (
          <li key={c.nome} className="h-[69px] flex items-center gap-2.5 sm:gap-3 px-1 motion-safe:animate-[fade-in_250ms_ease-out]">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-zinc-900 dark:text-white truncate">{c.nome}</span>
              <span className={`block text-[13px] truncate ${c.atrasada ? `font-semibold ${VERMELHO}` : c.paga ? VERDE : 'text-zinc-600 dark:text-white/60'}`}>{c.quando}</span>
            </span>
            <span className={`text-[15px] font-bold tabular-nums whitespace-nowrap ${c.tipo === 'receber' ? VERDE : 'text-zinc-900 dark:text-white'}`}>{fmt(c.valor)}</span>
            {!c.paga && (
              <button type="button" onClick={() => pagar(c)} aria-label={`${t(c.tipo === 'receber' ? 'recebi' : 'paguei')}: ${c.nome}`}
                className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-[12px] text-[13px] font-bold text-white bg-[#1f7a45] active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f8560]">
                <Check size={14} strokeWidth={3} aria-hidden className="hidden sm:block" />{t(c.tipo === 'receber' ? 'recebi' : 'paguei')}
              </button>
            )}
          </li>
        ))}
        {!lista.length && <li className="h-[240px] grid place-items-center text-center text-[15px] text-zinc-600 dark:text-white/60">{t(`vazio_${aba}`)}</li>}
      </ul>
    </div>
  );
}
