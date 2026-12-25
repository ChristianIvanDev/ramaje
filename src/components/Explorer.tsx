import { useEffect, useMemo, useState } from 'react';
import type { ViewId } from '../lib/url';
import { toast } from './Toaster';
import { authorsByCount, EMPTY_FILTER, isActive, matchCommits, type Filter } from '../lib/filter';
import type { Commit } from '../lib/graph';
import { layoutGraph } from '../lib/graph';
import { Activity } from './Activity';
import { CommitPanel, type CommitSource } from './CommitPanel';
import { FilterBar } from './FilterBar';
import { GraphView } from './GraphView';
import { Hotspots } from './Hotspots';
import { ReplayView } from './ReplayView';

interface Props {
  title: string;
  subtitle?: string;
  commits: Commit[];
  source: CommitSource;
  /** Si hay más historia por cargar. */
  more?: { onLoad: () => void; loading: boolean; size: number };
  initialView?: ViewId;
  initialCommit?: string;
  /** Avisa de la vista y el commit elegidos, para guardarlos en la dirección. */
  onNavigate?: (view: ViewId, commit: string | null) => void;
  branches?: { list: string[]; current: string; onChange: (name: string) => void };
}

type View = ViewId;
const VIEWS: { id: View; label: string }[] = [
  { id: 'historia', label: 'Historia' },
  { id: 'actividad', label: 'Actividad' },
  { id: 'archivos', label: 'Archivos' },
  { id: 'repeticion', label: 'Repetición' },
];

export function Explorer({ title, subtitle, commits, source, more, initialView, initialCommit, onNavigate, branches }: Props) {
  const layout = useMemo(() => layoutGraph(commits), [commits]);
  // Un SHA corto de la dirección se resuelve al commit completo.
  const [selected, setSelected] = useState<string | null>(() => (initialCommit ? (commits.find((c) => c.sha.startsWith(initialCommit))?.sha ?? null) : null));
  const [view, setView] = useState<View>(initialView ?? 'historia');
  useEffect(() => onNavigate?.(view, selected), [view, selected]);
  const [filter, setFilter] = useState<Filter>(EMPTY_FILTER);
  /** Al tocar un archivo en «Archivos», la historia resalta solo los commits que lo cambiaron. */
  const [fileFilter, setFileFilter] = useState<{ name: string; shas: Set<string> } | null>(null);

  const authors = useMemo(() => new Set(commits.map((c) => c.author)).size, [commits]);
  const merges = useMemo(() => commits.filter((c) => c.parents.length > 1).length, [commits]);
  const bySha = useMemo(() => new Map(commits.map((c) => [c.sha, c])), [commits]);
  const current = selected ? bySha.get(selected) : undefined;
  const authorList = useMemo(() => authorsByCount(commits), [commits]);

  const matches = useMemo(() => {
    const m = matchCommits(commits, filter);
    if (fileFilter) for (const sha of m) if (!fileFilter.shas.has(sha)) m.delete(sha);
    return m;
  }, [commits, filter, fileFilter]);
  const filtering = isActive(filter) || !!fileFilter;
  // Lo que no coincide se atenúa en lugar de ocultarse: el grafo sigue siendo correcto.
  const dimmed = useMemo(() => (filtering ? new Set(commits.filter((c) => !matches.has(c.sha)).map((c) => c.sha)) : undefined), [commits, matches, filtering]);
  const visible = useMemo(() => (filtering ? commits.filter((c) => matches.has(c.sha)) : commits), [commits, matches, filtering]);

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
          {VIEWS.map((v) => (
            <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </nav>
        {branches && branches.list.length > 1 && (
          <select className="branch-select mono" value={branches.current} onChange={(ev) => branches.onChange(ev.target.value)} aria-label="Rama">
            {branches.list.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        )}
        <button
          className="btn btn-ghost"
          onClick={() => void navigator.clipboard?.writeText(location.href).then(() => toast('Enlace copiado: abre exactamente esta vista'))}
        >
          Copiar enlace
        </button>
        {more && (
          <button className="btn" onClick={more.onLoad} disabled={more.loading}>
            {more.loading ? 'Cargando…' : `Cargar ${more.size} commits más`}
          </button>
        )}
      </header>

      {/* Las vistas se quedan montadas: cambiar de pestaña no pierde el análisis de archivos. */}
      <div className="view" hidden={view !== 'historia'}>
        <FilterBar
          filter={filter}
          onChange={setFilter}
          authors={authorList}
          matches={matches.size}
          total={commits.length}
          onNext={goToMatch}
          file={fileFilter?.name}
          onClearFile={() => setFileFilter(null)}
        />
        <div className="explorer-body" data-panel={!!current}>
          <GraphView layout={layout} selected={selected} onSelect={setSelected} dimmed={dimmed} />
          {current && <CommitPanel commit={current} source={source} known={(s) => bySha.has(s)} onSelect={setSelected} onClose={() => setSelected(null)} />}
        </div>
      </div>

      <div className="view scroll-area" hidden={view !== 'actividad'}>
        {view === 'actividad' && <Activity commits={visible} />}
      </div>

      <div className="view scroll-area" hidden={view !== 'repeticion'}>
        {view === 'repeticion' && <ReplayView commits={visible} active={view === 'repeticion'} />}
      </div>

      <div className="view scroll-area" hidden={view !== 'archivos'}>
        <Hotspots
          commits={commits}
          source={source}
          onShowFile={(name, shas) => {
            setFileFilter({ name, shas: new Set(shas) });
            setSelected(shas[0] ?? null);
            setView('historia');
          }}
        />
      </div>
    </div>
  );
}
