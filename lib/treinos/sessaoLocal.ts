// Treino em andamento guardado no aparelho: sobrevive a fechar a aba,
// travar a tela e recarregar. Só vai pro banco ao terminar.
import { useSyncExternalStore } from 'react';
import type { SessaoViva } from './regras';

const CHAVE = 'sora-treino-ativo';
const ouvintes = new Set<() => void>();
let cache: { bruto: string | null; valor: SessaoViva | null } = { bruto: null, valor: null };

function ler(): SessaoViva | null {
  if (typeof window === 'undefined') return null;
  let bruto: string | null = null;
  try { bruto = localStorage.getItem(CHAVE); } catch { return null; }
  if (bruto === cache.bruto) return cache.valor;
  let valor: SessaoViva | null = null;
  try {
    const v = bruto ? JSON.parse(bruto) : null;
    valor = v && v.versao === 1 && Array.isArray(v.exercicios) ? v : null;
  } catch { valor = null; }
  cache = { bruto, valor };
  return valor;
}

const avisar = () => ouvintes.forEach((f) => f());

export const sessaoLocal = {
  ler,
  gravar(s: SessaoViva) {
    try { localStorage.setItem(CHAVE, JSON.stringify(s)); } catch { /* cheio ou bloqueado: segue só na memória */ }
    avisar();
  },
  apagar() {
    try { localStorage.removeItem(CHAVE); } catch { /* nada */ }
    avisar();
  },
};

function assinar(cb: () => void) {
  ouvintes.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === CHAVE) cb(); };
  window.addEventListener('storage', onStorage);
  return () => { ouvintes.delete(cb); window.removeEventListener('storage', onStorage); };
}

/** Treino em andamento (null se nenhum). Atualiza entre abas do navegador. */
export function useSessaoLocal(): SessaoViva | null {
  return useSyncExternalStore(assinar, ler, () => null);
}
