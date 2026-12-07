'use client';

import { useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useConfirmar } from '@/contexts/ConfirmContext';
import type { Cuidado } from '@/lib/saude-diario';
import { Botao, Chave, Erro, Folha, msgErro, Opcoes, Passo } from './ui';

export const TIPOS: [string, string][] = [['remedio', 'Remédio'], ['exame', 'Exame'], ['consulta', 'Consulta'], ['vacina', 'Vacina'], ['tratamento', 'Tratamento'], ['outro', 'Outro']];
const rotulo = 'block text-sm font-semibold text-foreground';

/** Criar ou editar um cuidado. `modelo` preenche nome, tipo e repetição. */
export function FolhaCuidado({ cuidado, modelo, hoje, onLista, onClose }: {
  cuidado: Cuidado | null; modelo?: Partial<Cuidado>; hoje: string; onLista: (l: Cuidado[]) => void; onClose: () => void;
}) {
  const confirmar = useConfirmar();
  const b = cuidado || modelo;
  const [nome, setNome] = useState(b?.nome || '');
  const [tipo, setTipo] = useState(b?.tipo || 'exame');
  const [repete, setRepete] = useState(cuidado ? !!cuidado.intervalo : true);
  const [intervalo, setIntervalo] = useState(b?.intervalo || 6);
  const [unidade, setUnidade] = useState(b?.unidade || 'meses');
  const [ultima, setUltima] = useState('');
  const [proxima, setProxima] = useState(cuidado?.proxima_data?.slice(0, 10) || '');
  const [lembrar, setLembrar] = useState(cuidado?.lembrete_ativo ?? true);
  const [antes, setAntes] = useState(cuidado?.avisar_dias ?? 3);
  const [obs, setObs] = useState(cuidado?.observacao || '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  async function rodar(fn: () => Promise<Cuidado[]>) {
    setOcupado(true); setErro('');
    try { onLista(await fn()); onClose(); } catch (e) { setErro(msgErro(e)); setOcupado(false); }
  }
  const corpo = { nome, tipo, intervalo: repete ? intervalo : null, unidade: repete ? unidade : null, ultima: cuidado || !repete ? null : ultima || null, proxima_data: proxima || null, lembrete_ativo: lembrar, avisar_dias: antes, observacao: obs };
  async function apagar() {
    if (await confirmar({ titulo: `Apagar “${cuidado!.nome}”?`, mensagem: 'O histórico de datas dele também é apagado. Arquivos anexados continuam no seu Drive.', confirmar: 'Apagar', perigo: true })) await rodar(() => api.saude.cuidados.apagar(cuidado!.id));
  }
  return (
    <Folha titulo={cuidado ? 'Editar cuidado' : 'Novo cuidado'} ocupado={ocupado} onClose={onClose}
           rodape={<div className="flex gap-2">{cuidado && <Botao perigo disabled={ocupado} onClick={apagar}>Apagar</Botao>}<Botao className="flex-1 !min-h-12" carregando={ocupado} disabled={!nome.trim()} onClick={() => rodar(() => (cuidado ? api.saude.cuidados.editar(cuidado.id, corpo) : api.saude.cuidados.criar(corpo)))}>Salvar</Botao></div>}>
      <label className={rotulo}>O que você quer lembrar<input value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Vermífugo" className="input h-12 mt-2 text-base font-normal" /></label>
      <Opcoes rotulo="Tipo" opcoes={TIPOS} valor={[tipo]} onChange={(v) => v[0] && setTipo(v[0] as string)} />
      <Chave rotulo="Se repete" ligado={repete} onChange={setRepete} />
      {repete && (
        <div>
          <label htmlFor="cuid-int" className={`${rotulo} mb-2`}>A cada</label>
          <div className="flex gap-2">
            <input id="cuid-int" inputMode="numeric" value={intervalo || ''} onChange={(e) => setIntervalo(Number(e.target.value.replace(/\D/g, '').slice(0, 3)))} className="input h-12 text-base" />
            <select aria-label="Unidade" value={unidade} onChange={(e) => setUnidade(e.target.value)} className="input h-12 !w-36 text-base"><option>dias</option><option>semanas</option><option>meses</option><option>anos</option></select>
          </div>
          <p className="text-[13px] text-muted-foreground mt-1.5">Use o intervalo que o seu médico indicou.</p>
        </div>
      )}
      {repete && !cuidado && <label className={rotulo}>Quando foi a última vez<input type="date" max={hoje} value={ultima} onChange={(e) => setUltima(e.target.value)} className="input h-12 mt-2 text-base font-normal" /></label>}
      <label className={rotulo}>{repete && !cuidado ? 'Ou escolha a próxima data' : 'Próxima data'}<input type="date" value={proxima} onChange={(e) => setProxima(e.target.value)} className="input h-12 mt-2 text-base font-normal" /></label>
      <Chave rotulo="Lembrar no WhatsApp" ligado={lembrar} onChange={setLembrar} />
      {lembrar && <Passo rotulo="Avisar antes" valor={antes} min={0} max={60} sufixo={antes === 1 ? 'dia' : 'dias'} onChange={setAntes} />}
      <label className={rotulo}>Anotação<textarea rows={2} maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" className="input mt-2 text-base font-normal" /></label>
      <Erro>{erro}</Erro>
    </Folha>
  );
}

/** "Fiz": a data, e o resultado se quiser guardar. O arquivo vai pro Drive, na pasta Saúde. */
export function FolhaFeito({ cuidado, phone, hoje, onLista, onClose }: { cuidado: Cuidado; phone: string; hoje: string; onLista: (l: Cuidado[]) => void; onClose: () => void }) {
  const [data, setData] = useState(hoje);
  const [obs, setObs] = useState('');
  const [arq, setArq] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  async function salvar() {
    setOcupado(true); setErro('');
    try {
      let arquivo = {};
      if (arq) {
        const { path, token, nome } = await api.dados.arquivo.uploadUrl({ phone, filename: arq.name, tamanho: arq.size });
        const { error } = await supabase.storage.from('dados-arquivos').uploadToSignedUrl(path, token, arq);
        if (error) throw new Error('Não consegui enviar o arquivo. Tente de novo.');
        arquivo = { arquivo_path: path, arquivo_nome: nome };
      }
      onLista(await api.saude.cuidados.feito(cuidado.id, { data, observacao: obs, ...arquivo }));
      onClose();
    } catch (e) { setErro(msgErro(e)); setOcupado(false); }
  }
  return (
    <Folha titulo={cuidado.nome} sub="Registrar que você fez" ocupado={ocupado} onClose={onClose} rodape={<Botao className="w-full !min-h-12" carregando={ocupado} onClick={salvar}>Salvar</Botao>}>
      <label className={rotulo}>Quando<input type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value || hoje)} className="input h-12 mt-2 text-base font-normal" /></label>
      <div>
        <p className={`${rotulo} mb-2`}>Resultado ou receita</p>
        {arq ? (
          <div className="flex items-center gap-2 rounded-xl border border-border pl-3.5 pr-1 h-12 text-sm text-foreground"><Paperclip size={15} className="flex-shrink-0" /><span className="flex-1 truncate">{arq.name}</span>
            <button type="button" aria-label="Remover arquivo" onClick={() => setArq(null)} className="w-11 h-11 grid place-items-center"><X size={16} /></button></div>
        ) : (
          <label className="flex items-center justify-center gap-2 h-12 rounded-xl border border-dashed border-border text-sm font-semibold text-foreground cursor-pointer hover:bg-muted/50 focus-within:ring-2 focus-within:ring-primary">
            <Paperclip size={15} /> Anexar foto ou PDF
            <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && f.size > 10 * 1024 * 1024) setErro('Arquivo muito grande (máximo de 10 MB).'); else if (f) { setArq(f); setErro(''); }
            }} />
          </label>
        )}
        <p className="text-[13px] text-muted-foreground mt-1.5">Fica guardado no seu Drive, na pasta Saúde.</p>
      </div>
      <label className={rotulo}>Anotação<textarea rows={2} maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" className="input mt-2 text-base font-normal" /></label>
      <Erro>{erro}</Erro>
    </Folha>
  );
}
