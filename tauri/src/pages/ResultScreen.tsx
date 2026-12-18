import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import './station-redesign.css';
import { DeviceBackdrop } from '../components/DeviceBackdrop';
import { useDevices } from '../hooks/useDevices';

export function ResultScreen({
  status, rows, duration, holdSeconds = 10, printStatus = null, error, warning = '', detail, onNext, onReprint,
}: {
  status: 'GOOD' | 'BAD';
  rows: { label: string; value: string; ok: boolean | null }[];
  duration: string;
  holdSeconds?: number;
  printStatus?: 'sending' | 'sent' | 'error' | null;
  error?: string;
  warning?: string;
  detail?: any;
  onNext: () => void;
  onReprint?: () => void;
}) {
  const good = status === 'GOOD';
  const hipotSkipped = detail?.hipot_skipped === true;
  const devices = useDevices();
  const estopActive = !!devices.data.estop?.active;
  const [remaining, setRemaining] = useState(holdSeconds);
  const [held, setHeld] = useState(false);
  const rafRef = useRef<number | null>(null);
  const heldRef = useRef(false);
  const startRef = useRef<number>(Date.now());
  const onNextRef = useRef(onNext);
  useEffect(() => { onNextRef.current = onNext; }, [onNext]);

  useEffect(() => {
    heldRef.current = false;
    setHeld(false);
    setRemaining(holdSeconds);
    startRef.current = Date.now();
    const tick = () => {
      if (heldRef.current) return;
      const elapsed = (Date.now() - startRef.current) / 1000;
      const left = Math.max(0, Math.ceil(holdSeconds - elapsed));
      setRemaining(left);
      if (elapsed >= holdSeconds) onNextRef.current();
      else rafRef.current = window.setTimeout(tick, 200) as unknown as number;
    };
    rafRef.current = window.setTimeout(tick, 200) as unknown as number;
    return () => { if (rafRef.current) clearTimeout(rafRef.current); };
  }, [holdSeconds]);

  const skipHold = () => {
    if (rafRef.current) clearTimeout(rafRef.current);
    rafRef.current = null;
    heldRef.current = true;
    setHeld(true);
  };

  const progress = holdSeconds > 0 && !held ? remaining / holdSeconds : 0;
  const failure = error || (Array.isArray(detail?.errors) ? detail.errors.join(' | ') : '');
  const R = 52;
  const C = 2 * Math.PI * R;
  const color = good ? 'var(--station-pass)' : 'var(--station-fail)';

  return (
    <div className="station-page station-result">
      <DeviceBackdrop result={status === 'GOOD' ? 'pass' : 'fail'} estop={estopActive} />
      <div className="station-aura" aria-hidden="true" />

      <header className="station-head">
        <div>
          <div className="station-eyebrow">Resultado final · {good ? 'PASS' : 'FAIL'}</div>
          <div className="station-title">
            {good ? (hipotSkipped ? 'Prueba eléctrica completada · Hipot omitido' : 'Prueba completada correctamente') : 'Prueba con fallo'}
          </div>
        </div>
        <div className="station-chips">
          <span className={`station-chip ${good ? 'ok' : 'bad'}`}>{good ? 'PASS' : 'FAIL'}</span>
          <span className="station-chip">Duración {duration}</span>
          {printStatus === 'sent' && <span className="station-chip ok">Etiqueta impresa</span>}
          {printStatus === 'sending' && <span className="station-chip warn">Imprimiendo…</span>}
          {printStatus === 'error' && <span className="station-chip bad">Error de impresión</span>}
        </div>
      </header>

      <div className="station-body station-result-body">
        <main className="station-main station-result-main">
          {estopActive && (
            <div className="station-estop-block compact">
              <div className="station-estop-text">PARO DE EMERGENCIA</div>
              <div className="station-live-detail">
                ESTACIÓN BLOQUEADA · No se pueden iniciar pruebas ni energizar salidas.
              </div>
            </div>
          )}

          <motion.div
            className={`station-result-hero ${good ? 'pass' : 'fail'}`}
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="station-result-word">{good ? 'PASS' : 'FAIL'}</div>
            <div className="station-result-sub">
              {good
                ? hipotSkipped
                  ? 'Unidad aprobada · Hipot omitido'
                  : 'Unidad aprobada'
                : 'Unidad rechazada'}
            </div>
            <div className="station-result-detail">
              {good
                ? hipotSkipped
                  ? 'Prueba eléctrica aprobada. El Hipot se omitió: la receta no lo configura.'
                  : 'Ambas pruebas pasaron. Puede continuar con la siguiente unidad.'
                : 'Una o más pruebas fallaron. Revise la unidad y el historial.'}
            </div>
            <div className="station-result-meta">
              {rows.filter(r => r.ok === true).length > 0 && (
                <span className="pill on">{rows.filter(r => r.ok === true).length} OK</span>
              )}
              {rows.filter(r => r.ok === false).length > 0 && (
                <span className="pill off">{rows.filter(r => r.ok === false).length} fallo(s)</span>
              )}
              <span className="pill">{duration}</span>
            </div>
          </motion.div>

          <AnimatePresence>
            {(hipotSkipped || warning) && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="alert warn"
              >
                <div style={{ flex: 1 }}>
                  <b>Hipot OMITIDO</b>
                  <div style={{ fontWeight: 500, fontSize: 11, marginTop: 2 }}>
                    {warning || 'La receta no tiene voltaje/corriente/tiempo de Hipot configurados. Este resultado no acredita la prueba de Hipot.'}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {good && printStatus && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`alert ${printStatus === 'error' ? '' : 'ok'}`}
              >
                <div style={{ flex: 1 }}>
                  <b>
                    {printStatus === 'sending' ? 'Enviando etiqueta a Zebra ZT231…' : printStatus === 'sent' ? 'Etiqueta impresa · Zebra ZT231' : 'No se pudo imprimir la etiqueta'}
                  </b>
                  <div style={{ fontWeight: 500, fontSize: 11, marginTop: 2 }}>
                    {printStatus === 'sent' ? (hipotSkipped ? 'BUENO en eléctrica · Hipot omitido · Etiqueta generada' : 'BUENO en eléctrica e Hipot · Etiqueta generada') : printStatus === 'sending' ? 'Impresión automática por resultado BUENO' : 'Use Reimprimir etiqueta o Historial → Reimprimir.'}
                  </div>
                </div>
                {printStatus === 'sending' && (
                  <motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>◌</motion.span>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <section className="station-summary">
            <div className="station-summary-head">
              <span>Resumen</span>
              <b>{rows.length} conceptos</b>
            </div>

            {!good && failure && (
              <div className="alert" style={{ margin: 10 }}>
                <b>Causa del fallo:</b>
                <span style={{ marginLeft: 6, fontWeight: 600 }}>{failure}</span>
              </div>
            )}

            {rows.map((r, i) => (
              <div key={i} className={`station-summary-row ${r.ok === true ? 'ok' : r.ok === false ? 'bad' : ''}`}>
                <span>{r.label}</span>
                <b>{r.value}</b>
                <span className="station-summary-state">
                  {r.ok === true ? <span className="pill on">OK</span>
                    : r.ok === false ? <span className="pill off">FALLO</span>
                    : <span className="pill">—</span>}
                </span>
              </div>
            ))}
          </section>
        </main>

        <aside className="station-side station-result-side">
          <div className="station-hold">
            <div className="station-hold-ring">
              <svg width={84} height={84} viewBox="0 0 116 116">
                <circle cx={58} cy={58} r={R} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth={8} />
                <motion.circle
                  cx={58} cy={58} r={R} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round"
                  strokeDasharray={C} strokeDashoffset={C * (1 - progress)}
                  transform="rotate(-90 58 58)" transition={{ duration: 0.3 }}
                />
              </svg>
              <div className="station-hold-center">
                <b>{held ? '—' : remaining}</b>
                <span>SEG</span>
              </div>
            </div>
            <div className="station-hold-copy">
              <b>{held ? 'Espera omitida' : 'Vuelta automática'}</b>
              <span>{held ? 'Regrese al inicio cuando esté listo.' : 'Volviendo al inicio automáticamente.'}</span>
            </div>
          </div>

          <div className="station-side-block">
            <div className="station-side-title">Unidad</div>
            <div className="station-recipe-mini">
              {rows.slice(0, 3).map((r, i) => (
                <div key={i} className="station-meta-line">
                  <span className="station-side-label">{r.label}</span>
                  <span className="station-side-value">{r.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="station-actions">
            <button className="btn primary lg" style={{ width: '100%' }} onClick={onNext}>
              Siguiente unidad →
            </button>
            <button className="btn" style={{ width: '100%' }} onClick={skipHold} disabled={held}>
              Omitir espera
            </button>
            {onReprint && (
              <button className="btn" style={{ width: '100%' }} onClick={onReprint}>
                Reimprimir etiqueta
              </button>
            )}
          </div>

          <div className="station-side-block">
            <div className="station-side-title">¿Qué sigue?</div>
            <div className="station-next-list">
              <div className="station-note">
                <span className="dot ok" />
                <span>Retire la unidad y coloque la siguiente.</span>
              </div>
              <div className="station-note">
                <span className="dot ok" />
                <span>Escanee el nuevo modelo para iniciar otro ciclo.</span>
              </div>
              <div className="station-note">
                <span className="dot warn" />
                <span>Si la etiqueta no salió, use Reimprimir etiqueta.</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
