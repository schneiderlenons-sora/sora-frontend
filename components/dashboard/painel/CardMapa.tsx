'use client';

import { Sparkles } from 'lucide-react';
import { useApi } from '@/lib/useApi';
import { useVisivel } from '@/lib/useVisivel';
import { api } from '@/lib/api';
import type { MapaSonhos } from '@/lib/mapa-sonhos';
import QuadroMapaVer, { conteudoDoQuadro } from '@/components/grow/metas/QuadroMapaVer';
import { usePainel } from './contexto';
import { CardBloco, Vazio } from './pecas';

// Quadro dos sonhos EM PÉ no dashboard (opcional, pela galeria do "Organizar").
// ⚠️ Mesma chave de cache da aba (`mapa-sonhos:<phone>`): mexeu lá, aparece aqui.
// ⚠️ Carregado só por quem põe o card (dynamic em registro.tsx) e só quando aparece na tela.
const LINK = '/grow/metas?aba=mapa&formato=em_pe';

export default function QuadroSonhos() {
  const { phone, pronto } = usePainel();
  const { ref, visivel } = useVisivel<HTMLDivElement>(pronto);
  const { data, error } = useApi<MapaSonhos>(phone && pronto && visivel ? `mapa-sonhos:${phone}` : null,
    () => api.grow.mapaSonhos.listar(), { portao: false });
  const { fotos, textos } = conteudoDoQuadro(data, 'em_pe');

  return (
    <CardBloco refEl={ref} titulo="Quadro dos sonhos" icon={Sparkles} href={LINK} acao="Editar">
      {data === undefined && !error ? (
        <div className="mx-auto w-full max-w-[260px] flex-1 rounded-2xl bg-muted motion-safe:animate-pulse" style={{ aspectRatio: '9 / 16' }}
          aria-busy="true" aria-label="Carregando o quadro" />
      ) : error || !data ? (
        <Vazio texto="Não consegui abrir o seu quadro agora." acao="Abrir o mapa dos sonhos" href={LINK} />
      ) : !fotos.length && !textos.length ? (
        <Vazio texto="Seu quadro em pé ainda está vazio. Monte o seu com fotos e frases do que você quer viver." acao="Montar o quadro" href={LINK} />
      ) : (
        <div className="flex-1 flex items-start justify-center">
          <QuadroMapaVer mapa={data} formato="em_pe" alturaMax={540} />
        </div>
      )}
    </CardBloco>
  );
}
