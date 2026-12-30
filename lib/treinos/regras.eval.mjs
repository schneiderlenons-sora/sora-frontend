// eval:treinos — regras de tela da aba Treinos (migration 254).
// Roda: npx tsx lib/treinos/regras.eval.mjs
import assert from 'node:assert';
import * as R from './regras.ts';
import { MODELOS, fichasDoModelo } from './modelos.ts';
import { EXERCICIOS, exercicioDaBiblioteca, buscarExercicios } from './exercicios.ts';

let falhas = 0;
const eq = (a, b, m) => { try { assert.deepStrictEqual(a, b); } catch { falhas++; console.log(`✗ ${m}\n   esperado ${JSON.stringify(b)}\n   veio     ${JSON.stringify(a)}`); } };

const F = (id, dias, ordem = 0, itens = []) => ({ id, nome: id, cor: '#000', dias, ordem, itens });
const HOJE = '2026-12-30'; // quarta-feira

// ── datas ──
eq(R.diaSemana(HOJE), 3, 'quarta = 3');
eq(R.segundaDe(HOJE), '2026-12-28', 'segunda da semana');
eq(R.segundaDe('2027-01-03'), '2026-12-28', 'domingo pertence à semana que começou na segunda');
eq(R.textoDias([5, 1, 3]), 'seg, qua, sex', 'texto dos dias começa na segunda');
eq(R.textoDias([0, 1]), 'seg, dom', 'domingo no fim');

// ── treino de hoje ──
{
  const A = F('A', [1, 4]), B = F('B', [3, 6]);
  const h = R.treinoDeHoje([A, B], [], HOJE);
  eq([h.motivo, h.sugerida?.id, h.feitoHoje], ['agenda', 'B', false], 'quarta é dia do B');
  eq(h.proxima?.ficha.id, 'A', 'depois vem o A (quinta)');
  const h2 = R.treinoDeHoje([A], [], HOJE);
  eq([h2.motivo, h2.sugerida, h2.proxima?.data], ['livre', null, '2026-12-31'], 'dia sem ficha = livre, mostra a próxima');
  const h3 = R.treinoDeHoje([A, B], [{ id: 's', data: HOJE, ficha_id: 'B' }], HOJE);
  eq(h3.feitoHoje, true, 'já treinou hoje');
}
{
  const A = F('A', [], 0), B = F('B', [], 1), C = F('C', [], 2);
  eq(R.treinoDeHoje([A, B, C], [], HOJE).sugerida?.id, 'A', 'rodízio começa no A');
  eq(R.treinoDeHoje([A, B, C], [{ id: '1', data: '2026-12-29', ficha_id: 'B' }], HOJE).sugerida?.id, 'C', 'rodízio: depois do B vem o C');
  eq(R.treinoDeHoje([A, B, C], [{ id: '1', data: '2026-12-29', ficha_id: 'C' }], HOJE).sugerida?.id, 'A', 'rodízio volta ao A');
  eq(R.treinoDeHoje([A, B, C], [{ id: '1', data: HOJE, ficha_id: 'B' }], HOJE).sugerida?.id, 'B', 'treinou o B hoje: continua mostrando o B');
  eq(R.treinoDeHoje([], [], HOJE).motivo, 'vazio', 'sem fichas');
}

// ── semana e sequência ──
{
  const s = R.semanaAtual([F('A', [1, 3])], [{ id: '1', data: '2026-12-28' }], HOJE);
  eq(s.map((d) => d.letra).join(''), 'STQQSSD', 'semana começa na segunda');
  eq([s[0].feito, s[0].passado, s[2].ehHoje, s[2].planejadas.length], [1, true, true, 1], 'segunda feita, quarta planejada');
  eq(R.semanasSeguidas([{ data: '2026-12-22' }, { data: '2026-12-15' }, { data: '2026-12-01' }], HOJE), 2, 'semana atual em aberto não quebra');
  eq(R.semanasSeguidas([{ data: HOJE }, { data: '2026-12-22' }], HOJE), 2, 'conta a atual');
  eq(R.semanasSeguidas([], HOJE), 0, 'nada');
}

// ── calendário de calor ──
{
  const c = R.calendarioDeCalor([{ data: HOJE, duracao_min: 80 }, { data: '2026-12-29', duracao_min: 30 }, { data: '2026-12-28', duracao_min: 45 }], HOJE, 4);
  eq([c.length, c[0].length], [4, 7], '4 semanas × 7 dias');
  eq(c[3][0].iso, '2026-12-28', 'última coluna começa na segunda desta semana');
  eq([c[3][0].nivel, c[3][1].nivel, c[3][2].nivel, c[3][3].futuro], [2, 1, 3, true], 'níveis e futuro');
}

// ── modo treino ──
{
  const it = { exercicio_ref: 'supino-reto-barra', exercicio_nome: 'Supino', series: 3, reps: '8-12', descanso_s: 90, carga: 30 };
  const semHist = R.exercicioVivo(it, null);
  eq(semHist.series.map((x) => [x.carga, x.reps]), [['30', '8'], ['30', '8'], ['30', '8']], 'sem histórico: carga da ficha e o menor alvo');
  const comHist = R.exercicioVivo(it, { data: '2026-12-27', series: [{ carga: 42.5, reps: 10 }, { carga: 42.5, reps: 9 }] });
  eq(comHist.series.map((x) => [x.carga, x.reps]), [['42,5', '10'], ['42,5', '9'], ['42,5', '9']], 'da última vez, a 3ª repete a última');
  const flex = R.exercicioVivo({ ...it, exercicio_ref: 'flexao', carga: 20 }, null);
  eq([flex.semCarga, flex.series[0].carga], [true, ''], 'peso do corpo não leva carga');
  const viva = R.sessaoDaFicha(F('A', [], 0, [it]), {}, '2026-12-30T10:00:00Z');
  viva.exercicios[0].series[0].feita = true;
  viva.exercicios[0].series[2].feita = true; viva.exercicios[0].series[2].reps = '';
  eq(R.seriesParaSalvar(viva), [{ exercicio_ref: 'supino-reto-barra', exercicio_nome: 'Supino', musculo: null, ordem_exercicio: 0, n: 1, carga: 30, reps: 8 }], 'só a série feita e com reps');
  eq(R.progressoSessao(viva), { total: 3, feitas: 2, volume: 240, pct: 2 / 3 }, 'progresso');
  eq(R.numeroDoCampo('1.042,5'), 1042.5, 'número BR');
  eq(R.numeroDoCampo('abc'), null, 'inválido');
  eq(R.numeroDoCampo('42.5'), 42.5, 'ponto decimal');
  eq(R.minutosEstimados({ itens: [{ series: 4, descanso_s: 90 }, { series: 3, descanso_s: 60 }] }), 15, 'duração estimada');
  eq(R.minutosEstimados({ itens: [] }), 0, 'ficha vazia');
  eq(R.musculosDaFicha({ itens: [{ musculo: 'peito' }, { musculo: 'triceps' }, { musculo: 'peito' }] }).join(), 'peito,triceps', 'músculos sem repetir');
  eq(R.numeroDoCampo('1.000'), 1000, 'milhar com ponto');
  eq(R.numeroDoCampo('22,5'), 22.5, 'vírgula');
}

// ── formatos ──
eq([R.fmtCronometro(65), R.fmtCronometro(3725)], ['1:05', '1:02:05'], 'cronômetro');
eq([R.fmtMin(45), R.fmtMin(60), R.fmtMin(95)], ['45 min', '1 h', '1 h 35 min'], 'minutos');

// ── biblioteca e modelos ──
eq(new Set(EXERCICIOS.map((e) => e.id)).size, EXERCICIOS.length, 'ids da biblioteca não repetem');
for (const m of MODELOS) for (const f of m.fichas) for (const it of f.itens) {
  if (!exercicioDaBiblioteca(it.ex)) { falhas++; console.log(`✗ modelo ${m.id} usa exercício inexistente: ${it.ex}`); }
}
eq(fichasDoModelo(MODELOS[0])[0].itens[0].exercicio_nome, 'Agachamento goblet', 'modelo vira corpo do POST');
eq(buscarExercicios(EXERCICIOS, 'triceps').length > 3, true, 'busca sem acento acha tríceps');
eq(buscarExercicios(EXERCICIOS, '', 'panturrilha').length, 3, 'filtro por músculo');

if (falhas) { console.log(`\n✗ treinos: ${falhas} falha(s)`); process.exit(1); }
console.log('OK treinos: hoje, semana, sequência, calendário, modo treino, formatos, biblioteca e modelos');
