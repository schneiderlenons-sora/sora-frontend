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
import PrevistosAnimado from '@/components/landing/PrevistosAnimado';
import CompartilhadaResumo from '@/components/landing/CompartilhadaResumo';
import InvestimentosShowcase from '@/components/landing/InvestimentosShowcase';
import ConsultorShowcase from '@/components/landing/ConsultorShowcase';
import ValeAPenaDemo   from '@/components/landing/ValeAPenaDemo';
import FaixaNegocios from '@/components/landing/sora/FaixaNegocios';
import WrappedShowcase from '@/components/landing/WrappedShowcase';
import Personalizacao  from '@/components/landing/Personalizacao';
import MobileShowcase   from '@/components/landing/MobileShowcase';
import WidgetsShowcase from '@/components/landing/WidgetsShowcase';
import SoraLabs        from '@/components/landing/SoraLabs';
import SocialProof     from '@/components/landing/SocialProof';
import AssistentesShowcase from '@/components/landing/AssistentesShowcase';
import AgentesShowcase from '@/components/landing/AgentesShowcase';
import BlocoAbas from '@/components/landing/sora/BlocoAbas';
import Pricing         from '@/components/landing/Pricing';
import CtaPlanos       from '@/components/landing/CtaPlanos';
import Faq             from '@/components/landing/Faq';
import CtaFinal        from '@/components/landing/CtaFinal';
import Footer          from '@/components/landing/Footer';
import ViewContentTracker from '@/components/analytics/ViewContentTracker';
export default function LandingPrincipal() {
  const esperaLista = false;
  return (
    // Landing segue o tema escolhido (toggle na nav). bg/text theme-aware;
    // as seções já têm variantes light + dark:.
    <main className="bg-white text-zinc-900 dark:bg-[#0a0a0a] dark:text-white antialiased overflow-x-clip">
      <ViewContentTracker name="Landing principal" />
      <LandingNav />
      <CupomFlutuante />
      <Hero />
      <Problema />
      <Solucao pilaresKey="pilaresPrincipal" />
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
      <PrevistosAnimado />
      {/* Investimentos fecha o bloco financeiro (Open Finance → Previstos →
          patrimônio): o visitante já viu entradas, contas e previsão; aqui a
          Sora soma o que ele tem investido e busca a cotação sozinha. O CTA
          encerra o bloco de dinheiro antes de a landing pivotar pro lado
          Grow/produtividade (Agenda, hábitos). */}
      <InvestimentosShowcase />
      <CtaPlanos fraseKey="investimentos" />
      {/* Consultor e Vale a pena (22/12): depois do bloco de dinheiro, a Sora
          deixa de só mostrar e passa a aconselhar. CTA próprio antes de a
          landing pivotar pro lado Grow (Agenda). */}
      <ConsultorShowcase />
      <ValeAPenaDemo />
      <CtaPlanos frase="Quero decidir com a Sora" />
      <AgendaChat />
      <GoogleAgendaShowcase />
      <HabitosSaude />
      <CtaPlanos fraseKey="habitos" />
      <AssistentesShowcase paragrafoKey="paragrafoEspecializada" />
      <CtaPlanos fraseKey="comecarAgora" />
      {/* Seções com imagens/descrição (Clareza total → Wrapped) ANTES de Recursos */}
      <Showcase semCompartilhada limitesAnimado />
      <CompartilhadaResumo />
      {/* Negócios vem logo após o bloco Wrapped/Gestão Compartilhada (decisão
          do dono): o visitante já viu o lado pessoal/compartilhado; aqui a
          Sora mostra que também cuida do negócio. CTA próprio em seguida. */}
      {/* Faixa fechada (a mesma da /sora): Negócios é outro público, abre só pra quem tocar */}
      <FaixaNegocios />
      <ProdutividadeShowcase />
      <DriveShowcase />
      <CtaPlanos fraseKey="drive" />
      {/* Só onde se vende assinatura: vitalício e Kit não têm widgets */}
      <WidgetsShowcase todosDisponiveis />
      <SocialProof />
      <CtaPlanos fraseKey="queroParticipar" />
      <Pricing vitalicio={false} esperaLista={esperaLista} />
      {/* Wrapped, Agentes e Sora Labs viraram um bloco só, com abas, depois
          dos planos (pedido do dono, 09/12): são extras, não o motivo de assinar. */}
      <BlocoAbas id="mais" titulo="E ainda tem mais."
        sub="Seu mês resumido num story, agentes que avisam antes de virar problema e conteúdo novo todo mês no Sora Labs."
        abas={[
          { rotulo: 'Sora Wrapped', icone: 'Sparkles', conteudo: <WrappedShowcase /> },
          { rotulo: 'Agentes', icone: 'Bot', conteudo: <AgentesShowcase /> },
          { rotulo: 'Sora Labs', icone: 'FlaskConical', conteudo: <SoraLabs /> },
        ]} />
      {/* Depois dos planos (pedido do dono, 09/12): quem já viu o preço vê o capricho */}
      <Personalizacao />
      <MobileShowcase />
      <Faq />
      <CtaFinal />
      <Footer />
    </main>
  );
}
