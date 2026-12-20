import { describe, expect, it } from 'vitest';
import { authorsByCount, EMPTY_FILTER, isActive, matchCommits } from './filter';
import type { Commit } from './graph';

const at = (d: string) => Date.parse(`${d}T12:00:00`);
const commits: Commit[] = [
  { sha: 'aaaa1111', parents: [], message: 'feat: agrega la búsqueda', author: 'Ana Torres', login: 'anatorres', date: at('2026-01-10') },
  { sha: 'bbbb2222', parents: ['aaaa1111'], message: 'fix: corrige el login', author: 'Leo García', date: at('2026-02-05') },
  { sha: 'cccc3333', parents: ['bbbb2222', 'aaaa1111'], message: 'Merge pull request #3', author: 'Ana Torres', date: at('2026-03-01') },
];
const run = (patch: Partial<typeof EMPTY_FILTER>) => [...matchCommits(commits, { ...EMPTY_FILTER, ...patch })];

describe('matchCommits', () => {
  it('sin filtro, todo coincide', () => {
    expect(run({})).toEqual(['aaaa1111', 'bbbb2222', 'cccc3333']);
    expect(isActive(EMPTY_FILTER)).toBe(false);
  });

  it('busca sin importar mayúsculas ni acentos', () => {
    expect(run({ query: 'BUSQUEDA' })).toEqual(['aaaa1111']);
    expect(run({ query: 'garcia' })).toEqual(['bbbb2222']);
    expect(run({ query: 'anatorres' })).toEqual(['aaaa1111']);
  });

  it('busca por SHA con prefijo', () => {
    expect(run({ query: 'bbbb' })).toEqual(['bbbb2222']);
  });

  it('filtra por autor, fechas y merges', () => {
    expect(run({ author: 'Ana Torres' })).toEqual(['aaaa1111', 'cccc3333']);
    expect(run({ from: '2026-02-01', to: '2026-02-28' })).toEqual(['bbbb2222']);
    expect(run({ to: '2026-01-10' })).toEqual(['aaaa1111']); // el día final cuenta completo
    expect(run({ hideMerges: true })).toEqual(['aaaa1111', 'bbbb2222']);
  });
});

describe('authorsByCount', () => {
  it('ordena por cantidad de commits', () => {
    expect(authorsByCount(commits)).toEqual([
      { name: 'Ana Torres', count: 2 },
      { name: 'Leo García', count: 1 },
    ]);
  });
});
