'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import GrowHabitosCard from '@/components/dashboard/GrowHabitosCard';
import type { IdCard } from '@/lib/painel-layout';
import { usePainel } from './contexto';
import * as D from './CardsDinheiro';
import * as B from './CardsBlocos';
import * as R from './CardsRotina';

// Que componente desenha cada card. Os do painel padrão vêm no pacote da página;
// os de planejamento, só quando alguém os usa.
const Espera = () => <div className="card rounded-3xl h-full min-h-[150px] motion-safe:animate-pulse" aria-hidden />;
const planejar = (nome: 'Livre' | 'APagar' | 'Faturas' | 'Limites' | 'Metas' | 'Dividas' | 'Patrimonio') =>
  dynamic(() => import('./CardsPlanejar').then((m) => m[nome]), { ssr: false, loading: Espera });

const Habitos = () => <GrowHabitosCard pronto={usePainel().pronto} />;
// Fora do padrão: só baixa para quem põe o card (traz as fontes e o desenho do quadro).
const Mapa = dynamic(() => import('./CardMapa'), { ssr: false, loading: Espera });

export const COMPONENTES: Record<IdCard, ComponentType> = {
  saldo: D.Saldo, receitas: D.Receitas, despesas: D.Despesas, cartao: D.Cartao, prox_faturas: D.ProximasFaturas,
  gastos: D.Gastos, sobra: D.Sobra, comparacao: D.Comparacao, maior: D.Maior,
  fluxo: B.Fluxo, categorias: B.Categorias, recentes: B.Recentes,
  habitos: Habitos, eventos: R.Eventos, tarefas: R.Tarefas, bem_estar: R.BemEstar, mapa: Mapa,
  livre: planejar('Livre'), a_pagar: planejar('APagar'), faturas: planejar('Faturas'),
  limites: planejar('Limites'), metas: planejar('Metas'), dividas: planejar('Dividas'),
  patrimonio: planejar('Patrimonio'),
};

/** O que abre abaixo da linha quando o card é tocado. */
export const DETALHES: Partial<Record<IdCard, ComponentType>> = {
  saldo: D.DetalheSaldo, despesas: D.DetalheDespesas, cartao: D.DetalheCartao, prox_faturas: D.DetalheProximasFaturas,
  gastos: D.DetalheGastos, comparacao: D.DetalheComparacao, maior: D.DetalheMaior,
};
