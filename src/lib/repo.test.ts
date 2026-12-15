import { describe, expect, it } from 'vitest';
import { parseRepo } from './repo';

describe('parseRepo', () => {
  it.each([
    ['vitejs/vite', { owner: 'vitejs', repo: 'vite' }],
    ['  vitejs/vite  ', { owner: 'vitejs', repo: 'vite' }],
    ['github.com/vitejs/vite', { owner: 'vitejs', repo: 'vite' }],
    ['https://github.com/vitejs/vite', { owner: 'vitejs', repo: 'vite' }],
    ['https://www.github.com/vitejs/vite/', { owner: 'vitejs', repo: 'vite' }],
    ['https://github.com/vitejs/vite.git', { owner: 'vitejs', repo: 'vite' }],
    ['git@github.com:vitejs/vite.git', { owner: 'vitejs', repo: 'vite' }],
    ['https://github.com/vitejs/vite/tree/main', { owner: 'vitejs', repo: 'vite', ref: 'main' }],
    ['https://github.com/a/b/tree/feature/nueva-ui?tab=readme', { owner: 'a', repo: 'b', ref: 'feature/nueva-ui' }],
    ['https://github.com/a/b/commits/v2.0', { owner: 'a', repo: 'b', ref: 'v2.0' }],
    ['https://github.com/vitejs/vite/issues/123', { owner: 'vitejs', repo: 'vite' }],
    ['ChristianIvanDev/franja', { owner: 'ChristianIvanDev', repo: 'franja' }],
    ['octo-org/my.repo_name', { owner: 'octo-org', repo: 'my.repo_name' }],
  ])('entiende «%s»', (input, expected) => {
    expect(parseRepo(input)).toEqual(expected);
  });

  it.each(['', 'vite', 'https://github.com/vitejs', '-malo/repo', 'a/..', 'usuario con espacios/repo', 'nombre-de-usuario-demasiado-largo-para-github/repo'])(
    'rechaza «%s»',
    (input) => {
      expect(parseRepo(input)).toBeNull();
    },
  );
});
