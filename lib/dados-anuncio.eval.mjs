// npx tsx lib/dados-anuncio.eval.mjs
import fs from 'node:fs';
import { dadosDoAnuncio } from './dados-anuncio.ts';
let ok = 0, ruim = 0;
const t = (n, c) => { if (c) ok++; else { ruim++; console.log('✗', n); } };
const req = (c = {}, h = {}) => ({ cookies: { get: (k) => (c[k] ? { value: c[k] } : undefined) }, headers: { get: (k) => h[k] ?? null } });

const d = dadosDoAnuncio(req({ _fbp: 'fb.1.2.3', _fbc: 'fb.1.2.clique' }, { 'x-forwarded-for': '1.2.3.4, 5.6.7.8', 'user-agent': 'U'.repeat(900) }));
t('leva os cookies do anúncio', d.fbp === 'fb.1.2.3' && d.fbc === 'fb.1.2.clique');
t('só o primeiro IP', d.fb_ip === '1.2.3.4');
t('user agent cabe no Stripe', d.fb_ua.length === 256);
const g = dadosDoAnuncio(req({ _fbc: 'x'.repeat(501), _fbp: 'y'.repeat(500) }));
t('cookie grande demais fica de fora', g.fbc === '' && g.fbp.length === 500);
t('sem nada, textos vazios', Object.values(dadosDoAnuncio(req())).every((v) => v === ''));

// Os DOIS checkouts de plano mandam, com os nomes que o webhook lê.
const webhook = fs.readFileSync('app/api/stripe/webhook/route.ts', 'utf8');
for (const k of Object.keys(d)) t(`webhook lê ${k}`, webhook.includes(`session.metadata?.${k} `));
for (const r of ['checkout', 'embedded-session']) t(`${r} manda os dados`, /dadosDoAnuncio\(req\)/.test(fs.readFileSync(`app/api/stripe/${r}/route.ts`, 'utf8')));

console.log(`${ruim ? '✗' : '✓'} dados do anúncio: ${ok} ok, ${ruim} falha(s)`);
process.exit(ruim ? 1 : 0);
