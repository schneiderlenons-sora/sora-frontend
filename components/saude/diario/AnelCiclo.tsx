'use client';

// O ciclo atual num anel: um traço por dia, começando no topo. Menstruação em
// rosa, janela fértil em azul, hoje com o marcador. Os mesmos dados estão em
// texto ao lado, então o desenho é só apoio (aria-hidden).

import { COR_FERTIL, COR_MENST, tipoDoDia, type AnaliseCiclo } from '@/lib/saude-diario';
import { somaDias } from '@/lib/hoje';

const R = 108, C = 130;
const ponto = (graus: number, r: number) => {
  const a = ((graus - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)].map((n) => n.toFixed(2));
};
const arco = (de: number, ate: number) => {
  const [x1, y1] = ponto(de, R), [x2, y2] = ponto(ate, R);
  return `M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}`;
};

export default function AnelCiclo({ a, children }: { a: AnaliseCiclo; children: React.ReactNode }) {
  const at = a.atual!;
  // Atrasada: o anel acompanha o dia real em vez de "acabar".
  const total = Math.max(a.estatisticas.media, at.dia);
  const passo = 360 / total, hojeN = at.dia - 1;
  const [mx, my] = ponto((hojeN + 0.5) * passo, R);
  return (
    <div className="relative w-[260px] h-[260px] mx-auto md:mx-0 flex-shrink-0">
      <svg viewBox="0 0 260 260" className="w-full h-full text-foreground" aria-hidden>
        {Array.from({ length: total }, (_, i) => {
          const t = tipoDoDia(somaDias(at.inicio, i), a);
          const cor = t.menst ? COR_MENST : t.fertil ? COR_FERTIL : 'currentColor';
          const opaco = t.menst || t.fertil ? (i <= hojeN || t.ovulacao ? 1 : 0.6) : i <= hojeN ? 0.3 : 0.12;
          return <path key={i} d={arco(i * passo + 1.4, (i + 1) * passo - 1.4)} fill="none" stroke={cor} strokeWidth={t.ovulacao ? 24 : 15} strokeOpacity={opaco} />;
        })}
        <circle cx={mx} cy={my} r="13" className="fill-card" stroke={at.menstruando ? COR_MENST : at.fase === 'fertil' ? COR_FERTIL : 'currentColor'} strokeWidth="5" />
      </svg>
      <div className="absolute inset-[44px] flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
