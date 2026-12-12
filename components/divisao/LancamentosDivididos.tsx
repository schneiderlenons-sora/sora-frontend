'use client';

// =============================================================================
// Transações → "Divididos": tudo o que foi dividido com outras pessoas, junto
// (sugestão do Arisson, dez/2026). Por pessoa: o que falta, marcar vários,
// cobrar numa mensagem só e registrar UM pagamento que quita todos.
//
// Os números vêm prontos do servidor (services/divisoesLista.js): gasto de
// conta é um item; as compras do cartão são um item POR FATURA, porque é por
// fatura que elas se acertam (o detalhe da fatura mostra o mesmo). Parcela de
// fatura futura fica separada e desmarcada: ainda não é dívida de hoje.
// =============================================================================

import { useState, type ReactNode } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { Check, ChevronDown, ChevronRight, CreditCard, HandCoins, Loader2, MessageCircle, Receipt, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useDinheiro } from '@/lib/moeda-base';
import { useFmt } from '@/lib/valores-ocultos';
import { useHoje } from '@/lib/useHoje';
import { chave } from '@/lib/chaves-swr';
import {
  linkWhatsApp, mensagemCobranca, mensagemCobrancaGasto, mensagemCobrancaVarios, mesDaFatura, nomeDoItem, textoDesfazer,
  type ItemDividido, type PagamentoDividido, type PessoaDividida,
} from '@/lib/divisao';
import { useAvisar, useConfirmar } from '@/contexts/ConfirmContext';
import { FORMA, RegistrarAcerto, abrirWhatsApp } from './DivisoesDaFatura';

type Conta = { id: string; nome: string; tipo?: string; of_conta_id?: string | null };
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const soma = (l: { falta: number }[]) => Math.round(l.reduce((s, i) => s + i.falta * 100, 0)) / 100;

export default function LancamentosDivididos({ phone, contas, onMudou, onAbrir }: {
  phone: string;
  /** Contas (não cartão) pra "mandou o dinheiro pra mim". */
  contas: Conta[];
  /** Um pagamento foi registrado ou desfeito: saldo e lançamentos mudam. */
  onMudou: () => void;
  /** Abre o gasto, ou a fatura, a que o item pertence. */
  onAbrir: (item: ItemDividido, pessoa: PessoaDividida) => void;
}) {
  const fmt = useFmt(useDinheiro());
  const { mutate: mutarCache } = useSWRConfig();
  const { data, error, mutate } = useSWR(phone ? chave.divididos(phone) : null, () => api.divisoes.lista());
  const pessoas = data?.pessoas ?? [];
  const total = soma(pessoas), futuro = soma(pessoas.map((p) => ({ falta: p.falta_futura })));

  async function atualizar() {
    await mutate();
    void mutarCache('d:divisoes-pessoas');
    onMudou();
  }

  if (error && !data) {
    return (
      <div className="card p-8 text-center space-y-3">
        <p className="text-sm text-muted-foreground" role="alert">Não consegui ler os lançamentos divididos agora.</p>
        <button type="button" onClick={() => void mutate()} className="btn-outline px-4 h-11 text-sm">Tentar de novo</button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="card p-8 flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 size={16} className="animate-spin" aria-hidden /> Carregando os divididos…
      </div>
    );
  }
  if (!pessoas.length) {
    return (
      <div className="card p-8 text-center">
        <Users size={26} className="mx-auto text-muted-foreground" aria-hidden />
        <p className="mt-3 text-sm font-semibold text-foreground">Nada dividido por enquanto</p>
        <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">Para dividir um gasto, abra o menu dele na lista e toque em “Dividir com alguém”. Ele aparece aqui com a parte de cada um.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4 animate-fade-in">
      <section aria-label="Total a receber" className="card p-5">
        <p className="text-xs font-semibold text-muted-foreground">Te devem agora</p>
        <p className="mt-1 text-3xl font-bold text-foreground tabular-nums">{fmt(total)}</p>
        {futuro > 0.009 && <p className="mt-1 text-xs text-muted-foreground">E mais {fmt(futuro)} em parcelas das próximas faturas.</p>}
      </section>
      {/* Uma coluna até 1280: cada cartão tem lista, e duas apertariam os nomes. */}
      <div className="grid gap-4 xl:grid-cols-2 items-start">
        {pessoas.map((p) => <CartaoPessoa key={p.chave} p={p} contas={contas} fmt={fmt} atualizar={atualizar} onAbrir={onAbrir} />)}
      </div>
    </div>
  );
}

function CartaoPessoa({ p, contas, fmt, atualizar, onAbrir }: {
  p: PessoaDividida; contas: Conta[]; fmt: (v: number) => string; atualizar: () => Promise<void>;
  onAbrir: (item: ItemDividido, pessoa: PessoaDividida) => void;
}) {
  const cru = useDinheiro(); // a mensagem sai com o valor, mesmo com o "olho" fechado
  const ano = Number(useHoje().slice(0, 4));
  const confirmar = useConfirmar(), avisar = useAvisar();
  // Só o que a pessoa mexeu; o resto segue o padrão (agora: sim; futura: não).
  const [mexidos, setMexidos] = useState<Record<string, boolean>>({});
  const [registrando, setRegistrando] = useState(false);

  const devendo = p.itens.filter((i) => i.falta > 0.009);
  const agora = devendo.filter((i) => !i.futura), futuros = devendo.filter((i) => i.futura);
  const quitados = p.itens.filter((i) => i.falta <= 0.009 && i.parte > 0).reverse();
  const marcado = (i: ItemDividido) => mexidos[i.chave] ?? !i.futura;
  const escolhidos = devendo.filter(marcado);
  const totalEscolhido = soma(escolhidos);
  const todosAgora = agora.length > 0 && agora.every(marcado);
  const alternar = (i: ItemDividido) => setMexidos((m) => ({ ...m, [i.chave]: !(m[i.chave] ?? !i.futura) }));
  const alternarTodos = () => setMexidos((m) => ({ ...m, ...Object.fromEntries(agora.map((i) => [i.chave, !todosAgora])) }));

  // Um item só: a mensagem de sempre, com as compras. Vários: o resumo de cada um.
  function cobrar() {
    const [i] = escolhidos;
    const texto = escolhidos.length > 1 ? mensagemCobrancaVarios({ nome: p.nome, itens: escolhidos, anoDeHoje: ano, fmt: cru })
      : i.tipo === 'fatura' ? mensagemCobranca({
        nome: p.nome, cartao: i.descricao.replace(/^Fatura /, ''), fatura: mesDaFatura(i.competencia, ano),
        aReceber: i.falta, recebido: i.recebido, compras: i.compras ?? [], fmt: cru,
      })
        : mensagemCobrancaGasto({ nome: p.nome, descricao: i.descricao, parte: i.parte, aReceber: i.falta, recebido: i.recebido, fmt: cru });
    abrirWhatsApp(linkWhatsApp(texto));
  }

  async function desfazer(g: PagamentoDividido) {
    const sim = await confirmar({
      titulo: `Desfazer o pagamento de ${p.nome}?`,
      mensagem: textoDesfazer({ forma: g.forma, valor: g.valor, itens: g.itens.length, nome: p.nome, fmt: cru }),
      confirmar: 'Desfazer', perigo: true,
    });
    if (!sim) return;
    try {
      const r = await api.divisoes.desfazerAcerto(g.id, true);
      await atualizar();
      if (r.aviso) void avisar({ titulo: 'Desfeito', mensagem: r.aviso });
    } catch (e) {
      void avisar({ titulo: 'Não deu pra desfazer', mensagem: (e instanceof Error && e.message) || 'Tente de novo.' });
    }
  }

  const linha = (i: ItemDividido) => (
    <LinhaItem key={i.chave} i={i} ano={ano} fmt={fmt} marcado={marcado(i)} onMarcar={() => alternar(i)} onAbrir={() => onAbrir(i, p)} />
  );
  return (
    <section aria-label={`Dividido com ${p.nome}`} className="card p-4 sm:p-5 space-y-3 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-bold text-foreground break-words min-w-0">{p.nome}</h2>
        {p.falta > 0.009 ? (
          <p className="text-right flex-shrink-0">
            <span className="block text-[11px] text-muted-foreground">Te deve</span>
            <span className="block text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">{fmt(p.falta)}</span>
          </p>
        ) : (
          <p className="text-xs font-semibold text-green-700 dark:text-green-400 inline-flex items-center gap-1 flex-shrink-0 pt-1"><Check size={13} aria-hidden /> Em dia</p>
        )}
      </div>

      {agora.length > 0 && (
        <div>
          {agora.length > 1 && (
            <button type="button" onClick={alternarTodos} className="min-h-11 text-xs font-semibold text-muted-foreground hover:text-foreground underline underline-offset-2">
              {todosAgora ? 'Desmarcar todos' : 'Marcar todos'}
            </button>
          )}
          <ul className="divide-y divide-border/60">{agora.map(linha)}</ul>
        </div>
      )}
      {futuros.length > 0 && (
        <Dobra titulo={`Próximas faturas · ${fmt(p.falta_futura)}`}><ul className="divide-y divide-border/60">{futuros.map(linha)}</ul></Dobra>
      )}

      {devendo.length > 0 && (
        <div className="rounded-xl bg-muted/40 p-3 space-y-2.5">
          <p className="text-xs text-muted-foreground flex items-baseline justify-between gap-2" aria-live="polite">
            <span>{escolhidos.length === 0 ? 'Marque o que quer cobrar' : escolhidos.length === 1 ? '1 selecionado' : `${escolhidos.length} selecionados`}</span>
            {escolhidos.length > 0 && <span className="text-sm font-bold text-foreground tabular-nums">{fmt(totalEscolhido)}</span>}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {/* Botão, não <a href>: ver o aviso da UTMify em DivisoesDaFatura. */}
            <button type="button" disabled={!escolhidos.length} onClick={cobrar}
              className="h-11 px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-border bg-card hover:border-primary/50 disabled:opacity-50">
              <MessageCircle size={14} className="flex-shrink-0" aria-hidden /> Cobrar no WhatsApp
            </button>
            <button type="button" disabled={!escolhidos.length} onClick={() => setRegistrando(true)}
              className="h-11 px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 text-white bg-primary disabled:opacity-50">
              <HandCoins size={14} className="flex-shrink-0" aria-hidden /> Já pagou
            </button>
          </div>
        </div>
      )}

      {quitados.length > 0 && (
        <Dobra titulo={`Já acertados (${quitados.length})`}>
          <ul className="divide-y divide-border/60">
            {quitados.map((i) => <LinhaItem key={i.chave} i={i} ano={ano} fmt={fmt} onAbrir={() => onAbrir(i, p)} />)}
          </ul>
        </Dobra>
      )}
      {p.pagamentos.length > 0 && (
        <Dobra titulo={`Pagamentos de ${p.nome} (${p.pagamentos.length})`}>
          <ul className="divide-y divide-border/60">
            {p.pagamentos.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 py-1.5">
                <span className="min-w-0 text-xs text-muted-foreground">
                  <span className="block text-sm font-semibold text-foreground tabular-nums">{fmt(g.valor)}</span>
                  <span className="block break-words">
                    {g.data ? `${new Date(g.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })} · ` : ''}
                    {FORMA[g.forma] || 'pago'} · {g.itens.length === 1 ? nomeDoItem({ tipo: g.itens[0].competencia ? 'fatura' : 'gasto', descricao: g.itens[0].descricao, competencia: g.itens[0].competencia ?? undefined }, ano) : `${g.itens.length} lançamentos`}
                  </span>
                </span>
                <button type="button" onClick={() => void desfazer(g)} aria-label={`Desfazer o pagamento de ${fmt(g.valor)}`}
                  className="min-h-11 px-1 text-xs font-semibold text-muted-foreground hover:text-foreground underline underline-offset-2 flex-shrink-0">Desfazer</button>
              </li>
            ))}
          </ul>
        </Dobra>
      )}

      {registrando && (
        <RegistrarAcerto
          pessoa={{ nome: p.nome, aReceber: totalEscolhido }}
          alvo={{ itens: escolhidos.map((i) => i.chave) }}
          contas={contas}
          onClose={() => setRegistrando(false)}
          onFeito={() => { setRegistrando(false); setMexidos({}); void atualizar(); }}
          onDesatualizado={(mensagem) => { setRegistrando(false); void atualizar(); void avisar({ titulo: 'A lista mudou', mensagem }); }}
        />
      )}
    </section>
  );
}

function LinhaItem({ i, ano, fmt, marcado, onMarcar, onAbrir }: {
  i: ItemDividido; ano: number; fmt: (v: number) => string; marcado?: boolean; onMarcar?: () => void; onAbrir: () => void;
}) {
  const nome = nomeDoItem(i, ano);
  const n = i.compras?.length ?? 0;
  const detalhes = [
    i.tipo === 'fatura' ? `${n} ${n === 1 ? 'compra' : 'compras'} · ${i.aberta ? 'vence' : 'venceu'} ${dm(i.data)}` : `${dm(i.data)}${i.conta ? ` · ${i.conta}` : ''}`,
    i.recebido > 0.009 && i.falta > 0.009 ? `já pagou ${fmt(i.recebido)} de ${fmt(i.parte)}` : '',
  ].filter(Boolean).join(' · ');
  const Icone = i.tipo === 'fatura' ? CreditCard : Receipt;
  const texto = (
    <span className="flex-1 min-w-0 py-2 text-left">
      <span className="block text-sm font-medium text-foreground break-words leading-snug">{nome}</span>
      <span className="block text-[11px] text-muted-foreground">{detalhes}</span>
    </span>
  );
  return (
    <li className="flex items-center gap-1">
      {onMarcar ? (
        <label className="flex-1 min-w-0 min-h-11 flex items-center gap-3 cursor-pointer">
          <input type="checkbox" checked={!!marcado} onChange={onMarcar} aria-label={`${marcado ? 'Desmarcar' : 'Marcar'} ${nome}`}
            className="w-5 h-5 flex-shrink-0 accent-[hsl(var(--primary))]" />
          {texto}
          <span className="text-sm font-semibold tabular-nums text-foreground flex-shrink-0">{fmt(i.falta)}</span>
        </label>
      ) : (
        <span className="flex-1 min-w-0 min-h-11 flex items-center gap-3">
          <Icone size={15} className="text-muted-foreground flex-shrink-0" aria-hidden />
          {texto}
          <span className="text-sm tabular-nums text-muted-foreground flex-shrink-0">{fmt(i.parte)}</span>
        </span>
      )}
      <button type="button" onClick={onAbrir} aria-label={`Abrir ${nome}`}
        className="w-11 h-11 -mr-2 flex-shrink-0 grid place-items-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted">
        <ChevronRight size={16} aria-hidden />
      </button>
    </li>
  );
}

function Dobra({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setAberta((a) => !a)} aria-expanded={aberta}
        className="w-full min-h-11 flex items-center justify-between gap-2 text-left text-xs font-semibold text-muted-foreground hover:text-foreground">
        {titulo}
        <ChevronDown size={14} className={`flex-shrink-0 transition-transform motion-reduce:transition-none ${aberta ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {aberta && children}
    </div>
  );
}
