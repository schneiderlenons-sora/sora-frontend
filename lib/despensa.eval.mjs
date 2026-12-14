// A tela tem de prever o MESMO que o servidor grava. Rodar: npm run eval:despensa
import { createRequire } from 'module';
import { existsSync } from 'fs';
import * as T from './despensa.ts';

let n = 0;
const falhas = [];
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };

const caminho = new URL('../../sora-backend/src/services/despensa.js', import.meta.url);
if (existsSync(caminho)) {
  const B = createRequire(import.meta.url)('../../sora-backend/src/services/despensa.js');
  const resumo = (u) => Object.fromEntries(Object.entries(u).map(([k, v]) => [k, [v.passo, v.rotulo]]));
  eq(resumo(T.UNIDADES), resumo(B.UNIDADES), 'unidades');
  for (const unidade of [...Object.keys(T.UNIDADES), null, 'zz']) {
    for (const quantidade of [0, 0.3, 1, 2, 5, 250]) {
      eq(T.minimoPadrao(quantidade, unidade), B.minimoPadrao(quantidade, unidade), `aviso padrão ${quantidade} ${unidade}`);
      eq(T.fmtQtd(quantidade, unidade), B.fmtQtd(quantidade, unidade), `texto ${quantidade} ${unidade}`);
      for (const minimo of [null, 0, 0.5, 2, 200]) {
        eq(T.statusDe(quantidade, minimo), B.statusDe(quantidade, minimo), `status ${quantidade}/${minimo}`);
        for (const ideal of [null, 1, 5, 500]) {
          const i = { quantidade, minimo, ideal, unidade };
          eq(T.quantoComprar(i), B.quantoComprar(i), `comprar ${JSON.stringify(i)}`);
        }
      }
    }
  }
  for (const v of ['1,5', '', null, undefined, '-1', 'x', '0', 7, '100000', '2.', ' 3 ']) eq(String(T.lerNumero(v)), String(B.lerNumero(v)), `número ${v}`);
  for (const i of [{ quantidade: '3', unidade: 'un' }, { quantidade: '500g' }, { quantidade: '1' }, { quantidade: '2', unidade: 'cx' }, {}, { quantidade: '1', unidade: 'kg' }]) {
    const t = T.qtdDaLista(i);
    eq(t ? ` (${t})` : '', B.qtdDaLista(i), `lista ${JSON.stringify(i)}`);
  }
} else {
  console.log('(sem o repositório do backend ao lado: só os casos da tela)');
}

const item = { id: '1', nome: 'Pasta', status: 'tem', quantidade: 5, minimo: 2, unidade: 'un' };
eq([T.comAjuste(item, -3).quantidade, T.comAjuste(item, -3).status, T.comAjuste(item, -9).quantidade], [2, 'acabando', 0], 'toques antes da resposta');
eq(T.comAjuste(item, undefined) === item, true, 'sem toque pendente é o mesmo objeto');
eq(T.comAjuste({ ...item, quantidade: null }, -1).quantidade, null, 'item sem contagem não muda');
eq(T.comAjuste({ ...item, quantidade: 0.3 }, -0.1).quantidade, 0.2, 'sem 0,19999');
eq([T.chave(' Café  Preto '), T.chave('CAFE PRETO')], ['cafe preto', 'cafe preto'], 'mesmo nome');

if (falhas.length) { console.error(`✗ ${falhas.length} falha(s)\n` + falhas.slice(0, 20).join('\n')); process.exit(1); }
console.log(`✓ despensa: ${n} verificações`);
