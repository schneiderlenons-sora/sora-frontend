import { ehAppIos } from './app-ios';

/**
 * Entrega um arquivo gerado na tela. No app de iPhone o link de download de um
 * blob não faz nada: lá abre a folha "Compartilhar / Salvar em Arquivos".
 */
export async function baixarArquivo(conteudo: BlobPart, nome: string, tipo: string): Promise<'baixado' | 'cancelado'> {
  const blob = new Blob([conteudo], { type: tipo });
  if (ehAppIos() && typeof navigator !== 'undefined' && navigator.canShare) {
    const arquivo = new File([blob], nome, { type: tipo });
    if (navigator.canShare({ files: [arquivo] })) {
      try { await navigator.share({ files: [arquivo] }); return 'baixado'; }
      catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancelado'; } // outro erro: tenta o download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar na hora cancela o download em alguns navegadores de celular.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'baixado';
}

/** Busca, monta e entrega a planilha de investimentos. Devolve quantos itens foram na carteira. */
export async function baixarInvestimentos(phone: string): Promise<{ itens: number; cancelado: boolean }> {
  const [{ api }, { abasDeInvestimentos }, { montarXlsx }] = await Promise.all([
    import('./api'), import('./exportar-investimentos'), import('./xlsx-escrever'),
  ]);
  const abas = abasDeInvestimentos(await api.investimentos.exportar(phone));
  const itens = abas[0].linhas.length;
  if (!abas.some((a) => a.linhas.length)) return { itens: 0, cancelado: false };
  const dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const r = await baixarArquivo(montarXlsx(abas), `sora-investimentos-${dia}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  return { itens, cancelado: r === 'cancelado' };
}
