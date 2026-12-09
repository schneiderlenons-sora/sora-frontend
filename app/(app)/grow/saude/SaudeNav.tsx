'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Dumbbell, Apple,
  CalendarHeart, Pill, Ruler, Droplet, HeartPulse, CalendarCheck, Activity,
} from 'lucide-react';

// ⚠️ As MESMAS abas em todo lugar, app de iPhone inclusive. Esconder aba no app
// "até a Apple aprovar" é o que a regra 5.6 da Apple proíbe (recusa de dez/2026).
const TABS: { href: string; label: string; icon: typeof Pill }[] = [
  { href: '/grow/saude/dashboard', label: 'Dashboard',  icon: LayoutDashboard },
  { href: '/grow/saude/ciclo',     label: 'Ciclo',      icon: Droplet },
  { href: '/grow/saude/sintomas',  label: 'Sintomas',   icon: HeartPulse },
  { href: '/grow/saude/pressao',   label: 'Pressão',    icon: Activity },
  { href: '/grow/saude/cuidados',  label: 'Cuidados',   icon: CalendarCheck },
  { href: '/grow/saude/treinos',   label: 'Treinos',    icon: Dumbbell },
  { href: '/grow/saude/nutricao',  label: 'Nutrição',   icon: Apple },
  { href: '/grow/saude/consultas', label: 'Consultas',  icon: CalendarHeart },
  { href: '/grow/saude/remedios',  label: 'Remédios',   icon: Pill },
  { href: '/grow/saude/corpo',     label: 'Corpo',      icon: Ruler },
];

// Sub-nav das seções de Saúde — abaixo do hero, NÃO sticky (estilo das abas
// de Hábitos). Renderizada por cada página logo após o card de título.
export default function SaudeNav() {
  const pathname = usePathname();
  const faixa = useRef<HTMLDivElement>(null);
  // São 10 abas: no celular a ativa vem pro centro (e não some atrás do botão de tema).
  useEffect(() => {
    const f = faixa.current, a = f?.querySelector<HTMLElement>('[aria-current]');
    if (f && a) f.scrollLeft += a.getBoundingClientRect().left - f.getBoundingClientRect().left - (f.clientWidth - a.offsetWidth) / 2;
  }, [pathname]);
  return (
    <div ref={faixa} className="flex items-center gap-1 overflow-x-auto scrollbar-none -mx-1 px-1 max-md:pr-14">
      {TABS.map(({ href, label, icon: Icon }) => {
        const ativo = pathname === href || (pathname === '/grow/saude' && href === '/grow/saude/dashboard');
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativo ? 'page' : undefined}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              ativo
                ? 'bg-primary text-white shadow-sm shadow-primary/20'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
            }`}
          >
            <Icon size={12} />
            {label}
          </Link>
        );
      })}
    </div>
  );
}
