// EVAL: a transferência aparece nas duas contas. Rodar: npm run eval:transferencia-conta
import { chegouNaConta, extratoDaConta } from './transferencia-conta.ts';
const falhas = [];
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}: ${JSON.stringify(a)}`); };
const t = { tipo: 'Transferência', valor: 50, carteira_nome: 'Nubank Empresa', observacao: 'Nubank Empresa → C6' };
const txs = [t, { tipo: 'Gasto', valor: 9, carteira_nome: 'C6' }, { tipo: 'Gasto', valor: 3, carteira_nome: 'C6 Crédito' }];
const ver = (conta) => extratoDaConta(txs, conta).map((x) => `${x.tipo} ${x.valor}`);
eq(ver({ nome: 'C6' }), ['Recebimento 50', 'Gasto 9'], 'destino');
eq(ver({ nome: 'Nubank Empresa' }), ['Gasto 50'], 'origem');
eq(ver({ nome: 'C6 Crédito' }), ['Gasto 3'], 'nome parecido não recebe');
eq(ver({ nome: 'C6', of_conta_id: 'x' }), ['Gasto 9'], 'destino do banco não repete');
eq(ver({ nome: 'Nubank Empresa', of_conta_id: 'x' }), ['Transferência 50'], 'origem do banco como antes');
eq(t.tipo, 'Transferência', 'não altera a linha original');
eq(chegouNaConta({ ...t, observacao: 'Nubank Empresa → C6 · reserva' }, { nome: 'C6' }), true, 'com nota');
eq(chegouNaConta({ ...t, tipo: 'Gasto' }, { nome: 'C6' }), false, 'gasto com seta no texto');
if (falhas.length) { console.error(falhas.join('\n')); process.exit(1); }
console.log('OK transferencia-conta');
