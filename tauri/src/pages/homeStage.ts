// Estado visual de la pantalla principal automatica.
// Funcion pura: decide que muestra Home segun el paso del flujo.
//
// - model : sin receta cargada -> elegir receta
// - serial: con receta, sin serie -> esperando numero de serie
// - batch : con serie capturada -> serie grande + pedir lote
// - estop : paro de emergencia activo -> solo texto, sin escaneo

import { stepNumber } from '../config/autoSteps.ts';

export type HomeStage = 'model' | 'serial' | 'batch' | 'estop';

export type HomeStageInput = {
  step: number;
  hasRecipe: boolean;
  serial: string;
  estopActive: boolean;
};

export function homeStage({ step, hasRecipe, serial, estopActive }: HomeStageInput): HomeStage {
  if (estopActive) return 'estop';
  if (!hasRecipe) return 'model';
  if (serial.trim()) return 'batch';
  if (step <= stepNumber('model')) return 'model';
  return 'serial';
}
