// Tests for the reservation rules that need no database. OWNER: Berfin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReservationTimes, isInsideOpeningHours } from './rules.js';

const NOW = '2026-12-07T09:10';

test('a normal reservation in the future has no errors', () => {
  assert.deepEqual(checkReservationTimes('2026-12-08T10:00', '2026-12-08T11:30', NOW), {});
  assert.deepEqual(checkReservationTimes('2026-12-07T09:30', '2026-12-07T10:00', NOW), {}); // shortest: 30 minutes
  assert.deepEqual(checkReservationTimes('2026-12-08T10:00', '2026-12-08T14:00', NOW), {}); // longest: 4 hours
});

test('times in a wrong format or impossible dates are rejected', () => {
  assert.ok(checkReservationTimes('tomorrow', '2026-12-08T11:00', NOW).startTime);
  assert.ok(checkReservationTimes('2026-12-08T10:00', '2026-02-31T11:00', NOW).endTime);
  assert.deepEqual(Object.keys(checkReservationTimes(undefined, 123, NOW)).sort(), ['endTime', 'startTime']);
});

test('the start must be in the future', () => {
  assert.ok(checkReservationTimes('2026-12-07T09:00', '2026-12-07T10:00', NOW).startTime); // 10 minutes ago
  assert.ok(checkReservationTimes('2026-12-06T10:00', '2026-12-06T11:00', NOW).startTime); // yesterday
  assert.ok(checkReservationTimes('2026-12-07T09:30', '2026-12-07T10:00', '2026-12-07T09:30').startTime); // exactly now
});

test('times must be on the 30 minute grid', () => {
  assert.ok(checkReservationTimes('2026-12-08T10:15', '2026-12-08T11:00', NOW).startTime);
  assert.ok(checkReservationTimes('2026-12-08T10:00', '2026-12-08T10:45', NOW).endTime);
});

test('the end must be after the start', () => {
  assert.ok(checkReservationTimes('2026-12-08T10:00', '2026-12-08T10:00', NOW).endTime);
  assert.ok(checkReservationTimes('2026-12-08T10:00', '2026-12-08T09:00', NOW).endTime);
});

test('a reservation cannot be longer than 4 hours', () => {
  assert.ok(checkReservationTimes('2026-12-08T10:00', '2026-12-08T14:30', NOW).endTime);
});

test('the reservation must be inside the opening hours of the station', () => {
  const station = { openingTime: '06:00', closingTime: '22:00' };
  assert.equal(isInsideOpeningHours(station, '2026-12-08T06:00', '2026-12-08T07:00'), true); // starts at opening
  assert.equal(isInsideOpeningHours(station, '2026-12-08T21:00', '2026-12-08T22:00'), true); // ends at closing
  assert.equal(isInsideOpeningHours(station, '2026-12-08T05:30', '2026-12-08T06:30'), false); // too early
  assert.equal(isInsideOpeningHours(station, '2026-12-08T21:30', '2026-12-08T22:30'), false); // too late
  assert.equal(isInsideOpeningHours(station, '2026-12-08T21:00', '2026-12-09T07:00'), false); // crosses midnight
});
