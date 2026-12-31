'use client';

// O quadro dos sonhos só para ver (card do dashboard): o mesmo arranjo da aba,
// com as mesmas posições, molduras, cortes e frases, sem nada de edição.
// ⚠️ Foto sem lugar salvo cai no mesmo lugar da aba: `posicoesDoQuadro` é determinística (semente = id).
import { useMemo } from 'react';
import {
  TAMANHO_MAX, aspectoDoQuadro, corteDaFoto, foraDoQuadro, fotoNoFormato, posicoesDoQuadro, razaoDaPeca,
  type FormatoQuadro, type MapaSonhos,
} from '@/lib/mapa-sonhos';
import { fonteDa } from './fontesMapa';
import { Peca, estiloDoFundo } from './pecaMapa';

export function conteudoDoQuadro(mapa: MapaSonhos | undefined, formato: FormatoQuadro) {
  const fotos = (mapa?.fotos || []).filter((f) => !foraDoQuadro(f, formato)).map((f) => fotoNoFormato(f, formato));
  const textos = (mapa?.textos || []).filter((t) => !!t.quadro?.[formato]);
  return { fotos, textos };
}

export default function QuadroMapaVer({ mapa, formato = 'em_pe', alturaMax }: {
  mapa: MapaSonhos;
  formato?: FormatoQuadro;
  /** O quadro encolhe para caber nesta altura (em px), sem mudar o arranjo. */
  alturaMax: number;
}) {
  const k = Math.max(1, Math.min(TAMANHO_MAX[formato], mapa.tamanho?.[formato] || 1));
  const aspecto = aspectoDoQuadro(formato, k);
  const { fotos, textos } = useMemo(() => conteudoDoQuadro(mapa, formato), [mapa, formato]);
  const pos = useMemo(() => posicoesDoQuadro(fotos.map((f) => ({
    id: f.id, razao: razaoDaPeca(f.largura, f.altura, f.moldura, corteDaFoto(f)), pos: f.quadro?.[formato] || null,
  })), formato, aspecto).pos, [fotos, formato, aspecto]);
  const camadas = useMemo(() => {
    const todas = [...fotos.map((f) => ({ id: f.id, z: pos.get(f.id)!.z })), ...textos.map((t) => ({ id: t.id, z: t.quadro[formato]!.z }))];
    return new Map(todas.sort((a, b) => a.z - b.z).map((x, i) => [x.id, i + 1]));
  }, [fotos, textos, pos, formato]);

  const rotulo = `Quadro dos sonhos ${formato === 'em_pe' ? 'em pé' : 'deitado'}: ${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}`
    + (textos.length ? ` e ${textos.length} ${textos.length === 1 ? 'frase' : 'frases'}` : '')
    + (textos.length ? `. ${textos.map((t) => t.texto).filter(Boolean).join('. ')}` : '');

  return (
    <div role="img" aria-label={rotulo}
      className="@container relative mx-auto select-none overflow-hidden rounded-2xl border border-border/60"
      style={{
        aspectRatio: String(aspecto),
        width: `min(100%, ${Math.round(alturaMax * aspecto)}px)`,
        background: 'hsl(var(--bg-card) / 0.55)',
        backgroundImage: 'radial-gradient(hsl(var(--fg) / 0.08) 1px, transparent 1.2px)',
        backgroundSize: '14px 14px',
      }}>
      {fotos.map((f) => {
        const p = pos.get(f.id)!;
        return (
          <div key={f.id} aria-hidden className="@container absolute"
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${p.l * 100}%`, transform: `translate(-50%, -50%) rotate(${p.r}deg)`, zIndex: camadas.get(f.id) }}>
            <Peca foto={f} grande={false} />
          </div>
        );
      })}
      {textos.map((t) => {
        const p = t.quadro[formato]!;
        return (
          <div key={t.id} aria-hidden className="absolute"
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: `translate(-50%, -50%) rotate(${p.r}deg)`, zIndex: camadas.get(t.id) }}>
            <span className="block whitespace-pre text-center"
              style={{ ...fonteDa(t.fonte).estilo, fontSize: `${p.l * 100}cqw`, lineHeight: t.fonte === 'manuscrita' ? 1 : 1.08, color: t.cor, ...estiloDoFundo(t) }}>
              {t.texto || ' '}
            </span>
          </div>
        );
      })}
    </div>
  );
}
