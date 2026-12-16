import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { invoke } from '@tauri-apps/api/core';
import { Gauge } from '../components/Gauge';
import { SplitLayout } from '../components/SplitLayout';
import { PageHeader } from '../components/PageHeader';
import { SafetyNote } from '../components/SafetyNote';
import { LiveHardwarePanel } from '../components/LiveHardwarePanel';
import { AppVariableMap } from '../components/AppVariableMap';
import { DeviceCards } from '../components/devices/DeviceCards';
import { HoldButton, HoldSurface } from '../components/HoldButton';
import { useDevices } from '../hooks/useDevices';
import { DeviceBackdrop } from '../components/DeviceBackdrop';
import './manual-redesign.css';

type PendingAction = 'START' | 'STOP' | null;

export function ManualScreen({ onBack, hardwareReady = true }: { onBack: () => void; hardwareReady?: boolean }) {
  const [recipes, setRecipes] = useState<any[]>([]);
  const [rid, setRid] = useState<number | null>(null);
  const [voltage, setVoltage] = useState(120);
  const [active, setActive] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, number>>({});
  const [testSeconds, setTestSeconds] = useState(20);
  const [durationDraft, setDurationDraft] = useState('20');
  const [remaining, setRemaining] = useState(0);
  const [lastResults, setLastResults] = useState<Record<string, { value: number | null; raw?: number; at: string; seconds: number }>>({});
  const [manualSerial, setManualSerial] = useState('');
  const [manualBatch, setManualBatch] = useState('');
  const [printMsg, setPrintMsg] = useState('');
  const valuesRef = useRef<Record<string, number>>({});
  const lastResultsRef = useRef<Record<string, { value: number | null; raw?: number; at: string; seconds: number }>>({});
  const [hipot, setHipot] = useState<{ raw: string; parsed: any } | null>(null);
  const [hipotVoltage, setHipotVoltage] = useState('1500');
  const [hipotCurrent, setHipotCurrent] = useState('5');
  const [hipotTime, setHipotTime] = useState('10');
  const [err, setErr] = useState('');
  const [pending, setPending] = useState<PendingAction>(null);
  const [hipotDevice, setHipotDevice] = useState('');
  const [lastHipot, setLastHipot] = useState<Record<string, { raw: string; parsed: any; at: string }>>({});
  const [plcTags, setPlcTags] = useState<any[]>([]);
  const [plcTagsMsg, setPlcTagsMsg] = useState('');
  const [outputMap, setOutputMap] = useState<Record<string, string>>({});
  const [outputMeta, setOutputMeta] = useState<{ key: string; label: string }[]>([]);
  const [outBusy, setOutBusy] = useState<string | null>(null);
  const [batchMode, setBatchMode] = useState<'sequence' | 'all' | null>(null);
  const [batchRemaining, setBatchRemaining] = useState(0);
  const [batchTotal, setBatchTotal] = useState(0);
  const [batchDeadline, setBatchDeadline] = useState<number | null>(null);
  const cancelBatchRef = useRef(false);
  const devices = useDevices();
  const hipotStatus = devices.data.hipot ?? { connected: false };
  const estopActive = devices.data.estop?.active === true;

  useEffect(() => {
    if (!batchDeadline) return;
    const tick = () => setBatchRemaining(Math.max(0, Math.ceil((batchDeadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [batchDeadline]);

  useEffect(() => {
    if (!estopActive || !batchMode) return;
    cancelBatchRef.current = true;
    invoke('plc_manual_all_off').catch(() => {});
  }, [estopActive, batchMode]);

  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  useEffect(() => {
    lastResultsRef.current = lastResults;
  }, [lastResults]);

  const loadPlcTags = () => {
    invoke<any[]>('plc_tags_list')
      .then(rows => {
        setPlcTags(Array.isArray(rows) ? rows : []);
        setPlcTagsMsg('');
      })
      .catch(e => {
        setPlcTags([]);
        setPlcTagsMsg(String(e?.message ?? e));
      });
  };

  useEffect(() => {
    loadPlcTags();
    const id = window.setInterval(loadPlcTags, 5000);
    return () => window.clearInterval(id);
  }, []);

  const loadOutputMap = () => {
    invoke<any>('output_map_get')
      .then(r => {
        setOutputMap(r?.outputs ?? {});
        setOutputMeta(Array.isArray(r?.logical_outputs) ? r.logical_outputs : []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadOutputMap();
  }, []);

  const manualOutput = async (key: string, value: boolean) => {
    setOutBusy(key);
    setErr('');
    try {
      const r = await invoke<any>('plc_manual_output', { key, value });
      if (r?.error) throw new Error(r.error);
      // Confirmación por lectura: no habilitar de nuevo el botón hasta que
      // DB100/Q refleje el valor solicitado. Evita el doble clic por estado viejo.
      const q = String(r?.q ?? outputMap[key] ?? '');
      let confirmed = !q;
      if (q) {
        for (let attempt = 0; attempt < 6; attempt++) {
          await new Promise(res => setTimeout(res, 150));
          const io = await invoke<any>('plc_io_status');
          if (io?.outputs?.[q] === value) {
            confirmed = true;
            break;
          }
        }
      }
      if (!confirmed) {
        setErr(`El PLC no confirmó ${key}${q ? ` (${q})` : ''} = ${value ? 'ON' : 'OFF'}. Revise FC1 y la salida.`);
      }
      await devices.refresh();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setOutBusy(null);
    }
  };

  const allOutputsOff = async () => {
    setOutBusy('ALL');
    setErr('');
    try {
      const r = await invoke<any>('plc_manual_all_off');
      if (r?.error) throw new Error(r.error);
      await devices.refresh();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setOutBusy(null);
    }
  };

  const plcOutputs = (devices.data.plc?.outputs ?? {}) as Record<string, boolean>;
  const batchProgress = batchTotal > 0
    ? Math.min(100, Math.max(0, ((batchTotal - batchRemaining) / batchTotal) * 100))
    : 0;

  useEffect(() => {
    invoke('plc_set_mode', { mode: 2 }).catch(() => {});
    invoke<any[]>('list_recipes').then(list => {
      setRecipes(Array.isArray(list) ? list : []);
      if (list?.[0]) setRid(list[0].id);
    }).catch(() => {});
    return () => {
      cancelBatchRef.current = true;
      invoke('plc_set_mode', { mode: 1 }).catch(() => {});
      invoke('plc_abort').catch(() => {});
      invoke('plc_manual_all_off').catch(() => {});
      invoke('hipot_test', { action: 'STOP' }).catch(() => {});
    };
  }, []);

  const recipe = recipes.find(r => r.id === rid) ?? null;
  const [detail, setDetail] = useState<any>(null);

  useEffect(() => {
    if (!recipe) { setDetail(null); return; }
    invoke<any>('get_recipe_by_model', { model: recipe.model }).then(setDetail).catch(() => setDetail(null));
  }, [recipe?.model]);

  useEffect(() => {
    if (!detail) return;
    setHipotVoltage(String(detail.hipot_voltage ?? 1500));
    setHipotCurrent(String(detail.hipot_current_max ?? 5));
    setHipotTime(String(detail.hipot_time ?? 10));
  }, [detail?.id]);

  // Al cambiar de receta, las lecturas anteriores dejan de ser válidas.
  useEffect(() => {
    setValues({});
    setLastResults({});
    setHipotDevice('');
    setHipot(null);
  }, [rid]);

  const items: { name: string; min: number; max: number; enabled: boolean }[] =
    (detail?.components ?? []).map((c: any) => ({
      name: c.name, min: c.min, max: c.max, enabled: c.enabled !== false,
    }));
  const enabledItems = items.filter(c => c.enabled);

  useEffect(() => {
    if (!hipotDevice && items.length) setHipotDevice(items[0].name);
  }, [hipotDevice, items]);

  const selectedHipotDevice = hipotDevice || items[0]?.name || '';
  const lastHipotResult = selectedHipotDevice ? lastHipot[selectedHipotDevice] : undefined;
  const hipotPanelStatus = lastHipotResult?.parsed?.status ?? hipot?.parsed?.status ?? 'LISTO';
  const hipotPanelPass = lastHipotResult?.parsed?.pass ?? hipot?.parsed?.pass;

  const writeOutput = async (key: string, value: boolean) => {
    let lastWarning = '';
    // Un solo ACK del PLC no basta: el estado puede ser viejo o la escritura Q
    // puede haber fallado. Confirmar por lectura antes de seguir energizando.
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await invoke<any>('plc_manual_output', { key, value });
      if (r?.error) throw new Error(r.error);
      if (r?.warning) lastWarning = String(r.warning);
      const q = String(r?.q ?? outputMap[key] ?? '');
      if (!q) return;
      let confirmed = false;
      for (let poll = 0; poll < 4; poll++) {
        await new Promise(res => setTimeout(res, 120));
        const io = await invoke<any>('plc_io_status');
        if (io?.outputs?.[q] === value) {
          confirmed = true;
          break;
        }
      }
      if (confirmed) return;
    }
    throw new Error(
      `PLC no confirmó ${key} = ${value ? 'ON' : 'OFF'}${lastWarning ? ` · ${lastWarning}` : ''}`
    );
  };

  const outputKeyFor = (name: string) => name.toUpperCase() === 'DEFROST' ? 'HEATERS' : name.toUpperCase();
  const fmtAmps = (value: number | null | undefined) =>
    value == null || !Number.isFinite(value) ? 'N/D' : `${value.toFixed(3)} A`;

  const labelComponentValue = (name: string): string => {
    const current = valuesRef.current[name];
    if (typeof current === 'number' && Number.isFinite(current)) return current.toFixed(3);
    const last = lastResultsRef.current[name]?.value;
    return last == null || !Number.isFinite(last) ? '' : last.toFixed(3);
  };

  const buildManualLabelData = () => {
    const componentValues: Record<string, number> = {};
    for (const component of enabledItems) {
      const current = valuesRef.current[component.name];
      const last = lastResultsRef.current[component.name]?.value;
      const value = typeof current === 'number' ? current : last;
      if (typeof value === 'number' && Number.isFinite(value)) {
        componentValues[component.name] = value;
      }
    }
    const measured = enabledItems
      .map(c => ({ component: c, value: componentValues[c.name] }))
      .filter(item => typeof item.value === 'number');
    const allWithin = measured.length === enabledItems.length && measured.length > 0
      && measured.every(item => item.value! >= item.component.min && item.value! <= item.component.max);
    const status = measured.length
      ? (allWithin ? 'PASS' : 'FAIL')
      : 'SIN RESULTADO';
    const totalValue = Object.values(componentValues).reduce((sum, value) => sum + value, 0);
    const hipotResult = lastHipot[selectedHipotDevice]?.parsed;
    const now = new Date();
    const value = (name: string) => labelComponentValue(name);

    return {
      model: recipe?.model ?? '',
      serial_number: manualSerial.trim(),
      batch_number: manualBatch.trim(),
      final_status: status,
      date: now.toLocaleDateString('es-MX'),
      time: now.toLocaleTimeString('es-MX'),
      operator_name: '',
      duration: String(enabledItems.reduce((sum, c) => sum + (lastResultsRef.current[c.name]?.seconds ?? 0), 0) || testSeconds),
      voltage: String(voltage),
      fan_value: value('FAN'),
      door_value: value('DOOR'),
      frame_value: value('FRAME'),
      drain_value: value('DRAIN'),
      defrost_value: value('DEFROST'),
      light_value: value('LIGHT'),
      total_value: Object.keys(componentValues).length ? totalValue.toFixed(3) : '',
      plc_pass: status,
      hipot_pass: hipotResult?.status ?? '',
    };
  };

  const printManualLabel = async () => {
    setErr('');
    setPrintMsg('');
    try {
      const r = await invoke<any>('print_manual_label', { data: buildManualLabelData() });
      if (r?.error) throw new Error(r.error);
      const blank = Array.isArray(r?.missing) && r.missing.length
        ? ` Campos en blanco: ${r.missing.join(', ')}.`
        : '';
      setPrintMsg(`Etiqueta enviada a la impresora.${blank}`);
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    }
  };

  const testOne = async (name: string, max: number, shouldStop?: () => boolean): Promise<boolean> => {
    if (active) return false;
    if (estopActive) {
      setErr('Paro de emergencia activo. Libere el botón físico antes de probar.');
      return false;
    }
    let ok = false;
    const total = Math.max(1, Math.floor(Number(testSeconds) || 20));
    setActive(name); setErr(''); setRemaining(total);
    setValues(prev => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
    const outputKey = outputKeyFor(name);
    const rangeKey = max <= 1 ? 'RANGE_1A' : max <= 10 ? 'RANGE_10A' : 'RANGE_20A';
    const channel = max <= 1 ? 'IA1' : max <= 10 ? 'IA2' : 'IA3';
    const rawIndex = channel === 'IA1' ? 0 : channel === 'IA2' ? 1 : 2;
    const voltageKey = voltage < 150 ? 'KM2_120' : 'KM1_220';
    const otherVoltageKey = voltage < 150 ? 'KM1_220' : 'KM2_120';
    let lastValue: number | null = null;
    let lastRaw: number | undefined;
    try {
      await writeOutput(otherVoltageKey, false);
      await writeOutput(voltageKey, true);
      await writeOutput(rangeKey, true);
      await writeOutput(outputKey, true);
      const started = Date.now();
      while (Date.now() - started < total * 1000) {
        if (shouldStop?.()) break;
        await new Promise(res => setTimeout(res, 500));
        const elapsed = (Date.now() - started) / 1000;
        setRemaining(Math.max(0, Math.ceil(total - elapsed)));
        const io = await invoke<any>('plc_io_status');
        const value = io?.analog?.[channel];
        const raw = Array.isArray(io?.raw_analog) ? io.raw_analog[rawIndex] : undefined;
        if (typeof value === 'number' && Number.isFinite(value)) {
          lastValue = value;
          setValues(v => ({ ...v, [name]: value }));
        }
        if (typeof raw === 'number') lastRaw = raw;
      }
      await devices.refresh();
      ok = true;
    } catch (e: any) {
      setErr(`${name}: ${String(e?.message ?? e)}`);
    } finally {
      try { await writeOutput(outputKey, false); } catch {}
      try { await writeOutput(rangeKey, false); } catch {}
      try { await writeOutput(voltageKey, false); } catch {}
      await devices.refresh().catch(() => {});
      setLastResults(prev => ({
        ...prev,
        [name]: { value: lastValue, raw: lastRaw, at: new Date().toLocaleTimeString(), seconds: total },
      }));
      setRemaining(0);
      setActive(null);
    }
    return ok;
  };

  const runSequence = async () => {
    if (active || batchMode || estopActive) return;
    if (!enabledItems.length) {
      setErr('No hay componentes habilitados en la receta.');
      return;
    }
    const each = Math.max(1, Math.floor(Number(testSeconds) || 20));
    const total = enabledItems.length * each;
    cancelBatchRef.current = false;
    setErr('');
    setBatchMode('sequence');
    setBatchTotal(total);
    setBatchDeadline(Date.now() + total * 1000);
    let failed = false;
    try {
      for (const component of enabledItems) {
        if (cancelBatchRef.current) break;
        const ok = await testOne(component.name, component.max, () => cancelBatchRef.current);
        if (!ok) {
          failed = true;
          break;
        }
      }
    } finally {
      setBatchMode(null);
      setBatchDeadline(null);
      setBatchRemaining(0);
      setBatchTotal(0);
      // No usar allOutputsOff aquí: borraría el error que causó el paro.
      try { await invoke('plc_manual_all_off'); } catch {}
      await devices.refresh().catch(() => {});
    }
    if (cancelBatchRef.current) {
      setErr('Secuencia detenida. Salidas apagadas.');
    } else if (failed) {
      setErr(prev => prev || 'Secuencia detenida por un error de salida.');
    } else {
      // Deja que React publique los últimos valores antes de imprimir.
      await new Promise(resolve => setTimeout(resolve, 250));
      await printManualLabel();
    }
  };

  const runAll = async () => {
    if (active || batchMode || estopActive) return;
    if (!enabledItems.length) {
      setErr('No hay componentes habilitados en la receta.');
      return;
    }
    const total = Math.max(1, Math.floor(Number(testSeconds) || 20));
    const outputKeys = enabledItems.map(c => outputKeyFor(c.name));
    const measured = enabledItems.find(c => c.name.toUpperCase() === 'DEFROST');
    const voltageKey = voltage < 150 ? 'KM2_120' : 'KM1_220';
    const otherVoltageKey = voltage < 150 ? 'KM1_220' : 'KM2_120';
    let lastValue: number | null = null;
    let lastRaw: number | undefined;
    cancelBatchRef.current = false;
    setErr('');
    setBatchMode('all');
    setBatchTotal(total);
    setBatchDeadline(Date.now() + total * 1000);
    setValues(prev => {
      const next = { ...prev };
      enabledItems.forEach(c => { delete next[c.name]; });
      return next;
    });
    try {
      await writeOutput(otherVoltageKey, false);
      await writeOutput(voltageKey, true);
      await writeOutput('RANGE_20A', true);
      for (const key of outputKeys) await writeOutput(key, true);
      const started = Date.now();
      while (Date.now() - started < total * 1000) {
        if (cancelBatchRef.current) break;
        await new Promise(res => setTimeout(res, 500));
        const io = await invoke<any>('plc_io_status');
        const value = io?.analog?.IA3;
        const raw = Array.isArray(io?.raw_analog) ? io.raw_analog[2] : undefined;
        if (typeof value === 'number' && Number.isFinite(value)) {
          lastValue = value;
          if (measured) setValues(v => ({ ...v, [measured.name]: value }));
        }
        if (typeof raw === 'number') lastRaw = raw;
      }
      await devices.refresh();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      for (const key of outputKeys) { try { await writeOutput(key, false); } catch {} }
      try { await writeOutput('RANGE_20A', false); } catch {}
      try { await writeOutput(voltageKey, false); } catch {}
      await devices.refresh().catch(() => {});
      const at = new Date().toLocaleTimeString();
      setLastResults(prev => {
        const next = { ...prev };
        for (const c of enabledItems) {
          const valid = measured?.name === c.name;
          next[c.name] = {
            value: valid ? lastValue : null,
            raw: valid ? lastRaw : undefined,
            at,
            seconds: total,
          };
        }
        return next;
      });
      setBatchMode(null);
      setBatchDeadline(null);
      setBatchRemaining(0);
      setBatchTotal(0);
    }
    if (cancelBatchRef.current) setErr('Prueba detenida. Salidas apagadas.');
  };

  const stopBatch = async () => {
    cancelBatchRef.current = true;
    setBatchRemaining(0);
    await allOutputsOff();
  };

  const hipotCmd = async (action: 'START' | 'STOP' | 'STATUS') => {
    try {
      const r = await invoke<any>('hipot_test', { action });
      if (r?.error) throw new Error(r.error);
      setHipot({ raw: r.response ?? '', parsed: r.parsed ?? {} });
      return r;
    } catch (e: any) {
      setErr(String(e?.message ?? e));
      return null;
    }
  };

  const hipotStatusOnce = async () => {
    try {
      // Durante una prueba se consulta TD? directo: el comando de alto nivel
      // puede caer a *IDN? si el equipo devuelve NAK, ocultando un fallo real.
      const r = await invoke<any>('hipot_command', { command: 'TD?' });
      if (r?.error) return null;
      return r;
    } catch {
      return null;
    }
  };

  const waitHipotResult = async (timeoutSeconds: number) => {
    const started = Date.now();
    const timeoutMs = Math.max(30, timeoutSeconds + 30) * 1000;
    while (Date.now() - started < timeoutMs) {
      await new Promise(res => setTimeout(res, 500));
      const status = await hipotStatusOnce();
      if (!status) continue;
      // parse_td marca pass=true/false en cualquier estado terminal:
      // PASS, HI-LMT, LO-LMT, OTP, CONT-F, OUT-ERROR, Abort, etc.
      if (status?.parsed?.pass !== undefined) {
        return status;
      }
    }
    return null;
  };

  const runPending = async () => {
    const action = pending;
    setPending(null);
    if (!action) return;
    if (action === 'START') {
      if (estopActive) {
        setErr('Paro de emergencia activo. Libere el botón físico antes de iniciar Hipot.');
        return;
      }
      const v = Number(hipotVoltage);
      const i = Number(hipotCurrent);
      const t = Number(hipotTime);
      if (!Number.isFinite(v) || v <= 0 || v > 5000) {
        setErr('Voltaje Hipot inválido: use un valor entre 1 y 5000 V.');
        return;
      }
      if (!Number.isFinite(i) || i <= 0 || i > 20) {
        setErr('Corriente Hipot inválida: use un valor entre 0.1 y 20 mA.');
        return;
      }
      if (!Number.isFinite(t) || t <= 0 || t > 180) {
        setErr('Tiempo Hipot inválido: use un valor entre 1 y 180 s.');
        return;
      }
      try {
        const prep = await invoke<any>('hipot_prepare', { voltage: v, currentMax: i, time: t });
        if (prep?.error || prep?.ok === false) throw new Error(prep?.error ?? 'No se pudo preparar el Hipot');
      } catch (e: any) {
        setErr(String(e?.message ?? e));
        return;
      }
      const started = await hipotCmd('START');
      if (!started) return;
      // El ACK de START no es resultado: esperar PASS/FAIL/ABORT por TD?.
      const result = await waitHipotResult(t);
      if (!result) {
        setErr('Hipot sin resultado final (tiempo de espera agotado). Consulte el estado del equipo.');
        return;
      }
      const device = hipotDevice || items[0]?.name || 'GENERAL';
      setLastHipot(prev => ({
        ...prev,
        [device]: {
          raw: result.response ?? '',
          parsed: result.parsed ?? {},
          at: new Date().toLocaleTimeString(),
        },
      }));
      return;
    }
    await hipotCmd(action);
  };

  const aside = (
    <>
      <div>
        <div className="rail-eyebrow">Modo manual</div>
        <h2 className="rail-title">Prueba 1 a 1</h2>
        <p className="rail-sub">Sin modelo, serie ni batch. No guarda en base de datos. Solo control y visualización.</p>
      </div>

      <div className="rail-divider" />

      <div className="rail-kpi">
        <span className="label">Componentes</span>
        <span className="value">{items.length}</span>
      </div>
      <div className="rail-kpi">
        <span className="label">Hipot</span>
        <span className="value">{hipotStatus.connected ? 'Conectado' : 'Sin conexión'}</span>
      </div>
      <div className="rail-kpi">
        <span className="label">PLC</span>
        <span className="value">{devices.data.plc?.connected ? 'En línea' : 'Sin conexión'}</span>
      </div>

      <div className="rail-status" style={{ fontSize: 11 }}>
        <span className={`dot ${estopActive ? 'bad' : 'ok'}`} />
        <span>{estopActive ? 'Paro de emergencia activo' : 'Paro de emergencia libre'}</span>
      </div>

      <div className="rail-divider" />

      <div className="stack" style={{ gap: 8 }}>
        <div className="rail-eyebrow">Hipot manual</div>
        <div style={{ fontSize: 11, color: 'var(--on-rail-muted)' }}>
          Controles de inicio, paro y estado en el panel principal.
        </div>
      </div>

      <div className="rail-divider" />

      <div className="image-card">
        <img src="/IMG_0854.png" alt="Estación de pruebas HiPot" style={{ maxHeight: 110 }} />
      </div>

      <div className="rail-actions">
        <div className="rail-status" style={{ fontSize: 11, color: 'var(--on-rail-muted)' }}>
          <span>DB1.DBW110 = 2 (manual)</span>
        </div>
      </div>
    </>
  );

  return (
    <>
      <DeviceBackdrop
        device={active || (hipot ? 'Hipot' : null)}
        result={(lastHipot as any)?.parsed?.pass === true ? 'pass' : (lastHipot as any)?.parsed?.pass === false ? 'fail' : null}
      />
      <SplitLayout className={`manual-panel${estopActive ? ' estop-locked' : ''}`} aside={aside}>
        <PageHeader
          eyebrow="Hardware · Manual"
          title="Prueba componente por componente"
          subtitle="Prueba individual, secuencial o todos a la vez. Los resultados no se registran."
          actions={recipe ? <span className="pill accent">{recipe.model}</span> : null}
          onBack={onBack}
        />

        {err && <div className="alert">{err}</div>}
        {estopActive && (
          <div className="alert warn" style={{ marginBottom: 12 }}>
            <b>Paro de emergencia activo.</b>
            <span style={{ fontWeight: 500 }}> Libere el botón físico antes de probar componentes o iniciar Hipot.</span>
          </div>
        )}

        <div className="manual-topbar">
          <div className="field manual-field">
            <label>Receta</label>
            <select className="input" value={rid ?? ''} onChange={e => setRid(+e.target.value)}>
              {recipes.map(r => <option key={r.id} value={r.id}>{r.model} — {r.name}</option>)}
              {!recipes.length && <option value="">Sin recetas</option>}
            </select>
          </div>

          <div className="field manual-field">
            <label>Voltaje de prueba</label>
            <select className="input" value={voltage} onChange={e => setVoltage(+e.target.value)}>
              {[110, 120, 208, 220, 240].map(v => <option key={v} value={v}>{v} V</option>)}
            </select>
          </div>

          <div className="field manual-field manual-duration">
            <label>Duración de prueba (s)</label>
            <input
              className="input"
              inputMode="numeric"
              value={durationDraft}
              disabled={!!batchMode}
              onChange={e => {
                const raw = e.target.value.replace(/[^0-9]/g, '');
                setDurationDraft(raw);
                if (raw !== '') {
                  setTestSeconds(Math.max(1, Math.min(3600, Number(raw) || 1)));
                }
              }}
              onBlur={() => {
                const n = Math.max(1, Math.min(3600, Number(durationDraft) || testSeconds || 20));
                setTestSeconds(n);
                setDurationDraft(String(n));
              }}
            />
          </div>

          <div className="manual-topbar-status">
            <span className="pill">{items.length} dispositivos</span>
            <span className={`pill ${devices.data.plc?.connected ? 'on' : 'off'}`}>
              PLC {devices.data.plc?.connected ? 'en línea' : 'sin conexión'}
            </span>
            <span className={`pill ${hipotStatus?.connected ? 'on' : 'off'}`}>
              Hipot {hipotStatus?.connected ? 'en línea' : 'sin conexión'}
            </span>
            {estopActive && <span className="pill off">Paro de emergencia</span>}
          </div>
        </div>

        <div className="manual-deck">
          <section className="manual-hipot-panel" aria-label="Panel de Hipot manual">
            <div className="manual-hipot-head">
              <div>
                <div className="rail-eyebrow">Hipot 3865 · Manual</div>
                <h2 className="manual-hipot-title">Alta tensión</h2>
              </div>
              <span className={`pill ${hipotStatus?.connected ? 'on' : 'off'}`}>
                {hipotStatus?.connected ? 'Serial en línea' : 'Sin conexión'}
              </span>
            </div>

            <div className="manual-hipot-readout">
              <div className="manual-hipot-value">
                {Number.isFinite(Number(hipotVoltage)) ? (Number(hipotVoltage) / 1000).toFixed(2) : '—'}<span>kV</span>
              </div>
              <div className="manual-hipot-current"><b>{hipotCurrent || '—'}</b> mA</div>
            </div>

            <div className="manual-hipot-badge-row">
              <span className={`manual-hipot-badge ${hipotPanelPass === false ? 'bad' : hipotPanelPass ? 'ok' : ''}`}>
                {hipotPanelStatus}
              </span>
              <span className="manual-hipot-caption">Voltaje y límite de corriente programados</span>
            </div>

            <div className="manual-hipot-metrics">
              <div className="live-metric"><span>Voltaje receta</span><b>{detail?.hipot_voltage ?? '—'} V</b></div>
              <div className="live-metric"><span>Corriente máx.</span><b>{detail?.hipot_current_max ?? '—'} mA</b></div>
              <div className="live-metric"><span>Dwell</span><b>{detail?.hipot_time ?? '—'} s</b></div>
              <div className="live-metric"><span>Puerto</span><b>{hipotStatus?.port ?? '—'} · {hipotStatus?.baud ?? '—'}</b></div>
            </div>

            <div className="manual-hipot-form">
              <div className="field">
                <label>Voltaje Hipot (V)</label>
                <input className="input" inputMode="decimal" value={hipotVoltage}
                  onChange={e => setHipotVoltage(e.target.value)} />
              </div>
              <div className="field">
                <label>Corriente (mA)</label>
                <input className="input" inputMode="decimal" value={hipotCurrent}
                  onChange={e => setHipotCurrent(e.target.value)} />
              </div>
              <div className="field">
                <label>Tiempo (s)</label>
                <input className="input" inputMode="decimal" value={hipotTime}
                  onChange={e => setHipotTime(e.target.value)} />
              </div>
              <div className="field manual-device-field">
                <label>Dispositivo para Hipot</label>
                <select className="input" value={selectedHipotDevice} onChange={e => setHipotDevice(e.target.value)}>
                  {items.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                  {!items.length && <option value="">Sin componentes</option>}
                </select>
              </div>
            </div>

            <div className="manual-hipot-actions">
              <button className="btn ok" disabled={estopActive} onClick={() => setPending('START')}>Iniciar Hipot</button>
              <button className="btn danger" onClick={() => setPending('STOP')}>Detener</button>
              <button className="btn" onClick={() => hipotCmd('STATUS')}>Consultar estado</button>
            </div>

            {lastHipotResult && (
              <div className="manual-last-result">
                <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <b>{selectedHipotDevice} · último Hipot</b>
                  <span className="pill" style={{ fontSize: 10 }}>{lastHipotResult.at}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: 6, marginTop: 6 }}>
                  <div className="live-metric"><span>Estado</span><b>{lastHipotResult.parsed?.status ?? '—'}</b></div>
                  <div className="live-metric"><span>Voltaje</span><b>{lastHipotResult.parsed?.voltage != null ? `${lastHipotResult.parsed.voltage} V` : '—'}</b></div>
                  <div className="live-metric"><span>Corriente</span><b>{lastHipotResult.parsed?.current != null ? `${lastHipotResult.parsed.current} mA` : '—'}</b></div>
                  <div className="live-metric"><span>Tiempo</span><b>{lastHipotResult.parsed?.duration != null ? `${lastHipotResult.parsed.duration} s` : '—'}</b></div>
                </div>
              </div>
            )}

            {hipot && (
              <div className="manual-raw-status">
                <span className={`dot ${hipot.parsed?.pass === false ? 'bad' : hipot.parsed?.pass ? 'ok' : 'warn'}`} />
                <span className="mono" style={{ wordBreak: 'break-all' }}>{hipot.raw || '—'}</span>
              </div>
            )}

            <div style={{ fontSize: 11, color: '#8fa1b9' }}>
              Usa el voltaje, límite de corriente y tiempo de la receta seleccionada. Si faltan, el Hipot no inicia.
              El Hipot se aplica a la unidad completa; el resultado se guarda asociado al dispositivo seleccionado.
            </div>
            <SafetyNote compact />
          </section>

          <section className="manual-device-area" aria-label="Dispositivos de la receta">
            <div className="manual-section-head">
              <div>
                <div className="rail-eyebrow">Componentes</div>
                <h2>Dispositivos de la receta</h2>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <span className="pill accent">{enabledItems.length} activos</span>
                <span className="pill">{items.length} en total</span>
              </div>
            </div>

            {!recipe ? (
              <div className="card" style={{ textAlign: 'center', padding: 40 }}>
                <div className="page-title" style={{ fontSize: 18 }}>Seleccione una receta</div>
                <p className="page-sub">No hay recetas cargadas. Cree una receta en Configuración → Recetas para probar componentes.</p>
              </div>
            ) : (
              <div className="manual-device-grid">
                {items.map(c => {
                  const v = values[c.name];
                  const last = lastResults[c.name];
                  const measuring = active === c.name;
                  const busy = !!active || !!batchMode;
                  const compareValue = typeof v === 'number'
                    ? v
                    : measuring ? null : last?.value ?? null;
                  const within = compareValue != null && Number.isFinite(compareValue)
                    && compareValue >= c.min && compareValue <= c.max;
                  return (
                    <HoldSurface
                      key={c.name}
                      className="card manual-hold-card manual-device-card"
                      disabled={busy || !c.enabled || estopActive}
                      holdMs={1500}
                      aria-label={`Mantener presionado para probar ${c.name} durante ${testSeconds} segundos`}
                      onConfirm={() => testOne(c.name, c.max)}
                      style={{
                        padding: 12,
                        opacity: c.enabled ? 1 : 0.5,
                        borderColor: measuring ? '#f59e0b' : undefined,
                        background: measuring ? 'rgba(245, 158, 11, .14)' : undefined,
                      }}
                    >
                      <div className="manual-device-head">
                        <b className="manual-device-name">{c.name}</b>
                        <span className={`pill ${measuring ? 'accent' : ''}`}>
                          {measuring ? `${remaining}s restantes` : `${fmtAmps(c.min)}–${fmtAmps(c.max)}`}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'center', padding: '2px 0' }}>
                        <Gauge label={c.name} value={v ?? 0} min={c.min} max={c.max} size={96}
                          unknown={v === undefined || !Number.isFinite(v)} />
                      </div>
                      <div className="manual-device-range row" style={{ justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                        <span>Esperado: <b>{fmtAmps(c.min)}–{fmtAmps(c.max)}</b></span>
                        <span className={`pill ${compareValue == null ? '' : within ? 'on' : 'off'}`}>
                          {compareValue == null ? 'N/D' : within ? 'DENTRO' : 'FUERA'}
                        </span>
                      </div>
                      <div className="manual-device-meta">
                        {last
                          ? <>Último: <b>{last.value === null ? 'sin lectura' : `${last.value.toFixed(3)} A`}</b><br />{last.at} · {last.seconds} s · RAW {last.raw ?? '—'}</>
                          : 'Sin prueba registrada'}
                      </div>
                      <div className="manual-hold-action">
                        {measuring
                          ? `Midiendo… ${remaining}s`
                          : c.enabled
                            ? `Mantén presionado · ${testSeconds}s`
                            : 'Deshabilitado'}
                      </div>
                    </HoldSurface>
                  );
                })}
                {!items.length && (
                  <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 32 }}>
                    <div className="page-title" style={{ fontSize: 18 }}>La receta no tiene componentes</div>
                    <p className="page-sub">Edite la receta y agregue componentes habilitados.</p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <div className="card" style={{ marginBottom: 12, minWidth: 0 }}>
          <div className="manual-section-head" style={{ marginBottom: 8 }}>
            <div>
              <div className="rail-eyebrow">Prueba por lote</div>
              <h3>Secuencia y encendido total</h3>
            </div>
            <div style={{ fontSize: 11, color: '#8fa1b9' }}>
              Valor por defecto: 20 s. Aplica al botón <b>Probar</b> y a las pruebas por lote.
            </div>
          </div>
          <div className="row" style={{ alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <HoldButton
              className="btn primary"
              disabled={!!active || !!batchMode || estopActive || !enabledItems.length}
              holdMs={2000}
              title="Mantenga presionado para iniciar la secuencia"
              onConfirm={runSequence}
            >
              Probar todos en secuencia
            </HoldButton>
            <HoldButton
              className="btn"
              disabled={!!active || !!batchMode || estopActive || !enabledItems.length}
              holdMs={2000}
              title="Mantenga presionado para energizar todos"
              onConfirm={runAll}
            >
              Encender todos {testSeconds}s
            </HoldButton>
            {batchMode && (
              <button className="btn danger" onClick={stopBatch}>
                Detener {batchMode === 'sequence' ? 'secuencia' : 'prueba'}
              </button>
            )}
            {batchMode && (
              <span className="pill accent">
                Total: {batchRemaining}s
              </span>
            )}
            {!batchMode && (
              <span className="pill">
                {enabledItems.length} dispositivos · secuencia {enabledItems.length * testSeconds}s
              </span>
            )}
          </div>
          {batchMode && (
            <div style={{ marginTop: 10 }} aria-live="polite">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>
                  {batchMode === 'sequence' ? `Secuencia · ${active ?? 'preparando'}` : 'Todos los dispositivos'}
                </span>
                <span className="mono" style={{ fontSize: 12 }}>{batchRemaining}s restantes</span>
              </div>
              <div className="progress-track" style={{ height: 12, marginTop: 6 }}>
                <div
                  className="progress-fill"
                  style={{ width: `${batchProgress}%`, background: '#f59e0b' }}
                />
              </div>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 4, fontSize: 10, color: '#8fa1b9' }}>
                <span>{Math.round(batchProgress)}% completado</span>
                <span>
                  {batchMode === 'sequence'
                    ? `${enabledItems.length} dispositivos · ${testSeconds}s c/u`
                    : `Rango 20 A · ${testSeconds}s`}
                </span>
              </div>
            </div>
          )}
          <div style={{ fontSize: 11, color: '#8fa1b9', marginTop: 8 }}>
            Secuencia: un dispositivo a la vez, {testSeconds}s por dispositivo. Todos a la vez: salidas
            encendidas {testSeconds}s con rango 20 A; solo el dispositivo del canal 20 A tendrá lectura válida.
          </div>
        </div>

        <div className="card" style={{ marginBottom: 12, minWidth: 0 }}>
          <div className="manual-section-head" style={{ marginBottom: 8 }}>
            <div>
              <div className="rail-eyebrow">Monitoreo</div>
              <h3>Instrumentos de la estación</h3>
            </div>
            <span className="pill">Lectura en vivo</span>
          </div>
          <DeviceCards
            values={values}
            limits={Object.fromEntries(items.map(c => [c.name, { min: c.min, max: c.max }]))}
            components={items}
            plcConnected={devices.data.plc?.connected === true}
            phase="MANUAL"
            active={active}
            remaining={remaining}
            seconds={testSeconds}
            lastResults={lastResults}
          />
        </div>

        <div className="card" style={{ marginBottom: 12, minWidth: 0 }}>
          <div className="manual-section-head" style={{ marginBottom: 8 }}>
            <div>
              <div className="rail-eyebrow">Hardware manual</div>
              <h3>Salidas app → PLC</h3>
            </div>
            <button type="button" className="btn sm" onClick={allOutputsOff} disabled={outBusy !== null}>
              {outBusy === 'ALL' ? 'Apagando…' : 'Todo OFF'}
            </button>
          </div>
          <div style={{ overflow: 'auto' }}>
            <table className="grid" style={{ minWidth: 560 }}>
              <thead>
                <tr><th>Variable app</th><th>Salida PLC</th><th>Estado</th><th>Control</th></tr>
              </thead>
              <tbody>
                {(outputMeta.length ? outputMeta : Object.keys(outputMap).map(key => ({ key, label: key }))).map(meta => {
                  const q = outputMap[meta.key] ?? '—';
                  const on = q !== '—' && plcOutputs[q] === true;
                  const busy = outBusy === meta.key || outBusy === 'ALL';
                  return (
                    <tr key={meta.key}>
                      <td><b>{meta.key}</b><div style={{ fontSize: 10, color: '#8fa1b9' }}>{meta.label}</div></td>
                      <td className="mono">{q}</td>
                      <td><span className={`pill ${on ? 'on' : 'off'}`}>{on ? 'ENERGIZADA' : 'APAGADA'}</span></td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <HoldButton
                            className="btn sm accent"
                            disabled={busy || on}
                            holdMs={1500}
                            title="Mantenga presionado para energizar"
                            onConfirm={() => manualOutput(meta.key, true)}
                          >ON</HoldButton>
                          <button type="button" className="btn sm" disabled={busy || !on} onClick={() => manualOutput(meta.key, false)}>OFF</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!outputMeta.length && !Object.keys(outputMap).length && (
                  <tr><td colSpan={4} style={{ textAlign: 'center', color: '#8fa1b9' }}>Sin mapa de salidas. Revise Configuración → Salidas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11, color: '#8fa1b9', marginTop: 8 }}>
            Cada ON escribe DB100.QB y también intenta Q física. Si Q no cambia, agregue en FC1:
            <code> "QB0" := "DB100".QB0; </code> y lo mismo para QB1–QB3.
          </div>
        </div>

        <LiveHardwarePanel hardwareReady={hardwareReady} hipotStatus={hipotStatus} />

        <div className="card" style={{ marginTop: 12, minWidth: 0 }}>
          <div className="manual-section-head" style={{ marginBottom: 8 }}>
            <div>
              <div className="rail-eyebrow">Lectura directa</div>
              <h3>Variables PLC configuradas</h3>
            </div>
            <button className="btn sm" onClick={loadPlcTags}>Actualizar</button>
          </div>
          {plcTagsMsg && <div className="alert warn" style={{ marginBottom: 8 }}>{plcTagsMsg}</div>}
          <div style={{ overflow: 'auto', maxHeight: 260 }}>
            <table className="grid" style={{ minWidth: 620 }}>
              <thead>
                <tr><th>Nombre</th><th>DB</th><th>Offset</th><th>Tipo</th><th>Online</th><th>Valor</th></tr>
              </thead>
              <tbody>
                {plcTags.map((t: any) => (
                  <tr key={t.id ?? t.name}>
                    <td><b>{t.name}</b></td>
                    <td>DB{t.db}</td>
                    <td>{t.offset}</td>
                    <td><span className="pill" style={{ fontSize: 11 }}>{t.type}</span></td>
                    <td>
                      <span className={`pill ${t.online ? 'on' : 'off'}`} style={{ fontSize: 11 }}>
                        {t.online ? 'En línea' : 'Sin lectura'}
                      </span>
                    </td>
                    <td className="mono">
                      {t.value !== null && t.value !== undefined ? String(t.value) : '—'}
                      {!t.online && t.error && (
                        <div title={String(t.error)} style={{ fontSize: 10, color: '#fca5a5', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {String(t.error)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!plcTags.length && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: '#8fa1b9' }}>
                    Sin variables. Use Configuración → PLC → Cargar DB100.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ marginTop: 12, minWidth: 0 }}>
          <AppVariableMap compact />
        </div>

        <div className="card" style={{ marginTop: 12, marginBottom: 12, minWidth: 0 }}>
          <div className="manual-section-head" style={{ marginBottom: 8 }}>
            <div>
              <div className="rail-eyebrow">Etiqueta</div>
              <h3>Imprimir etiqueta manual</h3>
            </div>
            <span className="pill">Datos de la prueba actual</span>
          </div>
          <div className="row" style={{ alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            <div className="field" style={{ flex: '1 1 180px' }}>
              <label>Serie</label>
              <input className="input" value={manualSerial} onChange={e => setManualSerial(e.target.value)} placeholder="Serie de la unidad" />
            </div>
            <div className="field" style={{ flex: '1 1 180px' }}>
              <label>Lote / batch</label>
              <input className="input" value={manualBatch} onChange={e => setManualBatch(e.target.value)} placeholder="Lote" />
            </div>
            <button className="btn primary" disabled={!recipe} onClick={printManualLabel}>
              Imprimir etiqueta
            </button>
          </div>
          {printMsg && <div className="alert ok" style={{ marginTop: 8 }}>{printMsg}</div>}
          <div style={{ fontSize: 11, color: '#8fa1b9', marginTop: 8 }}>
            Usa la plantilla predeterminada. Si falta un dato, ese campo sale en blanco y la etiqueta
            sí se imprime. Al terminar una secuencia completa se intenta imprimir automáticamente.
          </div>
        </div>
      </SplitLayout>

      <AnimatePresence>
        {pending && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 6000, padding: 16 }}
            onClick={() => setPending(null)}
          >
            <motion.div
              initial={{ scale: 0.96, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0 }}
              className="card" style={{ width: 'min(420px, 96vw)' }}
              onClick={e => e.stopPropagation()}
            >
              <h3>{pending === 'START' ? 'Iniciar Hipot' : 'Detener Hipot'}</h3>
              <p className="page-sub" style={{ marginBottom: 16 }}>
                {pending === 'START'
                  ? 'Se aplicará alta tensión a la unidad. Verifique que el área esté despejada.'
                  : 'Se detendrá la prueba de Hipot en curso.'}
              </p>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn" onClick={() => setPending(null)}>Cancelar</button>
                <button className={`btn ${pending === 'START' ? 'ok' : 'danger'}`} onClick={runPending}>
                  {pending === 'START' ? 'Iniciar Hipot' : 'Detener Hipot'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
