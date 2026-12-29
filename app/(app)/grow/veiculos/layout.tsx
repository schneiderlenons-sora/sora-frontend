'use client';

import GrowGate from '@/components/grow/GrowGate';

// Veículos (migration 252) é Premium+, como Casa e Coleções.
export default function VeiculosLayout({ children }: { children: React.ReactNode }) {
  return <GrowGate feature="grow_veiculos">{children}</GrowGate>;
}
