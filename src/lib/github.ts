import type { ResponseCache } from './cache';
import type { Commit } from './graph';

const API = 'https://api.github.com';

export type ApiErrorKind = 'not-found' | 'rate-limit' | 'unauthorized' | 'empty' | 'network' | 'other';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    /** Para «rate-limit»: cuándo se renueva el cupo (ms). */
    readonly resetAt?: number,
  ) {
    super(message);
  }
}

export interface RateLimit {
  limit: number;
  remaining: number;
  resetAt: number;
}

export interface RepoInfo {
  fullName: string;
  description: string | null;
  defaultBranch: string;
  stars: number;
  url: string;
}

/** Interpreta la cabecera Link de GitHub y devuelve la URL de la página siguiente. */
export function nextLink(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(',')) {
    const m = part.match(/<([^>]+)>;\s*rel="next"/);
    if (m) return m[1];
  }
  return null;
}

export function readRateLimit(headers: Headers): RateLimit | null {
  const limit = Number(headers.get('x-ratelimit-limit'));
  const remaining = Number(headers.get('x-ratelimit-remaining'));
  const reset = Number(headers.get('x-ratelimit-reset'));
  if (!headers.has('x-ratelimit-limit')) return null;
  return { limit, remaining, resetAt: reset * 1000 };
}

/** Convierte un commit de la API de GitHub al formato del grafo. */
export function mapCommit(c: any): Commit {
  return {
    sha: c.sha,
    parents: (c.parents ?? []).map((p: { sha: string }) => p.sha),
    message: c.commit?.message ?? '',
    author: c.commit?.author?.name ?? c.author?.login ?? 'Desconocido',
    login: c.author?.login ?? undefined,
    avatar: c.author?.avatar_url ?? undefined,
    // La fecha del committer es la que mejor sigue el orden real (un rebase la actualiza).
    date: Date.parse(c.commit?.committer?.date ?? c.commit?.author?.date ?? 0),
  };
}

export class GitHubClient {
  rate: RateLimit | null = null;
  onRate?: (r: RateLimit) => void;

  /** Consultas que respondió la caché (304). */
  savedRequests = 0;
  private inflight = new Map<string, Promise<Response>>();

  constructor(
    private token?: string,
    private fetcher: typeof fetch = (...args) => fetch(...args),
    private cache?: ResponseCache,
  ) {}

  /** Si ya hay una petición idéntica en curso, se comparte en lugar de repetirla. */
  async request(path: string): Promise<Response> {
    const url = path.startsWith('http') ? path : API + path;
    let p = this.inflight.get(url);
    if (!p) {
      p = this.send(url).finally(() => this.inflight.delete(url));
      this.inflight.set(url, p);
    }
    return (await p).clone();
  }

  private async send(url: string): Promise<Response> {
    const cached = await this.cache?.get(url);
    let res: Response;
    try {
      res = await this.fetcher(url, {
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          ...(cached ? { 'If-None-Match': cached.etag } : {}),
        },
      });
    } catch {
      throw new ApiError('network', 'No hay conexión con GitHub. Revisa tu internet.');
    }
    const rate = readRateLimit(res.headers);
    if (rate) {
      this.rate = rate;
      this.onRate?.(rate);
    }
    // 304: no cambió nada desde la última vez. Con token, GitHub no lo descuenta del cupo.
    if (res.status === 304 && cached) {
      this.savedRequests++;
      return new Response(cached.body, { status: 200, headers: cached.link ? { link: cached.link } : {} });
    }
    if (res.ok) {
      const etag = res.headers.get('etag');
      if (etag && this.cache) {
        const body = await res.clone().text();
        await this.cache.set(url, { etag, body, link: res.headers.get('link'), savedAt: Date.now() });
      }
      return res;
    }
    if (res.status === 404) throw new ApiError('not-found', 'No encontramos ese repositorio. Revisa el nombre o, si es privado, usa un token.');
    if (res.status === 401) throw new ApiError('unauthorized', 'El token no es válido o caducó.');
    if (res.status === 409) throw new ApiError('empty', 'El repositorio está vacío: todavía no tiene commits.');
    if ((res.status === 403 || res.status === 429) && (rate?.remaining === 0 || res.headers.has('retry-after'))) {
      const resetAt = rate?.resetAt ?? Date.now() + Number(res.headers.get('retry-after') ?? 60) * 1000;
      throw new ApiError('rate-limit', 'Se agotaron las consultas a GitHub por esta hora.', resetAt);
    }
    throw new ApiError('other', `GitHub respondió con un error (${res.status}).`);
  }

  async repo(owner: string, repo: string): Promise<RepoInfo> {
    const r = await (await this.request(`/repos/${owner}/${repo}`)).json();
    return { fullName: r.full_name, description: r.description, defaultBranch: r.default_branch, stars: r.stargazers_count, url: r.html_url };
  }

  /**
   * Trae commits de una rama, 100 por página, hasta `max`. Devuelve también la URL para seguir
   * cargando más tarde (null si ya no hay más historia).
   */
  async commits(
    owner: string,
    repo: string,
    ref: string,
    opts: { max?: number; from?: string; onProgress?: (loaded: number) => void } = {},
  ): Promise<{ commits: Commit[]; next: string | null }> {
    const max = opts.max ?? 500;
    let url: string | null = opts.from ?? `/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(ref)}&per_page=100`;
    const out: Commit[] = [];
    while (url && out.length < max) {
      const res = await this.request(url);
      const page = (await res.json()) as unknown[];
      out.push(...page.map(mapCommit));
      opts.onProgress?.(out.length);
      url = page.length ? nextLink(res.headers.get('link')) : null;
    }
    return { commits: out, next: url };
  }
}

export interface FileChange {
  name: string;
  status: 'added' | 'removed' | 'modified' | 'renamed' | 'other';
  additions: number;
  deletions: number;
  previous?: string;
}

export interface CommitDetail {
  files: FileChange[];
  additions: number;
  deletions: number;
  /** GitHub solo devuelve los primeros 300 archivos de un commit. */
  truncated: boolean;
}

export function mapDetail(c: any): CommitDetail {
  const files: FileChange[] = (c.files ?? []).map((f: any) => ({
    name: f.filename,
    status: ['added', 'removed', 'modified', 'renamed'].includes(f.status) ? f.status : 'other',
    additions: f.additions ?? 0,
    deletions: f.deletions ?? 0,
    ...(f.previous_filename ? { previous: f.previous_filename } : {}),
  }));
  return { files, additions: c.stats?.additions ?? 0, deletions: c.stats?.deletions ?? 0, truncated: files.length >= 300 };
}

const detailCache = new Map<string, Promise<CommitDetail>>();

/** Detalle de un commit (archivos cambiados). Se guarda en memoria: cada commit se pide una sola vez. */
export function commitDetail(client: GitHubClient, owner: string, repo: string, sha: string): Promise<CommitDetail> {
  const key = `${owner}/${repo}@${sha}`;
  let p = detailCache.get(key);
  if (!p) {
    p = client.request(`/repos/${owner}/${repo}/commits/${sha}`).then(async (r) => mapDetail(await r.json()));
    p.catch(() => detailCache.delete(key)); // un error no se queda guardado
    detailCache.set(key, p);
  }
  return p;
}

/** Ramas del repositorio (hasta 100), con la rama por defecto primero. */
export async function listBranches(client: GitHubClient, owner: string, repo: string, defaultBranch: string): Promise<string[]> {
  const names = ((await (await client.request(`/repos/${owner}/${repo}/branches?per_page=100`)).json()) as { name: string }[]).map((b) => b.name);
  return [defaultBranch, ...names.filter((n) => n !== defaultBranch).sort((a, b) => a.localeCompare(b))];
}
