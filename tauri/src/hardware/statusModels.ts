import type {
  OutputQ,
  PlcConnection,
  PlcStatusData,
} from '../components/instruments/PlcStatus';
import type {
  HipotStatusData,
  HipotStepType,
  HipotTestState,
} from '../components/instruments/HipotStatus';

type AnyRecord = Record<string, any>;

function record(value: unknown): AnyRecord {
  return value && typeof value === 'object' ? (value as AnyRecord) : {};
}

function finite(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function plcConnection(source: AnyRecord, enabled: boolean): PlcConnection {
  const connected = source.connected === true;
  const error = text(source.error);
  if (!enabled) return 'offline';
  if (connected) return 'online';
  if (error) return 'error';
  return 'offline';
}

/** Convierte el snapshot DB100 en el contrato del panel PLC. */
export function mapPlcStatus(
  plcValue: unknown,
  configValue: unknown,
  snapshotTimestamp?: string | null,
): PlcStatusData {
  const plc = record(plcValue);
  const config = record(configValue);
  const enabled =
    typeof plc.enabled === 'boolean'
      ? plc.enabled
      : config.plc_enabled === '1' || config.plc_enabled === true;
  const connected = plc.connected === true;

  const outputs: Partial<Record<OutputQ, boolean>> = {};
  const rawOutputs = record(plc.outputs);
  if (connected) {
    for (const [name, value] of Object.entries(rawOutputs)) {
      const q = name.toLowerCase();
      if (/^q[01]\.[0-7]$/.test(q) && typeof value === 'boolean') {
        outputs[q as OutputQ] = value;
      }
    }
  }

  const ip = text(plc.ip) ?? text(config.plc_ip) ?? '—';
  const rack = finite(plc.rack) ?? finite(config.plc_rack);
  const slot = finite(plc.slot) ?? finite(config.plc_slot);

  return {
    // La conexión y las salidas son reales (DB100). CPU, LEDs, ciclo y
    // diagnóstico requieren SZL y no se inventan: quedan N/D hasta integrarlo.
    connection: plcConnection(plc, enabled),
    latency_ms: null,
    cpu_mode: 'UNKNOWN',
    led_run: 'unknown',
    led_error: 'unknown',
    led_maint: 'unknown',
    cycle_time_ms: null,
    cycle_time_min_ms: null,
    cycle_time_max_ms: null,
    cycle_count: null,
    diag_count: null,
    diag_last_code: null,
    diag_last_text: null,
    diag_severity: null,
    model: 'S7-1200',
    firmware: null,
    serial: null,
    ip,
    rack,
    slot,
    last_update: text(snapshotTimestamp),
    data_source: 'DB100',
    outputs: Object.keys(outputs).length ? outputs : undefined,
  };
}

function hipotState(status: string, connected: boolean, hasLive: boolean): HipotTestState {
  if (!connected) return 'UNKNOWN';
  if (status === 'PASS') return 'PASS';
  if (status.includes('ABORT')) return 'ABORT';
  if (status.includes('RAMP')) return 'RAMP';
  if (status.includes('DWELL')) return 'DWELL';
  if (status.includes('DELAY')) return 'DELAY';
  if (
    status.includes('FAIL') ||
    status.includes('HI-LMT') ||
    status.includes('LO-LMT') ||
    status.includes('OTP') ||
    status.includes('CONT-F') ||
    status.includes('OUT-ERROR') ||
    status === 'ERROR'
  ) {
    return 'FAIL';
  }
  return hasLive ? 'READY' : 'IDLE';
}

function hipotStepType(live: AnyRecord): HipotStepType {
  const type = String(live.test_type ?? '').toUpperCase();
  if (type === 'ACW' || type === 'DCW' || type === 'CONT') return type;
  return null;
}

/** Convierte el snapshot serial del Hipot en el contrato del panel. */
export function mapHipotStatus(
  hipotValue: unknown,
  liveValue: unknown,
  snapshotTimestamp?: string | null,
  testRunning = false,
  phase?: string,
): HipotStatusData {
  const hipot = record(hipotValue);
  const live = record(liveValue);
  const connected = hipot.connected === true;
  const hasLive = Object.keys(live).length > 0;
  const running = testRunning || phase === 'HIPOT_RUNNING';
  const status = String(live.status ?? '').trim().toUpperCase();

  let testState = hipotState(status, connected, hasLive);
  // Evita mostrar un PASS/FAIL/READY viejo en los primeros ms de un ciclo.
  if (running && ['PASS', 'FAIL', 'ABORT', 'READY', 'IDLE'].includes(testState)) {
    testState = 'UNKNOWN';
  }

  const stepType = hipotStepType(live);
  const voltage = finite(live.voltage);
  const current = finite(live.current);
  const duration = finite(live.duration);
  const stepNumber = finite(live.step);
  const active = testState === 'RAMP' || testState === 'DWELL' || testState === 'DELAY';

  return {
    connection: connected ? 'online' : 'offline',
    port: text(hipot.port),
    baud: finite(hipot.baud) ?? 38400,
    latency_ms: null,
    model: '3865',
    serial: text(hipot.serial),
    firmware: text(hipot.firmware),
    calibration_date: text(hipot.calibration_date),
    test_state: testState,
    step_type: stepType,
    step_number: stepNumber === null ? null : Math.trunc(stepNumber),
    voltage_kv: voltage === null ? null : voltage / 1000,
    current_ma: current === null ? null : current,
    current_ua: null,
    time_s: duration,
    hv_present: connected && active,
    last_status_text: text(live.status),
    diag_code: testState === 'FAIL' || testState === 'ABORT' ? text(live.status) : null,
    last_update: text(snapshotTimestamp),
    data_source: hasLive ? 'serial' : 'none',
  };
}
