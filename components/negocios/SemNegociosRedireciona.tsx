'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Chegou a /negocios (link direto, favorito, notificação) SEM ter o Negócios:
 * troca pelo cartão dos planos no painel principal (`/conhecer-negocios`).
 * `replace`, não `push`: o "voltar" do cartão leva pra tela de ANTES do
 * /negocios, em vez de cair de novo aqui. Só decide com o perfil carregado —
 * antes dele `temNegocios` é falso pra todo mundo e expulsaria quem paga.
 */
export default function SemNegociosRedireciona() {
  const router = useRouter();
  const { perfil, temNegocios } = useAuth();
  useEffect(() => {
    if (perfil && !temNegocios) router.replace('/conhecer-negocios');
  }, [perfil, temNegocios, router]);
  return null;
}
