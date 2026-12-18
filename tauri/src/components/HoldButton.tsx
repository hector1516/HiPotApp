import { useEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes } from 'react';

type ExternalFillProps = {
  /** Relleno controlado desde fuera. `null` mantiene el control interno por RAF. */
  fillProgress?: number | null;
  /** Estado activo de la medición. Sin progreso externo, conserva el relleno al 100%. */
  active?: boolean;
};

type HoldButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & ExternalFillProps & {
  /** Acción que se ejecuta solo después de mantener presionado. */
  onConfirm: () => void;
  /** Tiempo que hay que mantener presionado, en milisegundos. */
  holdMs?: number;
};

const clampFillProgress = (value: number) => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
};

/**
 * Botón de seguridad: en vez de confirmar con un popup, exige mantener
 * presionado. La barra interna se rellena mientras dura la pulsación.
 */
export function HoldButton({
  onConfirm,
  holdMs = 1800,
  fillProgress = null,
  active = false,
  className = '',
  children,
  disabled,
  ...buttonProps
}: HoldButtonProps) {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const pointerRef = useRef<number | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const cancel = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
  };

  const begin = () => {
    if (disabled || rafRef.current !== null) return;
    startRef.current = performance.now();
    setProgress(0);

    const tick = () => {
      const elapsed = performance.now() - startRef.current;
      const ratio = Math.min(1, elapsed / Math.max(1, holdMs));
      setProgress(ratio * 100);
      if (ratio >= 1) {
        rafRef.current = null;
        setProgress(100);
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const end = () => {
    if (pointerRef.current !== null && buttonRef.current?.hasPointerCapture(pointerRef.current)) {
      buttonRef.current.releasePointerCapture(pointerRef.current);
    }
    pointerRef.current = null;
    cancel();
  };

  useEffect(() => cancel, []);

  const shownProgress = fillProgress != null
    ? clampFillProgress(fillProgress)
    : active ? 100 : progress;

  // Tras confirmar, el relleno vuelve a cero salvo que el padre lo controle
  // (medición en curso). Se espera un instante para que el padre pueda
  // tomar el control sin parpadeo.
  useEffect(() => {
    if (active || fillProgress != null || progress < 100) return;
    const resetTimer = window.setTimeout(() => setProgress(0), 120);
    return () => window.clearTimeout(resetTimer);
  }, [active, fillProgress, progress]);

  const controlled = fillProgress != null;

  return (
    <button
      {...buttonProps}
      ref={buttonRef}
      type={buttonProps.type ?? 'button'}
      disabled={disabled}
      aria-busy={active || undefined}
      className={`hold-btn ${className} ${controlled ? 'fill-controlled' : ''} ${active || shownProgress > 0 ? 'holding' : ''} ${active ? 'hold-active' : ''}`.trim()}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        pointerRef.current = event.pointerId;
        try { buttonRef.current?.setPointerCapture(event.pointerId); } catch {}
        begin();
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onKeyDown={(event) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
          event.preventDefault();
          begin();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          end();
        }
      }}
      onBlur={end}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span
        className="hold-btn-fill"
        style={{ transform: `translate3d(${shownProgress - 100}%, 0, 0)` }}
        aria-hidden="true"
      />
      <span className="hold-btn-label">{children}</span>
    </button>
  );
}

type HoldSurfaceProps = Omit<HTMLAttributes<HTMLDivElement>, 'onClick'> & ExternalFillProps & {
  onConfirm: () => void;
  holdMs?: number;
  disabled?: boolean;
};

/**
 * Superficie completa de retención. El relleno sube desde abajo, como líquido,
 * y el contenido interno se mantiene por encima.
 */
export function HoldSurface({
  onConfirm,
  holdMs = 1800,
  fillProgress = null,
  active = false,
  className = '',
  children,
  disabled = false,
  ...divProps
}: HoldSurfaceProps) {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const pointerRef = useRef<number | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  const cancel = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
  };

  const begin = () => {
    if (disabled || rafRef.current !== null) return;
    startRef.current = performance.now();
    setProgress(0);
    const tick = () => {
      const ratio = Math.min(1, (performance.now() - startRef.current) / Math.max(1, holdMs));
      setProgress(ratio * 100);
      if (ratio >= 1) {
        rafRef.current = null;
        setProgress(100);
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const end = () => {
    if (pointerRef.current !== null && hostRef.current?.hasPointerCapture(pointerRef.current)) {
      hostRef.current.releasePointerCapture(pointerRef.current);
    }
    pointerRef.current = null;
    cancel();
  };

  useEffect(() => cancel, []);

  const shownProgress = fillProgress != null
    ? clampFillProgress(fillProgress)
    : active ? 100 : progress;

  // Tras confirmar, el relleno vuelve a cero salvo que el padre lo controle
  // (medición en curso). Se espera un instante para que el padre pueda
  // tomar el control sin parpadeo.
  useEffect(() => {
    if (active || fillProgress != null || progress < 100) return;
    const resetTimer = window.setTimeout(() => setProgress(0), 120);
    return () => window.clearTimeout(resetTimer);
  }, [active, fillProgress, progress]);

  const controlled = fillProgress != null;

  return (
    <div
      {...divProps}
      ref={hostRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-busy={active || undefined}
      className={`hold-surface ${className} ${controlled ? 'fill-controlled' : ''} ${active || shownProgress > 0 ? 'holding' : ''} ${active ? 'hold-active' : ''}`.trim()}
      onPointerDown={(event) => {
        if (event.button !== 0 || disabled) return;
        event.preventDefault();
        pointerRef.current = event.pointerId;
        try { hostRef.current?.setPointerCapture(event.pointerId); } catch {}
        begin();
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onKeyDown={(event) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
          event.preventDefault();
          begin();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          end();
        }
      }}
      onBlur={end}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span
        className="hold-surface-fill"
        style={{ transform: `translate3d(0, ${100 - shownProgress}%, 0)` }}
        aria-hidden="true"
      />
      <div className="hold-surface-content">{children}</div>
    </div>
  );
}

export default HoldButton;
