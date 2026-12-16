import { motion } from 'framer-motion';

// Alarma de paro de emergencia: cubre toda la app, roja, animada y con
// flecha inferior apuntando al botón físico. Al tocar se minimiza a banner.
export function EmergencyStopOverlay({ onCollapse, connected, raw, inverted, address }: {
  onCollapse: () => void;
  connected?: boolean | null;
  raw?: boolean | null;
  inverted?: boolean | null;
  address?: string;
}) {
  return (
    <motion.div
      className="estop-overlay"
      role="alertdialog"
      aria-live="assertive"
      aria-label="Paro de emergencia activado"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="estop-pulse" />

      <div className="estop-core-wrap">
        <svg className="estop-circular" viewBox="0 0 320 320" aria-hidden="true">
          <defs>
            <path id="estop-ring-path" d="M160,160 m-128,0 a128,128 0 1,1 256,0 a128,128 0 1,1 -256,0" />
          </defs>
          <text>
            <textPath href="#estop-ring-path" startOffset="0">
              PARO DE EMERGENCIA • LIBERA EL BOTÓN FÍSICO •
            </textPath>
          </text>
        </svg>
        <motion.div
          className="estop-button"
          animate={{ scale: [1, 1.045, 1] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
        >
          <svg viewBox="0 0 220 220" width="100%" height="100%" aria-hidden>
            <ellipse cx="110" cy="196" rx="78" ry="16" fill="rgba(0,0,0,.26)" />
            <rect x="78" y="142" width="64" height="48" rx="10" fill="#7f1d1d" />
            <rect x="88" y="132" width="44" height="18" rx="6" fill="#991b1b" />
            <circle cx="110" cy="104" r="72" fill="#dc2626" stroke="#7f1d1d" strokeWidth="10" />
            <circle cx="110" cy="104" r="56" fill="#b91c1c" />
            <text
              x="110"
              y="113"
              textAnchor="middle"
              fontFamily="Segoe UI, sans-serif"
              fontSize="22"
              fontWeight="900"
              fill="#fff"
              letterSpacing="2"
            >
              STOP
            </text>
          </svg>
        </motion.div>
      </div>

      <div className="estop-title">PARO DE EMERGENCIA</div>
      <div className="estop-sub">El botón físico está presionado</div>
      <div className="estop-sub" style={{ fontSize: 14, marginTop: 6 }}>
        PLC: {connected === true ? 'en línea' : connected === false ? 'sin conexión' : 'verificando…'}
      </div>
      <div className="estop-sub" style={{ fontSize: 12, marginTop: 4 }}>
        Entrada {address || 'I0.0'}: {raw == null ? '—' : raw ? '1' : '0'} · {inverted ? 'NC' : 'NO'}
      </div>
      <div className="estop-hint">
        Toca en cualquier parte para minimizar y seguir usando la app. La alarma seguirá activa.
      </div>

      <div className="estop-arrow">
        <span>BOTÓN FÍSICO ABAJO</span>
        <motion.svg
          viewBox="0 0 64 64"
          width="64"
          height="64"
          aria-hidden
          animate={{ y: [0, 12, 0] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path d="M32 8v38" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
          <path d="M14 34l18 18 18-18" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </motion.svg>
      </div>
    </motion.div>
  );
}
