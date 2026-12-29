'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Lock, ArrowLeft, Sparkles, Activity, Building2, FolderLock,
  Gift, CalendarDays, TrendingUp, Home, GraduationCap, Plane, Scale, Car,
} from 'lucide-react';
import { planoMinimo, PLANO_LABEL, type Feature } from '@/lib/plans';
import { useAuth } from '@/contexts/AuthContext';
import PaywallPlanos from './paywall/PaywallPlanos';
import { ORDEM_PLAY, type PlanoPlay } from '@/lib/play-billing';
import { useEhAppIos, useIosVende, useLojaDoApp } from '@/lib/useOrigem';

/**
 * O convite que aparece quando a pessoa abre uma aba que o plano dela não tem.
 *
 * ⚠️ SUBSTITUI UM REDIRECT. Antes, clicar numa aba bloqueada jogava direto pro
 * /planos — a pessoa saía do lugar onde clicou e caía numa tabela de preços sem
 * saber mais qual aba tinha pedido. O card resolve isso ficando NO lugar da
 * aba, dizendo o nome dela e o que ela faz.
 *
 * ⚠️ NADA DE CADEADO SOZINHO. O ponto do card não é avisar que está trancado —
 * a sidebar já mostra o cadeado. É mostrar o que existe do outro lado, com o
 * nome do plano certo: `planoMinimo` devolve o MENOR plano que libera a
 * feature, então uma aba de Básico não anuncia "Premium" e faz a pessoa pagar
 * mais do que precisa.
 */

/**
 * A frase que abre o paywall (quem está no modo grátis): o que a aba resolve,
 * dito do ponto de vista de quem usa — nunca "esta aba é paga".
 */
const CHAMADA: Partial<Record<Feature, string>> = {
  grow_saude: 'Seu corpo em dia, junto do seu dinheiro',
  open_finance: 'Seu banco lança tudo por você',
  drive_painel: 'Seus documentos sempre à mão',
  wrapped: 'O seu dinheiro, contado como história',
  grow_agenda: 'Nenhuma conta vence de surpresa',
  agentes: 'Agentes cuidando do seu dinheiro',
  investimentos: 'Seu patrimônio crescendo à vista',
  negocios: 'Sua empresa organizada como a sua casa',
  grow_casa: 'A casa organizada, sem outro app',
  grow_estudos: 'Estudos no ritmo certo',
  grow_colecoes: 'O que você quer viver, guardado',
  grow_veiculos: 'Cada troca de óleo no lugar, e a próxima no radar',
  whatsapp_sora: 'Mande um áudio e pronto, está lançado',
  vale_a_pena: 'Saiba se a compra cabe antes de comprar',
};

/** Copy por feature. Sem entrada = texto genérico (nunca quebra). */
const COPY: Partial<Record<Feature, { titulo: string; texto: string; icone: React.ReactNode }>> = {
  grow_saude: {
    titulo: 'Saúde',
    texto: 'Treinos, consultas, exames, diário de sintomas, lembretes de cuidados e macros por foto da comida, junto do seu dinheiro.',
    icone: <Activity size={26} />,
  },
  open_finance: {
    titulo: 'Open Finance',
    texto: 'Conecte seu banco e as transações entram sozinhas, já categorizadas. Sem digitar nada.',
    icone: <Building2 size={26} />,
  },
  drive_painel: {
    titulo: 'Drive',
    texto: 'Guarde comprovantes, contratos e senhas num lugar só — e ache tudo depois pelo nome.',
    icone: <FolderLock size={26} />,
  },
  wrapped: {
    titulo: 'Sora Wrapped',
    texto: 'Sua retrospectiva: para onde o dinheiro foi, o que mudou e o que se repetiu no ano.',
    icone: <Gift size={26} />,
  },
  grow_agenda: {
    titulo: 'Agenda',
    texto: 'Tudo que tem data num calendário só: contas, faturas, consultas e compromissos.',
    icone: <CalendarDays size={26} />,
  },
  agentes: {
    titulo: 'Agentes',
    texto: 'O Watson acha lançamento duplicado, o Oráculo diz se a compra cabe no seu bolso.',
    icone: <Sparkles size={26} />,
  },
  negocios: {
    titulo: 'Sora Negócios',
    texto: 'O caixa, as vendas, as contas e a equipe da sua empresa, com DRE e fluxo de caixa prontos, separados das suas finanças pessoais.',
    icone: <Building2 size={26} />,
  },
  investimentos: {
    titulo: 'Investimentos',
    texto: 'Carteira, rentabilidade, proventos e reserva de emergência no mesmo painel.',
    icone: <TrendingUp size={26} />,
  },
  grow_casa: {
    titulo: 'Casa',
    texto: 'Lista de compras, despensa, receitas e manutenções da casa — sem outro app.',
    icone: <Home size={26} />,
  },
  grow_estudos: {
    titulo: 'Estudos',
    texto: 'Matérias, revisões e horas de estudo acompanhadas junto do resto da sua rotina.',
    icone: <GraduationCap size={26} />,
  },
  vale_a_pena: {
    titulo: 'Vale a pena?',
    texto: 'O Oráculo cruza sua renda, seus gastos, o cartão e as metas e diz se a compra cabe, e como fazer caber.',
    icone: <Scale size={26} />,
  },
  grow_veiculos: {
    titulo: 'Veículos',
    texto: 'Os carros da família com cada manutenção: quanto custou, onde foi, em qual KM e quando é a próxima troca.',
    icone: <Car size={26} />,
  },
  grow_colecoes: {
    titulo: 'Coleções',
    texto: 'Viagens, filmes, séries e leituras — o que você quer fazer, guardado e organizado.',
    icone: <Plane size={26} />,
  },
};

/**
 * ⚠️ QUEM ESTÁ NO MODO GRÁTIS (ou sem plano) VÊ O PAYWALL COMPLETO, com a
 * compra ali mesmo — no app pela Google Play, no site pelo Stripe. Quem já
 * paga (upgrade), é vitalício ou Kit segue com o cartão simples, que leva à
 * /planos: lá é que estão a troca de plano, o portal do Stripe e o upgrade do
 * Kit, e comprar daqui criaria uma SEGUNDA assinatura em cima da atual.
 *
 * Exportada porque Investimentos e Open Finance têm tela de bloqueio própria
 * (não passam pelo GrowGate) e precisam da MESMA regra pra trocar pelo paywall.
 */
export function vePaywallCompleto(
  plano: string | null | undefined,
  vitalicio?: boolean | null,
  daLoja?: { loja: 'apple' | 'play' | null; fonte?: string | null },
) {
  if (vitalicio) return false;
  if (plano === 'gratis' || plano === 'inativo') return true;
  // Quem assina pela loja DESTE app (Básico/Premium) também vê o paywall: a
  // própria loja troca o plano — na Apple os 6 estão no MESMO grupo, na Play o
  // `usePlayCompra` manda `replacementMode` — sem criar 2ª assinatura. O
  // paywall já só oferece os planos acima do atual. Stripe, Kit e vitalício
  // seguem no cartão simples (relato do dono no TestFlight, 29/12/2026).
  return !!daLoja?.loja && daLoja.fonte === daLoja.loja && (plano === 'basico' || plano === 'premium');
}

/** `vePaywallCompleto` já com a loja do app e a fonte do plano do perfil. */
export function useVePaywallCompleto(): boolean {
  const { plano, isVitalicio, perfil } = useAuth();
  const loja = useLojaDoApp();
  return vePaywallCompleto(plano, isVitalicio, { loja, fonte: perfil?.plano_fonte });
}

export default function AbaBloqueada({ feature }: { feature: Feature }) {
  const router = useRouter();
  const { plano } = useAuth();
  const vePaywall = useVePaywallCompleto();
  const info = COPY[feature];
  const minimo = planoMinimo(feature);
  const nomePlano = PLANO_LABEL[minimo];
  // ⚠️ APP DE IPHONE SEM COMPRA PELA APPLE (build antigo): nada se vende
  // (lib/app-ios.ts) — nem paywall, nem botão pro /planos, nem "faça upgrade".
  // A aba só diz que não faz parte do plano. No build que vende (`useIosVende`)
  // é igual ao Android: paywall com a compra da loja ali mesmo.
  const ehIos = useEhAppIos();
  const iosVende = useIosVende();
  const semVenda = ehIos && !iosVende;

  // Plano atual já cobre o mínimo (aba presa por outra regra): o paywall não
  // teria plano acima pra oferecer — fica no cartão simples.
  const acimaDoAtual = !(plano in ORDEM_PLAY) || ORDEM_PLAY[plano as PlanoPlay] < (ORDEM_PLAY[minimo as PlanoPlay] ?? 99);
  if (!semVenda && vePaywall && acimaDoAtual) {
    return (
      <div className="py-2 sm:py-4">
        <PaywallPlanos
          feature={feature}
          chamada={CHAMADA[feature] ?? 'Tudo no automático com a Sora'}
          texto={info?.texto ?? 'Escolha um plano e destrave esta aba agora.'}
        />
      </div>
    );
  }

  return (
    // `min-h-[70vh]` centraliza sem depender do conteúdo da aba, que não existe.
    <div className="min-h-[70vh] flex items-center justify-center px-4 animate-[fade-in_400ms_ease-out_both]">
      {/* max-w-md é CONTEÚDO, não container: o layout do painel já centraliza. */}
      <div
        className="w-full max-w-md rounded-3xl border border-border/40 backdrop-blur-xl p-7 sm:p-8 text-center relative overflow-hidden"
        style={{ background: 'hsl(var(--bg-card) / 0.5)' }}
      >
        {/* Glow do design system do Grow — mesma receita dos cards de lá. */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(circle at top right, hsl(var(--primary) / 0.14) 0%, transparent 70%)' }}
        />

        <div className="relative">
          <span
            className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-4"
            style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 13%, transparent)', color: 'hsl(var(--primary))' }}
            aria-hidden
          >
            {info?.icone ?? <Lock size={26} />}
          </span>

          {/* Ícone + rótulo, nunca a cor sozinha. */}
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
            <Lock size={11} /> {semVenda ? 'Fora do seu plano' : <>Disponível no {nomePlano}</>}
          </p>

          <h1 className="text-2xl font-bold text-foreground tracking-tight leading-tight">
            {info?.titulo ?? 'Esta aba é de outro plano'}
          </h1>

          <p className="text-sm text-muted-foreground leading-relaxed mt-2.5">
            {semVenda
              ? 'Esta aba não faz parte do plano da sua conta.'
              : (info?.texto ?? `Faça upgrade pro plano ${nomePlano} pra desbloquear esta aba.`)}
          </p>

          {/* `intent=upgrade` faz o /planos abrir já com o card certo destacado,
              em vez de a pessoa ter de procurar qual plano resolve. */}
          {!semVenda && (
          <Link
            href={`/planos?intent=upgrade&plano=${minimo}&ciclo=mensal`}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 h-12 rounded-2xl text-white text-sm font-bold shadow-lg active:scale-[0.99] transition-transform"
            style={{ background: 'linear-gradient(135deg, hsl(var(--primary)), #3FA85A)', minHeight: 44 }}
          >
            Ver o plano {nomePlano}
          </Link>
          )}

          {/* Saída sempre visível: sem ela a aba bloqueada vira beco sem saída
              no mobile, onde não há sidebar à vista. */}
          <button
            type="button"
            onClick={() => router.back()}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 h-11 rounded-2xl text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
            style={{ minHeight: 44 }}
          >
            <ArrowLeft size={15} /> Voltar
          </button>
        </div>
      </div>
    </div>
  );
}
