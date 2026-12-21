import { useMemo, useState } from 'react';
import type { Commit } from '../lib/graph';
import { layoutGraph } from '../lib/graph';
import { CommitPanel, type CommitSource } from './CommitPanel';
import { Activity } from './Activity';
import { FilterBar } from './FilterBar';
import { GraphView } from './GraphView';
import { authorsByCount, EMPTY_FILTER, isActive, matchCommits, type Filter } from '../lib/filter';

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
  const [filter, setFilter] = useState<Filter>(EMPTY_FILTER);
  const [tab, setTab] = useState<'historia' | 'actividad'>('historia');
  const authorList = useMemo(() => authorsByCount(commits), [commits]);
  const matches = useMemo(() => matchCommits(commits, filter), [commits, filter]);
  // Lo que no coincide se atenúa en lugar de ocultarse: el grafo sigue siendo correcto.
  const dimmed = useMemo(() => (isActive(filter) ? new Set(commits.filter((c) => !matches.has(c.sha)).map((c) => c.sha)) : undefined), [commits, matches, filter]);

  const goToMatch = (dir: 1 | -1) => {
    const rows = layout.rows;
    const start = selected ? rows.findIndex((r) => r.commit.sha === selected) : -1;
    for (let k = 1; k <= rows.length; k++) {
      const i = (start + dir * k + rows.length * 2) % rows.length;
      if (matches.has(rows[i].commit.sha)) return setSelected(rows[i].commit.sha);
    }
  };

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
        <nav className="views" role="tablist" aria-label="Vistas">
          {(['historia', 'actividad'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t === 'historia' ? 'Historia' : 'Actividad'}
            </button>
          ))}
        </nav>
        {more && (
          <button className="btn" onClick={more.onLoad} disabled={more.loading}>
            {more.loading ? 'Cargando…' : `Cargar ${more.size} commits más`}
          </button>
        )}
      </header>
      {tab === 'actividad' ? (
        <div className="scroll-area">
          <Activity commits={isActive(filter) ? commits.filter((c) => matches.has(c.sha)) : commits} />
        </div>
      ) : (
        <>
      <FilterBar filter={filter} onChange={setFilter} authors={authorList} matches={matches.size} total={commits.length} onNext={goToMatch} />
      <div className="explorer-body" data-panel={!!current}>
        <GraphView layout={layout} selected={selected} onSelect={setSelected} dimmed={dimmed} />
        {current && <CommitPanel commit={current} source={source} known={(s) => bySha.has(s)} onSelect={setSelected} onClose={() => setSelected(null)} />}
      </div>
        </>
      )}
    </div>
  );
}
