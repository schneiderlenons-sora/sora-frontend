// =============================================================================
// EVAL: aba "Vale a pena?" (lib/vale-a-pena.ts).
//
//   §1 a prévia da parcela é o MESMO número do backend (valeAPena.js);
//   §2 datas e durações;
//   §3 frases do veredito: só o que foi medido, nunca contradizendo o título;
//   §4 o portão de plano: todo plano pago, menos o grátis.
//
// Rodar: npm run eval:vale-a-pena
// =============================================================================
import fs from 'node:fs';
import {
  parcelaPrevia, previaParcelamento, mesCurto, mesLongo, ultimoDiaDoMes, duracaoEmMeses, porques, TITULO, TAXA_SUPOSTA,
} from './vale-a-pena.ts';
import { podeUsar } from './plans.ts';

const falhas = []; let casos = 0;
const eq = (a, b, m) => { casos++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}\n     esperado ${JSON.stringify(b)}\n     veio     ${JSON.stringify(a)}`); };
const ok = (c, m) => eq(!!c, true, m);
const R = (reais) => Math.round(reais * 100);
const fmt = (reais) => `R$ ${reais.toFixed(2).replace('.', ',')}`;

// ── §1 prévia = backend. Os números saem de sora-backend/evals/valeAPena.eval.js.
eq(parcelaPrevia(R(7750), 12, 0.03), 77858, '§1 Price 7.750 em 12x a 3% = 778,58 (igual ao backend)');
eq(parcelaPrevia(R(100), 3, 0), 3334, '§1 sem juros arredonda pra cima: 33,34');
eq(parcelaPrevia(R(100), 1, 0.03), R(100), '§1 1x não tem juros');
eq(TAXA_SUPOSTA, 0.03, '§1 a taxa suposta é a mesma do backend (3% ao mês)');
eq(previaParcelamento(R(7750), 12, 'nao_sei', 0), { parcela: 77858, total: 77858 * 12, suposta: true }, '§1 "não sei" supõe 3%');
eq(previaParcelamento(R(1000), 10, 'sim', R(120)), { parcela: R(120), total: R(1200), suposta: false }, '§1 "sim" com a parcela informada');
eq(previaParcelamento(R(1000), 10, 'sim', 0).suposta, true, '§1 "sim" sem parcela supõe a taxa');
eq(previaParcelamento(R(1000), 3, 'nao', 0), { parcela: 33334, total: R(1000), suposta: false }, '§1 sem juros paga o preço');
eq(previaParcelamento(0, 12, 'nao', 0), null, '§1 sem preço não há prévia');
eq(previaParcelamento(R(100), 1, 'nao', 0), null, '§1 1x não é parcelamento');
// O porte tem de continuar sendo porte: se o backend mudar a taxa, este eval quebra.
const back = fs.readFileSync(new URL('../../sora-backend/src/services/valeAPena.js', import.meta.url), 'utf8');
ok(/const TAXA_SUPOSTA = 0\.03;/.test(back), '§1 backend ainda supõe 3% (senão, atualizar o porte)');
ok(/if \(!\(i > 0\)\) return Math\.ceil\(preco \/ n\);/.test(back), '§1 backend ainda arredonda o sem-juros pra cima');

// ── §2 datas
eq(mesCurto('2028-01'), 'jan/2028', '§2 mês curto');
eq(mesLongo('2027-11'), 'novembro de 2027', '§2 mês longo');
eq(ultimoDiaDoMes('2028-02'), '2028-02-29', '§2 fevereiro bissexto');
eq(ultimoDiaDoMes('2027-02'), '2027-02-28', '§2 fevereiro comum');
eq(ultimoDiaDoMes('2026-12'), '2026-12-31', '§2 dezembro');
eq(duracaoEmMeses(0.4), 'menos de 1 mês', '§2 menos de 1 mês');
eq(duracaoEmMeses(1), '1 mês', '§2 1 mês');
eq(duracaoEmMeses(1.5), '1 mês e meio', '§2 1 mês e meio');
eq(duracaoEmMeses(4.5), '4 meses e meio', '§2 4 meses e meio');
eq(duracaoEmMeses(4.8), '5 meses', '§2 arredonda 4,8 pra 5');
eq(duracaoEmMeses(0.8), '1 mês', '§2 0,8 vira 1 mês');
eq(duracaoEmMeses(null), '', '§2 sem número, sem texto');

// ── §3 frases
const base = (over = {}) => ({
  compra: { forma: 'parcelado', preco: R(7750), parcelas: 12, parcela: 77858, totalPago: 934296, juros: 159296, taxa: 0.03, taxaSuposta: true },
  tier: 'veredito', veredito: 'nao',
  regras: { ocupacao: false, todoMesPositivo: true, reserva: true, cartao: false, faturasEmDia: true },
  faltando: [],
  numeros: { parcela: 77858, total: 934296, parcelas: 12, caixa: R(34967), renda: R(9211), saida: R(7116), folga: R(2095), limiteDisponivel: R(7540), ocupacao: 0.37, reservaAlvo: R(7116) },
  noCartao: true, comprometimento: { antes: 0.77, depois: 0.86 }, caixaDepois: null, mesesDeSobra: 4.5,
  metas: [], guardar: null, ateQuanto: R(6250),
  ...over,
});
const nao = porques(base(), fmt);
ok(nao[0].includes('limite') && nao[0].includes('R$ 9342,96'), '§3 "não" pelo cartão diz o total travado no limite');
ok(nao.some((t) => t.includes('37%')), '§3 também diz que a parcela passa dos 30%');

const vistaSem = porques(base({ compra: { forma: 'vista', preco: R(50000), parcelas: 1, parcela: R(50000), totalPago: R(50000), juros: 0, taxa: 0, taxaSuposta: false }, regras: { ocupacao: true, todoMesPositivo: true, reserva: false, cartao: true, faturasEmDia: true, temODinheiro: false, mesFechaPositivo: true }, caixaDepois: -R(15033) }), fmt);
ok(vistaSem[0].startsWith('Hoje você tem R$ 34967,00'), '§3 à vista sem dinheiro começa pelo caixa');

const cuidado = porques(base({ veredito: 'cuidado', regras: { ocupacao: false, todoMesPositivo: true, reserva: true, cartao: true, faturasEmDia: false } }), fmt);
eq(cuidado.length, 2, '§3 "cuidado": a ocupação e a fatura vencida');
ok(cuidado.every((t) => !/compraria|Pode comprar/.test(t)), '§3 a frase nunca repete nem contradiz o título');

const pode = porques(base({ veredito: 'pode', regras: { ocupacao: true, todoMesPositivo: true, reserva: true, cartao: true, faturasEmDia: true }, numeros: { ...base().numeros, ocupacao: 0.12 } }), fmt);
eq(pode, ['A parcela usa 12% do que sobra por mês e todo mês continua fechando positivo.'], '§3 "pode" parcelado');

eq(porques(base({ tier: 'parcial', veredito: null }), fmt), [], '§3 sem veredito não há porquê');
eq(Object.keys(TITULO).sort(), ['cuidado', 'nao', 'pode'], '§3 um título por veredito');

// ── §4 plano
eq(podeUsar('gratis', 'vale_a_pena'), false, '§4 grátis não tem');
eq(podeUsar('inativo', 'vale_a_pena'), false, '§4 sem plano não tem');
for (const p of ['basico', 'kit', 'premium', 'platinum']) eq(podeUsar(p, 'vale_a_pena'), true, `§4 ${p} tem`);
const rota = fs.readFileSync(new URL('../../sora-backend/src/routes/valeAPena.js', import.meta.url), 'utf8');
ok(/const PLANOS = \['basico', 'kit', 'premium', 'platinum'\];/.test(rota), '§4 o backend libera os mesmos planos');

if (falhas.length) {
  console.log(`\n❌ ${falhas.length} de ${casos} falharam:\n`);
  for (const f of falhas) console.log('  - ' + f);
  process.exit(1);
}
console.log(`✅ vale-a-pena: ${casos} ok`);
