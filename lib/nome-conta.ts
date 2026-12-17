/**
 * Nome de conta ou cartão já em uso — porte de
 * `sora-backend/src/services/nomeConta.js` (`npm run eval:nome-conta` compara).
 * ⚠️ Criar com nome repetido ATUALIZA a carteira existente (upsert por nome).
 */
export function chaveDoNome(nome: unknown): string {
  return String(nome ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

/** A carteira que já usa esse nome, ou null. */
export function contaComEsseNome<T extends { nome?: string | null }>(nome: unknown, carteiras: T[] | null | undefined): T | null {
  const chave = chaveDoNome(nome);
  if (!chave) return null;
  return (carteiras || []).find((c) => c && chaveDoNome(c.nome) === chave) || null;
}

export function avisoNomeEmUso(carteira: { nome?: string | null; tipo?: string | null }): string {
  return carteira.tipo === 'Crédito'
    ? `Você já tem um cartão chamado "${carteira.nome}". Escolha outro nome.`
    : `Você já tem uma conta chamada "${carteira.nome}". Escolha outro nome, como "${carteira.nome} Crédito".`;
}

/**
 * Nome do cartão ao escolher (ou tirar) a conta: só troca o que a própria tela
 * sugeriu. O que a pessoa digitou fica.
 */
export function nomeSugerido(atual: string, contaAnterior: string | null, contaNova: string | null): string {
  const sugestao = (c: string | null) => (c ? `${c} Crédito` : '');
  if (atual.trim() && atual !== sugestao(contaAnterior)) return atual;
  return sugestao(contaNova);
}
