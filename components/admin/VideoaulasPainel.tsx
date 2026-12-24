'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { MessageSquareText, RefreshCw } from 'lucide-react';
import { TODAS_AULAS, tituloDaAula } from '@/lib/videoaulas';

// Admin → Videoaulas: o que os clientes acharam de cada aula (Ajuda → Videoaulas).
// Notas de 1 a 5 + comentário opcional; uma avaliação por cliente e aula.

type Avaliacao = {
  id: string; user_id: string; aula: string; nota: number; comentario: string | null;
  created_at: string; updated_at: string; nome: string | null; email: string | null;
};

const fetcher = (u: string) => fetch(u).then((r) => r.json());
const fmtData = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function VideoaulasPainel() {
  const { data, isLoading, mutate } = useSWR<{ avaliacoes: Avaliacao[]; erro?: string }>('/api/admin/videoaulas', fetcher);
  const [aula, setAula] = useState<string>('todas');
  const [soComentario, setSoComentario] = useState(false);
  const lista = data?.avaliacoes || [];

  // Resumo por aula, na ordem do catálogo; aula sem nenhuma nota também entra.
  const resumo = TODAS_AULAS.map((a) => {
    const notas = lista.filter((r) => r.aula === a.id).map((r) => r.nota);
    const media = notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null;
    return { id: a.id, titulo: a.titulo, publicada: !!a.youtube, qtd: notas.length, media };
  });
  const geral = lista.length ? lista.reduce((s, r) => s + r.nota, 0) / lista.length : null;

  const visiveis = lista
    .filter((r) => aula === 'todas' || r.aula === aula)
    .filter((r) => !soComentario || (r.comentario || '').trim());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">
          {lista.length
            ? <><b className="text-foreground tabular-nums">{lista.length}</b> avaliações · média geral <b className="text-foreground tabular-nums">{geral!.toFixed(1).replace('.', ',')}</b> de 5</>
            : isLoading ? 'Carregando…' : 'Nenhuma avaliação ainda.'}
        </p>
        <button onClick={() => mutate()} className="ml-auto inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground border border-border/60">
          <RefreshCw size={13} /> Atualizar
        </button>
      </div>
      {data?.erro && (
        <p className="text-sm text-amber-500">Não deu pra ler as avaliações ({data.erro}). A migration 244 já foi rodada?</p>
      )}

      {/* Por aula */}
      <div className="rounded-2xl border border-border/60 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="text-left font-semibold px-3 py-2">Aula</th>
              <th className="text-right font-semibold px-3 py-2">Avaliações</th>
              <th className="text-right font-semibold px-3 py-2">Média</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {resumo.map((r) => (
              <tr key={r.id} onClick={() => setAula(aula === r.id ? 'todas' : r.id)}
                  className={`cursor-pointer hover:bg-muted/30 ${aula === r.id ? 'bg-muted/40' : ''}`}>
                <td className="px-3 py-2">
                  <span className="text-foreground">{r.titulo}</span>
                  {!r.publicada && <span className="ml-2 text-[11px] text-muted-foreground">(sem vídeo publicado)</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{r.qtd || '—'}</td>
                <td className={`px-3 py-2 text-right tabular-nums font-semibold ${
                  r.media == null ? 'text-muted-foreground' : r.media < 3 ? 'text-red-500' : r.media < 4 ? 'text-amber-500' : 'text-emerald-500'}`}>
                  {r.media == null ? '—' : r.media.toFixed(1).replace('.', ',')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Avaliações */}
      <div className="flex flex-wrap items-center gap-2">
        <select value={aula} onChange={(e) => setAula(e.target.value)}
                className="h-9 rounded-xl bg-card px-2 text-sm text-foreground" style={{ border: '1px solid hsl(var(--border))' }}>
          <option value="todas">Todas as aulas</option>
          {TODAS_AULAS.map((a) => <option key={a.id} value={a.id}>{a.titulo}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={soComentario} onChange={(e) => setSoComentario(e.target.checked)} />
          Só com comentário
        </label>
      </div>

      <ul className="space-y-2">
        {visiveis.map((r) => (
          <li key={r.id} className="rounded-2xl border border-border/60 p-3" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`inline-grid h-7 min-w-7 px-1.5 place-items-center rounded-lg text-sm font-bold text-white tabular-nums ${
                r.nota <= 2 ? 'bg-red-500' : r.nota === 3 ? 'bg-amber-500' : 'bg-emerald-500'}`}>{r.nota}</span>
              <span className="text-sm font-semibold text-foreground">{tituloDaAula(r.aula)}</span>
              <span className="text-xs text-muted-foreground">{r.nome || 'Sem nome'}{r.email ? ` · ${r.email}` : ''}</span>
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">{fmtData(r.updated_at)}</span>
            </div>
            {r.comentario && (
              <p className="mt-2 flex gap-2 text-sm text-foreground whitespace-pre-wrap">
                <MessageSquareText size={14} className="mt-0.5 flex-shrink-0 text-muted-foreground" />
                {r.comentario}
              </p>
            )}
          </li>
        ))}
        {!visiveis.length && lista.length > 0 && (
          <li className="text-sm text-muted-foreground">Nenhuma avaliação com esse filtro.</li>
        )}
      </ul>
    </div>
  );
}
