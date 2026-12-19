// Skeleton mostrado NA HORA enquanto o page.tsx (Server Component) busca os
// dados no servidor. Renderiza dentro do layout do segmento → a sidebar já
// está lá; aqui só o esqueleto do conteúdo (sem tela branca, sem "baleia").
// Segue a arrumação PADRÃO do painel (lib/painel-layout.ts): quem personalizou
// vê os mesmos blocos e, em seguida, a ordem dele.
import { ALTURA_ESPACADOR } from '@/lib/dashboard-hero';

const bloco = 'bg-muted/40';

export default function EsqueletoDashboard() {
  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-5 motion-safe:animate-pulse" aria-busy="true">
      {/* Espaço do vídeo de fundo (só mobile) — precisa ser reservado aqui,
          senão o conteúdo pula ~230px quando os dados chegam (CLS). */}
      <div className="md:hidden">
        <div style={{ height: ALTURA_ESPACADOR }} />
        <div className={`h-8 w-52 rounded-lg ${bloco}`} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-12 gap-3 sm:gap-4 lg:gap-5">
        <div className={`col-span-2 lg:col-span-7 h-24 lg:h-[300px] rounded-3xl ${bloco}`} />
        <div className={`hidden lg:block lg:col-span-5 rounded-3xl ${bloco}`} />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={`lg:col-span-3 h-[150px] rounded-2xl ${bloco}`} />
        ))}
        <div className={`col-span-2 lg:col-span-8 h-[320px] rounded-3xl ${bloco}`} />
        <div className={`col-span-2 lg:col-span-4 h-[320px] rounded-3xl ${bloco}`} />
      </div>
    </div>
  );
}
