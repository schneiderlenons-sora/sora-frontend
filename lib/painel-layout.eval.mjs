import * as L from './painel-layout.ts';
import { repartirPorCarteira, reparticaoDoResumo } from './gasto-por-carteira.ts';
let ok = 0, f = 0;
const t = (n, c, x) => { if (c) ok++; else { f++; console.log('FALHOU', n, x === undefined ? '' : JSON.stringify(x)); } };
const tudo = { grow: true, investimentos: true };
const sem = { grow: false, investimentos: false };
const linhasDe = (itens, tela) => {
  const e = L.empacotar(itens, tela); const s = {};
  s[0] = e.hero; e.itens.forEach((x) => { s[x.linha] = (s[x.linha] || 0) + x.vao; });
  return Object.values(s);
};
// Padrão reproduz o painel de antes.
const pc = L.empacotar(L.padraoDe('pc', tudo), 'pc');
t('boas-vindas 7 + hábitos 5', pc.hero === 7 && pc.itens[0].vao === 5, pc);
t('quatro números iguais', pc.itens.slice(1, 5).every((x) => x.vao === 3));
t('gráfico 8 + eventos 4', pc.itens[5].vao === 8 && pc.itens[6].vao === 4, pc.itens);
t('sem grow: nada de rotina', L.padraoDe('pc', sem).every((x) => L.info(x.id).grupo !== 'rotina'));
t('sem grow no celular idem', L.padraoDe('cel', sem).every((x) => L.info(x.id).grupo !== 'rotina'));
// Nenhuma arrumação deixa buraco: aleatórias, nas duas telas.
let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
let ruins = 0;
for (let k = 0; k < 4000; k++) {
  const tela = k % 2 ? 'pc' : 'cel';
  const ids = [...L.IDS].sort(() => rnd(3) - 1).slice(0, rnd(L.IDS.length + 1));
  const itens = ids.map((id) => { const ts = L.tamanhosDe(id, tela); return { id, t: ts[rnd(ts.length)] }; });
  if (linhasDe(itens, tela).some((s) => s !== L.COLUNAS[tela])) ruins++;
}
t('toda linha fecha (4000 arrumações)', ruins === 0, ruins);
t('vazio: só as boas-vindas, inteiras', L.empacotar([], 'pc').hero === 12 && L.empacotar([], 'cel').hero === 2);
t('3+3+3 vira 4+4+4', JSON.stringify(L.empacotar([{ id: 'fluxo', t: 'p' }, { id: 'saldo', t: 'p' }, { id: 'receitas', t: 'p' }, { id: 'sobra', t: 'p' }], 'pc').itens.map((x) => x.vao)) === '[6,4,4,4]');
// Leitura do que está gravado.
const g = { v: 1, pc: [{ id: 'saldo', t: 'g' }, { id: 'nao_existe', t: 'p' }, { id: 'saldo', t: 'p' }, { id: 'habitos', t: 'p' }, { id: 'recentes', t: 'p' }, null] };
t('tira desconhecido, repetido e vazio', L.itensDe(g, 'pc', tudo).map((x) => x.id).join() === 'saldo,habitos,recentes', L.itensDe(g, 'pc', tudo));
t('tira o que o plano não tem', L.itensDe(g, 'pc', sem).map((x) => x.id).join() === 'saldo,recentes');
t('tamanho que o card não tem vira o mais próximo', L.itensDe(g, 'pc', tudo)[2].t === 'm');
t('personalizou só o computador: celular no padrão', L.itensDe(g, 'cel', tudo).length === L.padraoDe('cel', tudo).length);
t('lista vazia é escolha, não é padrão', L.itensDe({ v: 1, pc: [] }, 'pc', tudo).length === 0);
t('sem nada gravado: padrão', L.iguais(L.itensDe(null, 'pc', tudo), L.padraoDe('pc', tudo)));
t('tamanho dá a volta', L.proximoTamanho({ id: 'saldo', t: 'g' }, 'pc') === 'p' && L.proximoTamanho({ id: 'saldo', t: 'p' }, 'cel') === 'g');
t('mover', L.mover([1, 2, 3, 4], 0, 2).join() === '2,3,1,4' && L.mover([1, 2, 3], 2, 0).join() === '3,1,2' && L.mover([1, 2], 0, 9).join() === '2,1');
t('todo card cabe nas duas telas', L.IDS.every((id) => ['pc', 'cel'].every((x) => L.tamanhosDe(id, x).length > 0)));
t('ids aceitos pelo backend', L.IDS.every((id) => /^[a-z0-9_]{2,30}$/.test(id)));
// Conta × cartão.
const r = repartirPorCarteira([{ valor: 100, carteira_nome: 'Nubank' }, { valor: 50, carteira_nome: ' NUBANK ULTRA' }, { valor: 5 }], ['Nubank Ultra']);
t('conta + cartão = total', r.gastos_conta === 105 && r.gastos_cartao === 50, r);
t('payload antigo não vira "tudo é conta"', reparticaoDoResumo({ gastos: 10 }) === null);
console.log(`painel-layout: ${ok} ok, ${f} falha(s)`); process.exit(f ? 1 : 0);
