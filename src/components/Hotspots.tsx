import { useEffect, useMemo, useState } from 'react';
import type { FileChange, RateLimit } from '../lib/github';
import type { Commit } from '../lib/graph';
import { budget, byFolder, hotspots } from '../lib/hotspots';
import { onRate } from '../lib/session';
import { relativeTime } from '../lib/time';
import type { CommitSource } from './CommitPanel';

interface Props {
  commits: Commit[];
  source: CommitSource;
  onShowFile: (name: string, shas: string[]) => void;
}

const WANTED = 100;

export function Hotspots({ commits, source, onShowFile }: Props) {
  const [items, setItems] = useState<{ commit: Commit; files: FileChange[] }[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [rate, setRate] = useState<RateLimit | null>(null);
  useEffect(() => onRate(setRate), []);

  // Los commits que no son merges, del más reciente al más antiguo.
  const candidates = useMemo(() => commits.filter((c) => c.parents.length <= 1).sort((a, b) => b.date - a.date), [commits]);
  const count = source.local ? candidates.length : budget(Math.min(WANTED, candidates.length), rate?.remaining ?? null);

  const analyze = async (list: Commit[]) => {
    setProgress({ done: 0, total: list.length });
    const out: { commit: Commit; files: FileChange[] }[] = [];
    let next = 0;
    let done = 0;
    // De cuatro en cuatro: rápido, pero sin saturar la API.
    const worker = async () => {
      while (next < list.length) {
        const commit = list[next++];
        try {
          out.push({ commit, files: (await source.detail(commit.sha)).files });
        } catch {
          /* un commit que falla no detiene el análisis */
        }
        setProgress({ done: ++done, total: list.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, list.length) }, worker));
    setItems(out);
    setProgress(null);
  };

  useEffect(() => {
    setItems([]);
    if (source.local) void analyze(candidates);
  }, [candidates, source]);

  const files = useMemo(() => hotspots(items), [items]);
  const folders = useMemo(() => byFolder(files).slice(0, 8), [files]);
  const max = files[0]?.commits || 1;
  const maxFolder = folders[0]?.commits || 1;

  if (!items.length) {
    return (
      <div className="card hot-start">
        <h2>Archivos que más cambian</h2>
        <p className="muted">
          Para saber qué archivos cambió cada commit hay que pedirlo a GitHub uno por uno. Analizar los últimos {count} commits usará {count}{' '}
          {count === 1 ? 'consulta' : 'consultas'} de tu cupo{rate ? ` (te quedan ${rate.remaining})` : ''}.
        </p>
        {progress ? (
          <div className="progress" role="progressbar" aria-valuenow={progress.done} aria-valuemax={progress.total}>
            <span style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            <em className="mono">
              {progress.done} / {progress.total}
            </em>
          </div>
        ) : (
          <button className="btn btn-primary" disabled={count === 0} onClick={() => void analyze(candidates.slice(0, count))}>
            {count === 0 ? 'Sin cupo: usa un token o espera a que se renueve' : `Analizar los últimos ${count} commits`}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="hot">
      <section className="card">
        <header className="card-head">
          <h2>Archivos que más cambian</h2>
          <p className="muted">
            En los últimos {items.length} commits (sin contar merges). Un archivo que cambia mucho y con muchas manos suele ser una zona frágil o central del código. Toca uno para ver sus commits en la historia.
          </p>
        </header>
        <ol className="hot-list">
          {files.slice(0, 25).map((f) => (
            <li key={f.name}>
              <button className="hot-row" onClick={() => onShowFile(f.name, f.shas)}>
                <span className="hot-name mono" title={f.name}>
                  {f.name}
                </span>
                <span className="hot-bar">
                  <span style={{ width: `${(f.commits / max) * 100}%` }} />
                </span>
                <span className="hot-meta">
                  <strong className="mono">{f.commits}</strong> commits · {f.authors} {f.authors === 1 ? 'persona' : 'personas'} ·{' '}
                  <span className="add">+{f.additions.toLocaleString('en-US')}</span> <span className="del">−{f.deletions.toLocaleString('en-US')}</span> · {relativeTime(f.last)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <header className="card-head">
          <h2>Por carpeta</h2>
          <p className="muted">Commits que tocaron algo dentro de cada carpeta.</p>
        </header>
        <ul className="bars">
          {folders.map((f) => (
            <li key={f.folder}>
              <span className="bar-label">
                <span className="mono">{f.folder}</span>
                <span className="muted mono">{f.commits}</span>
              </span>
              <span className="bar-track">
                <span className="bar-fill" style={{ width: `${(f.commits / maxFolder) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
