'use client';
// =============================================================================
// A busca da aba Transações só enxerga o mês (ou a fatura) que está aberto.
//
// Relato do Cleiton (dez/2026): procurou uma a uma as compras que tinha
// importado, não achou nenhuma e digitou tudo de novo. Elas estavam no mês
// anterior, com a data da compra. Esta faixa diz em que OUTROS meses a descrição
// aparece e leva até lá.
// =============================================================================
import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { diaDe } from '@/lib/data-br';
import { nomeDoMes } from '@/lib/resumo-importacao';

const MINIMO = 3;

export function BuscaOutrosMeses({ phone, busca, mesAberto, conta, idsNaTela, hoje, onIr }: {
  phone: string; busca: string; mesAberto: string;
  /** Nome da conta filtrada, quando o filtro é UMA conta. */
  conta: string | null;
  /** O que a lista já mostra: não é "outro lugar". */
  idsNaTela: Set<string>;
  hoje: string; onIr: (ym: string) => void;
}) {
  const [termo, setTermo] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTermo(busca.trim()), 450);
    return () => clearTimeout(t);
  }, [busca]);
  const ativo = termo.length >= MINIMO && termo === busca.trim();
  const { data } = useSWR(ativo && phone ? ['tx-busca-meses', phone, termo.toLowerCase()] : null,
    () => api.transacoes.listar(phone, { busca: termo, limit: 100 }), { revalidateOnFocus: false });

  const meses = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of data?.transacoes ?? []) {
      if (idsNaTela.has(t.id) || (conta && (t.carteira_nome || t.wallet_nome) !== conta)) continue;
      const ym = diaDe(t.data)?.slice(0, 7);
      if (ym && ym !== mesAberto) m.set(ym, (m.get(ym) || 0) + 1);
    }
    return [...m].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 4);
  }, [data, idsNaTela, conta, mesAberto]);

  if (!ativo || meses.length === 0) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2 border-b border-border/60 bg-muted/30 text-xs text-muted-foreground">
      <span>“{termo}” também aparece em:</span>
      {meses.map(([ym, n]) => (
        <button key={ym} type="button" onClick={() => onIr(ym)}
          className="min-h-11 sm:min-h-8 font-semibold text-foreground underline underline-offset-2 hover:opacity-80">
          {nomeDoMes(ym, hoje)} ({n})
        </button>
      ))}
    </div>
  );
}
