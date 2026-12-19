'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';
import { iguais, itensDe, padraoDe, type ItemPainel, type LayoutPainel, type Recursos, type Tela } from '@/lib/painel-layout';

// =============================================================================
// O ARRANJO DO PAINEL: lê, muda e grava.
//
// ⚠️ FORA DO SWR de propósito: o cache dele é gravado no aparelho e venceria o
//    arranjo novo que o servidor acabou de mandar (a pessoa arruma no celular,
//    abre o computador e vê o antigo). Aqui vale a ordem: o que mudou nesta
//    visita, depois o servidor, depois a cópia do aparelho.
// ⚠️ A cópia do aparelho cobre a migration 232 ainda não rodada (`salvo: false`)
//    e a queda da rede: o arranjo nunca se perde na frente da pessoa.
// =============================================================================

const memoria = new Map<string, LayoutPainel | null>();
const chaveLocal = (phone: string) => `sora-painel:${phone}`;
const ESPERA_MS = 700;

function lerLocal(phone: string): LayoutPainel | null {
  try { return JSON.parse(localStorage.getItem(chaveLocal(phone)) || 'null'); } catch { return null; }
}
function gravarLocal(phone: string, l: LayoutPainel | null) {
  try {
    if (l) localStorage.setItem(chaveLocal(phone), JSON.stringify(l));
    else localStorage.removeItem(chaveLocal(phone));
  } catch { /* modo privado: segue só em memória */ }
}

// Mesma régua do CSS da grade (globals.css, `.painel-grade`).
const MQ = '(min-width: 1024px)';
const assinar = (cb: () => void) => {
  const m = window.matchMedia(MQ);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
/** null no servidor e na hidratação: ali o CSS é quem decide. */
export const useTela = (): Tela | null =>
  useSyncExternalStore<Tela | null>(assinar, () => (window.matchMedia(MQ).matches ? 'pc' : 'cel'), () => null);

export function useLayoutPainel(phone: string, inicial: LayoutPainel | null | undefined, recursos: Recursos) {
  const [layout, setLayout] = useState<LayoutPainel | null>(() => (memoria.has(phone) ? memoria.get(phone)! : inicial ?? null));
  const [falhou, setFalhou] = useState(false);
  const pendente = useRef<ReturnType<typeof setTimeout> | null>(null);
  const atual = useRef(layout);

  useEffect(() => {
    if (!phone || memoria.has(phone) || inicial !== undefined) return;
    let vivo = true;
    const usar = (l: LayoutPainel | null) => {
      if (!vivo || memoria.has(phone)) return;   // mudou enquanto a resposta vinha
      atual.current = l;
      setLayout(l);
    };
    api.user.painel.get()
      .then((r) => usar(r.salvo ? (r.layout as LayoutPainel | null) : lerLocal(phone)))
      .catch(() => usar(lerLocal(phone)));
    return () => { vivo = false; };
  }, [phone, inicial]);

  const enviar = useCallback(() => {
    if (pendente.current) { clearTimeout(pendente.current); pendente.current = null; }
    api.user.painel.salvar(atual.current)
      .then(() => setFalhou(false))
      .catch(() => setFalhou(true));
  }, []);

  // Sair da página com gravação na fila: manda na hora.
  useEffect(() => () => { if (pendente.current) enviar(); }, [enviar]);

  const mudar = useCallback((tela: Tela, itens: ItemPainel[]) => {
    const l: LayoutPainel = { ...(atual.current || {}), v: 1 };
    // Igual ao padrão não é personalização: fica sem gravar aquela tela, e a
    // pessoa volta a receber as melhorias do painel padrão.
    if (iguais(itens, padraoDe(tela, recursos))) delete l[tela];
    else l[tela] = itens;
    const novo = l.pc || l.cel ? l : null;
    atual.current = novo;
    memoria.set(phone, novo);
    gravarLocal(phone, novo);
    setLayout(novo);
    if (pendente.current) clearTimeout(pendente.current);
    pendente.current = setTimeout(enviar, ESPERA_MS);
  }, [phone, recursos, enviar]);

  return { layout, mudar, falhou, itens: (t: Tela) => itensDe(layout, t, recursos) };
}
