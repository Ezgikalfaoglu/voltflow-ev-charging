// Tests for the link builders in paths.js. OWNER: PM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paths } from './paths.js';

test('paths.availability without a station opens the empty page', () => {
  assert.equal(paths.availability(), '/app/availability');
});

test('paths.availability with a station opens that station', () => {
  assert.equal(paths.availability(3), '/app/availability?station=3');
});

test('paths.availability with a station and a charger asks the grid to highlight that charger', () => {
  assert.equal(paths.availability(3, 7), '/app/availability?station=3&charger=7');
});

test('paths.availability ignores an empty charger', () => {
  assert.equal(paths.availability(3, null), '/app/availability?station=3');
  assert.equal(paths.availability(3, ''), '/app/availability?station=3');
});
