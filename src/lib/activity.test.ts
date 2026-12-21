import { describe, expect, it } from 'vitest';
import { contributors, monthly, peak, punchcard } from './activity';
import type { Commit } from './graph';

const c = (iso: string, author = 'Ana Torres', login?: string): Commit => ({ sha: iso, parents: [], message: '', author, login, date: Date.parse(iso) });

describe('punchcard', () => {
  it('cuenta por día de la semana y hora en la zona indicada', () => {
    // 2026-01-05 es lunes.
    const g = punchcard([c('2026-01-05T15:30:00Z'), c('2026-01-05T15:59:00Z'), c('2026-01-11T09:00:00Z')], 'UTC');
    expect(g[0][15]).toBe(2); // lunes 15 h
    expect(g[6][9]).toBe(1); // domingo 9 h
    expect(peak(g)).toEqual({ day: 0, hour: 15, count: 2 });
  });

  it('cambia de día según la zona horaria', () => {
    // Lunes 03:00 UTC es domingo 21:00 en Ciudad de México.
    const g = punchcard([c('2026-01-05T03:00:00Z')], 'America/Mexico_City');
    expect(g[6][21]).toBe(1);
  });
});

describe('monthly', () => {
  it('rellena los meses sin commits', () => {
    expect(monthly([c('2025-11-20T12:00:00Z'), c('2026-02-01T12:00:00Z'), c('2026-02-09T12:00:00Z')], 'UTC')).toEqual([
      { month: '2025-11', count: 1 },
      { month: '2025-12', count: 0 },
      { month: '2026-01', count: 0 },
      { month: '2026-02', count: 2 },
    ]);
    expect(monthly([], 'UTC')).toEqual([]);
  });
});

describe('contributors', () => {
  it('agrupa por cuenta de GitHub aunque firme con nombres distintos', () => {
    const list = contributors([c('2026-01-01T00:00:00Z', 'Ana Torres', 'ana'), c('2026-03-01T00:00:00Z', 'ana', 'ana'), c('2026-02-01T00:00:00Z', 'Leo')]);
    expect(list.map((x) => `${x.name}:${x.count}`)).toEqual(['Ana Torres:2', 'Leo:1']);
    expect(list[0].first).toBe(Date.parse('2026-01-01T00:00:00Z'));
    expect(list[0].last).toBe(Date.parse('2026-03-01T00:00:00Z'));
  });
});
