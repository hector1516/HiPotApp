import { useEffect, useRef, useState, type ButtonHTMLAttributes } from 'react';

type HoldButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  /** Acción que se ejecuta solo después de mantener presionado. */
  onConfirm: () => void;
  /** Tiempo que hay que mantener presionado, en milisegundos. */
  holdMs?: number;
};

/**
 * Botón de seguridad: en vez de confirmar con un popup, exige mantener
 * presionado. La barra interna se rellena mientras dura la pulsación.
 */
export function HoldButton({
  onConfirm,
  holdMs = 1800,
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
        setProgress(0);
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

  return (
    <button
      {...buttonProps}
      ref={buttonRef}
      type={buttonProps.type ?? 'button'}
      disabled={disabled}
      className={`hold-btn ${className}`.trim()}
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
      <span className="hold-btn-fill" style={{ width: `${progress}%` }} aria-hidden="true" />
      <span className="hold-btn-label">{children}</span>
    </button>
  );
}

export default HoldButton;
