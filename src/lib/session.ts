import { IdbCache } from './cache';
import { GitHubClient, type RateLimit } from './github';

/**
 * Un único cliente de GitHub para toda la app, con la caché y el token del usuario.
 * El token solo se guarda en el navegador si la persona lo pide, y solo se envía a api.github.com.
 */
const KEY = 'ramaje:token';
let token = readToken();
let client: GitHubClient | null = null;
let cache: IdbCache | null = null;
const listeners = new Set<(r: RateLimit | null) => void>();
let lastRate: RateLimit | null = null;

function readToken(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function getClient(): GitHubClient {
  if (!client) {
    cache ??= typeof indexedDB !== 'undefined' ? new IdbCache() : null;
    client = new GitHubClient(token, undefined, cache ?? undefined);
    client.onRate = (r) => {
      lastRate = r;
      listeners.forEach((l) => l(r));
    };
  }
  return client;
}

export const hasToken = () => !!token;

export function setToken(value: string | null, remember: boolean) {
  token = value?.trim() || undefined;
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    if (token) (remember ? localStorage : sessionStorage).setItem(KEY, token);
  } catch {
    /* sin almacenamiento: el token vive solo en memoria */
  }
  client = null; // el próximo pedido usa el token nuevo
  lastRate = null;
  listeners.forEach((l) => l(null));
}

export function onRate(l: (r: RateLimit | null) => void): () => void {
  listeners.add(l);
  l(lastRate);
  return () => listeners.delete(l);
}
