'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpToLine, Loader2, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { AREAS, MAX_FRASE, type AreaMapa, type FotoMapa } from '@/lib/mapa-sonhos';

export default function EditarFotoMapa({ foto, onClose, onSalvo, onApagado, semDestacar = false }: {
  foto: FotoMapa;
  /** No quadro livre a ordem é pela camada (Frente/Trás), não pelo começo do mosaico. */
  semDestacar?: boolean;
  onClose: () => void;
  onSalvo: (f: FotoMapa) => void;
  onApagado: (id: string) => void;
}) {
  const { phone } = useAuth();
  const confirmar = useConfirmar();
  const { data: opcoes } = useApi(phone ? `mapa-sonhos:opcoes:${phone}` : null, () => api.grow.mapaSonhos.opcoes());
  const [frase, setFrase] = useState(foto.frase || '');
  const [area, setArea] = useState<AreaMapa | null>(foto.area);
  const [meta, setMeta] = useState(foto.meta ? `${foto.meta.tipo}:${foto.meta.id}` : '');
  const [ocupado, setOcupado] = useState<'' | 'salvar' | 'topo' | 'apagar'>('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    document.body.dataset.rodapeAberto = '1';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => { delete document.body.dataset.rodapeAberto; window.removeEventListener('keydown', esc); };
  }, [onClose]);

  const metaDoSelect = () => {
    if (!meta) return null;
    const [tipo, id] = meta.split(':') as ['vida' | 'dinheiro', string];
    return { tipo, id };
  };

  async function salvar(extra: { destacar?: boolean } = {}) {
    setOcupado(extra.destacar ? 'topo' : 'salvar'); setErro('');
    try {
      onSalvo(await api.grow.mapaSonhos.editar(foto.id, { frase: frase.trim() || null, area, meta: metaDoSelect(), ...extra }));
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui salvar. Tente de novo.'); }
    finally { setOcupado(''); }
  }

  async function apagar() {
    if (!(await confirmar({ titulo: 'Apagar esta foto do mapa?', mensagem: 'Ela sai do mapa inteiro: dos quadros deitado e em pé e do mosaico. A meta ligada a ela continua como está.', confirmar: 'Apagar foto', perigo: true }))) return;
    setOcupado('apagar'); setErro('');
    try { await api.grow.mapaSonhos.apagar(foto.id); onApagado(foto.id); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui apagar. Tente de novo.'); setOcupado(''); }
  }

  // Só abre depois de um toque: nunca roda no servidor, então o document existe.
  const temMetas = !!opcoes && (opcoes.vida.length > 0 || opcoes.dinheiro.length > 0);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="editar-foto-titulo" onClick={(e) => e.stopPropagation()}
        className="w-full max-h-[92dvh] overflow-y-auto rounded-t-3xl border border-border bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="editar-foto-titulo" className="text-base font-bold text-foreground">Editar foto</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground">
            <X size={18} />
          </button>
        </div>

        <div className="mt-3 overflow-hidden rounded-2xl" style={{ background: foto.cor || 'hsl(var(--bg-muted))' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {foto.url_mini && <img src={foto.url_mini} alt="" className="h-48 w-full object-cover sm:h-56" />}
        </div>

        <label className="mt-5 block">
          <span className="flex items-baseline justify-between text-sm font-semibold text-foreground">
            Frase <span className="text-xs font-normal text-muted-foreground tabular-nums">{frase.length}/{MAX_FRASE}</span>
          </span>
          <input value={frase} onChange={(e) => setFrase(e.target.value.slice(0, MAX_FRASE))} maxLength={MAX_FRASE}
            placeholder="Ex.: Aprovado na Polícia Penal"
            className="mt-1.5 w-full min-h-[44px] rounded-xl border border-border bg-background px-3 text-base text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
        </label>

        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-foreground">Área da vida</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {AREAS.map(({ id, nome, icone: I }) => {
              const on = area === id;
              return (
                <button key={id} type="button" aria-pressed={on} onClick={() => setArea(on ? null : id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors ${
                    on ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                  <I size={14} aria-hidden /> {nome}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="mt-5 block">
          <span className="text-sm font-semibold text-foreground">Ligar a uma meta</span>
          <select value={meta} onChange={(e) => setMeta(e.target.value)} disabled={!opcoes}
            className="mt-1.5 w-full min-h-[44px] rounded-xl border border-border bg-background px-3 text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60">
            <option value="">{opcoes ? 'Nenhuma' : 'Carregando metas…'}</option>
            {!!opcoes?.vida.length && (
              <optgroup label="Metas de vida">
                {opcoes.vida.map((m) => <option key={m.id} value={`vida:${m.id}`}>{m.icone ? `${m.icone} ` : ''}{m.titulo}{m.concluida ? ' (alcançada)' : ''}</option>)}
              </optgroup>
            )}
            {!!opcoes?.dinheiro.length && (
              <optgroup label="Metas de dinheiro">
                {opcoes.dinheiro.map((m) => <option key={m.id} value={`dinheiro:${m.id}`}>{m.icone ? `${m.icone} ` : ''}{m.titulo}{m.concluida ? ' (alcançada)' : ''}</option>)}
              </optgroup>
            )}
          </select>
          <span className="mt-1.5 block text-xs text-muted-foreground">
            {opcoes && !temMetas ? 'Você ainda não tem metas. Crie uma na aba Metas para ligar a foto.' : 'A foto mostra quanto falta e ganha o selo "Conquistado" quando a meta for alcançada.'}
          </span>
        </label>

        {erro && <p role="alert" className="mt-4 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{erro}</p>}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <button type="button" onClick={apagar} disabled={!!ocupado}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400 sm:mr-auto">
            {ocupado === 'apagar' ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} aria-hidden />} Apagar foto
          </button>
          {!semDestacar && <button type="button" onClick={() => salvar({ destacar: true })} disabled={!!ocupado}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50">
            {ocupado === 'topo' ? <Loader2 size={15} className="animate-spin" /> : <ArrowUpToLine size={15} aria-hidden />} Pôr em primeiro
          </button>}
          <button type="button" onClick={() => salvar()} disabled={!!ocupado}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-primary/25 hover:opacity-90 disabled:opacity-50">
            {ocupado === 'salvar' && <Loader2 size={15} className="animate-spin" />} Salvar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
