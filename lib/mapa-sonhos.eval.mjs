// eval do mosaico do Mapa dos sonhos: npx tsx lib/mapa-sonhos.eval.mjs
import { montarLinhas, linhasDoPapel, proporcao, alvoPara, raioPara } from './mapa-sonhos.ts';

let n = 0, f = 0;
const ok = (t, c, x) => { n++; if (!c) { f++; console.log('✗', t, JSON.stringify(x)); } };
const largDa = (l, gap) => l.larguras.reduce((a, b) => a + b, 0) + gap * (l.larguras.length - 1);

ok('proporção limitada', proporcao(4000, 1000) === 2.2 && proporcao(500, 2000) === 0.6 && proporcao(1600, 1200) === 4 / 3 && proporcao(0, 0) === 1);
ok('alvo pela tela', alvoPara(350) === 125 && alvoPara(1200) === 220 && alvoPara(100) === 120);
ok('raio', raioPara(100, 300) === 12 && raioPara(400, 400) === 22);
ok('sem largura, sem linhas', montarLinhas([1, 1], 0, 100, 8).length === 0);
ok('nenhuma foto', montarLinhas([], 500, 100, 8).length === 0);

// Aleatório com semente: muitas combinações de formatos e larguras.
let s = 7; const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
let falhas = 0;
for (let caso = 0; caso < 4000; caso++) {
  const qtd = 1 + Math.floor(r() * 40);
  const props = Array.from({ length: qtd }, () => proporcao(400 + r() * 3600, 400 + r() * 3600));
  const largura = 280 + Math.floor(r() * 1400);
  const gap = [6, 8, 10][caso % 3];
  const alvo = alvoPara(largura);
  const linhas = montarLinhas(props, largura, alvo, gap);
  const total = linhas.reduce((a, l) => a + l.larguras.length, 0);
  let erro = null;
  if (total !== qtd) erro = 'perdeu foto';
  linhas.forEach((l, i) => {
    const ultima = i === linhas.length - 1;
    if (l.inicio !== linhas.slice(0, i).reduce((a, x) => a + x.larguras.length, 0)) erro = 'ordem';
    if (l.larguras.some((w) => w < 1)) erro = 'largura zero';
    if (!ultima && largDa(l, gap) !== largura) erro = `linha ${i} não fecha: ${largDa(l, gap)} de ${largura}`;
    if (ultima && (linhas.length > 1 || largDa(l, gap) >= largura * 0.75) && largDa(l, gap) !== largura) erro = 'última não fecha';
    if (ultima && largDa(l, gap) > largura) erro = 'última passou da largura';
    // Altura razoável: nunca menos da metade nem mais que o dobro do alvo (salvo 1 foto sozinha numa tela estreita).
    if (l.larguras.length > 1 && (l.altura < alvo * 0.5 || l.altura > alvo * 2)) erro = `altura fora: ${l.altura} (alvo ${alvo})`;
  });
  if (erro) { falhas++; if (falhas <= 3) ok(`caso ${caso}`, false, { erro, qtd, largura }); }
}
ok('4000 mosaicos aleatórios', falhas === 0, { falhas });

// Fotos iguais formam linhas iguais.
const iguais = montarLinhas(Array(9).fill(1), 600, 190, 8);
ok('quadradas: 3 por linha', iguais.length === 3 && iguais.every((l) => l.larguras.length === 3), iguais);
// Foto sozinha no fim entra na linha de cima.
const sozinha = montarLinhas([1.5, 1.5, 1.5, 1.5, 1.5], 900, 190, 8);
ok('foto sozinha sobe', sozinha.every((l) => l.larguras.length > 1) && sozinha.reduce((a, l) => a + l.larguras.length, 0) === 5, sozinha);
// Poucas fotos não esticam.
const curta = montarLinhas([1, 1], 600, 190, 8);
ok('poucas fotos ficam no alvo', curta.length === 1 && curta[0].altura === 190 && largDa(curta[0], 8) < 600, curta);

// Papel de parede: cobre a área exata, toda linha fecha, nenhuma foto esticada sozinha.
let fp = 0;
for (let caso = 0; caso < 2000; caso++) {
  const qtd = 1 + Math.floor(r() * 24);
  const props = Array.from({ length: qtd }, () => proporcao(400 + r() * 3600, 400 + r() * 3600));
  const { linhas, indices } = linhasDoPapel(props, 1008, 2268, 14, 420);
  const alt = linhas.reduce((a, l) => a + l.altura, 0) + 14 * (linhas.length - 1);
  const ruim = alt !== 2268 || linhas.some((l) => largDa(l, 14) !== 1008 || l.altura > 420 * 1.6 || l.altura < 420 * 0.38)
    || linhas.some((l) => l.larguras.some((_, i) => indices[l.inicio + i] == null));
  if (ruim) { fp++; if (fp <= 3) ok('papel caso ' + caso, false, { qtd, alt, alturas: linhas.map((l) => l.altura) }); }
}
ok('2000 papéis de parede', fp === 0, { fp });
ok('papel sem foto', linhasDoPapel([], 1008, 2268, 14, 420).linhas.length === 0);

console.log(`${n} verificações · ${f ? `${f} FALHAS` : 'todas ok'}`);
if (f) process.exit(1);
