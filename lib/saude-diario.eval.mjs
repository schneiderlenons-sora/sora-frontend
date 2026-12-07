// npm run eval:saude-diario
import * as S from './saude-diario.ts';
const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}\n  esperado ${JSON.stringify(b)}\n  veio     ${JSON.stringify(a)}`); };
const r = (data, x = {}) => ({ id: data, data, hora: null, nome: 'Dor de cabeça', intensidade: 3, duracao_min: null, em_curso: false, tags: [], remedio: null, observacao: null, ...x });
const H = '2026-12-07';

let g = S.gradeDoMes('2026-12'); eq([g.length, g[0], g[2], g.at(-1)], [33, null, '2026-12-01', '2026-12-31'], 'dezembro/2026 começa na terça');
g = S.gradeDoMes('2028-02'); eq(g.filter(Boolean).length, 29, 'fevereiro bissexto');
eq(S.diaSemanaMes(H), 'segunda, 7 de dezembro', 'dia por extenso');
eq([S.duracaoTexto(45), S.duracaoTexto(60), S.duracaoTexto(95), S.duracaoTexto(1440), S.duracaoTexto(4320)], ['45 min', '1h', '1h35', '1 dia', '3 dias'], 'durações');
eq([S.quandoTexto(H, H), S.quandoTexto('2026-12-08', H), S.quandoTexto('2026-12-01', H), S.quandoTexto('2027-06-07', H)], ['hoje', 'amanhã', 'há 6 dias', 'em 6 meses'], 'quando');
eq([S.repeticaoTexto(1, 'anos'), S.repeticaoTexto(6, 'meses'), S.repeticaoTexto(null, null)], ['Todo ano', 'A cada 6 meses', 'Uma vez só'], 'repetição');

const a = { hoje: H, ciclos: [{ id: '1', inicio: '2026-12-04', fim: '2026-12-08', fim_informado: false, fertil: { inicio: '2026-12-07', fim: '2026-12-19', ovulacao: '2026-12-18' } }], previsoes: [{ inicio: '2027-01-01', fim: '2027-01-05', fertil: null }] };
eq(['2026-12-04', '2026-12-06', '2026-12-08', '2026-12-18', '2026-12-25', '2027-01-03'].map((d) => S.tipoDoDia(d, a)),
  [{ menst: 'real' }, { menst: 'estimada' }, { menst: 'prevista' }, { fertil: true, ovulacao: true }, {}, { menst: 'prevista' }], 'pintura do calendário; menstruação vence');

let s = S.resumoDoSintoma([r('2026-10-10'), r('2026-11-10', { nome: 'dor de cabeça', intensidade: 5 }), r('2026-12-01', { duracao_min: 90 }), r('2026-06-01'), r('2026-12-02', { nome: 'Febre' })], 'Dor de cabeça', 3, H);
eq([s.vezes, s.porMes.map((m) => m.vezes), s.intervalo, s.duracao], [3, [1, 1, 1], 26, 90], '3 meses, sem diferenciar maiúscula, outro sintoma fora');
eq(s.tendencia, null, 'pouco dado não vira tendência');
const muitos = ['2026-08-05', '2026-09-20', '2026-10-15', '2026-10-30', '2026-11-12', '2026-11-25', '2026-12-03'].map((d) => r(d));
eq(S.resumoDoSintoma(muitos, 'Dor de cabeça', 6, H).tendencia, 'Mais frequente: 5 nos últimos 60 dias, contra 1 nos 60 anteriores.', 'piorou');
eq(S.resumoDoSintoma(muitos.slice(2), 'Dor de cabeça', 6, H).tendencia, null, 'quem começou a anotar agora não "piorou"');
eq(S.resumoDoSintoma(['08:00', '09:00', '10:00', '20:00'].map((hora, i) => r(`2026-12-0${i + 1}`, { hora })), 'Dor de cabeça', 3, H).horario, 'de manhã', 'turno mais comum');
eq(S.nomesDe([r('1'), r('2', { nome: 'dor de cabeça ' }), r('3', { nome: 'Febre' })]).map((x) => `${x.nome}:${x.vezes}`), ['Dor de cabeça:2', 'Febre:1'], 'nomes agrupados');

console.log(falhas.length ? `❌ ${falhas.length}/${total}\n${falhas.join('\n')}` : `✅ ${total} verificações`);
process.exit(falhas.length ? 1 : 0);
