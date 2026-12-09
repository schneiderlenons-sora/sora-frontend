// /sora: versão ENXUTA da landing principal, pra comparar com a / (pedido do
// dono, 09/12/2026). Mesma oferta, menos rolagem: ~33 seções viram ~15.
//   - Abre pelo dinheiro no WhatsApp (o que diferencia a Sora); o resto é bônus.
//   - Prova social logo depois do topo, com número CONFERIDO no banco
//     (nada de "12k usuários": em 09/12 eram 492 contas e 84 mil lançamentos).
//   - Seções do dinheiro e da vida viram dois blocos com abas.
//   - Recursos extras viram uma grade; Negócios, uma faixa que abre a seção.
//   - Paleta só clara no tema claro: os mockups que eram escuros em qualquer
//     tema recebem `claro` (investimentos, negócios, fechamento, produtividade).
// ⚠️ Fora da busca (noindex) enquanto a / for a oficial: é o mesmo conteúdo.
import type { Metadata } from 'next';

import LandingNav from '@/components/landing/LandingNav';
import CupomFlutuante from '@/components/landing/CupomFlutuante';
import Hero from '@/components/landing/Hero';
import SocialProof from '@/components/landing/SocialProof';
import Problema from '@/components/landing/Problema';
import DashboardRelatorios from '@/components/landing/DashboardRelatorios';
import CtaPlanos from '@/components/landing/CtaPlanos';
import ControleCartoes from '@/components/landing/ControleCartoes';
import PrevistosShowcase from '@/components/landing/PrevistosShowcase';
import OpenFinance from '@/components/landing/OpenFinance';
import InvestimentosShowcase from '@/components/landing/InvestimentosShowcase';
import AgendaChat from '@/components/landing/AgendaChat';
import HabitosSaude from '@/components/landing/HabitosSaude';
import ProdutividadeShowcase from '@/components/landing/ProdutividadeShowcase';
import DriveShowcase from '@/components/landing/DriveShowcase';
import Pricing from '@/components/landing/Pricing';
import Faq from '@/components/landing/Faq';
import CtaFinal from '@/components/landing/CtaFinal';
import Footer from '@/components/landing/Footer';
import ViewContentTracker from '@/components/analytics/ViewContentTracker';
import PassosSora from '@/components/landing/sora/PassosSora';
import BlocoAbas from '@/components/landing/sora/BlocoAbas';
import ExtrasSora from '@/components/landing/sora/ExtrasSora';
import FaixaNegocios from '@/components/landing/sora/FaixaNegocios';

export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Sora — Seu dinheiro organizado pelo WhatsApp',
  description: 'Mande um áudio e a Sora lança, categoriza e avisa antes de vencer. Com Open Finance, cartões, contas, agenda e hábitos no mesmo lugar.',
  robots: { index: false, follow: true },
};

const HERO = {
  badge: 'Assistente financeira no WhatsApp',
  tituloParte1: 'Mande um áudio.',
  tituloDestaque: 'A Sora organiza',
  tituloParte2: 'seu dinheiro.',
  subheadInicio: 'Gastos, cartões e contas pelo WhatsApp, com o seu banco lançando sozinho.',
  subheadDestaque: 'E ainda agenda, hábitos e tarefas',
  subheadFim: ' no mesmo lugar.',
};

export default function SoraPage() {
  return (
    <main className="bg-white text-zinc-900 dark:bg-[#0a0a0a] dark:text-white antialiased overflow-x-clip">
      <ViewContentTracker name="Landing /sora" />
      <LandingNav />
      <CupomFlutuante />
      <Hero textos={HERO} />
      <SocialProof compacto metricas={[]}
        titulo={['Quem usa', 'não volta pra planilha.']}
        sub="Mais de 80 mil lançamentos já foram organizados pela Sora." />
      <Problema />
      <PassosSora />
      <DashboardRelatorios />
      <CtaPlanos fraseKey="verPlanos" />

      <BlocoAbas id="dinheiro" titulo="Seu dinheiro inteiro, num lugar só."
        sub="Cartões, contas do mês, bancos e investimentos. Toque em cada um pra ver como fica."
        abas={[
          { rotulo: 'Cartões', icone: 'CreditCard', conteudo: <ControleCartoes /> },
          { rotulo: 'Contas do mês', icone: 'CalendarClock', conteudo: <PrevistosShowcase /> },
          { rotulo: 'Seu banco', icone: 'Landmark', conteudo: <OpenFinance /> },
          { rotulo: 'Investimentos', icone: 'LineChart', conteudo: <InvestimentosShowcase claro /> },
        ]} />

      <BlocoAbas id="vida" titulo="E o resto da sua vida também."
        sub="A mesma conversa no WhatsApp cuida da agenda, dos hábitos, das tarefas e dos documentos."
        abas={[
          { rotulo: 'Agenda', icone: 'CalendarDays', conteudo: <AgendaChat /> },
          { rotulo: 'Hábitos e saúde', icone: 'HeartPulse', conteudo: <HabitosSaude /> },
          { rotulo: 'Tarefas e notas', icone: 'ListTodo', conteudo: <ProdutividadeShowcase onLight /> },
          { rotulo: 'Documentos', icone: 'FolderOpen', conteudo: <DriveShowcase /> },
        ]} />
      <CtaPlanos fraseKey="comecarAgora" />

      <ExtrasSora />
      <FaixaNegocios />
      <Pricing vitalicio={false} resumo={8} />
      <Faq />
      <CtaFinal claro />
      <Footer />
    </main>
  );
}
