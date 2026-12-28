'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEhAndroid } from '@/lib/useOrigem';
import { ehAppIos } from '@/lib/app-ios';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { trackSignUp, trackInitiateCheckout, trackViewContent, trackAddToCart } from '@/lib/analytics';
import { PLANOS_DISPLAY } from '@/lib/planos-display';
import { PLANOS_INFO, type PlanoId, type Intervalo } from '@/lib/stripe';
import { loadStripe } from '@stripe/stripe-js';
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from '@stripe/react-stripe-js';
import AuthHero from '@/components/auth/AuthHero';
import WhatsappInput, { whatsappBRValido } from '@/components/ui/WhatsappInput';
import {
  Eye, EyeOff, Loader2, ArrowRight, ArrowLeft, CheckCircle2, Circle,
  Check, User, CreditCard, Sparkles, Crown, ShieldCheck,
} from 'lucide-react';

const BRAND = 'hsl(var(--primary))';

// Carrega o Stripe uma vez (publishable key). Se faltar a env, fica null e a
// etapa de pagamento avisa.
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '');

type Step = 'dados' | 'plano' | 'pagamento' | 'ativando';
const PLANOS_VALIDOS: PlanoId[] = ['basico', 'premium'];

const fmtPreco = (v: number) =>
  `R$ ${Math.floor(v)},${(v % 1).toFixed(2).slice(2)}`;

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupWizard />
    </Suspense>
  );
}

function SignupWizard() {
  const { signUp, recarregar, plano: planoAtual } = useAuth();
  const router = useRouter();
  const ehAndroid = useEhAndroid();
  const searchParams = useSearchParams();

  const planoParam = searchParams.get('plano');
  const planoInicial: PlanoId = PLANOS_VALIDOS.includes(planoParam as PlanoId)
    ? (planoParam as PlanoId) : 'premium';
  // Vindo da página de oferta (/oferta): pula a escolha de plano e vai direto
  // pro checkout do VITALÍCIO (pagamento único).
  const vitalicioMode = searchParams.get('vitalicio') === '1';
  // Kit (R$47) NÃO tem WhatsApp — então nem pede o número no cadastro. (Se o
  // usuário der upgrade depois, o número é pedido lá.)
  const kitMode = searchParams.get('tier') === 'kit';

  const [step, setStep] = useState<Step>('dados');
  // Veio de um convite de grupo: entra de graça (quem paga é quem convidou).
  // A tela não pode mostrar etapas de plano/pagamento nem selo de cobrança —
  // foi o "quer cobrar ele" do relato da Pollyana (nov/2026).
  const veioDeConvite = (searchParams.get('next') || '').startsWith('/convite/');

  // Passo 1 — dados
  const [nome,     setNome]     = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [showPass, setShowPass] = useState(false);
  const [aceito,   setAceito]   = useState(true);

  // Passo 2 — plano
  const [planoSel, setPlanoSel] = useState<PlanoId>(planoInicial);
  const [anual,    setAnual]    = useState(searchParams.get('ciclo') === 'anual');
  const intervalo: Intervalo = anual ? 'anual' : 'mensal';

  const [loading,  setLoading]  = useState(false);
  const [erro,     setErro]     = useState('');
  // Pagamento aprovado mas plano ainda não ativou após ~40s (webhook lento).
  const [ativacaoPendente, setAtivacaoPendente] = useState(false);

  // ── PASSO 1: cria conta + vincula WhatsApp ────────────────────────
  async function handleDados(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    if (password !== confirm) { setErro('As senhas não coincidem.'); return; }
    if (password.length < 8)  { setErro('A senha deve ter pelo menos 8 caracteres.'); return; }
    if (!aceito)              { setErro('Você precisa aceitar os termos de uso.'); return; }

    // WhatsApp obrigatório — EXCETO no Kit (R$47), que não tem WhatsApp. No Kit
    // nem pedimos o número; ele é solicitado depois, se o usuário der upgrade.
    const local = whatsapp.replace(/\D/g, '');
    if (!kitMode && !whatsappBRValido(local)) {
      setErro('Confira o WhatsApp: precisa ser (DD) 9XXXX-XXXX, com DDD e o 9.');
      return;
    }
    const numero = kitMode ? null : '55' + local; // E.164 sem o "+", ou null no Kit

    setLoading(true);
    try {
      // Passa o phone no signUp (vai pro user_metadata, atômico) — assim o
      // /api/me consegue fazer backfill mesmo se o /welcome abaixo falhar.
      const uid = await signUp(email, password, nome, numero || undefined);
      if (!uid) throw new Error('Não consegui criar a conta. Tente novamente.');

      // Vincula o WhatsApp (fora do Kit). Se o número já estiver em uso por OUTRA
      // conta (409), avisa e NÃO segue pro pagamento (evita conta quebrada).
      // Erros transitórios (token ainda não pronto → 401) retentam.
      if (numero) {
        let linkErro = '';
        for (let i = 0; i < 4; i++) {
          try { await api.user.welcome({ user_id: uid, phone: numero, nome }); linkErro = ''; break; }
          catch (e: any) {
            linkErro = e?.message || '';
            if (/já está vinculado|outra conta/i.test(linkErro)) break; // não-transitório
            await new Promise((r) => setTimeout(r, 500 + i * 400));
          }
        }
        if (/já está vinculado|outra conta/i.test(linkErro)) {
          setErro(linkErro);
          return; // permanece no passo de dados, sem ir pro pagamento
        }
      }
      await recarregar();
      trackSignUp();

      // ⚠️ CONVITE DE GRUPO tem prioridade sobre a escolha de plano: quem
      // chegou por um convite não veio comprar — quem paga é quem convidou. Sem
      // este desvio, criar a conta pelo link do convite terminava na tabela de
      // preços e o código se perdia (relato de 23/09/2026).
      // ⚠️ E vem ANTES do desvio do app: lá a conta ia pro tour e o código se
      // perdia. O modo grátis quem libera é a página do convite, depois de entrar.
      const next = searchParams.get('next');
      if (next && next.startsWith('/convite/')) { router.push(next); return; }

      // ── App Android: modo manual + demonstrações, sem passar por preço ──
      //
      // ⚠️ NÃO DÁ PRA GRAVAR O PLANO AQUI PELO CLIENT. O onboarding escreve
      // em `users` direto pelo Supabase, então a tentação é fazer igual — e
      // aí qualquer um com o console aberto se daria `platinum`. A rota
      // `/api/plano-gratis` faz isso no servidor e só anda de inativo → gratis.
      // O app de iPhone também (nada se vende nele — lib/app-ios.ts).
      if (ehAndroid || ehAppIos()) {
        try {
          const r = await fetch('/api/plano-gratis', { method: 'POST' });
          if (!r.ok) {
            // Falhou (migration 156 não rodou?) — melhor cair no fluxo normal
            // de planos do que largar a pessoa numa demo que termina em nada.
            const d = await r.json().catch(() => ({}));
            console.warn('[signup] plano gratis:', d?.erro || r.status);
          } else {
            await recarregar();
            router.push('/tour');
            return;
          }
        } catch {
          /* sem rede: segue pro fluxo de planos */
        }
      }

      if (vitalicioMode) {
        // Vitalício: checkout transparente (Mercado Pago) na nossa própria
        // página, sem sair do site. Preserva o tier (kit/completa). AddToCart
        // + InitiateCheckout NÃO disparam aqui — o /checkout-vitalicio já
        // dispara os dois sozinho ao montar (mesmo ponto que cobre quem
        // chega direto de /oferta ou /kit); duplicaria se disparasse nos 2 lados.
        // ⚠️ O Platinum vitalício (só por link) também volta com o tier: sem
        // isto o visitante caía na Completa de R$ 97.
        const tierPedido = searchParams.get('tier');
        const tierQ = tierPedido === 'kit' || tierPedido === 'platinum' ? `?tier=${tierPedido}` : '';
        router.push('/checkout-vitalicio' + tierQ);
        return;
      }
      trackViewContent({ name: 'Signup — escolha de plano' });
      setStep('plano');
    } catch (err: any) {
      setErro(err.message || 'Erro ao criar conta.');
    } finally {
      setLoading(false);
    }
  }

  // ── PASSO 3: busca o client_secret (mostrando o erro real do servidor,
  //    em vez de deixar o Stripe esconder atrás de "Something went wrong") ──
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [checkoutErro, setCheckoutErro] = useState('');
  useEffect(() => {
    if (step !== 'pagamento') return;
    let alive = true;
    setClientSecret(null);
    setCheckoutErro('');
    (async () => {
      try {
        const res = await fetch('/api/stripe/embedded-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(vitalicioMode ? { vitalicio: true } : { plano: planoSel, intervalo }),
        });
        const data = await res.json();
        if (!alive) return;
        if (!res.ok || !data.client_secret) {
          setCheckoutErro(data.erro || 'Falha ao iniciar o checkout.');
          return;
        }
        setClientSecret(data.client_secret);
      } catch {
        if (alive) setCheckoutErro('Falha de conexão ao iniciar o checkout.');
      }
    })();
    return () => { alive = false; };
  }, [step, planoSel, intervalo]);

  // Após o pagamento: espera o webhook ativar o plano e segue pro onboarding.
  const recarregarRef = useRef(recarregar);
  recarregarRef.current = recarregar;
  function onPagamentoCompleto() {
    setStep('ativando');
  }
  // InitiateCheckout ao entrar no pagamento (Purchase é enviado pelo webhook/CAPI)
  useEffect(() => {
    if (step === 'pagamento') {
      const valor = vitalicioMode ? 97 : PLANOS_INFO[planoSel][intervalo];
      const nomePlano = vitalicioMode ? 'Vitalício Completa' : `Plano ${planoSel}`;
      trackAddToCart({ name: nomePlano, value: valor, currency: 'BRL' });
      trackInitiateCheckout({ name: nomePlano, value: valor, currency: 'BRL' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  useEffect(() => {
    if (step !== 'ativando') return;
    let tries = 0;
    let cancelado = false;
    setAtivacaoPendente(false);

    // /api/stripe/sync lê a assinatura direto no Stripe e ativa o plano —
    // não depende do webhook chegar. Como o usuário acabou de se cadastrar,
    // a sessão (cookie www) está presente, então o sync funciona aqui.
    const sync = () =>
      fetch('/api/stripe/sync', { method: 'POST' }).catch(() => {});

    sync().finally(() => recarregarRef.current());

    const iv = setInterval(async () => {
      if (cancelado) return;
      tries += 1;
      // Re-sincroniza nas primeiras tentativas (cobre webhook lento/falho).
      if (tries === 3 || tries === 8) await sync();
      await recarregarRef.current();
      // Depois de ~40s sem ativar: NÃO empurra pro onboarding (o guard
      // rebateria pro /planos e o cliente acharia que precisa pagar de novo).
      // Mostra um estado de "ativação pendente" com botão de tentar de novo.
      if (tries >= 20) { clearInterval(iv); setAtivacaoPendente(true); }
    }, 2000);
    return () => { cancelado = true; clearInterval(iv); };
  }, [step]);
  // Assim que o plano ativa, segue pro onboarding
  useEffect(() => {
    if (step === 'ativando' && planoAtual !== 'inativo') router.push('/onboarding');
  }, [step, planoAtual, router]);

  // Botão "Já paguei — tentar de novo": re-sincroniza com o Stripe.
  const [retrying, setRetrying] = useState(false);
  async function tentarAtivarDeNovo() {
    setRetrying(true);
    setAtivacaoPendente(false);
    try {
      await fetch('/api/stripe/sync', { method: 'POST' });
      await recarregarRef.current();
      // O effect de planoAtual redireciona pro onboarding se ativou.
      // Se não ativou, reexibe o estado pendente (sem empurrar pro /planos).
      setAtivacaoPendente(true);
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-white dark:bg-zinc-950">
      <AuthHero pagamento={veioDeConvite ? null : vitalicioMode ? 'Mercado Pago' : 'Stripe'} />

      <div className="relative flex-1 flex items-center justify-center
                      px-6 sm:px-10 lg:px-12 py-10 lg:py-12
                      -mt-10 lg:mt-0 rounded-t-[2rem] lg:rounded-none
                      bg-white dark:bg-zinc-950 z-10">
        <div className="w-full max-w-md space-y-6 animate-fade-in">

          {/* Etapas Dados → Plano → Pagamento: no app de iPhone não há plano nem
              pagamento (o cadastro vira modo grátis) — some (lib/app-ios.ts). */}
          {!veioDeConvite && <div className="oculto-no-app-ios"><Stepper step={step} /></div>}

          {erro && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500 flex-shrink-0 mt-1.5" />
              <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">{erro}</p>
            </div>
          )}

          {step === 'dados' && (
            <DadosStep
              {...{ nome, setNome, whatsapp, setWhatsapp, email, setEmail,
                    password, setPassword, confirm, setConfirm, showPass, setShowPass,
                    aceito, setAceito, loading, handleDados, kitMode, veioDeConvite }}
            />
          )}

          {step === 'plano' && (
            <PlanoStep
              planoSel={planoSel} setPlanoSel={setPlanoSel}
              anual={anual} setAnual={setAnual}
              onVoltar={() => setStep('dados')}
              onContinuar={() => setStep('pagamento')}
            />
          )}

          {step === 'pagamento' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold text-foreground tracking-tight">
                  {vitalicioMode ? 'Garantir vitalício' : 'Finalizar assinatura'}
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  {vitalicioMode
                    ? <><strong className="text-foreground">Acesso Vitalício</strong> · pague uma única vez.</>
                    : <>Plano <strong className="text-foreground capitalize">{planoSel}</strong> · {fmtPreco(PLANOS_INFO[planoSel][intervalo])}/{anual ? 'mês (anual)' : 'mês'}</>}
                </p>
                <div className="flex items-center gap-1.5 mt-2 text-xs font-semibold" style={{ color: BRAND }}>
                  <ShieldCheck size={14} /> Garantia de 7 dias — reembolso de 100% se não curtir.
                </div>
              </div>

              {!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-sm text-amber-700 dark:text-amber-400">
                  Pagamento indisponível: falta configurar a chave pública do Stripe.
                </div>
              ) : checkoutErro ? (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-600 dark:text-red-400">
                  {checkoutErro}
                </div>
              ) : !clientSecret ? (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground py-10">
                  <Loader2 size={16} className="animate-spin" /> Carregando pagamento…
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden border border-border">
                  <EmbeddedCheckoutProvider
                    key={`${planoSel}-${intervalo}`}
                    stripe={stripePromise}
                    options={{ clientSecret, onComplete: onPagamentoCompleto }}
                  >
                    <EmbeddedCheckout />
                  </EmbeddedCheckoutProvider>
                </div>
              )}

              <button
                onClick={() => setStep('plano')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <ArrowLeft size={14} /> Voltar e trocar de plano
              </button>
            </div>
          )}

          {step === 'ativando' && (
            <div className="flex flex-col items-center text-center gap-4 py-12">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
                   style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)` }}>
                <CheckCircle2 size={32} className="text-white" />
              </div>
              <h2 className="text-2xl font-bold text-foreground tracking-tight">Pagamento confirmado!</h2>

              {!ativacaoPendente ? (
                <>
                  <p className="text-sm text-muted-foreground max-w-xs">
                    Ativando seu plano… você será levado às configurações iniciais em instantes.
                  </p>
                  <Loader2 size={22} className="animate-spin text-muted-foreground" />
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground max-w-xs">
                    Recebemos seu pagamento. A ativação está levando um pouquinho mais que o
                    normal — toque abaixo pra concluir; se persistir, é só atualizar a página
                    em instantes.
                  </p>
                  <button
                    onClick={tentarAtivarDeNovo}
                    disabled={retrying}
                    className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl
                               font-semibold text-white shadow-lg disabled:opacity-60 transition"
                    style={{ background: `linear-gradient(135deg, ${BRAND}, #3FA85A)`, minHeight: 44 }}
                  >
                    {retrying
                      ? <><Loader2 size={18} className="animate-spin" /> Ativando…</>
                      : <>Já paguei — concluir ativação</>}
                  </button>
                  <a
                    href="https://wa.me/5511967600315"
                    className="text-xs font-medium text-muted-foreground hover:text-foreground underline"
                  >
                    Precisa de ajuda? Fale com o suporte
                  </a>
                </>
              )}
            </div>
          )}

          {step === 'dados' && (
            <p className="text-center text-sm text-muted-foreground">
              Já tem conta?{' '}
              <Link href="/login" className="font-bold hover:underline inline-flex items-center gap-0.5" style={{ color: BRAND }}>
                Entrar <ArrowRight size={12} />
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Indicador de passos
// ─────────────────────────────────────────────────────────────
function Stepper({ step }: { step: Step }) {
  const passos = [
    { id: 'dados',     label: 'Seus dados', icon: User },
    { id: 'plano',     label: 'Plano',      icon: Sparkles },
    { id: 'pagamento', label: 'Pagamento',  icon: CreditCard },
  ];
  const ordem = ['dados', 'plano', 'pagamento', 'ativando'];
  const atualIdx = ordem.indexOf(step);

  return (
    <div className="flex items-center gap-1.5">
      {passos.map((p, i) => {
        const Icon = p.icon;
        const feito = atualIdx > i;
        const ativo = atualIdx === i;
        return (
          <div key={p.id} className="flex items-center gap-1.5 flex-1">
            <div className="flex flex-col items-center gap-1 flex-shrink-0">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                style={{
                  background: feito || ativo ? BRAND : 'transparent',
                  border: feito || ativo ? 'none' : '2px solid hsl(var(--border))',
                  color: feito || ativo ? '#fff' : 'hsl(var(--fg-muted))',
                }}
              >
                {feito ? <Check size={14} strokeWidth={3} /> : <Icon size={14} />}
              </div>
            </div>
            {i < passos.length - 1 && (
              <div className="flex-1 h-0.5 rounded-full transition-all"
                   style={{ background: atualIdx > i ? BRAND : 'hsl(var(--border))' }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Passo 1 — dados pessoais
// ─────────────────────────────────────────────────────────────
function DadosStep(p: any) {
  const regras = [
    { label: 'Mínimo 8 caracteres', ok: p.password.length >= 8 },
    { label: 'Uma letra maiúscula', ok: /[A-Z]/.test(p.password) },
    { label: 'Um número',           ok: /[0-9]/.test(p.password) },
  ];
  const inputCls = 'w-full px-4 py-3 rounded-2xl bg-card border border-border text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-foreground/40 transition-colors disabled:opacity-50';

  return (
    <>
      <div className="space-y-1.5">
        <h2 className="text-3xl font-bold text-foreground tracking-tight leading-none">Criar conta</h2>
        <p className="text-muted-foreground text-sm">
          {p.veioDeConvite
            ? 'É grátis pra entrar no grupo: quem te convidou já tem o plano.'
            : 'Comece a usar a Sora em 30 segundos'}
        </p>
      </div>


      <form onSubmit={p.handleDados} className="space-y-4">
        <Campo label="Nome completo">
          <input type="text" placeholder="João Silva" value={p.nome} onChange={(e: any) => p.setNome(e.target.value)} required disabled={p.loading} className={inputCls} />
        </Campo>

        {/* Kit (R$47) não tem WhatsApp — não pede o número no cadastro. */}
        {!p.kitMode && (
        <Campo label="WhatsApp">
          <div className="flex gap-2">
            <span className="inline-flex items-center gap-1 px-3 rounded-2xl bg-card border border-border text-sm text-foreground">
              <span aria-hidden>🇧🇷</span> +55
            </span>
            <WhatsappInput value={p.whatsapp} onChange={p.setWhatsapp} required disabled={p.loading} className={inputCls} />
          </div>
          {whatsappBRValido(p.whatsapp) ? (
            <p className="text-[11px] text-green-600 dark:text-green-400 mt-1 inline-flex items-center gap-1">
              <Check size={12} strokeWidth={3} /> Número válido
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground mt-1">Com DDD — é por aqui que você fala com a Sora.</p>
          )}
        </Campo>
        )}

        <Campo label="E-mail">
          <input type="email" placeholder="seu@email.com" value={p.email} onChange={(e: any) => p.setEmail(e.target.value)} required disabled={p.loading} className={inputCls} />
        </Campo>

        <Campo label="Senha">
          <div className="relative">
            <input type={p.showPass ? 'text' : 'password'} placeholder="Mínimo 8 caracteres" value={p.password} onChange={(e: any) => p.setPassword(e.target.value)} required disabled={p.loading} className={inputCls + ' pr-11'} />
            <button type="button" onClick={() => p.setShowPass((v: boolean) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-muted-foreground hover:text-foreground" tabIndex={-1}>
              {p.showPass ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {p.password && (
            <div className="space-y-1 mt-2">
              {regras.map((r) => (
                <div key={r.label} className="flex items-center gap-2">
                  {r.ok ? <CheckCircle2 size={13} style={{ color: BRAND }} /> : <Circle size={13} className="text-muted-foreground" />}
                  <span className="text-xs" style={{ color: r.ok ? BRAND : undefined }}>
                    <span className={r.ok ? '' : 'text-muted-foreground'}>{r.label}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Campo>

        <Campo label="Confirmar senha">
          <input type="password" placeholder="Repita a senha" value={p.confirm} onChange={(e: any) => p.setConfirm(e.target.value)} required disabled={p.loading}
                 className={`w-full px-4 py-3 rounded-2xl bg-card border text-foreground placeholder:text-muted-foreground/60 focus:outline-none transition-colors ${p.confirm && p.confirm !== p.password ? 'border-red-400' : 'border-border focus:border-foreground/40'}`} />
        </Campo>

        <label className="flex items-start gap-2 cursor-pointer select-none">
          <input type="checkbox" checked={p.aceito} onChange={(e: any) => p.setAceito(e.target.checked)} className="w-4 h-4 mt-0.5 accent-[hsl(var(--primary))] cursor-pointer" />
          <span className="text-[11px] text-muted-foreground leading-relaxed">
            Aceito os <Link href="/termos" target="_blank" className="font-semibold hover:underline" style={{ color: BRAND }}>Termos de uso</Link> e a <Link href="/privacidade" target="_blank" className="font-semibold hover:underline" style={{ color: BRAND }}>Política de privacidade</Link>.
          </span>
        </label>

        <button
          type="submit"
          disabled={p.loading || !p.nome || (!p.kitMode && !p.whatsapp) || !p.email || !p.password || !p.confirm}
          className="w-full px-4 py-3.5 rounded-2xl text-white text-sm font-bold transition-all hover:scale-[1.005] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed shadow-lg flex items-center justify-center gap-2"
          style={{ background: `linear-gradient(135deg, ${BRAND} 0%, hsl(var(--primary)) 100%)`, boxShadow: `0 8px 24px -8px color-mix(in srgb, ${BRAND} 50%, transparent)` }}
        >
          {p.loading ? <><Loader2 size={16} className="animate-spin" /> Criando conta…</> : <>Continuar <ArrowRight size={15} /></>}
        </button>
      </form>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Passo 2 — escolher/revisar plano
// ─────────────────────────────────────────────────────────────
function PlanoStep({
  planoSel, setPlanoSel, anual, setAnual, onVoltar, onContinuar,
}: {
  planoSel: PlanoId; setPlanoSel: (p: PlanoId) => void;
  anual: boolean; setAnual: (v: boolean) => void;
  onVoltar: () => void; onContinuar: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h2 className="text-3xl font-bold text-foreground tracking-tight leading-none">Seu plano</h2>
        <p className="text-muted-foreground text-sm">Revise ou troque antes de pagar. Cancele quando quiser.</p>
      </div>

      {/* Toggle mensal/anual */}
      <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-muted/50 border border-border/60">
        <button onClick={() => setAnual(false)} className={`px-4 py-2 text-sm font-bold rounded-xl transition-all ${!anual ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}>Mensal</button>
        <button onClick={() => setAnual(true)} className={`relative px-4 py-2 text-sm font-bold rounded-xl transition-all ${anual ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}>
          Anual
          <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full text-[9px] font-bold text-white" style={{ background: BRAND }}>-40%</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {PLANOS_DISPLAY.map((pl) => {
          const sel = planoSel === pl.id;
          const preco = anual ? PLANOS_INFO[pl.id].anual : PLANOS_INFO[pl.id].mensal;
          return (
            <div
              key={pl.id}
              className={`rounded-2xl border-2 transition-all overflow-hidden ${sel ? 'shadow-md' : 'border-border bg-card hover:border-border/80'}`}
              style={sel ? { borderColor: pl.cor, background: `color-mix(in srgb, ${pl.cor} 5%, transparent)` } : undefined}
            >
              <button
                type="button"
                onClick={() => setPlanoSel(pl.id)}
                aria-expanded={sel}
                className="w-full text-left p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                         style={{ border: sel ? 'none' : '2px solid hsl(var(--border))', background: sel ? pl.cor : 'transparent' }}>
                      {sel && <Check size={12} className="text-white" strokeWidth={3} />}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-foreground flex items-center gap-1.5">
                        {pl.nome}
                        {pl.id === 'premium' && <Sparkles size={12} style={{ color: pl.cor }} />}
                        {pl.id === 'platinum' && <Crown size={12} style={{ color: pl.cor }} />}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{pl.subtitulo}</p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="font-bold text-foreground tabular-nums">{fmtPreco(preco)}</p>
                    <p className="text-[10px] text-muted-foreground">/mês{anual && ' · anual'}</p>
                  </div>
                </div>
              </button>

              {/* Features do plano selecionado (progressive disclosure) */}
              {sel && (
                <div className="px-4 pb-4 animate-fade-in">
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: pl.cor }}>
                    O que está incluído
                  </p>
                  <ul className="space-y-2">
                    {pl.features.map((f) => {
                      const herda = f.startsWith('Tudo do');
                      return (
                        <li key={f} className="flex items-start gap-2">
                          <Check size={14} strokeWidth={3} className="mt-[1px] flex-shrink-0" style={{ color: pl.cor }} />
                          <span className={`text-xs leading-snug ${herda ? 'font-bold text-foreground' : 'text-foreground/75'}`}>{f}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button onClick={onVoltar} className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors">
          <ArrowLeft size={15} /> Voltar
        </button>
        <button
          onClick={onContinuar}
          className="flex-1 px-4 py-3.5 rounded-2xl text-white text-sm font-bold transition-all hover:scale-[1.005] active:scale-[0.99] shadow-lg flex items-center justify-center gap-2"
          style={{ background: `linear-gradient(135deg, ${BRAND} 0%, hsl(var(--primary)) 100%)`, boxShadow: `0 8px 24px -8px color-mix(in srgb, ${BRAND} 50%, transparent)` }}
        >
          Ir para o pagamento <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
