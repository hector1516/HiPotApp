/**
 * DeviceCard — base de las 7 tarjetas de consumo de HiPotApp.
 *
 * Cada tarjeta es un SVG propio (una instancia por dispositivo, IDs únicos).
 * Este archivo no inventa lecturas: sin dato escribe "N/D" o "—".
 * Los wrappers FanCard, LightCard, FrameCard, DoorCard, DrainCard, DefrostCard
 * y TotalCard fijan el SVG y el tipo de dispositivo.
 */
import { useEffect, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export type DeviceKey = 'FAN' | 'LIGHT' | 'FRAME' | 'DOOR' | 'DRAIN' | 'DEFROST' | 'TOTAL';
export type DeviceState = 'offline' | 'idle' | 'testing' | 'pass' | 'fail' | 'disabled' | 'unknown';

export interface DeviceBreakdownRow {
  key: string;
  label: string;
  value: number | null;
}

export interface DeviceReading {
  key: DeviceKey;
  label: string;
  plc_output: string;
  range_min: number | null;
  range_max: number | null;
  unit: 'A';
  value: number | null;
  raw: number | null;
  state: DeviceState;
  seconds: number;
  remaining: number | null;
  last_value: number | null;
  last_at: string | null;
  pass: boolean | null;
  enabled: boolean;
  /** Solo TOTAL: componentes que suman al valor. */
  breakdown?: DeviceBreakdownRow[];
}

export interface DeviceCardProps<T = DeviceReading> {
  data: T;
  className?: string;
  onOpenDetail?: () => void;
}

export const RING_CIRCUMFERENCE = 816.8;

const DEVICE_STATE_TEXT: Record<Exclude<DeviceState, 'testing' | 'idle'>, string> = {
  offline: 'SIN LECTURA',
  pass: 'PASS',
  fail: 'FALLO',
  disabled: 'DESHABILITADO',
  unknown: 'SIN LECTURA',
};

export function visualState(d: DeviceReading): DeviceState {
  return d.enabled === false ? 'disabled' : d.state;
}

function stateText(d: DeviceReading, state: DeviceState): string {
  if (state === 'testing') return d.key === 'TOTAL' ? 'MIDIENDO' : 'PROBANDO';
  if (state === 'idle') return d.key === 'TOTAL' ? 'EN ESPERA' : 'APAGADO';
  return DEVICE_STATE_TEXT[state as Exclude<DeviceState, 'testing' | 'idle'>] ?? 'SIN LECTURA';
}

function n2(v: number | null): string | null {
  return v === null || Number.isNaN(v) ? null : v.toFixed(2);
}

function rangeText(d: DeviceReading): string {
  const min = n2(d.range_min);
  const max = n2(d.range_max);
  return min && max ? `RANGO ${min}–${max} ${d.unit}` : 'RANGO —';
}

function lastText(d: DeviceReading): string {
  const v = n2(d.last_value);
  const at = d.last_at ?? '—';
  return v ? `ÚLTIMO ${v} ${d.unit} · ${at}` : `ÚLTIMO — · ${at}`;
}

function cause(d: DeviceReading): [string, string] {
  const v = d.value;
  if (v === null || Number.isNaN(v)) return ['FUERA DE RANGO', 'SIN CAUSA REPORTADA'];
  if (d.range_max !== null && v > d.range_max) return ['SOBRE EL RANGO', `MÁX ${d.range_max.toFixed(2)} ${d.unit}`];
  if (d.range_min !== null && v < d.range_min) return ['BAJO EL RANGO', `MÍN ${d.range_min.toFixed(2)} ${d.unit}`];
  return ['FUERA DE RANGO', 'SIN CAUSA REPORTADA'];
}

/** Corta un mensaje en dos líneas de 24 caracteres sin partir palabras. */
function wrap2(text: string): [string, string] {
  if (text.length <= 26) return [text, ''];
  const words = text.split(' ');
  let line = '';
  const lines: string[] = [];
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 26 && line) {
      lines.push(line);
      line = w;
      if (lines.length === 2) break;
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (lines.length < 2 && line) lines.push(line);
  return [lines[0] ?? '', lines[1] ?? ''];
}

function messageLines(d: DeviceReading, state: DeviceState): [string, string] {
  if (state === 'disabled') return ['DESHABILITADO', 'ACTIVAR EN RECETA'];
  if (state === 'offline' || state === 'unknown') return ['SIN LECTURA', 'SIN DATOS DEL PLC'];
  if (state === 'idle') return ['SIN ENERGÍA', 'SALIDA APAGADA'];
  if (state === 'testing') {
    return d.key === 'TOTAL'
      ? ['SUMA DE ACTIVOS', 'COMPONENTES ACTIVOS']
      : wrap2(`SALIDA ${d.plc_output} ENERGIZADA`);
  }
  if (state === 'pass') return ['DENTRO DE RANGO', 'PRUEBA APROBADA'];
  return cause(d);
}

function ringOffset(d: DeviceReading, state: DeviceState): number {
  if (state === 'pass' || state === 'fail') return 0;
  if (state !== 'testing') return RING_CIRCUMFERENCE;
  const remaining = d.remaining;
  if (remaining === null || !d.seconds) return RING_CIRCUMFERENCE;
  const frac = Math.min(1, Math.max(0, remaining / d.seconds));
  return RING_CIRCUMFERENCE * (1 - frac);
}

function buildFields(d: DeviceReading, state: DeviceState): Record<string, string> {
  const live = state === 'testing';
  const numeric = n2(state === 'fail' ? d.value : d.value);
  const remaining = live && d.remaining !== null ? `${d.remaining.toFixed(1)} s` : '—';
  const [msg, msg2] = messageLines(d, state);

  return {
    label: d.label,
    out: d.key === 'TOTAL' ? 'SIN SALIDA' : d.plc_output,
    'state-text': stateText(d, state),
    value: numeric ?? 'N/D',
    remaining,
    range: rangeText(d),
    last: lastText(d),
    duration: d.seconds > 0 ? `DURACIÓN ${d.seconds} s` : 'DURACIÓN —',
    msg,
    msg2,
  };
}

interface BaseProps extends DeviceCardProps {
  deviceKey: DeviceKey;
  markup: string;
}

export function DeviceCardBase({ deviceKey, markup, data, className, onOpenDetail }: BaseProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const state = visualState(data);
  const fields = useMemo(() => buildFields(data, state), [data, state]);

  useEffect(() => {
    const root = hostRef.current?.querySelector<SVGSVGElement>(`#card-${deviceKey.toLowerCase()}`);
    if (!root) return;

    root.setAttribute('data-state', state);
    root.setAttribute('data-energized', state === 'testing' ? 'on' : 'off');

    for (const [field, value] of Object.entries(fields)) {
      const node = root.querySelector<SVGTextElement>(`[data-field="${field}"]`);
      if (node && node.textContent !== value) node.textContent = value;
    }

    const ring = root.querySelector<SVGCircleElement>(`#${deviceKey.toLowerCase()}-ring-fill`);
    if (ring) ring.style.strokeDashoffset = String(ringOffset(data, state));

    if (deviceKey === 'TOTAL') {
      const rows = (data.breakdown ?? []).slice(0, 6);
      rows.forEach((row, i) => {
        const g = root.querySelector<SVGGElement>(`#total-bd-${i + 1}`);
        if (!g) return;
        g.classList.toggle('on', row.value !== null);
        const label = root.querySelector(`#total-bd-${i + 1}-label`);
        const value = root.querySelector(`#total-bd-${i + 1}-value`);
        if (label) label.textContent = row.label;
        if (value) value.textContent = row.value === null ? '—' : `${row.value.toFixed(2)} A`;
      });
      for (let i = rows.length; i < 6; i++) {
        const g = root.querySelector<SVGGElement>(`#total-bd-${i + 1}`);
        if (g) g.classList.remove('on');
        const label = root.querySelector(`#total-bd-${i + 1}-label`);
        const value = root.querySelector(`#total-bd-${i + 1}-value`);
        if (label) label.textContent = '—';
        if (value) value.textContent = '—';
      }
    }
  }, [deviceKey, state, fields, data]);

  const label = `${data.label} ${data.plc_output}: ${stateText(data, state)}${
    data.value !== null ? `, ${data.value.toFixed(2)} amperes` : ', sin lectura'
  }`;

  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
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
      <div ref={hostRef} dangerouslySetInnerHTML={{ __html: markup }} />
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

export default DeviceCardBase;
