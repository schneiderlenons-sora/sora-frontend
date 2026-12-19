'use client';

import { createContext, useContext } from 'react';
import type { Conta } from '@/components/dashboard/stat-visuais';
import type { Reparticao } from '@/lib/gasto-por-carteira';
import type { IdCard } from '@/lib/painel-layout';

/** O que os cards do painel leem. Montado UMA vez no DashboardClient: dois cards
 *  com o mesmo número têm de ler a mesma conta, e nenhum card recalcula nada. */
export type DadosPainel = {
  phone: string;
  /** A chamada principal respondeu. Card que busca o próprio dado espera isto. */
  pronto: boolean;
  resumo: any;
  resumoAnt: any;
  /** null = o servidor não separou conta de cartão (a tela mostra só o total). */
  reparticao: Reparticao | null;
  reparticaoAnt: Reparticao | null;
  wallets: any[];
  contas: Conta[];
  saldoTotal: number;
  txsMes: any[];
  txsRecentes: any[];
  categorias: any[];
  mes: string;
  mesNome: string;
  mesAntNome: string;
  gastoPorDia: { dia: string; valor: number }[];
  categoriasDoMes: any[];
  fatiasDoMes: any[];
  graficosAquecidos: boolean;
  compartilhado: boolean;
  avatares: Map<string, any>;
  fmt: (v: number) => string;
  /** Card com o detalhe aberto logo abaixo da própria linha. */
  aberto: IdCard | null;
  alternar: (id: IdCard) => void;
};

export const PainelContexto = createContext<DadosPainel | null>(null);

export function usePainel(): DadosPainel {
  const d = useContext(PainelContexto);
  if (!d) throw new Error('card do painel fora do PainelContexto');
  return d;
}
