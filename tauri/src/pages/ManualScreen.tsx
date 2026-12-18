import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { HoldButton, HoldSurface } from '../components/HoldButton';
import { useDevices } from '../hooks/useDevices';
import './manual-redesign.css';

type DeviceResult = { value: number | null; within: boolean | null; at: string };
type ComponentItem = { name: string; min: number; max: number; enabled: boolean };

export function ManualScreen({ onBack, hardwareReady }: { onBack: () => void; hardwareReady?: boolean }) {
  const [recipes, setRecipes] = useState<any[]>([]);
  const [rid, setRid] = useState<number | null>(null);
  const [voltage, setVoltage] = useState(120);
  const [serial, setSerial] = useState('');
  const [batch, setBatch] = useState('');
  const [hipotKv, setHipotKv] = useState('1.50');
  const [hipotMa, setHipotMa] = useState('4.216');
  const [badge, setBadge] = useState<'ready' | 'pass' | 'fail'>('ready');
  const [holding, setHolding] = useState(false);
  const [tested, setTested] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgOk, setMsgOk] = useState(false);
  const [devResults, setDevResults] = useState<Record<string, DeviceResult>>({});
  const [activeDev, setActiveDev] = useState<string | null>(null);
  const [activeProgress, setActiveProgress] = useState<number | null>(null);
  const [hipotProgress, setHipotProgress] = useState<number | null>(null);
  const [hipotRemainingSeconds, setHipotRemainingSeconds] = useState(0);
  const [err, setErr] = useState('');

  const devices = useDevices();
  const estopActive = devices.data.estop?.active === true;
  const detailRef = useRef<any>(null);

  useEffect(() => {
    invoke<any[]>('list_recipes').then(list => {
      const arr = Array.isArray(list) ? list : [];
      setRecipes(arr);
      if (arr[0] && rid === null) setRid(arr[0].id);
    }).catch(() => {});
  }, []);

  const recipe = recipes.find(r => r.id === rid) ?? null;

  useEffect(() => {
    if (!recipe) { detailRef.current = null; return; }
    invoke<any>('get_recipe_by_model', { model: recipe.model }).then(d => { detailRef.current = d; }).catch(() => { detailRef.current = null; });
  }, [recipe?.model]);

  const items: ComponentItem[] = (detailRef.current?.components ?? []).map((c: any) => ({
    name: c.name, min: c.min, max: c.max, enabled: c.enabled !== false,
  }));
  const enabledItems = items.filter((c): c is ComponentItem => c.enabled);

  // Al cambiar receta, limpiar resultados de dispositivos.
  useEffect(() => {
    setDevResults({});
    setTested(false);
    setBadge('ready');
  }, [rid]);

  const hipotVoltage = () => Number(detailRef.current?.hipot_voltage ?? hipotKv);
  const hipotCurrent = () => Number(detailRef.current?.hipot_current_max ?? hipotMa);
  const hipotTime = () => Number(detailRef.current?.hipot_time ?? 10);

  const waitHipotResult = async (
    timeoutSeconds: number,
    onProgress?: (remainingSeconds: number) => void,
  ) => {
    const started = Date.now();
    const timeoutMs = Math.max(30, timeoutSeconds + 30) * 1000;
    while (Date.now() - started < timeoutMs) {
      const elapsedSeconds = (Date.now() - started) / 1000;
      const remainingSeconds = Number.isFinite(timeoutSeconds) && timeoutSeconds > 0
        ? Math.max(0, timeoutSeconds - elapsedSeconds)
        : 0;
      onProgress?.(remainingSeconds);
      await new Promise(res => setTimeout(res, 500));
      const r = await invoke<any>('hipot_command', { command: 'TD?' });
      if (!r) continue;
      if (r?.parsed?.pass !== undefined) return r;
    }
    return null;
  };

  const runHipot = async () => {
    if (estopActive) { setMsg('Paro de emergencia activo. Libere el botón físico.'); setMsgOk(false); return; }
    setErr(''); setMsg(''); setHolding(true); setHipotProgress(100);
    try {
      const v = hipotVoltage(); const i = hipotCurrent(); const t = hipotTime();
      if (!Number.isFinite(v) || v <= 0 || v > 5000) throw new Error('Voltaje Hipot inválido.');
      if (!Number.isFinite(i) || i <= 0 || i > 20) throw new Error('Corriente Hipot inválida.');
      const prep = await invoke<any>('hipot_prepare', { voltage: v, currentMax: i, time: t });
      if (prep?.error || prep?.ok === false) throw new Error(prep?.error ?? 'No se pudo preparar el Hipot');
      const started = await invoke<any>('hipot_test', { action: 'START' });
      if (!started) return;
      const result = await waitHipotResult(t, (remaining) => {
        setHipotRemainingSeconds(Math.ceil(remaining));
        // El líquido se vacía con el tiempo restante del Hipot.
        setHipotProgress(Number.isFinite(t) && t > 0 ? Math.max(0, (remaining / t) * 100) : 0);
      });
      if (!result) { setMsg('Hipot sin resultado final.'); setMsgOk(false); setBadge('ready'); return; }
      const pass = result.parsed?.pass === true;
      setBadge(pass ? 'pass' : 'fail');
      setTested(true);
      setMsg(pass ? 'Hipot PASS' : 'Hipot FAIL');
      setMsgOk(pass);
    } catch (e: any) {
      setErr(String(e?.message ?? e));
      setMsg('Error en Hipot'); setMsgOk(false); setBadge('ready');
    } finally {
      setHolding(false);
      setHipotProgress(null);
      setHipotRemainingSeconds(0);
    }
  };

  const outputKeyFor = (name: string) => name.toUpperCase() === 'DEFROST' ? 'HEATERS' : name.toUpperCase();

  const runDevice = async (name: string, min: number, max: number) => {
    if (activeDev || estopActive) return;
    setActiveDev(name);
    setActiveProgress(100);
    setErr('');
    const total = 5;
    let lastValue: number | null = null;
    let within: boolean | null = null;
    const voltageKey = voltage < 150 ? 'KM2_120' : 'KM1_220';
    try {
      const outputKey = outputKeyFor(name);
      const otherVoltageKey = voltage < 150 ? 'KM1_220' : 'KM2_120';
      // Antes de medir cualquier dispositivo: apagar todas las salidas.
      // Si el PLC no responde, se sigue con el flujo normal (el error queda
      // en la consola); la seguridad la cubre el E-stop.
      try {
        const off = await invoke<any>('plc_manual_all_off');
        if (off?.error) console.warn('[manual] plc_manual_all_off:', off.error);
      } catch (e: any) {
        console.warn('[manual] plc_manual_all_off falló:', e?.message ?? e);
      }
      await invoke<any>('plc_manual_output', { key: otherVoltageKey, value: false });
      await invoke<any>('plc_manual_output', { key: voltageKey, value: true });
      await invoke<any>('plc_manual_output', { key: outputKey, value: true });
      const started = Date.now();
      for (;;) {
        // El relleno se vacía con el tiempo restante de la medición.
        const elapsed = (Date.now() - started) / 1000;
        setActiveProgress(Math.max(0, (1 - elapsed / total) * 100));
        if (elapsed >= total) break;
        await new Promise(res => setTimeout(res, 500));
        const io = await invoke<any>('plc_io_status');
        const value = io?.analog?.IA1 ?? io?.analog?.IA2 ?? io?.analog?.IA3;
        if (typeof value === 'number' && Number.isFinite(value)) lastValue = value;
      }
      within = lastValue != null && lastValue >= min && lastValue <= max;
      setDevResults(prev => ({ ...prev, [name]: { value: lastValue, within, at: new Date().toLocaleTimeString() } }));
      setBadge(within ? 'pass' : 'fail');
      setTested(true);
      setMsg(within ? `${name} DENTRO` : `${name} FUERA`);
      setMsgOk(!!within);
    } catch (e: any) {
      setErr(String(e?.message ?? e));
      setDevResults(prev => ({ ...prev, [name]: { value: null, within: null, at: new Date().toLocaleTimeString() } }));
      setMsg(`Error ${name}`); setMsgOk(false);
    } finally {
      try { await invoke<any>('plc_manual_output', { key: outputKeyFor(name), value: false }); } catch {}
      try { await invoke<any>('plc_manual_output', { key: voltageKeyFor(name), value: false }); } catch {}
      setActiveProgress(null);
      setActiveDev(null);
    }
  };

  const voltageKeyFor = (name: string) => voltage < 150 ? 'KM2_120' : 'KM1_220';

  const printLabel = async () => {
    if (!recipe) { setMsg('Seleccione una receta.'); setMsgOk(false); return; }
    const now = new Date();
    const data = {
      model: recipe.model, serial_number: serial.trim(), batch_number: batch.trim(),
      final_status: badge === 'pass' ? 'GOOD' : badge === 'fail' ? 'BAD' : '—',
      date: now.toLocaleDateString('es-MX'), time: now.toLocaleTimeString('es-MX'),
      operator_name: '', duration: String(hipotTime()), voltage: String(voltage),
      fan_value: devResults['FAN']?.value ?? '',
      door_value: devResults['DOOR']?.value ?? '',
      frame_value: devResults['FRAME']?.value ?? '',
      drain_value: devResults['DRAIN']?.value ?? '',
      defrost_value: devResults['DEFROST']?.value ?? '',
      light_value: devResults['LIGHT']?.value ?? '',
      total_value: '', plc_pass: badge === 'pass' ? 'PASS' : 'FAIL', hipot_pass: badge === 'pass' ? 'PASS' : 'FAIL',
    };
    try {
      const r = await invoke<any>('print_manual_label', { data });
      if (r?.error) throw new Error(r.error);
      setMsg('Etiqueta enviada a la impresora.'); setMsgOk(true);
    } catch (e: any) {
      setErr(String(e?.message ?? e)); setMsg('Error al imprimir'); setMsgOk(false);
    }
  };

  const fmt = (v: number | null) => v == null || !Number.isFinite(v) ? '—' : v.toFixed(3);

  return (
    <section className="win manual-win" style={{ display: 'flex' }}>
      <div className="win-chrome">
        <span className="win-dots"><i></i><i></i><i></i></span>
        <span className="win-title">Manual · Estación de pruebas</span>
        <button className="win-close" type="button" onClick={onBack} aria-label="Cerrar">×</button>
      </div>
      <div className="win-body manual-body">
        <div className="manual-top">
          <div className="manual-field">
            <label>Receta</label>
            <select className="manual-select" value={rid ?? ''} onChange={e => setRid(+e.target.value)}>
              {recipes.map(r => <option key={r.id} value={r.id}>{r.model}</option>)}
              {!recipes.length && <option value="">Sin recetas</option>}
            </select>
          </div>
          <div className="manual-field">
            <label>Voltaje</label>
            <select className="manual-select" value={voltage} onChange={e => setVoltage(+e.target.value)}>
              <option value="110">110 V</option>
              <option value="120">120 V</option>
              <option value="220">220 V</option>
            </select>
          </div>
          <button className="btn manual-print" onClick={printLabel} disabled={!recipe}>Probar impresión</button>
          <div className="manual-count">{enabledItems.length} dispositivos</div>
          {estopActive && (
            <div className="manual-estop">
              PARO DE EMERGENCIA PRESIONADO · Acciones eléctricas bloqueadas
            </div>
          )}
        </div>

        <HoldSurface
          className={`manual-hipot${tested ? ' tested' : ''}${holding ? ' holding' : ''}`}
          holdMs={2000}
          disabled={holding || estopActive || badge !== 'ready'}
          aria-label="Mantener presionado para iniciar el Hipot"
          fillProgress={hipotProgress}
          active={holding}
          onConfirm={() => { runHipot(); }}
        >
          <div className="eyebrow">Hipot 3865 · Manual</div>
          <div className="val">{hipotKv}<span>kV</span></div>
          <div className="mA"><b>{hipotMa}</b> mA</div>
          <div className={`badge ${badge === 'pass' ? '' : badge === 'fail' ? '' : 'ready'}`} id="manualBadge">
            {badge === 'ready' ? 'LISTO' : badge === 'pass' ? 'PASS' : 'FAIL'}
          </div>
          <div className="manual-hint">
            {holding && hipotRemainingSeconds > 0
              ? `Midiendo… ${hipotRemainingSeconds}s restantes`
              : 'Mantén presionado todo el recuadro · 2 s'}
          </div>
          <div className="manual-note">{recipe?.model ?? ''} · {voltage} V · {hipotTime()} s por dispositivo</div>
        </HoldSurface>

        <div className="device-grid" id="deviceGrid">
          {enabledItems.map(c => {
            const res = devResults[c.name];
            const measuring = activeDev === c.name;
            const within = res?.within;
            // Tiempo restante: el relleno se vacía de 100% a 0% en 5 s.
            const remainingSeconds = measuring && activeProgress != null
              ? Math.ceil((activeProgress / 100) * 5)
              : 5;
            return (
              <HoldSurface
                key={c.name}
                className={`device${tested ? ' tested' : ''}${measuring ? ' holding' : ''}${res && res.within === false ? '' : ''}`}
                disabled={measuring || estopActive || badge !== 'ready'}
                holdMs={2000}
                aria-label={`Mantener presionado para probar ${c.name}`}
                fillProgress={measuring ? activeProgress : null}
                active={measuring}
                onConfirm={() => runDevice(c.name, c.min, c.max)}
              >
                <div className="device-head">
                  <b>{c.name}</b>
                  <small>{measuring ? `${remainingSeconds}s` : `${fmt(c.min)}–${fmt(c.max)} A`}</small>
                </div>
                <div className="device-read">
                  <b>{res?.value == null ? '—' : fmt(res.value)}</b><span>A</span>
                </div>
                <div className="device-range">
                  Esperado: <b>{fmt(c.min)}–{fmt(c.max)} A</b>{' '}
                  {res == null ? null : (
                    <span> · {within === null ? 'N/D' : within ? <em className="ok">DENTRO</em> : <em className="bad">FUERA</em>}</span>
                  )}
                </div>
                <div className="device-action">{measuring ? 'Midiendo…' : tested ? (within === true ? 'DENTRO' : within === false ? 'FUERA' : 'LISTO') : 'Mantén presionado'}</div>
              </HoldSurface>
            );
          })}
          {!enabledItems.length && <div className="device" style={{ justifyContent: 'center', textAlign: 'center' }}>La receta no tiene dispositivos.</div>}
        </div>

        <div className="manual-foot">
          <div className="manual-meta"><b>{recipe?.model ?? '—'}</b> · {voltage} V · {hipotTime()} s por dispositivo</div>
          <div className={`manual-msg${msgOk ? ' ok' : ''}`}>{msg}</div>
        </div>
      </div>
    </section>
  );
}
