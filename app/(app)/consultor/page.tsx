import ConsultorClient from './ConsultorClient';

// Consultor financeiro com IA (fase de teste: só as contas de teste).
// Tudo vem do cliente: a conversa e o saldo mudam a cada pergunta.
export const metadata = { title: 'Consultor · Sora' };

export default function ConsultorPage() {
  return <ConsultorClient />;
}
