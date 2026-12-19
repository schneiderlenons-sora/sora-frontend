'use client';

import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { useApi } from '@/lib/useApi';
import { api } from '@/lib/api';
import { chave } from '@/lib/chaves-swr';
import { CardBloco, Esqueleto, VERDE, VERMELHO } from '@/components/dashboard/painel/pecas';
import { Segmento } from '@/components/dashboard/painel/CardsBlocos';

type Mes = { mes: string; receitas: number; gastos: number; saldo: number };
const nome = (mes: string, tam: 'short' | 'long') => new Date(`${mes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: tam }).replace('.', '');

/** Receitas e gastos mês a mês. Tocar num mês mostra os números dele. */
export default function UltimosMeses({ phone, mes, seis, criadoPor, fmt, onAbrir }: {
  phone: string; mes: string; seis: Mes[] | undefined; criadoPor?: string; fmt: (v: number) => string; onAbrir: (mes: string) => void;
}) {
  const [n, setN] = useState<'6' | '12'>('6');
  const [foco, setFoco] = useState<string | null>(null);
  // 12 meses = este ano + o anterior, pela mesma rota da aba Fluxo de caixa.
  const ano = Number(mes.slice(0, 4));
  const doze = n === '12';
  const { data: a1 } = useApi<any>(doze ? chave.anual(phone, ano, criadoPor) : null, () => api.transacoes.anual(phone, ano, { criado_por: criadoPor }), { portao: false });
  const { data: a0 } = useApi<any>(doze ? chave.anual(phone, ano - 1, criadoPor) : null, () => api.transacoes.anual(phone, ano - 1, { criado_por: criadoPor }), { portao: false });
  const anoTodo = (d: any, a: number): Mes[] => (d?.meses || []).map((m: any, i: number) => ({
    mes: `${a}-${String(i + 1).padStart(2, '0')}`, receitas: m.receitas || 0, gastos: m.gastos || 0, saldo: m.saldo || 0 }));
  const lista = doze
    ? (a1 && a0 ? [...anoTodo(a0, ano - 1), ...anoTodo(a1, ano)].filter((m) => m.mes <= mes).slice(-12) : undefined)
    : seis;
  const sel = lista?.find((m) => m.mes === (foco ?? mes)) ?? lista?.[lista.length - 1];
  const topo = Math.max(1, ...(lista || []).flatMap((m) => [m.receitas, m.gastos]));

  return (
    <CardBloco titulo="Mês a mês" icon={BarChart3}
      extra={<Segmento rotulo="Quantos meses" valor={n} onMudar={(v) => { setN(v); setFoco(null); }} opcoes={[{ v: '6', l: '6 meses' }, { v: '12', l: '12' }]} />}>
      {!lista ? <Esqueleto linhas={5} /> : (
        <>
          {sel && (
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2 mb-5">
              <div>
                <p className="text-xs text-muted-foreground first-letter:uppercase">{nome(sel.mes, 'long')}{sel.mes.slice(0, 4) !== mes.slice(0, 4) && ` de ${sel.mes.slice(0, 4)}`}</p>
                <p className="text-xl font-bold tracking-tight tabular" style={{ color: sel.saldo < 0 ? VERMELHO : undefined }}>{sel.saldo < 0 ? '−' : ''}{fmt(Math.abs(sel.saldo))}</p>
              </div>
              <p className="text-xs text-muted-foreground pb-1 tabular leading-relaxed">
                <span className="inline-flex items-center gap-1.5 mr-3"><i className="w-2 h-2 rounded-full" style={{ background: VERDE }} />Entrou {fmt(sel.receitas)}</span>
                <span className="inline-flex items-center gap-1.5"><i className="w-2 h-2 rounded-full" style={{ background: VERMELHO }} />Saiu {fmt(sel.gastos)}</span>
              </p>
              {sel.mes !== mes && (
                <button type="button" onClick={() => { onAbrir(sel.mes); setFoco(null); }} className="text-xs font-semibold text-primary min-h-[32px] hover:underline">
                  Abrir {nome(sel.mes, 'long')}
                </button>
              )}
            </div>
          )}
          <div className="flex items-stretch gap-1 sm:gap-2 h-[200px]">
            {lista.map((m) => {
              const on = m.mes === sel?.mes;
              return (
                <button key={m.mes} type="button" onClick={() => setFoco(m.mes)} aria-pressed={on}
                  aria-label={`${nome(m.mes, 'long')}: entrou ${fmt(m.receitas)}, saiu ${fmt(m.gastos)}`}
                  className={`flex-1 min-w-0 flex flex-col rounded-xl px-0.5 pt-2 pb-1.5 transition-colors ${on ? 'bg-muted/60' : 'hover:bg-muted/30'}`}>
                  <span className="flex-1 flex items-end justify-center gap-[3px] w-full">
                    {[{ v: m.receitas, c: VERDE }, { v: m.gastos, c: VERMELHO }].map((b, i) => (
                      <span key={i} className="rounded-t-[4px] transition-[height] duration-500 ease-out"
                            style={{ width: doze ? '36%' : 'min(36%, 22px)', height: `${Math.max(b.v > 0 ? 2 : 0, (b.v / topo) * 100)}%`, background: b.c, opacity: on ? 1 : 0.55 }} />
                    ))}
                  </span>
                  <span className={`text-[11px] mt-2 text-center ${on ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                    {doze ? <><span className="sm:hidden">{nome(m.mes, 'short').slice(0, 1).toUpperCase()}</span><span className="hidden sm:inline">{nome(m.mes, 'short')}</span></> : nome(m.mes, 'short')}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </CardBloco>
  );
}
