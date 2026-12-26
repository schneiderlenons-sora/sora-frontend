// npm run eval:renda-fixa — o que o cadastro/edição de renda fixa manda pro servidor
// (Cesar, dez/2026: CDI/Selic pediam taxa e ele digitava 0%).
import { camposDeRendimento, indexadorDe, rotuloDaTaxa, percentualValido, INDEXADOR_DO_TESOURO, TIPOS_COM_INDEXADOR } from './renda-fixa.ts';
import { serie } from './patrimonio.ts';
let n = 0, f = 0;
const eq = (a, b, m) => { n++; const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { f++; console.log(`✗ ${m}\n   esperado ${y}\n   veio     ${x}`); } };

eq(camposDeRendimento('CDI', NaN, 0), { indexador: 'CDI', percentual_indexador: 100, taxa_anual: null }, 'CDI sem % = 100% e NUNCA taxa (o 0% do Cesar some)');
eq(camposDeRendimento('Selic', 100, 0), { indexador: 'Selic', percentual_indexador: 100, taxa_anual: null }, 'Selic: só o percentual');
eq(camposDeRendimento('CDI', 110, NaN), { indexador: 'CDI', percentual_indexador: 110, taxa_anual: null }, 'CDI 110%');
eq(camposDeRendimento('IPCA', 100, 6.2), { indexador: 'IPCA', percentual_indexador: null, taxa_anual: 6.2 }, 'IPCA + taxa, sem percentual');
eq(camposDeRendimento('Pré-fixado', NaN, 12.5), { indexador: 'Pré-fixado', percentual_indexador: null, taxa_anual: 12.5 }, 'pré: taxa');
eq(camposDeRendimento('', 100, 10), { indexador: null, percentual_indexador: null, taxa_anual: null }, 'sem indexador: nada');
eq(['CDI', 'di', 'SELIC', 'ipca', 'Pré-fixado', 'Prefixado', 'xyz', null].map(indexadorDe), ['CDI', 'CDI', 'Selic', 'IPCA', 'Pré-fixado', 'Pré-fixado', '', ''], 'normaliza o gravado');
eq([rotuloDaTaxa('CDI'), rotuloDaTaxa('Selic'), rotuloDaTaxa('')], [null, null, null], 'CDI/Selic não têm campo de taxa');
eq([1.1, 9.9, 10, 100, 300, 301, NaN].map(percentualValido), [false, false, true, true, true, false, false], 'faixa igual à do backend (10–300)');
eq(INDEXADOR_DO_TESOURO.Selic, 'Selic', 'Tesouro Selic rende pela Selic');
eq(['CDB', 'RDB', 'LCI', 'LCA', 'Reserva'].every((t) => TIPOS_COM_INDEXADOR.includes(t)), true, 'todo papel pergunta como rende');

// O ponto estimado chega ao gráfico com a marca.
const P = { dia: '2026-12-26', hoje: { em_conta: 0, caixinhas: 0, reserva: 0, investido: 1210, total: 1210 },
  historico: [{ data: '2026-12-24', em_conta: null, caixinhas: null, reserva: 0, investido: 1200, total: null, estimado: true }] };
eq(serie(P, 'investido', 'all').map((p) => [p.data, !!p.estimado]), [['2026-12-24', true], ['2026-12-26', false]], 'estimado passa pela série; hoje é real');
eq(serie(P, 'total', 'all').length, 1, 'estimativa não entra no Total (não sabemos o saldo daquele dia)');

console.log(`${n - f}/${n} verificações${f ? ' — HÁ FALHAS' : ' · todas ok'}`);
if (f) process.exit(1);
