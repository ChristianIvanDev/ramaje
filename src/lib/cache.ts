/**
 * Caché de respuestas de la API. GitHub admite peticiones condicionales: se envía el ETag de la
 * respuesta anterior y, si nada cambió, responde 304 sin volver a mandar los datos.
 * Con token, esas respuestas 304 no gastan cupo; sin token sí lo gastan (comprobado), pero la
 * respuesta llega antes y pesa casi nada.
 */
export interface CachedResponse {
  etag: string;
  body: string;
  link: string | null;
  savedAt: number;
}

export interface ResponseCache {
  get(url: string): Promise<CachedResponse | undefined>;
  set(url: string, value: CachedResponse): Promise<void>;
}

export class MemoryCache implements ResponseCache {
  private m = new Map<string, CachedResponse>();
  async get(url: string) {
    return this.m.get(url);
  }
  async set(url: string, v: CachedResponse) {
    this.m.set(url, v);
  }
}

/** Caché persistente en IndexedDB. Si el navegador no lo permite (modo privado), no guarda nada. */
export class IdbCache implements ResponseCache {
  private db: Promise<IDBDatabase | null>;

  constructor(name = 'ramaje') {
    this.db = new Promise((resolve) => {
      try {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('respuestas');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
    const db = await this.db;
    if (!db) return undefined;
    return new Promise((resolve) => {
      try {
        const req = fn(db.transaction('respuestas', mode).objectStore('respuestas'));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  }

  get(url: string) {
    return this.tx<CachedResponse>('readonly', (s) => s.get(url));
  }

  async set(url: string, value: CachedResponse) {
    await this.tx('readwrite', (s) => s.put(value, url));
  }
}
