// EVAL — quando a Sora lança a primeira vez sozinha.  Rodar:  npm run eval:primeiro-lancamento
// Compara com o `venceHoje` REAL do backend simulando o cron (hh:00, horas 8–10 SP).
import { createRequire } from 'module';
import { primeiroLancamentoAutomatico, horaSP, frasesDoPrimeiroLancamento, ULTIMA_HORA_DO_CRON } from './primeiro-lancamento.ts';

const falhas = []; let total = 0;
const eq = (a, b, m) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} — esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const P = (o) => primeiroLancamentoAutomatico({ frequencia: 'mensal', ...o });

// §1 O relato: conta do dia 30 criada de tarde no dia 30
eq(P({ diaVencimento: 30, hoje: '2026-11-30', hora: 16 }), { data: '2026-12-30', hojeFicouDeFora: true }, 'RELATO: criada às 16h no dia 30 → só em dezembro');
eq(P({ diaVencimento: 30, hoje: '2026-11-30', hora: 9 }), { data: '2026-11-30', hojeFicouDeFora: false }, 'criada às 9h no dia 30 → o cron das 10h ainda pega');
eq(P({ diaVencimento: 30, hoje: '2026-11-30', hora: 10 }), { data: '2026-12-30', hojeFicouDeFora: true }, 'às 10h o cron das 10:00 já rodou');
eq(P({ diaVencimento: 30, hoje: '2026-11-30', hora: 0 }), { data: '2026-11-30', hojeFicouDeFora: false }, 'de madrugada ainda dá tempo');
eq(P({ diaVencimento: 24, hoje: '2026-11-24', hora: 23 }), { data: '2026-12-24', hojeFicouDeFora: true }, 'criada às 23h no dia 24');

// §2 Dia ainda por vir / já passado neste mês
eq(P({ diaVencimento: 24, hoje: '2026-11-20', hora: 15 }), { data: '2026-11-24', hojeFicouDeFora: false }, 'dia ainda vai chegar');
eq(P({ diaVencimento: 3, hoje: '2026-11-25', hora: 15 }), { data: '2026-12-03', hojeFicouDeFora: false }, 'dia já passou: mês seguinte (e hoje NÃO é o dia, então nada ficou de fora)');
eq(P({ diaVencimento: 3, hoje: '2026-12-25', hora: 15 }), { data: '2027-01-03', hojeFicouDeFora: false }, 'vira o ano');
eq(P({ diaVencimento: 31, hoje: '2026-02-10', hora: 15 }), { data: '2026-02-28', hojeFicouDeFora: false }, 'dia 31 em fevereiro cai no último dia');
eq(P({ diaVencimento: 31, hoje: '2026-02-28', hora: 15 }), { data: '2026-03-31', hojeFicouDeFora: true }, 'dia 31 criado no último dia de fevereiro, de tarde');
eq(P({ diaVencimento: 31, hoje: '2026-04-30', hora: 9 }), { data: '2026-04-30', hojeFicouDeFora: false }, 'dia 31 em abril (30 dias) e ainda de manhã');

// §3 Semanal e anual
eq(primeiroLancamentoAutomatico({ frequencia: 'semanal', diaSemana: 1, hoje: '2026-12-01', hora: 15 }), { data: '2026-12-07', hojeFicouDeFora: false }, 'semanal (terça → próxima segunda)');
eq(primeiroLancamentoAutomatico({ frequencia: 'semanal', diaSemana: 2, hoje: '2026-12-01', hora: 15 }), { data: '2026-12-08', hojeFicouDeFora: true }, 'semanal: hoje é terça, de tarde');
eq(primeiroLancamentoAutomatico({ frequencia: 'anual', diaVencimento: 1, mesVencimento: 12, hoje: '2026-12-01', hora: 15 }), { data: '2027-12-01', hojeFicouDeFora: true }, 'anual no dia de hoje, de tarde');
eq(P({ diaVencimento: 5, hoje: 'lixo', hora: 9 }), null, 'data inválida não inventa');

// §4 Hora de São Paulo (o relato foi às 16h43 de Brasília = 19h43 UTC)
eq(horaSP(new Date('2026-11-30T19:43:00Z')), 16, '19h43 UTC = 16h em São Paulo');
eq(horaSP(new Date('2026-12-01T02:30:00Z')), 23, '02h30 UTC = 23h do dia anterior');
eq(horaSP(new Date('2026-12-01T03:00:00Z')), 0, 'meia-noite (UTC−3) é hora 0, não 24');
eq(ULTIMA_HORA_DO_CRON, 10, 'a última hora do cron');

// §5 Frases
eq(frasesDoPrimeiroLancamento({ data: '2026-12-30', hojeFicouDeFora: true }).primeira, 'Primeira vez que lanço sozinha: 30/12.', 'frase da data');
eq(frasesDoPrimeiroLancamento({ data: '2026-12-30', hojeFicouDeFora: true }).hoje !== null, true, 'avisa do dia de hoje quando ficou de fora');
eq(frasesDoPrimeiroLancamento({ data: '2026-11-30', hojeFicouDeFora: false }).hoje, null, 'não avisa quando o cron ainda pega');

// §6 CONTRA O BACKEND: simula o cron real (hh:00, 8–10h) dia a dia
const back = createRequire(import.meta.url)('../../sora-backend/src/services/frequenciaRecorrencia.js');
const dia = (s, n) => { const [Y, M, D] = s.split('-').map(Number); return new Date(Date.UTC(Y, M - 1, D + n)).toISOString().slice(0, 10); };
let diferentes = 0, comparados = 0;
for (let k = 0; k < 420; k += 3) {
  const hoje = dia('2026-01-01', k);
  for (const hora of [0, 7, 8, 9, 10, 11, 16, 23]) {
    for (const rec of [
      ...[1, 3, 10, 15, 24, 28, 29, 30, 31].map((d) => ({ frequencia: 'mensal', dia_vencimento: d })),
      ...[0, 1, 2, 3, 4, 5, 6].map((d) => ({ frequencia: 'semanal', dia_semana: d })),
      ...[1, 6, 12].map((m) => ({ frequencia: 'anual', mes_vencimento: m, dia_vencimento: 15 })),
    ]) {
      comparados++;
      // o cron: acha o 1º dia D >= hoje com venceHoje(D) E (D > hoje OU ainda há execução hoje: hora < 10)
      let esperado = null;
      for (let n = 0; n < 800 && !esperado; n++) {
        const D = dia(hoje, n);
        if (back.venceHoje({ ...rec, data_inicio: hoje }, D) && (n > 0 || hora < ULTIMA_HORA_DO_CRON)) esperado = D;
      }
      const r = primeiroLancamentoAutomatico({ frequencia: rec.frequencia, diaVencimento: rec.dia_vencimento, diaSemana: rec.dia_semana, mesVencimento: rec.mes_vencimento, hoje, hora });
      if (!r || r.data !== esperado) { diferentes++; if (diferentes <= 3) falhas.push(`${JSON.stringify(rec)} hoje=${hoje} h=${hora}: tela diz ${r && r.data}, o cron faria ${esperado}`); }
    }
  }
}
total++; if (diferentes) falhas.push(`${diferentes} de ${comparados} comparações com o cron do backend diferem`);
console.log(`  (${comparados} comparações com o cron real do backend, ${diferentes} diferentes)`);

console.log(falhas.length ? `\nFALHOU ${falhas.length}/${total}:\n- ` + falhas.join('\n- ') : `\nOK — ${total} verificações`);
process.exit(falhas.length ? 1 : 0);
