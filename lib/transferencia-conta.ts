// =============================================================================
// Transferência entre contas: a entrada na conta de DESTINO.
//
// A transferência é UMA linha (tipo 'Transferência') gravada na conta de origem,
// com a rota na descrição: "Nubank Empresa → C6". O extrato do C6 procurava só
// pelo nome da conta na linha e nunca mostrava a entrada (Tiago, 06/12/2026).
// Espelho de `sora-backend/src/services/transferenciaConta.js`.
// =============================================================================
const SETA = ' → ';
const NOTA = ' · ';
const chave = (s: unknown) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

type Linha = { tipo?: string | null; observacao?: string | null; carteira_nome?: string | null; wallet_nome?: string | null };
type Conta = { nome?: string | null; of_conta_id?: string | null };

/**
 * A transferência chegou NESTA conta? ⚠️ Conta do Open Finance responde não: a
 * entrada real já vem do banco, e mostrar esta junto repetiria o valor.
 */
export function chegouNaConta(t: Linha, conta: Conta | null | undefined): boolean {
  const nome = chave(conta?.nome);
  if (!nome || conta?.of_conta_id || t.tipo !== 'Transferência') return false;
  const obs = String(t.observacao || '');
  const i = obs.indexOf(SETA);
  if (i < 0 || chave(t.carteira_nome || t.wallet_nome) === nome) return false;
  const resto = chave(obs.slice(i + SETA.length));
  return resto === nome || resto.startsWith(nome + NOTA);
}

/**
 * As linhas do extrato de uma conta. A transferência entra como saída na origem
 * e entrada no destino, SÓ aqui (cópia): nos totais gerais ela segue neutra.
 */
export function extratoDaConta<T extends Linha>(txs: T[], conta: Conta): T[] {
  const nome = chave(conta.nome);
  return txs.flatMap((t) => {
    if (chave(t.carteira_nome || t.wallet_nome) === nome) {
      return [t.tipo === 'Transferência' && !conta.of_conta_id ? { ...t, tipo: 'Gasto' } : t];
    }
    return chegouNaConta(t, conta) ? [{ ...t, tipo: 'Recebimento' }] : [];
  });
}
