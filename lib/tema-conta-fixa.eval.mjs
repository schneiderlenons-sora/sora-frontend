// =============================================================================
// EVAL do ícone da conta fixa: categoria primeiro, descrição só se ela for
// genérica (📦). Relato do dono 23/12/2026: POLP/Supabase (Assinaturas) e
// Cama Box (Casa e decoração) saíam com a caixa.
// Rodar: npx tsx lib/tema-conta-fixa.eval.mjs
// =============================================================================
import { getCategoriaTheme, temaDeContaFixa } from './categorias.ts';

const falhas = [];
const eq = (a, b, m) => { if (a !== b) falhas.push(`${m}: esperado ${b}, veio ${a}`); };
// Categorias do usuário como o banco guarda (subcategoria com ícone próprio).
const doUsuario = [{ nome: 'Casa e decoração', icone: '🏡' }, { nome: 'Assinaturas', icone: '📺' }];
const tema = (n) => getCategoriaTheme(n, doUsuario);

eq(temaDeContaFixa(tema, 'POLP', 'Assinaturas').emoji, '📺', 'POLP em Assinaturas');
eq(temaDeContaFixa(tema, 'Supabase', 'Assinaturas').emoji, '📺', 'Supabase em Assinaturas');
eq(temaDeContaFixa(tema, 'Cama Box', 'Casa e decoração').emoji, '🏡', 'Cama Box em Casa e decoração');
// Categoria genérica: a descrição ainda resolve (o caso que a regra antiga cuidava).
eq(temaDeContaFixa(tema, 'Academia', 'Outros').emoji, '💪', 'academia em Outros → 💪');
eq(temaDeContaFixa(tema, 'Academia', null).emoji, '💪', 'academia sem categoria → 💪');
// Categoria com emoji no nome (legado) vence.
eq(temaDeContaFixa(tema, 'Qualquer', '🎮 Jogos').emoji, '🎮', 'emoji no nome da categoria');
// Nada conhecido: continua a caixa, sem quebrar.
eq(temaDeContaFixa(tema, 'XPTO', 'Outros').emoji, '📦', 'nada conhecido → 📦');
eq(temaDeContaFixa(tema, '', '').emoji, '📦', 'vazio → 📦');
// A cor vem do mesmo tema que deu o emoji.
eq(temaDeContaFixa(tema, 'Cama Box', 'Casa e decoração').color, tema('Casa e decoração').color, 'cor da categoria');

if (falhas.length) { console.error(`✗ ${falhas.length} falha(s):`); falhas.forEach((f) => console.error('  ·', f)); process.exit(1); }
console.log('✓ ícone da conta fixa: categoria primeiro');
