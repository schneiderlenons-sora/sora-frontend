'use client';

// Diário de sintomas e crises: frequência, intensidade, duração e o que se
// repete. As contas são de lib/saude-diario.ts (eval:saude-diario).

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Check, FileText, HeartPulse, Plus } from 'lucide-react';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { CHAVE_INTIMA, ddmm, duracaoTexto, INTENSIDADES, mesCurto, nomeMes, nomesDe, plural, quandoTexto, resumoDoSintoma, type Sintoma } from '@/lib/saude-diario';
import FolhaSintoma from '@/components/saude/diario/FolhaSintoma';
import { Botao, Cartao, Erro, msgErro, SemDados } from '@/components/saude/diario/ui';
import SaudeNav from '../SaudeNav';

const Dado = ({ valor, rotulo }: { valor: string; rotulo: string }) => (
  <div><p className="text-xl font-bold text-foreground tabular-nums leading-tight">{valor}</p><p className="text-[13px] text-muted-foreground mt-0.5">{rotulo}</p></div>
);

/** Cinco pontos preenchidos até a intensidade (o nome vem escrito ao lado). */
const Pontos = ({ n }: { n: number }) => (
  <span className="inline-flex gap-0.5" aria-hidden>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={`w-1.5 h-1.5 rounded-full ${i <= n ? 'bg-primary' : 'bg-foreground/15'}`} />)}</span>
);

export default function SintomasPage() {
  const { phone, user } = useAuth();
  const hoje = useHoje();
  const { data, error, mutate } = useApi<Sintoma[]>(phone || user ? `${CHAVE_INTIMA}sintomas:${phone || user?.id}` : null, api.saude.sintomas.listar);
  const [folha, setFolha] = useState<Sintoma | 'novo' | null>(null);
  const [nomeSel, setNomeSel] = useState('');
  const [meses, setMeses] = useState(6);
  const [barra, setBarra] = useState<number | null>(null);
  const [passando, setPassando] = useState('');
  const [erro, setErro] = useState('');
  const [limite, setLimite] = useState(20);

  const lista = useMemo(() => data ?? [], [data]);
  const nomes = useMemo(() => nomesDe(lista), [lista]);
  const nome = nomes.some((n) => n.nome === nomeSel) ? nomeSel : nomes[0]?.nome || '';
  const r = useMemo(() => resumoDoSintoma(lista, nome, meses, hoje), [lista, nome, meses, hoje]);

  if (!data) return error ? <div className="max-w-7xl mx-auto pb-20 space-y-5"><SaudeNav /><SemDados erro={error} onTentar={() => mutate()} /></div> : <SectionSkeleton />;

  const abertos = lista.filter((s) => s.em_curso);
  const maior = Math.max(1, ...r.porMes.map((m) => m.vezes));
  const foco = barra != null ? r.porMes[barra] : null;
  async function passou(s: Sintoma) {
    setPassando(s.id); setErro('');
    try { await api.saude.sintomas.passou(s.id); await mutate(); } catch (e) { setErro(msgErro(e)); }
    setPassando('');
  }

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-5">
      <SaudeNav />
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Sintomas</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground max-w-lg">Anote dores e crises na hora. Depois, veja com que frequência voltam e leve o histórico para a consulta.</p>
        </div>
        <Botao className="!min-h-12" onClick={() => setFolha('novo')}><Plus size={17} /> Registrar sintoma</Botao>
      </header>
      <Erro>{erro}</Erro>

      {abertos.length > 0 && (
        <Cartao titulo="Acontecendo agora">
          <ul className="divide-y divide-border/60 -my-2">
            {abertos.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                <button type="button" onClick={() => setFolha(s)} className="min-w-0 min-h-11 text-left flex-1">
                  <span className="block text-sm font-semibold text-foreground truncate">{s.nome}</span>
                  <span className="block text-[13px] text-muted-foreground">Começou {quandoTexto(s.data, hoje)}{s.hora && `, às ${s.hora.slice(0, 5)}`}</span>
                </button>
                <Botao suave carregando={passando === s.id} onClick={() => passou(s)}>{passando !== s.id && <Check size={16} />} Passou</Botao>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      {lista.length === 0 ? (
        <Cartao className="text-center !py-14">
          <HeartPulse size={26} className="mx-auto text-muted-foreground" aria-hidden />
          <p className="mt-3 text-base font-semibold text-foreground">Nenhum sintoma registrado</p>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">Dor de cabeça, crise de asma, amigdalite, alergia. Você também pode mandar no WhatsApp: “estou com dor de cabeça forte”.</p>
        </Cartao>
      ) : (
        <div className="grid lg:grid-cols-5 gap-5 items-start">
          <Cartao className="lg:col-span-3">
            <div className="flex flex-col sm:flex-row gap-2 mb-5">
              <select aria-label="Sintoma" value={nome} onChange={(e) => { setNomeSel(e.target.value); setBarra(null); }} className="input h-11 sm:flex-1 font-semibold">
                {nomes.map((n) => <option key={n.nome} value={n.nome}>{n.nome} ({n.vezes})</option>)}
              </select>
              <select aria-label="Período" value={meses} onChange={(e) => { setMeses(Number(e.target.value)); setBarra(null); }} className="input h-11 sm:!w-40">
                <option value={3}>3 meses</option><option value={6}>6 meses</option><option value={12}>12 meses</option>
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Dado valor={String(r.vezes)} rotulo={r.vezes === 1 ? 'vez' : 'vezes'} />
              <Dado valor={r.intensidade ? INTENSIDADES[Math.round(r.intensidade)] : 'Sem dado'} rotulo="intensidade média" />
              <Dado valor={duracaoTexto(r.duracao) || 'Sem dado'} rotulo="duração típica" />
              <Dado valor={r.intervalo ? plural(r.intervalo, 'dia', 'dias') : 'Sem dado'} rotulo="entre uma e outra" />
            </div>
            <p className="mt-6 text-sm text-muted-foreground min-h-5" aria-live="polite">
              {foco ? <><b className="text-foreground first-letter:uppercase inline-block">{nomeMes(foco.mes)}</b>: {plural(foco.vezes, 'vez', 'vezes')}{foco.intensidade ? `, intensidade ${INTENSIDADES[Math.round(foco.intensidade)].toLowerCase()}` : ''}</> : 'Vezes por mês'}
            </p>
            <div className="mt-2 flex items-end gap-1.5 h-40 border-b border-border" role="group" aria-label={`${nome}: vezes por mês`}>
              {r.porMes.map((m, i) => (
                <button key={m.mes} type="button" aria-label={`${nomeMes(m.mes)}: ${plural(m.vezes, 'vez', 'vezes')}`} onMouseEnter={() => setBarra(i)} onMouseLeave={() => setBarra(null)} onFocus={() => setBarra(i)} onBlur={() => setBarra(null)} onClick={() => setBarra(i)}
                        className="group flex-1 h-full flex flex-col justify-end items-center">
                  {m.vezes > 0 && <span className="text-xs tabular-nums text-foreground mb-1">{m.vezes}</span>}
                  <span className={`w-full max-w-6 rounded-t bg-primary transition-opacity ${barra != null && barra !== i ? 'opacity-40' : ''}`} style={{ height: m.vezes ? `${(m.vezes / maior) * 80}%` : 0 }} />
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 mt-1.5 text-xs text-muted-foreground" aria-hidden>{r.porMes.map((m) => <span key={m.mes} className="flex-1 text-center">{mesCurto(m.mes)}</span>)}</div>

            {(r.tendencia || r.horario || r.gatilhos.length > 0 || r.remedios.length > 0) && (
              <dl className="mt-6 space-y-2.5 text-sm">
                {r.tendencia && <div><dt className="sr-only">Tendência</dt><dd className="font-semibold text-foreground">{r.tendencia}</dd></div>}
                {r.horario && <div className="text-muted-foreground"><dt className="inline">Costuma vir </dt><dd className="inline text-foreground">{r.horario}</dd></div>}
                {r.gatilhos.length > 0 && <div className="text-muted-foreground"><dt className="inline">Possíveis gatilhos: </dt><dd className="inline text-foreground">{r.gatilhos.map((g) => `${g.nome} (${g.vezes})`).join(', ')}</dd></div>}
                {r.remedios.length > 0 && <div className="text-muted-foreground"><dt className="inline">Remédios usados: </dt><dd className="inline text-foreground">{r.remedios.map((g) => `${g.nome} (${g.vezes})`).join(', ')}</dd></div>}
              </dl>
            )}
          </Cartao>

          <Cartao titulo="Histórico" className="lg:col-span-2">
            <ul className="-my-1 -mx-2">
              {lista.slice(0, limite).map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => setFolha(s)} className="w-full text-left flex gap-3 px-2 py-2.5 rounded-xl hover:bg-muted/50">
                    <span className="w-11 flex-shrink-0 text-[13px] tabular-nums text-muted-foreground pt-px">{ddmm(s.data)}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{s.nome}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
                        {s.intensidade && <><Pontos n={s.intensidade} /> {INTENSIDADES[s.intensidade]}</>}
                        {s.em_curso ? <span>em curso</span> : s.duracao_min && <span>{duracaoTexto(s.duracao_min)}</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {lista.length > limite && <Botao suave className="w-full mt-3" onClick={() => setLimite(limite + 40)}>Ver mais</Botao>}
          </Cartao>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
        <p className="text-[13px] leading-relaxed text-muted-foreground max-w-2xl">Só você vê o seu diário. Ele ajuda na conversa com o médico, mas não faz diagnóstico. Com falta de ar, dor no peito ou sintoma forte e repentino, procure atendimento na hora.</p>
        <Link href="/grow/saude/relatorio" className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl text-sm font-bold bg-muted/60 text-foreground hover:bg-muted flex-shrink-0"><FileText size={16} /> Relatório para a consulta</Link>
      </div>

      {folha && <FolhaSintoma registro={folha === 'novo' ? null : folha} usados={nomes.map((n) => n.nome)} hoje={hoje} onClose={() => setFolha(null)} onSalvo={() => { setFolha(null); void mutate(); }} />}
    </div>
  );
}
