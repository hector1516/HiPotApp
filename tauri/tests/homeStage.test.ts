import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeStage } from '../src/pages/homeStage.ts';

test('sin receta cargada pide elegir receta', () => {
  assert.equal(homeStage({ step: 1, hasRecipe: false, serial: '', estopActive: false }), 'model');
});

test('sin receta ignora una serie vieja (cambio de receta)', () => {
  assert.equal(homeStage({ step: 1, hasRecipe: false, serial: 'SN-VIEJA', estopActive: false }), 'model');
});

test('con receta y sin serie espera el numero de serie', () => {
  assert.equal(homeStage({ step: 2, hasRecipe: true, serial: '', estopActive: false }), 'serial');
});

test('con serie capturada muestra la serie grande', () => {
  assert.equal(homeStage({ step: 3, hasRecipe: true, serial: 'SN-001', estopActive: false }), 'batch');
});

test('con serie capturada y receta resuelta por serie sigue mostrando la serie', () => {
  assert.equal(homeStage({ step: 2, hasRecipe: true, serial: 'SN-002', estopActive: false }), 'batch');
});

test('el paro de emergencia tiene prioridad sobre cualquier estado', () => {
  assert.equal(homeStage({ step: 2, hasRecipe: true, serial: '', estopActive: true }), 'estop');
  assert.equal(homeStage({ step: 3, hasRecipe: true, serial: 'SN-001', estopActive: true }), 'estop');
  assert.equal(homeStage({ step: 1, hasRecipe: false, serial: '', estopActive: true }), 'estop');
});
