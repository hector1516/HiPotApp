import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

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
  const total = Math.max(0, Math.floor(ms / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function BootGate({ onConfigure }: { onConfigure: () => void }) {
  const [status, setStatus] = useState<BootStatus | null>(null);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const lastRetry = useRef(0);

  const load = async () => {
    try {
      const r = await invoke<BootStatus>('boot_status');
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

  return (
    <div className="boot-gate" role="dialog" aria-modal="true" aria-label="Inicio de HiPotApp">
      <img className="boot-watermark" src="logo.png" alt="" aria-hidden="true" />
      <div className="boot-panel">
        <div className="boot-brand">
          <img src="logo.png" alt="HiPotApp" />
          <div>
            <div className="boot-title">HiPot<span>App</span></div>
            <div className="boot-subtitle">ESTACIÓN DE PRUEBAS</div>
          </div>
        </div>

        <div className="boot-heading">
          <div>
            <div className="rail-eyebrow">Arranque del sistema</div>
            <h1>{dbOk ? 'Sistema listo' : dbErrorTitle(status)}</h1>
            <p>{dbOk ? 'Abriendo la estación…' : 'Esperando los servicios de la estación.'}</p>
          </div>
          <div className="boot-clock">
            <span>Tiempo de arranque</span>
            <b className="mono">{clock(status?.elapsed_ms ?? 0)}</b>
          </div>
        </div>

        <div className="boot-steps">
          <BootStep
            title="Aplicación"
            detail="Proceso HiPotApp iniciado"
            state="ok"
          />
          <BootStep
            title="Servicio SQL Express"
            detail={service ? `${service.name} · ${serviceText(service.state)}` : 'Consultando servicio…'}
            state={serviceOk(service?.state ?? '') ? 'ok' : dbOk ? 'warn' : 'wait'}
          />
          <BootStep
            title="Instancia local"
            detail={status ? `${status.local_instance} · ${status.local_database}` : 'Consultando instancia…'}
            state={status ? (dbOk ? 'ok' : 'wait') : 'wait'}
          />
          <BootStep
            title="Base de datos y esquema"
            detail={
              dbOk
                ? 'HiPotDB lista'
                : dbStarting
                  ? 'Migrando y verificando esquema…'
                  : status?.db_error || 'Esperando conexión…'
            }
            state={dbOk ? 'ok' : dbStarting ? 'wait' : 'error'}
          />
          <BootStep
            title="Servidor remoto (opcional)"
            detail={
              remoteOk
                ? `Conectado · ${remote?.server ?? ''}`
                : remote?.state === 'disabled'
                  ? 'No configurado · usando modo local'
                  : remoteOff
                    ? 'No disponible · usando modo local'
                    : 'Verificando…'
            }
            state={remoteOk ? 'ok' : remoteOff || remote?.state === 'disabled' ? 'warn' : 'wait'}
          />
          <BootStep
            title="Servicio SQL Browser (opcional)"
            detail={browser ? `${browser.name} · ${serviceText(browser.state)}` : 'No requerido en instancia local'}
            state={serviceOk(browser?.state ?? '') ? 'ok' : 'warn'}
          />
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

function dbErrorTitle(status: BootStatus | null): string {
  if (!status) return 'Iniciando HiPotApp…';
  if (status.db_error) return 'No se pudo abrir la base local';
  return 'Esperando SQL Express…';
}

function BootStep({
  title,
  detail,
  state,
}: {
  title: string;
  detail: string;
  state: 'ok' | 'wait' | 'warn' | 'error';
}) {
  return (
    <div className={`boot-step ${state}`}>
      <span className="boot-step-icon" aria-hidden="true">
        {state === 'ok' ? '✓' : state === 'error' ? '!' : state === 'warn' ? '·' : '…'}
      </span>
      <span className="boot-step-text">
        <b>{title}</b>
        <small>{detail}</small>
      </span>
    </div>
  );
}

export default BootGate;
