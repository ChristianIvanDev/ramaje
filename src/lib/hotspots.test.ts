import { describe, expect, it } from 'vitest';
import type { Commit } from './graph';
import { budget, byFolder, hotspots } from './hotspots';

const commit = (sha: string, author: string, parents = ['p'], date = 1): Commit => ({ sha, parents, message: '', author, date });
const file = (name: string, additions = 1, deletions = 0) => ({ name, status: 'modified' as const, additions, deletions });

describe('hotspots', () => {
  const items = [
    { commit: commit('a', 'Ana', ['p'], 10), files: [file('src/pagos/stripe.ts', 10, 2), file('README.md')] },
    { commit: commit('b', 'Leo', ['a'], 20), files: [file('src/pagos/stripe.ts', 5, 5)] },
    { commit: commit('c', 'Ana', ['b'], 30), files: [file('src/pagos/stripe.ts'), file('src/auth/login.ts')] },
    // Un merge repite cambios de su rama: no debe contar.
    { commit: commit('m', 'Ana', ['c', 'x'], 40), files: [file('src/pagos/stripe.ts', 99)] },
  ];
  const stats = hotspots(items);

  it('ordena por cantidad de commits y suma líneas y personas', () => {
    expect(stats[0]).toEqual({ name: 'src/pagos/stripe.ts', commits: 3, additions: 16, deletions: 7, authors: 2, last: 30, shas: ['a', 'b', 'c'] });
    expect(stats.map((s) => s.name)).toEqual(['src/pagos/stripe.ts', 'README.md', 'src/auth/login.ts']);
  });

  it('agrupa por carpeta sin contar dos veces un mismo commit', () => {
    expect(byFolder(stats)).toEqual([
      { folder: 'src/pagos', commits: 3, files: 1 },
      { folder: '(raíz)', commits: 1, files: 1 },
      { folder: 'src/auth', commits: 1, files: 1 },
    ]);
  });
});

describe('budget', () => {
  it('no agota el cupo de consultas', () => {
    expect(budget(100, null)).toBe(100); // con token o sin datos todavía
    expect(budget(100, 4800)).toBe(100);
    expect(budget(100, 40)).toBe(35);
    expect(budget(100, 3)).toBe(0);
  });
});
