import { describe, expect, it } from 'vitest';
import { generateDemo } from './demo';
import { layoutGraph } from './graph';

describe('generateDemo', () => {
  const demo = generateDemo();

  it('es determinista', () => {
    expect(generateDemo().map((c) => c.sha)).toEqual(demo.map((c) => c.sha));
    expect(generateDemo(8)[5].sha).not.toBe(demo[5].sha);
  });

  it('es una historia válida: cada padre existe y es anterior', () => {
    const bySha = new Map(demo.map((c) => [c.sha, c]));
    for (const c of demo) {
      for (const p of c.parents) {
        expect(bySha.has(p)).toBe(true);
        expect(bySha.get(p)!.date).toBeLessThanOrEqual(c.date);
      }
    }
    expect(new Set(demo.map((c) => c.sha)).size).toBe(demo.length);
  });

  it('tiene ramas y merges, pero un grafo razonable', () => {
    const merges = demo.filter((c) => c.parents.length === 2);
    expect(demo.length).toBeGreaterThan(200);
    expect(merges.length).toBeGreaterThan(20);
    const { width } = layoutGraph(demo);
    expect(width).toBeGreaterThanOrEqual(2);
    expect(width).toBeLessThanOrEqual(4);
  });
});
