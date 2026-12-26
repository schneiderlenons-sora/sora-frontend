// =============================================================================
// Como um papel de renda fixa rende — o que o cadastro e a edição perguntam
// (Cesar, dez/2026: "no CDI/Selic sempre pede também a taxa, como se fosse
// pré-fixado; coloco 100% e 0% de taxa e a plataforma calcula 0%").
//
//   CDI / Selic  → só o percentual ("100% do CDI"). Sem taxa. A Sora rende o
//                  valor todo dia pelo Banco Central (backend:
//                  services/rendaFixaPosFixada.js — espelhe a faixa 10–300).
//   IPCA         → a taxa ACIMA do IPCA ("IPCA + 6%").
//   Pré-fixado   → a taxa ao ano.
// =============================================================================

export const INDEXADORES = ['CDI', 'Selic', 'IPCA', 'Pré-fixado'] as const;
export type Indexador = typeof INDEXADORES[number] | '';

/** Tipos que são um papel com indexador (o Tesouro tem o próprio seletor). */
export const TIPOS_COM_INDEXADOR = ['CDB', 'RDB', 'LCI', 'LCA', 'LC', 'Debênture', 'CRI', 'CRA', 'Renda Fixa', 'Reserva'];

/** Tesouro: o tipo do título já diz como ele rende. */
export const INDEXADOR_DO_TESOURO: Record<string, Indexador> = {
  Selic: 'Selic', 'IPCA+': 'IPCA', 'IPCA+ com juros semestrais': 'IPCA', Prefixado: 'Pré-fixado',
};

export const ehPosFixado = (idx: string | null | undefined) => idx === 'CDI' || idx === 'Selic';

/** O indexador gravado, normalizado pra um dos quatro (ou '' se for outro texto). */
export function indexadorDe(v: string | null | undefined): Indexador {
  const t = String(v || '').trim().toLowerCase();
  if (t === 'cdi' || t === 'di') return 'CDI';
  if (t === 'selic') return 'Selic';
  if (t === 'ipca') return 'IPCA';
  if (t.startsWith('pr')) return 'Pré-fixado';
  return '';
}

/** O rótulo do campo de taxa, ou null quando o indexador não usa taxa. */
export function rotuloDaTaxa(idx: Indexador): string | null {
  if (idx === 'IPCA') return 'Taxa acima do IPCA (% a.a.)';
  if (idx === 'Pré-fixado') return 'Taxa anual (%)';
  return null;
}

/** O percentual vale pro automático? Mesma faixa do backend. */
export const percentualValido = (n: number) => Number.isFinite(n) && n >= 10 && n <= 300;

/**
 * Os três campos que vão pro servidor. `pct`/`taxa` são os números já lidos
 * (NaN = vazio). CDI/Selic sem percentual = 100%.
 */
export function camposDeRendimento(idx: Indexador, pct: number, taxa: number) {
  if (ehPosFixado(idx)) {
    return { indexador: idx, percentual_indexador: Number.isFinite(pct) ? pct : 100, taxa_anual: null };
  }
  return {
    indexador: idx || null,
    percentual_indexador: null,
    taxa_anual: rotuloDaTaxa(idx) && Number.isFinite(taxa) ? taxa : null,
  };
}

/** "do CDI" / "da Selic" — a Selic é feminina ("a taxa Selic"). */
export const doIndice = (idx: string) => (idx === 'Selic' ? 'da Selic' : 'do CDI');
