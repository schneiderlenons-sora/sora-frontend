// =============================================================================
// Modelos prontos de ficha (aba Treinos, migration 254). Um toque cria as
// fichas; depois a pessoa ajusta exercício, série, carga e dia. Cargas vêm
// vazias de propósito: cada um sabe a sua, e o modo treino lembra da última.
// ⚠️ Só ids da biblioteca (lib/treinos/exercicios.ts): o eval confere.
// =============================================================================
import { exercicioDaBiblioteca } from './exercicios';

export interface ItemModelo { ex: string; series: number; reps: string; descanso_s?: number }
export interface FichaModelo { nome: string; cor: string; dias: number[]; itens: ItemModelo[] }
export interface Modelo {
  id: string;
  nome: string;
  resumo: string;
  nivel: 'Iniciante' | 'Intermediário';
  porSemana: number;
  fichas: FichaModelo[];
}

const I = (ex: string, series: number, reps: string, descanso_s = 90): ItemModelo => ({ ex, series, reps, descanso_s });

export const MODELOS: Modelo[] = [
  {
    id: 'corpo-inteiro', nome: 'Corpo inteiro 3x', nivel: 'Iniciante', porSemana: 3,
    resumo: 'Uma ficha só, três vezes por semana. O melhor jeito de começar.',
    fichas: [{
      nome: 'Corpo inteiro', cor: '#61d17b', dias: [1, 3, 5], itens: [
        I('agachamento-goblet', 3, '10-12'), I('supino-reto-halteres', 3, '10-12'), I('puxada-frente', 3, '10-12'),
        I('desenvolvimento-halteres', 3, '10-12'), I('mesa-flexora', 3, '12'), I('prancha', 3, '30', 60),
      ],
    }],
  },
  {
    id: 'ab', nome: 'Superior e inferior', nivel: 'Iniciante', porSemana: 4,
    resumo: 'Dois treinos alternados, quatro dias por semana.',
    fichas: [
      { nome: 'Superior', cor: '#1d4ed8', dias: [1, 4], itens: [
        I('supino-reto-barra', 4, '8-10', 120), I('remada-curvada', 4, '8-10', 120), I('desenvolvimento-halteres', 3, '10'),
        I('puxada-frente', 3, '10'), I('rosca-direta-barra', 3, '12', 60), I('triceps-pulley', 3, '12', 60),
      ] },
      { nome: 'Inferior', cor: '#0e7490', dias: [2, 5], itens: [
        I('agachamento-livre', 4, '8-10', 120), I('stiff', 3, '10', 120), I('leg-press', 3, '12'),
        I('cadeira-flexora', 3, '12'), I('panturrilha-em-pe', 4, '15', 60), I('abdominal-supra', 3, '15', 60),
      ] },
    ],
  },
  {
    id: 'abc', nome: 'ABC', nivel: 'Intermediário', porSemana: 6,
    resumo: 'Empurrar, puxar e pernas. Cada ficha duas vezes na semana.',
    fichas: [
      { nome: 'A · Peito, ombro e tríceps', cor: '#b91c1c', dias: [1, 4], itens: [
        I('supino-reto-barra', 4, '8-10', 120), I('supino-inclinado-halteres', 3, '10'), I('crucifixo-maquina', 3, '12', 60),
        I('desenvolvimento-halteres', 3, '10'), I('elevacao-lateral', 3, '12-15', 60), I('triceps-corda', 3, '12', 60),
      ] },
      { nome: 'B · Costas e bíceps', cor: '#1d4ed8', dias: [2, 5], itens: [
        I('puxada-frente', 4, '8-10', 120), I('remada-curvada', 3, '10', 120), I('remada-baixa', 3, '12'),
        I('crucifixo-inverso', 3, '12-15', 60), I('rosca-direta-barra', 3, '10', 60), I('rosca-martelo', 3, '12', 60),
      ] },
      { nome: 'C · Pernas', cor: '#0e7490', dias: [3, 6], itens: [
        I('agachamento-livre', 4, '8-10', 150), I('leg-press', 3, '10-12', 120), I('cadeira-extensora', 3, '12', 60),
        I('mesa-flexora', 3, '12', 60), I('elevacao-pelvica', 3, '10', 90), I('panturrilha-sentado', 4, '15', 60),
      ] },
    ],
  },
  {
    id: 'abcd', nome: 'ABCD', nivel: 'Intermediário', porSemana: 4,
    resumo: 'Um grupo grande por dia, com mais volume em cada um.',
    fichas: [
      { nome: 'A · Peito e tríceps', cor: '#b91c1c', dias: [1], itens: [
        I('supino-reto-barra', 4, '8-10', 120), I('supino-inclinado-halteres', 3, '10'), I('crossover', 3, '12-15', 60),
        I('paralelas-peito', 3, '10'), I('triceps-testa', 3, '10', 60), I('triceps-corda', 3, '12', 60),
      ] },
      { nome: 'B · Costas e bíceps', cor: '#1d4ed8', dias: [2], itens: [
        I('barra-fixa', 4, '6-10', 120), I('remada-cavalinho', 3, '10', 120), I('remada-unilateral', 3, '10'),
        I('pulldown-braco-reto', 3, '12', 60), I('rosca-alternada', 3, '10', 60), I('rosca-scott', 3, '12', 60),
      ] },
      { nome: 'C · Pernas', cor: '#0e7490', dias: [4], itens: [
        I('agachamento-livre', 4, '8', 150), I('hack', 3, '10', 120), I('bulgaro', 3, '10'),
        I('terra-romeno', 3, '10', 120), I('mesa-flexora', 3, '12', 60), I('panturrilha-em-pe', 4, '15', 60),
      ] },
      { nome: 'D · Ombros e abdômen', cor: '#a16207', dias: [5], itens: [
        I('desenvolvimento-barra', 4, '8-10', 120), I('elevacao-lateral', 4, '12-15', 60), I('face-pull', 3, '15', 60),
        I('encolhimento', 3, '12', 60), I('abdominal-polia', 3, '12', 60), I('prancha', 3, '45', 60),
      ] },
    ],
  },
  {
    id: 'casa', nome: 'Em casa, sem equipamento', nivel: 'Iniciante', porSemana: 3,
    resumo: 'Só o peso do corpo. Bom pra quem não vai à academia.',
    fichas: [{
      nome: 'Treino em casa', cor: '#7c3aed', dias: [1, 3, 5], itens: [
        I('agachamento-livre-corpo', 3, '15', 60), I('flexao', 3, '10', 60), I('ponte-gluteo', 3, '15', 60),
        I('afundo', 3, '10', 60), I('triceps-banco', 3, '12', 60), I('prancha', 3, '30', 45),
        I('mountain-climber', 3, '20', 45),
      ],
    }],
  },
];

/** Corpo pro POST /fichas/lote. */
export function fichasDoModelo(m: Modelo) {
  return m.fichas.map((f) => ({
    nome: f.nome, cor: f.cor, dias: f.dias,
    itens: f.itens.map((it) => {
      const e = exercicioDaBiblioteca(it.ex)!;
      return { exercicio_ref: e.id, exercicio_nome: e.nome, musculo: e.musculo, series: it.series, reps: it.reps, descanso_s: it.descanso_s ?? 90, carga: null };
    }),
  }));
}
