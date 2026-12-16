import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BarcodeInput } from '../components/BarcodeInput';
import { AUTO_STEPS, stepAt } from '../config/autoSteps';
import './station-redesign.css';
import { DeviceBackdrop } from '../components/DeviceBackdrop';

function RailStep({ n, label, state }: { n: number; label: string; state: 'done' | 'now' | 'todo' }) {
  return (
    <div className={`station-step ${state}`}>
      <span className="station-step-num">{state === 'done' ? '✓' : n}</span>
      <span>{label}</span>
    </div>
  );
}

export function HomeScreen({
  step, recipe, models, selectedModel, serial, batch, error, hardwareReady = true,
  onSelectModel, onChangeModel, onScanSerial, onScanBatch,
}: {
  step: number;
  recipe: any;
  models: any[];
  selectedModel: string;
  serial: string;
  batch: string;
  error: string;
  hardwareReady?: boolean;
  onSelectModel: (model: string) => void;
  onChangeModel: () => void;
  onScanSerial: (code: string) => void;
  onScanBatch: (code: string) => void;
}) {
  const [modelChoice, setModelChoice] = useState(selectedModel || models[0]?.model || '');
  const prompt = stepAt(step - 1).prompt;

  useEffect(() => {
    if (selectedModel && models.some((m: any) => m.model === selectedModel)) setModelChoice(selectedModel);
  }, [selectedModel, models]);

  useEffect(() => {
    if ((!modelChoice || !models.some((m: any) => m.model === modelChoice)) && models[0]) {
      setModelChoice(models[0].model);
    }
  }, [models]);

  const subtitle =
    step === 1
      ? 'Elige el modelo de la lista de recetas. Se recordará el último usado.'
      : 'El lector es keyboard-wedge: escanea o usa el teclado en pantalla.';

  return (
    <div className="station-page station-home">
      <DeviceBackdrop device="idle" />
      <div className="station-aura" aria-hidden="true" />

      <header className="station-head">
        <div>
          <div className="station-eyebrow">Estación de pruebas · Hipot</div>
          <div className="station-title">Nueva unidad</div>
        </div>
        <div className="station-chips">
          <span className={`station-chip ${hardwareReady ? 'ok' : 'bad'}`}>
            {hardwareReady ? 'Sistema listo' : 'SQL sin conexión'}
          </span>
          {recipe && <span className="station-chip">{recipe.model}</span>}
          <span className="station-chip warn">Paso {Math.min(step, AUTO_STEPS.length)}/{AUTO_STEPS.length}</span>
        </div>
      </header>

      <div className="station-body station-home-body">
        <main className="station-main station-home-main">
          <div className="station-step-count">
            PASO {String(Math.min(step, AUTO_STEPS.length)).padStart(2, '0')}
            <span> / {String(AUTO_STEPS.length).padStart(2, '0')}</span>
          </div>
          <h1 className="station-prompt">{prompt}</h1>
          <p className="station-prompt-sub">{subtitle}</p>

          {error && <div className="alert">{error}</div>}

          {step === 1 ? (
            <motion.div
              className="station-form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div className="station-field">
                <label>Modelo / receta</label>
                <select
                  className="input"
                  value={modelChoice}
                  onChange={e => setModelChoice(e.target.value)}
                  disabled={!models.length}
                >
                  {models.map((m: any) => (
                    <option key={m.id} value={m.model}>{m.model} — {m.name}</option>
                  ))}
                  {!models.length && <option value="">Sin recetas</option>}
                </select>
              </div>
              <button
                className="btn primary lg"
                style={{ width: '100%', marginTop: 12 }}
                disabled={!modelChoice}
                onClick={() => onSelectModel(modelChoice)}
              >
                Continuar con {modelChoice || 'modelo'}
              </button>
              {!models.length && (
                <div className="alert warn" style={{ marginTop: 12 }}>
                  No hay recetas dadas de alta. Cree una en Configuración → Recetas.
                </div>
              )}
            </motion.div>
          ) : step <= 3 ? (
            <motion.div
              className="station-scan"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <BarcodeInput
                label=""
                onScan={step === 2 ? onScanSerial : onScanBatch}
                autoFocus
              />
              <div className="station-scan-hints">
                <span className="pill">Enter para confirmar</span>
                <span className="pill">El código se normaliza a MAYÚSCULAS</span>
              </div>
            </motion.div>
          ) : (
            <div className="alert warn" style={{ marginTop: 18 }}>
              <span>Iniciando prueba…</span>
            </div>
          )}
        </main>

        <aside className="station-side">
          <div className="station-side-block">
            <div className="station-side-title">Secuencia</div>
            <div className="station-steps">
              {AUTO_STEPS.map((s, i) => {
                const n = i + 1;
                const state = n < step ? 'done' : n === step ? 'now' : 'todo';
                return <RailStep key={s.id} n={n} label={s.label} state={state} />;
              })}
            </div>
          </div>

          <div className="station-side-block">
            <div className="station-side-title">Unidad</div>
            <div className="station-recipe-mini">
              <div className="station-meta-line">
                <span className="station-side-label">Modelo</span>
                <span className="station-side-value">{recipe?.model ?? selectedModel ?? '—'}</span>
              </div>
              <div className="station-meta-line">
                <span className="station-side-label">Serie</span>
                <span className="station-side-value">{serial || '—'}</span>
              </div>
              <div className="station-meta-line">
                <span className="station-side-label">Batch</span>
                <span className="station-side-value">{batch || '—'}</span>
              </div>
            </div>
            {step > 1 && (
              <button className="btn sm" style={{ width: '100%', marginTop: 9 }} onClick={onChangeModel}>
                Cambiar modelo
              </button>
            )}
          </div>

          {recipe && (
            <div className="station-side-block">
              <div className="station-recipe-head">
                <b>Receta · {recipe.model}</b>
                <span>
                  {(recipe.hipot_voltage ?? 0) > 0 && (recipe.hipot_current_max ?? 0) > 0
                    ? `Hipot ${recipe.hipot_voltage} V · ${recipe.hipot_current_max} mA`
                    : 'Hipot omitido'}
                </span>
              </div>
              <div className="station-recipe-mini">
                {(recipe.components ?? []).map((c: any) => (
                  <div key={c.name} className={`station-recipe-row ${c.enabled ? '' : 'off'}`}>
                    <b>{c.name}</b>
                    <span>{c.voltage} V · {c.min}–{c.max} A</span>
                    <em className={c.enabled ? 'on' : ''}>{c.enabled ? 'ON' : '—'}</em>
                  </div>
                ))}
                {!(recipe.components ?? []).length && (
                  <div className="station-note">Sin componentes configurados.</div>
                )}
              </div>
            </div>
          )}

          <div className="station-side-block" style={{ marginTop: 'auto' }}>
            <div className="station-note">
              <span className="dot ok" />
              <span>Los datos se guardan localmente.</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
