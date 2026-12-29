// Veículos no Sora Grow (Fábio, 29/12/2026). Tipos e rótulos da aba; a regra
// (próxima troca, KM de hoje, validação) mora no backend: services/veiculos.js.

export type TipoServico = 'oleo' | 'pneus' | 'lavagem' | 'pecas' | 'revisao' | 'corretiva' | 'preventiva' | 'outro';
export type TipoVeiculo = 'carro' | 'moto' | 'outro';

export type Proxima = {
  servico_id: string;
  tipo: TipoServico;
  rotulo: string;
  proxima_km: number | null;
  proxima_data: string | null;
  faltam_km: number | null;
  faltam_dias: number | null;
  status: 'vencida' | 'perto' | 'ok';
};

export type Veiculo = {
  id: string;
  user_id: string | null;
  tipo: TipoVeiculo;
  apelido: string | null;
  marca: string | null;
  modelo: string | null;
  ano: number | null;
  placa: string | null;
  cor: string | null;
  km_atual: number | null;
  arquivado: boolean;
  km_hoje?: number | null;
  proximas?: Proxima[];
  gastos?: { total: number; ano: number };
  total_servicos?: number;
};

export type Servico = {
  id: string;
  veiculo_id: string;
  user_id: string | null;
  tipo: TipoServico;
  descricao: string | null;
  data: string;
  km: number | null;
  valor: number | null;
  local: string | null;
  pecas: string | null;
  observacao: string | null;
  proxima_km: number | null;
  proxima_data: string | null;
  transacao_id: string | null;
};

export type RespostaVeiculos = { compartilhado: boolean; veiculos: Veiculo[]; servicos: Servico[] };

/** Mesma ordem e rótulos do backend (services/veiculos.js `TIPOS`). */
export const TIPOS_SERVICO: { v: TipoServico; rotulo: string; emoji: string }[] = [
  { v: 'oleo',       rotulo: 'Troca de óleo',         emoji: '🛢️' },
  { v: 'pneus',      rotulo: 'Pneus',                 emoji: '🛞' },
  { v: 'revisao',    rotulo: 'Revisão',               emoji: '🔍' },
  { v: 'preventiva', rotulo: 'Manutenção preventiva', emoji: '🛡️' },
  { v: 'corretiva',  rotulo: 'Manutenção corretiva',  emoji: '🔧' },
  { v: 'pecas',      rotulo: 'Peças e acessórios',    emoji: '⚙️' },
  { v: 'lavagem',    rotulo: 'Lavagem',               emoji: '🧽' },
  { v: 'outro',      rotulo: 'Outro',                 emoji: '📝' },
];
export const tipoServico = (t: string) => TIPOS_SERVICO.find((x) => x.v === t) || TIPOS_SERVICO[TIPOS_SERVICO.length - 1];

export const TIPOS_VEICULO: { v: TipoVeiculo; rotulo: string; emoji: string }[] = [
  { v: 'carro', rotulo: 'Carro', emoji: '🚗' },
  { v: 'moto',  rotulo: 'Moto',  emoji: '🏍️' },
  { v: 'outro', rotulo: 'Outro', emoji: '🚙' },
];

/** Categoria do gasto nas finanças: a subcategoria padrão de Transporte. */
export const CATEGORIA_GASTO = '🔧 Manutenção do veículo';

export function nomeDoVeiculo(v: Pick<Veiculo, 'apelido' | 'marca' | 'modelo' | 'placa'> | null | undefined): string {
  if (!v) return 'veículo';
  return v.apelido || [v.marca, v.modelo].filter(Boolean).join(' ') || v.placa || 'veículo';
}

/** 45000 → "45.000 km". */
export const fmtKm = (n: number | null | undefined) =>
  n == null ? '' : `${Math.round(n).toLocaleString('pt-BR')} km`;

/** Placa no formato que a pessoa reconhece: ABC1234 → ABC-1234; Mercosul fica junto. */
export function fmtPlaca(p: string | null | undefined): string {
  if (!p) return '';
  return /^[A-Z]{3}\d{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p;
}

/** "Faltam 800 km · 17 dias", "Passou 1.000 km". */
export function textoProxima(p: Proxima): string {
  const partes: string[] = [];
  if (p.faltam_km != null) {
    partes.push(p.faltam_km <= 0 ? `passou ${fmtKm(-p.faltam_km) || '0 km'}` : `faltam ${fmtKm(p.faltam_km)}`);
  } else if (p.proxima_km != null) {
    partes.push(`aos ${fmtKm(p.proxima_km)}`);
  }
  if (p.faltam_dias != null) {
    const d = p.faltam_dias;
    partes.push(d < 0 ? `venceu há ${-d} ${d === -1 ? 'dia' : 'dias'}` : d === 0 ? 'vence hoje' : `em ${d} ${d === 1 ? 'dia' : 'dias'}`);
  }
  const t = partes.join(' · ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
