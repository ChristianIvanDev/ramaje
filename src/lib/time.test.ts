import { describe, expect, it } from 'vitest';
import { relativeTime, subject } from './time';

describe('relativeTime', () => {
  const now = Date.UTC(2026, 10, 7, 12);
  it('elige la unidad adecuada', () => {
    expect(relativeTime(now - 3 * 86_400_000, now)).toBe('hace 3 días');
    expect(relativeTime(now - 86_400_000, now)).toBe('ayer');
    expect(relativeTime(now - 2 * 3_600_000, now)).toBe('hace 2 horas');
    expect(relativeTime(now - 60 * 86_400_000, now)).toBe('hace 2 meses');
    expect(relativeTime(now - 400 * 86_400_000, now)).toBe('el año pasado');
  });
});

describe('subject', () => {
  it('toma la primera línea', () => {
    expect(subject('feat: agrega login\n\nDetalles del cambio')).toBe('feat: agrega login');
  });
});
