import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { checkAdmin } from '@/lib/admin-server';

export const dynamic = 'force-dynamic';

// Avaliações das videoaulas (admin → Videoaulas). Migration 244.
// Devolve as 500 mais recentes, com nome e e-mail de quem avaliou; o resumo
// por aula (média, quantidade) é feito no cliente sobre a mesma lista.
export async function GET() {
  const gate = await checkAdmin();
  if ('error' in gate) return gate.error;

  const { data, error } = await supabaseAdmin.from('videoaula_feedbacks')
    .select('id, user_id, aula, nota, comentario, created_at, updated_at')
    .order('updated_at', { ascending: false }).limit(500);
  if (error) return NextResponse.json({ avaliacoes: [], erro: error.message });

  const ids = [...new Set((data || []).map((r) => r.user_id))];
  const pessoas = new Map<string, { name: string | null; email: string | null }>();
  if (ids.length) {
    const { data: us, error: eu } = await supabaseAdmin.from('users')
      .select('id, name, email').in('id', ids);
    if (eu) console.warn('[admin/videoaulas] users:', eu.message);
    for (const u of us || []) pessoas.set(u.id, { name: u.name, email: u.email });
  }

  const avaliacoes = (data || []).map((r) => ({
    ...r,
    nome: pessoas.get(r.user_id)?.name || null,
    email: pessoas.get(r.user_id)?.email || null,
  }));
  return NextResponse.json({ avaliacoes });
}
