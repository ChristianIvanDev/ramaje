/**
 * Dibujo del grafo de commits, como `git log --graph`.
 *
 * 1. Orden topológico: cada commit aparece antes que sus padres. Entre los que están listos,
 *    va primero el más reciente. Así el gráfico es correcto aunque el reloj de algún autor
 *    estuviera mal (un hijo «más viejo» que su padre).
 * 2. Carriles: se recorre la lista de arriba abajo llevando qué commit «espera» cada columna.
 *    Un commit ocupa la columna que lo esperaba; su primer padre hereda la columna (y el color)
 *    y cada padre extra de un merge abre una columna nueva o se une a la que ya lo esperaba.
 */

export interface Commit {
  sha: string;
  parents: string[];
  message: string;
  author: string;
  login?: string;
  avatar?: string;
  /** Fecha del commit, en milisegundos. */
  date: number;
}

/** Una línea entre la fila anterior (x1) y esta (x2), en columnas. */
export interface Segment {
  x1: number;
  x2: number;
  color: number;
}

export interface Row {
  commit: Commit;
  col: number;
  color: number;
  /** Líneas que llegan desde la fila de arriba. */
  above: Segment[];
  /** Solo en la última fila: carriles que siguen más allá de lo cargado. */
  below?: Segment[];
}

export interface Layout {
  rows: Row[];
  /** Columnas necesarias para dibujar todo. */
  width: number;
}

/** Ordena con los hijos antes que sus padres y, entre los disponibles, el más reciente primero. */
export function topoSort(commits: Commit[]): Commit[] {
  const bySha = new Map(commits.map((c) => [c.sha, c]));
  const children = new Map<string, number>(); // cuántos hijos (dentro del conjunto) quedan por colocar
  for (const c of commits) for (const p of c.parents) if (bySha.has(p)) children.set(p, (children.get(p) ?? 0) + 1);

  const heap = new MaxHeap<Commit>((a, b) => a.date - b.date || (a.sha < b.sha ? 1 : -1));
  for (const c of commits) if (!children.get(c.sha)) heap.push(c);

  const out: Commit[] = [];
  while (heap.size) {
    const c = heap.pop()!;
    out.push(c);
    for (const p of c.parents) {
      if (!bySha.has(p)) continue;
      const left = children.get(p)! - 1;
      children.set(p, left);
      if (left === 0) heap.push(bySha.get(p)!);
    }
  }
  // Un ciclo es imposible en Git, pero si los datos vinieran corruptos no perdemos commits.
  if (out.length < commits.length) {
    const seen = new Set(out.map((c) => c.sha));
    out.push(...commits.filter((c) => !seen.has(c.sha)).sort((a, b) => b.date - a.date));
  }
  return out;
}

interface Lane {
  sha: string;
  color: number;
  /** Columna en la fila anterior desde la que baja la línea. */
  from: number;
}

export const PALETTE_SIZE = 8;

export function layoutGraph(input: Commit[], options: { sorted?: boolean } = {}): Layout {
  const commits = options.sorted ? input : topoSort(input);
  const lanes: (Lane | null)[] = [];
  let pending: Segment[] = []; // líneas de merge que salen del commit anterior hacia otra columna
  let nextColor = 0;
  let width = 0;
  const rows: Row[] = [];

  const freeLane = (avoid = -1) => {
    for (let i = 0; i < lanes.length; i++) if (!lanes[i] && i !== avoid) return i;
    return lanes.length;
  };

  for (const commit of commits) {
    const waiting: number[] = [];
    lanes.forEach((l, i) => l?.sha === commit.sha && waiting.push(i));
    const col = waiting.length ? waiting[0] : freeLane();
    const color = waiting.length ? lanes[col]!.color : nextColor++ % PALETTE_SIZE;

    // Líneas desde la fila de arriba: los carriles que esperaban este commit convergen en él.
    const above: Segment[] = [];
    lanes.forEach((l, i) => {
      if (l) above.push({ x1: l.from, x2: l.sha === commit.sha ? col : i, color: l.color });
    });
    for (const p of pending) {
      const target = lanes[p.x2];
      above.push({ x1: p.x1, x2: target && target.sha === commit.sha ? col : p.x2, color: p.color });
    }
    pending = [];

    for (const i of waiting) lanes[i] = null;
    lanes.forEach((l, i) => l && (l.from = i));

    // El primer padre hereda la columna; los demás (merge) abren o reutilizan una.
    const [first, ...rest] = commit.parents;
    if (first) lanes[col] = { sha: first, color, from: col };
    for (const p of rest) {
      const existing = lanes.findIndex((l) => l?.sha === p);
      if (existing >= 0) {
        pending.push({ x1: col, x2: existing, color: lanes[existing]!.color });
      } else {
        const l = freeLane(col);
        lanes[l] = { sha: p, color: nextColor++ % PALETTE_SIZE, from: col };
      }
    }
    while (lanes.length && !lanes[lanes.length - 1]) lanes.pop();

    width = Math.max(width, col + 1, lanes.length, ...above.map((s) => Math.max(s.x1, s.x2) + 1));
    rows.push({ commit, col, color, above });
  }

  // Lo que sigue abierto al final es historia que no se cargó: se dibuja como una línea que se pierde.
  if (rows.length) {
    const below: Segment[] = [];
    lanes.forEach((l, i) => l && below.push({ x1: l.from, x2: i, color: l.color }));
    below.push(...pending);
    if (below.length) rows[rows.length - 1].below = below;
  }
  return { rows, width };
}

class MaxHeap<T> {
  private data: T[] = [];
  constructor(private cmp: (a: T, b: T) => number) {}
  get size() {
    return this.data.length;
  }
  push(x: T) {
    const d = this.data;
    d.push(x);
    let i = d.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(d[i], d[p]) <= 0) break;
      [d[i], d[p]] = [d[p], d[i]];
      i = p;
    }
  }
  pop(): T | undefined {
    const d = this.data;
    if (!d.length) return undefined;
    const top = d[0];
    const last = d.pop()!;
    if (d.length) {
      d[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < d.length && this.cmp(d[l], d[m]) > 0) m = l;
        if (r < d.length && this.cmp(d[r], d[m]) > 0) m = r;
        if (m === i) break;
        [d[i], d[m]] = [d[m], d[i]];
        i = m;
      }
    }
    return top;
  }
}
