/**
 * HipotStatus — tarjeta de estatus del Hypot 3865 para HiPotApp.
 *
 * No contiene lógica de instrumento ni de serial: recibe datos ya leídos por
 * Rust/Tauri y los pinta. El SVG maestro (hipot-status.svg) es la única fuente
 * de verdad visual; aquí solo se cambian atributos de la raíz y textos con
 * `data-field`.
 *
 * Requiere Vite (o equivalente) para importar el SVG como texto:
 *   import svgMarkup from './hipot-status.svg?raw';
 */
import { useEffect, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import svgMarkup from './hipot-status.svg?raw';

export type HipotConnection = 'online' | 'offline' | 'connecting' | 'error';
export type HipotTestState =
  | 'IDLE' | 'READY' | 'RAMP' | 'DWELL' | 'DELAY'
  | 'PASS' | 'FAIL' | 'ABORT' | 'ERROR' | 'UNKNOWN';
export type HipotStepType = 'ACW' | 'DCW' | 'CONT' | null;
export type HipotDataSource = 'serial' | 'cache' | 'none';

export interface HipotStatusData {
  connection: HipotConnection;
  port: string | null;
  baud: number | null;
  latency_ms: number | null;
  model: string;
  serial: string | null;
  firmware: string | null;
  calibration_date: string | null;
  test_state: HipotTestState;
  step_type: HipotStepType;
  step_number: number | null;
  voltage_kv: number | null;
  current_ma: number | null;
  current_ua: number | null;
  time_s: number | null;
  /** Sin uso en el 3865 (no entrega IR). Se acepta por contrato, nunca se pinta. */
  resistance_mohm?: number | null;
  hv_present: boolean | null;
  last_status_text: string | null;
  diag_code: string | null;
  last_update: string | null;
  data_source: HipotDataSource;
}

export type HipotVisualState =
  | 'offline' | 'connecting' | 'ready' | 'ramp' | 'dwell'
  | 'delay' | 'pass' | 'fail' | 'abort' | 'unknown';

export interface HipotStatusProps {
  data: HipotStatusData;
  className?: string;
  /** Se dispara al hacer clic en la tarjeta (fuera del SVG). */
  onOpenDetail?: () => void;
}

const CONNECTION_LABEL: Record<HipotConnection, string> = {
  online: 'EN LÍNEA',
  offline: 'SIN CONEXIÓN',
  connecting: 'CONECTANDO',
  error: 'ERROR DE ENLACE',
};

const STATE_LABEL: Record<HipotTestState, string> = {
  IDLE: 'IDLE',
  READY: 'READY',
  RAMP: 'RAMP',
  DWELL: 'DWELL',
  DELAY: 'DELAY',
  PASS: 'PASS',
  FAIL: 'FAIL',
  ABORT: 'ABORT',
  ERROR: 'ERROR',
  UNKNOWN: 'N/D',
};

/** Estado visual. `offline` gana siempre: no se muestra PASS ni voltaje sin enlace. */
export function deriveHipotState(d: HipotStatusData): HipotVisualState {
  if (d.connection === 'offline') return 'offline';
  if (d.connection === 'connecting') return 'connecting';

  switch (d.test_state) {
    case 'IDLE':
    case 'READY':
      return 'ready';
    case 'RAMP':
      return 'ramp';
    case 'DWELL':
      return 'dwell';
    case 'DELAY':
      return 'delay';
    case 'PASS':
      return 'pass';
    case 'FAIL':
    case 'ERROR':
      return 'fail';
    case 'ABORT':
      return 'abort';
    default:
      return 'unknown';
  }
}

/** Alta tensión solo con dato confirmado y durante la prueba. */
export function hvAllowed(d: HipotStatusData): boolean {
  if (d.hv_present !== true) return false;
  const state = deriveHipotState(d);
  return state === 'ramp' || state === 'dwell' || state === 'delay';
}

function formatKv(v: number | null): string {
  return v === null || Number.isNaN(v) ? 'N/D' : `${v.toFixed(2)} kV`;
}

function formatCurrent(d: HipotStatusData): string {
  if (d.current_ma !== null && !Number.isNaN(d.current_ma)) return `${d.current_ma.toFixed(2)} mA`;
  if (d.current_ua !== null && !Number.isNaN(d.current_ua)) return `${Math.round(d.current_ua)} µA`;
  return 'N/D';
}

function formatSeconds(v: number | null): string {
  return v === null || Number.isNaN(v) ? 'N/D' : `${v.toFixed(1)} s`;
}

function buildFields(d: HipotStatusData): Record<string, string> {
  const state = deriveHipotState(d);
  const live = state !== 'offline' && state !== 'unknown';
  const stateLabel = state === 'offline' ? 'N/D' : STATE_LABEL[d.test_state] ?? 'N/D';

  const screenState =
    state === 'offline' ? 'OFFLINE' : state === 'connecting' ? 'ENLACE' : stateLabel;

  const sourceLabel =
    d.data_source === 'serial' ? 'SERIAL' : d.data_source === 'cache' ? 'CACHE' : '—';

  return {
    model: d.model ? `Hypot ${d.model}` : 'Hypot —',
    'connection-text': CONNECTION_LABEL[d.connection] ?? 'SIN DATO',
    'connection-value': d.port ?? '—',
    state: stateLabel,
    voltage: live ? formatKv(d.voltage_kv) : 'N/D',
    current: live ? formatCurrent(d) : 'N/D',
    time: live ? formatSeconds(d.time_s) : 'N/D',
    'screen-mode': d.step_type ?? '—',
    'screen-step': d.step_number === null ? 'PASO —' : `PASO ${d.step_number}`,
    'screen-state': screenState,
    'screen-voltage': live ? formatKv(d.voltage_kv) : 'N/D',
    'screen-current': live ? formatCurrent(d) : 'N/D',
    'screen-time': live ? formatSeconds(d.time_s) : 'N/D',
    'serial-fw': `SN ${d.serial ?? '—'} · FW ${d.firmware ?? '—'}`,
    calibration: `CAL ${d.calibration_date ?? '—'}`,
    'port-baud': `${d.port ?? '—'} · ${d.baud ?? '—'} 8N1`,
    'update-source': `ACT ${d.last_update ?? '—'} · ${sourceLabel}`,
  };
}

export function HipotStatus({ data, className, onOpenDetail }: HipotStatusProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const state = deriveHipotState(data);
  const fields = useMemo(() => buildFields(data), [data]);

  useEffect(() => {
    const root = hostRef.current?.querySelector<SVGSVGElement>('#hipot-status');
    if (!root) return;

    root.setAttribute('data-state', state);
    root.setAttribute('data-conn', data.connection);
    root.setAttribute('data-hv', hvAllowed(data) ? 'on' : 'off');

    for (const [field, value] of Object.entries(fields)) {
      const node = root.querySelector<SVGTextElement>(`[data-field="${field}"]`);
      if (node && node.textContent !== value) node.textContent = value;
    }
  }, [state, fields, data]);

  const label = `Hypot ${data.model}: ${CONNECTION_LABEL[data.connection] ?? 'sin dato'}, ${
    state === 'offline' ? 'sin conexión' : STATE_LABEL[data.test_state] ?? 'sin dato'
  }${hvAllowed(data) ? ', alta tensión presente' : ''}`;

  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      style={{ width: '100%' }}
      role={onOpenDetail ? 'button' : undefined}
      tabIndex={onOpenDetail ? 0 : undefined}
      onClick={onOpenDetail}
      onKeyDown={onOpenDetail ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetail();
        }
      } : undefined}
    >
      <div
        ref={hostRef}
        // SVG fijo y versionado; los datos entran por data-field.
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
      <span
        aria-live="polite"
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          padding: 0,
          margin: -1,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        {label}
      </span>
    </motion.div>
  );
}

export default HipotStatus;
