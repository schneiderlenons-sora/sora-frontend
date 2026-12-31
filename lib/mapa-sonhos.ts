// =============================================================================
// Mapa dos sonhos (Grow → Metas de vida, migration 255). Tipos e a montagem do
// mosaico. eval: `npx tsx lib/mapa-sonhos.eval.mjs` (eval:mapa-sonhos).
//
// O mosaico é em LINHAS JUSTIFICADAS: cada linha ocupa a largura toda, as fotos
// de uma linha têm a mesma altura e a largura de cada uma segue o formato dela.
// Assim foto em pé, deitada e quadrada se encaixam sem recorte grande e todas
// as bordas ficam alinhadas.
// =============================================================================
import { Briefcase, GraduationCap, HeartPulse, Home, PiggyBank, Plane, Sparkles, Users, type LucideIcon } from 'lucide-react';

export type AreaMapa = 'carreira' | 'estudos' | 'saude' | 'viagens' | 'casa' | 'familia' | 'financas' | 'outros';

export const AREAS: Array<{ id: AreaMapa; nome: string; icone: LucideIcon }> = [
  { id: 'carreira', nome: 'Carreira', icone: Briefcase },
  { id: 'estudos', nome: 'Estudos', icone: GraduationCap },
  { id: 'saude', nome: 'Saúde', icone: HeartPulse },
  { id: 'viagens', nome: 'Viagens', icone: Plane },
  { id: 'casa', nome: 'Casa', icone: Home },
  { id: 'familia', nome: 'Família', icone: Users },
  { id: 'financas', nome: 'Finanças', icone: PiggyBank },
  { id: 'outros', nome: 'Outros', icone: Sparkles },
];
export const areaDe = (id: AreaMapa | null | undefined) => AREAS.find((a) => a.id === id) || null;

export interface MetaDaFoto { tipo: 'vida' | 'dinheiro'; id: string; titulo: string; icone: string | null; pct: number; concluida: boolean }

export interface FotoMapa {
  id: string;
  largura: number;
  altura: number;
  cor: string | null;
  frase: string | null;
  area: AreaMapa | null;
  created_at: string;
  url: string | null;
  url_mini: string | null;
  meta: MetaDaFoto | null;
}

export interface MapaSonhos { palavra: string | null; fotos: FotoMapa[] }

export interface OpcoesMapa {
  vida: Array<{ id: string; titulo: string; icone: string | null; concluida: boolean }>;
  dinheiro: Array<{ id: string; titulo: string; icone: string | null; concluida: boolean }>;
}

/** Em dezembro a palavra já é a do ano que vem. `hoje` = AAAA-MM-DD de São Paulo (useHoje). */
export const anoDaPalavra = (hoje: string) => Number(hoje.slice(0, 4)) + (hoje.slice(5, 7) === '12' ? 1 : 0);

export const MAX_FRASE = 90;
export const MAX_PALAVRA = 30;

/** Formato usado no mosaico: panorâmica e foto muito comprida são recortadas até este limite. */
export function proporcao(largura: number, altura: number) {
  const p = largura > 0 && altura > 0 ? largura / altura : 1;
  return Math.min(2.2, Math.max(0.6, p));
}

export interface LinhaMosaico { inicio: number; altura: number; larguras: number[] }

/**
 * Monta as linhas do mosaico. Pura.
 * @param props   proporção (largura/altura) de cada foto, na ordem
 * @param largura largura disponível, em px
 * @param alvo    altura que a linha "quer" ter
 * @param gap     espaço entre fotos
 *
 * PARTIÇÃO BALANCEADA: entre todas as formas de dividir as fotos (na ordem) em
 * linhas, fica a que deixa cada linha mais perto da altura alvo. TODA linha
 * fecha na largura exata, a última inclusive: o mosaico vira um bloco
 * retangular, sem vão no fim (no encaixe guloso a última linha sobrava curta).
 * Poucas fotos que não chegam a encher uma linha ficam na altura alvo, à esquerda.
 */
export function montarLinhas(props: number[], largura: number, alvo: number, gap: number): LinhaMosaico[] {
  const n = props.length;
  if (!n || !(largura > 0) || !(alvo > 0)) return [];
  const larguras = (ps: number[], h: number, fecha: boolean) => {
    const ws = ps.map((p) => Math.max(1, Math.round(p * h)));
    if (fecha && ws.length) ws[ws.length - 1] = Math.max(1, largura - gap * (ws.length - 1) - ws.slice(0, -1).reduce((a, b) => a + b, 0));
    return ws;
  };
  const soma = props.reduce((a, b) => a + b, 0);
  if (soma * alvo + gap * (n - 1) < largura * 0.75) return [{ inicio: 0, altura: alvo, larguras: larguras(props, alvo, false) }];

  const MAX_POR_LINHA = 12;
  const custo = new Array<number>(n + 1).fill(Infinity);
  const de = new Array<number>(n + 1).fill(0);
  custo[0] = 0;
  for (let j = 1; j <= n; j++) {
    let s = 0;
    for (let i = j - 1; i >= 0 && j - i <= MAX_POR_LINHA; i--) {
      s += props[i];
      const h = (largura - gap * (j - i - 1)) / s;
      if (h <= 0) break;
      // Erro relativo ao quadrado; linha alta demais pesa o dobro (uma foto enorme chama mais atenção).
      const d = (h - alvo) / alvo;
      const c = custo[i] + d * d * (d > 0 ? 2 : 1);
      if (c < custo[j]) { custo[j] = c; de[j] = i; }
    }
  }
  const cortes: number[] = [];
  for (let j = n; j > 0; j = de[j]) cortes.unshift(de[j]);
  return cortes.map((i, k) => {
    const j = k + 1 < cortes.length ? cortes[k + 1] : n;
    const ps = props.slice(i, j);
    const h = (largura - gap * (ps.length - 1)) / ps.reduce((a, b) => a + b, 0);
    return { inicio: i, altura: Math.round(h), larguras: larguras(ps, h, true) };
  });
}

/**
 * Mosaico do papel de parede: cobre a área INTEIRA sem esticar foto sozinha.
 * As fotos se repetem em sequência até sobrar linha; entram só linhas completas
 * até passar da altura, e todas encolhem por igual para fechar a altura exata
 * (a foto é recortada de leve, como no mosaico). Pura.
 * @returns as linhas (larguras e altura final de cada) e `indices`: qual foto ocupa cada posição
 */
export function linhasDoPapel(props: number[], largura: number, altura: number, gap: number, alvo: number) {
  if (!props.length || !(largura > 0) || !(altura > 0)) return { linhas: [] as LinhaMosaico[], indices: [] as number[] };
  const indices: number[] = [];
  while (indices.length < 60) indices.push(indices.length % props.length);
  const todas = montarLinhas(indices.map((i) => props[i]), largura, alvo, gap);
  const usadas: LinhaMosaico[] = [];
  let total = 0;
  for (const [n, l] of todas.entries()) {
    const fecha = l.larguras.reduce((a, b) => a + b, 0) + gap * (l.larguras.length - 1) === largura;
    if (n === todas.length - 1 && !fecha && usadas.length) break;
    usadas.push(l);
    total += l.altura + (usadas.length > 1 ? gap : 0);
    if (total >= altura) break;
  }
  const soma = usadas.reduce((a, l) => a + l.altura, 0);
  const k = (altura - gap * (usadas.length - 1)) / soma;
  let resta = altura - gap * (usadas.length - 1);
  const linhas = usadas.map((l, i) => {
    const h = i === usadas.length - 1 ? resta : Math.round(l.altura * k);
    resta -= h;
    return { ...l, altura: h };
  });
  return { linhas, indices };
}

/** Altura que a linha quer ter, pela largura da tela: 2 a 3 fotos no celular, 5 a 6 no computador. */
export const alvoPara = (largura: number) => Math.round(Math.max(120, Math.min(220, largura / 2.8)));

/** Canto arredondado proporcional ao tamanho da foto. */
export const raioPara = (w: number, h: number) => Math.round(Math.max(12, Math.min(22, Math.min(w, h) * 0.08)));
