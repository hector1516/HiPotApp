import type { DeviceKey, DeviceReading, DeviceBreakdownRow } from './DeviceCard';
import DeviceGrid from './DeviceGrid';

const DEVICE_META: Record<Exclude<DeviceKey, 'TOTAL'>, { label: string; output: string }> = {
  FAN: { label: 'FAN', output: 'Q0.5' },
  LIGHT: { label: 'LIGHT', output: 'Q0.6' },
  FRAME: { label: 'FRAME', output: 'Q0.7' },
  DOOR: { label: 'DOOR', output: 'Q1.0' },
  DRAIN: { label: 'DRAIN', output: 'Q1.1' },
  DEFROST: { label: 'DEFROST', output: 'Q2.0' },
};

export type DeviceCardValues = Record<string, number | undefined>;
export type DeviceCardLimits = Record<string, { min: number; max: number }>;
export type DeviceLastResult = { value: number | null; at: string };

function stateFor(
  value: number | null,
  min: number | null,
  max: number | null,
  opts: { enabled: boolean; connected: boolean; testing: boolean; hasLast: boolean },
): DeviceReading['state'] {
  if (!opts.enabled) return 'disabled';
  if (!opts.connected) return 'offline';
  if (opts.testing) return 'testing';
  if (value === null) return opts.hasLast ? 'unknown' : 'idle';
  if (min !== null && value < min) return 'fail';
  if (max !== null && value > max) return 'fail';
  return 'pass';
}

export function buildDeviceReadings({
  values,
  limits,
  components,
  plcConnected,
  phase,
  active,
  remaining,
  seconds,
  lastResults,
}: {
  values: DeviceCardValues;
  limits: DeviceCardLimits;
  components?: { name: string; enabled?: boolean }[] | null;
  plcConnected: boolean;
  phase?: string;
  active?: string | null;
  remaining?: number | null;
  seconds?: number;
  lastResults?: Record<string, DeviceLastResult>;
}): DeviceReading[] {
  const known = new Map<string, boolean>();
  for (const c of components ?? []) known.set(String(c.name).toUpperCase(), c.enabled !== false);

  const rows: DeviceReading[] = [];
  for (const key of Object.keys(DEVICE_META) as Exclude<DeviceKey, 'TOTAL'>[]) {
    const meta = DEVICE_META[key];
    const lim = limits[key];
    const rawValue = values[key];
    const value = typeof rawValue === 'number' && Number.isFinite(rawValue) ? rawValue : null;
    const last = lastResults?.[key];
    const enabled = known.size ? (known.get(key) ?? false) : true;
    const testing = active === key || (phase === 'PLC_RUNNING' && value !== null);
    const state = stateFor(value, lim?.min ?? null, lim?.max ?? null, {
      enabled,
      connected: plcConnected,
      testing,
      hasLast: Boolean(last),
    });
    rows.push({
      key,
      label: meta.label,
      plc_output: meta.output,
      range_min: lim?.min ?? null,
      range_max: lim?.max ?? null,
      unit: 'A',
      value,
      raw: null,
      state,
      seconds: seconds ?? 0,
      remaining: testing && remaining != null ? remaining : null,
      last_value: last?.value ?? null,
      last_at: last?.at ?? null,
      pass: state === 'pass' ? true : state === 'fail' ? false : null,
      enabled,
    });
  }

  const breakdown: DeviceBreakdownRow[] = rows
    .filter(r => r.value !== null)
    .map(r => ({ key: r.key, label: r.label, value: r.value }));
  const total = breakdown.length ? breakdown.reduce((sum, r) => sum + (r.value ?? 0), 0) : null;
  const totalMin = rows.reduce((sum, r) => sum + (r.range_min ?? 0), 0);
  const totalMax = rows.reduce((sum, r) => sum + (r.range_max ?? 0), 0);

  rows.push({
    key: 'TOTAL',
    label: 'TOTAL',
    plc_output: '',
    range_min: totalMin > 0 ? totalMin : null,
    range_max: totalMax > 0 ? totalMax : null,
    unit: 'A',
    value: total,
    raw: null,
    state: stateFor(total, totalMin > 0 ? totalMin : null, totalMax > 0 ? totalMax : null, {
      enabled: true,
      connected: plcConnected,
      testing: phase === 'PLC_RUNNING' && total !== null,
      hasLast: false,
    }),
    seconds: seconds ?? 0,
    remaining: null,
    last_value: null,
    last_at: null,
    pass: null,
    enabled: true,
    breakdown: breakdown.slice(0, 6),
  });

  return rows;
}

export function DeviceCards(props: Parameters<typeof buildDeviceReadings>[0] & {
  className?: string;
  onOpenDetail?: (key: DeviceKey) => void;
}) {
  const rows = buildDeviceReadings(props);
  return <DeviceGrid devices={rows} onOpenDetail={props.onOpenDetail} className={props.className} />;
}

export default DeviceCards;
