// Tests for the reservation form helpers. OWNER: Berfin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReservationForm, endTimesFor, halfHourTimes, valuesFromUrl } from './reservationForm.js';

const NOW = '2026-12-07T09:10';
const good = { stationId: '1', chargerId: '2', date: '2026-12-08', startTime: '10:00', endTime: '11:30' };

test('the form is prefilled from the URL', () => {
  const params = new URLSearchParams('station=1&charger=2&start=2026-12-08T10:00&end=2026-12-08T11:30');
  assert.deepEqual(valuesFromUrl(params), good);
  assert.deepEqual(valuesFromUrl(new URLSearchParams('')), { stationId: '', chargerId: '', date: '', startTime: '', endTime: '' });
});

test('halfHourTimes lists every half hour between opening and closing', () => {
  assert.deepEqual(halfHourTimes('07:00', '08:30'), ['07:00', '07:30', '08:00', '08:30']);
  assert.equal(halfHourTimes('06:00', '23:00').length, 35);
});

test('end times are after the start and at most 4 hours later', () => {
  const times = halfHourTimes('07:00', '22:00');
  const ends = endTimesFor(times, '10:00');
  assert.equal(ends[0], '10:30');
  assert.equal(ends.at(-1), '14:00');
  assert.equal(endTimesFor(times, '21:00').at(-1), '22:00'); // never after closing
  assert.equal(endTimesFor(times, '')[0], '07:30'); // no start chosen yet
});

test('a complete form in the future has no errors', () => {
  assert.deepEqual(checkReservationForm(good, NOW), {});
});

test('every empty field gets its own message', () => {
  const errors = checkReservationForm({ stationId: '', chargerId: '', date: '', startTime: '', endTime: '' }, NOW);
  assert.deepEqual(Object.keys(errors).sort(), ['chargerId', 'date', 'endTime', 'startTime', 'stationId']);
});

test('the start must be in the future', () => {
  assert.ok(checkReservationForm({ ...good, date: '2026-12-07', startTime: '09:00', endTime: '10:00' }, NOW).startTime);
});

test('the end must be after the start and the length at most 4 hours', () => {
  assert.ok(checkReservationForm({ ...good, endTime: '10:00' }, NOW).endTime);
  assert.ok(checkReservationForm({ ...good, endTime: '09:00' }, NOW).endTime);
  assert.ok(checkReservationForm({ ...good, endTime: '14:30' }, NOW).endTime);
});
