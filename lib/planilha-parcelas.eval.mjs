// EVAL: planilha de parcelas do banco (lib/planilha-parcelas.ts + lib/pdf-tabela.ts).
// Números INVENTADOS no formato do "Demonstrativo Descritivo de Crédito".
// Rodar: npm run eval:planilha-parcelas
import { lerPlanilhaParcelas, celulasEmLinhas, valorDaParcelaEm, saldoDaPlanilhaDepois } from './planilha-parcelas.ts';
import { linhasDaTabela } from './pdf-tabela.ts';
import { csvParaLinhas } from './importar-tabela.ts';

const falhas = []; let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`); };
const br = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const HOJE = '2027-01-20';

// SAC inventado: 240 parcelas a partir de 10/03/2025, 22 pagas.
const TOTAL = 240, PAGAS = 22;
const venc = (i) => { const d = new Date(Date.UTC(2025, 2 + i, 10)); return d.toISOString().slice(0, 10); };
const dBR = (iso) => iso.split('-').reverse().join('/');
const esperado = [];
const tabela = [];
let saldo = 180000;
for (let i = 0; i < TOTAL; i++) {
  const amort = i === TOTAL - 1 ? saldo : 750; const juros = saldo * 0.008; const mip = 90.12, dfi = 20.5;
  saldo = Math.max(0, Math.round((saldo - amort) * 100) / 100);
  const valor = Math.round((amort + juros + mip + dfi + 25) * 100) / 100;
  esperado.push({ numero: i + 1, vencimento: venc(i), valor, saldo });
  tabela.push([String(i + 1), dBR(venc(i)), br(amort), br(juros), '1,000707', br(mip), br(dfi), '0,00', '25,00', i === 13 ? '7,10' : '0,00', i === 13 ? '1,20' : '0,00', '0,00', '0,00', '1,000707', '0,00', i < PAGAS ? 'Paga' : 'Projetada', br(valor), br(saldo)]);
}
const CAB = [
  'Banco Exemplo Demonstrativo Descritivo de Crédito (DDC)', 'Nome: FULANO DE TAL CPF: 000.000.000-00 Agência: 0001 Conta: 12345-6',
  'Emitido em 9.12.2026 ás 20:13:27', 'Prazo total operação: 240 Prazo remanescente: 218',
  'Data do vencimento da última parcela 10/02/2045 Sistema de amortização SAC',
  'Taxa de Juros (mensal): 0,834755100% Taxa de Juros (anual): 10,017061200%',
  'Demonstrativo da Evolução de Saldo Devedor', 'Parcela Vencimento Parcela Amortização Juros … Situação da Parcela Valor Total da Parcela Saldo Devedor',
];
const texto = tabela.map((l) => l.join(' '));
const OPER = ['Operação: Implantacao de contrato - Esteira Data: 10/02/2025 Valor da Operação: 180.000,00', 'Operação: Pula parcela Data: 10/04/2025 Valor da Operação: 2.946,00'];
const completo = [...CAB, OPER[0], texto[0], OPER[1], ...texto.slice(1)];
const so = (r) => r.parcelas.map(({ paga, ...p }) => p);

// 1. O formato do banco
let r = lerPlanilhaParcelas(completo, HOJE);
eq(so(r), esperado, '1. todas as parcelas, valor total e saldo');
eq([r.pagas, r.pagasDoArquivo, r.deduzido, r.taxaMensal, r.valorContrato, r.avisos], [22, true, false, 0.8348, 180000, []], '1. resumo do arquivo');
eq(JSON.stringify(r).includes('FULANO'), false, '1. nenhum dado pessoal sai do leitor');

// 2. Arquivo cortado: avisa
r = lerPlanilhaParcelas(completo.slice(0, 150), HOJE);
eq(r.avisos.length === 1 && /240 parcelas/.test(r.avisos[0]), true, '2. arquivo cortado avisa');
// 3. Buraco no PASSADO (pula parcela) não incomoda; no futuro avisa
eq(lerPlanilhaParcelas(completo.filter((l) => !/^[23] /.test(l)), HOJE).avisos, [], '3. buraco no passado');
eq(lerPlanilhaParcelas(completo.filter((l) => !/^100 /.test(l)), HOJE).avisos, ['Não encontrei a parcela 100.'], '3. buraco no futuro');
// 4. Outras situações
r = lerPlanilhaParcelas(completo.map((l) => l.replace(/Projetada/, 'A vencer')), HOJE);
eq([r.pagas, r.deduzido], [22, false], '4. "A vencer"');
r = lerPlanilhaParcelas(completo.map((l) => (/^22 /.test(l) ? l.replace('Paga', 'Vencida') : l)), HOJE);
eq(r.pagas, 21, '4. parcela vencida não conta como paga');

// 5. Outro banco, sem situação: colunas deduzidas, pagas pela data
const outro = esperado.map((p, i) => `${p.numero}/240 ${dBR(p.vencimento)} 750,00 ${br(p.valor - 750)} ${br(p.valor)} ${br(p.saldo)}`);
r = lerPlanilhaParcelas(outro, HOJE);
eq([so(r), r.deduzido, r.pagas, r.pagasDoArquivo], [esperado, true, 23, false], '5. genérico');
r = lerPlanilhaParcelas(esperado.map((p) => `${p.numero} ${dBR(p.vencimento)} ${br(p.saldo + 750)} 750,00 ${br(p.valor - 750)} ${br(p.valor)} ${br(p.saldo)}`), HOJE);
eq(so(r).slice(0, 200), esperado.slice(0, 200), '5. saldo anterior + saldo atual: vale o atual');
r = lerPlanilhaParcelas(esperado.slice(29).map((p) => `${p.numero} ${dBR(p.vencimento)} ${br(p.valor)}`), HOJE);
eq([r.pagas, r.parcelas[0].saldo, r.avisos.length], [29, null, 1], '5. só o que falta e sem saldo');
// Price: parcela fixa não é confundida com saldo
let s2 = 10000; const price = [];
for (let i = 1; i <= 24; i++) { const j = s2 * 0.02; const a = 528.71 - j; s2 = Math.max(0, s2 - a); price.push([i, venc(i), j, a, 528.71, s2]); }
r = lerPlanilhaParcelas(price.map(([i, v, j, a, p, s]) => `${i} ${dBR(v)} ${br(j)} ${br(a)} ${br(p)} ${br(s)}`), HOJE);
eq([r.parcelas[0].valor, r.parcelas[9].valor, r.parcelas[0].saldo], [528.71, 528.71, 9671.29], '5. tabela Price');

// 6. Planilha e CSV
const iso = esperado.map((p) => [p.numero, new Date(`${p.vencimento}T00:00:00Z`), p.valor, p.saldo]);
eq(so(lerPlanilhaParcelas(celulasEmLinhas([['Parcela', 'Vencimento', 'Valor', 'Saldo'], ...iso]), HOJE)), esperado, '6. Excel');
const csv = ['Parcela;Vencimento;Valor;Saldo', ...esperado.map((p) => `${p.numero};${dBR(p.vencimento)};R$ ${br(p.valor)};R$ ${br(p.saldo)}`)].join('\n');
eq(so(lerPlanilhaParcelas(celulasEmLinhas(csvParaLinhas(csv)), HOJE)), esperado, '6. CSV');

// 7. O que não é planilha
for (const [l, m] of [[[], 'vazio'], [['Extrato', '10/12 MERCADO 50,00'], 'extrato'], [['1 10/12/2026 sem valor', '2 10/01/2027 idem'], 'sem dinheiro'], [['2 31/02/2027 10,00', '3 30/02/2027 10,00'], 'data impossível']])
  eq(lerPlanilhaParcelas(l, HOJE), null, `7. ${m}`);

// 8. Montagem das linhas do PDF: página normal e girada, células desalinhadas
const itens = []; // coordenadas "de tela": x pra direita, y pra baixo
tabela.slice(0, 40).forEach((l, i) => l.forEach((s, c) => itens.push({ s, x: 20 + c * 45, y: 50 + i * 9 + (c % 3) * 0.6 })));
const normal = itens.map((t) => ({ str: t.s, width: 20, transform: [6, 0, 0, 6, t.x, 595 - t.y] }));
const girada = itens.map((t) => ({ str: t.s, width: 20, transform: [0, 6, -6, 0, t.y, t.x] }));
eq(linhasDaTabela(normal, [1, 0, 0, -1, 0, 595]), texto.slice(0, 40), '8. página normal');
eq(linhasDaTabela(girada, [0, 1, 1, 0, 0, 0]), texto.slice(0, 40), '8. página girada');
eq(linhasDaTabela([{ str: 'Proje', width: 12, transform: [1, 0, 0, 1, 10, 5] }, { str: 'tada', width: 9, transform: [1, 0, 0, 1, 22.1, 5] }], [1, 0, 0, -1, 0, 100]), ['Projetada'], '8. palavra partida');

// 9. O valor de cada mês
const div = { valor_parcela: 1999, parcelas_pagas: 22, cronograma_proximas: esperado.slice(21, 46) };
eq(valorDaParcelaEm(div, '2027-01-10'), 1999, '9. a próxima usa o valor da dívida (pode ter sido corrigido)');
eq(valorDaParcelaEm(div, '2027-02'), esperado[23].valor, '9. mês seguinte pela planilha');
eq(valorDaParcelaEm(div, '2026-12'), esperado[21].valor, '9. a que acabou de ser paga');
eq(valorDaParcelaEm(div, '2035-01'), esperado[45].valor, '9. além da janela: a última conhecida');
eq(valorDaParcelaEm({ valor_parcela: 500 }, '2027-02'), 500, '9. sem planilha: como sempre');
eq([saldoDaPlanilhaDepois(div), saldoDaPlanilhaDepois({ valor_parcela: 1 })], [esperado[22].saldo, null], '9. saldo depois de pagar');

if (falhas.length) { console.error(`✗ ${falhas.length} de ${n}\n` + falhas.map((x) => '  - ' + x.slice(0, 400)).join('\n')); process.exit(1); }
console.log(`✓ planilha-parcelas: ${n}/${n}`);
