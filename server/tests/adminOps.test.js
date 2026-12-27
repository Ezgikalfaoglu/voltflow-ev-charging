// Admin dashboard, chargers, analytics and reservation overview tests. OWNER: Eda (dev/turkan-eda-ulucay).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';
import { addDays, nowLocalIso, todayLocal } from '../../shared/time.js';

let t;
let admin;
before(async () => {
  t = await startTestServer();
  admin = await t.loginAdmin();
});
after(() => t.close());

test('analytics summary returns headline numbers and 14 days of reservation counts', async () => {
  const { status, body } = await t.request('GET', '/api/admin/analytics/summary', { token: admin });
  assert.equal(status, 200);
  assert.equal(body.summary.customers, 4);
  assert.equal(body.summary.activeSessions, 1);
  assert.ok(body.summary.revenue > 0 && body.summary.energyKwh > 0);
  assert.equal(body.reservationsPerDay.length, 14);
  assert.ok(body.reservationsPerDay.some((d) => d.count > 0));
});

test('admin charger list can be filtered by station', async () => {
  const all = await t.request('GET', '/api/admin/chargers', { token: admin });
  const one = await t.request('GET', '/api/admin/chargers?stationId=1', { token: admin });
  assert.ok(all.body.chargers.length > one.body.chargers.length);
  assert.equal(one.body.chargers.length, 4);
});

test('the seeded maintenance block can be listed', async () => {
  const hubB1 = (await t.db.get("SELECT id FROM chargers WHERE station_id = 1 AND label = 'B1'")).id;
  const { status, body } = await t.request('GET', `/api/admin/chargers/${hubB1}/blocks`, { token: admin });
  assert.equal(status, 200);
  assert.equal(body.blocks.length, 1);
  assert.equal(body.blocks[0].reason, 'Scheduled maintenance');
});

test('admin reservation list supports a status filter and rejects unknown statuses', async () => {
  const cancelled = await t.request('GET', '/api/admin/reservations?status=cancelled', { token: admin });
  assert.equal(cancelled.status, 200);
  assert.ok(cancelled.body.reservations.length >= 2);
  assert.ok(cancelled.body.reservations.every((r) => r.status === 'cancelled'));
  const bad = await t.request('GET', '/api/admin/reservations?status=bogus', { token: admin });
  assert.equal(bad.status, 400);
});

// ---- Eda: implement these on dev/turkan-eda-ulucay -------------------------------------------
test('analytics summary lists the sessions that are charging now (admin dashboard)', async () => {
  const { body } = await t.request('GET', '/api/admin/analytics/summary', { token: admin });
  const expected = (await t.db.get("SELECT COUNT(*) AS n FROM charging_sessions WHERE status = 'charging'")).n;
  assert.equal(body.chargingNow.length, expected);
  for (const row of body.chargingNow) {
    assert.ok(row.customerName && row.stationName && row.chargerLabel && row.reservationEnd);
  }
});

test('GET /api/admin/analytics/usage returns usage per station and charger for a date range', async () => {
  const from = addDays(todayLocal(), -14);
  const to = todayLocal();
  const { status, body } = await t.request('GET', `/api/admin/analytics/usage?from=${from}&to=${to}`, { token: admin });
  assert.equal(status, 200);
  assert.equal(body.perDay.length, 15); // every day of the range, also days without reservations
  assert.equal(body.perHour.length, 24);
  assert.equal(body.perStation.length, (await t.db.get('SELECT COUNT(*) AS n FROM stations')).n);
  assert.equal(body.perCharger.length, (await t.db.get('SELECT COUNT(*) AS n FROM chargers')).n);
  for (const s of body.perStation) assert.ok(s.utilisationPct >= 0 && s.utilisationPct <= 100);

  // The reservation counts agree with a hand-written query.
  const expected = (await t.db.get(
    "SELECT COUNT(*) AS n FROM reservations WHERE status != 'cancelled' AND substr(start_time, 1, 10) BETWEEN ? AND ?",
    [from, to]
  )).n;
  assert.equal(body.perStation.reduce((sum, s) => sum + s.reservations, 0), expected);
  assert.equal(body.perHour.reduce((sum, h) => sum + h.count, 0), expected);

  // Bad ranges are refused.
  const backwards = await t.request('GET', `/api/admin/analytics/usage?from=${to}&to=${from}`, { token: admin });
  assert.equal(backwards.status, 400);
  assert.equal(backwards.body.error.details.from, 'The start date cannot be later than the end date.');
  const tooLong = await t.request('GET', '/api/admin/analytics/usage?from=2020-01-01&to=2026-01-01', { token: admin });
  assert.equal(tooLong.status, 400);
  const badDate = await t.request('GET', '/api/admin/analytics/usage?from=yesterday', { token: admin });
  assert.equal(badDate.status, 400);
});

test('usage statistics: revenue and energy equal the sums of the completed sessions in the range', async () => {
  const from = addDays(todayLocal(), -30);
  const to = todayLocal();
  const { body } = await t.request('GET', `/api/admin/analytics/usage?from=${from}&to=${to}`, { token: admin });
  const sums = await t.db.get(
    `SELECT COALESCE(SUM(cs.energy_kwh), 0) AS energy, COALESCE(SUM(cs.cost), 0) AS revenue
       FROM charging_sessions cs JOIN reservations r ON r.id = cs.reservation_id
      WHERE cs.status = 'completed' AND r.status != 'cancelled' AND substr(r.start_time, 1, 10) BETWEEN ? AND ?`,
    [from, to]
  );
  const revenue = body.perDay.reduce((sum, d) => sum + d.revenue, 0);
  const energy = body.perStation.reduce((sum, s) => sum + s.energyKwh, 0);
  assert.ok(sums.revenue > 0, 'the seed has completed sessions in the last 30 days');
  assert.ok(Math.abs(revenue - sums.revenue) < 0.05, `revenue ${revenue} vs ${sums.revenue}`);
  assert.ok(Math.abs(energy - sums.energy) < 0.5, `energy ${energy} vs ${sums.energy}`);
});
test('POST /api/admin/chargers creates a charger and validates connector, power and price', async () => {
  const body = {
    stationId: 1,
    label: 'T9',
    connectorType: 'CCS2',
    powerKw: 150,
    pricePerKwh: 0.45,
    status: 'operational',
  };
  const created = await t.request('POST', '/api/admin/chargers', { token: admin, body });
  assert.equal(created.status, 201);
  assert.equal(created.body.charger.label, 'T9');
  assert.equal(created.body.charger.stationId, 1);

  const duplicate = await t.request('POST', '/api/admin/chargers', { token: admin, body });
  assert.equal(duplicate.status, 409);

  const bad = { stationId: 9999, label: '', connectorType: 'USB', powerKw: 0, pricePerKwh: 9, status: 'broken' };
  const invalid = await t.request('POST', '/api/admin/chargers', { token: admin, body: bad });
  assert.equal(invalid.status, 400);
  for (const field of ['stationId', 'label', 'connectorType', 'powerKw', 'pricePerKwh', 'status']) {
    assert.ok(invalid.body.error.details[field], `expected an error for ${field}`);
  }
});

test('PUT /api/admin/chargers/:id changes status to maintenance/offline and the slot grid shows it', async () => {
  const charger = await t.db.get("SELECT * FROM chargers WHERE station_id = 1 AND status = 'operational' LIMIT 1");
  const body = {
    stationId: charger.station_id,
    label: charger.label,
    connectorType: charger.connector_type,
    powerKw: charger.power_kw,
    pricePerKwh: charger.price_per_kwh,
    status: 'offline',
  };
  const updated = await t.request('PUT', `/api/admin/chargers/${charger.id}`, { token: admin, body });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.charger.status, 'offline');

  const grid = await t.request('GET', '/api/availability?stationId=1', { token: admin });
  const row = grid.body.chargers.find((c) => c.id === charger.id);
  assert.ok(row.slots.length > 0);
  assert.ok(row.slots.every((slot) => slot.state === 'unavailable'));
});

test('DELETE /api/admin/chargers/:id answers 409 when the charger has reservation history', async () => {
  const used = await t.db.get('SELECT charger_id AS id FROM reservations LIMIT 1');
  const refused = await t.request('DELETE', `/api/admin/chargers/${used.id}`, { token: admin });
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'HAS_RESERVATIONS');

  const body = { stationId: 1, label: 'DEL1', connectorType: 'Type2', powerKw: 22, pricePerKwh: 0.3, status: 'operational' };
  const created = await t.request('POST', '/api/admin/chargers', { token: admin, body });
  const deleted = await t.request('DELETE', `/api/admin/chargers/${created.body.charger.id}`, { token: admin });
  assert.equal(deleted.status, 204);
  assert.equal((await t.db.get('SELECT COUNT(*) AS n FROM chargers WHERE id = ?', [created.body.charger.id])).n, 0);
});
test('POST /api/admin/chargers/:id/blocks refuses a window that overlaps a confirmed reservation (409)', async () => {
  // 1. A free window far in the future can be blocked, and customers then see the slots as blocked.
  const charger = await t.db.get("SELECT id, station_id FROM chargers WHERE status = 'operational' LIMIT 1");
  const day = addDays(todayLocal(), 20);
  const window = { startTime: `${day}T10:00`, endTime: `${day}T11:00`, reason: 'Cable check' };
  const created = await t.request('POST', `/api/admin/chargers/${charger.id}/blocks`, { token: admin, body: window });
  assert.equal(created.status, 201);
  assert.equal(created.body.block.reason, 'Cable check');

  const grid = await t.request('GET', `/api/availability?stationId=${charger.station_id}&date=${day}`, { token: admin });
  const slot = grid.body.chargers.find((c) => c.id === charger.id).slots.find((s) => s.start === `${day}T10:00`);
  assert.equal(slot.state, 'blocked');

  // 2. A window over a confirmed reservation is refused and the reservation is named.
  const booked = await t.db.get("SELECT * FROM reservations WHERE status = 'confirmed' ORDER BY start_time DESC LIMIT 1");
  const clash = { startTime: booked.start_time, endTime: booked.end_time, reason: 'Repair' };
  const refused = await t.request('POST', `/api/admin/chargers/${booked.charger_id}/blocks`, { token: admin, body: clash });
  assert.equal(refused.status, 409);
  assert.ok(refused.body.error.details.reservations.some((r) => r.id === booked.id));

  // 3. End before start is a validation error.
  const backwards = { startTime: `${day}T12:00`, endTime: `${day}T11:00` };
  const invalid = await t.request('POST', `/api/admin/chargers/${charger.id}/blocks`, { token: admin, body: backwards });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.body.error.details.endTime);
});

test('DELETE /api/admin/chargers/blocks/:blockId removes a block', async () => {
  const block = await t.db.get('SELECT id FROM availability_blocks LIMIT 1');
  const removed = await t.request('DELETE', `/api/admin/chargers/blocks/${block.id}`, { token: admin });
  assert.equal(removed.status, 204);
  assert.equal((await t.db.get('SELECT COUNT(*) AS n FROM availability_blocks WHERE id = ?', [block.id])).n, 0);

  const again = await t.request('DELETE', `/api/admin/chargers/blocks/${block.id}`, { token: admin });
  assert.equal(again.status, 404);
});

test('PATCH /api/admin/reservations/:id/status lets an admin cancel a reservation and notifies the customer', async () => {
  const upcoming = await t.db.get(
    "SELECT * FROM reservations WHERE status = 'confirmed' AND start_time > ? ORDER BY start_time LIMIT 1",
    [nowLocalIso()]
  );

  // A customer may not use the admin route.
  const customer = await t.loginCustomer();
  const forbidden = await t.request('PATCH', `/api/admin/reservations/${upcoming.id}/status`, { token: customer, body: { status: 'cancelled' } });
  assert.equal(forbidden.status, 403);

  // Unknown target status.
  const bad = await t.request('PATCH', `/api/admin/reservations/${upcoming.id}/status`, { token: admin, body: { status: 'deleted' } });
  assert.equal(bad.status, 400);

  // Admin cancels; the customer gets a notification and the slot is free again.
  const before = (await t.db.get('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?', [upcoming.user_id])).n;
  const done = await t.request('PATCH', `/api/admin/reservations/${upcoming.id}/status`, { token: admin, body: { status: 'cancelled' } });
  assert.equal(done.status, 200);
  assert.equal(done.body.reservation.status, 'cancelled');
  const note = await t.db.get('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 1', [upcoming.user_id]);
  assert.equal((await t.db.get('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?', [upcoming.user_id])).n, before + 1);
  assert.equal(note.type, 'reservation_cancelled');
  assert.equal(note.reservation_id, upcoming.id);

  // A cancelled reservation cannot change again (invalid transition).
  const again = await t.request('PATCH', `/api/admin/reservations/${upcoming.id}/status`, { token: admin, body: { status: 'completed' } });
  assert.equal(again.status, 409);
});
