// =============================================================================
// Gera um .xlsx de verdade (várias abas, número como número, data como data),
// sem biblioteca: um xlsx é um zip de XMLs, e aqui o zip vai sem compressão.
//
// ⚠️ TEXTO SEMPRE COMO `inlineStr`: nunca vira fórmula, então nome de ativo
// começando com "=" ou "+" não executa nada ao abrir (no CSV isso pede cuidado).
// =============================================================================

export type TipoColuna = 'texto' | 'dinheiro' | 'numero' | 'data' | 'percentual';
export type Coluna = { titulo: string; tipo?: TipoColuna; largura?: number };
export type CelulaXlsx = string | number | null | undefined;
export type Aba = { nome: string; colunas: Coluna[]; linhas: CelulaXlsx[][] };

// Índice em cellXfs (styles.xml abaixo).
const ESTILO: Record<TipoColuna, number> = { texto: 0, dinheiro: 2, numero: 3, data: 4, percentual: 5 };

const semControle = (s: string) => [...s].filter((c) => {
  const n = c.codePointAt(0)!;
  return n === 9 || n === 10 || n === 13 || (n >= 32 && n !== 0xfffe && n !== 0xffff && !(n >= 0xd800 && n <= 0xdfff));
}).join('');
const esc = (v: unknown) => semControle(String(v ?? ''))
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 0 → A, 26 → AA */
export function letraDaColuna(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** 'YYYY-MM-DD…' → número de série do Excel. Null se não for data. */
export function serialDaData(v: unknown): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ''));
  if (!m) return null;
  return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) + 25569;
}

function celula(ref: string, v: CelulaXlsx, tipo: TipoColuna): string {
  if (v === null || v === undefined || v === '') return '';
  if (tipo !== 'texto') {
    const n = tipo === 'data' ? serialDaData(v) : Number(v);
    if (n !== null && Number.isFinite(n)) return `<c r="${ref}" s="${ESTILO[tipo]}"><v>${n}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

function xmlDaAba(a: Aba): string {
  const ultima = letraDaColuna(a.colunas.length - 1);
  const cols = a.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largura || 16}" customWidth="1"/>`).join('');
  const cab = `<row r="1">${a.colunas.map((c, i) => `<c r="${letraDaColuna(i)}1" s="1" t="inlineStr"><is><t>${esc(c.titulo)}</t></is></c>`).join('')}</row>`;
  const corpo = a.linhas.map((l, r) => `<row r="${r + 2}">${a.colunas.map((c, i) => celula(`${letraDaColuna(i)}${r + 2}`, l[i], c.tipo || 'texto')).join('')}</row>`).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + `<cols>${cols}</cols><sheetData>${cab}${corpo}</sheetData>`
    + `<autoFilter ref="A1:${ultima}${a.linhas.length + 1}"/></worksheet>`;
}

const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.########"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2F8F4A"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
  + [4, 165, 164, 10].map((n) => `<xf numFmtId="${n}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')
  + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/** O Excel recusa aba com mais de 31 letras ou com estes símbolos. */
const nomeDaAba = (n: string) => n.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Aba';

let tabelaCrc: Uint32Array | null = null;
function crc32(b: Uint8Array): number {
  if (!tabelaCrc) {
    tabelaCrc = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tabelaCrc[i] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = tabelaCrc[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Zip sem compressão (método 0), com nomes em UTF-8. */
function zipar(arquivos: [string, string][]): Uint8Array<ArrayBuffer> {
  const te = new TextEncoder();
  const partes: Uint8Array[] = [], central: Uint8Array[] = [];
  let pos = 0;
  const bloco = (n: number, f: (d: DataView) => void) => { const b = new Uint8Array(n); f(new DataView(b.buffer)); return b; };
  for (const [nome, texto] of arquivos) {
    const n = te.encode(nome), d = te.encode(texto), crc = crc32(d);
    const comuns = (v: DataView, o: number) => {
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 0, true);
      v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 0x21, true); // 01/01/1980: data fixa
      v.setUint32(o + 10, crc, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true);
    };
    const inicio = pos;
    const cab = bloco(30, (v) => { v.setUint32(0, 0x04034b50, true); comuns(v, 4); });
    partes.push(cab, n, d);
    pos += 30 + n.length + d.length;
    central.push(bloco(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); comuns(v, 6); v.setUint32(42, inicio, true); }), n);
  }
  const tam = central.reduce((s, b) => s + b.length, 0);
  const fim = bloco(22, (v) => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, arquivos.length, true); v.setUint16(10, arquivos.length, true); v.setUint32(12, tam, true); v.setUint32(16, pos, true); });
  const out = new Uint8Array(pos + tam + 22);
  let o = 0;
  for (const b of [...partes, ...central, fim]) { out.set(b, o); o += b.length; }
  return out;
}

export function montarXlsx(abas: Aba[]): Uint8Array<ArrayBuffer> {
  const x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zipar([
    ['[Content_Types].xml', `${x}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${x}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${abas.map((a, i) => `<sheet name="${esc(nomeDaAba(a.nome))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', ESTILOS],
    ...abas.map((a, i) => [`xl/worksheets/sheet${i + 1}.xml`, xmlDaAba(a)] as [string, string]),
  ]);
}
