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
  /** Quadro livre (migration 256): lugar em cada formato, moldura e zoom. */
  quadro?: Partial<Record<FormatoQuadro, PosicaoQuadro>> | null;
  moldura?: Moldura | null;
  recorte?: Recorte | null;
}

export type ModoMapa = 'quadro' | 'mosaico';
export interface MapaSonhos { palavra: string | null; modo?: ModoMapa | null; formato?: FormatoQuadro | null; fotos: FotoMapa[] }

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
      // Erro em escala logarítmica: o dobro da altura e a metade pesam igual.
      const d = Math.log(h / alvo);
      const c = custo[i] + d * d;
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

// =============================================================================
// QUADRO LIVRE (migration 256, pedido do dono em 31/12/2026). Fotos soltas,
// sobrepostas, cada uma no lugar, no tamanho e no ângulo que a pessoa quiser.
//
// Tudo em PROPORÇÃO DO QUADRO (que tem formato fixo): o mesmo arranjo aparece
// igual no celular e no computador. x, y = centro (0 a 1); l = largura da foto
// sobre a largura do quadro; r = graus; z = camada (maior por cima).
// O quadro deitado e o em pé são arranjos separados (cada foto guarda os dois).
// ⚠️ Foto sem lugar salvo é arrumada AQUI, de forma determinística (semente =
//    id da foto), para não pular de lugar a cada visita. No primeiro mexer, o
//    painel salva o lugar de todas as que ainda não tinham (`pendentes`).
// =============================================================================
export type FormatoQuadro = 'deitado' | 'em_pe';
export type Moldura = 'simples' | 'polaroid' | 'fita';
export interface PosicaoQuadro { x: number; y: number; l: number; r: number; z: number }
export interface Recorte { z: number; x: number; y: number }

/** Largura sobre altura do quadro. */
export const ASPECTO: Record<FormatoQuadro, number> = { deitado: 4 / 3, em_pe: 9 / 16 };

/** Polaroid: borda em fração da LARGURA da foto (lados e topo, e a base mais larga). */
export const POLAROID = { lado: 0.05, base: 0.2 };

/** Altura sobre largura da peça (a foto com a moldura). Pura. */
export function razaoDaPeca(largura: number, altura: number, moldura?: Moldura | null) {
  const p = proporcao(largura, altura);
  return moldura === 'polaroid' ? POLAROID.lado + (1 - 2 * POLAROID.lado) / p + POLAROID.base : 1 / p;
}

const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const arred = (v: number, c: number) => Math.round(v * 10 ** c) / 10 ** c;

/** Mesmos limites do backend (limparPosicao). Pura. */
export function limitarPosicao(p: PosicaoQuadro): PosicaoQuadro {
  const ang = ((((p.r + 180) % 360) + 360) % 360) - 180;
  return { x: arred(entre(p.x, 0, 1), 4), y: arred(entre(p.y, 0, 1), 4), l: arred(entre(p.l, 0.05, 1), 4), r: arred(ang, 1), z: Math.round(entre(p.z, -1e6, 1e6)) };
}

/** Zoom dentro da moldura: 1× a 4×, foco de 0 a 1. Pura. */
export function limitarRecorte(c: Recorte): Recorte {
  return { z: arred(entre(c.z, 1, 4), 3), x: arred(entre(c.x, 0, 1), 4), y: arred(entre(c.y, 0, 1), 4) };
}

/** Sorteio repetível (mulberry32) a partir de um texto. */
export function sorteio(chave: string) {
  let h = 1779033703 ^ chave.length;
  for (let i = 0; i < chave.length; i++) { h = Math.imul(h ^ chave.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PecaQuadro { id: string; razao: number }

const mediana = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 1; };

/** Centro que deixa a maior parte da peça dentro do quadro. */
function dentro(c: number, meio: number) {
  const lo = meio * 0.6, hi = 1 - meio * 0.6;
  return lo > hi ? 0.5 : entre(c, lo, hi);
}

/**
 * Arruma TODAS as fotos como um quadro de verdade: uma grade frouxa (cada
 * foto um pouco maior que a célula, então se sobrepõem), com deslocamento,
 * tamanho e ângulo variando um pouco. A última linha incompleta fica centrada.
 * `semente` 0 = arranjo padrão; outra = "Rearrumar". Pura.
 */
export function espalhar(pecas: PecaQuadro[], formato: FormatoQuadro, semente = 0): Map<string, PosicaoQuadro> {
  const out = new Map<string, PosicaoQuadro>();
  const n = pecas.length;
  if (!n) return out;
  const A = ASPECTO[formato];
  const rmed = mediana(pecas.map((p) => p.razao));
  const cols = Math.round(entre(Math.sqrt(n * A * rmed), 1, n));
  const lins = Math.ceil(n / cols);
  const rnd = sorteio(`${formato}:${semente}:${n}`);
  // Com semente, a ordem das células também muda (o quadro fica com outra cara).
  const ordem = pecas.map((_, i) => i);
  if (semente) for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
  ordem.forEach((k, celula) => {
    const p = pecas[k];
    const lin = Math.floor(celula / cols), col = celula % cols;
    const naLinha = lin === lins - 1 ? n - lin * cols : cols;
    const sobra = (cols - naLinha) / 2;
    const r1 = sorteio(`${p.id}:${semente}`);
    const sobrepoe = 1.18 + r1() * 0.22;
    let l = Math.min(sobrepoe / cols, sobrepoe / lins / (p.razao * A));
    l = entre(l * (0.88 + r1() * 0.24), 0.06, 0.62);
    const h = l * p.razao * A;
    const x = dentro((col + sobra + 0.5 + (r1() - 0.5) * 0.36) / cols, l / 2);
    const y = dentro((lin + 0.5 + (r1() - 0.5) * 0.36) / lins, h / 2);
    // Um terço quase reto; o resto inclinado de leve, para os dois lados.
    const r = r1() < 0.33 ? (r1() - 0.5) * 4 : (r1() < 0.5 ? -1 : 1) * (3 + r1() * 6);
    out.set(p.id, limitarPosicao({ x, y, l, r, z: n - k }));
  });
  return out;
}

/** Área (aproximada, sem girar) em que duas peças se cobrem, em fração do quadro. */
function cobre(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
  const dx = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const dy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return dx > 0 && dy > 0 ? dx * dy : 0;
}

/**
 * Lugar para uma foto nova num quadro já montado: entre vários lugares
 * sorteados, o que menos cobre as outras. Vai por cima de todas. Pura.
 */
export function lugarLivre(ocupadas: Array<{ pos: PosicaoQuadro; razao: number }>, peca: PecaQuadro, formato: FormatoQuadro): PosicaoQuadro {
  const A = ASPECTO[formato];
  const rnd = sorteio(`livre:${peca.id}:${formato}`);
  const l = ocupadas.length ? entre(mediana(ocupadas.map((o) => o.pos.l)), 0.12, 0.5) : formato === 'deitado' ? 0.3 : 0.5;
  const h = l * peca.razao * A;
  const caixas = ocupadas.map((o) => ({ x: o.pos.x, y: o.pos.y, w: o.pos.l, h: o.pos.l * o.razao * A }));
  let melhor = { x: 0.5, y: 0.5 }, nota = Infinity;
  for (let i = 0; i < 48; i++) {
    const c = { x: dentro(rnd(), l / 2), y: dentro(rnd(), h / 2), w: l, h };
    const v = caixas.reduce((s, b) => s + cobre(c, b), 0) + Math.hypot(c.x - 0.5, c.y - 0.5) * 0.002;
    if (v < nota) { nota = v; melhor = c; }
  }
  const z = ocupadas.reduce((m, o) => Math.max(m, o.pos.z), 0) + 1;
  return limitarPosicao({ x: melhor.x, y: melhor.y, l, r: (rnd() - 0.5) * 12, z });
}

/**
 * Onde cada foto fica no quadro. Pura.
 * Nenhuma com lugar salvo: arruma todas (espalhar). Senão, as salvas ficam e as
 * novas entram nos lugares mais livres. `pendentes` = as que não tinham lugar.
 */
export function posicoesDoQuadro(fotos: Array<PecaQuadro & { pos?: PosicaoQuadro | null }>, formato: FormatoQuadro) {
  const salvas = fotos.filter((f) => f.pos);
  if (!salvas.length) return { pos: espalhar(fotos, formato), pendentes: fotos.map((f) => f.id) };
  const pos = new Map<string, PosicaoQuadro>();
  const ocupadas: Array<{ pos: PosicaoQuadro; razao: number }> = [];
  for (const f of salvas) { const p = limitarPosicao(f.pos!); pos.set(f.id, p); ocupadas.push({ pos: p, razao: f.razao }); }
  const pendentes: string[] = [];
  for (const f of fotos) {
    if (f.pos) continue;
    const p = lugarLivre(ocupadas, f, formato);
    pos.set(f.id, p); ocupadas.push({ pos: p, razao: f.razao }); pendentes.push(f.id);
  }
  return { pos, pendentes };
}
