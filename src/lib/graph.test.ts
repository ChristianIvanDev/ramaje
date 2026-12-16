import { describe, expect, it } from 'vitest';
import { layoutGraph, topoSort, type Commit } from './graph';

let t = 0;
const c = (sha: string, parents: string[] = [], date = ++t * 1000): Commit => ({ sha, parents, message: sha, author: 'Ana', date });
const order = (cs: Commit[]) => topoSort(cs).map((x) => x.sha).join(' ');
const cols = (cs: Commit[]) => Object.fromEntries(layoutGraph(cs).rows.map((r) => [r.commit.sha, r.col]));

describe('topoSort', () => {
  it('pone primero lo más reciente', () => {
    expect(order([c('A'), c('B', ['A']), c('C', ['B'])])).toBe('C B A');
  });

  it('respeta padres e hijos aunque el reloj del autor estuviera mal', () => {
    // B es hijo de A pero tiene una fecha anterior: aun así va antes.
    const A = c('A', [], 5000);
    const B = c('B', ['A'], 1000);
    expect(order([A, B])).toBe('B A');
  });

  it('no pierde commits si los padres no están cargados', () => {
    expect(order([c('X', ['fuera']), c('Y', ['X'])])).toBe('Y X');
  });
});

describe('layoutGraph', () => {
  it('una historia lineal ocupa una sola columna', () => {
    const l = layoutGraph([c('A'), c('B', ['A']), c('C', ['B'])]);
    expect(l.width).toBe(1);
    expect(l.rows.map((r) => r.col)).toEqual([0, 0, 0]);
    expect(l.rows[0].above).toEqual([]);
    expect(l.rows[1].above).toEqual([{ x1: 0, x2: 0, color: 0 }]);
  });

  it('una rama y su merge usan dos columnas y se vuelven a juntar', () => {
    //      E (merge)
    //      | \
    //      C  D (rama)
    //      | /
    //      B
    //      |
    //      A
    const cs = [c('A'), c('B', ['A']), c('C', ['B']), c('D', ['B']), c('E', ['C', 'D'])];
    const l = layoutGraph(cs);
    expect(l.width).toBe(2);
    const at = cols(cs);
    expect(at.E).toBe(0);
    expect(at.C).toBe(0); // la línea principal sigue el primer padre
    expect(at.D).toBe(1);
    expect(at.B).toBe(0);
    const B = l.rows.find((r) => r.commit.sha === 'B')!;
    // Las dos ramas convergen en B.
    expect(B.above.map((s) => `${s.x1}→${s.x2}`).sort()).toEqual(['0→0', '1→0']);
    // La rama lleva otro color que la principal.
    const D = l.rows.find((r) => r.commit.sha === 'D')!;
    expect(D.color).not.toBe(l.rows[0].color);
  });

  it('libera la columna de una rama ya unida para reutilizarla', () => {
    const cs = [c('A'), c('B', ['A']), c('C', ['A']), c('D', ['B', 'C']), c('E', ['D']), c('F', ['D']), c('G', ['E', 'F'])];
    expect(layoutGraph(cs).width).toBe(2);
  });

  it('marca la historia que sigue más allá de lo cargado', () => {
    const l = layoutGraph([c('Y', ['X']), c('Z', ['Y'])]);
    expect(l.rows[l.rows.length - 1].below).toEqual([{ x1: 0, x2: 0, color: 0 }]);
  });

  it('un merge con un padre que ya tenía columna no abre otra', () => {
    // M une main con una rama cuyo padre ya está esperando en otra columna.
    const cs = [c('A'), c('B', ['A']), c('C', ['A']), c('D', ['C']), c('M', ['B', 'D']), c('N', ['M', 'C'])];
    const l = layoutGraph(cs);
    expect(l.width).toBeLessThanOrEqual(3);
    expect(l.rows).toHaveLength(6);
  });

  it('aguanta historias grandes', () => {
    const many: Commit[] = [c('r0')];
    for (let i = 1; i < 5000; i++) many.push(c(`r${i}`, i % 50 === 0 ? [`r${i - 1}`, `r${i - 7}`] : [`r${i - 1}`]));
    const start = performance.now();
    const l = layoutGraph(many);
    expect(l.rows).toHaveLength(5000);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
