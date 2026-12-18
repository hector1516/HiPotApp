import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { mapHipotStatus } from '../hardware/statusModels';
import { useDevices } from '../hooks/useDevices';
import { DeviceBackdrop } from '../components/DeviceBackdrop';
import './station-redesign.css';

export function TestScreen({ phase, recipe, values, limits, onStop, aborting = false, activeComponent, serial }: {
  phase: 'PLC_RUNNING' | 'HIPOT_RUNNING';
  recipe: any;
  values: Record<string, number>;
  limits: Record<string, { min: number; max: number }>;
  onStop: () => void;
  aborting?: boolean;
  activeComponent?: string | null;
  serial?: string;
}) {
  const [secs, setSecs] = useState(0);
  const devices = useDevices();
  const hipot = devices.data.hipot ?? {};
  const panelHipot = mapHipotStatus(
    hipot,
    devices.data.hipot_live ?? {},
    null,
    phase === 'HIPOT_RUNNING',
    phase,
  );
  const estopActive = !!devices.data.estop?.active;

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

  return (
    <div className="station-page station-home station-test">
      <DeviceBackdrop device={activeDevice} estop={estopActive} />
      <div className="station-aura" aria-hidden="true" />

      <main className="station-main station-home-main">
        <div className="station-home-center">
          {estopActive ? (
            <div className="station-estop-block">
              <div className="station-estop-text">PARO DE EMERGENCIA</div>
              <div className="station-live-detail">
                ESTACIÓN BLOQUEADA · Botón físico presionado. Acciones eléctricas bloqueadas;
                se puede navegar, pero no iniciar pruebas.
              </div>
            </div>
          ) : (
            <>
              <div className="live-state run">{isPlc ? 'ELÉCTRICA' : 'MIDIENDO'}</div>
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

              <div className="time-progress station-test-time">
                <div className="time-progress-head">
                  <span>Tiempo transcurrido</span>
                  <b>{mm}:{ss}</b>
                </div>
                <div className="time-track">
                  <motion.div
                    className="time-bar-fill station-test-bar"
                    animate={{ x: ['-110%', '320%'] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: [0.45, 0, 0.55, 1] }}
                  />
                </div>
              </div>

              {gauges.length ? (
                <div className="station-readouts station-test-readouts">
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
                <div className="station-empty station-test-empty">
                  <b>Esperando lecturas del PLC…</b>
                  <span>Los indicadores aparecerán cuando el PLC publique los valores de cada componente.</span>
                </div>
              )}

              <button className="btn danger station-test-stop" onClick={onStop} disabled={aborting}>
                {aborting ? 'Abortando…' : 'Parar prueba'}
              </button>
              {aborting && (
                <div className="station-live-detail station-test-aborting">
                  Apagando salidas y enviando RESET al Hipot.
                </div>
              )}
            </>
          )}
        </div>

        <div className="station-foot">
          <div className="meta">
            <div><span>Receta</span><b>{recipe?.model ?? '—'}</b></div>
            <div><span>Serie</span><b>{serial || '—'}</b></div>
            <div><span>Fase</span><b>{isPlc ? 'Eléctrica' : 'Hipot'}</b></div>
            <div><span>Tiempo</span><b>{mm}:{ss}</b></div>
          </div>
        </div>
      </main>
    </div>
  );
}
