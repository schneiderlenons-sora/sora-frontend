'use client';

// Modelos prontos: um toque cria as fichas, depois a pessoa ajusta.
import { useState } from 'react';
import { Loader2, CalendarDays, Layers } from 'lucide-react';
import { api } from '@/lib/api';
import { MODELOS, fichasDoModelo, type Modelo } from '@/lib/treinos/modelos';
import { textoDias } from '@/lib/treinos/regras';
import { Folha } from './ui';

export default function ModelosFolha({ onClose, onCriado }: { onClose: () => void; onCriado: (msg: string) => void }) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState('');

  async function usar(m: Modelo) {
    setOcupado(m.id); setErro('');
    try {
      await api.saude.treino.criarLote(fichasDoModelo(m));
      onCriado(m.fichas.length === 1 ? 'Ficha criada. Ajuste as cargas no primeiro treino.' : `${m.fichas.length} fichas criadas. Ajuste o que quiser.`);
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para criar.'); setOcupado(null); }
  }

  return (
    <Folha titulo="Modelos prontos" subtitulo="Comece por um e ajuste do seu jeito" onClose={onClose} ocupado={!!ocupado} largo>
      <div className="p-4 sm:p-5 space-y-3">
        {erro && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{erro}</p>}
        {MODELOS.map((m) => (
          <article key={m.id} className="rounded-2xl border border-border/60 p-4" style={{ background: 'hsl(var(--bg-subtle) / 0.5)' }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-foreground">{m.nome}</h3>
                <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">{m.resumo}</p>
              </div>
              <span className="flex-shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold bg-muted text-muted-foreground">{m.nivel}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} aria-hidden /> {m.porSemana}× por semana</span>
              <span className="inline-flex items-center gap-1.5"><Layers size={13} aria-hidden /> {m.fichas.length} {m.fichas.length === 1 ? 'ficha' : 'fichas'}</span>
            </div>
            <ul className="mt-3 space-y-1.5">
              {m.fichas.map((f) => (
                <li key={f.nome} className="flex items-center gap-2 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: f.cor }} aria-hidden />
                  <span className="font-semibold text-foreground truncate">{f.nome}</span>
                  <span className="text-xs text-muted-foreground ml-auto flex-shrink-0">{f.itens.length} exercícios · {textoDias(f.dias)}</span>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => usar(m)} disabled={!!ocupado}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-foreground text-background text-sm font-bold transition hover:opacity-90 active:scale-[0.99] disabled:opacity-50" style={{ minHeight: 46 }}>
              {ocupado === m.id ? <Loader2 size={15} className="animate-spin" /> : null} Usar este modelo
            </button>
          </article>
        ))}
      </div>
    </Folha>
  );
}
