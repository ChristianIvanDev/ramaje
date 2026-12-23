import type { Commit } from './graph';
import type { FileChange } from './github';

export interface FileStat {
  name: string;
  commits: number;
  additions: number;
  deletions: number;
  authors: number;
  last: number;
  /** Commits que tocaron el archivo, para resaltarlos en la historia. */
  shas: string[];
}

export interface FolderStat {
  folder: string;
  commits: number;
  files: number;
}

/**
 * Archivos más cambiados. Un archivo que se toca en muchos commits y por muchas personas suele
 * ser una parte frágil o central del código: buen lugar para empezar a revisar.
 * Los merges no cuentan (repetirían los cambios de su rama).
 */
export function hotspots(items: { commit: Commit; files: FileChange[] }[]): FileStat[] {
  const m = new Map<string, FileStat & { who: Set<string> }>();
  for (const { commit, files } of items) {
    if (commit.parents.length > 1) continue;
    for (const f of files) {
      let s = m.get(f.name);
      if (!s) {
        s = { name: f.name, commits: 0, additions: 0, deletions: 0, authors: 0, last: 0, shas: [], who: new Set() };
        m.set(f.name, s);
      }
      s.commits++;
      s.additions += f.additions;
      s.deletions += f.deletions;
      s.who.add(commit.login ?? commit.author);
      s.last = Math.max(s.last, commit.date);
      s.shas.push(commit.sha);
    }
  }
  return [...m.values()]
    .map(({ who, ...s }) => ({ ...s, authors: who.size }))
    .sort((a, b) => b.commits - a.commits || b.additions + b.deletions - (a.additions + a.deletions) || a.name.localeCompare(b.name));
}

/** Suma por carpeta de primer o segundo nivel («src/pagos»), para ver qué zona del código se mueve más. */
export function byFolder(files: FileStat[], depth = 2): FolderStat[] {
  const m = new Map<string, { commits: Set<string>; files: number }>();
  for (const f of files) {
    const parts = f.name.split('/');
    const folder = parts.length > 1 ? parts.slice(0, Math.min(depth, parts.length - 1)).join('/') : '(raíz)';
    const cur = m.get(folder) ?? { commits: new Set<string>(), files: 0 };
    f.shas.forEach((s) => cur.commits.add(s));
    cur.files++;
    m.set(folder, cur);
  }
  return [...m.entries()].map(([folder, v]) => ({ folder, commits: v.commits.size, files: v.files })).sort((a, b) => b.commits - a.commits);
}

/** Cuántos commits analizar sin agotar el cupo: deja un margen para seguir navegando. */
export function budget(wanted: number, remaining: number | null): number {
  if (remaining === null) return wanted;
  return Math.max(0, Math.min(wanted, remaining - 5));
}
