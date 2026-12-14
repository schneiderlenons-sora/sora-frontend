// npm run eval:ordem-contas
import { ordenarContas, ehOrdemContas } from './ordem-contas.ts';
let n = 0, f = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { f++; console.log(`✗ ${m}\n   esperado ${JSON.stringify(b)}\n   veio     ${JSON.stringify(a)}`); } };
const nomes = (l) => l.map((c) => c.nome);
const L = [{ nome: 'Banco 10', saldo: 50 }, { nome: 'Inter', saldo: -20 }, { nome: 'ágora', saldo: 900 }, { nome: 'Banco 2', saldo: 50 }, { nome: 'Caixa', saldo: 0 }];
eq(nomes(ordenarContas(L, 'maior', 'BRL')), ['ágora', 'Banco 2', 'Banco 10', 'Caixa', 'Inter'], 'maior: negativa por último, empate por nome');
eq(nomes(ordenarContas(L, 'menor', 'BRL')), ['Inter', 'Caixa', 'Banco 2', 'Banco 10', 'ágora'], 'menor: negativa primeiro, empate por nome');
eq(nomes(ordenarContas(L, 'nome', 'BRL')), ['ágora', 'Banco 2', 'Banco 10', 'Caixa', 'Inter'], 'nome: ignora acento e maiúscula, 2 antes de 10');
eq(nomes(L), ['Banco 10', 'Inter', 'ágora', 'Banco 2', 'Caixa'], 'não mexe na lista original');
const M = [{ nome: 'Real', saldo: 2000, saldo_base: 2000, moeda: 'BRL' }, { nome: 'Sem câmbio', saldo: 9e6, saldo_base: null, moeda: 'NOK' }, { nome: 'Dólar', saldo: 1000, saldo_base: 5400, moeda: 'USD' }];
eq(nomes(ordenarContas(M, 'maior', 'BRL')), ['Dólar', 'Real', 'Sem câmbio'], 'compara na moeda base');
eq(nomes(ordenarContas(M, 'menor', 'BRL')), ['Real', 'Dólar', 'Sem câmbio'], 'sem câmbio no fim nas duas direções');
eq(nomes(ordenarContas([{ nome: 'B', saldo: 0 }, { nome: 'A', saldo: -0 }, { nome: 'C', saldo: '10' }], 'maior', 'BRL')), ['C', 'A', 'B'], 'saldo em texto e zero negativo');
eq([ordenarContas([], 'maior'), ehOrdemContas('menor'), ehOrdemContas('x'), ehOrdemContas(null)], [[], true, false, false], 'vazio e escolha salva inválida');
console.log(`${n} verificações · ${f ? f + ' FALHAS' : 'todas ok'}`); process.exit(f ? 1 : 0);
