'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Play, Lock, Hourglass, Volume2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import WrappedPlayer from '@/components/wrapped/WrappedPlayer';
import { construirDeckFinance, construirDeckGrow } from '@/lib/wrapped/build';
import { THEMES, type WrappedTheme } from '@/lib/wrapped/themes';
import { som } from '@/lib/wrapped/som';
import { classeFontes } from '@/components/wrapped/fontes';
import '@/components/wrapped/wrapped.css';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

type Opcao = { id: string; rotulo: string; periodo: string; anual: boolean };

/**
 * Os períodos que fazem sentido hoje (horário de São Paulo):
 * mês passado, este mês e o ano. Na primeira semana do mês, abre no mês
 * passado: é o que o aviso do WhatsApp ("seu Wrapped de <mês> tá pronto")
 * promete, e o mês corrente ainda está quase vazio. Em janeiro, "o ano" é o
 * que acabou.
 */
function opcoesDoDia(hoje: string): { opcoes: Opcao[]; padrao: string } {
  const [a, m, d] = hoje.split('-').map(Number);
  const pa = m === 1 ? a - 1 : a, pm = m === 1 ? 12 : m - 1;
  const ano = m === 1 ? a - 1 : a;
  const opcoes: Opcao[] = [
    { id: 'passado', rotulo: MESES[pm - 1], periodo: `${pa}-${String(pm).padStart(2, '0')}`, anual: false },
    { id: 'atual', rotulo: MESES[m - 1], periodo: `${a}-${String(m).padStart(2, '0')}`, anual: false },
    { id: 'ano', rotulo: String(ano), periodo: String(ano), anual: true },
  ];
  return { opcoes, padrao: d <= 7 ? 'passado' : 'atual' };
}

export default function WrappedHome() {
  const { phone, perfil } = useAuth();
  const hoje = useHoje();
  const { opcoes, padrao } = useMemo(() => opcoesDoDia(hoje), [hoje]);
  const [escolha, setEscolha] = useState<string | null>(null);
  const op = opcoes.find((o) => o.id === (escolha ?? padrao)) || opcoes[0];
  const [aberto, setAberto] = useState<null | 'finance' | 'grow'>(null);
  const moeda = perfil?.grupo_ativo?.moeda_base ?? null;

  // A rota identifica pelo login (JWT); o telefone na URL é legado. Conta sem
  // WhatsApp vinculado também tem Wrapped.
  const quem = phone || (perfil ? 'eu' : null);
  const { data: fin }  = useApi(quem ? `wrapped:fin:${quem}:${op.periodo}` : null,  () => api.wrapped.financas(quem!, op.periodo));
  const { data: grow } = useApi(quem ? `wrapped:grow:${quem}:${op.periodo}` : null, () => api.wrapped.grow(quem!, op.periodo));

  const deckFin  = useMemo(() => (fin?.disponivel ? construirDeckFinance(fin, moeda) : null), [fin, moeda]);
  const deckGrow = useMemo(() => (grow?.disponivel ? construirDeckGrow(grow) : null), [grow]);

  function abrir(qual: 'finance' | 'grow') {
    som().desbloquear(); // o navegador só libera o som dentro do toque
    setAberto(qual);
  }

  if (aberto === 'finance' && deckFin) return <div className={classeFontes}><WrappedPlayer deck={deckFin} onClose={() => setAberto(null)} /></div>;
  if (aberto === 'grow' && deckGrow)   return <div className={classeFontes}><WrappedPlayer deck={deckGrow} onClose={() => setAberto(null)} /></div>;

  return (
    <div className={`${classeFontes} wr-hub fixed inset-0 overflow-auto`} style={{ background: '#06140C', color: '#F1FFF5' }}>
      <div className="relative min-h-full max-w-3xl mx-auto px-5 sm:px-8 flex flex-col"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 20px)', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 28px)' }}>
        <Link href="/dashboard" className="self-start inline-flex items-center gap-1.5 h-11 pr-3 text-sm font-semibold text-white/65 hover:text-white transition-colors">
          <ArrowLeft size={17} /> Voltar
        </Link>

        <header className="mt-6 sm:mt-10 text-center sm:text-left" style={{ fontFamily: 'var(--wr-display)' }}>
          <p className="wr-serif text-[26px] sm:text-[30px] text-[#C8F560]">a sua retrospectiva</p>
          <h1 className="text-[52px] sm:text-[76px] font-extrabold leading-[0.88] tracking-[-0.05em] mt-1">
            Wrapped da Sora
          </h1>
          <p className="mt-4 text-[15px] sm:text-[16px] text-white/65 max-w-md mx-auto sm:mx-0 leading-relaxed">
            O seu dinheiro e a sua evolução contados como uma história, com música. Escolha o período e aperte o play.
          </p>
        </header>

        {/* período */}
        <div role="tablist" aria-label="Período" className="mt-7 flex justify-center sm:justify-start gap-2 flex-wrap">
          {opcoes.map((o) => {
            const sel = o.id === op.id;
            return (
              <button key={o.id} role="tab" aria-selected={sel} onClick={() => setEscolha(o.id)}
                className="h-11 px-4 sm:px-5 rounded-full text-[15px] font-bold transition-colors"
                style={{ fontFamily: 'var(--wr-display)', background: sel ? '#C8F560' : 'rgba(255,255,255,0.07)', color: sel ? '#0B2414' : 'rgba(255,255,255,0.75)', border: sel ? '1px solid #C8F560' : '1px solid rgba(255,255,255,0.12)' }}>
                {o.rotulo}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
          <CartaoWrapped titulo="Finanças" frase="o seu dinheiro" tema={THEMES.jade} logo="/sora-icon-rounded.png"
            rotulo={op.rotulo} stats={fin} onClick={() => abrir('finance')} />
          <CartaoWrapped titulo="Grow" frase="a sua evolução" tema={THEMES.violeta} logo="/sora-icon-rounded.png"
            rotulo={op.rotulo} stats={grow} onClick={() => abrir('grow')} />
        </div>

        <p className="mt-6 inline-flex items-center justify-center sm:justify-start gap-2 text-[13px] text-white/50">
          <Volume2 size={15} /> Tem som. Dá pra desligar no canto da tela.
        </p>
        <p className="mt-2 text-[13px] text-white/40 text-center sm:text-left max-w-md">
          O Wrapped libera depois de uns 30 dias de uso, quando já tem dado bastante pra contar a sua história.
        </p>
      </div>
    </div>
  );
}

function CartaoWrapped({ titulo, frase, tema, logo, rotulo, stats, onClick }:
  { titulo: string; frase: string; tema: WrappedTheme; logo: string; rotulo: string; stats: { disponivel?: boolean; faltam?: { dias?: number; lancamentos?: number; atividade?: number } } | undefined; onClick: () => void }) {
  const carregando = stats === undefined;
  const disponivel = !!stats?.disponivel;
  const faltamDias = stats?.faltam?.dias ?? 0;
  const faltamDados = stats?.faltam?.lancamentos ?? stats?.faltam?.atividade ?? 0;
  const msg = faltamDias > 0 ? `Em ${faltamDias} ${faltamDias === 1 ? 'dia' : 'dias'}`
    : faltamDados > 0 ? 'Falta registro' : 'Sem dados';
  // Tudo em cqw: o card tem ~170px no celular (dois lado a lado) e ~380px no computador.
  const tamanho = `${Math.min(24, 84 / (Array.from(rotulo).length * 0.68)).toFixed(2)}cqw`;

  return (
    <button onClick={disponivel ? onClick : undefined} disabled={!disponivel} aria-label={disponivel ? `Assistir o Wrapped de ${titulo}` : `Wrapped de ${titulo}: ${msg}`}
      className={`group relative aspect-[3/4] rounded-[24px] sm:rounded-[28px] overflow-hidden text-left transition-transform duration-300 ${disponivel ? 'hover:-translate-y-1 active:scale-[0.98] cursor-pointer' : 'cursor-default'}`}
      style={{ background: tema.bg, color: tema.ink, fontFamily: 'var(--wr-display)', containerType: 'inline-size' } as React.CSSProperties}>
      <div aria-hidden className="absolute rounded-full transition-transform duration-700 group-hover:scale-105"
        style={{ width: '88%', aspectRatio: '1', right: '-26%', top: '-18%', background: tema.pop }} />
      <div aria-hidden className="absolute rounded-full wr-gira"
        style={{ width: '64%', aspectRatio: '1', right: '-14%', top: '-6%', border: `3px solid ${tema.pop2}`, borderStyle: 'dashed' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" width={72} height={72} className="absolute w-[22%] rounded-[22%] shadow-lg" style={{ right: '13%', top: '13%' }} />

      {!disponivel && !carregando && <div className="absolute inset-0" style={{ background: `${tema.bg}b3` }} />}

      <div className="relative h-full flex flex-col justify-end" style={{ padding: '8cqw' }}>
        <p className="wr-serif leading-none" style={{ fontSize: '10.5cqw', color: tema.pop2 }}>{frase}</p>
        <h2 className="font-extrabold whitespace-nowrap" style={{ fontSize: tamanho, lineHeight: 0.9, letterSpacing: '-0.05em', marginTop: '2cqw' }}>{rotulo}</h2>
        <div className="flex items-center justify-between" style={{ marginTop: '5cqw', gap: '3cqw' }}>
          <span className="font-bold leading-tight" style={{ fontSize: '7cqw', color: tema.dim }}>Wrapped de<br />{titulo}</span>
          {carregando ? (
            <span className="rounded-full animate-pulse flex-shrink-0" style={{ width: 'max(44px, 22cqw)', aspectRatio: '1', background: `${tema.ink}26` }} />
          ) : disponivel ? (
            <span className="rounded-full flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
              style={{ width: 'max(44px, 22cqw)', aspectRatio: '1', background: tema.ink, color: tema.bg }}>
              <Play size={18} className="ml-0.5" fill="currentColor" />
            </span>
          ) : null}
        </div>
        {!carregando && !disponivel && (
          <span className="inline-flex items-center self-start font-bold rounded-full" style={{ marginTop: '4cqw', gap: '2cqw', fontSize: '6cqw', padding: '2cqw 4cqw', background: `${tema.ink}1f` }}>
            {faltamDias > 0 ? <Hourglass size={13} /> : <Lock size={13} />} {msg}
          </span>
        )}
      </div>
    </button>
  );
}
