import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { invoke } from '@tauri-apps/api/core';
import './boot-thought.css';

type BootStatus = {
  elapsed_ms: number;
  db_ready: boolean;
  db_initializing: boolean;
  db_error: string | null;
  local_instance: string;
  local_database: string;
  sql_service: { name: string; state: string; available: boolean };
  sql_browser: { name: string; state: string; available: boolean };
  remote: {
    online: boolean;
    state: string;
    message: string;
    server?: string;
    error?: string;
    checked_at?: string | null;
  };
};

type StepState = 'done' | 'active' | 'pending' | 'warn' | 'error';

type BootStepData = {
  key: string;
  title: string;
  short: string;
  detail: string;
  state: StepState;
};

function serviceText(state: string): string {
  const s = String(state).toUpperCase();
  if (s.includes('RUNNING')) return 'En ejecución';
  if (s.includes('START_PENDING') || s.includes('STARTING')) return 'Iniciando';
  if (s.includes('STOPPED')) return 'Detenido';
  if (s.includes('NOT_FOUND')) return 'No encontrado';
  return state || 'Verificando';
}

function serviceOk(state: string): boolean {
  return String(state).toUpperCase().includes('RUNNING');
}

function clock(ms: number): string {
  const total = Math.max(0, ms) / 1000;
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(Math.floor(total % 60)).padStart(2, '0');
  const tenth = Math.floor((total % 1) * 10);
  return `${mm}:${ss}.${tenth}`;
}

function stateText(state: StepState): string {
  switch (state) {
    case 'done':
      return 'completado';
    case 'active':
      return 'en curso';
    case 'warn':
      return 'con aviso';
    case 'error':
      return 'con error';
    default:
      return 'pendiente';
  }
}

export function BootGate({ onConfigure }: { onConfigure: () => void }) {
  const [status, setStatus] = useState<BootStatus | null>(null);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const lastRetry = useRef(0);
  const statusAt = useRef(0);
  const [, setTick] = useState(0);

  const load = async () => {
    try {
      const r = await invoke<BootStatus>('boot_status');
      statusAt.current = Date.now();
      setStatus(r);
      setError('');
    } catch (e: any) {
      setError(String(e?.message ?? e));
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(load, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!status || status.db_ready || status.db_initializing || retrying) return;
    const now = Date.now();
    if (now - lastRetry.current < 5000) return;
    lastRetry.current = now;
    setRetrying(true);
    invoke('db_retry')
      .catch(() => {})
      .finally(() => window.setTimeout(() => setRetrying(false), 800));
  }, [status, retrying]);

  useEffect(() => {
    if (status?.db_ready) return;
    const id = window.setInterval(() => setTick(t => t + 1), 100);
    return () => window.clearInterval(id);
  }, [status?.db_ready]);

  const retry = async () => {
    setRetrying(true);
    setError('');
    try {
      await invoke('db_retry');
      await load();
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setRetrying(false);
    }
  };

  const service = status?.sql_service;
  const browser = status?.sql_browser;
  const remote = status?.remote;
  const dbOk = status?.db_ready === true;
  const dbStarting = status?.db_initializing === true;
  const remoteOk = remote?.online === true;
  const remoteOff = remote?.state === 'offline' || remote?.state === 'error';
  const sqlOk = serviceOk(service?.state ?? '');

  const elapsedMs = status
    ? dbOk || !statusAt.current
      ? status.elapsed_ms
      : status.elapsed_ms + (Date.now() - statusAt.current)
    : 0;
  const elapsed = clock(elapsedMs);

  const steps: BootStepData[] = [
    {
      key: 'app',
      title: 'App',
      short: 'lista',
      detail: 'Proceso HiPotApp iniciado',
      state: 'done',
    },
    {
      key: 'sql',
      title: 'SQL',
      short: sqlOk ? 'listo' : dbOk ? 'sin servicio' : 'iniciando',
      detail: service ? `${service.name} · ${serviceText(service.state)}` : 'Consultando servicio…',
      state: sqlOk ? 'done' : dbOk ? 'warn' : 'active',
    },
    {
      key: 'db',
      title: 'HiPotDB',
      short: dbOk ? 'verificada' : status?.db_error ? 'error' : 'verificando',
      detail: dbOk
        ? 'HiPotDB lista'
        : dbStarting
          ? 'Migrando y verificando esquema…'
          : status?.db_error || 'Esperando conexión…',
      state: dbOk ? 'done' : status?.db_error ? 'error' : 'active',
    },
    {
      key: 'plc',
      title: 'PLC',
      short: 'al operar',
      detail: 'Conexión validada al iniciar una prueba',
      state: 'pending',
    },
    {
      key: 'hipot',
      title: 'Hipot',
      short: 'al iniciar',
      detail: 'Equipo validado al iniciar una prueba',
      state: 'pending',
    },
  ];

  const progressIndex = steps.reduce(
    (acc, step, index) => (step.state === 'pending' ? acc : index),
    0,
  );
  const progress = `${(progressIndex / (steps.length - 1)) * 80}%`;
  const trackStyle = { '--boot-progress': progress } as CSSProperties;

  const sqlDetail = service
    ? `${service.name} · ${serviceText(service.state)}`
    : 'Consultando servicio…';
  const instanceDetail = status
    ? `${status.local_instance} · ${status.local_database}`
    : 'Consultando instancia…';
  const remoteDetail = remoteOk
    ? `Conectado · ${remote?.server ?? ''}`
    : remote?.state === 'disabled'
      ? 'No configurado · modo local'
      : remoteOff
        ? 'No disponible · modo local'
        : 'Verificando…';
  const browserDetail = browser
    ? `${browser.name} · ${serviceText(browser.state)}`
    : 'No requerido en instancia local';

  return (
    <div className="boot-gate boot-gate-thought" role="dialog" aria-modal="true" aria-label="Inicio de HiPotApp">
      <img className="boot-watermark" src="logo.png" alt="" aria-hidden="true" />
      <div className={`boot-panel thought${dbOk ? ' is-done' : ''}`}>
        <div className="thought-head">
          <img className="thought-logo" src="logo.png" alt="" aria-hidden="true" />
          <h1 className="thought-live" aria-live="polite">
            {dbOk
              ? 'Estación lista'
              : status?.db_error
                ? 'No se pudo abrir la base local'
                : 'Iniciando estación'}
          </h1>
          <span className="thought-clock mono" aria-label={`Tiempo de arranque ${elapsed}`}>
            {elapsed}
          </span>
        </div>

        <p className="thought-sub">
          {dbOk
            ? 'Servicios verificados'
            : status?.db_error
              ? 'Revisa el servicio SQL o configura la conexión'
              : 'Comprobando servicios'}
        </p>

        <ol
          className="thought-track"
          style={trackStyle}
          aria-label="Etapas de arranque"
          aria-hidden={dbOk || undefined}
        >
          {steps.map(step => (
            <li
              key={step.key}
              className={`thought-step is-${step.state}`}
              aria-label={`${step.title}: ${stateText(step.state)}. ${step.detail}`}
              aria-current={step.state === 'active' ? 'step' : undefined}
            >
              <span className="thought-dot" aria-hidden="true" />
              <b>{step.title}</b>
              <small>{step.short}</small>
            </li>
          ))}
        </ol>

        {dbOk && (
          <div className="thought-summary" role="status" aria-live="polite">
            <b>✓ Sistema listo</b>
            <span>{status?.local_database ?? 'HiPotDB'} verificada · {elapsed}</span>
          </div>
        )}

        <div className="thought-services">
          <span><b>SQL</b>{sqlDetail}</span>
          <span><b>Instancia</b>{instanceDetail}</span>
          <span><b>Remoto</b>{remoteDetail}</span>
          <span><b>Browser</b>{browserDetail}</span>
        </div>

        {(error || status?.db_error) && (
          <div className="boot-error" role="alert">
            {error || status?.db_error}
          </div>
        )}

        <div className="boot-actions">
          <button type="button" className="btn" onClick={onConfigure}>Configurar SQL</button>
          <button type="button" className="btn primary" onClick={retry} disabled={retrying}>
            {retrying ? 'Reintentando…' : 'Reintentar'}
          </button>
        </div>

        <div className="boot-foot">
          <span>{remoteOk ? 'Servidor remoto conectado' : 'Modo local · la app funciona sin servidor remoto'}</span>
          <span>{status?.remote?.checked_at ? `Remoto ${status.remote.checked_at}` : ''}</span>
        </div>
      </div>
    </div>
  );
}

export default BootGate;
