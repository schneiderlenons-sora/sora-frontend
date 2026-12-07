'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { ddmm, type Ciclo, type ConfigCiclo, type EstadoCiclo, type ModoCiclo } from '@/lib/saude-diario';
import { MODOS } from './AtivarCiclo';
import { Botao, Chave, Erro, Folha, msgErro, Opcoes, Passo } from './ui';

/** Registrar (sem `ciclo`) ou corrigir uma menstruação. */
export function FolhaDatas({ ciclo, hoje, onEstado, onClose }: { ciclo: Ciclo | null; hoje: string; onEstado: (e: EstadoCiclo) => void; onClose: () => void }) {
  const confirmar = useConfirmar();
  const [ini, setIni] = useState(ciclo?.inicio || '');
  const [fim, setFim] = useState(ciclo?.fim_informado ? ciclo.fim : '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  async function rodar(fn: () => Promise<EstadoCiclo>) {
    setOcupado(true); setErro('');
    try { onEstado(await fn()); onClose(); } catch (e) { setErro(msgErro(e)); setOcupado(false); }
  }
  async function apagar() {
    if (await confirmar({ titulo: `Apagar a menstruação de ${ddmm(ciclo!.inicio)}?`, mensagem: 'As suas anotações dos dias continuam guardadas.', confirmar: 'Apagar', perigo: true })) await rodar(() => api.saude.ciclo.apagarPeriodo(ciclo!.id));
  }
  const corpo = { data_inicio: ini, data_fim: fim || null };
  return (
    <Folha titulo={ciclo ? 'Corrigir datas' : 'Registrar menstruação'} sub={ciclo ? undefined : 'Vale também para meses passados: ajuda a acertar a previsão.'} ocupado={ocupado} onClose={onClose}
           rodape={<div className="flex gap-2">
             {ciclo && <Botao perigo disabled={ocupado} onClick={apagar}>Apagar</Botao>}
             <Botao className="flex-1" carregando={ocupado} disabled={!ini} onClick={() => rodar(() => (ciclo ? api.saude.ciclo.editarPeriodo(ciclo.id, corpo) : api.saude.ciclo.criarPeriodo(corpo)))}>Salvar</Botao>
           </div>}>
      <label className="block text-sm font-semibold text-foreground">Primeiro dia
        <input type="date" max={hoje} value={ini} onChange={(e) => setIni(e.target.value)} className="input h-12 mt-2 text-base font-normal" />
      </label>
      <label className="block text-sm font-semibold text-foreground">Último dia
        <input type="date" min={ini || undefined} max={hoje} value={fim} onChange={(e) => setFim(e.target.value)} className="input h-12 mt-2 text-base font-normal" />
        <span className="block mt-1.5 text-[13px] font-normal text-muted-foreground">Deixe em branco se ainda não terminou ou se você não lembra.</span>
      </label>
      <Erro>{erro}</Erro>
    </Folha>
  );
}

export function FolhaAjustes({ config, onEstado, onClose }: { config: ConfigCiclo; onEstado: (e: EstadoCiclo) => void; onClose: () => void }) {
  const confirmar = useConfirmar();
  const [c, setC] = useState(config);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const muda = (p: Partial<ConfigCiclo>) => setC((x) => ({ ...x, ...p }));
  async function rodar(fn: () => Promise<EstadoCiclo>) {
    setOcupado(true); setErro('');
    try { onEstado(await fn()); onClose(); } catch (e) { setErro(msgErro(e)); setOcupado(false); }
  }
  async function apagar() {
    if (await confirmar({ titulo: 'Apagar todos os dados do ciclo?', mensagem: 'Menstruações, anotações dos dias e ajustes serão apagados para sempre, e o acompanhamento é desligado.', confirmar: 'Apagar tudo', perigo: true })) await rodar(api.saude.ciclo.apagarTudo);
  }
  const { modo, duracao_ciclo, duracao_menstruacao, lembrete_ativo, lembrete_dias, lembrete_discreto } = c;
  return (
    <Folha titulo="Ajustes do ciclo" ocupado={ocupado} onClose={onClose}
           rodape={<Botao className="w-full" carregando={ocupado} onClick={() => rodar(() => api.saude.ciclo.configurar({ modo, duracao_ciclo, duracao_menstruacao, lembrete_ativo, lembrete_dias, lembrete_discreto }))}>Salvar ajustes</Botao>}>
      <div>
        <Opcoes rotulo="Momento atual" opcoes={MODOS} valor={[modo]} onChange={(v) => v[0] && muda({ modo: v[0] as ModoCiclo })} />
        {modo === 'hormonal' && <p className="text-[13px] text-muted-foreground mt-2">Com hormônio não há janela fértil para estimar. DIU de cobre não tem hormônio: use “Acompanhar meu ciclo”.</p>}
        {modo === 'pausado' && <p className="text-[13px] text-muted-foreground mt-2">As previsões e os lembretes ficam parados. Seu histórico continua aqui.</p>}
      </div>
      {modo !== 'pausado' && <>
        <div className="space-y-3">
          <Passo rotulo="De uma menstruação à outra" valor={duracao_ciclo} min={15} max={60} sufixo="dias" onChange={(n) => muda({ duracao_ciclo: n })} />
          <Passo rotulo="Quanto tempo ela dura" valor={duracao_menstruacao} min={1} max={15} sufixo={duracao_menstruacao === 1 ? 'dia' : 'dias'} onChange={(n) => muda({ duracao_menstruacao: n })} />
          <p className="text-[13px] text-muted-foreground">Usado só no começo. Com registros suficientes, vale a sua média real.</p>
        </div>
        <Chave rotulo="Lembrete no WhatsApp" ajuda="Antes da data prevista e se houver atraso." ligado={lembrete_ativo} onChange={(v) => muda({ lembrete_ativo: v })} />
        {lembrete_ativo && <>
          <Passo rotulo="Avisar antes" valor={lembrete_dias} min={0} max={7} sufixo={lembrete_dias === 1 ? 'dia' : 'dias'} onChange={(n) => muda({ lembrete_dias: n })} />
          <Chave rotulo="Mensagem discreta" ajuda="Fala só em “a data que você acompanha”, para ninguém entender na tela bloqueada." ligado={lembrete_discreto} onChange={(v) => muda({ lembrete_discreto: v })} />
        </>}
      </>}
      <Erro>{erro}</Erro>
      <Botao perigo className="w-full" disabled={ocupado} onClick={apagar}>Apagar todos os dados do ciclo</Botao>
    </Folha>
  );
}
