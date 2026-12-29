'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AbaBloqueada from '@/components/planos/AbaBloqueada';
import { useAuth } from '@/contexts/AuthContext';

// =============================================================================
// Negócios TRANCADO abre aqui, no painel PRINCIPAL — não no /negocios.
//
// ⚠️ O /negocios é um painel irmão, com menu próprio: quem entrava sem acesso
// via a barra lateral virar o menu de Negócios e ficava "preso" lá, com uma
// tela de venda que não era o cartão dos planos (relato do dono, 29/12/2026).
// Aqui o shell continua o de sempre, o cartão é o mesmo das outras abas e o
// "fechar" (router.back) volta pra tela de onde a pessoa veio.
//
// Quem TEM Negócios e cai aqui (link velho, plano acabou de liberar) segue pro
// painel de verdade.
// =============================================================================
export default function ConhecerNegocios() {
  const router = useRouter();
  const { perfil, temNegocios } = useAuth();
  useEffect(() => {
    if (perfil && temNegocios) router.replace('/negocios');
  }, [perfil, temNegocios, router]);
  if (perfil && temNegocios) return null;
  return <AbaBloqueada feature="negocios" />;
}
