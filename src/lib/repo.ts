export interface RepoRef {
  owner: string;
  repo: string;
  /** Rama o etiqueta, si el enlace la indicaba. */
  ref?: string;
}

// Reglas de GitHub: usuarios de hasta 39 caracteres (letras, números y guiones), repos con . _ -
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Interpreta un repositorio escrito de cualquiera de las formas habituales:
 *   «vitejs/vite», «github.com/vitejs/vite», «https://github.com/vitejs/vite/tree/main»,
 *   «git@github.com:vitejs/vite.git», «https://github.com/vitejs/vite.git».
 */
export function parseRepo(input: string): RepoRef | null {
  let s = input.trim();
  if (!s) return null;
  s = s.replace(/^git@github\.com:/i, 'github.com/');
  s = s.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '');
  s = s.replace(/[?#].*$/, '');
  const parts = s.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!OWNER.test(owner) || !NAME.test(repo) || repo === '.' || repo === '..') return null;
  let ref: string | undefined;
  if ((parts[2] === 'tree' || parts[2] === 'commits') && parts[3]) ref = decodeURIComponent(parts.slice(3).join('/'));
  return ref ? { owner, repo, ref } : { owner, repo };
}

export const repoSlug = (r: RepoRef) => `${r.owner}/${r.repo}`;
