// EVAL: páginas do Drive, o que acontece ao digitar. Rodar: npm run eval:paginas
import * as P from './paginas.ts';
const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const v = (l) => l.map((b) => `${b.t}${b.f ? '+' : ''}:${b.x}`).join('|');
const mk = (...s) => s.map((x, i) => { const [t, ...r] = x.split(':'); const f = t.endsWith('+'); const tt = t.replace('+', ''); return { id: `b${i}`, t: tt, x: r.join(':'), ...(tt === 'todo' ? { f } : {}) }; });

// ── Digitar ──
let r = P.digitar(mk('p:oi'), 'b0', 'oi!'); eq([v(r.blocos), r.foco], ['p:oi!', undefined], 'texto comum, cursor fica com o navegador');
r = P.digitar(mk('p:abcd', 'p:z'), 'b0', 'ab\ncd'); eq(v(r.blocos), 'p:ab|p:cd|p:z', 'Enter no meio divide'); eq([r.foco.id === r.blocos[1].id, r.foco.pos], [true, 0], 'foco na nova');
eq(v(P.digitar(mk('todo+:pão'), 'b0', 'pão\n').blocos), 'todo+:pão|todo:', 'checklist continua, desmarcada');
for (const t of ['li', 'ol']) eq(v(P.digitar(mk(`${t}:a`), 'b0', 'a\n').blocos), `${t}:a|${t}:`, `${t} continua`);
for (const t of ['h1', 'h2', 'quote', 'p']) eq(v(P.digitar(mk(`${t}:a`), 'b0', 'a\n').blocos), `${t}:a|p:`, `depois de ${t} vem texto`);
r = P.digitar(mk('li:a', 'li:'), 'b1', '\n'); eq([v(r.blocos), r.foco], ['li:a|p:', { id: 'b1', pos: 0 }], 'Enter em item vazio sai da lista');
eq(v(P.digitar(mk('p:'), 'b0', '\n').blocos), 'p:|p:', 'linha vazia de texto só pula');
for (const [a, t] of [['# ', 'h1'], ['## ', 'h2'], ['- ', 'li'], ['* ', 'li'], ['[] ', 'todo'], ['[ ] ', 'todo'], ['1. ', 'ol'], ['> ', 'quote']]) eq(v(P.digitar(mk('p:'), 'b0', a).blocos), `${t}:`, `atalho "${a}"`);
eq(v(P.digitar(mk('p:leite'), 'b0', '- leite').blocos), 'li:leite', 'atalho antes de texto já escrito');
eq(v(P.digitar(mk('p:- leite'), 'b0', '- leites').blocos), 'p:- leites', 'quem desfez o formato não é contrariado');
eq(v(P.digitar(mk('li:'), 'b0', '# ').blocos), 'li:# ', 'atalho só vale em texto');
r = P.digitar(mk('p:--'), 'b0', '---'); eq([v(r.blocos), r.foco.id === r.blocos[1].id], ['hr:|p:', true], 'três traços');
eq(v(P.digitar(mk('p:a'), 'zz', 'b').blocos), 'p:a', 'linha que não existe');
const orig = mk('p:ab'); P.digitar(orig, 'b0', 'a\nb'); eq(v(orig), 'p:ab', 'não altera a lista recebida');

// ── Colar ──
const txt = '# Compras\r\n- [x] pão\n- [ ] leite\n[] ovo\n• queijo\n1) um\n2. dois\n> obs\n---\n## Fim\n\ntexto  \n';
eq(v(P.colar(mk('p:'), 'b0', 0, 0, txt).blocos), 'h1:Compras|todo+:pão|todo:leite|todo:ovo|li:queijo|ol:um|ol:dois|quote:obs|hr:|h2:Fim|p:|p:texto', 'cola com formato');
r = P.colar(mk('p:início fim'), 'b0', 7, 7, 'a\nb'); eq([v(r.blocos), r.foco.pos], ['p:início a|p:bfim', 1], 'no meio da linha');
eq(v(P.colar(mk('p:123456'), 'b0', 1, 5, 'a\nb').blocos), 'p:1a|p:b6', 'no lugar da seleção');
eq(v(P.colar(mk('todo:'), 'b0', 0, 0, 'a\nb').blocos), 'todo:a|p:b', 'linha que já tem tipo mantém');
eq(v(P.colar(mk('p:'), 'b0', 0, 0, 'a\n---').blocos), 'p:a|hr:|p:', 'terminou em divisória: sobra onde escrever');
eq(v(P.colar(mk('p:x'), 'b0', 1, 1, '---\na').blocos), 'p:x---|p:a', 'traços no meio do texto não somem');
eq(P.daLinha('3.14 é pi').t, 'p', 'número comum não é lista'); eq(P.daLinha('-5 graus').t, 'p', 'negativo não é lista'); eq(P.daLinha('#semana').t, 'p', 'hashtag não é título'); eq(v([P.daLinha('☑ feito')]), 'todo+:feito', 'o que a própria Sora copia');

// ── Apagar no começo ──
eq(v(P.voltar(mk('todo:a'), 'b0').blocos), 'p:a', 'primeiro tira o formato');
r = P.voltar(mk('li:ab', 'p:cd'), 'b1'); eq([v(r.blocos), r.foco], ['li:abcd', { id: 'b0', pos: 2 }], 'junta com a de cima');
eq(v(P.voltar(mk('p:a', 'hr:', 'p:b'), 'b2').blocos), 'p:a|p:b', 'apaga a divisória');
eq(P.voltar(mk('p:a'), 'b0'), null, 'primeira linha: nada');

// ── Barra ──
eq(v(P.trocarTipo(mk('p:a'), 'b0', 'todo').blocos), 'todo:a', 'vira checklist'); eq(v(P.trocarTipo(mk('todo+:a'), 'b0', 'todo').blocos), 'p:a', 'de novo: volta a texto');
eq(v(P.trocarTipo(mk('todo+:a'), 'b0', 'li').blocos), 'li:a', 'perde o feito'); eq(v(P.trocarTipo(mk('p:a', 'p:b'), 'b0', 'hr').blocos), 'p:a|hr:|p:|p:b', 'divisória entra embaixo');
eq([v(P.mover(mk('p:a', 'p:b'), 'b1', -1)), v(P.mover(mk('p:a', 'p:b'), 'b1', 1)), v(P.mover(mk('p:a', 'p:b'), 'b0', -1))], ['p:b|p:a', 'p:a|p:b', 'p:a|p:b'], 'mover e as pontas');
eq(v(P.remover(mk('p:a'), 'b0').blocos), 'p:', 'nunca fica sem linha'); eq(P.remover(mk('p:ab', 'p:c'), 'b1').foco, { id: 'b0', pos: 2 }, 'foco na de cima');
eq([...P.numeracao(mk('ol:a', 'ol:b', 'p:', 'ol:c')).values()], [1, 2, 1], 'numeração recomeça');

// ── Texto, vazio, progresso ──
eq(P.emTexto('Casa', mk('h1:Sala', 'todo+:a', 'todo:b', 'ol:x', 'ol:y', 'hr:', 'quote:q', 'li:z')), 'Casa\n\nSALA\n☑ a\n☐ b\n1. x\n2. y\n———\n“q”\n• z', 'copiar');
eq([P.semConteudo('', mk('p: ', 'todo:')), P.semConteudo('a', mk('p:')), P.semConteudo('', mk('hr:')), P.semConteudo('', mk('p:a'))], [true, false, false, false], 'página vazia');
eq(P.progresso(mk('todo+:a', 'todo:b', 'todo+: ', 'p:c')), { itens: 2, feitos: 1 }, 'progresso sem os vazios');

// ── Árvore ──
const pg = (id, pai, x = {}) => ({ id, pai_id: pai, titulo: id, resumo: '', icone: null, itens: 0, feitos: 0, fixada: false, created_at: '', updated_at: '1', ...x });
const T = [pg('a', null), pg('b', 'a'), pg('c', 'b'), pg('d', null, { fixada: true }), pg('e', 'sumiu', { updated_at: '9' })];
const ids = (l) => l.map((p) => p.id).join();
eq(ids(P.filhas(T, null)), 'd,e,a', 'soltas: fixada, recente, e a órfã não some'); eq(ids(P.filhas(T, 'a')), 'b', 'dentro');
eq(ids(P.descendentes(T, 'a')), 'b,c', 'todas as de dentro'); eq(ids(P.caminho(T, 'c')), 'a,b', 'caminho'); eq(ids(P.caminho(T, 'a')), '', 'solta sem caminho');
eq(P.destinos(T, 'b').map((d) => `${d.pagina.id}${d.nivel}`).join(), 'd0,e0,a0', 'mover: sem ela e sem as de dentro');
const ciclo = [pg('x', 'y'), pg('y', 'x')]; eq([ids(P.descendentes(ciclo, 'x')), ids(P.caminho(ciclo, 'x'))], ['y', 'y'], 'ciclo não trava');
eq([P.casaPagina(pg('1', null, { titulo: 'Viagem à Bahia', resumo: 'Praia' }), 'bahia PRAIA'), P.casaPagina(pg('1', null), 'zzz')], [true, false], 'busca');
for (const m of P.MODELOS) { const l = m.blocos(); eq([l.length > 0, new Set(l.map((b) => b.id)).size === l.length, l.some((b) => /^(#|\[\]|-|>)/.test(b.x))], [true, true, false], `modelo ${m.nome}`); }

// ── Sorteio: nada do que a pessoa escreveu some ──
let s = 7; const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
for (let k = 0; k < 3000; k++) {
  let l = mk('p:alfa', 'todo:beta', 'li:gama', 'h1:delta'); const letras = (z) => [...z.map((b) => b.x).join('')].sort().join('');
  const antes = letras(l);
  for (let j = 0; j < 8; j++) {
    const b = l[rnd(l.length)], p = rnd(b.x.length + 1), q = rnd(4);
    l = q === 0 ? P.digitar(l, b.id, `${b.x.slice(0, p)}\n${b.x.slice(p)}`).blocos : q === 1 ? (P.voltar(l, b.id)?.blocos || l) : q === 2 ? P.mover(l, b.id, rnd(2) ? 1 : -1) : P.trocarTipo(l, b.id, ['p', 'h1', 'todo', 'li', 'ol', 'quote'][rnd(6)]).blocos;
  }
  total++; if (letras(l) !== antes || new Set(l.map((b) => b.id)).size !== l.length) { falhas.push(`sorteio ${k}: ${v(l)}`); break; }
}
console.log(`${total} verificações · ${falhas.length ? `${falhas.length} FALHAS` : 'todas ok'}`);
if (falhas.length) { for (const f of falhas) console.log('  ✘ ' + f); process.exit(1); }
