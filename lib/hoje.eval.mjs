// EVAL — "hoje" e "este mês" de Negócios.  Rodar:  npm run eval:hoje
// Roda com TZ diferente do Brasil DE PROPÓSITO: o bug era depender do fuso/UTC.
import { hojeSP, mesDe, somaDias, diaAnterior, deslocaMes, mesesEntre, dataNoPeriodo } from './hoje.ts';

const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} — esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };

// §1 O relato: a virada do mês vista do Brasil
eq(hojeSP(new Date('2026-12-01T00:30:00Z')), '2026-11-30', '21h30 de 30/11 no Brasil ainda é 30/11 (em UTC já é 01/12)');
eq(hojeSP(new Date('2026-12-01T02:59:59Z')), '2026-11-30', '23h59 em Brasília');
eq(hojeSP(new Date('2026-12-01T03:00:00Z')), '2026-12-01', 'meia-noite em Brasília vira o dia');
eq(hojeSP(new Date('2026-12-01T12:06:00Z')), '2026-12-01', 'a hora do chamado (09h06)');
eq(hojeSP(new Date('2027-01-01T01:00:00Z')), '2026-12-31', 'virada de ano: 22h de 31/12 no Brasil');
eq(mesDe(hojeSP(new Date('2026-12-01T00:30:00Z'))), '2026-11', 'o mês de "hoje" às 21h30 de 30/11 é novembro');

// §2 Calendário
eq(somaDias('2026-11-30', 1), '2026-12-01', '+1 dia vira o mês');
eq(somaDias('2026-12-31', 1), '2027-01-01', '+1 dia vira o ano');
eq(somaDias('2028-03-01', -1), '2028-02-29', 'ano bissexto');
eq(somaDias('2027-03-01', -1), '2027-02-28', 'ano comum');
eq(diaAnterior('2026-12-01'), '2026-11-30', 'dia anterior');
eq(deslocaMes('2026-12', 1), '2027-01', 'mês seguinte vira o ano');
eq(deslocaMes('2026-01', -1), '2025-12', 'mês anterior volta o ano');
eq(deslocaMes('2026-12', -14), '2025-10', 'vários meses');
eq(mesesEntre('2026-12', '2026-11'), -1, 'novembro está 1 mês antes de dezembro');
eq(mesesEntre('2026-12', '2027-02'), 2, 'dois meses à frente');
eq(mesesEntre('2026-12', '2026-12'), 0, 'o mesmo mês');
eq(mesDe('2026-12-01T03:00:00+00:00'), '2026-12', 'mês de um timestamp');

// §3 O lançamento salvo aparece na tela? (a tela pula pro mês dele quando não)
eq(dataNoPeriodo('mes', '2026-12-01', '2026-12-01', '2026-11'), false, 'RELATO: dezembro não aparece na tela de novembro');
eq(dataNoPeriodo('mes', '2026-12-01', '2026-12-01', '2026-12'), true, 'dezembro aparece na tela de dezembro');
eq(dataNoPeriodo('hoje', '2026-12-01', '2026-12-01', '2026-12'), true, 'hoje');
eq(dataNoPeriodo('hoje', '2026-11-30', '2026-12-01', '2026-12'), false, 'ontem não é hoje');
eq(dataNoPeriodo('hoje', '2026-12-02', '2026-12-01', '2026-12'), false, 'amanhã não é hoje');
eq(dataNoPeriodo('semana', '2026-11-29', '2026-12-01', '2026-12'), true, 'semana começa no domingo (29/11 é domingo)');
eq(dataNoPeriodo('semana', '2026-11-28', '2026-12-01', '2026-12'), false, 'sábado anterior fica de fora');
eq(dataNoPeriodo('trimestre', '2026-10-01', '2026-12-01', '2026-12'), true, '1º do trimestre');
eq(dataNoPeriodo('trimestre', '2026-09-30', '2026-12-01', '2026-12'), false, 'trimestre anterior');
eq(dataNoPeriodo('ano', '2026-01-01', '2026-12-01', '2026-12'), true, '1º de janeiro');
eq(dataNoPeriodo('ano', '2025-12-31', '2026-12-01', '2026-12'), false, 'ano anterior');
eq(dataNoPeriodo('ano', '2026-12-15', '2026-12-01', '2026-12'), false, 'conta a pagar no futuro não entra nos recortes que terminam hoje');

// §4 CONTRA O BACKEND: cópia fiel da janela de `GET /lancamentos` (routes/negocios.js)
function janelaBackend(periodo, hoje) {
  const [Y, M, D] = hoje.split('-').map(Number);
  const iso = (d) => d.toISOString().slice(0, 10);
  const base = new Date(Date.UTC(Y, M - 1, D));
  let inicio = hoje;
  if (periodo === 'semana') { const d = new Date(base); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); inicio = iso(d); }
  else if (periodo === 'trimestre') inicio = iso(new Date(Date.UTC(Y, Math.floor((M - 1) / 3) * 3, 1)));
  else if (periodo === 'ano') inicio = iso(new Date(Date.UTC(Y, 0, 1)));
  const amanha = new Date(base); amanha.setUTCDate(amanha.getUTCDate() + 1);
  return { inicio, fimExcl: iso(amanha) };
}
let diferentes = 0, comparados = 0;
for (let k = 0; k < 800; k++) {
  const hoje = somaDias('2026-01-01', k);
  for (const periodo of ['hoje', 'semana', 'trimestre', 'ano']) {
    const j = janelaBackend(periodo, hoje);
    for (const off of [-400, -95, -31, -8, -7, -6, -1, 0, 1, 7, 40]) {
      const d = somaDias(hoje, off); comparados++;
      const doBack = d >= j.inicio && d < j.fimExcl;
      if (dataNoPeriodo(periodo, d, hoje, mesDe(hoje)) !== doBack) { diferentes++; if (diferentes <= 3) falhas.push(`janela ${periodo} hoje=${hoje} data=${d}: tela diz ${!doBack}, backend ${doBack}`); }
    }
  }
}
total++; if (diferentes) falhas.push(`${diferentes} de ${comparados} comparações com o backend diferem`);
console.log(`  (${comparados} comparações com a janela do backend, ${diferentes} diferentes)`);

console.log(falhas.length ? `\nFALHOU ${falhas.length}/${total}:\n- ` + falhas.join('\n- ') : `\nOK — ${total} verificações`);
process.exit(falhas.length ? 1 : 0);
