// Fontes do Wrapped — carregadas SÓ nas rotas do Wrapped (o layout delas
// aplica as variáveis), então não pesam no resto do painel.
//
//   Bricolage Grotesque → números e títulos (grotesca expressiva, corta bem
//                          em tamanho gigante)
//   Instrument Serif    → as legendas em itálico ("passaram pelas suas mãos")
import { Bricolage_Grotesque, Instrument_Serif } from 'next/font/google';

export const display = Bricolage_Grotesque({
  subsets: ['latin'],
  // variável: um arquivo só serve 500, 700 e 800
  variable: '--wr-display',
  display: 'swap',
});

export const serif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: 'italic', // só o itálico é usado (.wr-serif)
  variable: '--wr-serif',
  display: 'swap',
});

export const classeFontes = `${display.variable} ${serif.variable}`;
