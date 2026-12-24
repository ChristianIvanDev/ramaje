import type { Commit } from './graph';

export interface Replay {
  /** Commits del más antiguo al más reciente. */
  commits: Commit[];
  start: number;
  end: number;
  /** Una franja por persona, en el orden en que llegaron al proyecto; el resto va en «Otras». */
  rows: { name: string; count: number }[];
  rowOf: Map<string, number>;
}

export const MAX_ROWS = 10;

export function buildReplay(input: Commit[], maxRows = MAX_ROWS): Replay {
  const commits = [...input].sort((a, b) => a.date - b.date);
  const counts = new Map<string, number>();
  for (const c of commits) counts.set(c.author, (counts.get(c.author) ?? 0) + 1);
  // Las personas con más commits tienen franja propia; se ordenan por su primera aparición.
  const top = new Set([...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, maxRows).map(([n]) => n));
  const order: string[] = [];
  for (const c of commits) if (top.has(c.author) && !order.includes(c.author)) order.push(c.author);
  const rows = order.map((name) => ({ name, count: counts.get(name)! }));
  const others = commits.filter((c) => !top.has(c.author)).length;
  if (others) rows.push({ name: 'Otras personas', count: others });
  const rowOf = new Map(order.map((n, i) => [n, i]));
  return { commits, start: commits[0]?.date ?? 0, end: commits[commits.length - 1]?.date ?? 0, rows, rowOf };
}

/** Cuántos commits hay hasta el instante t (búsqueda binaria). */
export function countUntil(replay: Replay, t: number): number {
  let lo = 0;
  let hi = replay.commits.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (replay.commits[mid].date <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Fila de un autor: su franja, o la de «Otras personas». */
export const rowFor = (replay: Replay, author: string) => replay.rowOf.get(author) ?? replay.rows.length - 1;
