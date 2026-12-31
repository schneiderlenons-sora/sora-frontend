// =============================================================================
// Mapa dos sonhos: fotos preparadas NO APARELHO antes de subir.
//
// Cada foto vira duas: a grande (lado maior 1600 px, para o modo apresentação
// e o papel de parede) e a pequena (640 px, para o mosaico). Uma foto de
// celular de 4 MB fica em ~250 KB + ~50 KB: ocupa pouco do Drive da pessoa e
// o mosaico abre rápido (e gasta pouco egress do Supabase).
// =============================================================================
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { montarLinhas, proporcao, type FotoMapa } from '@/lib/mapa-sonhos';

const ERRO_ABRIR = 'Não consegui abrir essa foto. Tente uma em JPG ou PNG.';

async function abrir(arq: File | Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(arq, { imageOrientation: 'from-image' }); } catch { /* tenta pelo <img> */ }
  }
  const url = URL.createObjectURL(arq);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch { throw new Error(ERRO_ABRIR); } finally { URL.revokeObjectURL(url); }
}

const dims = (img: ImageBitmap | HTMLImageElement) => ('naturalWidth' in img ? [img.naturalWidth, img.naturalHeight] : [img.width, img.height]) as [number, number];

function emBlob(canvas: HTMLCanvasElement, qualidade: number): Promise<Blob> {
  return new Promise((ok, falha) => {
    canvas.toBlob((b) => {
      // Safari antigo não gera WebP e devolve PNG (pesado): aí vai JPEG.
      if (b && b.type === 'image/webp') return ok(b);
      canvas.toBlob((j) => (j ? ok(j) : falha(new Error(ERRO_ABRIR))), 'image/jpeg', qualidade);
    }, 'image/webp', qualidade);
  });
}

function reduzir(img: ImageBitmap | HTMLImageElement, w: number, h: number, lado: number, qualidade: number) {
  const k = Math.min(1, lado / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error(ERRO_ABRIR);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return emBlob(c, qualidade);
}

/** Cor média da foto: é o fundo do quadro enquanto a foto carrega. */
function corMedia(img: ImageBitmap | HTMLImageElement) {
  const c = document.createElement('canvas'); c.width = 8; c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, 8, 8);
  const d = ctx.getImageData(0, 0, 8, 8).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const hex = (v: number) => Math.round(v / 64).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export async function prepararFoto(arq: File) {
  if (!arq.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif|gif|avif)$/i.test(arq.name)) throw new Error('Escolha um arquivo de imagem.');
  const img = await abrir(arq);
  const [w, h] = dims(img);
  if (!w || !h) throw new Error(ERRO_ABRIR);
  const [grande, mini] = await Promise.all([reduzir(img, w, h, 1600, 0.82), reduzir(img, w, h, 640, 0.78)]);
  const cor = corMedia(img);
  if ('close' in img) img.close();
  return { grande, mini, largura: w, altura: h, cor };
}

/** Prepara, sobe as duas versões e confirma. Lança com o motivo em texto de cliente. */
export async function enviarFoto(arq: File): Promise<FotoMapa> {
  const p = await prepararFoto(arq);
  const alvo = await api.grow.mapaSonhos.preparar({ largura: p.largura, altura: p.altura, cor: p.cor, tamanho: p.grande.size, tamanho_mini: p.mini.size });
  const bucket = supabase.storage.from('dados-arquivos');
  // O nome do arquivo é único e nunca muda: o navegador pode guardar por um ano.
  const opc = (b: Blob) => ({ contentType: b.type, cacheControl: '31536000' });
  const [a, b] = await Promise.all([
    bucket.uploadToSignedUrl(alvo.path, alvo.token, p.grande, opc(p.grande)),
    bucket.uploadToSignedUrl(alvo.path_mini, alvo.token_mini, p.mini, opc(p.mini)),
  ]);
  if (a.error || b.error) throw new Error('O envio falhou. Confira a internet e tente de novo.');
  return api.grow.mapaSonhos.confirmar(alvo.id);
}

// ── Papel de parede ─────────────────────────────────────────────────────────
// Tela de celular moderno (9:19,5). O mosaico cobre a tela inteira; a palavra
// do ano fica embaixo, onde a hora da tela de bloqueio não cobre.
const W = 1080, H = 2340, MARGEM = 36, GAP = 14;

function caminhoArredondado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if ('roundRect' in ctx) { ctx.roundRect(x, y, w, h, r); return; }
  const c = ctx as CanvasRenderingContext2D;
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function desenharCobrindo(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k, sh = h / k;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

export async function gerarPapelDeParede(fotos: FotoMapa[], palavra: string | null, ano: number): Promise<Blob> {
  const usaveis = fotos.filter((f) => f.url).slice(0, 24);
  if (!usaveis.length) throw new Error('Ponha pelo menos uma foto no mapa.');
  // Poucas fotos: repete a lista até encher a tela sem esticar demais.
  const lista: FotoMapa[] = [];
  while (lista.length < Math.max(8, usaveis.length)) lista.push(...usaveis);
  const sel = lista.slice(0, Math.max(8, usaveis.length));
  const imgs = await Promise.all(usaveis.map(async (f) => {
    const r = await fetch(f.url!, { mode: 'cors' });
    if (!r.ok) throw new Error('Não consegui baixar as fotos. Tente de novo.');
    return [f.id, await createImageBitmap(await r.blob())] as const;
  }));
  const porId = new Map(imgs);

  const largura = W - MARGEM * 2, altura = H - MARGEM * 2;
  const props = sel.map((f) => proporcao(f.largura, f.altura));
  // Procura a altura de linha que mais perto enche a tela; o resto é recorte leve.
  let melhor = montarLinhas(props, largura, 400, GAP), dif = Infinity;
  for (let alvo = 220; alvo <= 1400; alvo += 20) {
    const l = montarLinhas(props, largura, alvo, GAP).map((x) => ({ ...x }));
    // A última linha também tem de fechar na largura.
    const ult = l[l.length - 1];
    const soma = props.slice(ult.inicio).reduce((a, b) => a + b, 0);
    const hUlt = (largura - GAP * (ult.larguras.length - 1)) / soma;
    l[l.length - 1] = { ...ult, altura: Math.round(hUlt), larguras: ult.larguras.map((_, i) => Math.round(props[ult.inicio + i] * hUlt)) };
    const total = l.reduce((a, x) => a + x.altura, 0) + GAP * (l.length - 1);
    const d = Math.abs(total - altura);
    if (d < dif) { dif = d; melhor = l; }
  }
  const soma = melhor.reduce((a, x) => a + x.altura, 0);
  const escala = (altura - GAP * (melhor.length - 1)) / soma;

  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Seu aparelho não conseguiu montar a imagem.');
  ctx.fillStyle = '#101512';
  ctx.fillRect(0, 0, W, H);
  let y = MARGEM;
  melhor.forEach((l, li) => {
    const h = li === melhor.length - 1 ? H - MARGEM - y : Math.round(l.altura * escala);
    let x = MARGEM;
    const k = l.larguras.length;
    const ws = l.larguras.map((w) => w);
    const fecha = largura - GAP * (k - 1);
    const t = ws.reduce((a, b) => a + b, 0);
    l.larguras.forEach((_, i) => {
      const w = i === k - 1 ? MARGEM + largura - x : Math.round((ws[i] / t) * fecha);
      const img = porId.get(sel[l.inicio + i].id);
      ctx.save();
      caminhoArredondado(ctx, x, y, w, h, 28);
      ctx.clip();
      if (img) desenharCobrindo(ctx, img, x, y, w, h);
      ctx.restore();
      x += w + GAP;
    });
    y += h + GAP;
  });

  if (palavra) {
    const g = ctx.createLinearGradient(0, H * 0.62, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.62, W, H * 0.38);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 24;
    let tam = 150;
    ctx.font = `800 ${tam}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    while (ctx.measureText(palavra).width > W - 140 && tam > 60) { tam -= 6; ctx.font = `800 ${tam}px system-ui, -apple-system, "Segoe UI", sans-serif`; }
    ctx.fillText(palavra, W / 2, H * 0.86);
    ctx.shadowBlur = 0;
    ctx.font = '600 40px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillText(`Minha palavra para ${ano}`, W / 2, H * 0.86 - tam - 6);
  }
  imgs.forEach(([, b]) => b.close());
  return new Promise((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error('Não consegui gerar a imagem.'))), 'image/jpeg', 0.92));
}

/** Entrega o arquivo: no celular abre o "Compartilhar" (Salvar imagem); no computador baixa. */
export async function entregarImagem(blob: Blob, nome: string) {
  const arq = new File([blob], nome, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [arq] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [arq], title: 'Mapa dos sonhos' }); return; }
    catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
