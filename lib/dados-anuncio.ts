// Dados do navegador de quem compra, guardados no metadata do checkout do Stripe
// pro webhook mandar no Purchase. É o que liga a venda ao clique do anúncio: só
// com o e-mail o Facebook não reconhece boa parte das compras.
//
// ⚠️ TODO checkout de PLANO usa isto. O do cadastro (`embedded-session`, por onde
// entra quem vem do anúncio) ficou sem até 17/12/2026.
// ⚠️ O Stripe recusa metadata com mais de 500 caracteres num valor, e a recusa
// derruba o checkout: cookie grande demais fica de fora (cortado não serve).

type Requisicao = {
  cookies: { get(nome: string): { value: string } | undefined };
  headers: { get(nome: string): string | null };
};

const LIMITE_STRIPE = 500;
const cabe = (v: string | undefined) => (v && v.length <= LIMITE_STRIPE ? v : '');

export function dadosDoAnuncio(req: Requisicao): Record<string, string> {
  return {
    fbp:   cabe(req.cookies.get('_fbp')?.value),
    fbc:   cabe(req.cookies.get('_fbc')?.value),
    fb_ip: cabe((req.headers.get('x-forwarded-for') || '').split(',')[0].trim()),
    fb_ua: (req.headers.get('user-agent') || '').slice(0, 256),
  };
}
