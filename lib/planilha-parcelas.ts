// =============================================================================
// Planilha de parcelas do banco → parcelas da dívida.
//
// Pedido (Breno, dez/2026): financiamento imobiliário com parcela que muda todo
// mês. O banco entrega um PDF com número, vencimento, valor e saldo devedor de
// cada parcela; a pessoa quer guardar isso na Sora e ir registrando os
// pagamentos.
//
// DOIS JEITOS DE LER, nesta ordem:
//   1. COM SITUAÇÃO ("Demonstrativo Descritivo de Crédito" do Itaú): cada linha
//      traz "Paga" ou "Projetada" e, depois dela, o valor total e o saldo.
//   2. GENÉRICO (outros bancos, planilha): número + vencimento + colunas de
//      dinheiro. O saldo é a maior coluna que vai caindo; a parcela, a maior
//      das outras. É dedução, então a tela pede pra conferir.
//
// ⚠️ SÓ NÚMEROS SAEM DAQUI. O PDF traz nome, CPF, agência e contrato: nada
// disso é lido nem enviado.
// ⚠️ Linha que não é parcela ("Operação: Pula parcela…") fica de fora por não
// começar com número + data. A numeração pode então ter buraco: os avisos dizem
// quando isso importa (parcela FUTURA faltando), e o backend aceita.
//
// Pura, sem IA. Travada em `eval:planilha-parcelas`.
// =============================================================================

export interface ParcelaLida {
  numero: number;
  vencimento: string;          // YYYY-MM-DD
  valor: number;
  saldo: number | null;        // saldo devedor depois desta parcela
  paga: boolean | null;        // null = o arquivo não diz
}

export interface PlanilhaLida {
  parcelas: ParcelaLida[];
  pagas: number;               // quantas já foram pagas, segundo o arquivo
  pagasDoArquivo: boolean;     // false = deduzido pela data de hoje
  deduzido: boolean;           // colunas deduzidas: pedir conferência
  taxaMensal: number | null;   // % a.m.
  valorContrato: number | null;
  avisos: string[];
}

const DINHEIRO = /-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d+/g;
const LINHA = /^(\d{1,3})(?:\s*(?:\/|de)\s*\d{1,3})?\s+(\d{2})\/(\d{2})\/(\d{4}|\d{2})\b\s*(.*)$/;
const PAGA = /\b(paga|pago|liquidada|quitada|amortizada)\b/i;
const ABERTA = /\b(projetada|projetado|em aberto|aberta|a vencer|vencida|em atraso|atrasada|pendente|prevista)\b/i;

const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
const cent = (v: number) => Math.round(v * 100) / 100;
const mediana = (l: number[]) => { const o = [...l].sort((a, b) => a - b); return o[Math.floor(o.length / 2)] ?? 0; };

/** Só valores de dinheiro (2 casas): os índices de correção têm 6 e não contam. */
function valoresDe(texto: string): number[] {
  return (texto.match(DINHEIRO) || []).filter((t) => /,\d{2}$/.test(t)).map(num);
}

function dataISO(d: string, m: string, a: string): string | null {
  const ano = a.length === 2 ? Number(`20${a}`) : Number(a);
  const t = new Date(Date.UTC(ano, Number(m) - 1, Number(d)));
  if (t.getUTCMonth() !== Number(m) - 1 || t.getUTCDate() !== Number(d)) return null;
  return t.toISOString().slice(0, 10);
}

/** Acha, entre as colunas de dinheiro, a do saldo e a da parcela. */
function deduzirColunas(linhas: number[][]): { valor: number; saldo: number | null } | null {
  const qtd = linhas[0]?.length || 0;
  if (!qtd) return null;
  const cols = Array.from({ length: qtd }, (_, c) => {
    const v = linhas.map((l) => l[c]);
    const cai = v.length > 1 && v[v.length - 1] < v[0]
      && v.slice(1).filter((x, i) => x < v[i]).length >= (v.length - 1) * 0.8;
    return { c, med: mediana(v), cai };
  }).sort((a, b) => b.med - a.med);
  const maior = cols[0];
  // Saldo de verdade é bem maior que a parcela; sem isso, é só uma tabela de valores.
  const temSaldo = qtd > 1 && maior.cai && maior.med > (cols.find((x) => x.med < maior.med * 0.95)?.med ?? Infinity) * 2;
  if (!temSaldo) return { valor: maior.c, saldo: null };
  // "Saldo anterior" e "saldo atual" andam juntos: vale o menor (depois de pagar).
  const saldos = cols.filter((x) => x.cai && x.med > maior.med * 0.95);
  const saldo = saldos[saldos.length - 1];
  const resto = cols.filter((x) => !saldos.includes(x));
  return resto.length ? { valor: resto[0].c, saldo: saldo.c } : null;
}

export function lerPlanilhaParcelas(linhasCruas: string[], hoje: string): PlanilhaLida | null {
  const linhas = (linhasCruas || []).map((l) => String(l || '').replace(/[ \s]+/g, ' ').trim()).filter(Boolean);
  type Bruta = { numero: number; vencimento: string; resto: string };
  const brutas: Bruta[] = [];
  for (const l of linhas) {
    const m = LINHA.exec(l);
    if (!m) continue;
    const vencimento = dataISO(m[2], m[3], m[4]);
    const numero = Number(m[1]);
    if (!vencimento || numero < 1) continue;
    if (!valoresDe(m[5]).length) continue;
    brutas.push({ numero, vencimento, resto: m[5] });
  }
  if (brutas.length < 2) return null;

  const avisos: string[] = [];
  let lidas: ParcelaLida[] = [];
  let deduzido = false;

  // 1. Com a situação escrita: o que vem DEPOIS dela é valor total e saldo.
  const comSituacao = brutas.map((b): ParcelaLida | null => {
    const s = PAGA.exec(b.resto) || ABERTA.exec(b.resto);
    if (!s) return null;
    const depois = valoresDe(b.resto.slice(s.index + s[0].length));
    if (depois.length !== 2) return null;
    return { numero: b.numero, vencimento: b.vencimento, valor: cent(depois[0]), saldo: cent(depois[1]), paga: PAGA.test(s[0]) };
  });
  let perdidas = 0;
  if (comSituacao.filter(Boolean).length >= brutas.length * 0.8) {
    lidas = comSituacao.filter((x): x is ParcelaLida => !!x);
    perdidas = brutas.length - lidas.length;
  } else {
    // 2. Deduzido pelas colunas: só linhas com a mesma quantidade de valores.
    deduzido = true;
    const valores = brutas.map((b) => valoresDe(b.resto));
    const contagem = new Map<number, number>();
    for (const v of valores) contagem.set(v.length, (contagem.get(v.length) || 0) + 1);
    const qtd = [...contagem].sort((a, b) => b[1] - a[1])[0][0];
    const boas = brutas.map((b, i) => ({ b, v: valores[i] })).filter((x) => x.v.length === qtd);
    perdidas = brutas.length - boas.length;
    const ord = [...boas].sort((a, b) => a.b.numero - b.b.numero);
    const col = deduzirColunas(ord.map((x) => x.v));
    if (!col) return null;
    lidas = boas.map(({ b, v }) => ({
      numero: b.numero, vencimento: b.vencimento, valor: cent(v[col.valor]),
      saldo: col.saldo == null ? null : cent(v[col.saldo]),
      paga: PAGA.test(b.resto) ? true : ABERTA.test(b.resto) ? false : null,
    }));
  }

  // Mesma parcela duas vezes: fica a primeira.
  const porNumero = new Map<number, ParcelaLida>();
  for (const p of lidas) if (!porNumero.has(p.numero) && p.valor >= 0) porNumero.set(p.numero, { ...p, saldo: p.saldo != null && p.saldo < 0 ? 0 : p.saldo });
  const parcelas = [...porNumero.values()].sort((a, b) => a.numero - b.numero);
  if (parcelas.length < 2) return null;
  for (let i = 1; i < parcelas.length; i++) if (parcelas[i].vencimento < parcelas[i - 1].vencimento) return null;

  // Quantas já foram pagas.
  const pagasDoArquivo = parcelas.some((p) => p.paga !== null);
  const primeiraAberta = parcelas.find((p) => (pagasDoArquivo ? p.paga !== true : p.vencimento >= hoje));
  const ultimo = parcelas[parcelas.length - 1].numero;
  const anterior = primeiraAberta ? parcelas.filter((p) => p.numero < primeiraAberta.numero).pop() : null;
  const pagas = !primeiraAberta ? ultimo
    // Planilha só com o que falta (começa na 30): as 29 de antes já foram.
    : anterior ? anterior.numero : primeiraAberta.numero - 1;

  // O que a pessoa precisa saber antes de salvar.
  const texto = linhas.join('\n');
  const prazo = Number(/Prazo total[^\d\n]{0,30}(\d{1,3})\b/i.exec(texto)?.[1]) || 0;
  if (prazo > ultimo) avisos.push(`O arquivo fala em ${prazo} parcelas, mas só consegui ler até a ${ultimo}. Confira se o arquivo está completo.`);
  const faltam: number[] = [];
  for (let k = Math.max(pagas + 1, parcelas[0].numero); k <= ultimo; k++) if (!porNumero.has(k)) faltam.push(k);
  if (faltam.length) {
    avisos.push(faltam.length === 1 ? `Não encontrei a parcela ${faltam[0]}.`
      : `Não encontrei ${faltam.length} parcelas a vencer (a primeira é a ${faltam[0]}).`);
  } else if (perdidas > 0) {
    avisos.push(perdidas === 1 ? 'Uma linha do arquivo não deu pra ler.' : `${perdidas} linhas do arquivo não deu pra ler.`);
  }
  if (parcelas.every((p) => p.saldo == null)) avisos.push('O arquivo não traz o saldo devedor de cada parcela. O saldo da dívida continua o que você informou.');

  const taxa = /Taxa de Juros\s*\(mensal\)[^\d\n]{0,10}(\d+,\d+)\s*%/i.exec(texto)?.[1];
  const contrato = /Implanta[cç][aã]o[^\n]*?Valor da Opera[cç][aã]o:?\s*(?:R\$)?\s*([\d.]+,\d{2})/i.exec(texto)?.[1]
    || /Valor (?:do financiamento|financiado|do contrato|contratado|do empr[eé]stimo|liberado)[^\d\n]{0,15}([\d.]+,\d{2})/i.exec(texto)?.[1];
  return {
    parcelas, pagas, pagasDoArquivo, deduzido, avisos,
    taxaMensal: taxa ? Math.round(num(taxa) * 10000) / 10000 : null,
    valorContrato: contrato ? num(contrato) : null,
  };
}

/** Linhas de uma planilha (.xlsx/.csv) no mesmo formato de texto do PDF. */
export function celulasEmLinhas(linhas: unknown[][]): string[] {
  const p2 = (x: number) => String(x).padStart(2, '0');
  const dinheiro = (v: number) => v.toFixed(2).replace('.', ',');
  return (linhas || []).map((l) => {
    let temNumero = false;
    return (l || []).map((c) => {
      if (c == null) return '';
      if (c instanceof Date) return `${p2(c.getUTCDate())}/${p2(c.getUTCMonth() + 1)}/${c.getUTCFullYear()}`;
      if (typeof c === 'number') {
        // O primeiro inteiro da linha é o número da parcela; o resto é dinheiro.
        if (!temNumero && Number.isInteger(c) && c >= 1 && c <= 999) { temNumero = true; return String(c); }
        return dinheiro(c);
      }
      const s = String(c).trim();
      const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
      if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
      if (/^-?\d+\.\d{1,2}$/.test(s)) return dinheiro(Number(s));
      if (/^\d{1,3}$/.test(s)) { if (temNumero) return `${s},00`; temNumero = true; }
      return s;
    }).filter(Boolean).join(' ');
  });
}

// ── O valor certo de cada mês (a dívida já importada) ───────────────────────

type DividaComPlanilha = {
  valor_parcela?: number | string | null;
  parcelas_pagas?: number | string | null;
  cronograma_proximas?: { numero: number; vencimento: string; valor: number | string; saldo?: number | string | null }[] | null;
};

/**
 * Quanto é a parcela que vence no mês de `data` (YYYY-MM ou YYYY-MM-DD). Sem
 * planilha é `valor_parcela`, como sempre. A PRÓXIMA parcela também usa
 * `valor_parcela`: é ela que a pessoa pode ter corrigido à mão.
 */
export function valorDaParcelaEm(d: DividaComPlanilha, data: string): number {
  const padrao = Number(d?.valor_parcela) || 0;
  const lista = d?.cronograma_proximas;
  if (!Array.isArray(lista) || !lista.length) return padrao;
  const mes = String(data).slice(0, 7);
  const pagas = Number(d.parcelas_pagas) || 0;
  const proxima = lista.find((p) => Number(p.numero) > pagas);
  const doMes = lista.find((p) => String(p.vencimento).slice(0, 7) === mes);
  if (doMes) return doMes === proxima ? padrao : Number(doMes.valor) || padrao;
  const ultima = lista[lista.length - 1];
  return mes > String(ultima.vencimento).slice(0, 7) ? Number(ultima.valor) || padrao : padrao;
}

/** Saldo devedor da planilha depois de pagar a próxima parcela (null = não diz). */
export function saldoDaPlanilhaDepois(d: DividaComPlanilha): number | null {
  const pagas = Number(d?.parcelas_pagas) || 0;
  const ate = (d?.cronograma_proximas || []).filter((p) => Number(p.numero) <= pagas + 1).pop();
  return ate && ate.saldo != null ? Number(ate.saldo) : null;
}
