// EVAL: saldo da dívida contando o valor pago — o porte (lib/saldo-divida.ts)
// tem de dar o MESMO número que o backend (services/saldoDivida.js).
// Rodar: npm run eval:saldo-divida
import { createRequire } from 'node:module';
import { usaValorPago, saldoDaDivida, proximaParcela, saldoInformado, saldoDepoisDoPagamento } from './saldo-divida.ts';

const require = createRequire(import.meta.url);
let back = null;
try { back = require('../../sora-backend/src/services/saldoDivida.js'); } catch { /* repositório irmão ausente */ }

const falhas = [];
let n = 0;
const eq = (a, b, m) => { n++; if (a !== b) falhas.push(`${m} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`); };

const oculos = { tipo: 'parcelamento', of_id: null, saldo_devedor: null, valor_total: 387, valor_parcela: 193.5, parcelas_total: 2, parcelas_pagas: 1 };
eq(saldoDaDivida({ ...oculos, ajuste_pagamentos: 6.5 }), 187, 'Tatiane: saldo 187');
eq(proximaParcela({ ...oculos, ajuste_pagamentos: 6.5 }), 187, 'Tatiane: próxima 187');
eq(saldoDaDivida({ ...oculos, ajuste_pagamentos: 0 }), 193.5, 'sem ajuste: conta antiga');
const of = { tipo: 'emprestimo', of_id: 'c1', saldo_devedor: 9069.95, valor_total: 30000, valor_parcela: 586.79, parcelas_total: 48, parcelas_pagas: 11, ajuste_pagamentos: 999 };
eq(usaValorPago(of), false, 'Open Finance fica fora');
eq(saldoDaDivida(of), 9069.95, 'Open Finance: saldo do banco');
eq(proximaParcela(of), 586.79, 'Open Finance: parcela do banco');

// Mesma resposta que o backend numa grade de casos.
if (back) {
  const tipos = ['parcelamento', 'emprestimo', 'financiamento', 'outro', 'consorcio'];
  for (const tipo of tipos) for (const of_id of [null, 'x']) for (const saldo_devedor of [null, 150])
    for (const [pt, pp] of [[2, 1], [6, 6], [10, 3], [0, 0]]) for (const aj of [0, 6.5, -43.5, 400]) {
      const d = { tipo, of_id, saldo_devedor, valor_total: 387, valor_parcela: 193.5, parcelas_total: pt, parcelas_pagas: pp, ajuste_pagamentos: aj };
      const k = JSON.stringify(d);
      eq(usaValorPago(d), back.usaValorPago(d), `usa ${k}`);
      eq(saldoDaDivida(d), back.saldoDaDivida(d), `saldo ${k}`);
      eq(proximaParcela(d), back.proximaParcela(d), `próxima ${k}`);
    }
  // Saldo informado (Breno): mesma resposta que o backend.
  for (const of_id of [null, 'x']) for (const saldo_devedor of [null, '', 250000, 1234.56])
    for (const [pt, pp] of [[360, 60], [120, 0], [10, 10], [0, 0], [null, 3]]) for (const novas of [pp ?? 0, (pp ?? 0) + 1, (pp ?? 0) + 2, 999]) {
      const d = { tipo: 'financiamento', of_id, saldo_devedor, valor_total: 300000, valor_parcela: 3300, parcelas_total: pt, parcelas_pagas: pp };
      const k = JSON.stringify(d) + ' → ' + novas;
      eq(saldoInformado(d), back.saldoInformado(d), `informado ${k}`);
      eq(saldoDepoisDoPagamento(d, novas), back.saldoDepoisDoPagamento(d, novas), `depois ${k}`);
    }
} else console.log('  (backend não encontrado: comparação pulada)');
eq(saldoDepoisDoPagamento({ tipo: 'financiamento', of_id: null, saldo_devedor: 250000, parcelas_total: 360, parcelas_pagas: 60 }, 61), 249166.67, 'Breno: paga 1, cai 1/300');

if (falhas.length) { console.log(`✗ ${falhas.length} de ${n}`); falhas.forEach((f) => console.log('  ✗', f)); process.exit(1); }
console.log(`✓ saldo-divida: ${n} casos ok${back ? ' (igual ao backend)' : ''}`);
