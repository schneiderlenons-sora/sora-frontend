'use client';

// Enviar arquivos pra uma pasta do Drive, um ou vários de uma vez.
// Cada arquivo: o servidor confere o espaço e devolve onde subir → vai direto pro
// armazenamento → vira um item da pasta. Um que falha não atrapalha os outros.
import { useEffect, useRef, useState } from 'react';
import { useSWRConfig } from 'swr';
import { AlertCircle, Check, Loader2, Paperclip, X } from 'lucide-react';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { fmtEspaco } from '@/lib/espaco-drive';
import { chaveEspaco, useEspaco } from './EspacoDrive';

type Linha = { id: number; arq: File; estado: 'espera' | 'enviando' | 'pronto' | 'erro'; erro?: string };
/** Quantos ao mesmo tempo: dá velocidade sem passar do limite de espaço por muito. */
const JUNTOS = 3;

/** Sobe um arquivo. Lança com o motivo em texto de cliente. */
export async function subirArquivo(phone: string, f: File): Promise<{ path: string; nome: string }> {
  let alvo: { path: string; token: string };
  try { alvo = await api.dados.arquivo.uploadUrl({ phone, filename: f.name, tamanho: f.size }); }
  catch (e) {
    const er = e as { message?: string; body?: { codigo?: string } };
    // "Seu Drive está cheio…" vem pronto do servidor; o resto é genérico.
    throw Object.assign(new Error(er.body?.codigo && er.message ? er.message : 'Falha no envio. Tente de novo.'), { cheio: er.body?.codigo === 'drive_cheio' });
  }
  const { error } = await supabase.storage.from('dados-arquivos').uploadToSignedUrl(alvo.path, alvo.token, f);
  if (error) throw new Error('Falha no envio. Confira a internet e tente de novo.');
  // O nome de verdade, com acentos (o do servidor é só pro endereço do arquivo).
  return { path: alvo.path, nome: f.name.slice(-150) };
}

export default function EnviarArquivos({ phone, secaoId, onOcupado, onPronto }: {
  phone: string; secaoId: string; onOcupado: (o: boolean) => void;
  /** `tudo`: foi tudo e a janela pode fechar. */
  onPronto: (tudo: boolean) => void;
}) {
  const { data: espaco } = useEspaco(phone);
  const { mutate } = useSWRConfig();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [rotulo, setRotulo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const proximo = useRef(1);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  useEffect(() => {
    onOcupado(enviando);
    if (!enviando) return;
    const segura = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', segura);
    return () => window.removeEventListener('beforeunload', segura);
  }, [enviando, onOcupado]);

  // Antes de o servidor responder, o limite antigo: nunca prometer mais do que cabe.
  const maximo = espaco?.max_arquivo || 10 * 1024 * 1024;
  const faltam = linhas.filter((l) => l.estado === 'espera' || (l.estado === 'erro' && l.arq.size <= maximo));
  const prontos = linhas.filter((l) => l.estado === 'pronto').length;
  const livre = espaco?.usado != null ? espaco.limite - espaco.usado : null;
  const soma = faltam.reduce((s, l) => s + l.arq.size, 0);

  const juntar = (lista: FileList | null) => {
    const novas = Array.from(lista || []).map((arq): Linha => ({
      id: proximo.current++, arq,
      ...(arq.size > maximo ? { estado: 'erro' as const, erro: `Maior que ${fmtEspaco(maximo)}` } : { estado: 'espera' as const }),
    }));
    if (novas.length) setLinhas((l) => [...l.filter((x) => x.estado !== 'pronto'), ...novas]);
  };
  const marcar = (id: number, p: Partial<Linha>) => setLinhas((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));

  async function enviar() {
    if (enviando || !faltam.length) return;
    setEnviando(true);
    const fila = [...faltam];
    const titulo = (linhas.length === 1 && rotulo.trim()) || null;
    let erros = linhas.filter((l) => l.estado === 'erro' && !fila.includes(l)).length, cheio = '';
    const trabalhar = async () => {
      for (let l = fila.shift(); l; l = fila.shift()) {
        if (!vivo.current) return; // fechou a janela: o que falta nem começa
        if (cheio) { marcar(l.id, { estado: 'erro', erro: cheio }); erros++; continue; }
        marcar(l.id, { estado: 'enviando', erro: undefined });
        let guardando = false;
        try {
          const { path, nome } = await subirArquivo(phone, l.arq);
          guardando = true;
          await api.dados.itens.criar({ phone, secao_id: secaoId, tipo: 'arquivo', titulo, arquivo_url: path, arquivo_nome: nome, valor: null });
          marcar(l.id, { estado: 'pronto' });
        } catch (e) {
          const er = e as Error & { cheio?: boolean };
          if (er.cheio) cheio = er.message;
          erros++;
          marcar(l.id, { estado: 'erro', erro: guardando ? 'Não consegui guardar. Tente de novo.' : er.message });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(JUNTOS, fila.length) }, trabalhar));
    void mutate(chaveEspaco(phone)); void mutate(`dados:arquivos:${phone}`);
    if (vivo.current) setEnviando(false);
    onPronto(!erros && vivo.current);
  }

  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">Arquivos (até {fmtEspaco(maximo)} cada)</p>
      <label onDragOver={(e) => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)}
             onDrop={(e) => { e.preventDefault(); setArrastando(false); if (!enviando) juntar(e.dataTransfer.files); }}
             className={`mt-1 flex flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed py-5 px-3 text-center text-sm transition-colors focus-within:ring-2 focus-within:ring-primary ${
               arrastando ? 'border-primary bg-primary/10' : 'border-border/60 hover:bg-foreground/[0.03]'} ${enviando ? 'opacity-50 pointer-events-none' : 'cursor-pointer'}`}>
        <span className="inline-flex items-center gap-2 font-semibold text-foreground"><Paperclip size={16} aria-hidden /> {linhas.length ? 'Escolher mais arquivos' : 'Escolher arquivos'}</span>
        <span className="text-[12px] text-muted-foreground">Pode marcar vários de uma vez<span className="hidden sm:inline"> ou arrastar para cá</span></span>
        <input type="file" multiple className="sr-only" disabled={enviando} onChange={(e) => { juntar(e.target.files); e.target.value = ''; }} />
      </label>

      {linhas.length > 0 && (
        <ul className="mt-3 max-h-56 overflow-y-auto space-y-1" aria-label="Arquivos escolhidos">
          {linhas.map((l) => (
            <li key={l.id} className="flex items-center gap-2.5 min-h-11 pl-1">
              <span className="w-5 grid place-items-center flex-shrink-0">
                {l.estado === 'enviando' ? <Loader2 size={16} className="animate-spin text-primary" aria-label="Enviando" />
                  : l.estado === 'pronto' ? <Check size={16} className="text-green-500" aria-label="Enviado" />
                  : l.estado === 'erro' ? <AlertCircle size={16} className="text-red-500" aria-label="Não enviado" />
                  : <Paperclip size={15} className="text-muted-foreground" aria-hidden />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block truncate text-[13px] font-medium text-foreground">{l.arq.name}</span>
                <span className={`block text-[12px] ${l.estado === 'erro' ? 'text-red-500' : 'text-muted-foreground'}`}>{l.erro || fmtEspaco(l.arq.size)}</span>
              </span>
              {!enviando && l.estado !== 'pronto' && (
                <button type="button" aria-label={`Tirar ${l.arq.name}`} onClick={() => setLinhas((x) => x.filter((y) => y.id !== l.id))} className="w-11 h-11 grid place-items-center text-muted-foreground hover:text-foreground flex-shrink-0"><X size={15} /></button>
              )}
            </li>
          ))}
        </ul>
      )}

      {linhas.length === 1 && (
        <label className="block mt-3 text-xs font-semibold text-muted-foreground">Rótulo (opcional)
          <input value={rotulo} onChange={(e) => setRotulo(e.target.value)} disabled={enviando} placeholder="Ex.: Currículo 2026"
                 className="w-full mt-1 rounded-xl border border-border/60 bg-background px-3.5 py-2.5 text-base sm:text-sm font-normal text-foreground outline-none focus:border-primary" />
        </label>
      )}
      {!enviando && livre != null && soma > livre && (
        <p className="mt-3 text-[13px] text-amber-600 dark:text-amber-400">São {fmtEspaco(soma)} e você tem {fmtEspaco(Math.max(0, livre))} livres. Nem tudo vai caber.</p>
      )}
      <button type="button" onClick={enviar} disabled={enviando || !faltam.length}
              className="mt-4 w-full min-h-12 rounded-xl bg-primary text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50">
        {enviando ? <><Loader2 size={16} className="animate-spin" /> Enviando {Math.min(prontos + 1, linhas.length)} de {linhas.length}</>
          : faltam.length && faltam.every((l) => l.estado === 'erro') ? 'Tentar de novo'
          : faltam.length > 1 ? `Enviar ${faltam.length} arquivos` : 'Enviar arquivo'}
      </button>
    </div>
  );
}
