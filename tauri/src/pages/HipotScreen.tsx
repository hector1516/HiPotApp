import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { PageHeader } from '../components/PageHeader';
import { SafetyNote } from '../components/SafetyNote';
import { HoldButton } from '../components/HoldButton';
import { useDevices } from '../hooks/useDevices';

type TerminalResult = {
  pass: boolean;
  status: string;
  voltage: number | null;
  current: number | null;
};

function num(value: any): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function fmtVoltage(value: number | null): string {
  if (value == null) return '—';
  return value >= 1000 ? (value / 1000).toFixed(2) : value.toFixed(0);
}

function voltageUnit(value: number | null): string {
  return value != null && value >= 1000 ? 'kV' : 'V';
}

function fmtCurrent(value: number | null): string {
  return value == null ? '—' : value.toFixed(3);
}

export function HipotScreen({
  onBack,
  recipe,
  hardwareReady = true,
}: {
  onBack: () => void;
  recipe: any;
  hardwareReady?: boolean;
}) {
  const devices = useDevices();
  const hipot = devices.data.hipot ?? {};
  const estopActive = devices.data.estop?.active === true;
  const [voltage, setVoltage] = useState(String(recipe?.hipot_voltage ?? 1500));
  const [current, setCurrent] = useState(String(recipe?.hipot_current_max ?? 5));
  const [time, setTime] = useState(String(recipe?.hipot_time ?? 10));
  const [live, setLive] = useState<any>(devices.data.hipot_live ?? {});
  const [running, setRunning] = useState(false);
  const [terminal, setTerminal] = useState<TerminalResult | null>(null);
  const [err, setErr] = useState('');
  const [printMsg, setPrintMsg] = useState('');
  const [diagMsg, setDiagMsg] = useState('');
  const [cmd, setCmd] = useState('*IDN?');
  const [resp, setResp] = useState<any>(null);
  const [printing, setPrinting] = useState(false);
  const printedRef = useRef(false);

  useEffect(() => {
    if (!recipe) return;
    setVoltage(String(recipe.hipot_voltage ?? 1500));
    setCurrent(String(recipe.hipot_current_max ?? 5));
    setTime(String(recipe.hipot_time ?? 10));
  }, [recipe?.id]);

  useEffect(() => {
    devices.refresh().catch(() => {});
  }, []);

  const showParsed = (parsed: any) => {
    if (!parsed || typeof parsed !== 'object' || !Object.keys(parsed).length) return;
    setLive(parsed);
    if (running && parsed.pass !== undefined) {
      const result: TerminalResult = {
        pass: parsed.pass === true,
        status: String(parsed.status ?? (parsed.pass === true ? 'PASS' : 'FAIL')).toUpperCase(),
        voltage: num(parsed.voltage),
        current: num(parsed.current),
      };
      setRunning(false);
      setTerminal(result);
      if (result.pass && !printedRef.current) {
        printedRef.current = true;
        void printHipot(result);
      }
    }
  };

  useEffect(() => {
    showParsed(devices.data.hipot_live);
  }, [devices.data.hipot_live]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(async () => {
      try {
        const r = await invoke<any>('hipot_command', { command: 'TD?' });
        if (!r?.error) showParsed(r?.parsed);
      } catch {
        // El siguiente snapshot o intento vuelve a consultar.
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [running]);

  const printHipot = async (result: TerminalResult) => {
    setPrinting(true);
    setErr('');
    setPrintMsg('');
    try {
      await invoke('print_hipot_result', {
        passed: true,
        voltage: result.voltage ?? 0,
        current: result.current ?? 0,
      });
      setPrintMsg('Etiqueta HiPot PASS enviada a la impresora.');
    } catch (e: any) {
      setErr(`Hipot PASS, pero falló la impresión: ${String(e?.message ?? e)}`);
    } finally {
      setPrinting(false);
    }
  };

  const start = async () => {
    if (!recipe || running || estopActive) return;
    const v = Number(voltage);
    const i = Number(current);
    const t = Number(time);
    if (!Number.isFinite(v) || v <= 0 || v > 5000) {
      setErr('Voltaje Hipot inválido: use 1–5000 V.');
      return;
    }
    if (!Number.isFinite(i) || i <= 0 || i > 20) {
      setErr('Corriente Hipot inválida: use 0.1–20 mA.');
      return;
    }
    if (!Number.isFinite(t) || t <= 0 || t > 180) {
      setErr('Tiempo Hipot inválido: use 1–180 s.');
      return;
    }
    setErr('');
    setPrintMsg('');
    setTerminal(null);
    setLive({});
    printedRef.current = false;
    try {
      const prep = await invoke<any>('hipot_prepare', { voltage: v, currentMax: i, time: t });
      if (prep?.error || prep?.ok === false) throw new Error(prep?.error ?? 'No se pudo preparar el Hipot');
      const startResult = await invoke<any>('hipot_test', { action: 'START' });
      if (startResult?.error) throw new Error(startResult.error);
      setRunning(true);
    } catch (e: any) {
      setRunning(false);
      setErr(String(e?.message ?? e));
    }
  };

  const stop = async () => {
    try {
      await invoke('hipot_test', { action: 'STOP' });
    } catch {}
    setRunning(false);
  };

  const probeHipot = async () => {
    setDiagMsg('');
    try {
      const r = await invoke<any>('hipot_probe');
      setResp(r);
      setDiagMsg(r?.connected ? 'Hipot respondiendo.' : 'Hipot sin respuesta.');
    } catch (e: any) {
      setDiagMsg(String(e?.message ?? e));
    }
  };

  const closePort = async () => {
    try {
      await invoke('hipot_close');
      setResp(null);
      setDiagMsg('Puerto Hipot cerrado.');
    } catch (e: any) {
      setDiagMsg(String(e?.message ?? e));
    }
  };

  const testZebra = async () => {
    setDiagMsg('');
    try {
      const cfg = await invoke<any>('get_config');
      const r = await invoke<string>('print_test_zebra', {
        printerIp: cfg?.printer_ip || '',
        printerPort: parseInt(cfg?.printer_port || '9100', 10),
        printerName: cfg?.printer_name || 'Zebra ZT231',
      });
      setDiagMsg(r === 'OK' ? 'Prueba enviada a la Zebra.' : r);
    } catch (e: any) {
      setDiagMsg(String(e?.message ?? e));
    }
  };

  const sendCmd = async (command: string) => {
    setCmd(command);
    try {
      const r = await invoke<any>('hipot_command', { command });
      setResp(r);
      if (r?.error) setDiagMsg(String(r.error));
    } catch (e: any) {
      setResp({ error: String(e?.message ?? e) });
      setDiagMsg(String(e?.message ?? e));
    }
  };

  const status = terminal?.status ?? (running ? String(live.status ?? 'MIDIENDO').toUpperCase() : 'IDLE');
  const pass = terminal?.pass === true;
  const fail = terminal?.pass === false;
  const displayVoltage = terminal?.voltage ?? num(live.voltage);
  const displayCurrent = terminal?.current ?? num(live.current);
  const consoleClass = pass ? 'pass' : fail ? 'fail' : running ? 'running' : 'idle';

  return (
    <div className="hipot-screen">
      <PageHeader
        eyebrow="Hardware · Hipot 3865"
        title="Proceso Hipot"
        subtitle="Lectura directa del 3865: voltaje, corriente y resultado."
        actions={<span className={`pill ${hipot.connected ? 'on' : 'off'}`}>{hipot.connected ? 'Hipot en línea' : 'Hipot sin conexión'}</span>}
        onBack={onBack}
      />

      {!hardwareReady && <div className="alert">Base de datos no disponible.</div>}
      {!recipe && <div className="alert warn">Seleccione una receta en Inicio para cargar los parámetros Hipot.</div>}
      {estopActive && <div className="alert warn"><b>Paro de emergencia activo.</b> Libere el botón antes de iniciar.</div>}
      {err && <div className="alert">{err}</div>}

      <div className={`hipot-console ${consoleClass}`}>
        <div className="hipot-status">{status}</div>
        <div className="hipot-value">
          {fmtVoltage(displayVoltage)}
          <span className="hipot-unit">{voltageUnit(displayVoltage)}</span>
        </div>
        <div className="hipot-current">
          {fmtCurrent(displayCurrent)} <span>mA</span>
        </div>
        <div className="hipot-caption">
          {terminal
            ? (pass ? 'Prueba Hipot aprobada' : 'Prueba Hipot rechazada')
            : running
              ? `Midiendo · ${recipe?.model ?? 'sin receta'}`
              : 'Listo para iniciar'}
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="row" style={{ alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          <div className="field" style={{ flex: '1 1 140px' }}>
            <label>Voltaje (V)</label>
            <input className="input" inputMode="decimal" value={voltage} disabled={running} onChange={e => setVoltage(e.target.value)} />
          </div>
          <div className="field" style={{ flex: '1 1 140px' }}>
            <label>Corriente máx. (mA)</label>
            <input className="input" inputMode="decimal" value={current} disabled={running} onChange={e => setCurrent(e.target.value)} />
          </div>
          <div className="field" style={{ flex: '1 1 120px' }}>
            <label>Tiempo (s)</label>
            <input className="input" inputMode="decimal" value={time} disabled={running} onChange={e => setTime(e.target.value)} />
          </div>
          <HoldButton
            className="btn ok"
            holdMs={2000}
            disabled={!recipe || running || estopActive || !hipot.connected}
            onConfirm={start}
          >
            Iniciar Hipot
          </HoldButton>
          <button className="btn danger" disabled={!running} onClick={stop}>Detener</button>
          <button className="btn" disabled={!terminal?.pass || printing} onClick={() => terminal?.pass && printHipot(terminal)}>
            {printing ? 'Imprimiendo…' : 'Imprimir resultado'}
          </button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8 }}>
          Mantenga presionado <b>Iniciar Hipot</b>. Al terminar en PASS se intenta imprimir automáticamente.
          El Hipot PASS solo se imprime si hay resultado real.
        </div>
        {printMsg && <div className="alert ok" style={{ marginTop: 8 }}>{printMsg}</div>}
        <SafetyNote compact />
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <div className="rail-eyebrow" style={{ margin: 0 }}>Diagnóstico</div>
            <h3 style={{ margin: '2px 0 0 0' }}>Comandos Hipot</h3>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={probeHipot}>Probar Hipot</button>
            <button className="btn sm" disabled={running} onClick={closePort}>Cerrar puerto</button>
            <button className="btn sm" onClick={testZebra}>Probar Zebra</button>
          </div>
        </div>

        <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          {['*IDN?', 'TD?', 'LF?', 'ST?', 'TEST', 'RESET'].map(c => (
            <button key={c} className="btn sm" onClick={() => sendCmd(c)}>{c}</button>
          ))}
        </div>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <input
            className="input"
            value={cmd}
            onChange={e => setCmd(e.target.value.toUpperCase())}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button className="btn" onClick={() => sendCmd(cmd)}>Enviar</button>
        </div>
        {diagMsg && <div className="alert" style={{ marginTop: 8 }}>{diagMsg}</div>}
        {resp && (
          <pre style={{ marginTop: 8, fontSize: 12, background: 'var(--surface-2)', padding: 8, borderRadius: 6, overflow: 'auto', maxHeight: 220 }}>
            {JSON.stringify(resp, null, 2)}
          </pre>
        )}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
          Mismos comandos que Configuración → Hipot. <b>TEST</b> energiza alto voltaje; <b>RESET</b> detiene.
        </div>
      </div>
    </div>
  );
}

export default HipotScreen;
