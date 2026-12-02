import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { invoke } from '@tauri-apps/api/core';
import { Gauge } from '../components/Gauge';
import { SplitLayout } from '../components/SplitLayout';
import { PageHeader } from '../components/PageHeader';
import { SafetyNote } from '../components/SafetyNote';
import { LiveHardwarePanel } from '../components/LiveHardwarePanel';
import { AppVariableMap } from '../components/AppVariableMap';
import { DeviceCards } from '../components/devices/DeviceCards';
import { askConfirm } from '../components/Feedback';
import { useDevices } from '../hooks/useDevices';

type PendingAction = 'START' | 'STOP' | null;

export function ManualScreen({ onBack, hardwareReady = true }: { onBack: () => void; hardwareReady?: boolean }) {
  const [recipes, setRecipes] = useState<any[]>([]);
  const [rid, setRid] = useState<number | null>(null);
  const [voltage, setVoltage] = useState(120);
  const [active, setActive] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, number>>({});
  const [testSeconds, setTestSeconds] = useState(20);
  const [remaining, setRemaining] = useState(0);
  const [lastResults, setLastResults] = useState<Record<string, { value: number | null; raw?: number; at: string; seconds: number }>>({});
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
  const devices = useDevices();
  const hipotStatus = devices.data.hipot ?? { connected: false };
  const estopActive = devices.data.estop?.active === true;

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
    if (value && !await askConfirm(`¿Energizar ${key}? Verifique que el área esté despejada.`)) return;
    setOutBusy(key);
    setErr('');
    try {
      const r = await invoke<any>('plc_manual_output', { key, value });
      if (r?.error) throw new Error(r.error);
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

  useEffect(() => {
    invoke('plc_set_mode', { mode: 2 }).catch(() => {});
    invoke<any[]>('list_recipes').then(list => {
      setRecipes(Array.isArray(list) ? list : []);
      if (list?.[0]) setRid(list[0].id);
    }).catch(() => {});
    return () => {
      invoke('plc_set_mode', { mode: 1 }).catch(() => {});
      invoke('plc_abort').catch(() => {});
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

  useEffect(() => {
    if (!hipotDevice && items.length) setHipotDevice(items[0].name);
  }, [hipotDevice, items]);

  const selectedHipotDevice = hipotDevice || items[0]?.name || '';
  const lastHipotResult = selectedHipotDevice ? lastHipot[selectedHipotDevice] : undefined;

  const writeOutput = async (key: string, value: boolean) => {
    const r = await invoke<any>('plc_manual_output', { key, value });
    if (r?.error) throw new Error(r.error);
  };

  const testOne = async (name: string, max: number) => {
    if (active) return;
    if (estopActive) {
      setErr('Paro de emergencia activo. Libere el botón físico antes de probar.');
      return;
    }
    const total = Math.max(1, Math.floor(Number(testSeconds) || 20));
    setActive(name); setErr(''); setRemaining(total);
    const outputKey = name.toUpperCase() === 'DEFROST' ? 'HEATERS' : name.toUpperCase();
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
    } catch (e: any) {
      setErr(String(e?.message ?? e));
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
      const r = await invoke<any>('hipot_test', { action: 'STATUS' });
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
      const text = String(status?.parsed?.status ?? '').toUpperCase();
      if (text.includes('PASS') || text.includes('FAIL') || text.includes('ABORT')) {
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

      <div className="field">
        <label>Receta</label>
        <select className="input" value={rid ?? ''} onChange={e => setRid(+e.target.value)}>
          {recipes.map(r => <option key={r.id} value={r.id}>{r.model} — {r.name}</option>)}
          {!recipes.length && <option value="">Sin recetas</option>}
        </select>
      </div>

      <div className="field">
        <label>Voltaje de prueba</label>
        <select className="input" value={voltage} onChange={e => setVoltage(+e.target.value)}>
          {[110, 120, 208, 220, 240].map(v => <option key={v} value={v}>{v} V</option>)}
        </select>
      </div>

      <div className="rail-kpi">
        <span className="label">Componentes</span>
        <span className="value">{items.length}</span>
      </div>
      <div className="rail-kpi">
        <span className="label">Hipot</span>
        <span className="value">{hipotStatus.connected ? 'Conectado' : 'Sin conexión'}</span>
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
      <SplitLayout className="manual-panel" aside={aside}>
        <PageHeader
          eyebrow="Hardware · Manual"
          title="Prueba componente por componente"
          subtitle="Solo un componente activo a la vez. Los resultados no se registran."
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

        <div className="card" style={{ marginBottom: 12, borderLeft: '4px solid var(--accent)' }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div className="rail-eyebrow" style={{ margin: 0 }}>Hardware manual</div>
              <h3 style={{ margin: '2px 0 0 0' }}>Hipot 3865</h3>
            </div>
            <span className={`pill ${hipotStatus?.connected ? 'on' : 'off'}`}>
              {hipotStatus?.connected ? 'Serial en línea' : 'Sin conexión'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, marginTop: 10 }}>
            <div className="live-metric"><span>Voltaje receta</span><b>{detail?.hipot_voltage ?? '—'} V</b></div>
            <div className="live-metric"><span>Corriente máx.</span><b>{detail?.hipot_current_max ?? '—'} mA</b></div>
            <div className="live-metric"><span>Dwell</span><b>{detail?.hipot_time ?? '—'} s</b></div>
            <div className="live-metric"><span>Puerto</span><b>{hipotStatus?.port ?? '—'} · {hipotStatus?.baud ?? '—'}</b></div>
          </div>

          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: '1 1 130px' }}>
              <label>Voltaje Hipot (V)</label>
              <input className="input" inputMode="decimal" value={hipotVoltage}
                onChange={e => setHipotVoltage(e.target.value)} />
            </div>
            <div className="field" style={{ flex: '1 1 130px' }}>
              <label>Corriente (mA)</label>
              <input className="input" inputMode="decimal" value={hipotCurrent}
                onChange={e => setHipotCurrent(e.target.value)} />
            </div>
            <div className="field" style={{ flex: '1 1 110px' }}>
              <label>Tiempo (s)</label>
              <input className="input" inputMode="decimal" value={hipotTime}
                onChange={e => setHipotTime(e.target.value)} />
            </div>
          </div>

          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: '0 1 220px' }}>
              <label>Dispositivo para Hipot</label>
              <select className="input" value={selectedHipotDevice} onChange={e => setHipotDevice(e.target.value)}>
                {items.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                {!items.length && <option value="">Sin componentes</option>}
              </select>
            </div>
            <button className="btn ok" disabled={estopActive} onClick={() => setPending('START')}>Iniciar Hipot</button>
            <button className="btn danger" onClick={() => setPending('STOP')}>Detener</button>
            <button className="btn" onClick={() => hipotCmd('STATUS')}>Consultar estado</button>
          </div>

          {lastHipotResult && (
            <div className="card" style={{ marginTop: 10, padding: 8, background: 'var(--surface-2)' }}>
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
            <div className="rail-status" style={{ marginTop: 8, alignItems: 'flex-start', fontSize: 11 }}>
              <span className={`dot ${hipot.parsed?.pass === false ? 'bad' : hipot.parsed?.pass ? 'ok' : 'warn'}`} />
              <span className="mono" style={{ wordBreak: 'break-all' }}>{hipot.raw || '—'}</span>
            </div>
          )}
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
            Usa el voltaje, límite de corriente y tiempo de la receta seleccionada. Si faltan, el Hipot no inicia.
            El Hipot se aplica a la unidad completa; el resultado se guarda asociado al dispositivo seleccionado.
          </div>
          <SafetyNote compact />
        </div>

        <div className="card" style={{ marginBottom: 12, minWidth: 0 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <div>
              <div className="rail-eyebrow" style={{ margin: 0 }}>Hardware manual</div>
              <h3 style={{ margin: '2px 0 0 0' }}>Salidas app → PLC</h3>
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
                      <td><b>{meta.key}</b><div style={{ fontSize: 10, color: 'var(--muted)' }}>{meta.label}</div></td>
                      <td className="mono">{q}</td>
                      <td><span className={`pill ${on ? 'on' : 'off'}`}>{on ? 'ENERGIZADA' : 'APAGADA'}</span></td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <button type="button" className="btn sm accent" disabled={busy || on} onClick={() => manualOutput(meta.key, true)}>ON</button>
                          <button type="button" className="btn sm" disabled={busy || !on} onClick={() => manualOutput(meta.key, false)}>OFF</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!outputMeta.length && !Object.keys(outputMap).length && (
                  <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--muted)' }}>Sin mapa de salidas. Revise Configuración → Salidas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
            Cada ON escribe DB100.QB y también intenta Q física. Si Q no cambia, agregue en FC1:
            <code> "QB0" := "DB100".QB0; </code> y lo mismo para QB1–QB3.
          </div>
        </div>

        <LiveHardwarePanel hardwareReady={hardwareReady} hipotStatus={hipotStatus} />

        <div className="card" style={{ marginTop: 12, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <div>
              <div className="rail-eyebrow" style={{ margin: 0 }}>Lectura directa</div>
              <h3 style={{ margin: '2px 0 0 0' }}>Variables PLC configuradas</h3>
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
                        <div title={String(t.error)} style={{ fontSize: 10, color: 'var(--bad)', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {String(t.error)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!plcTags.length && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)' }}>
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
          <div className="row" style={{ alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
            <div className="field" style={{ flex: '0 1 180px' }}>
              <label>Duración de prueba manual (s)</label>
              <input className="input" inputMode="numeric" value={testSeconds}
                onChange={e => setTestSeconds(Math.max(1, Math.min(3600, Number(e.target.value) || 20)))} />
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
              Valor por defecto: 20 s. Aplica al botón <b>Probar</b> de cada dispositivo.
            </div>
          </div>
        </div>

        {!recipe ? (
          <div className="card" style={{ textAlign: 'center', padding: 40 }}>
            <div className="page-title" style={{ fontSize: 18 }}>Seleccione una receta</div>
            <p className="page-sub">No hay recetas cargadas. Cree una receta en Configuración → Recetas para probar componentes.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
            {items.map(c => {
              const v = values[c.name];
              const last = lastResults[c.name];
              const measuring = active === c.name;
              const busy = !!active;
              return (
                <motion.div
                  key={c.name}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="card"
                  style={{
                    padding: 12,
                    opacity: c.enabled ? 1 : 0.5,
                    borderColor: measuring ? 'var(--accent)' : undefined,
                    background: measuring ? 'var(--accent-soft)' : undefined,
                  }}
                >
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <b style={{ fontSize: 14 }}>{c.name}</b>
                    <span className={`pill ${measuring ? 'accent' : ''}`}>
                      {measuring ? `${remaining}s restantes` : `${c.min}–${c.max} A`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0' }}>
                    <Gauge label={c.name} value={v ?? 0} min={c.min} max={c.max} size={124}
                      unknown={v === undefined || !Number.isFinite(v)} />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', minHeight: 32, marginTop: 4 }}>
                    {last
                      ? <>Último: <b>{last.value === null ? 'sin lectura' : `${last.value.toFixed(3)} A`}</b><br />{last.at} · {last.seconds} s · RAW {last.raw ?? '—'}</>
                      : 'Sin prueba registrada'}
                  </div>
                  <button
                    className={`btn ${measuring ? '' : 'primary'}`}
                    style={{ width: '100%', marginTop: 8 }}
                    disabled={busy || !c.enabled || estopActive}
                    title={estopActive ? 'Paro de emergencia activo' : undefined}
                    onClick={() => testOne(c.name, c.max)}
                  >
                    {measuring ? `Midiendo… ${remaining}s` : `Probar ${testSeconds}s`}
                  </button>
                </motion.div>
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
