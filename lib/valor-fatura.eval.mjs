// Quanto cada linha soma na fatura: o porte do painel (lib/valor-fatura.ts)
// tem de dar EXATAMENTE o mesmo que o servidor (services/valorFatura.js).
// Rodar: npm run eval:valor-fatura
import { createRequire } from 'module';
import { existsSync } from 'fs';
import * as T from './valor-fatura.ts';

let n = 0;
const falhas = [];
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };

// ── Casos do relato do Breno (14/12/2026) ──
const doBanco = (v, categoria, observacao) => ({ tipo: 'Recebimento', valor: v, categoria, observacao, transferencia: true, of_tx_id: 'OF' });
eq(T.valorNaFatura(doBanco(1240.34, 'Pagamento Cartão de Credito', 'Pagamento da fatura')), 0, 'pagamento com a categoria do cliente é neutro');
eq(T.valorNaFatura(doBanco(852.43, 'Outros', 'PAGAMENTO DE FATURA')), 0, 'pagamento como "Outros" é neutro');
eq(T.valorNaFatura(doBanco(27.28, 'Reembolso', 'MERCADOLIVRE*MERCADOLIVRE')), -27.28, 'estorno abate');
eq(T.valorNaFatura(doBanco(5, 'Reembolso', 'PAGAMENTO CASHBACK TAG')), -5, 'cashback abate');
eq(T.valorNaFatura({ tipo: 'Recebimento', valor: 9, categoria: 'Reembolso', observacao: 'PAGTO.BOLETO', transferencia: true }), -9, 'linha manual fica como antes');
eq(T.somarFatura([{ tipo: 'Gasto', valor: 333.75 }, doBanco(51.85, 'Reembolso', 'X'), doBanco(27.28, 'Reembolso', 'Y'), doBanco(1240.34, 'Pagamento Cartão de Credito', 'Pagamento da fatura')]), 254.62, 'a soma do relato (era 0,00)');

// ── Compras e créditos dos quadros "Por fatura" (Breno, 15/12/2026) ──
{
  const linhas = [{ tipo: 'Gasto', valor: 401.92 }, doBanco(51.85, 'Reembolso', 'X'), doBanco(27.28, 'Reembolso', 'Y'), doBanco(1240.34, 'Fatura', 'Pagamento da fatura'), { tipo: 'Gasto', valor: 9, ignorar_em: 'tudo' }, null];
  const p = T.partesDaFatura(linhas);
  eq(p.compras, 401.92, 'compras'); eq(p.qtdCompras, 1, 'qtd compras');
  eq(p.creditos, 79.13, 'créditos'); eq(p.qtdCreditos, 2, 'qtd créditos');
  eq(p.outros, 1249.34, 'pagamento e ignorado ficam à parte');
  eq(Math.round((p.compras - p.creditos) * 100) / 100, T.somarFatura(linhas), 'compras − créditos = a soma da fatura');
  eq(T.partesDaFatura([{ tipo: 'Gasto', valor: 55, valor_moeda: 10 }]).compras, 55, 'usa o valor que a linha mostra (moeda base)');
  eq(T.partesDaFatura([{ tipo: 'Gasto', valor: 30, transferencia: true, categoria: 'Fatura anterior' }]).compras, 30, 'saldo de fatura anterior soma');
  eq(T.partesDaFatura(null).compras, 0, 'lista vazia');
}

// ── Igual ao servidor, caso a caso ──
const caminho = new URL('../../sora-backend/src/services/valorFatura.js', import.meta.url);
if (existsSync(caminho)) {
  process.env.SUPABASE_URL ||= 'http://falso'; process.env.SUPABASE_KEY ||= 'falso';
  const B = createRequire(import.meta.url)('../../sora-backend/src/services/valorFatura.js');
  const tipos = ['Gasto', 'Recebimento', 'Transferência', null];
  const cats = ['Fatura', '💳 Fatura', 'Fatura cartão', 'Reembolso', 'Outros', 'Pagamento Cartão de Credito', 'Fatura anterior', null];
  const descs = ['Pagamento da fatura', 'PAGAMENTO DE FATURA', 'Pagamento recebido', 'Obrigado pelo pagamento', 'Pagamento com saldo', 'PAGAMENTO ON-LINE', 'Pagamento débito automático',
    'PAGTO.BOLETO', 'PGTO DEBITO CONTA', 'PAGAMENTO CASHBACK TAG', 'Estorno de compra', 'MERCADOLIVRE*MERC', 'pagamento pix', 'Crédito de parcelamento de compra', '', null];
  for (const tipo of tipos) for (const categoria of cats) for (const observacao of descs) for (const transferencia of [true, false]) for (const of_tx_id of ['OF1', null]) for (const ignorar_em of [null, 'tudo', 'fluxo']) {
    const t = { tipo, valor: 12.34, valor_moeda: ignorar_em === 'fluxo' ? 10 : undefined, categoria, observacao, transferencia, of_tx_id, ignorar_em };
    eq(T.valorNaFatura(t), B.valorNaFatura(t), `valorNaFatura ${JSON.stringify(t)}`);
    eq(T.ehPagamentoDeFatura(t), B.ehPagamentoDeFatura(t), `ehPagamentoDeFatura ${JSON.stringify(t)}`);
  }
} else console.log('(sem o repositório do backend ao lado: só os casos do relato)');

if (falhas.length) { console.error(`✗ ${falhas.length} de ${n} falharam`); falhas.slice(0, 20).forEach((f) => console.error('  ·', f)); process.exit(1); }
console.log(`✓ valor na fatura: ${n} casos, igual ao servidor`);
