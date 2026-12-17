// =============================================================================
// O GRÁFICO "FATURAS" da aba Cartões — só organiza, NÃO calcula fatura.
//
// Relato (Breno, dez/2026): "o gráfico das faturas não corresponde ao valor". Ele
// somava as compras baixadas no navegador; o card mostra o valor do servidor.
// Agora cada barra é a soma dos MESMOS valores dos cards, e a barra da fatura
// exibida é o total do topo da tela.
// Rodar: npm run eval:grafico-faturas
// =============================================================================
import { competenciaAtual, competenciaVizinha } from './ciclo-fatura';
import { valorDoCartaoNaBase } from './moeda';

export const BARRAS = 6;
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export type ValorDaFatura = { fatura: number; restante: number | null; do_banco: boolean };
type Cartao = { id: string; nome: string; moeda?: string | null; [k: string]: any };

export type ItemDaBarra = {
  id: string; nome: string; competencia: string;
  /** Na moeda do grupo. `null` = cartão em outra moeda sem câmbio do dia. */
  valor: number | null;
  /** Fatura que o banco já fechou e publicou. */
  fechadaPeloBanco: boolean;
};
export type Barra = {
  /** Em faturas a partir da atual (0). */
  passo: number; rotulo: string; titulo: string; exibida: boolean;
  /** `null` enquanto falta o valor de algum cartão (nunca mostra soma parcial). */
  total: number | null;
  itens: ItemDaBarra[];
};

/** "Dez" · "Dez/Jan" quando os cartões vencem em meses diferentes. */
export function rotuloCurto(comps: string[]): string {
  const u = [...new Set(comps)].sort();
  const m = (c: string) => MES[Number(c.slice(5, 7)) - 1] || '';
  return u.length > 1 ? `${m(u[0])}/${m(u[u.length - 1])}` : u.length ? m(u[0]) : '';
}

/** "Dezembro de 2026" · "Dez de 2026 e Jan de 2027". */
export function rotuloLongo(comps: string[], longo: (c: string) => string): string {
  const u = [...new Set(comps)].sort();
  if (u.length <= 1) return u.length ? longo(u[0]) : '';
  const a = u[0], b = u[u.length - 1];
  const m = (c: string) => MES[Number(c.slice(5, 7)) - 1];
  return a.slice(0, 4) === b.slice(0, 4) ? `${m(a)} e ${m(b)} de ${b.slice(0, 4)}` : `${m(a)} de ${a.slice(0, 4)} e ${m(b)} de ${b.slice(0, 4)}`;
}

/** A competência de um cartão, `passo` faturas a partir da que a tela mostra. */
export function competenciaNoPasso(w: Cartao, passo: number, pula: boolean): string {
  const atual = competenciaAtual(w as any);
  const n = passo + (pula ? 1 : 0);
  return n === 0 ? atual : competenciaVizinha(w as any, atual, n);
}

/**
 * ⚠️ Fatura PASSADA entra pelo total; a em curso e as futuras, pelo que FALTA
 * pagar — o número do card e do topo. Senão a barra não bate com a tela assim
 * que a pessoa paga uma parte.
 */
export function valorNaTela(v: ValorDaFatura, passo: number): number {
  return passo < 0 ? v.fatura : (v.restante ?? v.fatura);
}

export function barrasDasFaturas(p: {
  cartoes: Cartao[]; mesIndex: number; moedaBase?: string | null;
  pula: Record<string, boolean>;
  valor: (cartaoId: string, competencia: string) => ValorDaFatura | undefined;
}): Barra[] {
  return Array.from({ length: BARRAS }, (_, i) => {
    const passo = p.mesIndex - (BARRAS - 1) + i;
    let total = 0, falta = false;
    const comps: string[] = [];
    const itens = p.cartoes.map((w): ItemDaBarra => {
      const competencia = competenciaNoPasso(w, passo, !!p.pula[w.id]);
      comps.push(competencia);
      const v = p.valor(w.id, competencia);
      if (!v) falta = true;
      const valor = v ? valorDoCartaoNaBase(valorNaTela(v, passo), w, p.moedaBase) : null;
      total += valor ?? 0;
      return { id: w.id, nome: w.nome, competencia, valor, fechadaPeloBanco: passo < 0 && !!v?.do_banco };
    });
    return {
      passo, rotulo: rotuloCurto(comps), titulo: rotuloLongo(comps, mesPorExtenso),
      exibida: passo === p.mesIndex, total: falta ? null : Math.round(total * 100) / 100, itens,
    };
  });
}

const LONGO = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const mesPorExtenso = (c: string) => `${LONGO[Number(c.slice(5, 7)) - 1]} de ${c.slice(0, 4)}`;
