import ValeAPenaClient from './ValeAPenaClient';

// "Vale a pena?" — o Oráculo no painel: simula a compra antes de comprar.
// Tudo vem do cliente: a análise depende das respostas do passo a passo.
export const metadata = { title: 'Vale a pena? · Sora' };

export default function ValeAPenaPage() {
  return <ValeAPenaClient />;
}
