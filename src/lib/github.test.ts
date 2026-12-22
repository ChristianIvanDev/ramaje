import { describe, expect, it } from 'vitest';
import { MemoryCache } from './cache';
import { ApiError, GitHubClient, mapCommit, mapDetail, nextLink } from './github';

const apiCommit = (sha: string, parents: string[] = [], login?: string) => ({
  sha,
  parents: parents.map((p) => ({ sha: p })),
  commit: { message: `mensaje ${sha}\n\ncuerpo`, author: { name: 'Ana Torres', date: '2026-01-02T10:00:00Z' }, committer: { date: '2026-01-02T11:00:00Z' } },
  author: login ? { login, avatar_url: `https://avatars/${login}` } : null,
});

function fakeFetch(pages: Record<string, { body: unknown; status?: number; headers?: Record<string, string> }>) {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const p = pages[url];
    if (!p) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(p.body), { status: p.status ?? 200, headers: p.headers });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe('nextLink', () => {
  it('encuentra la página siguiente', () => {
    const h = '<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=9>; rel="last"';
    expect(nextLink(h)).toBe('https://api.github.com/x?page=2');
    expect(nextLink('<https://api.github.com/x?page=1>; rel="prev"')).toBeNull();
    expect(nextLink(null)).toBeNull();
  });
});

describe('mapCommit', () => {
  it('toma padres, autor y la fecha del committer', () => {
    expect(mapCommit(apiCommit('b', ['a'], 'ana'))).toEqual({
      sha: 'b',
      parents: ['a'],
      message: 'mensaje b\n\ncuerpo',
      author: 'Ana Torres',
      login: 'ana',
      avatar: 'https://avatars/ana',
      date: Date.parse('2026-01-02T11:00:00Z'),
    });
  });

  it('acepta commits sin cuenta de GitHub asociada', () => {
    expect(mapCommit(apiCommit('c')).login).toBeUndefined();
  });
});

describe('GitHubClient.commits', () => {
  const base = 'https://api.github.com/repos/o/r/commits?sha=main&per_page=100';

  it('sigue la paginación hasta el máximo', async () => {
    const page = (n: number) => Array.from({ length: 100 }, (_, i) => apiCommit(`p${n}-${i}`));
    const { f, calls } = fakeFetch({
      [base]: { body: page(1), headers: { link: '<https://api.github.com/p2>; rel="next"' } },
      'https://api.github.com/p2': { body: page(2), headers: { link: '<https://api.github.com/p3>; rel="next"' } },
      'https://api.github.com/p3': { body: page(3) },
    });
    const gh = new GitHubClient(undefined, f);
    const res = await gh.commits('o', 'r', 'main', { max: 200 });
    expect(res.commits).toHaveLength(200);
    expect(res.next).toBe('https://api.github.com/p3'); // se puede seguir cargando
    expect(calls).toHaveLength(2);
  });

  it('informa del límite de consultas y cuándo se renueva', async () => {
    const reset = Math.floor(Date.now() / 1000) + 600;
    const { f } = fakeFetch({
      [base]: { body: { message: 'API rate limit exceeded' }, status: 403, headers: { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } },
    });
    const gh = new GitHubClient(undefined, f);
    const err = await gh.commits('o', 'r', 'main').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.kind).toBe('rate-limit');
    expect(err.resetAt).toBe(reset * 1000);
    expect(gh.rate).toEqual({ limit: 60, remaining: 0, resetAt: reset * 1000 });
  });

  it('distingue un repo que no existe y uno vacío', async () => {
    const gh404 = new GitHubClient(undefined, fakeFetch({}).f);
    expect((await gh404.commits('o', 'r', 'main').catch((e) => e)).kind).toBe('not-found');
    const empty = new GitHubClient(undefined, fakeFetch({ [base]: { body: { message: 'Git Repository is empty.' }, status: 409 } }).f);
    expect((await empty.commits('o', 'r', 'main').catch((e) => e)).kind).toBe('empty');
  });

  it('envía el token solo si hay uno', async () => {
    let seen: Headers | undefined;
    const f = (async (_url: string, init?: RequestInit) => {
      seen = new Headers(init?.headers);
      return new Response('[]');
    }) as unknown as typeof fetch;
    await new GitHubClient(undefined, f).commits('o', 'r', 'main');
    expect(seen!.has('authorization')).toBe(false);
    await new GitHubClient('ghp_prueba', f).commits('o', 'r', 'main');
    expect(seen!.get('authorization')).toBe('Bearer ghp_prueba');
  });
});

describe('mapDetail', () => {
  it('lee los archivos cambiados y sus líneas', () => {
    const d = mapDetail({
      stats: { additions: 12, deletions: 3 },
      files: [
        { filename: 'src/a.ts', status: 'modified', additions: 10, deletions: 3 },
        { filename: 'src/nuevo.ts', status: 'renamed', additions: 2, deletions: 0, previous_filename: 'src/viejo.ts' },
        { filename: 'x.bin', status: 'changed' },
      ],
    });
    expect(d.additions).toBe(12);
    expect(d.files.map((f) => `${f.status} ${f.name}`)).toEqual(['modified src/a.ts', 'renamed src/nuevo.ts', 'other x.bin']);
    expect(d.files[1].previous).toBe('src/viejo.ts');
    expect(d.truncated).toBe(false);
  });
});

describe('caché con ETag', () => {
  it('reutiliza la respuesta guardada cuando GitHub contesta 304', async () => {
    const cache = new MemoryCache();
    let call = 0;
    const seen: (string | null)[] = [];
    const f = (async (_url: string, init?: RequestInit) => {
      call++;
      seen.push(new Headers(init?.headers).get('if-none-match'));
      if (call === 1) return new Response(JSON.stringify([apiCommit('a')]), { headers: { etag: '"v1"' } });
      return new Response(null, { status: 304, headers: { etag: '"v1"' } });
    }) as unknown as typeof fetch;
    const gh = new GitHubClient(undefined, f, cache);
    const first = await gh.commits('o', 'r', 'main');
    const second = await gh.commits('o', 'r', 'main');
    expect(seen).toEqual([null, '"v1"']); // la segunda vez pregunta «¿cambió algo?»
    expect(second.commits).toEqual(first.commits);
    expect(gh.savedRequests).toBe(1);
  });
});

describe('peticiones en curso', () => {
  it('comparte una petición idéntica en lugar de repetirla', async () => {
    let calls = 0;
    const f = (async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return new Response(JSON.stringify([apiCommit('a')]));
    }) as unknown as typeof fetch;
    const gh = new GitHubClient(undefined, f);
    const [a, b] = await Promise.all([gh.commits('o', 'r', 'main'), gh.commits('o', 'r', 'main')]);
    expect(calls).toBe(1);
    expect(a.commits).toEqual(b.commits);
  });
});
