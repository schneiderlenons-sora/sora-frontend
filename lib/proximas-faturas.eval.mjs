// Trava a soma do card "Próximas faturas" (lib/proximas-faturas.ts).
// Rodar: npm run eval:proximas-faturas
import { somarProximasFaturas as somar, linhaDasFaturas as linha } from './proximas-faturas.ts';

let falhas = 0;
let n = 0;
const t = (nome, cond) => { n += 1; if (!cond) { falhas += 1; console.log('  ✗', nome); } };
const dd = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const c = (fatura, limite = 0, venc = null, faturaBase = fatura) => ({ fatura, faturaBase, limite, venc });

const a = somar([c(1000.1, 5000, '2027-01-10'), c(234.55, 2000, '2026-12-28'), c(0, 1000, '2026-12-25')]);
t('soma só o que tem a pagar', a.total === 1234.65 && a.qtd === 2);
t('vencimento mais próximo ignora fatura zerada', a.venc === '2026-12-28');
t('uso do limite conta todos os cartões com limite', a.usoLimite === Math.round((1234.65 / 8000) * 100));
t('linha com várias', linha(a, true, dd) === '2 faturas, 1ª em 28/12');
t('linha cabe no card pequeno', linha(a, true, dd).length <= 24);

const b = somar([c(-50, 1000, '2026-12-20'), c(300, 0, '2027-01-05')]);
t('crédito não abate a soma de outro cartão', b.total === 300 && b.qtd === 1);
t('crédito não puxa o vencimento', b.venc === '2027-01-05');
t('uso não fica negativo', b.usoLimite === 0);
t('uma fatura', linha(b, true, dd) === 'Vence 05/01');

const m = somar([c(100, 1000, '2027-01-02', 550), c(200, 0, '2027-01-09', null), c(null, 500, null, null)]);
t('outra moeda entra convertida', m.total === 550);
t('sem câmbio e carregando ficam fora e são contados', m.fora === 2 && m.qtd === 1);
t('limite em outra moeda não entra no uso', m.usoLimite === null);

const v = somar([]);
t('sem cartão', v.total === 0 && v.qtd === 0 && v.venc === null && v.usoLimite === null);
t('linha sem cartão', linha(v, false, dd) === 'Nenhum cartão');
t('linha sem fatura', linha(somar([c(0, 100)]), true, dd) === 'Nenhuma fatura a pagar');
t('linha carregando', linha(somar([c(null, 100, null, null)]), true, dd) === 'Calculando as faturas');
t('uso limitado a 100%', somar([c(900, 500, '2027-01-01')]).usoLimite === 100);

console.log(falhas ? `❌ proximas-faturas: ${falhas} de ${n} falharam` : `✅ proximas-faturas: ${n} ok`);
if (falhas) process.exit(1);
