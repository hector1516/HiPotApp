import { test } from 'node:test';
import assert from 'node:assert/strict';
import { footerVoltageKv, footStageLabel } from '../src/pages/homeMeta.ts';

test('muestra el voltaje real de la receta en kV', () => {
  assert.equal(footerVoltageKv({ hipot_voltage: 1500 }), 1.5);
  assert.equal(footerVoltageKv({ hipot_voltage: '2000' }), 2);
});

test('no inventa voltaje cuando la receta no lo define', () => {
  assert.equal(footerVoltageKv(null), null);
  assert.equal(footerVoltageKv({}), null);
  assert.equal(footerVoltageKv({ hipot_voltage: 0 }), null);
  assert.equal(footerVoltageKv({ hipot_voltage: null }), null);
});

test('el pie describe el estado real de la pantalla', () => {
  assert.equal(footStageLabel('model'), 'sin receta');
  assert.equal(footStageLabel('serial'), 'esperando serie');
  assert.equal(footStageLabel('batch'), 'esperando batch');
  assert.equal(footStageLabel('estop'), 'bloqueado');
});
