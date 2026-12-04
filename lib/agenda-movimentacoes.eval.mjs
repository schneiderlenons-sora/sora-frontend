// EVAL: movimentações do dia na Agenda. Rodar: npm run eval:agenda-movimentacoes
import { movimentacoesPorDia } from './agenda-movimentacoes.ts';

const falhas = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`); else console.log('  ok', m); };

const D = '2026-12-01';
const ev = (id, tipo, valor, neutra = false, data = D) => ({ id, data, tipo, valor, neutra });

console.log('-- 1. o caso do chamado (01/12 do Renato) --');
{
  const r = movimentacoesPorDia([
    ev('f1', 'gasto', 1605.26, true),   // Fatura NUBANK Crédito (pagamento)
    ev('c1', 'gasto', 1605.26),         // compra no NUBANK Crédito
    ev('l1', 'gasto', 750),
    ev('f2', 'gasto', 119.26, true),    // Fatura MP Crédito (pagamento)
    ev('c2', 'gasto', 119.26),          // compra no MP Crédito
  ])[D];
  eq(r.gasto, 2474.52, 'gastos = só as compras (igual à aba Transações)');
  eq(r.receita, 0, 'receitas = 0');
  eq(r.net, -2474.52, 'total do dia = −2.474,52, não −4.199,04');
  eq(r.itens.length, 5, 'os pagamentos de fatura CONTINUAM na lista');
  eq(r.itens.slice(-2).map((i) => i.id).sort(), ['f1', 'f2'], 'neutras vão pro fim da lista');
}

console.log('-- 2. "comprei 100 e paguei a fatura" --');
{
  const r = movimentacoesPorDia([ev('c', 'gasto', 100), ev('p', 'gasto', 100, true)])[D];
  eq(r.net, -100, 'débito de 100, não de 200');
}

console.log('-- 3. dia só com transferência --');
{
  const r = movimentacoesPorDia([ev('t', 'gasto', 50, true)])[D];
  eq([r.gasto, r.receita, r.net], [0, 0, 0], 'nada somado');
  eq(r.itens.length, 1, 'mas a linha aparece');
}

console.log('-- 4. receita neutra (transferência recebida) e sem a marca --');
{
  const r = movimentacoesPorDia([
    ev('r1', 'receita', 300, true),
    ev('r2', 'receita', 200),
    { id: 'g', data: D, tipo: 'gasto', valor: 80 },   // feed antigo, sem `neutra`
  ])[D];
  eq(r.receita, 200, 'receita neutra fica de fora');
  eq(r.gasto, 80, 'evento sem a marca conta como antes (feed antigo não quebra)');
  eq(r.net, 120, 'total = 200 − 80');
}

console.log('-- 5. centavos e dias separados --');
{
  const r = movimentacoesPorDia([
    ev('a', 'gasto', 0.1), ev('b', 'gasto', 0.2),
    ev('c', 'receita', 10, false, '2026-12-02'),
  ]);
  eq(r[D].gasto, 0.3, '0,1 + 0,2 = 0,30 (sem resto de float)');
  eq(r['2026-12-02'].receita, 10, 'cada dia no seu lugar');
  eq(Object.keys(movimentacoesPorDia([])), [], 'lista vazia → nada');
}

if (falhas.length) { console.error(`\n✗ ${falhas.length} falha(s):\n - ` + falhas.join('\n - ')); process.exit(1); }
console.log('\n✓ agenda-movimentacoes: todos os casos passaram');
