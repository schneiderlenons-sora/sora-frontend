'use client';

import { useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { api } from '@/lib/api';
import { COR_MENST, type EstadoCiclo, type ModoCiclo } from '@/lib/saude-diario';
import { Botao, Cartao, Erro, msgErro, Opcoes, Passo } from './ui';

export const MODOS: [ModoCiclo, string][] = [
  ['acompanhar', 'Acompanhar meu ciclo'], ['engravidar', 'Quero engravidar'],
  ['hormonal', 'Uso anticoncepcional hormonal'], ['pausado', 'Gravidez, pós-parto ou menopausa'],
];

/** Primeira vez: 4 respostas e o aceite (dado de saúde exige consentimento específico). */
export default function AtivarCiclo({ hoje, onPronto }: { hoje: string; onPronto: (e: EstadoCiclo) => void }) {
  const [modo, setModo] = useState<ModoCiclo>('acompanhar');
  const [ultima, setUltima] = useState('');
  const [ciclo, setCiclo] = useState(28);
  const [menst, setMenst] = useState(5);
  const [aceite, setAceite] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const topo = useRef<HTMLHeadingElement>(null);

  async function ativar() {
    setSalvando(true); setErro('');
    try {
      const e = await api.saude.ciclo.ativar({ consentimento: aceite, modo, duracao_ciclo: ciclo, duracao_menstruacao: menst, ultima: ultima || null });
      topo.current?.scrollIntoView({ block: 'center' });   // o resultado aparece no topo
      onPronto(e);
    }
    catch (e) { setErro(msgErro(e)); setSalvando(false); }
  }

  return (
    <div className="max-w-xl mx-auto">
      <Cartao className="sm:!p-8 space-y-7">
        <div>
          <h1 ref={topo} className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Seu ciclo, só seu</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
            Saiba quando a próxima menstruação deve chegar, anote como você se sente e perceba o que se repete.
          </p>
        </div>
        <Opcoes rotulo="O que combina com você agora?" opcoes={MODOS} valor={[modo]} onChange={(v) => v[0] && setModo(v[0] as ModoCiclo)} />
        <div>
          <label htmlFor="ciclo-ultima" className="block text-sm font-semibold text-foreground mb-2">Quando começou a última menstruação?</label>
          <input id="ciclo-ultima" type="date" max={hoje} value={ultima} onChange={(e) => setUltima(e.target.value)} className="input h-12 text-base" />
          <p className="text-[13px] text-muted-foreground mt-1.5">Não lembra? Deixe em branco e registre quando a próxima começar.</p>
        </div>
        {modo !== 'pausado' && (
          <div className="space-y-4">
            <Passo rotulo="De uma menstruação à outra" valor={ciclo} min={15} max={60} sufixo="dias" onChange={setCiclo} />
            <Passo rotulo="Quanto tempo ela dura" valor={menst} min={1} max={15} sufixo={menst === 1 ? 'dia' : 'dias'} onChange={setMenst} />
            <p className="text-[13px] text-muted-foreground">Se não souber, deixe assim. A Sora ajusta com os seus registros.</p>
          </div>
        )}
        <div className="rounded-2xl p-4 bg-muted/40">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><Lock size={15} style={{ color: COR_MENST }} aria-hidden /> Só você vê</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            Quem divide o grupo com você não tem acesso. O que você anota aqui não vai para a inteligência artificial, para a Agenda nem para anúncios. Você pode apagar tudo quando quiser.
          </p>
          <label className="mt-3 flex items-start gap-3 min-h-11 cursor-pointer text-sm text-foreground">
            <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} className="mt-0.5 w-5 h-5 flex-shrink-0 accent-[hsl(var(--primary))]" />
            <span>Autorizo a Sora a guardar e usar estes dados de saúde para acompanhar o meu ciclo, conforme a <a href="/privacidade" target="_blank" className="underline underline-offset-2">Política de Privacidade</a>.</span>
          </label>
        </div>
        <Erro>{erro}</Erro>
        <Botao className="w-full !min-h-12" disabled={!aceite} carregando={salvando} onClick={ativar}>Começar a acompanhar</Botao>
      </Cartao>
    </div>
  );
}
