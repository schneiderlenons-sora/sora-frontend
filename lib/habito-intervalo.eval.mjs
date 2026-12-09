// EVAL — o porte do painel é igual ao backend.  Rodar: npm run eval:habito-intervalo
import { createRequire } from 'node:module';
import * as T from './habito-intervalo.ts';
const B = createRequire(import.meta.url)('../../sora-backend/src/services/habitoIntervalo.js');

let total = 0; const falhas = [];
const igual = (f, ...args) => { total++; const a = JSON.stringify(T[f](...args)), b = JSON.stringify(B[f](...args)); if (a !== b) falhas.push(`${f}(${JSON.stringify(args)}) painel ${a} × backend ${b}`); };
let semente = 7; const rnd = (n) => { semente = (semente * 16807) % 2147483647; return semente % n; };

for (let i = 0; i < 1500; i++) {
  const h = {
    id: 'h', dias_semana: [1, 2, 3, 4, 5, 6, 7].filter(() => rnd(2)), intervalo_dias: [null, 1, 2, 7, 10, 15, 30, 365, 400][rnd(9)],
    intervalo_inicio: rnd(3) ? B.somaDias('2026-11-01', rnd(60)) : null, intervalo_desde: rnd(3) ? null : B.somaDias('2026-11-01', rnd(60)),
    created_at: '2026-10-20T10:00:00Z', feitos_antes: rnd(2) ? ['2026-10-02', '2026-09-20'] : undefined,
  };
  const regs = Array.from({ length: rnd(8) }, () => ({ habito_id: rnd(5) ? 'h' : 'x', concluido: !!rnd(4), data: B.somaDias('2026-11-01', rnd(60)) }));
  const feitos = B.feitosDe(h, regs), dia = B.somaDias('2026-11-01', rnd(70)), hoje = B.somaDias('2026-11-01', rnd(70));
  igual('porIntervalo', h); igual('feitosDe', h, regs); igual('ehDoDia', h, feitos, dia); igual('contaNoDia', h, feitos, dia, hoje);
  if (B.porIntervalo(h)) { igual('proximaData', h, feitos, dia); igual('sequencia', h, feitos, hoje); }
  igual('quandoTexto', dia, hoje);
}
console.log(falhas.length ? `❌ ${falhas.length}/${total}\n${falhas.slice(0, 8).join('\n')}` : `✅ ${total}/${total}`);
process.exit(falhas.length ? 1 : 0);
