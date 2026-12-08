'use client';

// Pressão arterial. Faixas, médias e aviso vêm do backend (services/pressao.js).
// ⚠️ Nunca escrever diagnóstico nem sugerir remédio nesta tela.

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { Activity, FileText, Phone, Plus, TriangleAlert } from 'lucide-react';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { somaDias } from '@/lib/hoje';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { CHAVE_INTIMA, COR_FERTIL, COR_MENST, ddmm, plural, quandoTexto } from '@/lib/saude-diario';
import { FAIXA_PRESSAO, porDia, type EstadoPressao, type FaixaPressao, type MediaPressao, type MedidaPressao } from '@/lib/pressao';
import FolhaPressao from '@/components/saude/diario/FolhaPressao';
import { Botao, Cartao, SemDados } from '@/components/saude/diario/ui';
import SaudeNav from '../SaudeNav';

const GraficoPressao = dynamic(() => import('./GraficoPressao'), { ssr: false });
const PERIODOS = [[7, '7 dias'], [30, '30 dias'], [90, '3 meses'], [365, '12 meses']] as const;
const DICAS = [
  'Descanse 5 minutos sentado, sem falar, com a bexiga vazia.',
  'Evite café, cigarro e exercício nos 30 minutos antes.',
  'Costas apoiadas, pés no chão e braço na altura do coração.',
  'Faça duas medidas, com 1 minuto entre elas, de manhã e à noite.',
];
const COR_FAIXA: Record<FaixaPressao, string> = { muito_alta: 'bg-red-600', acima: 'bg-orange-500', limite: 'bg-amber-400', ok: 'bg-primary', baixa: 'bg-sky-500' };

const Faixa = ({ f }: { f: FaixaPressao }) => <span className="inline-flex items-center gap-1.5"><i className={`w-2 h-2 rounded-full flex-shrink-0 ${COR_FAIXA[f]}`} aria-hidden />{FAIXA_PRESSAO[f]}</span>;
const Media = ({ m, rotulo }: { m: MediaPressao; rotulo: string }) => (
  <div><p className="text-xl font-bold text-foreground tabular-nums leading-tight">{m.sistolica}/{m.diastolica}</p><p className="text-[13px] text-muted-foreground mt-0.5">{rotulo}</p></div>
);

export default function PressaoPage() {
  const { phone, user } = useAuth();
  const hoje = useHoje();
  const { data, error, mutate } = useApi<EstadoPressao>(phone || user ? `${CHAVE_INTIMA}pressao:${phone || user?.id}` : null, api.saude.pressao.ler);
  const [folha, setFolha] = useState<MedidaPressao | 'nova' | null>(null);
  const [dias, setDias] = useState(30);
  const [limite, setLimite] = useState(15);
  const pontos = useMemo(() => porDia(data?.registros ?? [], somaDias(hoje, 1 - dias)), [data, hoje, dias]);

  if (!data) return error ? <div className="max-w-7xl mx-auto pb-20 space-y-5"><SaudeNav /><SemDados erro={error} onTentar={() => mutate()} /></div> : <SectionSkeleton />;

  const lista = data.registros, u = lista[0], r = data.resumos[dias];
  const urgente = u?.faixa === 'muito_alta' && u.data.slice(0, 10) >= somaDias(hoje, -1);

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-5">
      <SaudeNav />
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Pressão</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground max-w-lg">Anote cada medida, acompanhe a média e leve o histórico para a consulta.</p>
        </div>
        <Botao className="!min-h-12" onClick={() => setFolha('nova')}><Plus size={17} /> Registrar pressão</Botao>
      </header>

      {urgente && (
        <section role="alert" className="rounded-3xl border border-red-500/50 bg-red-500/10 p-5 sm:p-6 text-foreground">
          <h2 className="flex items-center gap-2 text-lg font-bold"><TriangleAlert size={20} className="text-red-600 dark:text-red-400 flex-shrink-0" aria-hidden /> {u.sistolica}/{u.diastolica} está muito acima do normal</h2>
          <p className="mt-2 text-[15px] leading-relaxed max-w-3xl">Sente, descanse 5 minutos e meça de novo. <b>Ligue 192 agora</b> se houver dor no peito, falta de ar, dor de cabeça muito forte, confusão, desmaio, fraqueza ou dormência de um lado do corpo, ou dificuldade para falar ou enxergar.</p>
          <p className="mt-2 text-[15px] leading-relaxed max-w-3xl">Sem sintomas, mas continua alta? Procure atendimento ainda hoje. Não tome remédio extra por conta própria.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href="tel:192" className="inline-flex items-center justify-center gap-2 min-h-12 px-5 rounded-xl text-sm font-bold bg-red-600 text-white hover:bg-red-700"><Phone size={16} /> Ligar 192 (SAMU)</a>
            <Botao suave className="!min-h-12" onClick={() => setFolha('nova')}>Registrar nova medida</Botao>
          </div>
        </section>
      )}

      {!u ? (
        <Cartao className="text-center !py-14">
          <Activity size={26} className="mx-auto text-muted-foreground" aria-hidden />
          <p className="mt-3 text-base font-semibold text-foreground">Nenhuma medida registrada</p>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">Registre aqui ou mande no WhatsApp: “minha pressão tá 12 por 8”.</p>
        </Cartao>
      ) : (
        <div className="grid lg:grid-cols-5 gap-5 items-start">
          <div className="lg:col-span-3 space-y-5">
            <Cartao>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">Última medida, {quandoTexto(u.data, hoje)}{u.hora && ` às ${u.hora.slice(0, 5)}`}</p>
                  <p className="mt-1 text-4xl font-bold tracking-tight text-foreground tabular-nums">{u.sistolica}/{u.diastolica} <span className="text-base font-medium text-muted-foreground">mmHg</span></p>
                  <p className="mt-1.5 text-sm text-foreground"><Faixa f={u.faixa} />{u.pulso && <span className="text-muted-foreground">, {u.pulso} bpm</span>}</p>
                </div>
              </div>
              {!urgente && (u.sistolica >= 140 || u.diastolica >= 90) && <p className="mt-3 text-sm text-foreground">Se você está grávida, procure atendimento ainda hoje.</p>}
            </Cartao>

            <Cartao titulo="Média" acao={
              <select aria-label="Período" value={dias} onChange={(e) => setDias(Number(e.target.value))} className="input h-11 !w-36">{PERIODOS.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select>
            }>
              {!r ? <p className="text-sm text-muted-foreground">Nenhuma medida neste período.</p> : <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <Media m={r} rotulo={`em ${plural(r.medidas, 'medida', 'medidas')}`} />
                  {r.manha && <Media m={r.manha} rotulo="de manhã" />}
                  {r.noite && <Media m={r.noite} rotulo="à noite" />}
                  <div><p className="text-xl font-bold text-foreground tabular-nums leading-tight">{r.na_referencia} de {r.medidas}</p><p className="text-[13px] text-muted-foreground mt-0.5">abaixo de 130/80</p></div>
                </div>
                {data.aviso && <p className="mt-4 rounded-xl bg-amber-500/10 px-3.5 py-3 text-sm text-foreground">{data.aviso}</p>}
                {pontos.length > 1 ? <>
                  <div className="mt-6 h-60 text-muted-foreground" role="img" aria-label={`Média por dia, de ${ddmm(pontos[0].dia)} a ${ddmm(pontos[pontos.length - 1].dia)}. Média do período: ${r.sistolica} por ${r.diastolica}.`}><GraficoPressao pontos={pontos} /></div>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5"><i className="w-3 h-0.5" style={{ background: COR_MENST }} />Máxima</span>
                    <span className="inline-flex items-center gap-1.5"><i className="w-3 h-0.5" style={{ background: COR_FERTIL }} />Mínima</span>
                    <span>Tracejado: referência de 130 e 80</span>
                  </p>
                </> : <p className="mt-5 text-sm text-muted-foreground">O gráfico aparece com medidas em dois dias ou mais.</p>}
              </>}
            </Cartao>
          </div>

          <Cartao titulo="Histórico" className="lg:col-span-2">
            <ul className="-my-1 -mx-2">
              {lista.slice(0, limite).map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => setFolha(m)} className="w-full text-left flex gap-3 px-2 py-2.5 rounded-xl hover:bg-muted/50">
                    <span className="w-11 flex-shrink-0 text-[13px] tabular-nums text-muted-foreground pt-px">{ddmm(m.data)}<br />{m.hora?.slice(0, 5)}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground tabular-nums">{m.sistolica}/{m.diastolica}{m.pulso && <span className="font-normal text-muted-foreground">, {m.pulso} bpm</span>}</span>
                      <span className="block text-[13px] text-muted-foreground"><Faixa f={m.faixa} /></span>
                      {m.observacao && <span className="block text-[13px] text-muted-foreground break-words">{m.observacao}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {lista.length > limite && <Botao suave className="w-full mt-3" onClick={() => setLimite(limite + 40)}>Ver mais</Botao>}
          </Cartao>
        </div>
      )}

      <Cartao titulo="Como medir em casa">
        <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-2 text-sm text-muted-foreground list-disc pl-4">{DICAS.map((d) => <li key={d}>{d}</li>)}</ul>
      </Cartao>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
        <p className="text-[13px] leading-relaxed text-muted-foreground max-w-2xl">Só você vê estas medidas. A referência em casa é abaixo de 130/80, e o seu médico pode combinar outra com você. Uma medida sozinha não é diagnóstico.</p>
        <Link href="/grow/saude/relatorio" className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl text-sm font-bold bg-muted/60 text-foreground hover:bg-muted flex-shrink-0"><FileText size={16} /> Relatório para a consulta</Link>
      </div>

      {folha && <FolhaPressao registro={folha === 'nova' ? null : folha} hoje={hoje} onClose={() => setFolha(null)} onSalvo={(e) => { setFolha(null); void mutate(e, { revalidate: false }); }} />}
    </div>
  );
}
