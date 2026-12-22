import { useEffect, useState } from 'react';
import type { RateLimit } from '../lib/github';
import { hasToken, onRate } from '../lib/session';

/** Cupo de consultas a GitHub que queda, en la barra superior. */
export function RateBadge({ onClick }: { onClick: () => void }) {
  const [rate, setRate] = useState<RateLimit | null>(null);
  useEffect(() => onRate(setRate), []);

  const low = rate && rate.remaining < Math.max(5, rate.limit * 0.1);
  const reset = rate ? new Date(rate.resetAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : '';
  return (
    <button className="rate" data-low={!!low} onClick={onClick} title={rate ? `Se renueva a las ${reset}. Pulsa para ${hasToken() ? 'cambiar' : 'usar'} un token.` : 'Usar un token de GitHub'}>
      {rate ? (
        <>
          <span className="mono">
            {rate.remaining.toLocaleString('en-US')}/{rate.limit.toLocaleString('en-US')}
          </span>{' '}
          consultas
        </>
      ) : hasToken() ? (
        'Con token'
      ) : (
        'Usar token'
      )}
    </button>
  );
}
