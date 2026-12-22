import { useEffect, useMemo, useState } from 'react';
import type { Commit } from '../lib/graph';
import { ApiError, commitDetail, type RepoInfo } from '../lib/github';
import { getClient } from '../lib/session';
import { repoSlug, type RepoRef } from '../lib/repo';
import { Explorer } from './Explorer';

const PAGE = 500;

type State =
  | { status: 'loading'; loaded: number }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; info: RepoInfo; ref: string; commits: Commit[]; next: string | null };

export function RepoLoader({ repo, onBack, onToken, version }: { repo: RepoRef; onBack: () => void; onToken: () => void; version: number }) {
  const [state, setState] = useState<State>({ status: 'loading', loaded: 0 });
  const [loadingMore, setLoadingMore] = useState(false);
  // Se vuelve a pedir el cliente al cambiar el token (version), para que lo use.
  const client = useMemo(() => ({ current: getClient() }), [version]);
  const source = useMemo(
    () => ({
      detail: (sha: string) => commitDetail(client.current, repo.owner, repo.repo, sha),
      url: (sha: string) => `https://github.com/${repo.owner}/${repo.repo}/commit/${sha}`,
    }),
    [repo, client],
  );

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', loaded: 0 });
    (async () => {
      try {
        const info = await client.current.repo(repo.owner, repo.repo);
        const ref = repo.ref ?? info.defaultBranch;
        const { commits, next } = await client.current.commits(repo.owner, repo.repo, ref, {
          max: PAGE,
          onProgress: (loaded) => alive && setState({ status: 'loading', loaded }),
        });
        if (alive) setState({ status: 'ready', info, ref, commits, next });
      } catch (err) {
        if (alive) setState({ status: 'error', error: err instanceof ApiError ? err : new ApiError('other', String(err)) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [repo, client]);

  const loadMore = async () => {
    if (state.status !== 'ready' || !state.next) return;
    setLoadingMore(true);
    try {
      const { commits, next } = await client.current.commits(repo.owner, repo.repo, state.ref, { max: PAGE, from: state.next });
      // Una página puede repetir commits si alguien hizo push mientras tanto: se descartan.
      const seen = new Set(state.commits.map((c) => c.sha));
      setState({ ...state, commits: [...state.commits, ...commits.filter((c) => !seen.has(c.sha))], next });
    } catch (err) {
      setState({ status: 'error', error: err instanceof ApiError ? err : new ApiError('other', String(err)) });
    } finally {
      setLoadingMore(false);
    }
  };

  if (state.status === 'loading') {
    return (
      <div className="center-msg">
        <span className="spinner" aria-hidden />
        <p>
          Leyendo la historia de <strong className="mono">{repoSlug(repo)}</strong>
          {state.loaded > 0 && <span className="muted"> · {state.loaded} commits</span>}
        </p>
      </div>
    );
  }

  if (state.status === 'error') {
    const { error } = state;
    return (
      <div className="center-msg" role="alert">
        <strong className="error-title">{error.message}</strong>
        {error.kind === 'rate-limit' && error.resetAt && (
          <p className="muted">
            Sin cuenta, GitHub permite 60 consultas por hora. Se renuevan a las{' '}
            {new Date(error.resetAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}.
          </p>
        )}
        <div className="btn-row">
          {(error.kind === 'rate-limit' || error.kind === 'not-found' || error.kind === 'unauthorized') && (
            <button className="btn btn-primary" onClick={onToken}>
              Usar un token de GitHub
            </button>
          )}
          <button className="btn" onClick={onBack}>
            Probar con otro repositorio
          </button>
        </div>
      </div>
    );
  }

  return (
    <Explorer
      title={state.info.fullName}
      subtitle={`Rama ${state.ref}${state.info.description ? ` · ${state.info.description}` : ''}`}
      commits={state.commits}
      source={source}
      more={state.next ? { onLoad: loadMore, loading: loadingMore, size: PAGE } : undefined}
    />
  );
}
