// Pressão arterial (migration 218). ⚠️ Faixa, médias e aviso vêm prontos do
// backend (`services/pressao.js`, eval:pressao): aqui só se desenha.
export type FaixaPressao = 'muito_alta' | 'acima' | 'limite' | 'ok' | 'baixa';
export interface MedidaPressao {
  id: string; data: string; hora: string | null; sistolica: number; diastolica: number;
  pulso: number | null; observacao: string | null; faixa: FaixaPressao;
}
export interface MediaPressao { medidas: number; dias: number; sistolica: number; diastolica: number; pulso: number | null; faixa: FaixaPressao }
export interface ResumoPressao extends MediaPressao { na_referencia: number; manha: MediaPressao | null; noite: MediaPressao | null }
export interface EstadoPressao { registros: MedidaPressao[]; resumos: Record<string, ResumoPressao | null>; aviso: string | null }

export const FAIXA_PRESSAO: Record<FaixaPressao, string> = {
  muito_alta: 'Muito acima do normal', acima: 'Acima da referência', limite: 'No limite da referência', ok: 'Dentro da referência', baixa: 'Abaixo do habitual',
};

/** "12" (como se fala) vira 120. Mesma conta do backend: serve só pra prévia do formulário. */
export const emMmHg = (t: string) => {
  const n = Number(t.trim().replace(',', '.'));
  return Math.round(n > 0 && n <= 30 ? n * 10 : n);
};

/** Média de cada dia, do mais antigo pro mais novo. */
export function porDia(regs: MedidaPressao[], desde: string) {
  const m = new Map<string, MedidaPressao[]>();
  regs.forEach((r) => { const d = r.data.slice(0, 10); if (d >= desde) m.set(d, [...(m.get(d) || []), r]); });
  const med = (l: number[]) => Math.round(l.reduce((a, b) => a + b, 0) / l.length);
  return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([dia, l]) => ({
    dia, t: Date.parse(`${dia}T12:00:00Z`), maxima: med(l.map((r) => r.sistolica)), minima: med(l.map((r) => r.diastolica)), medidas: l.length,
  }));
}
