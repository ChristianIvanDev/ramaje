import { useEffect, useMemo, useRef, useState } from 'react';
import type { Commit } from '../lib/graph';
import { buildReplay, countUntil, rowFor } from '../lib/replay';

const DURATIONS = [{ s: 60, label: 'Lenta' }, { s: 25, label: 'Normal' }, { s: 10, label: 'Rápida' }];
const ROW = 34;
const LABEL = 150;
const PALETTE_LIGHT = ['#d6336c', '#2f6fdb', '#0e9f6e', '#c77700', '#7c4ddb', '#0891b2', '#e8590c', '#6b7280', '#be4bdb', '#2b8a3e', '#868e96'];
const PALETTE_DARK = ['#f472a0', '#6ea8ff', '#34d399', '#fbbf24', '#b197fc', '#22d3ee', '#ff922b', '#a1a1aa', '#e599f7', '#69db7c', '#adb5bd'];

const dateFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Repetición: la historia se reproduce en el tiempo. Cada persona tiene su franja y sus
 * commits aparecen cuando se hicieron; los recientes brillan y se apagan poco a poco.
 */
export function ReplayView({ commits, active }: { commits: Commit[]; active: boolean }) {
  const replay = useMemo(() => buildReplay(commits), [commits]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(replay.start);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(25);
  const [width, setWidth] = useState(800);
  const span = Math.max(1, replay.end - replay.start);
  const height = replay.rows.length * ROW + 40;

  useEffect(() => {
    setT(replay.end);
    setPlaying(false);
  }, [replay]);

  useEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Al salir de la pestaña se pausa: no tiene sentido animar algo que no se ve.
  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      setT((prev) => {
        const next = prev + (dt / (duration * 1000)) * span;
        if (next >= replay.end) {
          setPlaying(false);
          return replay.end;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, span, replay.end]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const g = canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);
    const css = getComputedStyle(canvas);
    const dark = matchMedia('(prefers-color-scheme: dark)').matches ? document.documentElement.dataset.theme !== 'light' : document.documentElement.dataset.theme === 'dark';
    const palette = dark ? PALETTE_DARK : PALETTE_LIGHT;
    const ink = css.getPropertyValue('--ink-2').trim();
    const line = css.getPropertyValue('--line').trim();
    const plot = width - LABEL - 16;
    const x = (d: number) => LABEL + ((d - replay.start) / span) * plot;

    g.font = '500 12px "Geist Variable", system-ui, sans-serif';
    g.textBaseline = 'middle';
    replay.rows.forEach((r, i) => {
      const y = 20 + i * ROW + ROW / 2;
      g.fillStyle = ink;
      g.fillText(r.name.length > 20 ? `${r.name.slice(0, 19)}…` : r.name, 0, y);
      g.strokeStyle = line;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(LABEL, y);
      g.lineTo(LABEL + plot, y);
      g.stroke();
    });

    // Commits ya «ocurridos»; los de las últimas semanas del reloj de la animación brillan.
    const n = countUntil(replay, t);
    const glow = span * 0.04;
    for (let i = 0; i < n; i++) {
      const c = replay.commits[i];
      const row = rowFor(replay, c.author);
      const age = t - c.date;
      const fresh = age < glow ? 1 - age / glow : 0;
      g.fillStyle = palette[row % palette.length];
      g.globalAlpha = 0.45 + 0.55 * fresh;
      g.beginPath();
      g.arc(x(c.date), 20 + row * ROW + ROW / 2, 3 + fresh * 4, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;

    // Cabeza de reproducción.
    const px = x(t);
    g.strokeStyle = css.getPropertyValue('--accent').trim();
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(px, 8);
    g.lineTo(px, height - 4);
    g.stroke();
  }, [t, width, height, replay, span]);

  const shown = countUntil(replay, t);
  const people = new Set(replay.commits.slice(0, shown).map((c) => c.author)).size;
  const merges = replay.commits.slice(0, shown).filter((c) => c.parents.length > 1).length;

  return (
    <div className="replay card">
      <header className="replay-head">
        <div>
          <span className="replay-date">{dateFmt.format(new Date(t))}</span>
          <span className="muted replay-counts">
            <strong className="mono">{shown.toLocaleString('en-US')}</strong> commits · <strong className="mono">{merges}</strong> merges · <strong className="mono">{people}</strong>{' '}
            {people === 1 ? 'persona' : 'personas'}
          </span>
        </div>
        <div className="replay-controls">
          <button
            className="btn btn-primary"
            onClick={() => {
              if (!playing && t >= replay.end) setT(replay.start);
              setPlaying(!playing);
            }}
          >
            {playing ? 'Pausar' : t >= replay.end ? 'Reproducir desde el inicio' : 'Reproducir'}
          </button>
          <span className="segmented" role="radiogroup" aria-label="Velocidad">
            {DURATIONS.map((d) => (
              <button key={d.s} role="radio" aria-checked={duration === d.s} onClick={() => setDuration(d.s)}>
                {d.label}
              </button>
            ))}
          </span>
        </div>
      </header>
      <div ref={wrapRef} className="replay-stage">
        <canvas ref={canvasRef} role="img" aria-label={`Commits por persona hasta el ${dateFmt.format(new Date(t))}`} />
      </div>
      <input
        className="replay-scrub"
        type="range"
        min={replay.start}
        max={replay.end}
        step={span / 1000}
        value={t}
        onChange={(e) => {
          setPlaying(false);
          setT(Number(e.target.value));
        }}
        aria-label="Momento de la historia"
        aria-valuetext={dateFmt.format(new Date(t))}
      />
    </div>
  );
}
