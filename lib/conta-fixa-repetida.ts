// =============================================================================
// "Esta conta fixa já existe?" — o aviso antes de criar uma repetida.
//
// Chamado de 03/12/2026 (Tatiane): a mesma conta ("Boxe", R$ 104, dia 3) foi
// cadastrada duas vezes, com categorias diferentes. Cada conta fixa lança
// sozinha, então as duas lançaram no mesmo dia e o valor saiu em dobro. A trava
// do cron compara categoria + valor e não pegou, justamente pela categoria.
//
// ⚠️ SÓ AVISA, NÃO BLOQUEIA: duas contas iguais podem ser de propósito (duas
// mensalidades do mesmo valor). A régua é conservadora: mesmo tipo, mesmo
// valor e mesmo nome. Sem nome dos dois lados, compara a categoria.
// Eval: npm run eval:conta-fixa-repetida
// =============================================================================

export type ContaFixaComparavel = {
  id?: string | null;
  tipo?: string | null;
  valor?: number | string | null;
  descricao?: string | null;
  categoria?: string | null;
  dia_vencimento?: number | null;
  ativa?: boolean | null;
};

/** Nome pra comparar: sem acento, emoji, prefixo do cron e caixa. */
export function nomeComparavel(s: string | null | undefined): string {
  return String(s || '')
    .replace(/^\s*\[(?:recorrente|previsto)\]\s*/i, '')
    .replace(/[\p{Extended_Pictographic}️‍⃣]/gu, '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const tipoDe = (t: string | null | undefined) => (t === 'Recebimento' ? 'Recebimento' : 'Gasto');

/**
 * A primeira conta fixa ATIVA igual à `nova`, ou null. `nova.id` (edição) é
 * ignorado na busca: uma conta não é repetida de si mesma.
 */
export function contaFixaRepetida(
  existentes: ContaFixaComparavel[] | null | undefined,
  nova: ContaFixaComparavel,
): ContaFixaComparavel | null {
  const valor = Number(nova.valor);
  if (!(valor > 0)) return null;
  const nome = nomeComparavel(nova.descricao);
  const cat = nomeComparavel(nova.categoria);
  if (!nome && !cat) return null;

  for (const e of existentes || []) {
    if (!e || e.ativa === false) continue;
    if (nova.id && e.id && String(e.id) === String(nova.id)) continue;
    if (tipoDe(e.tipo) !== tipoDe(nova.tipo)) continue;
    if (Math.abs(Number(e.valor) - valor) >= 0.005) continue;
    const nomeE = nomeComparavel(e.descricao);
    if (nome && nomeE) { if (nome === nomeE) return e; continue; }
    // Sem nome dos dois lados: a categoria é o que identifica a conta.
    if (!nome && !nomeE && cat && cat === nomeComparavel(e.categoria)) return e;
  }
  return null;
}
