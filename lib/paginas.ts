// =============================================================================
// Páginas do Drive: regras PURAS da tela (eval:paginas). Uma página é uma lista
// de blocos, um por linha. O servidor (services/paginasDrive.js) confere limites,
// versão e a árvore; aqui fica o que acontece quando a pessoa digita.
// =============================================================================
import { chave } from './notas';

export type TipoBloco = 'p' | 'h1' | 'h2' | 'todo' | 'li' | 'ol' | 'quote' | 'hr';
export type Bloco = { id: string; t: TipoBloco; x: string; f?: boolean };
export type PaginaItem = {
  id: string; pai_id: string | null; titulo: string; icone: string | null; resumo: string;
  itens: number; feitos: number; fixada: boolean; created_at: string; updated_at: string;
};
export type Pagina = {
  id: string; pai_id: string | null; titulo: string; icone: string | null; blocos: Bloco[];
  fixada: boolean; versao: number; created_at: string; updated_at: string;
};
export type Foco = { id: string; pos: number };
export type Resultado = { blocos: Bloco[]; foco?: Foco };

let seq = 0;
/** Id curto, único dentro da página. */
export const novoId = () => `${Date.now().toString(36).slice(-5)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const bloco = (t: TipoBloco = 'p', x = '', f = false): Bloco => (t === 'todo' ? { id: novoId(), t, x, f } : { id: novoId(), t, x });

/** Muda o tipo mantendo id e texto (só a checklist tem "feito"). */
const comTipo = (b: Bloco, t: TipoBloco, x = b.x): Bloco => (t === 'todo' ? { id: b.id, t, x, f: !!b.f } : { id: b.id, t, x });
const LISTAS: TipoBloco[] = ['todo', 'li', 'ol'];
const indice = (l: Bloco[], id: string) => l.findIndex((b) => b.id === id);
const troca = (l: Bloco[], i: number, ...novos: Bloco[]) => [...l.slice(0, i), ...novos, ...l.slice(i + 1)];

/** Uma linha de texto colada ("- [x] pão", "# Título") vira o bloco certo. */
export function daLinha(linha: string): Bloco {
  const l = linha.replace(/\t/g, '  ').trimEnd();
  const s = l.trimStart();
  let m: RegExpMatchArray | null;
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(s)) return bloco('hr');
  if ((m = s.match(/^(?:[-*•]\s*)?\[( |x|X)?\](?:\s+(.*))?$/))) return bloco('todo', m[2] || '', /x/i.test(m[1] || ''));
  if ((m = s.match(/^(☐|☑|✅)\s*(.*)$/))) return bloco('todo', m[2], m[1] !== '☐');
  if ((m = s.match(/^#\s+(.*)$/))) return bloco('h1', m[1]);
  if ((m = s.match(/^#{2,6}\s+(.*)$/))) return bloco('h2', m[1]);
  if ((m = s.match(/^[-*•](?:\s+(.*))?$/))) return bloco('li', m[1] || '');
  if ((m = s.match(/^\d{1,3}[.)]\s+(.*)$/))) return bloco('ol', m[1]);
  if ((m = s.match(/^>\s+(.*)$/))) return bloco('quote', m[1]);
  return bloco('p', l);
}

const ATALHOS: [string, TipoBloco][] = [['# ', 'h1'], ['## ', 'h2'], ['- ', 'li'], ['* ', 'li'], ['[] ', 'todo'], ['[ ] ', 'todo'], ['1. ', 'ol'], ['> ', 'quote']];

/**
 * A pessoa digitou: `novo` é o texto que ficou na linha. Enter (ou seja, uma
 * quebra) divide em duas; um atalho no começo ("- ", "# ") muda o tipo.
 */
export function digitar(l: Bloco[], id: string, novo: string): Resultado {
  const i = indice(l, id);
  if (i < 0) return { blocos: l };
  const b = l[i];
  if (novo.includes('\n')) {
    const corte = novo.indexOf('\n');
    const antes = novo.slice(0, corte), depois = novo.slice(corte + 1).replace(/\n/g, ' ');
    // Enter num item de lista vazio sai da lista.
    if (LISTAS.includes(b.t) && !antes && !depois) return { blocos: troca(l, i, comTipo(b, 'p', '')), foco: { id, pos: 0 } };
    const prox = bloco(LISTAS.includes(b.t) ? b.t : 'p', depois);
    return { blocos: troca(l, i, { ...b, x: antes }, prox), foco: { id: prox.id, pos: 0 } };
  }
  if (b.t === 'p') {
    if (novo === '---') {
      const prox = bloco();
      return { blocos: troca(l, i, comTipo(b, 'hr', ''), prox), foco: { id: prox.id, pos: 0 } };
    }
    for (const [a, t] of ATALHOS) if (novo.startsWith(a) && !b.x.startsWith(a)) return { blocos: troca(l, i, comTipo(b, t, novo.slice(a.length))), foco: { id, pos: 0 } };
  }
  return { blocos: troca(l, i, { ...b, x: novo }) };
}

/** Colou texto com várias linhas no lugar da seleção [ini, fim) da linha `id`. */
export function colar(l: Bloco[], id: string, ini: number, fim: number, texto: string): Resultado {
  const i = indice(l, id);
  if (i < 0) return { blocos: l };
  const b = l[i], antes = b.x.slice(0, ini), depois = b.x.slice(fim);
  const linhas = texto.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const novos = linhas.map(daLinha);
  // A 1ª linha entra na linha atual; se ela estava vazia, vale o tipo colado.
  const primeiro = antes || b.t !== 'p' ? comTipo(b, b.t, antes + (novos[0].t === 'hr' ? linhas[0] : novos[0].x)) : { ...novos[0], id: b.id };
  const resto = novos.slice(1);
  const fimB = resto.length ? resto[resto.length - 1] : primeiro;
  if (fimB.t === 'hr') {
    const p = bloco('p', depois);
    return { blocos: troca(l, i, primeiro, ...resto, p), foco: { id: p.id, pos: 0 } };
  }
  const pos = fimB.x.length;
  fimB.x += depois;
  return { blocos: troca(l, i, primeiro, ...resto), foco: { id: fimB.id, pos } };
}

/** Apagar com o cursor no começo: tira o formato; se já é texto, junta com a de cima. */
export function voltar(l: Bloco[], id: string): Resultado | null {
  const i = indice(l, id);
  if (i < 0) return null;
  const b = l[i];
  if (b.t !== 'p') return { blocos: troca(l, i, comTipo(b, 'p')), foco: { id, pos: 0 } };
  if (i === 0) return null;
  const a = l[i - 1];
  if (a.t === 'hr') return { blocos: [...l.slice(0, i - 1), ...l.slice(i)], foco: { id, pos: 0 } };
  return { blocos: [...l.slice(0, i - 1), { ...a, x: a.x + b.x }, ...l.slice(i + 1)], foco: { id: a.id, pos: a.x.length } };
}

/** Botão da barra. Tocar no tipo que a linha já tem volta pra texto. */
export function trocarTipo(l: Bloco[], id: string, t: TipoBloco, pos = 0): Resultado {
  const i = indice(l, id);
  if (i < 0) return { blocos: l };
  const b = l[i];
  if (t === 'hr') {
    const prox = bloco();
    return { blocos: [...l.slice(0, i + 1), bloco('hr'), prox, ...l.slice(i + 1)], foco: { id: prox.id, pos: 0 } };
  }
  return { blocos: troca(l, i, comTipo(b, b.t === t ? 'p' : t)), foco: { id, pos } };
}

export function mover(l: Bloco[], id: string, passo: -1 | 1): Bloco[] {
  const i = indice(l, id), j = i + passo;
  if (i < 0 || j < 0 || j >= l.length) return l;
  const n = [...l];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

/** Tira a linha. A página nunca fica sem nenhuma: sobra uma vazia pra escrever. */
export function remover(l: Bloco[], id: string): Resultado {
  const i = indice(l, id);
  if (i < 0) return { blocos: l };
  const n = l.filter((b) => b.id !== id);
  if (!n.length) n.push(bloco());
  const alvo = n[Math.max(0, i - 1)];
  return { blocos: n, foco: { id: alvo.id, pos: alvo.x.length } };
}

/** O número de cada item das listas numeradas (recomeça depois de outro tipo). */
export function numeracao(l: Bloco[]): Map<string, number> {
  const m = new Map<string, number>();
  let n = 0;
  for (const b of l) { n = b.t === 'ol' ? n + 1 : 0; if (n) m.set(b.id, n); }
  return m;
}

/** A página em texto, pra copiar e colar em qualquer lugar. */
export function emTexto(titulo: string, l: Bloco[]): string {
  const num = numeracao(l);
  const linha = (b: Bloco) => ({ p: b.x, h1: b.x.toUpperCase(), h2: b.x, todo: `${b.f ? '☑' : '☐'} ${b.x}`, li: `• ${b.x}`, ol: `${num.get(b.id)}. ${b.x}`, quote: `“${b.x}”`, hr: '———' })[b.t];
  return [titulo.trim(), l.map(linha).join('\n')].filter(Boolean).join('\n\n').trim();
}

export const semConteudo = (titulo: string, l: Bloco[]) => !titulo.trim() && l.every((b) => b.t !== 'hr' && !b.x.trim());
export const progresso = (l: Bloco[]) => {
  const t = l.filter((b) => b.t === 'todo' && b.x.trim());
  return { itens: t.length, feitos: t.filter((b) => b.f).length };
};

// ── Árvore ─────────────────────────────────────────────────────────────────
export const nomeDe = (p: Pick<PaginaItem, 'titulo'>) => p.titulo.trim() || 'Sem título';
const fixadasPrimeiro = (a: PaginaItem, b: PaginaItem) => Number(b.fixada) - Number(a.fixada) || b.updated_at.localeCompare(a.updated_at);

/** As de dentro de `pai` (null = as soltas). Página cujo pai sumiu conta como solta. */
export function filhas(todas: PaginaItem[], pai: string | null): PaginaItem[] {
  const ids = new Set(todas.map((p) => p.id));
  return todas.filter((p) => (pai ? p.pai_id === pai : !p.pai_id || !ids.has(p.pai_id))).sort(fixadasPrimeiro);
}
/** Todas as que estão dentro, em qualquer nível. */
export function descendentes(todas: PaginaItem[], id: string): PaginaItem[] {
  const r: PaginaItem[] = [], vistos = new Set([id]);
  for (let fila = [id]; fila.length;) {
    const n = todas.filter((p) => p.pai_id && fila.includes(p.pai_id) && !vistos.has(p.id));
    n.forEach((p) => vistos.add(p.id));
    r.push(...n); fila = n.map((p) => p.id);
  }
  return r;
}
/** Da mais de fora até a mãe de `id`. */
export function caminho(todas: PaginaItem[], id: string): PaginaItem[] {
  const por = new Map(todas.map((p) => [p.id, p])), r: PaginaItem[] = [], vistos = new Set([id]);
  for (let p = por.get(por.get(id)?.pai_id || ''); p && !vistos.has(p.id); p = por.get(p.pai_id || '')) { vistos.add(p.id); r.unshift(p); }
  return r;
}
/** Pra onde dá pra mover, em ordem de árvore, com o nível. Fora ela mesma e as de dentro. */
export function destinos(todas: PaginaItem[], id: string): { pagina: PaginaItem; nivel: number }[] {
  const fora = new Set([id, ...descendentes(todas, id).map((p) => p.id)]);
  const r: { pagina: PaginaItem; nivel: number }[] = [];
  const andar = (pai: string | null, nivel: number) => {
    for (const p of filhas(todas, pai)) if (!fora.has(p.id) && nivel < 6) { r.push({ pagina: p, nivel }); andar(p.id, nivel + 1); }
  };
  andar(null, 0);
  return r;
}
/** Busca local (título e começo do texto); o resto do texto quem acha é o servidor. */
export function casaPagina(p: PaginaItem, termo: string): boolean {
  const alvo = chave(`${p.titulo} ${p.resumo}`);
  return chave(termo).split(' ').filter(Boolean).every((w) => alvo.includes(w));
}

// ── Modelos pra começar ────────────────────────────────────────────────────
export type Modelo = { id: string; nome: string; desc: string; icone: string | null; blocos: () => Bloco[] };
const lista = (s: string) => s.split('\n').map(daLinha);
export const MODELOS: Modelo[] = [
  { id: 'branco', nome: 'Em branco', desc: 'Comece do zero', icone: null, blocos: () => [bloco()] },
  { id: 'projeto', nome: 'Projeto', desc: 'Objetivo, etapas e ideias', icone: '🎯', blocos: () => lista('> Objetivo: \n# Etapas\n[] Primeira etapa\n[] Segunda etapa\n# Ideias\n- \n# Links e contatos\n- ') },
  { id: 'semana', nome: 'Semana', desc: 'Prioridades e cada dia', icone: '🗓️', blocos: () => lista('# Prioridades\n[] \n[] \n[] \n---\n## Segunda\n[] \n## Terça\n[] \n## Quarta\n[] \n## Quinta\n[] \n## Sexta\n[] \n## Fim de semana\n[] ') },
  { id: 'viagem', nome: 'Viagem', desc: 'Antes de ir, mala e roteiro', icone: '✈️', blocos: () => lista('> Destino e datas: \n# Antes de ir\n[] Passagens\n[] Hospedagem\n[] Documentos\n# Mala\n[] Roupas\n[] Remédios\n[] Carregador\n# Roteiro\n## Dia 1\n- ') },
  { id: 'reuniao', nome: 'Reunião', desc: 'Pauta, decisões e próximos passos', icone: '📝', blocos: () => lista('> Data e participantes: \n# Pauta\n- \n# Decisões\n- \n# Próximos passos\n[] ') },
];
export const ICONES = ['📄', '🎯', '🗓️', '✈️', '📝', '🏠', '💼', '🎓', '💡', '🛒', '💰', '🍽️', '💪', '❤️', '👶', '🐶', '🚗', '🔧', '🎉', '🎁', '📚', '🎬', '🌱', '⭐'];
