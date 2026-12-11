// Tests for the CSV helper (E5). OWNER: Eda (dev/turkan-eda-ulucay).
import test from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from './usageCsv.js';

test('toCsv writes a header row and one line per row', () => {
  const csv = toCsv([{ name: 'Hub A', count: 3 }], [{ key: 'name', header: 'Station' }, { key: 'count', header: 'Reservations' }]);
  assert.equal(csv, 'Station,Reservations\nHub A,3');
});

test('toCsv quotes values with commas and doubles quotes inside', () => {
  const csv = toCsv([{ name: 'Moda, "Kadıköy"' }], [{ key: 'name', header: 'Station' }]);
  assert.equal(csv, 'Station\n"Moda, ""Kadıköy"""');
});
