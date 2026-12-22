'use client';

import { useCallback, useMemo } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { competenciaAtual, cicloPorCompetencia, pertenceAFatura, criterioDaFatura } from '@/lib/ciclo-fatura';
import { somarFatura } from '@/lib/valor-fatura';
import { formatarDinheiro, normalizarMoeda, valorDoCartaoNaBase } from '@/lib/moeda';
import { useFmt } from '@/lib/valores-ocultos';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';

// =============================================================================
// A FATURA ATUAL DE CADA CARTÃO, pros cards do painel.
// Veio INTEIRA do antigo ResumoCards (dez/2026): os avisos abaixo são de lá.
// =============================================================================

// Casa uma transação a uma carteira (por id ou por nome) — mesma regra do CartaoClient.
const mesmaCarteira = (t: any, w: any) =>
  t.wallet_id === w.id ||
  (t.carteira_nome || '').trim().toLowerCase() === (w.nome || '').trim().toLowerCase();

export type FaturaDoCartao = {
  id: string; nome: string; moeda: string | null | undefined;
  fatura: number | null; limite: number; disponivel: number | null; faturaBase: number | null;
  /** Vencimento da fatura mostrada ('YYYY-MM-DD'), ou null. */
  venc: string | null;
};

export function useFaturas({ phone, wallets, txsMes }: { phone: string; wallets: any[]; txsMes: any[] }) {
  const fmtCru = useDinheiro({ entrada: 'ouZero' });
  const moedaBase = useMoedaBase();
  // Valor de UM cartão, na moeda DELE (migration 168) — é o que o app do banco
  // mostra. Cartão na moeda do grupo (todo cartão hoje) usa o `fmt` de sempre.
  const fmtCartaoCru = useCallback(
    (v: number, moeda?: string | null) => (moeda == null || normalizarMoeda(moeda) === moedaBase
      ? fmtCru(v)
      : formatarDinheiro(v || 0, normalizarMoeda(moeda))),
    [fmtCru, moedaBase],
  );
  const fmtCartao = useFmt(fmtCartaoCru);

  // Restante canônico por cartão (endpoint em lote — mesma fonte do painel de
  // cartões, do WhatsApp e dos crons). Busca DEPOIS de pintar: o card já
  // aparece com o valor local e é corrigido quando isto chega, então não
  // competimos com o LCP.
  //
  // ⚠️ NA CHAVE CANÔNICA DO CACHE (`chave.faturas(phone, 0)`), nov/2026. Antes
  // era um fetch avulso: a resposta era usada aqui e DESCARTADA, e Cartões e
  // Previstos pediam tudo de novo. Essa rota leva ~4 s, e era exatamente ela
  // que segurava a baleia na 1ª visita dessas duas abas. Agora o dashboard
  // busca uma vez e as duas abas abrem com o dado pronto.
  // `useSWR` direto (não `useApi`): este card nunca bloqueia a tela — mostra o
  // valor local e corrige quando a resposta chega, como sempre fez.
  const temCartao = wallets.some(w => w.tipo === 'Crédito');
  const { data: faturasResp } = useSWR(
    phone && temCartao ? chave.faturas(phone, 0) : null,
    // Só roda com chave não-nula, ou seja, com `phone`.
    () => api.wallets.faturas(phone as string, 0),
    { revalidateOnFocus: false, keepPreviousData: true, dedupingInterval: 4000 },
  );
  // Fatura do emissor por cartão (mesma resposta do restante — sem chamada nova).
  const { restanteApi, billApi, vencApi } = useMemo(() => {
    const acc: Record<string, number> = {};
    const bills: Record<string, string | null> = {};
    const vencs: Record<string, string | null> = {};
    const r = faturasResp as { faturas?: any[] } | undefined;
    if (r) {
      for (const f of r.faturas || []) {
        // ⚠️ FATURA FECHADA E QUITADA: o número vivo é o da SEGUINTE. Sem
        // isto o card mostrava R$ 0,00 num cartão com compras novas — e a
        // aba de cartões, que já pulava sozinha (CartaoClient `pulaUma`),
        // mostrava outro valor pro MESMO cartão no MESMO dia. Caso real:
        // EQI BLACK em 19/08, R$ 0,00 aqui e R$ 2.083,92 lá.
        // `proxima` vem pronta do endpoint em lote, então as duas telas
        // passam a ler o mesmo campo em vez de cada uma decidir a sua.
        const f2 = f as typeof f & { fechada?: boolean; quitada?: boolean; proxima?: { restante: number; venc?: string } | null };
        const pula = !!(f2.fechada && f2.quitada && f2.proxima);
        acc[f.cartao_id] = pula ? f2.proxima!.restante : f.restante;
        // O vencimento acompanha a fatura mostrada (a seguinte, quando pula).
        vencs[f.cartao_id] = (pula ? f2.proxima!.venc : f.venc) || null;
        bills[f.cartao_id] = f.of_bill_id || null;
      }
    }
    // Sem resposta (ou erro): mapas vazios → o card mantém o cálculo local.
    return { restanteApi: acc, billApi: bills, vencApi: vencs };
  }, [faturasResp]);

  // Fatura por cartão: OF → −saldo (o banco manda); manual → soma dos Gasto do
  // CICLO REAL de fechamento. O valor local é aproximado quando o ciclo começa
  // no mês anterior (`txsMes` só tem o mês corrente); o `restanteApi` corrige
  // pro número canônico assim que responde.
  const cartoes = useMemo(() => {
    return wallets
      .filter(w => w.tipo === 'Crédito')
      .map(w => {
        const ciclo = cicloPorCompetencia(w, competenciaAtual(w));
        // Saldo ZERO num cartão do OF não é "fatura zerada": é o banco não ter
        // publicado o total do ciclo em aberto — aí soma as transações, igual manual.
        const minhas = txsMes.filter(t => mesmaCarteira(t, w));
        // Critério UMA vez por fatura — decidir por transação somava a fatura
        // vinculada junto com o ciclo novo.
        const billId = billApi[w.id] || null;
        const criterio = criterioDaFatura(minhas, w, true, ciclo, billId);
        // ⚠️ Cartão em outra moeda que a do grupo (migration 168): a soma local
        //    só vale se as transações trouxerem `valor_moeda`. O SSR do dashboard
        //    lê colunas enxutas, SEM ela — somar ali daria o valor na moeda do
        //    grupo com o símbolo do cartão. Aí espera o servidor (`—`).
        const outraMoeda = w.moeda != null && normalizarMoeda(w.moeda) !== moedaBase;
        const somaLocalValida = !outraMoeda || minhas.every(t => t.valor_moeda !== undefined);
        // Soma ASSINADA (lib/valor-fatura.ts): estorno/crédito ABATE a fatura.
        const local = (w.of_conta_id && typeof w.saldo === 'number' && w.saldo < 0)
          ? -(w.saldo as number)
          : somaLocalValida
            ? somarFatura(minhas.filter(t => pertenceAFatura(t, w, ciclo, true, criterio, billId)))
            : null;
        const fatura: number | null = restanteApi[w.id] ?? local;
        const limite = w.limite || 0;
        return {
          id: w.id, nome: w.nome, moeda: w.moeda as string | null | undefined, fatura, limite,
          disponivel: fatura === null ? null : Math.max(limite - fatura, 0),
          // "Maior fatura" compara cartões: na moeda do grupo. Na base, é a própria.
          faturaBase: fatura === null ? null : valorDoCartaoNaBase(fatura, w, moedaBase),
          venc: vencApi[w.id] ?? (ciclo?.venc || null),
        };
      })
      .sort((a, b) => (b.faturaBase ?? 0) - (a.faturaBase ?? 0));
  }, [wallets, txsMes, restanteApi, billApi, vencApi, moedaBase]);

  return { cartoes: cartoes as FaturaDoCartao[], fmtCartao };
}
