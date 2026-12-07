'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Força o usuário a completar o wizard de onboarding antes de acessar
 * qualquer página do app. Rotas excluídas: /onboarding, /login, /signup,
 * /api/*, /vincular-whatsapp, landing (/).
 *
 * Comportamento:
 *   - Perfil carregado e onboarding_completed === false → redirect /onboarding
 *   - Se já completou ou em rota pública → não faz nada
 */
export default function OnboardingRedirect() {
  const { perfil, loading, plano } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const ja = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!perfil) return;
    if (plano === 'inativo') return;        // paywall tem prioridade — paga antes de onboardar
    if (perfil.onboarding_completed) return;

    // Rotas públicas / fora do app — não redireciona
    const rotasPublicas = [
      '/',
      '/login',
      '/signup',
      '/onboarding',
      // A demonstração É o onboarding de quem vem do app — mandar pro
      // wizard no meio dela desfaria a tela inteira.
      '/tour',
      // O convite resolve o código e SÓ DEPOIS manda pro painel; o wizard no
      // meio disso perderia o código e o convidado ficaria fora do grupo.
      '/convite',
      // Convite de EMPRESA (Negócios multiusuário): resolve o código e só
      // depois entra — o wizard no meio perderia o convite, igual ao de grupo.
      '/convite-empresa',
      // Tela de consentimento do ChatGPT (OAuth): o wizard no meio perderia
      // os parâmetros e a conexão falharia sem explicação.
      '/oauth',
      // Documentação pública da Sora no ChatGPT/Claude.
      '/assistentes', '/sobre',
      '/vincular-whatsapp',
      '/oferta',
      '/checkout-vitalicio',
      // Pedir a exclusão da conta não pode exigir terminar o wizard antes.
      '/excluir-conta',
    ];
    if (!pathname) return;
    if (rotasPublicas.some((r) => pathname === r || pathname.startsWith(r + '/'))) return;
    if (pathname.startsWith('/api/')) return;

    if (ja.current) return;
    ja.current = true;
    router.replace('/onboarding');
  }, [perfil, loading, plano, pathname, router]);

  return null;
}
