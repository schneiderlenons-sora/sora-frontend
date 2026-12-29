'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { useRouter, usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { limparCacheSWR } from '@/lib/swr-cache';
import { lerPerfilCache, salvarPerfilCache, limparPerfilCache } from '@/lib/perfil-cache';
import { sessaoRealmenteMorreu } from '@/lib/sessao-viva';

// useLayoutEffect no cliente (hidrata o perfil do cache ANTES do paint, sem
// flash) e useEffect no servidor (evita o warning de SSR). A primeira render
// do cliente casa com o SSR (perfil=null) → sem hydration mismatch; o layout
// effect roda depois do commit e aplica o cache antes de pintar.
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
import { type Plano, type Feature, type Recurso, podeUsar as _podeUsar, limiteDe as _limiteDe, normalizarPlano, temNegocios as _temNegocios } from '@/lib/plans';

export type Papel = 'admin' | 'escrita' | 'leitura';
export type Painel = 'finance' | 'grow';
export type PlanoGrow = 'sem_acesso' | 'trial' | 'grow_basico' | 'grow_premium';

export type PerfilUso = 'pessoal' | 'casal' | 'empresarial' | 'ambos';
export type ObjetivoPrincipal = 'vermelho' | 'meta' | 'organizar' | 'negocio';

interface Perfil {
  id:               string;
  phone:            string | null;
  name:             string;
  email?:           string | null;
  avatar_url?:      string | null;
  avatar_preset?:   string | null;
  avatar_cor?:      string | null;
  created_at?:      string | null;
  plano:            Plano;
  plano_intervalo?: 'mensal' | 'anual' | null;
  plano_valido_ate?: string | null;
  /** De onde veio o plano pago: 'apple', 'play' ou null (Stripe/manual). */
  plano_fonte?:     string | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  vitalicio?:       boolean | null;
  vitalicio_em?:    string | null;
  /** Primeira vez que abriu a Sora dentro do app Android (migration 166).
   *  Preenchido = já instalou → a barra de convite da Play Store some. */
  app_android_em?:  string | null;
  /** Conexões de Open Finance pagas à parte (R$6/mês cada, migration 111).
   *  Somadas à franquia do plano; no vitalício são o limite inteiro. */
  of_conexoes_pagas?: number | null;
  of_assinatura_id?:  string | null;
  of_assinatura_intervalo?: 'mensal' | 'anual' | null;
  /** Direito adquirido à aba Negócios: quem já tinha acesso quando ela saiu
   *  do Premium e virou Platinum (migration 142). Nunca é revogado. */
  negocios_liberado?: boolean | null;
  plano_grow?:      PlanoGrow;
  grow_trial_inicio?: string | null;
  grow_trial_fim?:    string | null;
  painel_ativo?:    Painel;
  /** `moeda_base` (migration 168): a moeda em que o grupo vive. Ausente
   *  enquanto a migration não roda — quem lê trata como 'BRL'. */
  grupo_ativo:      { id: string; nome: string; moeda_base?: string | null } | null;
  // ── Onboarding wizard ────────────────────────────────────────────
  onboarding_completed?: boolean;
  onboarding_step?:      number;
  perfil_uso?:           PerfilUso | null;
  objetivo_principal?:   ObjetivoPrincipal | null;
  // ── WhatsApp / preferências de conta ─────────────────────────────
  welcomed_at?:          string | null;
  wallet_padrao_id?:     string | null;
}

interface AuthContextType {
  user:            User | null;
  perfil:          Perfil | null;
  loading:         boolean;
  phone:           string;
  plano:           Plano;
  // Flags legados — mantidos por compat. Para novo código use `podeUsar`.
  isPremium:       boolean;
  isPlatinum:      boolean;
  /** Aba Negócios liberada. ⚠️ NÃO é `podeUsar('negocios')`: soma o direito
   *  adquirido e o vitalício. Todo gate de Negócios usa este. */
  temNegocios:     boolean;
  isVitalicio:     boolean;
  isKit:           boolean;
  // Helpers centralizados (lib/plans.ts)
  podeUsar:        (feature: Feature) => boolean;
  limiteDe:        (recurso: Recurso) => number;
  papel:           Papel;
  podeEditar:      boolean;
  podeAdministrar: boolean;
  // ── Grow ──
  painelAtivo:     Painel;
  temAcessoGrow:   boolean;
  podeAtivarTrialGrow: boolean;
  trialAtivo:      boolean;
  diasTrialRestantes: number;
  trocarPainel:    (p: Painel) => Promise<void>;
  ativarTrialGrow: () => Promise<void>;
  // ──────────
  signIn:           (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithApple:  () => Promise<void>;
  signUp:           (email: string, password: string, name: string, phone?: string) => Promise<string | null>;
  signOut:          () => Promise<void>;
  recarregar:       () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,    setUser]    = useState<User | null>(null);
  const [perfil,  setPerfil]  = useState<Perfil | null>(null);
  const [papel,   setPapel]   = useState<Papel>('admin');
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  // De qual usuário é o perfil que já está em memória (null = nenhum).
  // Ref, não state, de propósito: é lido DENTRO do callback do
  // `onAuthStateChange`, que é registrado uma vez só — com state ele leria
  // sempre o valor da primeira renderização.
  const perfilCarregadoDe = useRef<string | null>(null);
  // A pessoa PEDIU pra sair? Só o `signOut()` liga isto. Serve pra separar o
  // logout de verdade do `SIGNED_OUT` que o supabase-js emite sozinho quando
  // uma renovação de token perde a corrida de rotação — ver o callback abaixo.
  const saindoDeProposito = useRef(false);

  // Carrega o perfil pelo SERVIDOR (/api/me): lê a sessão via cookie + service
  // role. É confiável no F5 — o caminho client-side (RLS + sessão ainda
  // hidratando) voltava vazio/erro e travava o painel. Reententa em falha.
  //
  // ⚠️ SÓ A CARGA MAIS RECENTE GRAVA. No cadastro saem várias em sequência (a
  // do SIGNED_IN, a do `recarregar()` e a de depois do plano grátis), e a
  // primeira pode demorar mais — com retentativas, até ~1,5s. Se ela chegasse
  // por último, devolveria o plano `inativo` de antes e o paywall mandaria a
  // pessoa de volta pro tour (relato de 01/11/2026). `ordem` é o número da
  // carga; as retentativas herdam o dela.
  const ultimaCarga = useRef(0);
  async function carregarPerfil(_u: User, tentativa = 0, ordem?: number): Promise<void> {
    const MAX = 3;
    const minha = ordem ?? ++ultimaCarga.current;
    const valendo = () => minha === ultimaCarga.current;
    try {
      const res = await fetch('/api/me', { cache: 'no-store' });
      if (!res.ok) throw new Error('status ' + res.status);
      const { perfil: p, papel: pap } = await res.json();
      if (!valendo()) return;
      if (!p) {
        if (tentativa < MAX) {
          await new Promise((r) => setTimeout(r, 500));
          return carregarPerfil(_u, tentativa + 1, minha);
        }
        setPerfil(null); setPapel('admin'); return;
      }
      setPerfil(p);
      setPapel((pap as Papel) || 'admin');
      salvarPerfilCache(_u.id, p); // revalidou → atualiza o cache pra próxima abertura
      // De quem é o perfil que está em memória. É o que permite ao
      // `onAuthStateChange` saber que não há nada a recarregar quando ele
      // dispara só porque a aba voltou ao foco — ver o comentário lá embaixo.
      perfilCarregadoDe.current = _u.id;
    } catch (e) {
      if (!valendo()) return;
      if (tentativa < MAX) {
        await new Promise((r) => setTimeout(r, 500));
        return carregarPerfil(_u, tentativa + 1, minha);
      }
      console.warn('[AuthContext] carregarPerfil falhou:', e);
      setPerfil(null); setPapel('admin');
    }
  }

  // ⚠️ A ABERTURA PEDIA O PERFIL DUAS VEZES AO MESMO TEMPO. O `getSession()`
  // abaixo carrega o perfil — e o `onAuthStateChange` dispara INITIAL_SESSION
  // logo em seguida, antes de a primeira carga terminar. Como
  // `perfilCarregadoDe` só é marcado no FIM da carga, o callback não sabia que
  // o perfil já vinha e chamava `/api/me` de novo: toda abertura do app e todo
  // F5 eram 2 chamadas idênticas (medido na Vercel: o `/api/me` é ~11% do
  // processamento do site).
  //
  // Aqui as DUAS portas da abertura compartilham a carga em andamento do MESMO
  // usuário. ⚠️ O `recarregar()` NÃO passa por aqui de propósito: ele existe
  // pra buscar o perfil NOVO (depois de pagar, de trocar de grupo) e não pode
  // herdar uma resposta que saiu antes da mudança.
  const cargaEmAndamento = useRef<{ userId: string; p: Promise<void> } | null>(null);
  function carregarPerfilNaAbertura(u: User): Promise<void> {
    const atual = cargaEmAndamento.current;
    if (atual && atual.userId === u.id) return atual.p;
    const p = carregarPerfil(u).finally(() => {
      // Terminou: a próxima chamada (outro usuário, ou depois da abertura)
      // segue o caminho normal — nada fica preso a uma resposta antiga.
      if (cargaEmAndamento.current?.p === p) cargaEmAndamento.current = null;
    });
    cargaEmAndamento.current = { userId: u.id, p };
    return p;
  }

  // Hidrata o perfil do cache local ANTES do paint → revisita / F5 abrem com o
  // perfil na hora (sem esperar o /api/me). A validação de segurança (é o mesmo
  // usuário da sessão?) acontece no getSession logo abaixo — se for outro (ou
  // não houver sessão), o perfil do cache é descartado antes de virar conteúdo.
  useIsoLayoutEffect(() => {
    const cache = lerPerfilCache();
    if (cache?.perfil) setPerfil(cache.perfil);
  }, []);

  useEffect(() => {
    // Blindagem: garante que `loading` SEMPRE resolve (senão o painel fica em
    // loader infinito quando getSession trava/rejeita no F5).
    let resolvido = false;
    const finalizar = () => { if (!resolvido) { resolvido = true; setLoading(false); } };
    const hardTimeout = setTimeout(finalizar, 8000);

    // Descarta o perfil do cache se ele não for do usuário da sessão atual
    // (PC compartilhado: o próximo usuário não pode herdar o perfil do anterior).
    const validarCache = (u: User | null) => {
      const cache = lerPerfilCache();
      if (!u || (cache && cache.userId !== u.id)) { setPerfil(null); limparPerfilCache(); }
    };

    supabase.auth.getSession()
      .then(async ({ data: { session } }) => {
        setUser(session?.user ?? null);
        validarCache(session?.user ?? null);
        if (session?.user) await carregarPerfilNaAbertura(session.user);
      })
      .catch(() => {})
      .finally(finalizar);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (evento, session) => {
        const novo = session?.user ?? null;

        // ⚠️ `SIGNED_OUT` NEM SEMPRE É LOGOUT — e acreditar nele cegamente era
        // metade do bug "clico no menu e ele pede login de novo".
        //
        // O refresh token do Supabase é de uso único. O navegador e o
        // middleware renovam a MESMA sessão, e quando disparam juntos o
        // perdedor recebe 400 ("Invalid Refresh Token: Already Used"). O
        // supabase-js trata erro que não é de rede como definitivo: chama
        // `_removeSession()` e emite `SIGNED_OUT` — enquanto a sessão que o
        // vencedor renovou segue perfeitamente viva. (Conferido no auth-js
        // 2.105.4 instalado, `GoTrueClient._callRefreshToken`.)
        //
        // Aceitar isso aqui derrubava o app inteiro de uma vez: `user` virava
        // null e TODO guard de rota mandava a pessoa pro login.
        //
        // Logout de verdade (o botão Sair) passa reto — é o que
        // `saindoDeProposito` marca.
        if (!novo && evento === 'SIGNED_OUT' && !saindoDeProposito.current) {
          const morreu = await sessaoRealmenteMorreu();
          if (!morreu) { finalizar(); return; }
        }

        // ⚠️ ESTE CALLBACK DISPARA QUANDO A ABA VOLTA AO FOCO. O supabase-js
        // revalida/renova o token nesse momento e emite o evento — mesmo que
        // NADA tenha mudado, com a mesma sessão e o mesmo usuário.
        //
        // Antes, cada volta pra aba da Sora fazia: `setUser` com um objeto NOVO
        // (identidade diferente, mesmo conteúdo) + um `/api/me` + `setPerfil`
        // com outro objeto novo. Todo consumidor do contexto re-renderizava —
        // e a Sidebar PISCAVA, porque os componentes internos dela são
        // recriados a cada render (ver o comentário em Sidebar.tsx).
        //
        // Nada aqui é sobre segurança: se o usuário mudou, ou se ainda não há
        // perfil em memória, o caminho completo roda igual a antes.
        const mesmoUsuario = !!novo && perfilCarregadoDe.current === novo.id;

        // Preserva a IDENTIDADE do objeto quando é o mesmo usuário — trocar por
        // um objeto equivalente re-renderiza o app inteiro sem motivo.
        setUser((atual) => (mesmoUsuario && atual ? atual : novo));

        if (mesmoUsuario) { finalizar(); return; }

        validarCache(novo);
        if (novo) await carregarPerfilNaAbertura(novo);
        else { setPerfil(null); perfilCarregadoDe.current = null; }
        finalizar();
      }
    );

    return () => { clearTimeout(hardTimeout); subscription.unsubscribe(); };
  }, []);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(
      error.message === 'Invalid login credentials'
        ? 'Email ou senha incorretos.'
        : error.message
    );
    router.push('/dashboard');
  }

  async function signInWithProvider(provider: 'google' | 'apple') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) throw new Error(error.message);
  }
  const signInWithGoogle = () => signInWithProvider('google');
  const signInWithApple  = () => signInWithProvider('apple');

  async function signUp(email: string, password: string, name: string, phone?: string): Promise<string | null> {
    const { data, error } = await supabase.auth.signUp({
      email, password,
      // Guarda o phone no user_metadata: é ATÔMICO com a criação da conta, então
      // nunca se perde (ao contrário da chamada /welcome, que podia dar 401 logo
      // após o signUp). O /api/me faz backfill desse phone pra public.users.
      options: { data: { name, ...(phone ? { phone } : {}) } }
    });
    if (error) throw new Error(error.message);
    // Trigger do Supabase cria o perfil automaticamente. NÃO navega aqui — o
    // wizard de cadastro controla os passos (dados → plano → pagamento).
    return data.user?.id ?? null;
  }

  async function signOut() {
    // Marca ANTES da chamada: é este sinal que faz o `onAuthStateChange`
    // tratar o `SIGNED_OUT` que vem a seguir como logout de verdade, em vez de
    // reconferir a sessão como faz quando o evento chega sozinho.
    saindoDeProposito.current = true;
    // ⚠️ Solta a marca por TEMPO, não no `finally`. O evento pode chegar depois
    // do `signOut()` resolver; zerar imediatamente faria o callback reconferir
    // a sessão e engolir o logout que a pessoa pediu. E zerar NUNCA também não
    // serve: a marca presa faria uma corrida futura ser lida como saída
    // intencional, trazendo o bug de volta.
    setTimeout(() => { saindoDeProposito.current = false; }, 3000);
    // ⚠️ `scope: 'local'`: sai SÓ deste aparelho. O padrão do supabase-js é
    // 'global', que revoga a sessão em todos — sair no celular deslogava o
    // computador (relato do dono, 29/12/2026).
    await supabase.auth.signOut({ scope: 'local' });
    setPerfil(null);
    // ⚠️ Zera junto com o perfil. Sem isto, um relogin do MESMO usuário cairia
    // no atalho do `onAuthStateChange` ("já tenho o perfil dele") e o painel
    // abriria sem perfil nenhum — o signOut acabou de descartá-lo.
    perfilCarregadoDe.current = null;
    limparCacheSWR();    // não deixa dado financeiro do usuário no localStorage
    limparPerfilCache(); // idem pro perfil (nome/plano/email) — PC compartilhado
    router.push('/login');
  }

  // ⚠️ `user` aqui é o da renderização em que esta função nasceu. O cadastro
  // chama `recarregar()` logo depois do `signUp()`, ainda com a função da
  // renderização SEM usuário — e o `if (user)` fazia o recarregar não fazer
  // nada. O plano grátis era gravado no servidor e a memória seguia `inativo`.
  // Sem `user` em mãos, pergunta à sessão (leitura local, sem rede).
  async function recarregar() {
    const u = user ?? (await supabase.auth.getSession()).data.session?.user ?? null;
    if (u) await carregarPerfil(u);
  }

  // Chave usada no segmento /:phone das rotas (o backend IGNORA e resolve pelo
  // JWT). Quem não tem WhatsApp cai pro id do usuário — assim o painel funciona
  // só com e-mail. NÃO usar pra exibir telefone (telas usam perfil.phone direto).
  const phone    = perfil?.phone || perfil?.id || '';
  // `normalizarPlano` é a rede de segurança do black aposentado (migration
  // 142): linha que escape da conversão volta como premium em vez de cair
  // fora do type e derrubar TODAS as features do usuário de uma vez.
  const plano: Plano = normalizarPlano(perfil?.plano);
  const isPlatinum = plano === 'platinum';
  const isPremium = plano === 'premium' || isPlatinum;
  const isVitalicio = !!perfil?.vitalicio;
  const temNegocios = _temNegocios(plano, {
    vitalicio: perfil?.vitalicio,
    negociosLiberado: perfil?.negocios_liberado,
  });
  const isKit = plano === 'kit';
  const podeUsar = (f: Feature) => _podeUsar(plano, f);
  const limiteDe = (r: Recurso) => _limiteDe(plano, r);
  const podeEditar      = papel === 'admin' || papel === 'escrita';
  const podeAdministrar = papel === 'admin';

  // ── GROW: acesso, trial, troca de painel ───────────────────────────
  // Premium e Platinum têm Sora Grow incluso (acesso direto, sem trial).
  // Básico pode ativar 7 dias grátis. Inativo idem (onboarding).
  // Histórico: planos legados "grow_basico"/"grow_premium" continuam valendo.
  const planoGrow = perfil?.plano_grow || 'sem_acesso';
  const trialFim  = perfil?.grow_trial_fim ? new Date(perfil.grow_trial_fim) : null;
  const agora     = new Date();
  const trialAtivo = planoGrow === 'trial' && trialFim != null && trialFim > agora;
  const diasTrialRestantes = trialFim ? Math.max(0, Math.ceil((trialFim.getTime() - agora.getTime()) / 86400000)) : 0;
  // Todos os planos têm acesso base ao Grow (hábitos, tarefas, bem-estar,
  // lista de compras, agenda). Saúde/Estudos/Casa-avançada são gated por
  // sub-feature (grow_saude, grow_estudos, grow_despensa) no Premium+.
  const temAcessoGrow =
    podeUsar('sora_grow') ||
    ['grow_basico', 'grow_premium'].includes(planoGrow) ||
    trialAtivo;
  // Trial descontinuado — todos já têm o Grow base.
  const podeAtivarTrialGrow = false;
  // Painel ativo é DERIVADO da URL — fonte de verdade única, sem race
  // condition entre state local e navegação. Sidebar/UI ficam sempre
  // consistentes com a rota atual.
  const painelAtivo: Painel = pathname?.startsWith('/grow') ? 'grow' : 'finance';

  async function trocarPainel(p: Painel) {
    if (!phone) return;
    // Persiste no backend (usado pela conversa do WhatsApp); a UI já
    // reflete a troca via mudança de pathname.
    try { await api.grow.trocarPainel(phone, p); } catch (e) { console.warn('[grow] trocar painel falhou', e); }
  }

  async function ativarTrialGrow() {
    if (!phone) return;
    await api.grow.ativarTrial(phone);
    await recarregar();
  }

  return (
    <AuthContext.Provider value={{
      user, perfil, loading, phone,
      plano, isPremium, isPlatinum, temNegocios, isVitalicio, isKit,
      podeUsar, limiteDe,
      papel, podeEditar, podeAdministrar,
      painelAtivo, temAcessoGrow, podeAtivarTrialGrow, trialAtivo, diasTrialRestantes,
      trocarPainel, ativarTrialGrow,
      signIn, signInWithGoogle, signInWithApple, signUp, signOut, recarregar
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);