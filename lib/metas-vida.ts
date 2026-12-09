// =============================================================================
// Metas de vida (Grow) — tipos e textos do card. O CÁLCULO mora no backend
// (sora-backend/src/services/metaVida.js, eval:meta-vida): aqui só se escreve
// o que ele devolveu. Migration 221. Sugestão da Tatiane (25/11/2026).
// =============================================================================

export type TipoMetaVida = 'habito' | 'peso' | 'contagem';

export interface RitmoMeta {
  porSemana: number | null;
  previsao: string | null;
  precisaPorSemana: number | null;
  diasAtePrazo: number | null;
  status: 'no_ritmo' | 'atrasada' | 'prazo_passou' | null;
  impossivel?: boolean;
}

export interface ProgressoMeta {
  tipo: TipoMetaVida;
  comecou: boolean;
  diasCorridos: number;
  atual: number;
  alvo: number;
  faltam: number;
  pct: number;
  atingida: boolean;
  unidade?: string | null;
  ritmo: RitmoMeta;
  // hábito
  habitoExiste?: boolean;
  feitoHoje?: boolean;
  porVezes?: boolean;
  // peso
  direcao?: 'perder' | 'ganhar';
  pesoInicial?: number;
  pesoAlvo?: number;
  pesoAtual?: number;
  pesoData?: string | null;
  serie?: Array<{ data: string; v: number }>;
}

export interface MetaVida {
  id: string;
  tipo: TipoMetaVida;
  titulo: string;
  icone: string | null;
  cor: string | null;
  alvo: number;
  atual: number;
  base: number;
  unidade: string | null;
  habito_id: string | null;
  peso_inicial: number | null;
  inicio: string;
  prazo: string | null;
  concluida_em: string | null;
  created_at: string;
  acabouDeConcluir?: boolean;
  habito: { id: string; nome: string; icone: string | null; cor: string | null; ativo: boolean } | null;
  progresso: ProgressoMeta;
}

export interface OpcoesMetaVida {
  habitos: Array<{ id: string; nome: string; icone: string | null; cor: string | null; porVezes: boolean; feitos: number; desde: string }>;
  peso: { data: string; peso_kg: number } | null;
  podePeso: boolean;
  hoje: string;
}

/** Cor padrão por tipo — as mesmas famílias do Grow. */
export const COR_DO_TIPO: Record<TipoMetaVida, string> = {
  habito: '#7c3aed',
  peso: '#0d9488',
  contagem: '#d97706',
};

export const CORES_META = ['#7c3aed', '#0d9488', '#d97706', '#e11d48', '#2563eb', '#16a34a'];

export const corDaMeta = (m: Pick<MetaVida, 'cor' | 'tipo'>) => m.cor || COR_DO_TIPO[m.tipo];

const nf = (casas: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 });

/** 1234.5 → "1.234,5". `casas` = no máximo. */
export function num(v: number, casas = 2): string {
  return nf(casas).format(v);
}

export const kg = (v: number) => `${nf(1).format(v)} kg`;

/** "2027-03-12" → "12 de mar." (com o ano só se não for o deste ano). */
export function dataCurta(iso: string, hoje: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const mesmoAno = iso.slice(0, 4) === hoje.slice(0, 4);
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(mesmoAno ? {} : { year: 'numeric' }) });
}

/** O número grande do card: "124 de 300 dias", "−3,4 kg de 10 kg", "8 de 24 livros". */
export function linhaPrincipal(p: ProgressoMeta): { valor: string; resto: string } {
  if (p.tipo === 'peso') {
    const sinal = p.atual > 0 ? (p.direcao === 'perder' ? '−' : '+') : p.atual < 0 ? (p.direcao === 'perder' ? '+' : '−') : '';
    return { valor: `${sinal}${nf(1).format(Math.abs(p.atual))}`, resto: `de ${kg(p.alvo)}` };
  }
  const unidade = p.unidade ? ` ${p.unidade}` : '';
  return { valor: num(p.atual), resto: `de ${num(p.alvo)}${p.tipo === 'habito' ? (p.porVezes ? ' vezes' : ' dias') : unidade}` };
}

/** "Faltam 176 dias" / "Faltam 6,6 kg" / "Engordou 1,2 kg desde o início". */
export function linhaFaltam(p: ProgressoMeta): string {
  if (p.atingida) return 'Meta alcançada';
  if (p.tipo === 'peso') {
    if (p.atual < 0) return `${p.direcao === 'perder' ? 'Subiu' : 'Desceu'} ${kg(Math.abs(p.atual))} desde o início`;
    return `Faltam ${kg(p.faltam)} pra chegar a ${kg(p.pesoAlvo ?? 0)}`;
  }
  const u = p.tipo === 'habito' ? (p.porVezes ? (p.faltam === 1 ? 'vez' : 'vezes') : (p.faltam === 1 ? 'dia' : 'dias')) : (p.unidade || '');
  return `${p.faltam === 1 ? 'Falta' : 'Faltam'} ${num(p.faltam)}${u ? ` ${u}` : ''}`;
}

export type TomRitmo = 'bom' | 'atencao' | 'neutro';

/**
 * A frase do ritmo. Só descreve: nunca diz que um ritmo de peso é "bom" ou
 * "ruim" (sem conselho de saúde) — o tom vem só da comparação com o prazo.
 */
export function linhaRitmo(p: ProgressoMeta, hoje: string): { texto: string; tom: TomRitmo } | null {
  if (p.atingida) return null;
  const r = p.ritmo;
  const u = p.tipo === 'peso' ? 'kg' : p.tipo === 'habito' ? (p.porVezes ? 'vezes' : 'dias') : (p.unidade || '');
  const porSemana = (v: number) => `${p.tipo === 'peso' ? nf(1).format(v) : num(v, 1)}${u ? ` ${u}` : ''} por semana`;
  if (!p.comecou) return { texto: 'Começa em breve', tom: 'neutro' };
  if (r.status === 'prazo_passou') return { texto: 'O prazo passou. Que tal escolher uma nova data?', tom: 'atencao' };
  if (r.status === 'no_ritmo' && r.previsao) return { texto: `No ritmo: chega lá por volta de ${dataCurta(r.previsao, hoje)}`, tom: 'bom' };
  if (r.impossivel) return { texto: 'Pelo prazo, precisaria de mais de 7 dias por semana. Que tal ajustar a data?', tom: 'atencao' };
  if (r.status === 'atrasada' && r.precisaPorSemana != null) return { texto: `Pra chegar no prazo: ${porSemana(r.precisaPorSemana)}`, tom: 'atencao' };
  if (r.previsao && r.porSemana) return { texto: `${porSemana(r.porSemana).replace(/^./, (c) => c.toUpperCase())}. Chega lá por volta de ${dataCurta(r.previsao, hoje)}`, tom: 'neutro' };
  if (r.precisaPorSemana != null) return { texto: `Pra chegar no prazo: ${porSemana(r.precisaPorSemana)}`, tom: 'neutro' };
  return { texto: p.tipo === 'peso' ? 'Registre o peso pra ver o ritmo' : 'O ritmo aparece depois da primeira semana', tom: 'neutro' };
}

/** "livros" → "livro", "vezes" → "vez", "km" → "km" (botão "+1 livro"). */
export function singular(unidade: string | null | undefined): string {
  const u = String(unidade || '').trim();
  if (!u) return '';
  const l = u.toLowerCase();
  if (l === 'vezes') return 'vez';
  if (/ões$/.test(l)) return u.slice(0, -3) + 'ão';
  if (/eses$/.test(l)) return u.slice(0, -4) + 'ês';
  if (/(r|z)es$/.test(l)) return u.slice(0, -2);
  if (/s$/.test(l) && l.length > 3) return u.slice(0, -1);
  return u;
}

/** Sugestões do estado vazio: tocam e já abrem a meta preenchida. */
export const SUGESTOES: Array<{ tipo: TipoMetaVida; titulo: string; alvo: number; unidade?: string; icone: string; dica: string }> = [
  { tipo: 'habito', titulo: '300 dias de treino', alvo: 300, icone: '🏋️', dica: 'Conta sozinha pelo hábito' },
  { tipo: 'peso', titulo: 'Emagrecer 10 kg', alvo: 10, icone: '⚖️', dica: 'Anda com cada pesagem' },
  { tipo: 'contagem', titulo: 'Ler 24 livros', alvo: 24, unidade: 'livros', icone: '📚', dica: 'Você soma a cada livro' },
];
