import { useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import '../debug.css';
import { PageHeader } from '../components/PageHeader';
import { SafetyNote } from '../components/SafetyNote';
import { askConfirm, notify } from '../components/Feedback';
import { useDevices } from '../hooks/useDevices';

type LogKind = 'info' | 'ok' | 'error' | 'warn';
type LogLine = { time: string; code: string; text: string; kind: LogKind };

type Recipe = {
  id?: number;
  name?: string;
  model?: string;
  type?: string;
  product?: string | null;
  voltage_levels?: string;
  components?: any[];
  totals?: any[];
  hipot_voltage?: number;
  hipot_current_max?: number;
  hipot_time?: number;
};

function now() {
  return new Date().toLocaleTimeString('es-MX', { hour12: false });
}

function pretty(value: any): string {
  if (value == null) return 'null';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function recipePayload(recipe: Recipe | null, model: string, voltage: string, current: string, time: string) {
  const components = recipe?.components?.length
    ? recipe.components
    : [{ name: 'FAN', voltage: '220', enabled: true, min: 0, max: 20, unit: 'A' }];
  const totals = recipe?.totals?.length
    ? recipe.totals
    : [{ voltage: '220', min: 0, max: 20 }];
  return {
    name: recipe?.name || `DEBUG ${model}`,
    model,
    type: recipe?.type || 'current_consumption',
    product: recipe?.product ?? null,
    voltageLevels: recipe?.voltage_levels || '110,120,220',
    components,
    totals,
    modifiedBy: 'DEBUG',
    hipotVoltage: Number(voltage),
    hipotCurrentMax: Number(current),
    hipotTime: Number(time),
    user: 'GODMODE',
  };
}

export function DebugScreen({
  onBack,
  recipe,
  hardwareReady = true,
}: {
  onBack: () => void;
  recipe: Recipe | null;
  hardwareReady?: boolean;
}) {
  const devices = useDevices();
  const [log, setLog] = useState<LogLine[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<string>('');
  const [model, setModel] = useState(recipe?.model || 'DEBUG-001');
  const [voltage, setVoltage] = useState(String(recipe?.hipot_voltage ?? 1500));
  const [current, setCurrent] = useState(String(recipe?.hipot_current_max ?? 5));
  const [time, setTime] = useState(String(recipe?.hipot_time ?? 10));
  const [raw, setRaw] = useState('*IDN?');
  const [recipeState, setRecipeState] = useState<Recipe | null>(recipe);
  const [suiteRunning, setSuiteRunning] = useState(false);
  const mounted = useRef(true);
  const busyRef = useRef(false);
  const preparedRef = useRef(false);
  const consoleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (recipe) {
      setRecipeState(recipe);
      setModel(recipe.model || 'DEBUG-001');
      setVoltage(String(recipe.hipot_voltage ?? 1500));
      setCurrent(String(recipe.hipot_current_max ?? 5));
      setTime(String(recipe.hipot_time ?? 10));
    }
  }, [recipe?.id]);
  useEffect(() => {
    const el = consoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);
  useEffect(() => {
    preparedRef.current = false;
  }, [voltage, current, time]);

  const estop = devices.data.estop;
  const snapshot = devices.data;
  const codeStyle = useMemo(() => ({ fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace' }), []);

  const add = (code: string, text: string, kind: LogKind = 'info') => {
    if (!mounted.current) return;
    setLog(prev => [...prev.slice(-240), { time: now(), code, text, kind }]);
  };

  const run = async (code: string, action: () => Promise<any>, label: string) => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(code);
    add(code, `→ ${label}`, 'info');
    try {
      const result = await action();
      const failed = result?.error || result?.ok === false;
      add(code, `${failed ? '✕' : '✓'} ${pretty(result)}`, failed ? 'error' : 'ok');
      if (mounted.current) setLast(code);
      void invoke('log_action', {
        level: failed ? 'WARN' : 'INFO',
        category: 'DEBUG',
        action: code,
        detail: label + ' · ' + pretty(result).slice(0, 1200),
        success: !failed,
      }).catch(() => {});
      return result;
    } catch (e: any) {
      const message = String(e?.message ?? e);
      add(code, `✕ ${message}`, 'error');
      if (mounted.current) setLast(code);
      void invoke('log_action', {
        level: 'ERROR',
        category: 'DEBUG',
        action: code,
        detail: label + ' · ' + message,
        success: false,
      }).catch(() => {});
      return null;
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(null);
    }
  };

  const cmd = (name: string, params?: any) => invoke<any>(name, params);

  const loadRecipe = async () => {
    const target = (model || recipe?.model || '').trim().toUpperCase();
    if (!target) throw new Error('Escribe un modelo para cargar.');
    const found = await cmd('get_recipe_by_model', { model: target });
    if (!found) throw new Error(`No existe la receta ${target}`);
    setRecipeState(found);
    setVoltage(String(found.hipot_voltage ?? 1500));
    setCurrent(String(found.hipot_current_max ?? 5));
    setTime(String(found.hipot_time ?? 10));
    return found;
  };

  const useCurrentRecipe = async () => {
    if (!recipeState) throw new Error('No hay receta cargada.');
    setVoltage(String(recipeState.hipot_voltage ?? 1500));
    setCurrent(String(recipeState.hipot_current_max ?? 5));
    setTime(String(recipeState.hipot_time ?? 10));
    return {
      code: 'DBG-RCP-02',
      model: recipeState.model,
      voltage: recipeState.hipot_voltage,
      current_max_ma: recipeState.hipot_current_max,
      time_s: recipeState.hipot_time,
    };
  };

  const createRecipe = async () => {
    const target = (model || `DEBUG-${Date.now()}`).trim().toUpperCase();
    const payload = recipePayload(recipeState, target, voltage, current, time);
    const id = await cmd('create_recipe', payload);
    if (Number(id) < 0) throw new Error('create_recipe devolvió -1');
    const created = await cmd('get_recipe_by_model', { model: target });
    if (created) setRecipeState(created);
    return { id, model: target };
  };

  const updateRecipe = async () => {
    if (!recipeState?.id) throw new Error('Primero carga una receta existente.');
    const payload = recipePayload(recipeState, recipeState.model || model, voltage, current, time);
    const result = await cmd('update_recipe', { id: recipeState.id, ...payload });
    if (String(result).startsWith('error')) throw new Error(String(result));
    return result;
  };

  const duplicateRecipe = async () => {
    if (!recipeState?.id) throw new Error('Primero carga una receta existente.');
    const newModel = `${(recipeState.model || model).toUpperCase()}-DBG`;
    const id = await cmd('duplicate_recipe', { id: recipeState.id, newModel, user: 'GODMODE' });
    if (Number(id) < 0) throw new Error('duplicate_recipe devolvió -1');
    return { id, newModel };
  };

  const deleteRecipe = async () => {
    if (!recipeState?.id) throw new Error('Primero carga una receta existente.');
    const ok = await askConfirm({
      title: 'Borrar receta DEBUG',
      message: `Se borrará ${recipeState.model}. Esta acción es destructiva.`,
      confirmLabel: 'Borrar',
      danger: true,
    });
    if (!ok) return 'cancelado';
    const result = await cmd('delete_recipe', { id: recipeState.id, user: 'GODMODE' });
    if (String(result).startsWith('error')) throw new Error(String(result));
    return result;
  };

  const prepareHipot = async () => {
    const v = Number(voltage);
    const i = Number(current);
    const t = Number(time);
    if (!Number.isFinite(v) || v <= 0 || v > 5000) throw new Error('Voltaje inválido: 1–5000 V.');
    if (!Number.isFinite(i) || i < 0.1 || i > 20) throw new Error('Corriente inválida: 0.1–20 mA.');
    if (!Number.isFinite(t) || t <= 0 || t > 180) throw new Error('Tiempo inválido: 1–180 s.');
    const result = await cmd('hipot_prepare', { voltage: v, currentMax: i, time: t });
    preparedRef.current = !result?.error && result?.ok !== false;
    return result;
  };

  const startHipot = async () => {
    if (!preparedRef.current) {
      throw new Error('Primero usa DBG-HIPOT-03 Preparar con estos V/mA/s.');
    }
    const ok = await askConfirm({
      title: 'Iniciar Hipot',
      message: `Energizar Hipot a ${voltage} V, ${current} mA durante ${time} s.`,
      confirmLabel: 'Iniciar',
      danger: true,
    });
    if (!ok) return 'cancelado';
    return cmd('hipot_test', { action: 'START' });
  };

  const plcOn = async () => {
    const ok = await askConfirm({
      title: 'Encender FAN',
      message: 'Activa la salida manual FAN. Verifica que la zona esté libre.',
      confirmLabel: 'Encender',
      danger: true,
    });
    if (!ok) return 'cancelado';
    return cmd('plc_manual_output', { key: 'FAN', value: true });
  };

  const panic = async () => {
    const results: any = {};
    for (const [name, params] of [
      ['plc_abort', undefined],
      ['hipot_abort', undefined],
      ['plc_manual_all_off', undefined],
    ] as const) {
      try { results[name] = await cmd(name, params); }
      catch (e: any) { results[name] = `error: ${String(e?.message ?? e)}`; }
    }
    return results;
  };

  const sendRaw = async () => {
    const value = raw.trim();
    if (!value) throw new Error('Escribe un comando.');
    const dangerous = /^(TEST|RESET|ADD|SD|SS|FN|FL|FSA|EV|EH|\*RST)\b/i.test(value);
    if (dangerous) {
      const ok = await askConfirm({
        title: 'Comando peligroso',
        message: `Se enviará al Hipot: ${value}\nPuede energizar o modificar la memoria del equipo.`,
        confirmLabel: 'Enviar',
        danger: true,
      });
      if (!ok) return 'cancelado';
    }
    return cmd('hipot_command', { command: value });
  };

  const testPrinter = async () => {
    const cfg = await cmd('get_config');
    const result = await cmd('print_test_zebra', {
      printerIp: cfg?.printer_ip || '',
      printerPort: parseInt(cfg?.printer_port || '9100', 10),
      printerName: cfg?.printer_name || 'Zebra ZT231',
    });
    if (result !== 'OK') throw new Error(String(result));
    return result;
  };

  const printManual = async () => {
    const serial = `DBG-${Date.now().toString().slice(-6)}`;
    return cmd('print_manual_label', {
      data: {
        serial_number: serial,
        batch_number: 'DEBUG',
        model: recipeState?.model || model,
        final_status: 'DEBUG',
        operator: 'DEBUG',
        date: new Date().toLocaleDateString('es-MX'),
        time: new Date().toLocaleTimeString('es-MX', { hour12: false }),
      },
    });
  };

  const runSafeSuite = async () => {
    if (suiteRunning) return;
    setSuiteRunning(true);
    const steps: Array<[string, string, () => Promise<any>]> = [
      ['DBG-ENV-01', 'app_health', () => cmd('app_health')],
      ['DBG-SAFE-01', 'device_snapshot', () => cmd('device_snapshot')],
      ['DBG-PLC-01', 'plc_status_info', () => cmd('plc_status_info')],
      ['DBG-PLC-02', 'plc_io_status', () => cmd('plc_io_status')],
      ['DBG-HIPOT-01', 'hipot_probe', () => cmd('hipot_probe')],
      ['DBG-HIPOT-02', 'hipot_config_get', () => cmd('hipot_config_get')],
      ['DBG-LOG-01', 'list_logs', () => cmd('list_logs', { limit: 20 })],
    ];
    for (const [code, name, action] of steps) {
      await run(code, async () => {
        const result = await action();
        add(code, `${name}: ${pretty(result)}`, 'info');
        return result;
      }, `suite segura · ${name}`);
    }
    setSuiteRunning(false);
    notify('Suite de diagnóstico terminada. Revisa la consola.', 'ok');
  };

  const statePill = estop.active ? 'off' : estop.connected ? 'on' : 'dark';
  const stateText = estop.active ? 'PARO ACTIVO' : estop.connected ? 'LISTO' : 'SIN PLC';

  return (
    <div className="debug-page">
      <PageHeader
        eyebrow="DEBUG · Hardware"
        title="Banco de pruebas"
        subtitle="Cada control tiene un código. Reporta el código y el resultado de la consola."
        actions={
          <div className="debug-actions">
            <span className={`pill ${statePill}`}>{stateText}</span>
            <span className="pill dark">{busy ? `Ejecutando ${busy}` : 'Sin comando'}</span>
            <button className="btn sm primary" disabled={!!busy || suiteRunning} onClick={runSafeSuite} data-code="DBG-ALL-01">
              Probar todo lo seguro
            </button>
          </div>
        }
        onBack={onBack}
      />

      {!hardwareReady && <div className="alert">Base de datos sin conexión. Algunos comandos fallarán.</div>}
      {estop.active && <div className="alert warn"><b>E-stop activo.</b> Los comandos de energía deben rechazarse.</div>}

      <div className="debug-grid">
        <section className="card debug-card">
          <div className="debug-card-head">
            <div>
              <div className="rail-eyebrow">Telemetría</div>
              <h3>Estado actual</h3>
            </div>
            <span className="debug-code">DBG-ENV</span>
          </div>
          <div className="debug-kv">
            <span>PLC</span><b>{snapshot.plc?.connected ? 'conectado' : 'sin conexión'}</b>
            <span>Hipot</span><b>{snapshot.hipot?.connected ? 'conectado' : 'sin conexión'}</b>
            <span>E-stop</span><b style={{ color: estop.active ? 'var(--bad)' : 'var(--ok)' }}>{estop.active ? 'ACTIVO' : 'libre'}</b>
            <span>Prueba</span><b>{snapshot.test_running ? 'en curso' : 'detenida'}</b>
            <span>Receta</span><b>{recipeState?.model || '—'}</b>
            <span>V / mA / s</span><b>{voltage} / {current} / {time}</b>
          </div>
          <div className="debug-buttons">
            <button className="btn sm" disabled={!!busy} data-code="DBG-ENV-01" onClick={() => run('DBG-ENV-01', () => cmd('app_health'), 'app_health')}>Salud</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-SAFE-01" onClick={() => run('DBG-SAFE-01', () => cmd('device_snapshot'), 'device_snapshot')}>Snapshot</button>
            <button className="btn sm danger" disabled={!!busy} data-code="DBG-SAFE-02" onClick={() => run('DBG-SAFE-02', panic, 'panic: abort + all off')}>PANIC</button>
          </div>
          <SafetyNote compact />
        </section>

        <section className="card debug-card">
          <div className="debug-card-head">
            <div>
              <div className="rail-eyebrow">Hipot 3865</div>
              <h3>Parámetros y comandos</h3>
            </div>
            <span className="debug-code">DBG-HIPOT</span>
          </div>
          <div className="debug-form">
            <label>V<input className="input" inputMode="decimal" value={voltage} onChange={e => setVoltage(e.target.value)} /></label>
            <label>mA<input className="input" inputMode="decimal" value={current} onChange={e => setCurrent(e.target.value)} /></label>
            <label>s<input className="input" inputMode="decimal" value={time} onChange={e => setTime(e.target.value)} /></label>
          </div>
          <div className="debug-buttons">
            <button className="btn sm" disabled={!!busy} data-code="DBG-HIPOT-01" onClick={() => run('DBG-HIPOT-01', () => cmd('hipot_probe'), 'hipot_probe')}>Probar</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-HIPOT-02" onClick={() => run('DBG-HIPOT-02', () => cmd('hipot_config_get'), 'config')}>Config</button>
            <button className="btn sm ok" disabled={!!busy} data-code="DBG-HIPOT-03" onClick={() => run('DBG-HIPOT-03', prepareHipot, 'prepare')}>Preparar</button>
            <button className="btn sm danger" disabled={!!busy} data-code="DBG-HIPOT-04" onClick={() => run('DBG-HIPOT-04', startHipot, 'START')}>Iniciar</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-HIPOT-05" onClick={() => run('DBG-HIPOT-05', () => cmd('hipot_test', { action: 'STOP' }), 'STOP')}>Detener</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-HIPOT-06" onClick={() => run('DBG-HIPOT-06', () => cmd('hipot_command', { command: 'TD?' }), 'TD?')}>TD?</button>
          </div>
          <div className="debug-command">
            <label>Comando Hipot <span style={codeStyle}>DBG-HIPOT-07</span></label>
            <textarea className="input mono" value={raw} onChange={e => setRaw(e.target.value)} rows={2} />
            <div className="debug-buttons">
              <button className="btn sm" disabled={!!busy} data-code="DBG-HIPOT-07" onClick={() => run('DBG-HIPOT-07', sendRaw, raw)}>Enviar comando</button>
              <button className="btn sm" disabled={!!busy} data-code="DBG-HIPOT-08" onClick={() => setRaw(`ADD ACW,${voltage},${current},0,0.1,${time}`)}>Precargar ADD</button>
            </div>
          </div>
        </section>

        <section className="card debug-card">
          <div className="debug-card-head">
            <div>
              <div className="rail-eyebrow">Recetas</div>
              <h3>Actual y nuevas</h3>
            </div>
            <span className="debug-code">DBG-RCP</span>
          </div>
          <label className="debug-model">Modelo<input className="input mono" value={model} onChange={e => setModel(e.target.value.toUpperCase())} /></label>
          <div className="debug-buttons">
            <button className="btn sm" disabled={!!busy} data-code="DBG-RCP-01" onClick={() => run('DBG-RCP-01', loadRecipe, 'cargar receta')}>Cargar</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-RCP-02" onClick={() => run('DBG-RCP-02', useCurrentRecipe, 'usar receta actual')}>Usar actual</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-RCP-03" onClick={() => run('DBG-RCP-03', createRecipe, 'crear receta')}>Crear</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-RCP-04" onClick={() => run('DBG-RCP-04', updateRecipe, 'actualizar receta')}>Actualizar</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-RCP-05" onClick={() => run('DBG-RCP-05', duplicateRecipe, 'duplicar receta')}>Duplicar</button>
            <button className="btn sm danger" disabled={!!busy} data-code="DBG-RCP-06" onClick={() => run('DBG-RCP-06', deleteRecipe, 'borrar receta')}>Borrar</button>
          </div>
          <div className="debug-note">Receta cargada: <b>{recipeState?.model || 'ninguna'}</b> · Hipot {recipeState?.hipot_voltage ?? '—'} V / {recipeState?.hipot_current_max ?? '—'} mA / {recipeState?.hipot_time ?? '—'} s</div>
        </section>

        <section className="card debug-card">
          <div className="debug-card-head">
            <div>
              <div className="rail-eyebrow">PLC / salidas</div>
              <h3>Monitoreo y salida segura</h3>
            </div>
            <span className="debug-code">DBG-PLC</span>
          </div>
          <div className="debug-buttons">
            <button className="btn sm" disabled={!!busy} data-code="DBG-PLC-01" onClick={() => run('DBG-PLC-01', () => cmd('plc_status_info'), 'plc_status_info')}>Estado</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-PLC-02" onClick={() => run('DBG-PLC-02', () => cmd('plc_io_status'), 'plc_io_status')}>I/O</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-PLC-03" onClick={() => run('DBG-PLC-03', () => cmd('plc_raw_monitor'), 'raw monitor')}>DB100</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-PLC-04" onClick={() => run('DBG-PLC-04', () => cmd('plc_manual_all_off'), 'all off')}>Todo OFF</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-PLC-05" onClick={() => run('DBG-PLC-05', plcOn, 'FAN ON')}>FAN ON</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-PLC-06" onClick={() => run('DBG-PLC-06', () => cmd('plc_manual_output', { key: 'FAN', value: false }), 'FAN OFF')}>FAN OFF</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-PLC-07" onClick={() => run('DBG-PLC-07', () => cmd('plc_read_results'), 'read results')}>Resultados</button>
          </div>
          <div className="debug-note">Los comandos de energía piden confirmación y el backend puede rechazarlos por E-stop, prueba en curso o PLC deshabilitado.</div>
        </section>

        <section className="card debug-card">
          <div className="debug-card-head">
            <div>
              <div className="rail-eyebrow">Impresora / diagnóstico</div>
              <h3>Zebra y logs</h3>
            </div>
            <span className="debug-code">DBG-PRN</span>
          </div>
          <div className="debug-buttons">
            <button className="btn sm" disabled={!!busy} data-code="DBG-PRN-01" onClick={() => run('DBG-PRN-01', testPrinter, 'test Zebra')}>Probar Zebra</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-PRN-02" onClick={() => run('DBG-PRN-02', printManual, 'etiqueta manual')}>Etiqueta</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-DIAG-01" onClick={() => run('DBG-DIAG-01', () => cmd('get_config'), 'config')}>Config</button>
            <button className="btn sm" disabled={!!busy} data-code="DBG-LOG-01" onClick={() => run('DBG-LOG-01', () => cmd('list_logs', { limit: 30 }), 'últimos logs')}>Logs</button>
          </div>
          <div className="debug-note">La prueba Zebra usa la configuración actual. La etiqueta manual usa la plantilla default.</div>
        </section>

        <section className="card debug-card debug-console-card">
          <div className="debug-card-head">
            <div>
              <div className="rail-eyebrow">Consola</div>
              <h3>Comando y resultado</h3>
            </div>
            <span className="debug-code">{last || 'DBG'}</span>
          </div>
          <div className="debug-console" ref={consoleRef}>
            {log.length === 0 ? <div className="debug-empty">Ejecuta un control para ver el comando y la respuesta.</div> : log.map((line, i) => (
              <div className={`debug-line ${line.kind}`} key={`${line.time}-${line.code}-${i}`}>
                <span className="debug-line-time">{line.time}</span>
                <span className="debug-line-code">{line.code}</span>
                <pre>{line.text}</pre>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
