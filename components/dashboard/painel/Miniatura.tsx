import type { CardInfo } from '@/lib/painel-layout';

/** O desenho do card na galeria: diz a FORMA (número, lista, gráfico), sem
 *  inventar valores que a pessoa confundiria com os dela. */
export default function Miniatura({ forma, cor }: { forma: CardInfo['forma']; cor: string }) {
  const apagado = 'hsl(var(--fg-muted) / .22)';
  const risco = (x: number, y: number, w: number, h = 4, c = apagado) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={c} />;
  return (
    <svg viewBox="0 0 120 64" className="w-full h-auto" aria-hidden>
      {forma === 'numero' && <>{risco(14, 16, 34)}{risco(14, 27, 62, 10, cor)}{risco(14, 46, 44)}</>}
      {forma === 'barra' && <>{risco(14, 13, 34)}{risco(14, 23, 56, 9, cor)}{risco(14, 46, 92, 5)}{risco(14, 46, 54, 5, cor)}</>}
      {forma === 'lista' && [12, 28, 44].map((y, i) => (
        <g key={y}><circle cx={19} cy={y + 4} r={5} fill={cor} opacity={1 - i * 0.25} />{risco(31, y + 2, 44 - i * 8)}{risco(88, y + 2, 18)}</g>
      ))}
      {forma === 'grafico' && (
        <>
          <path d="M12 50 C24 46 28 30 40 33 S58 44 70 28 S92 14 108 18 V54 H12Z" fill={cor} opacity={0.16} />
          <path d="M12 50 C24 46 28 30 40 33 S58 44 70 28 S92 14 108 18" fill="none" stroke={cor} strokeWidth={2.5} strokeLinecap="round" />
        </>
      )}
      {forma === 'anel' && (
        <>
          <circle cx={34} cy={32} r={17} fill="none" stroke={apagado} strokeWidth={6} />
          <circle cx={34} cy={32} r={17} fill="none" stroke={cor} strokeWidth={6} strokeLinecap="round" strokeDasharray="70 200" transform="rotate(-90 34 32)" />
          {risco(64, 22, 40, 8, cor)}{risco(64, 38, 30)}
        </>
      )}
    </svg>
  );
}
