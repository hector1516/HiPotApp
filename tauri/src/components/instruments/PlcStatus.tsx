/**
 * PlcStatus — tarjeta de estatus del SIMATIC S7-1200 para HiPotApp.
 *
 * No contiene lógica de PLC: recibe datos ya leídos por Rust/Tauri y los pinta.
 * El SVG maestro (plc-status.svg) es la única fuente de verdad visual: aquí solo
 * se cambian atributos en la raíz y textos con `data-field`, más las clases `.on`
 * de las salidas activas.
 *
 * Requiere Vite (o equivalente) para importar el SVG como texto:
 *   import svgMarkup from './plc-status.svg?raw';
 *
 * Framer Motion se usa para la entrada de la tarjeta; el LED y el bus se animan
 * por CSS dentro del SVG y respetan `prefers-reduced-motion`.
 */
import { useEffect, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import svgMarkup from './plc-status.svg?raw';

export type PlcConnection = 'online' | 'offline' | 'connecting' | 'error';
export type PlcCpuMode = 'RUN' | 'STOP' | 'STARTUP' | 'ERROR' | 'UNKNOWN';
export type LedState = 'on' | 'off' | 'blink' | 'unknown';
export type DiagSeverity = 'info' | 'warning' | 'error' | null;
export type PlcDataSource = 'DB100' | 'SZL' | 'cache' | 'none';

export type OutputQ =
  | 'q0.0' | 'q0.1' | 'q0.2' | 'q0.3' | 'q0.4' | 'q0.5' | 'q0.6' | 'q0.7'
  | 'q1.0' | 'q1.1' | 'q1.2' | 'q1.3' | 'q1.4' | 'q1.5' | 'q1.6' | 'q1.7'
  | 'q2.0' | 'q2.1' | 'q2.2' | 'q2.3' | 'q2.4' | 'q2.5' | 'q2.6' | 'q2.7';

export interface PlcStatusData {
  connection: PlcConnection;
  latency_ms: number | null;
  cpu_mode: PlcCpuMode;
  led_run: LedState;
  led_error: LedState;
  led_maint: LedState;
  cycle_time_ms: number | null;
  cycle_time_min_ms: number | null;
  cycle_time_max_ms: number | null;
  cycle_count: number | null;
  diag_count: number | null;
  diag_last_code: string | null;
  diag_last_text: string | null;
  diag_severity: DiagSeverity;
  model: string;
  firmware: string | null;
  serial: string | null;
  ip: string;
  rack: number | null;
  slot: number | null;
  last_update: string | null;
  data_source: PlcDataSource;
  /** Solo salidas con bit confirmado desde DB100. Lo ausente se dibuja apagado. */
  outputs?: Partial<Record<OutputQ, boolean>>;
}

export type PlcVisualState =
  | 'offline' | 'connecting' | 'run' | 'stop' | 'startup' | 'error' | 'maintenance' | 'unknown';

export interface PlcStatusProps {
  data: PlcStatusData;
  /** Abre el detalle de diagnóstico (clic o Enter sobre el PLC). */
  onOpenDetail?: () => void;
  className?: string;
}

const NBSP_THIN = '\u2009';

/** Cifras con separador de miles por espacio: 1 284 930. */
function formatCount(value: number | null): string {
  if (value === null || Number.isNaN(value)) return 'N/D';
  const sign = value < 0 ? '-' : '';
  return sign + String(Math.abs(Math.trunc(value))).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP_THIN);
}

function formatMs(value: number | null, digits = 1): string | null {
  if (value === null || Number.isNaN(value)) return null;
  return `${value.toFixed(digits)} ms`;
}

function formatRange(min: number | null, max: number | null): string {
  const a = formatMs(min);
  const b = formatMs(max);
  if (a === null || b === null) return '—';
  return `${a}–${b}`;
}

/**
 * Estado visual: nunca devuelve `run` si falta el dato de CPU.
 * El orden replica plc-status-motion.md.
 */
export function deriveVisualState(data: PlcStatusData): PlcVisualState {
  const errorOn = data.led_error === 'on' || data.led_error === 'blink';
  const maintOn = data.led_maint === 'on' || data.led_maint === 'blink';

  if (data.connection === 'offline') return 'offline';
  if (data.connection === 'connecting') return 'connecting';
  if (data.connection === 'error') return 'error';

  if (data.cpu_mode === 'RUN') {
    if (errorOn || data.diag_severity === 'error') return 'error';
    if (maintOn) return 'maintenance';
    return 'run';
  }
  if (data.cpu_mode === 'STARTUP') return 'startup';
  if (data.cpu_mode === 'ERROR') return 'error';
  if (data.cpu_mode === 'STOP') return errorOn ? 'error' : 'stop';
  if (data.cpu_mode === 'UNKNOWN' && maintOn) return 'maintenance';

  return 'unknown';
}

const CONNECTION_LABEL: Record<PlcConnection, string> = {
  online: 'EN LÍNEA',
  offline: 'SIN CONEXIÓN',
  connecting: 'CONECTANDO',
  error: 'ERROR DE ENLACE',
};

function buildFields(d: PlcStatusData): Record<string, string> {
  const maintState =
    d.led_maint === 'on' || d.led_maint === 'blink' ? 'MANTENIMIENTO' : null;

  const baseDiag =
    d.diag_last_text ??
    d.diag_last_code ??
    (d.diag_count === 0 ? 'SIN EVENTOS' : null);

  return {
    model: d.model || 'N/D',
    role: 'DB100 · PLC puente',
    'connection-text': CONNECTION_LABEL[d.connection] ?? 'SIN DATO',
    mode: d.cpu_mode === 'UNKNOWN' ? 'N/D' : d.cpu_mode,
    cycle: formatMs(d.cycle_time_ms) ?? 'N/D',
    'cycle-range': formatRange(d.cycle_time_min_ms, d.cycle_time_max_ms),
    'diag-text': baseDiag ?? maintState ?? 'N/D',
    'diag-code': d.diag_last_code ?? '—',
    count: formatCount(d.cycle_count),
    'diag-count':
      d.diag_count === null ? '—' : `${formatCount(d.diag_count)} ${d.diag_count === 1 ? 'falla' : 'fallas'}`,
    'ip-rack-slot': `IP ${d.ip} · RACK ${d.rack ?? '—'} · SLOT ${d.slot ?? '—'}`,
    'last-update': d.last_update ? `ACT ${d.last_update}` : 'ACT —',
    'firmware-serial': `FW ${d.firmware ?? '—'} · SN ${d.serial ?? '—'}`,
    'latency-source':
      d.data_source === 'none'
        ? `LAT ${d.latency_ms === null ? '—' : `${d.latency_ms} ms`}`
        : `LAT ${d.latency_ms === null ? '—' : `${d.latency_ms} ms`} · ${d.data_source}`,
  };
}

export function PlcStatus({ data, onOpenDetail, className }: PlcStatusProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const state = deriveVisualState(data);
  const fields = useMemo(() => buildFields(data), [data]);
  const outputs = data.outputs;

  useEffect(() => {
    const root = hostRef.current?.querySelector<SVGSVGElement>('#plc-status');
    if (!root) return;

    root.setAttribute('data-state', state);
    root.setAttribute('data-diag', data.diag_severity ?? 'none');
    root.setAttribute(
      'data-maint',
      data.led_maint === 'on' ? 'on' : data.led_maint === 'blink' ? 'blink' : 'off'
    );

    for (const [field, value] of Object.entries(fields)) {
      const node = root.querySelector<SVGTextElement>(`[data-field="${field}"]`);
      if (node && node.textContent !== value) node.textContent = value;
    }

    root.querySelectorAll<SVGRectElement>('rect.dq-led').forEach((led) => {
      const key = led.getAttribute('data-q') as OutputQ | null;
      led.classList.toggle('on', Boolean(key && outputs?.[key]));
    });
  }, [state, fields, outputs, data.diag_severity, data.led_maint]);

  const label = `Estatus PLC ${data.model}: ${CONNECTION_LABEL[data.connection] ?? 'sin dato'}, CPU ${
    data.cpu_mode === 'UNKNOWN' ? 'sin dato' : data.cpu_mode
  }`;

  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      style={{ width: '100%' }}
    >
      <div
        ref={hostRef}
        onClick={onOpenDetail}
        role={onOpenDetail ? 'button' : undefined}
        tabIndex={onOpenDetail ? 0 : undefined}
        onKeyDown={onOpenDetail ? (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenDetail();
          }
        } : undefined}
        style={{ cursor: onOpenDetail ? 'pointer' : 'default' }}
        // El SVG es contenido fijo y versionado; los datos entran por data-field.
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

export default PlcStatus;
