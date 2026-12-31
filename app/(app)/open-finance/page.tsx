'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Open Finance via POLP (proxy da Pluggy). Fluxo de REDIRECT:
//   1. lista instituições  2. usuário escolhe o banco (+ CPF opcional)
//   3. POST /conectar cria a integração → devolve url_to_authenticate
//   4. abre esse link (nova aba) → usuário autoriza o banco
//   5. webhook/"Sincronizar" importa contas, cartões, transações e investimentos.
// Teste fechado: só a allowlist enxerga (gate no back e no front).
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AbaBloqueada, { useVePaywallCompleto } from '@/components/planos/AbaBloqueada';
import { podeVerOpenFinance, naAllowlistOpenFinance } from '@/lib/open-finance-access';
import { limiteConexoesOf, limiteDe, PLANO_LABEL } from '@/lib/plans';
import { isAdminEmail } from '@/lib/admin';
import { api } from '@/lib/api';
import IconeMarca from '@/components/ui/IconeMarca';
import AvisoCobertura, { type Cobertura } from '@/components/open-finance/AvisoCobertura';
import ImportarDesdeModal, { dataBR } from '@/components/open-finance/ImportarDesdeModal';
import { useMoedaBase } from '@/lib/moeda-base';
import { useEhAppIos } from '@/lib/useOrigem';
import { MOEDAS } from '@/lib/moeda';
import { noLimiteDeConexoes } from '@/lib/status-conexao-of';
import {
  docsDaInstituicao, conexaoEmpresarial, documentosDoConsentimento, textoDoQueFalta,
} from '@/lib/open-finance-docs';
import {
  Landmark, Plus, Loader2, RefreshCw, Trash2, CheckCircle2, AlertCircle,
  Clock, ShieldCheck, Search, ExternalLink, X, CalendarClock,
  Wrench, FileUp, Sparkles, ArrowRight, Scale, Info,
} from 'lucide-react';

const BRAND = '#61D17B';

type Conexao = {
  external_id: string;
  instituicao: string | null;
  status: string | null;
  ultimo_erro: string | null;
  ultima_sync: string | null;
  created_at: string;
  /** A conexão vive em OUTRO grupo seu (ex.: feita no pessoal, você está no
   *  compartilhado). O consentimento é da PESSOA, então ela aparece aqui de
   *  qualquer jeito — senão o caminho natural seria reconectar, e isso é um
   *  segundo consentimento cobrado pelo mesmo banco. */
  outro_grupo?: boolean;
  grupo_nome?: string | null;
  /** Quantas contas/cartões esta conexão já trouxe. Serve pra dizer "o cartão
   *  ainda está vindo" em vez de deixar o usuário achar que falhou e
   *  reconectar — o que gera um 2º consentimento cobrado. */
  contas_vinculadas?: number;
  cartoes_vinculados?: number;
  /** O veredito do BANCO sobre o cartão (migration 175). `null` = não sabemos
   *  — e aí a tela não afirma nada, que é melhor do que afirmar errado. */
  cartao_status?: CartaoStatus | null;
  /** Trilho da conexão ('polp-celcoin' é o atual; o "a partir de" só vale nele). */
  provider?: string | null;
  /** "Trazer movimentações a partir de" (migration 202). `null` = tudo. */
  importar_desde?: string | null;
};

/** Ver `statusCartao` em routes/openFinance.js — os nomes têm de bater. */
type CartaoStatus =
  | 'ok' | 'a_caminho' | 'temporario' | 'falta_titular'
  | 'indisponivel' | 'inexistente' | 'nao_pedido';

/**
 * O que dizer quando a conexão trouxe conta e nenhum cartão.
 *
 * ⚠️ O TEXTO ANTIGO MANDAVA RECONECTAR — e era o conselho errado. Relato de
 * 25/09/2026: o cliente removeu a conexão na Sora, removeu TODAS as conexões
 * pelo app do BTG e reconectou do zero, três vezes. A conta vinha, o cartão
 * não. Reconectar não traz o que o banco não está liberando, e cada volta
 * cria um consentimento novo, que a Polp cobra.
 *
 * Agora quem responde é o próprio banco (`GET /consents/{id}/resources`), e
 * cada status leva a uma AÇÃO diferente — inclusive "não faça nada".
 */
function textoCartaoAusente(status?: CartaoStatus | null) {
  switch (status) {
    case 'a_caminho':
      return 'O banco já liberou o cartão de crédito desta conexão e os dados ainda estão vindo. '
           + 'Não precisa reconectar — ele aparece sozinho.';
    // ⚠️ A doc da Celcoin separa este do `indisponivel` de propósito:
    // TEMPORARILY_UNAVAILABLE pede retry/polling, não aviso de encerramento.
    case 'temporario':
      return 'O banco está com os dados de cartão fora do ar no momento. Isso costuma voltar '
           + 'sozinho — reconectar não adianta.';
    case 'falta_titular':
      return 'O cartão está esperando a autorização dos outros titulares da conta. Enquanto todos '
           + 'não autorizarem no app do banco, ele não vem.';
    case 'indisponivel':
      return 'O banco não está liberando os dados de cartão desta conexão pelo Open Finance. '
           + 'Não é preciso reconectar: já tentamos e a resposta vem do banco.';
    case 'inexistente':
      return 'O banco não informou nenhum cartão de crédito nesta conexão. Se você tem cartão aqui, '
           + 'fale com a gente — reconectar não muda essa resposta.';
    // O único caso em que reconectar RESOLVE: o pedido saiu sem cartão (nosso).
    case 'nao_pedido':
      return 'Esta conexão foi criada sem a permissão de cartão de crédito. Reconecte o banco — '
           + 'desta vez o cartão vai junto no pedido.';
    default:
      return 'Esta conexão trouxe apenas contas, sem cartão de crédito. Se você tem cartão neste '
           + 'banco, fale com a gente que investigamos.';
  }
}
type Inst = { id: number | string; name?: string; institution_name?: string; logo_url?: string; image_url?: string; primary_color?: string;
  // Quais documentos o banco exige. A Polp devolve ["cpf"], ["cpf","cnpj"]…
  credentials?: string[];
  /** PERSONAL | BUSINESS | BOTH. ⚠️ É ELE que diz quais documentos mandar —
   *  `credentials` é DERIVADO dele e não distingue 'aceita os dois' de
   *  'exige os dois'. Ver docs/celcoin/institutions.txt. */
  type?: string };

// ⚠️ QUAL DOCUMENTO CADA BANCO PEDE — a regra é do doc da Celcoin, não nossa:
//   PERSONAL  → só o CPF (CNPJ é PROIBIDO).
//   BUSINESS  → CPF do operador/representante E o CNPJ da empresa.
//   BOTH      → só CPF (pessoal) OU CPF + CNPJ (empresarial).
//
// Ou seja: o CPF entra em TODOS os casos. A tela tratava CPF e CNPJ como
// excludentes (escolheu "Empresa" → mandava só o CNPJ), e a Celcoin recusava
// com 422 "O campo cpf é obrigatório para esta instituição" — relato de
// 23/09/2026, cliente com conta PJ que não conseguia conectar de jeito nenhum.
//
// ⚠️ O campo credentials NÃO basta pra decidir: ele é derivado do type e vem
// ["cpf","cnpj"] tanto em BUSINESS (exige os dois) quanto em BOTH (o CNPJ é
// opcional). Era essa ambiguidade que a tela lia como "escolha um".
// ⚠️ A REGRA MORA EM `lib/open-finance-docs.ts` (pura, com eval). Ela já
// falhou duas vezes nos dois sentidos — 422 de CPF em set/2026 e 422 de CNPJ
// em out/2026 — sempre porque "esta conexão é empresarial?" era respondida de
// um jeito na tela e de outro no envio. Aqui só se consulta.

const nomeInst = (i: Inst) => i.name || i.institution_name || `Banco ${i.id}`;
const logoInst = (i: Inst) => i.logo_url || i.image_url || null;

// Status da conexão → rótulo + cor (ícone + texto, nunca só cor).
function statusMeta(s?: string | null) {
  const k = (s || '').toLowerCase();
  if (k === 'updated')          return { label: 'Conectado',   cor: '#10b981', Icon: CheckCircle2 };
  if (k === 'login_error') return { label: 'Erro no login', cor: '#ef4444', Icon: AlertCircle };
  // 'error' é sincronização que falhou — não diz nada sobre o login no banco.
  if (k === 'error') return { label: 'Não atualizou', cor: '#ef4444', Icon: AlertCircle };
  if (k === 'waiting_user_input') return { label: 'Aguardando você autorizar', cor: '#f59e0b', Icon: Clock };
  return { label: 'Sincronizando…', cor: '#f59e0b', Icon: Clock };
}

// Data curta pro card. O toLocaleString cheio ("16/07/2026, 16:50:41") é longo
// demais pro mobile e empurrava a linha de status pra cima dos botões.
function quando(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)}h`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

export default function OpenFinancePage() {
  const { perfil, phone, plano, loading: carregandoPerfil } = useAuth();
  const vePaywall = useVePaywallCompleto();
  const moedaBase = useMoedaBase();
  // ⚠️ App de iPhone: nada se vende (lib/app-ios.ts) — sem contratar conexão,
  // sem portal do Stripe, sem "Ver planos". O resto da aba é igual.
  const ehIos = useEhAppIos();
  // ⚠️ O acesso depende do PLANO, que chega junto com o perfil. Enquanto ele não
  // carrega não dá pra decidir — sem isto, quem TEM acesso via a tela de "só na
  // assinatura" piscar antes do conteúdo.
  const liberado = isAdminEmail(perfil?.email) || podeVerOpenFinance(perfil?.email, phone, perfil);
  const indefinido = carregandoPerfil || (!perfil && !liberado);
  // Conexões são limitadas por plano (≠ contas, que no Premium são ilimitadas).
  // Franquia do plano + conexões contratadas à parte (R$6/mês cada). O vitalício
  // não tem franquia, então o limite dele é só o que ele paga.
  // A lista de acesso entra com o limite do Premium, seja qual for o plano:
  // espelho do backend (config/openFinanceAccess.js). Sem isso a conta de
  // testes (vitalícia, a da revisão da Apple) via o botão de conectar travado.
  const limiteConexoes = naAllowlistOpenFinance(perfil?.email, phone)
    ? limiteDe('premium', 'conexoes_of')
    : limiteConexoesOf(plano, {
      vitalicio: perfil?.vitalicio,
      conexoesPagas: perfil?.of_conexoes_pagas,
    });

  const [conexoes, setConexoes] = useState<Conexao[]>([]);
  /** Conexão além do direito do plano (migration 179). `null` = em dia, ou o
   *  servidor não soube dizer — e aí a tela fica idêntica à de sempre. */
  const [cobertura, setCobertura] = useState<Cobertura | null>(null);
  /** Pro botão do aviso levar ao card de contratar, que fica mais abaixo. */
  const contratarRef = useRef<HTMLDivElement | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [flash, setFlash] = useState('');
  const [sincronizando, setSincronizando] = useState('');
  /** Banco com a janela "a partir de quando trazer" aberta. */
  const [corte, setCorte] = useState<Conexao | null>(null);

  // Seletor de banco
  const [pickerOpen, setPickerOpen] = useState(false);
  const [insts, setInsts] = useState<Inst[]>([]);
  const [instLoading, setInstLoading] = useState(false);
  const [busca, setBusca] = useState('');
  const [instSel, setInstSel] = useState<Inst | null>(null);
  const [cpf, setCpf] = useState('');
  // ⚠️ CONTA PJ. O backend sempre aceitou `cnpj`, mas a tela só tinha campo de
  // CPF — então não havia como conectar conta empresarial, e o cliente ficava
  // sem entender o que estava errado. Dos 209 bancos da lista a maioria aceita
  // os dois (Nubank e PagBank, por exemplo, vêm ["cpf","cnpj"]).
  const [cnpj, setCnpj] = useState('');
  const [ehPj, setEhPj] = useState(false);
  // O que pedir ao banco e desde quando trazer — escolhidos ANTES de autorizar
  // (pedido de cliente, 10/12/2026). A tela do banco não deixa desmarcar nada:
  // quem decide o que é compartilhado é o pedido da Sora. O padrão é o de
  // sempre; o servidor valida (escopoConexaoOF) e resolve "hoje" no fuso de SP.
  const [escopo, setEscopo] = useState<'tudo' | 'cartao'>('tudo');
  const [trazerDesde, setTrazerDesde] = useState<'historico' | 'hoje'>('historico');
  const [conectando, setConectando] = useState(false);
  const [debugOut, setDebugOut] = useState('');
  // URL de autorização do banco — mostrada como LINK (window.open é bloqueado no
  // PWA / fora do clique direto). `authId` = modal aberto esperando a URL nascer.
  const [authUrl, setAuthUrl] = useState('');
  // Conexão cuja URL está sendo RENOVADA agora. Segura o polling abaixo:
  // sem isso ele podia preencher a URL VELHA (a que o banco recusa) antes
  // de a renovação responder, e o usuário abriria justamente a morta.
  const [renovando, setRenovando] = useState('');
  const [authNome, setAuthNome] = useState('');
  const [authId, setAuthId] = useState('');
  const [authLento, setAuthLento] = useState(false);
  const [authTry, setAuthTry] = useState(0);
  const fecharAuth = () => { setAuthUrl(''); setAuthId(''); setAuthLento(false); };

  async function diagnostico(id: string) {
    setDebugOut('Carregando…');
    try { setDebugOut(JSON.stringify(await api.openFinance.debug(id), null, 2)); }
    catch (e: any) { setDebugOut('Erro: ' + (e?.message || 'falhou')); }
  }

  const carregar = useCallback(async () => {
    try {
      const d = await api.openFinance.conexoes();
      setConexoes(d.conexoes || []);
      setCobertura((d as any).cobertura || null);
    }
    catch (e: any) { setErro(e.message || 'Não consegui carregar as conexões.'); }
    finally { setCarregando(false); }
  }, []);

  // Grupos do usuário — pra o seletor "mover para". Só serve pra quem tem mais
  // de um; falha em silêncio porque é acessório, não pode derrubar a tela.
  const [grupos, setGrupos] = useState<{ id: string; nome: string }[]>([]);
  useEffect(() => {
    if (!phone) return;
    api.grupos.listar(phone)
      .then((gs: any[]) => setGrupos(
        (gs || []).map((g) => ({ id: g.grupo_id || g.grupos?.id, nome: g.grupos?.nome || 'Grupo' }))
          .filter((g) => g.id),
      ))
      .catch(() => { /* acessório */ });
  }, [phone]);

  // Bancos: uma requisição só, compartilhada entre o prefetch e o clique.
  const instsReq = useRef<Promise<unknown> | null>(null);
  const carregarInsts = useCallback((mostrarErro: boolean) => {
    if (instsReq.current) return;
    setInstLoading(true);
    instsReq.current = api.openFinance.instituicoes()
      .then((d: any) => {
        const lista = d.instituicoes || [];
        setInsts(lista);
        // Lista vazia (a Polp engole erro e devolve []) não vira cache — senão
        // o seletor ficaria preso em "Nenhum banco encontrado" pra sempre.
        if (!lista.length) instsReq.current = null;
      })
      .catch((e: any) => {
        instsReq.current = null; // deixa tentar de novo no próximo clique
        if (mostrarErro) setErro(e?.message || 'Não consegui listar os bancos.');
      })
      .finally(() => setInstLoading(false));
  }, []);

  // Carrega conexões E já pré-carrega os bancos ao abrir a página: quando o
  // usuário toca em "Conectar banco" a lista costuma estar pronta (era o
  // "demora pra aparecer os bancos"). O prefetch é silencioso.
  useEffect(() => {
    if (indefinido) return;            // perfil ainda chegando: segura o skeleton
    if (!liberado) { setCarregando(false); return; }
    carregar();
    carregarInsts(false);
  }, [indefinido, liberado, carregar, carregarInsts]);

  // A URL de autorização nasce um instante DEPOIS do create. Em vez de segurar a
  // resposta do /conectar (eram ~7s), o modal abre na hora e a URL entra aqui.
  useEffect(() => {
    if (!authId || authUrl || renovando) return;
    let vivo = true;
    let tentativas = 0;
    const tick = async () => {
      if (!vivo) return;
      try {
        const r = await api.openFinance.autorizar(authId);
        if (!vivo) return;
        if (r.urlToAuthenticate) { setAuthUrl(r.urlToAuthenticate); return; }
        const s = (r.status || '').toString().toUpperCase();
        // Status "já autorizado": UPDATED no trilho Pluggy (v1) e AUTHORISED no
        // Celcoin (v2) — os dois provedores convivem.
        if (s === 'UPDATED' || s === 'AUTHORISED') {
          setAuthId(''); setFlash('Esse banco já está autorizado — toque em Sincronizar.'); return;
        }
        if (s === 'LOGIN_ERROR' || s === 'REJECTED') {
          setAuthId(''); setErro('O banco recusou a autorização. Conecte de novo e confira o CPF: tem de ser o do titular que entra no app do banco.'); return;
        }
        if (s === 'EXPIRED') {
          setAuthId(''); setErro('O consentimento expirou. Conecte de novo.'); return;
        }
      } catch { /* rede instável: segue tentando */ }
      if (!vivo) return;
      if (++tentativas >= 20) { setAuthLento(true); return; }
      setTimeout(tick, 700);
    };
    const t = setTimeout(tick, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [authId, authUrl, authTry, renovando]);

  // Já no limite do plano? Avisa aqui em vez de deixar o usuário escolher o
  // banco, digitar CPF e só então tomar 403 do backend.
  // Tentativa que o banco recusou não conta: conectar de novo a substitui.
  const noLimite = noLimiteDeConexoes(conexoes, limiteConexoes);

  function abrirPicker() {
    if (noLimite) {
      // ⚠️ VITALÍCIO não tem franquia: o limite dele é o que CONTRATOU. Dizer
      // "seu plano Premium permite 2" (o Premium dá 3) e "faça upgrade" (não há
      // upgrade pra quem é vitalício) mandava a pessoa pro lugar errado —
      // chamado de 03/12/2026, que leu isso como "não consigo conectar".
      const n = `${limiteConexoes} ${limiteConexoes === 1 ? 'conexão' : 'conexões'}`;
      setErro(perfil?.vitalicio
        ? `Você tem ${n} de banco contratada${limiteConexoes === 1 ? '' : 's'}, e ${limiteConexoes === 1 ? 'ela já está' : 'todas já estão'} em uso. ` +
          (ehIos ? 'Desconecte um banco pra trocar.' : 'Contrate mais uma logo abaixo, ou desconecte um banco pra trocar.')
        : `Seu plano ${PLANO_LABEL[plano] || ''} permite ${n} de banco. ` +
          'Desconecte um banco pra trocar, ou faça upgrade pra conectar mais.',
      );
      return;
    }
    setPickerOpen(true); setErro(''); setInstSel(null); setBusca('');
    if (!insts.length) carregarInsts(true);
  }

  const instsFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const base = q ? insts.filter(i => nomeInst(i).toLowerCase().includes(q)) : insts;
    return base.slice(0, 80);
  }, [insts, busca]);

  async function conectar() {
    if (!instSel) return;
    const nome = nomeInst(instSel);
    // Fonte ÚNICA: os mesmos documentos que a tela mostra são os que vão no
    // payload. Era a divergência entre esses dois pontos que descartava o CNPJ
    // já digitado em instituição que só atende empresa.
    const docs = documentosDoConsentimento({ inst: instSel, ehPj, cpf, cnpj });
    // Barra ANTES de gastar uma chamada: a Celcoin devolve 422 e o usuário só
    // veria um erro técnico de API, sem saber o que faltou preencher.
    if (docs.falta) {
      setErro(textoDoQueFalta(docs.falta, docs.empresarial));
      return;
    }
    setConectando(true); setErro('');
    try {
      const r = await api.openFinance.conectar({
        institution_id: instSel.id,
        // ⚠️ O CPF VAI SEMPRE — inclusive em conta PJ, onde ele identifica o
        // OPERADOR/REPRESENTANTE e acompanha o CNPJ. O CNPJ só acompanha
        // conexão EMPRESARIAL (proibido em instituição PERSONAL). Quem decide
        // isso é `documentosDoConsentimento`, a mesma função que o formulário
        // consulta pra saber se mostra o campo.
        cpf:  docs.cpf,
        cnpj: docs.cnpj,
        instituicao_nome: nome,
        // Só vai quando difere do padrão: sem escolha, o pedido é o de sempre.
        ...(escopo === 'cartao' ? { escopo } : {}),
        ...(trazerDesde === 'hoje' ? { importar_desde: 'hoje' } : {}),
      });
      // Abre o modal JÁ: se a URL veio no create, mostra o botão; senão o
      // polling preenche em ~1s. Recarregar a lista não bloqueia o modal.
      setPickerOpen(false);
      setAuthNome(nome); setAuthLento(false);
      if (r.urlToAuthenticate) setAuthUrl(r.urlToAuthenticate);
      else if (r.externalId) setAuthId(String(r.externalId));
      else {
        // ⚠️ NÃO PROMETER "em instantes". Era o texto antigo, e ele causava o
        // problema: as CONTAS chegam em segundos, mas o CARTÃO costuma demorar
        // horas (medido: 8 de 28 conexões, mediana de 5,7h). O usuário via só a
        // conta, concluía que falhou e reconectava — criando um consentimento
        // novo na Polp, cobrado, com o antigo ainda ativo.
        setFlash(escopo === 'cartao'
          ? 'Conexão iniciada! O cartão de crédito pode levar algumas horas pra aparecer — é normal, não precisa reconectar.'
          : 'Conexão iniciada! A conta aparece em segundos; o cartão de crédito pode levar algumas horas — é normal, não precisa reconectar.');
        setTimeout(() => setFlash(''), 12000);
      }
      carregar();
    } catch (e: any) {
      setErro(e.message || 'Não consegui conectar.');
    } finally { setConectando(false); }
  }

  async function sincronizar(id: string) {
    setSincronizando(id); setErro('');
    try {
      const r = await api.openFinance.sincronizar(id);
      await carregar();
      // Ainda falta você autorizar no banco? Abre a autorização em vez de "0 novas".
      if (r.pendente) {
        if (r.urlToAuthenticate) { setAuthUrl(r.urlToAuthenticate); setAuthNome('seu banco'); }
        else setFlash('Essa conexão ainda está aguardando sua autorização no banco.');
      } else {
        const n = r.novas ?? 0;
        setFlash(r.erro ? 'Não consegui sincronizar agora. Tente em instantes.'
          : r.falhas?.length ? 'A ligação com o banco falhou em parte: atualizei o que veio. Tente de novo em alguns minutos.'
          : n > 0 ? `Sincronizado! ${n} nova${n === 1 ? '' : 's'} transaç${n === 1 ? 'ão' : 'ões'} importada${n === 1 ? '' : 's'}.`
          : 'Tudo sincronizado — nada novo. ✅');
      }
      setTimeout(() => setFlash(''), 7000);
    } catch (e: any) { setErro(e.message || 'Não consegui sincronizar.'); }
    finally { setSincronizando(''); }
  }

  // Traz a conexão feita em outro grupo seu (ex.: o pessoal) pra este.
  // ⚠️ Move DADO — carteiras e transações mudam de grupo. Por isso confirma
  // antes e diz quantas contas vêm junto.
  async function trazer(id: string, nome: string | null, destinoId?: string, destinoNome?: string) {
    // ⚠️ O AVISO DIZ QUE É MUDANÇA, NÃO CÓPIA. Foi a primeira dúvida de quem
    // usou: "vai ficar nos dois, né?". Não vai — as contas e o histórico SAEM
    // do grupo de origem. Deixar isso implícito é deixar o usuário mover 300
    // transações achando que está duplicando.
    const aviso = `Mover ${nome || 'este banco'} para "${destinoNome || 'este grupo'}"?\n\n`
      + 'As contas, o histórico de transações e as faturas vão JUNTO — '
      + 'elas deixam de aparecer no grupo de origem.\n\n'
      + 'Não é cópia: o banco passa a existir em um grupo só. '
      + 'Você pode trazer de volta depois, sem autorizar de novo no banco.';
    if (!confirm(aviso)) return;
    setSincronizando(id); setErro('');
    try {
      const r = await api.openFinance.mover(id, destinoId);
      await carregar();
      const n = r.contas ?? 0;
      setFlash(r.jaEstava
        ? 'Esse banco já estava nesse grupo.'
        : `Pronto! ${n} cont${n === 1 ? 'a foi movida' : 'as foram movidas'} para "${destinoNome || 'este grupo'}".`);
      setTimeout(() => setFlash(''), 7000);
    } catch (e: any) { setErro(e.message || 'Não consegui mover o banco.'); }
    finally { setSincronizando(''); }
  }

  // Abre o modal na hora; quem busca a URL é o polling (feedback imediato em vez
  // de o botão ficar "morto" esperando a resposta).
  // ⚠️ RENOVA ANTES DE ABRIR. O `request_uri` de PAR é de USO ÚNICO: depois
  // do primeiro toque a MESMA URL responde "400 invalid_request_uri" para
  // sempre, e este botão reentregava exatamente ela (a Celcoin só a renova
  // no /recreate). O usuário ficava num laço que não tinha como dar certo —
  // medido num Santander real: duas tentativas em 55 min, as duas mortas.
  async function autorizar(id: string, nome: string | null) {
    setErro(''); setAuthUrl(''); setAuthLento(false);
    setAuthNome(nome || 'seu banco');
    // O modal abre JÁ (feedback imediato); quem preenche a URL é a renovação.
    setRenovando(id); setAuthId(id);
    try {
      const r = await api.openFinance.reautorizar(id);
      if (r?.jaAutorizada) {
        setAuthId('');
        setFlash('Esse banco já está autorizado — toque em Sincronizar.');
        return;
      }
      if (r?.urlToAuthenticate) setAuthUrl(r.urlToAuthenticate);
    } catch (e: any) {
      // O servidor explicou por que não renovou (provedor instável, autorização
      // que não existe mais): fecha o modal e mostra, em vez de ficar esperando.
      if (e?.status === 503 || e?.status === 404) { setAuthId(''); setErro(e.message); }
      // Outra falha (trilho legado, rede): o polling assume.
    } finally { setRenovando(''); }
  }

  async function desconectar(id: string, nome: string | null) {
    // ⚠️ DESCONECTAR ≠ CANCELAR A COBRANÇA. Esta rota apaga a conexão e revoga
    // o consentimento no provedor, mas NÃO toca na assinatura do Stripe — quem
    // paga conexão avulsa continua pagando. Medido quando este aviso foi
    // escrito: 2 clientes pagavam R$6 e R$12/mês por conexões que já tinham
    // desconectado, quase certamente achando que desconectar encerrava a conta.
    const pagas = Number(perfil?.of_conexoes_pagas) || 0;
    const aviso = pagas > 0
      ? `Desconectar ${nome || 'este banco'}?\n\nO histórico já importado continua na Sora.\n\n⚠️ Isto NÃO cancela a cobrança da conexão paga. Pra parar de pagar, use "Gerenciar cobrança" logo abaixo.`
      : `Desconectar ${nome || 'este banco'}? O histórico já importado continua na Sora.`;
    if (!confirm(aviso)) return;
    setConexoes(prev => prev.filter(c => c.external_id !== id));
    try { await api.openFinance.desconectar(id); } catch (e: any) { setErro(e.message); carregar(); }
  }

  // Modo grátis sem acesso: o paywall com a compra ali mesmo. ⚠️ Não quando há
  // aviso de cobertura — conexão além do direito tem prazo correndo, e esse
  // aviso não pode sumir atrás de uma tela de venda.
  // No app de iPhone, QUALQUER conta sem acesso cai aqui: o painel de "sem
  // acesso" abaixo explica os planos e oferece a conexão avulsa — é venda.
  if (!indefinido && !liberado && !cobertura && (ehIos || vePaywall)) {
    return <AbaBloqueada feature="open_finance" />;
  }

  return (
    <>
      {/* ⚠️ MESMO CONTAINER DAS OUTRAS ABAS (referência: /contas-bancarias).
          Era `max-w-3xl px-4`: estreito demais, o conteúdo ficava muito mais
          longe da sidebar que nas vizinhas, e o `px-4` ainda somava por cima
          do padding que o <main> do DashboardLayout já aplica. */}
      <div className="max-w-7xl mx-auto pb-20 space-y-6">
        {/* Hero */}
        <div className="space-y-3 pt-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl"
               style={{ background: `color-mix(in srgb, ${BRAND} 14%, transparent)` }}>
            <Landmark size={22} style={{ color: BRAND }} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Open Finance</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Conecte suas contas bancárias com segurança via Open Finance e deixe a Sora
            importar e atualizar seus saldos e transações automaticamente.
          </p>
        </div>

        {flash && (
          <div className="rounded-2xl border px-4 py-3 text-sm flex items-start gap-2"
               style={{ borderColor: `color-mix(in srgb, ${BRAND} 30%, transparent)`, background: `color-mix(in srgb, ${BRAND} 8%, transparent)` }}>
            <CheckCircle2 size={16} style={{ color: BRAND }} className="flex-shrink-0 mt-0.5" />
            <span className="text-foreground/90">{flash}</span>
          </div>
        )}
        {erro && (
          <div className="rounded-2xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-start gap-2" role="alert">
            <AlertCircle size={16} className="flex-shrink-0 mt-0.5" /> <span className="break-words">{erro}</span>
          </div>
        )}

        {/* ⚠️ ACIMA DE TUDO e fora do ramo `liberado`: quem está nesta
            situação quase sempre é vitalício ou sem plano, e pra esses o ramo
            de baixo mostra o convite de conectar — onde um aviso de prazo
            passaria despercebido. */}
        {cobertura && (
          <AvisoCobertura
            cobertura={cobertura}
            semVenda={ehIos}
            onContratar={() => contratarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          />
        )}

        {indefinido ? (
          /* Perfil a caminho: skeleton do card, pra não piscar "sem acesso". */
          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 space-y-4 animate-pulse" aria-busy="true">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-muted flex-shrink-0" />
              <div className="space-y-2">
                <div className="h-3 w-20 rounded bg-muted" />
                <div className="h-4 w-48 rounded bg-muted" />
              </div>
            </div>
            <div className="h-3 w-full rounded bg-muted" />
            <div className="h-3 w-4/5 rounded bg-muted" />
          </div>
        ) : !liberado ? (
          /* Sem acesso. O recurso NÃO está mais "em atualização" — está aberto,
             mas só pra assinatura (Básico 1 conexão, Premium 3). O vitalício
             fica de fora porque cada conexão custa mensalidade no agregador.
             Duas mensagens diferentes: quem paga uma vez × quem não assina. */
          <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-8">
            <div aria-hidden className="absolute -top-16 -right-12 w-52 h-52 rounded-full opacity-20 pointer-events-none"
                 style={{ background: `radial-gradient(circle, ${BRAND} 0%, transparent 60%)` }} />

            <div className="relative space-y-5">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl flex-shrink-0"
                      style={{ background: `color-mix(in srgb, ${BRAND} 16%, transparent)` }}>
                  <ShieldCheck size={22} style={{ color: BRAND }} />
                </span>
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest"
                        style={{ background: `color-mix(in srgb, ${BRAND} 14%, transparent)`, color: BRAND }}>
                    <Sparkles size={11} /> Novidade
                  </span>
                  <h2 className="text-xl font-bold text-foreground tracking-tight mt-1.5">
                    {perfil?.vitalicio ? 'Recurso dos planos por assinatura' : 'Conecte seu banco à Sora'}
                  </h2>
                </div>
              </div>

              <div className="space-y-3 text-sm text-muted-foreground leading-relaxed [&_b]:text-foreground [&_b]:font-semibold">
                <p>
                  O Open Finance traz <b>saldo, transações, fatura do cartão e investimentos</b> direto
                  do seu banco, sem digitar nada — com autorização pelo app do próprio banco e
                  <b> leitura apenas</b> (a Sora não movimenta dinheiro).
                </p>
                {perfil?.vitalicio ? (
                  <p>
                    Seu acesso vitalício <b>não tem mensalidade</b> — e é justamente por isso que a
                    conexão fica de fora dele: cada banco conectado tem um custo que se repete todo
                    mês pra nós, no sistema que faz a ponte com o seu banco.
                    Se quiser usar, dá pra contratar <b>por banco conectado</b>, sem mexer no resto
                    do seu plano.
                  </p>
                ) : (
                  <p>
                    Está no <b>Básico</b> (1 banco conectado) e no <b>Premium</b> (até 3 bancos).
                    Criar contas na mão continua ilimitado no Premium — o limite é só da conexão automática.
                  </p>
                )}
              </div>

              {/* ⚠️ `contratarRef` está nas DUAS instâncias de ContratarConexao
                  (aqui e no ramo `liberado`): só uma monta por vez, e o botão do
                  aviso de cobertura precisa alcançar a que estiver na tela — senão
                  ele fica morto justamente pro vitalício, que é o caso mais comum
                  do aviso. */}
              {perfil?.vitalicio ? (
                <div ref={contratarRef}>
                  <ContratarConexao primeiraCompra />
                </div>
              ) : (
                <a href="/planos"
                   className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-2xl text-white text-sm font-bold shadow-lg transition-all active:scale-[0.99]"
                   style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)`, minHeight: 44 }}>
                  Ver planos <ArrowRight size={16} />
                </a>
              )}

              {/* Recomendação OFX */}
              <div className="rounded-2xl border border-border bg-muted/40 p-4 flex items-start gap-3">
                <FileUp size={18} style={{ color: BRAND }} className="flex-shrink-0 mt-0.5" />
                <div className="text-sm text-muted-foreground leading-relaxed">
                  <p className="font-semibold text-foreground">Quer importar tudo agora?</p>
                  <p>
                    Enquanto a nova conexão não chega, você consegue trazer{' '}
                    <b className="text-foreground font-semibold">todas as suas transações de uma vez</b> pela
                    importação <b className="text-foreground font-semibold">OFX</b> em Transações — é rápido e traz
                    seu extrato completo. 😉
                  </p>
                </div>
              </div>

              <a href="/transacoes?importar=ofx"
                 className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-2xl text-white text-sm font-bold shadow-lg transition-all active:scale-[0.99]"
                 style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)`, minHeight: 44 }}>
                <FileUp size={17} /> Importar via OFX <ArrowRight size={16} />
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Quantas conexões o plano permite — o usuário precisa saber ANTES
                de escolher o banco. Só conexão é limitada; conta manual, não. */}
            {!carregando && limiteConexoes > 0 && (
              <p className="text-xs text-muted-foreground">
                <b className="text-foreground tabular">{conexoes.length}</b> de{' '}
                <b className="text-foreground tabular">{limiteConexoes}</b>{' '}
                {/* ⚠️ "do plano {label}" é ENGANOSO pro vitalício: pra ele o limite
                    não é franquia de plano nenhuma, é só o que ele contratou avulso
                    (franquia = 0). Dizer "do plano Premium" faz o número da tela
                    parecer arbitrário — daí "paguei uma conexão e só libera 1?". */}
                {limiteConexoes === 1 ? 'conexão' : 'conexões'}{' '}
                {perfil?.vitalicio ? 'contratadas' : `do plano ${PLANO_LABEL[plano]}`}
              </p>
            )}

            {/* Duas saídas quando bate o limite — QUALQUER plano compra a
                extra por R$6/mês (`ContratarConexao`, não é exclusivo do
                vitalício: só a UI escondia o botão dos assinantes depois da
                1ª compra — bug real de cliente, ago/2026). Básico ganha AINDA
                uma 2ª opção lado a lado: Premium já dá 3 de graça, que sai mais
                barato do que pagar avulso uma por uma se ele for conectar mais
                de uma. As duas opções ficam visíveis juntas — nunca escondendo
                uma atrás da outra. */}
            {!carregando && noLimite && !ehIos && (
              <div className="space-y-2">
                {!perfil?.vitalicio && plano === 'basico' && (
                  <div className="rounded-2xl border border-border bg-muted/40 p-3 flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      Vai conectar mais de um banco? O <b className="text-foreground">Premium</b> já
                      vem com <b className="text-foreground">3 conexões grátis</b>.
                    </p>
                    <a href="/planos"
                       className="flex-shrink-0 inline-flex items-center h-9 px-3 rounded-xl text-xs font-bold text-white"
                       style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)` }}>
                      Ver Premium
                    </a>
                  </div>
                )}
                <div ref={contratarRef}>
                  <ContratarConexao atual={perfil?.of_conexoes_pagas || 0} />
                </div>
              </div>
            )}

            {/* ⚠️ A SAÍDA. Quem paga conexão avulsa precisa conseguir PARAR de
                pagar aqui — foi onde ele comprou. Antes só existia
                "Desconectar", que remove o banco e mantém a cobrança, e o
                vitalício não via o portal em lugar nenhum do painel (o botão
                de /configuracoes era escondido pra ele). Medido: os 13
                pagantes eram todos vitalícios. */}
            {!ehIos && <GerenciarCobrancaConexao pagas={Number(perfil?.of_conexoes_pagas) || 0}
                                         assinatura={!!perfil?.of_assinatura_id} />}

            {/* ⚠️ GRUPO FORA DO REAL (migration 168). O Open Finance brasileiro
                só fala real: contas e cartões entram em real e cada lançamento é
                convertido pra moeda do grupo. A fatura fica em real (como no app
                do banco) e pagar/antecipar pela Sora é travado nesses cartões.
                Empréstimo, investimento e caixinha entram CONVERTIDOS pelo câmbio
                do dia e são regravados a cada sync — o valor deles acompanha o
                câmbio, que é o certo pra quem vive em outra moeda. A tela diz isso
                ANTES de a pessoa conectar — descobrir depois leria como defeito.
                Em grupo em real o bloco não existe e a tela fica idêntica. */}
            {moedaBase !== 'BRL' && (
              <div role="note" className="rounded-2xl border border-border bg-muted/40 p-4 flex gap-3">
                <Info size={18} className="flex-shrink-0 mt-0.5 text-muted-foreground" aria-hidden />
                <div className="space-y-1 text-xs text-muted-foreground leading-relaxed">
                  <p className="text-sm font-semibold text-foreground">
                    Seu grupo está em {MOEDAS[moedaBase].nome.toLowerCase()}
                  </p>
                  <p>
                    O Open Finance traz as <b className="text-foreground">contas e os cartões do banco em real</b>, e
                    cada lançamento é convertido para {MOEDAS[moedaBase].nome.toLowerCase()} pelo câmbio do dia.
                  </p>
                  <p>
                    A fatura do cartão continua em real, igual ao app do banco. O pagamento dela chega pelo
                    próprio banco — pagar ou antecipar pela Sora não fica disponível nesses cartões.
                  </p>
                  <p>
                    Empréstimos, investimentos e caixinhas entram convertidos pelo câmbio do dia, então o
                    valor deles acompanha o câmbio.
                  </p>
                </div>
              </div>
            )}

            {/* Ação principal */}
            <div className="flex flex-col sm:flex-row gap-2">
              <button onClick={abrirPicker} aria-disabled={noLimite}
                className={`flex-1 inline-flex items-center justify-center gap-2 h-12 rounded-2xl text-white text-sm font-bold shadow-lg transition-all active:scale-[0.99] ${noLimite ? 'opacity-50' : ''}`}
                style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)`, minHeight: 44 }}>
                <Plus size={17} /> Conectar banco
              </button>
              <button onClick={carregar} title="Atualizar lista"
                className="inline-flex items-center justify-center gap-2 h-12 px-4 rounded-2xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
                <RefreshCw size={15} /> Atualizar
              </button>
            </div>

            {/* Lista de conexões */}
            {carregando ? (
              // Skeleton no formato do card: reserva o espaço (sem pulo de layout)
              // e o carregamento parece mais curto que um spinner solto.
              <ul className="space-y-2.5" aria-busy="true">
                {[0, 1].map(i => (
                  <li key={i} className="rounded-2xl border border-border bg-card p-4 flex items-center gap-3 animate-pulse">
                    <div className="w-10 h-10 rounded-xl bg-muted flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-32 rounded bg-muted" />
                      <div className="h-3 w-24 rounded bg-muted" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : conexoes.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-border p-10 text-center space-y-2">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-muted">
                  <Landmark size={20} className="text-muted-foreground" />
                </div>
                <p className="text-sm font-medium text-foreground">Nenhum banco conectado ainda</p>
                <p className="text-xs text-muted-foreground">Toque em <b className="text-foreground">Conectar banco</b> pra começar.</p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {conexoes.map(c => {
                  const m = statusMeta(c.status);
                  const sinc = sincronizando === c.external_id;
                  return (
                    // Mobile: identificação em cima, ações numa linha própria — antes era
                    // tudo num flex só e os 4 botões (flex-shrink-0) esmagavam o texto,
                    // que vazava por baixo deles. Desktop (sm+) segue inline.
                    <li key={c.external_id} className="rounded-2xl border border-border bg-card p-4 sm:flex sm:items-center sm:gap-3">
                      <div className="flex items-start gap-3 sm:flex-1 sm:min-w-0">
                        {/* Logo oficial do banco — o mesmo acervo de public/brands
                            que a lista de transações usa. `IconeMarca` casa por
                            NOME ("Mercado Pago" → mercado-pago) e cai no ícone
                            genérico quando não conhece o banco. */}
                        <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center flex-shrink-0" style={{ background: 'hsl(var(--bg-muted))' }}>
                          <IconeMarca
                            nome={c.instituicao || ''}
                            size={40}
                            className="w-full h-full"
                            fallback={<Landmark size={18} className="text-muted-foreground" />}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{c.instituicao || 'Banco'}</p>
                          {/* flex-wrap: status e data quebram a linha em vez de vazar */}
                          <div className="flex flex-wrap items-center gap-x-1.5 text-xs">
                            <span className="inline-flex items-center gap-1 whitespace-nowrap" style={{ color: m.cor }}>
                              <m.Icon size={12} /> {m.label}
                            </span>
                            {c.ultima_sync && <span className="text-muted-foreground whitespace-nowrap">· {quando(c.ultima_sync)}</span>}
                          </div>
                          {/* Conectado com aviso (falha passageira) é âmbar; conexão
                              com problema, vermelho. Sem cortar o texto: é a
                              orientação do que fazer. */}
                          {c.ultimo_erro && (
                            <p className={`text-[11px] leading-relaxed mt-0.5 ${(c.status || '').toLowerCase() === 'updated' ? 'text-amber-600 dark:text-amber-400' : 'text-red-500'}`}>
                              {c.ultimo_erro}
                            </p>
                          )}

                          {/* "Trazer a partir de" (migration 202). Só no trilho
                              atual e só aqui no grupo da conexão (os dados dela
                              vivem nele). Diz o estado e é o próprio atalho. */}
                          {!c.outro_grupo && c.provider === 'polp-celcoin' && (
                            <button
                              type="button"
                              onClick={() => setCorte(c)}
                              className="mt-0.5 min-h-11 sm:min-h-0 sm:py-0.5 inline-flex items-center gap-1 text-left text-[11px] text-muted-foreground hover:text-foreground"
                            >
                              <CalendarClock size={11} className="flex-shrink-0" aria-hidden />
                              <span>
                                {c.importar_desde
                                  ? <>Movimentações a partir de {dataBR(c.importar_desde)}</>
                                  : <>Trazendo todo o histórico que o banco envia</>}
                                {' · '}<span className="font-semibold underline underline-offset-2">Alterar</span>
                              </span>
                            </button>
                          )}

                          {/* ⚠️ "O cartão ainda está vindo".
                              A conta chega em segundos; o CARTÃO costuma demorar
                              horas — medido: 8 de 28 conexões, mediana de 5,7h.
                              Sem este aviso o usuário via só a conta, concluía que
                              falhou e RECONECTAVA, criando um 2º consentimento que
                              a Polp cobra com o 1º ainda ativo (caso real: 3
                              reconexões numa noite, e o cartão apareceu sozinho).
                              Some assim que o cartão entra.

                              ⚠️ SÓ NAS PRIMEIRAS 48h. Numa conexão de três
                              semanas atrás sem cartão, a explicação verdadeira
                              quase sempre é "essa pessoa não tem cartão nesse
                              banco" — e aí "pode levar algumas horas" vira uma
                              informação falsa que só polui a tela. Medido: das
                              3 conexões sem cartão hoje, todas têm 10+ dias. */}
                          {!c.outro_grupo
                            && (c.contas_vinculadas ?? 0) > 0
                            && (c.cartoes_vinculados ?? 0) === 0
                            && Date.now() - new Date(c.created_at).getTime() < 48 * 3600 * 1000 && (
                            <p className="mt-1 text-[11px] leading-relaxed text-amber-600 dark:text-amber-400 flex items-start gap-1">
                              <Clock size={11} className="mt-0.5 flex-shrink-0" />
                              <span>
                                Conta conectada. Se você tem <b>cartão de crédito</b> neste banco, ele
                                pode levar algumas horas pra aparecer — é o banco liberando os dados,
                                não precisa reconectar.
                              </span>
                            </p>
                          )}
                          {/* ⚠️ DEPOIS DAS 48h SOBRAVA O SILÊNCIO — e era o silêncio
                              que empurrava o cliente pra reconexão em looping.
                              Relato de set/2026: ele desconectou e reconectou o BTG
                              duas vezes porque o cartão nunca veio, e nada na tela
                              dizia que a conexão só tinha trazido a conta. Cada
                              reconexão é um consentimento novo, que a Polp cobra.

                              ⚠️ MUDO, NÃO ÂMBAR, e o texto AFIRMA só o que é fato
                              ("trouxe apenas contas"). Para a maioria das conexões
                              velhas sem cartão a explicação verdadeira é "essa
                              pessoa não tem cartão nesse banco" — medido: as 3 sem
                              cartão tinham 10+ dias. Alarme ali seria ruído; a
                              frase factual responde "cadê meu cartão?" sem assustar
                              quem nunca teve um. */}
                          {!c.outro_grupo
                            && (c.contas_vinculadas ?? 0) > 0
                            && (c.cartoes_vinculados ?? 0) === 0
                            && Date.now() - new Date(c.created_at).getTime() >= 48 * 3600 * 1000 && (
                            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground flex items-start gap-1">
                              <Landmark size={11} className="mt-0.5 flex-shrink-0" aria-hidden />
                              <span>
                                {textoCartaoAusente(c.cartao_status)}{' '}
                                {/* O link só onde a ação É falar com o suporte. Nos
                                    casos em que o próprio banco já respondeu (a
                                    caminho, fora do ar, falta titular), pedir contato
                                    geraria um chamado que não tem o que resolver. */}
                                {(!c.cartao_status || c.cartao_status === 'inexistente') && (
                                  <a href="/ajuda?aba=suporte" className="font-semibold underline">Fale com a gente</a>
                                )}
                              </span>
                            </p>
                          )}
                          {/* ⚠️ Sem este aviso a conexão apareceria listada e as contas dela não,
                              o que confunde tanto quanto ela sumir. Diz ONDE ela vive e evita a
                              reconexão — que geraria consentimento e cobrança em dobro. */}
                          {/* ⚠️ Aviso + saída na MESMA linha de raciocínio. Só dizer
                              "está em outro grupo" deixaria a pessoa com um problema e
                              nenhuma ação — e a ação que ela inventaria é reconectar,
                              que é um segundo consentimento cobrado pelo mesmo banco. */}
                          {c.outro_grupo && (
                            <div className="mt-1.5">
                              <p className="text-[11px] text-muted-foreground leading-snug">
                                Conectado no grupo <strong className="text-foreground">{c.grupo_nome || 'outro'}</strong>.
                                {' '}As contas e transações deste banco ficam lá.
                              </p>
                              <button
                                onClick={() => trazer(c.external_id, c.instituicao, undefined, 'este grupo')}
                                disabled={sincronizando === c.external_id}
                                className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-50"
                                style={{ color: BRAND, background: `color-mix(in srgb, ${BRAND} 12%, transparent)` }}
                              >
                                {sincronizando === c.external_id ? 'Movendo…' : 'Trazer pra este grupo'}
                              </button>
                            </div>
                          )}

                          {/* ⚠️ A VOLTA. Sem isto, devolver o banco pro grupo pessoal exigia
                              trocar de grupo antes e achar o botão lá — o usuário testaria a
                              mudança e ficaria sem saída óbvia. Só aparece pra quem TEM outro
                              grupo; conta única não vê ruído nenhum. */}
                          {!c.outro_grupo && grupos.filter((g) => g.id !== perfil?.grupo_ativo?.id).length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-muted-foreground">Mover para:</span>
                              {grupos.filter((g) => g.id !== perfil?.grupo_ativo?.id).map((g) => (
                                <button
                                  key={g.id}
                                  onClick={() => trazer(c.external_id, c.instituicao, g.id, g.nome)}
                                  disabled={sincronizando === c.external_id}
                                  className="text-[11px] font-semibold rounded-lg px-2 py-1 border transition-colors text-muted-foreground hover:text-foreground disabled:opacity-50"
                                  style={{ border: '1px solid hsl(var(--border))' }}
                                >
                                  {sincronizando === c.external_id ? '…' : g.nome}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-3 sm:mt-0 sm:flex-nowrap sm:flex-shrink-0">
                        {/* Autorizar só onde falta autorização: numa falha de
                            sincronização ('error') o caminho é Sincronizar. */}
                        {(c.status || '').toLowerCase() !== 'updated'
                          && !(c.provider === 'polp-celcoin' && (c.status || '').toLowerCase() === 'error') && (
                          <button onClick={() => autorizar(c.external_id, c.instituicao)}
                            className="flex-1 min-w-[6.5rem] sm:flex-none h-11 px-3 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                            style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)`, minHeight: 44 }}>
                            <ExternalLink size={13} /> Autorizar
                          </button>
                        )}
                        <button onClick={() => sincronizar(c.external_id)} disabled={sinc}
                          className="flex-1 min-w-[6.5rem] sm:flex-none h-11 px-3 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-muted/40 inline-flex items-center justify-center gap-1.5 disabled:opacity-60 active:scale-[0.98] transition-transform"
                          style={{ minHeight: 44 }}>
                          {sinc ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Sincronizar
                        </button>
                        <button onClick={() => diagnostico(c.external_id)} title="Diagnóstico" aria-label="Diagnóstico"
                          className="h-11 w-11 rounded-xl border border-border text-[11px] font-bold text-muted-foreground hover:text-foreground flex-shrink-0"
                          style={{ minHeight: 44 }}>
                          diag
                        </button>
                        <button onClick={() => desconectar(c.external_id, c.instituicao)} title="Desconectar" aria-label="Desconectar banco"
                          className="h-11 w-11 rounded-xl flex items-center justify-center text-muted-foreground hover:text-red-500 hover:bg-red-500/10 flex-shrink-0"
                          style={{ minHeight: 44 }}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {corte && (
              <ImportarDesdeModal
                externalId={corte.external_id}
                banco={corte.instituicao || 'banco'}
                atual={corte.importar_desde || null}
                onClose={() => setCorte(null)}
                onSalvo={(msg) => {
                  setFlash(msg);
                  setTimeout(() => setFlash(''), 9000);
                  carregar();
                }}
              />
            )}

            {/* Diagnóstico (temporário) — resposta crua da Polp pra ajustar o mapeamento */}
            {debugOut && (
              <div className="rounded-2xl border border-border bg-card p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Diagnóstico (dev)</p>
                  <div className="flex gap-1.5">
                    <button onClick={() => navigator.clipboard?.writeText(debugOut)} className="h-8 px-2.5 rounded-lg border border-border text-[11px] font-bold text-muted-foreground hover:text-foreground">Copiar</button>
                    <button onClick={() => setDebugOut('')} className="h-8 px-2.5 rounded-lg border border-border text-[11px] font-bold text-muted-foreground hover:text-foreground">Fechar</button>
                  </div>
                </div>
                <pre className="text-[10px] leading-relaxed text-foreground/80 overflow-auto max-h-80 whitespace-pre-wrap break-words">{debugOut}</pre>
              </div>
            )}

            {/* ── O QUE ESPERAR DO OPEN FINANCE ──────────────────────────
                Cada item aqui saiu de um chamado real de suporte. Não é texto
                de marketing: é o que evita a pessoa achar que o painel está
                errado quando o comportamento é do BANCO. Ver o componente
                no fim do arquivo. */}
            <ObservacoesOpenFinance />

            {/* Segurança */}
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck size={14} className="text-emerald-500" />
              Conexão via Open Finance regulada — você autoriza no ambiente do banco, sem senha aqui.
            </div>
          </>
        )}
      </div>

      {/* ── Autorizar no banco (link direto — window.open é bloqueado no PWA) ── */}
      {(authUrl || authId) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={fecharAuth}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-sm bg-card rounded-3xl border border-border shadow-2xl p-6 text-center space-y-4" onClick={e => e.stopPropagation()}>
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mx-auto" style={{ background: `color-mix(in srgb, ${BRAND} 14%, transparent)` }}>
              <ShieldCheck size={26} style={{ color: BRAND }} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">Autorize no {authNome}</h2>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                Toque abaixo pra abrir o ambiente seguro do banco e autorizar o compartilhamento.
                Precisa estar <b className="text-foreground">logado no banco</b>. Depois, volte aqui e toque em <b className="text-foreground">Sincronizar</b>.
              </p>
            </div>

            {authUrl ? (
              <a href={authUrl} target="_blank" rel="noopener noreferrer"
                 className="flex items-center justify-center gap-2 h-12 rounded-2xl text-white text-sm font-bold shadow-lg animate-[slide-up_300ms_ease-out_both]"
                 style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)`, minHeight: 44 }}>
                <ExternalLink size={17} /> Abrir {authNome}
              </a>
            ) : authLento ? (
              // O link não veio: em vez de spinner infinito, dá saída.
              <div className="space-y-3" role="alert">
                <p className="text-sm text-amber-600 dark:text-amber-400">
                  O banco está demorando pra devolver o link seguro.
                </p>
                <button onClick={() => { setAuthLento(false); setAuthTry(t => t + 1); }}
                  className="w-full h-12 rounded-2xl border border-border text-sm font-bold text-foreground hover:bg-muted/40"
                  style={{ minHeight: 44 }}>
                  Tentar de novo
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 h-12 rounded-2xl border border-dashed border-border text-sm font-semibold text-muted-foreground"
                   style={{ minHeight: 44 }} aria-live="polite">
                <Loader2 size={16} className="animate-spin" /> Preparando o link seguro…
              </div>
            )}

            <button onClick={fecharAuth} className="text-xs font-semibold text-muted-foreground hover:text-foreground">Fechar</button>
          </div>
        </div>
      )}

      {/* ── Seletor de banco ── */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" onClick={() => setPickerOpen(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-md bg-card rounded-3xl border border-border shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 className="font-bold text-foreground">{instSel ? 'Confirmar conexão' : 'Escolha seu banco'}</h2>
              <button onClick={() => setPickerOpen(false)} className="p-1.5 rounded-xl hover:bg-muted"><X size={18} /></button>
            </div>

            {!instSel ? (
              <>
                <div className="p-4 border-b border-border">
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input value={busca} onChange={e => setBusca(e.target.value)} autoFocus placeholder="Buscar banco…"
                      className="w-full h-11 pl-9 pr-3 rounded-xl bg-background border border-border text-sm focus:outline-none focus:border-primary" />
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-2 overscroll-contain">
                  {instLoading && !insts.length ? (
                    [0, 1, 2, 3, 4, 5].map(i => (
                      <div key={i} className="flex items-center gap-3 px-3 py-2.5 animate-pulse">
                        <div className="w-9 h-9 rounded-lg bg-muted flex-shrink-0" />
                        <div className="h-3.5 rounded bg-muted" style={{ width: `${45 + ((i * 13) % 35)}%` }} />
                      </div>
                    ))
                  ) : instsFiltradas.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">Nenhum banco encontrado.</p>
                  ) : instsFiltradas.map(i => (
                    <button key={i.id} /* trocar de banco zera a escolha: o próximo pode não aceitar CNPJ */
                      onClick={() => { setInstSel(i); setEhPj(false); setEscopo('tudo'); setTrazerDesde('historico'); }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-muted/50 active:bg-muted/70 text-left transition-colors"
                      style={{ minHeight: 44 }}>
                      <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center overflow-hidden flex-shrink-0">
                        {logoInst(i)
                          /* eslint-disable-next-line @next/next/no-img-element */
                          ? <img src={logoInst(i)!} alt="" width={36} height={36} loading="lazy" decoding="async" className="w-full h-full object-contain" />
                          : <Landmark size={16} className="text-muted-foreground" />}
                      </div>
                      <span className="text-sm font-medium text-foreground truncate">{nomeInst(i)}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              /* Rola por dentro: com as escolhas de conexão o conteúdo passa da
                 altura do modal (85dvh) em celular pequeno, e o modal corta o
                 excesso — o botão "Autorizar" ficava fora de alcance. */
              <div className="p-5 space-y-4 overflow-y-auto overscroll-contain min-h-0">

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-muted flex items-center justify-center overflow-hidden flex-shrink-0">
                    {logoInst(instSel)
                      /* eslint-disable-next-line @next/next/no-img-element */
                      ? <img src={logoInst(instSel)!} alt="" className="w-full h-full object-contain" />
                      : <Landmark size={18} className="text-muted-foreground" />}
                  </div>
                  <p className="font-semibold text-foreground">{nomeInst(instSel)}</p>
                </div>
                {/* ⚠️ O BANCO DIZ QUAL DOCUMENTO PEDE — e em conta PJ ele pede os
                    DOIS. Ver `docsDaInstituicao` acima: PERSONAL = só CPF,
                    BUSINESS = CPF do representante + CNPJ, BOTH = CPF sozinho ou
                    CPF + CNPJ. O CPF nunca sai de cena; era escondê-lo ao marcar
                    "Empresa" que produzia o 422 da Celcoin. */}
                {(() => {
                  const { soEmpresa, podeEscolher } = docsDaInstituicao(instSel);
                  // ⚠️ A MESMA função que o envio usa. Se o campo aparece
                  // aqui, o valor digitado nele vai no payload — não existe
                  // mais um critério pra mostrar e outro pra mandar.
                  const comoEmpresa = conexaoEmpresarial(instSel, ehPj);
                  return (
                    <>
                      {podeEscolher && (
                        <div className="inline-flex p-1 rounded-xl bg-muted/60" role="group" aria-label="Tipo de conta">
                          {([[false, 'Pessoa física'], [true, 'Empresa (PJ)']] as const).map(([v, label]) => (
                            <button key={label} type="button" role="switch" aria-checked={ehPj === v}
                              onClick={() => setEhPj(v)}
                              className={`px-3.5 h-9 rounded-lg text-xs font-bold transition-all ${
                                ehPj === v ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                      {soEmpresa && (
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          Este banco atende <strong className="text-foreground">apenas contas empresariais</strong>.
                        </p>
                      )}
                      {/* ⚠️ SEMPRE VISÍVEL. Em PJ ele identifica quem autoriza. */}
                      <div>
                        <label htmlFor="of-cpf" className="block text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1">
                          {comoEmpresa ? 'CPF do representante' : 'CPF'}
                        </label>
                        <input id="of-cpf" value={cpf} onChange={e => setCpf(e.target.value)} inputMode="numeric" placeholder="000.000.000-00"
                          className="w-full h-11 px-3 rounded-xl bg-background border border-border text-sm tabular-nums focus:outline-none focus:border-primary" />
                        {comoEmpresa && (
                          <p className="mt-1.5 text-[11px] text-muted-foreground leading-relaxed">
                            O banco exige o CPF de quem responde pela empresa — é essa pessoa que autoriza o acesso.
                          </p>
                        )}
                      </div>
                      {comoEmpresa && (
                        <div>
                          <label htmlFor="of-cnpj" className="block text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1">
                            CNPJ da empresa
                          </label>
                          <input id="of-cnpj" value={cnpj} onChange={e => setCnpj(e.target.value)} inputMode="numeric" placeholder="00.000.000/0000-00"
                            className="w-full h-11 px-3 rounded-xl bg-background border border-border text-sm tabular-nums focus:outline-none focus:border-primary" />
                        </div>
                      )}
                    </>
                  );
                })()}
                <EscolhaConexao
                  titulo="O que conectar" nome="of-escopo" valor={escopo} aoMudar={setEscopo}
                  opcoes={[
                    { v: 'tudo', rotulo: 'Conta e cartão', ajuda: 'Saldo, Pix e compras no cartão entram sozinhos.' },
                    { v: 'cartao', rotulo: 'Só o cartão de crédito', ajuda: 'A conta corrente fica de fora: você segue lançando ela à mão ou pelo WhatsApp.' },
                  ]} />
                {/* Itaú (Arisson, 11/12/2026): a Sora pede só o cartão e mesmo
                    assim a tela do banco exige marcar uma conta. A sincronização
                    ignora a conta (escopoConexaoOF.conexaoSoCartao no backend). */}
                {escopo === 'cartao' && (
                  <p className="text-xs text-muted-foreground leading-relaxed -mt-1">
                    Se a tela do banco pedir pra marcar também a conta corrente, pode marcar: a Sora
                    traz só o cartão.
                  </p>
                )}
                <EscolhaConexao
                  titulo="Trazer movimentações" nome="of-trazer" valor={trazerDesde} aoMudar={setTrazerDesde}
                  opcoes={[
                    { v: 'historico', rotulo: 'Dos últimos meses', ajuda: 'O histórico recente que o banco enviar.' },
                    { v: 'hoje', rotulo: 'Só a partir de hoje', ajuda: 'Nada antigo entra. Dá pra mudar depois em "Movimentações a partir de".' },
                  ]} />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Ao continuar, abrimos o ambiente seguro do banco pra você autorizar o acesso. A Sora
                  nunca vê sua senha.
                </p>
                {/* O erro também precisa aparecer AQUI: o aviso da página fica atrás
                    da janela, e a pessoa via só "Iniciando…" e a mesma tela de volta
                    (Erivelto, 31/12/2026). */}
                {erro && (
                  <p role="alert" className="text-xs leading-relaxed text-red-600 dark:text-red-400 flex items-start gap-1.5">
                    <AlertCircle size={14} className="flex-shrink-0 mt-0.5" /> <span className="break-words">{erro}</span>
                  </p>
                )}
                <div className="flex gap-2">
                  <button onClick={() => setInstSel(null)} className="h-11 px-4 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground">Voltar</button>
                  <button onClick={conectar} disabled={conectando}
                    className="flex-1 h-11 rounded-xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)` }}>
                    {conectando ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}
                    {conectando ? 'Iniciando…' : 'Autorizar no banco'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Escolha de duas opções na hora de conectar (o que pedir / desde quando).
// Rádio nativo: teclado (setas) e leitor de tela funcionam sem código extra.
function EscolhaConexao<T extends string>({ titulo, nome, valor, aoMudar, opcoes }: {
  titulo: string; nome: string; valor: T; aoMudar: (v: T) => void;
  opcoes: { v: T; rotulo: string; ajuda: string }[];
}) {
  return (
    <fieldset>
      <legend className="block text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">{titulo}</legend>
      <div className="grid gap-2">
        {opcoes.map((o) => {
          const marcado = valor === o.v;
          return (
            <label key={o.v}
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40 ${
                marcado ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}>
              <input type="radio" name={nome} value={o.v} checked={marcado} onChange={() => aoMudar(o.v)}
                className="mt-0.5 h-4 w-4 flex-shrink-0 accent-[#61D17B]" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{o.rotulo}</span>
                <span className="block text-xs text-muted-foreground leading-relaxed">{o.ajuda}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Contratar conexão avulsa — qualquer plano compra, quando bate no limite.
//
// Cada plano tem uma franquia grátis (Básico 1 · Premium 3 · Platinum 5 · vitalício
// 0, porque ele não paga mensalidade nenhuma). Além dela — pra QUALQUER plano,
// não só o vitalício — dá pra somar quantas conexões quiser, uma por uma, cada
// uma numa assinatura própria (separada da do plano).
//
// O anual aparece porque a taxa do cartão come ~12% de uma cobrança de R$ 6 —
// no anual cai pra ~1%. Quem escolher mensal não perde nada; quem escolher
// anual paga menos e a gente recebe melhor.
//
// `atual` = quantas conexões PAGAS ele já tem (0 se ainda não comprou nenhuma —
// vale tanto pro vitalício na 1ª compra quanto pro assinante que só usou a
// franquia grátis até agora e está comprando a 1ª extra).
// `primeiraCompra` = está no painel de boas-vindas do vitalício (zero conexões
// de qualquer tipo) — só aí faz sentido o texto "seu acesso vitalício continua
// sem mensalidade". Fora dali (`noLimite` de qualquer plano) o usuário já tem
// pelo menos uma conexão (grátis ou paga) e só está somando mais uma.
//
// ⚠️ O POST manda a quantidade TOTAL da assinatura, não um incremento — a rota
// (`/api/stripe/conexao-of`) faz `subscriptionItems.update({ quantity: qtd })`.
// Reenviar sempre `1` fazia a 2ª tentativa "atualizar" a assinatura existente
// DE VOLTA pra 1, sem aumentar nada — é por isso que o cliente vitalício que já
// tinha 1 conexão paga não conseguia comprar a 2ª: o componente nem aparecia
// mais depois da 1ª compra (`liberado` vira true), e ao reaparecer tem de
// mandar `atual + 1`, não `1`.
// ─────────────────────────────────────────────────────────────────────────────
// A saída: cancelar/gerenciar a conexão paga.
//
// ⚠️ POR QUE ISTO EXISTE. A conexão avulsa (R$6/mês) é uma assinatura Stripe
// SEPARADA da do plano. Quem é vitalício não tinha NENHUM caminho pra cancelá-la
// no painel: o botão do portal em /configuracoes era escondido pra ele
// (`!isVitalicio`), /planos esconde o bloco recorrente inteiro, e "Desconectar"
// aqui só remove o banco — a cobrança segue. Enquanto isso, o texto do checkout
// promete "dá pra cancelar quando quiser".
//
// Medido quando isto foi escrito: os 13 clientes que pagavam conexão eram TODOS
// vitalícios (11 assinaturas ativas, R$ 198/mês), e 2 deles pagavam por conexão
// que já tinham desconectado.
//
// Abre o Customer Portal do Stripe, que só precisa de `stripe_customer_id` —
// que o vitalício ganha justamente ao contratar a conexão.
// ─────────────────────────────────────────────────────────────────────────────
function GerenciarCobrancaConexao({ pagas, assinatura = false }: { pagas: number; assinatura?: boolean }) {
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');

  // ⚠️ PAGAMENTO QUE NÃO PASSOU (relato do Bruno, 28/12/2026). Com a cobrança
  // mensal recusada, o webhook zera `of_conexoes_pagas`, mas a assinatura
  // continua (`of_assinatura_id`) e o Stripe ainda tenta de novo. Antes isto
  // sumia justamente aí: a pessoa queria trocar o cartão e não achava onde.
  // Assinatura encerrada limpa `of_assinatura_id`, então sem ela não há nada.
  const pagamentoFalhou = pagas <= 0 && assinatura;
  if (pagas <= 0 && !pagamentoFalhou) return null;   // sem cobrança, nada a gerenciar

  async function abrir() {
    setErro(''); setIndo(true);
    try {
      const r = await fetch('/api/stripe/portal', { method: 'POST' });
      const d = await r.json();
      if (d.url) window.location.href = d.url;
      else { setErro(d.erro || 'Não consegui abrir a área de cobrança.'); setIndo(false); }
    } catch {
      setErro('Falha de conexão. Tente de novo.'); setIndo(false);
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-border/60 p-3.5"
         style={{ background: 'hsl(var(--bg-card) / 0.5)' }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          {pagamentoFalhou ? (<>
            <p className="text-[13px] font-semibold text-foreground">
              O pagamento da sua conexão não passou
            </p>
            <p className="text-[11.5px] text-muted-foreground mt-0.5 leading-relaxed">
              Troque o cartão em Gerenciar cobrança para manter o banco conectado.
            </p>
          </>) : (<>
            <p className="text-[13px] font-semibold text-foreground">
              Você paga por {pagas} {pagas === 1 ? 'conexão' : 'conexões'}
            </p>
            <p className="text-[11.5px] text-muted-foreground mt-0.5 leading-relaxed">
              Cancele ou troque o cartão quando quiser. O banco continua conectado até o
              fim do período já pago.
            </p>
          </>)}
        </div>
        <button onClick={abrir} disabled={indo}
          className="flex-shrink-0 inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-foreground/5 transition-colors disabled:opacity-60"
          style={{ minHeight: 44 }}>
          {indo ? <Loader2 size={14} className="animate-spin" /> : <ExternalLink size={14} />}
          Gerenciar cobrança
        </button>
      </div>
      {erro && <p role="alert" className="mt-2 text-[11.5px] text-red-500">{erro}</p>}
    </div>
  );
}

function ContratarConexao({ atual = 0, primeiraCompra = false }: { atual?: number; primeiraCompra?: boolean }) {
  const [intervalo, setIntervalo] = useState<'mensal' | 'anual'>('mensal');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const proximaQtd = atual + 1;

  async function contratar() {
    if (enviando) return;
    setEnviando(true); setErro('');
    try {
      const r = await fetch('/api/stripe/conexao-of', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade: proximaQtd, intervalo }),
      });
      const d = await r.json().catch(() => ({}));
      if (d?.url) { window.location.href = d.url; return; }
      // Já assinava e só mudou a quantidade — recarrega pra tela liberar.
      if (d?.ok) { window.location.reload(); return; }
      setErro(d?.erro || 'Não consegui abrir o pagamento. Tente de novo.');
    } catch {
      setErro('Não consegui abrir o pagamento. Tente de novo.');
    } finally { setEnviando(false); }
  }

  return (
    <div className="rounded-2xl border border-border p-4 space-y-3">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Como pagar">
        {([
          { v: 'mensal' as const, titulo: 'R$ 6/mês', sub: 'por banco conectado' },
          { v: 'anual'  as const, titulo: 'R$ 60/ano', sub: 'dois meses de graça' },
        ]).map((o) => {
          const on = intervalo === o.v;
          return (
            <button key={o.v} onClick={() => setIntervalo(o.v)} role="radio" aria-checked={on}
              className="rounded-xl p-3 text-left transition-all"
              style={{
                minHeight: 44,
                border: `1px solid ${on ? BRAND : 'hsl(var(--border))'}`,
                background: on ? `color-mix(in srgb, ${BRAND} 10%, transparent)` : 'transparent',
              }}>
              <span className="block text-sm font-bold text-foreground">{o.titulo}</span>
              <span className="block text-[11px] text-muted-foreground">{o.sub}</span>
            </button>
          );
        })}
      </div>

      <button onClick={contratar} disabled={enviando}
        className="w-full inline-flex items-center justify-center gap-2 h-12 px-5 rounded-2xl text-white text-sm font-bold shadow-lg disabled:opacity-60 transition-all active:scale-[0.99]"
        style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)`, minHeight: 44 }}>
        {enviando ? <Loader2 size={16} className="animate-spin" /> : <Landmark size={16} />}
        {enviando ? 'Abrindo…' : primeiraCompra ? 'Conectar meu banco' : 'Contratar mais uma conexão'}
      </button>

      {erro && <p role="alert" className="text-xs text-red-500">{erro}</p>}

      <p className="text-[11px] text-muted-foreground leading-relaxed">
        {primeiraCompra
          ? 'Cobrado por banco conectado. Dá pra cancelar quando quiser — o banco fica conectado até o fim do período que você já pagou. Seu acesso vitalício ao resto da Sora continua igual, sem mensalidade.'
          : atual > 0
            ? <>Você já paga por <b className="text-foreground">{atual}</b> {atual === 1 ? 'conexão extra' : 'conexões extras'}. Isto soma mais uma na mesma cobrança — o valor sobe proporcional ao que falta pra fechar o mês.</>
            : 'Isto soma mais um banco além dos que já vêm de graça no seu plano, numa cobrança à parte da assinatura. Cancela quando quiser.'}
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Observações sobre o Open Finance
//
// ⚠️ CADA ITEM SAIU DE UM CHAMADO REAL. A ordem é por frequência de dúvida:
// segurança primeiro (é o que trava a decisão de conectar), depois os
// comportamentos do BANCO que fazem o painel parecer errado sem estar — o da
// fatura em aberto na frente, porque é o único sem solução do nosso lado.
//
// Escrito em tom de expectativa, não de desculpa: dizer "o banco não manda o
// limite" antes de a pessoa descobrir sozinha é a diferença entre um ajuste de
// 10 segundos e um chamado de "meu cartão está bugado".
// ═══════════════════════════════════════════════════════════════════════════
function ObservacoesOpenFinance() {
  const itens = [
    {
      Icon: ShieldCheck,
      cor: '#10b981',
      titulo: 'Por que é seguro',
      corpo: (
        <>
          Você autoriza <b>dentro do ambiente do seu banco</b> — a Sora nunca vê sua senha,
          nem seu token, nem tem como movimentar dinheiro. O acesso é <b>somente leitura</b>:
          lemos saldos, extrato, faturas e posições de investimento, e só. Não existe função de
          pagamento ou transferência nesta integração.
          {' '}Você revoga quando quiser, aqui ou no app do seu banco, e o acesso encerra na hora.
        </>
      ),
    },
    {
      // ⚠️ ESTE ITEM É DIFERENTE DOS OUTROS: não é algo que o usuário resolve,
      // é um limite do dado que o banco manda. Por isso vem logo depois da
      // segurança — é a dúvida nº 1 de quem conecta cartão ("por que não bate
      // com o app do banco?") e a única cuja resposta é "não vai bater sempre".
      //
      // O texto começa pelo que é EXATO (fatura fechada = número do banco;
      // medido: 34 dos 36 cartões de OF da base têm fatura publicada) antes de
      // falar do que é estimativa. Abrir pela limitação faria a pessoa duvidar
      // do número inteiro, quando na prática só o ciclo em aberto oscila.
      //
      // ⚠️ SOBRE CITAR "USO DE PIX NO CRÉDITO": é redação escolhida pelo dono,
      // depois de eu levantar a ressalva. Registrado aqui pra ninguém "corrigir"
      // achando que é engano — mas a nuance técnica continua valendo: pela
      // Polp, o que atrapalha o cálculo é o cartão TER um limite separado
      // (Limite Pix no Crédito / NuPay), não a pessoa USAR a função. Quem tem o
      // sublimite carrega a imprecisão mesmo sem nunca usar Pix no crédito.
      //
      // Índigo, e não violeta: o card "nome estranho" logo abaixo já usa
      // #a855f7 e os dois ficariam indistinguíveis lado a lado no grid. O peso
      // do item vem do ícone + título, nunca da cor sozinha (color-not-only).
      Icon: Scale,
      cor: '#6366f1',
      titulo: 'A fatura em aberto é uma estimativa',
      corpo: (
        <>
          Assim que o banco <b>fecha</b> a fatura, a Sora passa a mostrar o número
          dela — essa bate com o app. Antes disso, a fatura do mês é montada aqui a
          partir dos lançamentos e pode ficar alguns reais acima ou abaixo.
          {' '}Isso pode acontecer devido a dois casos conhecidos: cartões que têm um{' '}
          <b>limite separado</b> (como o Limite Pix no Crédito) e o{' '}
          <b>adiantamento de fatura</b> — antecipar um valor antes do fechamento
          chega pra gente de forma idêntica a pagar uma fatura já fechada.
          {/* ⚠️ `span block` e NÃO `<p>`: o corpo já é renderizado dentro de um
              <p> lá embaixo, e <p> dentro de <p> é HTML inválido — o navegador
              fecha o primeiro sozinho e a formatação quebra. */}
          <span className="block mt-2">
            Dessa forma, fazer o uso de Pix no Crédito e adiantar um valor da fatura
            antes do fechamento pode gerar divergências entre a fatura mostrada no
            app e no banco. Os <b>lançamentos</b> continuam corretos; mas se houver
            grande diferença entre a fatura no app e no banco, você poderá abrir um
            chamado conosco na aba{' '}
            <a href="/ajuda?aba=suporte" className="underline underline-offset-2 hover:text-foreground">
              Relatar um problema
            </a>{' '}
            para analisarmos se há possíveis transações duplicadas sendo contadas no
            valor da fatura.
          </span>
        </>
      ),
    },
    {
      Icon: Search,
      cor: '#0ea5e9',
      titulo: 'Alguns bancos mandam a mesma compra duas vezes',
      corpo: (
        <>
          Acontece, e não é erro seu nem nosso — é o banco reenviando o lançamento.
          Se um valor no painel não bater com o do aplicativo, chame o{' '}
          <b>Detetive Watson</b> na aba Agentes: ele varre o período e mostra as
          duplicadas com a prova de por que são duplicadas, pra você apagar em um
          clique. Se mesmo assim a conta não fechar,{' '}
          <a href="/ajuda?aba=suporte" className="underline underline-offset-2 hover:text-foreground">
            nos avise em Relatar um problema
          </a>{' '}
          — a gente investiga com os dados do seu banco.
        </>
      ),
    },
    {
      Icon: Wrench,
      cor: '#f59e0b',
      titulo: 'Limite e fechamento do cartão você preenche',
      corpo: (
        <>
          O Open Finance <b>não envia o limite total</b> do cartão, e vários bancos também não
          enviam o <b>dia de fechamento</b>. Sem isso a barra de limite fica vazia e a fatura
          pode ser calculada pelo mês-calendário em vez do ciclo real.
          {' '}É rápido de resolver: abra o cartão em{' '}
          <a href="/cartao-de-credito" className="underline underline-offset-2 hover:text-foreground">
            Cartão de crédito
          </a>{' '}
          e preencha os dois na edição. Depois disso a Sora usa o ciclo certo — e o que você
          digitou não é sobrescrito pela sincronização.
        </>
      ),
    },
    {
      Icon: Sparkles,
      cor: '#a855f7',
      titulo: 'O nome que vem do banco pode ser estranho',
      corpo: (
        <>
          Cada banco manda o nome do jeito dele. O Nubank, por exemplo, envia o cartão como{' '}
          <b>gold</b> ou <b>platinum</b> — que é o nome do produto, não do banco. Outros mandam
          só <b>Banco</b>.
          {' '}Você pode renomear como preferir na edição da conta ou do cartão, e o histórico
          acompanha. Vale usar um nome que <b>comece com o banco</b> (ex.:{' '}
          <b>Nubank Crédito</b>): é assim que a Sora reconhece a instituição e passa a mostrar a{' '}
          <b>logo oficial</b> dela nas transações, nos cards e aqui nesta tela.
        </>
      ),
    },
    {
      Icon: FileUp,
      cor: '#64748b',
      titulo: 'O histórico começa na data da conexão',
      corpo: (
        <>
          Ao conectar, o banco envia uma janela de meses para trás — não a sua vida inteira.
          Por isso faturas antigas podem aparecer com menos lançamentos do que tiveram de
          verdade. Isso se resolve sozinho com o tempo, e não afeta o mês corrente.
          {' '}Se quiser trazer o passado completo, dá para{' '}
          <a href="/transacoes?importar=ofx" className="underline underline-offset-2 hover:text-foreground">
            importar o extrato (OFX)
          </a>{' '}
          do seu banco.
        </>
      ),
    },
  ];

  return (
    <section aria-labelledby="of-obs" className="pt-2">
      <h2 id="of-obs" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
        O que esperar do Open Finance
      </h2>
      {/* Duas colunas no desktop: são 6 blocos de texto e uma coluna só viraria
          uma parede. No mobile empilha. */}
      <div className="grid gap-3 lg:grid-cols-2">
        {itens.map(({ Icon, cor, titulo, corpo }) => (
          <div key={titulo} className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5">
            <div className="flex items-start gap-3">
              {/* Ícone + rótulo: a distinção nunca vive só na cor. */}
              <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ background: `color-mix(in srgb, ${cor} 12%, transparent)` }}>
                <Icon size={15} style={{ color: cor }} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground mb-1">{titulo}</p>
                <p className="text-[13px] leading-relaxed text-muted-foreground">{corpo}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
