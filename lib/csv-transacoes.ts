// =============================================================================
// CSV das transações: o MESMO arquivo em Transações e em Configurações.
//
// ⚠️ ";" entre colunas e vírgula nos centavos, como o Excel brasileiro abre.
// Antes (Tiago, 06/12/2026) as colunas eram separadas por vírgula: em
// Configurações "0,00" virava duas colunas, e em Transações o valor saía "9.1",
// que o Excel lê como data. As células vêm de lib/receber.ts (texto entre aspas
// e sem virar fórmula).
// =============================================================================
import { celulaTexto, celulaValor } from './receber';
import { fmtDataBR } from './data-br';
import { nomeCategoria } from './categorias';

type Tx = {
  data: string; tipo?: string | null; categoria?: string | null; observacao?: string | null;
  valor?: number | null; carteira_nome?: string | null; wallet_nome?: string | null; pago?: boolean | null;
};

const CABECALHO = ['Data', 'Tipo', 'Categoria', 'Descrição', 'Valor', 'Conta', 'Status'];

export function csvTransacoes<T extends Tx>(txs: T[], status: (t: T) => string = (t) => (t.pago === false ? 'Pendente' : 'Pago')): string {
  const linhas = txs.map((t) => [
    fmtDataBR(t.data, { day: '2-digit', month: '2-digit', year: 'numeric' }),
    celulaTexto(t.tipo), celulaTexto(nomeCategoria(t.categoria || '')), celulaTexto(t.observacao),
    celulaValor((Number(t.valor) || 0) * 100), celulaTexto(t.carteira_nome || t.wallet_nome), celulaTexto(status(t)),
  ]);
  return '\uFEFF' + [CABECALHO.map(celulaTexto), ...linhas].map((l) => l.join(';')).join('\r\n');
}
