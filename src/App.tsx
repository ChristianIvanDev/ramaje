import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Explorer } from './components/Explorer';
import { RateBadge } from './components/RateBadge';
import { RepoLoader } from './components/RepoLoader';
import { TokenDialog } from './components/TokenDialog';
import { toast, Toaster } from './components/Toaster';
import type { DemoCommit } from './lib/demo';
import { parseRepo, type RepoRef } from './lib/repo';
import { readUrl, writeUrl, type UrlState, type ViewId } from './lib/url';

const EXAMPLES = ['vitejs/vite', 'sveltejs/svelte', 'pmndrs/zustand', 'ChristianIvanDev/franja'];

function readTheme(): 'light' | 'dark' | null {
  try {
    const t = localStorage.getItem('ramaje:theme');
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [theme, setTheme] = useState(readTheme);
  const [input, setInput] = useState('');
  // Lo que pide la dirección al abrir la página (un enlace compartido, por ejemplo).
  const [initial, setInitial] = useState<UrlState>(() => readUrl(location.search));
  const [repo, setRepoState] = useState<RepoRef | null>(initial.repo ?? null);
  const [demo, setDemo] = useState<DemoCommit[] | null>(null);

  /** Cambia de repo y deja una entrada en el historial, para que «Atrás» funcione. */
  const setRepo = (r: RepoRef | null) => {
    setInitial({});
    setRepoState(r);
    setDemo(null);
    history.pushState(null, '', writeUrl({ repo: r ?? undefined }) || location.pathname);
  };

  const onNavigate = (view: ViewId, commit: string | null) => {
    history.replaceState(null, '', writeUrl({ repo: repo ?? undefined, demo: !!demo, view, commit: commit?.slice(0, 12) }) || location.pathname);
  };

  useEffect(() => {
    if (initial.demo) void openDemo(false);
    const onPop = () => {
      const s = readUrl(location.search);
      setInitial(s);
      setRepoState(s.repo ?? null);
      if (s.demo) void openDemo(false);
      else setDemo(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // Solo al montar.
  }, []);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [tokenVersion, setTokenVersion] = useState(0);
  const demoSource = useMemo(
    () => ({
      local: true,
      detail: async (sha: string) => {
        const c = demo?.find((x) => x.sha === sha);
        const files = (c?.files ?? []).map((f) => ({ ...f, status: 'modified' as const }));
        return { files, additions: files.reduce((n, f) => n + f.additions, 0), deletions: files.reduce((n, f) => n + f.deletions, 0), truncated: false };
      },
    }),
    [demo],
  );

  const openDemo = async (push = true) => {
    // El generador del ejemplo se carga solo si alguien lo pide.
    const { generateDemo } = await import('./lib/demo');
    if (push) {
      setInitial({});
      setRepoState(null);
      history.pushState(null, '', writeUrl({ demo: true }));
    }
    setDemo(generateDemo());
  };

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    try {
      if (theme) localStorage.setItem('ramaje:theme', theme);
      else localStorage.removeItem('ramaje:theme');
    } catch {
      /* sin almacenamiento */
    }
  }, [theme]);

  const open = (text: string) => {
    const ref = parseRepo(text);
    if (!ref) {
      toast('Escribe el repositorio como «usuario/repo» o pega su enlace de GitHub.');
      return;
    }
    setRepo(ref);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    open(input);
  };

  const toggleTheme = () => {
    const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(dark ? 'light' : 'dark');
  };

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="Ramaje, inicio">
          <Logo />
          <span>Ramaje</span>
        </a>
        <div className="topbar-actions">
          <RateBadge onClick={() => setTokenOpen(true)} />
          <button className="btn btn-ghost icon-btn" aria-label="Cambiar tema" onClick={toggleTheme}>
            <ThemeIcon />
          </button>
          <a className="btn btn-ghost icon-btn" href="https://github.com/ChristianIvanDev/ramaje" target="_blank" rel="noreferrer" aria-label="Código en GitHub">
            <GitHubIcon />
          </a>
        </div>
      </header>

      <main>
        {demo ? (
          <Explorer
            title="ejemplo/tienda-en-linea"
            subtitle="Repositorio de ejemplo generado por código"
            commits={demo}
            source={demoSource}
            initialView={initial.view}
            initialCommit={initial.commit}
            onNavigate={onNavigate}
          />
        ) : repo ? (
          <RepoLoader
            repo={repo}
            onBack={() => setRepo(null)}
            onToken={() => setTokenOpen(true)}
            version={tokenVersion}
            onRef={(ref) => setRepo({ ...repo, ref })}
            initialView={initial.view}
            initialCommit={initial.commit}
            onNavigate={onNavigate}
          />
        ) : (
        <section className="landing">
          <BranchArt />
          <h1>La historia de cualquier repositorio, como un mapa</h1>
          <p className="lead">Ramas, merges, quién cambió qué y qué archivos se tocan una y otra vez. Escribe un repositorio público de GitHub.</p>
          <form className="repo-form" onSubmit={submit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="usuario/repo o enlace de GitHub"
              aria-label="Repositorio"
              autoComplete="off"
              spellCheck={false}
            />
            <button className="btn btn-primary btn-lg">Ver historia</button>
          </form>
          <div className="examples" aria-label="Ejemplos">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                className="chip mono"
                onClick={() => {
                  setInput(ex);
                  open(ex);
                }}
              >
                {ex}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost demo-link" onClick={() => void openDemo()}>
            O mira un repositorio de ejemplo
          </button>
        </section>
        )}
      </main>
      <TokenDialog open={tokenOpen} onClose={() => setTokenOpen(false)} onSaved={() => setTokenVersion((v) => v + 1)} />
      <Toaster />
    </div>
  );
}

function BranchArt() {
  return (
    <svg className="branch-art" width="120" height="64" viewBox="0 0 120 64" aria-hidden>
      <path d="M6 48 H108" stroke="var(--line-strong)" strokeWidth="3" strokeLinecap="round" />
      <path d="M30 48 C42 48 42 18 56 18 H82 C96 18 96 48 108 48" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
      {[6, 30, 108].map((x) => (
        <circle key={x} cx={x} cy="48" r="5" fill="var(--bg)" stroke="var(--ink-2)" strokeWidth="2.5" />
      ))}
      {[56, 82].map((x) => (
        <circle key={x} cx={x} cy="18" r="5" fill="var(--bg)" stroke="var(--accent)" strokeWidth="2.5" />
      ))}
    </svg>
  );
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 4v16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".4" />
      <path d="M6 15c0-5 12-3 12-9" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="6" cy="19" r="2.4" fill="currentColor" />
      <circle cx="18" cy="5" r="2.4" fill="var(--accent)" />
    </svg>
  );
}

function ThemeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
    </svg>
  );
}
