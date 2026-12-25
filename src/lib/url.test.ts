import { describe, expect, it } from 'vitest';
import { readUrl, writeUrl } from './url';

describe('estado en la dirección', () => {
  it('ida y vuelta con repo, rama, vista y commit', () => {
    const state = { repo: { owner: 'vitejs', repo: 'vite', ref: 'v6/rama' }, view: 'archivos' as const, commit: 'abc1234' };
    const url = writeUrl(state);
    expect(url).toBe('?repo=vitejs%2Fvite&rama=v6%2Frama&vista=archivos&commit=abc1234');
    expect(readUrl(url)).toEqual(state);
  });

  it('el ejemplo no lleva repo', () => {
    expect(writeUrl({ demo: true, view: 'repeticion' })).toBe('?ejemplo&vista=repeticion');
    expect(readUrl('?ejemplo&vista=repeticion')).toEqual({ demo: true, view: 'repeticion' });
  });

  it('omite lo que es por defecto y no escribe nada sin repo', () => {
    expect(writeUrl({ repo: { owner: 'a', repo: 'b' }, view: 'historia' })).toBe('?repo=a%2Fb');
    expect(writeUrl({ view: 'archivos' })).toBe('');
  });

  it('ignora valores inválidos', () => {
    expect(readUrl('?repo=no-es-un-repo&vista=otra&commit=<script>')).toEqual({});
  });
});
