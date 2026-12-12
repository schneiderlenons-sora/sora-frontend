// EVAL: contas das subtarefas. Rodar: npm run eval:subtarefas
import * as S from './subtarefas.ts';
const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const H = '2026-12-12';
const l = [{ id: '1', tarefa_id: 't', compromisso_id: null, data: '2026-12-11' }, { id: '2', tarefa_id: 't', compromisso_id: null, data: '2026-12-11', concluida: true }, { id: '3', tarefa_id: null, compromisso_id: 't', data: H }, { id: '4', tarefa_id: null, compromisso_id: 'c' }];
eq(S.subtarefasDe(l, { tarefa_id: 't' }).map((s) => s.id), ['1', '2'], 'da tarefa'); eq(S.subtarefasDe(l, { compromisso_id: 't' }).map((s) => s.id), ['3'], 'do compromisso');
eq(S.progressoDe(l.slice(0, 2), H), { total: 2, feitas: 1, atrasadas: 1, tudo: false }, 'progresso'); eq(S.progressoDe([l[2]], H).atrasadas, 0, 'hoje não é atraso'); eq(S.progressoDe([], H).tudo, false, 'vazia não é completa'); eq(S.progressoDe([l[1]], H).tudo, true, 'tudo feito');
eq([S.quandoSub(null, '10:00', H), S.quandoSub(H, '10:00', H), S.quandoSub('2026-12-13', null, H), S.quandoSub('2026-12-20', null, H), S.quandoSub('2027-01-05', null, H), S.quandoSub('2026-12-10', null, H), S.quandoSub('2026-12-10', null, H, true)],
  ['', 'hoje às 10:00', 'amanhã', '20/12', '05/01/2027', 'atrasada, 10/12', '10/12'], 'quando');
eq([S.resumoDe({ feitas: 0, total: 1 }), S.resumoDe({ feitas: 2, total: 5 })], ['0 de 1 subtarefa', '2 de 5 subtarefas'], 'resumo');
console.log(`${total} verificações · ${falhas.length ? `${falhas.length} FALHAS` : 'todas ok'}`);
if (falhas.length) { for (const f of falhas) console.log('  ✘ ' + f); process.exit(1); }
