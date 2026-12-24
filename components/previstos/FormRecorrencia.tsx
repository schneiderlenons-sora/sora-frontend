'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Check, Loader2, Repeat, CircleDashed, Bell, BellOff, CalendarDays, Pencil, PiggyBank, Minus,
} from 'lucide-react';
import useSWR, { mutate as mutateGlobal } from 'swr';
import { chave } from '@/lib/chaves-swr';
import { contaFixaRepetida } from '@/lib/conta-fixa-repetida';
import { api, type ModoLancamentoFixo } from '@/lib/api';
import { nomeCategoria } from '@/lib/categorias';
import { normalizarMoeda, ehEstrangeira, MOEDAS, formatarMoeda, valorDasUnidades, textoDasUnidades, unidadesDoValor, taxaParaBase } from '@/lib/moeda';
import {
  calcularDataFim, hojeSP, ancoraDoIntervalo, somarDias, intervaloValido, type Frequencia,
} from '@/lib/frequencia-recorrencia';
import { primeiroLancamentoAutomatico, horaSP, frasesDoPrimeiroLancamento } from '@/lib/primeiro-lancamento';
import Link from 'next/link';
import { criarPrevistoUnico } from '@/lib/previsto-unico';
import { categorizarDescricao, ajustarPorDirecao } from '@/lib/categorizar';
import { useDinheiro, useMoedaBase } from '@/lib/moeda-base';
import CamposDivisao, { DIVISAO_VAZIA, valorDoEstado, type EstadoDivisao } from '@/components/divisao/CamposDivisao';
import { pedidoDoFormulario, type DivisaoPedido } from '@/lib/divisao';
import { useAvisar } from '@/contexts/ConfirmContext';

/**
 * Formulário de conta fixa — frequência, duração e antecedência do aviso.
 *
 * ⚠️ É FOLHA ÚNICA, usada pela aba Previstos E pela seção da aba Transações.
 * Nasceu de um `AddForm` que morava dentro do `GastosFixosSection`; deixar uma
 * cópia lá e outra aqui garantiria divergência no primeiro ajuste — e um
 * formulário que salva campos diferentes conforme a tela de onde foi aberto é
 * um bug que ninguém reporta, só sente.
 *
 * ⚠️ `createPortal` PARA O BODY, não negociável: os cards do painel usam
 * `backdrop-blur`, e um ancestral com `backdrop-filter` vira o containing block
 * de `position: fixed` — o sheet ficaria preso e ATRÁS do card. z-index não
 * resolve. (Memória `feedback-modal-portal-backdrop-blur`.)
 *
 * Sheet por baixo no celular e diálogo centrado no desktop: a mão alcança o
 * rodapé no telefone, e é lá que fica a ação principal.
 */

const BRAND = 'hsl(var(--primary))';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const DIAS_SEMANA = [
  { id: 0, curto: 'D', nome: 'domingo' },
  { id: 1, curto: 'S', nome: 'segunda-feira' },
  { id: 2, curto: 'T', nome: 'terça-feira' },
  { id: 3, curto: 'Q', nome: 'quarta-feira' },
  { id: 4, curto: 'Q', nome: 'quinta-feira' },
  { id: 5, curto: 'S', nome: 'sexta-feira' },
  { id: 6, curto: 'S', nome: 'sábado' },
];

/** O que a TELA oferece. "Quinzenal" e "Personalizada" gravam a mesma coisa
 *  (`frequencia = 'dias'`, migration 242): quinzenal é só `intervalo_dias = 14`. */
type FrequenciaTela = 'semanal' | 'quinzenal' | 'mensal' | 'anual' | 'dias';

/** ⚠️ 3 COLUNAS e "Personalizada" ocupando duas: 5 pílulas numa fileira não
 *  cabem nos 335px úteis do sheet a 375px ("Quinzenal" quebraria). */
const FREQUENCIAS: { id: FrequenciaTela; label: string; span?: number; ajuda?: string }[] = [
  { id: 'semanal',   label: 'Semanal' },
  { id: 'quinzenal', label: 'Quinzenal', ajuda: 'Quinzenal: a cada 14 dias' },
  { id: 'mensal',    label: 'Mensal' },
  { id: 'anual',     label: 'Anual' },
  { id: 'dias',      label: 'Personalizada', span: 2, ajuda: 'Personalizada: de quantos em quantos dias você quiser' },
];

const QUINZENA = 14;

/** Da conta gravada pra pílula da tela. */
function frequenciaDaTela(f: Frequencia | null | undefined, intervalo: number | null | undefined): FrequenciaTela {
  if (f === 'dias') return Number(intervalo) === QUINZENA ? 'quinzenal' : 'dias';
  return f || 'mensal';
}

/** `null` = para sempre. É o default — e o comportamento de toda conta fixa
 *  que já existe, então quem não mexer aqui não sente diferença nenhuma. */
const DURACOES: { id: number | null; label: string }[] = [
  { id: null, label: 'Sempre' },
  { id: 3,    label: '3x' },
  { id: 6,    label: '6x' },
  { id: 12,   label: '12x' },
  { id: 24,   label: '24x' },
];

/**
 * Sentinela da opção "Outro" — não é um número de repetições, é um estado da
 * TELA. Fica fora da faixa válida (1..999) de propósito, pra nunca colidir com
 * uma quantidade que a pessoa possa digitar.
 *
 * ⚠️ O TETO (999) É O DO BACKEND — `routes/recorrencias.js` faz
 * `Math.min(999, ...)`. Limitar menos aqui faria a tela recusar algo que a API
 * aceitaria, sem nenhuma razão visível pro usuário.
 */
const OUTRO = -1;

/** A quantidade escolhida é um dos atalhos, ou foi digitada à mão? */
function ehAtalho(n: number | null) {
  return n === null || DURACOES.some((d) => d.id === n);
}

const AVISOS: { id: number; label: string; ajuda: string }[] = [
  { id: 0, label: 'No dia',  ajuda: 'Aviso no próprio dia do vencimento' },
  { id: 1, label: '1 dia',   ajuda: 'Aviso 1 dia antes' },
  { id: 3, label: '3 dias',  ajuda: 'Aviso 3 dias antes' },
  { id: 5, label: '5 dias',  ajuda: 'Aviso 5 dias antes' },
  { id: 7, label: '7 dias',  ajuda: 'Aviso 7 dias antes' },
];

/**
 * ⚠️ OS RÓTULOS DESCREVEM O EFEITO NO SALDO, não o que a Sora faz por dentro.
 *
 * Relato de cliente, literal: "ao manter a opção de 'lançar', a transação só é
 * criada na data do vencimento. Porém, na prática, um pagamento pode ser
 * antecipado ou atrasado. **Ainda não ficou claro para mim qual é a melhor
 * forma de tratar essas situações sem comprometer a previsibilidade do saldo.**"
 *
 * "Lançar" / "Só prever" / "Não lançar" nomeiam a ação do SISTEMA. Quem escolhe
 * precisa saber o que acontece com o DINHEIRO dele — é essa a decisão real.
 *
 * Os `id` continuam os mesmos (`lancar`/`prever`/`nao_lancar`): o backend, o
 * cron e a coluna não mudam. Só o texto.
 */
export const MODOS: { id: ModoLancamentoFixo; label: string; ajuda: string }[] = [
  { id: 'lancar',     label: 'Desconta sozinho',
    ajuda: 'No dia do vencimento a Sora dá a conta como paga e desconta do saldo. Se você pagar antes ou depois, pode corrigir a data no Extrato.' },
  { id: 'prever',     label: 'Espero o banco',
    ajuda: 'Aparece como previsto e NÃO mexe no saldo. Quando a cobrança do banco chegar, ela confirma o valor real. Evita o gasto contar duas vezes.' },
  { id: 'nao_lancar', label: 'Só me lembre',
    ajuda: 'Não cria lançamento nenhum e não mexe no saldo. A conta aparece no Extrato e você marca como paga quando pagar.' },
];

/**
 * As opções que a tela OFERECE (pedido do dono, 23/12/2026). "Espero o banco"
 * saiu: em conta conectada a conta fixa agora é sempre "Só me lembre" (o cron
 * força, ver services/contaConectada.js) e em conta manual nenhum banco traz a
 * cobrança. Só aparece pra quem já a tem gravada, pra não trocar o modo calado.
 */
export function modosOferecidos(atual?: string | null) {
  return MODOS.filter((m) => m.id !== 'prever' || atual === 'prever');
}

/** Texto de conta conectada: no dia, só lembrete; o lançamento vem do banco. */
export const AJUDA_CONTA_CONECTADA = (conta: string, receita = false) =>
  `${conta} está conectada ao seu banco: a ${receita ? 'entrada' : 'cobrança'} chega sozinha pelo Open Finance. No dia a Sora só te lembra, e você marca como ${receita ? 'recebida' : 'paga'} sem lançar nada.`;

export type Tipo = 'Gasto' | 'Recebimento';

export type RecorrenciaForm = {
  id:             string;
  tipo:           Tipo;
  valor:          number;
  dia_vencimento: number;
  descricao:      string;
  carteira:       string | null;
  categoria:      string | null;
  valor_variavel?: boolean;
  modo_lancamento?: ModoLancamentoFixo;
  lembrete?:        boolean;
  // Migration 157.
  frequencia?:     Frequencia | null;
  dia_semana?:     number | null;
  mes_vencimento?: number | null;
  repeticoes?:     number | null;
  data_fim?:       string | null;
  // Migration 242 ("a cada X dias"): a âncora é `data_inicio`.
  intervalo_dias?: number | null;
  data_inicio?:    string | null;
  lembrete_dias?:  number | null;
  // Migration 245: conta fixa de aporte (soma no investimento ou na meta).
  aporte_destino_tipo?: 'investimento' | 'meta' | null;
  aporte_destino_id?:   string | null;
};

/** Investimento que aceita aporte automático: sem ticker e fora do Open Finance
 *  (mesma regra do servidor, services/aporteContaFixa.recusaDoDestino). */
type InvDestino = { id: string; nome: string; ticker?: string | null; of_id?: string | null; origem?: string | null };
type MetaDestino = { id: string; titulo: string; status?: string | null };
const aceitaAporteFixo = (i: InvDestino) => !i.ticker && !i.of_id && i.origem !== 'of';

// `moeda`/`taxa_brl`/`taxa_base` vêm do backend (migrations 144 e 168) — a conta
// fixa é lida na moeda DA CONTA, igual à transação avulsa.
type Wallet = {
  id: string; nome: string; tipo?: string; saldo?: number; moeda?: string | null;
  taxa_brl?: number | null; taxa_base?: number | null; moeda_base?: string | null;
};

// ─────────────────────────────────────────────────────────────────────────────
// Controles reutilizados — um só padrão de seleção no formulário inteiro.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Grupo de escolha única.
 *
 * ⚠️ `radiogroup`/`radio`, não `switch`. Switch descreve um liga-desliga
 * independente; num leitor de tela, cinco switches num grupo soam como cinco
 * opções que podem estar todas ligadas ao mesmo tempo.
 */
function Pills<T>({
  label, valor, opcoes, onChange, colunas, labelOculto,
}: {
  label: string;
  valor: T;
  opcoes: { id: T; label: string; ajuda?: string; span?: number }[];
  onChange: (v: T) => void;
  /** Quando presente, vira grid — é o que evita 7 pílulas espremidas em 375px. */
  colunas?: number;
  /** Some da tela mas continua no leitor de tela: use quando o bloco de fora
   *  já nomeia a escolha e o rótulo repetido vira ruído visual. */
  labelOculto?: boolean;
}) {
  // ⚠️ MEDIDO A 375px: o sheet tem 335px úteis; com 5 colunas e `px-3` sobram
  // ~34px de conteúdo e "No dia" e "Sempre" quebram em duas linhas. Daí o
  // padding e o corpo menores a partir de 4 colunas.
  const apertado = (colunas || 0) >= 4;
  return (
    <div>
      <p className={`text-[11px] font-bold uppercase tracking-wide text-muted-foreground mb-2 ${
        labelOculto ? 'sr-only' : ''
      }`}>{label}</p>
      <div
        role="radiogroup"
        aria-label={label}
        className={colunas ? 'grid gap-1.5' : 'flex flex-wrap gap-1.5'}
        style={colunas ? { gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` } : undefined}
      >
        {opcoes.map((o) => {
          const ativo = o.id === valor;
          return (
            <button
              key={String(o.id)}
              type="button"
              role="radio"
              aria-checked={ativo}
              title={o.ajuda}
              aria-label={o.ajuda}
              onClick={() => onChange(o.id)}
              className={`${apertado ? 'px-1.5 text-[12px]' : 'px-3 text-[13px]'} rounded-xl font-bold
                          transition-all duration-200 motion-safe:active:scale-[0.97] ${
                ativo
                  ? 'text-white shadow-sm'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted/70'
              }`}
              style={{
                minHeight: 44,
                background: ativo ? BRAND : undefined,
                gridColumn: o.span && colunas ? `span ${o.span}` : undefined,
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Campo de texto com rótulo VISÍVEL (placeholder não é rótulo). */
/** YYYY-MM-DD → DD/MM/AAAA, sem passar por `Date` (que leria em UTC e voltaria um dia). */
function dataBR(ymd: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : '';
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground mb-2">{label}</p>
      {children}
    </div>
  );
}

const inputCls =
  'w-full px-3.5 rounded-xl bg-background border border-border text-sm ' +
  'placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary ' +
  'focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors';

// ─────────────────────────────────────────────────────────────────────────────

export default function FormRecorrencia({
  phone, contas, editItem, onCancel, onSaved, onVerExtrato,
}: {
  phone?:    string;
  contas:    Wallet[];
  /** Presente = editando. Tipo e valor-fixo/variável ficam travados: são
   *  estruturais, e mudá-los é criar outra conta fixa, não editar esta. */
  editItem?: RecorrenciaForm | null;
  onCancel:  () => void;
  onSaved:   () => void;
  /** Depois de criar um previsto único, leva ao Extrato. Ausente = link pra
   *  /previstos?aba=extrato, que serve pra quem está FORA de Previstos. Na
   *  própria página o link não trocaria a aba: a rota é a mesma, o
   *  componente não remonta e o efeito que lê a URL não roda de novo. */
  onVerExtrato?: () => void;
}) {
  const fmt = useDinheiro({ entrada: 'ouZero' });
  const editando = !!editItem;

  // SSR não tem `document` — sem esta guarda o portal quebra na hidratação.
  const [montado, setMontado] = useState(false);
  // Um frame depois de montar, pra o fundo TRANSICIONAR em vez de aparecer
  // pronto (ver a nota no `<button>` do fundo).
  const [entrou, setEntrou] = useState(false);
  useEffect(() => {
    setMontado(true);
    const r = requestAnimationFrame(() => setEntrou(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const [tipo, setTipo]                   = useState<Tipo>(editItem?.tipo || 'Gasto');
  const [valorVariavel, setValorVariavel] = useState(!!editItem?.valor_variavel);
  const [descricao, setDescricao]         = useState(editItem?.descricao || '');
  // Valor na MENOR UNIDADE da moeda da conta (centavos em real): digitar num
  // teclado numérico é mais rápido e não tem como produzir "12.34,5". A
  // máscara formata na saída.
  const [centavos, setCentavos]           = useState(() =>
    unidadesDoValor(editItem?.valor || 0, contas.find((c) => c.nome === editItem?.carteira)?.moeda));
  const [dia, setDia]                     = useState(editItem ? String(editItem.dia_vencimento) : '5');
  const [categoria, setCategoria]         = useState(editItem?.categoria || '');
  const [cats, setCats]                   = useState<string[]>(editItem?.categoria ? [editItem.categoria] : []);
  const [modo, setModo]                   = useState<ModoLancamentoFixo>(editItem?.modo_lancamento || 'lancar');

  // Migration 157.
  const [freqTela, setFreqTela] = useState<FrequenciaTela>(
    () => frequenciaDaTela(editItem?.frequencia, editItem?.intervalo_dias));
  // O que vai pro banco: quinzenal e personalizada são a mesma frequência.
  const frequencia: Frequencia = freqTela === 'quinzenal' ? 'dias' : freqTela;
  // "A cada X dias" (242). Texto livre no campo; o número limpo sai abaixo.
  const [intervaloTxt, setIntervaloTxt] = useState<string>(
    () => String(editItem?.frequencia === 'dias' && editItem?.intervalo_dias ? editItem.intervalo_dias : 15));
  const intervalo = freqTela === 'quinzenal' ? QUINZENA : intervaloValido(parseInt(intervaloTxt, 10));
  // Próxima vez. Ao editar, a âncora gravada rola pro ciclo de hoje em diante
  // (a mesma conta do servidor) — mostrar uma data passada aqui confundiria.
  const [proxima, setProxima] = useState<string>(() => {
    const hoje = hojeSP();
    if (editItem?.frequencia !== 'dias' || !editItem?.data_inicio) return hoje;
    return ancoraDoIntervalo(editItem.data_inicio, Number(editItem.intervalo_dias) || QUINZENA, hoje);
  });
  // ⚠️ Só manda a data se a pessoa MEXEU nela (ou se a conta virou "a cada X
  // dias" agora): reenviar a âncora rolada a cada edição apagaria do histórico
  // a ocorrência deste mês que ficou antes dela.
  const [proximaMexida, setProximaMexida] = useState(false);
  const [diaSemana, setDiaSemana]   = useState<number>(editItem?.dia_semana ?? 1);
  const [mesVenc, setMesVenc]       = useState<number>(editItem?.mes_vencimento ?? 1);
  const [repeticoes, setRepeticoes] = useState<number | null>(editItem?.repeticoes ?? null);
  // ⚠️ Abre JÁ ABERTO ao editar uma conta cujo valor não é um dos atalhos.
  // Sem isto, quem salvou "18x" reabriria o formulário com nenhuma pílula
  // marcada e o 18 invisível — parecendo que a escolha se perdeu.
  const [outroAberto, setOutroAberto] = useState(!ehAtalho(editItem?.repeticoes ?? null));
  const [avisoDias, setAvisoDias]   = useState<number>(editItem?.lembrete_dias ?? 0);
  const [querAviso, setQuerAviso]   = useState<boolean>(editItem?.lembrete !== false);

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro]         = useState('');

  // ── UMA VEZ SÓ ─────────────────────────────────────────────────────────
  //
  // Pedido do usuário: o previsto único DENTRO deste modal, sem embolar.
  // Organização: a pergunta "isso se repete?" vem PRIMEIRO e decide quais
  // campos existem — frequência, dia, duração, aviso e "o que faço no dia"
  // só aparecem quando se repete; no modo único entra só a DATA.
  //
  // ⚠️ SÃO DOIS MECANISMOS, e por isso cada modo chama o SEU caminho: conta
  // fixa cria RECORRÊNCIA (`api.recorrencias.criar`), previsto único cria
  // TRANSAÇÃO pendente (`criarPrevistoUnico`, o mesmo helper do Extrato).
  // A escolha é explícita e única, então não existe como o mesmo gasto
  // entrar pelos dois — que era o risco de misturá-los num formulário só.
  const [unica, setUnica]         = useState(false);
  // Renderiza só depois de `montado` (portal), então ler a data aqui não
  // gera hydration mismatch.
  const [dataUnica, setDataUnica] = useState(() => hojeSP());
  // O previsto criado: troca o formulário pela confirmação de ONDE ele foi
  // parar. Sem isso a pessoa cria pelo card de contas fixas, não o vê na
  // lista (não é conta fixa) e conclui que não salvou.
  const [criado, setCriado] = useState<{ descricao: string; valor: number; data: string; carteira: string } | null>(null);
  const [sujo, setSujo]         = useState(false);
  const descRef  = useRef<HTMLInputElement>(null);
  const valorRef = useRef<HTMLInputElement>(null);

  const marcar = <T,>(set: (v: T) => void) => (v: T) => { setSujo(true); set(v); };

  // Catálogo de categorias do grupo, filtrado pelo tipo. Recarrega quando o
  // tipo muda (só ao criar — ao editar o tipo é fixo).
  useEffect(() => {
    if (!phone) return;
    api.categorias.listar(phone, tipo === 'Recebimento' ? 'receita' : 'despesa')
      .then((cs: { nome?: string }[]) => {
        const nomes = (cs || []).map((c) => c.nome).filter(Boolean) as string[];
        setCats(Array.from(new Set([editItem?.categoria, ...nomes].filter(Boolean) as string[]))
          .sort((a, b) => nomeCategoria(a).localeCompare(nomeCategoria(b), 'pt-BR')));
      })
      .catch(() => { /* mantém ao menos a atual */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, tipo]);

  // Receita fixa não cai em cartão de crédito. Garante "Dinheiro" e remove
  // nomes repetidos (o seletor casa por NOME, não por id).
  const opcoesContas = useMemo(() => {
    const base = tipo === 'Recebimento' ? contas.filter((c) => c.tipo !== 'Crédito') : contas;
    const lista = [...base];
    if (!base.some((c) => c.nome.toLowerCase() === 'dinheiro')) {
      lista.push({ id: '__dinheiro__', nome: 'Dinheiro' });
    }
    const vistos = new Set<string>();
    return lista.filter((c) => {
      const k = c.nome.toLowerCase();
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
  }, [contas, tipo]);

  const [carteira, setCarteira] = useState(editItem?.carteira || opcoesContas[0]?.nome || 'Dinheiro');

  useEffect(() => {
    if (!opcoesContas.some((c) => c.nome === carteira)) {
      setCarteira(opcoesContas[0]?.nome || 'Dinheiro');
    }
  }, [opcoesContas, carteira]);

  // ⚠️ A CONTA FIXA TAMBÉM É LIDA NA MOEDA DA CONTA. O cliente cadastrou
  //    "salário 20000" numa conta em coroa e a Sora guardou R$ 20.000 onde ele
  //    quis dizer kr 20.000 (≈ R$ 11.000) — o campo dizia "R$" fixo e não havia
  //    como escolher outra moeda. Quem converte é o backend; aqui só rotulamos.
  const contaSel   = useMemo(() => opcoesContas.find((c) => c.nome === carteira), [opcoesContas, carteira]);
  // Conta conectada ao Open Finance: a conta fixa é só lembrete (ver o aviso no form).
  const contaConectada = !!(contaSel as { of_conta_id?: string | null } | undefined)?.of_conta_id;
  const modoEfetivo: ModoLancamentoFixo = contaConectada ? 'nao_lancar' : modo;
  //
  // ⚠️ "Estrangeira" é relativo à moeda BASE do grupo (migration 168), e conta
  //    que não está na lista (o 'Dinheiro' que ainda vai nascer) está na base.
  const moedaBase  = useMoedaBase();
  const moedaConta = contaSel ? normalizarMoeda(contaSel.moeda) : moedaBase;
  const contaEstrangeira = ehEstrangeira(moedaConta, moedaBase);

  // Referência na moeda base. Sai da `taxa_base` que a própria carteira traz,
  // então é o mesmo número que ele verá depois; sem ela, mostra só a moeda em
  // vez de inventar uma conta.
  const equivalenteBase = useMemo(() => {
    if (!contaEstrangeira) return null;
    const t = Number(taxaParaBase(contaSel, moedaBase));
    const v = valorDasUnidades(centavos, moedaConta);
    if (!Number.isFinite(t) || t <= 0 || !v) return null;
    return v * t;
  }, [contaEstrangeira, contaSel, moedaBase, centavos, moedaConta]);

  // Foco: no valor ao criar (é o primeiro dado que a pessoa tem na cabeça),
  // na descrição ao editar (o valor já está lá).
  useEffect(() => {
    const t = setTimeout(() => (editando ? descRef : valorRef).current?.focus(), 60);
    return () => clearTimeout(t);
  }, [editando]);

  // Trava a rolagem do fundo enquanto o sheet está aberto — sem isso, rolar
  // dentro dele "vaza" pra página no iOS e a lista de trás anda sozinha.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = antes; };
  }, []);

  const valorNum = valorDasUnidades(centavos, moedaConta);
  const temValor = centavos > 0;

  // ── Conta fixa de aporte (migration 245, Fabricio 24/12/2026) ────────────
  // A vez paga sai dos gastos e soma no investimento ou na meta escolhida.
  // Listas só carregam com a chave ligada (quem não usa não paga a consulta).
  const [aporteTipo, setAporteTipo] = useState<'investimento' | 'meta' | ''>(editItem?.aporte_destino_tipo || '');
  const [aporteId, setAporteId]     = useState<string>(editItem?.aporte_destino_id || '');
  const aporteLigado = !!aporteTipo;
  const podeAporte = tipo === 'Gasto' && !unica;
  const { data: invsAporte } = useSWR(phone && podeAporte && aporteLigado ? 'd:aporte-fixo-investimentos' : null,
    () => api.investimentos.listar(phone as string).catch(() => []) as Promise<InvDestino[]>, { revalidateOnFocus: false });
  const { data: metasAporte } = useSWR(phone && podeAporte && aporteLigado ? 'd:aporte-fixo-metas' : null,
    () => api.metas.listar(phone as string).catch(() => []) as Promise<MetaDestino[]>, { revalidateOnFocus: false });
  const destinosInv = useMemo(() => (invsAporte || []).filter((i) => aceitaAporteFixo(i) || i.id === aporteId), [invsAporte, aporteId]);
  const destinosMeta = useMemo(() => (metasAporte || []).filter((m) => m.status !== 'concluido' || m.id === aporteId), [metasAporte, aporteId]);
  const contaEhCartao = /cr[eé]dito/i.test(String(contaSel?.tipo || ''));

  // ── Dividir com alguém (migration 212, Arisson 06/12/2026) ───────────────
  // A divisão mora em rota própria (/api/divisoes/recorrencia), não no PUT da
  // conta fixa: salvar a conta fixa continua exatamente como era. Sem a 212 o
  // servidor responde `liberado: false` e o bloco não aparece. Em outra moeda
  // também não (a divisão é na moeda do grupo).
  const avisar = useAvisar();
  const { data: divData } = useSWR(phone ? 'd:divisoes-recorrencias' : null, () => api.divisoes.recorrencias(), { revalidateOnFocus: false });
  const idEditado = editItem?.id;
  const divGravada = useMemo<DivisaoPedido | null>(() => {
    const r = idEditado ? divData?.recorrencias.find((x) => x.id === idEditado) : undefined;
    if (!r?.dividida_com) return null;
    return r.divisao_modo === 'valor' && Number(r.divisao_valor) > 0
      ? { com: r.dividida_com, modo: 'valor', valor: Number(r.divisao_valor) }
      : { com: r.dividida_com, modo: 'metade' };
  }, [divData, idEditado]);
  const [divEditada, setDivEditada] = useState<EstadoDivisao | null>(null);
  // Enquanto a pessoa não mexe, o bloco mostra o que está gravado (chega depois,
  // pelo SWR) — sem copiar pra estado num efeito.
  const estadoDiv: EstadoDivisao = divEditada ?? (divGravada
    ? { ativo: true, com: divGravada.com, modo: divGravada.modo, valorRaw: divGravada.modo === 'valor' && divGravada.valor ? String(unidadesDoValor(divGravada.valor, moedaBase)) : '' }
    : DIVISAO_VAZIA);
  const podeDividirFixa = tipo === 'Gasto' && !unica && !contaEstrangeira && divData?.liberado === true;

  // Conta fixa IGUAL já cadastrada (chamado de 03/12/2026: "Boxe" duas vezes,
  // lançado em dobro). Só avisa; a lista vem da mesma chave das outras telas.
  const { data: recsExistentes } = useSWR(phone ? chave.recorrencias(phone) : null,
    () => api.recorrencias.listar(phone as string), { revalidateOnFocus: false });
  const repetida = useMemo(() => (unica ? null
    : contaFixaRepetida(Array.isArray(recsExistentes) ? recsExistentes : [], {
      id: editItem?.id, tipo, valor: temValor ? valorDasUnidades(centavos, moedaConta) : 0,
      descricao, categoria,
    })), [unica, recsExistentes, editItem?.id, tipo, temValor, centavos, moedaConta, descricao, categoria]);
  // Uma vez só exige VALOR (não existe "valor que varia" num compromisso
  // único) e DATA de hoje em diante: data passada é registrar o que já
  // aconteceu, e isso é lançamento, não previsão.
  const valido = unica
    ? !!descricao.trim() && temValor && !!dataUnica && dataUnica >= hojeSP()
    : !!descricao.trim() && (valorVariavel || temValor)
      && (frequencia !== 'dias' || (!!intervalo && !!proxima && proxima >= hojeSP()));

  // 1–31. Dia que não existe no mês (31 em abril, 29–31 em fevereiro) faz o
  // cron lançar no ÚLTIMO dia — por isso não trava em 28: travar mudaria a
  // intenção da pessoa em silêncio.
  const diaLimpo = Math.max(1, Math.min(31, parseInt(dia, 10) || 5));

  function fechar() {
    // ⚠️ Só confirma se houve mudança. Perguntar "descartar?" num formulário
    // intocado treina a pessoa a clicar "sim" sem ler — e aí o dia em que a
    // pergunta importa ela também não lê.
    if (sujo && !window.confirm('Descartar as alterações?')) return;
    onCancel();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sujo]);

  // ── Frase do que vai acontecer ────────────────────────────────────────────
  // Ela existe porque frequência + duração + aviso são três escolhas que só
  // fazem sentido juntas: "semanal, 12x, 3 dias antes" não se lê em pílulas.
  // ⚠️ `diaSemana`/`mesVencimento` entram no cálculo: sem eles a data final
  // conta a partir de HOJE em vez da primeira ocorrência, e a tela prometeria
  // um mês diferente do que o servidor grava.
  const fim = useMemo(() => calcularDataFim({
    frequencia, repeticoes, dataInicio: frequencia === 'dias' ? proxima : hojeSP(), diaVencimento: diaLimpo,
    diaSemana, mesVencimento: mesVenc, intervaloDias: intervalo,
  }), [frequencia, repeticoes, diaLimpo, diaSemana, mesVenc, proxima, intervalo]);

  // Quando a Sora age sozinha pela 1ª vez: o cron é de manhã e nunca retroativo,
  // então uma conta criada NO dia do vencimento, de tarde, só dispara no ciclo
  // seguinte (relato 30/11/2026). A tela conta isso antes de salvar.
  const primeiroAuto = useMemo(() => primeiroLancamentoAutomatico({
    frequencia, diaVencimento: diaLimpo, diaSemana, mesVencimento: mesVenc, hoje: hojeSP(), hora: horaSP(),
    inicio: proxima, intervaloDias: intervalo,
  }), [frequencia, diaLimpo, diaSemana, mesVenc, proxima, intervalo]);

  const quando = frequencia === 'dias'
    ? `De ${intervalo || '?'} em ${intervalo || '?'} dias a partir de ${dataBR(proxima)}`
    : frequencia === 'semanal'
    ? `toda ${DIAS_SEMANA[diaSemana]?.nome}`
    : frequencia === 'anual'
      ? `todo dia ${diaLimpo} de ${MESES[mesVenc - 1]}`
      : `todo dia ${diaLimpo}`;

  const duracaoTxt = !repeticoes
    ? 'sem data pra acabar'
    : fim
      ? `${repeticoes}x — termina em ${MESES[Number(fim.slice(5, 7)) - 1]} de ${fim.slice(0, 4)}`
      : `${repeticoes}x`;

  async function salvar() {
    if (!valido || !phone) return;
    setErro('');

    if (podeAporte && aporteLigado) {
      if (!aporteId) { setErro('Escolha em qual investimento ou meta o aporte soma.'); return; }
      if (contaEhCartao) { setErro('Aporte sai de uma conta, não do cartão de crédito. Escolha a conta de onde o dinheiro sai.'); return; }
    }

    // Divisão: confere ANTES de gravar qualquer coisa (erro aqui não pode
    // deixar a conta fixa salva pela metade).
    let pedidoDiv: DivisaoPedido | null = null;
    if (podeDividirFixa && estadoDiv.ativo) {
      const p = pedidoDoFormulario({ ...estadoDiv, valor: valorDoEstado(estadoDiv, moedaBase) });
      if (!p.ok) { setErro(p.erro); return; }
      pedidoDiv = p.divisao;
      if (pedidoDiv?.modo === 'valor' && !valorVariavel && temValor && (pedidoDiv.valor || 0) > valorNum) {
        setErro('A parte da outra pessoa não pode ser maior que a conta.');
        return;
      }
    }
    const divMudou = podeDividirFixa && JSON.stringify(pedidoDiv) !== JSON.stringify(divGravada);

    setSalvando(true);

    if (unica && !editando) {
      try {
        // "Automática (pela descrição)" precisa ser resolvida AQUI: a rota de
        // transação grava a categoria como vier, e vazio viraria sem categoria.
        const cat = categoria || ajustarPorDirecao(categorizarDescricao(descricao.trim()), tipo === 'Gasto');
        await criarPrevistoUnico(phone, {
          descricao: descricao.trim(), valor: valorNum, data: dataUnica, tipo,
          carteira: carteira || null, categoria: cat,
        });
        // Extrato, Transações e a projeção leem transações pelo SWR.
        mutateGlobal(() => true, undefined, { revalidate: true });
        setCriado({ descricao: descricao.trim(), valor: valorNum, data: dataUnica, carteira: carteira || 'Dinheiro' });
        setSujo(false);
      } catch {
        setErro('Não consegui salvar. Tente de novo.');
      } finally {
        setSalvando(false);
      }
      return;
    }
    const comum = {
      descricao:      descricao.trim(),
      valor:          temValor ? valorNum : 0,
      dia_vencimento: frequencia === 'dias' ? Number(proxima.slice(8, 10)) : diaLimpo,
      carteira:       carteira || 'Dinheiro',
      modo_lancamento: modoEfetivo,
      categoria:      categoria || undefined,
      frequencia,
      dia_semana:     frequencia === 'semanal' ? diaSemana : null,
      mes_vencimento: frequencia === 'anual' ? mesVenc : null,
      intervalo_dias: frequencia === 'dias' ? intervalo : null,
      ...(frequencia === 'dias' && (!editando || proximaMexida || editItem?.frequencia !== 'dias')
        ? { data_inicio: proxima } : {}),
      repeticoes:     repeticoes ?? null,
      lembrete:       querAviso,
      lembrete_dias:  querAviso ? avisoDias : 0,
      // Aporte (245): manda só quando liga, ou pra desligar um que existia —
      // quem nunca usou continua com o mesmo pedido de antes.
      ...(podeAporte && aporteLigado
        ? { aporte_destino_tipo: aporteTipo, aporte_destino_id: aporteId }
        : editItem?.aporte_destino_id ? { aporte_destino_tipo: null, aporte_destino_id: null } : {}),
    };
    try {
      let idRec: string | undefined = editItem?.id;
      if (editando && editItem) {
        const r: { propagadas?: number } = await api.recorrencias.editar(editItem.id, comum);
        // O backend propaga a categoria nova pro lançamento deste mês; sem
        // invalidar, a lista de transações continuaria com a antiga.
        if (r?.propagadas) mutateGlobal(() => true, undefined, { revalidate: true });
      } else {
        const novo: { id?: string } = await api.recorrencias.criar({ phone, tipo, valor_variavel: valorVariavel, ...comum });
        idRec = novo?.id;
      }
      // ⚠️ A conta fixa JÁ está salva: daqui pra baixo nada pode reabrir o
      // formulário (salvar de novo criaria outra conta fixa). Falha na divisão
      // vira aviso, e a pessoa ajusta editando.
      let divisaoFalhou = false;
      if (divMudou && idRec) {
        try {
          const rd = await api.divisoes.dividirRecorrencia(idRec, pedidoDiv);
          mutateGlobal('d:divisoes-recorrencias');
          if (rd?.divididas) mutateGlobal(() => true, undefined, { revalidate: true });
        } catch {
          divisaoFalhou = true;
        }
      }
      onSaved();
      if (divisaoFalhou) {
        void avisar({ titulo: 'Divisão não salva', mensagem: 'A conta fixa foi salva, mas não consegui salvar a divisão agora. Abra a conta fixa e salve de novo.' });
      }
    } catch (e) {
      // 400/409 trazem a frase do servidor pra pessoa (destino do aporte
      // recusado, opção ainda sendo liberada…); o resto fica genérico.
      const st = (e as { status?: number })?.status;
      setErro((st === 400 || st === 409) && e instanceof Error && e.message
        ? e.message : 'Não consegui salvar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  if (!montado) return null;

  const corpo = (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={editando ? 'Editar conta fixa' : unica ? 'Novo previsto único' : 'Nova conta fixa'}
    >
      {/* Fundo: escurece e desfoca — o desfoque é o sinal de que tocar aqui sai.

          ⚠️ TRANSIÇÃO DE OPACIDADE, não o keyframe `fade-in` da casa: aquele
          keyframe também desloca 8px no eixo Y, e num elemento que cobre a
          tela inteira isso abre uma faixa sem escurecimento no topo durante a
          animação. Aqui só a opacidade muda. */}
      <button
        type="button"
        aria-label="Fechar"
        onClick={fechar}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-200"
        style={{ opacity: entrou ? 1 : 0 }}
      />

      <div
        className="relative w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[88dvh] flex flex-col
                   rounded-t-3xl sm:rounded-3xl border border-border/60 bg-card shadow-2xl
                   motion-safe:animate-[slide-up_280ms_cubic-bezier(0.22,1,0.36,1)_both]"
      >
        {/* ── Cabeçalho ─────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 px-5 sm:px-6 pt-4 pb-3 border-b border-border/50">
          {/* Alça: no celular ela é o que diz "isto arrasta/fecha". */}
          <div className="absolute left-1/2 -translate-x-1/2 top-2 h-1 w-10 rounded-full bg-muted-foreground/25 sm:hidden" aria-hidden />
          <div className="min-w-0 flex-1 mt-1 sm:mt-0">
            <h2 className="text-base font-bold text-foreground leading-tight">
              {editando ? 'Editar conta fixa' : unica ? 'Novo previsto único' : 'Nova conta fixa'}
            </h2>
            <p className="text-[11.5px] text-muted-foreground leading-snug">
              {editando
                ? <><Pencil className="inline w-3 h-3 mr-1 -mt-0.5" />{tipo === 'Gasto' ? 'Gasto' : 'Receita'} {valorVariavel ? 'de valor variável' : 'fixa'}</>
                : unica ? 'Acontece uma vez só — IPVA deste ano, viagem, presente.' : 'Algo que se repete — assinatura, aluguel, salário.'}
            </p>
          </div>
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar"
            className="flex-shrink-0 grid place-items-center rounded-xl text-muted-foreground
                       hover:text-foreground hover:bg-muted/60 transition-colors"
            style={{ width: 44, height: 44 }}
          >
            <X size={18} />
          </button>
        </div>

        {/* ── Corpo rolável ─────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5">
          {criado ? (
            <div className="py-6 text-center space-y-3 motion-safe:animate-[slide-up_250ms_ease-out_both]">
              <div className="mx-auto w-12 h-12 rounded-2xl grid place-items-center"
                   style={{ background: `color-mix(in srgb, ${BRAND} 12%, transparent)` }}>
                <Check size={22} style={{ color: BRAND }} />
              </div>
              <div>
                <p className="text-base font-bold text-foreground">Previsto criado</p>
                <p className="text-sm text-muted-foreground mt-1 tabular-nums">
                  {criado.descricao} · {fmt(criado.valor)} · {dataBR(criado.data)} · {criado.carteira}
                </p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-sm mx-auto">
                Como não se repete, ele não entra na lista de contas fixas. Aparece em
                {' '}<strong className="text-foreground">Previstos → Extrato</strong> e em Transações,
                no dia {dataBR(criado.data)}.
              </p>
            </div>
          ) : (<>
          {/* ── SE REPETE × UMA VEZ SÓ ─────────────────────────────────────
              Primeira pergunta de propósito: é ela que decide o resto do
              formulário. Some ao EDITAR — uma conta fixa não vira previsto
              único (são registros diferentes por baixo). */}
          {!editando && (
            <Pills
              label="Isso se repete?"
              valor={unica ? 'unica' : 'repete'}
              opcoes={[{ id: 'repete', label: 'Se repete' }, { id: 'unica', label: 'Uma vez só' }]}
              onChange={(v) => {
                setSujo(true);
                setUnica(v === 'unica');
                // Não existe "valor que varia" num compromisso único.
                if (v === 'unica') setValorVariavel(false);
              }}
              colunas={2}
            />
          )}

          {/* Tipo — travado ao editar (estrutural). */}
          <Pills
            label={editando ? 'Tipo (não muda depois de criado)' : 'Gasto ou receita'}
            valor={tipo}
            opcoes={[{ id: 'Gasto' as Tipo, label: 'Gasto' }, { id: 'Recebimento' as Tipo, label: 'Receita' }]}
            onChange={(v) => { if (!editando) { setSujo(true); setTipo(v); } }}
            colunas={2}
          />

          {/* ── Valor: o herói da tela ────────────────────────────────────
              Número grande e tabular. É o dado que a pessoa veio digitar; tudo
              o mais no formulário tem um padrão razoável, este não tem. */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                {valorVariavel ? 'Estimativa (opcional)' : 'Valor'}
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={valorVariavel}
                disabled={editando}
                hidden={unica}
                onClick={() => { setSujo(true); setValorVariavel((v) => !v); }}
                className={`text-[11.5px] font-bold px-2.5 h-8 rounded-lg transition-colors ${
                  valorVariavel ? 'text-amber-600 bg-amber-500/12' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                } disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                {valorVariavel ? '~ o valor varia' : 'o valor varia?'}
              </button>
            </div>
            <div
              className="flex items-baseline gap-2 px-4 py-3 rounded-2xl border transition-colors"
              style={{
                borderColor: temValor ? `color-mix(in srgb, ${BRAND} 40%, transparent)` : 'hsl(var(--border))',
                background: temValor ? `color-mix(in srgb, ${BRAND} 6%, transparent)` : 'hsl(var(--bg-muted) / 0.35)',
              }}
            >
              <span className="text-lg font-bold text-muted-foreground">{MOEDAS[moedaConta].simbolo}</span>
              <input
                ref={valorRef}
                inputMode="numeric"
                value={centavos ? textoDasUnidades(centavos, moedaConta) : ''}
                onChange={(e) => {
                  setSujo(true);
                  const digitos = e.target.value.replace(/[^0-9]/g, '').slice(0, 11);
                  setCentavos(Number(digitos) || 0);
                }}
                placeholder={textoDasUnidades(0, moedaConta)}
                aria-label={valorVariavel ? 'Valor estimado' : 'Valor'}
                className="flex-1 min-w-0 bg-transparent text-3xl font-bold tabular-nums text-foreground
                           placeholder:text-muted-foreground/35 focus:outline-none"
              />
            </div>
            {/* ⚠️ Só em conta estrangeira. Em real o bloco não existe e o
                formulário fica idêntico ao de antes. */}
            {contaEstrangeira && (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Valor em <b className="text-foreground">{MOEDAS[moedaConta].nome}</b>
                {equivalenteBase !== null && <> · ≈ {formatarMoeda(equivalenteBase, moedaBase)}</>}
              </p>
            )}
          </div>

          <Campo label="O que é">
            <input
              ref={descRef}
              value={descricao}
              onChange={(e) => { setSujo(true); setDescricao(e.target.value); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && valido) salvar(); }}
              placeholder={unica ? 'Ex.: IPVA 2027, viagem, presente' : tipo === 'Gasto' ? 'Ex.: Aluguel, Netflix' : 'Ex.: Salário, Aluguel recebido'}
              aria-label="Descrição"
              className={inputCls}
              style={{ height: 48 }}
            />
          </Campo>

          <div className="h-px bg-border/50" />

          {unica ? (
            <Campo label={tipo === 'Gasto' ? 'Quando vai pagar' : 'Quando vai receber'}>
              <input
                type="date"
                value={dataUnica}
                min={hojeSP()}
                onChange={(e) => { setSujo(true); setDataUnica(e.target.value); }}
                aria-label="Data do previsto"
                className={inputCls}
                style={{ height: 48 }}
              />
            </Campo>
          ) : (<>
          {/* ── QUANDO ────────────────────────────────────────────────────── */}
          <Pills
            label="Com que frequência"
            valor={freqTela}
            opcoes={FREQUENCIAS}
            onChange={marcar(setFreqTela)}
            colunas={3}
          />

          {frequencia === 'dias' ? (
            <div className="space-y-3">
              <div className={`grid gap-3 ${freqTela === 'dias' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {freqTela === 'dias' && (
                  <Campo label="A cada quantos dias">
                    <div className="relative">
                      <input
                        inputMode="numeric"
                        value={intervaloTxt}
                        onChange={(e) => { setSujo(true); setIntervaloTxt(e.target.value.replace(/[^0-9]/g, '').slice(0, 3)); }}
                        aria-label="A cada quantos dias"
                        aria-invalid={!intervalo}
                        className={`${inputCls} tabular-nums pr-14`}
                        style={{ height: 48 }}
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">dias</span>
                    </div>
                  </Campo>
                )}
                <Campo label="Próxima vez">
                  <input
                    type="date"
                    value={proxima}
                    min={hojeSP()}
                    onChange={(e) => { setSujo(true); setProximaMexida(true); setProxima(e.target.value); }}
                    aria-label="Próxima vez"
                    className={inputCls}
                    style={{ height: 48 }}
                  />
                </Campo>
              </div>
              {freqTela === 'dias' && !intervalo ? (
                <p className="text-xs font-medium" style={{ color: '#d97706' }} role="alert">
                  Escolha um número de 2 a 365 dias.
                </p>
              ) : intervalo && proxima ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Depois: {[1, 2, 3].map((k) => dataBR(somarDias(proxima, k * intervalo)).slice(0, 5)).join(', ')}…
                </p>
              ) : null}
            </div>
          ) : frequencia === 'semanal' ? (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground mb-2">Em que dia</p>
              <div role="radiogroup" aria-label="Dia da semana" className="grid grid-cols-7 gap-1.5">
                {DIAS_SEMANA.map((d) => {
                  const ativo = diaSemana === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="radio"
                      aria-checked={ativo}
                      // ⚠️ Rótulo por extenso: as iniciais repetem S, Q e S. Num
                      // leitor de tela "S, S, S" não é uma escolha, é adivinhação.
                      aria-label={d.nome}
                      onClick={() => { setSujo(true); setDiaSemana(d.id); }}
                      className={`rounded-xl text-[13px] font-bold transition-all duration-200 motion-safe:active:scale-[0.97] ${
                        ativo ? 'text-white shadow-sm' : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted/70'
                      }`}
                      style={{ minHeight: 44, background: ativo ? BRAND : undefined }}
                    >
                      {d.curto}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {frequencia === 'anual' && (
                <Campo label="Em que mês">
                  <select
                    value={mesVenc}
                    onChange={(e) => { setSujo(true); setMesVenc(Number(e.target.value)); }}
                    aria-label="Mês do vencimento"
                    className={inputCls}
                    style={{ height: 48 }}
                  >
                    {MESES.map((m, i) => (
                      <option key={m} value={i + 1}>{m[0].toUpperCase() + m.slice(1)}</option>
                    ))}
                  </select>
                </Campo>
              )}
              <Campo label="Dia do vencimento">
                <input
                  inputMode="numeric"
                  value={dia}
                  onChange={(e) => { setSujo(true); setDia(e.target.value.replace(/[^0-9]/g, '').slice(0, 2)); }}
                  onBlur={() => setDia(String(diaLimpo))}
                  aria-label="Dia do vencimento"
                  className={`${inputCls} tabular-nums`}
                  style={{ height: 48 }}
                />
              </Campo>
            </div>
          )}

          {/* ── POR QUANTO TEMPO ───────────────────────────────────────────
              ⚠️ 3 COLUNAS, NÃO 6. O comentário do `Pills` registra a medição:
              a 375px o sheet tem 335px úteis e, com 5 colunas, "Sempre" já
              quebra em duas linhas. Enfiar uma 6ª pílula na mesma fileira
              quebraria o layout no celular — 3×2 cabe com folga. */}
          <div>
            <Pills
              label="Por quanto tempo"
              valor={outroAberto ? OUTRO : repeticoes}
              opcoes={[...DURACOES, { id: OUTRO, label: 'Outro' }]}
              onChange={(v) => {
                if (v === OUTRO) { setOutroAberto(true); return; }
                setOutroAberto(false);
                marcar(setRepeticoes)(v);
              }}
              colunas={3}
            />

            {outroAberto && (
              <div className="mt-2 flex items-center gap-2 animate-[slide-up_250ms_ease-out_both]">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  autoFocus
                  value={repeticoes ?? ''}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    // ⚠️ Campo vazio vira `null`, que é "para sempre" — e não
                    // pode ser confundido com o zero digitado. Sem esta
                    // distinção, apagar o campo pra redigitar criaria uma conta
                    // fixa eterna sem a pessoa perceber.
                    marcar(setRepeticoes)(e.target.value === '' ? null : Math.max(1, Math.min(999, n)));
                  }}
                  placeholder="Ex.: 18"
                  aria-label="Quantas vezes a conta se repete"
                  className="w-24 h-11 px-3 rounded-xl bg-background border border-border/50 text-sm tabular text-center"
                />
                <span className="text-sm text-muted-foreground">
                  {repeticoes ? `vezes` : 'vezes — em branco, repete para sempre'}
                </span>
              </div>
            )}
          </div>

          {/* ── AVISO ─────────────────────────────────────────────────────── */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Aviso no WhatsApp
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={querAviso}
                onClick={() => { setSujo(true); setQuerAviso((v) => !v); }}
                className={`inline-flex items-center gap-1.5 text-[11.5px] font-bold px-2.5 h-8 rounded-lg transition-colors ${
                  querAviso ? 'text-foreground bg-muted/60' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`}
              >
                {/* ⚠️ Ícone + texto, nunca só a cor: é a diferença entre "vou te
                    avisar" e "não vou", e ela não pode depender de enxergar tom. */}
                {querAviso ? <><Bell size={12} /> Ligado</> : <><BellOff size={12} /> Desligado</>}
              </button>
            </div>
            {querAviso ? (
              <Pills
                label="Quando avisar"
                labelOculto
                valor={avisoDias}
                opcoes={AVISOS}
                onChange={marcar(setAvisoDias)}
                colunas={5}
              />
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed">
                Não te mando nada — a conta fixa continua valendo e entrando nas somas.
              </p>
            )}
          </div>

          </>)}

          <div className="h-px bg-border/50" />

          {/* ── DETALHES ──────────────────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo label="Categoria">
              <select
                value={categoria}
                onChange={(e) => { setSujo(true); setCategoria(e.target.value); }}
                aria-label="Categoria"
                className={inputCls}
                style={{ height: 48 }}
              >
                <option value="">Automática (pela descrição)</option>
                {cats.map((c) => <option key={c} value={c}>{nomeCategoria(c)}</option>)}
              </select>
            </Campo>
            <Campo label={tipo === 'Gasto' ? 'Sai de qual conta' : 'Entra em qual conta'}>
              <select
                value={carteira}
                onChange={(e) => { setSujo(true); setCarteira(e.target.value); }}
                aria-label={tipo === 'Gasto' ? 'Conta de pagamento' : 'Conta de recebimento'}
                className={inputCls}
                style={{ height: 48 }}
              >
                {opcoesContas.map((c) => <option key={c.id} value={c.nome}>{c.nome}</option>)}
              </select>
            </Campo>
          </div>

          {/* ── APORTE (migration 245) ─────────────────────────────────────
              Só conta fixa de SAÍDA. A vez paga sai dos gastos e soma no
              destino; o saldo da conta é descontado igual. */}
          {podeAporte && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">É um aporte</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Guarda dinheiro num investimento ou numa meta: não conta como gasto.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aporteLigado}
                  aria-label="Esta conta fixa é um aporte"
                  onClick={() => {
                    setSujo(true);
                    if (aporteLigado) { setAporteTipo(''); setAporteId(''); return; }
                    setAporteTipo('investimento');
                  }}
                  className={`inline-flex items-center gap-1.5 text-[11.5px] font-bold px-2.5 h-8 rounded-lg transition-colors flex-shrink-0 ${
                    aporteLigado ? 'text-foreground bg-muted/60' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  {aporteLigado ? <><PiggyBank size={12} /> Ligado</> : <><Minus size={12} /> Desligado</>}
                </button>
              </div>
              {aporteLigado && (
                <div className="mt-3 space-y-2">
                  <Campo label="Soma em">
                    <select
                      value={aporteId ? `${aporteTipo}:${aporteId}` : ''}
                      onChange={(e) => {
                        setSujo(true);
                        const [t, ...resto] = e.target.value.split(':');
                        setAporteTipo((t as 'investimento' | 'meta') || 'investimento');
                        setAporteId(resto.join(':'));
                        if (!categoria) {
                          const sugerida = t === 'meta' ? 'Metas' : 'Investimentos';
                          if (cats.includes(sugerida)) setCategoria(sugerida);
                        }
                      }}
                      aria-label="Investimento ou meta que recebe o aporte"
                      className={inputCls}
                      style={{ height: 48 }}
                    >
                      <option value="">{invsAporte || metasAporte ? 'Escolha…' : 'Carregando…'}</option>
                      {destinosInv.length > 0 && (
                        <optgroup label="Investimentos">
                          {destinosInv.map((i) => <option key={i.id} value={`investimento:${i.id}`}>{i.nome}</option>)}
                        </optgroup>
                      )}
                      {destinosMeta.length > 0 && (
                        <optgroup label="Metas">
                          {destinosMeta.map((m) => <option key={m.id} value={`meta:${m.id}`}>{m.titulo}</option>)}
                        </optgroup>
                      )}
                    </select>
                  </Campo>
                  {invsAporte && metasAporte && !destinosInv.length && !destinosMeta.length && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Você ainda não tem investimento nem meta que receba aporte automático. Crie um em Investimentos ou Metas e volte aqui.
                    </p>
                  )}
                  {contaEhCartao ? (
                    <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                      Aporte sai de uma conta, não do cartão de crédito. Troque a conta acima.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {contaConectada
                        ? 'Esta conta é do banco: o valor soma quando a cobrança chegar e for ligada a esta conta fixa.'
                        : 'Quando a conta fixa for paga, o valor sai da conta, fica fora dos gastos do mês e soma no destino. Investimento com código na bolsa ou do Open Finance não aparece aqui: use o botão Aportar.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {unica ? (
            <div
              className="rounded-2xl p-3.5 border text-xs leading-relaxed"
              style={{
                borderColor: `color-mix(in srgb, ${BRAND} 25%, transparent)`,
                background: `color-mix(in srgb, ${BRAND} 6%, transparent)`,
              }}
            >
              <p className="flex items-start gap-2 text-foreground/85">
                <CalendarDays size={14} className="mt-0.5 flex-shrink-0" style={{ color: BRAND }} />
                <span><strong className="font-bold">Uma vez só</strong>{dataUnica ? <>, em {dataBR(dataUnica)}</> : null} — não se repete.</span>
              </p>
              <p className="flex items-start gap-2 mt-2 text-muted-foreground">
                <CircleDashed size={14} className="mt-0.5 flex-shrink-0 text-amber-600" />
                Entra como previsto e não mexe no saldo até você confirmar que {tipo === 'Gasto' ? 'pagou' : 'recebeu'}.
              </p>
            </div>
          ) : (<>
          {/* ⚠️ CONTA CONECTADA (23/12/2026): sem escolha de modo. O banco traz
              a cobrança, então no dia é só lembrete (o cron força 'nao_lancar'
              e o "Paguei" só marca o mês, migration 241). Lançar aqui era a
              duplicata que o card "Já chegou do banco" vivia juntando. */}
          {contaConectada ? (
            <p role="note" className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed text-foreground/85 bg-muted/60">
              <CircleDashed size={14} className="mt-0.5 flex-shrink-0" style={{ color: BRAND }} aria-hidden="true" />
              <span>{AJUDA_CONTA_CONECTADA(carteira, tipo === 'Recebimento')}</span>
            </p>
          ) : (
            <Pills
              label="O que faço no dia"
              valor={modo}
              opcoes={modosOferecidos(editItem?.modo_lancamento)}
              onChange={marcar(setModo)}
              colunas={modosOferecidos(editItem?.modo_lancamento).length}
            />
          )}

          {/* ── DIVIDIR COM ALGUÉM (migration 212) ───────────────────────── */}
          {podeDividirFixa && (
            <CamposDivisao
              estado={estadoDiv}
              onChange={(patch) => { setSujo(true); setDivEditada({ ...estadoDiv, ...patch }); }}
              valorLinha={temValor ? valorNum : 0}
              moeda={moedaBase}
              naConta
              ajuda="Todo mês, a partir deste, o lançamento desta conta sai dividido. A conta fica inteira; a parte da outra pessoa fica a receber."
            />
          )}

          {/* ── O que vai acontecer ────────────────────────────────────────
              Frequência, duração e aviso só fazem sentido lidos juntos. Sem
              esta frase a pessoa sai da tela sem saber o que combinou. */}
          <div
            className="rounded-2xl p-3.5 border text-xs leading-relaxed"
            style={{
              borderColor: `color-mix(in srgb, ${BRAND} 25%, transparent)`,
              background: `color-mix(in srgb, ${BRAND} 6%, transparent)`,
            }}
          >
            <p className="flex items-start gap-2 text-foreground/85">
              <CalendarDays size={14} className="mt-0.5 flex-shrink-0" style={{ color: BRAND }} />
              <span>
                <strong className="font-bold">{quando}</strong>, {duracaoTxt}.
                {querAviso && (avisoDias > 0
                  ? <> Te aviso <strong className="font-bold">{avisoDias} {avisoDias === 1 ? 'dia' : 'dias'} antes</strong>.</>
                  : <> Te aviso no dia.</>)}
              </span>
            </p>
            <p className="flex items-start gap-2 mt-2 text-muted-foreground">
              {modoEfetivo === 'nao_lancar'
                ? <><CircleDashed size={14} className="mt-0.5 flex-shrink-0" />Não lanço nada — entra só na soma dos seus custos fixos.</>
                : valorVariavel
                  ? <><CircleDashed size={14} className="mt-0.5 flex-shrink-0 text-amber-600" />Você confirma o valor real quando eu avisar — nada é debitado antes disso.</>
                  : modo === 'prever'
                    ? <><CircleDashed size={14} className="mt-0.5 flex-shrink-0 text-amber-600" />Crio como previsto e deixo a cobrança do seu banco confirmar — assim o gasto não conta duas vezes.</>
                    : <><Repeat size={14} className="mt-0.5 flex-shrink-0" style={{ color: BRAND }} />{temValor ? <>Lanço automático de {fmt(valorNum)} em {carteira}.</> : <>Lanço automático em {carteira} assim que você puser o valor.</>}</>}
            </p>
            {!editando && primeiroAuto && modoEfetivo !== 'nao_lancar' && !valorVariavel && (
              <p className="flex items-start gap-2 mt-2 text-muted-foreground">
                <CalendarDays size={14} className="mt-0.5 flex-shrink-0" />
                <span>
                  {frasesDoPrimeiroLancamento(primeiroAuto).primeira}
                  {frasesDoPrimeiroLancamento(primeiroAuto).hoje ? <>{' '}{frasesDoPrimeiroLancamento(primeiroAuto).hoje}</> : null}
                </span>
              </p>
            )}
          </div>
          </>)}

          {repetida && (
            <p role="note" className="rounded-xl px-3 py-2.5 text-xs leading-relaxed border border-amber-500/30 bg-amber-500/[0.07] text-amber-700 dark:text-amber-300">
              <span className="font-semibold">Já existe uma conta fixa igual:</span>{' '}
              “{repetida.descricao || repetida.categoria}”, {fmt(Number(repetida.valor) || 0)}
              {repetida.dia_vencimento ? <>, todo dia {repetida.dia_vencimento}</> : null}.
              Cada uma lança e avisa sozinha, então as duas contam em dobro.
              {editando ? ' Confira se não é a mesma conta.' : ' Se for a mesma, edite a que já existe em vez de criar outra.'}
            </p>
          )}

          {erro && (
            <p className="text-xs text-red-500 flex items-center gap-1.5" role="alert" aria-live="polite">
              <X size={13} /> {erro}
            </p>
          )}
          </>)}
        </div>

        {/* ── Rodapé fixo ───────────────────────────────────────────────────
            No celular a ação principal tem de estar ao alcance do polegar, e
            não no fim de um formulário de sete blocos. */}
        <div
          className="flex items-center gap-2 px-5 sm:px-6 py-3 border-t border-border/50 bg-card sm:rounded-b-3xl"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
        >
          {criado ? (<>
            {onVerExtrato ? (
              <button
                type="button"
                onClick={onVerExtrato}
                className="px-4 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                style={{ height: 48 }}
              >
                Ver no Extrato
              </button>
            ) : (
              <Link
                href="/previstos?aba=extrato"
                className="px-4 inline-flex items-center rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                style={{ height: 48 }}
              >
                Ver no Extrato
              </Link>
            )}
            <button
              type="button"
              onClick={onSaved}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white
                         transition-all duration-200 shadow-sm motion-safe:active:scale-[0.985]"
              style={{ height: 48, background: `linear-gradient(135deg, ${BRAND}, #3FA85A)` }}
            >
              <Check size={16} /> Concluir
            </button>
          </>) : (<>
          <button
            type="button"
            onClick={fechar}
            className="px-4 rounded-xl text-sm font-semibold text-muted-foreground
                       hover:text-foreground hover:bg-muted/60 transition-colors"
            style={{ height: 48 }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={salvar}
            disabled={!valido || salvando}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white
                       transition-all duration-200 shadow-sm motion-safe:active:scale-[0.985]
                       disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ height: 48, background: `linear-gradient(135deg, ${BRAND}, #3FA85A)` }}
          >
            {salvando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {editando ? 'Salvar alterações' : unica ? 'Criar previsto' : 'Criar conta fixa'}
          </button>
          </>)}
        </div>
      </div>
    </div>
  );

  return createPortal(corpo, document.body);
}
