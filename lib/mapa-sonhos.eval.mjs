// eval do mosaico do Mapa dos sonhos: npx tsx lib/mapa-sonhos.eval.mjs
import { montarLinhas, linhasDoPapel, proporcao, alvoPara, raioPara, espalhar, lugarLivre, posicoesDoQuadro, limitarPosicao, limitarRecorte, razaoDaPeca, ASPECTO, POLAROID, corteCentral, corteDaFoto, proporcaoDoCorte, puxarCanto, corteComFormato, moverCorte, limitarCorte, reescalarAltura, aspectoDoQuadro, limitarPosicaoTexto, aplicarNoQuadro, fotoNoFormato, foraDoQuadro } from './mapa-sonhos.ts';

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

// ── Quadro livre (256) ──
ok('limites da posição', JSON.stringify(limitarPosicao({ x: -2, y: 3, l: 0, r: 190, z: 2.4 })) === '{"x":0,"y":1,"l":0.05,"r":-170,"z":2}');
ok('limites do zoom', JSON.stringify(limitarRecorte({ z: 9, x: -1, y: 2 })) === '{"z":4,"x":0,"y":1}');
ok('polaroid é mais alta', Math.abs(razaoDaPeca(100, 100, 'polaroid') - (POLAROID.lado + 0.9 + POLAROID.base)) < 1e-9 && razaoDaPeca(200, 100) === 0.5);

const caixa = (p, razao, A) => ({ x: p.x, y: p.y, w: p.l, h: p.l * razao * A });
const cobertura = (lista, A) => { let c = 0; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const x = (i + 0.5) / 40, y = (j + 0.5) / 40; if (lista.some((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2)) c++; } return c / 1600; };
let fq = 0, piorCob = 1;
for (let caso = 0; caso < 1500; caso++) {
  const formato = caso % 2 ? 'deitado' : 'em_pe', A = ASPECTO[formato];
  const qtd = 1 + Math.floor(r() * 30);
  const pecas = Array.from({ length: qtd }, (_, k) => ({ id: `f${caso}-${k}`, razao: razaoDaPeca(400 + r() * 3600, 400 + r() * 3600, r() < 0.3 ? 'polaroid' : null) }));
  const m = espalhar(pecas, formato, caso % 5);
  let erro = null;
  if (m.size !== qtd) erro = 'perdeu foto';
  const cxs = [];
  for (const p of pecas) {
    const q = m.get(p.id);
    if (!q || q.x < 0 || q.x > 1 || q.y < 0 || q.y > 1 || q.l < 0.06 - 1e-9 || q.l > 0.62 + 1e-9 || Math.abs(q.r) > 9.01) erro = 'fora: ' + JSON.stringify(q);
    else { const b = caixa(q, p.razao, A); cxs.push(b); if (Math.abs(b.x - 0.5) + b.w * 0.2 > 0.5 + 1e-6 && b.w < 1) erro = 'saiu pela lateral'; }
  }
  if (new Set(pecas.map((p) => m.get(p.id).z)).size !== qtd) erro = 'camada repetida';
  if (!erro && qtd >= 4) {
    const cob = cobertura(cxs, A); piorCob = Math.min(piorCob, cob);
    // Poucas fotos deixam espaço de propósito; a partir de 6, o quadro fica cheio.
    if (cob < (qtd >= 6 ? 0.5 : 0.4)) erro = 'quadro vazio demais: ' + cob.toFixed(2);
    // Nenhuma foto inteira escondida atrás de outra (centro de uma em cima do centro de outra).
    for (let i = 0; i < cxs.length; i++) for (let j = i + 1; j < cxs.length; j++) {
      const d = Math.hypot(cxs[i].x - cxs[j].x, (cxs[i].y - cxs[j].y) / A);
      if (d < Math.min(cxs[i].w, cxs[j].w) * 0.25) erro = 'uma em cima da outra';
    }
  }
  if (erro) { fq++; if (fq <= 3) ok('quadro caso ' + caso, false, { erro, qtd, formato }); }
}
ok('1500 quadros arrumados', fq === 0, { fq, piorCob });
const pc = [{ id: 'a', razao: 1 }, { id: 'b', razao: 0.75 }];
ok('arrumação repetível', JSON.stringify([...espalhar(pc, 'deitado')]) === JSON.stringify([...espalhar(pc, 'deitado')]));
ok('rearrumar muda', JSON.stringify([...espalhar(pc, 'deitado', 1)]) !== JSON.stringify([...espalhar(pc, 'deitado', 2)]));
ok('uma foto só fica no meio e grande', (() => { const p = espalhar([{ id: 'x', razao: 1 }], 'deitado').get('x'); return Math.abs(p.x - 0.5) < 0.12 && Math.abs(p.y - 0.5) < 0.12 && p.l > 0.4; })());

// Foto nova num quadro montado: no lugar mais livre, por cima.
let melhorQueSorte = 0, fl = 0;
for (let caso = 0; caso < 300; caso++) {
  const formato = caso % 2 ? 'deitado' : 'em_pe', A = ASPECTO[formato];
  const qtd = 2 + Math.floor(r() * 10);
  const pecas = Array.from({ length: qtd }, (_, k) => ({ id: `l${caso}-${k}`, razao: 0.7 + r() * 0.8 }));
  const m = espalhar(pecas, formato, 0);
  const ocupadas = pecas.map((p) => ({ pos: m.get(p.id), razao: p.razao }));
  const nova = { id: `nova-${caso}`, razao: 1 };
  const q = lugarLivre(ocupadas, nova, formato);
  const soma = (c) => ocupadas.reduce((s, o) => { const b = caixa(o.pos, o.razao, A); const dx = Math.min(c.x + c.w / 2, b.x + b.w / 2) - Math.max(c.x - c.w / 2, b.x - b.w / 2); const dy = Math.min(c.y + c.h / 2, b.y + b.h / 2) - Math.max(c.y - c.h / 2, b.y - b.h / 2); return s + (dx > 0 && dy > 0 ? dx * dy : 0); }, 0);
  const minha = soma(caixa(q, 1, A));
  let sorte = 0; for (let k = 0; k < 20; k++) sorte += soma({ x: r(), y: r(), w: q.l, h: q.l * A });
  if (minha <= sorte / 20 + 1e-9) melhorQueSorte++;
  if (q.z <= Math.max(...ocupadas.map((o) => o.pos.z))) fl++;
}
ok('foto nova cobre menos que um lugar qualquer', melhorQueSorte >= 285, { melhorQueSorte });
ok('foto nova vai por cima', fl === 0, { fl });

const pq = posicoesDoQuadro([{ id: 'a', razao: 1 }, { id: 'b', razao: 1 }], 'deitado');
ok('nenhuma salva: todas pendentes', pq.pendentes.join() === 'a,b' && pq.pos.size === 2);
const salvo = { x: 0.2, y: 0.3, l: 0.3, r: 5, z: 7 };
const pq2 = posicoesDoQuadro([{ id: 'a', razao: 1, pos: salvo }, { id: 'c', razao: 1 }], 'deitado');
ok('salva fica, nova entra', JSON.stringify(pq2.pos.get('a')) === JSON.stringify(salvo) && pq2.pendentes.join() === 'c' && pq2.pos.get('c').z === 8);
ok('quadro sem foto', posicoesDoQuadro([], 'em_pe').pos.size === 0);

// ── 257: corte, tamanho, frases ──
const perto = (a, b) => Math.abs(a - b) < 1e-6;
ok('sem corte: foto normal inteira', JSON.stringify(corteCentral(1600, 1200)) === '{"x":0,"y":0,"w":1,"h":1}');
ok('sem corte: panorâmica aparada no meio', (() => { const c = corteCentral(4000, 1000); return perto(proporcaoDoCorte(4000, 1000, c), 2.2) && perto(c.x, (1 - c.w) / 2) && c.h === 1; })());
ok('sem corte: foto comprida aparada no meio', (() => { const c = corteCentral(500, 2000); return perto(proporcaoDoCorte(500, 2000, c), 0.6) && c.w === 1; })());
ok('zoom antigo vira corte', (() => { const c = corteDaFoto({ largura: 1000, altura: 1000, recorte: { z: 2, x: 0, y: 1 } }); return perto(c.w, 0.5) && perto(c.x, 0) && perto(c.y, 0.5); })());
ok('corte salvo vale', corteDaFoto({ largura: 10, altura: 10, recorte: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } }).w === 0.3);
ok('corte muda o formato da peça', perto(razaoDaPeca(1000, 1000, null, { x: 0, y: 0, w: 1, h: 0.5 }), 0.5));
let fc = 0;
for (let caso = 0; caso < 3000; caso++) {
  const L = 300 + r() * 4000, A = 300 + r() * 4000;
  let c = { x: r() * 0.5, y: r() * 0.5, w: 0.2 + r() * 0.5, h: 0.2 + r() * 0.5 };
  c = limitarCorte(c);
  const canto = ['nw', 'ne', 'sw', 'se'][caso % 4];
  const trava = caso % 3 ? [1, 0.8, 16 / 9, L / A][caso % 4] : null;
  const p = { x: r() * 1.4 - 0.2, y: r() * 1.4 - 0.2 };
  const n2 = puxarCanto(c, canto, p, trava, L, A);
  const fora = n2.x < -1e-9 || n2.y < -1e-9 || n2.x + n2.w > 1 + 1e-9 || n2.y + n2.h > 1 + 1e-9;
  const formato = trava && !perto(proporcaoDoCorte(L, A, n2), trava) && n2.w > 0.0601 && n2.h > 0.0601;
  // O canto oposto fica parado.
  const ox = canto[1] === 'e' ? c.x : c.x + c.w, oy = canto[0] === 's' ? c.y : c.y + c.h;
  const nx = canto[1] === 'e' ? n2.x : n2.x + n2.w, ny = canto[0] === 's' ? n2.y : n2.y + n2.h;
  const pulou = !perto(ox, nx) || !perto(oy, ny);
  const m = moverCorte(n2, r() * 2 - 1, r() * 2 - 1);
  const mfora = m.x < -1e-9 || m.y < -1e-9 || m.x + m.w > 1 + 1e-9 || m.y + m.h > 1 + 1e-9;
  const f2 = corteComFormato(n2, 0.5 + r() * 2, L, A);
  const ffora = f2.x < -1e-9 || f2.y < -1e-9 || f2.x + f2.w > 1 + 1e-9 || f2.y + f2.h > 1 + 1e-9 || (f2.w < 0.999 && f2.h < 0.999);
  if (fora || formato || pulou || mfora || ffora) { fc++; if (fc <= 3) ok('corte caso ' + caso, false, { fora, formato, pulou, mfora, ffora, c, n2, canto, trava }); }
}
ok('3000 cortes dentro da foto', fc === 0, { fc });
ok('tamanho: espaço novo embaixo', reescalarAltura({ x: 0.5, y: 0.5, l: 0.3, r: 0, z: 1 }, 1, 2).y === 0.25 && reescalarAltura({ x: 0, y: 0.25, l: 0.3, r: 0, z: 1 }, 2, 1).y === 0.5);
ok('tamanho: diminuir não joga para fora', reescalarAltura({ x: 0, y: 0.9, l: 0.3, r: 0, z: 1 }, 3, 1).y === 1);
ok('tamanho: aspecto', perto(aspectoDoQuadro('deitado', 2), 2 / 3) && perto(aspectoDoQuadro('em_pe'), 9 / 16));
ok('frase: letra entre 1,2% e 40%', limitarPosicaoTexto({ x: 0, y: 0, l: 0, r: 0, z: 0 }).l === 0.012 && limitarPosicaoTexto({ x: 0, y: 0, l: 1, r: 0, z: 0 }).l === 0.4);
ok('quadro comprido: fotos cabem', (() => { const pc = Array.from({ length: 20 }, (_, k) => ({ id: 'k' + k, razao: 1 })); const m = espalhar(pc, 'deitado', 0, aspectoDoQuadro('deitado', 3)); return [...m.values()].every((p) => p.y >= 0 && p.y <= 1 && p.l <= 0.62); })());

// Deitado e em pé independentes (mesma regra do backend)
{ const f0 = { id: 'a', largura: 10, altura: 10, moldura: 'fita', recorte: null, quadro: { deitado: { x: 0.2, y: 0.2, l: 0.3, r: 0, z: 1 } } };
  const q = aplicarNoQuadro(f0.quadro, 'em_pe', { moldura: 'polaroid', fora: true });
  const f1 = { ...f0, quadro: q };
  ok('formato: moldura só do em pé', fotoNoFormato(f1, 'em_pe').moldura === 'polaroid' && fotoNoFormato(f1, 'deitado').moldura === 'fita');
  ok('formato: fora só do em pé', foraDoQuadro(f1, 'em_pe') && !foraDoQuadro(f1, 'deitado'));
  ok('formato: lugar do outro guardado', q.deitado.x === 0.2 && !q.em_pe);
  ok('formato: simples vira null', fotoNoFormato({ ...f0, quadro: aplicarNoQuadro(null, 'deitado', { moldura: 'simples' }) }, 'deitado').moldura === null);
  ok('formato: pôr de volta', !foraDoQuadro({ ...f0, quadro: aplicarNoQuadro(q, 'em_pe', { fora: false }) }, 'em_pe'));
  ok('formato: sem ajuste usa o antigo', fotoNoFormato(f0, 'em_pe') === f0); }

console.log(`${n} verificações · ${f ? `${f} FALHAS` : 'todas ok'}`);
if (f) process.exit(1);
