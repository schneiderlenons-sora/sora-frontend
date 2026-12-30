'use client';

// Aba "Fichas": cada ficha com dias, músculos e o botão de começar.
import { useState } from 'react';
import { Play, Pencil, Plus, LayoutTemplate, ChevronUp, ChevronDown, Clock } from 'lucide-react';
import { api } from '@/lib/api';
import { nomeMusculo, corMusculo } from '@/lib/treinos/exercicios';
import { textoDias, minutosEstimados, musculosDaFicha, fmtMin, type Ficha } from '@/lib/treinos/regras';
import { Bloco, COR } from './ui';

export default function FichasLista({ fichas, onComecar, onEditar, onNova, onModelos, onMudou }: {
  fichas: Ficha[];
  onComecar: (id: string) => void;
  onEditar: (f: Ficha) => void;
  onNova: () => void;
  onModelos: () => void;
  onMudou: () => void;
}) {
  const [ordem, setOrdem] = useState<string[] | null>(null);
  const lista = ordem ? ordem.map((id) => fichas.find((f) => f.id === id)).filter((f): f is Ficha => !!f) : fichas;

  async function mover(i: number, d: -1 | 1) {
    const ids = lista.map((f) => f.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setOrdem(ids);
    try { await api.saude.treino.ordenarFichas(ids); onMudou(); } catch { setOrdem(null); }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onNova}
          className="inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition hover:brightness-110 active:scale-[0.98]" style={{ background: COR, minHeight: 48 }}>
          <Plus size={16} aria-hidden /> Nova ficha
        </button>
        <button type="button" onClick={onModelos}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted/40" style={{ minHeight: 48 }}>
          <LayoutTemplate size={16} aria-hidden /> Modelos prontos
        </button>
      </div>

      {lista.length === 0 ? (
        <Bloco className="p-8 text-center">
          <p className="text-sm font-semibold text-foreground">Nenhuma ficha ainda</p>
          <p className="text-sm text-muted-foreground mt-1">Crie a sua ou comece por um modelo pronto.</p>
        </Bloco>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {lista.map((f, i) => {
            const musc = musculosDaFicha(f);
            return (
              <li key={f.id}>
                <Bloco className="relative overflow-hidden h-full flex flex-col">
                  <div className="h-1.5" style={{ background: f.cor }} aria-hidden />
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-bold text-foreground leading-snug">{f.nome}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {textoDias(f.dias)} · {f.itens.length} {f.itens.length === 1 ? 'exercício' : 'exercícios'}
                          <span className="inline-flex items-center gap-1 ml-2"><Clock size={11} aria-hidden />~{fmtMin(minutosEstimados(f))}</span>
                        </p>
                      </div>
                      {lista.length > 1 && (
                        <div className="flex -mr-2 -mt-1.5">
                          <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir ${f.nome}`} className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted/60 disabled:opacity-25"><ChevronUp size={16} /></button>
                          <button type="button" onClick={() => mover(i, 1)} disabled={i === lista.length - 1} aria-label={`Descer ${f.nome}`} className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted/60 disabled:opacity-25"><ChevronDown size={16} /></button>
                        </div>
                      )}
                    </div>
                    {musc.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {musc.map((m) => (
                          <span key={m} className="inline-flex items-center gap-1 rounded-full bg-muted/70 px-2 py-0.5 text-[11px] font-medium text-foreground/80">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: corMusculo(m) }} aria-hidden />{nomeMusculo(m)}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-4 pt-1 flex gap-2 mt-auto">
                      <button type="button" onClick={() => onComecar(f.id)} disabled={!f.itens.length}
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40" style={{ background: f.cor, minHeight: 44 }}>
                        <Play size={14} fill="currentColor" aria-hidden /> Começar
                      </button>
                      <button type="button" onClick={() => onEditar(f)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted/40" style={{ minHeight: 44 }}>
                        <Pencil size={14} aria-hidden /> Editar
                      </button>
                    </div>
                  </div>
                </Bloco>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
