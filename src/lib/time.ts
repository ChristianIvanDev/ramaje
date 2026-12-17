const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86_400_000],
  ['month', 30 * 86_400_000],
  ['week', 7 * 86_400_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

/** «hace 3 días», «ayer», «hace 2 meses». */
export function relativeTime(date: number, now = Date.now()): string {
  const diff = date - now;
  for (const [unit, ms] of STEPS) {
    if (Math.abs(diff) >= ms || unit === 'minute') return rtf.format(Math.round(diff / ms), unit);
  }
  return rtf.format(0, 'minute');
}

const full = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeStyle: 'short' });
export const fullDate = (date: number) => full.format(new Date(date));

/** Primera línea del mensaje de un commit. */
export const subject = (message: string) => message.split('\n', 1)[0];
