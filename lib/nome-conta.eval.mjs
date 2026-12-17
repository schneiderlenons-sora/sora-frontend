import { createRequire } from 'node:module';
import * as p from './nome-conta.ts';
const b = createRequire(import.meta.url)('../../sora-backend/src/services/nomeConta.js');
let ok = 0, falhas = 0;
const t = (c, m) => { if (c) ok++; else { falhas++; console.log('✗', m); } };
const nomes = ['Nubank', 'nubank ', 'Itaú', 'itau', 'Nubank+', 'Nubank  Crédito', '', null, 'Renner', '💳 Havan', 'Havan'];
for (const n of nomes) {
  t(p.chaveDoNome(n) === b.chaveDoNome(n), `chave igual à do servidor: ${n}`);
  for (const tipo of ['Crédito', 'Corrente']) for (const m of nomes) {
    const ws = [{ nome: m, tipo }];
    t(JSON.stringify(p.contaComEsseNome(n, ws)) === JSON.stringify(b.contaComEsseNome(n, ws)), `casa igual: ${n} × ${m}`);
    t(p.avisoNomeEmUso(ws[0]) === b.avisoNomeEmUso(ws[0]), `aviso igual: ${m} ${tipo}`);
  }
}
t(p.nomeSugerido('', null, 'Nubank') === 'Nubank Crédito', 'vazio recebe a sugestão');
t(p.nomeSugerido('Nubank Crédito', 'Nubank', 'Inter') === 'Inter Crédito', 'sugestão antiga é trocada');
t(p.nomeSugerido('Nubank Crédito', 'Nubank', null) === '', 'sem conta limpa só a sugestão');
t(p.nomeSugerido('Renner', null, 'Inter') === 'Renner', 'nome digitado fica');
t(p.nomeSugerido('Renner', 'Inter', null) === 'Renner', 'nome digitado fica ao tirar a conta');
console.log(`nome-conta: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
