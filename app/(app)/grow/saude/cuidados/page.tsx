'use client';

// Cuidados periódicos: vermífugo, exame, dentista, vacina. Cada "Fiz" guarda a
// data (e o resultado) e calcula a próxima. Aparecem também na Agenda.

import { useState } from 'react';
import { CalendarCheck, Check, ChevronDown, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react';
import SectionSkeleton from '@/components/ui/SectionSkeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useHoje } from '@/lib/useHoje';
import { CHAVE_INTIMA, ddmmaa, plural, quandoTexto, repeticaoTexto, type Cuidado, type RegistroCuidado } from '@/lib/saude-diario';
import { FolhaCuidado, FolhaFeito } from '@/components/saude/diario/FolhasCuidado';
import { Botao, Cartao, Erro, msgErro, SemDados } from '@/components/saude/diario/ui';
import SaudeNav from '../SaudeNav';

const MODELOS: Partial<Cuidado>[] = [
  { nome: 'Vermífugo', tipo: 'remedio', intervalo: 6, unidade: 'meses' },
  { nome: 'Exame de sangue', tipo: 'exame', intervalo: 1, unidade: 'anos' },
  { nome: 'Dentista', tipo: 'consulta', intervalo: 6, unidade: 'meses' },
  { nome: 'Ginecologista', tipo: 'consulta', intervalo: 1, unidade: 'anos' },
  { nome: 'Oftalmologista', tipo: 'consulta', intervalo: 1, unidade: 'anos' },
  { nome: 'Vacina da gripe', tipo: 'vacina', intervalo: 1, unidade: 'anos' },
];

export default function CuidadosPage() {
  const { phone, user } = useAuth();
  const hoje = useHoje(), confirmar = useConfirmar();
  const { data, error, mutate } = useApi<Cuidado[]>(phone || user ? `${CHAVE_INTIMA}cuidados:${phone || user?.id}` : null, api.saude.cuidados.listar);
  const [folha, setFolha] = useState<{ cuidado: Cuidado | null; modelo?: Partial<Cuidado> } | null>(null);
  const [feito, setFeito] = useState<Cuidado | null>(null);
  const [aberto, setAberto] = useState('');
  const [erro, setErro] = useState('');
  const receber = (l: Cuidado[]) => { void mutate(l, { revalidate: false }); };

  if (!data) return error ? <div className="max-w-7xl mx-auto pb-20 space-y-5"><SaudeNav /><SemDados erro={error} onTentar={() => mutate()} /></div> : <SectionSkeleton />;

  const grupos: [string, Cuidado[]][] = [
    ['Atrasados', data.filter((c) => c.proxima_data && c.proxima_data.slice(0, 10) < hoje)],
    ['Próximos', data.filter((c) => c.proxima_data && c.proxima_data.slice(0, 10) >= hoje)],
    ['Concluídos', data.filter((c) => !c.proxima_data)],
  ];
  async function abrirArquivo(r: RegistroCuidado) {
    // A aba abre ANTES da chamada: depois do await o navegador bloquearia.
    const aba = window.open('', '_blank');
    setErro('');
    try { const { url } = await api.dados.arquivo.downloadUrl({ phone: phone || '', path: r.arquivo_path! }); if (aba) aba.location.href = url; else window.location.assign(url); }
    catch { aba?.close(); setErro('Não consegui abrir o arquivo. Ele pode ter sido apagado do Drive.'); }
  }
  async function desfazer(r: RegistroCuidado) {
    if (!(await confirmar({ titulo: `Apagar o registro de ${ddmmaa(r.data)}?`, mensagem: 'A próxima data é recalculada.', confirmar: 'Apagar', perigo: true }))) return;
    setErro('');
    try { receber(await api.saude.cuidados.desfazer(r.id)); } catch (e) { setErro(msgErro(e)); }
  }

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-5">
      <SaudeNav />
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Cuidados</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground max-w-lg">O que precisa voltar de tempos em tempos: vermífugo, exame, dentista, vacina. A Sora guarda as datas e te lembra da próxima.</p>
        </div>
        <Botao className="!min-h-12" onClick={() => setFolha({ cuidado: null })}><Plus size={17} /> Novo cuidado</Botao>
      </header>
      <Erro>{erro}</Erro>

      {data.length === 0 && (
        <Cartao className="text-center !py-12">
          <CalendarCheck size={26} className="mx-auto text-muted-foreground" aria-hidden />
          <p className="mt-3 text-base font-semibold text-foreground">Comece por um destes</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
            {MODELOS.map((m) => <Botao key={m.nome} suave onClick={() => setFolha({ cuidado: null, modelo: m })}>{m.nome}</Botao>)}
          </div>
        </Cartao>
      )}

      {grupos.filter(([, l]) => l.length).map(([titulo, l]) => (
        <Cartao key={titulo} titulo={titulo}>
          <ul className="divide-y divide-border/60 -my-3">
            {l.map((c) => {
              const ult = c.registros[0], expandido = aberto === c.id;
              return (
                <li key={c.id} className="py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-semibold text-foreground">{c.nome}</p>
                      <p className="text-sm text-muted-foreground">
                        {c.proxima_data && <span className={titulo === 'Atrasados' ? 'font-semibold text-red-600 dark:text-red-400' : 'text-foreground'}>{titulo === 'Atrasados' ? `Era para ${ddmmaa(c.proxima_data)}, ${quandoTexto(c.proxima_data, hoje)}` : `${ddmmaa(c.proxima_data)}, ${quandoTexto(c.proxima_data, hoje)}`}. </span>}
                        {repeticaoTexto(c.intervalo, c.unidade)}.
                      </p>
                    </div>
                    {c.proxima_data && <Botao suave={titulo !== 'Atrasados'} onClick={() => setFeito(c)}><Check size={16} /> Fiz</Botao>}
                    <button type="button" aria-label={`Editar ${c.nome}`} onClick={() => setFolha({ cuidado: c })} className="w-11 h-11 -mr-2 grid place-items-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/60"><Pencil size={16} /></button>
                  </div>
                  {c.observacao && <p className="text-sm text-muted-foreground mt-1">{c.observacao}</p>}
                  {ult && (
                    <button type="button" aria-expanded={expandido} onClick={() => setAberto(expandido ? '' : c.id)} className="min-h-11 -mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                      Última vez em {ddmmaa(ult.data)}{c.registros.length > 1 && ` (${plural(c.registros.length, 'registro', 'registros')})`} <ChevronDown size={15} className={`transition-transform ${expandido ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                  {expandido && (
                    <ul className="mt-1 rounded-2xl bg-muted/40 px-4 py-1">
                      {c.registros.map((r) => (
                        <li key={r.id} className="flex items-center gap-2 min-h-11 text-sm">
                          <span className="tabular-nums text-foreground">{ddmmaa(r.data)}</span>
                          <span className="flex-1 min-w-0 truncate text-muted-foreground">{r.observacao}</span>
                          {r.arquivo_path && <button type="button" onClick={() => abrirArquivo(r)} aria-label={`Abrir ${r.arquivo_nome}`} className="h-11 px-2 inline-flex items-center gap-1.5 text-foreground underline-offset-4 hover:underline"><Paperclip size={14} /> Abrir</button>}
                          <button type="button" onClick={() => desfazer(r)} aria-label={`Apagar registro de ${ddmmaa(r.data)}`} className="w-11 h-11 -mr-3 grid place-items-center text-muted-foreground hover:text-foreground"><Trash2 size={15} /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </Cartao>
      ))}

      {folha && <FolhaCuidado cuidado={folha.cuidado} modelo={folha.modelo} hoje={hoje} onLista={receber} onClose={() => setFolha(null)} />}
      {feito && <FolhaFeito cuidado={feito} phone={phone || ''} hoje={hoje} onLista={receber} onClose={() => setFeito(null)} />}
    </div>
  );
}
