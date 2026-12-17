import type { Commit } from './graph';

/** Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da la misma historia. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PEOPLE = [
  { name: 'Ana Torres', login: 'anatorres', zone: -6, start: 9, end: 18 },
  { name: 'Leo García', login: 'leogarcia', zone: 1, start: 8, end: 17 },
  { name: 'Sofía Rossi', login: 'sofiarossi', zone: -3, start: 10, end: 20 },
  { name: 'Mark Allen', login: 'markallen', zone: -5, start: 11, end: 23 },
  { name: 'Priya Nair', login: 'priyanair', zone: 5.5, start: 9, end: 18 },
];

const AREAS = ['editor', 'login', 'pagos', 'búsqueda', 'notificaciones', 'perfil', 'exportación', 'modo oscuro', 'panel de control', 'API'];
const VERBS = {
  feat: ['agrega', 'implementa', 'permite', 'añade soporte para'],
  fix: ['corrige', 'arregla un error en', 'evita un fallo en', 'soluciona'],
  refactor: ['simplifica', 'reorganiza', 'extrae la lógica de'],
  docs: ['documenta', 'actualiza la guía de'],
  test: ['agrega tests para', 'cubre casos límite de'],
  chore: ['actualiza dependencias de', 'ajusta la configuración de'],
};

export const DEMO_FILES = [
  'src/editor/Editor.tsx',
  'src/editor/toolbar.ts',
  'src/auth/login.ts',
  'src/auth/session.ts',
  'src/pagos/checkout.ts',
  'src/pagos/stripe.ts',
  'src/busqueda/indice.ts',
  'src/notificaciones/push.ts',
  'src/perfil/Perfil.tsx',
  'src/api/cliente.ts',
  'src/api/errores.ts',
  'src/ui/Boton.tsx',
  'src/ui/tema.css',
  'package.json',
  'README.md',
  'src/app.tsx',
];

export interface DemoCommit extends Commit {
  files: { name: string; additions: number; deletions: number }[];
}

/**
 * Historia de ejemplo: una rama principal con ramas de funcionalidad que se unen con merges,
 * algunas en paralelo, durante algo más de un año. Los horarios respetan la zona y jornada de cada
 * persona, así el mapa de actividad sale creíble.
 */
export function generateDemo(seed = 7): DemoCommit[] {
  const rand = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  // Algunos archivos se tocan mucho más que otros (los «hotspots»).
  const weighted = DEMO_FILES.flatMap((f, i) => Array(i < 3 ? 6 : i < 6 ? 3 : 1).fill(f));
  const commits: DemoCommit[] = [];
  let n = 0;
  let clock = Date.UTC(2025, 3, 1, 15);

  const make = (parents: string[], kind?: keyof typeof VERBS, area?: string, person = pick(PEOPLE)): DemoCommit => {
    // Avanza el reloj y lo lleva a la jornada laboral (en la hora local de la persona).
    clock += (6 + rand() * 34) * 3600_000;
    const local = new Date(clock + person.zone * 3600_000);
    let hour = local.getUTCHours();
    if (hour < person.start || hour >= person.end) {
      hour = person.start + Math.floor(rand() * (person.end - person.start));
      local.setUTCHours(hour, Math.floor(rand() * 60));
      clock = Math.max(clock, local.getTime() - person.zone * 3600_000);
    }
    // Los fines de semana casi no se trabaja.
    const day = new Date(clock + person.zone * 3600_000).getUTCDay();
    if ((day === 0 || day === 6) && rand() < 0.85) clock += (day === 6 ? 2 : 1) * 86_400_000;

    const k = kind ?? (pick(['feat', 'fix', 'fix', 'refactor', 'test', 'docs', 'chore']) as keyof typeof VERBS);
    const a = area ?? pick(AREAS);
    const files = Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick(weighted))
      .filter((f, i, xs) => xs.indexOf(f) === i)
      .map((name) => ({ name, additions: Math.floor(rand() * 80) + 1, deletions: Math.floor(rand() * 40) }));
    const sha = hex(++n, rand);
    return { sha, parents, message: `${k}: ${pick(VERBS[k])} ${a}`, author: person.name, login: person.login, date: clock, files };
  };

  const root = make([], 'chore', 'el proyecto');
  root.message = 'chore: primer commit';
  commits.push(root);
  let main = root.sha;

  for (let round = 0; round < 90; round++) {
    if (rand() < 0.55) {
      // Una rama de funcionalidad de 2 a 6 commits que luego se une con un merge.
      const area = pick(AREAS);
      const owner = pick(PEOPLE);
      let tip = main;
      const len = 2 + Math.floor(rand() * 5);
      for (let i = 0; i < len; i++) {
        const commit = make([tip], i === 0 ? 'feat' : (pick(['feat', 'fix', 'test']) as keyof typeof VERBS), area, owner);
        commits.push(commit);
        tip = commit.sha;
        // Mientras tanto, a veces alguien más sube un arreglo directo a la rama principal.
        if (rand() < 0.25) {
          const hot = make([main], 'fix');
          commits.push(hot);
          main = hot.sha;
        }
      }
      const merge = make([main, tip], undefined, area);
      merge.message = `Merge pull request #${round + 1} de ${owner.login}/${slug(area)}`;
      merge.files = [];
      commits.push(merge);
      main = merge.sha;
    } else {
      const commit = make([main]);
      commits.push(commit);
      main = commit.sha;
    }
  }
  return commits;
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '-');

function hex(n: number, rand: () => number): string {
  let s = n.toString(16).padStart(4, '0');
  while (s.length < 40) s += Math.floor(rand() * 16).toString(16);
  return s;
}
