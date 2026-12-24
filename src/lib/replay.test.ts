import { describe, expect, it } from 'vitest';
import type { Commit } from './graph';
import { buildReplay, countUntil, rowFor } from './replay';

const c = (author: string, date: number): Commit => ({ sha: `${author}${date}`, parents: [], message: '', author, date });

describe('buildReplay', () => {
  const commits = [c('Leo', 30), c('Ana', 10), c('Ana', 20), c('Sofía', 40), c('Mark', 50), c('Ana', 60)];

  it('ordena por fecha y crea una franja por persona en orden de llegada', () => {
    const r = buildReplay(commits);
    expect(r.commits.map((x) => x.date)).toEqual([10, 20, 30, 40, 50, 60]);
    expect(r.rows.map((x) => x.name)).toEqual(['Ana', 'Leo', 'Sofía', 'Mark']);
    expect([r.start, r.end]).toEqual([10, 60]);
  });

  it('agrupa a quienes tienen menos commits en «Otras personas»', () => {
    const r = buildReplay(commits, 2);
    expect(r.rows).toEqual([
      { name: 'Ana', count: 3 },
      { name: 'Leo', count: 1 },
      { name: 'Otras personas', count: 2 },
    ]);
    expect(rowFor(r, 'Mark')).toBe(2);
    expect(rowFor(r, 'Ana')).toBe(0);
  });
});

describe('countUntil', () => {
  it('cuenta los commits hasta un instante', () => {
    const r = buildReplay([c('A', 10), c('A', 20), c('A', 20), c('A', 30)]);
    expect(countUntil(r, 5)).toBe(0);
    expect(countUntil(r, 20)).toBe(3);
    expect(countUntil(r, 99)).toBe(4);
  });
});
