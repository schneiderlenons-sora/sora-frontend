// =============================================================================
// Biblioteca de exercícios da aba Treinos (migration 254, 30/12/2026).
//
// Mora no CÓDIGO, não no banco: é igual pra todo mundo e não custa consulta.
// O `id` é o `exercicio_ref` gravado nas fichas e séries. ⚠️ NUNCA renomear um
// id que já está no ar: o histórico de cargas ("da última vez", recordes)
// casa por ele. Trocar o NOME exibido é livre (a série guarda o nome da época).
// Exercício criado pela pessoa usa o ref "c:<uuid>" (tabela treino_exercicios).
// =============================================================================

export type Musculo =
  | 'peito' | 'costas' | 'ombros' | 'biceps' | 'triceps' | 'antebraco'
  | 'quadriceps' | 'posterior' | 'gluteos' | 'panturrilha' | 'abdomen'
  | 'corpo' | 'cardio' | 'outro';

export const MUSCULOS: { id: Musculo; nome: string; cor: string }[] = [
  { id: 'peito',       nome: 'Peito',         cor: '#ef4444' },
  { id: 'costas',      nome: 'Costas',        cor: '#3b82f6' },
  { id: 'ombros',      nome: 'Ombros',        cor: '#f59e0b' },
  { id: 'biceps',      nome: 'Bíceps',        cor: '#8b5cf6' },
  { id: 'triceps',     nome: 'Tríceps',       cor: '#a855f7' },
  { id: 'antebraco',   nome: 'Antebraço',     cor: '#6366f1' },
  { id: 'quadriceps',  nome: 'Quadríceps',    cor: '#10b981' },
  { id: 'posterior',   nome: 'Posterior',     cor: '#14b8a6' },
  { id: 'gluteos',     nome: 'Glúteos',       cor: '#ec4899' },
  { id: 'panturrilha', nome: 'Panturrilha',   cor: '#06b6d4' },
  { id: 'abdomen',     nome: 'Abdômen',       cor: '#eab308' },
  { id: 'corpo',       nome: 'Corpo inteiro', cor: '#f97316' },
  { id: 'cardio',      nome: 'Cardio',        cor: '#f43f5e' },
  { id: 'outro',       nome: 'Outro',         cor: '#64748b' },
];

export const nomeMusculo = (m?: string | null) => MUSCULOS.find((x) => x.id === m)?.nome || 'Outro';
export const corMusculo = (m?: string | null) => MUSCULOS.find((x) => x.id === m)?.cor || '#64748b';

export type Equipamento = 'barra' | 'halteres' | 'maquina' | 'polia' | 'peso do corpo' | 'kettlebell' | 'elastico' | 'banco' | 'outro';

export interface Exercicio {
  id: string;
  nome: string;
  musculo: Musculo;
  equipamento: Equipamento;
  /** Sem carga (peso do corpo, prancha, corrida): o modo treino não pede kg. */
  semCarga?: boolean;
}

const E = (id: string, nome: string, musculo: Musculo, equipamento: Equipamento, semCarga = false): Exercicio =>
  ({ id, nome, musculo, equipamento, ...(semCarga ? { semCarga } : {}) });

export const EXERCICIOS: Exercicio[] = [
  // Peito
  E('supino-reto-barra', 'Supino reto com barra', 'peito', 'barra'),
  E('supino-reto-halteres', 'Supino reto com halteres', 'peito', 'halteres'),
  E('supino-inclinado-barra', 'Supino inclinado com barra', 'peito', 'barra'),
  E('supino-inclinado-halteres', 'Supino inclinado com halteres', 'peito', 'halteres'),
  E('supino-declinado', 'Supino declinado', 'peito', 'barra'),
  E('supino-maquina', 'Supino na máquina', 'peito', 'maquina'),
  E('crucifixo-halteres', 'Crucifixo com halteres', 'peito', 'halteres'),
  E('crucifixo-maquina', 'Crucifixo na máquina (peck deck)', 'peito', 'maquina'),
  E('crossover', 'Crossover na polia', 'peito', 'polia'),
  E('flexao', 'Flexão de braço', 'peito', 'peso do corpo', true),
  E('paralelas-peito', 'Paralelas (mergulho)', 'peito', 'peso do corpo', true),
  // Costas
  E('puxada-frente', 'Puxada na frente (pulldown)', 'costas', 'polia'),
  E('puxada-triangulo', 'Puxada com triângulo', 'costas', 'polia'),
  E('barra-fixa', 'Barra fixa', 'costas', 'peso do corpo', true),
  E('remada-curvada', 'Remada curvada com barra', 'costas', 'barra'),
  E('remada-unilateral', 'Remada unilateral com halter (serrote)', 'costas', 'halteres'),
  E('remada-baixa', 'Remada baixa na polia', 'costas', 'polia'),
  E('remada-cavalinho', 'Remada cavalinho (T-bar)', 'costas', 'barra'),
  E('remada-maquina', 'Remada na máquina', 'costas', 'maquina'),
  E('pulldown-braco-reto', 'Pulldown com braço reto', 'costas', 'polia'),
  E('levantamento-terra', 'Levantamento terra', 'costas', 'barra'),
  E('hiperextensao', 'Hiperextensão lombar', 'costas', 'banco', true),
  E('encolhimento', 'Encolhimento (trapézio)', 'costas', 'halteres'),
  // Ombros
  E('desenvolvimento-halteres', 'Desenvolvimento com halteres', 'ombros', 'halteres'),
  E('desenvolvimento-barra', 'Desenvolvimento com barra', 'ombros', 'barra'),
  E('desenvolvimento-maquina', 'Desenvolvimento na máquina', 'ombros', 'maquina'),
  E('elevacao-lateral', 'Elevação lateral', 'ombros', 'halteres'),
  E('elevacao-lateral-polia', 'Elevação lateral na polia', 'ombros', 'polia'),
  E('elevacao-frontal', 'Elevação frontal', 'ombros', 'halteres'),
  E('crucifixo-inverso', 'Crucifixo inverso (posterior de ombro)', 'ombros', 'halteres'),
  E('face-pull', 'Face pull', 'ombros', 'polia'),
  E('remada-alta', 'Remada alta', 'ombros', 'barra'),
  E('arnold', 'Desenvolvimento Arnold', 'ombros', 'halteres'),
  // Bíceps
  E('rosca-direta-barra', 'Rosca direta com barra', 'biceps', 'barra'),
  E('rosca-alternada', 'Rosca alternada com halteres', 'biceps', 'halteres'),
  E('rosca-martelo', 'Rosca martelo', 'biceps', 'halteres'),
  E('rosca-scott', 'Rosca Scott', 'biceps', 'maquina'),
  E('rosca-concentrada', 'Rosca concentrada', 'biceps', 'halteres'),
  E('rosca-polia', 'Rosca na polia', 'biceps', 'polia'),
  E('rosca-inclinada', 'Rosca no banco inclinado', 'biceps', 'halteres'),
  // Tríceps
  E('triceps-pulley', 'Tríceps na polia (pulley)', 'triceps', 'polia'),
  E('triceps-corda', 'Tríceps na corda', 'triceps', 'polia'),
  E('triceps-testa', 'Tríceps testa', 'triceps', 'barra'),
  E('triceps-frances', 'Tríceps francês', 'triceps', 'halteres'),
  E('triceps-coice', 'Tríceps coice', 'triceps', 'halteres'),
  E('triceps-banco', 'Tríceps no banco (mergulho)', 'triceps', 'banco', true),
  E('supino-fechado', 'Supino fechado', 'triceps', 'barra'),
  // Antebraço
  E('rosca-punho', 'Rosca de punho', 'antebraco', 'barra'),
  E('rosca-inversa', 'Rosca inversa', 'antebraco', 'barra'),
  E('farmer-walk', 'Caminhada do fazendeiro', 'antebraco', 'halteres'),
  // Quadríceps
  E('agachamento-livre', 'Agachamento livre', 'quadriceps', 'barra'),
  E('agachamento-smith', 'Agachamento no Smith', 'quadriceps', 'maquina'),
  E('agachamento-frontal', 'Agachamento frontal', 'quadriceps', 'barra'),
  E('agachamento-goblet', 'Agachamento goblet', 'quadriceps', 'halteres'),
  E('agachamento-livre-corpo', 'Agachamento sem peso', 'quadriceps', 'peso do corpo', true),
  E('leg-press', 'Leg press 45°', 'quadriceps', 'maquina'),
  E('hack', 'Agachamento hack', 'quadriceps', 'maquina'),
  E('cadeira-extensora', 'Cadeira extensora', 'quadriceps', 'maquina'),
  E('afundo', 'Afundo (passada)', 'quadriceps', 'halteres'),
  E('bulgaro', 'Agachamento búlgaro', 'quadriceps', 'halteres'),
  E('sissy', 'Sissy squat', 'quadriceps', 'peso do corpo', true),
  // Posterior
  E('mesa-flexora', 'Mesa flexora', 'posterior', 'maquina'),
  E('cadeira-flexora', 'Cadeira flexora', 'posterior', 'maquina'),
  E('stiff', 'Stiff', 'posterior', 'barra'),
  E('terra-romeno', 'Levantamento terra romeno', 'posterior', 'barra'),
  E('flexora-em-pe', 'Flexora em pé', 'posterior', 'maquina'),
  E('bom-dia', 'Bom dia', 'posterior', 'barra'),
  // Glúteos
  E('elevacao-pelvica', 'Elevação pélvica (hip thrust)', 'gluteos', 'barra'),
  E('ponte-gluteo', 'Ponte de glúteo', 'gluteos', 'peso do corpo', true),
  E('gluteo-polia', 'Glúteo na polia (coice)', 'gluteos', 'polia'),
  E('cadeira-abdutora', 'Cadeira abdutora', 'gluteos', 'maquina'),
  E('cadeira-adutora', 'Cadeira adutora', 'gluteos', 'maquina'),
  E('gluteo-maquina', 'Glúteo na máquina', 'gluteos', 'maquina'),
  E('agachamento-sumo', 'Agachamento sumô', 'gluteos', 'halteres'),
  E('step-up', 'Subida no banco (step-up)', 'gluteos', 'halteres'),
  // Panturrilha
  E('panturrilha-em-pe', 'Panturrilha em pé', 'panturrilha', 'maquina'),
  E('panturrilha-sentado', 'Panturrilha sentado', 'panturrilha', 'maquina'),
  E('panturrilha-leg', 'Panturrilha no leg press', 'panturrilha', 'maquina'),
  // Abdômen
  E('abdominal-supra', 'Abdominal supra', 'abdomen', 'peso do corpo', true),
  E('abdominal-infra', 'Abdominal infra', 'abdomen', 'peso do corpo', true),
  E('prancha', 'Prancha (segundos)', 'abdomen', 'peso do corpo', true),
  E('prancha-lateral', 'Prancha lateral (segundos)', 'abdomen', 'peso do corpo', true),
  E('abdominal-polia', 'Abdominal na polia', 'abdomen', 'polia'),
  E('elevacao-pernas', 'Elevação de pernas', 'abdomen', 'peso do corpo', true),
  E('bicicleta-abdominal', 'Abdominal bicicleta', 'abdomen', 'peso do corpo', true),
  E('roda-abdominal', 'Roda abdominal', 'abdomen', 'outro', true),
  E('russian-twist', 'Rotação russa', 'abdomen', 'peso do corpo', true),
  // Corpo inteiro / funcional
  E('burpee', 'Burpee', 'corpo', 'peso do corpo', true),
  E('kettlebell-swing', 'Swing com kettlebell', 'corpo', 'kettlebell'),
  E('thruster', 'Thruster', 'corpo', 'halteres'),
  E('clean', 'Clean (arremesso)', 'corpo', 'barra'),
  E('polichinelo', 'Polichinelo', 'corpo', 'peso do corpo', true),
  E('mountain-climber', 'Escalador (mountain climber)', 'corpo', 'peso do corpo', true),
  E('agachamento-salto', 'Agachamento com salto', 'corpo', 'peso do corpo', true),
  // Cardio (reps = minutos)
  E('esteira', 'Esteira (minutos)', 'cardio', 'maquina', true),
  E('bike', 'Bicicleta ergométrica (minutos)', 'cardio', 'maquina', true),
  E('eliptico', 'Elíptico (minutos)', 'cardio', 'maquina', true),
  E('escada', 'Escada / simulador (minutos)', 'cardio', 'maquina', true),
  E('remo', 'Remo ergômetro (minutos)', 'cardio', 'maquina', true),
  E('corda', 'Pular corda (minutos)', 'cardio', 'outro', true),
];

const PORID = new Map(EXERCICIOS.map((e) => [e.id, e]));
export const exercicioDaBiblioteca = (id: string) => PORID.get(id) || null;

/** Busca sem acento por nome (e pelo nome do músculo). */
export const semAcento = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function buscarExercicios(lista: Exercicio[], termo: string, musculo?: Musculo | null): Exercicio[] {
  const t = semAcento(termo.trim());
  return lista.filter((e) => (!musculo || e.musculo === musculo)
    && (!t || semAcento(e.nome).includes(t) || semAcento(nomeMusculo(e.musculo)).includes(t)));
}
