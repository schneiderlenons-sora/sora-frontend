// Paridade: lib/vezes-do-mes.ts × sora-backend/src/services/vezesDoMes.js
// (o cron decide o que lança pela versão do backend; o painel mostra pela daqui).
// Rodar: npx tsx lib/vezes-do-mes.eval.mjs
import { createRequire } from 'node:module';
import { estadoDasVezes, resumoDasVezes, datasDoMes } from './vezes-do-mes.ts';
import { montarExtrato } from './extrato-futuro.ts';
import { previstosRestantesDoMes } from './ainda-vem-mes.ts';
import { montarContasDoMes } from './contas-do-mes.ts';

const require = createRequire(import.meta.url);
const back = require('../../sora-backend/src/services/vezesDoMes');

const falhas = [];
const eq = (a, b, m) => { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) falhas.push(`${m}\n   front ${A}\n   back  ${B}`); };

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20261223);
const pick = (a) => a[Math.floor(R() * a.length)];
const meses = ['2026-11', '2026-12', '2027-01', '2027-02', '2028-02'];

let n = 0;
for (let k = 0; k < 6000 && falhas.length < 5; k++) {
  const freq = pick(['dias', 'dias', 'semanal', 'mensal', 'anual']);
  const rec = {
    frequencia: freq, intervalo_dias: pick([2, 7, 10, 14, 15, 20, 30, null]),
    dia_semana: pick([0, 1, 3, 6, null]), dia_vencimento: pick([1, 15, 28, 31]), mes_vencimento: pick([1, 2, 12]),
    data_inicio: pick(['2026-11-03', '2026-12-06', '2027-01-20', null]), data_fim: pick([null, null, '2027-01-25']),
  };
  const ym = pick(meses);
  const dias = datasDoMes(rec, ym);
  eq(dias, back.datasDoMes(rec, ym), `datas ${JSON.stringify(rec)} ${ym}`);
  const transacoes = [];
  for (let i = 0; i < Math.floor(R() * 5); i++) {
    transacoes.push({ id: pick(['a', 'b', 'c', 7, null]), pago: pick([true, false, undefined]), valor: pick([40, '42.5', null, 0]),
      created_at: pick(['2026-12-01T10:00:00Z', '2026-12-02T10:00:00Z', null]) });
  }
  const ajustes = [];
  for (let i = 0; i < Math.floor(R() * 4); i++) {
    ajustes.push({ competencia: pick([ym, ...(dias.length ? dias : [`${ym}-05`]), `${ym}-02`, '2025-01-01']),
      status: pick(['pulado', 'pago', 'valor', 'movido']), novo_valor: pick([null, 0, 55]) });
  }
  const f = estadoDasVezes(rec, ym, { transacoes, ajustes });
  const b = back.estadoDasVezes(rec, ym, { transacoes, ajustes });
  eq(f, b, `estado #${k} ${JSON.stringify({ rec, ym, transacoes, ajustes })}`);
  const regra = pick([40, '89.9', 0, null]);
  eq(resumoDasVezes(f, regra), back.resumoDasVezes(b, regra), `resumo #${k}`);
  n += 1;
}

// O painel lê `criadoEm` (rota /ocorrencias) — mesma ordem que created_at.
{
  const rec = { frequencia: 'dias', intervalo_dias: 14, data_inicio: '2027-01-06' };
  const v = estadoDasVezes(rec, '2027-01', { transacoes: [
    { id: 'z', pago: true, criadoEm: '2027-01-21T00:00:00Z' }, { id: 'y', pago: false, criadoEm: '2027-01-06T00:00:00Z' },
  ] });
  if (v[0].transacaoId !== 'y' || v[0].estado !== 'lancada' || v[1].estado !== 'paga') falhas.push('criadoEm não ordenou como created_at');
}

// ── O Extrato com a conta quinzenal (barbeiro R$ 40, dias 06 e 20) ──
{
  const rec = { id: 'r', tipo: 'Gasto', valor: 40, descricao: 'Barbeiro', carteira: 'Inter', frequencia: 'dias', intervalo_dias: 14, data_inicio: '2027-01-06' };
  const ext = (quitacoes, ajustes) => {
    const e = montarExtrato({ de: '2027-01-01', ate: '2027-01-31', saldoInicial: 0, transacoes: [], recorrencias: [rec], dividas: [], faturas: [], quitacoes, ajustes });
    return { linhas: e.dias.flatMap((d) => d.linhas).map((l) => `${l.data.slice(8)}:${l.valor}:${l.ocorrencia || ''}`), puladas: e.puladas.map((p) => `${p.data.slice(8)}:${p.competencia}`) };
  };
  const e0 = ext([], []);
  if (e0.linhas.join() !== '06:40:2027-01-06,20:40:2027-01-20') falhas.push('extrato sem nada: ' + e0.linhas.join());
  // ⚠️ Antes um pagamento do mês sumia com AS DUAS vezes do Extrato.
  const e1 = ext([{ recorrenciaId: 'r', competencia: '2027-01', pago: true, valor: 40 }], []);
  if (e1.linhas.join() !== '20:40:2027-01-20') falhas.push('extrato com 1 paga: ' + e1.linhas.join());
  const e2 = ext([], [{ recorrenciaId: 'r', competencia: '2027-01-06', status: 'pulado' }]);
  if (e2.linhas.join() !== '20:40:2027-01-20' || e2.puladas.join() !== '06:2027-01-06') falhas.push('extrato pulando o dia 06: ' + JSON.stringify(e2));
  const e3 = ext([], [{ recorrenciaId: 'r', competencia: '2027-01', status: 'pulado' }]);
  if (e3.linhas.length || e3.puladas.join() !== '06:2027-01') falhas.push('extrato com o mês pulado (1 linha pra desfazer): ' + JSON.stringify(e3));
  const e4 = ext([], [{ recorrenciaId: 'r', competencia: '2027-01-20', status: 'valor', novoValor: 55 }]);
  if (e4.linhas.join() !== '06:40:2027-01-06,20:55:2027-01-20') falhas.push('extrato com valor de uma vez: ' + e4.linhas.join());
}

// ── "Ainda vem no mês": painel = servidor com as vezes resolvidas ──
{
  const back2 = require('../../sora-backend/src/services/aindaVemMes');
  const agora = new Date('2027-01-05T15:00:00Z');
  const base = { id: 'r', tipo: 'Gasto', valor: 40, ativa: true, frequencia: 'dias', intervalo_dias: 14, data_inicio: '2027-01-06' };
  for (const vezes_no_mes of [undefined, [{ data: '2027-01-06', estado: 'paga' }], [{ data: '2027-01-06', estado: 'pulada' }, { data: '2027-01-20', estado: 'lancada' }]]) {
    const r = { ...base, ...(vezes_no_mes ? { vezes_no_mes } : {}) };
    const f = previstosRestantesDoMes({ recorrencias: [r], agora }).map((i) => [i.chave, i.valor, i.vezes]);
    const b = back2.previstosRestantesDoMes({ recorrencias: [r], agora }).map((i) => [i.chave, i.valor, i.vezes]);
    eq(f, b, 'ainda vem ' + JSON.stringify(vezes_no_mes));
  }
}

// ── Contas do mês: Paguei só na vez mais antiga; pagas uma por vez ──
{
  const rec = { id: 'r', tipo: 'Gasto', valor: 40, descricao: 'Barbeiro', carteira: 'Inter', frequencia: 'dias', intervalo_dias: 14, data_inicio: '2027-01-06' };
  const montar = (quitacoes, ajustes = [], transacoes = []) => montarContasDoMes({
    mes: '2027-01', hoje: '2027-01-02', transacoes, recorrencias: [rec], dividas: [], quitacoes, ajustes, faturas: [], cartoes: [],
  }).map((i) => `${i.status}:${i.data.slice(8)}:${i.ocorrencia || '-'}:${i.vezProxima ? 'P' : ''}:${i.transacaoId || ''}`);
  const a = montar([]);
  if (a.join() !== 'a_vencer:06:2027-01-06:P:,a_vencer:20:2027-01-20::') falhas.push('contas sem nada: ' + a.join());
  // ⚠️ A quitação da rota traz `transacaoId` (não `id`): a vez paga tem de saber qual é.
  const b = montar([{ recorrenciaId: 'r', competencia: '2027-01', transacaoId: 'tx1', pago: true, valor: 40, data: '2027-01-02' }]);
  if (b.join() !== 'a_vencer:20:2027-01-20:P:,paga:02:2027-01-06::tx1') falhas.push('contas com 1 paga: ' + b.join());
  const c = montar([], [{ recorrenciaId: 'r', competencia: '2027-01-06', status: 'pulado' }]);
  if (c.join() !== 'a_vencer:20:2027-01-20:P:') falhas.push('contas com o dia 06 pulado: ' + c.join());
  const d = montar([], [{ recorrenciaId: 'r', competencia: '2027-01-06', status: 'pago', novoValor: 42 }]);
  if (d.join() !== 'a_vencer:20:2027-01-20:P:,paga:06:2027-01-06::') falhas.push('contas com pago sem lançamento: ' + d.join());
}

if (falhas.length) { console.error(`✗ ${falhas.length} divergência(s):`); falhas.forEach((x) => console.error(' ·', x)); process.exit(1); }
console.log(`✓ vezes do mês: painel = backend em ${n} casos sorteados`);
