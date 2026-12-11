// Reservation tests. OWNER: Berfin (dev/berfin-ozcelik).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMinutes, dateOf, diffMinutes, nowLocalIso, todayLocal } from '../../shared/time.js';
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
  await t.db.write(async (tx) => await tx.run(
    'INSERT IGNORE INTO charging_sessions (reservation_id) VALUES (?)', [reservation.id]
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

  const notifications = await t.db.all(
    "SELECT user_id FROM notifications WHERE reservation_id = ? AND type = 'reservation_cancelled'", [reservation.id]
  );
  assert.deepEqual(notifications.map((notification) => notification.user_id), [reservation.userId]);
});

test('an upcoming reservation can be cancelled without a linked charging session', async () => {
  const token = await t.loginCustomer();
  const list = await t.request('GET', '/api/reservations?status=confirmed', { token });
  const upcoming = list.body.reservations.find((r) => r.startTime > nowLocalIso());
  assert.ok(upcoming);
  // Older data can hold a reservation without its charging session; remove it to recreate that case.
  await t.db.write((tx) => tx.run('DELETE FROM charging_sessions WHERE reservation_id = ?', [upcoming.id]));
  const reservation = (await t.request('GET', `/api/reservations/${upcoming.id}`, { token })).body.reservation;
  assert.equal(reservation.sessionId, null);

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
  const { lastInsertRowid } = await t.db.write(async (tx) => await tx.run(
    'INSERT INTO reservations (user_id, charger_id, start_time, end_time) VALUES (?, ?, ?, ?)',
    [userId, chargerId, addMinutes(now, -1), addMinutes(now, 29)]
  ));

  const response = await t.request('PATCH', `/api/reservations/${lastInsertRowid}/cancel`, { token });
  assert.equal(response.status, 409);
});

// ---- Creating a reservation (B2) ---------------------------------------------------------------
// All new reservations are made 5 days from now at VoltFlow Çankaya Park (open 07:00 to 22:00),
// where the demo data has no reservations, so the tests do not disturb each other.
const DAY = addDays(todayLocal(), 5);
const at = (time) => `${DAY}T${time}`;

const chargerId = async (stationName, label) =>
  (await t.db.get('SELECT c.id FROM chargers c JOIN stations s ON s.id = c.station_id WHERE s.name = ? AND c.label = ?', [stationName, label])).id;
const parkCharger = async (label) => chargerId('VoltFlow Çankaya Park', label);

const book = (token, charger, start, end) =>
  t.request('POST', '/api/reservations', { token, body: { chargerId: charger, startTime: at(start), endTime: at(end) } });

test('POST /api/reservations creates a confirmed reservation and a reservation_confirmed notification', async () => {
  const token = await t.loginCustomer();
  const { status, body } = await book(token, await parkCharger('A1'), '08:00', '09:30');
  assert.equal(status, 201);
  assert.equal(body.reservation.status, 'confirmed');
  assert.equal(body.reservation.startTime, at('08:00'));
  assert.equal(body.reservation.endTime, at('09:30'));
  assert.equal(body.reservation.stationName, 'VoltFlow Çankaya Park');

  // The charging session is created together with the reservation.
  assert.equal(body.reservation.sessionStatus, 'scheduled');

  // Exactly one notification, for the customer who booked.
  const notifications = await t.db.all(
    "SELECT user_id FROM notifications WHERE reservation_id = ? AND type = 'reservation_confirmed'", [body.reservation.id]
  );
  assert.deepEqual(notifications.map((notification) => notification.user_id), [body.reservation.userId]);

  // The new reservation is in the customer's list.
  const list = await t.request('GET', '/api/reservations', { token });
  assert.ok(list.body.reservations.some((reservation) => reservation.id === body.reservation.id));
});

test('POST /api/reservations rejects a start time in the past (400 with field message)', async () => {
  const token = await t.loginCustomer();
  const now = nowLocalIso();
  const { status, body } = await t.request('POST', '/api/reservations', {
    token,
    body: { chargerId: await parkCharger('A1'), startTime: addMinutes(now, -60), endTime: addMinutes(now, 60) },
  });
  assert.equal(status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.ok(body.error.details.startTime);
});

test('POST /api/reservations rejects end before start, durations below 30 or above 240 minutes', async () => {
  const token = await t.loginCustomer();
  const charger = await parkCharger('A1');
  const wrongTimes = [
    ['12:00', '11:00'], // end before start
    ['12:00', '12:00'], // no length at all
    ['12:00', '12:15'], // 15 minutes
    ['12:00', '16:30'], // 4 hours 30 minutes
  ];
  for (const [start, end] of wrongTimes) {
    const { status, body } = await book(token, charger, start, end);
    assert.equal(status, 400, `${start} to ${end}`);
    assert.ok(body.error.details.endTime, `${start} to ${end}`);
  }
});

test('POST /api/reservations rejects invalid input, closed hours, unknown chargers and administrators', async () => {
  const token = await t.loginCustomer();
  const charger = await parkCharger('A1');

  const empty = await t.request('POST', '/api/reservations', { token, body: {} });
  assert.equal(empty.status, 400);
  assert.deepEqual(Object.keys(empty.body.error.details).sort(), ['chargerId', 'endTime', 'startTime']);

  // Çankaya Park opens at 07:00 and closes at 22:00.
  assert.equal((await book(token, charger, '06:00', '07:00')).status, 400);
  assert.equal((await book(token, charger, '21:30', '22:30')).status, 400);

  assert.equal((await book(token, 99999, '10:00', '11:00')).status, 404);
  assert.equal((await book(await t.loginAdmin(), charger, '10:00', '11:00')).status, 403);
  assert.equal((await t.request('POST', '/api/reservations', { body: {} })).status, 401);
});

test('POST /api/reservations rejects an overlapping reservation on the same charger (409 SLOT_UNAVAILABLE)', async () => {
  const ayse = await t.loginCustomer();
  const can = await t.loginCustomer({ email: 'can@voltflow.demo', password: DEMO_ACCOUNTS.customer.password });
  const charger = await parkCharger('A2');
  assert.equal((await book(ayse, charger, '10:00', '11:30')).status, 201);

  const overlapping = [
    ['10:00', '11:30'], // the same time
    ['09:30', '10:30'], // ends inside
    ['11:00', '12:00'], // starts inside
    ['10:30', '11:00'], // completely inside
    ['09:00', '12:30'], // completely around
  ];
  for (const [start, end] of overlapping) {
    const { status, body } = await book(can, charger, start, end);
    assert.equal(status, 409, `${start} to ${end}`);
    assert.equal(body.error.code, 'SLOT_UNAVAILABLE', `${start} to ${end}`);
  }

  // The same time on another charger is fine.
  assert.equal((await book(can, await parkCharger('A3'), '10:00', '11:30')).status, 201);
});

test('the 409 response lists at least 3 alternative slots in error.details.alternatives', async () => {
  // After the test above, Çankaya Park A2 and A3 (both Type2) are booked from 10:00 to 11:30.
  const token = await t.loginCustomer();
  const { status, body } = await book(token, await parkCharger('A2'), '10:00', '11:30');
  assert.equal(status, 409);

  const alternatives = body.error.details.alternatives;
  assert.ok(alternatives.length >= 3);
  for (const alternative of alternatives) {
    assert.ok(['A2', 'A3'].includes(alternative.chargerLabel)); // only chargers with the same connector
    assert.equal(diffMinutes(alternative.start, alternative.end), 90); // same length as requested
    const outsideBookedTime = alternative.end <= at('10:00') || alternative.start >= at('11:30');
    assert.ok(outsideBookedTime, `${alternative.start} overlaps the booked time`);
  }

  // An alternative is a real offer: booking the first one works.
  const first = alternatives[0];
  const again = await t.request('POST', '/api/reservations', {
    token,
    body: { chargerId: first.chargerId, startTime: first.start, endTime: first.end },
  });
  assert.equal(again.status, 201);
});

test('back-to-back reservations (end equals next start) are allowed', async () => {
  const token = await t.loginCustomer();
  const charger = await parkCharger('A2');
  assert.equal((await book(token, charger, '14:00', '15:00')).status, 201);
  assert.equal((await book(token, charger, '15:00', '16:00')).status, 201); // starts when the first ends
  assert.equal((await book(token, charger, '13:00', '14:00')).status, 201); // ends when the first starts
});

test('two simultaneous requests for the same slot: exactly one succeeds', async () => {
  const ayse = await t.loginCustomer();
  const can = await t.loginCustomer({ email: 'can@voltflow.demo', password: DEMO_ACCOUNTS.customer.password });
  const charger = await parkCharger('A3');

  const responses = await Promise.all([book(ayse, charger, '18:00', '19:00'), book(can, charger, '18:00', '19:00')]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);

  const saved = await t.db.all(
    "SELECT id FROM reservations WHERE charger_id = ? AND start_time = ? AND status = 'confirmed'", [charger, at('18:00')]
  );
  assert.equal(saved.length, 1);
});

test('POST /api/reservations rejects chargers that are in maintenance/offline or blocked by an admin', async () => {
  const token = await t.loginCustomer();

  // Teknokent B2 is in maintenance in the demo data.
  const maintenance = await book(token, await chargerId('VoltFlow Teknokent', 'B2'), '10:00', '11:00');
  assert.equal(maintenance.status, 409);
  assert.equal(maintenance.body.error.code, 'SLOT_UNAVAILABLE');

  // An administrator blocks Çankaya Park A1 from 19:00 to 21:00.
  const charger = await parkCharger('A1');
  await t.db.write(async (tx) => await tx.run(
    'INSERT INTO availability_blocks (charger_id, start_time, end_time, reason) VALUES (?, ?, ?, ?)',
    [charger, at('19:00'), at('21:00'), 'Test block']
  ));
  const blocked = await book(token, charger, '20:00', '21:00');
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, 'SLOT_UNAVAILABLE');

  // Right after the block the charger can be booked again.
  assert.equal((await book(token, charger, '21:00', '22:00')).status, 201);
});
