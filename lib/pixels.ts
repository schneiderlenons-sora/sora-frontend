// Onde os pixels de anúncio (Meta, TikTok, Utmify) NÃO podem existir:
//  · no app de iPhone (declaramos à Apple que o app não rastreia);
//  · na SAÚDE e no BEM-ESTAR. O pixel do Meta envia sozinho o endereço da página e o texto dos
//    botões clicados: no Ciclo, isso entregaria dado íntimo a anunciante.
//
// ⚠️ Pixel carregado não se descarrega. Por isso a Saúde abre em página nova
// (components/analytics/GuardaSaude.tsx) quando a atual já tem pixel.
import { MARCA_APP_IOS } from './app-ios';

export const ROTAS_SEM_PIXEL = ['/grow/saude', '/grow/bem-estar', '/grow/metas'];
export const rotaSemPixel = (p: string | null | undefined) => ROTAS_SEM_PIXEL.some((r) => !!p?.startsWith(r));

/** Condição em JS puro, checada DENTRO de cada script. Marca a página como "tem pixel". */
export const PODE_PIXEL = `navigator.userAgent.indexOf('${MARCA_APP_IOS}')===-1&&${ROTAS_SEM_PIXEL.map((r) => `location.pathname.indexOf('${r}')!==0`).join('&&')}&&(window.__soraPixel=1)`;
