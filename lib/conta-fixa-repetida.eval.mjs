// EVAL: aviso de conta fixa repetida. Rodar: npm run eval:conta-fixa-repetida
import { contaFixaRepetida, nomeComparavel } from './conta-fixa-repetida.ts';

const falhas = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`); };

const boxe = { id: 'a', tipo: 'Gasto', valor: 104, descricao: 'Boxe', categoria: 'Academia', dia_vencimento: 3, ativa: true };
const semNome = { id: 'b', tipo: 'Gasto', valor: 950, descricao: '', categoria: 'Moradia', ativa: true };
const lista = [boxe, semNome, { id: 'c', tipo: 'Gasto', valor: 50, descricao: 'Velha', ativa: false }];
const id = (r) => r?.id ?? null;

console.log('-- 1. o caso do chamado --');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 104, descricao: 'Boxe', categoria: '🏃 Academia/Esportes' })), 'a', 'mesmo nome e valor, categoria diferente');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: '104.00', descricao: '  BOXE ' })), 'a', 'caixa, espaço e valor em texto');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 104.004, descricao: 'Boxe' })), 'a', 'diferença de arredondamento');

console.log('-- 2. o que NÃO é repetida --');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 105, descricao: 'Boxe' })), null, 'valor diferente');
eq(id(contaFixaRepetida(lista, { tipo: 'Recebimento', valor: 104, descricao: 'Boxe' })), null, 'tipo diferente');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 104, descricao: 'Natação' })), null, 'nome diferente');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 50, descricao: 'Velha' })), null, 'a desativada não conta');
eq(id(contaFixaRepetida(lista, { id: 'a', tipo: 'Gasto', valor: 104, descricao: 'Boxe' })), null, 'editar a própria não avisa');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 0, descricao: 'Boxe' })), null, 'sem valor não compara');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 104, descricao: '', categoria: '' })), null, 'sem nome nem categoria');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 950, descricao: 'Aluguel', categoria: 'Moradia' })), null, 'nome de um lado só não casa');
eq(id(contaFixaRepetida(null, { tipo: 'Gasto', valor: 104, descricao: 'Boxe' })), null, 'lista vazia');

console.log('-- 3. sem nome dos dois lados: a categoria decide --');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 950, descricao: ' ', categoria: '🏠 Moradia' })), 'b', 'sem nome, mesma categoria');
eq(id(contaFixaRepetida(lista, { tipo: 'Gasto', valor: 950, descricao: '', categoria: 'Lazer' })), null, 'sem nome, outra categoria');

console.log('-- 4. nome comparável --');
eq(nomeComparavel('[Recorrente] Água e Luz 💡'), 'agua e luz', 'prefixo do cron, acento e emoji');
eq(nomeComparavel(null), '', 'nulo');

console.log(`\n${falhas.length ? `${falhas.length} FALHA(S) ❌` : 'tudo passou ✅'}`);
if (falhas.length) { falhas.forEach((f) => console.log('  · ' + f)); process.exit(1); }
