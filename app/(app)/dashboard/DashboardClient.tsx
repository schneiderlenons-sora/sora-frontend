'use client';

// =============================================================================
// PAINEL. Esta página busca o dado UMA vez, calcula o que mais de um card usa e
// entrega pelo PainelContexto. Os cards moram em components/dashboard/painel/ e
// quem decide ordem e tamanho é a Grade (a pessoa arruma em "Personalizar").
// =============================================================================

import { useState, useCallback, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronRight, Crown, LayoutGrid, Plus } from 'lucide-react';
import { useAvatarMembros } from '@/lib/useAvatarMembros';
import { ehPagamentoFatura, ehPagamentoFaturaLegado, ehAjusteSaldo } from '@/lib/categorizar';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/contexts/AuthContext';
import KitUpsellBanner from '@/components/kit/KitUpsellBanner';
import HeroVideoBg from '@/components/dashboard/HeroVideoBg';
import GorroSaudacao from '@/components/dashboard/GorroSaudacao';
import { ALTURA_ESPACADOR } from '@/lib/dashboard-hero';
import NovaTransacaoModal from '@/components/dashboard/NovaTransacaoModal';
import PermissaoGuard from '@/components/ui/PermissaoGuard';
import { api } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { getCategoriaTheme, nomeCategoria } from '@/lib/categorias';
// Conta em moeda estrangeira (migration 144): `saldo_brl` vem pronto do
// backend. O fallback pra `saldo` mantem tudo certo antes da migration e em
// payload antigo no cache do SWR, onde `saldo` ja e BRL.
import { saldoNaBase } from '@/lib/moeda';
import { diaDoMes } from '@/lib/data-br';
import { useFmt } from '@/lib/valores-ocultos';
import BotaoOlhoValores from '@/components/ui/BotaoOlhoValores';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import { contasDoPessoal, contasDaEmpresa, ehLancamentoDaEmpresa } from '@/lib/conta-empresa';
import { useEhAppIos, useIosVende } from '@/lib/useOrigem';
import { reparticaoDoResumo } from '@/lib/gasto-por-carteira';
import type { IdCard, LayoutPainel } from '@/lib/painel-layout';
import { PainelContexto, type DadosPainel } from '@/components/dashboard/painel/contexto';
import { useLayoutPainel } from '@/components/dashboard/painel/useLayoutPainel';
import Grade, { type Extra } from '@/components/dashboard/painel/Grade';

// ── Constantes ────────────────────────────────────────────────
const BRAND  = 'hsl(var(--primary))';
const BRAND2 = '#3dd68c';

const mesAtual    = new Date().toISOString().slice(0, 7);
const mesAnterior = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)
  .toISOString().slice(0, 7);

function pct(atual: number, anterior: number) {
  if (!anterior) return 0;
  return Math.round(((atual - anterior) / anterior) * 100);
}

function parseCategoria(cat: string) {
  const parts = (cat || '').split(' ');
  const hasEmoji = /\p{Emoji}/u.test(parts[0] || '');
  return { emoji: hasEmoji ? parts[0] : '📦', nome: hasEmoji ? parts.slice(1).join(' ') : cat };
}

// Gasto NÃO acumulado — cada dia só com o que foi efetivamente gasto nele.
function computeDailyAmount(txs: any[], today: number) {
  const byDay: Record<number, number> = {};
  txs.forEach(tx => {
    const d = diaDoMes(tx.data);
    byDay[d] = (byDay[d] || 0) + (tx.valor || 0);
  });
  return Array.from({ length: Math.max(today, 1) }, (_, i) => ({
    dia: String(i + 1),
    valor: byDay[i + 1] || 0,
  }));
}

// Busca consolidada do dashboard: tenta o endpoint único e, se ele falhar
// (backend ainda atualizando, erro, etc.), cai automaticamente nas 6 chamadas
// antigas — mesma forma de dado. Garante que o painel nunca quebra.
async function fetchDashboard(phone: string, mes: string, mesAnt: string) {
  try {
    const d = await api.dashboard.get(phone, mes, mesAnt);
    if (d && d.resumo) return d;
    throw new Error('forma inesperada');
  } catch {
    const [r, rAnt, w, tRec, tMes, cats] = await Promise.allSettled([
      api.transacoes.resumo(phone, mes),
      api.transacoes.resumo(phone, mesAnt),
      api.wallets.listar(phone),
      api.transacoes.listar(phone, { limit: 8, ate: new Date().toISOString() }),
      api.transacoes.listar(phone, { mes, tipo: 'Gasto', limit: 500 }),
      api.categorias.listar(phone),
    ]);
    const v = (x: PromiseSettledResult<any>, def: any) => (x.status === 'fulfilled' ? x.value : def);
    return {
      resumo:     v(r,    { receitas: 0, gastos: 0, por_categoria: [] }),
      resumoAnt:  v(rAnt, { receitas: 0, gastos: 0, por_categoria: [] }),
      wallets:    v(w, []),
      txsRec:     v(tRec, { transacoes: [], total: 0 }),
      txsMes:     v(tMes, { transacoes: [], total: 0 }),
      categorias: v(cats, []),
    };
  }
}

// ─────────────────────────────────────────────────────────────
export default function DashboardClient({ phoneInicial, initialData, layoutInicial }: {
  phoneInicial?: string; initialData?: any; layoutInicial?: LayoutPainel | null;
} = {}) {
  const fmtCru = useDinheiro();
  const moedaBase = useMoedaBase();
  const fmt = useFmt(fmtCru);
  const { phone: authPhone, perfil, temAcessoGrow, podeUsar } = useAuth();
  // SSR: usa o phone vindo do servidor até a sessão hidratar no cliente, pra a
  // chave do SWR já ser válida no 1º render (e o fallbackData pintar na hora).
  const phone = authPhone || phoneInicial || '';

  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState(false);
  // Card com o detalhe aberto (um por vez, logo abaixo da linha dele).
  const [aberto, setAberto] = useState<IdCard | null>(null);
  const alternar = useCallback((id: IdCard) => setAberto((a) => (a === id ? null : id)), []);
  // Qual mini-stat do hero está expandido. Um por vez.
  const [statExpandido, setStatExpandido] = useState<'gasto'|'vs'|'maior'|null>(null);

  const podeInvestir = podeUsar('investimentos');
  const recursos = useMemo(() => ({ grow: temAcessoGrow, investimentos: podeInvestir }), [temAcessoGrow, podeInvestir]);
  const { mudar, falhou, itens } = useLayoutPainel(phone, layoutInicial, recursos);

  const hoje        = new Date();
  const today       = hoje.getDate();
  const monthName   = hoje.toLocaleDateString('pt-BR', { month: 'long' });
  const monthNameAnt = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)
    .toLocaleDateString('pt-BR', { month: 'long' });
  const primeiroNome = perfil?.name?.split(' ')[0] || 'amigo';
  // Em grupo compartilhado (não-Pessoal), mostra o avatar de quem fez cada lançamento.
  const compartilhado = !/pessoal/i.test((perfil?.grupo_ativo as any)?.nome || '');
  // ⚠️ A foto sai do mapa de membros, não da transação — ver
  // `lib/useAvatarMembros.ts`. Embutida na linha, ela era baixada uma vez POR
  // TRANSAÇÃO e estourou a cota de egress do Supabase.
  const avatares = useAvatarMembros((perfil?.grupo_ativo as any)?.id, compartilhado);

  // ── Dados via SWR: 1 chamada consolidada (com fallback automático pras 6
  // antigas). Cache em memória compartilhado → revisitar o dashboard é
  // instantâneo (mostra o último dado e revalida em silêncio, sem flash).
  const { data, mutate: revalidarDados } = useApi(
    phone ? `dash:all:${phone}:${mesAtual}` : null,
    () => fetchDashboard(phone, mesAtual, mesAnterior),
    { fallbackData: initialData },  // SSR: HTML já chega pintado com esse dado
  );

  // A chamada principal já respondeu? É ela que o LCP espera — todo o resto
  // (cards do Grow, recharts) só pode ir pra fila DEPOIS, senão disputa banda
  // e CPU justamente na janela que decide a métrica.
  const pronto = !!data;

  // ⚠️ AQUECE O RECHARTS NO OCIOSO — é o que tira a travada da rolagem.
  //
  // Os dois gates acima abrem com 200px de antecedência, o que num scroll de
  // celular é quase nada: o dedo chega no gráfico ANTES de o chunk (~289 KB de
  // recharts + d3) ter baixado e sido parseado. O usuário via o esqueleto
  // pulsando no meio da rolagem, e o parse — que é trabalho de main thread —
  // travava o scroll enquanto acontecia.
  //
  // Baixar antes NÃO desfaz a otimização original: o problema que ela resolveu
  // era o recharts entrar no bundle INICIAL e disputar a janela do LCP. Aqui
  // ele só começa depois de `pronto` (a chamada principal já respondeu) e
  // dentro de `requestIdleCallback`, ou seja, num momento em que o navegador
  // não tem nada melhor a fazer e o usuário ainda está lendo o topo da tela.
  //
  // É `import()` direto e não `.preload()` do next/dynamic: resolve pro MESMO
  // chunk, o módulo fica no cache do bundler, e quando o gate abrir o
  // componente monta sem ida à rede nem parse. Falha aqui é irrelevante — o
  // `next/dynamic` tenta de novo na hora do uso, com o skeleton de sempre.
  // ⚠️ E MONTA NO OCIOSO TAMBÉM — baixar o chunk antes NÃO bastava.
  //
  // Medido num celular emulado (CPU 4×) DEPOIS do aquecimento acima estar no
  // ar: rolar o dashboard ainda produzia uma tarefa de **549ms** bloqueando a
  // main thread. Ou seja, o custo não era o download nem o parse (esses o
  // `import()` acima já resolveu) — era o RENDER do recharts: montar os eixos,
  // escalas d3 e o SVG é trabalho síncrono, e ele acontecia no instante em que
  // o gate de visibilidade abria, ou seja, com o dedo no meio da rolagem.
  //
  // O custo é o mesmo em qualquer momento; o que muda é QUANDO ele é pago.
  // Pago aqui, o usuário está lendo o topo da tela e não percebe. Pago no
  // scroll, ele vê a rolagem travar — que é exatamente o relato.
  //
  // ⚠️ UM DE CADA VEZ, em callbacks de ocioso separados: montar os dois juntos
  // junta os dois renders numa tarefa só e recria o bloqueio que estamos
  // tirando, só que mais cedo.
  const [graficosAquecidos, setGraficosAquecidos] = useState(false);

  useEffect(() => {
    if (!pronto) return;
    let vivo = true;
    const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void) => number);
    const agendar = (fn: () => void, ms: number) =>
      (ric ? ric(fn) : window.setTimeout(fn, ms)) as number;

    const aquecer = () => {
      Promise.all([
        import('@/components/dashboard/GraficoGastos').catch(() => {}),
        import('@/components/relatorios/CategoryDonut').catch(() => {}),
      ]).then(() => {
        if (!vivo) return;
        // Só depois de o módulo estar em memória: montar agora é render puro,
        // sem rede e sem parse no caminho.
        agendar(() => { if (vivo) setGraficosAquecidos(true); }, 600);
      });
    };

    const id = agendar(aquecer, 1200);
    return () => {
      vivo = false;
      const cic = (window as any).cancelIdleCallback as undefined | ((h: number) => void);
      if (ric && cic) cic(id); else clearTimeout(id);
    };
  }, [pronto]);

  const resumo:    any   = data?.resumo    ?? { receitas: 0, gastos: 0, por_categoria: [] };
  const resumoAnt: any   = data?.resumoAnt ?? { receitas: 0, gastos: 0, por_categoria: [] };
  const wallets:   any[] = data?.wallets   ?? [];
  const txsRecTodas: any[] = data?.txsRec?.transacoes ?? [];
  // Recentes PESSOAIS: a consulta já tira a marca "empresa"; aqui sai também o
  // que está numa carteira da empresa com outra marca (lib/conta-empresa.ts).
  const nomesEmpresa = useMemo(() => new Set(contasDaEmpresa(wallets).map((w: any) => w.nome)), [wallets]);
  const txs = useMemo(() => txsRecTodas.filter((t) => !ehLancamentoDaEmpresa(t, nomesEmpresa)), [txsRecTodas, nomesEmpresa]);
  const txsMes:    any[] = data?.txsMes?.transacoes ?? [];
  const categorias: any[] = data?.categorias ?? [];
  // Revalida o dashboard (ex.: após criar uma transação no modal).
  const revalidar = useCallback(() => { revalidarDados(); }, [revalidarDados]);

  // ── Métricas (memoizadas — só recalculam quando os dados mudam) ──
  // Contas bancárias = tudo que NÃO é cartão. Cartão tem saldo negativo (é
  // fatura, dívida) e somar junto daria um "saldo em contas" menor que o real.
  // ⚠️ Conta "só da empresa" (Sora Negócios) NÃO é dinheiro da pessoa
  // (lib/conta-empresa.ts) — fica fora do "Saldo em contas".
  const contasBancarias = useMemo(
    () => contasDoPessoal(wallets).filter(w => w.tipo !== 'Crédito'),
    [wallets]
  );
  const saldoTotal  = useMemo(
    () => contasBancarias.reduce((s, w) => s + (saldoNaBase(w, moedaBase) ?? 0), 0),
    [contasBancarias, moedaBase]
  );
  // ⚠️ O HERO RECEBE OS SALDOS JÁ EM BRL. Antes ele recebia a wallet crua e
  //    lia `w.saldo`, que é o valor NA MOEDA DA CONTA — então a lista "Saldo
  //    por conta" e a barra de composição mostravam 4.090 coroas como
  //    "R$ 4.090,34" logo abaixo de um total que JÁ vinha convertido. As duas
  //    metades do mesmo card discordavam, e a lista não somava o total.
  //    `saldoNaBase` devolve null quando não há câmbio — a tela diz isso.
  const contasEmBRL = useMemo(
    () => contasBancarias.map(w => ({ nome: w.nome as string, saldo: saldoNaBase(w, moedaBase) })),
    [contasBancarias, moedaBase],
  );
  const varGastos   = useMemo(() => pct(resumo?.gastos||0,   resumoAnt?.gastos||0),   [resumo, resumoAnt]);
  const maiorCat    = resumo?.por_categoria?.[0];
  const temDados    = (resumo?.gastos||0) > 0 || (resumo?.receitas||0) > 0;

  // Fluxo de caixa — gasto por dia (não acumulado), pro gráfico de área.
  // Memoizado: percorre até 500 transações; sem isso recalcula a cada toggle.
  const dadosDiarios = useMemo(
    // Exclui pagamento de fatura/transferência (não é consumo) — consistente com o total.
    // ⚠️ `ignorar_em` sai daqui tambem (migration 146) — a curva tem de
    // contar o MESMO que o resumo do mes, senao o grafico e o card divergem.
    // Ajuste de saldo também sai: o resumo do mês já não o conta como gasto.
    () => computeDailyAmount(txsMes.filter(t => !t.ignorar_em && !t.transferencia && !ehPagamentoFatura(t.categoria) && !ehPagamentoFaturaLegado(t.categoria) && t.categoria !== 'Transferências' && !ehAjusteSaldo(t.categoria)), today),
    [txsMes, today]);

  // Categorias com percentual + cor real (customizada pelo usuário > catálogo > hash)
  const totalGastos = resumo?.gastos || 0;
  const catsComPct = useMemo(() => {
    const cats = (resumo?.por_categoria || []) as any[];
    return cats.slice(0, 7).map((c: any) => {
      const theme = getCategoriaTheme(c.categoria || '', categorias);
      return {
        ...c,
        pct: totalGastos > 0 ? Math.round((c.total / totalGastos) * 100) : 0,
        color: theme.color,
        emoji: theme.emoji,
      };
    });
  }, [resumo, categorias, totalGastos]);

  // ⚠️ O DONUT PRECISA DO MÊS INTEIRO, A LISTA NÃO. `catsComPct` é top 7 de
  // propósito — o card se chama "Principais gastos". Mas o centro do donut diz
  // "gastos esse mês", e ele soma o que está DESENHADO: com 7 fatias ele
  // exibiria menos do que a pessoa gastou, sem nada na tela explicando a
  // diferença. Mesmo defeito que apareceu na aba Categorias.
  //
  // A fatia do resíduo fecha os 100%. Cinza neutro porque não é uma categoria,
  // é o que sobrou — cor de marca ali competiria com as reais.
  //
  // ⚠️ CHAMA-SE "Demais categorias", NUNCA "Outras": existe uma categoria de
  // verdade chamada "Outros" na taxonomia, e as duas caíam lado a lado na mesma
  // legenda com valores diferentes. Relato real de cliente: "220,43 em outras e
  // 377,84 em outros, duas categorias pra outros?". Uma é dado, a outra é o
  // resto do gráfico — o rótulo tem de deixar isso óbvio sem precisar explicar.
  const dadosDonut = useMemo(() => {
    const fatias = catsComPct.map((c: any) => ({
      name:  nomeCategoria(c.categoria),
      value: c.total,
      color: c.color,
      emoji: c.emoji,
    }));
    const resto = totalGastos - fatias.reduce((s, f) => s + (f.value || 0), 0);
    // Centavos de arredondamento não viram fatia: só entra o que se lê na tela.
    if (resto > 0.5) fatias.push({ name: 'Demais categorias', value: resto, color: '#94a3b8', emoji: '📊' });
    return fatias;
  }, [catsComPct, totalGastos]);


  // Insight personalizado
  const insight = temDados && maiorCat
    ? `Seu maior gasto em ${monthName} foi em ${maiorCat.categoria}${
        totalGastos ? `, ${Math.round((maiorCat.total/totalGastos)*100)}% do total` : ''
      }. ${varGastos > 0
        ? `Você gastou ${varGastos}% a mais que o mês passado.`
        : varGastos < 0
          ? `Ótimo: ${Math.abs(varGastos)}% a menos que o mês anterior!`
          : 'Gastos estáveis em relação ao mês anterior.'}`
    : `Olá, ${primeiroNome}! Registre seus gastos pelo WhatsApp para receber insights personalizados aqui.`;

  // Cartões e Previstos abrem prontos: a fatura é a leitura mais lenta das duas.
  // Só depois de `pronto`, pra não disputar a banda da chamada principal.
  useApi(pronto && phone ? chave.faturas(phone, 0) : null, () => api.wallets.faturas(phone, 0), { portao: false });

  const painel: DadosPainel = {
    phone, pronto, resumo, resumoAnt,
    reparticao: useMemo(() => reparticaoDoResumo(resumo), [resumo]),
    reparticaoAnt: useMemo(() => reparticaoDoResumo(resumoAnt), [resumoAnt]),
    wallets, contas: contasEmBRL, saldoTotal, txsMes, txsRecentes: txs, categorias,
    mes: mesAtual, mesNome: monthName, mesAntNome: monthNameAnt,
    gastoPorDia: dadosDiarios, categoriasDoMes: catsComPct, fatiasDoMes: dadosDonut,
    graficosAquecidos, compartilhado, avatares, fmt, aberto, alternar,
  };

  // Convites que entram entre as linhas. No celular o do Kit fica depois dos
  // números: logo no topo ele empurraria os cards pra fora do gradiente do vídeo.
  const ehIos = useEhAppIos();
  const iosVende = useIosVende();
  const convidarGrow = temAcessoGrow && !podeUsar('grow_saude') && (!ehIos || iosVende);
  const extras: Extra[] = [
    { id: 'kit', no: <KitUpsellBanner />, linha: { pc: 0, cel: 2 } },
    ...(convidarGrow ? [{ id: 'grow', no: <ConviteGrow />, linha: { pc: 3, cel: 8 } }] : []),
  ];

  // Saudação do card (desktop) — frase longa, sem vídeo por trás.
  const saudacao = temDados
    ? `Olá, ${primeiroNome}! Veja como estão suas finanças`
    : `Bem-vindo, ${primeiroNome}!`;

  // Saudação sobre o vídeo (mobile) — curta e por período do dia, pra caber em
  // UMA linha. Se quebrasse em duas, o card desceria e sairia do gradiente do
  // vídeo (a calibragem está em lib/dashboard-hero.ts).
  const h = hoje.getHours();
  const saudacaoCurta = `${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, ${primeiroNome}`;

  // O DashboardLayout (sidebar) agora vem do layout do segmento (layout.tsx),
  // pra persistir entre o loading.tsx e a página (sem remontar a sidebar).
  return (
    <>
      {/* Vídeo de FUNDO — full-bleed no topo, só mobile. Fica atrás de todo o
          conteúdo (o wrapper abaixo sobe com z-[1]). Sem véu por cima: o
          arquivo já traz o gradiente que funde com o tema. */}
      <HeroVideoBg />

      {/* `dash-glass`: liga os cards translúcidos do mobile (globals.css). Fica
          no wrapper pra o efeito valer nesta tela e em nenhuma outra — ver o
          porquê no comentário do CSS (backdrop-filter × modal fixed). */}
      <div className="dash-glass max-w-7xl mx-auto pb-28 space-y-5 relative z-[1]">

        {/* ── Cabeçalho sobre o vídeo (só mobile) ──────────────
            O espaçador deixa a parte vívida do vídeo à mostra; a saudação cai
            já no começo do gradiente do próprio vídeo, que é onde o texto tem
            contraste. Logo abaixo o card (opaco) encosta no fim do gradiente. */}
        <div className="md:hidden">
          <div aria-hidden style={{ height: ALTURA_ESPACADOR }} />
          <div className="relative w-fit max-w-full">
            <h1 className="hero-video-title text-[28px] leading-tight font-bold tracking-tight truncate text-zinc-900 dark:text-white">
              {saudacaoCurta}
            </h1>
            <GorroSaudacao texto={saudacaoCurta} />
          </div>
        </div>

        {/* ⚠️ NO DESKTOP NÃO HÁ ESPAÇADOR — decisão do usuário, com a tela na
            frente. Cheguei a pôr um (espelhando o mobile, onde a saudação fica
            solta sobre a imagem antes do card começar) e ele empurrava o hero
            pra baixo da faixa. O que ele quer é o oposto: o card no topo, em
            cima da parte vívida, com a imagem aparecendo ATRAVÉS dele.
            É o que torna a legibilidade do texto no tema claro um problema
            real, e não um detalhe — ver `.dash-glass .insight-hero` no
            globals.css. */}
        <PainelContexto.Provider value={painel}>
          <Grade
            extras={extras} itensDe={itens} recursos={recursos} falhou={falhou}
            editando={editando} onEditar={setEditando} onMudar={mudar}
            hero={(
              <div
                className="insight-hero relative h-full md:overflow-hidden md:rounded-3xl p-0 md:p-6 lg:p-8 animate-fade-in"
              >

                {/* Halos decorativos apenas no light mode (toque verde da Sora).
                    `hidden md:block`: sem card-pai no mobile eles não teriam mais
                    moldura pra ficar dentro — `overflow-hidden` só existe do md
                    pra cima, então vazariam por cima do resto da página. */}
                <div className="hidden md:block dark:md:hidden absolute -top-16 -left-16 w-64 h-64 rounded-full pointer-events-none opacity-30"
                     style={{ background: `radial-gradient(circle, ${BRAND} 0%, transparent 70%)` }} />
                <div className="hidden md:block dark:md:hidden absolute bottom-0 right-0 w-48 h-48 rounded-full pointer-events-none opacity-20"
                     style={{ background: `radial-gradient(circle, ${BRAND2} 0%, transparent 70%)` }} />

                <div className="relative space-y-4 md:space-y-5">
                  {/* Header — apenas data. Some no mobile: sem card-pai ela ficaria
                      solta no canto, sem nada a que pertencer. */}
                  <div className="flex items-center justify-end gap-1">
                    <span className="hidden md:inline text-muted-foreground text-xs">
                      {hoje.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                    </span>
                    {/* ⚠️ A linha deixou de ser 'hidden md:flex': a data segue só no
                        desktop, mas o olho tem de existir no celular — é lá que se
                        esconde saldo com gente do lado. */}
                    <BotaoOlhoValores />
                    <button type="button" onClick={() => setEditando(true)} title="Personalizar painel" aria-label="Personalizar painel"
                      className="btn-ghost w-11 h-11 sm:w-auto sm:h-auto sm:px-3 sm:py-2 text-sm">
                      <LayoutGrid size={16} aria-hidden />
                    </button>
                  </div>

                  {/* Texto de insight */}
                  <div>
                    {/* No mobile a saudação sobe pro topo, sobre o vídeo de fundo
                        (igual ao painel de referência). Aqui ela só aparece do
                        md pra cima, onde não existe vídeo. */}
                    <p className="hidden md:block relative text-2xl sm:text-3xl font-bold leading-snug mb-2" style={{ color: BRAND }}>
                      {saudacao}
                      <GorroSaudacao inicio />
                    </p>
                    <p className="text-muted-foreground text-sm leading-relaxed max-w-lg">
                      {temDados
                        ? insight
                        : 'Registre seus gastos pelo WhatsApp ou pelo Painel para receber insights personalizados aqui.'}
                    </p>
                  </div>

                  {/* Mini stats — no mobile o valor é truncado; toque expande o
                      valor completo num painel abaixo (um por vez). */}
                  {(() => {
                    const chips = [
                      {
                        key: 'gasto' as const,
                        label: `Gasto em ${monthName.slice(0, 3)}`,
                        valor: fmt(resumo?.gastos || 0),
                        cls: 'text-foreground',
                        full: (
                          <p className="text-foreground font-bold text-2xl tabular tracking-tight">{fmt(resumo?.gastos || 0)}</p>
                        ),
                      },
                      {
                        key: 'vs' as const,
                        label: 'VS mês anterior',
                        valor: resumoAnt?.gastos ? (varGastos > 0 ? '+' : '') + varGastos + '%' : '—',
                        cls: !resumoAnt?.gastos
                          ? 'text-muted-foreground'
                          : varGastos > 0 ? 'text-red-500 dark:text-red-400' : 'text-green-600 dark:text-green-400',
                        full: resumoAnt?.gastos ? (
                          <>
                            <p className={`font-bold text-2xl tabular tracking-tight ${varGastos > 0 ? 'text-red-500 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
                              {(varGastos > 0 ? '+' : '') + varGastos}% {varGastos > 0 ? 'a mais' : varGastos < 0 ? 'a menos' : 'igual'}
                            </p>
                            <p className="text-muted-foreground text-sm mt-1">
                              De {fmt(resumoAnt.gastos)} ({monthNameAnt}) para {fmt(resumo?.gastos || 0)} ({monthName})
                            </p>
                          </>
                        ) : (
                          <p className="text-muted-foreground text-sm">Sem dados de {monthNameAnt} pra comparar ainda.</p>
                        ),
                      },
                      {
                        key: 'maior' as const,
                        label: 'Maior gasto',
                        valor: maiorCat ? parseCategoria(maiorCat.categoria).nome : '—',
                        cls: 'text-foreground',
                        full: maiorCat ? (
                          <>
                            <p className="text-foreground font-bold text-2xl tracking-tight">{parseCategoria(maiorCat.categoria).nome}</p>
                            <p className="text-muted-foreground text-sm mt-1">
                              {fmt(maiorCat.total)}{totalGastos ? ` · ${Math.round((maiorCat.total / totalGastos) * 100)}% do total de ${monthName}` : ''}
                            </p>
                          </>
                        ) : (
                          <p className="text-muted-foreground text-sm">Nenhum gasto registrado em {monthName} ainda.</p>
                        ),
                      },
                    ];
                    const aberto = chips.find((c) => c.key === statExpandido);
                    return (
                      // Só onde a arrumação é a do computador (1024px, régua da
                      // Grade): no celular e no tablet estes três são cards.
                      <div className="hidden lg:block">
                        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                          {chips.map((c) => {
                            const on = statExpandido === c.key;
                            return (
                              <button
                                key={c.key}
                                type="button"
                                onClick={() => setStatExpandido((p) => (p === c.key ? null : c.key))}
                                aria-expanded={on}
                                aria-label={`${c.label}: ${c.valor}. Toque para ${on ? 'recolher' : 'ver completo'}`}
                                className={`min-w-0 text-left rounded-2xl p-3 sm:p-3.5 backdrop-blur-sm border transition-all active:scale-[0.98] ${
                                  on
                                    ? 'bg-white/90 dark:bg-white/10 border-[#61D17B]/60 ring-1 ring-[#61D17B]/40'
                                    : 'bg-white/60 dark:bg-white/5 border-border/40 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/10'
                                }`}
                              >
                                <span className="flex items-center gap-1 mb-1">
                                  <span className="text-muted-foreground/70 dark:text-muted-foreground text-[9px] sm:text-[10px] uppercase tracking-wider font-medium leading-tight truncate">
                                    {c.label}
                                  </span>
                                  <ChevronRight size={11} className={`flex-shrink-0 text-muted-foreground/60 transition-transform ${on ? 'rotate-90' : ''}`} />
                                </span>
                                <span className={`block font-bold text-sm sm:text-base tabular leading-tight truncate ${c.cls}`}>
                                  {c.valor}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        {/* Painel expandido — valor completo, largura total, sem corte */}
                        <div
                          className="grid transition-all duration-300 ease-out"
                          style={{ gridTemplateRows: aberto ? '1fr' : '0fr', opacity: aberto ? 1 : 0 }}
                        >
                          <div className="overflow-hidden">
                            {aberto && (
                              <div className="mt-2 rounded-2xl p-4 backdrop-blur-sm bg-white/70 dark:bg-white/5 border border-border/40 dark:border-white/10 animate-fade-in">
                                <p className="text-muted-foreground/70 dark:text-muted-foreground text-[10px] uppercase tracking-wider font-medium mb-1.5">
                                  {aberto.label}
                                </p>
                                {aberto.full}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* CTA — Nova transação (só com permissão de escrita).
                      ⚠️ `hidden md:flex`: no mobile o botão "+" do BottomNav já
                      abre o mesmo modal — dois CTAs pra mesma ação na primeira
                      dobra é ruído, e o espaço foi pros stats acima. */}
                  <PermissaoGuard>
                    <button onClick={() => setModalOpen(true)}
                            className="hidden md:flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:scale-[1.02] active:scale-[0.98] w-fit shadow-glow-sm"
                            style={{ background: `linear-gradient(135deg, ${BRAND}, ${BRAND2})` }}>
                      <Plus size={16} className="text-white" />
                      Nova transação
                    </button>
                  </PermissaoGuard>
                </div>
              </div>
            )}
          />
        </PainelContexto.Provider>
      </div>

      {/* O "+" de atalhos e o menu agora vivem no BottomNav global (mobile). */}
      {modalOpen && (
        <NovaTransacaoModal
          phone={phone}
          wallets={wallets}
          onClose={() => setModalOpen(false)}
          onSuccess={revalidar}
        />
      )}
    </>
  );
}

function ConviteGrow() {
  return (
    <Link href="/planos"
      className="flex items-center gap-3 rounded-2xl p-4 border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors">
      <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-primary/15">
        <Crown size={16} className="text-primary" aria-hidden />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold text-foreground">Desbloqueie Saúde, Estudos e Casa avançada</span>
        <span className="block text-xs text-muted-foreground leading-snug mt-0.5">Nutrição, treinos, despensa, receitas e mais, no Premium.</span>
      </span>
      <ArrowRight size={16} className="text-primary flex-shrink-0" aria-hidden />
    </Link>
  );
}
