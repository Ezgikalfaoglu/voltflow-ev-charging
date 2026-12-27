import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANGE_ORDER_ERROR, rangeError } from './usageRange.js';

test('a start date after the end date is an error (SS-02)', () => {
  assert.equal(rangeError({ from: '2026-12-28', to: '2026-12-27' }), RANGE_ORDER_ERROR);
  assert.equal(RANGE_ORDER_ERROR, 'The start date cannot be later than the end date.');
});

test('the same day or a start before the end is fine', () => {
  assert.equal(rangeError({ from: '2026-12-27', to: '2026-12-27' }), '');
  assert.equal(rangeError({ from: '2026-11-28', to: '2026-12-27' }), '');
});
