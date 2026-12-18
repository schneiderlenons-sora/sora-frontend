// =====================================================================
// "Vou conectar pelo Open Finance" — escolha feita no onboarding (step 5).
//
// Guardada em localStorage, por usuário, em vez de coluna nova no Supabase:
// é uma dica de NAVEGAÇÃO com vida curta (vale do step 5 até o fim do
// wizard), não um dado do usuário. Coluna nova exigiria migration e viraria
// estado permanente pra uma decisão que morre em 5 minutos.
//
// Mesmo padrão do `lib/plan-intent.ts`.
// =====================================================================

const KEY = 'sora-of-onboarding';
const TTL_MS = 7 * 24 * 3600 * 1000;   // 7 dias — onboarding abandonado expira

// `vai` = a escolha (conectar ou à mão). Registro antigo, sem o campo, era
// sempre "vai conectar": só a escolha de conectar era gravada.
type Registro = { userId: string; em: number; vai?: boolean };

function ler(): Registro | null {
  if (typeof window === 'undefined') return null;
  try {
    const cru = window.localStorage.getItem(KEY);
    if (!cru) return null;
    const r = JSON.parse(cru) as Registro;
    if (!r?.userId || Date.now() - (r.em || 0) > TTL_MS) return null;
    return r;
  } catch { return null; }
}

/**
 * Guarda a escolha deste usuário: conectar o banco (`true`) ou cadastrar à
 * mão (`false`). A escolha "à mão" também fica guardada: o passo 5 marca o
 * banco por padrão pra quem o tem no plano, e quem voltou um passo depois de
 * escolher "à mão" não pode ser remarcado.
 */
export function salvarIntencaoOF(userId: string | undefined, vai: boolean) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ userId, em: Date.now(), vai }));
  } catch { /* modo privado / storage cheio */ }
}

/** A escolha guardada deste usuário, ou `null` se ele ainda não escolheu. */
export function escolhaOFGuardada(userId: string | undefined): boolean | null {
  if (!userId) return null;
  const r = ler();
  if (!r || r.userId !== userId) return null;
  return r.vai !== false;
}

/**
 * Este usuário escolheu conectar pelo Open Finance?
 *
 * ⚠️ Confere o `userId`: em PC compartilhado o próximo usuário não pode herdar
 * a escolha do anterior e ser mandado pra uma aba que ele nem tem.
 */
export function querOpenFinance(userId: string | undefined): boolean {
  if (!userId) return false;
  return escolhaOFGuardada(userId) === true;
}

/** Consumida ao fim do onboarding — a dica não sobrevive ao wizard. */
export function limparIntencaoOF() {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(KEY); } catch { /* noop */ }
}
