// Ordem das contas na aba Contas (pedido de cliente, dez/2026). Antes vinham
// sempre em ordem alfabética. Pura: travada em `npm run eval:ordem-contas`.
import { saldoNaBase } from './moeda';

export type OrdemContas = 'maior' | 'menor' | 'nome';
export const ORDENS_CONTAS: { v: OrdemContas; l: string }[] = [
  { v: 'maior', l: 'Maior saldo' }, { v: 'menor', l: 'Menor saldo' }, { v: 'nome', l: 'Nome (A a Z)' },
];
export const ehOrdemContas = (v: unknown): v is OrdemContas => ORDENS_CONTAS.some((o) => o.v === v);

type Conta = { nome: string; saldo: number; moeda?: string | null };
const porNome = (a: Conta, b: Conta) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base', numeric: true });

/**
 * Compara pelo saldo na moeda BASE: US$ 1.000 vale mais que R$ 2.000. Conta sem
 * câmbio no momento vai pro fim nas duas direções, porque não dá pra comparar.
 */
export function ordenarContas<T extends Conta>(contas: T[], ordem: OrdemContas, moedaBase?: string | null): T[] {
  if (ordem === 'nome') return [...contas].sort(porNome);
  const sinal = ordem === 'maior' ? -1 : 1;
  return contas
    .map((conta) => ({ conta, saldo: saldoNaBase(conta, moedaBase) }))
    .sort((a, b) => {
      if (a.saldo === null || b.saldo === null) return a.saldo === b.saldo ? porNome(a.conta, b.conta) : a.saldo === null ? 1 : -1;
      return sinal * (a.saldo - b.saldo) || porNome(a.conta, b.conta);
    })
    .map((x) => x.conta);
}
