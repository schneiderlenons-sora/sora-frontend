'use client';

// Arquivos do compromisso (migration 219), da tarefa e da subtarefa (223).
// Saem 90 dias depois do compromisso, ou 90 dias depois de a tarefa ser
// concluída, a não ser que a pessoa guarde no Drive. Regras no backend
// (services/anexosAgenda.js e services/anexosTarefa.js).

import { useRef, useState } from 'react';
import { FileText, FolderCheck, FolderPlus, Loader2, Paperclip, X } from 'lucide-react';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { somaDias } from '@/lib/hoje';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { useConfirmar } from '@/contexts/ConfirmContext';

export interface AnexoAgenda { id: string; nome: string; tamanho: number | null; no_drive: boolean; /** null = sem prazo (tarefa aberta) */ exclui_em: string | null; url: string | null }

const MAX = 5, MAX_MB = 10, DIAS = 90;
const dataBR = (d: string) => d.split('-').reverse().join('/');
const mb = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`);
export type DonoAnexo = 'compromisso' | 'tarefa' | 'subtarefa';
// ⚠️ "agenda:anexos:" no começo: é o que mantém os links assinados fora do disco (lib/swr-cache).
export const chaveAnexos = (id: string, dono: DonoAnexo = 'compromisso') => (dono === 'compromisso' ? `agenda:anexos:${id}` : `agenda:anexos:${dono}:${id}`);
const apiDe = (dono: DonoAnexo) => {
  const a = api.grow.anexos, t = api.grow.anexosTarefa;
  return dono === 'compromisso' ? a : { ...t, listar: (id: string) => t.listar(dono, id), preparar: (id: string, b: { filename: string; tamanho: number }) => t.preparar(dono, id, b) };
};

/** Sobe um arquivo pro compromisso (ou tarefa, ou subtarefa) já salvo. Lança com o motivo em texto de cliente. */
export async function enviarAnexo(compromissoId: string, arq: File, dono: DonoAnexo = 'compromisso'): Promise<AnexoAgenda[]> {
  const servico = apiDe(dono);
  const { id, path, token } = await servico.preparar(compromissoId, { filename: arq.name, tamanho: arq.size });
  const { error } = await supabase.storage.from('dados-arquivos').uploadToSignedUrl(path, token, arq);
  if (error) throw new Error('O envio falhou. Confira a internet e tente de novo.');
  return servico.confirmar(id);
}

const SEM_NOVOS: File[] = [];

export default function AnexosCompromisso({ compromissoId, dono = 'compromisso', fim = '', novos = SEM_NOVOS, onNovos, ocupado = false, onMudou, doCompromisso = false }: {
  compromissoId?: string; dono?: DonoAnexo; fim?: string; ocupado?: boolean;
  /** Arquivos que esperam o "Salvar". Sem `onNovos`, cada um sobe na hora. */
  novos?: File[]; onNovos?: (f: File[]) => void;
  /** Quantos arquivos ficaram, depois de mexer. */
  onMudou?: (n: number) => void;
  /** Subtarefa de um compromisso: o prazo é o dele. */
  doCompromisso?: boolean;
}) {
  const servico = apiDe(dono), deTarefa = dono !== 'compromisso';
  const hoje = useHoje(), confirmar = useConfirmar();
  const input = useRef<HTMLInputElement>(null);
  const { data, error, mutate } = useApi<AnexoAgenda[]>(compromissoId ? chaveAnexos(compromissoId, dono) : null, () => servico.listar(compromissoId!), { portao: false });
  const [subindo, setSubindo] = useState('');
  const [mexendo, setMexendo] = useState('');
  const [erro, setErro] = useState('');
  const salvos = data || [], total = salvos.length + novos.length;

  async function escolher(lista: FileList | null) {
    const arqs = [...(lista || [])];
    if (input.current) input.current.value = '';
    const grandes = arqs.filter((a) => a.size > MAX_MB * 1048576);
    const cabem = arqs.filter((a) => a.size > 0 && a.size <= MAX_MB * 1048576);
    setErro(grandes.length ? `${grandes[0].name} passa de ${MAX_MB} MB.` : total + cabem.length > MAX ? `Cada ${dono} aceita até ${MAX} arquivos.` : '');
    if (onNovos) { onNovos([...novos, ...cabem].slice(0, MAX - salvos.length)); return; }
    for (const arq of cabem.slice(0, MAX - salvos.length)) {
      setSubindo(arq.name);
      try { const l = await enviarAnexo(compromissoId!, arq, dono); void mutate(l, { revalidate: false }); onMudou?.(l.length); }
      catch (e) { setErro(`Não consegui anexar ${arq.name}. ${(e as Error).message || ''}`.trim()); break; }
    }
    setSubindo('');
  }
  async function rodar(id: string, fn: () => Promise<AnexoAgenda[]>) {
    setMexendo(id); setErro('');
    try { const l = await fn(); void mutate(l, { revalidate: false }); onMudou?.(l.length); } catch (e) { setErro((e as Error).message || 'Não consegui agora. Tente de novo.'); }
    setMexendo('');
  }
  async function remover(a: AnexoAgenda) {
    const sim = await confirmar({ titulo: 'Remover este arquivo?', mensagem: a.no_drive ? `Ele sai ${dono === 'compromisso' ? 'do compromisso' : `da ${dono}`} e continua no seu Drive.` : 'Ele será excluído e não dá para recuperar.', confirmar: 'Remover', perigo: !a.no_drive });
    if (sim) await rodar(a.id, () => servico.remover(a.id));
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
              <span className="block text-xs text-muted-foreground">{!a.url ? 'Arquivo indisponível' : a.no_drive ? 'Guardado no Drive' : a.exclui_em ? `Será excluído em ${dataBR(a.exclui_em)}` : 'Fica enquanto a tarefa estiver aberta'}</span>
            </a>
            {a.no_drive ? <span className="w-11 h-11 grid place-items-center text-primary" title="Guardado no Drive"><FolderCheck size={17} aria-hidden /></span>
              : <button type="button" className={botao} disabled={!!mexendo || ocupado} aria-label={`Guardar ${a.nome} no Drive`} title="Guardar no Drive" onClick={() => rodar(a.id, () => servico.guardar(a.id))}>{mexendo === a.id ? <Loader2 size={16} className="animate-spin" /> : <FolderPlus size={17} />}</button>}
            <button type="button" className={botao} disabled={!!mexendo || ocupado} aria-label={`Remover ${a.nome}`} onClick={() => remover(a)}><X size={16} /></button>
          </div>
        ))}
        {novos.map((f, i) => (
          <div key={`${f.name}-${i}`} className={linha}>
            {ocupado ? <Loader2 size={16} className="animate-spin text-primary flex-shrink-0" /> : <FileText size={16} className="text-muted-foreground flex-shrink-0" aria-hidden />}
            <span className="flex-1 min-w-0 py-1"><span className="block text-sm font-semibold text-foreground truncate">{f.name}</span><span className="block text-xs text-muted-foreground">{mb(f.size)}, será enviado ao salvar</span></span>
            <button type="button" className={botao} disabled={ocupado} aria-label={`Tirar ${f.name}`} onClick={() => onNovos?.(novos.filter((_, j) => j !== i))}><X size={16} /></button>
          </div>
        ))}
      </div>
      {total < MAX && (
        <button type="button" disabled={ocupado || !!subindo} onClick={() => input.current?.click()}
                className="mt-1.5 w-full min-h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 disabled:opacity-50">
          {subindo ? <><Loader2 size={15} className="animate-spin" /> <span className="truncate max-w-[14rem]">Enviando {subindo}</span></> : <><Paperclip size={15} /> Anexar arquivo</>}
        </button>
      )}
      <input ref={input} type="file" multiple hidden aria-label="Anexar arquivo" onChange={(e) => escolher(e.target.files)} />
      <p className="mt-1.5 text-xs text-muted-foreground">
        {deTarefa ? (total === 0 ? `Até ${MAX} arquivos de ${MAX_MB} MB. ${doCompromisso ? `Eles são excluídos ${DIAS} dias depois do compromisso.` : `Eles ficam enquanto a tarefa estiver aberta e saem ${DIAS} dias depois de concluída.`}` : salvos.some((a) => !a.no_drive) ? 'Para manter sem prazo, toque na pasta e guarde no Drive.' : '')
          : total === 0 ? `Até ${MAX} arquivos de ${MAX_MB} MB. Eles são excluídos ${DIAS} dias depois do compromisso.`
          : novos.length > 0 ? `Os novos serão excluídos em ${dataBR(somaDias(ref, DIAS))}. Depois de salvar, abra o compromisso para guardar no Drive.`
          : salvos.some((a) => !a.no_drive) ? 'Para manter sem prazo, toque na pasta e guarde no Drive.' : 'Arquivos no Drive não têm prazo.'}
      </p>
      {(erro || (error && compromissoId)) && <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{erro || (error as Error).message}</p>}
    </div>
  );
}
