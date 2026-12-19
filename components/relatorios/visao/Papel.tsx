'use client';

import { createPortal } from 'react-dom';
import { nomeCategoria } from '@/lib/categorias';
import { fmtDataBR } from '@/lib/data-br';
import { reparticaoDoResumo } from '@/lib/gasto-por-carteira';
import { maioresGastos, nomeDaLoja, porLoja, porque } from '@/lib/relatorio-mes';
import type { VisaoProps } from './VisaoDoMes';

// =============================================================================
// O RELATÓRIO NO PAPEL. Só aparece na hora de imprimir / salvar em PDF.
// ⚠️ Portal no <body>: o painel rola por dentro (altura da tela) e o PDF sairia
//    cortado na primeira página se a folha morasse lá.
// ⚠️ Sempre claro, sem gráfico: quem recebe quer ler os números.
// =============================================================================

type Linha = [string, string, string?];

function Tabela({ titulo, linhas }: { titulo: string; linhas: Linha[] }) {
  if (!linhas.length) return null;
  return (
    <section style={{ marginTop: 22 }}>
      <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, breakAfter: 'avoid' }}>{titulo}</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
        <tbody>
          {linhas.map(([a, b, c], i) => (
            <tr key={i} style={{ borderTop: '1px solid #e4e4e7', breakInside: 'avoid' }}>
              <td style={{ padding: '5px 0' }}>{a}</td>
              <td style={{ padding: '5px 12px', color: '#71717a' }}>{c || ''}</td>
              <td style={{ padding: '5px 0', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function Papel({ p, titulo, pessoa }: { p: VisaoProps; titulo: string; pessoa: string }) {
  const { resumo, txs, analise, fmt } = p;
  const rec = resumo?.receitas || 0;
  const gas = resumo?.gastos || 0;
  const rep = reparticaoDoResumo(resumo);
  const parte = (v: number) => (gas <= 0 ? '' : v / gas < 0.005 ? 'menos de 1%' : `${Math.round((v / gas) * 100)}%`);
  const resumoLinhas: Linha[] = [['Receitas', fmt(rec)]];
  if (rep) resumoLinhas.push(['Despesas sem cartão', fmt(rep.gastos_conta)], ['Gasto no cartão', fmt(rep.gastos_cartao)]);
  resumoLinhas.push(['Total de gastos', fmt(gas)], [rec - gas < 0 ? 'Faltou' : 'Sobrou', fmt(Math.abs(rec - gas))]);
  if (analise?.projecao) resumoLinhas.push(['Previsão de gastos até o fim do mês', fmt(analise.projecao.total), 'estimativa']);
  const mesPorExtenso = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  return createPortal(
    <div id="papel-relatorio" aria-hidden>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: '2px solid #16a34a', paddingBottom: 10 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>Relatório de {titulo}</h1>
        <span style={{ fontSize: 11, color: '#71717a' }}>{pessoa}</span>
      </div>
      {analise && <p style={{ fontSize: 12, marginTop: 12, lineHeight: 1.55 }}>{porque(analise, p.mesAntNome, fmt, nomeCategoria).map((x) => x.t).join('')}</p>}
      <Tabela titulo="Resumo" linhas={resumoLinhas} />
      <Tabela titulo="Gastos por categoria" linhas={(resumo?.por_categoria || []).map((c: any): Linha => [nomeCategoria(c.categoria || ''), fmt(c.total), parte(c.total)])} />
      <Tabela titulo="Receitas por categoria" linhas={(resumo?.por_categoria_receitas || []).map((c: any): Linha => [nomeCategoria(c.categoria || ''), fmt(c.total)])} />
      <Tabela titulo="Por conta e cartão" linhas={(rep?.por_carteira || []).map((w): Linha => [w.nome, fmt(w.total), w.cartao ? 'cartão' : 'conta'])} />
      <Tabela titulo="Maiores gastos" linhas={maioresGastos(txs, 10).map((t): Linha => [
        nomeDaLoja(t.observacao) || nomeCategoria(t.categoria || ''), fmt(t.valor), [fmtDataBR(t.data), t.carteira_nome].filter(Boolean).join(', ')])} />
      <Tabela titulo="Lojas em que mais gastou" linhas={porLoja(txs).slice(0, 10).map((l): Linha => [l.nome, fmt(l.total), l.vezes === 1 ? '1 compra' : `${l.vezes} compras`])} />
      <Tabela titulo="Últimos meses" linhas={(analise?.meses || []).map((m): Linha => [mesPorExtenso(m.mes), `saiu ${fmt(m.gastos)}`, `entrou ${fmt(m.receitas)}`])} />
      <p style={{ fontSize: 10, color: '#71717a', marginTop: 26 }}>Gerado pela Sora em {new Date().toLocaleDateString('pt-BR')}. forsora.com</p>
    </div>,
    document.body,
  );
}
