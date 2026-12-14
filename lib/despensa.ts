// =============================================================================
// Despensa com quantidade — o que a TELA precisa saber antes de o servidor
// responder (o número muda no toque). Porte de sora-backend/src/services/
// despensa.js, que é quem decide de verdade; eval:despensa compara os dois.
// =============================================================================

export type StatusDespensa = 'tem' | 'acabando' | 'acabou';

export type ItemDespensa = {
  id: string;
  nome: string;
  categoria?: string | null;
  status: StatusDespensa;
  unidade?: string | null;
  /** null/ausente = item sem contagem (só Tem/Acabando/Acabou). */
  quantidade?: number | null;
  /** Com este tanto ou menos, entra na lista de compras. 0 = só quando acabar. */
  minimo?: number | null;
  ideal?: number | null;
};

export const UNIDADES: Record<string, { passo: number; rotulo: string; nome: string }> = {
  un:  { passo: 1,   rotulo: 'un',     nome: 'unidade' },
  pct: { passo: 1,   rotulo: 'pacote', nome: 'pacote' },
  cx:  { passo: 1,   rotulo: 'caixa',  nome: 'caixa' },
  kg:  { passo: 0.5, rotulo: 'kg',     nome: 'quilo (kg)' },
  g:   { passo: 100, rotulo: 'g',      nome: 'grama (g)' },
  L:   { passo: 0.5, rotulo: 'L',      nome: 'litro (L)' },
  ml:  { passo: 100, rotulo: 'ml',     nome: 'mililitro (ml)' },
};
export const MAXIMO = 99999;

export const arred = (v: number) => Math.round(v * 1000) / 1000;
export const unidadeDe = (u?: string | null) => (u && UNIDADES[u] ? u : 'un');
export const passoDe = (u?: string | null) => UNIDADES[unidadeDe(u)].passo;
export const contado = (i: Pick<ItemDespensa, 'quantidade'>) => i.quantidade !== null && i.quantidade !== undefined;

/** Número digitado → número; vazio → null; inválido → NaN. */
export function lerNumero(v: unknown): number | null {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const s = String(v).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  const n = arred(Number(s));
  return n <= MAXIMO ? n : NaN;
}

export function statusDe(quantidade: unknown, minimo: unknown): StatusDespensa {
  const q = Number(quantidade) || 0;
  if (q <= 0) return 'acabou';
  return q <= (Number(minimo) || 0) ? 'acabando' : 'tem';
}

export function minimoPadrao(quantidade: number, unidade?: string | null): number {
  const passo = passoDe(unidade);
  return quantidade > passo ? passo : 0;
}

export function quantoComprar(i: Pick<ItemDespensa, 'quantidade' | 'minimo' | 'ideal' | 'unidade'>): number {
  const q = Number(i.quantidade) || 0, min = Number(i.minimo) || 0;
  const ideal = Number(i.ideal) || 0, passo = passoDe(i.unidade);
  return arred(ideal > min && ideal > q ? ideal - q : Math.max(passo, min + passo - q));
}

export const fmtNumero = (n: number) => String(arred(Number(n))).replace('.', ',');
export function fmtUnidade(q: number, unidade?: string | null): string {
  const u = unidadeDe(unidade);
  return (u === 'pct' || u === 'cx') && q > 1 ? `${UNIDADES[u].rotulo}s` : UNIDADES[u].rotulo;
}
export const fmtQtd = (q: number, unidade?: string | null) => `${fmtNumero(Number(q) || 0)} ${fmtUnidade(Number(q) || 0, unidade)}`;

/** A quantidade ao lado do item na lista de compras ("3 un", "500g", ""). */
export function qtdDaLista(i: { quantidade?: string | null; unidade?: string | null }): string {
  const q = String(i.quantidade || '').trim();
  if (!q || (q === '1' && !i.unidade)) return '';
  const n = i.unidade && UNIDADES[i.unidade] ? lerNumero(q) : null;
  return n ? fmtQtd(n, i.unidade) : q;
}

/** O item como a tela mostra: com os toques ainda não confirmados pelo servidor. */
export function comAjuste<T extends ItemDespensa>(i: T, delta?: number): T {
  if (!delta || !contado(i)) return i;
  const quantidade = Math.min(MAXIMO, Math.max(0, arred(Number(i.quantidade) + delta)));
  return { ...i, quantidade, status: statusDe(quantidade, i.minimo) };
}

/** Nome sem acento, maiúscula nem espaço sobrando: "Cafe " = "café". */
export const chave = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
