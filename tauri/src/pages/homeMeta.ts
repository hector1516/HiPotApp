// Metadatos del pie de la pantalla principal.
// Funciones puras: el pie nunca inventa valores. Si la receta no define
// voltaje, se muestra "—" en lugar de un valor por defecto.

import type { HomeStage } from './homeStage.ts';

/** Voltaje de la receta en kV, o null si la receta no lo define. */
export function footerVoltageKv(recipe: any): number | null {
  const v = Number(recipe?.hipot_voltage);
  if (!Number.isFinite(v) || v <= 0) return null;
  return v / 1000;
}

/** Estado del pie para la pantalla actual. */
export function footStageLabel(stage: HomeStage): string {
  switch (stage) {
    case 'model': return 'sin receta';
    case 'serial': return 'esperando serie';
    case 'batch': return 'esperando batch';
    case 'estop': return 'bloqueado';
  }
}
