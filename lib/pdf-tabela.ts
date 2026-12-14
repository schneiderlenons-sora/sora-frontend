// Monta as linhas de uma TABELA de PDF a partir dos fragmentos do pdf.js.
//
// O PDF não tem linhas, só pedaços de texto com posição. Na tabela do banco,
// duas coisas quebram a montagem simples (agrupar pelo Y arredondado):
//   · células da mesma linha com Y ligeiramente diferente (centralizadas);
//   · página GIRADA (paisagem): o X e o Y crus vêm trocados. Por isso a posição
//     passa pela matriz da página antes (`page.getViewport().transform`).
// Pura, pra ser testável: `eval:planilha-parcelas`.

export interface ItemPdf { str?: string; width?: number; transform?: number[] }

/** Diferença de altura que ainda é a mesma linha (pontos). Linha de tabela tem 7+. */
const TOLERANCIA = 2.5;

export function linhasDaTabela(itens: ItemPdf[], matriz: number[]): string[] {
  const [a, b, c, d, e, f] = matriz;
  const pos = (itens || []).flatMap((it) => {
    const s = (it.str || '').trim();
    if (!s) return [];
    const x = it.transform?.[4] ?? 0;
    const y = it.transform?.[5] ?? 0;
    return [{ s, x: a * x + c * y + e, y: b * x + d * y + f, larg: Number(it.width) || 0 }];
  }).sort((p, q) => p.y - q.y);              // a matriz põe o zero no TOPO da página

  const linhas: (typeof pos)[] = [];
  for (const p of pos) {
    const atual = linhas[linhas.length - 1];
    if (atual && p.y - atual[0].y <= TOLERANCIA) atual.push(p);
    else linhas.push([p]);
  }
  return linhas.map((l) => {
    l.sort((p, q) => p.x - q.x);
    return l.reduce((txt, p, i) => {
      if (!i) return p.s;
      const ant = l[i - 1];
      // Encostado no anterior = a mesma palavra que o PDF partiu em dois.
      const colado = ant.larg > 0 && p.x - (ant.x + ant.larg) < 0.4;
      return txt + (colado ? '' : ' ') + p.s;
    }, '');
  });
}
