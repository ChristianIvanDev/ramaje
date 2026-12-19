import { useMemo, useState } from 'react';
import type { Commit } from '../lib/graph';
import { layoutGraph } from '../lib/graph';
import { CommitPanel, type CommitSource } from './CommitPanel';
import { GraphView } from './GraphView';

interface Props {
  title: string;
  subtitle?: string;
  commits: Commit[];
  source: CommitSource;
  /** Si hay más historia por cargar. */
  more?: { onLoad: () => void; loading: boolean; size: number };
}

export function Explorer({ title, subtitle, commits, source, more }: Props) {
  const layout = useMemo(() => layoutGraph(commits), [commits]);
  const [selected, setSelected] = useState<string | null>(null);
  const authors = useMemo(() => new Set(commits.map((c) => c.author)).size, [commits]);
  const merges = useMemo(() => commits.filter((c) => c.parents.length > 1).length, [commits]);
  const bySha = useMemo(() => new Map(commits.map((c) => [c.sha, c])), [commits]);
  const current = selected ? bySha.get(selected) : undefined;

  return (
    <div className="explorer">
      <header className="explorer-head">
        <div className="explorer-title">
          <h1>{title}</h1>
          {subtitle && <span className="muted">{subtitle}</span>}
        </div>
        <dl className="explorer-stats">
          <div>
            <dt>Commits</dt>
            <dd className="mono">{commits.length.toLocaleString('en-US')}</dd>
          </div>
          <div>
            <dt>Merges</dt>
            <dd className="mono">{merges.toLocaleString('en-US')}</dd>
          </div>
          <div>
            <dt>Personas</dt>
            <dd className="mono">{authors}</dd>
          </div>
        </dl>
        {more && (
          <button className="btn" onClick={more.onLoad} disabled={more.loading}>
            {more.loading ? 'Cargando…' : `Cargar ${more.size} commits más`}
          </button>
        )}
      </header>
      <div className="explorer-body" data-panel={!!current}>
        <GraphView layout={layout} selected={selected} onSelect={setSelected} />
        {current && <CommitPanel commit={current} source={source} known={(s) => bySha.has(s)} onSelect={setSelected} onClose={() => setSelected(null)} />}
      </div>
    </div>
  );
}
