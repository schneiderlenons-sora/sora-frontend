// =============================================================================
// ONDE FORAM PARAR AS LINHAS IMPORTADAS.
//
// Relato do Cleiton (dez/2026): importou a fatura, "não apareceram todas as
// despesas" e digitou tudo de novo. Elas tinham entrado, mas com a data da
// COMPRA (novembro), e a aba Transações mostra o mês aberto (dezembro). A
// fatura de dezembro acabou com as mesmas compras duas vezes. O aviso de
// importação agora diz onde cada parte ficou e leva até lá.
// Rodar: npm run eval:resumo-importacao
// =============================================================================
import { dataDaFatura } from './ciclo-fatura';
import { diaDe } from './data-br';
import { competenciaDaData } from './situacao-transacao';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "dezembro" no ano de `hoje`, "janeiro de 2027" fora dele. */
export function nomeDoMes(ym: string, hoje: string): string {
  const [Y, M] = ym.split('-').map(Number);
  return `${MESES[(M - 1) % 12] || ym}${String(Y) === hoje.slice(0, 4) ? '' : ` de ${Y}`}`;
}

export type DestinoImportacao = {
  /** 'fatura' = agrupado pela fatura do cartão; 'mes' = pelo mês da data. */
  por: 'fatura' | 'mes';
  partes: { ym: string; qtd: number }[];   // da mais cheia pra mais vazia
  texto: string;                           // "20 na fatura de dezembro e 7 na de novembro"
};

export function destinoDaImportacao(
  linhas: { data: string }[],
  carteira: { tipo?: string | null; dia_fechamento?: number | null; [k: string]: any } | null | undefined,
  hoje: string,
): DestinoImportacao | null {
  const por = carteira?.tipo === 'Crédito' && carteira?.dia_fechamento ? 'fatura' : 'mes';
  const conta = new Map<string, number>();
  for (const l of linhas || []) {
    const dia = diaDe(l.data);
    if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) continue;   // linha sem data legível
    const ym = por === 'fatura' ? competenciaDaData(carteira as any, dataDaFatura(l) || dia) : dia.slice(0, 7);
    conta.set(ym, (conta.get(ym) || 0) + 1);
  }
  if (!conta.size) return null;
  const partes = [...conta].map(([ym, qtd]) => ({ ym, qtd })).sort((a, b) => b.qtd - a.qtd || b.ym.localeCompare(a.ym));
  const itens = partes.slice(0, 3).map((p, i) => {
    const mes = nomeDoMes(p.ym, hoje);
    return por === 'fatura' ? `${p.qtd} na ${i === 0 ? 'fatura ' : ''}de ${mes}` : `${p.qtd} em ${mes}`;
  });
  const resto = partes.slice(3).reduce((s, p) => s + p.qtd, 0);
  if (resto) itens.push(`${resto} em ${por === 'fatura' ? 'outras faturas' : 'outros meses'}`);
  return { por, partes, texto: itens.length === 1 ? itens[0] : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}` };
}
