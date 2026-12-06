// Reservation tests. OWNER: Berfin (dev/berfin-ozcelik).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addMinutes, dateOf, nowLocalIso } from '../../shared/time.js';
import { DEMO_ACCOUNTS, startTestServer } from './helpers/testServer.js';

let t;
before(async () => {
  t = await startTestServer();
});
after(() => t.close());

test('a customer lists only their own reservations', async () => {
  const token = await t.loginCustomer();
  const { status, body } = await t.request('GET', '/api/reservations', { token });
  assert.equal(status, 200);
  assert.ok(body.reservations.length >= 5);
  assert.ok(body.reservations.every((r) => r.userId === body.reservations[0].userId));
  assert.ok(['confirmed', 'cancelled', 'completed'].includes(body.reservations[0].status));
});

test('a customer can read their own reservation', async () => {
  const token = await t.loginCustomer();
  const list = await t.request('GET', '/api/reservations', { token });
  const one = await t.request('GET', `/api/reservations/${list.body.reservations[0].id}`, { token });
  assert.equal(one.status, 200);
  assert.equal(one.body.reservation.id, list.body.reservations[0].id);
});

test('unknown reservation id gives 404', async () => {
  const token = await t.loginCustomer();
  assert.equal((await t.request('GET', '/api/reservations/99999', { token })).status, 404);
});

test('a customer can filter their own reservations by status', async () => {
  const token = await t.loginCustomer();
  const list = await t.request('GET', '/api/reservations', { token });
  const expected = list.body.reservations.filter((reservation) => reservation.status === 'cancelled');
  assert.ok(expected.length > 0);

  const filtered = await t.request('GET', '/api/reservations?status=cancelled', { token });
  assert.equal(filtered.status, 200);
  assert.deepEqual(filtered.body.reservations, expected);

  const invalid = await t.request('GET', '/api/reservations?status=scheduled', { token });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.body.error.details.status);
});

test('cancelling a future reservation frees the slot, cancels its session and notifies the owner once', async () => {
  const token = await t.loginCustomer();
  const list = await t.request('GET', '/api/reservations', { token });
  const reservation = list.body.reservations.find((r) => r.status === 'confirmed' && r.startTime > nowLocalIso());
  await t.db.write((tx) => tx.run(
    'INSERT OR IGNORE INTO charging_sessions (reservation_id) VALUES (?)', [reservation.id]
  ));

  const availability = `/api/availability?stationId=${reservation.stationId}&date=${dateOf(reservation.startTime)}`;
  const slotState = async () => {
    const { status, body } = await t.request('GET', availability, { token });
    assert.equal(status, 200);
    const charger = body.chargers.find((item) => item.id === reservation.chargerId);
    return charger.slots.find((slot) => slot.start === reservation.startTime)?.state;
  };
  assert.equal(await slotState(), 'booked');

  const cancel = () => t.request('PATCH', `/api/reservations/${reservation.id}/cancel`, { token });
  const responses = await Promise.all([cancel(), cancel()]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  const saved = responses.find((response) => response.status === 200).body.reservation;
  assert.equal(saved.id, reservation.id);
  assert.equal(saved.status, 'cancelled');
  assert.equal(saved.sessionStatus, 'cancelled');
  assert.ok(Number.isFinite(Date.parse(saved.cancelledAt)));
  assert.equal(await slotState(), 'free');

  const notifications = t.db.all(
    "SELECT user_id FROM notifications WHERE reservation_id = ? AND type = 'reservation_cancelled'", [reservation.id]
  );
  assert.deepEqual(notifications.map((notification) => notification.user_id), [reservation.userId]);
});

test('an upcoming reservation can be cancelled without a linked charging session', async () => {
  const token = await t.loginCustomer();
  const list = await t.request('GET', '/api/reservations?status=confirmed', { token });
  const reservation = list.body.reservations.find((r) => r.startTime > nowLocalIso() && r.sessionId === null);
  assert.ok(reservation);

  const response = await t.request('PATCH', `/api/reservations/${reservation.id}/cancel`, { token });
  assert.equal(response.status, 200);
  assert.equal(response.body.reservation.status, 'cancelled');
  assert.equal(response.body.reservation.sessionId, null);
});

test('only the customer who owns the reservation can cancel it', async () => {
  const can = await t.loginCustomer({ email: 'can@voltflow.demo', password: DEMO_ACCOUNTS.customer.password });
  const list = await t.request('GET', '/api/reservations?status=confirmed', { token: can });
  const reservation = list.body.reservations.find((r) => r.startTime > nowLocalIso());
  const route = `/api/reservations/${reservation.id}/cancel`;
  const token = await t.loginCustomer();
  const admin = await t.loginAdmin();

  assert.equal((await t.request('PATCH', route, { token })).status, 403);
  assert.equal((await t.request('PATCH', route, { token: admin })).status, 403);
  assert.equal((await t.request('PATCH', '/api/reservations/99999/cancel', { token })).status, 404);
  const afterAttempts = await t.request('GET', `/api/reservations/${reservation.id}`, { token: can });
  assert.equal(afterAttempts.body.reservation.status, 'confirmed');
});

test('a confirmed reservation whose start time has passed cannot be cancelled', async () => {
  const token = await t.loginCustomer();
  const list = await t.request('GET', '/api/reservations', { token });
  const [{ userId, chargerId }] = list.body.reservations;
  const now = nowLocalIso();
  const { lastInsertRowid } = await t.db.write((tx) => tx.run(
    'INSERT INTO reservations (user_id, charger_id, start_time, end_time) VALUES (?, ?, ?, ?)',
    [userId, chargerId, addMinutes(now, -1), addMinutes(now, 29)]
  ));

  const response = await t.request('PATCH', `/api/reservations/${lastInsertRowid}/cancel`, { token });
  assert.equal(response.status, 409);
});

// ---- Berfin: implement these on dev/berfin-ozcelik -------------------------------------------
test.todo('POST /api/reservations creates a confirmed reservation and a reservation_confirmed notification');
test.todo('POST /api/reservations rejects a start time in the past (400 with field message)');
test.todo('POST /api/reservations rejects end before start, durations below 30 or above 240 minutes');
test.todo('POST /api/reservations rejects an overlapping reservation on the same charger (409 SLOT_UNAVAILABLE)');
test.todo('the 409 response lists at least 3 alternative slots in error.details.alternatives');
test.todo('back-to-back reservations (end equals next start) are allowed');
test.todo('two simultaneous requests for the same slot: exactly one succeeds');
test.todo('POST /api/reservations rejects chargers that are in maintenance/offline or blocked by an admin');
