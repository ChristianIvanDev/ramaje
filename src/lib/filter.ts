import type { Commit } from './graph';

export interface Filter {
  query: string;
  author: string;
  /** Fechas como «AAAA-MM-DD» (inclusive), o vacío. */
  from: string;
  to: string;
  hideMerges: boolean;
}

export const EMPTY_FILTER: Filter = { query: '', author: '', from: '', to: '', hideMerges: false };

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export const isActive = (f: Filter) => !!(f.query.trim() || f.author || f.from || f.to || f.hideMerges);

/**
 * Commits que cumplen el filtro. La búsqueda no distingue mayúsculas ni acentos y busca en el
 * mensaje, el autor y el SHA (con 4 o más caracteres, también por prefijo).
 */
export function matchCommits(commits: Commit[], f: Filter): Set<string> {
  const q = norm(f.query.trim());
  const isSha = /^[0-9a-f]{4,40}$/.test(q);
  const from = f.from ? Date.parse(`${f.from}T00:00:00`) : -Infinity;
  const to = f.to ? Date.parse(`${f.to}T23:59:59.999`) : Infinity;
  const out = new Set<string>();
  for (const c of commits) {
    if (f.author && c.author !== f.author) continue;
    if (c.date < from || c.date > to) continue;
    if (f.hideMerges && c.parents.length > 1) continue;
    if (q && !(norm(c.message).includes(q) || norm(c.author).includes(q) || (c.login && norm(c.login).includes(q)) || (isSha && c.sha.startsWith(q)))) continue;
    out.add(c.sha);
  }
  return out;
}

/** Autores ordenados por cantidad de commits. */
export function authorsByCount(commits: Commit[]): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const c of commits) m.set(c.author, (m.get(c.author) ?? 0) + 1);
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
