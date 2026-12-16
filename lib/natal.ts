// Promoção de Natal 2026: cupom NATALSORA (20% na 1ª cobrança) e a decoração da
// landing. Tudo acaba sozinho em 25/12/2026 às 23h59 (São Paulo), o mesmo
// instante em que o código expira no Stripe. Depois disso volta o SORA10.
export const CUPOM_NATAL = 'NATALSORA';
export const FIM_NATAL = Date.UTC(2026, 11, 26, 2, 59, 59);

export const ehNatal = (agora: number = Date.now()) => agora <= FIM_NATAL;
