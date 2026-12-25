import { parseRepo, type RepoRef } from './repo';

export const VIEWS = ['historia', 'actividad', 'archivos', 'repeticion'] as const;
export type ViewId = (typeof VIEWS)[number];

export interface UrlState {
  repo?: RepoRef;
  demo?: boolean;
  view?: ViewId;
  commit?: string;
}

/** Lee el estado de la dirección: «?repo=vitejs/vite&rama=main&vista=archivos&commit=abc123». */
export function readUrl(search: string): UrlState {
  const p = new URLSearchParams(search);
  const out: UrlState = {};
  if (p.has('ejemplo')) out.demo = true;
  const repo = p.get('repo');
  if (repo && !out.demo) {
    const ref = parseRepo(repo);
    if (ref) {
      const rama = p.get('rama');
      out.repo = rama ? { ...ref, ref: rama } : ref;
    }
  }
  const view = p.get('vista');
  if (view && (VIEWS as readonly string[]).includes(view)) out.view = view as ViewId;
  const commit = p.get('commit');
  if (commit && /^[0-9a-f]{7,40}$/i.test(commit)) out.commit = commit.toLowerCase();
  return out;
}

export function writeUrl(s: UrlState): string {
  const p = new URLSearchParams();
  if (s.demo) p.set('ejemplo', '');
  else if (s.repo) {
    p.set('repo', `${s.repo.owner}/${s.repo.repo}`);
    if (s.repo.ref) p.set('rama', s.repo.ref);
  }
  if ((s.demo || s.repo) && s.view && s.view !== 'historia') p.set('vista', s.view);
  if ((s.demo || s.repo) && s.commit) p.set('commit', s.commit);
  const q = p.toString().replace(/ejemplo=(&|$)/, 'ejemplo$1');
  return q ? `?${q}` : '';
}
