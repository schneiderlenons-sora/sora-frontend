// Dados de EXEMPLO do Wrapped, no formato que a API devolve
// (sora-backend/src/routes/wrapped.js). Usados pela página /wrapped-demo, que
// só existe fora da produção, pra conferir o design sem login.

function diasAtivos(ano: number, mes: number, pular: number[]): string[] {
  const n = new Date(ano, mes, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= n; d++) if (!pular.includes(d)) out.push(`${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  return out;
}

const ritmoMes = [120, 40, 0, 310, 1230, 85, 60, 140, 0, 95, 220, 75, 410, 30, 0, 180, 90, 260, 45, 120, 380, 60, 0, 150, 210, 95, 70, 330, 40, 120]
  .map((total, i) => ({ rotulo: String(i + 1), total }));

export const financasMes = {
  disponivel: true, periodo: '2026-11', periodo_label: 'Novembro 2026', anual: false,
  inicio: '2026-11-01', fim: '2026-12-01',
  ritmo: ritmoMes, dia_mais_caro: { rotulo: '5', total: 1230, indice: 4, data: '2026-11-05' },
  dia_semana: { dia: 'sexta-feira', indice: 5, total: 1840, pct: 31 },
  favorito: { categoria: 'iFood', vezes: 23, total: 980 },
  dias_ativos: diasAtivos(2026, 11, [3, 9, 15, 23]),
  maior_sequencia: 8,
  movimentado: 14820, receitas: 8580, gastos: 6240, economia: 2340,
  n_lancamentos: 137, dias_registrando: 26, delta_movimentado_pct: 12,
  top_categorias: [
    { categoria: 'Moradia', total: 1800, pct: 29 },
    { categoria: 'iFood', total: 980, pct: 16 },
    { categoria: 'Mercado', total: 720, pct: 12 },
    { categoria: 'Transporte', total: 410, pct: 7 },
  ],
  vilao: { categoria: 'Moradia', total: 1800, pct: 29 },
  maior_gasto: { valor: 1800, categoria: 'Aluguel', data: '2026-11-05' },
};

export const financasAno = {
  ...financasMes,
  periodo: '2026', periodo_label: '2026', anual: true, inicio: '2026-01-01', fim: '2027-01-01',
  ritmo: [5200, 4800, 6100, 5400, 7900, 5100, 4700, 5600, 6300, 5800, 6240, 2100].map((total, i) => ({ rotulo: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][i], total })),
  dia_mais_caro: { rotulo: 'mai', total: 7900, indice: 4 },
  dias_ativos: Array.from({ length: 352 }, (_, i) => i).filter((i) => i % 9 !== 4).map((i) => {
    const d = new Date(Date.UTC(2026, 0, 1 + i)); return d.toISOString().slice(0, 10);
  }),
  maior_sequencia: 41,
  movimentado: 168400, receitas: 98000, gastos: 70400, economia: 27600, n_lancamentos: 1640, delta_movimentado_pct: null,
};

export const growMes = {
  disponivel: true, periodo: '2026-11', periodo_label: 'Novembro 2026', anual: false,
  inicio: '2026-11-01', fim: '2026-12-01',
  habitos_concluidos: 84, maior_streak: 12, tarefas_concluidas: 37, humor_medio: 4.2,
  top_habitos: [
    { nome: 'Beber água', icone: '💧', total: 29, pct: 100 },
    { nome: 'Academia', icone: '🏋️', total: 18, pct: 62 },
    { nome: 'Ler 10 páginas', icone: '📚', total: 15, pct: 52 },
    { nome: 'Meditar', icone: '🧘', total: 9, pct: 31 },
  ],
  dias_ativos: diasAtivos(2026, 11, [6, 7, 19]),
  estudo: { minutos: 1260, sessoes: 24, aulas: 11 },
  treino: { vezes: 18, minutos: 1080, favorito: 'Musculação' },
  metas_concluidas: [{ titulo: 'Ler 2 livros', icone: '📚' }, { titulo: 'Correr 5 km', icone: '🏃' }],
  emocao_top: { nome: 'Alegria', vezes: 9 },
};
