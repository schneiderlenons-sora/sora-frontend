// Fontes das frases soltas do quadro dos sonhos (migration 257).
// Só este componente as usa; `preload: false` para não pesar na abertura da
// aba (o arquivo só baixa quando uma frase com a fonte aparece).
//   simples     → a fonte do painel (Inter), em negrito
//   manuscrita  → Caveat (letra de mão)
//   elegante    → Instrument Serif (serifada fina, de revista)
//   impacto     → Bebas Neue (caixa-alta condensada, de recorte de revista)
//   cursiva     → Pacifico, a fonte da marca (já carregada no layout: --font-brand)
import { Bebas_Neue, Caveat, Instrument_Serif } from 'next/font/google';
import type { FonteTexto } from '@/lib/mapa-sonhos';

const caveat = Caveat({ subsets: ['latin'], weight: '600', display: 'swap', preload: false });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });
const bebas = Bebas_Neue({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });

export const FONTES_MAPA: Array<{ id: FonteTexto; nome: string; estilo: React.CSSProperties }> = [
  { id: 'simples', nome: 'Simples', estilo: { fontFamily: 'var(--font-inter), system-ui, sans-serif', fontWeight: 800, letterSpacing: '-0.01em' } },
  { id: 'manuscrita', nome: 'À mão', estilo: { ...caveat.style } },
  { id: 'elegante', nome: 'Elegante', estilo: { ...serif.style } },
  { id: 'impacto', nome: 'Impacto', estilo: { ...bebas.style, letterSpacing: '0.02em' } },
  { id: 'cursiva', nome: 'Cursiva', estilo: { fontFamily: 'var(--font-brand), cursive' } },
];

export const fonteDa = (id: FonteTexto) => FONTES_MAPA.find((f) => f.id === id) || FONTES_MAPA[0];
