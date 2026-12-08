'use client';

// Arquivos do compromisso (migration 219). Saem 90 dias depois dele, a não ser
// que a pessoa guarde no Drive. Regras no backend (services/anexosAgenda.js).

import { useRef, useState } from 'react';
import { FileText, FolderCheck, FolderPlus, Loader2, Paperclip, X } from 'lucide-react';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { somaDias } from '@/lib/hoje';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { useConfirmar } from '@/contexts/ConfirmContext';

export interface AnexoAgenda { id: string; nome: string; tamanho: number | null; no_drive: boolean; exclui_em: string; url: string | null }

const MAX = 5, MAX_MB = 10, DIAS = 90;
const dataBR = (d: string) => d.split('-').reverse().join('/');
const mb = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`);
export const chaveAnexos = (id: string) => `agenda:anexos:${id}`;

/** Sobe um arquivo pro compromisso já salvo. Lança com o motivo em texto de cliente. */
export async function enviarAnexo(compromissoId: string, arq: File): Promise<AnexoAgenda[]> {
  const { id, path, token } = await api.grow.anexos.preparar(compromissoId, { filename: arq.name, tamanho: arq.size });
  const { error } = await supabase.storage.from('dados-arquivos').uploadToSignedUrl(path, token, arq);
  if (error) throw new Error('O envio falhou. Confira a internet e tente de novo.');
  return api.grow.anexos.confirmar(id);
}

export default function AnexosCompromisso({ compromissoId, fim, novos, onNovos, ocupado }: {
  compromissoId?: string; fim: string; novos: File[]; onNovos: (f: File[]) => void; ocupado: boolean;
}) {
  const hoje = useHoje(), confirmar = useConfirmar();
  const input = useRef<HTMLInputElement>(null);
  const { data, error, mutate } = useApi<AnexoAgenda[]>(compromissoId ? chaveAnexos(compromissoId) : null, () => api.grow.anexos.listar(compromissoId!));
  const [mexendo, setMexendo] = useState('');
  const [erro, setErro] = useState('');
  const salvos = data || [], total = salvos.length + novos.length;

  function escolher(lista: FileList | null) {
    const arqs = [...(lista || [])];
    if (input.current) input.current.value = '';
    const grandes = arqs.filter((a) => a.size > MAX_MB * 1048576);
    const cabem = arqs.filter((a) => a.size > 0 && a.size <= MAX_MB * 1048576);
    setErro(grandes.length ? `${grandes[0].name} passa de ${MAX_MB} MB.` : total + cabem.length > MAX ? `Cada compromisso aceita até ${MAX} arquivos.` : '');
    onNovos([...novos, ...cabem].slice(0, MAX - salvos.length));
  }
  async function rodar(id: string, fn: () => Promise<AnexoAgenda[]>) {
    setMexendo(id); setErro('');
    try { await mutate(await fn(), { revalidate: false }); } catch (e) { setErro((e as Error).message || 'Não consegui agora. Tente de novo.'); }
    setMexendo('');
  }
  async function remover(a: AnexoAgenda) {
    const sim = await confirmar({ titulo: 'Remover este arquivo?', mensagem: a.no_drive ? 'Ele sai do compromisso e continua no seu Drive.' : 'Ele será excluído e não dá para recuperar.', confirmar: 'Remover', perigo: !a.no_drive });
    if (sim) await rodar(a.id, () => api.grow.anexos.remover(a.id));
  }
  const ref = fim > hoje ? fim : hoje;
  const linha = 'flex items-center gap-2 rounded-xl bg-muted/40 pl-3 pr-1 py-1';
  const botao = 'w-11 h-11 flex-shrink-0 grid place-items-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40';

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Arquivos <span className="normal-case font-normal text-muted-foreground/70">(opcional)</span></p>
      <div className="space-y-1.5">
        {salvos.map((a) => (
          <div key={a.id} className={linha}>
            <FileText size={16} className="text-muted-foreground flex-shrink-0" aria-hidden />
            <a href={a.url || undefined} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-0 py-1">
              <span className="block text-sm font-semibold text-foreground truncate">{a.nome}</span>
              <span className="block text-xs text-muted-foreground">{!a.url ? 'Arquivo indisponível' : a.no_drive ? 'Guardado no Drive' : `Será excluído em ${dataBR(a.exclui_em)}`}</span>
            </a>
            {a.no_drive ? <span className="w-11 h-11 grid place-items-center text-primary" title="Guardado no Drive"><FolderCheck size={17} aria-hidden /></span>
              : <button type="button" className={botao} disabled={!!mexendo || ocupado} aria-label={`Guardar ${a.nome} no Drive`} title="Guardar no Drive" onClick={() => rodar(a.id, () => api.grow.anexos.guardar(a.id))}>{mexendo === a.id ? <Loader2 size={16} className="animate-spin" /> : <FolderPlus size={17} />}</button>}
            <button type="button" className={botao} disabled={!!mexendo || ocupado} aria-label={`Remover ${a.nome}`} onClick={() => remover(a)}><X size={16} /></button>
          </div>
        ))}
        {novos.map((f, i) => (
          <div key={`${f.name}-${i}`} className={linha}>
            {ocupado ? <Loader2 size={16} className="animate-spin text-primary flex-shrink-0" /> : <FileText size={16} className="text-muted-foreground flex-shrink-0" aria-hidden />}
            <span className="flex-1 min-w-0 py-1"><span className="block text-sm font-semibold text-foreground truncate">{f.name}</span><span className="block text-xs text-muted-foreground">{mb(f.size)}, será enviado ao salvar</span></span>
            <button type="button" className={botao} disabled={ocupado} aria-label={`Tirar ${f.name}`} onClick={() => onNovos(novos.filter((_, j) => j !== i))}><X size={16} /></button>
          </div>
        ))}
      </div>
      {total < MAX && (
        <button type="button" disabled={ocupado} onClick={() => input.current?.click()}
                className="mt-1.5 w-full min-h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 disabled:opacity-50">
          <Paperclip size={15} /> Anexar arquivo
        </button>
      )}
      <input ref={input} type="file" multiple hidden aria-label="Anexar arquivo" onChange={(e) => escolher(e.target.files)} />
      <p className="mt-1.5 text-xs text-muted-foreground">
        {total === 0 ? `Até ${MAX} arquivos de ${MAX_MB} MB. Eles são excluídos ${DIAS} dias depois do compromisso.`
          : novos.length > 0 ? `Os novos serão excluídos em ${dataBR(somaDias(ref, DIAS))}. Depois de salvar, abra o compromisso para guardar no Drive.`
          : salvos.some((a) => !a.no_drive) ? 'Para manter sem prazo, toque na pasta e guarde no Drive.' : 'Arquivos no Drive não têm prazo.'}
      </p>
      {(erro || (error && compromissoId)) && <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{erro || (error as Error).message}</p>}
    </div>
  );
}
