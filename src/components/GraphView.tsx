import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Layout, Row } from '../lib/graph';
import { relativeTime, subject } from '../lib/time';

export const ROW_HEIGHT = 34;
const LANE = 16;
const PAD = 14;
const OVERSCAN = 12;

const LIGHT = ['#d6336c', '#2f6fdb', '#0e9f6e', '#c77700', '#7c4ddb', '#0891b2', '#e8590c', '#6b7280'];
const DARK = ['#f472a0', '#6ea8ff', '#34d399', '#fbbf24', '#b197fc', '#22d3ee', '#ff922b', '#a1a1aa'];

function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}

interface Props {
  layout: Layout;
  selected: string | null;
  onSelect: (sha: string) => void;
  /** Filas que no cumplen el filtro se atenúan (se ven, pero en segundo plano). */
  dimmed?: Set<string>;
}

/**
 * Lista virtualizada: solo existen en el DOM las filas visibles, y el grafo se dibuja en un
 * canvas del tamaño de la ventana. Así se mueve igual con 50 commits que con 10 000.
 */
export function GraphView({ layout, selected, onSelect, dimmed }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  const [dark, setDark] = useState(isDark);
  const graphWidth = PAD * 2 + Math.max(1, Math.min(layout.width, 14)) * LANE;
  const total = layout.rows.length * ROW_HEIGHT;

  const first = Math.max(0, Math.floor(view.top / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(layout.rows.length, Math.ceil((view.top + view.height) / ROW_HEIGHT) + OVERSCAN);
  const index = useMemo(() => new Map(layout.rows.map((r, i) => [r.commit.sha, i])), [layout]);

  // Repintar al cambiar el tema.
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const update = () => setDark(isDark());
    mq.addEventListener('change', update);
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      mq.removeEventListener('change', update);
      mo.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current!;
    const ro = new ResizeObserver(() => setView({ top: el.scrollTop, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const h = view.height;
    canvas.width = graphWidth * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${graphWidth}px`;
    canvas.style.height = `${h}px`;
    const g = canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, -view.top * dpr);
    const palette = dark ? DARK : LIGHT;
    const bg = getComputedStyle(canvas).getPropertyValue('--surface').trim() || (dark ? '#19191d' : '#fff');
    const x = (col: number) => PAD + Math.min(col, 13) * LANE + LANE / 2;
    const y = (row: number) => row * ROW_HEIGHT + ROW_HEIGHT / 2;

    const line = (x1: number, y1: number, x2: number, y2: number, color: string) => {
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(x1, y1);
      if (x1 === x2) g.lineTo(x2, y2);
      else {
        // Curva suave al cambiar de carril, como en las herramientas de Git de escritorio.
        const my = (y1 + y2) / 2;
        g.bezierCurveTo(x1, my, x2, my, x2, y2);
      }
      g.stroke();
    };

    g.lineWidth = 2;
    g.lineCap = 'round';
    const from = Math.max(0, first - 1);
    for (let i = from; i < last; i++) {
      const row = layout.rows[i];
      const faded = dimmed?.has(row.commit.sha);
      g.globalAlpha = faded ? 0.25 : 1;
      for (const s of row.above) line(x(s.x1), y(i - 1), x(s.x2), y(i), palette[s.color]);
      if (row.below) for (const s of row.below) line(x(s.x1), y(i), x(s.x2), y(i) + ROW_HEIGHT * 0.9, palette[s.color] + '55');
    }
    for (let i = from; i < last; i++) drawNode(g, layout.rows[i], x, y(i), palette, bg, layout.rows[i].commit.sha === selected, !!dimmed?.has(layout.rows[i].commit.sha));
    g.globalAlpha = 1;
  }, [layout, view, first, last, graphWidth, dark, selected, dimmed]);

  useEffect(draw, [draw]);

  // Mantener la selección a la vista (navegación con teclado o desde otro panel).
  useEffect(() => {
    if (!selected) return;
    const i = index.get(selected);
    const el = scrollRef.current;
    if (i === undefined || !el) return;
    const top = i * ROW_HEIGHT;
    if (top < el.scrollTop) el.scrollTop = top - ROW_HEIGHT * 2;
    else if (top + ROW_HEIGHT > el.scrollTop + el.clientHeight) el.scrollTop = top - el.clientHeight + ROW_HEIGHT * 3;
  }, [selected, index]);

  const onKey = (e: KeyboardEvent) => {
    const i = selected ? (index.get(selected) ?? -1) : -1;
    const go = (n: number) => {
      e.preventDefault();
      const r = layout.rows[Math.max(0, Math.min(layout.rows.length - 1, n))];
      if (r) onSelect(r.commit.sha);
    };
    if (e.key === 'ArrowDown' || e.key === 'j') go(i + 1);
    else if (e.key === 'ArrowUp' || e.key === 'k') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(layout.rows.length - 1);
    else if (e.key === 'PageDown') go(i + Math.floor(view.height / ROW_HEIGHT));
    else if (e.key === 'PageUp') go(i - Math.floor(view.height / ROW_HEIGHT));
  };

  return (
    <div
      className="graph"
      ref={scrollRef}
      tabIndex={0}
      role="listbox"
      aria-label="Commits"
      aria-activedescendant={selected ? `c-${selected}` : undefined}
      onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })}
      onKeyDown={onKey}
    >
      <div className="graph-inner" style={{ height: total }}>
        <canvas ref={canvasRef} className="graph-canvas" style={{ top: view.top }} aria-hidden />
        {layout.rows.slice(first, last).map((row, k) => {
          const i = first + k;
          const c = row.commit;
          const merge = c.parents.length > 1;
          return (
            <div
              key={c.sha}
              id={`c-${c.sha}`}
              role="option"
              aria-selected={c.sha === selected}
              className="commit-row"
              data-merge={merge}
              data-dim={dimmed?.has(c.sha)}
              style={{ top: i * ROW_HEIGHT, height: ROW_HEIGHT, paddingLeft: graphWidth }}
              onClick={() => onSelect(c.sha)}
            >
              <span className="commit-msg">{subject(c.message)}</span>
              <span className="commit-author">{c.author}</span>
              <span className="commit-date" title={new Date(c.date).toLocaleString('es')}>
                {relativeTime(c.date)}
              </span>
              <span className="commit-sha mono">{c.sha.slice(0, 7)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function drawNode(g: CanvasRenderingContext2D, row: Row, x: (c: number) => number, cy: number, palette: string[], bg: string, selected: boolean, dim: boolean) {
  const cx = x(row.col);
  const color = palette[row.color];
  const merge = row.commit.parents.length > 1;
  g.globalAlpha = dim ? 0.3 : 1;
  if (selected) {
    g.fillStyle = color + '33';
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.arc(cx, cy, merge ? 3.5 : 4.5, 0, Math.PI * 2);
  // Los merges se dibujan huecos: así se distinguen de un vistazo.
  g.fillStyle = merge ? bg : color;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = color;
  g.stroke();
}
