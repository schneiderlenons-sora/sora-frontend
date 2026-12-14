'use client';

// Um curso por dentro: módulos, aulas, progresso e a próxima aula. Vale pra
// todos os tipos (curso online, idioma, concurso e faculdade).

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ExternalLink, Pencil, Play } from 'lucide-react';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import ConteudoCurso from '@/components/estudos/ConteudoCurso';
import ModalCurso from '@/components/estudos/ModalCurso';
import ModalSessao from '@/components/estudos/ModalSessao';
import { useAuth } from '@/contexts/AuthContext';
import { useConteudoCurso } from '@/lib/useConteudoCurso';
import type { Aula } from '@/lib/conteudo-curso';

const VOLTAR: Record<string, { href: string; nome: string }> = {
  concurso: { href: '/grow/estudos/concursos', nome: 'Concursos' },
  faculdade: { href: '/grow/estudos/faculdade', nome: 'Faculdade' },
};
const CURSOS = { href: '/grow/estudos/cursos', nome: 'Cursos' };
const linkSeguro = (u?: string | null) => (!u ? null : /^https?:\/\//i.test(u) ? u : /^[a-z][a-z0-9+.-]*:/i.test(u) ? null : `https://${u}`);

export default function CursoPage() {
  const { id } = useParams<{ id: string }>();
  const { phone } = useAuth();
  const router = useRouter();
  const loja = useConteudoCurso(id);
  const [editando, setEditando] = useState(false);
  const [estudar, setEstudar] = useState<{ aula: Aula | null } | null>(null);

  const curso = loja.dados?.curso;
  const voltar = VOLTAR[curso?.tipo] || CURSOS;

  if (!loja.dados) {
    if (!loja.erro) return <SectionSkeleton />;
    const naoExiste = (loja.erro as { status?: number }).status === 404;
    return (
      <div className="max-w-7xl mx-auto pb-20 pt-10 text-center">
        <p className="text-base font-bold text-foreground">{naoExiste ? 'Este curso não existe mais' : 'Não consegui abrir o curso'}</p>
        <p className="text-sm text-muted-foreground mt-1.5">{naoExiste ? 'Ele pode ter sido excluído.' : 'Confira sua internet e tente de novo.'}</p>
        <div className="mt-5 flex justify-center gap-2">
          {!naoExiste && <button type="button" onClick={() => loja.recarregar()} className="min-h-11 px-4 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-700">Tentar de novo</button>}
          <Link href={CURSOS.href} className="min-h-11 px-4 rounded-xl bg-muted text-foreground text-sm font-bold inline-flex items-center">Ver meus cursos</Link>
        </div>
      </div>
    );
  }

  const link = linkSeguro(curso.url);
  // Com aula pra fazer, o "Estudar" é o do cartão da próxima aula.
  const temProxima = loja.dados.aulas.some((a) => !a.concluida_em);
  const detalhes = [curso.instituicao, curso.instrutor].filter(Boolean).join(', ');
  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-4">
      <Link href={voltar.href} className="inline-flex items-center gap-1.5 min-h-11 pr-3 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft size={16} aria-hidden /> {voltar.nome}</Link>

      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="w-14 h-14 rounded-2xl grid place-items-center flex-shrink-0 text-2xl" style={{ background: `${curso.cor || '#7c3aed'}1F` }} aria-hidden>{curso.icone || '📚'}</div>
        <div className="flex-1 min-w-[12rem]">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground leading-tight break-words">{curso.nome}</h1>
          {detalhes && <p className="text-sm text-muted-foreground mt-0.5 break-words">{detalhes}</p>}
        </div>
        <div className={`flex items-center gap-2 sm:w-auto ${temProxima && !link ? '' : 'w-full'}`}>
          {!temProxima && <button type="button" onClick={() => setEstudar({ aula: null })} className="flex-1 sm:flex-none min-h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-700"><Play size={14} fill="currentColor" aria-hidden /> Estudar</button>}
          {link && <a href={link} target="_blank" rel="noopener noreferrer" className={`min-h-11 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-muted/70 text-foreground text-sm font-semibold hover:bg-muted whitespace-nowrap ${temProxima ? 'flex-1 sm:flex-none' : ''}`}><ExternalLink size={15} aria-hidden /> Abrir link</a>}
          <button type="button" onClick={() => setEditando(true)} aria-label="Editar curso" className="w-11 h-11 flex-shrink-0 grid place-items-center rounded-xl bg-muted/70 text-foreground hover:bg-muted"><Pencil size={15} aria-hidden /></button>
        </div>
      </header>

      <ConteudoCurso loja={loja} phone={phone} onEstudar={(aula) => setEstudar({ aula })} />

      {editando && phone && (
        <ModalCurso phone={phone} curso={curso} onClose={() => setEditando(false)} onExcluido={() => router.replace(voltar.href)}
                    onSuccess={() => { setEditando(false); void loja.recarregar(); }} />
      )}
      {estudar && phone && (
        <ModalSessao phone={phone} disciplinas={[]} cursos={[curso]} cursoInicial={curso.id} aulaInicial={estudar.aula}
                     onClose={() => setEstudar(null)} onSuccess={() => { setEstudar(null); void loja.recarregar(); }} />
      )}
    </div>
  );
}
