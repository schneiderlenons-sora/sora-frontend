'use client';

import { useEffect, useMemo, useState } from 'react';
import { X, Loader2, CreditCard, AlertCircle, Check, Store } from 'lucide-react';
import { api } from '@/lib/api';
import { useSimboloMoeda, useMoedaBase } from '@/lib/moeda-base';
import { avisoNomeEmUso, contaComEsseNome, nomeSugerido } from '@/lib/nome-conta';
import { valorDasUnidades, textoDasUnidades, unidadesDoValor } from '@/lib/moeda';

const BRAND = 'hsl(var(--primary))';

// Cores por banco — extraídas do nome da conta vinculada
const CORES_BANCOS: Record<string, { bg: string; text: string }> = {
  nubank:    { bg: '#8A05BE', text: 'NU' },
  inter:     { bg: '#FF7A00', text: 'IN' },
  itau:      { bg: '#EC7000', text: 'IT' },
  bradesco:  { bg: '#CC092F', text: 'BR' },
  santander: { bg: '#EC0000', text: 'SA' },
  caixa:     { bg: '#0070AF', text: 'CX' },
  c6:        { bg: '#1A1A1A', text: 'C6' },
  mercado:   { bg: '#00B1EA', text: 'MP' },
  picpay:    { bg: '#11C76F', text: 'PP' },
  bb:        { bg: '#FAE128', text: 'BB' },
  banco:     { bg: '#FAE128', text: 'BB' },
  safra:     { bg: '#003DA5', text: 'SF' },
};

export function bancoLogo(nome: string): { bg: string; text: string } {
  const lower = (nome || '').toLowerCase();
  for (const [k, v] of Object.entries(CORES_BANCOS)) {
    if (lower.includes(k)) return v;
  }
  // fallback HSL determinístico
  let hash = 0;
  for (let i = 0; i < lower.length; i++) hash = lower.charCodeAt(i) + ((hash << 5) - hash);
  const h = Math.abs(hash) % 360;
  const initial = (lower.charAt(0) || '?').toUpperCase();
  return { bg: `hsl(${h} 65% 45%)`, text: initial };
}

// Rótulo do PRÓXIMO vencimento a partir do dia (1-31). Rola pro mês seguinte se
// o dia já passou neste mês. FONTE ÚNICA: usada no card da lista E no modal de
// detalhes — antes cada um calculava o seu e davam meses diferentes (a lista
// rolava, o modal mostrava o mês do calendário → "6 de ago." × "6 de jul").
const MES_ABREV_VENC = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
export function labelVencimento(dia?: number | null): string | null {
  if (!dia) return null;
  const hoje = new Date();
  let m = hoje.getMonth();
  if (hoje.getDate() > dia) m += 1;
  if (m > 11) m = 0;
  return `${dia} de ${MES_ABREV_VENC[m]}`;
}

const BANDEIRAS = ['Visa', 'Mastercard', 'Elo', 'Amex', 'Hipercard'] as const;

// Logo SVG simplificado para bandeiras (texto colorido em fundo de marca)
const BANDEIRA_THEMES: Record<typeof BANDEIRAS[number], { bg: string; fg: string }> = {
  Visa:       { bg: '#1A1F71', fg: '#F7B600' },
  Mastercard: { bg: '#EB001B', fg: '#FFFFFF' },
  Elo:        { bg: '#000000', fg: '#FFD200' },
  Amex:       { bg: '#2E77BB', fg: '#FFFFFF' },
  Hipercard:  { bg: '#822124', fg: '#FFFFFF' },
};

export interface CartaoMeta {
  bandeira?: typeof BANDEIRAS[number];
  ultimos4?: string;
  diaFechamento?: number;
  diaVencimento?: number;
}

export function loadCartaoMeta(walletId: string): CartaoMeta {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`sora-cartao-${walletId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveCartaoMeta(walletId: string, meta: CartaoMeta) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(`sora-cartao-${walletId}`, JSON.stringify(meta));
}

interface Props {
  phone: string;
  cartaoExistente?: any | null; // wallet do tipo Crédito (em modo edição)
  onClose: () => void;
  onSuccess: () => void;
}

export default function AdicionarCartaoModal({ phone, cartaoExistente, onClose, onSuccess }: Props) {
  const simbolo = useSimboloMoeda();
  const moeda = useMoedaBase();
  const ediMode = !!cartaoExistente;

  // Todas as contas e cartões: o nome novo não pode repetir nenhum deles.
  const [carteiras, setCarteiras] = useState<any[]>([]);
  // ⚠️ A conta escolhida só PREENCHE O NOME; nada é gravado ligando o cartão a
  // ela. Por isso é opcional: cartão de loja (Renner, Havan) ou de um banco que
  // a pessoa não cadastrou não tem conta nenhuma (relato do Breno, dez/2026).
  const [contaId, setContaId] = useState<string>('');
  const [nome,           setNome]              = useState(cartaoExistente?.nome || '');
  const [bandeira,       setBandeira]          = useState<typeof BANDEIRAS[number] | ''>('');
  const [limiteRaw,      setLimiteRaw]         = useState(
    cartaoExistente?.limite ? String(unidadesDoValor(cartaoExistente.limite, moeda)) : ''
  );
  const [ultimos4,       setUltimos4]          = useState('');
  const [diaFechamento,  setDiaFechamento]     = useState<number | ''>('');
  const [diaVencimento,  setDiaVencimento]     = useState<number | ''>('');
  // "Compra no dia do fechamento vai pra próxima fatura" (migration 200,
  // sugestão do Arisson). Por CARTÃO e só em cartão MANUAL: os bancos fazem
  // de jeitos diferentes, e no Open Finance a data em que o banco lança a
  // compra já decide a fatura (ver services/cicloFatura.js no backend).
  const [fechaNaProxima, setFechaNaProxima]    = useState<boolean>(!!cartaoExistente?.fechamento_dia_proxima);
  const ehDoBanco = !!cartaoExistente?.of_conta_id;
  // Convênio (migration 253): cartão manual sem limite nem bandeira. Só é
  // criado na aba Contas; aqui ele só é EDITADO.
  const ehConvenio = !!cartaoExistente?.convenio;
  const [loading,        setLoading]           = useState(false);
  const [erro,           setErro]              = useState('');

  // Falhou em carregar? A tela segue funcionando, e o servidor confere o nome.
  useEffect(() => {
    if (!phone || ediMode) return;
    api.wallets.listar(phone)
      .then(ws => setCarteiras(ws || []))
      .catch(() => setCarteiras([]));
  }, [phone, ediMode]);

  // Carrega metadados existentes em modo edição.
  // Banco (wallets.dia_fechamento/vencimento) é a fonte da verdade; localStorage
  // é só fallback — senão editar um cartão salvo no DB (mas sem cache local)
  // mostraria campos vazios e os apagaria ao salvar.
  useEffect(() => {
    if (!cartaoExistente) return;
    const meta = loadCartaoMeta(cartaoExistente.id);
    setBandeira(cartaoExistente.bandeira ?? meta.bandeira ?? '');
    setUltimos4(cartaoExistente.ultimos4 ?? meta.ultimos4 ?? '');
    setDiaFechamento(cartaoExistente.dia_fechamento ?? meta.diaFechamento ?? '');
    setDiaVencimento(cartaoExistente.dia_vencimento ?? meta.diaVencimento ?? '');
    setFechaNaProxima(!!cartaoExistente.fechamento_dia_proxima);
  }, [cartaoExistente]);

  // "Dinheiro" não tem cartão.
  const contasBancarias = useMemo(
    () => carteiras.filter((w) => w.tipo !== 'Crédito' && w.tipo !== 'Dinheiro'), [carteiras]);
  const nomeDaConta = (id: string): string | null => contasBancarias.find((c) => c.id === id)?.nome ?? null;

  function escolherConta(id: string) {
    setNome((atual: string) => nomeSugerido(atual, nomeDaConta(contaId), nomeDaConta(id)));
    setContaId(id);
  }

  const emUso = ediMode ? null : contaComEsseNome(nome, carteiras);

  const limiteFmt = textoDasUnidades(limiteRaw ? parseInt(limiteRaw, 10) : 0, moeda);

  function handleLimite(e: React.ChangeEvent<HTMLInputElement>) {
    setLimiteRaw(e.target.value.replace(/\D/g, ''));
  }

  function handleUltimos4(e: React.ChangeEvent<HTMLInputElement>) {
    setUltimos4(e.target.value.replace(/\D/g, '').slice(0, 4));
  }

  async function handleSalvar() {
    setErro('');
    if (!nome.trim()) {
      setErro('Informe um nome para o cartão.');
      return;
    }
    if (emUso) {
      setErro(avisoNomeEmUso(emUso));
      return;
    }
    if (!ehConvenio && (!limiteRaw || limiteRaw === '0')) {
      setErro('Informe o limite do cartão.');
      return;
    }
    if (ehConvenio && typeof diaVencimento !== 'number') {
      setErro('Informe o dia de vencimento do convênio.');
      return;
    }

    setLoading(true);
    try {
      const limite = limiteRaw ? valorDasUnidades(parseInt(limiteRaw, 10), moeda) : 0;

      const walletPayload: any = {
        phone,
        nome: nome.trim(),
        tipo: 'Crédito',
        limite,
        // Persiste no banco (além do localStorage) — integra com o painel e o
        // job de fatura, que leem dia_fechamento/dia_vencimento das wallets.
        dia_fechamento: typeof diaFechamento === 'number' ? diaFechamento : null,
        dia_vencimento: typeof diaVencimento === 'number' ? diaVencimento : null,
        bandeira: bandeira || null,
        ultimos4: ultimos4 || null,
      };
      if (ediMode) walletPayload.id = cartaoExistente.id;
      // Criando: o servidor recusa nome repetido em vez de atualizar o antigo.
      else walletPayload.novo = true;
      // Só manda a opção quando ela MUDA (edição) ou quando foi ligada (cartão
      // novo): quem nunca mexe nela não depende da coluna nova.
      if (!ehDoBanco) {
        if (ediMode ? fechaNaProxima !== !!cartaoExistente.fechamento_dia_proxima : fechaNaProxima) {
          walletPayload.fechamento_dia_proxima = fechaNaProxima;
        }
      }

      // ⚠️ EDIÇÃO por PUT (id). O POST faz upsert pela chave `grupo_id,nome` e
      // IGNORA o `id` do payload: renomear por lá criava um cartão novo e
      // deixava o antigo com o nome velho (o relato "salvo mas continua Banco").
      // O PUT renomeia e leva o `carteira_nome` das transações junto.
      const saved: any = ediMode
        ? await api.wallets.editar(cartaoExistente.id, walletPayload)
        : await api.wallets.salvar(walletPayload);
      const walletId = saved?.id || saved?.wallet?.id || cartaoExistente?.id;

      if (walletId) {
        saveCartaoMeta(walletId, {
          bandeira: bandeira || undefined,
          ultimos4: ultimos4 || undefined,
          diaFechamento: typeof diaFechamento === 'number' ? diaFechamento : undefined,
          diaVencimento: typeof diaVencimento === 'number' ? diaVencimento : undefined,
        });
      }

      onSuccess();
      onClose();
    } catch (e: any) {
      setErro(e.message || 'Erro ao salvar cartão.');
    } finally {
      setLoading(false);
    }
  }

  const logoDoNome = bancoLogo(nome);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain"
      onClick={onClose}
    >
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />

      <div className="relative min-h-full flex items-end sm:items-center justify-center p-4">
      <div
        className="relative w-full max-w-lg bg-card rounded-3xl shadow-2xl overflow-hidden animate-fade-in border border-border max-h-[92dvh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex-shrink-0 flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-sm"
              style={{ background: logoDoNome.bg }}
            >
              {nome.trim() ? logoDoNome.text : <CreditCard size={18} />}
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground leading-tight">
                {ehConvenio ? 'Editar convênio' : ediMode ? 'Editar cartão' : 'Adicionar cartão'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {ehConvenio ? 'Nome, fechamento e vencimento' : ediMode ? 'Altere os dados do cartão' : 'De banco ou de loja'}
              </p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="min-w-11 min-h-11 flex items-center justify-center rounded-xl hover:bg-muted transition-colors">
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">

          {/* De onde é o cartão — só ajuda a preencher o nome. Sem conta nenhuma
              cadastrada não há o que escolher, e a pergunta nem aparece. */}
          {!ediMode && contasBancarias.length > 0 && (
            <div role="group" aria-labelledby="cartao-origem">
              <p id="cartao-origem" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                De onde é o cartão?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <OpcaoOrigem
                  ativa={!contaId}
                  onClick={() => escolherConta('')}
                  cor="#475569"
                  marca={<Store size={16} aria-hidden />}
                  titulo="Loja ou outro"
                  detalhe="Renner, Havan ou banco sem conta aqui"
                />
                {contasBancarias.map((c) => {
                  const logo = bancoLogo(c.nome);
                  return (
                    <OpcaoOrigem
                      key={c.id}
                      ativa={c.id === contaId}
                      onClick={() => escolherConta(c.id)}
                      cor={logo.bg}
                      marca={logo.text}
                      titulo={c.nome}
                      detalhe={c.tipo}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Nome do cartão */}
          <div>
            <label htmlFor="cartao-nome" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Nome do cartão *
            </label>
            <input
              type="text"
              value={nome}
              onChange={e => setNome(e.target.value)}
              placeholder="Ex: Nubank Platinum ou Renner"
              className="input"
              id="cartao-nome"
              aria-invalid={!!emUso}
              aria-describedby="cartao-nome-ajuda"
            />
            <p id="cartao-nome-ajuda" aria-live="polite"
               className={`text-[11px] mt-1.5 ${emUso ? 'text-red-600 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
              {emUso ? avisoNomeEmUso(emUso) : 'Use o nome do produto (Platinum, Gold, Black) ou o da loja.'}
            </p>
          </div>

          {/* Bandeira */}
          {!ehConvenio && (<>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Bandeira
              <span className="ml-1.5 text-[9px] font-normal normal-case tracking-normal px-1.5 py-0.5 rounded-full bg-muted/60 text-muted-foreground">
                opcional
              </span>
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {BANDEIRAS.map(b => {
                const ativa = bandeira === b;
                const theme = BANDEIRA_THEMES[b];
                return (
                  <button
                    key={b}
                    onClick={() => setBandeira(ativa ? '' : b)}
                    className={`relative flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-all ${
                      ativa
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-muted/30 hover:border-primary/40'
                    }`}
                  >
                    <div
                      className="w-full h-7 rounded-md flex items-center justify-center font-bold text-[10px] tracking-wide"
                      style={{ background: theme.bg, color: theme.fg }}
                    >
                      {b.toUpperCase()}
                    </div>
                    <span className="text-[10px] text-muted-foreground">{b}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Limite + Últimos 4 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                Limite do cartão *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-medium">{simbolo}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={limiteFmt}
                  onChange={handleLimite}
                  className="input pl-10 tabular text-right text-base font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block flex items-center gap-1.5">
                Últimos 4 dígitos
                <span className="text-[9px] font-normal normal-case tracking-normal px-1.5 py-0.5 rounded-full bg-muted/60 text-muted-foreground">
                  opcional
                </span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="••••"
                value={ultimos4}
                onChange={handleUltimos4}
                maxLength={4}
                className="input tabular tracking-widest text-center text-base"
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground leading-relaxed">
                💡 Só pra identificação visual quando você tem mais de um cartão do mesmo banco. Pode deixar em branco.
              </p>
            </div>
          </div>
          </>)}

          {/* Fechamento + Vencimento */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                Dia de fechamento
              </label>
              <select
                value={diaFechamento}
                onChange={e => setDiaFechamento(e.target.value ? parseInt(e.target.value, 10) : '')}
                className="input"
              >
                <option value="">Selecione</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                  <option key={d} value={d}>Dia {d}</option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Dia em que a fatura é fechada.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                Dia de vencimento
              </label>
              <select
                value={diaVencimento}
                onChange={e => setDiaVencimento(e.target.value ? parseInt(e.target.value, 10) : '')}
                className="input"
              >
                <option value="">Selecione</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                  <option key={d} value={d}>Dia {d}</option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Dia em que a fatura precisa ser paga.
              </p>
            </div>
          </div>

          {/* Trocar os dias não mexe nas faturas que já fecharam (migration 250). */}
          {ediMode && !ehDoBanco && !!cartaoExistente?.dia_fechamento && diaFechamento !== '' && (
            diaFechamento !== cartaoExistente.dia_fechamento
            || (diaVencimento !== '' && diaVencimento !== cartaoExistente.dia_vencimento)
          ) && (
            <p role="status" className="text-xs text-muted-foreground leading-relaxed -mt-1">
              As faturas que já fecharam continuam como estavam. Os dias novos valem a partir da fatura aberta.
            </p>
          )}

          {/* Compra no dia do fechamento: em qual fatura? Só cartão manual. */}
          {!ehDoBanco && diaFechamento !== '' && (
            <button type="button" onClick={() => setFechaNaProxima((v) => !v)}
                    role="switch" aria-checked={fechaNaProxima}
                    className={`w-full flex items-start gap-3 p-3.5 rounded-xl text-left transition-colors ${
                      fechaNaProxima ? 'bg-primary/10' : 'bg-muted/40 hover:bg-muted/60'}`}
                    style={{ border: `1px solid ${fechaNaProxima ? 'hsl(var(--primary) / 0.4)' : 'hsl(var(--border))'}`, minHeight: 44 }}>
              <span className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 transition-colors ${
                      fechaNaProxima ? 'bg-primary text-white' : 'bg-card'}`}
                    style={fechaNaProxima ? undefined : { border: '1px solid hsl(var(--border))' }}>
                {fechaNaProxima && <Check size={13} />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  Compra feita no dia do fechamento vai para a próxima fatura
                </span>
                <span className="block text-[11px] text-muted-foreground mt-1 leading-relaxed">
                  É assim no Nubank, no C6, no Mercado Pago e na maioria dos cartões Itaú. Na dúvida,
                  veja no app do banco em qual fatura caiu uma compra feita no dia {diaFechamento}.
                </span>
              </span>
            </button>
          )}

          {/* Erro */}
          {erro && (
            <div className="rounded-xl p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5">
              <AlertCircle size={16} className="text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-red-700 dark:text-red-400 leading-relaxed">{erro}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
          <button onClick={onClose} className="btn-ghost px-4 py-2 text-sm">
            Cancelar
          </button>
          <button
            onClick={handleSalvar}
            disabled={loading}
            className="btn btn-primary px-4 py-2 text-sm gap-2 shadow-glow-sm"
            style={{ background: BRAND }}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {ediMode ? 'Salvar alterações' : 'Salvar cartão'}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}

function OpcaoOrigem({ ativa, onClick, cor, marca, titulo, detalhe }: {
  ativa: boolean; onClick: () => void; cor: string;
  marca: React.ReactNode; titulo: string; detalhe: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativa}
      className={`relative flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all ${
        ativa ? 'border-primary bg-primary/5 shadow-glow-sm' : 'border-border bg-muted/30 hover:border-primary/40'
      }`}
    >
      <span className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
            style={{ background: cor }}>
        {marca}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-foreground truncate">{titulo}</span>
        <span className="block text-[11px] text-muted-foreground">{detalhe}</span>
      </span>
      {ativa && (
        <span className="w-5 h-5 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
          <Check size={12} className="text-white" aria-hidden />
        </span>
      )}
    </button>
  );
}
