'use client';

import { useEffect, useState } from 'react';
import { hojeSP } from '@/lib/hoje';

/**
 * O dia de hoje (São Paulo), que SE RENOVA com a tela aberta. Quem calcula o
 * "mês atual" a partir dele acompanha a virada do dia e do mês sozinho.
 *
 * Confere de minuto em minuto e sempre que a pessoa volta pro app (aba, janela,
 * PWA retomado): num celular o app dorme de um dia pro outro e o intervalo não
 * roda enquanto ele está suspenso. Só re-renderiza quando o dia MUDA.
 */
export function useHoje(): string {
  const [hoje, setHoje] = useState(() => hojeSP());
  useEffect(() => {
    const conferir = () => setHoje((h) => { const agora = hojeSP(); return agora === h ? h : agora; });
    conferir();
    const t = setInterval(conferir, 60_000);
    document.addEventListener('visibilitychange', conferir);
    window.addEventListener('focus', conferir);
    window.addEventListener('pageshow', conferir);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', conferir);
      window.removeEventListener('focus', conferir);
      window.removeEventListener('pageshow', conferir);
    };
  }, []);
  return hoje;
}
