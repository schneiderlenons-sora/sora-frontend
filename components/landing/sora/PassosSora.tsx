'use client';

import { BellRing, Check, Landmark, Mic } from 'lucide-react';

// "Como funciona" da /sora: os 3 passos do VALOR (falar → o banco lança →
// ver e ser avisado), não do cadastro. Junta numa tela o que a landing
// principal conta em três seções (áudio, Open Finance e painel).
// Cores: uma só família (verde da marca) sobre branco; o escuro só no dark.

const VERDE = '#61ce70';
const TXT_VERDE = 'text-[#1F7A45] dark:text-[#7FE09A]';

function Cartao({ n, Icone, titulo, texto, children }: {
  n: number; Icone: typeof Mic; titulo: string; texto: string; children: React.ReactNode;
}) {
  return (
    <li className="flex flex-col rounded-3xl border border-zinc-200 bg-white p-6 lg:p-7 dark:border-white/[0.08] dark:bg-white/[0.02]">
      <div className="flex items-center gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-2xl bg-[#61ce70]/15">
          <Icone size={20} className={TXT_VERDE} aria-hidden />
        </span>
        <span className="text-sm font-semibold text-zinc-500 dark:text-white/50">Passo {n}</span>
      </div>
      <h3 className="mt-5 text-xl font-bold tracking-tight text-zinc-900 dark:text-white">{titulo}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-zinc-600 dark:text-white/60">{texto}</p>
      {/* mt-auto: a amostra fica no pé do cartão, alinhada entre os três */}
      <div className="mt-auto pt-6"><div className="pt-5 border-t border-zinc-100 dark:border-white/[0.06]">{children}</div></div>
    </li>
  );
}

const BANCOS = [
  { nome: 'Nubank', cor: '#820AD1' }, { nome: 'Itaú', cor: '#EC7000' }, { nome: 'Inter', cor: '#FF7A00' },
  { nome: 'Bradesco', cor: '#CC092F' }, { nome: 'Santander', cor: '#EC0000' }, { nome: 'Mercado Pago', cor: '#00B1EA' },
];

export default function PassosSora() {
  return (
    <section id="solucao" className="relative scroll-mt-24 py-20 lg:py-28 border-t border-zinc-200/50 dark:border-white/[0.04]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <div className="max-w-2xl">
          <h2 className="text-4xl sm:text-5xl font-bold leading-[1.05] tracking-[-0.03em] text-zinc-900 dark:text-white">
            Do áudio ao relatório, sem planilha.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-zinc-600 dark:text-white/60">
            Você conta o que gastou do jeito que fala com um amigo. O resto a Sora faz.
          </p>
        </div>

        <ol className="mt-12 grid gap-5 lg:grid-cols-3">
          <Cartao n={1} Icone={Mic} titulo="Fale com a Sora no WhatsApp"
            texto="Texto, áudio ou foto do comprovante. Ela entende, escolhe a categoria e lança na conta certa.">
            <div className="space-y-2 text-[13px]" aria-hidden>
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#DCF8C6] px-3 py-2 text-zinc-800 dark:bg-[#1f4d2b] dark:text-white">
                gastei 50 no mercado
              </p>
              <p className="w-fit max-w-[90%] rounded-2xl rounded-bl-md bg-zinc-100 px-3 py-2 text-zinc-800 dark:bg-white/[0.06] dark:text-white/85">
                <Check size={13} className={`inline -mt-0.5 mr-1 ${TXT_VERDE}`} />
                Anotei! R$ 50,00 em Mercado.
              </p>
            </div>
          </Cartao>

          <Cartao n={2} Icone={Landmark} titulo="Ou deixe o banco lançar sozinho"
            texto="Conecte pelo Open Finance, regulado pelo Banco Central. Cada compra aparece organizada, sem você digitar.">
            <ul className="flex flex-wrap gap-1.5" aria-label="Alguns bancos que conectam">
              {BANCOS.map((b) => (
                <li key={b.nome} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[12px] font-medium text-zinc-700 dark:border-white/10 dark:bg-transparent dark:text-white/75">
                  <span className="w-2 h-2 rounded-full" style={{ background: b.cor }} aria-hidden />{b.nome}
                </li>
              ))}
            </ul>
          </Cartao>

          <Cartao n={3} Icone={BellRing} titulo="Veja tudo e seja avisado"
            texto="Saldo, cartões e contas do mês num painel só, e um lembrete no WhatsApp antes de cada vencimento.">
            <div className="space-y-2.5" aria-hidden>
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="text-zinc-500 dark:text-white/50">Livre pra gastar hoje</span>
                <span className="font-bold tabular-nums text-zinc-900 dark:text-white">R$ 47</span>
              </div>
              <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-white/10 overflow-hidden">
                <div className="h-full w-[62%] rounded-full" style={{ background: VERDE }} />
              </div>
              <p className="flex items-center gap-1.5 text-[13px] text-zinc-700 dark:text-white/75">
                <BellRing size={13} className={TXT_VERDE} /> Conta de luz vence amanhã
              </p>
            </div>
          </Cartao>
        </ol>
      </div>
    </section>
  );
}
