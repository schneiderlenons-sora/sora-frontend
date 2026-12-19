'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ehPagamentoFatura } from '@/lib/categorizar';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { useApi } from '@/lib/useApi';
import NovaCategoriaModal, { PALETA_CORES, PALETA_SOBRIAS } from '@/components/categorias/NovaCategoriaModal';
import DefinirLimiteModal from '@/components/categorias/DefinirLimiteModal';
import GerenciarMarcasModal from '@/components/categorias/GerenciarMarcasModal';
import { nomeCategoria, getCategoriaTheme, isHexGrayscale, citrico } from '@/lib/categorias';
import CategoriaIcon from '@/components/ui/CategoriaIcon';
import {
  Plus, Sparkles, Search, ChevronDown, ChevronUp,
  Pencil, Trash2, FolderPlus, Target, Loader2, AlertCircle, ChevronLeft, ChevronRight,
  Calendar, Filter, RefreshCw, ServerOff, Store, MoreVertical,
} from 'lucide-react';
import CategoryDonut from '@/components/relatorios/CategoryDonut';
import { useValores } from '@/lib/valores-ocultos';
import BotaoOlhoValores from '@/components/ui/BotaoOlhoValores';
import { useDinheiro } from '@/lib/moeda-base';

const BRAND = 'hsl(var(--primary))';

const MESES_NOMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                     'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

// Cor da barra baseada em % usado do limite
function corPctLimite(pct: number): string {
  if (pct > 100) return '#ef4444'; // vermelho
  if (pct >= 90) return '#ef6c00'; // laranja
  if (pct >= 70) return '#f59e0b'; // amarelo
  return '#22c55e';                // verde
}

// Normaliza cor que pode vir como string hex (#RRGGBB), string HSL "hsl(...)", número (HSL hue)
// ou string numérica. Quando cor for nula OU um cinza padrão do backend
// (#808080 etc.), deriva do nome via getCategoriaTheme (catálogo + hash).
function normalizaCor(cor: any, nomeFallback?: string): { fg: string; bg: string } {
  // Número HSL hue (0-360) — formato salvo pelo NovaCategoriaModal
  if (typeof cor === 'number') {
    return {
      fg: `hsl(${cor} 65% 55%)`,
      bg: `hsl(${cor} 75% 50% / 0.15)`,
    };
  }

  if (typeof cor === 'string') {
    const trim = cor.trim();
    if (trim.startsWith('#')) {
      // Ignora cinza padrão do backend — cai no fallback do nome
      if (!isHexGrayscale(trim)) return { fg: trim, bg: `${trim}26` };
    } else if (trim.startsWith('hsl') || trim.startsWith('rgb')) {
      return { fg: trim, bg: trim };
    } else {
      const n = parseFloat(trim);
      if (!isNaN(n)) {
        return {
          fg: `hsl(${n} 65% 55%)`,
          bg: `hsl(${n} 75% 50% / 0.15)`,
        };
      }
    }
  }

  // Fallback: tema do nome via catálogo central (cor estável, nunca cinza)
  if (nomeFallback) {
    const t = getCategoriaTheme(nomeFallback);
    return { fg: t.color, bg: t.bg };
  }
  return { fg: 'hsl(220 10% 50%)', bg: 'hsl(220 10% 50% / 0.15)' };
}

interface Categoria {
  id:         string;
  nome:       string;
  icone?:     string;
  cor?:       number | string; // hue (vibrante) ou hex (paleta sóbria)
  parent_id?: string | null;
  tipo?:      'despesa' | 'receita';
}

interface Limite {
  id?:                 string;
  categoria?:          string;
  limite_mensal?:      number;
  percentual_alerta?:  number;
}

type Filtro = 'todas' | 'com_limite' | 'sem_limite' | 'com_subs' | 'sem_subs';
type TipoTab = 'todas' | 'despesa' | 'receita';

export default function CategoriasClient({ phoneInicial, initialData }: { phoneInicial?: string; initialData?: any } = {}) {
  const fmt = useDinheiro();
  const { phone: authPhone } = useAuth();
  const phone = authPhone || phoneInicial || ''; // SSR: phone do servidor até hidratar
  const hoje = new Date();

  const [mesIdx, setMesIdx] = useState(0); // 0 = atual, -1 = passado, +1 = próximo
  const refDate = useMemo(
    () => new Date(hoje.getFullYear(), hoje.getMonth() + mesIdx, 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mesIdx]
  );
  const mesRef = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}`;
  const mesLabel = `${MESES_NOMES[refDate.getMonth()]} de ${refDate.getFullYear()}`;

  const [restaurando, setRestaurando] = useState(false);
  const { ocultos: ocultar } = useValores();
  const [busca,      setBusca]      = useState('');
  const [filtro,     setFiltro]     = useState<Filtro>('todas');
  const [tipoTab,    setTipoTab]    = useState<TipoTab>('todas');
  const [mostrarZeradas, setMostrarZeradas] = useState(true);
  const [expandidas, setExpandidas] = useState<Set<string>>(new Set());

  // Modais
  const [modalCat,  setModalCat]   = useState<{ edicao?: Categoria; parentId?: string; parentNome?: string } | null>(null);
  const [modalLim,  setModalLim]   = useState<Categoria | null>(null);
  const [modalMarcas, setModalMarcas] = useState(false);
  const [confirmDel,setConfirmDel] = useState<Categoria | null>(null);

  // ── Dados via SWR: cache em memória → revisitar/trocar de mês é instantâneo.
  const { data: catsData, error: catsError, isLoading: catsLoading, mutate: mCats } =
    useApi(phone ? chave.categorias(phone) : null, () => api.categorias.listar(phone), { fallbackData: initialData?.cats });
  const { data: resumoData, mutate: mResumo } =
    useApi(phone ? chave.resumo(phone, mesRef) : null, () => api.transacoes.resumo(phone, mesRef), { fallbackData: initialData?.resumo });
  const { data: limitesData, mutate: mLimites } =
    useApi(phone ? chave.limites(phone, mesRef) : null, () => api.limites.listar(phone, mesRef), { fallbackData: initialData?.limites });

  const categorias = (catsData ?? []) as Categoria[];
  const resumo: any = resumoData ?? { por_categoria: [], gastos: 0 };
  // ⚠️ A CHAVE É `categorias`, NÃO `limites`.
  // `GET /api/limites/:phone` (e o porte de SSR em `limitesDireto`) devolvem
  // `{ meta_mensal, …, categorias: [...] }`. Lendo `.limites` isto vinha
  // `undefined` e caía no `[]` — ou seja, TODO limite de categoria era
  // invisível no painel, sempre. Medido na base: 47 limites em 9 grupos, e
  // nenhum aparecia. Era a causa de "defini limite em Encomendas e o gasto não
  // conta". O `Array.isArray` fica como rede pra uma resposta em lista.
  const limites = (Array.isArray(limitesData)
    ? limitesData
    : ((limitesData as any)?.categorias ?? [])) as Limite[];

  const loading   = catsLoading && !catsData;
  const erroFetch = catsError ? (catsError.message || 'Erro desconhecido ao buscar categorias.') : null;

  // Revalida tudo (usado após excluir/editar/restaurar). Retorna promise
  // pra quem precisa aguardar (ex.: restaurarPadrao).
  const carregar = useCallback(
    () => Promise.all([mCats(), mResumo(), mLimites()]),
    [mCats, mResumo, mLimites],
  );

  async function restaurarPadrao() {
    if (!phone || restaurando) return;
    setRestaurando(true);
    try {
      const r = await api.categorias.restaurarPadrao(phone);
      console.log('[categorias] restaurar-padrao OK:', r);
      await carregar();
    } catch (e: any) {
      console.error('[categorias] restaurar-padrao falhou:', e);
      alert(`Falha ao restaurar categorias padrão: ${e?.message || 'erro desconhecido'}`);
    } finally {
      setRestaurando(false);
    }
  }

  // ── Helpers ────────────────────────────────────────────────
  const gastoDeNome = (nomeBruto: string): number => {
    const alvo = nomeCategoria(nomeBruto).toLowerCase();
    const cats = resumo?.por_categoria || [];
    const match = cats.find((c: any) => nomeCategoria(c.categoria).toLowerCase() === alvo);
    return match?.total || 0;
  };
  // Receita por categoria (mesma fonte do relatório) — pra categorias de receita
  // mostrarem o valor certo agora que despesas e receitas aparecem juntas.
  const receitaDeNome = (nomeBruto: string): number => {
    const alvo = nomeCategoria(nomeBruto).toLowerCase();
    const cats = resumo?.por_categoria_receitas || [];
    const match = cats.find((c: any) => nomeCategoria(c.categoria).toLowerCase() === alvo);
    return match?.total || 0;
  };
  const valorDeNome = (nomeBruto: string, tipo?: string | null): number =>
    (tipo === 'receita' ? receitaDeNome(nomeBruto) : gastoDeNome(nomeBruto));

  const limiteDeNome = (nomeBruto: string): Limite | undefined => {
    const alvo = nomeCategoria(nomeBruto).toLowerCase();
    return limites.find(l => nomeCategoria(l.categoria || '').toLowerCase() === alvo);
  };

  // Agrupa categorias em árvore: pais e filhas. Default 'todas' = despesas +
  // receitas juntas; o filtro de tipo restringe quando escolhido.
  const arvore = useMemo(() => {
    // "Fatura cartão" não é uma categoria de consumo (é quitação de dívida) —
    // nunca listada aqui, mesmo que exista no catálogo.
    const pais = categorias.filter(c => !c.parent_id
      && (tipoTab === 'todas' || (c.tipo || 'despesa') === tipoTab)
      && !ehPagamentoFatura(nomeCategoria(c.nome)));
    return pais.map(p => {
      const filhos = categorias.filter(c => c.parent_id === p.id);
      const gastoProprio = valorDeNome(p.nome, p.tipo);
      const gastoFilhos  = filhos.reduce((s, f) => s + valorDeNome(f.nome, p.tipo), 0);
      const gastoTotal   = gastoProprio + gastoFilhos;
      const limite       = limiteDeNome(p.nome);
      return { pai: p, filhos, gastoTotal, gastoProprio, gastoFilhos, limite };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categorias, resumo, limites, tipoTab]);

  const totalDespesa = categorias.filter(c => !c.parent_id && (c.tipo || 'despesa') === 'despesa').length;
  const totalReceita = categorias.filter(c => !c.parent_id && c.tipo === 'receita').length;

  // Árvore SEMPRE de despesas (independente da aba/filtro ativo) — usada pro
  // header "gasto em <mês>" e o donut ao lado, que são um resumo fixo de
  // GASTO. Antes o header somava `arvore` (que na aba "todas" mistura receita
  // junto), então uma receita como Salário entrava no total rotulado "gasto".
  const arvoreDespesa = useMemo(() => {
    const pais = categorias.filter(c => !c.parent_id
      && (c.tipo || 'despesa') === 'despesa'
      && !ehPagamentoFatura(nomeCategoria(c.nome)));
    return pais.map(p => {
      const filhos = categorias.filter(c => c.parent_id === p.id);
      const gastoProprio = valorDeNome(p.nome, p.tipo);
      const gastoFilhos  = filhos.reduce((s, f) => s + valorDeNome(f.nome, p.tipo), 0);
      return { pai: p, gastoTotal: gastoProprio + gastoFilhos };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categorias, resumo]);
  const totalMesDespesa = useMemo(() => arvoreDespesa.reduce((s, x) => s + x.gastoTotal, 0), [arvoreDespesa]);

  // Total de receita (pra % de cada categoria de receita ser sobre o total de
  // receita, não sobre o total de despesa — faria % > 100% sem sentido).
  const totalMesReceita = useMemo(() => {
    const pais = categorias.filter(c => !c.parent_id && c.tipo === 'receita');
    return pais.reduce((s, p) => {
      const filhos = categorias.filter(c => c.parent_id === p.id);
      const gastoProprio = valorDeNome(p.nome, p.tipo);
      const gastoFilhos  = filhos.reduce((s2, f) => s2 + valorDeNome(f.nome, p.tipo), 0);
      return s + gastoProprio + gastoFilhos;
    }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categorias, resumo]);

  // Aplica busca + filtros
  const arvoreFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return arvore.filter(item => {
      const { pai, filhos, gastoTotal, limite } = item;
      if (q && !pai.nome.toLowerCase().includes(q)
        && !filhos.some(f => f.nome.toLowerCase().includes(q))) return false;
      if (!mostrarZeradas && gastoTotal === 0) return false;

      if (filtro === 'com_limite'  && !limite?.limite_mensal) return false;
      if (filtro === 'sem_limite'  && limite?.limite_mensal) return false;
      if (filtro === 'com_subs'    && filhos.length === 0) return false;
      if (filtro === 'sem_subs'    && filhos.length > 0) return false;

      return true;
    })
    // Maior gasto primeiro — categorias com gasto aparecem no topo;
    // empate (ou zeradas) cai pra ordem alfabética.
    .sort((a, b) => (b.gastoTotal - a.gastoTotal) || a.pai.nome.localeCompare(b.pai.nome));
  }, [arvore, busca, filtro, mostrarZeradas]);

  // Dados do donut chart (top 8) — sempre de DESPESA (o donut fica ao lado do
  // header "gasto em <mês>", que é um resumo fixo, não filtrado pela aba).
  // ⚠️ O DONUT MOSTRA AS 8 MAIORES, MAS O CENTRO DIZ "TOTAL" — e ele soma o que
  // está DESENHADO. Sem a fatia de resto, o total do gráfico saía menor que o
  // valor grande do card (medido: R$ 3.686,88 no donut contra R$ 3.773,58 no
  // card, os R$ 86,70 das categorias que ficaram de fora). Dois números
  // diferentes pro mesmo mês, um do lado do outro.
  //
  // A fatia "Outras" fecha os 100%: o total volta a bater, as porcentagens
  // passam a ser sobre o gasto real, e o que sobrou deixa de sumir da tela.
  const dadosPie = useMemo(() => {
    const ordenadas = arvoreDespesa
      .filter(x => x.gastoTotal > 0)
      .sort((a, b) => b.gastoTotal - a.gastoTotal);

    const principais = ordenadas.slice(0, 8).map(x => ({
      name: x.pai.nome,
      value: x.gastoTotal,
      color: citrico(normalizaCor((x.pai as any).cor, x.pai.nome).fg),
    }));

    const resto = ordenadas.slice(8).reduce((s, x) => s + x.gastoTotal, 0);
    // Cinza neutro de propósito: não é uma categoria, é o resíduo — dar cor de
    // marca a ele competiria com as que a pessoa realmente tem.
    //
    // ⚠️ "Demais categorias", NUNCA "Outras": existe categoria de verdade
    // chamada "Outros", e as duas apareciam na mesma legenda com valores
    // diferentes (relato de cliente). Uma é dado, a outra é o resto do gráfico.
    if (resto > 0) principais.push({ name: 'Demais categorias', value: resto, color: '#94a3b8' });

    return principais;
  }, [arvoreDespesa]);

  function toggleExpand(id: string) {
    setExpandidas(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function handleDeletar(c: Categoria) {
    setConfirmDel(null);
    // Otimista: some da lista na hora, reverte no erro.
    mCats(
      async () => { await api.categorias.deletar(c.id); return undefined; },
      {
        optimisticData: (cur: any) => (Array.isArray(cur) ? cur.filter((x: any) => x.id !== c.id) : cur),
        rollbackOnError: true,
        populateCache: false,
        revalidate: true,
      },
    ).then(() => { mResumo(); mLimites(); }).catch((e: any) => alert(e.message || 'Erro ao excluir.'));
  }

  // Edição rápida de cor pelo popover do ícone — otimista (via SWR).
  // `number | string`: hue da paleta vibrante OU hex da paleta sóbria.
  async function handleMudarCor(c: Categoria, cor: number | string) {
    try {
      await mCats(
        async () => { await api.categorias.editar(c.id, { nome: c.nome, icone: c.icone, cor, tipo: c.tipo }); return undefined; },
        {
          optimisticData: (cur: any) => (cur || []).map((x: any) => x.id === c.id ? { ...x, cor } : x),
          rollbackOnError: true,
          populateCache: false,
          revalidate: false,
        },
      );
    } catch (e: any) {
      console.warn('[categorias] mudar cor falhou:', e);
    }
  }

  const parentsParaDropdown = categorias.filter(c => !c.parent_id);

  return (
    <>
      <div className="max-w-7xl mx-auto pb-20 space-y-6">

        {/* ═══════════════════════════════════════════════════════
            HERO HEADER
        ═══════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 animate-fade-in border border-border/60"
             style={{ background: 'linear-gradient(135deg, hsl(var(--bg-card)) 0%, hsl(var(--bg-subtle)) 100%)' }}>

          <div className="absolute inset-0 pointer-events-none opacity-50"
               style={{ background: 'radial-gradient(ellipse at top right, hsl(var(--primary) / .12) 0%, transparent 60%)' }} />

          <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 mb-3">
                <Sparkles size={12} style={{ color: BRAND }} />
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: BRAND }}>
                  {categorias.length} categoria{categorias.length !== 1 ? 's' : ''}
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight leading-none">
                Categorias
              </h1>
              <p className="text-muted-foreground text-sm mt-2 max-w-md">
                Organize seus gastos e defina limites por categoria.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              {/* CTA primário full-width mobile */}
              <button
                onClick={() => setModalCat({})}
                className="btn btn-primary w-full sm:w-auto px-4 py-3 sm:py-2 text-sm gap-2 shadow-glow-sm order-first"
              >
                <Plus size={16} /> Nova categoria
              </button>

              {/* Secundários */}
              <div className="flex items-center gap-2 order-last">
              <BotaoOlhoValores />

              <button
                onClick={() => setModalMarcas(true)}
                className="btn-outline p-2.5 sm:px-3 sm:py-2 text-sm gap-2"
                title="Minhas marcas — logo de loja custom"
                aria-label="Minhas marcas"
              >
                <Store size={14} />
                <span className="hidden sm:inline">Minhas marcas</span>
              </button>

              <button
                onClick={restaurarPadrao}
                disabled={restaurando}
                className="btn-outline p-2.5 sm:px-3 sm:py-2 text-sm gap-2"
                title="Restaurar categorias padrão"
                aria-label="Restaurar padrão"
              >
                {restaurando ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                <span className="hidden sm:inline">Restaurar padrão</span>
              </button>
              </div> {/* fecha row secundários */}
            </div> {/* fecha container ações */}
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════
            CARD DE RESUMO — valor + donut + navegação de mês
        ═══════════════════════════════════════════════════════ */}
        <div className="card rounded-3xl p-6 sm:p-8 animate-fade-in" style={{ animationDelay: '60ms' }}>
          <div className="flex flex-col lg:flex-row items-center gap-6">
            {/* Total */}
            <div className="flex-1 text-center lg:text-left">
              <p className="text-3xl sm:text-5xl font-bold text-foreground tabular tracking-tight leading-none">
                {ocultar ? '••••••••' : fmt(totalMesDespesa)}
              </p>
              <p className="text-muted-foreground text-sm mt-2">
                gasto em <span className="font-semibold text-foreground">{mesLabel}</span>
              </p>
            </div>

            {/* Donut interativo (mesmo dos Relatórios): passar/tocar destaca a fatia.
                ⚠️ `aspect-square` + `height="100%"` + raio em PORCENTAGEM: o
                gráfico escala com o container em vez de precisar de um raio por
                breakpoint. No mobile ele ocupa quase a largura da tela (é o
                conteúdo principal do card); no desktop divide a linha com o
                total e a navegação de mês, então fica em 240px. */}
            <div className="w-full max-w-[330px] mx-auto aspect-square flex-shrink-0 lg:w-[240px] lg:max-w-none">
              {dadosPie.length > 0 ? (
                <CategoryDonut
                  data={dadosPie} showList={false} compacto
                  height="100%" innerRadius="62%" outerRadius="90%"
                />
              ) : (
                <div className="w-full h-full rounded-full border-[14px] border-muted/40 flex items-center justify-center">
                  <span className="text-xs text-muted-foreground text-center px-6">Sem gastos neste mês</span>
                </div>
              )}
            </div>

            {/* Navegação de mês */}
            <div className="flex items-center bg-muted/40 rounded-2xl p-1">
              <button
                onClick={() => setMesIdx(i => i - 1)}
                className="p-2 rounded-xl hover:bg-card transition-colors"
                title="Mês anterior"
              >
                <ChevronLeft size={16} className="text-muted-foreground" />
              </button>
              <div className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-foreground min-w-[160px] justify-center">
                <Calendar size={13} className="text-muted-foreground" />
                {mesLabel}
              </div>
              <button
                onClick={() => setMesIdx(i => i + 1)}
                className="p-2 rounded-xl hover:bg-card transition-colors"
                title="Próximo mês"
              >
                <ChevronRight size={16} className="text-muted-foreground" />
              </button>
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════
            FILTROS
        ═══════════════════════════════════════════════════════ */}
        <div className="card rounded-2xl p-3 flex flex-wrap items-center gap-2 animate-fade-in" style={{ animationDelay: '120ms' }}>
          {/* Busca */}
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Buscar categoria..."
              value={busca}
              onChange={e => setBusca(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-muted/40 border border-transparent focus:border-primary/40 focus:bg-card text-sm outline-none transition-all"
            />
          </div>

          {/* Filtro por TIPO (despesa/receita) — tudo junto por padrão */}
          <div className="relative">
            <select
              value={tipoTab}
              onChange={e => setTipoTab(e.target.value as TipoTab)}
              className="appearance-none pl-3 pr-9 py-2 rounded-xl bg-muted/40 border border-transparent focus:border-primary/40 focus:bg-card text-sm font-medium outline-none transition-all cursor-pointer"
            >
              <option value="todas">Todas ({totalDespesa + totalReceita})</option>
              <option value="despesa">Despesas ({totalDespesa})</option>
              <option value="receita">Receitas ({totalReceita})</option>
            </select>
            <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>

          {/* Filtro dropdown */}
          <div className="relative">
            <Filter size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <select
              value={filtro}
              onChange={e => setFiltro(e.target.value as Filtro)}
              className="appearance-none pl-9 pr-9 py-2 rounded-xl bg-muted/40 border border-transparent focus:border-primary/40 focus:bg-card text-sm font-medium outline-none transition-all cursor-pointer"
            >
              <option value="todas">Todas categorias</option>
              <option value="com_limite">Apenas com limite</option>
              <option value="sem_limite">Sem limite definido</option>
              <option value="com_subs">Com subcategorias</option>
              <option value="sem_subs">Sem subcategorias</option>
            </select>
            <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>

          {/* Toggle zeradas */}
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted/40 cursor-pointer hover:bg-muted/60 transition-colors">
            <input
              type="checkbox"
              checked={mostrarZeradas}
              onChange={e => setMostrarZeradas(e.target.checked)}
              className="w-4 h-4 accent-primary rounded"
            />
            <span className="text-xs font-medium text-foreground">Mostrar zeradas</span>
          </label>
        </div>

        {/* ═══════════════════════════════════════════════════════
            LISTA DE CATEGORIAS (accordion)
        ═══════════════════════════════════════════════════════ */}
        <div className="card rounded-3xl overflow-hidden animate-fade-in" style={{ animationDelay: '180ms' }}>
          {/* Cabeçalho da tabela */}
          <div className="px-5 py-3 border-b border-border bg-muted/20">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Categorias
            </p>
          </div>

          {/* Estado de erro */}
          {erroFetch ? (
            <div className="py-12 flex flex-col items-center text-center px-6">
              <div className="w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center mb-4">
                <ServerOff size={22} className="text-red-600 dark:text-red-400" />
              </div>
              <p className="text-sm font-semibold text-foreground">Não foi possível carregar as categorias</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-md leading-relaxed">
                {erroFetch}
              </p>
              <p className="text-[11px] text-muted-foreground mt-3 max-w-md leading-relaxed">
                Verifique se o backend está rodando em <code className="bg-muted px-1.5 py-0.5 rounded">{process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}</code> e se o token API está configurado.
              </p>
              <button
                onClick={carregar}
                className="btn btn-primary px-4 py-2 text-sm gap-2 mt-5"
              >
                <RefreshCw size={14} /> Tentar novamente
              </button>
            </div>
          ) : loading && arvoreFiltrada.length === 0 ? (
            <div className="py-10 flex items-center justify-center">
              <Loader2 size={20} className="animate-spin text-muted-foreground" />
            </div>
          ) : arvoreFiltrada.length === 0 ? (
            // Diferencia: nenhuma categoria existe x filtros não retornaram nada
            categorias.length === 0 ? (
              <div className="py-12 flex flex-col items-center text-center px-6">
                <div className="w-14 h-14 rounded-2xl bg-primary/15 flex items-center justify-center mb-4 text-2xl">
                  📦
                </div>
                <p className="text-sm font-semibold text-foreground">Nenhuma categoria cadastrada</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-md leading-relaxed">
                  Você ainda não tem categorias. Restaure as categorias padrão da Sora (Mercado, Transporte, Saúde, etc.) ou crie uma nova do zero.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
                  <button
                    onClick={restaurarPadrao}
                    disabled={restaurando}
                    className="btn btn-primary px-4 py-2 text-sm gap-2 shadow-glow-sm"
                  >
                    {restaurando ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    Restaurar categorias padrão
                  </button>
                  <button
                    onClick={() => setModalCat({})}
                    className="btn-outline px-4 py-2 text-sm gap-2"
                  >
                    <Plus size={14} /> Nova categoria
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-12 flex flex-col items-center text-center px-6">
                <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center mb-4">
                  <Filter size={22} className="text-muted-foreground" />
                </div>
                <p className="text-sm font-semibold text-foreground">Nenhuma categoria encontrada com os filtros</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                  Ajuste a busca ou o filtro para ver mais resultados.
                </p>
                <button
                  onClick={() => { setBusca(''); setFiltro('todas'); setMostrarZeradas(true); }}
                  className="btn-outline px-4 py-2 text-sm gap-2 mt-4"
                >
                  Limpar filtros
                </button>
              </div>
            )
          ) : (
            <div className="divide-y divide-border/60">
              {arvoreFiltrada.map((item, i) => (
                <CategoriaRow
                  key={item.pai.id}
                  item={item}
                  totalMes={item.pai.tipo === 'receita' ? totalMesReceita : totalMesDespesa}
                  ocultar={ocultar}
                  expandida={expandidas.has(item.pai.id)}
                  toggleExpand={() => toggleExpand(item.pai.id)}
                  onEditar={() => setModalCat({ edicao: item.pai })}
                  onExcluir={() => setConfirmDel(item.pai)}
                  onAddSub={() => setModalCat({ parentId: item.pai.id, parentNome: item.pai.nome })}
                  onDefinirLimite={() => setModalLim(item.pai)}
                  onEditarSub={(c) => setModalCat({ edicao: c })}
                  onExcluirSub={(c) => setConfirmDel(c)}
                  onMudarCor={handleMudarCor}
                  gastoSubFn={(nome: string) => valorDeNome(nome, item.pai.tipo)}
                  delay={i * 30}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* MODAIS */}
      {modalCat && phone && (
        <NovaCategoriaModal
          phone={phone}
          edicao={modalCat.edicao}
          parentId={modalCat.parentId}
          parentNome={modalCat.parentNome}
          parents={parentsParaDropdown}
          onClose={() => setModalCat(null)}
          onSuccess={carregar}
        />
      )}

      {modalLim && phone && (
        <DefinirLimiteModal
          phone={phone}
          categoria={modalLim}
          limiteExistente={limiteDeNome(modalLim.nome) || null}
          mesRef={mesRef}
          onClose={() => setModalLim(null)}
          onSuccess={carregar}
        />
      )}

      {modalMarcas && phone && (
        <GerenciarMarcasModal phone={phone} onClose={() => setModalMarcas(false)} />
      )}

      {confirmDel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setConfirmDel(null)}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className="relative w-full max-w-sm bg-card rounded-3xl shadow-2xl overflow-hidden border border-border animate-fade-in"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-6">
              <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center mb-4">
                <AlertCircle size={22} className="text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-base font-bold text-foreground">Excluir categoria?</h3>
              <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">
                Tem certeza que deseja excluir <strong className="text-foreground">{confirmDel.nome}</strong>? Esta ação é permanente.
              </p>
              <div className="flex items-center justify-end gap-2 mt-5">
                <button onClick={() => setConfirmDel(null)} className="btn-ghost px-4 py-2 text-sm">
                  Cancelar
                </button>
                <button
                  onClick={() => handleDeletar(confirmDel)}
                  className="btn-danger px-4 py-2 text-sm gap-2 inline-flex items-center"
                >
                  <Trash2 size={14} /> Excluir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// LINHA DE CATEGORIA (accordion)
// ─────────────────────────────────────────────────────────────
interface CategoriaRowProps {
  item: {
    pai: Categoria;
    filhos: Categoria[];
    gastoTotal: number;
    gastoProprio: number;
    gastoFilhos: number;
    limite?: Limite;
  };
  totalMes: number;
  ocultar: boolean;
  expandida: boolean;
  toggleExpand: () => void;
  onEditar: () => void;
  onExcluir: () => void;
  onAddSub: () => void;
  onDefinirLimite: () => void;
  onEditarSub: (c: Categoria) => void;
  onExcluirSub: (c: Categoria) => void;
  onMudarCor: (c: Categoria, cor: number | string) => void;
  gastoSubFn: (nome: string) => number;
  delay: number;
}

function CategoriaRow({
  item, totalMes, ocultar, expandida, toggleExpand,
  onEditar, onExcluir, onAddSub, onDefinirLimite,
  onEditarSub, onExcluirSub, onMudarCor, gastoSubFn, delay,
}: CategoriaRowProps) {
  const fmt = useDinheiro();
  const { pai, filhos, gastoTotal, limite } = item;
  const { fg: cor, bg: corBg } = normalizaCor(pai.cor, pai.nome);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  // Fecha picker ao clicar fora
  useEffect(() => {
    if (!pickerOpen) return;
    function onDoc(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [pickerOpen]);

  // ── Menu de ações (mobile) ────────────────────────────────────────────────
  // ⚠️ Editar + subcategoria + excluir são 3 alvos de 44pt = ~130px. Numa tela
  // de 375 isso não cabe junto com ícone, nome, valor e porcentagem — era por
  // isso que a linha vivia num `overflow-x-auto` e o usuário tinha de arrastar
  // pro lado pra ver o que existia. Regra `overflow-menu`: ação que não cabe
  // vai pro "mais", nunca espremida. No desktop sobra espaço e os três seguem
  // visíveis.
  // ⚠️ O MENU VAI PRO BODY POR PORTAL, ancorado na posição medida do botão.
  // Bug real (set/2026, iPad): os itens "Definir limite", "Nova subcategoria"
  // e "Excluir" não recebiam toque nenhum. A causa NÃO era o toque — era
  // EMPILHAMENTO. O wrapper da linha tem `animate-fade-in`, cujo keyframe usa
  // `transform` e o atalho aplica `animation-fill-mode: both`: o transform FICA
  // aplicado pra sempre depois da animação, e transform não-none cria stacking
  // context. Com isso o menu `absolute z-30` ficava preso DENTRO da linha e não
  // subia acima das linhas seguintes, que pintam depois na ordem do DOM — elas
  // cobriam o menu e engoliam o toque. Medido numa bancada com Playwright:
  // `elementFromPoint` no centro de cada item devolvia a linha de baixo, não o
  // botão. Só "Editar categoria" (o 1º, ainda sobre a área da própria linha)
  // escapava — exatamente os 3 que o cliente listou.
  // O portal resolve junto o `overflow-hidden` do card da lista, que cortava o
  // menu da ÚLTIMA categoria. Mesmo padrão do menu de ações em
  // TransacoesClient.tsx. z-index NÃO resolveria: dentro de um stacking
  // context ele não alcança os irmãos de fora.
  const [menuOpen, setMenuOpen] = useState(false);
  const btnMenuRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!menuOpen || !btnMenuRef.current) { setMenuPos(null); return; }
    const r = btnMenuRef.current.getBoundingClientRect();
    setMenuPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    function onEsc(e: KeyboardEvent) { if (e.key === 'Escape') setMenuOpen(false); }
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [menuOpen]);

  // % em relação ao total OU ao limite (preferimos limite se houver)
  const pctTotal = totalMes > 0 ? Math.min((gastoTotal / totalMes) * 100, 100) : 0;
  const pctLimite = limite?.limite_mensal
    ? Math.round((gastoTotal / limite.limite_mensal) * 100)
    : 0;
  const corBarra = limite?.limite_mensal ? corPctLimite(pctLimite) : cor;

  // ⚠️ `relative z-30` enquanto o seletor de cor está aberto. O
  // `animate-fade-in` deixa um `transform` permanente (fill-mode: both), que
  // faz desta linha um stacking context — sem elevar a linha inteira, o
  // seletor `absolute` fica preso nela e as linhas de baixo o cobrem,
  // engolindo o toque. Mesmo bug do menu de ações (que foi pro portal).
  return (
    <div className={`animate-fade-in ${pickerOpen ? 'relative z-30' : ''}`}
         style={{ animationDelay: `${delay}ms` }}>
      {/* ⚠️ SEM SCROLL HORIZONTAL. Antes a linha vivia num `overflow-x-auto`
          com `min-w-[520px]`: no celular metade da informação ficava fora da
          tela e só aparecia arrastando pro lado — inclusive os botões de ação,
          que a pessoa nem sabia que existiam. Agora tudo cabe em 375px, com a
          barra de progresso ocupando a largura inteira LOGO ABAIXO da linha em
          vez de disputar espaço com ela. */}
      <div className="hover:bg-muted/30 transition-colors group">
        <div className="px-3 sm:px-5 py-2.5">
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Chevron */}
          <button
            onClick={toggleExpand}
            className="p-1 -ml-1 rounded-lg hover:bg-muted transition-colors flex-shrink-0"
            disabled={filhos.length === 0}
            style={{ opacity: filhos.length === 0 ? 0.2 : 1 }}
            title={expandida ? 'Recolher' : 'Expandir'}
            aria-expanded={expandida}
          >
            {expandida
              ? <ChevronUp size={14} className="text-muted-foreground" />
              : <ChevronDown size={14} className="text-muted-foreground" />}
          </button>

          {/* Ícone clicável — abre paleta de cores em popover */}
          <div className="relative flex-shrink-0" ref={pickerRef}>
            <button
              onClick={() => setPickerOpen(v => !v)}
              className="block focus:outline-none rounded-xl ring-2 ring-transparent hover:ring-primary/40 transition-all"
              title="Mudar cor da categoria"
              aria-label="Mudar cor"
            >
              <CategoriaIcon
                nome={pai.nome}
                icone={pai.icone}
                bg={corBg}
                color={cor}
                size={36}
              />
            </button>

            {pickerOpen && (
              <div
                className="absolute z-20 top-full left-0 mt-2 p-2.5 rounded-2xl bg-card shadow-2xl border border-border animate-fade-in"
                style={{ minWidth: 192 }}
                onClick={e => e.stopPropagation()}
              >
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2 px-0.5">
                  Cor da categoria
                </p>
                <div className="grid grid-cols-6 gap-1.5">
                  {PALETA_CORES.map(({ hue: h, label }) => {
                    const ativa = typeof pai.cor === 'number' && pai.cor === h;
                    return (
                      <button
                        key={h}
                        onClick={() => { onMudarCor(pai, h); setPickerOpen(false); }}
                        title={label}
                        aria-label={label}
                        aria-pressed={ativa}
                        className={`w-7 h-7 rounded-full transition-transform hover:scale-110 ${
                          ativa ? 'ring-2 ring-offset-2 ring-offset-card scale-110' : ''
                        }`}
                        style={{
                          background: `hsl(${h} 65% 50%)`,
                          // @ts-ignore
                          '--tw-ring-color': `hsl(${h} 65% 50%)`,
                        } as any}
                      />
                    );
                  })}
                </div>

                {/* Sóbrias — mesmo pedido de cliente do modal de categoria
                    (26/09/2026). Fileira própria, mesmo motivo: famílias
                    visuais diferentes, misturar dificulta escanear. */}
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-2.5 mb-2 px-0.5">
                  Sóbrias
                </p>
                <div className="grid grid-cols-6 gap-1.5">
                  {PALETA_SOBRIAS.map(({ hex, label }) => {
                    const ativa = pai.cor === hex;
                    return (
                      <button
                        key={hex}
                        onClick={() => { onMudarCor(pai, hex); setPickerOpen(false); }}
                        title={label}
                        aria-label={label}
                        aria-pressed={ativa}
                        className={`w-7 h-7 rounded-full transition-transform hover:scale-110 ${
                          ativa ? 'ring-2 ring-offset-2 ring-offset-card scale-110' : ''
                        }`}
                        style={{
                          background: hex,
                          // @ts-ignore
                          '--tw-ring-color': hex,
                        } as any}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Nome + valor. Duas linhas empilhadas: é o que libera a largura
              que os 3 botões de ação ocupavam e faz tudo caber em 375px. */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-[13px] sm:text-sm font-semibold text-foreground truncate">{pai.nome}</p>
              {filhos.length > 0 && (
                <span className="text-[9px] font-bold text-muted-foreground bg-muted/60 px-1.5 py-px rounded-full flex-shrink-0">
                  {filhos.length}
                </span>
              )}
            </div>
            {/* "gasto | limite" — o par diz sozinho se estourou, sem depender
                da COR da barra (regra color-not-only). Sem limite, vira um
                atalho pra definir um. */}
            <div className="flex items-center gap-1 mt-0.5 text-[11px] leading-tight tabular">
              <span className="text-muted-foreground">{ocultar ? '•••••' : fmt(gastoTotal)}</span>
              {limite?.limite_mensal ? (
                <>
                  <span className="text-muted-foreground/40">|</span>
                  <button
                    onClick={onDefinirLimite}
                    className="font-bold hover:underline"
                    style={{ color: pctLimite > 100 ? corPctLimite(pctLimite) : undefined }}
                    title="Editar limite"
                  >
                    {ocultar ? '•••••' : fmt(limite.limite_mensal)}
                  </button>
                </>
              ) : (
                <button
                  onClick={onDefinirLimite}
                  className="inline-flex items-center gap-0.5 text-muted-foreground/70 hover:text-foreground transition-colors"
                  title="Definir limite"
                >
                  <Target size={10} /> definir limite
                </button>
              )}
            </div>
          </div>

          {/* Ações: no desktop os três botões; no mobile um "mais". */}
          <div className="hidden lg:flex items-center gap-1 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex-shrink-0">
            <button onClick={onEditar} className="p-2 rounded-lg hover:bg-muted transition-colors" title="Editar" aria-label={`Editar ${pai.nome}`}>
              <Pencil size={14} className="text-muted-foreground" />
            </button>
            <button onClick={onAddSub} className="p-2 rounded-lg hover:bg-muted transition-colors" title="Adicionar subcategoria" aria-label={`Adicionar subcategoria em ${pai.nome}`}>
              <FolderPlus size={14} className="text-muted-foreground" />
            </button>
            <button onClick={onExcluir} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors" title="Excluir" aria-label={`Excluir ${pai.nome}`}>
              <Trash2 size={14} className="text-muted-foreground hover:text-red-500" />
            </button>
          </div>

          <div className="lg:hidden flex-shrink-0">
            <button
              ref={btnMenuRef}
              onClick={() => setMenuOpen(v => !v)}
              className="p-2 -mr-1 rounded-lg hover:bg-muted active:bg-muted transition-colors"
              aria-label={`Ações de ${pai.nome}`}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <MoreVertical size={16} className="text-muted-foreground" />
            </button>
            {mounted && menuOpen && menuPos && createPortal(
              <>
                {/* Backdrop fecha o menu. Substitui o antigo listener de
                    `mousedown` no document: aqui o alvo do toque é sempre o
                    backdrop ou o item, sem depender de `contains()`. */}
                <div className="fixed inset-0 z-[60]" onClick={() => setMenuOpen(false)} />
                <div
                  role="menu"
                  className="fixed z-[61] py-1 min-w-[184px] rounded-2xl bg-card shadow-2xl border border-border animate-fade-in"
                  style={{ top: menuPos.top, right: menuPos.right }}
                >
                <button role="menuitem" onClick={() => { setMenuOpen(false); onEditar(); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-foreground hover:bg-muted transition-colors text-left">
                  <Pencil size={14} className="text-muted-foreground" /> Editar categoria
                </button>
                <button role="menuitem" onClick={() => { setMenuOpen(false); onDefinirLimite(); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-foreground hover:bg-muted transition-colors text-left">
                  <Target size={14} className="text-muted-foreground" /> {limite?.limite_mensal ? 'Editar limite' : 'Definir limite'}
                </button>
                <button role="menuitem" onClick={() => { setMenuOpen(false); onAddSub(); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-foreground hover:bg-muted transition-colors text-left">
                  <FolderPlus size={14} className="text-muted-foreground" /> Nova subcategoria
                </button>
                <div className="h-px bg-border my-1" />
                <button role="menuitem" onClick={() => { setMenuOpen(false); onExcluir(); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-left">
                  <Trash2 size={14} /> Excluir
                </button>
                </div>
              </>,
              document.body,
            )}
          </div>
        </div>

        {/* Barra: largura INTEIRA, embaixo. Fora da linha ela para de disputar
            espaço com nome e valor — era o que forçava o scroll horizontal. */}
        {/* ⚠️ Os aria-* vão ARREDONDADOS. `pctTotal` é fração crua
            (92.72051394344003) — na largura da barra dá no mesmo, mas o leitor
            de tela ANUNCIA o número, e ninguém quer ouvir catorze casas. */}
        <div
          className="w-full h-1.5 rounded-full bg-muted overflow-hidden mt-2"
          role="progressbar"
          aria-valuenow={Math.round(limite?.limite_mensal ? Math.min(pctLimite, 100) : pctTotal)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={limite?.limite_mensal
            ? `${Math.round(pctLimite)}% do limite de ${pai.nome}`
            : `${Math.round(pctTotal)}% do total gasto no mês`}
        >
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${limite?.limite_mensal ? Math.min(pctLimite, 100) : pctTotal}%`,
              background: corBarra,
            }}
          />
        </div>
        </div> {/* fecha o bloco da linha */}
      </div>

      {/* Subcategorias */}
      {expandida && filhos.length > 0 && (
        <div className="bg-muted/15 border-t border-border/40">
          {filhos.map(filho => {
            const { fg: corF, bg: corFBg } = normalizaCor(filho.cor ?? pai.cor, filho.nome);
            const gastoF = gastoSubFn(filho.nome);
            const pctF = gastoTotal > 0 ? (gastoF / gastoTotal) * 100 : 0;

            return (
              <div
                key={filho.id}
                className="pl-12 sm:pl-16 pr-3 sm:pr-5 py-2.5 hover:bg-muted/30 transition-colors group relative"
              >
                {/* Linha lateral indicando hierarquia */}
                <div className="absolute left-7 sm:left-10 top-0 bottom-0 w-px bg-border/60" />

                <div className="flex items-center gap-3">
                  {/* Emoji ou logo da marca (Netflix, Spotify, etc.) */}
                  <CategoriaIcon
                    nome={filho.nome}
                    icone={filho.icone}
                    bg={corFBg}
                    color={corF}
                    size={32}
                    rounded="rounded-lg"
                  />

                  <p className="text-sm text-foreground flex-1 truncate">{filho.nome}</p>

                  {/* Valor + barra menor */}
                  <div className="hidden sm:flex flex-col items-end gap-1 min-w-[200px]">
                    <p className="text-sm text-foreground tabular">
                      {ocultar ? '•••••' : fmt(gastoF)}
                    </p>
                    <div className="w-28 h-1 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${Math.min(pctF, 100)}%`, background: corF }}
                      />
                    </div>
                  </div>

                  {/* Espaço reservado para alinhar com limite (vazio nas subs) */}
                  <div className="hidden md:block min-w-[140px]" />

                  {/* Ações */}
                  <div className="flex items-center gap-0.5 -my-1 lg:my-0 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex-shrink-0">
                    <button
                      onClick={() => onEditarSub(filho)}
                      className="p-2.5 lg:p-1.5 rounded-lg hover:bg-muted active:bg-muted transition-colors"
                      title="Editar"
                      aria-label={`Editar ${filho.nome}`}
                    >
                      <Pencil className="w-3.5 h-3.5 lg:w-3 lg:h-3 text-muted-foreground" />
                    </button>
                    <button
                      onClick={() => onExcluirSub(filho)}
                      className="p-2.5 lg:p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      title="Excluir"
                      aria-label={`Excluir ${filho.nome}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3 text-muted-foreground hover:text-red-500" />
                    </button>
                  </div>
                </div>

                {/* Mobile valor */}
                <div className="flex sm:hidden items-center justify-end mt-1 ml-11">
                  <p className="text-xs text-foreground tabular">
                    {ocultar ? '•••••' : fmt(gastoF)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
