import { NextRequest, NextResponse } from 'next/server';

// Volta do Google depois que a pessoa autoriza (ou recusa) o Google Agenda.
// Mora no forsora.com porque o Google só aceita endereço de um domínio nosso.
// Repassa o código pro backend, que confere o `state` assinado e guarda a
// conexão. Sem cookie de login: no app de iPhone isto abre no Safari.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const RESULTADOS = ['ok', 'expirado', 'sem-permissao', 'erro'];

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  let resultado = 'erro';
  if (p.get('error')) {
    resultado = p.get('error') === 'access_denied' ? 'cancelado' : 'erro';
  } else {
    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/google-agenda/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: p.get('code'), state: p.get('state') }),
        cache: 'no-store',
      });
      const j = await r.json();
      if (RESULTADOS.includes(j?.resultado)) resultado = j.resultado;
    } catch { /* fica 'erro' */ }
  }
  return NextResponse.redirect(new URL(`/oauth/google-agenda?r=${resultado}`, req.url), {
    status: 303,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
