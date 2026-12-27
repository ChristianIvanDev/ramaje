import { useEffect, useRef, useState } from 'react';
import { hasToken, setToken } from '../lib/session';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Token personal de GitHub, opcional: sube el cupo de 60 a 5000 consultas por hora y permite
 * ver repos privados. Se envía solo a api.github.com y se guarda únicamente si se pide.
 */
export function TokenDialog({ open, onClose, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState('');
  const [remember, setRemember] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setValue('');
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  const save = () => {
    setToken(value, remember);
    onSaved();
    onClose();
  };

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby="token-title">
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) save();
        }}
      >
        <h2 id="token-title">Token de GitHub</h2>
        <p>
          Sin token, GitHub permite <strong>60 consultas por hora</strong>. Con uno, <strong>5,000</strong>, puedes ver tus repositorios privados y lo que ya está en caché no gasta cupo.
        </p>
        <p className="muted">
          Crea un token «fine-grained» de solo lectura en{' '}
          <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
            la configuración de GitHub
          </a>
          . Ramaje lo envía únicamente a api.github.com.
        </p>
        <input
          className="token-input mono"
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="github_pat_…"
          autoComplete="off"
          spellCheck={false}
          aria-label="Token"
          autoFocus
        />
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Recordar en este navegador hasta que lo quites (márcalo solo en tu propia computadora; si no, se olvida al cerrar la pestaña)
        </label>
        <div className="dialog-actions">
          {hasToken() && (
            <button
              type="button"
              className="btn btn-ghost danger"
              onClick={() => {
                setToken(null, false);
                onSaved();
                onClose();
              }}
            >
              Quitar el token
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={!value.trim()}>
            Guardar
          </button>
        </div>
      </form>
    </dialog>
  );
}
