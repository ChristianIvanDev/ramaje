import type { Commit } from './graph';

const WEEKDAY: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/**
 * Mapa de actividad: commits por día de la semana (lunes = 0) y hora, en la zona horaria de
 * quien mira. Muestra cuándo trabaja el equipo: horario de oficina, noches, fines de semana.
 */
export function punchcard(commits: Commit[], timeZone: string): number[][] {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
  for (const c of commits) {
    const parts = fmt.formatToParts(new Date(c.date));
    const day = WEEKDAY[parts.find((p) => p.type === 'weekday')!.value];
    const hour = Number(parts.find((p) => p.type === 'hour')!.value) % 24;
    grid[day][hour]++;
  }
  return grid;
}

/** Commits por mes, sin huecos: los meses sin actividad aparecen con 0. */
export function monthly(commits: Commit[], timeZone: string): { month: string; count: number }[] {
  if (!commits.length) return [];
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' });
  const key = (d: number) => fmt.format(new Date(d)).slice(0, 7);
  const counts = new Map<string, number>();
  for (const c of commits) counts.set(key(c.date), (counts.get(key(c.date)) ?? 0) + 1);
  const keys = [...counts.keys()].sort();
  const out: { month: string; count: number }[] = [];
  let [y, m] = keys[0].split('-').map(Number);
  const [ly, lm] = keys[keys.length - 1].split('-').map(Number);
  while (y < ly || (y === ly && m <= lm)) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    out.push({ month: k, count: counts.get(k) ?? 0 });
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export interface Contributor {
  name: string;
  login?: string;
  avatar?: string;
  count: number;
  first: number;
  last: number;
}

export function contributors(commits: Commit[]): Contributor[] {
  const m = new Map<string, Contributor>();
  for (const c of commits) {
    // Una misma persona puede firmar con nombres distintos: se agrupa por su cuenta de GitHub si la hay.
    const key = c.login ?? c.author;
    const cur = m.get(key);
    if (!cur) m.set(key, { name: c.author, login: c.login, avatar: c.avatar, count: 1, first: c.date, last: c.date });
    else {
      cur.count++;
      cur.first = Math.min(cur.first, c.date);
      cur.last = Math.max(cur.last, c.date);
      cur.avatar ??= c.avatar;
    }
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Franja con más actividad: «martes a las 15 h». */
export function peak(grid: number[][]): { day: number; hour: number; count: number } {
  let best = { day: 0, hour: 0, count: -1 };
  grid.forEach((row, day) => row.forEach((count, hour) => count > best.count && (best = { day, hour, count })));
  return best;
}
