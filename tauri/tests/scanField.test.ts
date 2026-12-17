import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeScanCode } from '../src/components/scanFieldCore.ts';

test('normaliza el codigo a mayusculas y recorta espacios', () => {
  assert.equal(normalizeScanCode('  sn-001  '), 'SN-001');
});

test('devuelve cadena vacia si solo hay espacios', () => {
  assert.equal(normalizeScanCode('   '), '');
});

test('devuelve cadena vacia si no hay codigo', () => {
  assert.equal(normalizeScanCode(''), '');
});
