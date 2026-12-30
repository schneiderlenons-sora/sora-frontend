import { redirect } from 'next/navigation';

// Treinos virou uma aba própria do Grow (dez/2026). O endereço antigo segue
// valendo pra quem tinha salvo ou chega por link do WhatsApp.
export default function TreinosAntigo() {
  redirect('/grow/treinos');
}
