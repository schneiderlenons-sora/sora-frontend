'use client';

// Ciclo menstrual (Premium, Platinum e vitalício: o gate é o layout da Saúde).
// ⚠️ Toda conta vem do backend (services/ciclo.js). Os textos daqui seguem a
// regra de lá: estimativa, nunca garantia; sinal de atenção, nunca diagnóstico.

import Link from 'next/link';
import { useState } from 'react';
import { FileText, Plus, Settings2, Stethoscope } from 'lucide-react';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { useEhAppIos } from '@/lib/useOrigem';
import { CHAVE_INTIMA, COR_FERTIL, COR_MENST, ddmm, diaMes, diasEntre, plural, type AnaliseCiclo, type Ciclo, type EstadoCiclo } from '@/lib/saude-diario';
import AnelCiclo from '@/components/saude/diario/AnelCiclo';
import AtivarCiclo from '@/components/saude/diario/AtivarCiclo';
import CalendarioCiclo from '@/components/saude/diario/CalendarioCiclo';
import FolhaDia from '@/components/saude/diario/FolhaDia';
import { FolhaAjustes, FolhaDatas } from '@/components/saude/diario/FolhasCiclo';
import { Botao, Cartao, Erro, msgErro, SemDados } from '@/components/saude/diario/ui';
import SaudeNav from '../SaudeNav';

const FASE = { menstrual: 'Menstruação', folicular: 'Fase folicular', fertil: 'Janela fértil', lutea: 'Fase lútea' };
const SOBRE = {
  menstrual: 'Cansaço e cólica são comuns nesta fase.',
  folicular: 'O corpo prepara a próxima ovulação. Muita gente sente a energia subir por aqui.',
  fertil: 'São os dias com mais chance de gravidez neste ciclo, segundo a estimativa.',
  lutea: 'Depois da ovulação. Inchaço, sensibilidade e mudança de humor podem aparecer perto do fim.',
};
const ONDE = { menstruacao: 'durante a menstruação', antes: 'nos dias antes da menstruação', fertil: 'na janela fértil' };

/** Título e apoio do topo: a resposta pra "e agora?". */
function situacao(a: AnaliseCiclo): { titulo: string; texto: string } {
  const at = a.atual, m = a.estatisticas.margem;
  if (a.modo === 'pausado') return { titulo: 'Acompanhamento pausado', texto: 'Sem previsões por enquanto. Quando quiser voltar, mude o momento atual nos ajustes.' };
  if (!at) return { titulo: 'Registre a sua menstruação', texto: 'Com o primeiro dia dela, a Sora já estima a próxima.' };
  if (at.sem_registro || !at.previsto) return { titulo: 'Faz tempo que você não registra', texto: `A última menstruação daqui começou em ${diaMes(at.inicio)}. Registre a mais recente para a previsão voltar.` };
  if (at.menstruando) return { titulo: `Dia ${at.dia} da menstruação`, texto: `A próxima deve chegar por volta de ${diaMes(at.previsto)}.` };
  if (at.atraso > m) {
    return { titulo: `${plural(at.atraso, 'dia', 'dias')} de atraso`, texto: a.modo === 'hormonal'
      ? `Estava prevista para ${diaMes(at.previsto)}. Com hormônio o sangramento pode mudar. Se tiver dúvida, fale com quem receitou.`
      : `Estava prevista para ${diaMes(at.previsto)}. Estresse, viagem e doença também atrasam. Se houver chance de gravidez, um teste tira a dúvida.` };
  }
  if (at.atraso > 0 || at.faltam === 0) return { titulo: 'Pode chegar a qualquer momento', texto: `Estava prevista para ${at.faltam === 0 ? 'hoje' : diaMes(at.previsto)}. Alguns dias de diferença são normais.` };
  return { titulo: at.faltam === 1 ? 'Menstruação prevista para amanhã' : `Menstruação em ${at.faltam} dias`, texto: `Por volta de ${diaMes(at.previsto)}, entre ${ddmm(at.previsto_de!)} e ${ddmm(at.previsto_ate!)}.` };
}

/** Uma barra por ciclo, na mesma escala de dias. */
function LinhaCiclo({ c, dias, escala, onClick }: { c: Ciclo; dias: number; escala: number; onClick: () => void }) {
  const n = Math.min(dias, 60), pct = (x: number) => `${(x / escala) * 100}%`;
  const menst = Math.min(diasEntre(c.inicio, c.fim) + 1, n);
  const f1 = c.fertil ? Math.max(menst, diasEntre(c.inicio, c.fertil.inicio)) : 0;
  const f2 = c.fertil ? Math.min(n, diasEntre(c.inicio, c.fertil.fim) + 1) : 0;
  return (
    <li>
      <button type="button" onClick={onClick} className="w-full text-left rounded-xl px-2 py-2.5 hover:bg-muted/50">
        <span className="flex justify-between gap-3 text-sm">
          <span className="text-foreground font-semibold">{ddmm(c.inicio)}{c.duracao == null && ', atual'}</span>
          <span className="text-muted-foreground tabular-nums">{c.duracao == null ? `dia ${dias}` : plural(dias, 'dia', 'dias')}{c.duracao != null && !c.na_media && ', fora da média'}</span>
        </span>
        <span className="relative block h-2.5 mt-1.5" aria-hidden>
          <i className="absolute inset-y-0 left-0 rounded-full bg-foreground/10" style={{ width: pct(n) }} />
          <i className="absolute inset-y-0 left-0 rounded-full" style={{ width: pct(menst), background: COR_MENST }} />
          {f2 > f1 && <i className="absolute inset-y-0 rounded-full" style={{ left: pct(f1 + 0.3), width: pct(f2 - f1 - 0.3), background: COR_FERTIL }} />}
        </span>
      </button>
    </li>
  );
}

const Pagina = ({ children }: { children: React.ReactNode }) => <div className="max-w-7xl mx-auto pb-20 space-y-5"><SaudeNav />{children}</div>;

export default function CicloPage() {
  const { phone, user } = useAuth();
  const ehIos = useEhAppIos(), hoje = useHoje();
  const { data, error, mutate } = useApi<EstadoCiclo>((phone || user) && !ehIos ? `${CHAVE_INTIMA}ciclo:${phone || user?.id}:${hoje}` : null, api.saude.ciclo.ler);
  const [dia, setDia] = useState<string | null>(null);
  const [datas, setDatas] = useState<Ciclo | 'novo' | null>(null);
  const [ajustes, setAjustes] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const receber = (e: EstadoCiclo) => { void mutate(e, { revalidate: false }); };

  if (ehIos) return <Pagina><Cartao className="text-center !py-12"><h1 className="text-lg font-bold text-foreground">O Ciclo não faz parte do aplicativo</h1></Cartao></Pagina>;
  if (!data) return error ? <Pagina><SemDados erro={error} onTentar={() => mutate()} /></Pagina> : <SectionSkeleton />;
  if (!data.ativo) return <Pagina><AtivarCiclo hoje={hoje} onPronto={receber} /></Pagina>;

  const a = data.analise, at = a.atual, s = situacao(a), e = a.estatisticas;
  const ultimo = a.ciclos[a.ciclos.length - 1];
  const fertil = ultimo?.fertil;
  const fechados = a.ciclos.filter((c) => c.duracao != null).slice(-6).reverse();
  const escala = Math.max(35, Math.min(60, at?.dia || 0), ...fechados.map((c) => Math.min(c.duracao!, 60)));
  const podeComecar = a.modo !== 'pausado' && (!at || (!at.menstruando && at.dia > 10));
  // No meio do ciclo, o destaque é anotar o dia: "Menstruei hoje" em verde convidava ao toque errado.
  const esperada = podeComecar && (!at || at.sem_registro || at.atraso > 0 || (at.faltam ?? 99) <= 5);
  const semData = !at || at.sem_registro;   // a última foi há tempo: ela escolhe a data
  const terminar = !!at?.perguntar_fim && at.menstruando;
  async function rapido(fn: () => Promise<EstadoCiclo>) {
    setOcupado(true); setErro('');
    try { receber(await fn()); } catch (x) { setErro(msgErro(x)); }
    setOcupado(false);
  }

  return (
    <Pagina>
      <Cartao className="relative sm:!p-8">
        <button type="button" onClick={() => setAjustes(true)} aria-label="Ajustes do ciclo" className="absolute z-10 top-3 right-3 w-11 h-11 grid place-items-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/60"><Settings2 size={19} /></button>
        <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-12">
          {at && !at.sem_registro && a.modo !== 'pausado' && (
            <AnelCiclo a={a}>
              <span className="text-sm text-muted-foreground">Dia do ciclo</span>
              <span className="text-6xl font-bold tracking-tight tabular-nums text-foreground leading-none my-1">{at.dia}</span>
              {at.fase && at.atraso === 0 && <span className="text-sm font-semibold text-foreground leading-tight">{FASE[at.fase]}</span>}
            </AnelCiclo>
          )}
          <div className="flex-1 min-w-0 text-center md:text-left">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground text-balance px-8 md:px-0 md:pr-12">{s.titulo}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground max-w-lg mx-auto md:mx-0">{s.texto}</p>
            {at?.fase && at.atraso === 0 && <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground max-w-lg mx-auto md:mx-0">{SOBRE[at.fase]}</p>}
            {fertil && hoje <= fertil.fim && (
              <p className="mt-3 text-[15px] text-foreground"><i className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ background: COR_FERTIL }} />Janela fértil estimada: {ddmm(fertil.inicio)} a {ddmm(fertil.fim)}</p>
            )}
            <div className="mt-5 flex flex-wrap justify-center md:justify-start gap-2">
              {!esperada && !terminar && <Botao className="!min-h-12" onClick={() => setDia(hoje)}>Como estou hoje</Botao>}
              {podeComecar && semData && <Botao className="!min-h-12" onClick={() => setDatas('novo')}>Registrar menstruação</Botao>}
              {podeComecar && !semData && <Botao suave={!esperada} className="!min-h-12" carregando={ocupado} onClick={() => rapido(() => api.saude.ciclo.criarPeriodo({ data_inicio: hoje }))}>Menstruei hoje</Botao>}
              {at?.perguntar_fim && <Botao suave={!at.menstruando} className="!min-h-12" carregando={ocupado} onClick={() => (at.menstruando ? rapido(() => api.saude.ciclo.editarPeriodo(at.periodo_id, { data_fim: hoje })) : setDatas(ultimo))}>{at.menstruando ? 'Terminou hoje' : 'Informar quando terminou'}</Botao>}
              {(esperada || terminar) && <Botao suave className="!min-h-12" onClick={() => setDia(hoje)}>Como estou hoje</Botao>}
            </div>
            {erro && <div className="mt-3"><Erro>{erro}</Erro></div>}
          </div>
        </div>
      </Cartao>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className="space-y-5">
          <CalendarioCiclo a={a} dias={data.dias} onDia={setDia} />
          <Cartao titulo="O que se repete em você">
            {a.padroes.length
              ? <ul className="space-y-2.5">{a.padroes.map((p) => <li key={p.nome + p.fase} className="text-sm text-muted-foreground"><b className="text-foreground">{p.nome}</b> {ONDE[p.fase]}, em {p.ciclos} de {p.total} ciclos.</li>)}</ul>
              : <p className="text-sm leading-relaxed text-muted-foreground">Anote como você se sente. Depois de três ciclos, a Sora mostra aqui o que costuma voltar e em que fase.</p>}
          </Cartao>
        </div>
        <div className="space-y-5">
          {a.alertas.length > 0 && (
            <Cartao titulo="Vale comentar na próxima consulta">
              <ul className="space-y-3">
                {a.alertas.map((x) => (
                  <li key={x.id} className="flex gap-3">
                    <Stethoscope size={18} className="mt-0.5 flex-shrink-0 text-foreground" aria-hidden />
                    <div><p className="text-sm font-semibold text-foreground">{x.titulo}</p><p className="text-sm text-muted-foreground">{x.texto}</p></div>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[13px] text-muted-foreground">Não é um diagnóstico. Com dor muito forte ou sangramento que encharca um absorvente por hora, procure atendimento.</p>
            </Cartao>
          )}
          <Cartao titulo="Seus ciclos" acao={<Botao suave onClick={() => setDatas('novo')}><Plus size={16} /> Registrar</Botao>}>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {e.base === 'informado'
                ? <>Ainda usando o que você informou: ciclo de <b className="text-foreground">{e.media} dias</b>. Registre os meses passados para a previsão acertar mais.</>
                : <>Média de <b className="text-foreground">{e.media} dias</b>, com <b className="text-foreground">{plural(e.menstruacao, 'dia', 'dias')}</b> de menstruação.
                  {e.regular === true && e.menor !== e.maior && ` Variou entre ${e.menor} e ${e.maior} dias.`}
                  {e.regular === false && ` Varia bastante (${e.menor} a ${e.maior} dias), então a previsão é menos precisa.`}</>}
            </p>
            {ultimo && at && (
              <ul className="mt-3 -mx-2">
                <LinhaCiclo c={ultimo} dias={at.dia} escala={escala} onClick={() => setDatas(ultimo)} />
                {fechados.map((c) => <LinhaCiclo key={c.id} c={c} dias={c.duracao!} escala={escala} onClick={() => setDatas(c)} />)}
              </ul>
            )}
          </Cartao>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
        <p className="text-[13px] leading-relaxed text-muted-foreground max-w-2xl">
          As datas são estimativas feitas com os seus registros.{(a.modo === 'acompanhar' || a.modo === 'engravidar') && <b className="text-foreground"> A janela fértil não serve para evitar gravidez.</b>} A Sora não substitui a consulta médica.
        </p>
        <Link href="/grow/saude/relatorio" className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl text-sm font-bold bg-muted/60 text-foreground hover:bg-muted flex-shrink-0"><FileText size={16} /> Relatório para a consulta</Link>
      </div>

      {dia && <FolhaDia key={dia} data={dia} estado={data} onEstado={receber} onDatas={(c) => { setDia(null); setDatas(c); }} onClose={() => setDia(null)} />}
      {datas && <FolhaDatas ciclo={datas === 'novo' ? null : datas} hoje={hoje} onEstado={receber} onClose={() => setDatas(null)} />}
      {ajustes && <FolhaAjustes config={data.config} onEstado={receber} onClose={() => setAjustes(false)} />}
    </Pagina>
  );
}
