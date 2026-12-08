// Bem-estar: emoções × sintomas. A conta é do backend (services/bemEstar.js,
// eval:bem-estar); aqui ficam as listas e os textos.
import { CHAVE_INTIMA } from './saude-diario';

export const EMOCOES = ['Alegria', 'Empolgação', 'Calma', 'Motivação', 'Ansiedade', 'Estresse', 'Irritação', 'Tristeza', 'Desânimo', 'Medo', 'Solidão', 'Cansaço mental'];
export const NO_CORPO = ['Dor de cabeça', 'Enjoo', 'Diarreia', 'Tensão muscular', 'Dor no estômago', 'Cansaço físico', 'Tontura', 'Palpitação', 'Falta de ar', 'Insônia'];
export const chaveBemEstar = (quem: string) => `${CHAVE_INTIMA}bem-estar:${quem}`;

export interface LinhaBem { tipo: 'emocao' | 'sintoma'; nome: string; dias: string[] }
export interface Padrao { tipo: 'emocao' | 'sono'; a: string; b: string; juntos: number; dias_a: number; sem: number; dias_sem: number; quem: string }
export interface AlertaBem { id: string; titulo: string; texto: string; apoio?: boolean }
export type BemEstar = { pronto: false } | {
  pronto: true; premium: boolean; completos: number; minimo: number; emocoes: LinhaBem[]; sintomas: LinhaBem[];
  padroes: Padrao[]; alertas: AlertaBem[]; diario: { data: string; nome: string; marcado: boolean }[];
}

const minusc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** "Aparecem juntas", nunca "causa". */
export const tituloPadrao = (p: Padrao) => (p.tipo === 'sono' ? `${p.b} depois de dormir pouco` : `${p.a} e ${minusc(p.b)}`);
export const diasCom = (p: Padrao) => (p.tipo === 'sono' ? 'Com menos de 6h de sono' : `Dias com ${minusc(p.a)}`);
export const frasePadrao = (p: Padrao) =>
  `${p.b} em ${p.juntos} de ${p.dias_a} dias ${p.tipo === 'sono' ? 'com menos de 6h de sono' : `com ${minusc(p.a)}`}, e em ${p.sem} de ${p.dias_sem} dos outros dias.`;
