'use client';

import { useEffect, useState } from 'react';
import { Loader2, AlertTriangle, CalendarDays, Plus } from 'lucide-react';
import { api, type GoogleAgendaStatus, type GoogleAgendaOpcoes, type AgendaConta } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/contexts/AuthContext';

// Google Agenda (migration 214) e agenda do Outlook (240): a Sora grava num
// calendário "Sora" do cliente. O mesmo card serve aos dois (`provedor`).
// O servidor decide quem vê (`disponivel`); fora do teste o card não aparece.
// O Outlook aceita mais de uma conta Microsoft (migration 243): o status traz
// `contas` e o card vira uma lista, cada conta com o próprio "Desconectar".

/** Alguma conta ainda na 1ª sincronização? */
const enviando = (d?: GoogleAgendaStatus) => (d?.contas
  ? d.contas.some((c) => c.status === 'ativa' && !c.ultima_sync)
  : d?.status === 'ativa' && !d.ultima_sync);

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Não deu certo. Tente de novo.');

const OPCOES: { k: keyof GoogleAgendaOpcoes; label: string }[] = [
  { k: 'consultas', label: 'Consultas' },
  { k: 'tarefas', label: 'Tarefas com data' },
  { k: 'aniversarios', label: 'Aniversários' },
  { k: 'contas', label: 'Contas e faturas a pagar' },
];

function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.28-3.14.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function LogoOutlook() {
  return <CalendarDays size={18} color="#0078D4" aria-hidden />;
}

const PROVEDORES = {
  google: {
    titulo: 'Google Agenda', onde: 'no Google', para: 'o Google', Logo: LogoGoogle, botao: 'Conectar Google Agenda', cliente: () => api.googleAgenda,
    apresentacao: 'Seus compromissos da Sora no Google, com o aviso dele no celular.',
    semCalendario: 'O calendário "Sora" foi apagado no Google. Conecte de novo para criar outro.',
    encerrado: 'O Google encerrou o acesso da Sora. Conecte de novo para continuar.',
    naoApagou: 'Desconectado. O calendário não pôde ser apagado: remova "Sora" pelo próprio Google Agenda.',
  },
  outlook: {
    titulo: 'Agenda do Outlook', onde: 'no Outlook', para: 'o Outlook', Logo: LogoOutlook, botao: 'Conectar Outlook', cliente: () => api.outlookAgenda,
    apresentacao: 'Seus compromissos da Sora no Outlook, em conta pessoal ou do trabalho, com o aviso dele.',
    semCalendario: 'O calendário "Sora" foi apagado no Outlook. Conecte de novo para criar outro.',
    encerrado: 'A Microsoft encerrou o acesso da Sora. Conecte de novo para continuar.',
    naoApagou: 'Desconectado. O calendário não pôde ser apagado: remova "Sora" pelo próprio Outlook.',
  },
} as const;

export default function GoogleAgendaCard({ provedor = 'google' }: { provedor?: keyof typeof PROVEDORES }) {
  const { user } = useAuth();
  const P = PROVEDORES[provedor];
  const cli = P.cliente();
  // Na 1ª sincronização, confere de 15 em 15 s até terminar.
  const { data, mutate } = useApi<GoogleAgendaStatus>(user ? `${provedor}-agenda:${user.id}` : null, () => cli.status(), {
    portao: false, refreshInterval: (d) => (enviando(d) ? 15000 : 0),
  });
  const [ocupado, setOcupado] = useState(false);
  // Qual conexão está escolhendo como sair ('' = a única, no Google).
  const [saindo, setSaindo] = useState<string | null>(null);
  const [erro, setErro] = useState('');

  // No app de iPhone a conexão acontece no Safari: ao voltar, confere de novo.
  useEffect(() => {
    const aoVoltar = () => { if (document.visibilityState === 'visible') { setOcupado(false); void mutate(); } };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
  }, [mutate]);

  if (!data?.disponivel) return null;
  const ativa = data.conectado && data.status === 'ativa';

  async function conectar() {
    setOcupado(true); setErro('');
    try {
      const { url } = await cli.conectar();
      window.location.href = url;
    } catch (e) { setErro(msg(e)); setOcupado(false); }
  }
  async function mudar(k: keyof GoogleAgendaOpcoes, v: boolean) {
    setErro('');
    const antes = data!;
    void mutate({ ...antes, opcoes: { ...antes.opcoes!, [k]: v } }, { revalidate: false });
    try { await cli.opcoes({ [k]: v }); } catch (e) { void mutate(antes, { revalidate: false }); setErro(msg(e)); }
  }
  async function desconectar(apagar: boolean, conta?: string) {
    setOcupado(true); setErro('');
    try {
      const r = conta ? await api.outlookAgenda.desconectar(apagar, conta) : await cli.desconectar(apagar);
      if (apagar && !r.apagado) setErro(P.naoApagou);
      setSaindo(null);
      await mutate();
    } catch (e) { setErro(msg(e)); }
    setOcupado(false);
  }

  const aviso = data.status === 'sem_calendario' ? P.semCalendario : P.encerrado;
  let subtitulo: string = P.apresentacao;
  if (ativa) subtitulo = data.ultima_sync ? `Conectado${data.email ? ` em ${data.email}` : ''}` : 'Conectado. Enviando seus compromissos…';

  const linkCls = 'min-h-[36px] text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50';
  const confirmarSaida = (conta?: string) => (
    <div className="mt-3 pt-3 border-t border-border/40">
      <p className="text-xs text-foreground">O que fazer com o calendário &quot;Sora&quot; que está {P.onde}?</p>
      <div className="mt-1 flex flex-wrap gap-x-5">
        <button onClick={() => desconectar(true, conta)} disabled={ocupado} className={`${linkCls} !text-red-600`}>Apagar e desconectar</button>
        <button onClick={() => desconectar(false, conta)} disabled={ocupado} className={`${linkCls} !text-foreground`}>Manter e desconectar</button>
        <button onClick={() => setSaindo(null)} disabled={ocupado} className={linkCls}>Cancelar</button>
      </div>
    </div>
  );
  const opcoesDoEnvio = data.opcoes && (
    <div className="mt-3 pt-3 border-t border-border/40">
      <p className="text-[11px] text-muted-foreground mb-1.5">Além dos compromissos, enviar:</p>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {[...OPCOES, ...(data.opcoes.contas ? [{ k: 'valores' as const, label: 'Mostrar os valores das contas' }] : [])].map(({ k, label }) => (
          <label key={k} className="inline-flex items-center gap-2 min-h-[32px] cursor-pointer select-none">
            <input type="checkbox" checked={data.opcoes![k]} onChange={(e) => mudar(k, e.target.checked)} className="w-4 h-4 accent-primary" />
            <span className="text-xs font-semibold text-foreground">{label}</span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Vai para {P.para} o que é dos últimos 7 dias em diante. Para mudar um evento, mude na Sora: o que for editado {P.onde} não volta para cá.</p>
    </div>
  );

  // Outlook com conta conectada: uma linha por conta Microsoft.
  if (data.contas?.length) {
    const contas = data.contas;
    const cabeMais = contas.length < (data.max_contas ?? 1);
    const situacao = (c: AgendaConta) => {
      if (c.status !== 'ativa') return c.status === 'sem_calendario' ? P.semCalendario : P.encerrado;
      return c.ultima_sync ? 'Recebendo a sua agenda' : 'Enviando seus compromissos…';
    };
    return (
      <section aria-label={P.titulo} className="rounded-2xl border border-border/40 backdrop-blur-xl p-4 animate-fade-in" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-white border border-border/40"><P.Logo /></span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-foreground">{P.titulo}</p>
            <p className="text-[11px] text-muted-foreground">{contas.length === 1 ? '1 conta conectada' : `${contas.length} contas conectadas`}</p>
          </div>
        </div>

        <ul className="mt-3 space-y-2">
          {contas.map((c) => (
            <li key={c.id} className="rounded-xl border border-border/40 px-3 py-2">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex-1 min-w-[160px]">
                  <p className="text-xs font-semibold text-foreground break-all">{c.email || 'Conta Microsoft'}</p>
                  <p className={`text-[11px] ${c.status === 'ativa' ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400 flex items-start gap-1'}`}>
                    {c.status !== 'ativa' && <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" aria-hidden />}
                    <span>{situacao(c)}</span>
                  </p>
                </div>
                {c.status !== 'ativa' && (
                  <button onClick={conectar} disabled={ocupado} aria-label={`Conectar de novo ${c.email || 'a conta Microsoft'}`}
                    className="inline-flex items-center justify-center gap-2 px-3 min-h-[36px] rounded-xl bg-primary text-white text-xs font-bold hover:opacity-90 disabled:opacity-60">
                    Conectar de novo
                  </button>
                )}
                {saindo !== c.id && (
                  <button onClick={() => setSaindo(c.id)} aria-label={`Desconectar ${c.email || 'a conta Microsoft'}`} className={linkCls}>Desconectar</button>
                )}
              </div>
              {saindo === c.id && confirmarSaida(c.id)}
            </li>
          ))}
        </ul>

        {cabeMais && (
          <div className="mt-3">
            <button onClick={conectar} disabled={ocupado}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl border border-border/60 text-xs font-bold text-foreground hover:bg-muted/40 disabled:opacity-60 w-full sm:w-auto">
              {ocupado ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Plus size={14} aria-hidden />}
              Conectar outra conta Microsoft
            </button>
            <p className="mt-1.5 text-[11px] text-muted-foreground">Na tela da Microsoft, escolha a outra conta ou toque em &quot;Usar outra conta&quot;. A mesma agenda vai para todas.</p>
          </div>
        )}

        {contas.some((c) => c.status === 'ativa') && opcoesDoEnvio}
        {erro && <p role="alert" className="mt-2 text-xs text-red-600">{erro}</p>}
      </section>
    );
  }

  return (
    <section aria-label={P.titulo} className="rounded-2xl border border-border/40 backdrop-blur-xl p-4 animate-fade-in" style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      <div className="flex items-center gap-3 flex-wrap">
        <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-white border border-border/40"><P.Logo /></span>
        <div className="flex-1 min-w-[180px]">
          <p className="text-sm font-bold text-foreground">{P.titulo}</p>
          <p className="text-[11px] text-muted-foreground break-words">{subtitulo}</p>
        </div>
        {!ativa && (
          <button onClick={conectar} disabled={ocupado}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl bg-primary text-white text-xs font-bold hover:opacity-90 disabled:opacity-60 w-full sm:w-auto">
            {ocupado && <Loader2 size={13} className="animate-spin" aria-hidden />}
            {data.conectado ? 'Conectar de novo' : P.botao}
          </button>
        )}
      </div>

      {data.conectado && !ativa && (
        <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" aria-hidden /> {aviso}
        </p>
      )}

      {ativa && opcoesDoEnvio}

      {data.conectado && (saindo === '' ? confirmarSaida() : (
        <button onClick={() => setSaindo('')} className={`${linkCls} mt-1`}>Desconectar</button>
      ))}

      {erro && <p role="alert" className="mt-2 text-xs text-red-600">{erro}</p>}
    </section>
  );
}
