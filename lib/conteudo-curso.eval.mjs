// Módulos e aulas: a lista colada, as durações e o mesmo progresso do servidor.
// Rodar: npm run eval:conteudo-curso
import { createRequire } from 'module';
import { existsSync } from 'fs';
import * as T from './conteudo-curso.ts';

let n = 0;
const falhas = [];
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) falhas.push(`${m}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };

// ── Igual ao servidor ──
const caminho = new URL('../../sora-backend/src/services/conteudoCurso.js', import.meta.url);
if (existsSync(caminho)) {
  process.env.SUPABASE_URL ||= 'http://falso'; process.env.SUPABASE_KEY ||= 'falso';
  const B = createRequire(import.meta.url)('../../sora-backend/src/services/conteudoCurso.js');
  eq([T.LIMITES, T.TIPOS_COM_MODULO], [B.LIMITES, B.TIPOS_COM_MODULO], 'limites');
  for (let s = 1; s <= 300; s++) {
    let x = s * 7919; const r = (k) => (x = (x * 48271) % 2147483647) % k;
    const l = Array.from({ length: r(12) }, (_, i) => ({ id: `a${i}`, ordem: r(5) ? r(8) : null, prioridade: r(6), created_at: `2026-01-0${1 + r(9)}`, duracao_min: r(5) ? 1 + r(90) : null, concluida_em: r(2) ? '2026-12-01' : null }));
    eq(T.resumir(l), B.resumir(l), `resumo ${s}`);
    eq(T.ordenar(l).map((a) => a.id), B.ordenar(l).map((a) => a.id), `ordem ${s}`);
  }
} else console.log('(sem o repositório do backend ao lado: só os casos da tela)');

// ── Duração ──
for (const [t, v] of [['30', 30], ['30min', 30], ['30 min', 30], ['45 minutos', 45], ['30m', 30], ["30'", 30], ['1h', 60], ['1 hora', 60], ['2 horas', 120], ['1h30', 90], ['1h 30min', 90], ['1 hora e 20 minutos', 80], ['1h30m', 90], ['1,5h', 90], ['1.5 h', 90],
  ['12:35', 13], ['00:20', 1], ['1:02:35', 63], ['05m12s', 5], ['12min 40s', 13], ['(30 min)', 30], ['', null], ['abc', undefined], ['0', undefined], ['1441', undefined], ['25h', undefined], ['1440', 1440]]) eq(String(T.lerDuracao(t)), String(v), `duração "${t}"`);
for (const [m, t] of [[0, '0 min'], [45, '45 min'], [60, '1h'], [65, '1h05'], [540, '9h'], [90, '1h30']]) eq(T.fmtMin(m), t, `texto ${m}`);

// ── Lista ──
const L = (t, p) => T.lerLista(t, p).map((m) => `${m.nome ?? '-'}[${m.aulas.map((a) => `${a.titulo}${a.duracao_min ? `=${a.duracao_min}` : ''}`).join('|')}]`).join(' ');
eq(L('Módulo 1\nBoas-vindas 5min\nFerramentas - 30 min\n\nMódulo 2: Prática\nExercício (1h20)'), 'Módulo 1[Boas-vindas=5|Ferramentas=30] Módulo 2: Prática[Exercício=80]', 'módulos pelo nome');
eq(L('Seção 1: Introdução\n0 / 2 | 12min\n1. Bem-vindos\n05:12\n2. Como estudar\n07:00\nSeção 2: Base\n0 / 1 | 3min\n3. Começando\n3min'), 'Seção 1: Introdução[1. Bem-vindos=5|2. Como estudar=7] Seção 2: Base[3. Começando=3]', 'colado da plataforma, duração na linha de baixo');
eq(L('Português:\nCrase\nPontuação 45min\nMatemática:\nFrações'), 'Português[Crase|Pontuação=45] Matemática[Frações]', 'dois-pontos no fim');
eq(L('Português\n- Crase\n- Pontuação 45min\nDireito\n- Artigo 5º'), 'Português[Crase|Pontuação=45] Direito[Artigo 5º]', 'marcadores');
eq(L('Português\n\tCrase\n\tPontuação'), 'Português[Crase|Pontuação]', 'recuo');
eq(L('- Crase\n- Pontuação'), '-[Crase|Pontuação]', 'só marcadores: sem módulo');
eq(L('  Crase\n  Pontuação'), '-[Crase|Pontuação]', 'tudo recuado: sem módulo');
eq(L('Aula 1\nAula 2\nAula 3', 30), '-[Aula 1=30|Aula 2=30|Aula 3=30]', 'duração padrão');
eq(L('Aula 1 10min\nAula 2', 30), '-[Aula 1=10|Aula 2=30]', 'a escrita vale mais que a padrão');
eq(L('Língua Portuguesa: interpretação de texto; crase; pontuação.'), 'Língua Portuguesa[interpretação de texto|crase|pontuação]', 'linha do edital');
eq(L('# Base\nUm\n## Avançado\nDois'), 'Base[Um] Avançado[Dois]', 'títulos com #');
eq(L('Módulo 1 (6 aulas) 3h\nUm'), 'Módulo 1[Um]', 'duração do módulo não vira aula');
eq(L('Introdução: o que é Excel\nFórmulas: SOMA e SE 20min'), '-[Introdução: o que é Excel|Fórmulas: SOMA e SE=20]', 'dois-pontos no meio é aula');
eq(L('Constituição de 1988\nWindows 10\nLei 8.112/90\nTop 5 atalhos'), '-[Constituição de 1988|Windows 10|Lei 8.112/90|Top 5 atalhos]', 'número no nome não é duração');
eq(L('Unidade de medida\nParte teórica\nSemana da arte moderna'), '-[Unidade de medida|Parte teórica|Semana da arte moderna]', 'palavra de módulo sem número é aula');
eq(L('5 aulas para começar'), '-[5 aulas para começar]', 'contagem dentro do nome fica');
eq(L('Módulo II\nUm\nCapítulo IV\nDois'), 'Módulo II[Um] Capítulo IV[Dois]', 'romanos');
eq(L('10:00\n\n 5 aulas \nUm'), '-[Um]', 'duração e contagem soltas não viram nada');
eq(L(''), '', 'vazio');
eq(T.lerLista('a'.repeat(300))[0].aulas[0].titulo.length, 200, 'corta no limite');

// ── Montar iguais (o exemplo do cliente) ──
const tres = T.montarIguais({ modulos: 3, aulas: 6, min: 30, tipo: 'online' });
eq(T.totalDe(tres), { modulos: 3, aulas: 18, min: 540, sem_duracao: 0 }, '3 módulos de 3 h');
eq([tres[2].nome, tres[2].aulas[0].titulo], ['Módulo 3', 'Aula 1'], 'nomes');
eq(T.montarIguais({ modulos: 1, aulas: 1, min: null, tipo: 'concurso', jaModulos: 2 }), [{ nome: 'Disciplina 3', aulas: [{ titulo: 'Tópico 1', duracao_min: null }] }], 'concurso, continua a numeração');
eq(T.totalDe(T.montarIguais({ modulos: 0, aulas: 4, min: 10 })), { modulos: 0, aulas: 4, min: 40, sem_duracao: 0 }, 'sem módulos');
eq(T.montarIguais({ modulos: 0, aulas: 0, min: 10 }), [], 'nada');
eq([T.problemaDe(tres), !!T.problemaDe(tres, 'online', { modulos: 98, aulas: 0 }), !!T.problemaDe(tres, 'online', { modulos: 0, aulas: 990 })], [null, true, true], 'limites');

// ── Agrupar e próxima ──
const A = (id, disciplina_id, ordem, feita) => ({ id, disciplina_id, ordem, titulo: id, duracao_min: 30, concluida_em: feita ? 'x' : null });
const g = T.agrupar([{ id: 'm2', nome: 'B', ordem: 2 }, { id: 'm1', nome: 'A', ordem: 1 }], [A('c', 'm2', 1), A('b', 'm1', 2), A('a', 'm1', 1, 1), A('s', null, 1, 1)]);
eq(g.map((x) => `${x.modulo?.nome ?? '-'}:${x.aulas.map((a) => a.id).join('')}`), ['-:s', 'A:ab', 'B:c'], 'ordem dos grupos');
eq([T.proximaAula(g).aula.id, T.proximaAula(g).modulo.nome, T.proximaAula([])], ['b', 'A', null], 'próxima');

// ── Ritmo ──
const r = (aulas, feitas, min, min_feitos, por_tempo = true) => ({ aulas, feitas, min, min_feitos, por_tempo, sem_duracao: 0, pct: 0 });
eq(T.ritmo(r(18, 0, 540, 0), '2026-12-23', '2026-12-14'), { tipo: 'min_dia', n: 55, dias: 10 }, 'por dia, de 5 em 5');
eq(T.ritmo(r(18, 17, 540, 510), '2026-12-14', '2026-12-14'), { tipo: 'min_dia', n: 30, dias: 1 }, 'termina hoje');
eq(T.ritmo(r(20, 0, 0, 0, false), '2026-12-23', '2026-12-14'), { tipo: 'aulas_dia', n: 2, dias: 10 }, 'aulas por dia');
eq(T.ritmo(r(10, 0, 0, 0, false), '2027-01-17', '2026-12-14'), { tipo: 'aulas_semana', n: 2, dias: 35 }, 'aulas por semana');
eq([T.ritmo(r(2, 0, 60, 0), '2026-12-13', '2026-12-14'), T.ritmo(r(2, 2, 60, 60), '2026-12-30', '2026-12-14'), T.ritmo(r(2, 0, 60, 0), null, '2026-12-14')], [null, null, null], 'sem ritmo');
eq(T.ultimosDias('2026-03-01', 3), ['2026-02-27', '2026-02-28', '2026-03-01'], 'dias');

if (falhas.length) { console.error(`✗ ${falhas.length} falha(s) de ${n}\n` + falhas.slice(0, 20).join('\n')); process.exit(1); }
console.log(`✓ conteúdo do curso: ${n} verificações`);
