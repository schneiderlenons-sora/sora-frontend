'use client';

import { useRef, useState, useEffect } from 'react';
import { X, Loader2, AlertCircle, Check, Flag, Upload, Camera, Trash2, Plus, ListChecks } from 'lucide-react';
import { api } from '@/lib/api';
import { useSimboloMoeda, useMoedaBase } from '@/lib/moeda-base';
import { valorDasUnidades, textoDasUnidades, unidadesDoValor } from '@/lib/moeda';

const ICONES = ['🎯','🏠','🚗','✈️','💍','🎓','💼','👶','🐶','💻','📚','🛒','🎮','💎','🎁','🪙'];
const CORES  = [
  { hex: 'hsl(var(--primary))', label: 'Verde'    },
  { hex: '#3b82f6', label: 'Azul'     },
  { hex: '#8b5cf6', label: 'Roxo'     },
  { hex: '#ec4899', label: 'Rosa'     },
  { hex: '#ef4444', label: 'Vermelho' },
  { hex: '#f59e0b', label: 'Amarelo'  },
  { hex: '#06b6d4', label: 'Ciano'    },
  { hex: '#22c55e', label: 'Esmeralda'},
];

// Redimensiona imagem pra dataURL ~800px (banner do card)
async function redimensionar(file: File, max = 1200, q = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const escala = Math.min(max / img.width, max / img.height, 1);
        c.width  = Math.round(img.width  * escala);
        c.height = Math.round(img.height * escala);
        const ctx = c.getContext('2d');
        if (!ctx) return reject(new Error('Canvas indisponível'));
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', q));
      };
      img.onerror = () => reject(new Error('Imagem inválida'));
      img.src = r.result as string;
    };
    r.onerror = () => reject(new Error('Erro ao ler arquivo'));
    r.readAsDataURL(file);
  });
}

interface Props {
  phone: string;
  edicao?: any | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function NovaMetaModal({ phone, edicao, onClose, onSuccess }: Props) {
  const simbolo = useSimboloMoeda();
  const moeda = useMoedaBase();
  const ediMode = !!edicao;

  const [titulo,        setTitulo]        = useState(edicao?.titulo || '');
  const [descricao,     setDescricao]     = useState(edicao?.descricao || '');
  const [valorObjRaw,   setValorObjRaw]   = useState(
    edicao?.valor_objetivo ? String(unidadesDoValor(edicao.valor_objetivo, moeda)) : ''
  );
  const [valorAtualRaw, setValorAtualRaw] = useState(
    edicao?.valor_atual ? String(unidadesDoValor(edicao.valor_atual, moeda)) : ''
  );
  const [dataAlvo,      setDataAlvo]      = useState(edicao?.data_alvo || '');
  const [imagem,        setImagem]        = useState<string | null>(edicao?.imagem_url || null);
  const [cor,           setCor]           = useState(edicao?.cor || 'hsl(var(--primary))');
  const [icone,         setIcone]         = useState(edicao?.icone || '🎯');

  // Itens do orçamento (migration 235): "Viagem: hospedagem, refeições, lazer".
  // Com itens, o valor da meta é a SOMA — o backend recalcula ao gravar
  // (services/itensMeta.js); aqui é só a prévia. `raw` = unidades da moeda
  // (centavos), no mesmo formato do campo "Meta".
  const [itens, setItens] = useState<{ id: string; nome: string; raw: string }[]>(
    () => (Array.isArray(edicao?.itens) ? (edicao.itens as { id: string; nome: string; valor: number }[]) : []).map((i) => ({
      id: String(i.id), nome: String(i.nome || ''), raw: i.valor ? String(unidadesDoValor(Number(i.valor), moeda)) : '',
    })),
  );
  const tinhaItens = Array.isArray(edicao?.itens) && edicao.itens.length > 0;
  const totalItens = itens.reduce((s, i) => s + (parseInt(i.raw || '0', 10) || 0), 0);
  const usaItens = totalItens > 0;
  const novoItem = () => setItens((xs) => [...xs, { id: `i${Date.now().toString(36)}${xs.length}`, nome: '', raw: '' }]);
  const mudarItem = (id: string, m: Partial<{ nome: string; raw: string }>) =>
    setItens((xs) => xs.map((x) => (x.id === id ? { ...x, ...m } : x)));

  const [uploading, setUploading] = useState(false);
  const [loading,   setLoading]   = useState(false);
  const [erro,      setErro]      = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function fmtBR(raw: string) {
    return textoDasUnidades(raw ? parseInt(raw, 10) : 0, moeda);
  }

  async function handleFile(file: File) {
    if (file.size > 8 * 1024 * 1024) { setErro('Imagem muito grande (máx. 8 MB).'); return; }
    setUploading(true);
    try {
      const url = await redimensionar(file);
      setImagem(url);
    } catch (e: any) {
      setErro(e.message || 'Erro ao processar imagem.');
    } finally {
      setUploading(false);
    }
  }

  async function salvar() {
    setErro('');
    if (!titulo.trim()) { setErro('Dê um nome pra meta.'); return; }
    const semNome = itens.findIndex((i) => !i.nome.trim() && parseInt(i.raw || '0', 10) > 0);
    if (semNome >= 0) { setErro(`Dê um nome ao item ${semNome + 1} do orçamento.`); return; }
    if (!usaItens && (!valorObjRaw || valorObjRaw === '0')) { setErro('Informe o valor objetivo ou some os itens do orçamento.'); return; }
    setLoading(true);
    try {
      const itensLimpos = itens.filter((i) => i.nome.trim())
        .map((i) => ({ id: i.id, nome: i.nome.trim(), valor: valorDasUnidades(parseInt(i.raw || '0', 10) || 0, moeda) }));
      const payload = {
        titulo: titulo.trim(),
        descricao: descricao.trim() || undefined,
        valor_objetivo: valorDasUnidades(usaItens ? totalItens : parseInt(valorObjRaw, 10), moeda),
        // Só manda a lista quando há itens (ou havia, pra poder limpar):
        // meta sem itens não depende da migration 235.
        ...(itensLimpos.length || tinhaItens ? { itens: itensLimpos } : {}),
        valor_atual:    valorDasUnidades(parseInt(valorAtualRaw || '0', 10), moeda),
        data_alvo:      dataAlvo || null,
        imagem_url:     imagem || null,
        cor, icone,
      };
      if (ediMode) {
        await api.metas.editar(edicao.id, { ...payload, phone });
      } else {
        await api.metas.criar({ phone, ...payload });
      }
      onSuccess();
      onClose();
    } catch (e: any) {
      setErro(e.message || 'Erro ao salvar meta.');
    } finally {
      setLoading(false);
    }
  }

  const corPreview = cor;
  const valorObjPreview = valorDasUnidades(usaItens ? totalItens : parseFloat(valorObjRaw || '0'), moeda);
  const valorAtualPreview = valorDasUnidades(parseFloat(valorAtualRaw || '0'), moeda);
  const pctPreview = valorObjPreview > 0 ? Math.min((valorAtualPreview / valorObjPreview) * 100, 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      <div
        className="relative w-full max-w-lg bg-card rounded-3xl shadow-2xl overflow-hidden animate-fade-in border border-border max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-xl flex-shrink-0 transition-all"
              style={{ background: `color-mix(in srgb, ${corPreview} 13%, transparent)`, color: corPreview }}
            >
              {icone}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-foreground leading-tight">
                {ediMode ? 'Editar meta' : 'Nova meta'}
              </h2>
              <p className="text-xs text-muted-foreground truncate">
                Defina um objetivo financeiro com prazo
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">

          {/* Banner de foto */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Imagem da meta
            </label>
            <div className="relative rounded-2xl overflow-hidden border border-border group" style={{ aspectRatio: '16/7' }}>
              {imagem ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imagem} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <div className="absolute top-2 right-2 flex gap-1">
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="p-1.5 rounded-lg bg-card/80 backdrop-blur-sm hover:bg-card transition-colors"
                      title="Trocar"
                    >
                      <Camera size={13} className="text-foreground" />
                    </button>
                    <button
                      onClick={() => setImagem(null)}
                      className="p-1.5 rounded-lg bg-card/80 backdrop-blur-sm hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      title="Remover"
                    >
                      <Trash2 size={13} className="text-red-500" />
                    </button>
                  </div>
                </>
              ) : (
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted/30 hover:bg-muted/50 transition-colors text-muted-foreground"
                >
                  {uploading ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}
                  <span className="text-xs font-semibold">
                    {uploading ? 'Enviando...' : 'Adicionar imagem (opcional)'}
                  </span>
                  <span className="text-[10px]">JPG / PNG até 8MB · 16:7</span>
                </button>
              )}
              <input
                ref={fileRef} type="file" accept="image/*" hidden
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }}
              />
            </div>
          </div>

          {/* Título */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Nome da meta *
            </label>
            <input
              value={titulo}
              onChange={e => setTitulo(e.target.value)}
              placeholder='Ex: "Casa dos Sonhos", "Viagem Suíça"'
              className="input"
              autoFocus
              maxLength={50}
            />
          </div>

          {/* Descrição */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Descrição <span className="text-muted-foreground/60 normal-case font-normal">(opcional)</span>
            </label>
            <input
              value={descricao}
              onChange={e => setDescricao(e.target.value)}
              placeholder="Pra te lembrar por que essa meta importa"
              className="input"
              maxLength={120}
            />
          </div>

          {/* Valor objetivo + atual */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                Meta *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-medium">{simbolo}</span>
                <input
                  inputMode="numeric"
                  value={usaItens ? fmtBR(String(totalItens)) : fmtBR(valorObjRaw)}
                  onChange={e => setValorObjRaw(e.target.value.replace(/\D/g, ''))}
                  readOnly={usaItens}
                  aria-describedby={usaItens ? 'meta-soma-itens' : undefined}
                  className={`input pl-9 tabular text-right font-bold ${usaItens ? 'bg-muted/40 cursor-not-allowed' : ''}`}
                />
              </div>
              {usaItens && <p id="meta-soma-itens" className="text-[11px] text-muted-foreground mt-1">Soma dos itens abaixo</p>}
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                Já tenho
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-medium">{simbolo}</span>
                <input
                  inputMode="numeric"
                  value={fmtBR(valorAtualRaw)}
                  onChange={e => setValorAtualRaw(e.target.value.replace(/\D/g, ''))}
                  className="input pl-9 tabular text-right"
                />
              </div>
            </div>
          </div>

          {/* Itens do orçamento */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ListChecks size={13} /> Itens do orçamento <span className="text-muted-foreground/60 normal-case font-normal">(opcional)</span>
              </label>
            </div>
            {itens.length === 0 ? (
              <p className="text-xs text-muted-foreground leading-relaxed mb-2.5">
                Divida a meta em partes, como hospedagem, refeições e lazer. O valor da meta vira a soma delas.
              </p>
            ) : (
              <ul className="space-y-2 mb-2.5">
                {itens.map((it, n) => (
                  // No celular o nome ganha a linha inteira (lado a lado, aos 340px, sobravam 70px).
                  <li key={it.id} className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-xl bg-muted/30 p-2 sm:p-0 sm:bg-transparent">
                    <input value={it.nome} onChange={(e) => mudarItem(it.id, { nome: e.target.value })}
                           placeholder={['Ex.: Hospedagem', 'Ex.: Refeições', 'Ex.: Lazer'][n] || 'Nome do item'}
                           aria-label={`Nome do item ${n + 1}`} maxLength={40} className="input basis-full sm:basis-auto sm:flex-1 min-w-0" />
                    <div className="relative flex-1 sm:flex-none sm:w-36 min-w-0">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-medium pointer-events-none">{simbolo}</span>
                      <input inputMode="numeric" value={it.raw ? fmtBR(it.raw) : ''} placeholder={fmtBR('0')}
                             onChange={(e) => mudarItem(it.id, { raw: e.target.value.replace(/\D/g, '') })}
                             aria-label={`Valor do item ${n + 1}`} className="input pl-9 tabular text-right" />
                    </div>
                    <button type="button" onClick={() => setItens((xs) => xs.filter((x) => x.id !== it.id))}
                            aria-label={`Remover item ${n + 1}`}
                            className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors">
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {itens.length < 20 && (
              <button type="button" onClick={novoItem}
                      className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors flex items-center justify-center gap-2"
                      style={{ border: '1.5px dashed hsl(var(--border))' }}>
                <Plus size={15} /> Adicionar item
              </button>
            )}
            {usaItens && (
              <div className="flex items-center justify-between mt-3 px-1">
                <span className="text-sm font-semibold text-foreground">Orçamento geral</span>
                <span className="text-base font-bold text-foreground tabular">{simbolo} {fmtBR(String(totalItens))}</span>
              </div>
            )}
          </div>

          {/* Preview de progresso */}
          {valorObjPreview > 0 && (
            <div className="rounded-xl p-3 bg-muted/30 border border-border/60">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-muted-foreground">Progresso inicial</span>
                <span className="font-bold tabular" style={{ color: corPreview }}>{pctPreview.toFixed(1)}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500"
                     style={{ width: `${pctPreview}%`, background: `linear-gradient(90deg, ${corPreview}, color-mix(in srgb, ${corPreview} 67%, transparent))` }} />
              </div>
            </div>
          )}

          {/* Data alvo */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Quando você quer conquistar?
            </label>
            <input
              type="date"
              value={dataAlvo}
              onChange={e => setDataAlvo(e.target.value)}
              min={new Date().toISOString().slice(0, 10)}
              className="input"
            />
          </div>

          {/* Ícone */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Ícone
            </label>
            <div className="grid grid-cols-8 gap-1.5 p-2 rounded-xl bg-muted/30 border border-border">
              {ICONES.map(e => (
                <button key={e} onClick={() => setIcone(e)}
                  className={`aspect-square rounded-lg flex items-center justify-center text-lg transition-all ${
                    icone === e ? 'bg-primary/15 ring-2 ring-primary/40 scale-110' : 'hover:bg-card'
                  }`}>{e}</button>
              ))}
            </div>
          </div>

          {/* Cor */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
              Cor da meta
            </label>
            <div className="flex flex-wrap gap-2">
              {CORES.map(c => (
                <button key={c.hex} onClick={() => setCor(c.hex)} title={c.label}
                  className={`relative w-9 h-9 rounded-full transition-all ${
                    cor === c.hex ? 'ring-2 ring-offset-2 ring-offset-card scale-110' : 'hover:scale-110'
                  }`}
                  style={{ background: c.hex, ...(cor === c.hex ? { '--tw-ring-color': c.hex } : {}) } as any}>
                  {cor === c.hex && <Check size={14} className="text-white absolute inset-0 m-auto" />}
                </button>
              ))}
            </div>
          </div>

          {erro && (
            <div className="rounded-xl p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5">
              <AlertCircle size={16} className="text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-red-700 dark:text-red-400 leading-relaxed">{erro}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
          <button onClick={onClose} className="btn-ghost px-4 py-2 text-sm">Cancelar</button>
          <button
            onClick={salvar}
            disabled={loading}
            className="btn btn-primary px-4 py-2 text-sm gap-2 shadow-glow-sm"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {ediMode ? 'Salvar alterações' : 'Criar meta'}
          </button>
        </div>
      </div>
    </div>
  );
}
