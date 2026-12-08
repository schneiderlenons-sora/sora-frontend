'use client';

// Relatório pra levar na consulta: a pessoa escolhe o período e o que entra, e
// salva em PDF pela impressão do navegador. Nada é enviado a ninguém pela Sora.
// ⚠️ O ciclo só sai de `analise` (backend). Relação sexual e anotações livres do
// ciclo ficam fora, a não ser que ela marque.

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { deslocaMes, mesDe } from '@/lib/hoje';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { useEhAppIos } from '@/lib/useOrigem';
import { CHAVE_INTIMA, ddmmaa, duracaoTexto, INTENSIDADES, nomesDe, plural, repeticaoTexto, resumoDoSintoma, type Cuidado, type EstadoCiclo, type Sintoma } from '@/lib/saude-diario';
import type { EstadoPressao } from '@/lib/pressao';
import { chaveBemEstar, frasePadrao, type BemEstar } from '@/lib/bem-estar';
import { Botao, Cartao, Opcoes, SemDados } from '@/components/saude/diario/ui';

type Remedio = { nome: string; dosagem?: string | null; horarios?: string[] | null; ativo?: boolean };
type Humor = { data: string; humor: number; sono_horas?: number | null; emocoes?: string[] | null };
type Exame = { nome: string; data: string; valor?: number | string | null; unidade?: string | null };

const FLUXO: Record<string, string> = { escape: 'escape', leve: 'fluxo leve', moderado: 'fluxo moderado', intenso: 'fluxo intenso' };
const DOR = ['sem cólica', 'cólica leve', 'cólica média', 'cólica forte'];

const Parte = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section className="mt-7"><h2 className="text-base font-bold border-b border-zinc-300 pb-1.5 mb-3">{titulo}</h2>{children}</section>
);
const Tabela = ({ cab, linhas }: { cab: string[]; linhas: (string | number)[][] }) => (
  <div className="overflow-x-auto print:overflow-visible">
    <table className="w-full text-sm text-left">
      <thead><tr>{cab.map((c) => <th key={c} className="font-semibold py-1.5 pr-4 align-bottom">{c}</th>)}</tr></thead>
      <tbody>{linhas.map((l, i) => <tr key={i} className="border-t border-zinc-200 break-inside-avoid">{l.map((c, j) => <td key={j} className="py-1.5 pr-4 align-top">{c || ''}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

export default function RelatorioPage() {
  const { phone, user, perfil } = useAuth();
  const quem = phone || user?.id, hoje = useHoje(), ehIos = useEhAppIos();
  const nomePessoa = perfil?.name || '';
  const [meses, setMeses] = useState(6);
  const [partes, setPartes] = useState<(string | number)[]>(['sintomas', 'pressao', 'humor', 'ciclo', 'remedios', 'cuidados', 'exames']);
  const c = useApi<EstadoCiclo>(quem && !ehIos ? `${CHAVE_INTIMA}ciclo:${quem}:${hoje}` : null, api.saude.ciclo.ler);
  const s = useApi<Sintoma[]>(quem ? `${CHAVE_INTIMA}sintomas:${quem}` : null, api.saude.sintomas.listar);
  const k = useApi<Cuidado[]>(quem ? `${CHAVE_INTIMA}cuidados:${quem}` : null, api.saude.cuidados.listar);
  const m = useApi<Remedio[]>(phone ? `saude:medicamentos:${phone}` : null, () => api.saude.medicamentos.listar(phone));
  const x = useApi<Exame[]>(phone ? `saude:exames:${phone}` : null, () => api.saude.exames.listar(phone));
  const h = useApi<Humor[]>(phone ? `${CHAVE_INTIMA}humor-ano:${phone}` : null, () => api.grow.humor.listar(phone, 366));
  const b = useApi<BemEstar>(phone ? chaveBemEstar(phone) : null, api.grow.humor.bemEstar);

  // Opcional: se falhar, o relatório sai sem a parte da pressão.
  const pr = useApi<EstadoPressao>(quem && !ehIos ? `${CHAVE_INTIMA}pressao:${quem}` : null, api.saude.pressao.ler);

  const erro = s.error || k.error || c.error;
  if (erro && (!s.data || !k.data || (!ehIos && !c.data))) return <div className="max-w-3xl mx-auto"><SemDados erro={erro} onTentar={() => { void s.mutate(); void k.mutate(); void c.mutate(); }} /></div>;
  if (!s.data || !k.data || (!ehIos && !c.data)) return <SectionSkeleton />;

  const desde = `${deslocaMes(mesDe(hoje), 1 - meses)}-01`;
  const ciclo = c.data?.ativo ? c.data : null, a = ciclo?.analise;
  const sint = s.data.filter((r) => r.data.slice(0, 10) >= desde);
  const ciclos = (a?.ciclos || []).filter((y) => y.inicio >= desde).reverse();
  const dias = (ciclo?.dias || []).filter((d) => d.data.slice(0, 10) >= desde);
  const meds = (m.data || []).filter((y) => y.ativo !== false);
  const feitos = k.data.flatMap((y) => y.registros.filter((r) => r.data.slice(0, 10) >= desde).map((r) => ({ ...r, nome: y.nome }))).sort((p, q) => q.data.localeCompare(p.data));
  const exames = (x.data || []).filter((y) => y.data >= desde);
  const humor = (h.data || []).filter((y) => y.data >= desde), noites = humor.filter((y) => y.sono_horas != null);
  const pressao = (pr.data?.registros || []).filter((y) => y.data.slice(0, 10) >= desde);
  const mediaPr = (l: number[]) => Math.round(l.reduce((p, q) => p + q, 0) / l.length);
  const conta = new Map<string, number>();
  humor.forEach((y) => y.emocoes?.forEach((e) => conta.set(e, (conta.get(e) || 0) + 1)));
  const emocoes = [...conta].sort((p, q) => q[1] - p[1]);
  const med = (l: number[]) => (l.reduce((p, q) => p + q, 0) / l.length).toFixed(1).replace('.', ',');
  const tem = (p: string) => partes.includes(p);
  const opcoes: [string, string][] = [
    ['sintomas', 'Sintomas'], ...(pressao.length ? [['pressao', 'Pressão']] as [string, string][] : []), ...(humor.length ? [['humor', 'Humor e emoções']] as [string, string][] : []), ...(ciclo ? [['ciclo', 'Ciclo'], ['dias', 'Anotações do ciclo'], ['intimo', 'Relação sexual']] as [string, string][] : []),
    ['remedios', 'Remédios em uso'], ['cuidados', 'Cuidados feitos'], ['exames', 'Exames'],
  ];
  const linhasDias = dias.map((d) => [ddmmaa(d.data), [
    ...(tem('dias') ? [d.fluxo && FLUXO[d.fluxo], d.dor != null && DOR[d.dor], ...d.sintomas, ...d.humor, d.observacao] : []),
    tem('intimo') && d.relacao && (d.relacao === 'protegida' ? 'relação com proteção' : 'relação sem proteção'),
  ].filter(Boolean).join(', ')]).filter((l) => l[1]);

  return (
    <div className="max-w-3xl mx-auto pb-20 space-y-5">
      <style jsx global>{`
        @media print {
          @page { margin: 16mm; }
          html, body { background: #fff !important; }
          body * { visibility: hidden; }
          #relatorio-saude, #relatorio-saude * { visibility: visible; }
          /* O painel rola por dentro (altura da tela): sem soltar isto, o PDF sai cortado na 1ª página. */
          *:has(#relatorio-saude) { display: block !important; position: static !important; height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; transform: none !important; }
          *:has(#relatorio-saude) > *:not(:has(#relatorio-saude)):not(#relatorio-saude) { display: none !important; }
          #relatorio-saude { width: 100%; border: 0 !important; padding: 0 !important; }
          .nao-imprime { display: none !important; }
        }
      `}</style>
      <div className="nao-imprime space-y-5">
        <Link href="/grow/saude/sintomas" className="inline-flex items-center gap-2 min-h-11 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft size={16} /> Voltar</Link>
        <header>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Relatório para a consulta</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">Escolha o que mostrar e salve em PDF ou imprima. A Sora não envia nada para ninguém.</p>
        </header>
        <Cartao className="space-y-5">
          <Opcoes rotulo="Período" opcoes={[[3, '3 meses'], [6, '6 meses'], [12, '12 meses']]} valor={[meses]} onChange={(v) => v[0] && setMeses(v[0] as number)} />
          <Opcoes varios rotulo="O que entra" opcoes={opcoes} valor={partes} onChange={setPartes} />
          {/* O app de iPhone não imprime (WebView): lá o botão não faria nada. */}
          {ehIos ? <p className="text-sm text-muted-foreground">Para salvar em PDF, abra a Sora no navegador.</p>
            : <Botao className="w-full sm:w-auto !min-h-12" onClick={() => window.print()}><Printer size={17} /> Salvar em PDF ou imprimir</Botao>}
        </Cartao>
      </div>

      {/* Papel: sempre claro, igual ao que sai no PDF. */}
      <article id="relatorio-saude" className="rounded-3xl border border-border bg-white text-zinc-900 p-6 sm:p-10">
        <h1 className="text-xl font-bold">Relatório de saúde{nomePessoa ? `: ${nomePessoa}` : ''}</h1>
        <p className="text-sm text-zinc-600 mt-1">De {ddmmaa(desde)} a {ddmmaa(hoje)}. Dados anotados pela própria pessoa.</p>

        {tem('sintomas') && (
          <Parte titulo="Sintomas e crises">
            {sint.length === 0 ? <p className="text-sm">Nenhum registro no período.</p> : <>
              <Tabela cab={['Sintoma', 'Vezes', 'Intensidade média', 'Duração típica', 'Possíveis gatilhos', 'Remédios usados']} linhas={nomesDe(sint).map((n) => {
                const r = resumoDoSintoma(s.data!, n.nome, meses, hoje);
                return [n.nome, r.vezes, r.intensidade ? INTENSIDADES[Math.round(r.intensidade)] : '', duracaoTexto(r.duracao), r.gatilhos.map((g) => g.nome).join(', '), r.remedios.map((g) => g.nome).join(', ')];
              })} />
              <h3 className="text-sm font-bold mt-5 mb-1">Registros</h3>
              <Tabela cab={['Data', 'Sintoma', 'Intensidade', 'Duração', 'Anotação']} linhas={sint.map((r) => [`${ddmmaa(r.data)}${r.hora ? ` ${r.hora.slice(0, 5)}` : ''}`, r.nome, r.intensidade ? INTENSIDADES[r.intensidade] : '', r.em_curso ? 'Em curso' : duracaoTexto(r.duracao_min), r.observacao || ''])} />
            </>}
          </Parte>
        )}
        {tem('pressao') && pressao.length > 0 && (
          <Parte titulo="Pressão arterial">
            <p className="text-sm mb-3">Média de <b>{mediaPr(pressao.map((y) => y.sistolica))}/{mediaPr(pressao.map((y) => y.diastolica))} mmHg</b> em {plural(pressao.length, 'medida', 'medidas')}. Abaixo de 130/80: {pressao.filter((y) => y.sistolica < 130 && y.diastolica < 80).length}.</p>
            <Tabela cab={['Data', 'Pressão (mmHg)', 'Batimentos', 'Anotação']} linhas={pressao.map((y) => [`${ddmmaa(y.data)}${y.hora ? ` ${y.hora.slice(0, 5)}` : ''}`, `${y.sistolica}/${y.diastolica}`, y.pulso || '', y.observacao || ''])} />
          </Parte>
        )}
        {tem('humor') && humor.length > 0 && (
          <Parte titulo="Humor e emoções">
            <p className="text-sm mb-3">Humor médio de <b>{med(humor.map((y) => y.humor))}</b> (de 1 a 5), em {plural(humor.length, 'dia registrado', 'dias registrados')}.{noites.length > 0 && <> Sono médio de <b>{med(noites.map((y) => Number(y.sono_horas)))} horas</b>.</>}</p>
            {emocoes.length > 0 && <Tabela cab={['Emoção', 'Dias']} linhas={emocoes} />}
            {b.data?.pronto && b.data.padroes.length > 0 && <><h3 className="text-sm font-bold mt-5 mb-1">Aparecem juntos nos registros (últimos 6 meses)</h3><ul className="text-sm list-disc pl-5 space-y-1">{b.data.padroes.map((p) => <li key={p.a + p.b}>{frasePadrao(p)}</li>)}</ul></>}
          </Parte>
        )}
        {tem('ciclo') && a && (
          <Parte titulo="Ciclo menstrual">
            {a.ciclos.length > 0 && <p className="text-sm mb-3">
              Última menstruação: <b>{ddmmaa(a.ciclos[a.ciclos.length - 1].inicio)}</b>.
              {a.estatisticas.ciclos > 0 && <> Ciclo de {a.estatisticas.menor === a.estatisticas.maior ? a.estatisticas.menor : `${a.estatisticas.menor} a ${a.estatisticas.maior}`} dias (últimos {a.estatisticas.ciclos}).</>}
              {a.modo === 'hormonal' && ' Em uso de anticoncepcional hormonal.'}
            </p>}
            {ciclos.length ? <Tabela cab={['Início', 'Fim', 'Duração da menstruação', 'Duração do ciclo']} linhas={ciclos.map((y) => [ddmmaa(y.inicio), y.fim_informado ? ddmmaa(y.fim) : 'Não informado', y.menstruacao_dias ? plural(y.menstruacao_dias, 'dia', 'dias') : '', y.duracao ? plural(y.duracao, 'dia', 'dias') : 'Atual'])} /> : <p className="text-sm">Nenhuma menstruação registrada no período.</p>}
            {a.alertas.length > 0 && <><h3 className="text-sm font-bold mt-5 mb-1">Para conversar</h3><ul className="text-sm list-disc pl-5 space-y-1">{a.alertas.map((y) => <li key={y.id}>{y.texto}</li>)}</ul></>}
          </Parte>
        )}
        {linhasDias.length > 0 && <Parte titulo="Anotações do ciclo"><Tabela cab={['Data', 'Anotado']} linhas={linhasDias} /></Parte>}
        {tem('remedios') && meds.length > 0 && <Parte titulo="Remédios em uso"><Tabela cab={['Remédio', 'Dose', 'Horários']} linhas={meds.map((y) => [y.nome, y.dosagem || '', (y.horarios || []).map((h) => h.slice(0, 5)).join(', ')])} /></Parte>}
        {tem('cuidados') && feitos.length > 0 && <Parte titulo="Cuidados feitos"><Tabela cab={['Data', 'Cuidado', 'Repete', 'Anotação']} linhas={feitos.map((r) => { const y = k.data!.find((z) => z.nome === r.nome)!; return [ddmmaa(r.data), r.nome, repeticaoTexto(y.intervalo, y.unidade), r.observacao || '']; })} /></Parte>}
        {tem('exames') && exames.length > 0 && <Parte titulo="Exames"><Tabela cab={['Data', 'Exame', 'Resultado']} linhas={exames.map((y) => [ddmmaa(y.data), y.nome, `${y.valor ?? ''} ${y.unidade || ''}`.trim().replace('.', ',')])} /></Parte>}
      </article>
    </div>
  );
}
