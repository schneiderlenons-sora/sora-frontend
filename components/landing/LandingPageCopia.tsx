// CÓPIA CONGELADA da landing principal como estava em 09/12/2026 (pedido do
// dono, antes de mexer aos poucos na /). Serve de referência em /copia.
// ⚠️ Congela a ORDEM e QUAIS seções entram. As seções em si são as mesmas da
// /: mudar o texto ou o desenho de uma seção muda aqui também. Pra voltar uma
// versão inteira, o histórico do git é a cópia de verdade.
import LandingNav      from '@/components/landing/LandingNav';
import CupomFlutuante  from '@/components/landing/CupomFlutuante';
import Hero            from '@/components/landing/Hero';
import Problema        from '@/components/landing/Problema';
import Solucao         from '@/components/landing/Solucao';
import DashboardRelatorios from '@/components/landing/DashboardRelatorios';
import ControleCartoes  from '@/components/landing/ControleCartoes';
import FinancasChat    from '@/components/landing/FinancasChat';
import AgendaChat      from '@/components/landing/AgendaChat';
import GoogleAgendaShowcase from '@/components/landing/GoogleAgendaShowcase';
import HabitosSaude    from '@/components/landing/HabitosSaude';
import Showcase        from '@/components/landing/Showcase';
import ProdutividadeShowcase from '@/components/landing/ProdutividadeShowcase';
import DriveShowcase    from '@/components/landing/DriveShowcase';
import OpenFinance     from '@/components/landing/OpenFinance';
import PrevistosShowcase from '@/components/landing/PrevistosShowcase';
import InvestimentosShowcase from '@/components/landing/InvestimentosShowcase';
import NegociosShowcase from '@/components/landing/NegociosShowcase';
import AgentesShowcase   from '@/components/landing/AgentesShowcase';
import WrappedShowcase from '@/components/landing/WrappedShowcase';
import Personalizacao  from '@/components/landing/Personalizacao';
import MobileShowcase   from '@/components/landing/MobileShowcase';
import WidgetsShowcase from '@/components/landing/WidgetsShowcase';
import SoraLabs        from '@/components/landing/SoraLabs';
import SocialProof     from '@/components/landing/SocialProof';
import AssistentesShowcase from '@/components/landing/AssistentesShowcase';
import Pricing         from '@/components/landing/Pricing';
import CtaPlanos       from '@/components/landing/CtaPlanos';
import Faq             from '@/components/landing/Faq';
import CtaFinal        from '@/components/landing/CtaFinal';
import Footer          from '@/components/landing/Footer';
import ViewContentTracker from '@/components/analytics/ViewContentTracker';
// Composição compartilhada da landing (forsora.com e forsora.com/es). Os textos
// vêm dos catálogos messages/{pt,es}.json via next-intl. Todo texto é resolvido
// em componentes CLIENT (useTranslations) contra o provider de idioma mais
// próximo — no /es é o app/es/layout.tsx (força es), então não depende do
// layout raiz (que não re-renderiza na navegação client-side).
export default function LandingPageCopia({ esperaLista = false }: { esperaLista?: boolean }) {
  return (
    // Landing segue o tema escolhido (toggle na nav). bg/text theme-aware;
    // as seções já têm variantes light + dark:.
    <main className="bg-white text-zinc-900 dark:bg-[#0a0a0a] dark:text-white antialiased overflow-x-clip">
      <ViewContentTracker name="Landing cópia" />
      <LandingNav />
      <CupomFlutuante />
      <Hero />
      <Problema />
      <Solucao />
      {/* Vindas da /kit — logo depois de "Os três pilares conversam entre si":
          a Solução apresenta o produto em abstrato e estas duas mostram a tela
          de verdade, que é o passo natural de quem acabou de entender a ideia.
          Os MESMOS componentes rodam nas duas páginas (na /kit dentro do
          wrapper `.dark`), pra não existirem duas cópias do markup. */}
      <DashboardRelatorios />
      <ControleCartoes />
      {/* Um CTA fecha a dupla, em vez de um botão dentro de cada seção: duas
          chamadas a uma rolagem de distância competem entre si. */}
      <CtaPlanos fraseKey="verPlanos" />
      <FinancasChat />
      <OpenFinance />
      <PrevistosShowcase />
      {/* Investimentos fecha o bloco financeiro (Open Finance → Previstos →
          patrimônio): o visitante já viu entradas, contas e previsão; aqui a
          Sora soma o que ele tem investido e busca a cotação sozinha. O CTA
          encerra o bloco de dinheiro antes de a landing pivotar pro lado
          Grow/produtividade (Agenda, hábitos). */}
      <InvestimentosShowcase />
      <CtaPlanos fraseKey="investimentos" />
      <AgendaChat />
      <GoogleAgendaShowcase />
      <HabitosSaude />
      <AgentesShowcase />
      <AssistentesShowcase />
      <CtaPlanos fraseKey="comecarAgora" />
      {/* Seções com imagens/descrição (Clareza total → Wrapped) ANTES de Recursos */}
      <Showcase />
      <WrappedShowcase />
      <CtaPlanos fraseKey="queroWrapped" />
      {/* Negócios vem logo após o bloco Wrapped/Gestão Compartilhada (decisão
          do dono): o visitante já viu o lado pessoal/compartilhado; aqui a
          Sora mostra que também cuida do negócio. CTA próprio em seguida. */}
      <NegociosShowcase />
      <CtaPlanos fraseKey="negocios" />
      <ProdutividadeShowcase />
      <DriveShowcase />
      {/* Só onde se vende assinatura: vitalício e Kit não têm widgets */}
      <WidgetsShowcase />
      <SocialProof />
      <CtaPlanos fraseKey="queroParticipar" />
      <Personalizacao />
      <MobileShowcase />
      <SoraLabs />
      <Pricing vitalicio={false} esperaLista={esperaLista} />
      <Faq />
      <CtaFinal />
      <Footer />
    </main>
  );
}
