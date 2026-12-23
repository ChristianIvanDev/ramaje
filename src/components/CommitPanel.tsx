import { useEffect, useState } from 'react';
import type { Commit } from '../lib/graph';
import type { CommitDetail } from '../lib/github';
import { fullDate, relativeTime, subject } from '../lib/time';
import { toast } from './Toaster';

export interface CommitSource {
  detail: (sha: string) => Promise<CommitDetail>;
  url?: (sha: string) => string;
  /** Los detalles ya están en memoria (ejemplo): se pueden analizar todos al instante. */
  local?: boolean;
}

interface Props {
  commit: Commit;
  source: CommitSource;
  known: (sha: string) => boolean;
  onSelect: (sha: string) => void;
  onClose: () => void;
}

const STATUS: Record<string, string> = { added: 'Nuevo', removed: 'Borrado', modified: '', renamed: 'Renombrado', other: '' };

export function CommitPanel({ commit, source, known, onSelect, onClose }: Props) {
  const [detail, setDetail] = useState<CommitDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setError(null);
    source
      .detail(commit.sha)
      .then((d) => alive && setDetail(d))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [commit, source]);

  const body = commit.message.slice(subject(commit.message).length).trim();
  const maxLines = detail ? Math.max(1, ...detail.files.map((f) => f.additions + f.deletions)) : 1;

  return (
    <aside className="panel" aria-label="Detalle del commit">
      <header className="panel-head">
        <span className="mono muted">{commit.sha.slice(0, 7)}</span>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => {
            void navigator.clipboard?.writeText(commit.sha).then(() => toast('SHA copiado'));
          }}
        >
          Copiar SHA
        </button>
        {source.url && (
          <a className="btn btn-ghost btn-sm" href={source.url(commit.sha)} target="_blank" rel="noreferrer">
            Ver en GitHub
          </a>
        )}
        <button className="btn btn-ghost icon-btn" onClick={onClose} aria-label="Cerrar detalle">
          ×
        </button>
      </header>

      <div className="panel-body">
        <h2 className="commit-title">{subject(commit.message)}</h2>
        {body && <p className="commit-body">{body}</p>}

        <div className="author">
          {commit.avatar ? <img src={`${commit.avatar}&s=64`} alt="" width={32} height={32} /> : <span className="avatar-fallback">{commit.author.slice(0, 1)}</span>}
          <span>
            <strong>{commit.author}</strong>
            {commit.login && <span className="muted"> @{commit.login}</span>}
            <span className="muted block" title={fullDate(commit.date)}>
              {fullDate(commit.date)} · {relativeTime(commit.date)}
            </span>
          </span>
        </div>

        {commit.parents.length > 0 && (
          <section>
            <h3 className="section-title">{commit.parents.length > 1 ? 'Padres (merge)' : 'Padre'}</h3>
            <div className="parents">
              {commit.parents.map((p) =>
                known(p) ? (
                  <button key={p} className="chip mono" onClick={() => onSelect(p)}>
                    {p.slice(0, 7)}
                  </button>
                ) : (
                  <span key={p} className="chip mono chip-off" title="Fuera de lo cargado">
                    {p.slice(0, 7)}
                  </span>
                ),
              )}
            </div>
          </section>
        )}

        <section>
          <h3 className="section-title">
            Archivos
            {detail && (
              <span className="diffstat mono">
                <span className="add">+{detail.additions.toLocaleString('en-US')}</span> <span className="del">−{detail.deletions.toLocaleString('en-US')}</span>
              </span>
            )}
          </h3>
          {error && <p className="hint error">{error}</p>}
          {!detail && !error && <p className="hint">Cargando cambios…</p>}
          {detail && detail.files.length === 0 && <p className="hint">Este commit no cambia archivos (es un merge sin conflictos o un commit vacío).</p>}
          {detail && (
            <ul className="files">
              {detail.files.map((f) => (
                <li key={f.name} title={f.previous ? `Antes: ${f.previous}` : f.name}>
                  <span className="file-name mono">
                    {STATUS[f.status] && <span className={`file-status st-${f.status}`}>{STATUS[f.status]}</span>}
                    {f.name}
                  </span>
                  <span className="file-bar" aria-label={`${f.additions} líneas agregadas, ${f.deletions} quitadas`}>
                    <span className="add-bar" style={{ width: `${(f.additions / maxLines) * 100}%` }} />
                    <span className="del-bar" style={{ width: `${(f.deletions / maxLines) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {detail?.truncated && <p className="hint">GitHub solo muestra los primeros 300 archivos.</p>}
        </section>
      </div>
    </aside>
  );
}
