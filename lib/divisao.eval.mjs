// =============================================================================
// EVAL: compra dividida — o lado do painel (lib/divisao.ts).
// `parteDoOutro`/`chavePessoa`/`pedidoDoFormulario` comparados caso a caso com
// o backend (services/divisaoCompra.js): a prévia da tela tem de dar o mesmo
// número que o servidor grava.
// Rodar:  npm run eval:divisao
// =============================================================================
import { createRequire } from 'module';
import {
  chavePessoa, parteDoOutro, divisaoDaLinha, pessoasDaFatura, mensagemCobranca, linkWhatsApp, pedidoDoFormulario,
  motivoNaoDivide, mensagemCobrancaGasto, faltaDoGasto, mesDaFatura, nomeDoItem, mensagemCobrancaVarios, textoDesfazer,
} from './divisao.ts';
import { selecionarDaFatura } from './fatura-lista.ts';
import { competenciaAtual, competenciaVizinha, cicloPorCompetencia } from './ciclo-fatura.ts';

const require = createRequire(import.meta.url);
const B = require('../../sora-backend/src/services/divisaoCompra.js');

const falhas = [];
let total = 0;
const eq = (a, b, m) => {
  total++;
  if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}\n     esperado ${JSON.stringify(b)}\n     veio     ${JSON.stringify(a)}`);
};

// ── 1. espelho do backend ────────────────────────────────────────────────────
let difs = 0, casos = 0;
const valores = [];
for (let c = 0; c <= 2000; c += 7) valores.push(c / 100);
valores.push(300, 300.01, 1500, 0.01, 0.02, 99999.99, -5, NaN);
const divs = [{ modo: 'metade' }, { modo: 'valor', valor: 1 }, { modo: 'valor', valor: 7.5 }, { modo: 'valor', valor: 150 }, { modo: 'valor', valor: 0 }, { modo: 'valor', valor: 20.004 }, null];
for (const v of valores) for (const d of divs) {
  casos++;
  if (parteDoOutro(v, d) !== B.parteDoOutro(v, d)) difs++;
}
eq(difs, 0, `parteDoOutro igual ao backend em ${casos} casos`);
const nomes = ['Esposa', '  ESPÔSA ', 'João-Pedro', 'maria  da silva', '', null, 'Zé', 'Ana (irmã)'];
eq(nomes.map(chavePessoa), nomes.map(B.chavePessoa), 'chavePessoa igual ao backend');
const forms = [
  { ativo: true, com: 'Esposa', modo: 'metade', valor: 0 },
  { ativo: true, com: '  Minha   esposa ', modo: 'valor', valor: 150.004 },
  { ativo: true, com: '', modo: 'metade', valor: 0 },
  { ativo: true, com: 'Esposa', modo: 'valor', valor: 0 },
  { ativo: true, com: 'x'.repeat(61), modo: 'metade', valor: 0 },
];
eq(forms.map((f) => pedidoDoFormulario(f).ok), forms.map((f) => B.validarDivisao({ com: f.com, modo: f.modo, valor: f.valor }).ok),
  'o formulário aceita e recusa o mesmo que o servidor');
eq(pedidoDoFormulario(forms[1]), { ok: true, divisao: { com: 'Minha esposa', modo: 'valor', valor: 150 } }, 'pedido limpo (nome e centavos)');
eq(pedidoDoFormulario({ ativo: false, com: 'x', modo: 'metade', valor: 0 }), { ok: true, divisao: null }, 'sem dividir: pedido nulo');

// ── 2. ler a divisão gravada ─────────────────────────────────────────────────
eq(divisaoDaLinha({ valor: 300, dividida_com: 'Esposa', parte_outro: 150 }), { com: 'Esposa', modo: 'metade' }, 'metade gravada volta como metade');
eq(divisaoDaLinha({ valor: 300.01, dividida_com: 'Esposa', parte_outro: 150 }), { com: 'Esposa', modo: 'metade' }, 'metade com centavo ímpar também');
eq(divisaoDaLinha({ valor: 300, dividida_com: 'Esposa', parte_outro: 100 }), { com: 'Esposa', modo: 'valor', valor: 100 }, 'valor fixo volta como valor');
eq(divisaoDaLinha({ valor: 300 }), null, 'sem divisão: null');

// ── 3. quem deve quanto nesta fatura ─────────────────────────────────────────
const linhas = [
  { id: 'g3', tipo: 'Gasto', valor: 300, data: '2026-11-20', observacao: 'Geladeira', dividida_com: 'Esposa', parte_outro: 150, parcela_num: 3, parcela_total: 10 },
  { id: 'm', tipo: 'Gasto', valor: 80, data: '2026-11-10', observacao: 'Mercado', dividida_com: 'ESPOSA', parte_outro: 40 },
  { id: 'c', tipo: 'Gasto', valor: 60, data: '2026-11-12', observacao: 'Cinema', dividida_com: 'Pedro', parte_outro: 30 },
  { id: 'sem', tipo: 'Gasto', valor: 99, data: '2026-11-13', observacao: 'Só meu' },
  { id: 'est', tipo: 'Recebimento', valor: 50, data: '2026-11-14', observacao: 'Estorno', dividida_com: 'Esposa', parte_outro: 25 },
];
const acertos = [
  { id: 'a1', pessoa: 'esposa', valor: 100, forma: 'registro' },
  { id: 'a2', pessoa: 'Ana', valor: 20, forma: 'registro' },
];
const ps = pessoasDaFatura(linhas, acertos);
eq(ps.map((p) => [p.nome, p.devido, p.recebido, p.aReceber]),
  [['Esposa', 190, 100, 90], ['Pedro', 30, 0, 30], ['Ana', 0, 20, 0]],
  'soma por pessoa (mesma pessoa com grafias diferentes), desconta o acertado; quem mais deve primeiro');
eq(ps[0].compras.map((c) => [c.id, c.parte, c.parcela]), [['m', 40, null], ['g3', 150, '3/10']], 'compras dela, por data, com a parcela');
eq(ps.find((p) => p.nome === 'Ana').acertos.length, 1, 'acerto de quem não tem compra na fatura continua aparecendo');
eq(pessoasDaFatura([{ id: 'x', tipo: 'Gasto', valor: 10, dividida_com: 'E', parte_outro: 10 }], [{ id: 'a', pessoa: 'E', valor: 50, forma: 'registro' }])[0].aReceber, 0,
  'pagou a mais: a receber não fica negativo');
eq(pessoasDaFatura([{ id: 'x', tipo: 'Gasto', valor: 10, dividida_com: 'Bia', parte_outro: 5 }, { id: 'y', tipo: 'Gasto', valor: 10, dividida_com: 'BIA', parte_outro: 5 }, { id: 'z', tipo: 'Gasto', valor: 10, dividida_com: 'BIA', parte_outro: 5 }])[0].nome,
  'BIA', 'nome exibido = grafia mais usada');

// ── 4. a mensagem ────────────────────────────────────────────────────────────
const fmt = (v) => `R$ ${v.toFixed(2).replace('.', ',')}`;
const msg = mensagemCobranca({ nome: 'Esposa', cartao: 'Itaú Platinum', fatura: 'dezembro', aReceber: 90, recebido: 100, compras: ps[0].compras, fmt });
eq(msg, 'Oi, Esposa! Sua parte na fatura do Itaú Platinum (dezembro) deu R$ 90,00.\n\n• Mercado: R$ 40,00\n• Geladeira (3/10): R$ 150,00\n\nJá descontei os R$ 100,00 que você pagou.',
  'mensagem com as compras e o que já foi pago');
const muitas = Array.from({ length: 15 }, (_, i) => ({ id: `${i}`, descricao: `C${i}`, data: '2026-11-01', valor: 2, parte: 1, parcela: null }));
const m2 = mensagemCobranca({ nome: 'P', cartao: 'C', fatura: 'nov', aReceber: 15, recebido: 0, compras: muitas, fmt });
eq([m2.split('\n').filter((l) => l.startsWith('•')).length, m2.includes('e mais 3 compras'), m2.includes('descontei')], [13, true, false], 'muitas compras: 12 + "e mais"');
eq(mensagemCobranca({ nome: 'P', cartao: 'C', fatura: 'nov', aReceber: 5, recebido: 0, compras: [{ id: '1', descricao: 'TV 3/10', data: '', valor: 10, parte: 5, parcela: '3/10' }], fmt }).includes('TV 3/10: R$ 5,00'),
  true, 'parcela que já está no nome não repete');
eq(linkWhatsApp('Oi, Ana! R$ 5,00 & mais'), 'https://wa.me/?text=Oi%2C%20Ana!%20R%24%205%2C00%20%26%20mais', 'link do WhatsApp com o texto codificado');

// ── gasto de conta (211): motivoNaoDivide é ESPELHO do backend ─────────────
{
  const txs = [
    null,
    { tipo: 'Gasto', categoria: 'Moradia', pago: true },
    { tipo: 'Gasto', categoria: 'Moradia', pago: false },
    { tipo: 'Gasto', categoria: 'Moradia', pago: true, of_tx_id: 'x' },
    { tipo: 'Gasto', categoria: 'Moradia', pago: false, of_tx_id: 'x' },
    { tipo: 'Gasto', categoria: 'Moradia', pago: true, moeda: 'USD' },
    { tipo: 'Gasto', categoria: '💳 Fatura', pago: true },
    { tipo: 'Gasto', categoria: 'Fatura anterior' },
    { tipo: 'Gasto', categoria: 'Transferências' },
    { tipo: 'Gasto', categoria: 'Ajuste' },
    { tipo: 'Gasto', categoria: 'Luz', transferencia: true },
    { tipo: 'Recebimento', categoria: 'Salário' },
    { tipo: 'Gasto', categoria: 'Luz' },
  ];
  const carteiras = [null, undefined, { tipo: 'Crédito' }, { tipo: 'Crédito', of_conta_id: 'c' }, { tipo: 'Corrente' }, { tipo: 'Corrente', of_conta_id: 'o' }, { tipo: 'Dinheiro', of_conta_id: null }];
  for (const t of txs) for (const c of carteiras) {
    eq(motivoNaoDivide(t, c), B.motivoNaoDivide(t, c), `motivoNaoDivide igual ao backend: ${JSON.stringify(t)} × ${JSON.stringify(c)}`);
  }
  eq(faltaDoGasto(261, []), { recebido: 0, aReceber: 261 }, 'gasto sem acerto: falta tudo');
  eq(faltaDoGasto(261, [{ valor: 100 }, { valor: 61.005 }]), { recebido: 161.01, aReceber: 99.99 }, 'gasto com acertos: desconta em centavos');
  eq(faltaDoGasto(261, [{ valor: 300 }]), { recebido: 300, aReceber: 0 }, 'pagou a mais: falta 0, nunca negativo');
  eq(mensagemCobrancaGasto({ nome: 'Ana', descricao: 'Boleto', parte: 261, aReceber: 261, recebido: 0, fmt }), 'Oi, Ana! Sua parte em "Boleto" deu R$ 261,00.', 'cobrança do gasto');
  eq(mensagemCobrancaGasto({ nome: 'Ana', descricao: 'Boleto', parte: 261, aReceber: 161, recebido: 100, fmt }).endsWith('Falta R$ 161,00.'), true, 'cobrança com parte já paga');
}

// ── "Divididos" (dez/2026): mensagens e textos ───────────────────────────────
{
  const fmt = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
  const gasto = (n, falta, recebido = 0) => ({ chave: 'g:' + n, tipo: 'gasto', descricao: 'Conta ' + n, data: '2026-12-05', parte: falta + recebido, recebido, falta });
  const fatura = { chave: 'f:c:2027-01', tipo: 'fatura', descricao: 'Fatura Nubank', competencia: '2027-01', data: '2027-01-01', parte: 80, recebido: 0, falta: 80, compras: [{}, {}] };
  eq(mesDaFatura('2026-12', 2026), 'dezembro', 'mês da fatura no ano de hoje');
  eq(mesDaFatura('2027-01', 2026), 'janeiro de 2027', 'mês da fatura noutro ano');
  eq(mesDaFatura(null, 2026), '', 'sem competência não inventa mês');
  eq(nomeDoItem(fatura, 2026), 'Fatura Nubank de janeiro de 2027', 'nome da fatura');
  eq(mensagemCobrancaVarios({ nome: 'Ana', itens: [gasto(1, 10.1), gasto(2, 20.2), fatura], anoDeHoje: 2026, fmt }),
    'Oi, Ana! Sua parte no que dividimos deu R$ 110,30.\n\n• Conta 1 (05/12): R$ 10,10\n• Conta 2 (05/12): R$ 20,20\n• Fatura Nubank de janeiro de 2027 (2 compras): R$ 80,00', 'cobrança de vários');
  eq(mensagemCobrancaVarios({ nome: 'Ana', itens: [gasto(1, 10, 5), gasto(2, 20)], anoDeHoje: 2026, fmt }).endsWith('Já descontei o que você pagou.'), true, 'avisa que já descontou');
  const longa = mensagemCobrancaVarios({ nome: 'Ana', itens: Array.from({ length: 23 }, (_, i) => gasto(i, 1)), anoDeHoje: 2026, fmt });
  eq([longa.includes('deu R$ 23,00'), longa.includes('• e mais 3 itens: R$ 3,00')], [true, true], 'lista longa é cortada, o total não');
  eq(textoDesfazer({ forma: 'registro', valor: 10, nome: 'Ana', fmt }), 'A parte de Ana volta a constar como a receber.', 'desfazer simples');
  eq(textoDesfazer({ forma: 'vincular', valor: 10, nome: 'Ana', itens: 3, fmt }).includes('quitou 3 lançamentos'), true, 'desfazer avisa que volta tudo');
}

// ── "Divididos" × detalhe da fatura: a MESMA compra na MESMA fatura ──────────
// O servidor diz em qual fatura a compra dividida cai; o detalhe do cartão
// escolhe os lançamentos de cada fatura. Se divergirem, o que foi pago numa
// tela não aparece como pago na outra.
//
// ⚠️ Há UMA situação em que o próprio detalhe se contradiz: quando a fatura de
// hoje é agrupada pelo vínculo do banco (critério 'bill') e as vizinhas pela
// data. A compra vinculada de data antiga aparece em DUAS faturas, e a compra
// do ciclo ainda sem vínculo não aparece em NENHUMA. Aqui cada compra tem de
// cair em exatamente uma: cobrar em dobro, ou sumir com a dívida, é pior.
{
  const L = require('../../sora-backend/src/services/divisoesLista.js');
  let semente = 7;
  const r = (n) => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente % n; };
  const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
  let dif = 0, comparados = 0, peloBanco = 0, exemplo = '', duas = 0, nenhuma = 0;
  for (let k = 0; k < 400; k++) {
    const cartao = {
      id: 'c', nome: 'Cartão', tipo: 'Crédito', dia_fechamento: r(10) === 0 ? null : 1 + r(31), dia_vencimento: r(12) === 0 ? null : 1 + r(31),
      fechamento_dia_proxima: [true, false, null][r(3)], of_conta_id: r(2) ? 'of' : null, of_bill_atual: r(3) === 0 ? 'B' : null,
    };
    const hojeReal = new Date().toISOString().slice(0, 10);
    const atual = competenciaAtual(cartao, hojeReal);
    const t0 = Date.parse(hojeReal + 'T12:00:00Z');
    const txs = Array.from({ length: 25 }, (_, i) => {
      const d = t0 + (r(150) - 75) * 864e5;
      return {
        id: 't' + i, tipo: 'Gasto', categoria: 'Lazer', valor: 10, data: ymd(d) + (r(2) ? 'T12:00:00' : ''), wallet_id: 'c', carteira_nome: 'Cartão',
        of_tx_id: cartao.of_conta_id ? 'x' + i : null,
        of_bill_post_date: cartao.of_conta_id && r(2) ? ymd(d + r(4) * 864e5) : null,
        of_bill_id: cartao.of_bill_atual && r(3) === 0 ? 'B' : cartao.of_conta_id && r(4) === 0 ? 'A' : null,
        parcela_num: r(4) === 0 ? 1 + r(6) : null, parcela_total: null,
      };
    });
    const billVale = !!cartao.of_bill_atual && L.billValeHoje(cartao, txs.filter((t) => t.of_bill_id === 'B'), hojeReal);
    if (billVale) peloBanco++;
    const servidor = new Map(txs.map((t) => [t.id, L.competenciaDaCompra(t, cartao, { hoje: hojeReal, billVale })]));
    for (let off = -2; off <= 2; off++) {
      const comp = off === 0 ? atual : competenciaVizinha(cartao, atual, off);
      const naTela = new Set(selecionarDaFatura([txs], cartao, cicloPorCompetencia(cartao, comp), off === 0).map((t) => t.id));
      for (const t of txs) {
        comparados++;
        const tela = naTela.has(t.id), serv = servidor.get(t.id) === comp;
        if (billVale && t.of_bill_id === 'B' && off !== 0 && tela && servidor.get(t.id) === atual) { duas++; continue; }
        if (billVale && t.of_bill_id !== 'B' && off === 0 && !tela && serv) { nenhuma++; continue; }
        if (tela !== serv) { dif++; exemplo ||= JSON.stringify({ cartao, t, comp, servidor: servidor.get(t.id), naTela: naTela.has(t.id), billVale }); }
      }
    }
  }
  eq([dif, exemplo], [0, ''], `compra na mesma fatura nas duas telas (${comparados} comparações)`);
  eq([peloBanco > 20, duas > 0, nenhuma > 0], [true, true, true], 'o sorteio cobre a fatura apontada pelo banco');
}

console.log(`${total} verificações · ${falhas.length ? `${falhas.length} FALHAS` : 'todas ok'}`);
if (falhas.length) { for (const f of falhas) console.log('  ✘ ' + f); process.exit(1); }
