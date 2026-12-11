// Slot availability tests. OWNER: Berfin (dev/berfin-ozcelik).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';
import { addDays, todayLocal } from '../../shared/time.js';

let t;
let token;
const tomorrow = addDays(todayLocal(), 1);

before(async () => {
  t = await startTestServer();
  token = await t.loginCustomer();
});
after(() => t.close());

const stateAt = (charger, time) => charger.slots.find((s) => s.start.endsWith(time))?.state;

test('the grid covers the opening hours in 30-minute slots', async () => {
  const { status, body } = await t.request('GET', `/api/availability?stationId=1&date=${tomorrow}`, { token });
  assert.equal(status, 200);
  assert.equal(body.slotMinutes, 30);
  assert.equal(body.chargers.length, 4);
  assert.equal(body.chargers[0].slots.length, 34); // 06:00 to 23:00
  assert.equal(body.chargers[0].slots[0].start, `${tomorrow}T06:00`);
});

test('slots reflect existing reservations', async () => {
  const { body } = await t.request('GET', `/api/availability?stationId=1&date=${tomorrow}`, { token });
  const a1 = body.chargers.find((c) => c.label === 'A1');
  assert.equal(stateAt(a1, 'T08:30'), 'free');
  assert.equal(stateAt(a1, 'T09:00'), 'booked'); // Can 09:00-10:30
  assert.equal(stateAt(a1, 'T11:30'), 'booked'); // Elif 10:30-12:00
  assert.equal(stateAt(a1, 'T12:00'), 'free');
  assert.equal(stateAt(a1, 'T16:00'), 'free'); // cancelled reservation frees the slot
});

test('chargers under maintenance are unavailable for the whole day', async () => {
  const { body } = await t.request('GET', `/api/availability?stationId=3&date=${tomorrow}`, { token });
  const b2 = body.chargers.find((c) => c.label === 'B2');
  assert.equal(b2.status, 'maintenance');
  assert.ok(b2.slots.length > 0);
  assert.ok(b2.slots.every((s) => s.state === 'unavailable'));
});

test('bad input is rejected with field messages', async () => {
  assert.equal((await t.request('GET', '/api/availability', { token })).status, 400);
  const date = await t.request('GET', '/api/availability?stationId=1&date=2026-02-31', { token });
  assert.equal(date.status, 400);
  assert.ok(date.body.error.details.date);
  assert.equal((await t.request('GET', '/api/availability?stationId=99999', { token })).status, 404);
});

test('slots in the past are returned with state "past"', async (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: new Date(2030, 5, 15, 12, 0) });
  const currentToken = await t.loginCustomer();
  const { status, body } = await t.request('GET', '/api/availability?stationId=1', { token: currentToken });
  const a1 = body.chargers.find((charger) => charger.label === 'A1');

  assert.equal(status, 200);
  assert.equal(body.date, todayLocal());
  assert.equal(stateAt(a1, 'T11:30'), 'past');
  assert.equal(stateAt(a1, 'T12:00'), 'past');
  assert.equal(stateAt(a1, 'T12:30'), 'free');
});

test('admin availability blocks are returned with state "blocked"', async () => {
  const date = addDays(tomorrow, 2);
  const previousDate = addDays(date, -1);
  const charger = await t.db.get('SELECT id FROM chargers WHERE station_id = ? AND label = ?', [1, 'A1']);

  await t.db.write(async (tx) => {
    await tx.run('INSERT INTO availability_blocks (charger_id, start_time, end_time) VALUES (?, ?, ?)', [
      charger.id, `${previousDate}T22:45`, `${date}T06:30`,
    ]);
    await tx.run('INSERT INTO availability_blocks (charger_id, start_time, end_time) VALUES (?, ?, ?)', [
      charger.id, `${date}T12:45`, `${date}T13:30`,
    ]);
  });

  const { status, body } = await t.request('GET', `/api/availability?stationId=1&date=${date}`, { token });
  const a1 = body.chargers.find((charger) => charger.label === 'A1');
  const a2 = body.chargers.find((charger) => charger.label === 'A2');

  assert.equal(status, 200);
  assert.equal(stateAt(a1, 'T06:00'), 'blocked');
  assert.equal(stateAt(a1, 'T06:30'), 'free');
  assert.equal(stateAt(a1, 'T12:00'), 'free');
  assert.equal(stateAt(a1, 'T12:30'), 'blocked');
  assert.equal(stateAt(a1, 'T13:00'), 'blocked');
  assert.equal(stateAt(a1, 'T13:30'), 'free');
  assert.equal(stateAt(a2, 'T12:30'), 'free');
});

test('the 30-minute grid marks slots crossing opening or closing time as unavailable', async (context) => {
  const station = await t.db.get('SELECT id, opening_time, closing_time FROM stations WHERE name = ?', ['VoltFlow Pilot Point']);
  const setHours = (opening, closing) => t.db.write(async (tx) => await tx.run(
    'UPDATE stations SET opening_time = ?, closing_time = ? WHERE id = ?', [opening, closing, station.id]
  ));
  await setHours('08:15', '09:45');
  context.after(() => setHours(station.opening_time, station.closing_time));

  const { status, body } = await t.request('GET', `/api/availability?stationId=${station.id}&date=${tomorrow}`, { token });
  assert.equal(status, 200);
  assert.equal(body.openingTime, '08:15');
  assert.equal(body.closingTime, '09:45');
  assert.deepEqual(body.chargers[0].slots, [
    { start: `${tomorrow}T08:00`, end: `${tomorrow}T08:30`, state: 'unavailable' },
    { start: `${tomorrow}T08:30`, end: `${tomorrow}T09:00`, state: 'free' },
    { start: `${tomorrow}T09:00`, end: `${tomorrow}T09:30`, state: 'free' },
    { start: `${tomorrow}T09:30`, end: `${tomorrow}T10:00`, state: 'unavailable' },
  ]);
});

// ---- B3: alternative slots -------------------------------------------------------------------
// Seed data for tomorrow at station 1: A1 and A2 (both CCS2) are booked from 09:00 to 12:00.

test('GET /api/availability/suggestions returns at least 3 free alternatives near the requested time', async () => {
  const url = `/api/availability/suggestions?chargerId=1&start=${tomorrow}T09:00&end=${tomorrow}T10:00`;
  const { status, body } = await t.request('GET', url, { token });
  assert.equal(status, 200);

  // Nearest first. 08:00 is one hour away, 12:00 would be three hours away, so the list goes earlier.
  // At every time the requested charger (A1) comes before the other charger (A2).
  const short = body.suggestions.map((s) => `${s.chargerLabel} ${s.start.slice(11)}-${s.end.slice(11)}`);
  assert.deepEqual(short, ['A1 08:00-09:00', 'A2 08:00-09:00', 'A1 07:30-08:30', 'A2 07:30-08:30', 'A1 07:00-08:00']);
  assert.equal(typeof body.suggestions[0].chargerId, 'number');
});

test('suggestions include other chargers at the same station when the requested charger is busy', async () => {
  // Block A1 for a whole day. Only A2 has the same connector (CCS2), so every suggestion must be A2.
  const date = addDays(tomorrow, 3);
  await t.db.write(async (tx) => await tx.run(
    'INSERT INTO availability_blocks (charger_id, start_time, end_time) VALUES (?, ?, ?)',
    [1, `${date}T00:00`, `${addDays(date, 1)}T00:00`]
  ));

  const url = `/api/availability/suggestions?chargerId=1&start=${date}T10:00&end=${date}T11:30`;
  const { body } = await t.request('GET', url, { token });
  assert.equal(body.suggestions.length, 5);
  assert.ok(body.suggestions.every((s) => s.chargerLabel === 'A2'));
  assert.equal(body.suggestions[0].start, `${date}T10:00`);
  assert.equal(body.suggestions[0].end, `${date}T11:30`); // same length as requested
});

test('suggestions stay inside the opening hours', async () => {
  // Station 1 closes at 23:00. Asking for the last hour can only give earlier times.
  const date = addDays(tomorrow, 4);
  const url = `/api/availability/suggestions?chargerId=1&start=${date}T22:00&end=${date}T23:00`;
  const { body } = await t.request('GET', url, { token });
  assert.ok(body.suggestions.length >= 3);
  assert.ok(body.suggestions.every((s) => s.end <= `${date}T23:00`));
});

test('suggestions reject bad input', async () => {
  const good = `start=${tomorrow}T09:00&end=${tomorrow}T10:00`;
  assert.equal((await t.request('GET', `/api/availability/suggestions?${good}`, { token })).status, 400); // no charger
  assert.equal((await t.request('GET', `/api/availability/suggestions?chargerId=99999&${good}`, { token })).status, 404);
  const wrongEnd = await t.request('GET', `/api/availability/suggestions?chargerId=1&start=${tomorrow}T09:00&end=${tomorrow}T09:00`, { token });
  assert.equal(wrongEnd.status, 400);
  assert.ok(wrongEnd.body.error.details.endTime);
});
