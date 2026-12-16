import React, { useEffect, useState } from 'react';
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

  const voltage = (() => {
    if (recipe?.hipot_voltage != null && Number(recipe.hipot_voltage) > 0) {
      return Number(recipe.hipot_voltage) / 1000;
    }
    return 1.5;
  })();

  const current = (() => {
    if (recipe?.hipot_current_max != null) {
      return Number(recipe.hipot_current_max).toFixed(3);
    }
    return '4.216';
  })();

  const running = step > 1;

  return (
    <div className="station-page station-home">
      <DeviceBackdrop device="idle" />
      <div className="station-aura" aria-hidden="true" />

      <main className="station-main station-home-main">
        <div className="eyebrow">Prueba automática · Hipot</div>
        <div className={`live-state ${running ? 'run' : ''}`}>
          {running ? 'MIDIENDO' : 'ESPERANDO'}
        </div>
        <div className="live-value">
          {voltage.toFixed(2)}<span>kV</span>
        </div>
        <div className="live-current">
          <b>{current}</b> <span>mA</span>
        </div>
        <div className="live-detail">
          {recipe?.model ? 'Hipot 3865 · prueba en curso' : 'Sin receta cargada'}
        </div>

        <div className="time-progress">
          <div className="time-progress-head">
            <span>Tiempo restante</span>
            <b>10s</b>
          </div>
          <div className="time-track">
            <span className="time-bar-fill" style={{ width: '70%' }}></span>
          </div>
        </div>

        <div
          className={`component-strip ${running ? '' : 'hidden'}`}
        >
          {(recipe?.components ?? []).map((c: any) => (
            <div key={c.name} className="component-chip">
              <b>{c.name}</b>
              <span>{(c.current ?? 0).toFixed(3)} A</span>
            </div>
          ))}
        </div>

        <div className="station-foot">
          <div className="meta">
            <div><span>Receta</span><b>{recipe?.model ?? '—'}</b></div>
            <div><span>Serie</span><b>{serial || '—'}</b></div>
            <div><span>Lote</span><b>{batch || '—'}</b></div>
            <div><span>Voltaje</span><b>{voltage.toFixed(2)} kV</b></div>
          </div>
          <div className="foot-right">
            <span>Hipot 3865 · {running ? 'prueba en curso' : 'listo'}</span>
          </div>
        </div>
      </main>
    </div>
  );
}
