// EVAL — reagendar várias tarefas (painel).  Rodar:  npm run eval:tarefas-lote
import {
  alternarTodas, aplicarDesfazer, aplicarLote, dataAceita, dataCurta, dataPorExtenso, datasSugeridas, ehAtrasada, somaDias, textoDoDesfazer, textoDoResultado,
} from './tarefasLote.ts';

const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} — esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const H = '2026-12-12'; // sábado

eq(datasSugeridas(H).map((x) => [x.rotulo, x.data]), [['Hoje', H], ['Amanhã', '2026-12-13'], ['Segunda', '2026-12-14'], ['Em 7 dias', '2026-12-19']], 'sábado');
eq(datasSugeridas('2026-12-13').map((x) => x.rotulo), ['Hoje', 'Amanhã', 'Em 7 dias'], 'domingo: segunda é amanhã');
eq(datasSugeridas('2026-12-14').map((x) => [x.rotulo, x.data]).slice(2), [['Segunda', '2026-12-21']], 'segunda-feira: a próxima é daqui a 7 dias');
// Um ano inteiro: "Segunda" é sempre segunda, sempre no futuro e nunca repete dia.
for (let i = 0; i < 400; i++) {
  const h = somaDias('2026-12-01', i); const l = datasSugeridas(h);
  const s = l.find((x) => x.rotulo === 'Segunda');
  eq([new Set(l.map((x) => x.data)).size === l.length, l.every((x) => dataAceita(x.data, h)), !s || (new Date(`${s.data}T12:00:00Z`).getUTCDay() === 1 && s.data > h && s.data <= somaDias(h, 7))], [true, true, true], `sugestões em ${h}`);
}
eq([dataPorExtenso('2026-12-14', H), dataPorExtenso('2027-01-02', H), dataPorExtenso('2026-12-20', H)], ['segunda, 14 de dezembro', 'sábado, 2 de janeiro de 2027', 'domingo, 20 de dezembro'], 'por extenso');
eq(dataCurta('2026-12-13'), 'dom., 13 de dez.', 'curta');
eq([H, '2026-12-11', '0202-12-20', '20260-12-20', '', '2226-01-01', '2027-06-01'].map((d) => dataAceita(d, H)), [true, false, false, false, false, false, true], 'data digitada');
eq([
  { id: 'a', data_vencimento: '2026-12-11T00:00:00+00:00' }, { id: 'a', data_vencimento: '2026-12-12T00:00:00+00:00' },
  { id: 'a', data_vencimento: null }, { id: 'a', concluida: true, data_vencimento: '2026-01-01' },
].map((t) => ehAtrasada(t, H)), [true, false, false, false], 'atrasada');

const s = new Set(['x']);
eq([...alternarTodas(s, ['a', 'b'])], ['x', 'a', 'b'], 'marca todas sem perder a de fora');
eq([...alternarTodas(new Set(['x', 'a']), ['a', 'b'])], ['x', 'a', 'b'], 'parte marcada: completa');
eq([...alternarTodas(new Set(['x', 'a', 'b']), ['a', 'b'])], ['x'], 'todas marcadas: desmarca só elas');
eq([[...alternarTodas(s, [])], [...s]], [['x'], ['x']], 'grupo vazio, e o original não muda');

const res = (n, extra = {}) => ({ data: '2026-12-14', mudadas: Array.from({ length: n }, (_, i) => ({ id: String(i), de: null })), iguais: 0, ignoradas: 0, faltaram: 0, ...extra });
eq(textoDoResultado(res(1), H), '1 tarefa reagendada para segunda, 14 de dezembro.', 'uma');
eq(textoDoResultado(res(5, { data: '2026-12-13' }), H), '5 tarefas reagendadas para amanhã.', 'amanhã');
eq(textoDoResultado(res(2, { data: H, iguais: 1, ignoradas: 2 }), H), '2 tarefas reagendadas para hoje. 1 já estava nesse dia. 2 tarefas já tinham sido concluídas ou excluídas.', 'mista');
eq(textoDoResultado(res(0, { iguais: 3 }), H), 'As tarefas já estavam nesse dia.', 'nada a mudar');
eq(textoDoResultado(res(0, { ignoradas: 1 }), H), '1 tarefa já tinha sido concluída ou excluída.', 'só ignorada');
eq([textoDoDesfazer({ voltaram: ['1'], mantidas: 0 }), textoDoDesfazer({ voltaram: ['1', '2'], mantidas: 0 }), textoDoDesfazer({ voltaram: ['1'], mantidas: 2 }), textoDoDesfazer({ voltaram: [], mantidas: 1 })],
  ['A tarefa voltou para a data anterior.', '2 tarefas voltaram para as datas anteriores.', '1 tarefa voltou. 2 mudaram depois e ficaram como estão.', 'Nada voltou: 1 mudou depois e ficou como está.'], 'desfazer');

const lista = [{ id: '1', data_vencimento: '2026-12-01T00:00:00+00:00', hora: '09:00' }, { id: '2', data_vencimento: null, hora: null }, { id: '3', data_vencimento: '2026-12-05T00:00:00+00:00' }];
const r = { data: '2026-12-20', mudadas: [{ id: '1', de: lista[0].data_vencimento }, { id: '2', de: null }], iguais: 0, ignoradas: 0, faltaram: 0 };
const depois = aplicarLote(lista, r);
eq(depois.map((t) => [t.data_vencimento?.slice(0, 10), t.hora ?? null]), [['2026-12-20', '09:00'], ['2026-12-20', null], ['2026-12-05', null]], 'lista depois');
eq(aplicarDesfazer(depois, r.mudadas, { voltaram: ['1', '2'], mantidas: 0 }), lista, 'lista desfeita é igual à de antes');
eq(aplicarDesfazer(depois, r.mudadas, { voltaram: ['1'], mantidas: 1 })[1].data_vencimento?.slice(0, 10), '2026-12-20', 'a que ficou não volta');

console.log(`${total} verificações · ${falhas.length ? `${falhas.length} FALHAS` : 'todas ok'}`);
if (falhas.length) { for (const f of falhas.slice(0, 20)) console.log('  ✘ ' + f); process.exit(1); }
