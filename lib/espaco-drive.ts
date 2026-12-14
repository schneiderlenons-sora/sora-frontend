// =============================================================================
// Espaço extra do Drive (add-on pago): pacotes, preços e as regras puras.
//
// Todo mundo tem 500 MB. O pacote SOMA os GB dele. É uma assinatura SEPARADA da
// do plano, como a conexão extra do Open Finance; quem fala com o Stripe é
// lib/espaco-drive-stripe.ts e quem barra o upload é o backend
// (services/espacoDrive.js, lendo `users.drive_gb_extra`, migration 225).
//
// ⚠️ Acabou o pacote: nenhum arquivo é apagado. A pessoa só não envia arquivo
// novo enquanto estiver acima do limite.
// ⚠️ SÓ NO SITE: no app de iPhone nada se vende e no Android a venda é só pela Play.
//
// Eval: npm run eval:espaco-drive
// =============================================================================

export type IntervaloDrive = 'mensal' | 'anual';
export type PacoteDrive = { gb: number; mensal: number; anual: number; precos: Record<IntervaloDrive, string> };

/** Preços em real (a Sora cobra em real). IDs cravados, como os do Platinum. */
export const PACOTES_DRIVE: readonly PacoteDrive[] = [
  { gb: 5,  mensal: 5.90,  anual: 59,  precos: { mensal: 'price_1UmO2bQlbb8xkB6tjjfmSbBl', anual: 'price_1UmO2bQlbb8xkB6tQJYZTWUQ' } },
  { gb: 20, mensal: 9.90,  anual: 99,  precos: { mensal: 'price_1UmO2cQlbb8xkB6tmOedSUms', anual: 'price_1UmO2cQlbb8xkB6tFwx3I3et' } },
  { gb: 50, mensal: 19.90, anual: 199, precos: { mensal: 'price_1UmO2dQlbb8xkB6tKBVmC0It', anual: 'price_1UmO2dQlbb8xkB6teA7yHUDp' } },
];

/** O pacote pedido, só se existir na tabela (o preço nunca vem do navegador). */
export function precoDoPacote(gb: unknown, intervalo: unknown): { gb: number; intervalo: IntervaloDrive; priceId: string } | null {
  if (intervalo !== 'mensal' && intervalo !== 'anual') return null;
  const p = PACOTES_DRIVE.find((x) => x.gb === Number(gb));
  return p ? { gb: p.gb, intervalo, priceId: p.precos[intervalo] } : null;
}

/** Price do Stripe → pacote. `null` = não é do Drive. */
export function pacoteDoPrice(priceId?: string | null): { gb: number; intervalo: IntervaloDrive } | null {
  if (!priceId) return null;
  for (const p of PACOTES_DRIVE) {
    if (p.precos.mensal === priceId) return { gb: p.gb, intervalo: 'mensal' };
    if (p.precos.anual === priceId) return { gb: p.gb, intervalo: 'anual' };
  }
  return null;
}

type SubComItens = { metadata?: Record<string, string> | null; items: { data: { price?: { id?: string } | null }[] } };

/**
 * A assinatura é do espaço do Drive?
 *
 * ⚠️ PERGUNTAR ISTO ANTES DE QUALQUER REGRA DE PLANO. O price do Drive não mapeia
 * pra plano nenhum: sem esta pergunta, o webhook leria a assinatura de R$ 5,90 e
 * deixaria o cliente `inativo`.
 */
export function ehAssinaturaDoDrive(sub: SubComItens): boolean {
  return sub.metadata?.tipo === 'espaco_drive' || sub.items.data.some((i) => !!pacoteDoPrice(i.price?.id));
}

// ── O que a pessoa tem agora ────────────────────────────────────────────────

export type LinhaPaga = { valor: number; priceId?: string | null; fimMs: number };
export type SubDrive = {
  id: string;
  status: string;
  /** Unix em segundos. */
  criadaEm: number;
  gb: number;
  intervalo: IntervaloDrive;
  cancelaNoFim: boolean;
  fimMs: number | null;
  /** Faturas PAGAS, da mais nova pra mais antiga (só preciso quando não está em dia). */
  faturas?: LinhaPaga[][];
};
export type EstadoDrive = { gb: number; ate: string | null; assinaturaId: string | null; intervalo: IntervaloDrive | null };

const EM_DIA = new Set(['active', 'trialing']);
const ATRASADA = new Set(['past_due', 'unpaid']);

/** GB da última fatura paga cujo período ainda corre. Crédito (negativo) e cortesia (zero) não contam. */
export function gbPagoEmVigor(faturas: LinhaPaga[][] | undefined, agoraMs: number): { gb: number; ateMs: number | null } {
  for (const linhas of faturas || []) {
    let gb = 0, ate = 0;
    for (const l of linhas) {
      const p = pacoteDoPrice(l.priceId);
      if (!p || l.valor <= 0 || !(l.fimMs > agoraMs)) continue;
      if (p.gb > gb) { gb = p.gb; ate = l.fimMs; }
    }
    if (gb) return { gb, ateMs: ate };
  }
  return { gb: 0, ateMs: null };
}

/**
 * O que gravar na conta, olhando TODAS as assinaturas do Drive da pessoa. Não
 * depende da ordem em que os eventos do Stripe chegam: o aviso de que a antiga
 * acabou não pode zerar quem já contratou outra.
 *
 *  · em dia → os GB dela (marcada pra acabar: com a data do fim);
 *  · atrasada ou encerrada → o que JÁ FOI PAGO vale até o fim do período pago.
 */
export function estadoDoDrive(subs: SubDrive[], agoraMs: number): EstadoDrive {
  const novas = (subs || []).slice().sort((a, b) => b.criadaEm - a.criadaEm);
  const emDia = novas.filter((s) => EM_DIA.has(s.status) && s.gb > 0).sort((a, b) => b.gb - a.gb)[0];
  if (emDia) {
    return {
      gb: emDia.gb, assinaturaId: emDia.id, intervalo: emDia.intervalo,
      ate: emDia.cancelaNoFim && emDia.fimMs ? new Date(emDia.fimMs).toISOString() : null,
    };
  }
  const atrasada = novas.find((s) => ATRASADA.has(s.status));
  let melhor = { gb: 0, ateMs: null as number | null, intervalo: null as IntervaloDrive | null };
  for (const s of novas) {
    if (!ATRASADA.has(s.status) && s.status !== 'canceled') continue;
    const v = gbPagoEmVigor(s.faturas, agoraMs);
    if (v.gb > melhor.gb) melhor = { ...v, intervalo: s.intervalo };
  }
  return {
    gb: melhor.gb,
    ate: melhor.ateMs ? new Date(melhor.ateMs).toISOString() : null,
    assinaturaId: atrasada?.id ?? null,
    intervalo: atrasada?.intervalo ?? melhor.intervalo,
  };
}

// ── Tela ────────────────────────────────────────────────────────────────────

const MB = 1024 * 1024;
/** "1,8 MB" · "500 MB" · "5,5 GB". Espelho do `fmtMB` do backend. */
export function fmtEspaco(bytes: number): string {
  const n = Math.max(0, bytes) / MB;
  if (n === 0) return '0 MB';
  if (n >= 1024) return `${(n / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`;
  const v = n < 0.1 ? 0.1 : n;
  const casas = v >= 100 || Number.isInteger(v) ? 0 : 1;
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })} MB`;
}
