'use client';

import { useId, useState } from 'react';
import {
  Check, Loader2, Minus, MoreHorizontal, Pencil, Plus, Scale, Target, Trash2, Trophy,
  TrendingUp, AlertTriangle, CalendarClock, Hash,
} from 'lucide-react';
import { parseNumeroDigitado } from '@/lib/formato-br';
import {
  type MetaVida, corDaMeta, dataCurta, kg, linhaFaltam, linhaPrincipal, linhaRitmo, num, singular,
} from '@/lib/metas-vida';

// =============================================================================
// Card de uma meta de vida. O número vem pronto do servidor; as três ações
// rápidas (marcar o hábito, registrar o peso, somar) ficam no próprio card,
// porque é ali que a pessoa olha o progresso.
// =============================================================================

const ICONE_DO_TIPO = { habito: Target, peso: Scale, contagem: Hash } as const;
const ROTULO_DO_TIPO = { habito: 'Hábito', peso: 'Peso', contagem: 'Contagem' } as const;

interface Props {
  meta: MetaVida;
  hoje: string;
  indice: number;
  onEditar: () => void;
  onApagar: () => void;
  onMarcarHabito: () => Promise<void>;
  onRegistrarPeso: (kgDigitado: number) => Promise<void>;
  onSomar: (delta: number) => Promise<void>;
}

/** Anel de progresso. `pct` 0–100; o texto do meio é o leitor de tela. */
export function Anel({ pct, cor, tamanho = 92, concluida = false }: { pct: number; cor: string; tamanho?: number; concluida?: boolean }) {
  const traco = 8;
  const r = (tamanho - traco) / 2;
  const c = 2 * Math.PI * r;
  const cheio = Math.max(0, Math.min(100, pct)) / 100;
  return (
    <div className="relative shrink-0" style={{ width: tamanho, height: tamanho }}
         role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${pct}% da meta`}>
      <svg width={tamanho} height={tamanho} className="-rotate-90" aria-hidden>
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={traco}
                style={{ stroke: `color-mix(in srgb, ${cor} 14%, transparent)` }} />
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={traco} strokeLinecap="round"
                strokeDasharray={c} strokeDashoffset={c * (1 - cheio)}
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
                style={{ stroke: cor }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {concluida
          ? <Trophy size={tamanho * 0.32} style={{ color: cor }} aria-hidden />
          : <span className="text-lg font-bold tabular-nums text-foreground">{pct}<span className="text-xs text-muted-foreground">%</span></span>}
      </div>
    </div>
  );
}

/** Linha do peso desde o início, com o alvo tracejado. */
function GraficoPeso({ serie, alvo, cor }: { serie: Array<{ data: string; v: number }>; alvo: number; cor: string }) {
  const id = useId();
  if (serie.length < 2) return null;
  const L = 280, A = 56, m = 4;
  const vals = [...serie.map((p) => p.v), alvo];
  const min = Math.min(...vals), max = Math.max(...vals);
  const amp = max - min || 1;
  const x = (i: number) => m + (i / (serie.length - 1)) * (L - 2 * m);
  const y = (v: number) => m + (1 - (v - min) / amp) * (A - 2 * m);
  const pts = serie.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const ult = serie[serie.length - 1];
  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="w-full h-14" role="img"
         aria-label={`Peso de ${kg(serie[0].v)} a ${kg(ult.v)}, meta ${kg(alvo)}`}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={cor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={cor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1={m} x2={L - m} y1={y(alvo)} y2={y(alvo)} strokeDasharray="4 4" strokeWidth={1.5}
            style={{ stroke: `color-mix(in srgb, ${cor} 55%, transparent)` }} />
      <polygon points={`${x(0)},${A} ${pts} ${x(serie.length - 1)},${A}`} fill={`url(#g${id})`} />
      <polyline points={pts} fill="none" stroke={cor} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(serie.length - 1)} cy={y(ult.v)} r={4} fill={cor} stroke="hsl(var(--bg-card))" strokeWidth={2} />
    </svg>
  );
}

export default function CardMeta({ meta, hoje, indice, onEditar, onApagar, onMarcarHabito, onRegistrarPeso, onSomar }: Props) {
  const p = meta.progresso;
  const cor = corDaMeta(meta);
  const concluida = !!meta.concluida_em || p.atingida;
  const Icone = ICONE_DO_TIPO[meta.tipo];
  const emoji = meta.icone || (meta.tipo === 'habito' ? meta.habito?.icone : null);
  const principal = linhaPrincipal(p);
  const ritmo = concluida ? null : linhaRitmo(p, hoje);
  const [menu, setMenu] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [abrirPeso, setAbrirPeso] = useState(false);
  const [pesoTxt, setPesoTxt] = useState('');
  const [abrirSoma, setAbrirSoma] = useState(false);
  const [somaTxt, setSomaTxt] = useState('');
  const [erro, setErro] = useState('');

  async function rodar(fn: () => Promise<void>) {
    setOcupado(true); setErro('');
    try { await fn(); } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu certo. Tente de novo.'); }
    finally { setOcupado(false); }
  }

  const subtitulo = meta.tipo === 'habito'
    ? (meta.habito ? `Hábito: ${meta.habito.nome}` : 'O hábito desta meta foi apagado')
    : meta.tipo === 'peso'
      ? `${p.direcao === 'ganhar' ? 'Ganhar' : 'Perder'} peso, de ${kg(p.pesoInicial ?? 0)} para ${kg(p.pesoAlvo ?? 0)}`
      : ROTULO_DO_TIPO.contagem + (meta.unidade ? ` de ${meta.unidade}` : '');

  const unidadeSoma = singular(meta.unidade);

  return (
    <article
      className="relative overflow-hidden rounded-3xl border border-border/40 backdrop-blur-xl p-5 flex flex-col gap-4 animate-[slide-up_500ms_ease-out_both] motion-reduce:animate-none"
      style={{
        background: concluida
          ? `linear-gradient(150deg, color-mix(in srgb, ${cor} 12%, hsl(var(--bg-card))) 0%, hsl(var(--bg-card) / 0.6) 70%)`
          : 'hsl(var(--bg-card) / 0.5)',
        animationDelay: `${indice * 40}ms`,
      }}
      aria-label={meta.titulo}
    >
      <div className="absolute inset-0 pointer-events-none"
           style={{ background: `radial-gradient(circle at top right, ${cor}24 0%, transparent 70%)` }} />

      {/* Cabeçalho */}
      <div className="relative flex items-start gap-3">
        <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-xl"
             style={{ background: `color-mix(in srgb, ${cor} 16%, transparent)`, color: cor }} aria-hidden>
          {emoji || <Icone size={20} />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold text-foreground leading-snug break-words">{meta.titulo}</h3>
          <p className="text-xs text-muted-foreground mt-0.5 break-words">{subtitulo}</p>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label={`Opções da meta ${meta.titulo}`} aria-expanded={menu}
                  className="w-11 h-11 -mr-2 -mt-2 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <MoreHorizontal size={18} />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} aria-hidden />
              <div className="absolute right-0 top-10 z-20 w-40 rounded-2xl border border-border bg-card shadow-xl p-1 animate-fade-in" role="menu">
                <button role="menuitem" type="button" onClick={() => { setMenu(false); onEditar(); }}
                        className="w-full min-h-[44px] flex items-center gap-2 px-3 rounded-xl text-sm text-foreground hover:bg-muted">
                  <Pencil size={14} /> Editar
                </button>
                <button role="menuitem" type="button" onClick={() => { setMenu(false); onApagar(); }}
                        className="w-full min-h-[44px] flex items-center gap-2 px-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40">
                  <Trash2 size={14} /> Apagar
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Progresso */}
      <div className="relative flex items-center gap-4">
        <Anel pct={p.pct} cor={cor} concluida={concluida} />
        <div className="min-w-0">
          <p className="leading-none">
            <span className="text-3xl font-bold tabular-nums text-foreground tracking-tight">{principal.valor}</span>
            <span className="text-sm text-muted-foreground ml-1.5">{principal.resto}</span>
          </p>
          <p className="text-[13px] text-muted-foreground mt-2">
            {concluida && meta.concluida_em
              ? <>Alcançada em {dataCurta(meta.concluida_em.slice(0, 10), hoje)}</>
              : linhaFaltam(p)}
          </p>
          {meta.tipo === 'peso' && p.pesoData && !concluida && (
            <p className="text-[11px] text-muted-foreground mt-1">Hoje: {kg(p.pesoAtual ?? 0)}, pesado em {dataCurta(p.pesoData, hoje)}</p>
          )}
        </div>
      </div>

      {meta.tipo === 'peso' && p.serie && <div className="relative -mx-1"><GraficoPeso serie={p.serie} alvo={p.pesoAlvo ?? 0} cor={cor} /></div>}

      {/* Ritmo e prazo — ícone + texto, nunca só a cor */}
      {(ritmo || (meta.prazo && !concluida)) && (
        <div className="relative space-y-1.5">
          {ritmo && (
            <p className={`flex items-start gap-2 text-[13px] leading-snug ${
              ritmo.tom === 'bom' ? 'text-emerald-700 dark:text-emerald-400'
                : ritmo.tom === 'atencao' ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>
              {ritmo.tom === 'atencao' ? <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />
                : <TrendingUp size={15} className="mt-0.5 shrink-0" aria-hidden />}
              <span>{ritmo.texto}</span>
            </p>
          )}
          {meta.prazo && !concluida && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <CalendarClock size={14} className="shrink-0" aria-hidden />
              Prazo: {dataCurta(meta.prazo, hoje)}
              {p.ritmo.diasAtePrazo != null && p.ritmo.diasAtePrazo >= 0 && (
                <span className="tabular-nums">({p.ritmo.diasAtePrazo === 0 ? 'é hoje' : `${num(p.ritmo.diasAtePrazo)} ${p.ritmo.diasAtePrazo === 1 ? 'dia' : 'dias'}`})</span>
              )}
            </p>
          )}
        </div>
      )}

      {/* Ação rápida */}
      {!concluida && (
        <div className="relative mt-auto">
          {meta.tipo === 'habito' && meta.habito && p.comecou && (
            <button type="button" disabled={ocupado} onClick={() => rodar(onMarcarHabito)} aria-pressed={!!p.feitoHoje}
                    className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-all active:scale-[0.98] disabled:opacity-60 ${
                      p.feitoHoje ? 'border border-border bg-muted/30 text-foreground' : 'text-white shadow-lg hover:opacity-90'}`}
                    style={p.feitoHoje ? undefined : { background: cor, boxShadow: `0 8px 20px -8px ${cor}` }}>
              {ocupado ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {p.feitoHoje ? `${meta.habito.nome}: feito hoje` : `Marcar ${meta.habito.nome} de hoje`}
            </button>
          )}

          {meta.tipo === 'peso' && (abrirPeso ? (
            <form className="flex gap-2" onSubmit={(e) => {
              e.preventDefault();
              const v = parseNumeroDigitado(pesoTxt, { dinheiro: false });
              if (!(v > 0 && v < 600)) { setErro('Digite o peso em kg, como 72,5.'); return; }
              rodar(async () => { await onRegistrarPeso(v); setAbrirPeso(false); setPesoTxt(''); });
            }}>
              <label className="sr-only" htmlFor={`peso-${meta.id}`}>Peso de hoje em kg</label>
              <input id={`peso-${meta.id}`} value={pesoTxt} onChange={(e) => setPesoTxt(e.target.value)} inputMode="decimal"
                     placeholder="Peso de hoje (kg)" className="input flex-1 min-w-0 min-h-[44px] tabular-nums" autoFocus />
              <button type="submit" disabled={ocupado || !pesoTxt.trim()}
                      className="min-h-[44px] px-4 rounded-2xl text-white text-sm font-bold disabled:opacity-50" style={{ background: cor }}>
                {ocupado ? <Loader2 size={15} className="animate-spin" /> : 'Salvar'}
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => setAbrirPeso(true)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl border border-border bg-muted/20 text-sm font-bold text-foreground hover:bg-muted/40 active:scale-[0.98] transition-all">
              <Scale size={15} /> Registrar peso de hoje
            </button>
          ))}

          {meta.tipo === 'contagem' && (abrirSoma ? (
            <form className="flex gap-2" onSubmit={(e) => {
              e.preventDefault();
              const v = parseNumeroDigitado(somaTxt, { dinheiro: false });
              if (!(v > 0)) { setErro('Digite quanto somar, como 3 ou 2,5.'); return; }
              rodar(async () => { await onSomar(v); setAbrirSoma(false); setSomaTxt(''); });
            }}>
              <label className="sr-only" htmlFor={`soma-${meta.id}`}>Quanto somar</label>
              <input id={`soma-${meta.id}`} value={somaTxt} onChange={(e) => setSomaTxt(e.target.value)} inputMode="decimal"
                     placeholder={meta.unidade ? `Quantos ${meta.unidade}?` : 'Quanto?'} className="input flex-1 min-w-0 min-h-[44px] tabular-nums" autoFocus />
              <button type="submit" disabled={ocupado || !somaTxt.trim()}
                      className="min-h-[44px] px-4 rounded-2xl text-white text-sm font-bold disabled:opacity-50" style={{ background: cor }}>
                {ocupado ? <Loader2 size={15} className="animate-spin" /> : 'Somar'}
              </button>
            </form>
          ) : (
            <div className="flex gap-2">
              <button type="button" disabled={ocupado || p.atual <= 0} onClick={() => rodar(() => onSomar(-1))} aria-label="Tirar 1"
                      className="w-11 min-h-[44px] shrink-0 rounded-2xl border border-border bg-muted/20 flex items-center justify-center text-muted-foreground hover:bg-muted/40 disabled:opacity-40">
                <Minus size={16} />
              </button>
              <button type="button" disabled={ocupado} onClick={() => rodar(() => onSomar(1))}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl text-white text-sm font-bold shadow-lg hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-60"
                      style={{ background: cor, boxShadow: `0 8px 20px -8px ${cor}` }}>
                {ocupado ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                {unidadeSoma ? `1 ${unidadeSoma}` : 'Somar 1'}
              </button>
              <button type="button" onClick={() => setAbrirSoma(true)}
                      className="min-h-[44px] px-3 shrink-0 rounded-2xl border border-border bg-muted/20 text-sm font-semibold text-foreground hover:bg-muted/40">
                Outro valor
              </button>
            </div>
          ))}
        </div>
      )}

      {erro && <p role="alert" className="relative text-xs text-red-600 dark:text-red-400 -mt-2">{erro}</p>}
    </article>
  );
}
