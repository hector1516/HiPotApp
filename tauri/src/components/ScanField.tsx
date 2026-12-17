import React, { useRef, useState } from 'react';
import { normalizeScanCode } from './scanFieldCore';

/* Recuadro discreto de escaneo: input centrado + boton de teclado en pantalla.
   Confirma con Enter. No hay boton OK: menos ruido visual en la pantalla de
   trabajo. */
export function ScanField({
  onScan,
  placeholder = 'Escanee o escriba…',
  disabled = false,
  autoFocus = false,
  label = '',
}: {
  onScan: (code: string) => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
}) {
  const [value, setValue] = useState('');
  const [flash, setFlash] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    const code = normalizeScanCode(value);
    if (!code) return;
    onScan(code);
    setValue('');
    setFlash(true);
    window.setTimeout(() => setFlash(false), 600);
    inputRef.current?.focus();
  };

  const openKeyboard = () => {
    inputRef.current?.focus();
    window.dispatchEvent(new CustomEvent('show-virtual-keyboard', { detail: { layout: 'text' } }));
  };

  return (
    <div className="scan-field">
      {label && <div className="scan-field-label">{label}</div>}
      <div className="scan-field-row">
        <button
          type="button"
          className="btn icon scan-kb"
          title="Teclado en pantalla"
          aria-label="Abrir teclado en pantalla"
          onClick={openKeyboard}
          disabled={disabled}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="2.5" y="6" width="19" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
            <path
              d="M6 9.5h.01M9 9.5h.01M12 9.5h.01M15 9.5h.01M18 9.5h.01M7 14.5h10"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <input
          ref={inputRef}
          className={`input ${flash ? 'scan-flash' : ''}`}
          value={value}
          autoFocus={autoFocus}
          disabled={disabled}
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'NumpadEnter' || e.keyCode === 13) {
              e.preventDefault();
              submit();
            }
          }}
        />
      </div>
    </div>
  );
}
