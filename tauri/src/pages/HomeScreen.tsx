import React, { useEffect, useState } from 'react';
import { ScanField } from '../components/ScanField';
import { homeStage } from './homeStage';
import { useDevices } from '../hooks/useDevices';
import './station-redesign.css';
import { DeviceBackdrop } from '../components/DeviceBackdrop';

export function HomeScreen({
  step, recipe, models, selectedModel, serial, error, hardwareReady = true,
  onSelectModel, onChangeModel,
  onScanSerial, onScanBatch,
}: {
  step: number;
  recipe: any;
  models: any[];
  selectedModel: string;
  serial: string;
  error: string;
  hardwareReady?: boolean;
  onSelectModel: (model: string) => void;
  onChangeModel: () => void;
  onScanSerial: (code: string) => void;
  onScanBatch: (code: string) => void;
}) {
  const devices = useDevices();
  const estopActive = !!devices.data.estop?.active;
  const stage = homeStage({ step, hasRecipe: !!recipe, serial, estopActive });

  const [modelChoice, setModelChoice] = useState(selectedModel || models[0]?.model || '');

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

  return (
    <div className="station-page station-home">
      <DeviceBackdrop device="idle" estop={estopActive} />
      <div className="station-aura" aria-hidden="true" />

      <main className="station-main station-home-main">
        <div className="station-home-center">
        {stage === 'estop' && (
          <div className="station-estop-block">
            <div className="eyebrow">Paro de emergencia</div>
            <div className="station-estop-text">PARO DE EMERGENCIA</div>
            <div className="live-detail">PRESIONADO · Libera el botón físico para continuar</div>
          </div>
        )}

        {stage === 'model' && (
          <>
            <div className="eyebrow">Prueba automatica · Hipot</div>
            <div className="live-state">ELIGE RECETA</div>
            <div className="live-detail">
              {models.length ? 'Selecciona el modelo a probar' : 'No hay recetas activas. Configura recetas en Configurar.'}
            </div>
            {models.length > 0 && (
              <div className="station-select">
                <select
                  className="input"
                  value={modelChoice}
                  onChange={(e) => setModelChoice(e.target.value)}
                  onBlur={() => modelChoice && onSelectModel(modelChoice)}
                  aria-label="Receta"
                >
                  {models.map((m: any) => (
                    <option key={m.model} value={m.model}>{m.model}</option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}

        {stage === 'serial' && (
          <>
            <div className="eyebrow">Prueba automatica · Hipot</div>
            <div className="live-state">ESPERANDO NÚMERO DE SERIE</div>
            <div className="live-detail">Escanea la unidad bajo prueba</div>
            <div className="station-scan">
              <ScanField onScan={onScanSerial} placeholder="Escanea el numero de serie" autoFocus />
            </div>
            <button type="button" className="station-ghost-btn" onClick={onChangeModel}>
              Cambiar receta
            </button>
          </>
        )}

        {stage === 'batch' && (
          <>
            <div className="eyebrow">Prueba automatica · Hipot</div>
            <div className="serial-hero">{serial}</div>
            <div className="live-state small">ESCANEA BATCH</div>
            <div className="station-scan">
              <ScanField onScan={onScanBatch} placeholder="Escanea el lote" autoFocus />
            </div>
            <button type="button" className="station-ghost-btn" onClick={onChangeModel}>
              Cambiar receta
            </button>
          </>
        )}

        {error && <div className="station-alert">{error}</div>}
        </div>

        <div className="station-foot">
          <div className="meta">
            <div><span>Receta</span><b>{recipe?.model ?? '—'}</b></div>
            <div><span>Serie</span><b>{serial || '—'}</b></div>
            <div><span>Voltaje</span><b>{voltage.toFixed(2)} kV</b></div>
          </div>
          <div className="foot-right">
            <span>Hipot 3865 · {stage === 'serial' ? 'esperando serie' : stage === 'batch' ? 'esperando lote' : stage === 'estop' ? 'bloqueado' : 'listo'}</span>
          </div>
        </div>
      </main>
    </div>
  );
}
