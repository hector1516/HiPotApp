import { useCallback, useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useDevices } from '../hooks/useDevices';

type MappingSource = 'PLC_Q' | 'PLC_I' | 'PLC_AI' | 'HIPOT_FIELD' | 'CONFIG';

export type VariableMapping = {
  id: number;
  app_key: string;
  device: string | null;
  label: string | null;
  description: string | null;
  required: boolean | number | null;
  source_type: string | null;
  plc_address: string | null;
  data_type: string | null;
  hipot_field: string | null;
  direction: string | null;
  unit: string | null;
  enabled: boolean | number | null;
  updated_at: string | null;
  updated_by: string | null;
};

type MapState = 'ok' | 'bad' | 'warn' | 'idle';

type Resolved = {
  value: string;
  state: MapState;
  stateText: string;
  linked: boolean;
};

const SOURCE_TYPES: { value: MappingSource; label: string }[] = [
  { value: 'PLC_Q', label: 'PLC · Salida (Q)' },
  { value: 'PLC_I', label: 'PLC · Entrada (I)' },
  { value: 'PLC_AI', label: 'PLC · Analógica' },
  { value: 'HIPOT_FIELD', label: 'Hipot · Campo' },
  { value: 'CONFIG', label: 'Hipot · Config' },
];

const ANALOG_KEYS = ['IA1', 'IA2', 'IA3', 'IA4'];
const HIPOT_CONFIG_FIELDS = ['connected', 'port', 'baud'];

function truthy(v: unknown): boolean {
  return v === true || v === 1 || v === '1';
}

function rowEnabled(row: VariableMapping): boolean {
  const value: unknown = row.enabled;
  return !(value === false || value === 0 || value === '0' || value === 'false');
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function fmtUnit(value: number, unit: string | null): string {
  return unit ? `${fmtNum(value)} ${unit}` : fmtNum(value);
}

function sourceOf(row: VariableMapping): string {
  return String(row.source_type ?? '').toUpperCase();
}

function isPlcSource(source: string): boolean {
  return source === 'PLC_Q' || source === 'PLC_I' || source === 'PLC_AI';
}

function sourceLabel(source: string): string {
  return SOURCE_TYPES.find(t => t.value === source)?.label ?? source;
}

function resolveRow(
  row: VariableMapping,
  plc: any,
  hipot: any,
  hipotLive: any,
): Resolved {
  const source = sourceOf(row);
  const address = String(row.plc_address ?? '').trim();
  const field = String(row.hipot_field ?? '').trim();
  const plcConnected = plc?.connected === true;

  if (source === 'PLC_Q' || source === 'PLC_I') {
    if (!address) return { value: '—', state: 'bad', stateText: 'Sin dirección', linked: false };
    if (!plcConnected) return { value: '—', state: 'bad', stateText: 'PLC sin conexión', linked: true };
    const bucket = source === 'PLC_Q' ? plc?.outputs : plc?.inputs;
    if (!bucket || !Object.prototype.hasOwnProperty.call(bucket, address)) {
      return { value: '—', state: 'bad', stateText: 'Sin lectura', linked: true };
    }
    return { value: bucket[address] ? '1' : '0', state: 'ok', stateText: 'En línea', linked: true };
  }

  if (source === 'PLC_AI') {
    const key = String(row.app_key ?? '').trim().toUpperCase();
    const linked = !!address || ANALOG_KEYS.includes(key);
    if (!plcConnected) return { value: '—', state: 'bad', stateText: 'PLC sin conexión', linked };
    const calibrated = plc?.analog_calibrated?.[key] === true;
    const analogValue = plc?.analog?.[key];
    if (calibrated && typeof analogValue === 'number' && Number.isFinite(analogValue)) {
      return { value: fmtUnit(analogValue, row.unit), state: 'ok', stateText: 'Calibrada', linked };
    }
    const idx = ANALOG_KEYS.indexOf(key);
    const rawValue = idx >= 0 && Array.isArray(plc?.raw_analog) ? plc.raw_analog[idx] : undefined;
    if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
      return { value: `RAW ${rawValue}`, state: 'warn', stateText: 'Sin calibrar', linked };
    }
    return { value: '—', state: 'bad', stateText: 'Sin lectura', linked };
  }

  if (source === 'HIPOT_FIELD' || source === 'CONFIG') {
    if (!field) return { value: '—', state: 'bad', stateText: 'Sin campo', linked: false };
    const fieldKey = field.toLowerCase();
    const fromConfig = source === 'CONFIG' || HIPOT_CONFIG_FIELDS.includes(fieldKey);
    const rawValue = fromConfig
      ? (hipot?.[field] ?? hipot?.[fieldKey])
      : (hipotLive?.[field] ?? hipotLive?.[fieldKey]);

    if (fieldKey === 'connected') {
      const connected = rawValue === true;
      return {
        value: connected ? 'Sí' : 'NO',
        state: connected ? 'ok' : 'bad',
        stateText: connected ? 'Conectado' : 'Sin conexión',
        linked: true,
      };
    }
    if (rawValue === null || rawValue === undefined || rawValue === '') {
      return { value: '—', state: 'bad', stateText: 'Sin lectura', linked: true };
    }
    if (typeof rawValue === 'boolean') {
      return { value: rawValue ? '1' : '0', state: 'ok', stateText: 'Disponible', linked: true };
    }
    if (typeof rawValue === 'number') {
      if (!Number.isFinite(rawValue)) return { value: '—', state: 'bad', stateText: 'Sin lectura', linked: true };
      return { value: fmtUnit(rawValue, row.unit), state: 'ok', stateText: 'En línea', linked: true };
    }
    return { value: String(rawValue), state: 'ok', stateText: 'En línea', linked: true };
  }

  return { value: '—', state: 'idle', stateText: 'Sin origen', linked: false };
}

function StatePill({ state, text }: { state: MapState; text: string }) {
  const cls = state === 'ok' ? 'on' : state === 'bad' ? 'off' : state === 'warn' ? 'warn' : '';
  return <span className={`pill ${cls}`} style={{ fontSize: 10 }}>{text}</span>;
}

export function AppVariableMap({
  editable = false,
  compact = false,
  adminBatch,
}: {
  editable?: boolean;
  compact?: boolean;
  adminBatch?: string;
}) {
  const devices = useDevices();
  const plc = devices.data.plc;
  const hipot = devices.data.hipot;
  const hipotLive = devices.data.hipot_live;
  const [rows, setRows] = useState<VariableMapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [okMsg, setOkMsg] = useState(false);

  const load = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    try {
      const list = await invoke<VariableMapping[]>('variable_mappings_get');
      setRows(Array.isArray(list) ? list : []);
      setMsg('');
      return true;
    } catch (e: any) {
      setRows([]);
      setMsg(`No se pudo cargar el mapeo: ${String(e?.message ?? e)}`);
      setOkMsg(false);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resolved = useMemo(
    () => rows.map(row => ({ row, info: resolveRow(row, plc, hipot, hipotLive) })),
    [rows, plc, hipot, hipotLive],
  );

  const stats = useMemo(() => {
    let linked = 0;
    let missing = 0;
    for (const { row, info } of resolved) {
      const enabled = rowEnabled(row);
      if (info.linked && enabled) linked++;
      if (truthy(row.required) && (!info.linked || !enabled)) missing++;
    }
    return { total: resolved.length, linked, missing };
  }, [resolved]);

  const patch = (id: number, key: keyof VariableMapping, value: string) => {
    setRows(prev => prev.map(row => (row.id === id ? { ...row, [key]: value } : row)));
    setOkMsg(false);
  };

  const save = async () => {
    setSaving(true);
    setMsg('');
    try {
      const result = await invoke<string>('variable_mappings_save', {
        items: rows,
        user: (adminBatch || 'ADMIN').toUpperCase(),
      });
      const partial = result.startsWith('warning:');
      if (result !== 'saved' && !partial) throw new Error(result);
      const reloaded = await load();
      if (reloaded) {
        setMsg(partial ? result : 'Mapeo guardado');
        setOkMsg(!partial);
      }
    } catch (e: any) {
      setMsg(`No se guardó: ${String(e?.message ?? e)}`);
      setOkMsg(false);
    } finally {
      setSaving(false);
    }
  };

  const cellPad = compact ? '6px 8px' : undefined;

  return (
    <div className={compact ? 'var-map var-map-compact' : 'var-map'} style={{ minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="pill" style={{ fontSize: 11 }}>Total {stats.total}</span>
          <span className="pill on" style={{ fontSize: 11 }}>Enlazadas {stats.linked}</span>
          <span className={`pill ${stats.missing > 0 ? 'off' : 'on'}`} style={{ fontSize: 11 }}>
            Faltantes {stats.missing}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="btn sm" onClick={load} disabled={loading || saving}>
            {loading ? 'Cargando…' : 'Actualizar'}
          </button>
          {editable && (
            <button className="btn sm primary" onClick={save} disabled={saving || loading}>
              {saving ? 'Guardando…' : 'Guardar mapeo'}
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div
          className="alert"
          style={{
            marginBottom: 8,
            fontSize: 12,
            background: okMsg ? 'var(--ok-bg)' : undefined,
            borderColor: okMsg ? 'var(--ok-line)' : undefined,
            color: okMsg ? 'var(--ok)' : undefined,
          }}
        >
          {msg}
        </div>
      )}

      <div style={{ overflow: 'auto' }}>
        <table className="grid" style={{ minWidth: compact ? 620 : 720, fontSize: compact ? 12 : undefined }}>
          <thead>
            <tr>
              <th>Variable</th>
              <th>Dispositivo</th>
              <th>Origen</th>
              <th>Tipo</th>
              <th>Valor</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {resolved.map(({ row, info }) => {
              const source = sourceOf(row);
              const address = String(row.plc_address ?? '').trim();
              const field = String(row.hipot_field ?? '').trim();
              return (
                <tr key={row.id}>
                  <td style={{ padding: cellPad }}>
                    <b>{row.label || row.app_key}</b>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--muted)' }} title={row.description ?? undefined}>
                      {row.app_key}
                    </div>
                  </td>
                  <td style={{ padding: cellPad }}>
                    <span className="pill" style={{ fontSize: 10 }}>{row.device || '—'}</span>
                  </td>
                  <td style={{ padding: cellPad }}>
                    {editable ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 170 }}>
                        <select
                          className="input sm"
                          value={source}
                          onChange={e => patch(row.id, 'source_type', e.target.value)}
                          style={{ height: 32, fontSize: 12 }}
                        >
                          {SOURCE_TYPES.map(t => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                          {!SOURCE_TYPES.some(t => t.value === source) && source && (
                            <option value={source}>{source}</option>
                          )}
                        </select>
                        {isPlcSource(source) ? (
                          <input
                            className="input sm"
                            value={row.plc_address ?? ''}
                            onChange={e => patch(row.id, 'plc_address', e.target.value.toUpperCase())}
                            placeholder={source === 'PLC_AI' ? 'IW100' : 'Q0.0 / I0.0'}
                            style={{ height: 32, fontSize: 12 }}
                          />
                        ) : (
                          <input
                            className="input sm"
                            value={row.hipot_field ?? ''}
                            onChange={e => patch(row.id, 'hipot_field', e.target.value)}
                            placeholder="voltage / port / baud"
                            style={{ height: 32, fontSize: 12 }}
                          />
                        )}
                      </div>
                    ) : (
                      <>
                        <b style={{ fontSize: 11 }}>{sourceLabel(source) || '—'}</b>
                        <div className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>
                          {isPlcSource(source) ? (address || row.app_key) : (field || '—')}
                        </div>
                      </>
                    )}
                  </td>
                  <td style={{ padding: cellPad }}>
                    {editable ? (
                      <input
                        className="input sm"
                        value={row.data_type ?? ''}
                        onChange={e => patch(row.id, 'data_type', e.target.value.toUpperCase())}
                        placeholder="BYTE / INT / BOOL"
                        style={{ height: 32, fontSize: 12, minWidth: 90 }}
                      />
                    ) : (
                      <span className="pill" style={{ fontSize: 10 }}>{row.data_type || '—'}</span>
                    )}
                  </td>
                  <td style={{ padding: cellPad }}>
                    <span className="mono" style={{ fontWeight: 700 }}>{info.value}</span>
                  </td>
                  <td style={{ padding: cellPad }}>
                    {rowEnabled(row)
                      ? <StatePill state={info.state} text={info.stateText} />
                      : <StatePill state="bad" text="Deshabilitada" />}
                    {truthy(row.required) && !rowEnabled(row) && (
                      <div style={{ fontSize: 10, color: 'var(--bad)', marginTop: 2 }}>Obligatoria deshabilitada</div>
                    )}
                  </td>
                </tr>
              );
            })}
            {!resolved.length && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                  {loading ? 'Cargando mapeo…' : 'Sin mapeo configurado.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
