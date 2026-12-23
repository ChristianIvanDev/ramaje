import { useRef, useEffect } from 'react';
import { EMPTY_FILTER, isActive, type Filter } from '../lib/filter';

interface Props {
  filter: Filter;
  onChange: (f: Filter) => void;
  authors: { name: string; count: number }[];
  matches: number;
  total: number;
  onNext: (dir: 1 | -1) => void;
  file?: string;
  onClearFile?: () => void;
}

export function FilterBar({ filter, onChange, authors, matches, total, onNext, file, onClearFile }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Filter>) => onChange({ ...filter, ...patch });

  // «/» enfoca la búsqueda, como en GitHub.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || (e.target instanceof Element && e.target.closest('input, select, textarea'))) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="filters" role="search">
      <input
        ref={ref}
        className="filter-search"
        value={filter.query}
        onChange={(e) => set({ query: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onNext(e.shiftKey ? -1 : 1);
          if (e.key === 'Escape') set({ query: '' });
        }}
        placeholder="Buscar mensaje, autor o SHA  /"
        aria-label="Buscar commits"
      />
      <select value={filter.author} onChange={(e) => set({ author: e.target.value })} aria-label="Autor">
        <option value="">Todas las personas</option>
        {authors.map((a) => (
          <option key={a.name} value={a.name}>
            {a.name} ({a.count})
          </option>
        ))}
      </select>
      <label className="date-field">
        <span>Desde</span>
        <input type="date" value={filter.from} max={filter.to || undefined} onChange={(e) => set({ from: e.target.value })} />
      </label>
      <label className="date-field">
        <span>Hasta</span>
        <input type="date" value={filter.to} min={filter.from || undefined} onChange={(e) => set({ to: e.target.value })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={filter.hideMerges} onChange={(e) => set({ hideMerges: e.target.checked })} />
        Sin merges
      </label>
      {file && (
        <span className="file-chip">
          <span className="muted">Archivo</span> <span className="mono">{file}</span>
          <button className="btn btn-ghost btn-sm" onClick={onClearFile} aria-label="Quitar el filtro de archivo">
            ×
          </button>
        </span>
      )}
      {(isActive(filter) || file) && (
        <span className="filter-result">
          <span className="mono">
            {matches.toLocaleString('en-US')} de {total.toLocaleString('en-US')}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={() => onNext(-1)} disabled={!matches} aria-label="Coincidencia anterior">
            ↑
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => onNext(1)} disabled={!matches} aria-label="Coincidencia siguiente">
            ↓
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              onChange(EMPTY_FILTER);
              onClearFile?.();
            }}
          >
            Limpiar
          </button>
        </span>
      )}
    </div>
  );
}
