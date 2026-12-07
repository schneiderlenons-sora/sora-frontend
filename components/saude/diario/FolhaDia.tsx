'use client';

// Tudo de um dia do ciclo: começou/terminou e como a pessoa se sentiu.

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { api } from '@/lib/api';
import { diasEntre, diaSemanaMes, type Ciclo, type DiaCiclo, type EstadoCiclo } from '@/lib/saude-diario';
import { Botao, Chave, Erro, Folha, msgErro, Opcoes } from './ui';

const FLUXOS: [string, string][] = [['escape', 'Escape'], ['leve', 'Leve'], ['moderado', 'Moderado'], ['intenso', 'Intenso']];
const DORES: [number, string][] = [[0, 'Sem cólica'], [1, 'Leve'], [2, 'Média'], [3, 'Forte']];
const SINTOMAS = ['Dor de cabeça', 'Inchaço', 'Seios sensíveis', 'Dor nas costas', 'Espinhas', 'Cansaço', 'Enjoo', 'Fome aumentada', 'Intestino solto', 'Intestino preso', 'Insônia'];
const HUMOR = ['Bem', 'Com energia', 'Sensível', 'Irritada', 'Triste', 'Ansiosa', 'Sem energia'];
const MUCOS: [string, string][] = [['seco', 'Seco'], ['pegajoso', 'Pegajoso'], ['cremoso', 'Cremoso'], ['elastico', 'Tipo clara de ovo']];
const RELACOES: [string, string][] = [['protegida', 'Com proteção'], ['sem_protecao', 'Sem proteção']];
const VAZIO = { fluxo: null, dor: null, sintomas: [], humor: [], muco: null, relacao: null, observacao: null };

export default function FolhaDia({ data, estado, onEstado, onDatas, onClose }: {
  data: string; estado: Extract<EstadoCiclo, { ativo: true }>; onEstado: (e: EstadoCiclo) => void; onDatas: (c: Ciclo) => void; onClose: () => void;
}) {
  const a = estado.analise;
  const [d, setD] = useState<DiaCiclo>(() => ({ ...VAZIO, ...estado.dias.find((x) => x.data.slice(0, 10) === data), data }));
  const [mais, setMais] = useState(!!(d.muco || d.relacao || d.observacao));
  const [inicio, setInicio] = useState(true);
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState('');
  const muda = (p: Partial<DiaCiclo>) => setD((x) => ({ ...x, ...p }));

  // O ciclo deste dia, e se cabe começar outra menstruação aqui.
  const ciclo = [...a.ciclos].reverse().find((c) => c.inicio <= data) || null;
  const naMenst = !!ciclo && data <= ciclo.fim;
  const perto = naMenst || a.ciclos.some((c) => Math.abs(diasEntre(c.inicio, data)) < 10);
  const podeTerminar = !!ciclo && diasEntre(ciclo.inicio, data) <= 14 && !(ciclo.fim_informado && ciclo.fim === data);
  const sangra = !!d.fluxo && d.fluxo !== 'escape';

  async function rodar(qual: string, fn: () => Promise<EstadoCiclo>, fechar = true) {
    setOcupado(qual); setErro('');
    try { onEstado(await fn()); if (fechar) { onClose(); return; } } catch (e) { setErro(msgErro(e)); }
    setOcupado('');
  }
  const salvar = () => rodar('salvar', async () => {
    const novo = await api.saude.ciclo.salvarDia(d);
    return sangra && !perto && inicio ? api.saude.ciclo.criarPeriodo({ data_inicio: data }) : novo;
  });

  return (
    <Folha titulo={diaSemanaMes(data)} ocupado={!!ocupado} onClose={onClose}
           sub={ciclo ? `Dia ${diasEntre(ciclo.inicio, data) + 1} ${naMenst ? 'da menstruação' : 'do ciclo'}` : undefined}
           rodape={<Botao className="w-full !min-h-12" carregando={ocupado === 'salvar'} disabled={!!ocupado} onClick={salvar}>Salvar o dia</Botao>}>
      {(!perto || podeTerminar || naMenst) && (
        <div className="flex flex-wrap gap-2">
          {!perto && <Botao suave carregando={ocupado === 'ini'} disabled={!!ocupado} onClick={() => rodar('ini', () => api.saude.ciclo.criarPeriodo({ data_inicio: data }), false)}>A menstruação começou</Botao>}
          {podeTerminar && <Botao suave carregando={ocupado === 'fim'} disabled={!!ocupado} onClick={() => rodar('fim', () => api.saude.ciclo.editarPeriodo(ciclo!.id, { data_fim: data }), false)}>Terminou neste dia</Botao>}
          {naMenst && <Botao suave disabled={!!ocupado} onClick={() => onDatas(ciclo!)}>Corrigir datas</Botao>}
        </div>
      )}
      <Opcoes rotulo="Fluxo" opcoes={FLUXOS} valor={d.fluxo ? [d.fluxo] : []} onChange={(v) => muda({ fluxo: (v[0] as string) ?? null })} />
      {sangra && !perto && <Chave rotulo="É o começo da menstruação" ajuda="Desligue se for um sangramento fora dela." ligado={inicio} onChange={setInicio} />}
      <Opcoes rotulo="Cólica" opcoes={DORES} valor={d.dor == null ? [] : [d.dor]} onChange={(v) => muda({ dor: (v[0] as number) ?? null })} />
      <Opcoes varios rotulo="Sintomas" opcoes={SINTOMAS} valor={d.sintomas} onChange={(v) => muda({ sintomas: v as string[] })} />
      <Opcoes varios rotulo="Humor" opcoes={HUMOR} valor={d.humor} onChange={(v) => muda({ humor: v as string[] })} />
      <button type="button" onClick={() => setMais(!mais)} aria-expanded={mais} className="min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
        Mais anotações <ChevronDown size={16} className={`transition-transform ${mais ? 'rotate-180' : ''}`} />
      </button>
      {mais && <>
        <Opcoes rotulo="Muco cervical" opcoes={MUCOS} valor={d.muco ? [d.muco] : []} onChange={(v) => muda({ muco: (v[0] as string) ?? null })} />
        <Opcoes rotulo="Relação sexual" opcoes={RELACOES} valor={d.relacao ? [d.relacao] : []} onChange={(v) => muda({ relacao: (v[0] as string) ?? null })} />
        <div>
          <label htmlFor="dia-nota" className="block text-sm font-semibold text-foreground mb-2">Anotação</label>
          <textarea id="dia-nota" rows={3} maxLength={500} value={d.observacao || ''} onChange={(e) => muda({ observacao: e.target.value })} className="input text-base" />
        </div>
      </>}
      <Erro>{erro}</Erro>
    </Folha>
  );
}
