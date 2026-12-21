import { useMemo } from 'react';
import { contributors, monthly, peak, punchcard } from '../lib/activity';
import type { Commit } from '../lib/graph';
import { relativeTime } from '../lib/time';

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DAYS_LONG = ['los lunes', 'los martes', 'los miércoles', 'los jueves', 'los viernes', 'los sábados', 'los domingos'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function Activity({ commits }: { commits: Commit[] }) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const grid = useMemo(() => punchcard(commits, zone), [commits, zone]);
  const months = useMemo(() => monthly(commits, zone), [commits, zone]);
  const people = useMemo(() => contributors(commits), [commits]);
  const top = peak(grid);
  const maxCell = Math.max(1, ...grid.flat());
  const maxMonth = Math.max(1, ...months.map((m) => m.count));
  const weekend = grid[5].concat(grid[6]).reduce((a, b) => a + b, 0);
  const night = grid.reduce((n, row) => n + row.slice(0, 7).reduce((a, b) => a + b, 0) + row.slice(22).reduce((a, b) => a + b, 0), 0);
  const pct = (n: number) => Math.round((n / Math.max(1, commits.length)) * 100);

  return (
    <div className="activity">
      <section className="card">
        <header className="card-head">
          <h2>¿Cuándo trabaja el equipo?</h2>
          <p className="muted">
            Más actividad {DAYS_LONG[top.day]} a las {top.hour} h · {pct(weekend)} % en fin de semana · {pct(night)} % de noche (22 a 7 h). Horas de tu zona ({zone}).
          </p>
        </header>
        <div className="punch" role="img" aria-label={`Mapa de actividad por día y hora. Máximo: ${DAYS_LONG[top.day]} a las ${top.hour} h.`}>
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="punch-hour mono">
              {h % 3 === 0 ? h : ''}
            </span>
          ))}
          {grid.map((row, d) => (
            <div key={d} className="punch-row">
              <span className="punch-day">{DAYS[d]}</span>
              {row.map((n, h) => (
                <span key={h} className="punch-cell" title={`${DAYS[d]} ${h}:00 · ${n} commits`}>
                  {n > 0 && <span className="punch-dot" style={{ transform: `scale(${0.25 + 0.75 * Math.sqrt(n / maxCell)})`, opacity: 0.35 + 0.65 * (n / maxCell) }} />}
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <header className="card-head">
          <h2>Commits por mes</h2>
        </header>
        <div className="months" role="img" aria-label="Commits por mes">
          {months.map((m) => {
            const [y, mm] = m.month.split('-').map(Number);
            return (
              <div key={m.month} className="month" title={`${MONTHS[mm - 1]} ${y}: ${m.count} commits`}>
                <span className="month-bar" style={{ height: `${(m.count / maxMonth) * 100}%` }} />
                <span className="month-label mono">{mm === 1 || months.length <= 14 ? `${MONTHS[mm - 1]}${mm === 1 ? ` ${String(y).slice(2)}` : ''}` : ''}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card">
        <header className="card-head">
          <h2>Quién ha contribuido</h2>
          <p className="muted">{people.length} {people.length === 1 ? 'persona' : 'personas'} en estos commits</p>
        </header>
        <ul className="people">
          {people.slice(0, 15).map((p) => (
            <li key={p.login ?? p.name}>
              {p.avatar ? <img src={`${p.avatar}&s=56`} alt="" width={28} height={28} loading="lazy" /> : <span className="avatar-fallback sm">{p.name.slice(0, 1)}</span>}
              <span className="person">
                <strong>{p.name}</strong>
                <span className="muted">
                  desde {relativeTime(p.first)} · último {relativeTime(p.last)}
                </span>
              </span>
              <span className="person-bar">
                <span style={{ width: `${(p.count / people[0].count) * 100}%` }} />
              </span>
              <span className="mono person-count">{p.count}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
