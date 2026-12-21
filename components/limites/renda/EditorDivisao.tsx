'use client';

// =============================================================================
// Editor da divisão da renda (aba Limites → "Pela renda").
//
// No celular ocupa a tela inteira (folha); no computador é uma janela de até
// 2xl. O rodapé fica sempre à vista com a régua e o "faltam X%": é a pergunta
// que a pessoa faz a cada número que digita.
//
// ⚠️ Modal via createPortal(document.body), regra do projeto: dentro de um
// card com transform/backdrop-blur ele ficaria preso atrás do conteúdo.
// ⚠️ Quem decide se o plano vale é o backend (`limparPlano`). Aqui só se evita
// mandar o que ele recusaria; se recusar mesmo assim, o texto dele aparece.
// =============================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Plus, Trash2, Check, Loader2, Search, ChevronDown, AlertCircle, CheckCircle2, Bell,
} from 'lucide-react';
import { api } from '@/lib/api';
import { parseNumeroDigitado } from '@/lib/formato-br';
import { useDinheiro, useSimboloMoeda } from '@/lib/moeda-base';
import { useValores } from '@/lib/valores-ocultos';
import {
  CORES_POTE, NOMES_COR, ICONES_POTE, CATEGORIAS_APORTE, MAX_POTES, corDoPote, IconePote, fmtPct, limpaCat, novoId,
  motivoParaNaoSalvar, type Pote, type PlanoParaSalvar, type DivisaoDoMes,
} from '@/lib/divisao-renda';
import { Regua, type CategoriaDoGrupo } from './DivisaoRenda';

const paraTexto = (n: number, modo: 'pct' | 'valor') =>
  !Number.isFinite(n) ? '' : modo === 'pct'
    ? String(Math.round(n * 100) / 100).replace('.', ',')
    : n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const lerNumero = (t: string, modo: 'pct' | 'valor') =>
  parseNumeroDigitado(t, { dinheiro: modo === 'valor' });

export default function EditorDivisao({
  inicial, existe, categorias, rendaAutomatica, rendaAproximada, onFechar, onSalvo, onApagado,
}: {
  inicial: PlanoParaSalvar;
  existe: boolean;
  categorias: CategoriaDoGrupo[];
  rendaAutomatica: number;
  rendaAproximada: boolean;
  onFechar: () => void;
  onSalvo: (d: DivisaoDoMes) => void;
  onApagado: () => void;
}) {
  const fmt = useDinheiro();
  const simbolo = useSimboloMoeda();
  const { ocultos } = useValores();
  const v = (n: number) => (ocultos ? '••••' : fmt(n));

  const [modo, setModo] = useState(inicial.modo);
  const [base, setBase] = useState(inicial.base);
  const [rendaTxt, setRendaTxt] = useState(inicial.renda_fixa ? paraTexto(inicial.renda_fixa, 'valor') : '');
  const [alerta, setAlerta] = useState(inicial.alerta_ativo);
  const [potes, setPotes] = useState<Pote[]>(inicial.potes);
  const [textos, setTextos] = useState<Record<string, string>>(
    () => Object.fromEntries(inicial.potes.map((p) => [p.id, paraTexto(p.valor, inicial.modo)])),
  );
  const [aberto, setAberto] = useState<string | null>(null);
  const [aparencia, setAparencia] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const novoRef = useRef<string | null>(null);
  // Foto do plano ao abrir, pra saber se há mudança não salva.
  const [inicialJson] = useState(() => JSON.stringify(inicial));

  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = antes; };
  }, []);

  const renda = base === 'fixa' ? (lerNumero(rendaTxt, 'valor') || 0) : rendaAutomatica;
  const plano: PlanoParaSalvar = {
    modo, base, alerta_ativo: alerta, potes,
    renda_fixa: base === 'fixa' ? (Number.isFinite(lerNumero(rendaTxt, 'valor')) ? lerNumero(rendaTxt, 'valor') : null) : (inicial.renda_fixa ?? null),
  };
  const motivo = motivoParaNaoSalvar(plano);
  const soma = potes.reduce((s, p) => s + (Number(p.valor) || 0), 0);
  const sujo = JSON.stringify(plano) !== inicialJson;

  const fechar = () => {
    if (salvando) return;
    if (sujo && !window.confirm('Sair sem salvar a divisão?')) return;
    onFechar();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  // Foco no nome do pote que acabou de ser criado.
  useEffect(() => {
    if (!novoRef.current) return;
    document.getElementById(`pote-nome-${novoRef.current}`)?.focus();
    novoRef.current = null;
  }, [potes.length]);

  // ── Mudanças ──
  const mudarPote = (id: string, m: Partial<Pote>) => setPotes((ps) => ps.map((p) => (p.id === id ? { ...p, ...m } : p)));

  const mudarValor = (id: string, t: string) => {
    setTextos((x) => ({ ...x, [id]: t }));
    const n = lerNumero(t, modo);
    mudarPote(id, { valor: Number.isFinite(n) ? n : NaN });
  };

  // Trocar o modo converte os números pela renda de agora, pra pessoa não
  // recomeçar do zero: 50% de R$ 10.000 vira R$ 5.000 e volta.
  const mudarModo = (novo: 'pct' | 'valor') => {
    if (novo === modo) return;
    const conv = potes.map((p) => {
      const n = Number(p.valor) || 0;
      const valor = renda > 0
        ? (novo === 'valor' ? Math.round(renda * n) / 100 : Math.round((n / renda) * 10000) / 100)
        : 0;
      return { ...p, valor };
    });
    setPotes(conv);
    setTextos(Object.fromEntries(conv.map((p) => [p.id, renda > 0 ? paraTexto(p.valor, novo) : ''])));
    setModo(novo);
  };

  const adicionar = () => {
    if (potes.length >= MAX_POTES) return;
    const usadas = new Set(potes.map((p, i) => corDoPote(p, i)));
    const cor = CORES_POTE.find((c) => !usadas.has(c)) || CORES_POTE[potes.length % CORES_POTE.length];
    const falta = modo === 'pct' ? Math.max(0, Math.round((100 - soma) * 100) / 100) : 0;
    const id = novoId();
    novoRef.current = id;
    setPotes((ps) => [...ps, { id, nome: '', tipo: 'gasto', valor: falta, categorias: [], cor, icone: 'brilho' }]);
    setTextos((x) => ({ ...x, [id]: falta ? paraTexto(falta, modo) : '' }));
    setAberto(id);
  };

  const remover = (id: string) => setPotes((ps) => ps.filter((p) => p.id !== id));

  // Uma categoria mora num pote só: escolher aqui tira de onde estava.
  const alternarCategoria = (id: string, nome: string) => {
    const k = limpaCat(nome);
    setPotes((ps) => {
      const jaAqui = ps.find((p) => p.id === id)?.categorias.some((c) => limpaCat(c) === k);
      return ps.map((p) => {
        const sem = p.categorias.filter((c) => limpaCat(c) !== k);
        if (p.id !== id) return { ...p, categorias: sem };
        return { ...p, categorias: jaAqui ? sem : [...sem, nome] };
      });
    });
  };

  // Só um pote recebe o resto.
  const alternarResto = (id: string) => setPotes((ps) => ps.map((p) => ({ ...p, resto: p.id === id ? !p.resto : false })));

  const mudarTipo = (id: string, tipo: Pote['tipo']) => mudarPote(id, tipo === 'guardar' ? { tipo, resto: false } : { tipo });

  async function salvar() {
    if (motivo) { setErro(motivo); return; }
    setSalvando(true); setErro(null);
    try {
      const r = await api.limites.salvarRenda({ ...plano, potes: potes.map((p) => ({ ...p, nome: p.nome.trim() })) });
      onSalvo(r.plano);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar a divisão.');
    } finally { setSalvando(false); }
  }

  async function apagar() {
    if (!confirmarApagar) { setConfirmarApagar(true); return; }
    setSalvando(true); setErro(null);
    try { await api.limites.apagarRenda(); onApagado(); } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui apagar a divisão.');
    } finally { setSalvando(false); setConfirmarApagar(false); }
  }

  // ── Categorias do grupo (só de gasto), mãe + filhas ──
  const grupos = useMemo(() => {
    // Fora o que nunca conta como gasto (ajuste de saldo, transferência, pagamento
    // de fatura — `ehTransferencia` no backend): escolher isso num pote não mediria nada.
    const nuncaGasto = (n: string) => /^(ajuste|transfer|pagamento de fatura)/.test(limpaCat(n));
    const desp = categorias.filter((c) => c.tipo !== 'receita' && !nuncaGasto(c.nome));
    const maes = desp.filter((c) => !c.parent_id);
    return maes.map((m) => ({ mae: m, filhas: desp.filter((c) => c.parent_id === m.id) }));
  }, [categorias]);

  const dono = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; cor: string }>();
    potes.forEach((p, i) => p.categorias.forEach((c) => m.set(limpaCat(c), { id: p.id, nome: p.nome || `Pote ${i + 1}`, cor: corDoPote(p, i) })));
    return m;
  }, [potes]);

  // ── Status do rodapé ──
  const dif = Math.round((100 - soma) * 100) / 100;
  const status = modo === 'pct'
    ? dif === 0 ? { tom: 'ok', texto: 'Fechou 100% da renda' }
      : dif > 0 ? { tom: 'falta', texto: `Faltam ${fmtPct(dif)}` } : { tom: 'passou', texto: `Passou ${fmtPct(-dif)}` }
    : renda > 0
      ? soma <= renda
        ? { tom: soma === renda ? 'ok' : 'falta', texto: soma === renda ? 'Fechou a renda inteira' : `Sobram ${v(renda - soma)} sem pote` }
        : { tom: 'passou', texto: `Passou ${v(soma - renda)} da renda` }
      : { tom: 'falta', texto: `${v(soma)} distribuídos` };

  // Só abre depois de um toque, então nunca renderiza no servidor; a guarda
  // fica por segurança (o portal precisa do document).
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end md:items-center justify-center md:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={fechar} aria-hidden />

      <div role="dialog" aria-modal="true" aria-labelledby="editor-divisao-titulo"
           className="relative w-full md:max-w-2xl h-[100dvh] md:h-auto md:max-h-[90dvh] bg-card md:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-fade-in"
           style={{ border: '1px solid hsl(var(--border))' }}>

        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-border shrink-0"
             style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
          <div className="min-w-0">
            <h2 id="editor-divisao-titulo" className="text-lg font-bold text-foreground leading-tight">Dividir a renda</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Para onde vai cada parte do que entra no mês.</p>
          </div>
          <button onClick={fechar} aria-label="Fechar" className="w-11 h-11 -mr-2 rounded-xl flex items-center justify-center hover:bg-muted transition-colors">
            <X size={20} className="text-muted-foreground" />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-6 space-y-8">

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <Campo titulo="Como dividir">
              <Segmentado rotulo="Como dividir" valor={modo} onMudar={mudarModo}
                          opcoes={[{ v: 'pct', l: 'Em porcentagem' }, { v: 'valor', l: 'Em valores' }]} />
            </Campo>
            <Campo titulo="Renda do mês">
              <Segmentado rotulo="Renda do mês" valor={base} onMudar={(b) => setBase(b)}
                          opcoes={[{ v: 'automatica', l: 'Automática' }, { v: 'fixa', l: 'Valor fixo' }]} />
            </Campo>
            <div className="sm:col-span-2 -mt-3">
              {base === 'automatica' ? (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Soma as receitas lançadas no mês e as receitas fixas que ainda vão entrar.
                  Agora: <span className="font-semibold text-foreground tabular">{v(rendaAutomatica)}</span>
                  {rendaAproximada ? ' (estimativa)' : ''}.
                </p>
              ) : (
                <label className="block">
                  <span className="sr-only">Renda do mês</span>
                  <div className="relative max-w-xs">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">{simbolo}</span>
                    <input value={rendaTxt} onChange={(e) => setRendaTxt(e.target.value)} inputMode="decimal"
                           placeholder="0,00" className="input text-base tabular min-h-[44px]" style={{ paddingLeft: `${simbolo.length * 9 + 18}px` }} />
                  </div>
                  <span className="block text-xs text-muted-foreground mt-1.5">Bom para renda que varia: o plano não muda a cada receita lançada.</span>
                </label>
              )}
            </div>
          </section>

          <section aria-labelledby="potes-titulo">
            <div className="flex items-baseline justify-between gap-3 mb-3">
              <h3 id="potes-titulo" className="text-sm font-bold text-foreground">Potes</h3>
              <span className="text-xs text-muted-foreground tabular">{potes.length} de {MAX_POTES}</span>
            </div>
            <ul className="space-y-3">
              {potes.map((p, i) => (
                <EditorPote
                  key={p.id} pote={p} indice={i} modo={modo} renda={renda} simbolo={simbolo} v={v}
                  texto={textos[p.id] ?? ''} podeRemover={potes.length > 1}
                  aberto={aberto === p.id} aparenciaAberta={aparencia === p.id}
                  grupos={grupos} dono={dono}
                  onNome={(nome) => mudarPote(p.id, { nome })}
                  onValor={(t) => mudarValor(p.id, t)}
                  onTipo={(t) => mudarTipo(p.id, t)}
                  onAbrir={() => setAberto(aberto === p.id ? null : p.id)}
                  onAparencia={() => setAparencia(aparencia === p.id ? null : p.id)}
                  onCor={(cor) => mudarPote(p.id, { cor })}
                  onIcone={(icone) => mudarPote(p.id, { icone })}
                  onCategoria={(nome) => alternarCategoria(p.id, nome)}
                  onResto={() => alternarResto(p.id)}
                  onRemover={() => remover(p.id)}
                />
              ))}
            </ul>
            {potes.length < MAX_POTES && (
              <button onClick={adicionar}
                      className="mt-3 w-full min-h-[48px] rounded-2xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors flex items-center justify-center gap-2"
                      style={{ border: '1.5px dashed hsl(var(--border))' }}>
                <Plus size={16} /> Adicionar pote
              </button>
            )}
          </section>

          <section className="flex items-start justify-between gap-4 rounded-2xl bg-muted/40 p-4">
            <div className="flex items-start gap-3 min-w-0">
              <Bell size={18} className="text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-foreground">Avisar no WhatsApp</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">Quando um pote de gastos chegar a 80% e a 100%.</p>
              </div>
            </div>
            <Interruptor ligado={alerta} onMudar={setAlerta} rotulo="Avisar no WhatsApp" />
          </section>
        </div>

        {/* Rodapé */}
        <div className="shrink-0 border-t border-border px-5 sm:px-6 pt-4 bg-card"
             style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
          <Regua altura={8} rotulo={`Distribuição: ${status.texto}`}
                 fatias={[
                   ...potes.map((p, i) => ({ id: p.id, cor: corDoPote(p, i), peso: Number(p.valor) || 0, uso: 1 })),
                   ...(modo === 'pct' && dif > 0 ? [{ id: '_falta', cor: 'hsl(var(--muted-foreground))', peso: dif }] : []),
                   ...(modo === 'valor' && renda > soma ? [{ id: '_falta', cor: 'hsl(var(--muted-foreground))', peso: renda - soma }] : []),
                 ]} />
          <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
            <p aria-live="polite" className={`text-sm font-semibold flex items-center gap-1.5 tabular ${
              status.tom === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : status.tom === 'passou' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {status.tom === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
              {status.texto}
            </p>
            <div className="flex items-center gap-2 ml-auto">
              {existe && (
                <button onClick={apagar} disabled={salvando}
                        className={`min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors ${confirmarApagar ? 'bg-red-600 text-white hover:bg-red-700' : 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'}`}>
                  {confirmarApagar ? 'Confirmar: apagar' : 'Apagar divisão'}
                </button>
              )}
              <button onClick={salvar} disabled={salvando}
                      className="btn btn-primary min-h-[44px] px-5 text-sm gap-2 disabled:opacity-50">
                {salvando ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                Salvar divisão
              </button>
            </div>
          </div>
          {erro && (
            <p role="alert" className="mt-3 text-xs font-medium text-red-600 dark:text-red-400 flex items-start gap-1.5">
              <AlertCircle size={13} className="mt-px shrink-0" /> {erro}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ── Um pote ─────────────────────────────────────────────────────────────────

function EditorPote({
  pote, indice, modo, renda, simbolo, v, texto, podeRemover, aberto, aparenciaAberta, grupos, dono,
  onNome, onValor, onTipo, onAbrir, onAparencia, onCor, onIcone, onCategoria, onResto, onRemover,
}: {
  pote: Pote; indice: number; modo: 'pct' | 'valor'; renda: number; simbolo: string; v: (n: number) => string;
  texto: string; podeRemover: boolean; aberto: boolean; aparenciaAberta: boolean;
  grupos: { mae: CategoriaDoGrupo; filhas: CategoriaDoGrupo[] }[];
  dono: Map<string, { id: string; nome: string; cor: string }>;
  onNome: (s: string) => void; onValor: (t: string) => void; onTipo: (t: Pote['tipo']) => void;
  onAbrir: () => void; onAparencia: () => void; onCor: (c: string) => void; onIcone: (i: string) => void;
  onCategoria: (nome: string) => void; onResto: () => void; onRemover: () => void;
}) {
  const cor = corDoPote(pote, indice);
  const n = Number(pote.valor) || 0;
  const emDinheiro = modo === 'pct' ? (renda * n) / 100 : n;
  const emPct = modo === 'valor' && renda > 0 ? (n / renda) * 100 : null;
  const resumo = pote.resto
    ? ['Gastos sem pote', ...pote.categorias]
    : pote.categorias;

  return (
    <li className="rounded-2xl p-3.5 sm:p-4" style={{ border: '1px solid hsl(var(--border))', background: 'hsl(var(--bg-card))' }}>
      <div className="flex items-center gap-2.5">
        <button onClick={onAparencia} aria-expanded={aparenciaAberta} aria-label={`Cor e ícone de ${pote.nome || 'novo pote'}`}
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                style={{ background: `color-mix(in srgb, ${cor} 15%, transparent)` }}>
          <IconePote icone={pote.icone} size={19} style={{ color: cor }} />
        </button>
        <label className="flex-1 min-w-0">
          <span className="sr-only">Nome do pote</span>
          <input id={`pote-nome-${pote.id}`} value={pote.nome} onChange={(e) => onNome(e.target.value)} maxLength={40}
                 placeholder="Nome do pote" className="input text-base font-semibold min-h-[44px]" />
        </label>
        <button onClick={onRemover} disabled={!podeRemover} aria-label={`Remover ${pote.nome || 'pote'}`}
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors disabled:opacity-30 disabled:pointer-events-none">
          <Trash2 size={17} />
        </button>
      </div>

      {aparenciaAberta && (
        <div className="mt-3 rounded-xl bg-muted/40 p-3 space-y-3">
          <div role="radiogroup" aria-label="Cor" className="flex flex-wrap gap-2">
            {CORES_POTE.map((c, ic) => (
              <button key={c} role="radio" aria-checked={cor === c} aria-label={NOMES_COR[ic]} title={NOMES_COR[ic]} onClick={() => onCor(c)}
                      className="w-9 h-9 rounded-full flex items-center justify-center transition-transform active:scale-90"
                      style={{ background: c, boxShadow: cor === c ? `0 0 0 2px hsl(var(--bg-card)), 0 0 0 4px ${c}` : undefined }}>
                {cor === c && <Check size={15} className="text-white" />}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Ícone" className="grid grid-cols-6 gap-1.5">
            {Object.entries(ICONES_POTE).map(([k, { Icone: I, rotulo }]) => {
              const sel = (pote.icone || 'carrinho') === k;
              return (
                <button key={k} role="radio" aria-checked={sel} aria-label={rotulo} title={rotulo} onClick={() => onIcone(k)}
                        className={`h-11 rounded-xl flex items-center justify-center transition-colors ${sel ? '' : 'hover:bg-muted'}`}
                        style={sel ? { background: `color-mix(in srgb, ${cor} 18%, transparent)` } : undefined}>
                  <I size={18} style={{ color: sel ? cor : undefined }} className={sel ? '' : 'text-muted-foreground'} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <label className="relative w-[8.5rem] shrink-0">
          <span className="sr-only">{modo === 'pct' ? 'Porcentagem da renda' : 'Valor do pote'}</span>
          {modo === 'valor' && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">{simbolo}</span>}
          <input value={texto} onChange={(e) => onValor(e.target.value)} inputMode="decimal" placeholder="0"
                 className="input text-base font-semibold tabular min-h-[44px]"
                 style={modo === 'valor' ? { paddingLeft: `${simbolo.length * 9 + 18}px` } : { paddingRight: '2rem' }} />
          {modo === 'pct' && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground pointer-events-none">%</span>}
        </label>
        <span className="text-xs text-muted-foreground tabular min-w-0">
          {modo === 'pct' ? (renda > 0 ? `≈ ${v(emDinheiro)}` : '') : emPct !== null ? `${fmtPct(Math.round(emPct * 10) / 10)} da renda` : ''}
        </span>
        <div className="ml-auto">
          <Segmentado pequeno rotulo={`Tipo de ${pote.nome || 'pote'}`} valor={pote.tipo} onMudar={onTipo}
                      opcoes={[{ v: 'gasto', l: 'Gastar' }, { v: 'guardar', l: 'Guardar' }]} />
        </div>
      </div>

      <button onClick={onAbrir} aria-expanded={aberto}
              className="mt-3 w-full min-h-[44px] flex items-center justify-between gap-3 rounded-xl px-3 py-2 bg-muted/40 hover:bg-muted/70 transition-colors text-left">
        <span className="min-w-0">
          <span className="block text-[11px] font-medium text-muted-foreground">{pote.tipo === 'guardar' ? 'O que conta como guardado' : 'Categorias deste pote'}</span>
          <span className={`block text-xs truncate ${resumo.length ? 'text-foreground font-medium' : 'text-amber-600 dark:text-amber-400 font-medium'}`}>
            {resumo.length ? resumo.slice(0, 4).join(', ') + (resumo.length > 4 ? ` e mais ${resumo.length - 4}` : '') : 'Escolha as categorias'}
          </span>
        </span>
        <ChevronDown size={16} className={`text-muted-foreground shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`} />
      </button>

      {aberto && (
        <EscolherCategorias pote={pote} cor={cor} grupos={grupos} dono={dono} onCategoria={onCategoria} onResto={onResto} />
      )}
    </li>
  );
}

// ── Categorias ──────────────────────────────────────────────────────────────

function EscolherCategorias({ pote, cor, grupos, dono, onCategoria, onResto }: {
  pote: Pote; cor: string;
  grupos: { mae: CategoriaDoGrupo; filhas: CategoriaDoGrupo[] }[];
  dono: Map<string, { id: string; nome: string; cor: string }>;
  onCategoria: (nome: string) => void; onResto: () => void;
}) {
  const [busca, setBusca] = useState('');
  const q = limpaCat(busca);
  const visiveis = q
    ? grupos.map((g) => ({ ...g, filhas: g.filhas.filter((f) => limpaCat(f.nome).includes(q)) }))
      .filter((g) => limpaCat(g.mae.nome).includes(q) || g.filhas.length)
    : grupos;

  const chip = (nome: string, filha: boolean, herdada: boolean) => {
    const d = dono.get(limpaCat(nome));
    const aqui = d?.id === pote.id;
    const outro = d && !aqui ? d : null;
    return (
      <button key={nome} onClick={() => onCategoria(nome)} aria-pressed={aqui}
              title={outro ? `Está em "${outro.nome}". Toque para trazer para este pote.` : undefined}
              className={`inline-flex items-center gap-1.5 min-h-[36px] rounded-full px-3 transition-colors ${filha ? 'text-xs' : 'text-[13px] font-semibold'} ${
                aqui ? 'text-foreground' : herdada ? 'text-foreground/80' : 'text-muted-foreground hover:text-foreground'}`}
              style={{
                background: aqui ? `color-mix(in srgb, ${cor} 18%, transparent)` : herdada ? `color-mix(in srgb, ${cor} 7%, transparent)` : 'hsl(var(--bg-muted) / .55)',
                border: `1px solid ${aqui ? cor : 'transparent'}`,
              }}>
        {aqui && <Check size={12} style={{ color: cor }} />}
        {outro && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: outro.cor }} aria-hidden />}
        <span className="truncate max-w-[11rem]">{nome}</span>
        {outro && <span className="sr-only">(está em {outro.nome})</span>}
      </button>
    );
  };

  return (
    <div className="mt-3 space-y-4">
      {pote.tipo === 'guardar' ? (
        <div className="rounded-xl p-3" style={{ background: `color-mix(in srgb, ${cor} 6%, transparent)` }}>
          <p className="text-xs font-semibold text-foreground">Aportes</p>
          <p className="text-[11px] text-muted-foreground mt-0.5 mb-2.5 leading-relaxed">
            Quando você registra um aporte em Investimentos ou em Metas, ele conta como guardado aqui.
          </p>
          <div className="flex flex-wrap gap-1.5">{CATEGORIAS_APORTE.map((c) => chip(c, false, false))}</div>
        </div>
      ) : (
        // ⚠️ <div>, não <label>: interruptor (button) dentro de label dispara 2×.
        <div className="flex items-start justify-between gap-4 rounded-xl p-3"
             style={{ background: `color-mix(in srgb, ${cor} 6%, transparent)` }}>
          <span>
            <span className="block text-xs font-semibold text-foreground">Receber os gastos sem pote</span>
            <span className="block text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
              Tudo o que não estiver em outro pote cai aqui. Só um pote pode ter isso ligado.
            </span>
          </span>
          <Interruptor ligado={!!pote.resto} onMudar={onResto} rotulo="Receber os gastos sem pote" />
        </div>
      )}

      <div>
        <div className="relative mb-3">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar categoria"
                 aria-label="Buscar categoria" className="input text-base pl-9 min-h-[44px]" />
        </div>
        <p className="text-[11px] text-muted-foreground mb-3 leading-relaxed">
          Escolher uma categoria leva as subcategorias junto. Uma subcategoria escolhida em outro pote fica com ele.
        </p>
        {/* Rolagem própria só no computador: no celular a folha inteira já rola. */}
        <div className="space-y-3.5 md:max-h-[22rem] md:overflow-y-auto md:overscroll-contain md:pr-1">
          {visiveis.map(({ mae, filhas }) => {
            const maeAqui = dono.get(limpaCat(mae.nome))?.id === pote.id;
            return (
              <div key={mae.id}>
                <div className="flex flex-wrap gap-1.5">{chip(mae.nome, false, false)}</div>
                {filhas.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5 pl-3 ml-2" style={{ borderLeft: '2px solid hsl(var(--border))' }}>
                    {filhas.map((f) => chip(f.nome, true, maeAqui && !dono.get(limpaCat(f.nome))))}
                  </div>
                )}
              </div>
            );
          })}
          {!visiveis.length && <p className="text-xs text-muted-foreground">Nenhuma categoria com esse nome.</p>}
        </div>
      </div>
    </div>
  );
}

// ── Peças ───────────────────────────────────────────────────────────────────

function Campo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground mb-2">{titulo}</p>
      {children}
    </div>
  );
}

function Segmentado<T extends string>({ valor, opcoes, onMudar, rotulo, pequeno }: {
  valor: T; opcoes: { v: T; l: string }[]; onMudar: (v: T) => void; rotulo: string; pequeno?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className={`inline-flex items-center gap-1 bg-muted/50 rounded-xl p-1 ${pequeno ? '' : 'w-full'}`}>
      {opcoes.map((o) => {
        const sel = o.v === valor;
        return (
          <button key={o.v} role="radio" aria-checked={sel} onClick={() => onMudar(o.v)}
                  className={`flex-1 rounded-lg font-semibold transition-all whitespace-nowrap ${pequeno ? 'min-h-[36px] px-3 text-xs' : 'min-h-[40px] px-3 text-sm'} ${
                    sel ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
            {o.l}
          </button>
        );
      })}
    </div>
  );
}

function Interruptor({ ligado, onMudar, rotulo }: { ligado: boolean; onMudar: (v: boolean) => void; rotulo: string }) {
  return (
    <button role="switch" aria-checked={ligado} aria-label={rotulo} onClick={() => onMudar(!ligado)}
            className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${ligado ? 'bg-primary' : 'bg-muted-foreground/30'}`}>
      <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${ligado ? 'translate-x-5' : ''}`} />
    </button>
  );
}
