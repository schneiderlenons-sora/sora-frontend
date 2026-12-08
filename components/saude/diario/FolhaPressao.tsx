'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { emMmHg, type EstadoPressao, type MedidaPressao } from '@/lib/pressao';
import { Botao, Erro, Folha, msgErro } from './ui';

const agora = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });

export default function FolhaPressao({ registro, hoje, onSalvo, onClose }: { registro: MedidaPressao | null; hoje: string; onSalvo: (e: EstadoPressao) => void; onClose: () => void }) {
  const confirmar = useConfirmar();
  const [max, setMax] = useState(registro ? String(registro.sistolica) : '');
  const [min, setMin] = useState(registro ? String(registro.diastolica) : '');
  const [pulso, setPulso] = useState(registro?.pulso ? String(registro.pulso) : '');
  const [data, setData] = useState(registro?.data.slice(0, 10) || hoje);
  const [hora, setHora] = useState(registro ? registro.hora?.slice(0, 5) || '' : agora());
  const [obs, setObs] = useState(registro?.observacao || '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const s = emMmHg(max), d = emMmHg(min);
  const convertida = max && min && s >= 50 && d >= 30 && (String(s) !== max || String(d) !== min);

  async function rodar(fn: () => Promise<EstadoPressao>) {
    setOcupado(true); setErro('');
    try { onSalvo(await fn()); } catch (e) { setErro(msgErro(e)); setOcupado(false); }
  }
  function salvar() {
    const corpo = { sistolica: max, diastolica: min, pulso: pulso || null, data, hora: hora || null, observacao: obs };
    void rodar(() => (registro ? api.saude.pressao.editar(registro.id, corpo) : api.saude.pressao.criar(corpo)));
  }
  async function apagar() {
    if (await confirmar({ titulo: 'Apagar esta medida?', confirmar: 'Apagar', perigo: true })) await rodar(() => api.saude.pressao.apagar(registro!.id));
  }
  const rotulo = 'block text-sm font-semibold text-foreground';
  const numero = 'input h-16 mt-2 !text-2xl font-bold text-center tabular-nums';
  const limpa = (t: string) => t.replace(/[^\d.,]/g, '').slice(0, 5);

  return (
    <Folha titulo={registro ? 'Editar medida' : 'Registrar pressão'} ocupado={ocupado} onClose={onClose}
           rodape={<div className="flex gap-2">{registro && <Botao perigo disabled={ocupado} onClick={apagar}>Apagar</Botao>}<Botao className="flex-1 !min-h-12" carregando={ocupado} disabled={!max || !min} onClick={salvar}>Salvar</Botao></div>}>
      <div>
        <div className="grid grid-cols-2 gap-3">
          <label className={rotulo}>Máxima<input autoFocus={!registro} inputMode="decimal" autoComplete="off" value={max} onChange={(e) => setMax(limpa(e.target.value))} placeholder="120" className={numero} /></label>
          <label className={rotulo}>Mínima<input inputMode="decimal" autoComplete="off" value={min} onChange={(e) => setMin(limpa(e.target.value))} placeholder="80" className={numero} /></label>
        </div>
        <p className="mt-2 text-[13px] text-muted-foreground" aria-live="polite">{convertida ? <>Vai ficar <b className="text-foreground">{s}/{d}</b>.</> : 'Pode ser 120 e 80, ou 12 e 8.'}</p>
      </div>
      <label className={rotulo}>Batimentos por minuto<input inputMode="numeric" autoComplete="off" value={pulso} onChange={(e) => setPulso(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="Opcional" className="input h-12 mt-2 text-base font-normal" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className={rotulo}>Dia<input type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value || hoje)} className="input h-12 mt-2 text-base font-normal" /></label>
        <label className={rotulo}>Hora<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="input h-12 mt-2 text-base font-normal" /></label>
      </div>
      <label className={rotulo}>Anotação<textarea rows={2} maxLength={300} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional. Exemplo: antes do remédio" className="input mt-2 text-base font-normal" /></label>
      <Erro>{erro}</Erro>
    </Folha>
  );
}
