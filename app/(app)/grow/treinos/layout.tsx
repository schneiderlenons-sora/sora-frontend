'use client';

import Link from 'next/link';
import { Dumbbell, ExternalLink } from 'lucide-react';
import GrowGate from '@/components/grow/GrowGate';
import { useEhAndroid } from '@/lib/useOrigem';

// Treinos saiu da Saúde (30/12/2026) e tem os MESMOS planos dela (grow_saude).
// ⚠️ Fora do app Android pelo mesmo motivo da Saúde (declaração de saúde da
// Play, ver app/(app)/grow/saude/layout.tsx): os treinos já ficavam fora do
// app lá dentro, e liberar aqui exigiria mudar a declaração antes. No
// navegador e no iPhone nada muda.
export default function TreinosLayout({ children }: { children: React.ReactNode }) {
  const ehAndroid = useEhAndroid();
  if (ehAndroid) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center">
        <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center mb-4" style={{ background: 'hsl(var(--bg-card) / 0.6)' }}>
          <Dumbbell size={26} className="text-muted-foreground" aria-hidden />
        </div>
        <h1 className="text-xl font-bold text-foreground">Treinos ficam no site</h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          Fichas e registro de treino não fazem parte do aplicativo. Seus dados continuam salvos: é só abrir a Sora pelo navegador.
        </p>
        <a href="https://www.forsora.com/grow/treinos" target="_blank" rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-90 transition-opacity">
          Abrir no navegador <ExternalLink size={15} aria-hidden />
        </a>
        <div className="mt-4">
          <Link href="/grow" className="text-sm text-muted-foreground underline underline-offset-4">Voltar para o Grow</Link>
        </div>
      </div>
    );
  }
  return <GrowGate feature="grow_saude">{children}</GrowGate>;
}
