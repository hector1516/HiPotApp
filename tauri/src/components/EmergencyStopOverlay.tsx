import { motion } from 'framer-motion';

// Paro de emergencia: capa full-screen (fondo IMG_1610 vía DeviceBackdrop),
// texto circular animado, título grande y botón "Reconocer y cerrar".
// No se cierra por software: solo desaparece cuando el backend libera el latch
// (estop.active pasa a false).
export function EmergencyStopOverlay({ connected }: {
  connected?: boolean | null;
}) {
  return (
    <motion.section
      className="estop-layer"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="estopTitle"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="estop-physical">
        Paro físico
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
          <path d="M4 20 20 4" />
          <path d="M10 4h10v10" />
        </svg>
      </div>

      <div className="estop-card simple">
        <div className="estop-core-wrap">
          <svg className="estop-circular" viewBox="0 0 200 200" aria-hidden="true">
            <defs>
              <path id="estopCirclePath" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
            </defs>
            <text>
              <textPath href="#estopCirclePath" startOffset="0">
                PARO DE EMERGENCIA • LIBERA EL BOTÓN FÍSICO •
              </textPath>
            </text>
          </svg>
          <div className="estop-core">STOP</div>
        </div>

        <h1 id="estopTitle" className="estop-title">
          PARO DE EMERGENCIA
        </h1>
        <p className="estop-sub">Libera el botón físico para continuar.</p>

        <div className="estop-meta-simple">
          <span>Origen <b>botón físico</b></span>
          <span>Hora <b id="estopTime">--:--:--</b></span>
          <span>PLC <b>{connected === true ? 'en línea' : connected === false ? 'sin conexión' : 'DB100.0'}</b></span>
        </div>

        <div className="estop-actions-simple">
          <button
            className="btn primary"
            type="button"
            style={{ background: '#be123c', borderColor: '#be123c', color: '#fff' }}
          >
            Reconocer y cerrar
          </button>
        </div>
      </div>
    </motion.section>
  );
}
