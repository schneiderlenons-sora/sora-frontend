'use client';

// Bem-estar: emoções e sintomas lado a lado, o que anda junto e o que merece
// atenção. ⚠️ Coincidência nunca vira causa nem diagnóstico (lib/bem-estar.ts).
// `semSaude` = app Android: só as emoções (política de saúde do Google Play).

import Link from 'next/link';
import { useState } from 'react';
import { FileText, HeartHandshake, Stethoscope } from 'lucide-react';
import { Cartao } from '@/components/saude/diario/ui';
import { somaDias } from '@/lib/hoje';
import { diasCom, tituloPadrao, type BemEstar, type LinhaBem } from '@/lib/bem-estar';
import { COR_FERTIL, COR_MENST, diaMes, plural } from '@/lib/saude-diario';

const COR = { emocao: COR_MENST, sintoma: COR_FERTIL };

/** Uma linha por emoção ou sintoma, uma coluna por dia: a coincidência aparece na vertical. */
function Trilhas({ linhas, hoje }: { linhas: LinhaBem[]; hoje: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const dias = Array.from({ length: 30 }, (_, i) => somaDias(hoje, i - 29));
  const noDia = sel == null ? [] : linhas.filter((l) => l.dias.includes(dias[sel])).map((l) => l.nome);
  return (
    <div>
      <p className="text-sm text-muted-foreground min-h-5 mb-3" aria-live="polite">
        {sel == null ? 'Últimos 30 dias. Toque num dia para ver.' : <><b className="text-foreground">{diaMes(dias[sel])}</b>: {noDia.join(', ') || 'nada marcado'}</>}
      </p>
      {(['emocao', 'sintoma'] as const).map((tipo) => {
        const l = linhas.filter((x) => x.tipo === tipo);
        return l.length > 0 && (
          <div key={tipo} className="mb-4 last:mb-0">
            <h3 className="text-[13px] text-muted-foreground mb-1">{tipo === 'emocao' ? 'Emoções' : 'No corpo'}</h3>
            <ul>
              {l.map((x) => (
                <li key={x.nome} className="grid grid-cols-[6.5rem_1fr_1.5rem] sm:grid-cols-[9rem_1fr_2rem] items-center gap-2">
                  <span className="text-[13px] sm:text-sm text-foreground leading-tight">{x.nome}<span className="sr-only">: {plural(x.dias.length, 'dia', 'dias')}</span></span>
                  <span className="grid grid-cols-[repeat(30,minmax(0,1fr))]" aria-hidden onMouseLeave={() => setSel(null)}>
                    {dias.map((d, i) => (
                      <span key={d} onMouseEnter={() => setSel(i)} onClick={() => setSel(i)} className={`h-9 grid place-items-center cursor-pointer ${sel === i ? 'bg-foreground/10' : ''}`}>
                        <i className={`rounded-full ${x.dias.includes(d) ? 'w-[min(100%-1px,0.5rem)] h-4' : 'w-[3px] h-[3px] bg-foreground/15'}`} style={x.dias.includes(d) ? { background: COR[tipo] } : undefined} />
                      </span>
                    ))}
                  </span>
                  <span className="text-[13px] tabular-nums text-right text-muted-foreground" aria-hidden>{x.dias.length}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

const Barra = ({ rotulo, n, de, cor }: { rotulo: string; n: number; de: number; cor: string }) => (
  <div className="grid grid-cols-[1fr_auto] gap-x-3 text-[13px] text-muted-foreground">
    <span>{rotulo}</span><span className="tabular-nums text-foreground">{n} de {de}</span>
    <span className="col-span-2 h-2 mt-1 rounded-full bg-foreground/10 overflow-hidden" aria-hidden><i className="block h-full rounded-full" style={{ width: `${de ? (n / de) * 100 : 0}%`, background: cor }} /></span>
  </div>
);

export const Cvv = () => <p className="text-sm text-foreground">Se quiser conversar com alguém, o CVV atende de graça, 24 horas, no <a href="tel:188" className="font-bold underline underline-offset-2">188</a>.</p>;

export default function EmocoesCorpo({ dados: b, hoje, semSaude, podeVender }: { dados: BemEstar | undefined; hoje: string; semSaude: boolean; podeVender: boolean }) {
  if (!b?.pronto) return null;
  const saude = b.premium && !semSaude;
  const linhas = [...b.emocoes.slice(0, 5), ...(saude ? b.sintomas.slice(0, 5) : [])];
  const faltam = b.minimo - b.completos;
  return (
    <>
      {!semSaude && b.alertas.length > 0 && (
        <Cartao titulo="Vale atenção">
          <ul className="space-y-4">
            {b.alertas.map((a) => (
              <li key={a.id} className="flex gap-3">
                {a.apoio ? <HeartHandshake size={19} className="mt-0.5 flex-shrink-0 text-foreground" aria-hidden /> : <Stethoscope size={19} className="mt-0.5 flex-shrink-0 text-foreground" aria-hidden />}
                <div className="space-y-1"><p className="text-sm font-semibold text-foreground">{a.titulo}</p><p className="text-sm text-muted-foreground">{a.texto}</p>{a.apoio && <Cvv />}</div>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
      <div className={`grid gap-5 items-start ${saude ? 'lg:grid-cols-2' : ''}`}>
        <Cartao titulo={saude ? 'Emoções e corpo' : 'Suas emoções'}>
          {linhas.length ? <Trilhas linhas={linhas} hoje={hoje} />
            : <p className="text-sm leading-relaxed text-muted-foreground">{saude ? 'Ao registrar o dia, marque o que você sentiu e o que apareceu no corpo. Aqui você vê os dois lado a lado.' : 'Ao registrar o dia, marque as emoções que você sentiu. Aqui você vê quais mais aparecem.'}</p>}
          {!b.premium && podeVender && <p className="mt-4 text-sm text-muted-foreground">No Premium, a Sora cruza as emoções com os seus sintomas e mostra o que anda junto. <Link href="/planos" className="font-semibold text-foreground underline underline-offset-2">Ver planos</Link></p>}
        </Cartao>
        {saude && (
          <Cartao titulo="O que anda junto">
            {b.padroes.length > 0 ? (
              <ul className="space-y-6">
                {b.padroes.map((p) => (
                  <li key={p.a + p.b} className="space-y-2.5">
                    <p className="text-[15px] font-semibold text-foreground">{tituloPadrao(p)}</p>
                    <Barra rotulo={diasCom(p)} n={p.juntos} de={p.dias_a} cor={COR_MENST} />
                    <Barra rotulo="Outros dias" n={p.sem} de={p.dias_sem} cor="currentColor" />
                    <p className="text-sm text-muted-foreground">Vale contar isso a um profissional: {p.quem}.</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm leading-relaxed text-muted-foreground">
                {faltam > 0
                  ? <>Registre emoções e sintomas por mais <b className="text-foreground">{plural(faltam, 'dia', 'dias')}</b> para a Sora começar a comparar.</>
                  : 'Nada se repetiu o bastante até agora. A Sora só mostra o que aparece junto várias vezes, em épocas diferentes, para não confundir com coincidência.'}
              </p>
            )}
            <div className="mt-5 pt-4 border-t border-border/60 space-y-3">
              <p className="text-[13px] leading-relaxed text-muted-foreground">Aparecer junto não quer dizer que um causa o outro. Isto não é diagnóstico, e só você vê.</p>
              <Link href="/grow/saude/relatorio" className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl text-sm font-bold bg-muted/60 text-foreground hover:bg-muted"><FileText size={16} /> Relatório para a consulta</Link>
            </div>
          </Cartao>
        )}
      </div>
    </>
  );
}
