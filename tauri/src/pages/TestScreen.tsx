import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { SafetyNote } from '../components/SafetyNote';
import { HipotStatus } from '../components/instruments/HipotStatus';
import { DeviceCards } from '../components/devices/DeviceCards';
import { mapHipotStatus } from '../hardware/statusModels';
import { useDevices } from '../hooks/useDevices';
import { DeviceBackdrop } from '../components/DeviceBackdrop';
import './station-redesign.css';

export function TestScreen({ phase, recipe, values, limits, onStop, hardwareReady = true, aborting = false, activeComponent }: {
  phase: 'PLC_RUNNING' | 'HIPOT_RUNNING';
  recipe: any;
  values: Record<string, number>;
  limits: Record<string, { min: number; max: number }>;
  onStop: () => void;
  hardwareReady?: boolean;
  aborting?: boolean;
  activeComponent?: string | null;
}) {
  const [secs, setSecs] = useState(0);
  const devices = useDevices();
  const plc = devices.data.plc ?? {};
  const hipot = devices.data.hipot ?? {};
  const panelHipot = mapHipotStatus(
    hipot,
    devices.data.hipot_live ?? {},
    null,
    phase === 'HIPOT_RUNNING',
    phase,
  );

  useEffect(() => {
    const id = setInterval(() => setSecs(s => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const isPlc = phase === 'PLC_RUNNING';
  const activeDevice = isPlc
    ? (activeComponent || Object.keys(values).slice(-1)[0] || recipe?.components?.[0]?.name || 'FAN')
    : 'Hipot';
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  const gauges = Object.entries(values);
  const title = isPlc ? 'Prueba eléctrica en curso' : 'Prueba Hipot en curso';

  const primary = gauges[0];
  const primaryValue = primary ? Number(primary[1]) : null;
  const total = gauges.reduce((sum, [, v]) => {
    const n = Number(v);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
  const heroValue = isPlc
    ? primaryValue !== null && Number.isFinite(primaryValue) ? primaryValue.toFixed(2) : '—'
    : panelHipot.voltage_kv !== null ? panelHipot.voltage_kv.toFixed(2) : '—';
  const heroUnit = isPlc ? 'A' : 'kV';
  const heroDetail = isPlc
    ? `PLC · ${primary ? primary[0] : 'sin lectura'} · ${gauges.length} componente${gauges.length === 1 ? '' : 's'}`
    : `Hipot 3865 · ${panelHipot.test_state}`;
  const hipotCurrent = panelHipot.current_ma !== null ? panelHipot.current_ma.toFixed(3) : '—';
  const hipotTime = panelHipot.time_s !== null ? panelHipot.time_s.toFixed(1) : '—';

  return (
    <div className="station-page station-test">
      <DeviceBackdrop device={activeDevice} />
      <div className="station-aura" aria-hidden="true" />

      <header className="station-head">
        <div>
          <div className="station-eyebrow">{isPlc ? 'Fase 2 de 2' : 'Fase 1 de 2'} · {title}</div>
          <div className="station-title">{isPlc ? 'Eléctrica' : 'Hipot'}</div>
        </div>
        <div className="station-chips">
          <span className={`station-chip ${hardwareReady ? 'ok' : 'bad'}`}>
            {hardwareReady ? 'Sistema listo' : 'SQL sin conexión'}
          </span>
          <span className="station-chip warn">{mm}:{ss}</span>
          <span className="station-chip">{recipe?.model ?? 'Sin receta'}</span>
          {aborting && <span className="station-chip bad">Abortando</span>}
        </div>
      </header>

      <div className="station-body station-test-body">
        <main className="station-main station-test-main">
          {devices.data.estop?.active ? (
            <>
              <div className="station-live-state run">PARO DE EMERGENCIA</div>
              <div className="station-live-value estop-locked-value">
                ESTACIÓN BLOQUEADA
              </div>
              <div className="station-live-current">
                <b>Botón físico presionado</b>
              </div>
              <div className="station-live-detail">
                Acciones eléctricas bloqueadas. Se puede navegar, pero no iniciar pruebas.
              </div>
            </>
          ) : (
            <>
              <div className="station-live-state run">{isPlc ? 'ELÉCTRICA' : 'MIDIENDO'}</div>
              <div className={`station-live-value ${isPlc ? 'electrical' : ''}`}>
                {heroValue}<span>{heroUnit}</span>
              </div>
              <div className="station-live-current">
                {isPlc ? (
                  <><b>{total.toFixed(2)}</b> A total</>
                ) : (
                  <><b>{hipotCurrent}</b> mA</>
                )}
              </div>
              <div className="station-live-detail">{heroDetail}</div>
            </>
          )}

          <div className="station-time">
            <div className="station-time-head">
              <span>Tiempo transcurrido</span>
              <b>{mm}:{ss}</b>
            </div>
            <div className="station-time-track">
              <motion.div
                className="station-time-fill"
                animate={{ x: ['-110%', '320%'] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
          </div>

          {gauges.length ? (
            <div className="station-readouts">
              {gauges.map(([k, v]) => {
                const lim = limits[k];
                const num = Number(v);
                const ok = lim && Number.isFinite(num) ? num >= lim.min && num <= lim.max : null;
                return (
                  <div key={k} className={`station-readout ${ok === false ? 'bad' : ok === true ? 'ok' : ''}`}>
                    <span>{k}</span>
                    <b>{Number.isFinite(num) ? num.toFixed(2) : '—'}</b>
                    <small>{lim ? `${lim.min}–${lim.max} A` : 'A'}</small>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="station-empty">
              <b>Esperando lecturas del PLC…</b>
              <span>Los indicadores aparecerán cuando el PLC publique los valores de cada componente.</span>
            </div>
          )}
        </main>

        <aside className="station-side station-test-side">
          <div className="station-side-block">
            <div className="station-side-title">Estado de la fase</div>
            <div className="station-status-list">
              <div className="station-status-row">
                <span className={`station-dot ${isPlc ? 'warn' : ''}`} />
                <span>Eléctrica <b>{isPlc ? 'midiendo' : 'pendiente'}</b></span>
              </div>
              <div className="station-status-row">
                <span className={`station-dot ${!isPlc ? 'warn' : 'ok'}`} />
                <span>Hipot <b>{!isPlc ? 'midiendo' : 'completada'}</b></span>
              </div>
              <div className="station-status-row">
                <span className={`station-dot ${plc.connected ? 'ok' : 'bad'}`} />
                <span>PLC <b>{plc.connected ? 'conectado' : 'sin conexión'}</b></span>
              </div>
              <div className="station-status-row">
                <span className={`station-dot ${hipot.connected ? 'ok' : 'bad'}`} />
                <span>Hipot <b>{hipot.connected ? 'conectado' : 'sin conexión'}</b></span>
              </div>
            </div>
          </div>

          {!isPlc && <SafetyNote />}

          <div className="station-instrument">
            {isPlc ? (
              <div className="station-instrument-card">
                <div className="station-instrument-title">
                  <b>Consumos por componente</b>
                  <span>PLC · tiempo real</span>
                </div>
                <DeviceCards
                  className="station-device-grid"
                  values={values}
                  limits={limits}
                  components={recipe?.components ?? []}
                  plcConnected={plc.connected === true}
                  phase="PLC_RUNNING"
                />
              </div>
            ) : (
              <div className="station-instrument-card">
                <div className="station-instrument-title">
                  <b>Hipot 3865</b>
                  <span>{heroUnit} · {hipotTime} s</span>
                </div>
                <HipotStatus data={panelHipot} />
              </div>
            )}
          </div>

          <div className="station-stop">
            <button className="btn danger" style={{ width: '100%' }} onClick={onStop} disabled={aborting}>
              {aborting ? 'Abortando…' : 'Parar prueba'}
            </button>
            <div className="station-note">
              <span className="dot warn" />
              <span>
                {aborting
                  ? 'Apagando salidas y enviando RESET al Hipot.'
                  : 'El hardware mide un componente a la vez.'}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
