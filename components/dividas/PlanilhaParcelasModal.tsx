'use client';

// =============================================================================
// Planilha de parcelas do banco (migration 224): importar, conferir, ver.
//
// Pedido (Breno, dez/2026): financiamento com parcela que muda todo mês; o banco
// dá um PDF com todas. Serve pra uma dívida que já existe (`divida`) ou cria uma
// na hora (`divida` null).
//
// ⚠️ Nada é salvo sem passar pela conferência: valor e saldo da dívida passam a
// vir daqui, e um arquivo lido errado só seria percebido meses depois.
// ⚠️ Importar NÃO cria lançamento nenhum: as parcelas já pagas não mexem em
// saldo de conta nem aparecem no extrato.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, AlertCircle, AlertTriangle, FileUp, Check, CheckCircle2, ListChecks, RefreshCw, Trash2, ShieldCheck } from 'lucide-react';
import { api, type ParcelaPlanilha } from '@/lib/api';
import { useConfirmar } from '@/contexts/ConfirmContext';
import { useDinheiro, useMoedaBase, useSimboloMoeda } from '@/lib/moeda-base';
import { valorDasUnidades, textoDasUnidades, unidadesDoValor } from '@/lib/moeda';
import { hojeSP } from '@/lib/vencimento-divida';
import { csvParaLinhas, ehPlanilhaExcel } from '@/lib/importar-tabela';
import { motivoPdfSemLancamentos } from '@/lib/importar-pdf';
import { celulasEmLinhas, lerPlanilhaParcelas, type PlanilhaLida } from '@/lib/planilha-parcelas';

interface Props {
  phone: string;
  /** Dívida que recebe a planilha; null = criar uma nova a partir dela. */
  divida: any | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const dataBR = (iso: string) => String(iso).slice(0, 10).split('-').reverse().join('/');

/** Arquivo → linhas de texto. Lança um Error com a explicação pra pessoa. */
async function linhasDoArquivo(file: File): Promise<string[]> {
  if (file.size > 4 * 1024 * 1024) throw new Error('Arquivo muito grande (máximo de 4 MB).');
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('modo', 'tabela');
    const res = await fetch('/api/importar/pdf', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Não consegui ler este PDF.');
    return Array.isArray(data.linhas) ? data.linhas : [];
  }
  if (ehPlanilhaExcel(file.name)) {
    const { default: readXlsxFile } = await import('read-excel-file/browser');
    const folhas = await readXlsxFile(file);
    return folhas.map((f) => celulasEmLinhas(f.data as unknown as unknown[][]))
      .sort((a, b) => b.length - a.length)[0] || [];
  }
  if (/\.(csv|txt)$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    let texto: string;
    // Excel em português salva CSV em Windows-1252; o resto, em UTF-8.
    try { texto = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch { texto = new TextDecoder('windows-1252').decode(buf); }
    return celulasEmLinhas(csvParaLinhas(texto));
  }
  throw new Error('Escolha um arquivo PDF, Excel (.xlsx) ou CSV.');
}

export default function PlanilhaParcelasModal({ phone, divida, onClose, onSuccess }: Props) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const simbolo = useSimboloMoeda();
  const moeda = useMoedaBase();
  const confirmar = useConfirmar();
  const temPlanilha = !!divida?.cronograma_em;

  const [etapa, setEtapa] = useState<'lista' | 'arquivo' | 'conferir'>(temPlanilha ? 'lista' : 'arquivo');
  const [salvas, setSalvas] = useState<ParcelaPlanilha[] | null>(null);
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [arquivo, setArquivo] = useState('');
  const [lida, setLida] = useState<PlanilhaLida | null>(null);
  const [pagasTxt, setPagasTxt] = useState('0');
  // Só ao criar a dívida a partir da planilha.
  const [titulo, setTitulo] = useState('');
  const [credor, setCredor] = useState('');
  const [totalRaw, setTotalRaw] = useState('');
  // Se a planilha falhar depois de a dívida nascer, tentar de novo não cria outra.
  const criadaRef = useRef<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const proximaRef = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    if (etapa !== 'lista' || salvas || !divida) return;
    let vivo = true;
    api.dividas.cronograma(divida.id)
      .then((r) => { if (vivo) setSalvas(r.parcelas || []); })
      .catch((e: any) => { if (vivo) { setErro(e.message || 'Não consegui carregar as parcelas.'); setSalvas([]); } });
    return () => { vivo = false; };
  }, [etapa, salvas, divida]);

  // A lista abre na próxima parcela, não na de 2019.
  useEffect(() => {
    if (etapa === 'lista' && salvas?.length) proximaRef.current?.scrollIntoView({ block: 'center' });
  }, [etapa, salvas]);

  const parcelas: ParcelaPlanilha[] = useMemo(
    () => (etapa === 'lista' ? salvas || [] : lida?.parcelas || [])
      .map((p) => ({ numero: Number(p.numero), vencimento: p.vencimento, valor: Number(p.valor), saldo: p.saldo == null ? null : Number(p.saldo) })),
    [etapa, salvas, lida],
  );
  const total = parcelas[parcelas.length - 1]?.numero || 0;
  const pagas = etapa === 'lista' ? Number(divida?.parcelas_pagas) || 0 : parseInt(pagasTxt || '0', 10) || 0;
  const proxima = parcelas.find((p) => p.numero > pagas && p.valor > 0) || null;
  const atual = [...parcelas].reverse().find((p) => p.numero <= pagas) || null;
  // Na conferência: as vizinhas da próxima e a última, que é o que se compara com o arquivo.
  const amostra = useMemo(() => {
    const i = parcelas.findIndex((p) => p.numero > pagas);
    const base = i < 0 ? parcelas.length : i;
    const l = parcelas.slice(Math.max(0, base - 2), base + 4);
    const fim = parcelas[parcelas.length - 1];
    return fim && !l.includes(fim) ? [...l, fim] : l;
  }, [parcelas, pagas]);

  async function escolher(file: File) {
    setErro(''); setLendo(true); setArquivo(file.name);
    try {
      const linhas = await linhasDoArquivo(file);
      const r = lerPlanilhaParcelas(linhas, hojeSP());
      if (!r) {
        throw new Error(motivoPdfSemLancamentos(linhas) === 'sem_texto'
          ? 'Este arquivo não tem texto para ler: parece uma imagem escaneada. Baixe o PDF original no app ou no site do banco.'
          : 'Não encontrei a lista de parcelas neste arquivo. Ele precisa ter, em cada linha, o número da parcela, o vencimento e o valor.');
      }
      setLida(r);
      setPagasTxt(String(r.pagas));
      if (!divida && r.valorContrato && !totalRaw) setTotalRaw(String(unidadesDoValor(r.valorContrato, moeda)));
      setEtapa('conferir');
    } catch (e: any) {
      setErro(e.message || 'Não consegui ler este arquivo.');
    } finally { setLendo(false); }
  }

  async function salvar() {
    if (!lida) return;
    setErro('');
    if (pagas > total) { setErro(`São ${total} parcelas no arquivo. Confira quantas já foram pagas.`); return; }
    const valorTotal = valorDasUnidades(parseInt(totalRaw || '0', 10), moeda);
    if (!divida && !titulo.trim()) { setErro('Dê um nome para a dívida.'); return; }
    if (!divida && !(valorTotal > 0)) { setErro('Informe o valor do contrato.'); return; }
    setSalvando(true);
    try {
      let id: string | null = divida?.id || criadaRef.current;
      if (!id) {
        // Um mês antes da 1ª parcela: a regra do vencimento pula a parcela que
        // cairia no próprio mês da contratação.
        const ini = new Date(`${lida.parcelas[0].vencimento}T12:00:00Z`);
        ini.setUTCDate(ini.getUTCDate() - 31);
        const nova = await api.dividas.criar({
          phone, titulo: titulo.trim(), credor: credor.trim() || undefined, tipo: 'financiamento',
          valor_total: valorTotal, valor_parcela: proxima?.valor || lida.parcelas[0].valor,
          parcelas_total: total, parcelas_pagas: pagas, data_inicio: ini.toISOString().slice(0, 10),
        });
        id = criadaRef.current = nova.id as string;
      }
      await api.dividas.salvarCronograma(id, { phone, parcelas, parcelas_pagas: pagas, taxa_juros: lida.taxaMensal });
      onSuccess(divida ? `✓ ${parcelas.length} parcelas importadas.` : '✓ Dívida criada com as parcelas do banco.');
      onClose();
    } catch (e: any) {
      setErro(e.message || 'Não consegui salvar as parcelas.');
    } finally { setSalvando(false); }
  }

  async function remover() {
    const ok = await confirmar({
      titulo: 'Tirar a planilha?',
      mensagem: 'A dívida continua com o valor, o saldo e as parcelas pagas de hoje. Só a lista de parcelas do banco sai.',
      confirmar: 'Tirar planilha',
      perigo: true,
    });
    if (!ok) return;
    setErro(''); setSalvando(true);
    try {
      await api.dividas.removerCronograma(divida.id, phone);
      onSuccess('✓ Planilha removida.');
      onClose();
    } catch (e: any) { setErro(e.message || 'Não consegui tirar a planilha.'); }
    finally { setSalvando(false); }
  }

  if (typeof document === 'undefined') return null;

  const linha = (p: ParcelaPlanilha) => {
    const paga = p.numero <= pagas;
    const ehProxima = p === proxima;
    return (
      <tr key={p.numero} ref={ehProxima ? proximaRef : undefined}
          className={ehProxima ? 'bg-primary/10' : ''}>
        <td className="py-2 pl-3 pr-1 tabular text-foreground font-semibold whitespace-nowrap">
          <span className="inline-flex items-center gap-1">
            {p.numero}
            {paga && <Check size={12} className="text-green-600 dark:text-green-400" aria-label="paga" />}
          </span>
        </td>
        <td className="py-2 px-1 tabular text-muted-foreground whitespace-nowrap">{dataBR(p.vencimento)}</td>
        <td className={`py-2 px-1 tabular text-right whitespace-nowrap ${paga ? 'text-muted-foreground' : 'text-foreground font-semibold'}`}>{fmt(p.valor)}</td>
        <td className="py-2 pl-1 pr-3 tabular text-right text-muted-foreground whitespace-nowrap">{p.saldo == null ? '–' : fmt(p.saldo)}</td>
      </tr>
    );
  };
  const tabela = (linhas: ParcelaPlanilha[]) => (
    <table className="w-full text-[11px] sm:text-xs">
      <thead className="sticky top-0 bg-card z-10">
        <tr className="text-[10px] text-muted-foreground text-left">
          <th className="py-2 pl-3 pr-1 font-semibold">Nº</th>
          <th className="py-2 px-1 font-semibold">Vencimento</th>
          <th className="py-2 px-1 font-semibold text-right">Parcela</th>
          <th className="py-2 pl-1 pr-3 font-semibold text-right">Saldo depois</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">{linhas.map(linha)}</tbody>
    </table>
  );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div role="dialog" aria-modal="true" aria-label="Parcelas do banco"
           className="relative w-full max-w-lg bg-card rounded-3xl shadow-2xl overflow-hidden animate-fade-in border border-border max-h-[92dvh] flex flex-col"
           onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 bg-primary/15">
              <ListChecks size={20} className="text-primary" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-foreground leading-tight">
                {etapa === 'lista' ? 'Parcelas do banco' : etapa === 'conferir' ? 'Confira as parcelas' : 'Importar parcelas do banco'}
              </h2>
              <p className="text-xs text-muted-foreground truncate">
                {divida ? divida.titulo : etapa === 'conferir' ? arquivo : 'Para financiamento com parcela que muda todo mês'}
              </p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="p-2 rounded-xl hover:bg-muted transition-colors flex-shrink-0">
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>

        <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${etapa === 'lista' ? '' : 'p-6 space-y-5'}`}>
          {/* ── A lista salva ── */}
          {etapa === 'lista' && (salvas === null
            ? <div className="p-10 flex justify-center"><Loader2 size={20} className="animate-spin text-muted-foreground" /></div>
            : parcelas.length ? tabela(parcelas)
            : !erro && <p className="p-6 text-sm text-muted-foreground">Nenhuma parcela encontrada. Importe o arquivo de novo.</p>)}

          {/* ── Escolher o arquivo ── */}
          {etapa === 'arquivo' && (
            <>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Baixe no app ou no site do banco o arquivo com a lista de parcelas do seu contrato. No Itaú ele se chama
                {' '}<strong className="text-foreground">Demonstrativo Descritivo de Crédito (DDC)</strong>.
              </p>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={lendo}
                      className="w-full rounded-2xl p-8 flex flex-col items-center gap-2 bg-muted/30 hover:bg-muted/50 transition-colors text-muted-foreground"
                      style={{ border: '1px dashed hsl(var(--border))' }}>
                {lendo ? <Loader2 size={24} className="animate-spin" /> : <FileUp size={24} />}
                <span className="text-sm font-semibold text-foreground">{lendo ? 'Lendo as parcelas…' : 'Escolher arquivo'}</span>
                <span className="text-[11px]">PDF, Excel (.xlsx) ou CSV, até 4 MB</span>
              </button>
              <ul className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                <li className="flex gap-2"><CheckCircle2 size={14} className="text-primary flex-shrink-0 mt-px" /> A cada pagamento registrado, o valor da próxima parcela e o saldo devedor seguem a lista do banco.</li>
                <li className="flex gap-2"><CheckCircle2 size={14} className="text-primary flex-shrink-0 mt-px" /> As parcelas já pagas não viram lançamento nem mexem no saldo das suas contas.</li>
                <li className="flex gap-2"><ShieldCheck size={14} className="text-primary flex-shrink-0 mt-px" /> A Sora guarda só número, vencimento, valor e saldo. Nome, CPF e contrato não são salvos.</li>
              </ul>
            </>
          )}

          {/* ── Conferir antes de salvar ── */}
          {etapa === 'conferir' && lida && (
            <>
              {(lida.deduzido || lida.avisos.length > 0) && (
                <div role="status" className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex gap-2 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-px" />
                  <div className="space-y-1">
                    {lida.deduzido && <p>Ainda não conheço o formato deste arquivo. Compare os valores abaixo com ele antes de salvar.</p>}
                    {lida.avisos.map((a) => <p key={a}>{a}</p>)}
                  </div>
                </div>
              )}

              {!divida && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="pl-titulo" className="text-xs font-semibold text-foreground mb-1.5 block">Nome da dívida</label>
                    <input id="pl-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80}
                           placeholder="Ex.: Financiamento do apartamento" className="input" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="pl-credor" className="text-xs font-semibold text-foreground mb-1.5 block">Banco</label>
                      <input id="pl-credor" value={credor} onChange={(e) => setCredor(e.target.value)} maxLength={60} placeholder="Opcional" className="input" />
                    </div>
                    <div>
                      <label htmlFor="pl-total" className="text-xs font-semibold text-foreground mb-1.5 block">Valor do contrato</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-medium">{simbolo}</span>
                        <input id="pl-total" inputMode="numeric" value={totalRaw ? textoDasUnidades(parseInt(totalRaw, 10), moeda) : ''}
                               onChange={(e) => setTotalRaw(e.target.value.replace(/\D/g, ''))} className="input pl-9 tabular text-right" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="pl-pagas" className="text-xs font-semibold text-foreground mb-1.5 block">Parcelas já pagas</label>
                <div className="flex items-center gap-3">
                  <input id="pl-pagas" inputMode="numeric" value={pagasTxt}
                         onChange={(e) => setPagasTxt(e.target.value.replace(/\D/g, '').slice(0, 3))}
                         className="input tabular text-center" style={{ width: '5.5rem' }} />
                  <span className="text-sm text-muted-foreground">de <strong className="text-foreground tabular">{total}</strong></span>
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground leading-snug">
                  {lida.pagasDoArquivo ? 'Segundo o arquivo do banco. ' : 'Calculado pelas datas de vencimento. '}
                  Pagou alguma depois que o arquivo foi gerado? Corrija aqui.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl p-3 bg-muted/40">
                  <p className="text-[11px] text-muted-foreground">Próxima parcela</p>
                  <p className="text-base font-bold text-foreground tabular mt-0.5">{proxima ? fmt(proxima.valor) : 'Nenhuma'}</p>
                  {proxima && <p className="text-[11px] text-muted-foreground tabular">nº {proxima.numero}, {dataBR(proxima.vencimento)}</p>}
                </div>
                <div className="rounded-xl p-3 bg-muted/40">
                  <p className="text-[11px] text-muted-foreground">Saldo devedor</p>
                  <p className="text-base font-bold text-foreground tabular mt-0.5">{atual?.saldo != null ? fmt(atual.saldo) : 'Não muda'}</p>
                  {atual?.saldo != null && <p className="text-[11px] text-muted-foreground">depois da parcela {atual.numero}</p>}
                </div>
              </div>

              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid hsl(var(--border) / 0.6)' }}>
                {tabela(amostra)}
                <p className="px-3 py-2 text-[11px] text-muted-foreground bg-muted/30">
                  Amostra de {parcelas.length} parcelas lidas. Depois de salvar você vê a lista inteira.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-6 py-4 border-t border-border shrink-0 space-y-3">
          {erro && (
            <p role="alert" className="flex gap-2 text-xs text-red-600 dark:text-red-400 leading-relaxed">
              <AlertCircle size={14} className="flex-shrink-0 mt-px" /> {erro}
            </p>
          )}
          {etapa === 'lista' && (
            <>
              <p className="text-[11px] text-muted-foreground leading-snug">
                O banco pode corrigir os valores com o tempo. Quando isso acontecer, importe o arquivo atualizado.
              </p>
              <div className="flex gap-2">
                <button onClick={() => { setErro(''); setEtapa('arquivo'); }} disabled={salvando}
                        className="btn btn-primary flex-1 py-2.5 text-sm gap-2"><RefreshCw size={14} /> Atualizar lista</button>
                <button onClick={remover} disabled={salvando}
                        className="btn-ghost px-4 py-2.5 text-sm gap-2 inline-flex items-center text-red-600 dark:text-red-400">
                  {salvando ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Tirar
                </button>
              </div>
            </>
          )}
          {etapa === 'arquivo' && (
            <button onClick={temPlanilha ? () => { setErro(''); setEtapa('lista'); } : onClose} className="btn-ghost w-full py-2.5 text-sm">
              {temPlanilha ? 'Voltar' : 'Cancelar'}
            </button>
          )}
          {etapa === 'conferir' && (
            <div className="flex gap-2">
              <button onClick={() => { setErro(''); setEtapa('arquivo'); }} disabled={salvando} className="btn-ghost px-4 py-2.5 text-sm">Outro arquivo</button>
              <button onClick={salvar} disabled={salvando} className="btn btn-primary flex-1 py-2.5 text-sm gap-2">
                {salvando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Salvar parcelas
              </button>
            </div>
          )}
        </div>
        <input ref={fileRef} type="file" hidden accept=".pdf,.xlsx,.csv,application/pdf"
               onChange={(e) => { const f = e.target.files?.[0]; if (f) escolher(f); e.target.value = ''; }} />
      </div>
    </div>,
    document.body,
  );
}
