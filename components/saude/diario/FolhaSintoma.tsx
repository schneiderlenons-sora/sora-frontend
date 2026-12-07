'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { parseNumeroDigitado } from '@/lib/formato-br';
import { INTENSIDADES, type Sintoma } from '@/lib/saude-diario';
import { Botao, Chave, Erro, Folha, msgErro, Opcoes } from './ui';

const COMUNS = ['Dor de cabeça', 'Crise de asma', 'Amigdalite', 'Dor de garganta', 'Febre', 'Alergia', 'Dor no estômago', 'Dor nas costas'];
const GATILHOS = ['Estresse', 'Pouco sono', 'Poeira', 'Mudança de tempo', 'Comida', 'Exercício', 'Tela', 'Jejum'];
const UNID = { min: 1, horas: 60, dias: 1440 } as const;
type Unid = keyof typeof UNID;
const agora = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

export default function FolhaSintoma({ registro, usados, hoje, onSalvo, onClose }: { registro: Sintoma | null; usados: string[]; hoje: string; onSalvo: () => void; onClose: () => void }) {
  const confirmar = useConfirmar();
  const d0 = registro?.duracao_min || 0;
  const u0: Unid = d0 && d0 % 1440 === 0 ? 'dias' : d0 && d0 % 60 === 0 ? 'horas' : d0 ? 'min' : 'horas';
  const [nome, setNome] = useState(registro?.nome || '');
  const [intens, setIntens] = useState<number | null>(registro?.intensidade ?? null);
  const [data, setData] = useState(registro?.data.slice(0, 10) || hoje);
  const [hora, setHora] = useState(registro ? registro.hora?.slice(0, 5) || '' : agora());
  const [curso, setCurso] = useState(registro?.em_curso ?? false);
  const [dur, setDur] = useState(d0 ? String(d0 / UNID[u0]) : '');
  const [unid, setUnid] = useState<Unid>(u0);
  const [tags, setTags] = useState<string[]>(registro?.tags || []);
  const [remedio, setRemedio] = useState(registro?.remedio || '');
  const [obs, setObs] = useState(registro?.observacao || '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  // Os que a pessoa mais usa vêm primeiro.
  const sugestoes = [...usados.slice(0, 5), ...COMUNS.filter((c) => !usados.slice(0, 5).some((u) => u.toLowerCase() === c.toLowerCase()))].slice(0, 9);

  async function rodar(fn: () => Promise<unknown>) {
    setOcupado(true); setErro('');
    try { await fn(); onSalvo(); } catch (e) { setErro(msgErro(e)); setOcupado(false); }
  }
  function salvar() {
    let duracao_min: number | null = null;
    if (!curso && dur.trim()) {
      const n = parseNumeroDigitado(dur, { dinheiro: false });
      if (!Number.isFinite(n) || n <= 0) { setErro('Confira a duração.'); return; }
      duracao_min = Math.max(1, Math.round(n * UNID[unid]));
    }
    const corpo = { nome, intensidade: intens, data, hora: hora || null, em_curso: curso, duracao_min, tags, remedio, observacao: obs };
    void rodar(() => (registro ? api.saude.sintomas.editar(registro.id, corpo) : api.saude.sintomas.criar(corpo)));
  }
  async function apagar() {
    if (await confirmar({ titulo: 'Apagar este registro?', confirmar: 'Apagar', perigo: true })) await rodar(() => api.saude.sintomas.apagar(registro!.id));
  }
  const rotulo = 'block text-sm font-semibold text-foreground';

  return (
    <Folha titulo={registro ? 'Editar registro' : 'O que você está sentindo?'} ocupado={ocupado} onClose={onClose}
           rodape={<div className="flex gap-2">{registro && <Botao perigo disabled={ocupado} onClick={apagar}>Apagar</Botao>}<Botao className="flex-1 !min-h-12" carregando={ocupado} disabled={!nome.trim()} onClick={salvar}>Salvar</Botao></div>}>
      <div className="space-y-3">
        <Opcoes rotulo="Escolha um ou escreva" opcoes={sugestoes} valor={[nome]} onChange={(v) => setNome((v[v.length - 1] as string) || '')} />
        <input aria-label="Nome do sintoma" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} placeholder="Outro sintoma" className="input h-12 text-base" />
      </div>
      <Opcoes rotulo="Intensidade" opcoes={[1, 2, 3, 4, 5].map((n) => [n, INTENSIDADES[n]] as [number, string])} valor={intens ? [intens] : []} onChange={(v) => setIntens((v[0] as number) ?? null)} />
      <div className="grid grid-cols-2 gap-3">
        <label className={rotulo}>Dia<input type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value || hoje)} className="input h-12 mt-2 text-base font-normal" /></label>
        <label className={rotulo}>Começou às<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="input h-12 mt-2 text-base font-normal" /></label>
      </div>
      <Chave rotulo="Ainda estou sentindo" ajuda="Depois é só tocar em “Passou”, e a Sora calcula a duração." ligado={curso} onChange={setCurso} />
      {!curso && (
        <div>
          <label htmlFor="sint-dur" className={`${rotulo} mb-2`}>Quanto tempo durou</label>
          <div className="flex gap-2">
            <input id="sint-dur" inputMode="decimal" value={dur} onChange={(e) => setDur(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="Opcional" className="input h-12 text-base" />
            <select aria-label="Unidade da duração" value={unid} onChange={(e) => setUnid(e.target.value as Unid)} className="input h-12 !w-32 text-base"><option value="min">minutos</option><option value="horas">horas</option><option value="dias">dias</option></select>
          </div>
        </div>
      )}
      <Opcoes varios rotulo="O que pode ter causado" opcoes={[...GATILHOS, ...tags.filter((t) => !GATILHOS.includes(t))]} valor={tags} onChange={(v) => setTags(v as string[])} />
      <label className={rotulo}>Remédio que tomou<input value={remedio} maxLength={100} onChange={(e) => setRemedio(e.target.value)} placeholder="Opcional" className="input h-12 mt-2 text-base font-normal" /></label>
      <label className={rotulo}>Anotação<textarea rows={2} maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" className="input mt-2 text-base font-normal" /></label>
      <Erro>{erro}</Erro>
    </Folha>
  );
}
