'use client';

import { useEffect, useState } from 'react';
import { X, Loader2, AlertCircle, Check, ChevronLeft, Shield } from 'lucide-react';
import { api } from '@/lib/api';
import AutocompleteTicker, { TickerResult } from './AutocompleteTicker';
import { useMoedaBase, useSimboloMoeda } from '@/lib/moeda-base';
import { parseNumeroDigitado, numeroParaCampo } from '@/lib/formato-br';
import { hojeSP } from '@/lib/ciclo-fatura';
import { INDEXADORES, INDEXADOR_DO_TESOURO, TIPOS_COM_INDEXADOR, camposDeRendimento, doIndice, ehPosFixado, indexadorDe, percentualValido, rotuloDaTaxa } from '@/lib/renda-fixa';

const TIPOS = [
  { v: 'Ações',           emoji: '📈', desc: 'Brasileiras e internacionais', autoTicker: true },
  { v: 'FIIs',            emoji: '🏢', desc: 'Fundos imobiliários',          autoTicker: true },
  { v: 'ETFs',            emoji: '🌐', desc: 'Fundos de índice',             autoTicker: true },
  { v: 'Cripto',          emoji: '₿',  desc: 'Bitcoin, Ethereum, etc.',      autoCripto: true },
  { v: 'Tesouro Direto',  emoji: '💵', desc: 'Selic, IPCA+, Prefixado' },
  // ⚠️ CDB e RDB são coisas diferentes e os bancos digitais usam MUITO o RDB —
  // toda caixinha do Nubank é um RDB. Enquanto os dois viravam "CDB" a carteira
  // não tinha como mostrar o que a pessoa de fato tem.
  { v: 'CDB',             emoji: '🏦', desc: 'Certificado de depósito bancário' },
  { v: 'RDB',             emoji: '🐷', desc: 'Recibo de depósito (caixinhas)' },
  { v: 'LCI',             emoji: '🏘️', desc: 'Letra de crédito imobiliário' },
  { v: 'LCA',             emoji: '🌾', desc: 'Letra de crédito do agronegócio' },
  { v: 'LC',              emoji: '🧾', desc: 'Letra de câmbio' },
  { v: 'Debênture',       emoji: '📜', desc: 'Dívida de empresa' },
  { v: 'CRI',             emoji: '🏗️', desc: 'Recebível imobiliário' },
  { v: 'CRA',             emoji: '🚜', desc: 'Recebível do agronegócio' },
  { v: 'COE',             emoji: '🎛️', desc: 'Certificado estruturado' },
  { v: 'Poupança',        emoji: '🐖', desc: 'Caderneta de poupança' },
  { v: 'Renda Fixa',      emoji: '📄', desc: 'Outro papel de renda fixa' },
  { v: 'Fundos',          emoji: '🧺', desc: 'Fundos de investimento' },
  { v: 'Previdência',     emoji: '🏖️', desc: 'PGBL, VGBL' },
  { v: 'Reserva',         emoji: '🛡️', desc: 'Liquidez diária', isReserva: true },
  { v: 'Imóveis',         emoji: '🏠', desc: 'Físicos próprios' },
  { v: 'Negócio',         emoji: '🏪', desc: 'Empresas próprias' },
  { v: 'Caixa',           emoji: '💰', desc: 'Saldo em conta' },
];

const TESOURO_TIPOS = ['Selic', 'IPCA+', 'Prefixado', 'IPCA+ com juros semestrais'];

interface Props {
  phone: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function NovoInvestimentoModal({ phone, onClose, onSuccess }: Props) {
  const moedaBase = useMoedaBase();
  const simbolo = useSimboloMoeda();
  const [step, setStep] = useState<1 | 2>(1);
  const [tipoSel, setTipoSel] = useState<typeof TIPOS[number] | null>(null);

  // Campos comuns
  const [nome,            setNome]            = useState('');
  const [ticker,          setTicker]          = useState('');
  const [quantidade,      setQuantidade]      = useState('');
  const [precoUnitario,   setPrecoUnitario]   = useState('');
  const [valorAportado,   setValorAportado]   = useState('');
  // ⚠️ Dia de São Paulo, nunca `toISOString()`: depois das 21h ele já é amanhã.
  const hoje = hojeSP();
  const [dataCompra,      setDataCompra]      = useState(hoje);
  // "De qual conta saiu o dinheiro" (Melissa, dez/2026). Opcional, como no aporte.
  const [walletId,        setWalletId]        = useState('');
  const [contas,          setContas]          = useState<{ id: string; nome: string; tipo?: string }[]>([]);
  const [avisoPos,        setAvisoPos]        = useState('');
  const [isReserva,       setIsReserva]       = useState(false);

  // Campos específicos
  const [taxaAnual,       setTaxaAnual]       = useState('');
  const [dataVencimento,  setDataVencimento]  = useState('');
  const [indexador,       setIndexador]       = useState<string>('');
  const [pctIndexador,    setPctIndexador]    = useState('');
  const [tesouroTipo,     setTesouroTipo]     = useState('Selic');
  const [tesouroAno,      setTesouroAno]      = useState(String(new Date().getFullYear() + 5));

  const [loading, setLoading] = useState(false);
  const [erro, setErro]       = useState('');
  const [cotacaoInfo, setCotacaoInfo]     = useState<string | null>(null);

  // Contas pro débito — cartão de crédito fora (mesma lista do aporte).
  useEffect(() => {
    if (!phone) return;
    let vivo = true;
    api.wallets.listar(phone)
      .then((ws: { id: string; nome: string; tipo?: string }[]) => { if (vivo) setContas((ws || []).filter((w) => w.tipo !== 'Crédito')); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [phone]);
  const [buscandoCotacao, setBuscandoCotacao] = useState(false);

  function escolherTipo(t: typeof TIPOS[number]) {
    setTipoSel(t);
    setIsReserva(!!t.isReserva);
    if (t.v === 'Tesouro Direto') setNome(`Tesouro ${tesouroTipo} ${tesouroAno}`);
    setStep(2);
  }

  // Preço pro input: 2 casas pra valores >= 1, mais casas pra cripto barata.
  function fmtPrecoInput(v: number): string {
    if (v >= 1) return v.toFixed(2).replace('.', ',');
    return v.toFixed(8).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  }

  // Vírgula OU ponto (lib/formato-br). Valor investido é DINHEIRO; quantidade,
  // preço unitário (cripto tem 8 casas) e taxas não — "0,125" é fração, não 125.
  const numD = (s: string) => parseNumeroDigitado(s);
  const numQ = (s: string) => parseNumeroDigitado(s, { dinheiro: false });

  async function onTickerPick(r: TickerResult) {
    const tk = r.cripto ? (r.id || r.ticker.toLowerCase()) : r.ticker;
    setTicker(tk);
    if (!nome) setNome(r.nome);
    // Busca a cotação atual (já na moeda base do grupo) e preenche o preço.
    setCotacaoInfo(null);
    setBuscandoCotacao(true);
    try {
      const c = await api.investimentos.cotacao(tk, r.cripto ? 'cripto' : 'acao');
      // ⚠️ `precoBase` é o preço NA MOEDA DO GRUPO (migration 168). Backend
      //    antigo não o manda: aí só dá pra usar o `precoBRL` num grupo em real
      //    — num grupo em dólar ele preencheria reais como se fossem dólares.
      const preco = c?.precoBase ?? (moedaBase === 'BRL' ? c?.precoBRL : undefined);
      if (preco) {
        setPrecoUnitario(fmtPrecoInput(preco));
        const q = numQ(quantidade) || 0;
        if (q > 0) setValorAportado(numeroParaCampo(q * preco, 2));
        setCotacaoInfo(
          c.moedaOriginal && c.moedaOriginal !== moedaBase
            ? `Cotação: ${simbolo} ${preco.toFixed(2)} · convertido de ${c.precoOriginal?.toFixed(2)} ${c.moedaOriginal} (câmbio ${(c.taxaBase ?? c.taxa)?.toFixed(2)})`
            : `Cotação atual: ${simbolo} ${fmtPrecoInput(preco)}`
        );
      } else if (c?.motivo === 'falha_temporaria') {
        // ⚠️ DUAS FRASES, NÃO UMA. A de antes servia pros dois casos, e um
        // cliente que selecionou "PETR4.SA" na lista — ou seja, o papel EXISTE
        // e tem cotação — leu "não achei a cotação" como defeito permanente.
        // Medido depois, no mesmo ticker e na mesma conta: voltou R$ 54,16.
        setCotacaoInfo('A busca de cotação falhou agora. Toque no ativo de novo para tentar — ou preencha o preço à mão.');
      } else {
        setCotacaoInfo('Este ativo não tem cotação automática — preencha o preço manualmente.');
      }
    } catch {
      setCotacaoInfo('A busca de cotação falhou agora. Toque no ativo de novo para tentar — ou preencha o preço à mão.');
    } finally {
      setBuscandoCotacao(false);
    }
  }

  function calcValorAportado() {
    const q = numQ(quantidade) || 0;
    const p = numQ(precoUnitario) || 0;
    if (q > 0 && p > 0) setValorAportado(numeroParaCampo(q * p, 2));
  }

  async function handleSalvar() {
    setErro('');
    if (!tipoSel) return;
    if (!nome.trim()) { setErro('Informe o nome.'); return; }
    const valorInicial = numD(valorAportado);
    // Caixinha pode nascer VAZIA (alguns bancos criam antes do 1º aporte). Ação,
    // FII e cripto não: sem dinheiro não há cota.
    const aceitaZero = !(tipoSel.autoTicker || tipoSel.autoCripto);
    if (!(valorInicial > 0) && !(aceitaZero && valorInicial === 0)) {
      setErro(aceitaZero ? 'Informe o valor investido (pode ser 0,00 se começa vazio).' : 'Informe o valor investido (ex.: 1.500,00).');
      return;
    }
    if (walletId && valorInicial > 0 && dataCompra > hoje) { setErro('Para descontar de uma conta, escolha hoje ou uma data que já passou.'); return; }
    if (ehPosFixado(idxEfetivo) && pctIndexador.trim() && !percentualValido(numQ(pctIndexador))) {
      setErro(`Informe quanto ${doIndice(idxEfetivo)} ele rende, entre 10 e 300 (ex.: 100 ou 110).`); return;
    }
    const rend = camposDeRendimento(idxEfetivo, pctIndexador.trim() ? numQ(pctIndexador) : NaN, taxaAnual.trim() ? numQ(taxaAnual) : NaN);

    setLoading(true);
    try {
      const payload: any = {
        phone,
        tipo:           tipoSel.v,
        nome:           nome.trim(),
        ticker:         ticker || null,
        valor_aportado: numD(valorAportado),
        quantidade:     numQ(quantidade) || 1,
        preco_unitario: numQ(precoUnitario) || numD(valorAportado),
        data_compra:    dataCompra,
        is_reserva_emergencia: isReserva,
        // Previdência guarda a taxa que a pessoa informar; renda fixa segue o
        // indexador (lib/renda-fixa.ts): CDI/Selic não têm taxa.
        taxa_anual:     isPrev ? (taxaAnual && Number.isFinite(numQ(taxaAnual)) ? numQ(taxaAnual) : null) : rend.taxa_anual,
        data_vencimento: dataVencimento || null,
        indexador:      rend.indexador,
        percentual_indexador: rend.percentual_indexador,
      };
      if (walletId && valorInicial > 0) payload.wallet_id = walletId;
      const r = await api.investimentos.criar(payload) as { debito?: { erro?: string } | null } | null;
      onSuccess();
      // Salvou, mas a conta não foi descontada: avisa em vez de fechar. Tentar
      // de novo duplicaria o investimento.
      if (r?.debito?.erro) {
        setAvisoPos(`O investimento foi salvo, mas não consegui descontar da conta (${r.debito.erro}). Lance a saída pela aba Transações.`);
        return;
      }
      onClose();
    } catch (e: any) {
      setErro(e.message || 'Erro ao salvar investimento.');
    } finally {
      setLoading(false);
    }
  }

  const isMercado = tipoSel?.autoTicker || tipoSel?.autoCripto;
  const isTesouro = tipoSel?.v === 'Tesouro Direto';
  // Todo papel de renda fixa pergunta como rende (antes só o CDB perguntava).
  const isCDB     = TIPOS_COM_INDEXADOR.includes(tipoSel?.v || '') || !!tipoSel?.isReserva;
  const isPrev    = tipoSel?.v === 'Previdência';
  const isImovel  = tipoSel?.v === 'Imóveis';
  // Como rende: no Tesouro o próprio título diz; nos papéis, a pessoa escolhe.
  const idxEfetivo = isTesouro ? (INDEXADOR_DO_TESOURO[tesouroTipo] || '') : (isCDB ? indexadorDe(indexador) : '');
  const rotuloTaxa = rotuloDaTaxa(idxEfetivo);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full max-w-xl bg-card rounded-3xl shadow-2xl overflow-hidden animate-fade-in border border-border max-h-[90vh] flex flex-col"
           onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3 min-w-0">
            {step === 2 && (
              <button onClick={() => setStep(1)} className="p-1.5 rounded-xl hover:bg-muted transition-colors flex-shrink-0">
                <ChevronLeft size={18} className="text-muted-foreground" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold text-foreground leading-tight">
                {step === 1 ? 'Novo investimento' : `${tipoSel?.emoji} ${tipoSel?.v}`}
              </h2>
              <p className="text-xs text-muted-foreground">
                {step === 1 ? 'Escolha o tipo de ativo' : 'Preencha os detalhes'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-muted transition-colors flex-shrink-0">
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6">

          {step === 1 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TIPOS.map(t => (
                <button
                  key={t.v}
                  onClick={() => escolherTipo(t)}
                  className="flex flex-col items-center text-center gap-2 p-4 rounded-2xl border border-border bg-muted/30 hover:border-primary/40 hover:bg-card transition-all"
                >
                  <span className="text-3xl">{t.emoji}</span>
                  <span className="text-sm font-semibold text-foreground">{t.v}</span>
                  <span className="text-[11px] text-muted-foreground leading-tight">{t.desc}</span>
                </button>
              ))}
            </div>
          )}

          {step === 2 && tipoSel && (
            <div className="space-y-4">

              {/* Mercado: autocomplete */}
              {isMercado && (
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                    Buscar ativo
                  </label>
                  <AutocompleteTicker
                    modo={tipoSel.autoCripto ? 'cripto' : 'acao'}
                    onSelect={onTickerPick}
                  />
                  {buscandoCotacao ? (
                    <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-1.5">
                      <Loader2 size={11} className="animate-spin" /> Buscando cotação…
                    </p>
                  ) : cotacaoInfo ? (
                    <p className="text-[11px] text-primary font-medium mt-1.5">{cotacaoInfo}</p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground mt-1.5">
                      Cotação será preenchida automaticamente via{' '}
                      {tipoSel.autoCripto ? 'CoinGecko' : 'Yahoo Finance'}.
                    </p>
                  )}
                </div>
              )}

              {/* Tesouro: pickers */}
              {isTesouro && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Modalidade</label>
                    <select value={tesouroTipo} onChange={e => { setTesouroTipo(e.target.value); setNome(`Tesouro ${e.target.value} ${tesouroAno}`); }} className="input">
                      {TESOURO_TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Vencimento (ano)</label>
                    <input type="number" value={tesouroAno} onChange={e => { setTesouroAno(e.target.value); setNome(`Tesouro ${tesouroTipo} ${e.target.value}`); }} className="input" />
                  </div>
                </div>
              )}

              {/* Nome (sempre) */}
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                  Nome / descrição *
                </label>
                <input
                  type="text"
                  value={nome}
                  onChange={e => setNome(e.target.value)}
                  placeholder={isImovel ? 'Ex: Apto Vila Olímpia' : 'Nome do ativo'}
                  className="input"
                />
              </div>

              {/* Quantidade + Preço (mercado) */}
              {isMercado && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Quantidade</label>
                    <input type="text" inputMode="decimal" autoComplete="off" value={quantidade} onChange={e => setQuantidade(e.target.value)} onBlur={calcValorAportado} className="input tabular" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Preço médio ({simbolo})</label>
                    <input type="text" inputMode="decimal" autoComplete="off" value={precoUnitario} onChange={e => setPrecoUnitario(e.target.value)} onBlur={calcValorAportado} className="input tabular" />
                  </div>
                </div>
              )}

              {/* Papéis de renda fixa: como rende. ⚠️ CDI/Selic pedem SÓ o
                  percentual — pedir taxa junto fazia quem tem "100% do CDI"
                  digitar 0% e achar que a Sora calculava 0% (Cesar, dez/2026). */}
              {isCDB && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inv-indexador" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Rende por</label>
                    <select id="inv-indexador" value={indexadorDe(indexador)}
                            onChange={e => { setIndexador(e.target.value); if (ehPosFixado(e.target.value) && !pctIndexador.trim()) setPctIndexador('100'); }}
                            className="input">
                      <option value="">—</option>
                      {INDEXADORES.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </div>
                  {ehPosFixado(idxEfetivo) ? (
                    <div>
                      <label htmlFor="inv-pct" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">% {doIndice(idxEfetivo)}</label>
                      <input id="inv-pct" type="text" inputMode="decimal" autoComplete="off" value={pctIndexador} onChange={e => setPctIndexador(e.target.value)} placeholder="100" className="input tabular" />
                    </div>
                  ) : rotuloTaxa ? (
                    <div>
                      <label htmlFor="inv-taxa" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">{rotuloTaxa}</label>
                      <input id="inv-taxa" type="text" inputMode="decimal" autoComplete="off" value={taxaAnual} onChange={e => setTaxaAnual(e.target.value)} className="input tabular" />
                    </div>
                  ) : null}
                </div>
              )}

              {/* Taxa (Tesouro IPCA+/Prefixado e Previdência) e vencimento */}
              {(isTesouro || isCDB || isPrev) && (
                <div className="grid grid-cols-2 gap-3">
                  {(isPrev || (isTesouro && rotuloTaxa)) && (
                    <div>
                      <label htmlFor="inv-taxa2" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">{isPrev ? 'Taxa anual (%)' : rotuloTaxa}</label>
                      <input id="inv-taxa2" type="text" inputMode="decimal" autoComplete="off" value={taxaAnual} onChange={e => setTaxaAnual(e.target.value)} className="input tabular" />
                    </div>
                  )}
                  <div>
                    <label htmlFor="inv-venc" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Vencimento</label>
                    <input id="inv-venc" type="date" value={dataVencimento} onChange={e => setDataVencimento(e.target.value)} className="input" />
                  </div>
                </div>
              )}
              {ehPosFixado(idxEfetivo) && (
                <p className="text-[11px] text-muted-foreground -mt-2 leading-snug">
                  A Sora atualiza o valor sozinha, todo dia útil, pela taxa {idxEfetivo === 'CDI' ? 'do CDI' : 'Selic'} do Banco Central{dataCompra < hoje ? ', já contando desde a data da compra' : ''}. É o valor bruto, antes do imposto de renda.
                </p>
              )}

              {/* Valor + Data (sempre) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Valor aportado ({simbolo}) *</label>
                  <input type="text" inputMode="decimal" autoComplete="off" value={valorAportado} onChange={e => setValorAportado(e.target.value)} className="input tabular text-right font-bold" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">Data da compra</label>
                  <input type="date" value={dataCompra} onChange={e => setDataCompra(e.target.value)} className="input" />
                </div>
              </div>
              {!isMercado && (
                <p className="text-[11px] text-muted-foreground -mt-2 leading-snug">
                  Pode ser 0,00 se a caixinha começa vazia. Os aportes você lança depois.
                </p>
              )}

              {/* De qual conta saiu (opcional) — só faz sentido com dinheiro. */}
              {numD(valorAportado) > 0 && (
                <div>
                  <label htmlFor="novo-inv-conta" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                    Descontar de qual conta <span className="font-medium normal-case tracking-normal text-muted-foreground/70">(opcional)</span>
                  </label>
                  <select id="novo-inv-conta" value={walletId} onChange={e => setWalletId(e.target.value)} className="input">
                    <option value="">Não mexer em nenhuma conta</option>
                    {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                  {walletId && (
                    <p className="text-[11px] text-muted-foreground mt-1.5 leading-snug">
                      A Sora tira o valor do saldo dessa conta e registra a saída nas transações, com a data acima.
                    </p>
                  )}
                </div>
              )}

              {/* Toggle reserva emergencia */}
              {(isCDB || tipoSel.v === 'Caixa') && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-primary/5 border border-primary/15 cursor-pointer">
                  <input type="checkbox" checked={isReserva} onChange={e => setIsReserva(e.target.checked)} className="w-4 h-4 accent-primary" />
                  <Shield size={14} className="text-primary flex-shrink-0" />
                  <span className="text-xs font-semibold text-foreground">Marcar como reserva de emergência</span>
                </label>
              )}

              {avisoPos && (
                <div role="alert" className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-900/60 flex items-start gap-2.5">
                  <AlertCircle size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">{avisoPos}</p>
                </div>
              )}

              {erro && (
                <div className="rounded-xl p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5">
                  <AlertCircle size={16} className="text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-red-700 dark:text-red-400 leading-relaxed">{erro}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {step === 2 && (
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
            {avisoPos ? (
              <button onClick={onClose} className="btn btn-primary px-4 py-2 text-sm">Fechar</button>
            ) : (<>
            <button onClick={onClose} className="btn-ghost px-4 py-2 text-sm">Cancelar</button>
            <button
              onClick={handleSalvar}
              disabled={loading}
              className="btn btn-primary px-4 py-2 text-sm gap-2 shadow-glow-sm"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Adicionar investimento
            </button>
            </>)}
          </div>
        )}
      </div>
    </div>
  );
}
