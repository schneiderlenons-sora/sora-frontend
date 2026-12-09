'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Check, Hash, Loader2, Lock, Scale, Target, Trash2, Trophy, X } from 'lucide-react';
import { api } from '@/lib/api';
import { parseNumeroDigitado } from '@/lib/formato-br';
import {
  COR_DO_TIPO, type MetaVida, type OpcoesMetaVida, type TipoMetaVida, dataCurta, kg, num,
} from '@/lib/metas-vida';

// =============================================================================
// Nova meta / editar meta. Três tipos; o nome se escreve sozinho a partir das
// escolhas ("300 dias de Treino", "Emagrecer 10 kg") até a pessoa mexer nele.
// =============================================================================

export interface RascunhoMeta { tipo?: TipoMetaVida; titulo?: string; alvo?: number; unidade?: string; icone?: string }

interface Props {
  meta?: MetaVida | null;          // editar
  rascunho?: RascunhoMeta | null;  // sugestão do estado vazio
  hoje: string;
  semPeso: boolean;                // app Android: o tipo peso some (política da Play)
  onClose: () => void;
  onSalvo: (m: MetaVida, criada: boolean) => void;
  onApagar?: () => void;
}

const TIPOS: Array<{ v: TipoMetaVida; l: string; d: string; icon: typeof Target }> = [
  { v: 'habito', l: 'Hábito', d: '300 dias de treino', icon: Target },
  { v: 'peso', l: 'Peso', d: 'Emagrecer 10 kg', icon: Scale },
  { v: 'contagem', l: 'Contagem', d: 'Ler 24 livros', icon: Hash },
];
const VEZES = [30, 100, 300, 365];
const UNIDADES = ['livros', 'km', 'páginas', 'vezes', 'horas'];
const EMOJIS = ['📚', '🏃', '🧘', '💧', '✈️', '🎸', '✍️', '🎯'];

const rotulo = 'text-xs font-semibold text-muted-foreground mb-1.5 block';
// Escolhido = a cor do TIPO da meta (`--cor-meta`, posta na janela), não a do tema.
const ATIVO = 'border-[var(--cor-meta)] bg-[color-mix(in_srgb,var(--cor-meta)_10%,transparent)] text-[var(--cor-meta)] ring-1 ring-[var(--cor-meta)]';
const opcao = (ativo: boolean) => `min-h-[44px] rounded-xl border text-sm font-semibold transition-all ${
  ativo ? ATIVO : 'border-border bg-muted/20 text-foreground hover:border-[color-mix(in_srgb,var(--cor-meta)_45%,transparent)]'}`;

// Valor pro campo: SEM separador de milhar ("1.000" seria lido como 1).
const numTxt = (v: number | null | undefined, casas = 2) => {
  if (v == null || !Number.isFinite(Number(v))) return '';
  const f = 10 ** casas;
  return String(Math.round(Number(v) * f) / f).replace('.', ',');
};

export default function ModalMeta({ meta, rascunho, hoje, semPeso, onClose, onSalvo, onApagar }: Props) {
  const ed = !!meta;
  const [montado, setMontado] = useState(false);
  const [opcoes, setOpcoes] = useState<OpcoesMetaVida | null>(null);
  const [erroOpcoes, setErroOpcoes] = useState('');
  const [tipo, setTipo] = useState<TipoMetaVida>(meta?.tipo || rascunho?.tipo || 'habito');
  const [titulo, setTitulo] = useState(meta?.titulo || rascunho?.titulo || '');
  const [tituloMexido, setTituloMexido] = useState(ed);
  const [alvoTxt, setAlvoTxt] = useState(meta && meta.tipo !== 'peso' ? numTxt(meta.alvo, 2) : rascunho?.alvo && rascunho.tipo !== 'peso' ? String(rascunho.alvo) : '');
  const [habitoId, setHabitoId] = useState(meta?.habito_id || '');
  const [desdeOComeco, setDesdeOComeco] = useState(false);
  const [inicio, setInicio] = useState(meta?.inicio || hoje);
  const [pesoHojeTxt, setPesoHojeTxt] = useState(meta?.peso_inicial != null ? numTxt(meta.peso_inicial, 1) : '');
  const [direcao, setDirecao] = useState<'perder' | 'ganhar'>(meta?.progresso.direcao || 'perder');
  const [kgTxt, setKgTxt] = useState(meta?.tipo === 'peso' && meta.peso_inicial != null ? numTxt(Math.abs(meta.peso_inicial - meta.alvo), 1) : rascunho?.tipo === 'peso' && rascunho.alvo ? String(rascunho.alvo) : '');
  const [unidade, setUnidade] = useState(meta?.unidade || rascunho?.unidade || '');
  const [jaTenhoTxt, setJaTenhoTxt] = useState('');
  const [icone, setIcone] = useState<string | null>(meta?.icone || rascunho?.icone || null);
  const [prazo, setPrazo] = useState(meta?.prazo || '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => { setMontado(true); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  useEffect(() => {
    let vivo = true;
    api.grow.metasVida.opcoes()
      .then((o) => {
        if (!vivo) return;
        setOpcoes(o);
        if (!meta && o.peso && !pesoHojeTxt) setPesoHojeTxt(numTxt(o.peso.peso_kg, 1));
        if (!meta && !habitoId && o.habitos.length) {
          // A sugestão "300 dias de treino" já escolhe um hábito de treino, se houver.
          const treino = rascunho?.tipo === 'habito' ? o.habitos.find((h) => /trein|academ|muscula|corr|exerc/i.test(h.nome)) : null;
          setHabitoId((treino || o.habitos[0]).id);
        }
      })
      .catch((e) => { if (vivo) setErroOpcoes(e?.message || 'Não foi possível carregar seus hábitos.'); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const habito = opcoes?.habitos.find((h) => h.id === habitoId) || null;
  const podePeso = (opcoes?.podePeso ?? true) && !semPeso;
  const alvo = parseNumeroDigitado(alvoTxt, { dinheiro: false });
  const pesoHoje = parseNumeroDigitado(pesoHojeTxt, { dinheiro: false });
  const difKg = parseNumeroDigitado(kgTxt, { dinheiro: false });
  const pesoAlvo = Number.isFinite(pesoHoje) && Number.isFinite(difKg) ? Math.round((direcao === 'perder' ? pesoHoje - difKg : pesoHoje + difKg) * 10) / 10 : NaN;
  const cor = COR_DO_TIPO[tipo];

  // Nome automático até a pessoa escrever o dela.
  const tituloSugerido = useMemo(() => {
    if (tipo === 'habito') return habito && alvo > 0 ? `${num(alvo)} ${habito.porVezes ? 'vezes' : 'dias'} de ${habito.nome}` : '';
    if (tipo === 'peso') return difKg > 0 ? `${direcao === 'perder' ? 'Emagrecer' : 'Ganhar'} ${num(difKg, 1)} kg` : '';
    return alvo > 0 && unidade ? `${num(alvo)} ${unidade}` : '';
  }, [tipo, habito, alvo, difKg, direcao, unidade]);
  const tituloFinal = tituloMexido ? titulo : (tituloSugerido || titulo);

  // Na criação, "Desde o começo" usa a data do 1º registro do hábito; na edição, a data escolhida.
  const inicioFinal = ed ? inicio : (tipo === 'habito' && desdeOComeco && habito ? habito.desde : hoje);

  function validar(): string | null {
    if (tipo === 'habito') {
      if (!ed && !habitoId) return 'Escolha o hábito que conta pra meta.';
      if (!Number.isInteger(alvo) || alvo < 1) return 'Quantas vezes? Use um número inteiro, como 300.';
    } else if (tipo === 'peso') {
      if (!(pesoHoje > 0 && pesoHoje < 600)) return 'Informe o seu peso de hoje, em kg.';
      if (!(difKg > 0 && difKg <= 300)) return `Quantos kg você quer ${direcao}?`;
      if (!(pesoAlvo > 0)) return 'Confira os pesos.';
    } else if (!(alvo > 0)) return 'Qual é o número a alcançar?';
    if (!tituloFinal.trim()) return 'Dê um nome pra meta.';
    if (prazo && prazo < (ed ? inicioFinal : hoje)) return 'O prazo precisa ser depois de hoje.';
    return null;
  }

  async function salvar() {
    const e = validar();
    if (e) { setErro(e); return; }
    setSalvando(true); setErro('');
    try {
      const comum = { titulo: tituloFinal.trim(), prazo: prazo || null, icone: tipo === 'habito' ? null : icone };
      let r: MetaVida;
      if (ed && meta) {
        const body: Parameters<typeof api.grow.metasVida.editar>[1] = { ...comum, inicio: inicioFinal };
        if (tipo === 'peso') { body.alvo = pesoAlvo; body.peso_inicial = pesoHoje; } else body.alvo = alvo;
        if (tipo === 'contagem') body.unidade = unidade.trim() || null;
        if (tipo === 'habito' && habitoId && habitoId !== meta.habito_id) body.habito_id = habitoId;
        r = await api.grow.metasVida.editar(meta.id, body);
      } else if (tipo === 'habito') {
        r = await api.grow.metasVida.criar({ tipo, ...comum, alvo, habito_id: habitoId, inicio: inicioFinal });
      } else if (tipo === 'peso') {
        // Peso digitado diferente do último registro (ou registro de outro dia) vira o peso de hoje.
        const ult = opcoes?.peso;
        const registrar = !ult || ult.data !== hoje || Math.abs(Number(ult.peso_kg) - pesoHoje) >= 0.05;
        r = await api.grow.metasVida.criar({ tipo, ...comum, alvo: pesoAlvo, peso_inicial: pesoHoje, registrar_peso: registrar });
      } else {
        const ja = parseNumeroDigitado(jaTenhoTxt, { dinheiro: false });
        r = await api.grow.metasVida.criar({ tipo, ...comum, alvo, unidade: unidade.trim() || null, atual: Number.isFinite(ja) ? ja : 0 });
      }
      onSalvo(r, !ed);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar. Tente de novo.');
    } finally { setSalvando(false); }
  }

  if (!montado) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-labelledby="meta-vida-titulo" onClick={onClose}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative min-h-full flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div className="relative w-full sm:max-w-lg bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border overflow-hidden animate-fade-in max-h-[92dvh] flex flex-col"
             style={{ '--cor-meta': cor } as CSSProperties} onClick={(e) => e.stopPropagation()}>

          <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `color-mix(in srgb, ${cor} 15%, transparent)`, color: cor }}>
                <Trophy size={16} />
              </div>
              <h2 id="meta-vida-titulo" className="text-base font-bold text-foreground">{ed ? 'Editar meta' : 'Nova meta'}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="w-11 h-11 -mr-2 rounded-xl flex items-center justify-center hover:bg-muted"><X size={18} /></button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
            {/* Tipo */}
            {!ed && (
              <fieldset>
                <legend className={rotulo}>Que tipo de meta?</legend>
                <div className="grid grid-cols-3 gap-2">
                  {TIPOS.filter((t) => t.v !== 'peso' || !semPeso).map(({ v, l, d, icon: I }) => {
                    const travado = v === 'peso' && !podePeso;
                    const ativo = tipo === v;
                    return (
                      <button key={v} type="button" disabled={travado} onClick={() => { setTipo(v); setErro(''); }} aria-pressed={ativo}
                              className={`relative p-3 rounded-2xl border text-left flex flex-col items-start justify-start transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                                ativo ? 'ring-1' : 'border-border bg-muted/20 hover:border-primary/40'}`}
                              style={ativo ? { borderColor: COR_DO_TIPO[v], background: `color-mix(in srgb, ${COR_DO_TIPO[v]} 10%, transparent)`, '--tw-ring-color': COR_DO_TIPO[v] } as CSSProperties : undefined}>
                        <I size={18} style={{ color: COR_DO_TIPO[v] }} aria-hidden />
                        <span className="block text-sm font-bold text-foreground mt-2">{l}</span>
                        <span className="block text-[11px] text-muted-foreground leading-tight mt-0.5">{travado ? 'Premium e Platinum' : d}</span>
                        {travado && <Lock size={12} className="absolute top-2.5 right-2.5 text-muted-foreground" aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* HÁBITO */}
            {tipo === 'habito' && (
              <>
                <fieldset>
                  <legend className={rotulo}>Qual hábito conta?</legend>
                  {!opcoes && !erroOpcoes && <div className="h-12 rounded-xl bg-muted/40 animate-pulse" />}
                  {erroOpcoes && <p className="text-sm text-red-600 dark:text-red-400">{erroOpcoes}</p>}
                  {opcoes && opcoes.habitos.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                      Você ainda não tem hábitos.{' '}
                      <Link href="/grow/habitos" className="font-semibold text-primary underline underline-offset-2">Criar um hábito</Link>
                      {' '}e depois voltar aqui.
                    </div>
                  )}
                  {opcoes && opcoes.habitos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {opcoes.habitos.map((h) => (
                        <button key={h.id} type="button" onClick={() => setHabitoId(h.id)} aria-pressed={habitoId === h.id}
                                className={`${opcao(habitoId === h.id)} px-3 inline-flex items-center gap-2`}>
                          <span aria-hidden>{h.icone || '✨'}</span>{h.nome}
                        </button>
                      ))}
                    </div>
                  )}
                </fieldset>

                <div>
                  <label htmlFor="meta-alvo" className={rotulo}>{habito?.porVezes ? 'Quantas vezes' : 'Quantos dias'}</label>
                  <div className="grid grid-cols-5 gap-2">
                    {VEZES.map((n) => (
                      <button key={n} type="button" onClick={() => setAlvoTxt(String(n))} aria-pressed={alvo === n} className={`${opcao(alvo === n)} tabular-nums`}>{n}</button>
                    ))}
                    <input id="meta-alvo" value={VEZES.includes(alvo) ? '' : alvoTxt} onChange={(e) => setAlvoTxt(e.target.value.replace(/\D/g, '').slice(0, 5))}
                           inputMode="numeric" placeholder="Outro" aria-label="Outro número" className="input text-center tabular-nums min-w-0 min-h-[44px]" />
                  </div>
                </div>

                {!ed && habito && habito.feitos > 0 && (
                  <fieldset>
                    <legend className={rotulo}>Contar a partir de</legend>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setDesdeOComeco(false)} aria-pressed={!desdeOComeco} className={`${opcao(!desdeOComeco)} px-3 py-2 text-left`}>
                        <span className="block">Hoje</span>
                        <span className="block text-[11px] font-normal text-muted-foreground">começa do zero</span>
                      </button>
                      <button type="button" onClick={() => setDesdeOComeco(true)} aria-pressed={desdeOComeco} className={`${opcao(desdeOComeco)} px-3 py-2 text-left`}>
                        <span className="block">Desde o começo</span>
                        <span className="block text-[11px] font-normal text-muted-foreground tabular-nums">já são {num(habito.feitos)}</span>
                      </button>
                    </div>
                  </fieldset>
                )}
                {ed && (
                  <div>
                    <label htmlFor="meta-inicio" className={rotulo}>Conta desde</label>
                    <input id="meta-inicio" type="date" value={inicio} max={hoje} onChange={(e) => setInicio(e.target.value || hoje)} className="input min-h-[44px]" />
                  </div>
                )}
              </>
            )}

            {/* PESO */}
            {tipo === 'peso' && (
              <>
                <div>
                  <label htmlFor="meta-peso-hoje" className={rotulo}>{ed ? 'Peso no início da meta' : 'Seu peso hoje'}</label>
                  <div className="relative">
                    <input id="meta-peso-hoje" value={pesoHojeTxt} onChange={(e) => setPesoHojeTxt(e.target.value)} inputMode="decimal"
                           placeholder="72,5" className="input pr-10 tabular-nums min-h-[44px]" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>kg</span>
                  </div>
                  {!ed && opcoes?.peso && (
                    <p className="text-[11px] text-muted-foreground mt-1.5">Veio do seu último registro ({kg(Number(opcoes.peso.peso_kg))}, em {dataCurta(opcoes.peso.data, hoje)}). Se mudou, é só corrigir.</p>
                  )}
                </div>
                <fieldset>
                  <legend className={rotulo}>Quero</legend>
                  <div className="grid grid-cols-[1fr_1fr_1.2fr] gap-2">
                    {(['perder', 'ganhar'] as const).map((d) => (
                      <button key={d} type="button" onClick={() => setDirecao(d)} aria-pressed={direcao === d} className={opcao(direcao === d)}>
                        {d === 'perder' ? 'Perder' : 'Ganhar'}
                      </button>
                    ))}
                    <div className="relative">
                      <label htmlFor="meta-kg" className="sr-only">Quantos kg</label>
                      <input id="meta-kg" value={kgTxt} onChange={(e) => setKgTxt(e.target.value)} inputMode="decimal" placeholder="10"
                             className="input pr-9 tabular-nums min-h-[44px]" />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>kg</span>
                    </div>
                  </div>
                  {pesoAlvo > 0 && (
                    <p className="text-sm text-foreground mt-2.5">
                      Meta: chegar a <strong className="tabular-nums">{kg(pesoAlvo)}</strong>
                    </p>
                  )}
                </fieldset>
              </>
            )}

            {/* CONTAGEM */}
            {tipo === 'contagem' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="meta-quanto" className={rotulo}>Quanto</label>
                    <input id="meta-quanto" value={alvoTxt} onChange={(e) => setAlvoTxt(e.target.value)} inputMode="decimal" placeholder="24" className="input tabular-nums min-h-[44px]" />
                  </div>
                  <div>
                    <label htmlFor="meta-unidade" className={rotulo}>De quê</label>
                    <input id="meta-unidade" value={unidade} onChange={(e) => setUnidade(e.target.value.slice(0, 20))} placeholder="livros" className="input min-h-[44px]" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 -mt-2">
                  {UNIDADES.map((u) => (
                    <button key={u} type="button" onClick={() => setUnidade(u)} aria-pressed={unidade === u} className={`${opcao(unidade === u)} px-3 text-xs`}>{u}</button>
                  ))}
                </div>
                {!ed && (
                  <div>
                    <label htmlFor="meta-ja" className={rotulo}>Já tenho (opcional)</label>
                    <input id="meta-ja" value={jaTenhoTxt} onChange={(e) => setJaTenhoTxt(e.target.value)} inputMode="decimal" placeholder="0" className="input tabular-nums min-h-[44px]" />
                  </div>
                )}
                <fieldset>
                  <legend className={rotulo}>Ícone</legend>
                  <div className="flex flex-wrap gap-2">
                    {EMOJIS.map((e) => (
                      <button key={e} type="button" onClick={() => setIcone(icone === e ? null : e)} aria-pressed={icone === e} aria-label={`Ícone ${e}`}
                              className={`w-11 h-11 rounded-xl border text-xl transition-all ${icone === e ? ATIVO : 'border-border bg-muted/20'}`}>
                        {e}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {/* Nome + prazo */}
            <div>
              <label htmlFor="meta-nome" className={rotulo}>Nome da meta</label>
              <input id="meta-nome" value={tituloFinal} maxLength={80}
                     onChange={(e) => { setTitulo(e.target.value); setTituloMexido(true); }}
                     placeholder={tipo === 'habito' ? '300 dias de treino' : tipo === 'peso' ? 'Emagrecer 10 kg' : 'Ler 24 livros'} className="input min-h-[44px]" />
            </div>
            <div>
              <label htmlFor="meta-prazo" className={rotulo}>Prazo (opcional)</label>
              <div className="flex gap-2">
                <input id="meta-prazo" type="date" value={prazo} min={ed ? undefined : hoje} onChange={(e) => setPrazo(e.target.value)} className="input flex-1 min-h-[44px]" />
                {prazo && (
                  <button type="button" onClick={() => setPrazo('')} className="min-h-[44px] px-3 rounded-xl border border-border text-sm text-muted-foreground hover:bg-muted">Sem prazo</button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">Com prazo, a Sora mostra se você está no ritmo pra chegar lá.</p>
            </div>

            {erro && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{erro}</p>}
          </div>

          <div className="flex items-center gap-2 px-5 py-4 border-t border-border bg-muted/20 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {ed && onApagar && (
              <button type="button" onClick={onApagar} aria-label="Apagar meta"
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40">
                <Trash2 size={16} />
              </button>
            )}
            <div className="flex gap-2 ml-auto">
              <button type="button" onClick={onClose} className="btn-ghost min-h-[44px] px-4 text-sm">Cancelar</button>
              <button type="button" onClick={salvar} disabled={salvando}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl text-white text-sm font-bold hover:opacity-90 disabled:opacity-50"
                      style={{ background: cor }}>
                {salvando ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                {ed ? 'Salvar' : 'Criar meta'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
