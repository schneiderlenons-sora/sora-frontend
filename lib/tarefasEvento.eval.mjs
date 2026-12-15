// EVAL — tarefas de compromisso na lista geral.  Rodar:  npm run eval:tarefas-evento
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { ehDeEvento, itensDeEvento, proximoDia, quandoEvento, separarIds } from './tarefasEvento.ts';
import { casaBusca } from './tarefas.ts';
import { aplicarDesfazer, aplicarLote, ehAtrasada } from './tarefasLote.ts';

const require = createRequire(import.meta.url);
const back = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'sora-backend', 'src', 'services', 'compromissoPeriodo.js'));
const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} — esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const H = '2026-12-15';
const ev = (p) => ({ id: 'c', titulo: 'Aniversário da Ana', data: '2026-12-20', ...p });

// ── O dia do evento, contra a regra do servidor ──
eq([proximoDia(ev({}), H), proximoDia(ev({ data: H }), H), proximoDia(ev({ data: '2026-12-14' }), H)], ['2026-12-20', H, null], 'um dia: futuro, hoje, passou');
eq([proximoDia(ev({ data: '2026-12-14', data_fim: '2026-12-16' }), H), proximoDia(ev({ data: '2026-12-10', data_fim: '2026-12-14' }), H)], [H, null], 'vários dias: acontecendo e acabou');
for (const data of ['2026-12-01', '2026-12-15', '2027-01-10']) for (const dur of [0, 1, 13, 14, 40, 200]) for (const x of [null, 2, 7, 14, 45]) for (let i = 0; i < 60; i += 1) {
  const c = { data, data_fim: dur ? somar(data, dur) : null, intervalo_dias: x };
  const hoje = somar('2026-11-25', i * 4);
  const dias = back.diasNoIntervalo(c, hoje, somar(hoje, 400));
  // O servidor limita evento corrido a 60 dias: acima disso nem dá para salvar.
  if (!x && dur > 59) continue;
  eq(proximoDia(c, hoje), dias[0]?.data ?? null, `igual ao servidor ${JSON.stringify(c)} em ${hoje}`);
}
function somar(d, n) { return back.somarDias ? back.somarDias(d, n) : new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10); }

// ── As linhas da lista ──
const sub = (p) => ({ id: 's', tarefa_id: null, compromisso_id: 'c', titulo: 'Comprar presente', observacao: null, data: null, hora: null, concluida: false, ordem: 1, ...p });
const it = (s, e = ev({}), h = H) => itensDeEvento([sub(s)], { c: e }, h)[0];
eq([it({}).data_vencimento, it({}).diaDoEvento, it({}).evento.titulo], ['2026-12-20', true, 'Aniversário da Ana'], 'sem data: no dia do evento');
eq([it({ data: '2026-12-17', hora: '10:00' }).data_vencimento, it({ data: '2026-12-17', hora: '10:00' }).hora, it({ data: '2026-12-17' }).diaDoEvento], ['2026-12-17', '10:00', false], 'com data: na dela');
eq([it({}, ev({ data: '2026-12-01' })).data_vencimento, ehAtrasada(it({}, ev({ data: '2026-12-01' })), H)], [null, false], 'evento passou: sem prazo, nunca atrasada');
eq(ehAtrasada(it({ data: '2026-12-10' }), H), true, 'data própria vencida atrasa');
for (let i = 0; i < 30; i++) eq(ehAtrasada(it({}, ev({ data: '2026-12-10', data_fim: '2026-12-30', intervalo_dias: 5 }), somar(H, i)), somar(H, i)), false, `sem data nunca atrasa (+${i})`);
eq(itensDeEvento([sub({}), sub({ id: 'o', compromisso_id: 'sumiu' }), sub({ id: 't', compromisso_id: null, tarefa_id: 'x' })], { c: ev({}) }, H).map((x) => x.id), ['s'], 'de tarefa e de compromisso desconhecido ficam de fora');
eq(itensDeEvento([sub({})], {}, H), [], 'sem Agenda no plano: nada');
eq(it({ concluida: true }).status_kanban, 'concluida', 'feita vai para Concluídas');
eq([casaBusca(it({}), 'aniversario presente'), casaBusca(it({ observacao: 'loja do centro' }), 'centro'), casaBusca(it({}), 'dentista')], [true, true, false], 'busca por tarefa, evento e observação');

// ── Reagendar ──
eq([ehDeEvento(it({})), ehDeEvento({ id: 'x' }), ehDeEvento(null)], [true, false, false], 'reconhece');
eq(separarIds([{ id: 't1' }, it({})]), { ids: ['t1'], subtarefas: ['s'] }, 'separa por tabela');
const r = { data: '2026-12-22', mudadas: [{ id: 't1', de: null }, { id: 's', de: null, sub: true }], iguais: 0, ignoradas: 0, faltaram: 0 };
eq(aplicarLote([{ id: 't1' }, { id: 't2' }], r).map((t) => !!t.data_vencimento), [true, false], 'lote nas tarefas não estranha a do compromisso');
eq(aplicarDesfazer([{ id: 't1', data_vencimento: '2026-12-22' }], r.mudadas, { voltaram: ['t1', 's'], mantidas: 0 })[0].data_vencimento, null, 'desfazer idem');

// ── Texto ──
eq(['2026-12-15', '2026-12-16', '2026-12-20', '2026-12-30', '2027-01-05', '2026-12-01'].map((d) => quandoEvento(ev({ data: d }), H)), ['hoje', 'amanhã', 'em 5 dias', '30/12', '05/01/2027', '01/12'], 'quando é o evento');
eq(quandoEvento(ev({ data: '2026-12-13', data_fim: '2026-12-14' }), H), '14/12', 'passou: o último dia');

console.log(`${total} verificações · ${falhas.length ? `${falhas.length} FALHAS` : 'todas ok'}`);
if (falhas.length) { for (const f of falhas.slice(0, 15)) console.log('  ✘ ' + f); process.exit(1); }
