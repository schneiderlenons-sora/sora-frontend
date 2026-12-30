'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, BarChart2, Landmark, CreditCard,
  Tag, Target, TrendingUp, Settings, LogOut, Menu, X, Users, ArrowLeftRight,
  Flag, Download, Receipt, Briefcase, Trophy, Dumbbell,
  Heart, ListChecks, Home as HomeIcon, Activity, GraduationCap, Sparkles, Zap,
  MessageCircle, HelpCircle, CalendarDays, ChevronDown, Lock,
  Beaker, ArrowLeft, Wallet, Check, Gift,
  Plane, Clapperboard, BookOpen, Bug, Shield, Building2, Car,
  Percent, CalendarRange, FolderLock, CalendarClock,
  Palette, Lightbulb, Share2, Megaphone, Bot, LayoutGrid, MessagesSquare, Scale,
  // Painel Negócios (resolvidos por nome a partir de lib/negocios-nav)
  HandCoins, FileBarChart, ShoppingCart, Package, Boxes, Truck,
  IdCard, Plug, CheckCheck, Store, KeyRound,
} from 'lucide-react';
import { gruposPara, rotaAtiva, rotasNavegaveis } from '@/lib/negocios-nav';
import { NAV_TOPO, GRUPOS, SECOES, type ItemNav, type SubgrupoNav } from '@/lib/sidebar-nav';
import { useEmpresa } from '@/components/negocios/EmpresaContext';
import EmpresaAvatar from '@/components/negocios/EmpresaAvatar';
import { isAdminEmail } from '@/lib/admin';
import { podeVerIaConectada } from '@/lib/ia-conectada';
import { podeVerWidgets } from '@/lib/widgets';
import { useAdminPendencias } from '@/lib/useAdminPendencias';
import AvatarMembro from '@/components/ui/AvatarMembro';
import { useEffect, useMemo, useState } from 'react';
import { useApi } from '@/lib/useApi';
import { api } from '@/lib/api';
import { useTheme } from 'next-themes';
import { useAuth } from '@/contexts/AuthContext';
import { prefetchRota, prefetchTopTabs, aquecerAbasNoOcioso, aquecerDadosDoMenu } from '@/lib/prefetch';
import { useSWRConfig } from 'swr';
import { usePwa } from '@/components/pwa/InstallPwa';
import { useEhAndroid, useEhAppIos, useIosVende } from '@/lib/useOrigem';
import { rotaDeVendaNoAppIos } from '@/lib/app-ios';
import type { Feature } from '@/lib/plans';

type NavItem = {
  href:    string;
  label:   string;
  icon:    any;
  gate?:   Feature;             // feature requerida (Finance)
  badge?:  'Básico' | 'Premium' | 'Platinum'; // rótulo quando bloqueado por plano
  adminOnly?: boolean;          // só aparece pro admin (ex.: features em rollout)
  nota?:   string;              // mini texto abaixo do nome (ex.: status)
};

// ⚠️ O catálogo da navegação mora em `lib/sidebar-nav.ts` — grupos, subgrupos
// e o tom de cada seção. Aqui fica só o desenho. Antes as listas viviam neste
// arquivo e qualquer mexida na navegação obrigava a abrir o componente inteiro.

// ── Sora Labs (painel separado) — âncoras pras fileiras do /labs ─────
// ⚠️ Só categoria que já tem curso pronto: a /labs não mostra as outras.
const NAV_LABS: NavItem[] = [
  { href: '/labs#financas',       label: 'Finanças',     icon: Wallet },
];

const PLANO_BADGE: Record<string, string> = {
  basico:  'bg-white text-emerald-700',
  premium: 'bg-white text-blue-700',
  black:   'bg-zinc-900 text-white',
  inativo: 'bg-white text-emerald-800',
};

// Sidebar segue a cor temática escolhida (--primary)
const SIDEBAR_BG_LIGHT = 'linear-gradient(180deg, hsl(var(--primary)) 0%, color-mix(in srgb, hsl(var(--primary)) 82%, #000) 100%)';
const SIDEBAR_BG_DARK  = 'linear-gradient(180deg, color-mix(in srgb, hsl(var(--primary)) 86%, #000) 0%, color-mix(in srgb, hsl(var(--primary)) 68%, #000) 100%)';
const SIDEBAR_BG_BLACK = '#000000';

// Ícones do painel Negócios, resolvidos pelo NOME que vem de lib/negocios-nav.
// O catálogo de rotas fica livre de import de componente e pode ser lido no
// servidor (prefetch, testes) sem arrastar a árvore do lucide junto.
// ⚠️ FLAG DE MÓDULO, não estado do componente.
//
// Cada aba tem o SEU layout.tsx montando o próprio DashboardLayout, então a
// Sidebar é DESMONTADA E REMONTADA a cada troca de aba — e o efeito de
// aquecimento abaixo re-executava toda vez, disparando ~38 router.prefetch()
// mais 3 prefetch de dados. São ~41 requisições por clique, competindo com a
// navegação que o usuário acabou de pedir pelas 6 conexões que o browser abre
// por host: o app enfileirava a própria navegação atrás do próprio prefetch.
//
// `useRef`/`useState` não resolvem — morrem junto com o componente. A flag
// precisa viver no MÓDULO, que sobrevive enquanto a aba do browser existir.
//
// Guardada POR TELEFONE: trocar de conta (ou de grupo) reaquece, porque as
// rotas visíveis e os dados são outros.
let jaAqueceu: string | null = null;
// Mesma ideia, pras abas que NÃO são essenciais: aquecidas só quando o menu
// lateral abre no celular (ver o efeito `aquecerResto`).
let jaAqueceuResto: string | null = null;
// E pros DADOS das abas (não as rotas) — ver `aquecerAbasNoOcioso`.
let jaAqueceuDados: string | null = null;
// E pros DADOS das abas do MENU (Grow, Gestão compartilhada) — ver
// `aquecerDadosDoMenu`.
let jaAqueceuDadosMenu: string | null = null;

// ⚠️ AQUECIMENTO SOB DEMANDA (out/2026) — medido no Fluid Active CPU da Vercel,
// que estourou o plano Hobby. Aquecer TODAS as abas a cada abertura do painel
// custava ~76 execuções no servidor (38 abas × 2 pedidos que o Next faz por
// aba) e era ~37% de todo o processamento do site: as ~30 abas que quase
// ninguém abre tinham TODAS o mesmo número de chamadas (138 a 202 em 12h) —
// assinatura de aquecimento, não de uso.
//
// Agora: no ocioso, só as ESSENCIAIS (barra de baixo + as mais usadas). O
// resto aquece quando o MENU LATERAL ABRE no celular — a pessoa está prestes a
// escolher uma, e o tempo até o toque basta pra aba chegar. No computador o
// item já aquece ao passar o mouse (`onMouseEnter`). Quem nunca abre o menu
// não paga nada.
const ROTAS_ESSENCIAIS = new Set([
  '/dashboard', '/transacoes', '/relatorios',          // barra de baixo
  '/cartao-de-credito', '/contas-bancarias', '/previstos',
]);

type IconeLucide = React.ComponentType<{ size?: number; className?: string }>;
// Ícones da navegação do app, resolvidos pelo NOME vindo de lib/sidebar-nav.
const ICONES_APP: Record<string, IconeLucide> = {
  LayoutDashboard, Briefcase, ArrowLeftRight, Landmark, CreditCard, Building2,
  Receipt, Flag, Target, BarChart2, Tag, TrendingUp, Percent, ListChecks,
  CalendarDays, GraduationCap, Activity, Heart, Home: HomeIcon, Plane, Car,
  Clapperboard, BookOpen, Users, Zap, Bug, Palette, Gift, Lightbulb, Share2,
  Megaphone, Shield, CalendarClock, Sparkles, MessageCircle, Bot, LayoutGrid, Trophy, MessagesSquare, Scale, Dumbbell,
};

const ICONES_NEGOCIOS: Record<string, IconeLucide> = {
  LayoutDashboard, Sparkles, ArrowLeftRight, Receipt, HandCoins, FileBarChart,
  TrendingUp, ShoppingCart, Package, Boxes, Users, Truck, IdCard, Plug, CheckCheck,
  KeyRound,
};

// Opção do dropdown de troca de painel (Sora / Sora Negócios / Sora Labs).
function PainelOpcao({ ativo, titulo, sub, onClick, logo, icon: Icon }:
  { ativo: boolean; titulo: string; sub: string; onClick: () => void; logo?: boolean; icon?: any }) {
  return (
    <button onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${ativo ? 'bg-primary/10' : 'hover:bg-muted/70'}`}>
      {logo ? (
        <img src="/brands/sora.png" alt="" width={28} height={28} className="w-7 h-7 rounded-lg flex-shrink-0 shadow-sm" draggable={false} />
      ) : (
        <span className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 bg-primary/15">
          {Icon && <Icon size={15} className="text-primary" />}
        </span>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground leading-tight truncate">{titulo}</p>
        <p className="text-[11px] text-muted-foreground leading-tight truncate">{sub}</p>
      </div>
      {ativo && <Check size={15} className="text-primary flex-shrink-0" />}
    </button>
  );
}

export default function Sidebar({ mobileOpen = false, onMobileClose }: { mobileOpen?: boolean; onMobileClose?: () => void } = {}) {
  const pathname = usePathname();
  const router = useRouter();
  // O aquecimento de dados grava no cache DO APP (localStorageProvider), nunca
  // no padrão do SWR — ver o porquê em lib/prefetch.ts.
  const { cache: swrCache, mutate: swrMutate } = useSWRConfig();
  const cacheSWR = { cache: swrCache, mutate: swrMutate };
  const { perfil, phone, signOut, podeUsar, temNegocios, temAcessoGrow, trialAtivo, diasTrialRestantes } = useAuth();
  const ehAdmin = isAdminEmail(perfil?.email);
  // Item de teste fechado (`teste` em lib/sidebar-nav): some pra quem não está
  // na lista — nem cadeado, nem "em breve", nem aquecimento da rota.
  const veIaConectada = podeVerIaConectada(perfil?.email);
  const veWidgets = podeVerWidgets(perfil?.email);
  const foraDoTeste = (i: ItemNav) => (i.teste === 'ia_conectada' && !veIaConectada) || (i.teste === 'widgets' && !veWidgets);
  const itemVisivel = (i: ItemNav) => !(i.semAndroid && ehAndroid) && !foraDoTeste(i);
  // Cliente respondeu chamado e o admin não abriu (só consulta pra admin).
  const { respostas: adminRespostas } = useAdminPendencias();
  // Conformidade com a política do Play Console — ver `semAndroid` em
  // `lib/sidebar-nav.ts`. Começa `false` e só vira `true` depois de montar
  // (evita hydration mismatch), então o pior caso é a Saúde piscar por um
  // frame no app; o guard da rota é quem realmente fecha a porta.
  const ehAndroid = useEhAndroid();

  // Aquece TODAS as abas principais no tempo ocioso → clicar em qualquer uma
  // (inclusive no mobile, onde não há hover) já é instantâneo, porque a rota
  // (RSC + chunk) já foi baixada. Não compete com o LCP do dashboard (roda no
  // ocioso, low-priority) e o recharts é dynamic → não vem no chunk da rota.
  // Todas as abas do app pessoal, na ORDEM do menu (o topo aquece primeiro).
  const todasAsRotas = useMemo(() => Array.from(new Set([
    ...NAV_TOPO.map((i) => i.href),
    ...GRUPOS.flatMap((g) => g.subgrupos.flatMap((sg) => sg.itens
      .filter((i) => !foraDoTeste(i)).map((i) => i.href))),
    // ⚠️ As SEÇÕES do fim do menu (Gestão compartilhada) não entravam: a 1ª
    // visita à /comunidade baixava a rota inteira na hora do toque (~0,7 s
    // medido). As de `externa` (com ?aba=) já vêm pela rota-base, abaixo.
    ...SECOES.flatMap((sg) => sg.itens.filter((i) => !i.externa).map((i) => i.href)),
    '/wrapped', '/ajuda', '/central-sora', '/planos', '/configuracoes', '/agentes', '/grow/dados',
  // eslint-disable-next-line react-hooks/exhaustive-deps -- foraDoTeste só depende destes dois
  ])), [veIaConectada, veWidgets]);

  useEffect(() => {
    if (!phone) return;
    if (jaAqueceu === phone) return;   // já aqueceu nesta sessão
    // Só as essenciais (ver ROTAS_ESSENCIAIS): o resto espera o menu abrir.
    const rotas = todasAsRotas.filter((r) => ROTAS_ESSENCIAIS.has(r));
    // ⚠️ EM LOTES, NÃO DE UMA VEZ — e isto veio de medição, não de teoria.
    //
    // `rotas.forEach(router.prefetch)` disparava as 31 rotas no mesmo instante.
    // Medido num celular emulado (CPU 4×): o Next pede CADA rota DUAS vezes, o
    // que dá **61 requisições**, com picos de 18 abertas na mesma janela de
    // 300ms. O navegador só mantém 6 conexões por host — todo o resto vira
    // FILA, e é a fila que fazia chamadas de 200ms aparecerem como 1s, 2,3s.
    //
    // ⚠️ E `requestIdleCallback` NÃO PROTEGIA: ele significa "CPU ociosa", não
    // "rede ociosa". Ele disparava em ~1730ms enquanto as chamadas de dado do
    // próprio dashboard saíam em ~2330ms — ou seja, o aquecimento competia de
    // frente com o conteúdo que a pessoa está esperando ver. Era o app
    // atrasando a si mesmo.
    //
    // Agora: espera a página carregar, e vai de 4 em 4. As 31 rotas se espalham
    // por ~2s de tempo ocioso em vez de um pico — o aquecimento continua
    // existindo (clicar numa aba segue instantâneo), mas deixa de disputar a
    // fila com o que está na tela.
    const LOTE = 4;
    const timers: number[] = [];
    let cancelado = false;

    const warm = () => {
      // ⚠️ A FLAG É MARCADA AQUI DENTRO, não na entrada do efeito. Se o
      // componente desmontar antes de o navegador ficar ocioso, o cleanup
      // cancela o callback e NADA foi aquecido — marcar antes deixaria o
      // app sem prefetch nenhum pelo resto da sessão.
      if (cancelado) return;
      if (jaAqueceu === phone) return;
      jaAqueceu = phone;

      // Dados primeiro: são as 3 chamadas que TODAS as abas compartilham
      // (wallets, categorias, resumo) e o dashboard já as pediu — com as chaves
      // de `lib/chaves-swr.ts` isto custa ZERO requisição extra.
      prefetchTopTabs(phone, cacheSWR);

      for (let i = 0; i < rotas.length; i += LOTE) {
        const fatia = rotas.slice(i, i + LOTE);
        timers.push(window.setTimeout(() => {
          if (cancelado) return;
          fatia.forEach((r) => router.prefetch(r));
        }, (i / LOTE) * 300));
      }
    };

    // Só depois do `load`: antes disso a rede está ocupada com o que a pessoa
    // veio ver. Se a página já carregou, cai no ocioso normalmente.
    // ⚠️ O handle do `requestIdleCallback` vive num pool de ids SEPARADO do
    // `setTimeout`. Guardá-lo junto e cancelar tudo com `clearTimeout` podia
    // matar um timer alheio que por acaso tivesse o mesmo número — por isso ele
    // fica à parte, com o cancelador certo. O `cancelado` acima é a rede de
    // segurança que torna o cancelamento correto de qualquer forma.
    let ocioso: number | null = null;
    const agendar = () => {
      const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void) => number);
      if (ric) ocioso = ric(warm);
      else timers.push(window.setTimeout(warm, 1500));
    };
    if (document.readyState === 'complete') agendar();
    else window.addEventListener('load', agendar, { once: true });

    return () => {
      cancelado = true;
      window.removeEventListener('load', agendar);
      timers.forEach((t) => clearTimeout(t));
      const cic = (window as any).cancelIdleCallback as undefined | ((h: number) => void);
      if (ocioso !== null && cic) cic(ocioso);
    };
  }, [phone, router, todasAsRotas]);
  // ── Aquece os DADOS das abas que abrem sem dado do servidor (nov/2026) ────
  //
  // Sem isto, a 1ª visita a Cartões, Previstos e Relatórios cobria a tela com a
  // baleia por ~1 s no celular (não há hover pra disparar `prefetchRota`). Uma
  // vez por sessão e por telefone, só no app pessoal, com lotes pequenos (ver
  // `aquecerAbasNoOcioso`). Grow e Gestão compartilhada aquecem quando o MENU
  // abre (efeito mais abaixo), não aqui.
  //
  // ⚠️ NÃO ESPERA O `load` (nov/2026). Em produção o `load` sai tarde (scripts
  // de terceiros), e o aquecimento só começava aos ~7 s — a fatura seguinte
  // ainda estava no ar quando a pessoa abria Cartões (medido). Agora: ocioso
  // com prazo máximo de 1,5 s. Estas chamadas vão pro backend (outro host que
  // as rotas), então não disputam a fila do HTML/JS da página.
  const podeInvestimentos = podeUsar('investimentos');
  const perfilPronto = !!perfil;
  useEffect(() => {
    if (!phone || !perfilPronto) return;   // sem perfil, o plano (e o acesso a Investimentos) ainda é desconhecido
    if (jaAqueceuDados === phone) return;
    if (pathname?.startsWith('/negocios') || pathname?.startsWith('/labs')) return;
    let ocioso: number | null = null;
    const iniciar = () => {
      // Marcada só quando começa de fato: se a Sidebar desmontar antes, a
      // próxima montagem ainda aquece.
      if (jaAqueceuDados === phone) return;
      jaAqueceuDados = phone;
      aquecerAbasNoOcioso(phone, cacheSWR, { investimentos: podeInvestimentos });
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (h: number) => void;
    };
    let reserva: number | null = null;
    if (w.requestIdleCallback) ocioso = w.requestIdleCallback(iniciar, { timeout: 1500 });
    else reserva = window.setTimeout(iniciar, 1500);
    return () => {
      if (ocioso !== null && w.cancelIdleCallback) w.cancelIdleCallback(ocioso);
      if (reserva !== null) clearTimeout(reserva);
      // ⚠️ NÃO cancela os lotes já agendados: trocar de aba logo depois de
      // entrar remonta partes da tela, e cortar o aquecimento ali deixaria
      // justamente as abas seguintes frias. A flag já marcou a sessão.
    };
    // `cacheSWR` é recriado a cada render (objeto literal), mas cache/mutate
    // são estáveis — depender dele reexecutaria o efeito à toa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, pathname, podeInvestimentos, perfilPronto]);

  // Open Finance: a aba aparece pra TODOS. Quem está na allowlist (config no
  // back) vê o fluxo real da Polp; o resto vê o aviso "Em atualização" na página.
  // Drawer mobile agora é CONTROLADO pelo DashboardLayout (aberto pelo perfil do
  // BottomNav) — mantém `setOpen(false)` como fechar-mobile.
  const open = mobileOpen;
  const setOpen = (_v: boolean) => { if (!_v) onMobileClose?.(); };

  // ── Aquece o RESTO das abas quando o menu abre no celular ─────────────────
  // (o porquê está em ROTAS_ESSENCIAIS). Uma vez por sessão e por telefone,
  // com a mesma flag de MÓDULO do aquecimento principal — a Sidebar pode
  // remontar, a flag não. Lotes curtos: aqui não há conteúdo da página
  // disputando a rede, e o topo do menu (o que a pessoa vê primeiro) vai antes.
  useEffect(() => {
    if (!open || !phone) return;
    if (jaAqueceuResto === phone) return;
    // O menu do painel Negócios/Labs é outro: aquecer o app pessoal ali seria
    // gasto sem uso.
    if (pathname?.startsWith('/negocios') || pathname?.startsWith('/labs')) return;
    jaAqueceuResto = phone;
    const resto = todasAsRotas.filter((r) => !ROTAS_ESSENCIAIS.has(r));
    const LOTE = 6;
    const timers: number[] = [];
    for (let i = 0; i < resto.length; i += LOTE) {
      const fatia = resto.slice(i, i + LOTE);
      timers.push(window.setTimeout(() => fatia.forEach((r) => router.prefetch(r)), (i / LOTE) * 150));
    }
    // ⚠️ SEM cancelar no cleanup: fechar o menu antes do último lote não é
    // motivo pra deixar metade das abas fria — e a flag já marcou a sessão.
  }, [open, phone, pathname, router, todasAsRotas]);

  // Aba trancada pelo plano? É a MESMA regra do cadeado do item — `navLink`
  // usa esta função, e o aquecimento do menu também, pra nunca buscar dado de
  // aba trancada (a rota responderia 403 e seria gasto puro).
  const itemTrancado = (gate: Feature | undefined, grow: boolean) => {
    const growLocked = grow && !temAcessoGrow;
    // ⚠️ Negócios NÃO passa por `podeUsar`: o gate dele soma o direito adquirido
    // e o vitalício (temNegocios). Usar podeUsar aqui trancaria a aba de quem já
    // a usa — o item sumiria da barra do dia pra noite.
    const gateLocked = gate === 'negocios' ? !temNegocios : gate ? !podeUsar(gate) : false;
    return growLocked || gateLocked;
  };
  const grupoAtivoId = perfil?.grupo_ativo?.id ?? null;

  // ── Aquece os DADOS das abas do menu quando ele abre no celular (nov/2026) ─
  // Grow e Gestão compartilhada são só cliente: sem isto, a 1ª visita a cada
  // uma esperava o backend com o esqueleto na frente (1,4–1,9 s medidos com o
  // backend já em Ohio). Uma vez por sessão e por telefone, só aba LIBERADA
  // (`itemTrancado`), e `aquecer` pula o que o aparelho já tem guardado — da
  // 2ª sessão em diante isto quase não sai do aparelho. Detalhes em
  // `aquecerDadosDoMenu` (lib/prefetch.ts).
  useEffect(() => {
    if (!open || !phone || !perfilPronto) return;   // sem perfil, o plano (e os cadeados) ainda é desconhecido
    if (jaAqueceuDadosMenu === phone) return;
    if (pathname?.startsWith('/negocios') || pathname?.startsWith('/labs')) return;
    jaAqueceuDadosMenu = phone;
    // Na ORDEM do menu: o que aparece primeiro aquece primeiro.
    const liberadas = [
      ...GRUPOS.flatMap((g) => g.subgrupos.flatMap((sg) => sg.itens
        .filter((i) => itemVisivel(i) && !i.breve && !i.externa && !itemTrancado(i.gate, !!g.grow))
        .map((i) => i.href))),
      ...SECOES.flatMap((sg) => sg.itens
        .filter((i) => !i.breve && !i.externa && !itemTrancado(i.gate, false))
        .map((i) => i.href)),
    ];
    aquecerDadosDoMenu(phone, cacheSWR, liberadas, { grupoAtivoId });
    // ⚠️ Sem cancelar no cleanup — mesma razão do aquecimento das rotas acima.
    // `cacheSWR`/`itemTrancado` são recriados a cada render; cache/mutate e os
    // dados do plano que eles leem já estão nas dependências (perfilPronto).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, phone, perfilPronto, pathname, ehAndroid, grupoAtivoId]);

  // ── Respostas do suporte que a pessoa ainda não leu ───────────────────────
  //
  // ⚠️ UMA chamada, e barata: a rota devolve só o resumo dos chamados DESTA
  // pessoa (a maioria tem zero). `revalidateOnFocus` fica ligado de propósito —
  // é justamente ao voltar pro app que faz sentido descobrir que o suporte
  // respondeu. A chave é canônica, então a tela de chamados reaproveita.
  //
  // ⚠️ Falha silenciosa: sem resposta, o badge simplesmente não aparece. Um
  // erro aqui não pode quebrar a navegação inteira por causa de um contador.
  const { data: chamadosData } = useApi(
    phone ? `d:chamados:${phone}` : null,
    () => api.bug.meusChamados(),
    // `portao: false`: é um selo da barra, não o conteúdo da tela. Sem isto,
    // na 1ª abertura do app esta consulta sozinha cobria QUALQUER aba com a
    // baleia até responder (medido, nov/2026).
    { refreshInterval: 120_000, portao: false },
  );
  const chamadosNaoLidos = useMemo(
    () => ((chamadosData as any)?.chamados || [])
      .reduce((s: number, c: any) => s + (Number(c.nao_lidas) || 0), 0),
    [chamadosData],
  );

  // ⚠️ O DRAWER IGNORA TOQUE ENQUANTO ESTÁ ABRINDO — "clique fantasma".
  //
  // MEDIDO: o botão "Menu" da barra inferior fica em y=813 numa tela de 844px,
  // e o botão **"Sair"** deste drawer ocupa y=789–828. É o MESMO ponto da tela.
  // A barra age no `pointerup` (foi assim que se corrigiu o "menu precisa de 3
  // toques"), então o drawer abre com o dedo ainda pousado ali — e o `click`
  // que o navegador sintetiza DEPOIS é hit-testado contra o DOM novo, onde
  // aquele pixel agora é o logout.
  //
  // Relato do cliente, palavra por palavra: "quando cliquei em Perfil, o
  // sistema desconectou a conta". E é por isso que CINCO rodadas de correção de
  // sessão não acharam nada: a sessão nunca falhou — ela foi ENCERRADA, pelo
  // caminho legítimo do `signOut()`, que os guards de sessão pulam de propósito.
  // Era também por isso que a instrumentação ficava vazia.
  //
  // 350ms cobre a transição de 300ms do painel com folga. Enquanto isso o
  // drawer é visível e já anima — só não aceita toque.
  const [abrindo, setAbrindo] = useState(false);
  useEffect(() => {
    if (!open) { setAbrindo(false); return; }
    setAbrindo(true);
    const t = window.setTimeout(() => setAbrindo(false), 350);
    return () => clearTimeout(t);
  }, [open]);

  // Segundo passo do "Sair" (ver o comentário no botão). Volta ao normal
  // sozinho em 4s e sempre que o drawer fecha — ninguém pode reabrir o menu e
  // encontrar o botão já armado esperando um toque.
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  useEffect(() => {
    if (!confirmandoSaida) return;
    const t = window.setTimeout(() => setConfirmandoSaida(false), 4000);
    return () => clearTimeout(t);
  }, [confirmandoSaida]);
  useEffect(() => { if (!open) setConfirmandoSaida(false); }, [open]);
  const [switcherOpen, setSwitcherOpen] = useState(false); // dropdown entre painéis
  const ehLabs     = !!pathname?.startsWith('/labs');
  const ehNegocios = !!pathname?.startsWith('/negocios');

  // Empresa ativa — só existe dentro do painel Negócios; fora dele o hook
  // devolve estado vazio (não quebra o app pessoal).
  const { empresa, empresas, trocar, abrirCadastro } = useEmpresa();
  const [empresaMenu, setEmpresaMenu] = useState(false);

  // Prefetch das rotas do painel assim que ele abre: são poucas e leves, e o
  // usuário do Negócios navega entre elas o tempo todo. Sem isto, a PRIMEIRA
  // visita a cada aba paga o download do chunk — que é exatamente o "delay ao
  // trocar de aba". Roda no ocioso pra não competir com o conteúdo.
  useEffect(() => {
    if (!ehNegocios) return;
    const rotas = rotasNavegaveis(empresa?.tipo);
    const warm = () => rotas.forEach((r) => router.prefetch(r));
    const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void) => number);
    const id = ric ? ric(warm) : window.setTimeout(warm, 600);
    return () => {
      const cic = (window as any).cancelIdleCallback as undefined | ((h: number) => void);
      if (ric && cic) cic(id as number); else clearTimeout(id as number);
    };
  }, [ehNegocios, empresa?.tipo, router]);

  // Colapso dos grupos (persistido). Grow começa colapsado pra quem não tem acesso.
  const [openFin, setOpenFin]   = useState(true);
  const [openGrow, setOpenGrow] = useState(true);

  // Navega entre painéis (Sora app ↔ Sora Labs) e fecha o drawer/dropdown.
  function irPara(href: string) {
    setSwitcherOpen(false);
    setOpen(false);
    router.push(href);
  }

  // Só LÊ o tema (pra colorir o fundo da sidebar) — quem CONTROLA é o
  // ThemeToggle (círculo fixo no canto superior direito, em toda tela), que
  // também é o dono da migração 'dark' → 'black'.
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  // Qual das duas formas da sidebar existe (ver o bloco no final do arquivo).
  // `null` = ainda não sei — é o estado do servidor e da 1ª renderização.
  const [ehDesktop, setEhDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const ler = () => setEhDesktop(mq.matches);
    ler();
    mq.addEventListener('change', ler);
    return () => mq.removeEventListener('change', ler);
  }, []);

  // Trava o scroll do conteúdo atrás enquanto o drawer está aberto (mobile).
  // Sem isso, arrastar na sidebar acaba rolando a página de baixo.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => { root.style.overflow = prev; };
  }, [open]);

  // Estado inicial dos grupos: lê localStorage; Grow default = tem acesso
  useEffect(() => {
    try {
      const f = localStorage.getItem('sora-sb-fin');
      const g = localStorage.getItem('sora-sb-grow');
      if (f !== null) setOpenFin(f === '1');
      if (g !== null) setOpenGrow(g === '1');
      else setOpenGrow(temAcessoGrow);
    } catch {}
  }, [temAcessoGrow]);

  // Abre automaticamente o grupo da página atual (pra o item ativo ficar visível)
  useEffect(() => {
    if (pathname?.startsWith('/grow')) setOpenGrow(true);
  }, [pathname]);

  function toggleFin()  { setOpenFin(v => { const n = !v; try { localStorage.setItem('sora-sb-fin', n ? '1' : '0'); } catch {} return n; }); }
  function toggleGrow() { setOpenGrow(v => { const n = !v; try { localStorage.setItem('sora-sb-grow', n ? '1' : '0'); } catch {} return n; }); }

  // Tema efetivo: light | black (o "escuro" foi removido)
  const efetivo: 'light' | 'black' = mounted ? (theme === 'black' ? 'black' : 'light') : 'light';
  const isTemaBlack = efetivo === 'black';
  const isDark      = isTemaBlack; // black usa as variáveis .dark

  const { abrir: abrirInstall } = usePwa();
  const ehIos = useEhAppIos();
  const iosVende = useIosVende();
  // App de iPhone que NÃO vende (app 1.0 e build 1.1.0): cadeado sem nome de plano.
  const semVendaIos = ehIos && !iosVende;

  const plano = perfil?.plano || 'inativo';
  const sidebarBg = isTemaBlack ? SIDEBAR_BG_BLACK : (isDark ? SIDEBAR_BG_DARK : SIDEBAR_BG_LIGHT);

  function isActive(href: string) {
    // Saúde e Estudos têm sub-abas: o item fica aceso em qualquer uma delas.
    if (href.startsWith('/grow/saude'))   return !!pathname?.startsWith('/grow/saude');
    if (href.startsWith('/grow/estudos')) return !!pathname?.startsWith('/grow/estudos');
    if (href === '/negocios')     return !!pathname?.startsWith('/negocios');
    // O Admin aponta pra /admin?aba=chamados quando há resposta nova: segue aceso.
    if (href.startsWith('/admin'))  return pathname === '/admin';
    return pathname === href;
  }

  // ═══ Item de navegação ═══════════════════════════════════════════════════
  //
  // Anatomia:  [barra do ativo] [chip 28×28] Rótulo ............ [badge/cadeado]
  //
  // ⚠️ O ÍCONE É SEMPRE BRANCO. O fundo da sidebar é a cor da marca e existem 6
  // paletas — ícone colorido some na paleta da mesma família e vibra na
  // complementar. A cor da seção vive no ponto do cabeçalho e na espinha
  // (ver a nota sobre `tom` em lib/sidebar-nav.ts).
  //
  // ⚠️ O ATIVO NÃO SE ANUNCIA SÓ POR COR: ganha barra à esquerda (forma), peso
  // de fonte (tipografia), fundo e `aria-current`. Regra `color-not-only` +
  // `nav-state-active` — quem não distingue contraste continua sabendo onde está.
  // O chip do ativo INVERTE (branco sólido, ícone na cor da marca): é o único
  // ponto em que a marca aparece como matiz, e como é a própria `--primary`
  // nunca briga com o fundo, em nenhuma das 6 paletas nem no tema black.
  // ⚠️ FUNÇÃO DE RENDER, NÃO COMPONENTE — e a diferença aqui é visível.
  //
  // Enquanto isto era `<NavLink/>`, o React via um TIPO NOVO a cada render da
  // Sidebar (a função é recriada junto com o corpo do componente). Tipo novo =
  // desmonta e monta de novo, então o `animate-[fade-in]` dos itens TOCAVA
  // OUTRA VEZ. E a Sidebar re-renderiza a cada navegação (usa `usePathname`
  // pro item ativo) — ou seja, a barra piscava a CADA clique de aba.
  //
  // Chamada como função (`{navLink({...})}`), ela devolve os elementos direto
  // na árvore de quem chama: não existe identidade de componente pra mudar, e
  // o React só reconcilia o que de fato mudou.
  //
  // ⚠️ Hoistar pra fora do componente também resolveria, mas exigiria passar
  // ~8 valores de escopo (tema, gates, router, phone) como props em cascata.
  // Como nenhuma destas usa hooks, virar função de render é equivalente e não
  // reescreve a cascata inteira.
  //
  // `chave` existe porque em `.map()` o key precisa ir no elemento devolvido.
  /**
   * Atalho do rodapé (Agentes, Drive).
   *
   * ⚠️ FUNÇÃO DE RENDER, não componente. Componente declarado dentro de
   * componente é recriado a cada render, e pro React isso é um TIPO novo —
   * ele desmonta e monta a árvore, refazendo a animação de entrada. Foi
   * exatamente a causa do "os itens da sidebar piscam" já corrigido aqui.
   *
   * Bloqueado NÃO some: continua visível, apagado e com cadeado, e abre a
   * própria aba, onde o card de convite explica o que ela faz. Sumir
   * esconderia que a função existe.
   */
  function atalho(href: string, label: string, icone: React.ReactNode, liberado: boolean) {
    const fundo = isTemaBlack
      ? 'bg-black/40 hover:bg-black/55 border border-white/5'
      : 'bg-white/10 hover:bg-white/20';
    return (
      <Link
        prefetch={false}
        // Bloqueado também abre a própria aba: o guard de rota mostra o card
        // de convite ali, com o nome dela. Ver o comentário em `destino`.
        href={href}
        onClick={() => setOpen(false)}
        title={liberado ? label : semVendaIos ? `${label} — fora do seu plano` : `${label} — disponível a partir do plano Básico`}
        className={`flex items-center justify-center gap-2 px-2 py-2.5 rounded-lg text-[13px] font-medium transition-all ${fundo} ${
          liberado ? 'text-white/85 hover:text-white' : 'text-white/40 hover:text-white/60'
        }`}
      >
        {icone} {label}
        {!liberado && <Lock size={12} className="flex-shrink-0" />}
      </Link>
    );
  }

  // `contador`: selo numérico à direita (hoje só o do Admin).
  function navLink({ item, grow = false, chave, contador = 0, contadorRotulo }: { item: ItemNav; grow?: boolean; chave?: string; contador?: number; contadorRotulo?: string }) {
    const { href, label, gate, badge, breve, externa } = item;
    const Icon = ICONES_APP[item.icone] || Sparkles;

    // Chip base: no tema BLACK o branco "acende" demais sobre o preto — mesma
    // observação que já valia pros atalhos do rodapé.
    const chipBase = isTemaBlack ? 'bg-white/[0.07]' : 'bg-white/[0.13]';

    // Aba que ainda não existe: aparece pra dar noção do todo, mas não navega.
    // 404 é pior que "em breve" (mesma regra do painel Negócios).
    if (breve) {
      return (
        <span
          key={chave}
          aria-disabled="true"
          title={`${label} — em breve`}
          className="flex items-center gap-3 pl-2 pr-2 rounded-xl text-[13.5px] text-white/40 cursor-default select-none"
          style={{ minHeight: 44 }}
        >
          <span className={`grid place-items-center w-7 h-7 rounded-[9px] flex-shrink-0 ${chipBase}`}>
            <Icon size={15} />
          </span>
          <span className="flex-1 truncate">{label}</span>
          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-white/45 flex-shrink-0">
            em breve
          </span>
        </span>
      );
    }

    const growLocked = grow && !temAcessoGrow;
    // A regra do cadeado mora em `itemTrancado` (o aquecimento do menu usa a
    // mesma — ver lá o porquê de Negócios não passar por `podeUsar`).
    const locked     = itemTrancado(gate, grow);
    // ⚠️ APP DE IPHONE: a aba fora do plano aparece apagada com cadeado. No
    // build que vende (`useIosVende`) o toque abre o paywall da Apple, igual ao
    // Android. SEM venda (app 1.0 e build 1.1.0, decisão do dono em nov/2026):
    // só o cadeado, SEM o selo do plano, e o toque abre o aviso neutro "fora do
    // seu plano" (AbaBloqueada) — sem preço, sem "Assinar", sem link pro site
    // (Apple 3.1.1). Página de venda do SITE (indique, afiliados…) some sempre.
    if (ehIos && rotaDeVendaNoAppIos(href)) return null;
    // ⚠️ ITEM BLOQUEADO POR PLANO ABRE A PRÓPRIA ABA, não o /planos.
    //
    // Cada uma delas renderiza o convite no próprio lugar (`AbaBloqueada`,
    // `PaywallPremium`, o upsell do Open Finance…), com o nome da aba e o que
    // ela faz. Mandar pro /planos direto tirava a pessoa do contexto: ela
    // clicava em "Saúde" e caía numa tabela de preços sem nada dizendo qual
    // aba tinha pedido.
    //
    // `growLocked` continua indo pro /grow/upgrade: ali não é uma aba, é o
    // Grow inteiro, e essa página existe só pra isso.
    // Negócios trancado: o cartão dos planos no painel PRINCIPAL, não o
    // /negocios (painel irmão — trocaria o menu e prenderia a pessoa lá).
    const destino    = growLocked ? '/grow/upgrade' : locked && gate === 'negocios' ? '/conhecer-negocios' : href;
    // Item com query (`?aba=`) nunca marca ativo: o pathname é o mesmo da aba
    // inteira e ele acenderia junto com ela.
    const ativo      = !locked && !externa && isActive(href);
    // Sem venda no iPhone, nada de selo com nome de plano: só o cadeado.
    const badgeText  = semVendaIos ? undefined : growLocked ? 'Premium' : badge;
    const corBadge   = badgeText === 'Platinum' ? 'bg-violet-600 text-white' : 'bg-white text-emerald-700';

    return (
      <Link
        prefetch={false}
        key={chave}
        href={destino}
        // Hover no desktop prefetcha ROTA + DADOS daquela aba → o clique já
        // encontra tudo pronto. No mobile NÃO: prefetch no touchstart adiciona
        // jank ao próprio toque, e o aquecimento ocioso já baixou a rota.
        // ⚠️ Item com cadeado só aquece a ROTA (o convite), nunca o dado: a
        // rota de dados responderia 403.
        onMouseEnter={() => { router.prefetch(destino); if (!locked) prefetchRota(destino, phone, cacheSWR, { grupoAtivoId }); }}
        // visível, então o prefetch automático do Next baixava TODAS as rotas de
        // uma vez — e /investimentos, /metas, /relatorios e /juros carregam
        // recharts (~288 KB cada). Medido: 3 MB de JS no dashboard sem desenhar
        // um gráfico.
        onClick={() => setOpen(false)}
        aria-current={ativo ? 'page' : undefined}
        aria-disabled={locked || undefined}
        title={locked ? (semVendaIos ? `${label} — fora do seu plano` : `Disponível no plano ${badgeText || 'Premium'}`) : label}
        className={`group relative flex items-center gap-3 pl-2 pr-2 rounded-xl text-[13.5px] transition-all duration-200 ${
          ativo
            ? 'bg-white/[0.18] text-white font-semibold shadow-sm ring-1 ring-inset ring-white/20'
            : locked
              ? 'text-white/45 hover:text-white/75 hover:bg-white/[0.08]'
              : 'text-white/85 hover:text-white hover:bg-white/[0.10]'
        }`}
        style={{ minHeight: 44 }}
      >
        {ativo && (
          <span aria-hidden className="absolute -left-[9px] top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-white" />
        )}
        <span
          className={`grid place-items-center w-7 h-7 rounded-[9px] flex-shrink-0 transition-all duration-200 ${
            ativo ? 'shadow-sm' : `${chipBase} group-hover:bg-white/20`
          }`}
          style={ativo ? { background: 'rgba(255,255,255,0.95)', color: 'hsl(var(--primary))' } : undefined}
        >
          <Icon size={15} />
        </span>
        <span className="flex-1 min-w-0 truncate">{label}</span>
        {contador > 0 && !locked && (
          <span aria-label={contadorRotulo}
                className="flex-shrink-0 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-red-500 text-white text-[10px] font-bold tabular">
            {contador > 9 ? '9+' : contador}
          </span>
        )}
        {locked && (
          badgeText
            ? <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold flex-shrink-0 ${corBadge}`}>{badgeText}</span>
            : <Lock size={13} className="text-white/55 flex-shrink-0" />
        )}
      </Link>
    );
  }

  // ── Cabeçalho de subgrupo: ponto de cor + rótulo ──
  // O ponto é decorativo (`aria-hidden`); quem informa é o texto ao lado.
  function subHeader({ titulo, tom }: { titulo: string; tom: string }) {
    return (
      <div className="flex items-center gap-2 px-2 pt-3 pb-1.5">
        <span
          aria-hidden
          className="w-[7px] h-[7px] rounded-full flex-shrink-0"
          style={{ background: tom, boxShadow: `0 0 0 3px ${tom}26` }}
        />
        <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/55">{titulo}</span>
      </div>
    );
  }

  // ── Pilha de itens de um subgrupo, com a espinha colorida à esquerda ──
  // ⚠️ A espinha vai em `style`, não em classe do Tailwind: no v4 um
  // `border-l` sem o shorthand completo some por causa do preflight (regra
  // registrada no CLAUDE.md).
  function subgrupo({ sg, grow = false, from = 0 }: { sg: SubgrupoNav; grow?: boolean; from?: number }) {
    return (
      <div key={sg.id}>
        {subHeader({ titulo: sg.titulo, tom: sg.tom })}
        <div
          className="ml-[6px] pl-[10px] space-y-0.5"
          style={{ borderLeft: `1px solid ${sg.tom}30` }}
        >
          {/* ⚠️ `semAndroid` sai da lista no app da Play Store — ver o comentário
              em `lib/sidebar-nav.ts`. É filtro, não item desabilitado: o app
              Android tem de genuinamente NÃO oferecer a seção pra declaração de
              saúde do Play Console ser verdadeira. */}
          {sg.itens.filter(itemVisivel).map((item, i) => (
            <div
              key={item.href}
              className="animate-[fade-in_220ms_ease-out_both] motion-reduce:animate-none"
              style={{ animationDelay: `${Math.min((from + i) * 22, 260)}ms` }}
            >
              {navLink({ item, grow })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Cabeçalho de grupo (nível 1, colapsável) ──
  function groupHeader({ label, open: aberto, onToggle, locked = false, trial }:
    { label: string; open: boolean; onToggle: () => void; locked?: boolean; trial?: number }) {
    return (
      <button
        onClick={onToggle}
        aria-expanded={aberto}
        className="w-full flex items-center gap-2 px-2 py-2 mt-3 rounded-xl text-white/70 hover:text-white hover:bg-white/[0.08] transition-colors"
        style={{ minHeight: 40 }}
      >
        {locked && <Lock size={11} className="text-white/55 flex-shrink-0" />}
        <span className="text-[11px] font-extrabold uppercase tracking-[0.16em]">{label}</span>
        {locked && !semVendaIos && (
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white text-emerald-700">Premium</span>
        )}
        {trial != null && trial > 0 && (
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-yellow-300 text-yellow-900">{trial}d</span>
        )}
        <ChevronDown
          size={14}
          className={`ml-auto flex-shrink-0 transition-transform duration-200 ${aberto ? '' : '-rotate-90'}`}
        />
      </button>
    );
  }

  const conteudo = (
    <div className="flex flex-col h-full">
      {/* Switcher de painel (Sora app ↔ Sora Labs) no lugar do logo */}
      <div
        className="relative px-4 pb-4 border-b border-white/10"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
      >
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setSwitcherOpen(v => !v)}
            aria-expanded={switcherOpen}
            aria-label="Trocar de painel"
            className="flex items-center gap-2.5 flex-1 min-w-0 -mx-1 px-1 py-1 rounded-xl hover:bg-white/10 active:scale-[0.99] transition-all"
          >
            {ehLabs ? (
              <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-white/15 shadow-sm">
                <Beaker size={18} className="text-white" />
              </span>
            ) : ehNegocios ? (
              <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-white/15 shadow-sm">
                <Store size={18} className="text-white" />
              </span>
            ) : (
              <img src="/brands/sora.png" alt="Sora" width={36} height={36} className="w-9 h-9 rounded-xl flex-shrink-0 shadow-sm" draggable={false} />
            )}
            <div className="min-w-0 flex-1 text-left">
              <p className="text-white font-bold text-lg leading-none truncate">
                {ehLabs ? 'Sora Labs' : ehNegocios ? 'Sora Negócios' : 'Sora'}
              </p>
              <p className="text-white/55 text-[10px] leading-none mt-1 truncate">
                {ehLabs ? 'Aprenda & evolua' : ehNegocios ? 'Gestão do seu negócio' : 'Sua vida organizada'}
              </p>
            </div>
            <ChevronDown size={16} className={`text-white/60 flex-shrink-0 transition-transform duration-200 ${switcherOpen ? 'rotate-180' : ''}`} />
          </button>
          <button
            onClick={() => setOpen(false)}
            aria-label="Fechar menu"
            className="md:hidden -mr-1 w-10 h-10 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 active:scale-95 transition-all flex-shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Dropdown de painéis */}
        {switcherOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setSwitcherOpen(false)} />
            <div className="absolute left-4 right-4 top-full -mt-1 z-30 rounded-xl p-1.5 shadow-2xl border border-border animate-fade-in"
                 style={{ background: 'hsl(var(--bg-card))' }}>
              <PainelOpcao ativo={!ehLabs && !ehNegocios} titulo="Sora" sub="Finanças, Grow e agenda"
                onClick={() => irPara('/dashboard')} logo />
              <PainelOpcao ativo={ehNegocios} titulo="Sora Negócios" sub="Caixa, vendas e equipe"
                onClick={() => irPara(temNegocios ? '/negocios' : '/conhecer-negocios')} icon={Store} />
              <PainelOpcao ativo={ehLabs} titulo="Sora Labs" sub="Cursos e conteúdos"
                onClick={() => irPara('/labs')} icon={Beaker} />
            </div>
          </>
        )}
      </div>

      <nav className="flex-1 min-h-0 px-3 py-3 overflow-y-auto overscroll-contain">
        {ehNegocios ? (
          /* ── NAV do Sora Negócios ── */
          <div className="animate-fade-in">
            {/* Seletor de empresa: o CONTEXTO de tudo que vem abaixo. Fica no
                topo e sempre visível porque cada número da tela pertence a uma
                empresa — sem ele, o usuário multi-empresa lê o dado errado. */}
            {empresas.length > 0 && (
              <div className="relative mb-3">
                <button
                  onClick={() => setEmpresaMenu(v => !v)}
                  aria-expanded={empresaMenu}
                  aria-label="Trocar de empresa"
                  className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-white/10 hover:bg-white/15 active:scale-[0.99] transition-all"
                  style={{ minHeight: 44 }}
                >
                  <EmpresaAvatar empresa={empresa} tamanho="sm" />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-white text-sm font-semibold leading-tight truncate">
                      {empresa?.nome || 'Escolher empresa'}
                    </span>
                    <span className="block text-white/50 text-[10px] leading-tight mt-0.5">
                      {empresas.length === 1 ? 'Sua empresa' : `${empresas.length} empresas`}
                    </span>
                  </span>
                  <ChevronDown size={15} className={`text-white/60 flex-shrink-0 transition-transform duration-200 ${empresaMenu ? 'rotate-180' : ''}`} />
                </button>

                {empresaMenu && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setEmpresaMenu(false)} />
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl p-1.5 shadow-2xl border border-border animate-fade-in max-h-64 overflow-y-auto"
                         style={{ background: 'hsl(var(--bg-card))' }}>
                      {empresas.map(e => (
                        <button key={e.id}
                          onClick={() => { trocar(e); setEmpresaMenu(false); }}
                          className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left transition-colors ${
                            e.id === empresa?.id ? 'bg-primary/10' : 'hover:bg-muted/70'}`}
                          style={{ minHeight: 44 }}>
                          <EmpresaAvatar empresa={e} tamanho="sm" />
                          <span className="flex-1 min-w-0 text-sm font-semibold text-foreground truncate">{e.nome}</span>
                          {e.id === empresa?.id && <Check size={15} className="text-primary flex-shrink-0" />}
                        </button>
                      ))}

                      {/* Gerenciar a empresa a partir de QUALQUER tela — antes
                          isso só existia no header de 4 páginas. */}
                      <div className="mt-1 pt-1 border-t border-border">
                        {empresa && (
                          <button onClick={() => { abrirCadastro(empresa); setEmpresaMenu(false); }}
                            className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left hover:bg-muted/70 transition-colors"
                            style={{ minHeight: 44 }}>
                            <span className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 bg-muted">
                              <Settings size={14} className="text-muted-foreground" />
                            </span>
                            <span className="text-sm font-medium text-foreground">Editar {empresa.nome}</span>
                          </button>
                        )}
                        <button onClick={() => { abrirCadastro(null); setEmpresaMenu(false); }}
                          className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left hover:bg-muted/70 transition-colors"
                          style={{ minHeight: 44 }}>
                          <span className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 bg-primary/15">
                            <Building2 size={14} className="text-primary" />
                          </span>
                          <span className="text-sm font-medium text-foreground">Nova empresa</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {gruposPara(empresa?.tipo).map(grupo => (
              <div key={grupo.id} className="mb-1">
                <p className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-widest text-white/40">
                  {grupo.titulo}
                </p>
                <div className="space-y-0.5">
                  {grupo.itens.map(item => {
                    const Icon = ICONES_NEGOCIOS[item.icone] || Briefcase;
                    const ativo = rotaAtiva(pathname, item.href);

                    // Rota das próximas fases: aparece pra dar noção do todo,
                    // mas não navega pra lugar nenhum (404 é pior que "em breve").
                    if (item.breve) {
                      return (
                        <span key={item.href} aria-disabled="true"
                          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-white/35 cursor-default select-none">
                          <Icon size={18} />
                          <span className="flex-1 truncate">{item.label}</span>
                          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-white/45">
                            em breve
                          </span>
                        </span>
                      );
                    }
                    return (
                      <Link key={item.href} href={item.href}
                        prefetch={false}
                        onClick={() => setOpen(false)}
                        onMouseEnter={() => router.prefetch(item.href)}
                        aria-current={ativo ? 'page' : undefined}
                        className={`relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                          ativo ? 'bg-white/20 text-white font-semibold' : 'text-white/80 hover:text-white hover:bg-white/15'}`}
                        style={{ minHeight: 44 }}>
                        {/* Barra de rota ativa: estado também na FORMA, não só
                            na cor (regra de acessibilidade — cor sozinha não
                            comunica pra quem não distingue contraste). */}
                        {ativo && <span aria-hidden className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-white" />}
                        <Icon size={18} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}

            <Link href="/dashboard" onClick={() => setOpen(false)}
              prefetch={false}
              className="flex items-center gap-3 px-3 py-2.5 mt-3 rounded-lg text-sm text-white/70 hover:text-white hover:bg-white/15 transition-all border-t border-white/10 pt-4"
              style={{ minHeight: 44 }}>
              <ArrowLeft size={18} /> <span>Voltar pro app</span>
            </Link>
          </div>
        ) : ehLabs ? (
          /* ── NAV do Sora Labs ── */
          <div className="animate-fade-in">
            <Link href="/dashboard" onClick={() => setOpen(false)}
              prefetch={false}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-white/75 hover:text-white hover:bg-white/15 transition-all mb-1">
              <ArrowLeft size={18} /> <span>Voltar pro app</span>
            </Link>
            <p className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-widest text-white/50">Categorias</p>
            <div className="space-y-0.5">
              {NAV_LABS.map(item => {
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
                    prefetch={false}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-white/80 hover:text-white hover:bg-white/15 transition-all">
                    <Icon size={18} /> <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ) : (
          /* ── NAV do app (topo + grupos + seções) ──
             Hierarquia em três níveis, e é ela que organiza a barra:
               topo (sem grupo) → grupo colapsável → subgrupo com ponto de cor.
             Regra `nav-hierarchy`: navegação primária (Finanças/Grow) e
             secundária (Ajustes/Sua conta) ficam visualmente separadas. */
          <>
            {/* Fora de qualquer grupo: é onde se troca de CONTEXTO.
                ⚠️ Negócios mora aqui, não dentro de Finanças — ele abre outro
                painel, com switcher e navegação próprios. */}
            <div className="space-y-0.5">
              {NAV_TOPO.map(item => navLink({ item, chave: item.href }))}
            </div>

            {GRUPOS.map(g => {
              const aberto    = g.id === 'grow' ? openGrow : openFin;
              const alternar  = g.id === 'grow' ? toggleGrow : toggleFin;
              const bloqueado = !!g.grow && !temAcessoGrow;
              return (
                <div key={g.id}>
                  {groupHeader({
                    label: g.titulo,
                    open: aberto,
                    onToggle: alternar,
                    locked: bloqueado,
                    trial: g.grow && temAcessoGrow && trialAtivo ? diasTrialRestantes : undefined,
                  })}
                  {aberto && (
                    <div className="mt-0.5">
                      {g.subgrupos.map((sg, si) => (
                        subgrupo({
                          sg,
                          grow: !!g.grow,
                          // A entrada escalonada continua de um subgrupo pro
                          // outro em vez de reiniciar — senão a abertura do
                          // grupo pisca em blocos, em vez de escorrer.
                          from: g.subgrupos.slice(0, si).reduce((acc, x) => acc + x.itens.length, 0),
                        })
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {/* Seções planas — visíveis em qualquer painel e SEM colapso.
            ⚠️ De propósito: é aqui que cai quem está PROCURANDO alguma coisa
            (planos, suporte, aparência). Esconder atrás de mais um clique
            economiza altura e cobra descoberta — troca ruim. */}
        <div className="mt-3 pt-1" style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          {SECOES.map(sg => subgrupo({ sg }))}
          {ehAdmin && (
            <div className="mt-0.5 ml-[6px] pl-[10px]" style={{ borderLeft: '1px solid #E2E8F030' }}>
              {/* O selo leva DIRETO pros chamados quando há resposta nova. */}
              {navLink({
                item: { href: adminRespostas > 0 ? '/admin?aba=chamados' : '/admin', label: 'Admin', icone: 'Shield' },
                contador: adminRespostas,
                contadorRotulo: `${adminRespostas} ${adminRespostas === 1 ? 'cliente respondeu' : 'clientes responderam'} chamado`,
              })}
            </div>
          )}
        </div>
      </nav>

      <div className="px-3 pt-3 border-t border-white/20 space-y-1.5" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}>
        {/* Atalhos: Agentes + Drive (não rolam com a lista). Substituíram o
            toggle de tema aqui — o tema virou um círculo fixo no canto
            superior direito, em toda tela (ThemeToggle.tsx). Os dois eram os
            mais difíceis de achar (Agentes enterrado no meio da lista Geral,
            Drive dentro do grupo Grow); viraram atalho de propósito.
            ⚠️ SÓ estes 4 (+Ajuda/Config abaixo) ficam mais escuros no
            tema BLACK — quase a cor do próprio fundo da sidebar, porque
            bg-white/10 "acendia" demais em cima do preto. Instalar/Sair
            (mais abaixo) continuam no bg-white/10 de sempre, nos dois temas:
            só os 4 atalhos do topo tinham a queixa de "chamativo demais". */}
        {/* ⚠️ ESTES DOIS ATALHOS NÃO PASSAM PELO CATÁLOGO `ItemNav`, então o
            `gate:` de lá não os alcança — o gate tem de ser na mão. Foi
            justamente por viverem fora do catálogo que Agentes e Drive
            ficaram anos sem gate nenhum. */}
        <div className="grid grid-cols-2 gap-1.5">
          {atalho('/agentes', 'Agentes', <Sparkles size={16} />, podeUsar('agentes'))}
          {atalho('/grow/dados', 'Drive', <FolderLock size={16} />, podeUsar('drive_painel'))}
        </div>

        {/* Fixos: Ajuda (ex-Comandos, ex-Central da Sora) + Configurações */}
        <div className="grid grid-cols-2 gap-1.5">
          <Link href="/ajuda" onClick={() => setOpen(false)}
            prefetch={false}
            className={`flex items-center justify-center gap-2 px-2 py-2.5 rounded-lg text-[13px] font-medium text-white/85 hover:text-white transition-all ${
              isTemaBlack ? 'bg-black/40 hover:bg-black/55 border border-white/5' : 'bg-white/10 hover:bg-white/20'
            }`}>
            <HelpCircle size={16} /> Ajuda
            {/* ── RESPOSTA DO SUPORTE ESPERANDO ──────────────────────────────
                ⚠️ Existe porque a conversa do chamado já funcionava e ninguém
                via: nada fora da própria tela avisava que havia resposta.
                O suporte mudou-se pra Ajuda (out/2026, relato "difícil achar
                os chamados"), e o selo veio junto. */}
            {chamadosNaoLidos > 0 && (
              <span
                aria-label={`${chamadosNaoLidos} ${chamadosNaoLidos === 1 ? 'resposta nova' : 'respostas novas'} do suporte`}
                className="flex-shrink-0 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full
                           bg-red-500 text-white text-[10px] font-bold tabular"
              >
                {chamadosNaoLidos > 9 ? '9+' : chamadosNaoLidos}
              </span>
            )}
          </Link>
          <Link href="/configuracoes" onClick={() => setOpen(false)}
            prefetch={false}
            className={`flex items-center justify-center gap-2 px-2 py-2.5 rounded-lg text-[13px] font-medium text-white/85 hover:text-white transition-all ${
              isTemaBlack ? 'bg-black/40 hover:bg-black/55 border border-white/5' : 'bg-white/10 hover:bg-white/20'
            }`}>
            <Settings size={16} /> Config.
          </Link>
        </div>

        {/* Perfil */}
        <Link href="/configuracoes" onClick={() => setOpen(false)}
          prefetch={false}
          className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm transition-colors"
          style={{ minHeight: 44 }}>
          <AvatarMembro
            name={perfil?.name}
            src={perfil?.avatar_url}
            preset={perfil?.avatar_preset}
            cor={perfil?.avatar_cor}
            size="md"
            showTooltip={false}
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{perfil?.name || 'Usuário'}</p>
            <p className="text-xs text-white/70 truncate">{perfil?.phone || ''}</p>
          </div>
          <span className={`flex-shrink-0 text-[9px] px-1.5 py-0.5 rounded-full font-semibold uppercase tracking-wider ${PLANO_BADGE[plano]}`}>
            {plano}
          </span>
        </Link>

        {/* Instalar app | Sair (mesma linha, economiza espaço). No app de
            iPhone não há o que instalar: Sair ocupa a linha inteira. */}
        <div className={`grid ${ehIos ? 'grid-cols-1' : 'grid-cols-2'} gap-1.5`}>
          {!ehIos && (
          <button onClick={() => { setOpen(false); abrirInstall(); }}
            className="flex items-center justify-center gap-2 px-2 py-2.5 rounded-lg text-[13px] font-medium text-white/75 hover:text-white bg-white/10 hover:bg-white/20 transition-all">
            <Download size={16} /> Instalar
          </button>
          )}
          {/*
            ⚠️ SAIR PEDE CONFIRMAÇÃO — e não é excesso de zelo.

            Este botão encerra a sessão na hora, e fica no canto inferior
            DIREITO do drawer: medido, y=789–828 numa tela de 844px. O botão
            "Menu" da barra inferior, que ABRE este drawer, fica em y=813, x=342
            — dentro desta mesma célula do grid. Ou seja, o logout ocupa
            exatamente o pixel que o dedo acabou de tocar pra chegar aqui.

            Duas etapas custam um toque a mais a quem quer sair de verdade, e
            evitam que quem só queria abrir o menu perca a sessão. É a regra
            `confirmation-dialogs` da skill de UI: ação destrutiva confirma.
          */}
          <button
            onClick={() => {
              if (!confirmandoSaida) { setConfirmandoSaida(true); return; }
              signOut();
            }}
            aria-label={confirmandoSaida ? 'Confirmar saída da conta' : 'Sair da conta'}
            className={`flex items-center justify-center gap-2 px-2 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
              confirmandoSaida
                ? 'text-white bg-red-500/80 hover:bg-red-500'
                : 'text-white/75 hover:text-white bg-white/10 hover:bg-white/20'
            }`}>
            <LogOut size={16} /> {confirmandoSaida ? 'Confirmar' : 'Sair'}
          </button>
        </div>
      </div>
    </div>
  );

  const sidebarStyle = { background: sidebarBg };

  // ═══════════════════════════════════════════════════════════════════════════
  // ⚠️ UMA ÁRVORE SÓ — ANTES O `conteudo` ERA MONTADO DUAS VEZES.
  //
  // Ele aparecia no `<aside>` E no drawer. No mobile o `<aside>` é
  // `hidden md:flex`, ou seja, `display:none` — mas o React MONTA E RENDERIZA
  // a árvore inteira mesmo assim. Então o celular pagava a sidebar completa
  // (~40 itens, avatar, switcher) o tempo todo, invisível, e ao tocar no menu
  // montava uma SEGUNDA cópia inteira de uma vez. Era o "custa abrir".
  //
  // Agora renderiza só a que vale pro tamanho de tela. E no mobile o drawer
  // fica SEMPRE montado, apenas deslocado pra fora: abrir vira um `translate`
  // (composto na GPU, instantâneo) em vez de uma montagem.
  //
  // ⚠️ `ehDesktop` começa `null` de propósito. No servidor não existe
  // viewport; se eu chutasse um valor, a primeira renderização do cliente
  // poderia discordar e dar hydration mismatch. Com `null` os dois lados
  // desenham o `<aside>` (que o CSS já esconde no mobile) e o efeito decide
  // depois, com a medida real.
  // ═══════════════════════════════════════════════════════════════════════════
  if (ehDesktop === false) {
    return (
      <div
        className={`md:hidden fixed inset-0 z-[60] flex flex-col overscroll-contain
                    transition-transform duration-300 ease-out motion-reduce:transition-none
                    ${open ? 'translate-x-0' : '-translate-x-full pointer-events-none'}
                    ${open && abrindo ? 'pointer-events-none' : ''}`}
        style={sidebarStyle}
        // ⚠️ Fechado, ele continua no DOM — então precisa sair do alcance do
        // toque E da árvore de acessibilidade. Sem isto eu criaria de novo o
        // bug que acabei de corrigir: um painel invisível engolindo toque.
        aria-hidden={!open}
        inert={!open}
      >
        {conteudo}
      </div>
    );
  }

  return (
    <aside className="hidden md:flex flex-col w-64 h-screen sticky top-0 shadow-xl transition-all duration-500" style={sidebarStyle}>
      {conteudo}
    </aside>
  );
}
